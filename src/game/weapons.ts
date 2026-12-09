import type { WeaponId, WeaponSpec } from './types';

export const WEAPON_ORDER: WeaponId[] = ['vk7', 'm870', 'awpx', 'mpx9', 'scarh', 'bazuca', 'faca'];

/** Faca grátis para todos (estilo CS:GO): corte rápido, golpe pesado e costas mortais. */
export const KNIFE_RANGE = 2.25;
export const KNIFE_LIGHT_DAMAGE = 55;
export const KNIFE_HEAVY_DAMAGE = 85;
export const KNIFE_BACKSTAB_DAMAGE = 180;

/**
 * Dano da faca conforme a orientação da vítima.
 * victimYaw usa a convenção do jogo (frente = -sin(yaw), -cos(yaw)).
 * Se o atacante está atrás da vítima (dot frente·para-atacante < -0.45),
 * é golpe nas costas e mata mesmo com colete/escudo típicos.
 */
export function knifeDamage(
  heavy: boolean,
  victimYaw: number,
  attackerX: number,
  attackerZ: number,
  victimX: number,
  victimZ: number,
): { damage: number; backstab: boolean } {
  const dx = attackerX - victimX;
  const dz = attackerZ - victimZ;
  const len = Math.hypot(dx, dz) || 1;
  const facingDot = (-Math.sin(victimYaw) * dx + -Math.cos(victimYaw) * dz) / len;
  const backstab = facingDot < -0.45;
  return {
    backstab,
    damage: backstab ? KNIFE_BACKSTAB_DAMAGE : heavy ? KNIFE_HEAVY_DAMAGE : KNIFE_LIGHT_DAMAGE,
  };
}

/** Bazuca: constantes de equilíbrio partilhadas (cliente, servidor, testes). */
export const BAZUCA_PRICE = 6000; // item mais caro da loja (premium = 4500)
export const BAZUCA_RESERVE_PER_MATCH = 3; // + 1 carregado = 4 foguetes/partida
export const BAZUCA_BLAST_RADIUS = 6.5;
export const BAZUCA_SELF_DAMAGE_MULT = 0.35;
export const BAZUCA_PROJECTILE_SPEED = 42; // m/s
export const BAZUCA_PROJECTILE_GRAVITY = 2.6; // queda leve: mirar acima ao longe

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  vk7: {
    id: 'vk7',
    name: 'VK-7 · AUTOMÁTICA',
    shortLabel: 'VK-7',
    role: 'Assalto equilibrado · Carregador 60',
    magSize: 60,
    fireInterval: 0.088,
    reloadDuration: 1.55,
    damage: 23,
    headshotMult: 1.75,
    pellets: 1,
    spreadHip: 0.02,
    spreadAds: 0.0045,
    adsFov: 52,
    range: 105,
    recoilKick: 0.016,
    automatic: true,
    unlockCost: 0,
  },
  m870: {
    id: 'm870',
    name: 'M870 · CAÇADEIRA',
    shortLabel: 'M870',
    role: 'Curta distância · Tambor 36',
    magSize: 36,
    fireInterval: 0.44,
    reloadDuration: 1.7,
    damage: 16,
    headshotMult: 1.5,
    pellets: 7,
    spreadHip: 0.068,
    spreadAds: 0.042,
    adsFov: 56,
    range: 36,
    recoilKick: 0.045,
    automatic: true,
    unlockCost: 0,
  },
  awpx: {
    id: 'awpx',
    name: 'AWP-X · SNIPER',
    shortLabel: 'AWP-X',
    role: 'Mira telescópica · Carregador 30',
    magSize: 30,
    fireInterval: 0.85,
    reloadDuration: 1.85,
    damage: 94,
    headshotMult: 2.0,
    pellets: 1,
    spreadHip: 0.055,
    spreadAds: 0.0006,
    adsFov: 22,
    range: 155,
    recoilKick: 0.062,
    automatic: false,
    unlockCost: 0,
  },
  mpx9: {
    id: 'mpx9',
    name: 'MPX-9 · SUBMETRALHADORA',
    shortLabel: 'MPX-9',
    role: 'Cadência extrema CQC · Carregador 45',
    magSize: 45,
    fireInterval: 0.064,
    reloadDuration: 1.25,
    damage: 18,
    headshotMult: 1.65,
    pellets: 1,
    spreadHip: 0.016,
    spreadAds: 0.0055,
    adsFov: 56,
    range: 78,
    recoilKick: 0.012,
    automatic: true,
    unlockCost: 1800,
  },
  scarh: {
    id: 'scarh',
    name: 'SCAR-H · CARABINA PESADA',
    shortLabel: 'SCAR-H',
    role: 'Alto impacto 7.62mm · Carregador 32',
    magSize: 32,
    fireInterval: 0.125,
    reloadDuration: 1.65,
    damage: 34,
    headshotMult: 1.9,
    pellets: 1,
    spreadHip: 0.022,
    spreadAds: 0.0028,
    adsFov: 46,
    range: 125,
    recoilKick: 0.024,
    automatic: true,
    unlockCost: 3200,
  },
  bazuca: {
    id: 'bazuca',
    name: 'BAZUCA · LANÇA-FOGUETES',
    shortLabel: 'BAZUCA',
    role: 'Explosão em área · 1 foguete + 3 reserva/partida',
    magSize: 1,
    fireInterval: 0.9,
    reloadDuration: 3.5,
    damage: 165,
    headshotMult: 1.0,
    pellets: 1,
    spreadHip: 0.012,
    spreadAds: 0.003,
    adsFov: 50,
    range: 120,
    recoilKick: 0.07,
    automatic: false,
    unlockCost: BAZUCA_PRICE,
    reservePerMatch: BAZUCA_RESERVE_PER_MATCH,
    blastRadius: BAZUCA_BLAST_RADIUS,
  },
  faca: {
    id: 'faca',
    name: 'FACA · CORPO A CORPO',
    shortLabel: 'FACA',
    role: 'Grátis · Costas = abate · Botão dir./MIRAR = golpe pesado',
    magSize: 0,
    fireInterval: 0.42,
    reloadDuration: 0,
    damage: KNIFE_LIGHT_DAMAGE,
    headshotMult: 1,
    pellets: 1,
    spreadHip: 0,
    spreadAds: 0,
    adsFov: 58,
    range: KNIFE_RANGE,
    recoilKick: 0,
    automatic: true,
    unlockCost: 0,
  },
};

export function calculateDamageWithFalloff(
  weaponId: WeaponId,
  distance: number,
  isHeadshot: boolean,
): number {
  const spec = WEAPONS[weaponId];
  if (weaponId === 'faca') return distance <= KNIFE_RANGE ? KNIFE_LIGHT_DAMAGE : 0;
  if (weaponId === 'bazuca') {
    // Dano em área: `distance` é a distância ao centro da explosão.
    // 165 no centro (<=1,8 m), queda quadrática até ~21 na borda (6,5 m).
    if (distance >= BAZUCA_BLAST_RADIUS) return 0;
    if (distance <= 1.8) return spec.damage;
    const t = 1 - (distance - 1.8) / (BAZUCA_BLAST_RADIUS - 1.8);
    return Math.round(spec.damage * (0.13 + 0.87 * t * t));
  }
  if (distance > spec.range) return 0;
  let falloff = 1;
  if (weaponId === 'm870') {
    const t = Math.max(0, (distance - 8) / (spec.range - 8));
    falloff = Math.max(0.22, 1 - t * 0.78);
  } else if (weaponId === 'mpx9') {
    const t = Math.max(0, (distance - 18) / (spec.range - 18));
    falloff = Math.max(0.42, 1 - t * 0.58);
  } else if (weaponId === 'vk7') {
    const t = Math.max(0, (distance - 26) / (spec.range - 26));
    falloff = Math.max(0.55, 1 - t * 0.45);
  } else if (weaponId === 'scarh') {
    const t = Math.max(0, (distance - 38) / (spec.range - 38));
    falloff = Math.max(0.68, 1 - t * 0.32);
  }
  const base = spec.damage * falloff;
  return Math.round(base * (isHeadshot ? spec.headshotMult : 1));
}

export function getWeaponSpread(
  weaponId: WeaponId,
  adsActive: boolean,
  isMoving: boolean,
  isSprinting: boolean,
  isCrouching: boolean,
): number {
  const spec = WEAPONS[weaponId];
  let spread = adsActive ? spec.spreadAds : spec.spreadHip;
  if (isSprinting) spread *= 2.2;
  else if (isMoving) spread *= 1.35;
  if (isCrouching) spread *= 0.72;
  return spread;
}
