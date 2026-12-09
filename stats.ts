// Estatísticas simples e privadas do Strike War Team 2 Beta.
//
// Privacidade por desenho:
// - Nunca guarda IP (completo nem parcial). O país só vem de headers do
//   proxy/CDN quando existem (ex.: cf-ipcountry); sem header fica
//   "desconhecido" — não fazemos lookup de IP.
// - O visitante é um ID anónimo aleatório gerado no browser e guardado
//   em localStorage; no servidor só fica o hash SHA-256 desse ID, para
//   distinguir novos de repetidos sem identificar ninguém.
// - Tudo em memória: no Render free o serviço dorme/reinicia e os
//   contadores recomeçam. É uma fotografia "desde que o servidor
//   acordou", não um histórico permanente (ver docs/ESTATISTICAS.md).
import { createHash, timingSafeEqual } from 'node:crypto';

export type DeviceKind = 'telemovel' | 'tablet' | 'computador' | 'desconhecido';

export interface VisitInput {
  visitorId?: unknown;
  device?: unknown;
  country?: unknown;
  referrerHost?: unknown;
}

interface DayBucket {
  visits: number;
  uniques: Set<string>;
  newVisitors: number;
  returningVisitors: number;
}

const MAX_TRACKED_VISITORS = 50_000;
const MAX_DAYS = 31;

export function normalizeCountry(raw: unknown): string {
  const c = String(raw ?? '').trim().toUpperCase();
  return /^[A-Z]{2}$/.test(c) && c !== 'XX' && c !== 'T1' ? c : 'desconhecido';
}

/** País aproximado a partir de headers do proxy/CDN, se existirem. */
export function countryFromHeaders(headers: Record<string, unknown>): string {
  for (const name of [
    'cf-ipcountry',
    'x-vercel-ip-country',
    'cloudfront-viewer-country',
    'x-country-code',
    'x-appengine-country',
  ]) {
    const value = headers[name];
    const country = normalizeCountry(Array.isArray(value) ? value[0] : value);
    if (country !== 'desconhecido') return country;
  }
  return 'desconhecido';
}

export function normalizeDevice(raw: unknown, userAgent?: unknown): DeviceKind {
  const d = String(raw ?? '').trim().toLowerCase();
  if (d === 'telemovel' || d === 'mobile' || d === 'phone') return 'telemovel';
  if (d === 'tablet') return 'tablet';
  if (d === 'computador' || d === 'desktop' || d === 'pc') return 'computador';
  const ua = String(userAgent ?? '');
  if (/iPad|Tablet/i.test(ua)) return 'tablet';
  if (/Android|iPhone|iPod|Mobile/i.test(ua)) return 'telemovel';
  if (/Windows|Macintosh|Linux/i.test(ua)) return 'computador';
  return 'desconhecido';
}

function normalizeReferrerHost(raw: unknown): string {
  const host = String(raw ?? '').trim().toLowerCase().slice(0, 80);
  return /^[a-z0-9.-]+$/.test(host) ? host : 'direto';
}

function hashVisitorId(raw: unknown): string | null {
  const id = String(raw ?? '').trim();
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(id)) return null;
  return createHash('sha256').update(id).digest('hex');
}

function dayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

function sortedCounts(map: Map<string, number>): { name: string; count: number }[] {
  return [...map.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export class StatsTracker {
  private readonly startedAt = Date.now();
  private visits = 0;
  private newVisitors = 0;
  private returningVisits = 0;
  private readonly seenVisitors = new Set<string>();
  private readonly devices = new Map<string, number>();
  private readonly countries = new Map<string, number>();
  private readonly referrers = new Map<string, number>();
  private readonly days = new Map<string, DayBucket>();
  private socketConnectionsTotal = 0;
  private socketConnectionsNow = 0;
  private socketPeak = 0;
  private roomsCreatedTotal = 0;
  private matchesStartedTotal = 0;

  recordVisit(input: VisitInput, now = Date.now()): { returning: boolean } {
    const hash = hashVisitorId(input.visitorId);
    const returning = hash !== null && this.seenVisitors.has(hash);
    this.visits += 1;
    if (hash !== null) {
      if (returning) {
        this.returningVisits += 1;
      } else {
        this.newVisitors += 1;
        if (this.seenVisitors.size >= MAX_TRACKED_VISITORS) {
          // Teto de memória: esquece os mais antigos (ordem de inserção).
          const oldest = this.seenVisitors.values().next().value;
          if (oldest) this.seenVisitors.delete(oldest);
        }
        this.seenVisitors.add(hash);
      }
    }
    const device = normalizeDevice(input.device);
    this.devices.set(device, (this.devices.get(device) ?? 0) + 1);
    const country = normalizeCountry(input.country);
    this.countries.set(country, (this.countries.get(country) ?? 0) + 1);
    const referrer = normalizeReferrerHost(input.referrerHost);
    this.referrers.set(referrer, (this.referrers.get(referrer) ?? 0) + 1);

    const key = dayKey(now);
    let bucket = this.days.get(key);
    if (!bucket) {
      bucket = { visits: 0, uniques: new Set(), newVisitors: 0, returningVisitors: 0 };
      this.days.set(key, bucket);
      while (this.days.size > MAX_DAYS) {
        const oldestDay = [...this.days.keys()].sort()[0];
        this.days.delete(oldestDay);
      }
    }
    bucket.visits += 1;
    if (hash !== null) {
      if (!bucket.uniques.has(hash)) {
        bucket.uniques.add(hash);
        if (returning) bucket.returningVisitors += 1;
        else bucket.newVisitors += 1;
      }
    }
    return { returning };
  }

  socketConnected(): void {
    this.socketConnectionsTotal += 1;
    this.socketConnectionsNow += 1;
    this.socketPeak = Math.max(this.socketPeak, this.socketConnectionsNow);
  }

  socketDisconnected(): void {
    this.socketConnectionsNow = Math.max(0, this.socketConnectionsNow - 1);
  }

  roomCreated(): void {
    this.roomsCreatedTotal += 1;
  }

  matchStarted(): void {
    this.matchesStartedTotal += 1;
  }

  snapshot(roomsNow: { total: number; waiting: number; playing: number; public: number; private: number; playersConnected: number }) {
    const today = this.days.get(dayKey(Date.now()));
    return {
      since: new Date(this.startedAt).toISOString(),
      uptimeSec: Math.floor((Date.now() - this.startedAt) / 1000),
      note: 'Contadores em memória desde que o servidor acordou; reiniciam quando o Render dorme/reinicia. Sem IPs guardados.',
      visits: {
        total: this.visits,
        today: today?.visits ?? 0,
        uniqueVisitors: this.seenVisitors.size,
        uniqueToday: today?.uniques.size ?? 0,
        newVisitors: this.newVisitors,
        returningVisits: this.returningVisits,
      },
      online: {
        socketsNow: this.socketConnectionsNow,
        socketsPeak: this.socketPeak,
        socketsTotal: this.socketConnectionsTotal,
        playersInRoomsConnected: roomsNow.playersConnected,
      },
      rooms: {
        now: roomsNow.total,
        waiting: roomsNow.waiting,
        playing: roomsNow.playing,
        public: roomsNow.public,
        private: roomsNow.private,
        createdTotal: this.roomsCreatedTotal,
        matchesStartedTotal: this.matchesStartedTotal,
      },
      devices: sortedCounts(this.devices),
      countries: sortedCounts(this.countries),
      referrers: sortedCounts(this.referrers).slice(0, 20),
      days: [...this.days.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([day, b]) => ({
          day,
          visits: b.visits,
          uniqueVisitors: b.uniques.size,
          newVisitors: b.newVisitors,
          returningVisitors: b.returningVisitors,
        })),
    };
  }
}

/** Comparação em tempo constante do token de admin (STATS_TOKEN). */
export function statsTokenMatches(provided: unknown, expected: string | undefined): boolean {
  if (!expected || expected.length < 12) return false;
  if (typeof provided !== 'string' || provided.length === 0 || provided.length > 256) return false;
  const a = createHash('sha256').update(provided).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}
