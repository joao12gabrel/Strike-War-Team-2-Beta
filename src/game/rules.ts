import { BRIDGE_DEF, MAP_BOUNDS, RAMPS, ROOFTOPS, STATIC_COLLIDERS, TUNNEL_DEF, UNDERPASS_DEF } from './mapData';
import type { ActorStats, BoxCollider, MatchMedal, SmokeCloudZone, TeamId, Vec3 } from './types';

export interface FloorCeilingResult {
  floorY: number;
  ceilingY: number;
}

function isInUnderpassOpenPit(x: number, z: number): boolean {
  if (x < UNDERPASS_DEF.minX || x > UNDERPASS_DEF.maxX) return false;
  return (
    (z >= UNDERPASS_DEF.tunnelMaxZ && z <= UNDERPASS_DEF.maxZ) ||
    (z >= UNDERPASS_DEF.minZ && z <= UNDERPASS_DEF.tunnelMinZ)
  );
}

export function resolveFloorAndCeiling(
  x: number,
  z: number,
  feetY: number,
  colliders: BoxCollider[] = STATIC_COLLIDERS,
): FloorCeilingResult {
  let floorY = 0;
  let ceilingY = 30;
  let handledUndergroundFloor = false;

  // Sunken underpass covered tunnel (Y = -2.9 below street, Y = 0 on street above)
  if (
    x >= UNDERPASS_DEF.minX &&
    x <= UNDERPASS_DEF.maxX &&
    z >= UNDERPASS_DEF.tunnelMinZ &&
    z <= UNDERPASS_DEF.tunnelMaxZ
  ) {
    if (feetY < -0.5) {
      floorY = UNDERPASS_DEF.floorY;
      ceilingY = Math.min(ceilingY, UNDERPASS_DEF.ceilingY);
      handledUndergroundFloor = true;
    }
  }

  // Ramps (Bridge X-ramps, Underpass Z-ramps, Rooftop exterior Z-stairs)
  for (const r of RAMPS) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      const isZ = r.axis === 'z';
      const startCoord = isZ ? (r.zStart ?? r.minZ) : r.xStart;
      const endCoord = isZ ? (r.zEnd ?? r.maxZ) : r.xEnd;
      const coord = isZ ? z : x;
      const t = (coord - startCoord) / Math.max(1e-5, Math.abs(endCoord - startCoord)) * Math.sign(endCoord - startCoord);
      const clamped = Math.max(0, Math.min(1, t));
      const rampY = r.yStart + (r.yEnd - r.yStart) * clamped;

      if (r.yEnd < 0 || r.yStart < 0) {
        // Open sunken underpass stairwell: snap to ramp when at or below street apron
        if (feetY <= 0.65) {
          floorY = rampY;
          handledUndergroundFloor = true;
        }
      } else if (feetY >= rampY - 0.85) {
        floorY = Math.max(floorY, rampY);
      }
    }
  }

  if (!handledUndergroundFloor) {
    // Check bridge deck
    if (
      x >= BRIDGE_DEF.deckMinX &&
      x <= BRIDGE_DEF.deckMaxX &&
      z >= BRIDGE_DEF.deckMinZ &&
      z <= BRIDGE_DEF.deckMaxZ
    ) {
      if (feetY >= BRIDGE_DEF.deckBottomY - 0.55) {
        floorY = Math.max(floorY, BRIDGE_DEF.deckTopY);
      } else {
        ceilingY = Math.min(ceilingY, BRIDGE_DEF.deckBottomY);
      }
    }

    // Check walkable East rooftops & stair landings
    for (const r of ROOFTOPS) {
      const onRoof = x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
      const onLanding =
        x >= r.landingMinX && x <= r.landingMaxX && z >= r.landingMinZ && z <= r.landingMaxZ;
      if (onRoof || onLanding) {
        if (feetY >= r.topY - 0.65) {
          floorY = Math.max(floorY, r.topY);
        } else if (onRoof) {
          ceilingY = Math.min(ceilingY, 4.8);
        } else {
          ceilingY = Math.min(ceilingY, r.topY - 0.35);
        }
      }
    }
  }

  // Topos de cobertura (caixas, carros, barreiras, contentores baixos):
  // saltar para cima de uma caixa/carros assenta lá em cima em vez de cair
  // através dela e ser empurrado para o lado. Só conta se os pés já estão
  // perto do topo (salto), nunca a andar ao lado/por baixo; lintéis e
  // tetos altos ficam fora pelo mesmo limiar (inalcançáveis a saltar).
  if (!handledUndergroundFloor) {
    for (const c of colliders) {
      if (c.blocksMovement === false) continue;
      if (x < c.minX || x > c.maxX || z < c.minZ || z > c.maxZ) continue;
      if (feetY >= c.maxY - 0.55 && feetY <= c.maxY + 1.6 && c.maxY + 1.3 <= ceilingY) {
        floorY = Math.max(floorY, c.maxY);
      }
    }
  }

  // Check West tunnel ceiling
  if (
    x >= TUNNEL_DEF.minX &&
    x <= TUNNEL_DEF.maxX &&
    z >= TUNNEL_DEF.minZ &&
    z <= TUNNEL_DEF.maxZ
  ) {
    ceilingY = Math.min(ceilingY, TUNNEL_DEF.roofY);
  }

  return { floorY, ceilingY };
}

export function resolveHorizontalCollision(
  x: number,
  z: number,
  feetY: number,
  actorHeight: number,
  radius: number,
  colliders: BoxCollider[] = STATIC_COLLIDERS,
): { x: number; z: number } {
  let nx = Math.max(MAP_BOUNDS.minX + radius, Math.min(MAP_BOUNDS.maxX - radius, x));
  let nz = Math.max(MAP_BOUNDS.minZ + radius, Math.min(MAP_BOUNDS.maxZ - radius, z));
  const headY = feetY + actorHeight;

  for (let pass = 0; pass < 4; pass++) {
    for (const c of colliders) {
      if (c.blocksMovement === false) continue;
      // Ignore collider if completely above or below the actor (step-up allowance 0.35m)
      if (c.maxY <= feetY + 0.35 || c.minY >= headY - 0.05) continue;

      const closestX = Math.max(c.minX, Math.min(nx, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(nz, c.maxZ));
      const dx = nx - closestX;
      const dz = nz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          nx += (dx / dist) * overlap;
          nz += (dz / dist) * overlap;
        } else {
          // Inside box: push out along nearest edge
          const penLeft = Math.abs(nx - c.minX);
          const penRight = Math.abs(c.maxX - nx);
          const penTop = Math.abs(nz - c.minZ);
          const penBot = Math.abs(c.maxZ - nz);
          const minPen = Math.min(penLeft, penRight, penTop, penBot);
          if (minPen === penLeft) nx = c.minX - radius;
          else if (minPen === penRight) nx = c.maxX + radius;
          else if (minPen === penTop) nz = c.minZ - radius;
          else nz = c.maxZ + radius;
        }
      }
    }
  }

  nx = Math.max(MAP_BOUNDS.minX + radius, Math.min(MAP_BOUNDS.maxX - radius, nx));
  nz = Math.max(MAP_BOUNDS.minZ + radius, Math.min(MAP_BOUNDS.maxZ - radius, nz));
  return { x: nx, z: nz };
}

export function rayIntersectsAABBWithNormal(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  box: BoxCollider,
): { t: number; normal: Vec3 } | null {
  let tMin = 0;
  let tMax = maxDist;
  let hitAxis: 'x' | 'y' | 'z' = 'y';
  let hitSign = 1;

  // X slab
  if (Math.abs(dx) < 1e-8) {
    if (ox < box.minX || ox > box.maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (box.minX - ox) * inv;
    let t2 = (box.maxX - ox) * inv;
    let s = dx > 0 ? -1 : 1;
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
    }
    if (t1 > tMin) {
      tMin = t1;
      hitAxis = 'x';
      hitSign = s;
    }
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  // Y slab
  if (Math.abs(dy) < 1e-8) {
    if (oy < box.minY || oy > box.maxY) return null;
  } else {
    const inv = 1 / dy;
    let t1 = (box.minY - oy) * inv;
    let t2 = (box.maxY - oy) * inv;
    const s = dy > 0 ? -1 : 1;
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
    }
    if (t1 > tMin) {
      tMin = t1;
      hitAxis = 'y';
      hitSign = s;
    }
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  // Z slab
  if (Math.abs(dz) < 1e-8) {
    if (oz < box.minZ || oz > box.maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (box.minZ - oz) * inv;
    let t2 = (box.maxZ - oz) * inv;
    const s = dz > 0 ? -1 : 1;
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
    }
    if (t1 > tMin) {
      tMin = t1;
      hitAxis = 'z';
      hitSign = s;
    }
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (tMin < 0 || tMin > maxDist) return null;
  const normal: Vec3 =
    hitAxis === 'x'
      ? { x: hitSign, y: 0, z: 0 }
      : hitAxis === 'y'
        ? { x: 0, y: hitSign, z: 0 }
        : { x: 0, y: 0, z: hitSign };
  return { t: tMin, normal };
}

export function rayIntersectsAABB(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  box: BoxCollider,
): number | null {
  const res = rayIntersectsAABBWithNormal(ox, oy, oz, dx, dy, dz, maxDist, box);
  return res ? res.t : null;
}

export function raycastEnvironment(
  origin: Vec3,
  dir: Vec3,
  maxDist: number,
  colliders: BoxCollider[] = STATIC_COLLIDERS,
): { distance: number; hitPoint: Vec3; normal: Vec3; colliderId?: string } | null {
  let closest = maxDist;
  let hit = false;
  let hitNormal: Vec3 = { x: 0, y: 1, z: 0 };
  let colliderId: string | undefined;

  for (const c of colliders) {
    if (c.blocksBullets === false) continue;
    const res = rayIntersectsAABBWithNormal(
      origin.x,
      origin.y,
      origin.z,
      dir.x,
      dir.y,
      dir.z,
      closest,
      c,
    );
    if (res !== null && res.t < closest) {
      closest = res.t;
      hit = true;
      hitNormal = res.normal;
      colliderId = c.id;
    }
  }

  // Street floor hit (y = 0) skipping open sunken underpass stairpits
  if (dir.y < -1e-5 && origin.y > 0) {
    const tFloor = -origin.y / dir.y;
    if (tFloor > 0 && tFloor < closest) {
      const hitX = origin.x + dir.x * tFloor;
      const hitZ = origin.z + dir.z * tFloor;
      if (!isInUnderpassOpenPit(hitX, hitZ)) {
        closest = tFloor;
        hit = true;
        hitNormal = { x: 0, y: 1, z: 0 };
        colliderId = 'floor';
      }
    }
  }

  if (!hit) return null;
  return {
    distance: closest,
    hitPoint: {
      x: origin.x + dir.x * closest,
      y: origin.y + dir.y * closest,
      z: origin.z + dir.z * closest,
    },
    normal: hitNormal,
    colliderId,
  };
}

export function rayIntersectsSphere(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
): boolean {
  const fx = ox - cx;
  const fy = oy - cy;
  const fz = oz - cz;
  const b = 2 * (fx * dx + fy * dy + fz * dz);
  const c = fx * fx + fy * fy + fz * fz - radius * radius;
  if (c <= 0) return true; // Origin inside smoke cloud
  const disc = b * b - 4 * c;
  if (disc < 0) return false;
  const sqrtD = Math.sqrt(disc);
  const t1 = (-b - sqrtD) / 2;
  const t2 = (-b + sqrtD) / 2;
  return (t1 >= 0 && t1 <= maxDist) || (t2 >= 0 && t2 <= maxDist);
}

export function hasLineOfSight(
  from: Vec3,
  to: Vec3,
  colliders: BoxCollider[] = STATIC_COLLIDERS,
  smokeClouds: SmokeCloudZone[] = [],
): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.01) return true;
  const dir = { x: dx / dist, y: dy / dist, z: dz / dist };
  for (const c of colliders) {
    if (c.blocksBullets === false) continue;
    const t = rayIntersectsAABB(from.x, from.y, from.z, dir.x, dir.y, dir.z, dist - 0.15, c);
    if (t !== null) return false;
  }
  for (const sc of smokeClouds) {
    if (rayIntersectsSphere(from.x, from.y, from.z, dir.x, dir.y, dir.z, dist, sc.x, sc.y + 1.0, sc.z, sc.radius)) {
      return false;
    }
  }
  return true;
}

export function detectNearCoverSide(
  x: number,
  y: number,
  z: number,
  yaw: number,
  colliders: BoxCollider[] = STATIC_COLLIDERS,
): -1 | 0 | 1 {
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);

  // Check if there is a solid cover wall directly in front (0.7m - 1.35m)
  const frontOrigin = { x, y: y + 1.15, z };
  const frontHit = raycastEnvironment(frontOrigin, { x: fwdX, y: 0, z: fwdZ }, 1.45, colliders);
  if (!frontHit) return 0;

  // Check left vs right openness to suggest peek direction
  const leftOrigin = { x: x - rightX * 0.65, y: y + 1.15, z: z - rightZ * 0.65 };
  const rightOrigin = { x: x + rightX * 0.65, y: y + 1.15, z: z + rightZ * 0.65 };
  const leftBlocked = raycastEnvironment(leftOrigin, { x: fwdX, y: 0, z: fwdZ }, 2.2, colliders);
  const rightBlocked = raycastEnvironment(rightOrigin, { x: fwdX, y: 0, z: fwdZ }, 2.2, colliders);

  if (!leftBlocked && rightBlocked) return -1;
  if (!rightBlocked && leftBlocked) return 1;
  return !rightBlocked ? 1 : -1;
}

// ------------------------------------------------- cobertura / peek / câmara
// Regras puras partilhadas pelo GameEngine (testáveis sem renderer):
// chegar ao canto de forma controlada, tiro do peek sem bater na
// cobertura, lean sem disparar através do canto, câmara 3.ª pessoa sem
// atravessar a parede traseira e convergência do tiro com a mira real.

/** Distância do corpo ao canto da face no lado do peek (m, ao longo da tangente). */
export function coverEdgeDistance(
  tCoord: number,
  tSign: number,
  peekSide: -1 | 1,
  tMin: number,
  tMax: number,
): number {
  return peekSide * tSign > 0 ? tMax - tCoord : tCoord - tMin;
}

/** Inseto do corpo em relação ao canto quando o deslize pára (m). */
export const COVER_CORNER_INSET = 0.5;

/**
 * Velocidade do deslize controlado até ao canto enquanto o jogador mira
 * (ADS) ou faz blind fire encostado a uma parede alta. Só avança para o
 * canto do lado bloqueado, com teto de velocidade e abrandamento à
 * chegada; nunca inverte (sem oscilação) e pára se houver obstáculo no
 * caminho ou se o jogador estiver a deslizar manualmente (input manda).
 * Longe do canto o peek visual continua a ser só inclinação — é este
 * deslize, despoletado pela mira/disparo, que leva o corpo ao canto.
 */
export function coverSlideSpeed(
  edgeDist: number,
  opts: { blindFire?: boolean; blocked?: boolean; manualAlong?: boolean } = {},
): number {
  if (opts.blocked || opts.manualAlong) return 0;
  const remaining = edgeDist - COVER_CORNER_INSET;
  if (!Number.isFinite(remaining) || remaining <= 0.02) return 0;
  const cap = opts.blindFire ? 3.1 : 2.4;
  return Math.min(cap, remaining * 3.4);
}

/**
 * Deslocamento lateral da ORIGEM do tiro durante o peek em ADS. A
 * animação do peek demora ~0,2 s a expor o olho; sem isto os primeiros
 * tiros batiam na própria cobertura mesmo já no canto. Perto do canto a
 * origem usa já a exposição final (olho/arma passados do canto); a meio
 * da parede NÃO teleporta a origem — aí quem resolve é o deslize
 * controlado até ao canto.
 */
export function coverPeekShotOffset(edgeDist: number, animatedOffset: number): number {
  if (edgeDist > 0.9) return animatedOffset;
  return Math.max(animatedOffset, Math.min(0.8, edgeDist + 0.22));
}

/**
 * Blind fire em parede alta só dispara quando a arma já passa o canto
 * (alcance do braço ~0,7 m). Antes disso o disparo fica pendente
 * enquanto o corpo desliza para o canto — sem gastar munição na parede.
 */
export function blindFireClear(edgeDist: number): boolean {
  return edgeDist <= 0.55;
}

/**
 * Lean seguro: o deslocamento lateral do olho/arma nunca passa uma
 * parede lateral (margem 0,18 m). A câmara e a origem do tiro usam o
 * MESMO valor — antes o tiro usava o lean bruto e disparava através do
 * canto mesmo com a câmara travada pela parede.
 */
export function safeLeanOffset(currentOffset: number, wallDist: number | null): number {
  const capped = Math.max(-0.54, Math.min(0.54, currentOffset));
  if (wallDist === null || !Number.isFinite(wallDist)) return capped;
  const sign = Math.sign(capped);
  return sign * Math.max(0, Math.min(Math.abs(capped), wallDist - 0.18));
}

/**
 * Distância da câmara 3.ª pessoa atrás do pivô: NUNCA atravessa a
 * parede traseira (corredores). Antes havia um mínimo forçado de
 * 1,15–1,7 m que punha a câmara do outro lado da parede; agora em
 * espaço apertado a câmara fica perto (o motor sobe-a para não entrar
 * na cabeça) em vez de furar a geometria.
 */
export function cameraBackDistance(desired: number, wallDist: number | null): number {
  if (wallDist === null || !Number.isFinite(wallDist)) return desired;
  return Math.max(0.08, Math.min(desired, wallDist - 0.28));
}

/**
 * Distância do alvo sob a mira (raio da câmara pelo centro do ecrã).
 * Impactos entre a câmara e a arma (parede atrás do jogador, corpo
 * próprio) não são o alvo: só contam impactos para lá da origem do
 * tiro. Sem impacto válido devolve null (converge ao alcance máximo).
 */
export function crosshairTargetDistance(
  cameraToOriginDist: number,
  envDist: number | null,
  actorDists: Array<number | null>,
  range: number,
): number | null {
  const minValid = cameraToOriginDist + 0.25;
  let best: number | null = null;
  const consider = (d: number | null) => {
    if (d === null || !Number.isFinite(d)) return;
    if (d <= minValid || d > range) return;
    if (best === null || d < best) best = d;
  };
  consider(envDist);
  for (const d of actorDists) consider(d);
  return best;
}

/**
 * Direção do tiro convergida: da origem (olho/arma) para o ponto sob a
 * mira real da câmara. Se o ponto estiver colado à origem ou atrás
 * dela (alvo encostado), cai para a direção de mira do jogador em vez
 * de gerar um tiro lateral/para trás instável.
 */
export function convergeShotDirection(
  origin: Vec3,
  cameraPos: Vec3,
  crosshairDir: Vec3,
  targetDist: number | null,
  fallbackDir: Vec3,
  range: number,
): Vec3 {
  const dist = targetDist ?? range;
  const tx = cameraPos.x + crosshairDir.x * dist;
  const ty = cameraPos.y + crosshairDir.y * dist;
  const tz = cameraPos.z + crosshairDir.z * dist;
  const dx = tx - origin.x;
  const dy = ty - origin.y;
  const dz = tz - origin.z;
  const len = Math.hypot(dx, dy, dz);
  const forwardDot = dx * crosshairDir.x + dy * crosshairDir.y + dz * crosshairDir.z;
  if (len < 0.8 || forwardDot <= 0) {
    const fl = Math.max(1e-6, Math.hypot(fallbackDir.x, fallbackDir.y, fallbackDir.z));
    return { x: fallbackDir.x / fl, y: fallbackDir.y / fl, z: fallbackDir.z / fl };
  }
  return { x: dx / len, y: dy / len, z: dz / len };
}

/**
 * Deslocamento do CENTRO DO CORPO (rig + hitbox) no peek. Antes o corpo
 * inteiro deslocava 0,62 m: com o inseto de 0,5 m o centro passava o
 * canto e o soldado ficava exposto de costas ao lado da parede (fotos).
 * Agora o centro fica sempre ≥0,30 m atrás do canto — só ombro/cabeça/
 * arma (olho, abaixo) passam a esquina, como no GTA.
 */
export function coverBodyPeekOffset(edgeDist: number, peek: number): number {
  const p = Math.max(0, Math.min(1, peek));
  const maxShift = Math.max(0, Math.min(0.34, edgeDist - 0.3));
  return maxShift * p;
}

/**
 * Deslocamento do OLHO/arma no peek: pode passar o canto (é o que
 * espreita), limitado a 0,72 m e proporcional à animação. Separado do
 * corpo para a câmara/tiro verem à volta sem expor o tronco inteiro.
 */
export function coverEyePeekOffset(edgeDist: number, peek: number): number {
  const p = Math.max(0, Math.min(1, peek));
  const reach = Math.min(0.72, Math.max(0.45, edgeDist + 0.22));
  return reach * p;
}

/**
 * Tiro do peek em ADS só está livre quando a origem final já passa o
 * canto com margem. Antes, a meio de parede alta, os tiros batiam na
 * própria cobertura enquanto o corpo deslizava (bala "desviava" para a
 * parede); agora ficam pendentes como o blind fire, sem gastar munição.
 */
export function coverPeekShotClear(edgeDist: number): boolean {
  return coverPeekShotOffset(edgeDist, coverEyePeekOffset(edgeDist, 1)) >= edgeDist + 0.1;
}

/**
 * Coordenada ao longo da face travada dentro da cobertura (inseto dos
 * cantos). Faces estreitas (< 2×inseto) centram o corpo em vez de o
 * empurrar para lá do canto oposto.
 */
export function clampCoverTangentCoord(
  tCoord: number,
  tMin: number,
  tMax: number,
  inset = COVER_CORNER_INSET,
): number {
  if (tMax - tMin <= inset * 2) return (tMin + tMax) / 2;
  return Math.max(tMin + inset, Math.min(tMax - inset, tCoord));
}

/**
 * Clearance da arma em cobertura: o raycast "parede à frente do cano"
 * dava ~1 encostado à parede e somava com a pose pronta da cobertura —
 * arma vertical/atravessada no peito (0,95 + 0,55 rad). Escondido fica
 * só um toque diagonal (≤0,1); no peek/blind fire vai a zero para a
 * arma apontar para a frente/lateral, na direção do tiro.
 */
export function coverWeaponClearance(
  raw: number,
  inCover: boolean,
  peek: number,
  blind: number,
): number {
  const clamped = Math.max(0, Math.min(1, raw));
  if (!inCover) return clamped;
  const exposed = Math.max(0, Math.min(1, Math.max(peek, blind)));
  if (exposed >= 0.6) return 0;
  return Math.min(clamped, 0.1) * (1 - exposed / 0.6);
}

/**
 * Yaw do rig em cobertura: escondido, costas/ombro square à parede
 * (quase sem torcer para a mira através da parede); peek/blind roda
 * para a direção da mira. Ângulos com wrap correto.
 */
export function coverRigYaw(
  coverYaw: number,
  aimYaw: number,
  peek: number,
  blind: number,
): number {
  let d = aimYaw - coverYaw;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  const exposed = Math.max(0, Math.min(1, Math.max(peek, blind)));
  return coverYaw + d * (0.05 + 0.95 * exposed);
}

/**
 * Offset da câmara de cobertura em relação ao corpo: atrás na normal
 * (fora da parede, nunca dentro dela), deslocada para o lado do peek e
 * acima da cabeça escondido para ver o canto/inimigos. O peso cai a
 * zero quando o jogador mira para fora (longe da parede) — aí manda a
 * câmara 3.ª pessoa normal atrás da mira.
 */
export function coverCameraOffset(
  nx: number,
  nz: number,
  tx: number,
  tz: number,
  peekSide: -1 | 1,
  peek: number,
  portrait: boolean,
  lookDotNormal: number,
): { x: number; y: number; z: number; weight: number } {
  const p = Math.max(0, Math.min(1, peek));
  const weight = Math.max(0, Math.min(1, 0.5 - 0.5 * lookDotNormal));
  const back = (portrait ? 3.0 : 2.7) - 0.45 * p;
  const side = peekSide * ((portrait ? 0.72 : 0.88) - 0.18 * p);
  return {
    x: nx * back + tx * side,
    y: 2.05 - 0.28 * p,
    z: nz * back + tz * side,
    weight,
  };
}

/**
 * Ponto da boca da arma a partir do olho: lado do ombro, abaixo da
 * linha de mira e à frente. É daqui que a bala nasce (não do olho).
 */
export function muzzlePoint(
  eye: Vec3,
  rightX: number,
  rightZ: number,
  dir: Vec3,
  side: number,
  drop: number,
  forward: number,
): Vec3 {
  return {
    x: eye.x + rightX * side + dir.x * forward,
    y: eye.y - drop + dir.y * forward,
    z: eye.z + rightZ * side + dir.z * forward,
  };
}

/**
 * Troca deliberada de canto em cobertura: só com mira claramente para o
 * outro lado ou deslize manual forte para lá. Variações pequenas nunca
 * invertem (boneco não mexe sozinho), mas mirar/deslizar para o outro
 * canto já não fica preso ao lado inicial — era o "um lado dispara, o
 * outro não" (sobretudo em cobertura baixa, onde o lado nunca atualizava
 * e a câmara ficava deslocada para o canto errado).
 */
export function coverPeekSideSwitch(
  current: -1 | 1,
  alongAim: number,
  manualAlong = 0,
): -1 | 1 {
  if (alongAim * current < -0.5 || manualAlong * current < -0.6) {
    return current === 1 ? -1 : 1;
  }
  return current;
}

/**
 * Boca da arma em cobertura construída na moldura da parede: deslocada
 * para o lado do PEEK (não sempre para o ombro direito). Com o ombro
 * direito fixo, espreitar pela esquerda recolhia a boca ~0,17 m para
 * trás do canto (tiro na cobertura/inclinado) e pela direita expunha-a
 * — assimetria de um lado só. Aqui os dois cantos são espelho exato.
 */
export function coverMuzzlePoint(
  eye: Vec3,
  tx: number,
  tz: number,
  peekSide: -1 | 1,
  dir: Vec3,
  lateral: number,
  drop: number,
  forward: number,
): Vec3 {
  return {
    x: eye.x + tx * peekSide * lateral + dir.x * forward,
    y: eye.y - drop + dir.y * forward,
    z: eye.z + tz * peekSide * lateral + dir.z * forward,
  };
}

/**
 * Garante a boca da arma passada do canto com margem, nos dois lados:
 * se ficar atrás da esquina (mirar quase perpendicular à parede com o
 * ombro do lado interior), empurra-a ao longo da tangente até à margem
 * — a bala nasce fora da cobertura e vai direita ao ponto da mira.
 */
export function ensureCoverMuzzleClear(
  muzzle: Vec3,
  cornerX: number,
  cornerZ: number,
  tx: number,
  tz: number,
  peekSide: -1 | 1,
  minBeyond = 0.18,
): Vec3 {
  const beyond = (muzzle.x - cornerX) * tx * peekSide + (muzzle.z - cornerZ) * tz * peekSide;
  if (beyond >= minBeyond) return muzzle;
  const push = minBeyond - beyond;
  return {
    x: muzzle.x + tx * peekSide * push,
    y: muzzle.y,
    z: muzzle.z + tz * peekSide * push,
  };
}

/**
 * Sinal do peek em relação à mira (+1 espreita pela direita do jogador,
 * -1 pela esquerda): espelha pose do tronco/arma e ombro da câmara.
 * Sem espelho, a pose fixa inclinava a arma para dentro da cobertura
 * num dos cantos e para fora no outro (tiro inclinado na foto).
 */
export function coverPeekRelativeSign(
  tx: number,
  tz: number,
  peekSide: -1 | 1,
  rightX: number,
  rightZ: number,
): -1 | 1 {
  return tx * peekSide * rightX + tz * peekSide * rightZ >= 0 ? 1 : -1;
}

/**
 * Direção do tiro da boca da arma para o ponto sob a mira: o traçador
 * (boca -> impacto) fica colinear com a bala e passa pelo ponto da
 * mira, sem o desvio lateral/vertical de nascer no olho ao lado da
 * arma. Alvo colado/atrás da boca cai para a direção de mira.
 */
export function shotDirectionFromMuzzle(
  muzzle: Vec3,
  target: Vec3,
  fallbackDir: Vec3,
): Vec3 {
  const dx = target.x - muzzle.x;
  const dy = target.y - muzzle.y;
  const dz = target.z - muzzle.z;
  const len = Math.hypot(dx, dy, dz);
  const forwardDot = dx * fallbackDir.x + dy * fallbackDir.y + dz * fallbackDir.z;
  if (len < 0.5 || forwardDot <= 0) {
    const fl = Math.max(1e-6, Math.hypot(fallbackDir.x, fallbackDir.y, fallbackDir.z));
    return { x: fallbackDir.x / fl, y: fallbackDir.y / fl, z: fallbackDir.z / fl };
  }
  return { x: dx / len, y: dy / len, z: dz / len };
}

/**
 * Layout do viewmodel 1.ª pessoa (arma + braços/mãos). Antes escala
 * 0,47 a z=-0,72: arma e mãos a metade do tamanho real, braços
 * pequeninos sem lógica e arma afastada (foto Android). Agora escala
 * proporcional (~0,85, geometria em metros reais), arma perto, centro
 * livre na anca (deslocada à direita/baixo) e ADS centrado com a mira
 * (y local ~0,095) exatamente no centro do ecrã. A culatra mais longa
 * (z local 0,49) fica sempre à frente do near plane (sem cortes).
 */
export function viewmodelLayout(opts: {
  portrait: boolean;
  ads: boolean;
  sprinting?: boolean;
  grenadeCharging?: boolean;
  clearance?: number;
  /** tan(FOV ADS/2) / tan(FOV base/2); 1 fora de ADS. */
  adsFovRatio?: number;
}): { scale: number; x: number; y: number; z: number } {
  const clearance = Math.max(0, Math.min(1, opts.clearance ?? 0));
  const baseScale = 0.85;
  const ratio = Math.max(0.25, Math.min(1, opts.adsFovRatio ?? 1));
  const scale = opts.ads ? baseScale * Math.pow(ratio, 0.35) : baseScale;
  const hipX = opts.portrait ? 0.11 : 0.15;
  const x = (opts.ads ? 0 : opts.sprinting ? hipX * 0.7 : hipX) - 0.04 * clearance;
  const y =
    (opts.ads
      ? -scale * 0.095
      : opts.grenadeCharging
        ? -0.24
        : opts.sprinting
          ? -0.22
          : opts.portrait
            ? -0.18
            : -0.19) +
    0.06 * clearance;
  const z = (opts.ads ? -0.68 : opts.portrait ? -0.58 : -0.6) + 0.025 * clearance;
  return { scale, x, y, z };
}

export function calculateGrenadeBlastDamage(distance: number): number {
  const maxRadius = 7.2;
  if (distance >= maxRadius) return 0;
  if (distance <= 1.6) return 115;
  const t = 1 - (distance - 1.6) / (maxRadius - 1.6);
  return Math.round(115 * t * t);
}

export function getZoneLabel(x: number, y: number, z: number): string {
  if (
    y < -0.5 &&
    x >= UNDERPASS_DEF.minX - 0.6 &&
    x <= UNDERPASS_DEF.maxX + 0.6 &&
    z >= UNDERPASS_DEF.minZ &&
    z <= UNDERPASS_DEF.maxZ
  ) {
    return 'no Túnel Subterrâneo';
  }
  if (y >= 4.9 && x >= 16 && x <= 30) {
    if (z >= 12 && z <= 24) return 'no Telhado Sul-Este';
    if (z >= -24 && z <= -12) return 'no Telhado Norte-Este';
  }
  if (
    x >= TUNNEL_DEF.minX - 0.5 &&
    x <= TUNNEL_DEF.maxX + 0.5 &&
    z >= TUNNEL_DEF.minZ &&
    z <= TUNNEL_DEF.maxZ
  ) {
    return 'no Túnel';
  }
  // Secret service passage (west of the tunnel, exit behind the red gate):
  // named like its waypoints/minimap hint, not lumped into the west alley.
  if (x >= -37.2 && x <= -33.8 && z >= -36.5 && z <= 22.5) {
    return z <= -34 ? 'na Saída da Passagem' : 'na Passagem de Serviço';
  }
  if (x < -34.5) {
    return 'no Beco Oeste';
  }
  // Abandoned ruin corners (east flank), before the base labels swallow
  // them: south = Oficina Abandonada, north = Armazém em Ruínas.
  if (x >= 35.5 && z >= 26 && z <= 36) return 'na Oficina Abandonada';
  if (x >= 35.5 && z >= -36 && z <= -26) return 'no Armazém em Ruínas';
  if (
    y >= 2.1 &&
    x >= BRIDGE_DEF.westRampMinX &&
    x <= BRIDGE_DEF.eastRampMaxX &&
    z >= BRIDGE_DEF.deckMinZ - 0.5 &&
    z <= BRIDGE_DEF.deckMaxZ + 0.5
  ) {
    return 'na Ponte';
  }
  if (x >= 16 && x <= 28 && z >= 12 && z <= 24) return 'na Casa Sul-Este';
  if (x >= 16 && x <= 28 && z >= -24 && z <= -12) return 'na Casa Norte-Este';
  if (x >= -22 && x <= -12 && z >= 13 && z <= 23) return 'no Armazém Sul-Oeste';
  if (x >= -22 && x <= -12 && z >= -23 && z <= -13) return 'no Armazém Norte-Oeste';
  if (z >= 30) return 'na Base Azul';
  if (z <= -30) return 'na Base Vermelha';
  if (Math.abs(x) <= 12 && Math.abs(z) <= 12) return 'na Avenida Central';
  if (x >= 30) return 'na Praça Este';
  if (x >= 25) return 'no Pátio Este';
  return 'na Rua Central';
}

export function checkMatchWinner(
  blueScore: number,
  redScore: number,
  targetKills: number,
  timeRemainingSec: number,
): TeamId | 'draw' | null {
  if (blueScore >= targetKills && blueScore > redScore) return 'blue';
  if (redScore >= targetKills && redScore > blueScore) return 'red';
  if (timeRemainingSec <= 0) {
    if (blueScore > redScore) return 'blue';
    if (redScore > blueScore) return 'red';
    return 'draw';
  }
  return null;
}

export function sortScoreboard(rows: ActorStats[]): ActorStats[] {
  return [...rows].sort((a, b) => {
    if (b.kills !== a.kills) return b.kills - a.kills;
    const bAst = b.assists ?? 0;
    const aAst = a.assists ?? 0;
    if (bAst !== aAst) return bAst - aAst;
    if (a.deaths !== b.deaths) return a.deaths - b.deaths;
    return b.damageDealt - a.damageDealt;
  });
}

export function computeMatchAwards(rows: ActorStats[]): MatchMedal[] {
  if (rows.length === 0) return [];

  const mvpScore = (r: ActorStats) =>
    r.kills * 3 + (r.assists ?? 0) * 1.5 + r.damageDealt / 100 + (r.headshots ?? 0) * 0.8 - r.deaths * 0.5;

  const mvpWinner = [...rows].sort((a, b) => {
    const d = mvpScore(b) - mvpScore(a);
    if (Math.abs(d) > 0.01) return d;
    if (b.kills !== a.kills) return b.kills - a.kills;
    return b.damageDealt - a.damageDealt;
  })[0];

  const hsQualified = rows.filter((r) => r.kills >= 1);
  const hsPool = hsQualified.length > 0 ? hsQualified : rows;
  const hsRateOf = (r: ActorStats) => (r.kills > 0 ? (r.headshots ?? 0) / r.kills : 0);
  const headhunterWinner = [...hsPool].sort((a, b) => {
    const rateDiff = hsRateOf(b) - hsRateOf(a);
    if (Math.abs(rateDiff) > 0.001) return rateDiff;
    const hsDiff = (b.headshots ?? 0) - (a.headshots ?? 0);
    if (hsDiff !== 0) return hsDiff;
    return b.kills - a.kills;
  })[0];
  const hhPct = headhunterWinner.kills > 0
    ? Math.min(100, Math.round(((headhunterWinner.headshots ?? 0) / headhunterWinner.kills) * 100))
    : 0;

  const playmakerWinner = [...rows].sort((a, b) => {
    const astDiff = (b.assists ?? 0) - (a.assists ?? 0);
    if (astDiff !== 0) return astDiff;
    if (b.damageDealt !== a.damageDealt) return b.damageDealt - a.damageDealt;
    return b.kills - a.kills;
  })[0];

  const heavyWinner = [...rows].sort((a, b) => {
    if (b.damageDealt !== a.damageDealt) return b.damageDealt - a.damageDealt;
    return b.kills - a.kills;
  })[0];

  return [
    {
      id: 'mvp',
      title: 'MVP da Partida',
      subtitle: 'Melhor jogador global',
      winnerId: mvpWinner.id,
      winnerName: mvpWinner.name,
      winnerTeam: mvpWinner.team,
      isPlayer: mvpWinner.isPlayer,
      metricLabel: `${mvpWinner.kills} A · ${mvpWinner.assists ?? 0} AST · ${mvpWinner.damageDealt} dano`,
      bonusPoints: 90,
    },
    {
      id: 'headhunter',
      title: 'Precisão na Cabeça',
      subtitle: 'Maior taxa de headshots',
      winnerId: headhunterWinner.id,
      winnerName: headhunterWinner.name,
      winnerTeam: headhunterWinner.team,
      isPlayer: headhunterWinner.isPlayer,
      metricLabel: `${hhPct}% HS (${headhunterWinner.headshots ?? 0}/${headhunterWinner.kills})`,
      bonusPoints: 55,
    },
    {
      id: 'playmaker',
      title: 'Mestre de Assistências',
      subtitle: 'Mais abates assistidos',
      winnerId: playmakerWinner.id,
      winnerName: playmakerWinner.name,
      winnerTeam: playmakerWinner.team,
      isPlayer: playmakerWinner.isPlayer,
      metricLabel: `${playmakerWinner.assists ?? 0} assistências`,
      bonusPoints: 45,
    },
    {
      id: 'heavy_hitter',
      title: 'Força Letal',
      subtitle: 'Maior dano total infligido',
      winnerId: heavyWinner.id,
      winnerName: heavyWinner.name,
      winnerTeam: heavyWinner.team,
      isPlayer: heavyWinner.isPlayer,
      metricLabel: `${heavyWinner.damageDealt} dano`,
      bonusPoints: 50,
    },
  ];
}
