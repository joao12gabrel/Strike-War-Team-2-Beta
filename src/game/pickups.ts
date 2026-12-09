import type { BoxCollider, WeaponId } from './types';

/**
 * Regras puras dos pickups novos (vida central, caixa mistério, escudo),
 * da cobertura estilo GTA e do zoom de mira. Sem THREE nem DOM: o motor,
 * o servidor e os testes partilham exatamente os mesmos números.
 */

// ---------------------------------------------------------------- escudo
/** Teto do escudo de energia (separado do colete e da proteção de spawn). */
export const SHIELD_MAX = 50;
/** Quanto um pickup de escudo repõe (não enche de uma vez a partir de 0+). */
export const SHIELD_PICKUP_AMOUNT = 40;
export const SHIELD_PICKUP_COOLDOWN_SEC = 30;

export interface DamageLayers {
  shield: number;
  armor: number;
  hp: number;
  /** Dano que chegou mesmo à vida (para knockback/estatísticas). */
  hpDamage: number;
  shieldAbsorbed: number;
  armorAbsorbed: number;
}

/**
 * Ordem de absorção: escudo -> colete -> vida.
 * O escudo NÃO é vida extra 1:1: absorve 65% de cada impacto (40% em
 * headshot, para a mira à cabeça continuar a valer; 80% em explosão,
 * onde ele é a defesa principal). O resto passa ao colete, que absorve
 * `armorRate` do que sobra, e só o resto tira vida. Com escudo cheio
 * (50) são ~5-6 balas VK-7 bem absorvidas, não uma segunda vida.
 */
export function applyLayeredDamage(
  shield: number,
  armor: number,
  hp: number,
  rawDamage: number,
  opts: { armorRate?: number; headshot?: boolean; explosive?: boolean } = {},
): DamageLayers {
  const armorRate = opts.armorRate ?? 0.45;
  let dmg = Number.isFinite(rawDamage) ? Math.max(0, Math.round(rawDamage)) : 0;
  let nextShield = Math.max(0, Math.min(SHIELD_MAX, shield));
  let nextArmor = Math.max(0, armor);

  const shieldRate = opts.explosive ? 0.8 : opts.headshot ? 0.4 : 0.65;
  const shieldAbsorbed = Math.min(nextShield, Math.ceil(dmg * shieldRate));
  nextShield -= shieldAbsorbed;
  dmg -= shieldAbsorbed;

  const armorAbsorbed = Math.min(nextArmor, Math.ceil(dmg * armorRate));
  nextArmor -= armorAbsorbed;
  dmg -= armorAbsorbed;

  return {
    shield: nextShield,
    armor: nextArmor,
    hp: Math.max(0, hp - dmg),
    hpDamage: dmg,
    shieldAbsorbed,
    armorAbsorbed,
  };
}

// ------------------------------------------------------------------ vida
/** Vida central (ponte, meio do mapa): forte mas disputada e com cooldown longo. */
export const CENTER_HEALTH = { heal: 55, armor: 15, cooldownSec: 20, radius: 2.6 };
/** Postos laterais: um pouco mais fracos, cooldown mais curto. */
export const SIDE_HEALTH = { heal: 45, armor: 20, cooldownSec: 15, radius: 2.5 };

// ---------------------------------------------------------- caixa mistério
export type ChestRarity = 'comum' | 'raro' | 'epico' | 'lendario';

export interface ChestReward {
  rarity: ChestRarity;
  rarityLabel: string;
  /** XP e pontos táticos (mesma moeda da economia atual). */
  points: number;
  shield: number;
  heal: number;
  frag: number;
  smoke: number;
  /** Arma temporária (segundos); null = sem arma. Nunca desbloqueio permanente. */
  tempWeapon: WeaponId | null;
  tempWeaponSec: number;
}

export const CHEST_COOLDOWN_SEC = 45;
export const CHEST_OPEN_CHANNEL_SEC = 0.55;
export const CHEST_INTERACT_RADIUS = 2.7;

/**
 * Tabela de raridades. Valor esperado ~27 PTS por abertura (um abate vale
 * 45), cooldown de 45 s por caixa: abrir caixas rende menos que jogar bem
 * e NUNCA dá desbloqueios permanentes (era 36% de skin/roupa/personagem/
 * arma grátis a cada 32 s — partia a loja/XP). O prémio grande é tempo
 * limitado: arma temporária que expira ou se perde ao morrer.
 */
export function rollMysteryReward(rand: number): ChestReward {
  const r = Number.isFinite(rand) ? Math.max(0, Math.min(0.999999, rand)) : 0;
  if (r < 0.55) {
    return {
      rarity: 'comum', rarityLabel: 'COMUM', points: 15, shield: 20,
      heal: 0, frag: 1, smoke: 0, tempWeapon: null, tempWeaponSec: 0,
    };
  }
  if (r < 0.85) {
    return {
      rarity: 'raro', rarityLabel: 'RARO', points: 30, shield: 35,
      heal: 0, frag: 1, smoke: 1, tempWeapon: null, tempWeaponSec: 0,
    };
  }
  if (r < 0.97) {
    return {
      rarity: 'epico', rarityLabel: 'ÉPICO', points: 55, shield: SHIELD_MAX,
      heal: 25, frag: 1, smoke: 1, tempWeapon: 'scarh', tempWeaponSec: 35,
    };
  }
  return {
    rarity: 'lendario', rarityLabel: 'LENDÁRIO', points: 90, shield: SHIELD_MAX,
    heal: 50, frag: 2, smoke: 1, tempWeapon: 'bazuca', tempWeaponSec: 45,
  };
}

// ------------------------------------------------------------- cobertura
export interface CoverSurface {
  colliderId: string;
  /** Normal horizontal a apontar da parede para o jogador. */
  nx: number;
  nz: number;
  /** Tangente ao longo da parede (para deslizar/espreitar). */
  tx: number;
  tz: number;
  /** Ponto mais próximo na face da cobertura. */
  faceX: number;
  faceZ: number;
  distance: number;
  /** Altura útil acima dos pés: <1.35 = cobertura baixa (agachar). */
  height: number;
  low: boolean;
  /** Limites da face ao longo da tangente (mundo): deslizar pára nas bordas. */
  tMin: number;
  tMax: number;
  /** Coordenada fixa da face no eixo da normal. */
  faceCoord: number;
}

/**
 * Encontra a face de cobertura (parede/caixa/carro/barreira) a que o
 * jogador se pode encostar: collider sólido com topo entre 0,75 m e
 * 3,4 m acima dos pés, base perto do chão onde ele está, face a
 * 0,25–1,2 m. Prefere a cobertura à frente do olhar; aceita de lado
 * (encostar de costas/lado como no GTA). Ignora tetos/lintéis altos,
 * o tabuleiro da ponte visto de baixo e guarda-corpos finos demais
 * para esconder o corpo... (rail da ponte tem 1,05 m: serve, agachado).
 */
export function findCoverSurface(
  x: number,
  feetY: number,
  z: number,
  yaw: number,
  colliders: BoxCollider[],
  maxDistance = 1.7,
): CoverSurface | null {
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);
  let best: CoverSurface | null = null;
  let bestScore = Infinity;

  for (const c of colliders) {
    if (c.blocksMovement === false || c.blocksBullets === false) continue;
    const height = c.maxY - feetY;
    if (height < 0.75) continue; // parede alta de casa também é cobertura GTA
    if (c.minY > feetY + 0.45) continue; // lintel/teto: não é encosto
    if (c.maxY < feetY + 0.75) continue;
    const cx = Math.max(c.minX, Math.min(x, c.maxX));
    const cz = Math.max(c.minZ, Math.min(z, c.maxZ));
    const dx = x - cx;
    const dz = z - cz;
    const dist = Math.hypot(dx, dz);
    if (dist > maxDistance) continue; // encostado (dist~0) ou a ~1,7 m: botão aparece
    // Normal pela face mais próxima (eixos: os colliders são AABB).
    let nx: number;
    let nz: number;
    if (Math.abs(dx) >= Math.abs(dz)) {
      nx = dx >= 0 ? 1 : -1;
      nz = 0;
    } else {
      nx = 0;
      nz = dz >= 0 ? 1 : -1;
    }
    // Só faces com largura útil ao longo da tangente (postes finos fora).
    const widthAlongTangent = nx !== 0 ? c.maxZ - c.minZ : c.maxX - c.minX;
    if (widthAlongTangent < 0.85) continue;
    const facingWall = -(fwdX * nx + fwdZ * nz); // 1 = a olhar para a parede
    // GTA: superfície sólida mais próxima conta, mesmo atrás/de lado (encostar de costas).
    const score = dist - facingWall * 0.45 - Math.min(height, 1.8) * 0.08;
    if (score < bestScore) {
      bestScore = score;
      best = {
        colliderId: c.id,
        nx,
        nz,
        tx: -nz,
        tz: nx,
        faceX: cx,
        faceZ: cz,
        distance: dist,
        height,
        low: height < 1.35,
        tMin: nx !== 0 ? c.minZ : c.minX,
        tMax: nx !== 0 ? c.maxZ : c.maxX,
        faceCoord: nx !== 0 ? cx : cz,
      };
    }
  }
  return best;
}

/**
 * Lado do peek escolhido UMA vez ao começar a mirar e bloqueado enquanto
 * a mira estiver ativa: mira claramente lateral manda; mira para a frente
 * usa o canto mais próximo. Sem isto o lado invertia com pequenas
 * variações da mira e o boneco mexia-se de um lado para o outro sozinho.
 */
export function chooseCoverPeekSide(
  alongAim: number,
  edgeDistPositive: number,
  edgeDistNegative: number,
  current: -1 | 1,
): -1 | 1 {
  if (alongAim > 0.22) return 1;
  if (alongAim < -0.22) return -1;
  if (Math.abs(edgeDistPositive - edgeDistNegative) < 0.15) return current;
  return edgeDistPositive < edgeDistNegative ? 1 : -1;
}

/** Deslocamento lateral do peek: inclinação estável, nunca teleporte ao canto. */
export function coverPeekOffset(edgeDist: number, peek: number): number {
  const reach = Math.min(0.62, Math.max(0.45, edgeDist + 0.32));
  return reach * Math.max(0, Math.min(1, peek));
}

/** Início do traçador exatamente sobre a linha de tiro (sem desvio lateral). */
export function tracerStartPoint(
  origin: { x: number; y: number; z: number },
  dir: { x: number; y: number; z: number },
  along: number,
): { x: number; y: number; z: number } {
  return {
    x: origin.x + dir.x * along,
    y: origin.y + dir.y * along,
    z: origin.z + dir.z * along,
  };
}

// ------------------------------------------------------------------ zoom
export const ADS_ZOOM_MIN = 0.8;
export const ADS_ZOOM_MAX = 1.5;
export const ADS_ZOOM_STEP = 0.1;

export function clampAdsZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  const stepped = Math.round(zoom / ADS_ZOOM_STEP) * ADS_ZOOM_STEP;
  return Math.max(ADS_ZOOM_MIN, Math.min(ADS_ZOOM_MAX, Math.round(stepped * 10) / 10));
}

/** FOV de mira com o zoom do jogador (zoom maior = FOV menor). */
export function adsFovWithZoom(baseAdsFov: number, zoom: number): number {
  return Math.max(10, baseAdsFov / clampAdsZoom(zoom));
}

/**
 * Progresso de loading suave de 0 a 100 (ease-in-out), sem saltos nem
 * começar a meio: 0 no início, 100 só no fim da duração, monotónico.
 */
export function loadingProgressAt(elapsedMs: number, durationMs: number): number {
  if (durationMs <= 0) return 100;
  const t = Math.max(0, Math.min(1, elapsedMs / durationMs));
  const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  return Math.round(eased * 1000) / 10;
}
