import 'dotenv/config';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import { Server } from 'socket.io';
// Vite só em dev e por import dinâmico: em produção (Render) o bundle do
// servidor não carrega o Vite, serve o dist/ já construído.
// Só tipos de customization.ts: importar os valores arrastava as imagens
// .webp desse módulo e o servidor nem arrancava fora do Vite
// (ERR_UNKNOWN_FILE_EXTENSION). As listas válidas estão abaixo, tipadas
// como Record<Id, true> para o tsc obrigar a mantê-las completas.
import type { CustomAppearance, FactionId, SoldierCamoId, SoldierCharacterId } from './src/game/customization';
import { BLUE_SPAWNS, HEALTH_STATIONS, MAP_BOUNDS, MYSTERY_CHESTS, RED_SPAWNS, SHIELD_PICKUPS } from './src/game/mapData';
import {
  applyLayeredDamage,
  CENTER_HEALTH,
  CHEST_COOLDOWN_SEC,
  SHIELD_MAX,
  SHIELD_PICKUP_AMOUNT,
  SHIELD_PICKUP_COOLDOWN_SEC,
  SIDE_HEALTH,
  rollMysteryReward,
} from './src/game/pickups';
import {
  BAZUCA_BLAST_RADIUS,
  BAZUCA_SELF_DAMAGE_MULT,
  calculateDamageWithFalloff,
  knifeDamage,
  KNIFE_RANGE,
  WEAPONS,
} from './src/game/weapons';
import type {
  ClientToServerEvents,
  PublicRoomSummary,
  RoomJoinRequestState,
  RoomLobbyState,
  RoomMemberState,
  RoomVisibility,
  ServerToClientEvents,
} from './src/game/networkProtocol';
import { calculateGrenadeBlastDamage, checkMatchWinner } from './src/game/rules';
import { countryFromHeaders, normalizeDevice, StatsTracker, statsTokenMatches } from './stats';
import type { DifficultyId, MapId, MatchSummary, TeamId } from './src/game/types';

interface ServerMember extends RoomMemberState {
  /** Hash do token secreto do membro; nunca sai no estado da sala. */
  tokenHash: string;
  lastStateAt?: number;
  lastRespawnAt?: number;
  diedAt?: number;
  joinedAt: number;
  /** Última vez que o socket deste membro desligou (graça de reconexão). */
  disconnectedAt?: number;
  /** Orçamento de movimento (m): enche a 12 m/s, teto 3 m. */
  moveBudget?: number;
}

interface ServerJoinRequest {
  id: string;
  tokenHash: string;
  name: string;
  camo: SoldierCamoId;
  faction: FactionId;
  characterId: SoldierCharacterId;
  customAppearance: CustomAppearance;
  ip: string;
  createdAt: number;
  expiresAt: number;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'expired';
  memberId?: string;
  memberToken?: string;
}

interface ServerRoom extends Omit<RoomLobbyState, 'members'> {
  members: ServerMember[];
  joinRequests: ServerJoinRequest[];
  creatorIp: string;
  createdAt: number;
  lastActivityAt: number;
  timer?: NodeJS.Timeout;
  /** Cooldowns partilhados dos pickups (vida/escudo/caixa), por id. */
  pickupReadyAt?: Map<string, number>;
}

const rooms = new Map<string, ServerRoom>();
const stats = new StatsTracker();
const MAX_ROOMS = 500;
const ROOM_IDLE_MS = 10 * 60 * 1000;
const VALID_DIFFICULTIES = new Set<DifficultyId>(['recruta', 'tatico', 'veterano']);
const VALID_TARGET_KILLS = new Set([15, 25, 40]);
const WEAPON_BY_LABEL = new Map(Object.values(WEAPONS).map((w) => [w.shortLabel, w]));
const GRENADE_BLAST_RADIUS = 7.2;
const JOIN_REQUEST_TTL_MS = 90_000;
const MAX_PENDING_JOIN_REQUESTS = 12;
const VALID_MAPS: Record<MapId, true> = {
  bairro_urbano: true, complexo_industrial: true, labirinto_noturno: true,
  porto_docas: true, vila_abandonada: true,
};

// Espelho dos ids de customization.ts (ver nota nos imports). Record<Id, true>
// faz o tsc falhar se um id novo não for acrescentado aqui.
const VALID_CAMOS: Record<SoldierCamoId, true> = {
  azul_tatico: true, urbano_noturno: true, deserto_bairro: true, digital_cinza: true,
  preto_operativo: true, camuflagem_floresta: true, neve_artica: true, cyber_neon: true,
  resgate_laranja: true, roxo_noturno: true, multicam_bairro: true,
  neon_online: true, galaxia_online: true,
};
const VALID_CHARACTERS: Record<SoldierCharacterId, true> = {
  operador_alpha: true, espectro_silva: true, sentinela_kosta: true, nomada_vega: true,
  fantasma_zero: true, falcao_mendes: true, muralha_rocha: true, capitao_ramos: true,
  sargento_lima: true, medica_costa: true, atirador_reis: true,
  alien_zorvax: true, robo_nucleo9: true, peixe_barbatanas: true,
};
const VALID_FACTIONS: Record<FactionId, true> = { humanos: true, cyborgs: true, mercenarios: true, aliens: true, robos: true, peixes: true };

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function generateRoomCode(): string {
  let suffix = '';
  for (let i = 0; i < 6; i++) suffix += ROOM_CODE_CHARS[randomInt(ROOM_CODE_CHARS.length)];
  return `SWT-${suffix}`;
}

function isValidRoomCode(code: string): boolean {
  return /^[A-Z0-9-]{4,10}$/.test(code.trim().toUpperCase());
}

// memberId é público dentro da sala; a credencial é um token secreto
// separado, entregue uma vez ao dono e guardado no servidor só como hash.
function newMemberId(): string {
  return `m_${randomBytes(12).toString('hex')}`;
}

function newMemberToken(): string {
  return randomBytes(32).toString('hex');
}

// --- Validação / limites (segurança do online) ---
const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function sanitizeName(raw: unknown, fallback: string): string {
  const cleaned = String(raw ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001f\u007f<>\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .trim()
    .slice(0, 14)
    .toUpperCase();
  return cleaned || fallback;
}

function validCamo(raw: unknown): SoldierCamoId {
  return typeof raw === 'string' && Object.hasOwn(VALID_CAMOS, raw) ? (raw as SoldierCamoId) : 'azul_tatico';
}

function validCharacter(raw: unknown): SoldierCharacterId {
  return typeof raw === 'string' && Object.hasOwn(VALID_CHARACTERS, raw)
    ? (raw as SoldierCharacterId)
    : 'operador_alpha';
}

function validFaction(raw: unknown): FactionId {
  return typeof raw === 'string' && Object.hasOwn(VALID_FACTIONS, raw) ? (raw as FactionId) : 'humanos';
}

// Espelho de sanitizeCustomAppearance (customization.ts importa imagens,
// por isso o servidor valida com listas próprias). Cor livre #rrggbb.
const VALID_ACCESSORIES = new Set(['nenhum', 'antenas', 'chapeu_capitao', 'barbatana', 'moicano', 'aureola_circuito']);
const VALID_FACE_STYLES = new Set(['normal', 'olhos_grandes', 'visor_led', 'sorriso', 'zangado', 'oculos']);
const VALID_BODY_STYLES = new Set(['normal', 'robusto', 'esguio']);
function validCustomAppearance(raw: unknown): CustomAppearance {
  const r = (raw ?? {}) as Record<string, unknown>;
  const color = (v: unknown, fallback: string) =>
    typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : fallback;
  return {
    enabled: r.enabled === true,
    bodyColor: color(r.bodyColor, '#1d4ed8'),
    accentColor: color(r.accentColor, '#fbbf24'),
    faceColor: color(r.faceColor, '#e0ac69'),
    faceStyle: (VALID_FACE_STYLES.has(String(r.faceStyle)) ? r.faceStyle : 'normal') as CustomAppearance['faceStyle'],
    bodyStyle: (VALID_BODY_STYLES.has(String(r.bodyStyle)) ? r.bodyStyle : 'normal') as CustomAppearance['bodyStyle'],
    accessory: (VALID_ACCESSORIES.has(String(r.accessory)) ? r.accessory : 'nenhum') as CustomAppearance['accessory'],
  };
}

function validDifficulty(raw: unknown): DifficultyId {
  return VALID_DIFFICULTIES.has(raw as DifficultyId) ? (raw as DifficultyId) : 'tatico';
}

function validTargetKills(raw: unknown): number {
  const n = Number(raw);
  return VALID_TARGET_KILLS.has(n) ? n : 25;
}

function validVisibility(raw: unknown): RoomVisibility {
  return raw === 'public' ? 'public' : 'private';
}

function validMapId(raw: unknown): MapId {
  return typeof raw === 'string' && Object.hasOwn(VALID_MAPS, raw) ? (raw as MapId) : 'bairro_urbano';
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function tokenMatches(token: unknown, expectedHash: string): boolean {
  if (typeof token !== 'string' || token.length < 20 || token.length > 128) return false;
  const actual = Buffer.from(hashToken(token), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function inMapBounds(x: number, y: number, z: number, margin = 4): boolean {
  return (
    x >= MAP_BOUNDS.minX - margin &&
    x <= MAP_BOUNDS.maxX + margin &&
    z >= MAP_BOUNDS.minZ - margin &&
    z <= MAP_BOUNDS.maxZ + margin &&
    y >= -6 &&
    y <= 14
  );
}

// Rate limit simples em memória, por chave (IP ou socket+evento).
const rateBuckets = new Map<string, number[]>();
function rateLimited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (rateBuckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= max) {
    rateBuckets.set(key, hits);
    return true;
  }
  hits.push(now);
  rateBuckets.set(key, hits);
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets) {
      if (v.every((t) => now - t >= windowMs)) rateBuckets.delete(k);
    }
  }
  return false;
}

function httpRateLimit(max: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (rateLimited(`http:${req.ip}:${req.path}`, max, windowMs)) {
      res.status(429).json({ error: 'Demasiados pedidos. Tenta daqui a pouco.' });
      return;
    }
    next();
  };
}

// Origens permitidas: mesma origem, localhost (dev) e CORS_ORIGIN (lista por vírgulas).
// Em produção sem CORS_ORIGIN, origens externas são recusadas; em dev, abertas.
function isOriginAllowed(origin: string | undefined, host: string | undefined): boolean {
  if (!origin) return true;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (host && url.host === host) return true;
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return true;
  const configured = (process.env.CORS_ORIGIN ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (configured.includes('*') || configured.includes(origin) || configured.includes(url.origin)) return true;
  return process.env.NODE_ENV !== 'production';
}

function getSpawnForMember(team: TeamId, slotIndex: number) {
  const list = team === 'blue' ? BLUE_SPAWNS : RED_SPAWNS;
  return list[slotIndex % list.length];
}

function createMemberState(
  id: string,
  name: string,
  team: TeamId,
  camo: SoldierCamoId,
  faction: FactionId,
  characterId: SoldierCharacterId,
  isHost: boolean,
  slotIndex: number,
  memberToken: string,
  customAppearance?: CustomAppearance,
): ServerMember {
  const sp = getSpawnForMember(team, slotIndex);
  return {
    id,
    tokenHash: hashToken(memberToken),
    name,
    team,
    camo,
    faction,
    characterId,
    customAppearance: validCustomAppearance(customAppearance),
    isHost,
    connected: false, // só fica ligado no room:join (evita fantasmas)
    kills: 0,
    deaths: 0,
    damageDealt: 0,
    hp: 100,
    armor: 60,
    shield: 0,
    alive: true,
    weaponId: 'vk7',
    x: sp.x,
    y: sp.y,
    z: sp.z,
    yaw: team === 'blue' ? 0 : Math.PI,
    pitch: 0,
    crouching: false,
    sprinting: false,
    lean: 0,
    reloading: false,
    joinedAt: Date.now(),
  };
}

function serializeRoom(room: ServerRoom): RoomLobbyState {
  return {
    code: room.code,
    visibility: room.visibility,
    mapId: room.mapId,
    mode: room.mode,
    fillWithBots: room.fillWithBots,
    difficulty: room.difficulty,
    targetKills: room.targetKills,
    status: room.status,
    blueScore: room.blueScore,
    redScore: room.redScore,
    timeRemainingSec: room.timeRemainingSec,
    members: room.members.map(
      ({ tokenHash: _token, lastStateAt: _a, lastRespawnAt: _b, diedAt: _c, joinedAt: _d, disconnectedAt: _f, moveBudget: _e, ...m }) => m,
    ),
  };
}

// Cadência de tiros/dano por sala+atacante. Globais de propósito: quando
// viviam no fecho de cada socket, reconectar (ou abrir uma 2.ª ligação com
// o mesmo memberId) zerava a cadência e multiplicava a taxa de fogo.
const lastShotAt = new Map<string, number>();
const shotgunBurst = new Map<string, { start: number; count: number }>();
const aoeBurst = new Map<string, { start: number; count: number }>();

function pruneCadenceMaps(now: number): void {
  if (lastShotAt.size + shotgunBurst.size + aoeBurst.size < 5000) return;
  for (const [k, t] of lastShotAt) if (now - t > 60_000) lastShotAt.delete(k);
  for (const [k, b] of shotgunBurst) if (now - b.start > 60_000) shotgunBurst.delete(k);
  for (const [k, b] of aoeBurst) if (now - b.start > 60_000) aoeBurst.delete(k);
}

// Explosão em área atinge várias vítimas no mesmo instante: aceita até
// maxHits numa janela curta e exige um intervalo mínimo entre explosões.
function aoeCadenceOk(key: string, maxHits: number, minGapMs: number): boolean {
  const now = Date.now();
  pruneCadenceMaps(now);
  const burst = aoeBurst.get(key);
  if (burst && now - burst.start <= 350) {
    if (burst.count >= maxHits) return false;
    burst.count++;
    return true;
  }
  if (burst && now - burst.start < minGapMs) return false;
  aoeBurst.set(key, { start: now, count: 1 });
  return true;
}

function shotCadenceOk(key: string, weaponId: string, allowPellets = true): boolean {
  const spec = WEAPONS[weaponId as keyof typeof WEAPONS];
  if (!spec) return false;
  const now = Date.now();
  pruneCadenceMaps(now);
  if (weaponId === 'm870' && allowPellets) {
    // Uma salva tem vários projéteis quase simultâneos; limita a salva inteira.
    const burst = shotgunBurst.get(key);
    if (!burst || now - burst.start > spec.fireInterval * 500) {
      shotgunBurst.set(key, { start: now, count: 1 });
      return true;
    }
    if (burst.count >= spec.pellets) return false;
    burst.count++;
    return true;
  }
  const last = lastShotAt.get(key) ?? 0;
  // Bazuca: o limite real é a recarga de 3,5 s (metade, como nas outras
  // armas, para margem de latência) — não o fireInterval curto.
  const minGapMs =
    weaponId === 'bazuca' ? WEAPONS.bazuca.reloadDuration * 500 : spec.fireInterval * 500;
  if (now - last < minGapMs) return false;
  lastShotAt.set(key, now);
  return true;
}

// Ligações vivas por membro (`sala:memberId` -> socket ids). Um membro pode
// ter mais que uma (reconexão com a antiga ainda a fechar); só fica
// "desligado" — e só perde o anfitrião — quando fecha a última.
const memberSockets = new Map<string, Set<string>>();

// Dedicated v1beta client for Gemini Decisions API (gemini-decision-1)
function getDecisionsClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY não configurada no servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  // Atrás de um proxy reverso, sem isto req.ip é o IP do proxy e os rate
  // limits passam a ser partilhados por todos os jogadores. Opt-in por
  // ambiente: ligar sem proxy deixava forjar X-Forwarded-For.
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'same-origin');
    res.setHeader('x-dns-prefetch-control', 'off');
    res.setHeader('permissions-policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    // Sem frame-ancestors/X-Frame-Options: o jogo pode viver embutido
    // (espaço/app); o resto fecha objetos/base e limita origens.
    res.setHeader(
      'content-security-policy',
      [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' data: https://fonts.gstatic.com",
        "img-src 'self' data: blob:",
        "connect-src 'self' ws: wss: https://fonts.googleapis.com https://fonts.gstatic.com",
        "worker-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; '),
    );
    if (process.env.NODE_ENV === 'production' && (req.secure || req.headers['x-forwarded-proto'] === 'https')) {
      res.setHeader('strict-transport-security', 'max-age=31536000; includeSubDomains');
    }
    if (req.path.startsWith('/api/')) res.setHeader('cache-control', 'no-store');
    if (req.path === '/admin/stats') {
      res.setHeader('x-frame-options', 'DENY');
      res.setHeader('content-security-policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    }
    // CORS só para origens configuradas/mesma origem/localhost; sem
    // Access-Control-Allow-Origin, browsers externos não lêem a API.
    const origin = req.headers.origin;
    if (origin && isOriginAllowed(origin, req.headers.host)) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'Origin');
      res.setHeader('access-control-allow-methods', 'GET,POST,OPTIONS');
      res.setHeader('access-control-allow-headers', 'content-type');
      res.setHeader('access-control-max-age', '600');
    }
    if (req.method === 'OPTIONS') {
      res.status(origin && isOriginAllowed(origin, req.headers.host) ? 204 : 403).end();
      return;
    }
    next();
  });
  app.use(express.json({ limit: '16kb' }));
  // Erros de JSON/payload não vazam stack nem HTML do Express.
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    const status = (err as { status?: number })?.status;
    if (status === 400 || status === 413) {
      res.status(status).json({ error: status === 413 ? 'Pedido demasiado grande.' : 'JSON inválido.' });
      return;
    }
    next(err);
  });
  // Health check do Render (e de qualquer monitor): sem rate limit,
  // sem tocar nas salas, responde mesmo com o serviço acabado de acordar.
  app.get('/healthz', (_req, res) => {
    res.setHeader('cache-control', 'no-store');
    res.status(200).json({ ok: true, service: 'strike-war-team-2-beta', uptimeSec: Math.floor(process.uptime()) });
  });
  app.use('/api', httpRateLimit(300, 60_000));

  // --- Estatísticas privadas (visitas/online/salas) ---
  // POST público e anónimo (1x por sessão no cliente); GET só com
  // STATS_TOKEN (Bearer ou x-stats-token). Sem IPs guardados: o país
  // vem apenas de headers do proxy/CDN quando existem.
  app.post('/api/stats/visit', httpRateLimit(30, 60_000), (req, res) => {
    stats.recordVisit({
      visitorId: req.body?.visitorId,
      device: normalizeDevice(req.body?.device, req.headers['user-agent']),
      country: countryFromHeaders(req.headers as Record<string, unknown>),
      referrerHost: req.body?.referrerHost,
    });
    res.status(204).end();
  });

  app.get('/api/stats', httpRateLimit(60, 60_000), (req, res) => {
    const expected = process.env.STATS_TOKEN;
    if (!expected || expected.length < 12) {
      res.status(503).json({ error: 'Estatísticas não configuradas: define STATS_TOKEN no servidor.' });
      return;
    }
    const auth = String(req.headers.authorization || '');
    const provided = auth.startsWith('Bearer ') ? auth.slice(7) : req.headers['x-stats-token'];
    if (!statsTokenMatches(provided, expected)) {
      res.status(401).json({ error: 'Token inválido.' });
      return;
    }
    const all = [...rooms.values()];
    res.json(
      stats.snapshot({
        total: all.length,
        waiting: all.filter((r) => r.status === 'waiting').length,
        playing: all.filter((r) => r.status === 'playing').length,
        public: all.filter((r) => r.visibility === 'public').length,
        private: all.filter((r) => r.visibility !== 'public').length,
        playersConnected: all.reduce((sum, r) => sum + r.members.filter((m) => m.connected).length, 0),
      }),
    );
  });

  // Painel simples: pede o token, guarda só na sessão do browser e lê
  // /api/stats. Sem token válido não mostra números nenhuns.
  app.get('/admin/stats', (_req, res) => {
    res.setHeader('cache-control', 'no-store');
    res.type('html').send(`<!doctype html>
<html lang="pt-PT"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Strike War Team 2 Beta — Estatísticas</title>
<style>body{font-family:system-ui,sans-serif;background:#0b0d12;color:#f1f5f9;margin:0;padding:20px}
main{max-width:760px;margin:auto}h1{font-size:22px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.card{background:#151a24;border:1px solid #263044;border-radius:12px;padding:14px}.card b{font-size:28px;display:block}
.card span{color:#94a3b8;font-size:13px}input,button{padding:10px;border-radius:8px;border:1px solid #334155;background:#0f172a;color:#f1f5f9}
button{background:#2563eb;border:0;cursor:pointer}pre{white-space:pre-wrap;background:#0f172a;padding:12px;border-radius:12px;overflow:auto}
small{color:#94a3b8}</style></head><body><main>
<h1>📊 Strike War Team 2 Beta — Estatísticas</h1>
<p><input id="token" type="password" placeholder="STATS_TOKEN" autocomplete="off">
<button id="load">Ver</button></p><p id="msg"><small>Contadores desde que o servidor acordou. Sem IPs guardados.</small></p>
<div class="grid" id="cards"></div><pre id="raw"></pre></main>
<script>
var tokenEl=document.getElementById('token');
tokenEl.value=sessionStorage.getItem('swt2-stats-token')||'';
function card(label,value){return '<div class="card"><b>'+value+'</b><span>'+label+'</span></div>';}
function load(){
  var token=tokenEl.value.trim(); if(!token)return;
  sessionStorage.setItem('swt2-stats-token',token);
  fetch('/api/stats',{headers:{authorization:'Bearer '+token}}).then(function(r){
    return r.json().then(function(data){return {ok:r.ok,data:data};});
  }).then(function(result){
    var msg=document.getElementById('msg');
    if(!result.ok){msg.textContent=result.data.error||'Erro.';return;}
    var d=result.data;
    msg.textContent='Desde '+new Date(d.since).toLocaleString('pt-PT')+' · '+d.note;
    document.getElementById('cards').innerHTML=
      card('Visitas',d.visits.total)+card('Visitas hoje',d.visits.today)+
      card('Visitantes únicos',d.visits.uniqueVisitors)+card('Novos',d.visits.newVisitors)+
      card('Visitas repetidas',d.visits.returningVisits)+card('Online agora (sockets)',d.online.socketsNow)+
      card('Pico online',d.online.socketsPeak)+card('Jogadores em salas',d.online.playersInRoomsConnected)+
      card('Salas agora',d.rooms.now)+card('Salas a jogar',d.rooms.playing)+
      card('Salas criadas',d.rooms.createdTotal)+card('Partidas começadas',d.rooms.matchesStartedTotal);
    document.getElementById('raw').textContent=JSON.stringify(d,null,2);
  }).catch(function(){document.getElementById('msg').textContent='Falha de rede.';});
}
document.getElementById('load').addEventListener('click',load);
if(tokenEl.value)load();
setInterval(function(){if(tokenEl.value)load();},30000);
</script></body></html>`);
  });

  const server = http.createServer(app);
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(server, {
    path: '/socket.io/',
    // Os pacotes do jogo têm poucos KB; o default de 1 MB só serve para abuso.
    maxHttpBufferSize: 32 * 1024,
    cors: {
      origin: (origin, callback) => callback(null, isOriginAllowed(origin, undefined) || !origin),
      methods: ['GET', 'POST'],
    },
    allowRequest: (req, callback) => {
      callback(null, isOriginAllowed(req.headers.origin, req.headers.host));
    },
  });

  function pruneJoinRequests(room: ServerRoom, now = Date.now()): boolean {
    let changed = false;
    for (const request of room.joinRequests) {
      if (request.status === 'pending' && request.expiresAt <= now) {
        request.status = 'expired';
        changed = true;
      }
    }
    // Pedidos resolvidos ficam só o tempo de o cliente ler o resultado.
    const before = room.joinRequests.length;
    room.joinRequests = room.joinRequests.filter(
      (r) => r.status === 'pending' || now - r.createdAt < 5 * 60_000,
    );
    return changed || room.joinRequests.length !== before;
  }

  function pendingJoinRequests(room: ServerRoom): RoomJoinRequestState[] {
    pruneJoinRequests(room);
    return room.joinRequests
      .filter((r) => r.status === 'pending')
      .map((r) => ({
        requestId: r.id,
        code: room.code,
        name: r.name,
        requestedAt: r.createdAt,
        expiresAt: r.expiresAt,
      }));
  }

  // Pedidos só vão para sockets do anfitrião atual, nunca para a sala toda.
  function emitJoinRequests(room: ServerRoom): void {
    const host = room.members.find((m) => m.isHost);
    if (!host) return;
    const payload = { code: room.code, requests: pendingJoinRequests(room) };
    for (const socketId of memberSockets.get(`${room.code}:${host.id}`) ?? []) {
      io.to(socketId).emit('room:join_requests', payload);
    }
  }

  function publicRoomSummary(room: ServerRoom): PublicRoomSummary | null {
    pruneJoinRequests(room);
    if (room.visibility !== 'public' || room.status !== 'waiting' || room.members.length >= 8) return null;
    const bluePlayers = room.members.filter((m) => m.team === 'blue').length;
    const redPlayers = room.members.filter((m) => m.team === 'red').length;
    return {
      code: room.code,
      hostName: room.members.find((m) => m.isHost)?.name ?? 'ANFITRIÃO',
      visibility: 'public',
      mapId: room.mapId,
      mode: room.mode,
      difficulty: room.difficulty,
      targetKills: room.targetKills,
      fillWithBots: room.fillWithBots,
      bluePlayers,
      redPlayers,
      totalPlayers: room.members.length,
      maxPlayers: 8,
      spots: 8 - room.members.length,
    };
  }

  // Expira salas sem ninguém ligado há mais de 10 minutos (vazias ou em espera)
  // e liberta lugares de fantasmas do lobby. A graça conta desde a última
  // desligação (ou da entrada, se nunca ligou), NÃO desde a entrada: antes,
  // quem esperava >3 min no lobby e trocava de app/separador (socket cai)
  // era removido na limpeza seguinte e a sala apagada — ao voltar e clicar
  // INICIAR, "Sala não encontrada."
  setInterval(() => {
    const now = Date.now();
    for (const room of [...rooms.values()]) {
      if (pruneJoinRequests(room)) emitJoinRequests(room);
      if (room.status === 'waiting') {
        const before = room.members.length;
        room.members = room.members.filter(
          (m) => m.connected || now - Math.max(m.joinedAt, m.disconnectedAt ?? 0) < ROOM_IDLE_MS,
        );
        if (room.members.length !== before && room.members.length > 0) {
          if (!room.members.some((m) => m.isHost)) {
            (room.members.find((m) => m.connected) ?? room.members[0]).isHost = true;
          }
          io.to(room.code).emit('room:state', serializeRoom(room));
        }
      }
      const anyConnected = room.members.some((m) => m.connected);
      if (room.members.length === 0 || (!anyConnected && now - room.lastActivityAt > ROOM_IDLE_MS)) {
        stopRoomTimer(room);
        rooms.delete(room.code);
      }
    }
  }, 60_000).unref();

  function stopRoomTimer(room: ServerRoom): void {
    if (room.timer) {
      clearInterval(room.timer);
      room.timer = undefined;
    }
  }

  function startRoomMatch(room: ServerRoom): void {
    stats.matchStarted();
    stopRoomTimer(room);
    for (const request of room.joinRequests) {
      if (request.status === 'pending') request.status = 'expired';
    }
    emitJoinRequests(room);
    room.status = 'playing';
    room.blueScore = 0;
    room.redScore = 0;
    room.timeRemainingSec = 300;
    room.pickupReadyAt = new Map();

    let blueSlot = 0;
    let redSlot = 0;
    for (const m of room.members) {
      const sp = getSpawnForMember(m.team, m.team === 'blue' ? blueSlot++ : redSlot++);
      m.kills = 0;
      m.deaths = 0;
      m.damageDealt = 0;
      m.hp = 100;
      m.armor = 60;
      m.shield = 0;
      m.alive = true;
      m.weaponId = 'vk7';
      m.x = sp.x;
      m.y = sp.y;
      m.z = sp.z;
      m.yaw = m.team === 'blue' ? 0 : Math.PI;
      m.pitch = 0;
      m.crouching = false;
      m.sprinting = false;
      m.lean = 0;
      m.reloading = false;
      m.diedAt = undefined;
      m.lastRespawnAt = undefined;
      m.lastStateAt = Date.now();
      m.moveBudget = 3;
    }

    const snap = serializeRoom(room);
    io.to(room.code).emit('room:started', snap);
    io.to(room.code).emit('room:state', snap);

    room.timer = setInterval(() => {
      if (room.status !== 'playing') {
        stopRoomTimer(room);
        return;
      }
      room.timeRemainingSec = Math.max(0, room.timeRemainingSec - 1);
      io.to(room.code).emit('room:scores', {
        blueScore: room.blueScore,
        redScore: room.redScore,
        timeRemainingSec: room.timeRemainingSec,
      });
      const winner = checkMatchWinner(room.blueScore, room.redScore, room.targetKills, room.timeRemainingSec);
      if (winner) {
        room.status = 'gameover';
        stopRoomTimer(room);
        io.to(room.code).emit('match:ended', {
          winner,
          blueScore: room.blueScore,
          redScore: room.redScore,
        });
      }
    }, 1000);
  }

  // 1. Friends Room REST API (synced with Socket.io)
  app.post('/api/rooms', httpRateLimit(10, 60_000), (req, res) => {
    if (rooms.size >= MAX_ROOMS) {
      res.status(503).json({ error: 'Servidor cheio de salas. Tenta daqui a pouco.' });
      return;
    }
    const creatorIp = String(req.ip || 'unknown');
    const ownWaitingRooms = [...rooms.values()].filter(
      (r) => r.creatorIp === creatorIp && r.status === 'waiting',
    ).length;
    if (ownWaitingRooms >= 5) {
      res.status(429).json({ error: 'Demasiadas salas em espera criadas por ti.' });
      return;
    }
    const hostName = sanitizeName(req.body?.hostName, 'ANFITRIÃO');
    const camo = validCamo(req.body?.camo);
    const faction = validFaction(req.body?.faction);
    const characterId = validCharacter(req.body?.characterId);
    const hostTeam: TeamId = req.body?.team === 'red' ? 'red' : 'blue';
    const fillWithBots = req.body?.fillWithBots !== false;
    const difficulty = validDifficulty(req.body?.difficulty);
    const targetKills = validTargetKills(req.body?.targetKills);
    const visibility = validVisibility(req.body?.visibility);
    const mapId = validMapId(req.body?.mapId);

    let code = generateRoomCode();
    while (rooms.has(code)) code = generateRoomCode();

    const memberId = newMemberId();
    const memberToken = newMemberToken();
    const room: ServerRoom = {
      code,
      visibility,
      mapId,
      mode: 'equipas',
      joinRequests: [],
      creatorIp,
      fillWithBots,
      difficulty,
      targetKills,
      status: 'waiting',
      blueScore: 0,
      redScore: 0,
      timeRemainingSec: 300,
      members: [createMemberState(memberId, hostName, hostTeam, camo, faction, characterId, true, 0, memberToken, validCustomAppearance(req.body?.customAppearance))],
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
    };
    rooms.set(code, room);
    stats.roomCreated();
    res.json({ room: serializeRoom(room), memberId, memberToken });
  });


  // Painel de salas públicas abertas (em espera e com vagas). Salas
  // privadas por código/convite nunca aparecem aqui; o resumo não expõe
  // membros nem memberIds.
  app.get('/api/rooms/public', httpRateLimit(120, 60_000), (_req, res) => {
    const summaries = [...rooms.values()]
      .map(publicRoomSummary)
      .filter((summary): summary is PublicRoomSummary => summary !== null)
      .sort((a, b) => b.totalPlayers - a.totalPlayers || a.code.localeCompare(b.code))
      .slice(0, 50);
    res.json({ rooms: summaries });
  });

  // Entrar numa sala pública é um pedido: o anfitrião aceita ou recusa.
  // O token devolvido é a credencial do pedido (só o hash fica no servidor).
  app.post('/api/rooms/:code/request-join', httpRateLimit(10, 60_000), (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Sala não encontrada.' });
      return;
    }
    if (room.visibility !== 'public') {
      res.status(403).json({ error: 'Sala privada: entra pelo código de convite.' });
      return;
    }
    if (room.status !== 'waiting') {
      res.status(409).json({ error: 'A partida já começou.' });
      return;
    }
    if (room.members.length >= 8) {
      res.status(409).json({ error: 'Sala 4v4 completa.' });
      return;
    }
    pruneJoinRequests(room);
    const ip = String(req.ip || 'unknown');
    const pending = room.joinRequests.filter((r) => r.status === 'pending');
    if (pending.length >= MAX_PENDING_JOIN_REQUESTS) {
      res.status(429).json({ error: 'Demasiados pedidos pendentes nesta sala.' });
      return;
    }
    if (pending.some((r) => r.ip === ip)) {
      res.status(409).json({ error: 'Já tens um pedido pendente nesta sala.' });
      return;
    }
    const token = randomBytes(24).toString('hex');
    const now = Date.now();
    const request: ServerJoinRequest = {
      id: `req_${randomBytes(9).toString('hex')}`,
      tokenHash: hashToken(token),
      name: sanitizeName(req.body?.name, 'CONVIDADO'),
      camo: validCamo(req.body?.camo),
      faction: validFaction(req.body?.faction),
      characterId: validCharacter(req.body?.characterId),
      customAppearance: validCustomAppearance(req.body?.customAppearance),
      ip,
      createdAt: now,
      expiresAt: now + JOIN_REQUEST_TTL_MS,
      status: 'pending',
    };
    room.joinRequests.push(request);
    room.lastActivityAt = now;
    emitJoinRequests(room);
    res.status(202).json({
      status: 'pending',
      code: room.code,
      requestId: request.id,
      requestToken: token,
      expiresAt: request.expiresAt,
    });
  });

  app.post('/api/rooms/:code/requests/:requestId/status', httpRateLimit(120, 60_000), (req, res) => {
    const room = rooms.get(String(req.params.code || '').trim().toUpperCase());
    const request = room?.joinRequests.find((r) => r.id === req.params.requestId);
    if (!room || !request) {
      res.status(404).json({ error: 'Pedido não encontrado.' });
      return;
    }
    if (!tokenMatches(req.body?.requestToken, request.tokenHash)) {
      res.status(403).json({ error: 'Token do pedido inválido.' });
      return;
    }
    pruneJoinRequests(room);
    if (request.status === 'accepted' && request.memberId) {
      res.json({ status: 'accepted', room: serializeRoom(room), memberId: request.memberId, memberToken: request.memberToken });
      return;
    }
    res.json({ status: request.status, expiresAt: request.expiresAt });
  });

  app.post('/api/rooms/:code/requests/:requestId/cancel', httpRateLimit(30, 60_000), (req, res) => {
    const room = rooms.get(String(req.params.code || '').trim().toUpperCase());
    const request = room?.joinRequests.find((r) => r.id === req.params.requestId);
    if (!room || !request) {
      res.status(404).json({ error: 'Pedido não encontrado.' });
      return;
    }
    if (!tokenMatches(req.body?.requestToken, request.tokenHash)) {
      res.status(403).json({ error: 'Token do pedido inválido.' });
      return;
    }
    pruneJoinRequests(room);
    if (request.status === 'pending') {
      request.status = 'cancelled';
      emitJoinRequests(room);
    }
    res.json({ status: request.status });
  });

  app.post('/api/rooms/:code/requests/:requestId/decision', httpRateLimit(60, 60_000), (req, res) => {
    const room = rooms.get(String(req.params.code || '').trim().toUpperCase());
    if (!room) {
      res.status(404).json({ error: 'Sala não encontrada.' });
      return;
    }
    const host = room.members.find((m) => m.id === String(req.body?.memberId || '') && m.isHost && tokenMatches(req.body?.memberToken, m.tokenHash));
    if (!host) {
      res.status(403).json({ error: 'Apenas o anfitrião pode aceitar ou recusar pedidos.' });
      return;
    }
    pruneJoinRequests(room);
    const request = room.joinRequests.find((r) => r.id === req.params.requestId);
    if (!request || request.status !== 'pending') {
      res.status(409).json({ error: 'Pedido já não está pendente.' });
      return;
    }
    if (typeof req.body?.accept !== 'boolean') {
      res.status(400).json({ error: 'Decisão inválida.' });
      return;
    }
    if (!req.body.accept) {
      request.status = 'rejected';
      room.lastActivityAt = Date.now();
      emitJoinRequests(room);
      res.json({ status: 'rejected', room: serializeRoom(room) });
      return;
    }
    if (room.status !== 'waiting' || room.members.length >= 8) {
      request.status = 'expired';
      emitJoinRequests(room);
      res.status(409).json({ error: 'Sala completa ou partida já iniciada.' });
      return;
    }
    const blueCount = room.members.filter((m) => m.team === 'blue').length;
    const redCount = room.members.filter((m) => m.team === 'red').length;
    const team: TeamId = blueCount <= redCount && blueCount < 4 ? 'blue' : 'red';
    if (room.members.filter((m) => m.team === team).length >= 4) {
      res.status(409).json({ error: 'Equipa completa.' });
      return;
    }
    const memberId = newMemberId();
    const memberToken = newMemberToken();
    room.members.push(
      createMemberState(memberId, request.name, team, request.camo, request.faction, request.characterId, false, team === 'blue' ? blueCount : redCount, memberToken, request.customAppearance),
    );
    request.status = 'accepted';
    request.memberId = memberId;
    request.memberToken = memberToken;
    room.lastActivityAt = Date.now();
    const snap = serializeRoom(room);
    io.to(room.code).emit('room:state', snap);
    emitJoinRequests(room);
    res.json({ status: 'accepted', room: snap });
  });

  app.get('/api/rooms/:code', httpRateLimit(120, 60_000), (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Sala não encontrada.' });
      return;
    }
    res.json(serializeRoom(room));
  });

  app.post('/api/rooms/:code/join', httpRateLimit(30, 60_000), (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    if (!isValidRoomCode(code)) {
      res.status(400).json({ error: 'Código de sala inválido.' });
      return;
    }
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Sala não encontrada.' });
      return;
    }
    if (room.visibility === 'public') {
      res.status(403).json({
        error: 'Sala pública: pede entrada e aguarda a aceitação do anfitrião.',
        requiresApproval: true,
      });
      return;
    }
    if (room.status !== 'waiting') {
      res.status(409).json({ error: 'A partida já começou.' });
      return;
    }
    if (room.members.length >= 8) {
      res.status(409).json({ error: 'Sala 4v4 completa.' });
      return;
    }
    const name = sanitizeName(req.body?.name, 'CONVIDADO');
    const camo = validCamo(req.body?.camo);
    const faction = validFaction(req.body?.faction);
    const characterId = validCharacter(req.body?.characterId);
    const blueCount = room.members.filter((m) => m.team === 'blue').length;
    const redCount = room.members.filter((m) => m.team === 'red').length;
    const team: TeamId = blueCount <= redCount && blueCount < 4 ? 'blue' : 'red';
    const memberId = newMemberId();
    const memberToken = newMemberToken();
    const slotIdx = team === 'blue' ? blueCount : redCount;
    room.members.push(createMemberState(memberId, name, team, camo, faction, characterId, false, slotIdx, memberToken, validCustomAppearance(req.body?.customAppearance)));
    room.lastActivityAt = Date.now();
    const snap = serializeRoom(room);
    io.to(code).emit('room:state', snap);
    res.json({ room: snap, memberId, memberToken });
  });

  app.post('/api/rooms/:code/team', httpRateLimit(30, 60_000), (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Sala não encontrada.' });
      return;
    }
    const memberId = String(req.body?.memberId || '');
    const team = req.body?.team as TeamId;
    if (team !== 'blue' && team !== 'red') {
      res.status(400).json({ error: 'Equipa inválida.' });
      return;
    }
    const member = room.members.find((m) => m.id === memberId && tokenMatches(req.body?.memberToken, m.tokenHash));
    if (!member) {
      res.status(403).json({ error: 'Credencial de membro inválida.' });
      return;
    }
    if (room.status !== 'waiting') {
      res.status(409).json({ error: 'Só podes trocar de equipa no lobby.' });
      return;
    }
    if (member.team !== team && room.members.filter((m) => m.team === team).length >= 4) {
      res.status(409).json({ error: 'Esta equipa já tem 4 jogadores.' });
      return;
    }
    member.team = team;
    room.lastActivityAt = Date.now();
    const snap = serializeRoom(room);
    io.to(code).emit('room:state', snap);
    res.json({ room: snap });
  });

  app.post('/api/rooms/:code/config', httpRateLimit(30, 60_000), (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Sala não encontrada.' });
      return;
    }
    const memberId = String(req.body?.memberId || '');
    const host = room.members.find((m) => m.id === memberId && m.isHost && tokenMatches(req.body?.memberToken, m.tokenHash));
    if (!host) {
      res.status(403).json({ error: 'Apenas o anfitrião pode alterar a sala.' });
      return;
    }
    if (room.status !== 'waiting') {
      res.status(409).json({ error: 'A sala só pode ser alterada no lobby.' });
      return;
    }
    if (typeof req.body?.fillWithBots === 'boolean') {
      room.fillWithBots = req.body.fillWithBots;
    }
    if (req.body?.visibility === 'public' || req.body?.visibility === 'private') {
      room.visibility = req.body.visibility;
      if (room.visibility === 'private') {
        for (const request of room.joinRequests) {
          if (request.status === 'pending') request.status = 'cancelled';
        }
      }
      emitJoinRequests(room);
    }
    if (req.body?.mapId !== undefined) room.mapId = validMapId(req.body.mapId);
    room.lastActivityAt = Date.now();
    const snap = serializeRoom(room);
    io.to(code).emit('room:state', snap);
    res.json({ room: snap });
  });

  app.post('/api/rooms/:code/start', httpRateLimit(20, 60_000), (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'Sala não encontrada.' });
      return;
    }
    const memberId = String(req.body?.memberId || '');
    const host = room.members.find((m) => m.id === memberId && m.isHost && tokenMatches(req.body?.memberToken, m.tokenHash));
    if (!host) {
      res.status(403).json({ error: 'Apenas o anfitrião pode iniciar a partida.' });
      return;
    }
    if (room.status === 'playing') {
      res.status(409).json({ error: 'A partida já está a decorrer.' });
      return;
    }
    room.lastActivityAt = Date.now();
    startRoomMatch(room);
    res.json({ room: serializeRoom(room) });
  });

  // 2. Socket.io Real-Time Multiplayer Events
  io.use((socket, next) => {
    if (rateLimited(`socket-connect:${socket.handshake.address}`, 90, 60_000)) {
      next(new Error('Demasiadas ligações. Tenta daqui a pouco.'));
      return;
    }
    next();
  });

  io.on('connection', (socket) => {
    stats.socketConnected();
    socket.on('disconnect', () => stats.socketDisconnected());
    let boundRoomCode = '';
    let boundMemberId = '';

    const leaveCurrentRoom = (removeIfWaiting: boolean) => {
      if (!boundRoomCode || !boundMemberId) return;
      const room = rooms.get(boundRoomCode);
      socket.leave(boundRoomCode);
      // Outra ligação viva do mesmo membro continua a representá-lo: não
      // marcar desligado, não transferir anfitrião, não remover do lobby.
      const key = `${boundRoomCode}:${boundMemberId}`;
      const live = memberSockets.get(key);
      live?.delete(socket.id);
      if (live && live.size > 0) {
        boundRoomCode = '';
        boundMemberId = '';
        return;
      }
      memberSockets.delete(key);
      if (room) {
        const idx = room.members.findIndex((m) => m.id === boundMemberId);
        if (idx !== -1) {
          const wasHost = room.members[idx].isHost;
          const removed = removeIfWaiting && room.status === 'waiting';
          if (removed) {
            room.members.splice(idx, 1);
          } else {
            room.members[idx].connected = false;
            room.members[idx].disconnectedAt = Date.now();
          }
          // Desligação temporária (trocar de app, separador em fundo) NÃO
          // transfere o anfitrião: ele volta dentro da graça e continua a
          // poder iniciar. Só saída explícita/remoção transfere já; se o
          // anfitrião nunca voltar, a limpeza transfere ao expirar.
          if (wasHost && removed && room.members.length > 0) {
            for (const m of room.members) m.isHost = false; // nunca dois hosts
            const nextHost = room.members.find((m) => m.connected) ?? room.members[0];
            nextHost.isHost = true;
          }
          room.lastActivityAt = Date.now();
          if (room.members.length === 0) {
            stopRoomTimer(room);
            rooms.delete(room.code);
          } else {
            io.to(room.code).emit('room:state', serializeRoom(room));
            emitJoinRequests(room);
          }
        }
      }
      boundRoomCode = '';
      boundMemberId = '';
    };

    socket.on('room:join', (rawPayload) => { const { code, memberId, memberToken } = (rawPayload ?? {}) as any;
      if (rateLimited(`join:${socket.handshake.address}`, 90, 60_000)) return;
      const normalized = String(code || '').trim().toUpperCase();
      const room = rooms.get(normalized);
      if (!room) {
        socket.emit('room:error', { message: 'Sala não encontrada.' });
        return;
      }
      const member = room.members.find((m) => m.id === memberId);
      if (!member || !tokenMatches(memberToken, member.tokenHash)) {
        socket.emit('room:error', { message: 'Credencial de membro inválida.' });
        return;
      }

      // Repetir o join da mesma ligação não é notícia para a sala inteira
      // (antes, spammar room:join amplificava um broadcast por pedido).
      if (boundRoomCode === normalized && boundMemberId === memberId) {
        const snap = serializeRoom(room);
        socket.emit('room:state', snap);
        if (room.status === 'playing') socket.emit('room:started', snap);
        return;
      }
      // Trocar de sala OU de membro: o vínculo anterior fecha a sério
      // (antes, trocar de membro na mesma sala deixava o anterior
      // "ligado" para sempre).
      if (boundRoomCode) {
        leaveCurrentRoom(true);
      }

      boundRoomCode = normalized;
      boundMemberId = memberId;
      member.connected = true;
      member.disconnectedAt = undefined;
      room.lastActivityAt = Date.now();
      socket.join(normalized);
      const key = `${normalized}:${memberId}`;
      if (!memberSockets.has(key)) memberSockets.set(key, new Set());
      memberSockets.get(key)!.add(socket.id);

      const snap = serializeRoom(room);
      io.to(normalized).emit('room:state', snap);
      emitJoinRequests(room);
      if (room.status === 'playing') {
        socket.emit('room:started', snap);
      }
    });

    socket.on('room:leave', () => {
      leaveCurrentRoom(true);
    });

    socket.on('room:switch_team', (rawPayload) => { const { code, memberId, team } = (rawPayload ?? {}) as any;
      if (rateLimited(`lobby:${boundRoomCode}:${boundMemberId}`, 30, 10_000)) return;
      const room = rooms.get(String(code || '').trim().toUpperCase());
      if (!room || room.code !== boundRoomCode || memberId !== boundMemberId) return;
      if (room.status !== 'waiting') return;
      if (team !== 'blue' && team !== 'red') return;
      const self = room.members.find((m) => m.id === memberId);
      if (self && self.team !== team && room.members.filter((m) => m.team === team).length >= 4) {
        socket.emit('room:error', { message: 'Esta equipa já tem 4 jogadores.' });
        return;
      }
      const member = room.members.find((m) => m.id === memberId);
      if (!member) return;
      member.team = team;
      io.to(room.code).emit('room:state', serializeRoom(room));
    });

    socket.on('room:toggle_bots', (rawPayload) => { const { code, memberId, fillWithBots } = (rawPayload ?? {}) as any;
      if (rateLimited(`lobby:${boundRoomCode}:${boundMemberId}`, 30, 10_000)) return;
      const room = rooms.get(String(code || '').trim().toUpperCase());
      if (!room || room.code !== boundRoomCode || memberId !== boundMemberId) return;
      if (room.status !== 'waiting') return;
      const host = room.members.find((m) => m.id === memberId && m.isHost);
      if (!host) return;
      room.fillWithBots = Boolean(fillWithBots);
      io.to(room.code).emit('room:state', serializeRoom(room));
    });

    socket.on('room:set_visibility', (rawPayload) => { const { code, memberId, visibility } = (rawPayload ?? {}) as any;
      if (rateLimited(`lobby:${boundRoomCode}:${boundMemberId}`, 30, 10_000)) return;
      const room = rooms.get(String(code || '').trim().toUpperCase());
      if (!room || room.code !== boundRoomCode || memberId !== boundMemberId) return;
      if (room.status !== 'waiting') return;
      if (visibility !== 'public' && visibility !== 'private') return;
      const host = room.members.find((m) => m.id === memberId && m.isHost);
      if (!host) return;
      room.visibility = visibility;
      if (visibility === 'private') {
        for (const request of room.joinRequests) {
          if (request.status === 'pending') request.status = 'cancelled';
        }
      }
      room.lastActivityAt = Date.now();
      io.to(room.code).emit('room:state', serializeRoom(room));
      emitJoinRequests(room);
    });

    socket.on('room:start', (rawPayload) => { const { code, memberId, memberToken } = (rawPayload ?? {}) as any;
      if (rateLimited(`lobby:${boundRoomCode}:${boundMemberId}`, 30, 10_000)) return;
      const normalized = String(code || '').trim().toUpperCase();
      const room = rooms.get(normalized);
      if (!room) {
        socket.emit('room:error', { message: 'Sala não encontrada. Cria uma sala nova.' });
        return;
      }
      // Clique em INICIAR pode chegar antes do room:join da reconexão ser
      // processado (socket ainda não vinculado). Com token válido, vincular
      // aqui em vez de falhar em silêncio.
      if (room.code !== boundRoomCode || memberId !== boundMemberId) {
        const member = room.members.find((m) => m.id === memberId);
        if (!member || !tokenMatches(memberToken, member.tokenHash)) {
          socket.emit('room:error', { message: 'Ligação à sala perdida. Volta a entrar na sala.' });
          return;
        }
        if (boundRoomCode) leaveCurrentRoom(true);
        boundRoomCode = normalized;
        boundMemberId = memberId;
        member.connected = true;
        member.disconnectedAt = undefined;
        socket.join(normalized);
        const key = `${normalized}:${memberId}`;
        if (!memberSockets.has(key)) memberSockets.set(key, new Set());
        memberSockets.get(key)!.add(socket.id);
      }
      if (room.status === 'playing') {
        socket.emit('room:started', serializeRoom(room));
        return;
      }
      const host = room.members.find((m) => m.id === memberId && m.isHost);
      if (!host) {
        socket.emit('room:error', { message: 'Só o anfitrião pode iniciar a partida.' });
        return;
      }
      room.lastActivityAt = Date.now();
      startRoomMatch(room);
    });

    socket.on('player:state', (payload) => {
      if (!boundRoomCode || !boundMemberId) return;
      const room = rooms.get(boundRoomCode);
      if (!room || room.status !== 'playing') return;
      const member = room.members.find((m) => m.id === boundMemberId);
      if (!member || !member.alive || !payload) return; // morto não se mexe
      const { x, y, z, yaw, pitch } = payload;
      if (![x, y, z, yaw, pitch].every(isFiniteNum)) return;
      if (!inMapBounds(x, y, z)) return;
      if (!(Object.hasOwn(WEAPONS, payload.weaponId))) return;
      if (![-1, 0, 1].includes(payload.lean)) return;
      if (rateLimited(`state:${boundRoomCode}:${boundMemberId}`, 40, 1000)) return;

      const now = Date.now();
      if (member.lastStateAt) {
        const dt = Math.min(2, Math.max(0.001, (now - member.lastStateAt) / 1000));
        const horiz = Math.hypot(x - member.x, z - member.z);
        // Orçamento de distância em vez de folga fixa por pacote: a folga
        // antiga (+2 m/pacote a 40 Hz) permitia ~90 m/s em rajada. O
        // orçamento enche a 12 m/s (sprint 7,6 + knockback/peek) com teto
        // de 3 m para absorver jitter e pacotes em fila após um soluço.
        const budget = Math.min(3, (member.moveBudget ?? 3) + 12 * dt);
        if (horiz > budget || Math.abs(y - member.y) > 14 * dt + 0.75) {
          member.moveBudget = budget;
          member.lastStateAt = now;
          return;
        }
        member.moveBudget = budget - horiz;
      }
      member.lastStateAt = now;
      room.lastActivityAt = now;
      member.x = x;
      member.y = y;
      member.z = z;
      member.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      member.pitch = clamp(pitch, -1.55, 1.55);
      member.crouching = Boolean(payload.crouching);
      member.sprinting = Boolean(payload.sprinting);
      member.lean = payload.lean;
      member.weaponId = payload.weaponId;
      member.reloading = Boolean(payload.reloading);

      socket.to(boundRoomCode).emit('player:state', {
        id: boundMemberId,
        seq: isFiniteNum(payload.seq) ? Math.max(0, Math.floor(payload.seq)) : 0,
        x: member.x,
        y: member.y,
        z: member.z,
        yaw: member.yaw,
        pitch: member.pitch,
        crouching: member.crouching,
        sprinting: member.sprinting,
        lean: member.lean,
        weaponId: member.weaponId,
        reloading: member.reloading,
      });
    });

    socket.on('player:fire', (payload) => {
      if (!boundRoomCode || !boundMemberId || !payload) return;
      const room = rooms.get(boundRoomCode);
      const member = room?.members.find((m) => m.id === boundMemberId);
      if (!room || !member || room.status !== 'playing' || !member.alive) return;
      const spec = WEAPONS[payload.weaponId as keyof typeof WEAPONS];
      if (!spec) return;
      const origin = payload.origin;
      const dir = payload.dir;
      if (!Array.isArray(origin) || !Array.isArray(dir)) return;
      if (![...origin, ...dir].every(isFiniteNum)) return;
      if (!inMapBounds(origin[0], origin[1], origin[2])) return;
      if (Math.hypot(origin[0] - member.x, origin[1] - member.y, origin[2] - member.z) > 6) return;
      const dirLen = Math.hypot(dir[0], dir[1], dir[2]);
      if (dirLen < 0.5 || dirLen > 1.5) return;
      if (payload.weaponId === 'faca' && member.weaponId !== 'faca') return;
      if (!shotCadenceOk(`fire:${boundRoomCode}:${boundMemberId}`, payload.weaponId, false)) return;

      socket.to(boundRoomCode).emit('player:fire', {
        shooterId: boundMemberId,
        shooterTeam: member.team,
        weaponId: payload.weaponId,
        origin: [origin[0], origin[1], origin[2]],
        dir: [dir[0] / dirLen, dir[1] / dirLen, dir[2] / dirLen],
        timestamp: Date.now(),
        heavy: payload.weaponId === 'faca' ? Boolean(payload.heavy) : undefined,
      });
    });

    socket.on('player:hit', (payload) => {
      if (!boundRoomCode || !boundMemberId || !payload) return;
      const room = rooms.get(boundRoomCode);
      if (!room || room.status !== 'playing') return;

      const sender = room.members.find((m) => m.id === boundMemberId);
      const victim = room.members.find((m) => m.id === payload.targetId);
      if (!sender || !victim || !victim.alive) return;
      const hitLabel = String(payload.weaponLabel || '');
      const isBazuca = hitLabel === 'BAZUCA';
      const isGrenade = hitLabel === 'GRANADA';
      const isAoe = isBazuca || isGrenade;
      const isKnife = hitLabel === 'FACA';
      // Único auto-dano aceite: o da própria bazuca (teto reduzido abaixo).
      const isSelfHit = victim.id === sender.id;
      if (isSelfHit && (!isBazuca || payload.overrideAttackerId)) return;

      // Dano de bot só é aceite vindo do anfitrião (que simula os bots) e com
      // identidade de bot válida; qualquer outro override é ignorado/recusado.
      let attackerId = sender.id;
      let attackerName = sender.name;
      let attackerTeam: TeamId = sender.team;
      let isBotAttacker = false;
      if (payload.overrideAttackerId) {
        const botMatch = /^(blue|red)_bot_[0-3]$/.exec(String(payload.overrideAttackerId));
        if (!sender.isHost || !room.fillWithBots || !botMatch) return;
        if (payload.overrideAttackerTeam !== botMatch[1]) return;
        attackerId = String(payload.overrideAttackerId);
        attackerName = sanitizeName(payload.overrideAttackerName, 'BOT');
        attackerTeam = botMatch[1] as TeamId;
        isBotAttacker = true;
      } else if (!sender.alive) {
        return;
      }
      if (attackerTeam === victim.team && !isSelfHit) return;

      const spec = isGrenade
        ? { id: 'awpx' as const, shortLabel: 'GRANADA', damage: 115, headshotMult: 1, range: 16 }
        : WEAPON_BY_LABEL.get(hitLabel);
      if (!spec) return;
      if (!isFiniteNum(payload.damage) || payload.damage <= 0) return;
      const origin = payload.origin;
      if (!origin || ![origin.x, origin.y, origin.z].every(isFiniteNum)) return;
      if (!inMapBounds(origin.x, origin.y, origin.z)) return;
      const distToVictim = Math.hypot(origin.x - victim.x, origin.y - victim.y, origin.z - victim.z);
      if (isAoe) {
        // Origem = centro da explosão: a vítima tem de estar dentro do raio
        // (com margem de latência/posição), longe ou perto do atirador.
        const blastRadius = isBazuca ? BAZUCA_BLAST_RADIUS : GRENADE_BLAST_RADIUS;
        if (distToVictim > blastRadius + 2.5) return;
      } else if (isKnife) {
        // Faca: só corpo a corpo — distância horizontal curta e mesma altura.
        const horiz = Math.hypot(origin.x - victim.x, origin.z - victim.z);
        if (horiz > KNIFE_RANGE + 0.7 || Math.abs(origin.y - victim.y) > 2.4) return;
        if (!isBotAttacker && sender.weaponId !== 'faca') return;
      } else if (distToVictim > spec.range + 3) {
        return;
      }
      if (!isBotAttacker && !isAoe) {
        const distToSender = Math.hypot(origin.x - sender.x, origin.y - sender.y, origin.z - sender.z);
        if (distToSender > 6) return;
      }
      if (isAoe) {
        // Até 5 vítimas por explosão (4 inimigos + o próprio); intervalo
        // mínimo entre explosões coerente com recarga/tempo de voo.
        if (!aoeCadenceOk(`hit:${room.code}:${attackerId}`, 5, isBazuca ? 900 : 500)) return;
      } else if (!shotCadenceOk(`hit:${room.code}:${attackerId}`, spec.id)) {
        return;
      }

      // Teto de dano calculado no servidor com a mesma fórmula do cliente
      // (falloff por distância, headshot só com a flag, área pela distância
      // ao centro da explosão), com margem para a vítima se ter mexido
      // desde o tiro. Antes aceitava-se até ao dano de headshot à queima-
      // roupa mesmo num tiro ao corpo do outro lado do mapa.
      const headshot = Boolean(payload.headshot) && !isAoe && !isKnife;
      let maxDamage: number;
      if (isGrenade) {
        maxDamage = calculateGrenadeBlastDamage(Math.max(0, distToVictim - 1.5)) + 2;
      } else if (isBazuca) {
        const blast = calculateDamageWithFalloff('bazuca', Math.max(0, distToVictim - 1.5), false);
        maxDamage = isSelfHit ? Math.ceil(blast * BAZUCA_SELF_DAMAGE_MULT) + 2 : blast + 2;
      } else if (isKnife) {
        // Servidor recalcula leve/pesado/costas pela posição real da vítima.
        maxDamage = knifeDamage(Boolean(payload.heavy), victim.yaw, origin.x, origin.z, victim.x, victim.z).damage + 2;
      } else {
        maxDamage =
          calculateDamageWithFalloff(spec.id, Math.max(0, distToVictim - 3), headshot) + 2;
      }
      const rawDmg = Math.max(1, Math.min(maxDamage, Math.round(payload.damage)));
      const layered = applyLayeredDamage(victim.shield ?? 0, victim.armor, victim.hp, rawDmg, {
        armorRate: 0.45,
        headshot,
        explosive: isAoe,
      });
      victim.shield = layered.shield;
      victim.armor = layered.armor;
      victim.hp = layered.hp;
      room.lastActivityAt = Date.now();

      if (!isBotAttacker && !isSelfHit) {
        sender.damageDealt += rawDmg;
      }

      if (victim.hp <= 0) {
        victim.alive = false;
        victim.diedAt = Date.now();
        victim.deaths++;
        if (!isBotAttacker && !isSelfHit) {
          sender.kills++;
        }
        // Auto-abate com a bazuca não dá ponto a nenhuma equipa.
        if (!isSelfHit) {
          if (attackerTeam === 'blue') room.blueScore++;
          else room.redScore++;
        }

        io.to(room.code).emit('player:killed', {
          killerId: attackerId,
          killerName: attackerName,
          killerTeam: attackerTeam,
          victimId: victim.id,
          victimName: victim.name,
          victimTeam: victim.team,
          weaponLabel: spec.shortLabel,
          headshot,
          blueScore: room.blueScore,
          redScore: room.redScore,
          killerKills: isBotAttacker ? 0 : sender.kills,
          victimDeaths: victim.deaths,
        });

        const winner = checkMatchWinner(
          room.blueScore,
          room.redScore,
          room.targetKills,
          room.timeRemainingSec,
        );
        if (winner) {
          room.status = 'gameover';
          stopRoomTimer(room);
          io.to(room.code).emit('match:ended', {
            winner,
            blueScore: room.blueScore,
            redScore: room.redScore,
          });
        }
      } else {
        io.to(room.code).emit('player:damaged', {
          targetId: victim.id,
          attackerId,
          damage: rawDmg,
          hp: victim.hp,
          armor: victim.armor,
          shield: victim.shield ?? 0,
          sourcePos: { x: origin.x, y: origin.y, z: origin.z },
        });
      }
    });

    socket.on('player:respawn', (rawPayload) => { const { x, y, z } = (rawPayload ?? {}) as any;
      if (!boundRoomCode || !boundMemberId) return;
      const room = rooms.get(boundRoomCode);
      const member = room?.members.find((m) => m.id === boundMemberId);
      if (!room || !member || room.status !== 'playing') return;
      if (![x, y, z].every(isFiniteNum) || !inMapBounds(x, y, z)) return;
      // Só renasce quem morreu (ou está muito ferido) e junto aos spawns da equipa.
      if (member.alive) return; // respawn só depois de morrer
      const spawns = member.team === 'blue' ? BLUE_SPAWNS : RED_SPAWNS;
      if (!spawns.some((sp) => Math.hypot(x - sp.x, z - sp.z) <= 7 && Math.abs(y - sp.y) <= 2.5)) return;
      const now = Date.now();
      if (member.lastRespawnAt && now - member.lastRespawnAt < 2500) return;
      // O cliente espera ~3 s para renascer; sem isto, um cliente modificado
      // renascia no instante da morte.
      if (member.diedAt && now - member.diedAt < 2500) return;
      member.lastRespawnAt = now;
      member.lastStateAt = now;
      member.diedAt = undefined;
      member.moveBudget = 3;
      room.lastActivityAt = now;
      member.alive = true;
      member.hp = 100;
      member.armor = 60;
      member.shield = 0;
      member.x = x;
      member.y = y;
      member.z = z;
      io.to(room.code).emit('player:respawned', {
        id: member.id,
        x,
        y,
        z,
        hp: 100,
        armor: 60,
        shield: 0,
      });
    });

    // Pickups validados no servidor: distância ao ponto real + cooldown
    // partilhado da sala. Antes vida/colete de postos e caixas eram só
    // locais e o próximo dano do servidor sobrescrevia-os (desync).
    socket.on('player:pickup', (payload) => {
      if (!boundRoomCode || !boundMemberId || !payload) return;
      const room = rooms.get(boundRoomCode);
      const member = room?.members.find((m) => m.id === boundMemberId);
      if (!room || !member || room.status !== 'playing' || !member.alive) return;
      if (rateLimited(`pickup:${boundRoomCode}:${boundMemberId}`, 6, 2000)) return;
      const kind = payload.kind;
      const id = String(payload.pickupId || '');
      const def =
        kind === 'health'
          ? HEALTH_STATIONS.find((h) => h.id === id)
          : kind === 'shield'
            ? SHIELD_PICKUPS.find((h) => h.id === id)
            : kind === 'chest'
              ? MYSTERY_CHESTS.find((h) => h.id === id)
              : undefined;
      if (!def) return;
      const dist = Math.hypot(member.x - def.x, member.y - def.y, member.z - def.z);
      if (dist > 4.2) return; // raio do cliente + margem de latência
      room.pickupReadyAt = room.pickupReadyAt ?? new Map();
      const now = Date.now();
      if ((room.pickupReadyAt.get(id) ?? 0) > now) return;
      const cooldownSec =
        kind === 'chest'
          ? CHEST_COOLDOWN_SEC
          : kind === 'shield'
            ? SHIELD_PICKUP_COOLDOWN_SEC
            : 'central' in def && def.central
              ? CENTER_HEALTH.cooldownSec
              : SIDE_HEALTH.cooldownSec;
      if (kind === 'health') {
        if (member.hp >= 100 && member.armor >= 60) return;
        const cfg = 'central' in def && def.central ? CENTER_HEALTH : SIDE_HEALTH;
        member.hp = Math.min(100, member.hp + cfg.heal);
        member.armor = Math.min(60, member.armor + cfg.armor);
      } else if (kind === 'shield') {
        if ((member.shield ?? 0) >= SHIELD_MAX) return;
        member.shield = Math.min(SHIELD_MAX, (member.shield ?? 0) + SHIELD_PICKUP_AMOUNT);
      }
      // Caixa: o servidor só reserva o cooldown partilhado; a recompensa
      // (XP/granadas/arma temporária) é local, escudo/vida da caixa vêm
      // validados à parte se o cliente os pedir como health/shield... não:
      // para não duplicar, a caixa online concede escudo+vida aqui dentro
      // de tetos fixos e o cliente não os reaplica.
      if (kind === 'chest') {
        // Raridade sorteada no servidor: aceitar a declarada pelo cliente
        // era declarar sempre "lendário". Vida/escudo saem da tabela
        // (pickups.ts) e vão autoritativos no pickup_granted; o aviso
        // local do cliente pode mostrar outra raridade (recompensa local
        // de pontos/arma continua a ser sorteada no cliente).
        const table = rollMysteryReward(Math.random());
        member.shield = Math.min(SHIELD_MAX, (member.shield ?? 0) + table.shield);
        member.hp = Math.min(100, member.hp + table.heal);
      }
      room.pickupReadyAt.set(id, now + cooldownSec * 1000);
      room.lastActivityAt = now;
      io.to(room.code).emit('player:pickup_granted', {
        memberId: member.id,
        kind,
        pickupId: id,
        hp: member.hp,
        armor: member.armor,
        shield: member.shield ?? 0,
      });
    });

    socket.on('player:grenade', (payload) => {
      if (!boundRoomCode || !boundMemberId || !payload) return;
      const room = rooms.get(boundRoomCode);
      const member = room?.members.find((m) => m.id === boundMemberId);
      if (!room || !member || room.status !== 'playing' || !member.alive) return;
      const { origin, velocity } = payload;
      if (!origin || !velocity) return;
      if (![origin.x, origin.y, origin.z, velocity.x, velocity.y, velocity.z].every(isFiniteNum)) return;
      if (!inMapBounds(origin.x, origin.y, origin.z)) return;
      if (Math.hypot(origin.x - member.x, origin.y - member.y, origin.z - member.z) > 6) return;
      if (Math.hypot(velocity.x, velocity.y, velocity.z) > 40) return;
      if (payload.grenadeType !== undefined && payload.grenadeType !== 'frag' && payload.grenadeType !== 'smoke') return;
      if (rateLimited(`grenade:${boundRoomCode}:${boundMemberId}`, 3, 1000)) return;
      socket.to(boundRoomCode).emit('player:grenade', {
        ownerId: member.id,
        ownerTeam: member.team,
        origin: { x: origin.x, y: origin.y, z: origin.z },
        velocity: { x: velocity.x, y: velocity.y, z: velocity.z },
        grenadeType: payload.grenadeType ?? 'frag',
      });
    });

    socket.on('bot:snapshot', (payload) => {
      if (!boundRoomCode || !boundMemberId || !payload) return;
      const room = rooms.get(boundRoomCode);
      const host = room?.members.find((m) => m.id === boundMemberId && m.isHost);
      if (!room || !host || !room.fillWithBots || room.status !== 'playing') return;
      if (!Array.isArray(payload.bots) || payload.bots.length > 7) return;
      if (rateLimited(`botsnap:${boundRoomCode}:${boundMemberId}`, 30, 1000)) return;
      // Reconstruir cada bot só com campos conhecidos e dentro dos tetos do
      // jogo: antes os objetos do anfitrião eram retransmitidos tal e qual
      // (hp/armor infinitos, nomes enormes, campos extra, ids duplicados,
      // equipa a contradizer o prefixo do id).
      const seen = new Set<string>();
      const bots = [];
      for (const b of payload.bots) {
        const idMatch = /^(blue|red)_bot_[0-3]$/.exec(String(b?.id ?? ''));
        if (
          !b || !idMatch || seen.has(b.id) || b.team !== idMatch[1] ||
          ![b.x, b.y, b.z, b.yaw, b.pitch, b.hp, b.armor].every(isFiniteNum) ||
          !inMapBounds(b.x, b.y, b.z) ||
          !Object.hasOwn(WEAPONS, b.weaponId) ||
          ![-1, 0, 1].includes(b.lean)
        ) return;
        seen.add(b.id);
        bots.push({
          id: b.id,
          name: sanitizeName(b.name, 'BOT'),
          team: b.team,
          weaponId: b.weaponId,
          x: b.x, y: b.y, z: b.z,
          yaw: Math.atan2(Math.sin(b.yaw), Math.cos(b.yaw)),
          pitch: clamp(b.pitch, -1.55, 1.55),
          crouching: Boolean(b.crouching),
          lean: b.lean,
          reloading: Boolean(b.reloading),
          alive: Boolean(b.alive),
          hp: clamp(b.hp, 0, 100),
          armor: clamp(b.armor, 0, 60),
          shield: isFiniteNum(b.shield) ? clamp(b.shield, 0, SHIELD_MAX) : 0,
          kills: isFiniteNum(b.kills) ? clamp(Math.floor(b.kills), 0, 999) : 0,
          deaths: isFiniteNum(b.deaths) ? clamp(Math.floor(b.deaths), 0, 999) : 0,
          damageDealt: isFiniteNum(b.damageDealt) ? clamp(Math.floor(b.damageDealt), 0, 999_999) : 0,
        });
      }
      socket.to(boundRoomCode).emit('bot:snapshot', { bots });
    });

    socket.on('bot:kill', (payload) => {
      if (!boundRoomCode || !boundMemberId || !payload) return;
      const room = rooms.get(boundRoomCode);
      const host = room?.members.find((m) => m.id === boundMemberId && m.isHost);
      if (!room || !host || !room.fillWithBots || room.status !== 'playing') return;
      if (payload.killerTeam !== 'blue' && payload.killerTeam !== 'red') return;
      if (payload.victimTeam !== 'blue' && payload.victimTeam !== 'red') return;
      if (payload.killerTeam === payload.victimTeam) return;
      // O abate tem de ser de um bot plausível da equipa que pontua —
      // antes qualquer killerId servia para inflacionar o placar.
      const killerMatch = /^(blue|red)_bot_[0-3]$/.exec(String(payload.killerId ?? ''));
      if (!killerMatch || killerMatch[1] !== payload.killerTeam) return;
      if (!WEAPON_BY_LABEL.has(String(payload.weaponLabel || '')) && String(payload.weaponLabel || '') !== 'GRANADA') return;
      if (rateLimited(`botkill:${boundRoomCode}:${boundMemberId}`, 6, 2000)) return;
      room.lastActivityAt = Date.now();

      if (payload.killerTeam === 'blue') room.blueScore++;
      else room.redScore++;

      io.to(room.code).emit('bot:killed', {
        killerId: String(payload.killerId),
        killerName: sanitizeName(payload.killerName, 'BOT'),
        killerTeam: payload.killerTeam,
        victimId: 'bot',
        victimName: sanitizeName(payload.victimName, 'BOT'),
        victimTeam: payload.victimTeam,
        weaponLabel: String(payload.weaponLabel),
        headshot: Boolean(payload.headshot),
        blueScore: room.blueScore,
        redScore: room.redScore,
        killerKills: 0,
        victimDeaths: 0,
      });

      const winner = checkMatchWinner(
        room.blueScore,
        room.redScore,
        room.targetKills,
        room.timeRemainingSec,
      );
      if (winner) {
        room.status = 'gameover';
        stopRoomTimer(room);
        io.to(room.code).emit('match:ended', {
          winner,
          blueScore: room.blueScore,
          redScore: room.redScore,
        });
      }
    });

    socket.on('disconnect', () => {
      leaveCurrentRoom(false);
    });
  });

  // 3. Gemini Decision 1 Tactical Match Evaluation Endpoint
  app.post('/api/tactical-review', httpRateLimit(3, 60_000), async (req, res) => {
    // Teto global: protege quota/custo Gemini contra abuso distribuído.
    if (rateLimited('tactical-review:global', 30, 60 * 60_000)) { res.status(429).json({ error: 'Avaliação temporariamente indisponível.' }); return; }
    try {
      const summary = req.body as MatchSummary;
      const numericFields = [
        summary?.playerKills,
        summary?.playerDeaths,
        summary?.playerShotsFired,
        summary?.playerShotsHit,
        summary?.playerHeadshots,
        summary?.playerDamageDealt,
        summary?.playerGrenadeKills,
        summary?.blueScore,
        summary?.redScore,
        summary?.durationSec,
      ];
      if (
        !summary ||
        !['blue', 'red', 'draw'].includes(summary.winner) ||
        !VALID_DIFFICULTIES.has(summary.difficulty) ||
        !numericFields.every((n) => isFiniteNum(n) && n >= 0 && n <= 100_000) || summary.playerKills > 500 || summary.playerDeaths > 500 || summary.blueScore > 40 || summary.redScore > 40 || summary.durationSec > 3600 ||
        summary.playerShotsHit > summary.playerShotsFired
      ) {
        res.status(400).json({ error: 'Dados da partida inválidos.' });
        return;
      }

      const decisionsAi = getDecisionsClient();
      const accuracyPct =
        summary.playerShotsFired > 0
          ? Math.round((summary.playerShotsHit / summary.playerShotsFired) * 100)
          : 0;

      const payload = {
        winner: summary.winner,
        blueScore: summary.blueScore,
        redScore: summary.redScore,
        difficulty: summary.difficulty,
        durationSec: summary.durationSec,
        kills: summary.playerKills,
        deaths: summary.playerDeaths,
        accuracyPct,
        headshots: summary.playerHeadshots,
        damageDealt: summary.playerDamageDealt,
        grenadeKills: summary.playerGrenadeKills,
      };

      const criteria = [
        'Recruta em adaptação: poucos abates, muitas mortes ou baixa precisão.',
        'Combate sólido: participação equilibrada e contribuição positiva para a equipa.',
        'Operador tático: boa precisão, relação abates/mortes positiva e impacto claro.',
        'Elite de esquadra: domínio do mapa, elevada precisão e liderança decisiva.',
      ];

      const result = await decisionsAi.decisions.create({
        model: 'gemini-decision-1',
        input: [{ type: 'text', text: JSON.stringify(payload) }],
        questions: {
          combat_style: {
            type: 'choice',
            instructions: 'Which tactical combat style best fits the player stats in this 4v4 shooter match?',
            criteria: {
              assault: 'High kill volume, aggressive front-line damage, balanced engagement.',
              sniper: 'High precision or headshots relative to total shots fired.',
              flanker: 'Strong grenade kills, high damage with lower deaths or flanking efficiency.',
              support: 'Steady team contribution, moderate damage and assists/survival.',
            },
          },
          tactical_discipline: {
            type: 'score',
            instructions: 'Rate the player tactical discipline and combat effectiveness on the ordered rubric.',
            criteria,
          },
          promote_difficulty: {
            type: 'noul',
            instructions: 'Should this player move up to a higher difficulty tier in the next match?',
            criteria: {
              true_description: 'Strong positive kill/death ratio, good accuracy, or decisive team victory.',
              false_description: 'Struggled in combat or already played evenly at current difficulty.',
            },
          },
        },
      });

      const styleAns = result.answers?.combat_style;
      const scoreAns = result.answers?.tactical_discipline;
      const promoAns = result.answers?.promote_difficulty;

      if (!styleAns || !scoreAns || !promoAns) {
        res.status(502).json({
          error: 'Resposta incompleta da API Decisions.',
          promptFeedback: result.prompt_feedback ?? null,
        });
        return;
      }

      const combatStyle =
        styleAns.type === 'choice'
          ? (styleAns.choice as 'assault' | 'sniper' | 'flanker' | 'support')
          : 'assault';
      const rawScore = scoreAns.type === 'score' ? scoreAns.score : 1;
      const disciplineScore = Math.max(0, Math.min(1, rawScore / (criteria.length - 1)));
      const topIdx = Math.round(rawScore);
      const disciplineLabel = (criteria[topIdx] || criteria[1]).split(':')[0];
      const promoteDifficulty = promoAns.type === 'noul' ? promoAns.noul >= 0.6 : false;
      const promoteConfidence = promoAns.type === 'noul' ? promoAns.confidence : 0.5;

      res.json({
        combatStyle,
        disciplineScore,
        disciplineLabel,
        promoteDifficulty,
        promoteConfidence,
      });
    } catch (err) {
      // Detalhe só no log do servidor; ao cliente, mensagem genérica.
      console.error('tactical-review falhou:', err);
      res.status(500).json({ error: 'Não foi possível avaliar a partida agora.' });
    }
  });

  // API desconhecida é 404 JSON, não o index.html da SPA com 200.
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Rota não encontrada.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('cache-control', 'public, max-age=31536000, immutable');
          } else if (filePath.endsWith('sw.js') || filePath.endsWith('manifest.webmanifest')) {
            res.setHeader('cache-control', 'no-cache');
          }
        },
      }),
    );
    app.get('*', (req, res) => {
      // Nunca servir SPA 200 para dotfiles/código/config: não vaza conteúdo,
      // mas evita confundir scanners e esconder 404 reais.
      if (/(^|\/)\.[^/]+|\.(?:ts|tsx|js|mjs|json|ya?ml|env|lock)$/i.test(req.path)) {
        res.status(404).type('text').send('Não encontrado.');
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const rawPort = Number(process.env.PORT || 3000);
  const port = Number.isInteger(rawPort) && rawPort >= 0 && rawPort <= 65535 ? rawPort : 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Strike War Team 2 Beta listening on http://0.0.0.0:${port}`);
  });
}

startServer();
