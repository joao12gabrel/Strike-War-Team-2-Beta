import { HEALTH_STATIONS, STATIC_COLLIDERS, WAYPOINTS } from './mapData';
import { getZoneLabel, hasLineOfSight, raycastEnvironment } from './rules';
import type { DifficultyId, SmokeCloudZone, TeamId, Vec3, Waypoint, WeaponId } from './types';

/**
 * IA dos bots (azul e vermelho, simétrica).
 *
 * Princípios:
 * - Sem omnisciência: um bot só sabe o que vê (FOV + LOS + fumo), ouve
 *   (tiros próximos, com incerteza crescente), sente (dano) ou recebe por
 *   rádio da equipa (posição aproximada partilhada). Nunca persegue a
 *   posição exata atual de um inimigo que não viu/ouviu.
 * - Rádio verdadeiro: cada frase de ação é gerada a partir do objetivo/rota
 *   que o bot acabou de assumir (goalWaypointId + pathQueue) ou da ação
 *   deste tick (granada, recarga, contacto). Sem anunciar emboscadas/cercos
 *   que ninguém está a executar.
 * - Nunca parado muito tempo: patrulha/busca contínua por zonas, pausas de
 *   observação curtas e limitadas (cobertura/telhado/ponte), reavaliação
 *   periódica do objetivo e anti-preso em vários estágios.
 * - Coordenação: objetivos já reclamados por colegas são evitados, papéis
 *   ocupam lanes diferentes (oeste/centro/este) e um contacto pode chamar
 *   um colega para cobertura/flanco real (ver assignSupportAction).
 * - Combate humano: tempo de reação, erro de mira que decai, velocidade de
 *   rotação limitada, rajadas com pausas, strafe/cobertura/inclinar/agachar
 *   por fases e salto ocasional com cooldown longo. Sem aimbot, sem burros.
 * - Os mapas Porto/Vila (e os restantes) partilham a mesma arena tática e
 *   grafo de waypoints, por isso as rotas valem para todos. A bazuca nunca
 *   é atribuída a bots (ver spawnAllBots) e a IA recusa dispará-la.
 */

export type BotRole = 'flanker' | 'bridge' | 'breacher' | 'support';

export type BotGoalKind =
  | 'patrol'
  | 'investigate'
  | 'search'
  | 'cover'
  | 'heal'
  | 'flank'
  | 'support'
  | 'retreat';

export type BotRadioActionKind =
  | 'contact'
  | 'advance'
  | 'flank'
  | 'bridge'
  | 'tunnel'
  | 'secret'
  | 'cover'
  | 'retreat'
  | 'heal'
  | 'grenade'
  | 'smoke'
  | 'under_fire'
  | 'teammate_down'
  | 'investigate'
  | 'support'
  | 'reload'
  | 'lost'
  | 'search';

export interface BotRadioAction {
  kind: BotRadioActionKind;
  /** Objetivo real assumido pelo bot quando a frase foi gerada. */
  goalWaypointId?: string;
  zone?: string;
}

export interface BotActorState {
  id: string;
  name: string;
  team: TeamId;
  role: BotRole;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  hp: number;
  armor: number;
  /** Escudo de energia 0..50 (pickup); opcional p/ spawns antigos. */
  shield?: number;
  /** Encostado a cobertura em combate (pose GTA); motor lê p/ animação. */
  inCover?: boolean;
  alive: boolean;
  respawnTimer: number;
  weaponId: WeaponId;
  ammoInMag: number;
  isReloading: boolean;
  reloadTimer: number;
  fireCooldown: number;
  grenadeCooldown: number;
  crouching: boolean;
  sprinting: boolean;
  lean: -1 | 0 | 1;
  currentWaypointId: string;
  targetWaypointId: string;
  pathQueue: string[];
  lastKnownEnemyPos: Vec3 | null;
  lastSeenEnemyTime: number;
  lastSeenEnemyZone: string;
  targetEnemyId: string | null;
  targetAcquiredTime: number;
  burstShotsLeft: number;
  burstPauseTimer: number;
  strafeSign: number;
  strafeSwitchTimer: number;
  underFireTimer: number;
  radioCooldown: number;
  footstepTimer: number;
  stuckTimer?: number;
  escapeSteerSign?: number;
  coverHoldTimer?: number;
  kills: number;
  deaths: number;
  assists?: number;
  headshots?: number;
  shotsFired?: number;
  shotsHit?: number;
  damageDealt: number;
  // --- Estado tático (opcional p/ compatibilidade com spawns/testes) ---
  goalWaypointId?: string;
  goalKind?: BotGoalKind;
  goalSetTime?: number;
  goalDeadline?: number;
  visitedGoals?: string[];
  /** Memória auditiva/rádio: posição aproximada, não exata. */
  heardEnemyPos?: Vec3 | null;
  heardEnemyTime?: number;
  memoryUncertainty?: number;
  memorySource?: 'seen' | 'heard' | 'damaged' | 'radio' | null;
  alertLevel?: number;
  searchQueue?: string[];
  scanTimer?: number;
  reevalTimer?: number;
  decisionTimer?: number;
  progressAnchorX?: number;
  progressAnchorZ?: number;
  progressTimer?: number;
  escapeStage?: number;
  sidestepTimer?: number;
  sidestepSign?: number;
  aimErrorYaw?: number;
  aimErrorPitch?: number;
  lastTargetBearing?: number;
  combatMove?: 'strafe' | 'advance' | 'retreat' | 'cover' | 'peek' | 'hide';
  combatCoverId?: string | null;
  combatCoverTimer?: number;
  peekTimer?: number;
  crouchTimer?: number;
  jumpCooldown?: number;
  sprintBudget?: number;
  lastRadioTime?: number;
  underFireRadioCooldown?: number;
  prevUnderFireTimer?: number;
  pendingRadio?: { text: string; action: BotRadioAction; urgent: boolean } | null;
  investigateStreak?: number;
  goalHoldCount?: number;
}

export interface BotPerceptionTarget {
  id: string;
  x: number;
  y: number;
  z: number;
  alive: boolean;
  crouching: boolean;
  team: TeamId;
  /** Velocidade horizontal aproximada (m/s), se conhecida. */
  speed?: number;
  sprinting?: boolean;
  firing?: boolean;
}

export interface BotTeammateInfo {
  id: string;
  x: number;
  y: number;
  z: number;
  alive: boolean;
  role?: BotRole;
  goalWaypointId?: string;
}

export interface BotTeamContext {
  teammates?: BotTeammateInfo[];
}

export interface BotTickResult {
  wantsFire: boolean;
  aimDir: Vec3;
  wantsGrenade: boolean;
  wantsSmokeGrenade: boolean;
  grenadeTarget: Vec3 | null;
  radioText: string | null;
  /** Ação real correspondente a radioText (testável / coordenação). */
  radioAction: BotRadioAction | null;
  moveDir: { x: number; z: number };
  speedMultiplier: number;
  wantsJump: boolean;
  wantsReload: boolean;
}

const WAYPOINT_MAP = new Map<string, Waypoint>(WAYPOINTS.map((w) => [w.id, w]));
const MAG_SIZE: Partial<Record<WeaponId, number>> = {
  vk7: 60,
  m870: 36,
  awpx: 30,
  mpx9: 45,
  scarh: 32,
};

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Personalidade estável por bot: mesma identidade, comportamento variado. */
function hash01(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

function personality(bot: BotActorState): { aggression: number; caution: number } {
  const a = hash01(`${bot.id}:aggro`);
  const c = hash01(`${bot.id}:caution`);
  const roleAggro = bot.role === 'breacher' ? 0.18 : bot.role === 'flanker' ? 0.1 : bot.role === 'support' ? -0.12 : 0;
  return {
    aggression: clamp(0.35 + a * 0.5 + roleAggro, 0.05, 0.98),
    caution: clamp(0.3 + c * 0.55 + (bot.role === 'support' || bot.role === 'bridge' ? 0.12 : 0), 0.05, 0.98),
  };
}

export function findNearestWaypoint(pos: Vec3): Waypoint {
  let best = WAYPOINTS[0];
  let bestDist = Infinity;
  for (const w of WAYPOINTS) {
    const d = Math.hypot(w.x - pos.x, (w.y - pos.y) * 1.5, w.z - pos.z);
    if (d < bestDist) {
      bestDist = d;
      best = w;
    }
  }
  return best;
}

function findBestCoverWaypoint(pos: Vec3, threatPos: Vec3, excludeId?: string): Waypoint | null {
  let best: Waypoint | null = null;
  let bestScore = Infinity;
  for (const w of WAYPOINTS) {
    if (!w.isCover && !w.isTunnel && !w.isUnderpass) continue;
    if (w.id === excludeId) continue;
    if (Math.abs(w.y - pos.y) > 1.6) continue;
    const d = Math.hypot(w.x - pos.x, w.z - pos.z);
    if (d < 2.5 || d > 30) continue;
    const exposed = hasLineOfSight(
      { x: w.x, y: w.y + 1.15, z: w.z },
      { x: threatPos.x, y: threatPos.y + 1.38, z: threatPos.z },
      STATIC_COLLIDERS,
      [],
    );
    const score = d + (exposed ? 26 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = w;
    }
  }
  return best;
}

const pathCache = new Map<string, string[]>();

/** Colliders mudam por mapa/seed: o motor limpa a cache ao trocar o mundo. */
export function clearBotPathCache(): void {
  pathCache.clear();
}

export function computeWaypointPath(startId: string, goalId: string): string[] {
  if (startId === goalId) return [goalId];
  const cacheKey = `${startId}>${goalId}`;
  const cached = pathCache.get(cacheKey);
  if (cached) return [...cached];

  const dist = new Map<string, number>([[startId, 0]]);
  const parent = new Map<string, string>();
  const unvisited = new Set<string>(WAYPOINTS.map((w) => w.id));

  while (unvisited.size > 0) {
    let cur: string | null = null;
    let curDist = Infinity;
    for (const id of unvisited) {
      const d = dist.get(id) ?? Infinity;
      if (d < curDist) {
        curDist = d;
        cur = id;
      }
    }
    if (!cur || curDist === Infinity || cur === goalId) break;
    unvisited.delete(cur);

    const wp = WAYPOINT_MAP.get(cur);
    if (!wp) continue;
    for (const nextId of wp.neighbors) {
      if (!unvisited.has(nextId)) continue;
      const nWp = WAYPOINT_MAP.get(nextId);
      if (!nWp) continue;
      const edgeLen = Math.hypot(nWp.x - wp.x, (nWp.y - wp.y) * 1.4, nWp.z - wp.z);
      let penalty = 0;
      if (Math.abs(wp.y - nWp.y) < 0.8) {
        const clear = hasLineOfSight(
          { x: wp.x, y: wp.y + 1.05, z: wp.z },
          { x: nWp.x, y: nWp.y + 1.05, z: nWp.z },
          STATIC_COLLIDERS,
          [],
        );
        if (!clear) penalty = 500;
      }
      const alt = curDist + edgeLen + penalty;
      if (alt < (dist.get(nextId) ?? Infinity)) {
        dist.set(nextId, alt);
        parent.set(nextId, cur);
      }
    }
  }

  let path: string[];
  if (!parent.has(goalId)) {
    path = [goalId];
  } else {
    path = [];
    let step: string | undefined = goalId;
    while (step && step !== startId) {
      path.unshift(step);
      step = parent.get(step);
    }
  }
  pathCache.set(cacheKey, [...path]);
  return path;
}

// ---------------------------------------------------------------------------
// Memória: visto / ouvido / dano / rádio, sempre com idade e incerteza.
// ---------------------------------------------------------------------------

export interface BotMemory {
  pos: Vec3;
  ageSec: number;
  uncertainty: number;
  source: 'seen' | 'heard' | 'damaged' | 'radio';
  zone: string;
}

export function effectiveMemory(bot: BotActorState, nowSec: number): BotMemory | null {
  const candidates: BotMemory[] = [];
  if (bot.lastKnownEnemyPos && bot.lastSeenEnemyTime > -50) {
    const age = nowSec - bot.lastSeenEnemyTime;
    if (age < 13) {
      candidates.push({
        pos: bot.lastKnownEnemyPos,
        ageSec: age,
        // O inimigo move-se: a incerteza cresce com o tempo sem o ver.
        uncertainty: 1.2 + age * 1.05,
        source: bot.memorySource === 'damaged' ? 'damaged' : 'seen',
        zone: bot.lastSeenEnemyZone || getZoneLabel(bot.lastKnownEnemyPos.x, bot.lastKnownEnemyPos.y, bot.lastKnownEnemyPos.z),
      });
    }
  }
  if (bot.heardEnemyPos && (bot.heardEnemyTime ?? -100) > -50) {
    const age = nowSec - (bot.heardEnemyTime ?? 0);
    if (age < 11) {
      candidates.push({
        pos: bot.heardEnemyPos,
        ageSec: age,
        uncertainty: (bot.memoryUncertainty ?? 6) + age * 0.8,
        source: bot.memorySource === 'radio' ? 'radio' : 'heard',
        zone: getZoneLabel(bot.heardEnemyPos.x, bot.heardEnemyPos.y, bot.heardEnemyPos.z),
      });
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.ageSec + a.uncertainty * 0.35 - (b.ageSec + b.uncertainty * 0.35));
  return candidates[0];
}

function clearMemory(bot: BotActorState): void {
  bot.lastKnownEnemyPos = null;
  bot.heardEnemyPos = null;
  bot.memorySource = null;
  bot.memoryUncertainty = 0;
  bot.targetEnemyId = null;
}

/**
 * O bot ouviu um tiro. Alcance maior em aberto, menor através de paredes;
 * a posição guardada é aproximada (incerteza cresce com a distância) e
 * nunca substitui um contacto visual fresco.
 */
export function notifyBotHeardShot(
  bot: BotActorState,
  shotPos: Vec3,
  shooterTeam: TeamId,
  nowSec: number,
  loudness = 1,
): boolean {
  if (!bot.alive || shooterTeam === bot.team) return false;
  const dist = Math.hypot(shotPos.x - bot.x, shotPos.z - bot.z);
  const open = hasLineOfSight(
    { x: bot.x, y: bot.y + 1.5, z: bot.z },
    { x: shotPos.x, y: shotPos.y + 1.4, z: shotPos.z },
    STATIC_COLLIDERS,
    [],
  );
  const hearingRadius = (open ? 52 : 30) * loudness;
  if (dist > hearingRadius) return false;
  if (bot.lastKnownEnemyPos && nowSec - bot.lastSeenEnemyTime < 1.6) return false;
  if (bot.heardEnemyPos && nowSec - (bot.heardEnemyTime ?? -100) < 2.2) {
    const prevDist = Math.hypot(bot.heardEnemyPos.x - bot.x, bot.heardEnemyPos.z - bot.z);
    if (dist > prevDist + 7) {
      bot.alertLevel = Math.max(bot.alertLevel ?? 0, 0.6);
      return false; // mantém a ameaça ouvida mais próxima
    }
  }
  const uncertainty = 2.5 + dist * 0.22 + (open ? 0 : 3.5);
  // Sem linha de vista, o bot ouve a zona — não a posição exata através da parede.
  const jitter = open ? 0 : uncertainty * 0.45;
  const ang = Math.random() * Math.PI * 2;
  bot.heardEnemyPos = { x: shotPos.x + Math.cos(ang) * jitter, y: shotPos.y, z: shotPos.z + Math.sin(ang) * jitter };
  bot.heardEnemyTime = nowSec;
  bot.memoryUncertainty = uncertainty;
  bot.memorySource = 'heard';
  bot.alertLevel = Math.max(bot.alertLevel ?? 0, dist < 18 ? 1 : 0.65);
  return true;
}

/** Alerta de equipa (rádio/companheiro abatido): posição aproximada. */
export function notifyBotAlert(bot: BotActorState, pos: Vec3, nowSec: number, uncertainty = 10): void {
  if (!bot.alive) return;
  if (bot.lastKnownEnemyPos && nowSec - bot.lastSeenEnemyTime < 1.6) return;
  bot.heardEnemyPos = { ...pos };
  bot.heardEnemyTime = nowSec;
  bot.memoryUncertainty = uncertainty;
  bot.memorySource = 'radio';
  bot.alertLevel = Math.max(bot.alertLevel ?? 0, 0.8);
}

// ---------------------------------------------------------------------------
// Lanes, lados e descrição verdadeira da rota
// ---------------------------------------------------------------------------

type Lane = 'west' | 'center' | 'east';

function laneOf(wp: Waypoint): Lane {
  if (wp.x < -14) return 'west';
  if (wp.x > 20) return 'east';
  return 'center';
}

/** Esquerda/direita do ponto de vista de quem avança a partir da sua base. */
function sideWord(bot: BotActorState, lane: Lane): string {
  if (lane === 'center') return 'pelo centro';
  const westIsLeft = bot.team === 'blue'; // azul avança para norte
  if (lane === 'west') return westIsLeft ? 'pela esquerda' : 'pela direita';
  return westIsLeft ? 'pela direita' : 'pela esquerda';
}

export interface RouteDescription {
  kind: BotRadioActionKind;
  phrase: string;
}

/** Descreve a rota que o bot vai mesmo percorrer (path + objetivo). */
export function describeRoute(bot: BotActorState, pathIds: string[], goalId: string): RouteDescription {
  const ids = [...pathIds, goalId];
  const wps = ids.map((id) => WAYPOINT_MAP.get(id)).filter((w): w is Waypoint => !!w);
  const goal = WAYPOINT_MAP.get(goalId);
  const lane = goal ? laneOf(goal) : 'center';
  const side = sideWord(bot, lane);
  if (ids.some((id) => id.startsWith('secret_'))) {
    // Rota oeste discreta: verdadeira sem entregar a passagem secreta.
    if (lane === 'west') return { kind: 'secret', phrase: `${side}, pelo flanco oeste, em silêncio` };
    return { kind: 'secret', phrase: `a sair do flanco oeste, ${side}` };
  }
  if (wps.some((w) => w.isBridge)) return { kind: 'bridge', phrase: 'pela Ponte' };
  if (wps.some((w) => w.isUnderpass)) return { kind: 'tunnel', phrase: 'pelo subterrâneo' };
  if (wps.some((w) => w.isTunnel)) return { kind: 'tunnel', phrase: 'pelo Túnel' };
  if (goal?.isRooftop) return { kind: 'advance', phrase: `para o telhado, ${side}` };
  if (lane === 'east') return { kind: 'flank', phrase: `${side}, pela Praça Este` };
  if (lane === 'west') return { kind: 'flank', phrase: `${side}, pelo Beco Oeste` };
  return { kind: 'advance', phrase: 'pela Rua Central' };
}

// ---------------------------------------------------------------------------
// Escolha de objetivo: pontuação por papel/lane/novidade/coordenação
// ---------------------------------------------------------------------------

export interface BotGoalChoice {
  waypointId: string;
  kind: BotGoalKind;
}

const SECRET_GOALS = new Set(['secret_entry', 'secret_exit']);
const NON_GOAL_IDS = new Set([
  'blue_base',
  'red_base',
  'secret_mid_s',
  'secret_mid_n',
  'secret_north',
  'secret_exit_lane',
  'underpass_mid',
]);

export function chooseBotGoal(
  bot: BotActorState,
  enemies: Array<{ x: number; y: number; z: number; alive: boolean }>,
  readyHealthStations: Vec3[] = HEALTH_STATIONS,
  nowSec = 0,
  context: BotTeamContext = {},
  rng: () => number = Math.random,
): BotGoalChoice {
  const pers = personality(bot);
  const mem = effectiveMemory(bot, nowSec);
  const teammates = (context.teammates ?? []).filter((t) => t.alive && t.id !== bot.id);
  const claimed = new Set(teammates.map((t) => t.goalWaypointId).filter(Boolean) as string[]);

  // 1) Ferido: posto de saúde pronto (recuo real, anunciado como tal).
  if (bot.hp < 52 && readyHealthStations.length > 0 && (bot.hp < 42 || bot.underFireTimer <= 0.3)) {
    let bestMed = readyHealthStations[0];
    let bestDist = Infinity;
    for (const hs of readyHealthStations) {
      const d = Math.hypot(hs.x - bot.x, hs.y - bot.y, hs.z - bot.z);
      if (d < bestDist) {
        bestDist = d;
        bestMed = hs;
      }
    }
    return { waypointId: findNearestWaypoint(bestMed).id, kind: 'heal' };
  }

  // 2) Sob fogo / muito ferido com ameaça conhecida: cobertura que quebra LOS.
  if ((bot.underFireTimer > 0.35 || bot.hp < 40) && mem) {
    const cover = findBestCoverWaypoint({ x: bot.x, y: bot.y, z: bot.z }, mem.pos, bot.goalWaypointId);
    if (cover) return { waypointId: cover.id, kind: bot.hp < 40 ? 'retreat' : 'cover' };
  }

  // 3) Memória fresca (vista/ouvida/rádio): investigar a zona, não o ponto
  //    exato — candidato num anel em volta da posição estimada. Um tiro
  //    ouvido muito longe não faz a equipa toda convergir: vira alerta e
  //    viés de patrulha para essa lane (abaixo).
  const memDist = mem ? Math.hypot(mem.pos.x - bot.x, mem.pos.z - bot.z) : Infinity;
  const memActionable =
    !!mem &&
    (mem.source !== 'heard' || memDist < 42) &&
    !(mem.source === 'heard' && (bot.investigateStreak ?? 0) >= 2);
  if (mem && memActionable && mem.ageSec < 10 && bot.hp >= 40) {
    let best: Waypoint | null = null;
    let bestScore = -Infinity;
    for (const w of WAYPOINTS) {
      if (NON_GOAL_IDS.has(w.id)) continue;
      const dMem = Math.hypot(w.x - mem.pos.x, w.z - mem.pos.z);
      if (dMem > mem.uncertainty + 16) continue;
      const dBot = Math.hypot(w.x - bot.x, w.z - bot.z);
      if (dBot < 4) continue;
      let score = -Math.abs(dMem - clamp(mem.uncertainty, 3, 11)) * 1.4 - dBot * 0.22 + rng() * 5;
      if (w.isCover) score += 4;
      if (claimed.has(w.id)) score -= 60;
      if ((bot.visitedGoals ?? []).includes(w.id)) score -= 7;
      if (score > bestScore) {
        bestScore = score;
        best = w;
      }
    }
    if (best) return { waypointId: best.id, kind: 'investigate' };
  }

  // 4) Patrulha/busca pontuada. NOTA: `enemies` só serve para saber se há
  //    partida ativa — as posições NÃO são usadas (sem omnisciência).
  void enemies;
  const alert = (bot.alertLevel ?? 0) > 0.3 || bot.underFireTimer > 0;
  const visitedLanes = { west: 0, center: 0, east: 0 } as Record<Lane, number>;
  for (const id of bot.visitedGoals ?? []) {
    const w = WAYPOINT_MAP.get(id);
    if (w) visitedLanes[laneOf(w)]++;
  }
  // Lane preferida roda com o histórico: flanker alterna oeste/este,
  // breacher centro/este, support este/centro — a equipa cobre o mapa.
  const preferredLane: Lane =
    bot.role === 'flanker'
      ? visitedLanes.west <= visitedLanes.east
        ? 'west'
        : 'east'
      : bot.role === 'breacher'
        ? visitedLanes.east <= visitedLanes.center
          ? 'east'
          : 'center'
        : bot.role === 'support'
          ? visitedLanes.east <= visitedLanes.center
            ? 'east'
            : 'center'
          : 'center';
  const memLane: Lane | null = mem && !memActionable ? (mem.pos.x < -14 ? 'west' : mem.pos.x > 20 ? 'east' : 'center') : null;
  let best: Waypoint = WAYPOINTS[0];
  let bestScore = -Infinity;
  for (const w of WAYPOINTS) {
    if (NON_GOAL_IDS.has(w.id)) continue;
    if (w.isRooftop && bot.role !== 'bridge' && bot.role !== 'support' && bot.weaponId !== 'awpx') continue;
    const dist = Math.hypot(w.x - bot.x, w.z - bot.z);
    if (dist < 9) continue;
    const lane = laneOf(w);
    // Progresso para o lado inimigo (azul: z decrescente; vermelho: crescente).
    const progress = bot.team === 'blue' ? (44 - w.z) / 88 : (w.z + 44) / 88;
    let score = rng() * (15 - pers.aggression * 5);
    score += progress * (9 + pers.aggression * 11);
    // Procurar também o próprio lado de vez em quando (flancos inimigos),
    // sobretudo quando está alerta: evita marchas sempre iguais.
    if (alert && progress < 0.45) score += 4.5;
    score -= Math.abs(dist - 38) * 0.14;
    if (dist > 78) score -= (dist - 78) * 0.25;
    if ((bot.visitedGoals ?? []).includes(w.id)) score -= 15;
    if (w.id === bot.goalWaypointId) score -= 18;
    if (claimed.has(w.id)) score -= 70;
    for (const t of teammates) {
      const dt2 = Math.hypot(w.x - t.x, w.z - t.z);
      if (dt2 < 10) score -= 11;
      else if (dt2 < 18) score -= 4;
      // Support mantém-se a distância de apoio de um colega, sem colar.
      if (bot.role === 'support' && dt2 >= 13 && dt2 <= 30) score += 2.2;
    }
    if (w.isCover) score += alert ? 3.5 : 1.2;
    if (lane === preferredLane) score += 4;
    score -= visitedLanes[lane] * 2.4;
    if (memLane && lane === memLane) score += 4.5;
    if (bot.role === 'flanker') {
      if (lane !== 'center') score += 7.5;
      if (SECRET_GOALS.has(w.id)) {
        // Passagem secreta: ocasional e só para o extremo oposto, para a
        // rota atravessar mesmo a passagem (Dijkstra confirma no path).
        const farEnd = bot.team === 'blue' ? 'secret_exit' : 'secret_entry';
        score += w.id === farEnd ? (rng() < 0.3 ? 17 : -6) : -20;
      }
    } else if (SECRET_GOALS.has(w.id)) {
      score -= bot.role === 'support' && rng() < 0.08 ? -2 : 22;
    }
    if (bot.role === 'bridge') {
      if (w.isBridge || w.isRooftop) score += 9;
      else if (lane === 'center') score += 4;
    }
    if (bot.role === 'breacher') {
      if (w.id.startsWith('house_') || lane === 'center') score += 6;
      if (lane === 'east') score += 3;
    }
    if (bot.role === 'support') {
      if (w.isCover) score += 3;
      if (progress > 0.82) score -= 5; // não se atira sozinho para a base inimiga
    }
    if (bot.weaponId === 'm870' || bot.weaponId === 'mpx9') {
      if (w.isTunnel || w.id.startsWith('house_')) score += 5;
      if (w.isBridge || w.isRooftop) score -= 6;
    }
    if (bot.weaponId === 'awpx') {
      if (w.isRooftop || w.isBridge) score += 9;
      if (w.isTunnel) score -= 9;
    }
    if ((bot.hp < 65 || alert) && (w.isBridge || w.isRooftop)) score -= 4 * pers.caution;
    if (score > bestScore) {
      bestScore = score;
      best = w;
    }
  }
  const kind: BotGoalKind =
    bot.role === 'flanker' && laneOf(best) !== 'center' ? 'flank' : 'patrol';
  return { waypointId: best.id, kind };
}

/** Compatibilidade: devolve só o waypoint (sem omnisciência, ver acima). */
export function chooseStrategicGoalWaypoint(
  bot: BotActorState,
  enemies: Array<{ x: number; y: number; z: number; alive: boolean }>,
  readyHealthStations: Vec3[] = HEALTH_STATIONS,
  nowSec = 0,
  context: BotTeamContext = {},
): string {
  return chooseBotGoal(bot, enemies, readyHealthStations, nowSec, context).waypointId;
}

// ---------------------------------------------------------------------------
// Atribuição de objetivos + rádio derivado da ação
// ---------------------------------------------------------------------------

function goalRadioText(bot: BotActorState, choice: BotGoalChoice, pathIds: string[]): { text: string; action: BotRadioAction } {
  const goal = WAYPOINT_MAP.get(choice.waypointId);
  const zone = goal?.zone ?? 'zona';
  const route = describeRoute(bot, pathIds, choice.waypointId);
  switch (choice.kind) {
    case 'heal':
      return {
        text: `Estou ferido, a recuar para o posto de saúde ${route.phrase}.`,
        action: { kind: 'heal', goalWaypointId: choice.waypointId, zone },
      };
    case 'retreat':
      return {
        text: `A recuar para cobertura em ${zone}.`,
        action: { kind: 'retreat', goalWaypointId: choice.waypointId, zone },
      };
    case 'cover':
      return {
        text: `A tomar cobertura em ${zone}.`,
        action: { kind: 'cover', goalWaypointId: choice.waypointId, zone },
      };
    case 'investigate': {
      const variants = [
        `A verificar ${zone}, ${route.phrase}.`,
        `Vou confirmar ${zone}, ${route.phrase}.`,
        `A investigar ${zone} agora, ${route.phrase}.`,
      ];
      return {
        text: variants[Math.floor(hash01(`${bot.id}:${choice.waypointId}:${bot.visitedGoals?.length ?? 0}`) * variants.length)],
        action: { kind: 'investigate', goalWaypointId: choice.waypointId, zone },
      };
    }
    case 'search':
      return {
        text: `A vasculhar ${zone}.`,
        action: { kind: 'search', goalWaypointId: choice.waypointId, zone },
      };
    case 'support':
      return {
        text: `A avançar para cobrir ${zone}, ${route.phrase}.`,
        action: { kind: 'support', goalWaypointId: choice.waypointId, zone },
      };
    case 'flank':
      return {
        text: `A flanquear ${route.phrase} para ${zone}.`,
        action: { kind: route.kind === 'advance' ? 'flank' : route.kind, goalWaypointId: choice.waypointId, zone },
      };
    default: {
      const variants = [
        `A avançar ${route.phrase} para ${zone}.`,
        `A caminho de ${zone}, ${route.phrase}.`,
        `Vou para ${zone}, ${route.phrase}.`,
      ];
      return {
        text: variants[Math.floor(hash01(`${bot.id}:${choice.waypointId}:${bot.visitedGoals?.length ?? 0}`) * variants.length)],
        action: { kind: route.kind, goalWaypointId: choice.waypointId, zone },
      };
    }
  }
}

const GOAL_RADIO_CHANCE: Record<BotGoalKind, number> = {
  patrol: 0.34,
  flank: 0.55,
  investigate: 0.62,
  search: 0.3,
  cover: 0.5,
  heal: 0.42,
  support: 0.8,
  retreat: 0.55,
};

export function assignBotGoal(
  bot: BotActorState,
  choice: BotGoalChoice,
  nowSec: number,
  opts: { announce?: boolean; forceAnnounce?: boolean; rng?: () => number } = {},
): void {
  const rng = opts.rng ?? Math.random;
  const startWp = findNearestWaypoint({ x: bot.x, y: bot.y, z: bot.z });
  bot.currentWaypointId = startWp.id;
  bot.goalWaypointId = choice.waypointId;
  bot.goalKind = choice.kind;
  bot.investigateStreak =
    choice.kind === 'investigate' ? (bot.investigateStreak ?? 0) + 1 : choice.kind === 'search' ? bot.investigateStreak : 0;
  bot.goalSetTime = nowSec;
  const goal = WAYPOINT_MAP.get(choice.waypointId);
  const dist = goal ? Math.hypot(goal.x - bot.x, goal.z - bot.z) : 30;
  bot.goalDeadline = nowSec + clamp(dist / 3.0, 9, 26);
  bot.pathQueue = computeWaypointPath(startWp.id, choice.waypointId);
  bot.targetWaypointId = bot.pathQueue.shift() ?? choice.waypointId;
  bot.visitedGoals = [...(bot.visitedGoals ?? []).filter((id) => id !== choice.waypointId), choice.waypointId].slice(-6);
  bot.progressAnchorX = bot.x;
  bot.progressAnchorZ = bot.z;
  bot.progressTimer = 0;
  bot.escapeStage = 0;
  bot.sidestepTimer = 0;
  bot.scanTimer = 0;
  bot.goalHoldCount = 0;
  if (choice.kind !== 'search') bot.searchQueue = [];
  bot.reevalTimer = 2.4 + rng() * 1.8;

  if (opts.announce !== false && (opts.forceAnnounce || rng() < GOAL_RADIO_CHANCE[choice.kind])) {
    const { text, action } = goalRadioText(bot, choice, [bot.targetWaypointId, ...bot.pathQueue]);
    bot.pendingRadio = { text, action, urgent: choice.kind === 'retreat' };
  }
}

/**
 * Chama um colega para uma ação real de apoio/investigação/cobertura em
 * volta de um foco (contacto, companheiro abatido, granada a chegar).
 * Devolve o texto de rádio verdadeiro ou null se o bot não pode (em
 * combate visual fresco, muito ferido ou já a tratar de outra coisa urgente).
 */
export function assignSupportAction(
  bot: BotActorState,
  focusPos: Vec3,
  nowSec: number,
  kind: 'support' | 'investigate' | 'cover' = 'support',
): { text: string; action: BotRadioAction } | null {
  if (!bot.alive || bot.hp < 40) return null;
  if (bot.targetEnemyId && nowSec - bot.lastSeenEnemyTime < 1.6) return null;
  if (bot.goalKind === 'heal' || bot.goalKind === 'retreat') return null;

  let best: Waypoint | null = null;
  let bestScore = -Infinity;
  for (const w of WAYPOINTS) {
    if (NON_GOAL_IDS.has(w.id) || SECRET_GOALS.has(w.id)) continue;
    const dFocus = Math.hypot(w.x - focusPos.x, w.z - focusPos.z);
    if (kind === 'cover') {
      if (!w.isCover) continue;
      if (dFocus < 6) continue; // afastar-se do perigo, não para cima dele
    } else if (dFocus < 5 || dFocus > 26) {
      continue; // ângulo de cobertura/investigação, não o ponto exato
    }
    const dBot = Math.hypot(w.x - bot.x, w.z - bot.z);
    if (dBot < 4 || dBot > 70) continue;
    let score = -dBot * 0.55 - Math.abs(dFocus - 13) * 0.8 + Math.random() * 4;
    if (w.isCover) score += 5;
    if (
      kind === 'support' &&
      hasLineOfSight({ x: w.x, y: w.y + 1.4, z: w.z }, { x: focusPos.x, y: focusPos.y + 1.3, z: focusPos.z }, STATIC_COLLIDERS, [])
    ) {
      score += 7; // consegue mesmo cobrir esse ângulo
    }
    if (kind === 'cover') {
      const exposed = hasLineOfSight(
        { x: w.x, y: w.y + 1.15, z: w.z },
        { x: focusPos.x, y: focusPos.y + 1.4, z: focusPos.z },
        STATIC_COLLIDERS,
        [],
      );
      if (!exposed) score += 9;
    }
    if (score > bestScore) {
      bestScore = score;
      best = w;
    }
  }
  if (!best) return null;
  notifyBotAlert(bot, focusPos, nowSec, kind === 'investigate' ? 9 : 12);
  assignBotGoal(bot, { waypointId: best.id, kind }, nowSec, { announce: false });
  const { text, action } = goalRadioText(bot, { waypointId: best.id, kind }, [bot.targetWaypointId, ...bot.pathQueue]);
  bot.radioCooldown = Math.max(bot.radioCooldown, 6);
  bot.lastRadioTime = nowSec;
  return { text, action };
}

export function resetBotAIState(bot: BotActorState, nowSec = 0): void {
  clearMemory(bot);
  bot.lastSeenEnemyTime = -100;
  bot.lastSeenEnemyZone = '';
  bot.targetAcquiredTime = -100;
  bot.goalWaypointId = undefined;
  bot.goalKind = undefined;
  bot.goalSetTime = nowSec;
  bot.goalDeadline = 0;
  bot.pathQueue = [];
  bot.searchQueue = [];
  bot.scanTimer = 0;
  bot.alertLevel = 0;
  bot.stuckTimer = 0;
  bot.escapeStage = 0;
  bot.sidestepTimer = 0;
  bot.coverHoldTimer = 0;
  bot.aimErrorYaw = 0;
  bot.aimErrorPitch = 0;
  bot.combatMove = undefined;
  bot.combatCoverId = null;
  bot.pendingRadio = null;
  bot.investigateStreak = 0;
  bot.underFireTimer = 0;
  bot.sprintBudget = 5 + hash01(bot.id) * 4;
}

// ---------------------------------------------------------------------------
// Dificuldade
// ---------------------------------------------------------------------------

export function getDifficultyTuning(diff: DifficultyId) {
  if (diff === 'recruta') {
    return {
      reactionDelay: 0.92,
      aimJitter: 0.075,
      aimError: 0.085,
      trackingRate: 1.7,
      turnRate: 2.5,
      fovDeg: 104,
      hearingScale: 0.85,
      memorySec: 9,
      fireRateScale: 2.5,
      grenadeChance: 0.1,
      smokeChance: 0.1,
      botDamageMult: 0.3,
      burstSize: 2,
      burstPause: 1.55,
    };
  }
  if (diff === 'veterano') {
    return {
      reactionDelay: 0.37,
      aimJitter: 0.024,
      aimError: 0.034,
      trackingRate: 3.4,
      turnRate: 4.5,
      fovDeg: 128,
      hearingScale: 1.12,
      memorySec: 13,
      fireRateScale: 1.45,
      grenadeChance: 0.24,
      smokeChance: 0.2,
      botDamageMult: 0.6,
      burstSize: 4,
      burstPause: 0.8,
    };
  }
  return {
    reactionDelay: 0.6,
    aimJitter: 0.048,
    aimError: 0.056,
    trackingRate: 2.5,
    turnRate: 3.5,
    fovDeg: 116,
    hearingScale: 1.0,
    memorySec: 11,
    fireRateScale: 1.9,
    grenadeChance: 0.17,
    smokeChance: 0.15,
    botDamageMult: 0.42,
    burstSize: 3,
    burstPause: 1.15,
  };
}

// ---------------------------------------------------------------------------
// Tick principal
// ---------------------------------------------------------------------------

function weaponBand(weaponId: WeaponId): { min: number; max: number; ideal: number } {
  switch (weaponId) {
    case 'm870':
      return { min: 0, max: 22, ideal: 9 };
    case 'mpx9':
      return { min: 0, max: 42, ideal: 16 };
    case 'vk7':
      return { min: 0, max: 58, ideal: 24 };
    case 'scarh':
      return { min: 6, max: 78, ideal: 32 };
    case 'awpx':
      return { min: 14, max: 120, ideal: 42 };
    default:
      return { min: 0, max: 0, ideal: 0 }; // bazuca: bots não usam
  }
}

export function stepBotAI(
  bot: BotActorState,
  dt: number,
  nowSec: number,
  allTargets: BotPerceptionTarget[],
  difficulty: DifficultyId,
  smokeClouds: SmokeCloudZone[] = [],
  readyHealthStations: Vec3[] = HEALTH_STATIONS,
  context: BotTeamContext = {},
): BotTickResult {
  const tuning = getDifficultyTuning(difficulty);
  const pers = personality(bot);
  bot.fireCooldown = Math.max(0, bot.fireCooldown - dt);
  bot.grenadeCooldown = Math.max(0, bot.grenadeCooldown - dt);
  bot.prevUnderFireTimer = bot.underFireTimer;
  bot.underFireTimer = Math.max(0, bot.underFireTimer - dt);
  bot.radioCooldown = Math.max(0, bot.radioCooldown - dt);
  bot.burstPauseTimer = Math.max(0, bot.burstPauseTimer - dt);
  bot.coverHoldTimer = Math.max(0, (bot.coverHoldTimer ?? 0) - dt);
  bot.jumpCooldown = Math.max(0, (bot.jumpCooldown ?? 0) - dt);
  bot.underFireRadioCooldown = Math.max(0, (bot.underFireRadioCooldown ?? 0) - dt);
  bot.alertLevel = Math.max(0, (bot.alertLevel ?? 0) - dt * 0.045);
  bot.decisionTimer = (bot.decisionTimer ?? 0) - dt;
  const decisionTick = bot.decisionTimer <= 0;
  if (decisionTick) bot.decisionTimer = 0.38 + Math.random() * 0.28;

  bot.strafeSwitchTimer -= dt;
  if (bot.strafeSwitchTimer <= 0) {
    bot.strafeSign = Math.random() > 0.5 ? 1 : -1;
    bot.strafeSwitchTimer = 0.7 + Math.random() * 1.1;
  }

  let radioText: string | null = null;
  let radioAction: BotRadioAction | null = null;
  const tryRadio = (text: string, action: BotRadioAction, urgent = false): boolean => {
    if (radioText) return false;
    const sinceLast = nowSec - (bot.lastRadioTime ?? -100);
    const minGap = urgent ? 4.2 : 9.5;
    if (sinceLast < minGap || bot.radioCooldown > (urgent ? 2.5 : 0)) return false;
    radioText = text;
    radioAction = action;
    bot.lastRadioTime = nowSec;
    bot.radioCooldown = urgent ? 5.5 : 8.5 + Math.random() * 4;
    return true;
  };

  const eyePos: Vec3 = { x: bot.x, y: bot.y + (bot.crouching ? 1.1 : 1.55), z: bot.z };
  const enemies = allTargets.filter((t) => t.team !== bot.team && t.alive && t.id !== bot.id);
  const teammates = allTargets.filter((t) => t.team === bot.team && t.alive && t.id !== bot.id);
  const aimDir: Vec3 = {
    x: -Math.sin(bot.yaw) * Math.cos(bot.pitch),
    y: Math.sin(bot.pitch),
    z: -Math.cos(bot.yaw) * Math.cos(bot.pitch),
  };
  let wantsFire = false;
  let wantsGrenade = false;
  let wantsSmokeGrenade = false;
  let grenadeTarget: Vec3 | null = null;
  let wantsJump = false;
  let wantsReload = false;

  // --- Perceção: FOV + LOS + distância; periférico vira audição, não mira.
  const fwdX = -Math.sin(bot.yaw);
  const fwdZ = -Math.cos(bot.yaw);
  const halfFov = ((tuning.fovDeg / 2) * Math.PI) / 180 + (bot.alertLevel ?? 0) * 0.22;
  interface Seen {
    target: BotPerceptionTarget;
    dist: number;
    angle: number;
    score: number;
  }
  const seen: Seen[] = [];
  let peripheralCue: BotPerceptionTarget | null = null;
  for (const enemy of enemies) {
    const tp: Vec3 = { x: enemy.x, y: enemy.y + (enemy.crouching ? 1.0 : 1.42), z: enemy.z };
    const dx = tp.x - eyePos.x;
    const dz = tp.z - eyePos.z;
    const dist = Math.hypot(dx, tp.y - eyePos.y, dz);
    const baseDetect = bot.weaponId === 'awpx' ? 82 : bot.weaponId === 'scarh' ? 70 : 60;
    const detectRange = baseDetect * (enemy.crouching ? 0.86 : 1) * (enemy.sprinting ? 1.03 : 1);
    if (dist > detectRange) continue;
    const horiz = Math.max(0.01, Math.hypot(dx, dz));
    const cosAng = clamp((dx / horiz) * fwdX + (dz / horiz) * fwdZ, -1, 1);
    const angle = Math.acos(cosAng);
    const inFov = angle <= halfFov || dist < 4.5;
    if (!inFov) {
      // Passos/tiros ao lado ou atrás: vira-se para investigar, não dispara.
      if (dist < 15 && (enemy.sprinting || enemy.firing || (enemy.speed ?? 0) > 5.5)) {
        peripheralCue = enemy;
      }
      continue;
    }
    if (!hasLineOfSight(eyePos, tp, STATIC_COLLIDERS, smokeClouds)) continue;
    // Prioridade justa: proximidade + ameaça (a disparar / muito perto).
    // O jogador não tem bónus especial.
    let score = dist;
    if (enemy.firing) score -= 13;
    if (dist < 11) score -= (11 - dist) * 1.1;
    if (enemy.id === bot.targetEnemyId) score -= 9; // persistência no alvo
    seen.push({ target: enemy, dist, angle, score });
  }
  seen.sort((a, b) => a.score - b.score);
  const visible = seen[0] ?? null;

  if (!visible && peripheralCue && decisionTick) {
    notifyBotHeardShot(bot, peripheralCue, peripheralCue.team, nowSec, 0.7);
  }

  // Sob fogo (subida do timer = dano novo): avisa e procura cobertura real.
  if (
    bot.underFireTimer > 1.15 &&
    (bot.prevUnderFireTimer ?? 0) <= bot.underFireTimer &&
    (bot.underFireRadioCooldown ?? 0) <= 0
  ) {
    bot.underFireRadioCooldown = 9;
    const zone = getZoneLabel(bot.x, bot.y, bot.z);
    if (!visible && bot.lastKnownEnemyPos) {
      const cover = findBestCoverWaypoint({ x: bot.x, y: bot.y, z: bot.z }, bot.lastKnownEnemyPos);
      if (cover && bot.goalKind !== 'heal') {
        assignBotGoal(bot, { waypointId: cover.id, kind: 'cover' }, nowSec, { announce: false });
        tryRadio(`Sob fogo ${zone}! A tomar cobertura em ${cover.zone}.`, {
          kind: 'under_fire',
          goalWaypointId: cover.id,
          zone,
        }, true);
      }
    }
    if (!radioText) {
      tryRadio(`Sob fogo ${zone}! Preciso de cobertura!`, { kind: 'under_fire', zone }, true);
    }
  }

  // =========================================================================
  // COMBATE VISUAL
  // =========================================================================
  if (visible) {
    const enemy = visible.target;
    const isNewTarget = bot.targetEnemyId !== enemy.id;
    const wasNewSight = nowSec - bot.lastSeenEnemyTime > 5;
    if (isNewTarget || nowSec - bot.lastSeenEnemyTime > 1.25) {
      bot.targetAcquiredTime = nowSec;
      bot.burstShotsLeft = Math.max(1, tuning.burstSize + (Math.random() < 0.35 ? 1 : 0));
      bot.burstPauseTimer = 0;
      // Erro inicial de aquisição: a mira "chega" ao alvo, não nasce nele.
      bot.aimErrorYaw = (Math.random() + Math.random() - 1) * tuning.aimError;
      bot.aimErrorPitch = (Math.random() + Math.random() - 1) * tuning.aimError * 0.6;
      bot.combatMove = undefined;
    }
    bot.lastKnownEnemyPos = { x: enemy.x, y: enemy.y, z: enemy.z };
    bot.lastSeenEnemyTime = nowSec;
    bot.lastSeenEnemyZone = getZoneLabel(enemy.x, enemy.y, enemy.z);
    bot.memorySource = 'seen';
    bot.alertLevel = 1;
    bot.targetEnemyId = enemy.id;
    bot.scanTimer = 0;

    const band = weaponBand(bot.weaponId);
    // Decisão de movimento de combate (ritmo humano, não por frame).
    if (decisionTick || !bot.combatMove) {
      bot.combatCoverTimer = (bot.combatCoverTimer ?? 0) - 0.5;
      if ((bot.combatCoverTimer ?? 0) <= 0) {
        bot.combatCoverTimer = 1.6;
        const cover = findBestCoverWaypoint({ x: bot.x, y: bot.y, z: bot.z }, enemy);
        bot.combatCoverId = cover && Math.hypot(cover.x - bot.x, cover.z - bot.z) < 13 ? cover.id : null;
      }
      const hpLow = bot.hp < 42;
      if (hpLow && bot.combatCoverId) bot.combatMove = 'cover';
      else if (visible.dist > band.max * 0.92) bot.combatMove = 'advance';
      else if (visible.dist < band.min && band.min > 0) bot.combatMove = 'retreat';
      else if (bot.underFireTimer > 0.5 && bot.combatCoverId && Math.random() < 0.55 + pers.caution * 0.3) {
        bot.combatMove = Math.random() < 0.5 ? 'peek' : 'cover';
        bot.peekTimer = 0.7 + Math.random() * 0.8;
      } else if (visible.dist > band.ideal * 1.45 && Math.random() < 0.4 + pers.aggression * 0.4) {
        bot.combatMove = 'advance';
      } else if (hpLow && Math.random() < 0.6) bot.combatMove = 'retreat';
      else bot.combatMove = 'strafe';
      // Salto ocasional útil: atravessar aberto sob fogo / fugir de rajada.
      if (
        bot.underFireTimer > 0.4 &&
        !bot.combatCoverId &&
        (bot.jumpCooldown ?? 0) <= 0 &&
        Math.random() < 0.16
      ) {
        wantsJump = true;
        bot.jumpCooldown = 5 + Math.random() * 3.5;
      }
    }
    bot.peekTimer = Math.max(0, (bot.peekTimer ?? 0) - dt);
    if ((bot.combatMove === 'peek' || bot.combatMove === 'hide') && (bot.peekTimer ?? 0) <= 0) {
      bot.combatMove = bot.combatMove === 'peek' ? 'hide' : 'peek';
      bot.peekTimer = bot.combatMove === 'hide' ? 0.5 + Math.random() * 0.7 : 0.8 + Math.random() * 0.9;
    }

    if (wasNewSight) {
      const zone = bot.lastSeenEnemyZone;
      const actionText =
        bot.combatMove === 'advance'
          ? 'A avançar para ele!'
          : bot.combatMove === 'cover' || bot.combatMove === 'hide'
            ? 'A tomar cobertura e a disparar!'
            : bot.combatMove === 'retreat'
              ? 'A recuar a disparar!'
              : 'A abrir fogo!';
      tryRadio(`Contacto ${zone}! ${actionText}`, { kind: 'contact', zone }, true);
    }

    // Mira: rotação limitada + erro que decai; alvo a strafar mantém erro.
    const targetY = enemy.y + (enemy.crouching ? 1.0 : 1.38);
    const dx = enemy.x - eyePos.x;
    const dy = targetY - eyePos.y;
    const dz = enemy.z - eyePos.z;
    const horizDist = Math.max(0.01, Math.hypot(dx, dz));
    const targetYaw = Math.atan2(-dx, -dz);
    const targetPitch = Math.atan2(dy, horizDist);
    const yawDiff = angleDiff(targetYaw, bot.yaw);
    const maxTurn = tuning.turnRate * dt;
    bot.yaw += clamp(yawDiff, -maxTurn, maxTurn);
    bot.pitch += clamp(targetPitch - bot.pitch, -maxTurn * 0.8, maxTurn * 0.8);

    const bearingRate = Math.abs(angleDiff(targetYaw, bot.lastTargetBearing ?? targetYaw)) / Math.max(dt, 0.001);
    bot.lastTargetBearing = targetYaw;
    const decay = Math.exp(-dt * tuning.trackingRate);
    bot.aimErrorYaw = (bot.aimErrorYaw ?? 0) * decay + (Math.random() - 0.5) * bearingRate * dt * 0.55;
    bot.aimErrorPitch = (bot.aimErrorPitch ?? 0) * decay;
    const errYaw = bot.aimErrorYaw;
    const errPitch = bot.aimErrorPitch;
    const aimYaw = targetYaw + errYaw;
    const aimPitch = targetPitch + errPitch;
    aimDir.x = -Math.sin(aimYaw) * Math.cos(aimPitch) + (Math.random() - 0.5) * tuning.aimJitter;
    aimDir.y = Math.sin(aimPitch) + (Math.random() - 0.5) * tuning.aimJitter * 0.7;
    aimDir.z = -Math.cos(aimYaw) * Math.cos(aimPitch) + (Math.random() - 0.5) * tuning.aimJitter;
    const alen = Math.max(0.01, Math.hypot(aimDir.x, aimDir.y, aimDir.z));
    aimDir.x /= alen;
    aimDir.y /= alen;
    aimDir.z /= alen;

    // Reação: periférico / longe / agachado demora mais a confirmar.
    const reactionNeeded =
      tuning.reactionDelay *
      (1 + clamp(visible.angle - 0.7, 0, 1) * 0.55 + clamp((visible.dist - 30) / 90, 0, 0.4) + (enemy.crouching ? 0.18 : 0));
    const reactionReady = nowSec - bot.targetAcquiredTime >= reactionNeeded;
    const inRange = visible.dist <= band.max && band.max > 0;
    const wallImmediate = raycastEnvironment(eyePos, aimDir, 0.85, STATIC_COLLIDERS);
    // Não disparar através de um colega.
    let friendlyInLine = false;
    for (const t of teammates) {
      const tx = t.x - bot.x;
      const tz = t.z - bot.z;
      const along = tx * (dx / horizDist) + tz * (dz / horizDist);
      if (along <= 0.5 || along >= horizDist - 0.5) continue;
      const perp = Math.abs(tx * (dz / horizDist) - tz * (dx / horizDist));
      if (perp < 0.75 && Math.abs(t.y - bot.y) < 1.8) {
        friendlyInLine = true;
        break;
      }
    }
    if (
      reactionReady &&
      inRange &&
      !wallImmediate &&
      !friendlyInLine &&
      !bot.isReloading &&
      bot.fireCooldown <= 0 &&
      bot.burstPauseTimer <= 0 &&
      Math.abs(yawDiff) < 0.3 &&
      bot.combatMove !== 'hide'
    ) {
      wantsFire = true;
      bot.burstShotsLeft = Math.max(0, bot.burstShotsLeft - 1);
      if (bot.burstShotsLeft <= 0) {
        bot.burstPauseTimer = tuning.burstPause * (0.75 + Math.random() * 0.6);
        bot.burstShotsLeft = Math.max(1, tuning.burstSize + (Math.random() < 0.3 ? 1 : 0));
      }
    }

    // Postura por fases: agachar a esconder/longe, inclinar no peek.
    bot.crouchTimer = (bot.crouchTimer ?? 0) - dt;
    if (bot.combatMove === 'hide') bot.crouching = true;
    else if (visible.dist > 26 && (bot.weaponId === 'awpx' || bot.weaponId === 'scarh')) bot.crouching = true;
    else if ((bot.crouchTimer ?? 0) <= 0) {
      bot.crouching = bot.hp < 46 && Math.random() < 0.6;
      bot.crouchTimer = 0.9 + Math.random() * 1.3;
    }
    bot.sprinting = false;
    bot.lean =
      bot.combatMove === 'peek' || (bot.combatCoverId && bot.underFireTimer > 0.3)
        ? bot.strafeSign > 0
          ? 1
          : -1
        : 0;
    // Cobertura GTA dos bots: encostados quando escondidos/espreitando
    // junto ao waypoint de cobertura (pose + lean já existentes).
    bot.inCover =
      Boolean(bot.combatCoverId) &&
      (bot.combatMove === 'cover' || bot.combatMove === 'hide' || bot.combatMove === 'peek');

    // Movimento de combate.
    const rightX = Math.cos(bot.yaw);
    const rightZ = -Math.sin(bot.yaw);
    const toEnemyX = dx / horizDist;
    const toEnemyZ = dz / horizDist;
    let mx = rightX * bot.strafeSign * 0.85;
    let mz = rightZ * bot.strafeSign * 0.85;
    let speedMult = bot.crouching ? 0.58 : 0.9;
    if (bot.combatMove === 'advance') {
      mx += toEnemyX * 0.95;
      mz += toEnemyZ * 0.95;
      speedMult = 1.02;
    } else if (bot.combatMove === 'retreat') {
      mx -= toEnemyX * 0.9;
      mz -= toEnemyZ * 0.9;
      speedMult = 1.0;
    } else if ((bot.combatMove === 'cover' || bot.combatMove === 'hide' || bot.combatMove === 'peek') && bot.combatCoverId) {
      const cover = WAYPOINT_MAP.get(bot.combatCoverId);
      if (cover) {
        const cx = cover.x - bot.x;
        const cz = cover.z - bot.z;
        const cd = Math.hypot(cx, cz);
        if (cd > 1.6) {
          mx = cx / cd;
          mz = cz / cd;
          speedMult = 1.05;
        } else if (bot.combatMove === 'hide') {
          mx = 0;
          mz = 0;
          speedMult = 0.3;
        } else {
          // Peek: sai lateralmente da cobertura para disparar, volta a entrar.
          mx = rightX * bot.strafeSign;
          mz = rightZ * bot.strafeSign;
          speedMult = 0.62;
        }
      }
    }
    if (bot.isReloading) {
      // A recarregar: procura cobertura / afasta-se, não fica a olhar.
      mx -= toEnemyX * 0.55;
      mz -= toEnemyZ * 0.55;
      speedMult = Math.max(speedMult, 0.95);
    }
    const mLen = Math.hypot(mx, mz);
    let dirX = mLen > 0.01 ? mx / mLen : 0;
    let dirZ = mLen > 0.01 ? mz / mLen : 0;
    if (mLen > 0.01) {
      const probe = raycastEnvironment({ x: bot.x, y: bot.y + 0.95, z: bot.z }, { x: dirX, y: 0, z: dirZ }, 1.15, STATIC_COLLIDERS);
      if (probe && Math.abs(enemy.y - bot.y) < 2.2) {
        bot.strafeSign *= -1;
        dirX = -dirX;
        dirZ = -dirZ;
      }
    }
    return {
      wantsFire,
      aimDir,
      wantsGrenade: false,
      wantsSmokeGrenade: false,
      grenadeTarget: null,
      radioText,
      radioAction,
      moveDir: { x: dirX, z: dirZ },
      speedMultiplier: speedMult,
      wantsJump,
      wantsReload: false,
    };
  }

  // =========================================================================
  // SEM CONTACTO VISUAL: memória, granadas, navegação, patrulha
  // =========================================================================
  const mem = effectiveMemory(bot, nowSec);
  const seenAge = nowSec - bot.lastSeenEnemyTime;

  // Perdeu de vista há pouco: granada/fumo com decisão por tick (não por
  // frame), sem colegas na zona de impacto, sempre com aviso no mesmo tick.
  if (decisionTick && mem && seenAge > 0.7 && seenAge < 4.2 && bot.grenadeCooldown <= 0 && !bot.isReloading) {
    const gDist = Math.hypot(mem.pos.x - bot.x, mem.pos.z - bot.z);
    const friendlyNearTarget = teammates.some(
      (t) => Math.hypot(t.x - mem.pos.x, t.z - mem.pos.z) < 7,
    );
    const losBlocked = !hasLineOfSight(
      eyePos,
      { x: mem.pos.x, y: mem.pos.y + 1.3, z: mem.pos.z },
      STATIC_COLLIDERS,
      smokeClouds,
    );
    if (!friendlyNearTarget && gDist > 8 && gDist < 25 && losBlocked && Math.random() < tuning.grenadeChance) {
      wantsGrenade = true;
      grenadeTarget = { ...mem.pos };
      bot.grenadeCooldown = 13 + Math.random() * 5;
      tryRadio(`Granada ${mem.zone}! Afastem-se!`, { kind: 'grenade', zone: mem.zone }, true);
      if (!radioText) {
        // Aviso de granada nunca é omitido por cooldown de conversa.
        radioText = `Granada ${mem.zone}! Afastem-se!`;
        radioAction = { kind: 'grenade', zone: mem.zone };
        bot.lastRadioTime = nowSec;
      }
    } else if (
      bot.underFireTimer > 0.3 &&
      (bot.hp < 55 || bot.goalKind === 'heal' || bot.goalKind === 'retreat') &&
      gDist > 9 &&
      Math.random() < tuning.smokeChance
    ) {
      wantsSmokeGrenade = true;
      grenadeTarget = { x: (bot.x + mem.pos.x) * 0.5, y: bot.y, z: (bot.z + mem.pos.z) * 0.5 };
      bot.grenadeCooldown = 15 + Math.random() * 5;
      radioText = 'Ecrã de cobertura lançado, a recuar por trás dele!';
      radioAction = { kind: 'smoke', zone: mem.zone };
      bot.lastRadioTime = nowSec;
      // Recua mesmo: objetivo de cobertura/cura mantém-se ou é assumido.
      if (bot.goalKind !== 'heal' && bot.goalKind !== 'retreat' && bot.goalKind !== 'cover') {
        const cover = findBestCoverWaypoint({ x: bot.x, y: bot.y, z: bot.z }, mem.pos);
        if (cover) assignBotGoal(bot, { waypointId: cover.id, kind: 'retreat' }, nowSec, { announce: false });
      }
    }
  }

  // Recarga proativa fora de contacto (anunciada pelo motor ao executar).
  const magSize = MAG_SIZE[bot.weaponId] ?? 30;
  if (!bot.isReloading && bot.ammoInMag <= Math.max(2, magSize * 0.22) && seenAge > 1.2) {
    wantsReload = true;
  }

  // Reavaliação periódica / interrupções: memória nova, cura, prazo, colega
  // no mesmo objetivo, ou objetivo ainda não assumido.
  bot.reevalTimer = (bot.reevalTimer ?? 0) - dt;
  const goalWp = bot.goalWaypointId ? WAYPOINT_MAP.get(bot.goalWaypointId) : undefined;
  const distToGoal = goalWp ? Math.hypot(goalWp.x - bot.x, goalWp.z - bot.z) : Infinity;
  const memoryIsNew =
    !!mem &&
    (bot.goalSetTime ?? 0) < Math.max(bot.lastSeenEnemyTime, bot.heardEnemyTime ?? -100) &&
    bot.goalKind !== 'investigate' &&
    bot.goalKind !== 'search' &&
    bot.goalKind !== 'heal' &&
    bot.goalKind !== 'cover' &&
    bot.goalKind !== 'retreat';
  const claimedByTeammate =
    !!bot.goalWaypointId &&
    bot.goalKind === 'patrol' &&
    (context.teammates ?? []).some((t) => t.alive && t.id !== bot.id && t.goalWaypointId === bot.goalWaypointId);
  const needsHeal = bot.hp < 52 && readyHealthStations.length > 0 && bot.goalKind !== 'heal';
  const deadlinePassed = !!bot.goalWaypointId && nowSec > (bot.goalDeadline ?? Infinity) && distToGoal > 3.2;

  if (!bot.goalWaypointId || memoryIsNew || needsHeal || claimedByTeammate || deadlinePassed) {
    if (memoryIsNew && seenAge > 0.7 && seenAge < 5 && bot.hp >= 40 && Math.random() < 0.75) {
      // "Perdi-o" só quando vai mesmo verificar a zona.
      const choice = chooseBotGoal(bot, enemies, readyHealthStations, nowSec, context);
      assignBotGoal(bot, choice, nowSec, { announce: false });
      if (choice.kind === 'investigate') {
        tryRadio(`Perdi-o de vista ${mem!.zone} — a verificar a zona.`, {
          kind: 'lost',
          goalWaypointId: choice.waypointId,
          zone: mem!.zone,
        }, true);
      }
    } else {
      const choice = chooseBotGoal(bot, enemies, readyHealthStations, nowSec, context);
      assignBotGoal(bot, choice, nowSec);
    }
  } else if ((bot.reevalTimer ?? 0) <= 0) {
    bot.reevalTimer = 2.6 + Math.random() * 1.8;
    // Objetivo de patrulha já sem sentido (ex.: cura pronta e ferido) é
    // tratado acima; aqui só confirma que o caminho continua válido.
    if (bot.pathQueue.length === 0 && distToGoal > 4 && bot.targetWaypointId === bot.goalWaypointId) {
      const startWp = findNearestWaypoint({ x: bot.x, y: bot.y, z: bot.z });
      bot.pathQueue = computeWaypointPath(startWp.id, bot.goalWaypointId);
      bot.targetWaypointId = bot.pathQueue.shift() ?? bot.goalWaypointId;
    }
  }

  // Anti-preso / sem progresso: sidestep -> repath -> novo objetivo.
  const intendedMoving = (bot.scanTimer ?? 0) <= 0 && (bot.coverHoldTimer ?? 0) <= 0;
  bot.progressTimer = (bot.progressTimer ?? 0) + dt;
  const stuckByEngine = (bot.stuckTimer ?? 0) > 0.65;
  if (intendedMoving && ((bot.progressTimer ?? 0) >= 1.15 || stuckByEngine)) {
    const moved = Math.hypot(bot.x - (bot.progressAnchorX ?? bot.x), bot.z - (bot.progressAnchorZ ?? bot.z));
    if (moved < 0.42 || stuckByEngine) {
      bot.escapeStage = (bot.escapeStage ?? 0) + 1;
      bot.stuckTimer = 0;
      if (bot.escapeStage === 1) {
        // Passo lateral para o lado livre.
        const dest0 = WAYPOINT_MAP.get(bot.targetWaypointId);
        const baseAng = dest0 ? Math.atan2(dest0.x - bot.x, dest0.z - bot.z) : bot.yaw;
        let bestSign = bot.escapeSteerSign ?? 1;
        let bestClear = -1;
        for (const sign of [1, -1]) {
          const ang = baseAng + sign * (Math.PI / 2);
          const hit = raycastEnvironment(
            { x: bot.x, y: bot.y + 0.95, z: bot.z },
            { x: Math.sin(ang), y: 0, z: Math.cos(ang) },
            2.4,
            STATIC_COLLIDERS,
          );
          const clear = hit ? hit.distance : 2.4;
          if (clear > bestClear) {
            bestClear = clear;
            bestSign = sign;
          }
        }
        bot.sidestepSign = bestSign;
        bot.escapeSteerSign = bestSign;
        bot.sidestepTimer = 0.55;
      } else if (bot.escapeStage === 2 && bot.goalWaypointId) {
        // Replanear por outro waypoint intermédio.
        const near = [...WAYPOINTS]
          .filter((w) => w.id !== bot.targetWaypointId && !NON_GOAL_IDS.has(w.id))
          .sort((a, b) => Math.hypot(a.x - bot.x, a.z - bot.z) - Math.hypot(b.x - bot.x, b.z - bot.z))
          .slice(0, 6);
        const via = near[Math.floor(Math.random() * near.length)];
        if (via) {
          bot.pathQueue = [...computeWaypointPath(via.id, bot.goalWaypointId)];
          bot.targetWaypointId = via.id;
        }
        bot.sidestepTimer = 0.4;
      } else {
        // Desistir deste objetivo: marcar visitado e escolher outra lane.
        if (bot.goalWaypointId) {
          bot.visitedGoals = [...(bot.visitedGoals ?? []), bot.goalWaypointId].slice(-6);
        }
        const choice = chooseBotGoal(bot, enemies, readyHealthStations, nowSec, context);
        assignBotGoal(bot, choice, nowSec, { announce: false });
        bot.escapeStage = 0;
      }
    } else {
      bot.escapeStage = 0;
    }
    bot.progressAnchorX = bot.x;
    bot.progressAnchorZ = bot.z;
    bot.progressTimer = 0;
  }

  // Chegada ao objetivo / avanço no caminho.
  const destWp = WAYPOINT_MAP.get(bot.targetWaypointId);
  const arrivalRadius = destWp?.isTunnel || destWp?.isBridge ? 2.0 : 2.45;
  if (!destWp || Math.hypot(destWp.x - bot.x, destWp.z - bot.z) < arrivalRadius) {
    if (destWp) bot.currentWaypointId = destWp.id;
    if (bot.pathQueue.length > 0) {
      bot.targetWaypointId = bot.pathQueue.shift()!;
    } else {
      // Objetivo alcançado: comportamento por tipo, sempre com prazo curto.
      const kind = bot.goalKind ?? 'patrol';
      if (kind === 'investigate' && mem) {
        // Vasculhar pontos em volta da estimativa antes de desistir.
        const around = WAYPOINTS.filter(
          (w) =>
            !NON_GOAL_IDS.has(w.id) &&
            w.id !== bot.goalWaypointId &&
            Math.hypot(w.x - mem.pos.x, w.z - mem.pos.z) < mem.uncertainty + 13 &&
            Math.hypot(w.x - bot.x, w.z - bot.z) > 5,
        ).sort((a, b) => Math.hypot(a.x - bot.x, a.z - bot.z) - Math.hypot(b.x - bot.x, b.z - bot.z));
        bot.searchQueue = around.slice(0, 3).map((w) => w.id);
        if (bot.searchQueue.length > 0) {
          assignBotGoal(bot, { waypointId: bot.searchQueue.shift()!, kind: 'search' }, nowSec, { announce: false });
          bot.scanTimer = 0.8;
        } else {
          clearMemory(bot);
          assignBotGoal(bot, chooseBotGoal(bot, enemies, readyHealthStations, nowSec, context), nowSec);
        }
      } else if (kind === 'search') {
        bot.scanTimer = 0.9;
        if ((bot.searchQueue ?? []).length > 0) {
          const next = bot.searchQueue!.shift()!;
          const keepQueue = [...(bot.searchQueue ?? [])];
          assignBotGoal(bot, { waypointId: next, kind: 'search' }, nowSec, { announce: false });
          bot.searchQueue = keepQueue;
          bot.scanTimer = 0.9;
        } else {
          // Busca esgotada: perdeu mesmo o rasto, volta a patrulhar.
          clearMemory(bot);
          bot.alertLevel = Math.max(bot.alertLevel ?? 0, 0.35);
          assignBotGoal(bot, chooseBotGoal(bot, enemies, readyHealthStations, nowSec, context), nowSec);
          bot.scanTimer = 0.9;
        }
      } else if (kind === 'cover' || kind === 'retreat') {
        if (bot.underFireTimer > 0.25 && (bot.coverHoldTimer ?? 0) <= 0 && (bot.goalHoldCount ?? 0) < 2) {
          bot.goalHoldCount = (bot.goalHoldCount ?? 0) + 1;
          bot.coverHoldTimer = 1.1 + Math.random() * 0.9; // peek curto, não acampa
          bot.scanTimer = bot.coverHoldTimer;
        } else {
          assignBotGoal(bot, chooseBotGoal(bot, enemies, readyHealthStations, nowSec, context), nowSec);
        }
      } else if (kind === 'heal') {
        // Uma espera curta pelo posto; se não curou (cooldown/distância),
        // reavalia em vez de ficar parado no waypoint para sempre.
        if (bot.hp < 70 && readyHealthStations.length > 0 && (bot.coverHoldTimer ?? 0) <= 0 && (bot.goalHoldCount ?? 0) < 1) {
          bot.goalHoldCount = (bot.goalHoldCount ?? 0) + 1;
          bot.coverHoldTimer = 1.4;
          bot.scanTimer = 1.4;
        } else {
          assignBotGoal(bot, chooseBotGoal(bot, enemies, readyHealthStations, nowSec, context), nowSec);
        }
      } else {
        // Patrulha/apoio/flanco: observação breve só em posições de vigia.
        const goal = bot.goalWaypointId ? WAYPOINT_MAP.get(bot.goalWaypointId) : undefined;
        const overwatch = !!goal && (goal.isBridge || goal.isRooftop || (goal.isCover && bot.role === 'support'));
        const choice = chooseBotGoal(bot, enemies, readyHealthStations, nowSec, context);
        assignBotGoal(bot, choice, nowSec);
        if (overwatch && Math.random() < 0.65) bot.scanTimer = 0.8 + Math.random() * 0.7;
      }
    }
  }

  // Rádio pendente do objetivo assumido (se o cooldown deixar).
  if (bot.pendingRadio) {
    const pending = bot.pendingRadio;
    bot.pendingRadio = null;
    // Só anuncia se o objetivo continua a ser o mesmo que foi assumido.
    if (!pending.action.goalWaypointId || pending.action.goalWaypointId === bot.goalWaypointId) {
      tryRadio(pending.text, pending.action, pending.urgent);
    }
  }

  // Direção de movimento para o waypoint atual (+ offset humano lateral).
  const dest = WAYPOINT_MAP.get(bot.targetWaypointId) ?? WAYPOINTS[0];
  let tx = dest.x;
  let tz = dest.z;
  if (!dest.isTunnel && !dest.isBridge && !dest.isUnderpass && !dest.isRooftop) {
    const off = (hash01(`${bot.id}:${dest.id}`) - 0.5) * 1.5;
    const ddx = dest.x - bot.x;
    const ddz = dest.z - bot.z;
    const dl = Math.max(0.01, Math.hypot(ddx, ddz));
    tx += (-ddz / dl) * off;
    tz += (ddx / dl) * off;
  }
  const dx = tx - bot.x;
  const dz = tz - bot.z;
  const dist = Math.max(0.01, Math.hypot(dx, dz));
  let moveX = dx / dist;
  let moveZ = dz / dist;

  // Sidestep anti-preso sobrepõe-se à rota por instantes.
  bot.sidestepTimer = Math.max(0, (bot.sidestepTimer ?? 0) - dt);
  if ((bot.sidestepTimer ?? 0) > 0) {
    const ang = Math.atan2(moveX, moveZ) + (bot.sidestepSign ?? 1) * (Math.PI / 2.2);
    moveX = Math.sin(ang);
    moveZ = Math.cos(ang);
  } else {
    // Whiskers: contornar contentores/paredes/pilares sem ficar a raspar.
    const probeOrigin: Vec3 = { x: bot.x, y: bot.y + 0.95, z: bot.z };
    const fwdHit = raycastEnvironment(probeOrigin, { x: moveX, y: 0, z: moveZ }, 1.95, STATIC_COLLIDERS);
    if (fwdHit && Math.abs(dest.y - bot.y) < 1.5) {
      const baseAngle = Math.atan2(moveX, moveZ);
      const preferredSign = bot.escapeSteerSign ?? bot.strafeSign;
      let chosenAngle: number | null = null;
      let bestClearDist = fwdHit.distance;
      for (const offset of [preferredSign * 0.72, -preferredSign * 0.72, preferredSign * 1.32, -preferredSign * 1.32]) {
        const ang = baseAngle + offset;
        const sideHit = raycastEnvironment(
          probeOrigin,
          { x: Math.sin(ang), y: 0, z: Math.cos(ang) },
          2.6,
          STATIC_COLLIDERS,
        );
        const clearDist = sideHit ? sideHit.distance : 3.2;
        if (!sideHit) {
          chosenAngle = ang;
          break;
        }
        if (clearDist > bestClearDist) {
          bestClearDist = clearDist;
          chosenAngle = ang;
        }
      }
      if (chosenAngle !== null) {
        moveX = Math.sin(chosenAngle);
        moveZ = Math.cos(chosenAngle);
      }
    }
  }

  // Olhar: movimento, ou memória recente, com varredura em busca/observação.
  bot.scanTimer = Math.max(0, (bot.scanTimer ?? 0) - dt);
  const scanning = (bot.scanTimer ?? 0) > 0;
  let lookDirX = moveX;
  let lookDirZ = moveZ;
  if (mem && mem.ageSec < 5 && (bot.underFireTimer > 0.2 || bot.goalKind === 'investigate' || bot.goalKind === 'search')) {
    const adx = mem.pos.x - bot.x;
    const adz = mem.pos.z - bot.z;
    const alen = Math.hypot(adx, adz);
    if (alen > 0.5) {
      lookDirX = adx / alen;
      lookDirZ = adz / alen;
    }
  }
  let targetYaw = Math.atan2(-lookDirX, -lookDirZ);
  if (scanning) {
    // Varredura lateral: procura visualmente em vez de ficar estátua.
    targetYaw += Math.sin(nowSec * 1.7 + hash01(bot.id) * 6.28) * 0.85;
  } else if (bot.goalKind === 'patrol' || bot.goalKind === 'flank') {
    // Olhadelas ocasionais para esquinas durante a patrulha.
    targetYaw += Math.sin(nowSec * 0.55 + hash01(bot.id) * 6.28) * 0.22;
  }
  const yawDiff = angleDiff(targetYaw, bot.yaw);
  const maxTurn = tuning.turnRate * 1.15 * dt;
  bot.yaw += clamp(yawDiff, -maxTurn, maxTurn);
  bot.pitch += clamp(0 - bot.pitch, -maxTurn * 0.7, maxTurn * 0.7);

  const holding = scanning || (bot.coverHoldTimer ?? 0) > 0;
  bot.crouching = holding && (bot.goalKind === 'cover' || bot.goalKind === 'retreat' || bot.underFireTimer > 0.2);
  bot.lean = holding && bot.crouching ? (bot.strafeSign > 0 ? 1 : -1) : 0;
  bot.inCover = holding && (bot.goalKind === 'cover' || bot.goalKind === 'retreat');

  // Velocidade: sprint com orçamento (não corre para sempre), cautela em
  // investigação/busca, recuo rápido para cura. Base do motor: 4.8 m/s.
  bot.sprintBudget = bot.sprintBudget ?? 6;
  const wantSprint =
    !holding &&
    Math.abs(yawDiff) < 0.5 &&
    (bot.goalKind === 'patrol' || bot.goalKind === 'flank' || bot.goalKind === 'heal') &&
    distToGoal > 16 &&
    bot.underFireTimer <= 0 &&
    (!mem || mem.ageSec > 4);
  if (wantSprint && bot.sprintBudget > 0) {
    bot.sprinting = true;
    bot.sprintBudget -= dt;
  } else {
    bot.sprinting = false;
    bot.sprintBudget = Math.min(8, bot.sprintBudget + dt * 0.55);
  }
  let speedMultiplier = bot.sprinting
    ? 1.28
    : bot.goalKind === 'search'
      ? 0.8
      : bot.goalKind === 'investigate'
        ? 0.92
        : bot.goalKind === 'heal' || bot.goalKind === 'retreat'
          ? 1.08
          : 0.98;
  if (bot.crouching) speedMultiplier = Math.min(speedMultiplier, 0.6);
  if (bot.underFireTimer > 0.4 && (bot.goalKind === 'retreat' || bot.goalKind === 'heal')) {
    // Zigzag de recuo sob fogo.
    const ang = Math.atan2(moveX, moveZ) + Math.sin(nowSec * 5.2 + hash01(bot.id) * 6.28) * 0.42;
    moveX = Math.sin(ang);
    moveZ = Math.cos(ang);
    speedMultiplier = 1.12;
  }

  return {
    wantsFire: false,
    aimDir,
    wantsGrenade,
    wantsSmokeGrenade,
    grenadeTarget,
    radioText,
    radioAction,
    moveDir: holding ? { x: 0, z: 0 } : { x: moveX, z: moveZ },
    speedMultiplier,
    wantsJump,
    wantsReload,
  };
}
