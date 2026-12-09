import * as THREE from 'three';
import {
  type FactionId,
  type HeadgearId,
  type OutfitStyleId,
  resolveSoldierPalette,
  SOLDIER_CHARACTERS,
  type SoldierCamoId,
  type SoldierCharacterId,
  WEAPON_SKINS,
  type WeaponAttachments,
  type WeaponSkinId,
  type CustomAppearance,
  sanitizeCustomAppearance,
} from './customization';
import type { TeamId, WeaponId } from './types';

export interface SoldierVisualOptions {
  characterId?: SoldierCharacterId;
  outfitStyle?: OutfitStyleId;
  headgearId?: HeadgearId;
  weaponSkinId?: WeaponSkinId;
  attachments?: Partial<WeaponAttachments>;
  /** Personalização gratuita criada pelo jogador (cores + acessório). */
  customAppearance?: CustomAppearance;
}

export type SoldierRelation = 'ally' | 'enemy' | 'self';

/** Optional per-frame animation context; omitted fields keep legacy behaviour. */
export interface SoldierAnimOptions {
  /** True while the actor is off the ground (jump / fall). */
  airborne?: boolean;
  /** Vertical velocity in m/s (positive = rising). Drives jump/fall/land poses. */
  verticalSpeed?: number;
  /** True while aiming down sights: tighter, steadier weapon pose. */
  aiming?: boolean;
  /**
   * 0..1 wall/cover proximity in front of the muzzle (engine raycast).
   * Raises and tucks the weapon so the barrel never spears through the
   * wall the soldier is hugging (GTA-style weapon raise).
   */
  weaponClearance?: number;
  /** 0..1 jump anticipation dip (knees bend, arms swing back) pre-takeoff. */
  jumpPrep?: number;
  /** Escudo de energia 0..1 (fração do teto): bolha translúcida visível. */
  shieldFrac?: number;
  /** Encostado a cobertura (GTA): corpo de lado/baixo, arma pronta a espreitar. */
  inCover?: boolean;
  /** 0..1 espreitar da cobertura (mirar/disparar): levanta/inclina e aponta. */
  coverPeek?: number;
  /** Lado do peek em relação à mira (+1 direita, -1 esquerda): espelha a pose. */
  coverSide?: -1 | 1;
  /** -1..1 movimento lateral local (+ = para a direita dele): passo cruzado. */
  strafe?: number;
  /** 0..1 progresso real da recarga: sincroniza o ciclo do braço. */
  reloadProgress?: number;
}

/**
 * Gait phase rate (rad per metre travelled). One full 2π cycle = two
 * steps, so steps/s = speed * rate / π. Shared by the rig, the camera
 * bob and the footstep trigger so feet, body and sound stay in sync:
 * walk 5.2 m/s → ~3.6 steps/s, sprint 7.6 m/s → ~4.8 steps/s,
 * crouch 2.7 m/s → ~2.6 steps/s.
 */
export function gaitPhaseRate(crouching: boolean, sprinting: boolean): number {
  return crouching ? 3.0 : sprinting ? 2.0 : 2.2;
}

/** Muzzle reach (m from the chest) used for wall-clearance raycasts. */
export function weaponReachMeters(weaponId: WeaponId): number {
  switch (weaponId) {
    case 'bazuca':
      return 1.35;
    case 'awpx':
      return 1.15;
    case 'scarh':
      return 1.0;
    case 'm870':
      return 0.95;
    case 'faca':
      return 0.42;
    case 'mpx9':
      return 0.7;
    default:
      return 0.9;
  }
}

export interface ArticulatedSoldierRig {
  root: THREE.Group;
  bodyPivot: THREE.Group; // handles crouch, athletic sprint lean, & lean tilt
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  weaponHolder: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftShinPivot: THREE.Group;
  rightShinPivot: THREE.Group;
  leftBootPivot: THREE.Group;
  rightBootPivot: THREE.Group;
  weaponMeshes: Record<WeaponId, THREE.Group>;
  /** Small, short-lived flash at the held weapon's muzzle (3rd person / bots). */
  muzzleFlash: THREE.Mesh;
  flashMaterials: THREE.MeshStandardMaterial[];
  shadowDisc: THREE.Mesh;
  nameSprite: THREE.Sprite | null;
  overheadBeacon: THREE.Mesh | null;
  overheadHalo: THREE.Mesh | null;
  /** Bolha do escudo de energia (visível só com escudo > 0). */
  shieldBubble: THREE.Mesh;
  shieldBubbleMat: THREE.MeshStandardMaterial;
  coverBlend: number;
  hudState: {
    name: string;
    relation: SoldierRelation;
    lastHp: number;
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    texture: THREE.CanvasTexture;
  } | null;
  hitFlashTimer: number;
  koTimer: number;
  walkPhase: number;
  fireRecoilTimer: number;
  grenadeThrowTimer: number;
  // --- Animation blend state (damped every frame for smooth transitions) ---
  animTime: number;
  moveBlend: number;
  sprintBlend: number;
  crouchBlend: number;
  leanBlend: number;
  reloadBlend: number;
  reloadPhase: number;
  aimBlend: number;
  airBlend: number;
  landTimer: number;
  landStrength: number;
  wasAirborne: boolean;
  prevVerticalSpeed: number;
  swapTimer: number;
  lastWeaponId: WeaponId | null;
  // --- Hit reaction / death fall (directional, GTA-style) ---
  /** Seconds left of the flinch overlay (0 = none). */
  hitTimer: number;
  hitStrength: number;
  /** Push direction in soldier-local space: +x = to his right, +z = backward. */
  hitDirX: number;
  hitDirZ: number;
  /** Fall direction captured at death (same local convention). */
  deathDirX: number;
  deathDirZ: number;
  deathStrength: number;
  wasDead: boolean;
  /** Damped wall-clearance blend actually applied to the weapon pose. */
  clearanceBlend: number;
  /** Yaw do root no frame anterior (lag do tronco ao rodar). */
  prevRootYaw: number;
  /** Tronco a "apanhar" a rotação: lag amortecido em rad. */
  turnLag: number;
  /** Blend amortecido do movimento lateral -1..1. */
  strafeBlend: number;
  /** Smoothed lift keeping the corpse clear of the floor plane. */
  deathLift: number;
  /** Lift already added to root.position.y (so re-animating is idempotent). */
  deathLiftApplied: number;
  dispose: () => void;
}

/**
 * Directional flinch: the torso recoils away from the shot, the head
 * snaps, knees buckle a touch and the muzzle dips. dirX/dirZ are the
 * push direction in soldier-local space (+x right, +z backward),
 * strength 0..1 (bullet ~0.35, headshot ~0.6, explosion ~1).
 */
export function triggerSoldierHitReact(
  rig: ArticulatedSoldierRig,
  dirX: number,
  dirZ: number,
  strength: number,
): void {
  const len = Math.hypot(dirX, dirZ) || 1;
  rig.hitDirX = dirX / len;
  rig.hitDirZ = dirZ / len;
  rig.hitStrength = Math.min(1, Math.max(rig.hitStrength * 0.6, strength));
  rig.hitTimer = 0.34;
  rig.hitFlashTimer = Math.max(rig.hitFlashTimer, 0.065);
}

/** Capture the fall direction at death so the body drops away from the shot. */
export function triggerSoldierDeath(
  rig: ArticulatedSoldierRig,
  dirX: number,
  dirZ: number,
  strength: number,
): void {
  const len = Math.hypot(dirX, dirZ) || 1;
  rig.deathDirX = dirX / len;
  rig.deathDirZ = dirZ / len;
  rig.deathStrength = Math.min(1, Math.max(0.35, strength));
  rig.hitTimer = 0;
  rig.hitStrength = 0;
}

let cachedFabricTex: THREE.CanvasTexture | null = null;
let cachedWeaponTex: THREE.CanvasTexture | null = null;

function getFabricWeaveTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedFabricTex) return cachedFabricTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, 128, 128);
  // Tactical ripstop grid & subtle camo tonal patches
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 128; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  const spots: Array<[number, number, number, number, string]> = [
    [14, 18, 28, 16, 'rgba(30,41,59,0.14)'],
    [68, 12, 34, 22, 'rgba(255,255,255,0.12)'],
    [32, 68, 42, 20, 'rgba(15,23,42,0.15)'],
    [82, 86, 32, 24, 'rgba(255,255,255,0.1)'],
  ];
  for (const [x, y, w, h, col] of spots) {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  cachedFabricTex = tex;
  return tex;
}

function getWeaponMetalTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedWeaponTex) return cachedWeaponTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#d1d5db';
  ctx.fillRect(0, 0, 128, 128);
  // Brushed gunmetal & carbon diagonal micro-weave
  ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
  for (let y = 0; y < 128; y += 4) {
    ctx.fillRect(0, y, 128, 1);
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  for (let i = -128; i < 256; i += 10) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  cachedWeaponTex = tex;
  return tex;
}

function drawSoldierHudCanvas(
  ctx: CanvasRenderingContext2D,
  name: string,
  relation: SoldierRelation,
  hp: number,
  maxHp: number,
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);

  const isEnemy = relation === 'enemy';
  const clampedHp = Math.max(0, Math.min(maxHp, Math.round(hp)));
  const hpFrac = Math.max(0, Math.min(1, clampedHp / Math.max(1, maxHp)));

  // Soft dark badge backdrop for instant contrast against bright sky or brick
  ctx.fillStyle = isEnemy ? 'rgba(20, 6, 8, 0.72)' : 'rgba(8, 15, 28, 0.68)';
  ctx.beginPath();
  ctx.roundRect(18, 6, w - 36, h - 12, 12);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = isEnemy ? 'rgba(239, 68, 68, 0.85)' : 'rgba(56, 189, 248, 0.75)';
  ctx.stroke();

  // Top status dot + callsign
  const dotX = 44;
  const dotY = 30;
  ctx.beginPath();
  ctx.arc(dotX, dotY, 7.5, 0, Math.PI * 2);
  ctx.fillStyle = isEnemy ? '#ff2d20' : '#38bdf8';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  ctx.font = '700 28px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
  ctx.strokeText(name, 62, 31);
  ctx.fillStyle = isEnemy ? '#fecaca' : '#e0f2fe';
  ctx.fillText(name, 62, 31);

  // Live HP numeric value on right
  ctx.font = '700 22px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = isEnemy ? '#fca5a5' : '#bae6fd';
  ctx.fillText(`${clampedHp} HP`, w - 30, 31);

  // Live HP progress bar
  const barX = 34;
  const barY = 52;
  const barW = w - 68;
  const barH = 14;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
  ctx.fillRect(barX, barY, barW, barH);
  if (hpFrac > 0) {
    ctx.fillStyle = isEnemy
      ? hpFrac > 0.35
        ? '#ef4444'
        : '#f97316'
      : '#3b82f6';
    ctx.fillRect(barX + 1.5, barY + 1.5, Math.max(3, (barW - 3) * hpFrac), barH - 3);
  }
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.strokeRect(barX, barY, barW, barH);
}

function createSoldierOverheadHud(
  name: string,
  relation: SoldierRelation,
): {
  nameSprite: THREE.Sprite;
  overheadBeacon: THREE.Mesh;
  overheadHalo: THREE.Mesh;
  hudState: NonNullable<ArticulatedSoldierRig['hudState']>;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 280;
  canvas.height = 84;
  const ctx = canvas.getContext('2d')!;
  drawSoldierHudCanvas(ctx, name, relation, 100, 100);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const nameSprite = new THREE.Sprite(mat);
  nameSprite.scale.set(1.75, 0.52, 1);
  nameSprite.position.set(0, 1.38, 0);

  const isEnemy = relation === 'enemy';
  const beaconColor = isEnemy ? 0xff2d20 : 0x38bdf8;
  const overheadBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(isEnemy ? 0.085 : 0.065, 10, 8),
    new THREE.MeshBasicMaterial({ color: beaconColor }),
  );
  overheadBeacon.position.set(0, 1.72, 0);

  const overheadHalo = new THREE.Mesh(
    new THREE.SphereGeometry(isEnemy ? 0.165 : 0.125, 10, 8),
    new THREE.MeshBasicMaterial({
      color: beaconColor,
      transparent: true,
      opacity: isEnemy ? 0.34 : 0.22,
      depthWrite: false,
    }),
  );
  overheadHalo.position.set(0, 1.72, 0);

  return {
    nameSprite,
    overheadBeacon,
    overheadHalo,
    hudState: {
      name,
      relation,
      lastHp: 100,
      canvas,
      ctx,
      texture,
    },
  };
}

export function updateSoldierHudTag(
  rig: ArticulatedSoldierRig,
  visible: boolean,
  hp: number,
  maxHp = 100,
): void {
  if (!rig.nameSprite || !rig.hudState) return;
  const show = visible && rig.koTimer === 0;
  rig.nameSprite.visible = show;
  if (rig.overheadBeacon) rig.overheadBeacon.visible = show;
  if (rig.overheadHalo) rig.overheadHalo.visible = show;
  if (!show) return;

  const rounded = Math.max(0, Math.round(hp));
  if (rounded !== rig.hudState.lastHp) {
    rig.hudState.lastHp = rounded;
    drawSoldierHudCanvas(rig.hudState.ctx, rig.hudState.name, rig.hudState.relation, rounded, maxHp);
    rig.hudState.texture.needsUpdate = true;
  }
}

const patternTexCache = new Map<string, THREE.CanvasTexture>();
function getSkinPatternTexture(skinId: WeaponSkinId): THREE.CanvasTexture | null {
  if (skinId !== 'areia_tatica' && skinId !== 'gelo_artico' && skinId !== 'vulcao') return null;
  if (typeof document === 'undefined') return null;
  const cached = patternTexCache.get(skinId);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  let seed = skinId === 'vulcao' ? 99 : skinId === 'gelo_artico' ? 55 : 33;
  const rand = () => { seed = (seed * 1664525 + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
  if (skinId === 'areia_tatica') {
    ctx.fillStyle = '#c9b18a'; ctx.fillRect(0, 0, 256, 256);
    for (const col of ['#a98a5f', '#8a6f47', '#6b5636', '#d9c9a3']) {
      ctx.fillStyle = col;
      for (let i = 0; i < 26; i++) {
        ctx.beginPath();
        ctx.ellipse(rand() * 256, rand() * 256, 14 + rand() * 30, 7 + rand() * 14, rand() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (skinId === 'gelo_artico') {
    const g = ctx.createLinearGradient(0, 0, 256, 256);
    g.addColorStop(0, '#eff6ff'); g.addColorStop(0.55, '#bfdbfe'); g.addColorStop(1, '#7dd3fc');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 22; i++) {
      let x = rand() * 256, y = rand() * 256;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (rand() - 0.5) * 70; y += (rand() - 0.5) * 70; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#1c1917'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 30; i++) {
      ctx.strokeStyle = i % 3 === 0 ? '#fbbf24' : '#f97316';
      ctx.lineWidth = 1.5 + rand() * 2.5;
      ctx.shadowColor = '#ea580c'; ctx.shadowBlur = 6;
      let x = rand() * 256, y = rand() * 256;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (rand() - 0.5) * 80; y += (rand() - 0.5) * 80; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  patternTexCache.set(skinId, tex);
  return tex;
}

export function buildWeaponMesh(
  weaponId: WeaponId,
  skinId: WeaponSkinId = 'padrao',
  attachments?: Partial<WeaponAttachments>,
): THREE.Group {
  const g = new THREE.Group();
  const skin = WEAPON_SKINS[skinId] ?? WEAPON_SKINS.padrao;
  const metalTex = getSkinPatternTexture(skinId) ?? getWeaponMetalTexture();

  const gunMetal = new THREE.MeshStandardMaterial({
    map: metalTex,
    color: skin.bodyHex,
    roughness: skin.roughness,
    metalness: skin.metalness,
  });
  const gunTrim = new THREE.MeshStandardMaterial({
    map: metalTex,
    color: skin.accentHex,
    roughness: Math.max(0.18, skin.roughness - 0.06),
    metalness: Math.min(0.95, skin.metalness + 0.1),
  });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.85, metalness: 0.12 });

  if (weaponId === 'faca') {
    // Faca tática: lâmina de aço brilhante a apontar para a frente (-Z),
    // guarda, cabo escuro com textura e pomo. Sem anexos de arma de fogo.
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xd7dde6, roughness: 0.18, metalness: 0.95 });
    const edgeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.1, metalness: 0.9, emissive: 0x334155, emissiveIntensity: 0.25 });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.052, 0.3), bladeMat);
    blade.position.set(0, 0.01, -0.24);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.11, 4), edgeMat);
    tip.scale.set(0.24, 1, 1);
    tip.rotation.x = -Math.PI / 2;
    tip.position.set(0, 0.01, -0.44);
    const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.24), gunTrim);
    fuller.position.set(0, 0.018, -0.24);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.018, 0.025), gunTrim);
    guard.position.set(0, 0, -0.085);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.024, 0.15, 10), gripMat);
    handle.rotation.x = Math.PI / 2 - 0.18;
    handle.position.set(0, -0.018, 0.0);
    const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.025, 10), gunTrim);
    pommel.rotation.x = Math.PI / 2 - 0.18;
    pommel.position.set(0, -0.032, 0.078);
    g.add(blade, tip, fuller, guard, handle, pommel);
    return g;
  }
  if (weaponId === 'vk7') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.52), gunMetal);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.024, 0.44), gunTrim);
    rail.position.set(0, 0.065, -0.04);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8), gunTrim);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.38);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.19, 0.09), gunTrim);
    mag.position.set(0, -0.12, -0.05);
    mag.rotation.x = 0.18;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.1, 0.22), gripMat);
    stock.position.set(0, -0.01, 0.32);
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 0.09), gunTrim);
    sight.position.set(0, 0.088, 0.02);
    g.add(body, rail, barrel, mag, stock, sight);
  } else if (weaponId === 'm870') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.44), gunMetal);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.48, 8), gunTrim);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.028, -0.38);
    const magTube = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 8), gripMat);
    magTube.rotation.x = Math.PI / 2;
    magTube.position.set(0, -0.015, -0.34);
    const pump = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.065, 0.2),
      new THREE.MeshStandardMaterial({ map: metalTex, color: 0x7c4f2b, roughness: 0.72 }),
    );
    pump.position.set(0, -0.04, -0.3);
    const stock = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.11, 0.26),
      new THREE.MeshStandardMaterial({ map: metalTex, color: 0x6b4423, roughness: 0.74 }),
    );
    stock.position.set(0, -0.02, 0.3);
    g.add(body, barrel, magTube, pump, stock);
  } else if (weaponId === 'mpx9') {
    // Compact CQC SMG: stubby shrouded barrel, angled foregrip, extended stick mag, collapsible stock
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.1, 0.38), gunMetal);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.24, 8), gunTrim);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.018, -0.26);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.22, 0.055), gunTrim);
    mag.position.set(0, -0.14, -0.06);
    mag.rotation.x = -0.14;
    const foregrip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.095, 0.045), gripMat);
    foregrip.position.set(0, -0.08, -0.19);
    const wireStock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.18), gripMat);
    wireStock.position.set(0, 0.0, 0.26);
    const redDot = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.042, 0.06), gunTrim);
    redDot.position.set(0, 0.072, 0.01);
    const dotLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.016, 0.01),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
    );
    dotLed.position.set(0, 0.074, 0.04);
    g.add(body, barrel, mag, foregrip, wireStock, redDot, dotLed);
  } else if (weaponId === 'scarh') {
    // Heavy 7.62mm Battle Rifle: tan/bronze receiver option on default, monolithic rail, muzzle brake, holo optic
    const scarBodyColor = skinId === 'padrao' ? 0x9c7b4c : skin.bodyHex;
    const bodyMat = new THREE.MeshStandardMaterial({
      map: metalTex,
      color: scarBodyColor,
      roughness: skin.roughness,
      metalness: skin.metalness * 0.85,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.125, 0.58), bodyMat);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.026, 0.54), gunTrim);
    rail.position.set(0, 0.074, -0.02);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.36, 8), gunTrim);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.022, -0.44);
    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.048, 0.075), gripMat);
    brake.position.set(0, 0.022, -0.62);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.18, 0.1), gunTrim);
    mag.position.set(0, -0.13, -0.07);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.12, 0.25), bodyMat);
    stock.position.set(0, -0.01, 0.36);
    const holo = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.052, 0.09), gripMat);
    holo.position.set(0, 0.105, 0.03);
    g.add(body, rail, barrel, brake, mag, stock, holo);
  } else if (weaponId === 'bazuca') {
    // Lança-foguetes de ombro: tubo longo a apontar para a frente (-Z),
    // levantado +0,10 m para assentar sobre o ombro; ogiva visível na boca,
    // venturi atrás, mira lateral, duas pegas e almofada de ombro.
    const tubeColor = skinId === 'padrao' ? 0x4a5d23 : skin.bodyHex;
    const tubeMat = new THREE.MeshStandardMaterial({
      map: metalTex,
      color: tubeColor,
      roughness: Math.max(0.42, skin.roughness),
      metalness: skin.metalness * 0.55,
    });
    const warheadMat = new THREE.MeshStandardMaterial({
      map: metalTex, color: 0x5b6b35, roughness: 0.5, metalness: 0.35,
    });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45, metalness: 0.3 });
    const Y = 0.1; // eixo do tubo (sobre o ombro)
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.062, 1.08, 14), tubeMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, Y, -0.26);
    // Venturi traseiro alargado (saída do sopro)
    const venturi = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.06, 0.15, 14, 1, true), tubeMat);
    venturi.rotation.x = Math.PI / 2;
    venturi.position.set(0, Y, 0.35);
    const venturiRim = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.011, 8, 18), gunTrim);
    venturiRim.position.set(0, Y, 0.425);
    // Boca frontal + ogiva carregada a sair do tubo
    const muzzleRim = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 8, 18), gunTrim);
    muzzleRim.position.set(0, Y, -0.8);
    const warheadBody = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.05, 0.2, 12), warheadMat);
    warheadBody.rotation.x = Math.PI / 2;
    warheadBody.position.set(0, Y, -0.82);
    const ogiva = new THREE.Mesh(new THREE.ConeGeometry(0.047, 0.24, 12), warheadMat);
    ogiva.rotation.x = -Math.PI / 2;
    ogiva.position.set(0, Y, -1.04);
    const ogivaBand = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.035, 12), bandMat);
    ogivaBand.rotation.x = Math.PI / 2;
    ogivaBand.position.set(0, Y, -0.93);
    // Cintas de reforço/isolamento ao longo do tubo + faixa de aviso
    const bands: THREE.Mesh[] = [];
    for (const bz of [-0.62, -0.3, 0.02]) {
      const b = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.013, 8, 18), gripMat);
      b.position.set(0, Y, bz);
      bands.push(b);
    }
    const warnBand = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.05, 14), bandMat);
    warnBand.rotation.x = Math.PI / 2;
    warnBand.position.set(0, Y, -0.72);
    // Mira ótica lateral (esquerda) com braço de montagem e lente
    const sightArm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.03), gripMat);
    sightArm.position.set(-0.055, Y + 0.055, -0.28);
    const sightTube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.17, 10), gripMat);
    sightTube.rotation.x = Math.PI / 2;
    sightTube.position.set(-0.095, Y + 0.085, -0.28);
    const sightLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.012, 10),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.12, metalness: 0.7, emissive: 0x92400e, emissiveIntensity: 0.45 }),
    );
    sightLens.rotation.x = Math.PI / 2;
    sightLens.position.set(-0.095, Y + 0.085, -0.37);
    const frontPostB = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.05, 0.012), gripMat);
    frontPostB.position.set(-0.095, Y + 0.06, -0.66);
    // Pega frontal + punho/gatilho traseiro + almofada de ombro
    const frontGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.15, 8), gripMat);
    frontGrip.position.set(0, Y - 0.12, -0.46);
    frontGrip.rotation.x = 0.16;
    const rearGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.14, 8), gripMat);
    rearGrip.position.set(0, Y - 0.115, 0.04);
    rearGrip.rotation.x = 0.42;
    const triggerGuardB = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 6, 12, Math.PI), gripMat);
    triggerGuardB.position.set(0, Y - 0.065, -0.03);
    triggerGuardB.rotation.z = Math.PI;
    triggerGuardB.rotation.y = Math.PI / 2;
    const shoulderPad = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.24), gripMat);
    shoulderPad.position.set(0, Y - 0.075, 0.2);
    const carryHandle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.011, 6, 12, Math.PI), gripMat);
    carryHandle.position.set(0, Y + 0.062, -0.05);
    carryHandle.rotation.y = Math.PI / 2;
    g.add(
      tube, venturi, venturiRim, muzzleRim, warheadBody, ogiva, ogivaBand,
      ...bands, warnBand, sightArm, sightTube, sightLens, frontPostB,
      frontGrip, rearGrip, triggerGuardB, shoulderPad, carryHandle,
    );
  } else {
    // AWP-X Sniper
    const awpBodyColor = skinId === 'padrao' ? 0x2f4f3e : skin.bodyHex;
    const bodyMat = new THREE.MeshStandardMaterial({
      map: metalTex,
      color: awpBodyColor,
      roughness: skin.roughness,
      metalness: skin.metalness * 0.75,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.11, 0.62), bodyMat);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.021, 0.58, 8), gunTrim);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.52);
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.28, 10), gunTrim);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.09, -0.04);
    const scopeLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.02, 10),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.1, metalness: 0.8, emissive: 0x0369a1, emissiveIntensity: 0.4 }),
    );
    scopeLens.rotation.x = Math.PI / 2;
    scopeLens.position.set(0, 0.09, -0.185);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, 0.26), bodyMat);
    stock.position.set(0, -0.01, 0.36);
    g.add(body, barrel, scopeTube, scopeLens, stock);
  }

  // Detalhes comuns: punho inclinado, guarda-mato e poste de mira frontal
  if (weaponId !== 'm870' && weaponId !== 'bazuca') {
    const pistolGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.13, 8), gripMat);
    pistolGrip.position.set(0, -0.1, 0.1);
    pistolGrip.rotation.x = 0.42;
    const triggerGuard = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.008, 6, 12, Math.PI), gripMat);
    triggerGuard.position.set(0, -0.055, 0.015);
    triggerGuard.rotation.z = Math.PI;
    triggerGuard.rotation.y = Math.PI / 2;
    const frontPost = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.045, 6), gripMat);
    frontPost.position.set(0, 0.075, weaponId === 'awpx' ? -0.72 : weaponId === 'scarh' ? -0.56 : weaponId === 'mpx9' ? -0.34 : -0.48);
    g.add(pistolGrip, triggerGuard, frontPost);
  } else if (weaponId === 'm870') {
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
    bead.position.set(0, 0.062, -0.6);
    g.add(bead);
  }

  // Optional tactical attachment visuals
  if (attachments && weaponId !== 'bazuca') {
    const muzzleZ = weaponId === 'awpx' ? -0.82 : weaponId === 'scarh' ? -0.64 : weaponId === 'mpx9' ? -0.4 : -0.56;
    if (attachments.barrel === 'supressor') {
      const sup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.027, 0.027, 0.18, 10),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.78 }),
      );
      sup.rotation.x = Math.PI / 2;
      sup.position.set(0, 0.02, muzzleZ);
      g.add(sup);
    } else if (attachments.barrel === 'compensador') {
      const comp = new THREE.Mesh(
        new THREE.BoxGeometry(0.044, 0.044, 0.07),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3, metalness: 0.85 }),
      );
      comp.position.set(0, 0.02, muzzleZ + 0.03);
      g.add(comp);
    }
    if (attachments.optic === 'mira_holo' && weaponId !== 'awpx') {
      const holoBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.046, 0.048, 0.08),
        new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4, metalness: 0.7 }),
      );
      holoBox.position.set(0, 0.095, 0.02);
      const lens = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.028, 0.008),
        new THREE.MeshBasicMaterial({ color: 0xef4444 }),
      );
      lens.position.set(0, 0.098, 0.055);
      g.add(holoBox, lens);
    } else if (attachments.optic === 'laser') {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.026, 0.09), gripMat);
      pod.position.set(0.052, 0.02, -0.22);
      const dot = new THREE.Mesh(
        new THREE.BoxGeometry(0.012, 0.012, 0.01),
        new THREE.MeshBasicMaterial({ color: 0x22c55e }),
      );
      dot.position.set(0.052, 0.02, -0.268);
      g.add(pod, dot);
    }
    if (attachments.magazine === 'estendido') {
      const ext = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.075, 0.07), gunTrim);
      ext.position.set(0, -0.21, -0.06);
      g.add(ext);
    }
    if (attachments.grip === 'punho_tatico') {
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.11, 0.038), gripMat);
      grip.position.set(0, -0.095, -0.22);
      g.add(grip);
    }
  }

  return g;
}

export function createArticulatedSoldier(
  team: TeamId,
  shadowDiscTexture: THREE.Texture,
  camoId?: SoldierCamoId,
  labelName?: string,
  factionId: FactionId = 'humanos',
  visualOpts: SoldierVisualOptions = {},
  relation: SoldierRelation = 'ally',
): ArticulatedSoldierRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.86; // hip height pivot
  root.add(bodyPivot);

  const fabricTex = getFabricWeaveTexture();
  const palette = resolveSoldierPalette(team, factionId, camoId);
  const charSpec = visualOpts.characterId ? SOLDIER_CHARACTERS[visualOpts.characterId] : undefined;
  const outfitStyle: OutfitStyleId = visualOpts.outfitStyle ?? 'padrao_tatico';
  const headgearId: HeadgearId =
    visualOpts.headgearId ??
    (factionId === 'cyborgs' || factionId === 'robos' || factionId === 'aliens'
      ? 'visor_cyber'
      : factionId === 'mercenarios'
        ? 'mascara_espectro'
        : factionId === 'peixes'
          ? 'bone_tatico'
          : 'capacete_tatico');
  const weaponSkinId: WeaponSkinId = visualOpts.weaponSkinId ?? 'padrao';

  const customRaw = visualOpts.customAppearance ? sanitizeCustomAppearance(visualOpts.customAppearance) : null;
  const custom = customRaw?.enabled ? customRaw : null;
  const species = charSpec?.species ?? 'humano';
  const primaryColor = custom
    ? parseInt(custom.bodyColor.slice(1), 16)
    : outfitStyle === 'stealth_capuz' && team === 'blue' ? 0x111827 : palette.primaryHex;
  const secondaryColor = custom
    ? parseInt(custom.accentColor.slice(1), 16)
    : outfitStyle === 'jaqueta_urbana' && charSpec
      ? charSpec.accentHex
      : palette.secondaryHex;
  const helmetColor = custom ? parseInt(custom.accentColor.slice(1), 16) : palette.helmetHex;
  const metalnessUniform = outfitStyle === 'armadura_assalto' ? Math.max(0.35, palette.metalness) : palette.metalness;
  const roughnessUniform = palette.roughness;

  const uniformMat = new THREE.MeshStandardMaterial({
    map: fabricTex,
    color: primaryColor,
    roughness: roughnessUniform,
    metalness: metalnessUniform,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    map: fabricTex,
    color: secondaryColor,
    roughness: factionId === 'cyborgs' ? 0.28 : 0.6,
    metalness: factionId === 'cyborgs' ? 0.76 : 0.24,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    map: fabricTex,
    color: helmetColor,
    roughness: factionId === 'cyborgs' ? 0.25 : 0.45,
    metalness: factionId === 'cyborgs' ? 0.85 : 0.35,
  });
  const glowColor = custom ? parseInt(custom.accentColor.slice(1), 16) : charSpec ? charSpec.accentHex : team === 'blue' ? 0x22d3ee : 0xff3b30;
  const visorMat =
    headgearId === 'visor_cyber' || factionId === 'cyborgs'
      ? new THREE.MeshStandardMaterial({
          color: glowColor,
          emissive: glowColor,
          emissiveIntensity: 1.4,
          roughness: 0.12,
          metalness: 0.6,
        })
      : factionId === 'mercenarios'
        ? new THREE.MeshStandardMaterial({
            color: team === 'blue' ? 0xfbbf24 : 0xef4444,
            emissive: team === 'blue' ? 0xd97706 : 0xdc2626,
            emissiveIntensity: 0.85,
            roughness: 0.2,
            metalness: 0.7,
          })
        : new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.14, metalness: 0.85 });

  const skinColor = custom ? parseInt(custom.faceColor.slice(1), 16) : charSpec ? charSpec.skinHex : 0xd6a580;
  const faceMat = custom
    ? new THREE.MeshStandardMaterial({ color: skinColor, roughness: species === 'robo' ? 0.3 : 0.7, metalness: species === 'robo' ? 0.7 : 0.03 })
    : factionId === 'cyborgs'
      ? new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.3, metalness: 0.84 })
      : factionId === 'mercenarios'
        ? new THREE.MeshStandardMaterial({ color: 0x1e222a, roughness: 0.7, metalness: 0.25 })
        : new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.75, metalness: 0.02 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x171920, roughness: 0.84, metalness: 0.14 });

  const flashMaterials = [uniformMat, vestMat, helmetMat];

  // Torso + chest rig / jacket / heavy armor
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.205, 0.56, 12), uniformMat);
  torso.scale.z = 0.58;
  torso.position.y = 0.28;
  torso.castShadow = true;

  const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.235, 0.42, 12), vestMat);
  vest.scale.z = 0.62;
  vest.position.y = 0.31;
  vest.castShadow = true;
  if (custom && custom.bodyStyle !== 'normal') {
    const w = custom.bodyStyle === 'robusto' ? 1.18 : 0.86;
    torso.scale.x = w; vest.scale.x = w; torso.scale.z *= w; vest.scale.z *= w;
  }

  // Bolsas do colete + cinto tático (silhueta menos quadrada)
  for (const px of [-0.14, 0, 0.14]) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.055), vestMat);
    pouch.position.set(px, 0.2, -0.155);
    bodyPivot.add(pouch);
  }
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.07, 12), bootMat);
  belt.scale.z = 0.62;
  belt.position.y = 0.045;
  bodyPivot.add(belt);
  // Ombreiras arredondadas
  for (const sx of [-0.3, 0.3]) {
    const shoulderPad = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), vestMat);
    shoulderPad.scale.set(1, 0.72, 1.15);
    shoulderPad.position.set(sx, 0.52, 0);
    bodyPivot.add(shoulderPad);
  }

  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.16), vestMat);
  backpack.position.set(0, 0.32, 0.2);

  const packRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.3, 10), uniformMat);
  packRoll.rotation.z = Math.PI / 2;
  packRoll.position.set(0, 0.53, 0.2);
  bodyPivot.add(packRoll);

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.32, 6), bootMat);
  antenna.position.set(0.11, 0.62, 0.22);

  bodyPivot.add(torso, vest, backpack, antenna);

  // Outfit-specific silhouettes
  if (outfitStyle === 'jaqueta_urbana') {
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.28), vestMat);
    collar.position.set(0, 0.58, 0);
    const stripeL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.44, 0.325), visorMat);
    stripeL.position.set(-0.22, 0.3, 0);
    const stripeR = stripeL.clone();
    stripeR.position.x = 0.22;
    bodyPivot.add(collar, stripeL, stripeR);
  } else if (outfitStyle === 'armadura_assalto' || factionId === 'mercenarios') {
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.34), helmetMat);
    collar.position.set(0, 0.56, 0);
    const padL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.28), vestMat);
    padL.position.set(-0.33, 0.52, 0);
    const padR = padL.clone();
    padR.position.x = 0.33;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.06), helmetMat);
    plate.position.set(0, 0.34, -0.17);
    bodyPivot.add(collar, padL, padR, plate);
  } else if (outfitStyle === 'colete_resgate') {
    const rescueMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.62 });
    const reflMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0x94a3b8, emissiveIntensity: 0.35, roughness: 0.3 });
    const stripe1 = new THREE.Mesh(new THREE.CylinderGeometry(0.272, 0.262, 0.05, 12), reflMat);
    stripe1.scale.z = 0.62; stripe1.position.y = 0.38;
    const stripe2 = stripe1.clone(); stripe2.position.y = 0.16;
    const crossMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xffffff, emissiveIntensity: 0.25 });
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.02), crossMat);
    crossV.position.set(0, 0.3, -0.175);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.02), crossMat);
    crossH.position.copy(crossV.position);
    const rescueVest = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.24, 0.44, 12), rescueMat);
    rescueVest.scale.z = 0.63; rescueVest.position.y = 0.31;
    bodyPivot.add(rescueVest, stripe1, stripe2, crossV, crossH);
  } else if (outfitStyle === 'stealth_capuz') {
    const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.3), bootMat);
    scarf.position.set(0, 0.57, 0);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.08, 0.32), bootMat);
    belt.position.set(0, 0.06, 0);
    bodyPivot.add(scarf, belt);
  }

  if (factionId === 'cyborgs') {
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 12), visorMat);
    core.rotation.x = Math.PI / 2;
    core.position.set(0, 0.34, -0.155);
    const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.13, 0.26), helmetMat);
    shoulderL.position.set(-0.31, 0.54, 0);
    const shoulderR = shoulderL.clone();
    shoulderR.position.x = 0.31;
    bodyPivot.add(core, shoulderL, shoulderR);
  }

  // Head + customizable headgear
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.64;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 12), faceMat);
  head.scale.set(0.92, 1.08, 0.96);
  head.position.y = 0.11;

  if (headgearId === 'boina_comando') {
    const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.155, 0.1, 12), helmetMat);
    beret.position.set(0.02, 0.24, 0);
    beret.rotation.z = -0.18;
    const mic = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.09), bootMat);
    mic.position.set(-0.14, 0.12, -0.02);
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.055, 0.05), visorMat);
    shades.position.set(0, 0.15, -0.13);
    headGroup.add(head, beret, mic, shades);
  } else if (headgearId === 'mascara_espectro') {
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.28, 0.275), bootMat);
    hood.position.y = 0.12;
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.048, 0.05), visorMat);
    eyeL.position.set(-0.06, 0.15, -0.138);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.06;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.1, 0.29), helmetMat);
    cap.position.y = 0.23;
    headGroup.add(hood, eyeL, eyeR, cap);
  } else if (headgearId === 'visor_cyber') {
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.66),
      helmetMat,
    );
    helmet.scale.set(0.98, 0.9, 1.05);
    helmet.position.y = 0.13;
    helmet.castShadow = true;
    const opticBar = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.085, 0.07), visorMat);
    opticBar.position.set(0, 0.15, -0.138);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.31), vestMat);
    crest.position.set(0, 0.28, 0);
    headGroup.add(head, helmet, opticBar, crest);
  } else if (headgearId === 'bone_tatico') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.152, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      helmetMat,
    );
    cap.scale.set(0.95, 0.78, 1);
    cap.position.y = 0.145;
    const peak = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.018, 12, 1, false, -0.7, 1.4), helmetMat);
    peak.scale.set(1, 1, 1.35);
    peak.position.set(0, 0.165, -0.1);
    peak.rotation.x = 0.12;
    const headsetBand = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.016, 6, 14, Math.PI), bootMat);
    headsetBand.rotation.z = 0;
    headsetBand.position.y = 0.13;
    const earCupL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.035, 10), bootMat);
    earCupL.rotation.z = Math.PI / 2;
    earCupL.position.set(-0.14, 0.11, 0);
    const earCupR = earCupL.clone(); earCupR.position.x = 0.14;
    const micArm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.13, 6), bootMat);
    micArm.rotation.z = 1.1; micArm.rotation.x = 0.5;
    micArm.position.set(-0.1, 0.045, -0.09);
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.04), visorMat);
    shades.position.set(0, 0.145, -0.125);
    headGroup.add(head, cap, peak, headsetBand, earCupL, earCupR, micArm, shades);
  } else {
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.165, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      helmetMat,
    );
    helmet.scale.set(0.98, 0.82, 1.05);
    helmet.position.y = 0.155;
    helmet.castShadow = true;
    const helmetBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.175, 0.028, 14), helmetMat);
    helmetBrim.scale.z = 1.06;
    helmetBrim.position.y = 0.165;
    const nvgMount = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.035), bootMat);
    nvgMount.position.set(0, 0.21, -0.155);
    headGroup.add(helmetBrim, nvgMount);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.085, 0.05), visorMat);
    visor.position.set(0, 0.14, -0.14);
    const earL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.1), bootMat);
    earL.position.set(-0.15, 0.12, 0);
    const earR = earL.clone();
    earR.position.x = 0.15;
    headGroup.add(head, helmet, visor, earL, earR);
  }
  bodyPivot.add(headGroup);

  // Espécies grátis + acessório personalizado (grátis): peças próprias,
  // sem copiar personagens de obras existentes.
  {
    const accentMat = new THREE.MeshStandardMaterial({ color: glowColor, emissive: glowColor, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.25 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55, metalness: 0.3 });
    const addAntennae = () => {
      for (const sx of [-1, 1]) {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.24, 6), accentMat);
        stem.position.set(sx * 0.07, 0.34, 0); stem.rotation.z = -sx * 0.35;
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), accentMat);
        bulb.position.set(sx * 0.115, 0.45, 0);
        headGroup.add(stem, bulb);
      }
    };
    const addCaptainHat = () => {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.035, 14), darkMat);
      brim.scale.z = 0.82; brim.position.y = 0.27; brim.rotation.z = -0.06;
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.13, 12), darkMat);
      crown.position.y = 0.34; crown.rotation.z = -0.06;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.035, 12), accentMat);
      band.position.y = 0.285;
      headGroup.add(brim, crown, band);
    };
    const addFin = () => {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 4), accentMat);
      fin.scale.set(0.16, 1, 1); fin.position.set(0, 0.48, 0.22); fin.rotation.x = 0.55;
      bodyPivot.add(fin);
    };
    if (species === 'alien') {
      addAntennae();
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), darkMat);
        eye.scale.set(0.85, 1.25, 0.45); eye.position.set(sx * 0.058, 0.14, -0.125); eye.rotation.z = sx * 0.35;
        headGroup.add(eye);
      }
    } else if (species === 'robo') {
      const screen = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.045), new THREE.MeshStandardMaterial({ color: 0x082f49, emissive: 0x0e7490, emissiveIntensity: 0.7, roughness: 0.2, metalness: 0.4 }));
      screen.position.set(0, 0.13, -0.125);
      headGroup.add(screen);
      for (const sx of [-1, 1]) {
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.018, 0.012), accentMat);
        led.position.set(sx * 0.055, 0.16, -0.152);
        headGroup.add(led);
      }
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.3, 6), darkMat);
      mast.position.set(0.13, 0.38, 0.03); mast.rotation.z = -0.18;
      const mastLight = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), accentMat);
      mastLight.position.set(0.16, 0.53, 0.03);
      headGroup.add(mast, mastLight);
      const chestCircuit = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.018), accentMat);
      chestCircuit.position.set(0, 0.36, -0.175);
      bodyPivot.add(chestCircuit);
    } else if (species === 'peixe') {
      addCaptainHat(); addFin();
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), darkMat);
        eye.position.set(sx * 0.065, 0.15, -0.12);
        const gill = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.008, 6, 12, Math.PI), accentMat);
        gill.position.set(sx * 0.135, 0.08, -0.02); gill.rotation.y = Math.PI / 2;
        headGroup.add(eye, gill);
        const sideFin = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 4), accentMat);
        sideFin.scale.set(0.18, 1, 1); sideFin.position.set(sx * 0.36, 0.28, 0.04); sideFin.rotation.z = sx * 1.15;
        bodyPivot.add(sideFin);
      }
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.34, 4), accentMat);
      tail.scale.set(1, 0.18, 1); tail.position.set(0, -0.08, 0.34); tail.rotation.x = Math.PI / 2.4;
      bodyPivot.add(tail);
      const lips = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.014, 6, 12), accentMat);
      lips.position.set(0, 0.045, -0.135);
      headGroup.add(lips);
    }
    if (custom && custom.faceStyle !== 'normal' && species === 'humano') {
      if (custom.faceStyle === 'olhos_grandes') {
        for (const sx of [-1, 1]) {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), darkMat);
          eye.scale.set(0.9, 1.2, 0.45); eye.position.set(sx * 0.055, 0.14, -0.128);
          const glint = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 6), accentMat);
          glint.position.set(sx * 0.045, 0.155, -0.152);
          headGroup.add(eye, glint);
        }
      } else if (custom.faceStyle === 'visor_led') {
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.055, 0.03), accentMat);
        visor.position.set(0, 0.15, -0.135); headGroup.add(visor);
      } else if (custom.faceStyle === 'oculos') {
        for (const sx of [-1, 1]) {
          const lens = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.05, 0.025), darkMat);
          lens.position.set(sx * 0.06, 0.15, -0.135); headGroup.add(lens);
        }
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.02), darkMat);
        bridge.position.set(0, 0.16, -0.135); headGroup.add(bridge);
      } else {
        // sorriso / zangado: olhos + boca (arco) + sobrancelhas no zangado
        for (const sx of [-1, 1]) {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), darkMat);
          eye.position.set(sx * 0.05, 0.15, -0.132); headGroup.add(eye);
          if (custom.faceStyle === 'zangado') {
            const brow = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.012, 0.015), darkMat);
            brow.position.set(sx * 0.05, 0.185, -0.132); brow.rotation.z = sx * 0.55;
            headGroup.add(brow);
          }
        }
        const mouth = new THREE.Mesh(
          new THREE.TorusGeometry(0.038, 0.008, 6, 14, Math.PI),
          darkMat,
        );
        mouth.position.set(0, custom.faceStyle === 'sorriso' ? 0.075 : 0.045, -0.132);
        mouth.rotation.z = custom.faceStyle === 'sorriso' ? Math.PI : 0;
        headGroup.add(mouth);
      }
    }
    if (headgearId === 'coroa_circuito') {
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.09, 12, 1, true), accentMat);
      crown.position.y = 0.3; headGroup.add(crown);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.1, 4), accentMat);
        spike.position.set(Math.sin(a) * 0.15, 0.39, Math.cos(a) * 0.15);
        headGroup.add(spike);
      }
    }
    if (outfitStyle === 'traje_online') {
      for (const y of [0.18, 0.42]) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.025, 0.02), accentMat);
        stripe.position.set(0, y, -0.175); bodyPivot.add(stripe);
      }
    }
    if (custom && custom.accessory !== 'nenhum') {
      if (custom.accessory === 'antenas' && species !== 'alien') addAntennae();
      else if (custom.accessory === 'chapeu_capitao' && species !== 'peixe') addCaptainHat();
      else if (custom.accessory === 'barbatana' && species !== 'peixe') addFin();
      else if (custom.accessory === 'moicano') {
        for (let i = 0; i < 5; i++) {
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.16 - Math.abs(i - 2) * 0.02, 4), accentMat);
          spike.scale.x = 0.35; spike.position.set(0, 0.32, -0.1 + i * 0.05);
          headGroup.add(spike);
        }
      } else if (custom.accessory === 'aureola_circuito') {
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 8, 24), accentMat);
        halo.rotation.x = Math.PI / 2; halo.position.y = 0.38;
        headGroup.add(halo);
      }
    }
  }

  // Arms: upper arm + articulated forearm (elbow) so poses can bend naturally.
  // Upper arm 0.26 m, forearm 0.25 m to the glove — same overall reach as before.
  const upperArmGeo = new THREE.CylinderGeometry(0.068, 0.058, 0.28, 10);
  const forearmGeo = new THREE.CylinderGeometry(0.056, 0.048, 0.26, 10);
  const buildArm = (sideX: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(sideX, 0.5, 0);
    const upper = new THREE.Mesh(upperArmGeo, uniformMat);
    upper.position.y = -0.13;
    upper.castShadow = true;
    const elbowPad = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), vestMat);
    elbowPad.scale.set(1, 1.2, 0.75);
    elbowPad.position.set(0, -0.26, 0.04);
    const forearmPivot = new THREE.Group();
    forearmPivot.position.y = -0.26;
    const forearm = new THREE.Mesh(forearmGeo, uniformMat);
    forearm.position.y = -0.12;
    forearm.castShadow = true;
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), bootMat);
    glove.scale.set(0.95, 1.15, 1.1);
    glove.position.y = -0.26;
    forearmPivot.add(forearm, glove);
    armPivot.add(upper, elbowPad, forearmPivot);
    return { armPivot, forearmPivot };
  };
  const leftArm = buildArm(-0.31);
  const rightArm = buildArm(0.31);
  const leftArmPivot = leftArm.armPivot;
  const rightArmPivot = rightArm.armPivot;
  const leftForearmPivot = leftArm.forearmPivot;
  const rightForearmPivot = rightArm.forearmPivot;

  // Held weapon meshes hang off the right forearm (grip hand), all 5 weapons.
  // animateSoldierRig compensates weaponHolder.rotation.x every frame with
  // (desiredGunPitch - armPitch - forearmPitch), so the barrel stays aligned
  // with the aim direction no matter how the elbow bends.
  const weaponHolder = new THREE.Group();
  // Shouldered, outboard of the torso/backpack silhouette: from the
  // over-shoulder camera the receiver used to sit behind the vest (x~0.19,
  // y~1.30) and the barrel was seen almost end-on, so the rifle vanished.
  weaponHolder.position.set(-0.05, -0.12, -0.16);
  weaponHolder.rotation.set(-1.42, 0.01, 0);
  weaponHolder.scale.setScalar(1.15);
  rightForearmPivot.add(weaponHolder);

  const weaponMeshes: Record<WeaponId, THREE.Group> = {
    vk7: buildWeaponMesh('vk7', weaponSkinId, visualOpts.attachments),
    m870: buildWeaponMesh('m870', weaponSkinId, visualOpts.attachments),
    awpx: buildWeaponMesh('awpx', weaponSkinId, visualOpts.attachments),
    mpx9: buildWeaponMesh('mpx9', weaponSkinId, visualOpts.attachments),
    scarh: buildWeaponMesh('scarh', weaponSkinId, visualOpts.attachments),
    bazuca: buildWeaponMesh('bazuca', weaponSkinId, visualOpts.attachments),
    faca: buildWeaponMesh('faca', weaponSkinId),
  };
  weaponMeshes.m870.visible = false;
  weaponMeshes.awpx.visible = false;
  weaponMeshes.mpx9.visible = false;
  weaponMeshes.scarh.visible = false;
  weaponMeshes.bazuca.visible = false;
  weaponMeshes.faca.visible = false;
  weaponHolder.add(
    weaponMeshes.vk7,
    weaponMeshes.m870,
    weaponMeshes.awpx,
    weaponMeshes.mpx9,
    weaponMeshes.scarh,
    weaponMeshes.bazuca,
    weaponMeshes.faca,
  );
  // Held-weapon muzzle flash: deliberately small, translucent and brief
  // (see animateSoldierRig) so sustained fire never whites out the target.
  const muzzleFlash = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 6, 5),
    new THREE.MeshBasicMaterial({
      color: 0xffd27a,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  muzzleFlash.scale.set(0.75, 0.75, 1.9);
  muzzleFlash.position.set(0, 0.02, -0.6);
  muzzleFlash.visible = false;
  weaponHolder.add(muzzleFlash);

  bodyPivot.add(leftArmPivot, rightArmPivot);

  // Legs: thigh + shin (knee) + boot (ankle). Hip at 0.86, knee at -0.44,
  // ankle at -0.76, toe at -0.82 — identical standing proportions to before,
  // but knees can now bend for gait, crouch, jump tuck and landing absorb.
  const thighGeo = new THREE.CylinderGeometry(0.09, 0.074, 0.46, 10);
  const shinGeo = new THREE.CylinderGeometry(0.07, 0.058, 0.34, 10);
  const buildLeg = (sideX: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(sideX, 0.86, 0);
    const thigh = new THREE.Mesh(thighGeo, uniformMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), vestMat);
    kneePad.scale.set(1.05, 1.2, 0.65);
    kneePad.position.set(0, -0.44, -0.06);
    const shinPivot = new THREE.Group();
    shinPivot.position.y = -0.44;
    const shin = new THREE.Mesh(shinGeo, uniformMat);
    shin.position.y = -0.16;
    shin.castShadow = true;
    const bootPivot = new THREE.Group();
    bootPivot.position.y = -0.32; // ankle
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.22), bootMat);
    boot.position.set(0, 0.08, -0.02); // boot centre back at hip -0.68 as before
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), bootMat);
    toe.scale.set(1, 0.62, 1.25);
    toe.position.set(0, -0.06, -0.1); // toe back at hip -0.82 as before
    bootPivot.add(boot, toe);
    shinPivot.add(shin, bootPivot);
    legPivot.add(thigh, kneePad, shinPivot);
    return { legPivot, shinPivot, bootPivot };
  };
  const leftLeg = buildLeg(-0.13);
  const rightLeg = buildLeg(0.13);
  const leftLegPivot = leftLeg.legPivot;
  const rightLegPivot = rightLeg.legPivot;
  const leftShinPivot = leftLeg.shinPivot;
  const rightShinPivot = rightLeg.shinPivot;
  const leftBootPivot = leftLeg.bootPivot;
  const rightBootPivot = rightLeg.bootPivot;

  root.add(leftLegPivot, rightLegPivot);

  // Contact shadow disc
  const shadowGeo = new THREE.CircleGeometry(0.55, 16);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowDiscTexture,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  // Bolha do escudo de energia: elipsoide translúcida ciano à volta do
  // corpo (não tapa a mira: em 1ª pessoa o rig local está escondido).
  const shieldBubbleMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0891b2,
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0,
    roughness: 0.15,
    metalness: 0.1,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shieldBubble = new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 14), shieldBubbleMat);
  shieldBubble.scale.set(1, 1.45, 1);
  shieldBubble.position.y = 0.92;
  shieldBubble.visible = false;
  root.add(shieldBubble);

  // Overhead indicator light, callsign & live HP bar
  let nameSprite: THREE.Sprite | null = null;
  let overheadBeacon: THREE.Mesh | null = null;
  let overheadHalo: THREE.Mesh | null = null;
  let hudState: ArticulatedSoldierRig['hudState'] = null;
  if (labelName) {
    const hud = createSoldierOverheadHud(labelName, relation);
    nameSprite = hud.nameSprite;
    overheadBeacon = hud.overheadBeacon;
    overheadHalo = hud.overheadHalo;
    hudState = hud.hudState;
    bodyPivot.add(nameSprite, overheadBeacon, overheadHalo);
  }

  return {
    root,
    bodyPivot,
    headGroup,
    leftArmPivot,
    rightArmPivot,
    leftForearmPivot,
    rightForearmPivot,
    weaponHolder,
    leftLegPivot,
    rightLegPivot,
    leftShinPivot,
    rightShinPivot,
    leftBootPivot,
    rightBootPivot,
    weaponMeshes,
    muzzleFlash,
    flashMaterials,
    shadowDisc,
    nameSprite,
    overheadBeacon,
    overheadHalo,
    shieldBubble,
    shieldBubbleMat,
    coverBlend: 0,
    hudState,
    hitFlashTimer: 0,
    koTimer: 0,
    walkPhase: 0,
    fireRecoilTimer: 0,
    grenadeThrowTimer: 0,
    animTime: Math.random() * 10, // de-sync idle breathing between soldiers
    moveBlend: 0,
    sprintBlend: 0,
    crouchBlend: 0,
    leanBlend: 0,
    reloadBlend: 0,
    reloadPhase: 0,
    aimBlend: 0,
    airBlend: 0,
    landTimer: 0,
    landStrength: 0,
    wasAirborne: false,
    prevVerticalSpeed: 0,
    swapTimer: 0,
    lastWeaponId: null,
    hitTimer: 0,
    hitStrength: 0,
    hitDirX: 0,
    hitDirZ: 1,
    deathDirX: 0,
    deathDirZ: 1,
    deathStrength: 0.6,
    wasDead: false,
    clearanceBlend: 0,
    prevRootYaw: 0,
    turnLag: 0,
    strafeBlend: 0,
    deathLift: 0,
    deathLiftApplied: 0,
    dispose: () => {
      if (nameSprite) {
        const sm = nameSprite.material as THREE.SpriteMaterial;
        sm.map?.dispose();
        sm.dispose();
      }
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mm) => {
              mm.dispose();
            });
          } else {
            m.material.dispose();
          }
        }
      });
    },
  };
}

export function animateSoldierRig(
  rig: ArticulatedSoldierRig,
  dt: number,
  speed: number,
  crouching: boolean,
  lean: -1 | 0 | 1,
  aimPitch: number,
  reloading: boolean,
  alive: boolean,
  weaponId: WeaponId,
  spawnProtected = false,
  options: SoldierAnimOptions = {},
): void {
  const step = Math.min(Math.max(dt, 0), 0.05);
  const { clamp, damp, lerp } = THREE.MathUtils;

  // Active weapon visibility across all 5 weapons + swap (draw) detection
  rig.weaponMeshes.vk7.visible = weaponId === 'vk7';
  rig.weaponMeshes.m870.visible = weaponId === 'm870';
  rig.weaponMeshes.awpx.visible = weaponId === 'awpx';
  rig.weaponMeshes.mpx9.visible = weaponId === 'mpx9';
  rig.weaponMeshes.scarh.visible = weaponId === 'scarh';
  rig.weaponMeshes.bazuca.visible = weaponId === 'bazuca';
  rig.weaponMeshes.faca.visible = weaponId === 'faca';
  if (alive && rig.lastWeaponId !== null && rig.lastWeaponId !== weaponId) {
    rig.swapTimer = 0.32;
  }
  rig.lastWeaponId = weaponId;
  rig.swapTimer = Math.max(0, rig.swapTimer - step);
  rig.fireRecoilTimer = Math.max(0, rig.fireRecoilTimer - step);
  rig.grenadeThrowTimer = Math.max(0, rig.grenadeThrowTimer - step);

  // Hit flash & spawn shield shimmer
  if (rig.hitFlashTimer > 0) {
    rig.hitFlashTimer = Math.max(0, rig.hitFlashTimer - step);
    const intensity = rig.hitFlashTimer > 0 ? 0.85 : 0;
    for (const m of rig.flashMaterials) {
      m.emissive.setHex(0xffffff);
      m.emissiveIntensity = intensity;
    }
  } else if (spawnProtected) {
    for (const m of rig.flashMaterials) {
      m.emissive.setHex(0x38bdf8);
      m.emissiveIntensity = 0.42;
    }
  } else {
    for (const m of rig.flashMaterials) {
      m.emissiveIntensity = 0;
    }
  }

  // Multi-stage knockdown / ragdoll-style collapse, now with elbows, knees,
  // ankles and head roll so the body folds instead of rotating as one plank.
  // The fall follows the killing push direction (deathDirX/Z, local space:
  // +x right, +z backward): shot from the front -> drops on his back,
  // shot from behind -> face-down, shot from the side -> rolls onto that
  // shoulder. Body shift toward the fall is capped at 0.2 m and the final
  // hip height keeps the torso clear of the floor, so the corpse never
  // sinks through ground or spears a wall behind him.
  if (!alive) {
    rig.wasDead = true;
    rig.koTimer = Math.min(1, rig.koTimer + step * (1.25 + rig.deathStrength * 0.55));
    const p = rig.koTimer;
    rig.shadowDisc.visible = false;
    rig.muzzleFlash.visible = false;
    rig.shieldBubble.visible = false;
    rig.coverBlend = 0;
    if (rig.nameSprite) rig.nameSprite.visible = false;
    if (rig.overheadBeacon) rig.overheadBeacon.visible = false;
    if (rig.overheadHalo) rig.overheadHalo.visible = false;
    rig.moveBlend = 0;
    rig.sprintBlend = 0;
    rig.crouchBlend = 0;
    rig.reloadBlend = 0;
    rig.airBlend = 0;
    rig.swapTimer = 0;
    rig.wasAirborne = false;
    rig.hitTimer = 0;
    rig.clearanceBlend = 0;
    rig.turnLag = 0;
    rig.strafeBlend = 0;
    rig.prevRootYaw = rig.root.rotation.y;

    const pushX = rig.deathDirX;
    const pushZ = rig.deathDirZ;
    const lateral = Math.abs(pushX);
    // Torso pitch: +1.46 = flat on his back, -1.46 = face-down. Purely
    // lateral hits mostly roll instead of pitching.
    // Pitch/roll share one ~84° tilt along the push direction, so
    // diagonal falls also end flat instead of propped at 45°.
    const fallPitch = 1.46 * pushZ;
    const fallRoll = -1.46 * pushX - Math.sign(pushX || 1) * 0.14 * (1 - lateral);
    const fallYaw = pushX * 0.35;
    // Orient the held weapon flat along the ground (barrel pointing
    // forward-ish in root space) whatever the fall direction — fixed
    // Euler droop spears the floor on lateral falls.
    const orientWeaponFlat = () => {
      rig.root.updateMatrixWorld(true);
      const rootQ = new THREE.Quaternion();
      rig.root.getWorldQuaternion(rootQ);
      const dir = new THREE.Vector3(pushX * 0.7, -0.08, -0.7 + pushZ * 0.3)
        .normalize()
        .applyQuaternion(rootQ);
      const m = new THREE.Matrix4().lookAt(
        new THREE.Vector3(),
        dir,
        new THREE.Vector3(0, 1, 0),
      );
      const worldQ = new THREE.Quaternion().setFromRotationMatrix(m);
      const parentQ = new THREE.Quaternion();
      rig.weaponHolder.parent?.getWorldQuaternion(parentQ);
      rig.weaponHolder.quaternion.copy(parentQ.invert().multiply(worldQ));
    };
    const shiftX = pushX * 0.2 * rig.deathStrength;
    const shiftZ = pushZ * 0.2 * rig.deathStrength;
    const finalHipY = 0.24 + lateral * 0.06;

    if (p < 0.28) {
      // Stage 1: impact stagger along the push, knees buckle, arms fling out
      const k = p / 0.28;
      const e = k * k;
      rig.bodyPivot.position.y = lerp(0.86, 0.54, e);
      rig.bodyPivot.position.x = lerp(0, shiftX * 0.4 + 0.03, e);
      rig.bodyPivot.position.z = lerp(0, shiftZ * 0.4, e);
      rig.bodyPivot.rotation.x = lerp(0, fallPitch * 0.22, e);
      rig.bodyPivot.rotation.z = lerp(0, fallRoll * 0.3, e);
      rig.bodyPivot.rotation.y = lerp(0, fallYaw * 0.4, e);
      rig.leftArmPivot.rotation.x = lerp(1.0, 0.3, e);
      rig.leftArmPivot.rotation.z = lerp(0.55, -0.85, e);
      rig.leftForearmPivot.rotation.x = lerp(0.5, 0.15, e);
      rig.rightArmPivot.rotation.x = lerp(1.2, 0.4, e);
      rig.rightArmPivot.rotation.z = lerp(0, 0.75, e);
      rig.rightForearmPivot.rotation.x = lerp(0.25, 0.1, e);
      rig.leftLegPivot.rotation.x = lerp(0, 0.42, e);
      rig.rightLegPivot.rotation.x = lerp(0, -0.3, e);
      rig.leftShinPivot.rotation.x = lerp(0, -0.85, e);
      rig.rightShinPivot.rotation.x = lerp(0, -0.45, e);
      rig.leftBootPivot.rotation.x = lerp(0, 0.4, e);
      rig.rightBootPivot.rotation.x = lerp(0, 0.25, e);
      rig.headGroup.rotation.x = lerp(0, fallPitch * 0.26, e);
      rig.headGroup.rotation.z = lerp(0, fallRoll * 0.35, e);
      rig.weaponHolder.rotation.x = lerp(-1.2, -0.55, e); // muzzle droops
      rig.weaponHolder.rotation.y = lerp(0.01, 0.35, e);
    } else if (p < 0.72) {
      // Stage 2: torso drops and rolls onto one shoulder, limbs trail
      const k = (p - 0.28) / 0.44;
      const e = 1 - (1 - k) * (1 - k);
      rig.bodyPivot.position.y = lerp(0.54, finalHipY + 0.04, e);
      rig.bodyPivot.position.x = lerp(shiftX * 0.4 + 0.03, shiftX, e);
      rig.bodyPivot.position.z = lerp(shiftZ * 0.4, shiftZ, e);
      rig.bodyPivot.rotation.x = lerp(fallPitch * 0.22, fallPitch * 0.93, e);
      rig.bodyPivot.rotation.z = lerp(fallRoll * 0.3, fallRoll * 0.85, e);
      rig.bodyPivot.rotation.y = lerp(fallYaw * 0.4, fallYaw, e);
      // Arms end flat on the ground beside/forward of the torso in
      // every fall direction: solve the arm Euler from a desired
      // root-space direction through the final body rotation, instead
      // of fixed local angles (which point at the sky on side falls).
      const invBodyQ = new THREE.Quaternion()
        .setFromEuler(new THREE.Euler(fallPitch, fallYaw, fallRoll))
        .invert();
      const armEulerFor = (dx: number, dy: number, dz: number) => {
        const d = new THREE.Vector3(dx, dy, dz).normalize().applyQuaternion(invBodyQ);
        return { x: Math.atan2(-d.z, -d.y), z: Math.asin(clamp(d.x, -1, 1)) };
      };
      const leftArmTarget = armEulerFor(-0.62, -0.38, -0.55);
      const rightArmTarget = armEulerFor(0.68, -0.38, -0.45);
      rig.leftArmPivot.rotation.x = lerp(0.3, leftArmTarget.x, e);
      rig.leftArmPivot.rotation.z = lerp(-0.85, leftArmTarget.z, e);
      rig.leftForearmPivot.rotation.x = lerp(0.15, 0.35, e);
      rig.rightArmPivot.rotation.x = lerp(0.4, rightArmTarget.x, e);
      rig.rightArmPivot.rotation.z = lerp(0.75, rightArmTarget.z, e);
      rig.rightForearmPivot.rotation.x = lerp(0.1, 0.2, e);
      // Legs trail opposite the torso fall so the body lies in one line
      const legPitch = fallPitch * 0.97; // legs extend opposite the torso
      rig.leftLegPivot.rotation.x = lerp(0.42, legPitch, e);
      rig.rightLegPivot.rotation.x = lerp(-0.3, legPitch * 0.92, e);
      // Shins stay near-straight once lying (a bent knee would drive the
      // boot through the floor); sign flips with the fall direction.
      const shinBend = -Math.sign(fallPitch || 1) * 0.14;
      rig.leftShinPivot.rotation.x = lerp(-0.85, shinBend, e);
      rig.rightShinPivot.rotation.x = lerp(-0.45, shinBend * 0.6, e);
      // Legs roll with the torso on lateral falls (they hang off root,
      // not bodyPivot, so they need the roll applied explicitly).
      rig.leftLegPivot.rotation.z = lerp(0, fallRoll * 0.88 - 0.1, e);
      rig.rightLegPivot.rotation.z = lerp(0, fallRoll * 0.88 + 0.12, e);
      // Boots align with the leg line once lying (toes up / flat)
      rig.leftBootPivot.rotation.x =
        -(rig.leftLegPivot.rotation.x + rig.leftShinPivot.rotation.x) * 0.9;
      rig.rightBootPivot.rotation.x =
        -(rig.rightLegPivot.rotation.x + rig.rightShinPivot.rotation.x) * 0.9;
      rig.headGroup.rotation.x = lerp(fallPitch * 0.26, fallPitch * 0.12, e);
      rig.headGroup.rotation.z = lerp(fallRoll * 0.35, fallRoll * 0.5, e);
      orientWeaponFlat();
    } else {
      // Stage 3: settle with a small damped bounce, one knee still bent
      const k = (p - 0.72) / 0.28;
      const bounce = Math.sin(k * Math.PI) * 0.025 * (1 - k);
      rig.bodyPivot.position.y = lerp(finalHipY + 0.04, finalHipY, k) + bounce;
      rig.bodyPivot.rotation.x = lerp(fallPitch * 0.93, fallPitch, k);
      rig.bodyPivot.rotation.z = lerp(fallRoll * 0.85, fallRoll, k);
      const legPitch = fallPitch * 0.97; // legs extend opposite the torso
      rig.leftLegPivot.rotation.x = legPitch * 1.02;
      rig.rightLegPivot.rotation.x = legPitch * 0.94;
      const shinBend = -Math.sign(fallPitch || 1) * 0.14;
      rig.leftShinPivot.rotation.x = shinBend * 1.3;
      rig.rightShinPivot.rotation.x = shinBend * 0.7;
      rig.leftLegPivot.rotation.z = fallRoll * 0.88 - 0.1;
      rig.rightLegPivot.rotation.z = fallRoll * 0.88 + 0.12;
      orientWeaponFlat();
      rig.leftForearmPivot.rotation.x = lerp(0.35, 0.42, k);
      rig.headGroup.rotation.z = fallRoll * 0.55;
    }
    rig.leftLegPivot.position.y = rig.bodyPivot.position.y;
    rig.rightLegPivot.position.y = rig.bodyPivot.position.y;
    rig.leftLegPivot.position.x = -0.13 + rig.bodyPivot.position.x * 0.7;
    rig.rightLegPivot.position.x = 0.13 + rig.bodyPivot.position.x * 0.7;
    rig.leftLegPivot.position.z = rig.bodyPivot.position.z * 0.7;
    rig.rightLegPivot.position.z = rig.bodyPivot.position.z * 0.7;
    // Floor guarantee: measure the visible corpse and lift the root just
    // enough that nothing sinks below the actor's floor plane. Only dead
    // rigs pay this (a few dozen cached bounding boxes), and the lift is
    // smoothed so the fall never pops.
    rig.root.updateMatrixWorld(true);
    let minLocalY = Infinity;
    const tmpBox = new THREE.Box3();
    rig.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || mesh === rig.shadowDisc) return;
      let node: THREE.Object3D | null = mesh;
      let visible = true;
      while (node && node !== rig.root) {
        if (!node.visible) {
          visible = false;
          break;
        }
        node = node.parent;
      }
      if (!visible) return;
      tmpBox.setFromObject(mesh);
      minLocalY = Math.min(minLocalY, tmpBox.min.y - rig.root.position.y);
    });
    const neededLift = Number.isFinite(minLocalY) ? Math.max(0, -0.02 - minLocalY) : 0;
    rig.deathLift = damp(
      rig.deathLift,
      neededLift,
      neededLift > rig.deathLift ? 40 : 7,
      step,
    );
    rig.root.position.y += rig.deathLift - rig.deathLiftApplied;
    rig.deathLiftApplied = rig.deathLift;
    return;
  }

  // ---- Alive: damped blend weights drive every pose, so state changes
  // (walk→sprint, crouch, lean, reload, aim, jump) cross-fade smoothly.
  rig.koTimer = 0;
  rig.root.rotation.x = 0;
  rig.shadowDisc.visible = true;
  rig.animTime += step;
  if (rig.wasDead) {
    // Respawn clean: snap out of the corpse pose instead of unwinding it.
    rig.wasDead = false;
    rig.hitTimer = 0;
    rig.hitStrength = 0;
    rig.clearanceBlend = 0;
    rig.turnLag = 0;
    rig.strafeBlend = 0;
    rig.prevRootYaw = rig.root.rotation.y;
    rig.root.position.y -= rig.deathLiftApplied;
    rig.deathLift = 0;
    rig.deathLiftApplied = 0;
    rig.bodyPivot.position.set(0, 0.86, 0);
    rig.bodyPivot.rotation.set(0, 0, 0);
    rig.headGroup.rotation.set(0, 0, 0);
    rig.leftLegPivot.position.set(-0.13, 0.86, 0);
    rig.rightLegPivot.position.set(0.13, 0.86, 0);
    rig.leftLegPivot.rotation.set(0, 0, 0.03);
    rig.rightLegPivot.rotation.set(0, 0, -0.03);
    rig.leftShinPivot.rotation.set(0, 0, 0);
    rig.rightShinPivot.rotation.set(0, 0, 0);
    rig.weaponHolder.rotation.set(-1.42, 0.01, 0);
    rig.weaponHolder.position.set(-0.05, -0.12, -0.16);
  }

  const airborne = options.airborne ?? false;
  const vy = options.verticalSpeed ?? 0;
  if (rig.wasAirborne && !airborne && rig.prevVerticalSpeed < -2.6) {
    rig.landTimer = 0.34;
    rig.landStrength = clamp((-rig.prevVerticalSpeed - 2.6) / 4.6, 0.3, 1);
  }
  rig.wasAirborne = airborne;
  if (airborne) rig.prevVerticalSpeed = vy;
  rig.landTimer = Math.max(0, rig.landTimer - step);
  const landCurve =
    rig.landTimer > 0 ? Math.sin(Math.PI * (1 - rig.landTimer / 0.34)) * rig.landStrength : 0;
  const swapCurve = rig.swapTimer > 0 ? Math.sin(Math.PI * (1 - rig.swapTimer / 0.32)) : 0;

  const isSprintSpeed = !crouching && speed > 6.1; // walk 5.2, sprint 7.6 m/s
  rig.moveBlend = damp(rig.moveBlend, airborne ? 0 : clamp(speed / 3.8, 0, 1), 10, step);
  rig.sprintBlend = damp(rig.sprintBlend, isSprintSpeed && !airborne ? 1 : 0, 8, step);
  rig.crouchBlend = damp(rig.crouchBlend, crouching ? 1 : 0, 11, step);
  rig.leanBlend = damp(rig.leanBlend, lean, 12, step);
  rig.reloadBlend = damp(rig.reloadBlend, reloading ? 1 : 0, 10, step);
  rig.aimBlend = damp(rig.aimBlend, options.aiming ? 1 : 0, 12, step);
  rig.airBlend = damp(rig.airBlend, airborne ? 1 : 0, airborne ? 14 : 18, step);
  const jumpPrep = clamp(options.jumpPrep ?? 0, 0, 1) * (airborne ? 0 : 1);
  // Wall clearance: fast attack (never spear the wall), slower release.
  const clearanceTarget = clamp(options.weaponClearance ?? 0, 0, 1);
  rig.clearanceBlend = damp(
    rig.clearanceBlend,
    clearanceTarget,
    clearanceTarget > rig.clearanceBlend ? 22 : 9,
    step,
  );
  const clearance = rig.clearanceBlend;
  // Escudo: bolha pulsa de leve; opacidade segue a fração restante.
  const shieldFrac = clamp(options.shieldFrac ?? 0, 0, 1);
  rig.shieldBubble.visible = alive && shieldFrac > 0.01;
  if (rig.shieldBubble.visible) {
    const pulse = 1 + Math.sin(performance.now() * 0.006) * 0.025;
    rig.shieldBubble.scale.set(pulse, 1.45 * pulse, pulse);
    rig.shieldBubble.position.y = crouching ? 0.68 : 0.92;
    rig.shieldBubbleMat.opacity = 0.1 + shieldFrac * 0.16;
    rig.shieldBubbleMat.emissiveIntensity = 0.35 + shieldFrac * 0.5;
  }
  // Lag do tronco ao rodar: a cabeça/arma seguem a mira, o tronco
  // apanha a rotação um instante depois (sem rodar como um bloco).
  let yawDelta = rig.root.rotation.y - rig.prevRootYaw;
  while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
  while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
  rig.prevRootYaw = rig.root.rotation.y;
  const turnRate = step > 0.001 ? clamp(yawDelta / step, -7, 7) : 0;
  rig.turnLag = damp(rig.turnLag, clamp(-turnRate * 0.042, -0.26, 0.26), 9, step);
  rig.strafeBlend = damp(rig.strafeBlend, clamp(options.strafe ?? 0, -1, 1), 10, step);
  rig.coverBlend = damp(rig.coverBlend, options.inCover ? 1 : 0, 10, step);
  const coverK = rig.coverBlend;
  const peekK = clamp(options.coverPeek ?? 0, 0, 1) * coverK;
  const coverSide = options.coverSide ?? 1;
  // Directional flinch envelope: sharp attack, ~0.34 s decay.
  rig.hitTimer = Math.max(0, rig.hitTimer - step);
  const hitK = rig.hitTimer > 0 ? Math.sin(Math.PI * (1 - rig.hitTimer / 0.34)) : 0;
  const hit = hitK * rig.hitStrength;
  if (rig.hitTimer <= 0) rig.hitStrength = 0;
  if (reloading) {
    if (options.reloadProgress !== undefined) {
      // Um ciclo completo do braço por recarga, seja qual for a arma
      // (antes a bazuca de 3,5 s fazia quase 3 ciclos).
      rig.reloadPhase = clamp(options.reloadProgress, 0, 1) * Math.PI * 2;
    } else {
      if (rig.reloadBlend < 0.12) rig.reloadPhase = 0;
      rig.reloadPhase += step * 5.1;
    }
  }

  const move = rig.moveBlend;
  const sprint = rig.sprintBlend;
  const crouch = rig.crouchBlend;
  const reload = rig.reloadBlend;
  const aim = rig.aimBlend;
  const air = rig.airBlend;
  const rise = clamp(vy / 6, 0, 1);
  const fall = clamp(-vy / 6, 0, 1);

  if (rig.overheadHalo && rig.overheadHalo.visible) {
    const pulse = 1.0 + Math.sin(performance.now() * 0.008) * 0.18;
    rig.overheadHalo.scale.setScalar(pulse);
  }
  // Contact shadow fades/shrinks in the air so height reads clearly
  const shadowMat = rig.shadowDisc.material as THREE.MeshBasicMaterial;
  shadowMat.opacity = 0.45 * (1 - 0.55 * air);
  rig.shadowDisc.scale.setScalar(1 - 0.22 * air);

  // ---- Gait cycle: phase advances with ground speed; amplitude follows
  // moveBlend, so starting/stopping eases the stride in and out.
  const phaseRate = gaitPhaseRate(crouching, isSprintSpeed);
  rig.walkPhase += speed * step * phaseRate * (airborne ? 0.15 : 1);
  const phase = rig.walkPhase;
  const stride = clamp(speed / 5.6, 0, 1.3);
  const strafeAbs = Math.abs(rig.strafeBlend);
  const swingAmp =
    (0.5 + 0.4 * sprint) * Math.min(1, stride) * move * (1 - crouch * 0.5) * (1 - air) *
    (1 - 0.38 * strafeAbs);
  const swingL = Math.sin(phase) * swingAmp;
  const swingR = -swingL;
  // Knees flex most mid-swing (leg travelling forward), barely in stance.
  const kneeAmp = (0.62 + 0.55 * sprint) * Math.min(1, stride) * move * (1 - crouch * 0.4) * (1 - air);
  const kneeL = -(0.07 * move + kneeAmp * Math.pow(Math.max(0, Math.cos(phase)), 1.5));
  const kneeR = -(0.07 * move + kneeAmp * Math.pow(Math.max(0, -Math.cos(phase)), 1.5));

  // Crouch: staggered tactical crouch (lead thigh up, trail knee dropped)
  // Air: tuck while rising, extend legs toward the ground while falling
  // Landing: both knees absorb, torso folds over the dip.
  const thighL =
    swingL +
    0.95 * crouch +
    0.55 * jumpPrep +
    air * (0.78 * rise + 0.34 * fall + 0.22 * (1 - rise - fall)) +
    0.52 * landCurve +
    0.18 * hit;
  const thighR =
    swingR +
    0.28 * crouch +
    0.5 * jumpPrep +
    air * (-0.55 * rise + 0.18 * fall - 0.1 * (1 - rise - fall)) +
    0.38 * landCurve +
    0.12 * hit;
  const shinL =
    kneeL -
    1.28 * crouch -
    0.85 * jumpPrep -
    air * (1.1 * rise + 0.42 * fall + 0.6 * (1 - rise - fall)) -
    0.88 * landCurve -
    0.3 * hit;
  const shinR =
    kneeR -
    1.32 * crouch -
    0.8 * jumpPrep -
    air * (0.45 * rise + 0.24 * fall + 0.42 * (1 - rise - fall)) -
    0.68 * landCurve -
    0.22 * hit;

  const legLambda = airborne ? 11 : 18;
  rig.leftLegPivot.rotation.x = damp(rig.leftLegPivot.rotation.x, thighL, legLambda, step);
  rig.rightLegPivot.rotation.x = damp(rig.rightLegPivot.rotation.x, thighR, legLambda, step);
  rig.leftShinPivot.rotation.x = damp(rig.leftShinPivot.rotation.x, shinL, legLambda, step);
  rig.rightShinPivot.rotation.x = damp(rig.rightShinPivot.rotation.x, shinR, legLambda, step);
  // Passo cruzado lateral: pernas abrem/fecham alternadas ao strafar,
  // inclinadas para o lado do movimento, em vez de marcha para a frente.
  const crossStep = Math.sin(phase) * 0.17 * strafeAbs * move * (1 - air);
  rig.leftLegPivot.rotation.z = damp(
    rig.leftLegPivot.rotation.z,
    0.03 + crouch * 0.06 + crossStep - rig.strafeBlend * 0.07 * move,
    12,
    step,
  );
  rig.rightLegPivot.rotation.z = damp(
    rig.rightLegPivot.rotation.z,
    -0.03 - crouch * 0.04 - crossStep - rig.strafeBlend * 0.07 * move,
    12,
    step,
  );
  // Ankles keep boots flat on the ground, toe-off at push, pointed in the air
  const toeOffL = Math.pow(Math.max(0, -Math.sin(phase + 0.6)), 2) * 0.38 * move * (1 - air);
  const toeOffR = Math.pow(Math.max(0, Math.sin(phase + 0.6)), 2) * 0.38 * move * (1 - air);
  rig.leftBootPivot.rotation.x = clamp(
    -(rig.leftLegPivot.rotation.x + rig.leftShinPivot.rotation.x) - toeOffL - 0.42 * air,
    -0.85,
    0.8,
  );
  rig.rightBootPivot.rotation.x = clamp(
    -(rig.rightLegPivot.rotation.x + rig.rightShinPivot.rotation.x) - toeOffR - 0.42 * air,
    -0.85,
    0.8,
  );

  // ---- Body: height, bob, breathing, torso lean/twist
  const breath = Math.sin(rig.animTime * 1.7) * 0.007 * (1 - move) * (1 - air);
  const bob = -Math.cos(phase * 2) * (0.016 + 0.02 * sprint) * move * (1 - crouch * 0.5);
  const targetBodyY =
    lerp(0.86, 0.63, crouch) -
    // Encostado: encolhe contra a parede; ao espreitar levanta-se.
    coverK * (0.1 - peekK * 0.16) -
    0.03 * sprint +
    bob +
    breath +
    0.015 * air -
    0.1 * landCurve -
    0.13 * jumpPrep -
    0.045 * hit;
  rig.bodyPivot.position.y = damp(rig.bodyPivot.position.y, targetBodyY, 16, step);
  rig.leftLegPivot.position.y = rig.bodyPivot.position.y;
  rig.rightLegPivot.position.y = rig.bodyPivot.position.y;
  const swayX =
    rig.strafeBlend * 0.032 * move +
    Math.sin(phase) * (0.018 + 0.014 * sprint) * move +
    Math.sin(rig.animTime * 0.45) * 0.012 * (1 - move) * (1 - air) +
    rig.hitDirX * 0.05 * hit;
  rig.bodyPivot.position.x = damp(rig.bodyPivot.position.x, swayX, 12, step);
  rig.bodyPivot.position.z = damp(rig.bodyPivot.position.z, rig.hitDirZ * 0.05 * hit, 12, step);
  rig.leftLegPivot.position.x = -0.13 + rig.bodyPivot.position.x * 0.7;
  rig.rightLegPivot.position.x = 0.13 + rig.bodyPivot.position.x * 0.7;
  rig.leftLegPivot.position.z = rig.bodyPivot.position.z * 0.7;
  rig.rightLegPivot.position.z = rig.bodyPivot.position.z * 0.7;

  const recoilK = clamp(rig.fireRecoilTimer / 0.14, 0, 1);
  const recoil = recoilK * recoilK * (3 - 2 * recoilK); // fast attack, smooth decay
  const torsoPitch =
    -(0.05 * move + 0.17 * sprint + 0.3 * crouch + 0.05 * aim + 0.1 * reload) +
    recoil * 0.05 +
    air * (-0.1 * rise + 0.06 * fall) -
    0.16 * landCurve -
    0.22 * jumpPrep +
    // Flinch: torso recoils along the push (back = pitch up, fwd = fold)
    rig.hitDirZ * 0.34 * hit +
    0.1 * clearance;
  const torsoRoll =
    -rig.strafeBlend * 0.09 * move -
    rig.leanBlend * 0.27 +
    -coverSide * coverK * (0.1 - peekK * 0.14) +
    Math.sin(phase) * (0.035 + 0.04 * sprint) * move +
    0.06 * reload -
    0.05 * landCurve -
    rig.hitDirX * 0.3 * hit;
  const torsoYaw =
    rig.turnLag * (1 - aim * 0.55) +
    Math.sin(phase) * 0.09 * move * (1 - aim * 0.7) * (1 - reload * 0.6) -
    rig.leanBlend * 0.1 +
    // Ombro encostado: tronco ligeiramente de lado; ao espreitar roda
    // para a mira com a arma visível a apontar para a frente.
    -coverSide * coverK * (0.2 - peekK * 0.18) -
    rig.hitDirX * 0.22 * hit;
  rig.bodyPivot.rotation.x = damp(rig.bodyPivot.rotation.x, torsoPitch, 13, step);
  rig.bodyPivot.rotation.z = damp(rig.bodyPivot.rotation.z, torsoRoll, 13, step);
  rig.bodyPivot.rotation.y = damp(rig.bodyPivot.rotation.y, torsoYaw, 13, step);

  // ---- Head: counter-rotates against torso so gaze stays stable, looks
  // down at the magazine while reloading, scans slowly when idle.
  const clampedPitch = clamp(aimPitch, -0.65, 0.65);
  const headPitch =
    clampedPitch * 0.75 - torsoPitch * 0.62 - 0.4 * reload + 0.1 * landCurve +
    rig.hitDirZ * 0.3 * hit;
  const headYaw =
    -rig.turnLag * 0.55 -
    torsoYaw * 0.6 -
    rig.hitDirX * 0.35 * hit +
    Math.sin(rig.animTime * 0.35) * 0.15 * (1 - move) * (1 - aim) * (1 - reload) +
    0.12 * reload;
  rig.headGroup.rotation.x = damp(rig.headGroup.rotation.x, clamp(headPitch, -0.62, 0.62), 12, step);
  rig.headGroup.rotation.y = damp(rig.headGroup.rotation.y, headYaw, 9, step);
  rig.headGroup.rotation.z = damp(rig.headGroup.rotation.z, -torsoRoll * 0.55, 12, step);

  // ---- Arms. Base pose = both hands on the weapon; sprint cradle, reload,
  // grenade throw, air balance, landing and weapon swap blend over it.
  // Shouldered pose: upper arms lower and elbows out, forearms up so both
  // gloves actually meet the weapon (support hand used to float ~0.26 m
  // left of the receiver, grip hand low and far forward).
  let rightUpper = 1.06 + 0.14 * aim + clampedPitch * 0.85 - 0.06 * crouch;
  let rightFore = 0.38 - 0.08 * aim;
  let rightZ = 0.1;
  let leftUpper = 1.15 + 0.16 * aim + clampedPitch * 0.7 - 0.05 * crouch;
  let leftFore = 0.26 - 0.04 * aim + 0.08 * crouch;
  let leftZ = 1.02;
  // Gait micro-motion: support arm counter-swings a touch against its leg,
  // both arms ride the double-frequency body bob.
  const armBob = Math.sin(phase * 2) * 0.028 * move;
  rightUpper += armBob;
  leftUpper += armBob - swingL * 0.07;
  // Idle breathing sway
  rightUpper += Math.sin(rig.animTime * 1.7) * 0.012 * (1 - move);
  leftUpper += Math.sin(rig.animTime * 1.7 + 0.4) * 0.012 * (1 - move);

  // Sprint cradle: gun tucked across the chest, left arm pumps opposite the
  // left leg with a bent elbow (classic athletic carry).
  const cradle = sprint * (1 - reload) * (1 - aim) * (1 - air * 0.6) * (1 - clearance);
  const cradleYaw = weaponId === 'bazuca' ? 0.16 : weaponId === 'awpx' ? 0.3 : 0.5;
  if (cradle > 0.001) {
    rightUpper = lerp(rightUpper, 0.82 + Math.sin(phase) * 0.16 * move, cradle);
    rightFore = lerp(rightFore, 0.64, cradle);
    rightZ = lerp(rightZ, 0.3, cradle);
    leftUpper = lerp(leftUpper, 0.66 - Math.sin(phase) * 0.55 * move, cradle);
    leftFore = lerp(leftFore, 0.95 + Math.max(0, -Math.sin(phase)) * 0.3 * move, cradle);
    leftZ = lerp(leftZ, 0.18, cradle);
  }

  // Reload: weapon cants toward the support hand, which cycles down to the
  // belt and back up to the magwell; head already looks down at it.
  if (reload > 0.001) {
    const cyc = rig.reloadPhase;
    rightUpper = lerp(rightUpper, 1.0 + clampedPitch * 0.5, reload);
    rightFore = lerp(rightFore, 0.52, reload);
    rightZ = lerp(rightZ, 0.14, reload);
    leftUpper = lerp(leftUpper, 0.74 + Math.sin(cyc) * 0.17, reload);
    leftFore = lerp(leftFore, 0.98 + Math.sin(cyc + 1.2) * 0.4, reload);
    leftZ = lerp(leftZ, 0.42, reload);
  }

  // Air balance + landing absorb + weapon swap dip. Rising: support arm
  // swings up for balance; falling: both arms reach out/down.
  leftUpper += air * (0.42 * rise - 0.3 * fall) - 0.14 * landCurve - 0.38 * swapCurve;
  leftZ += air * (0.22 * rise + 0.38 * fall) - 0.22 * swapCurve;
  leftFore += 0.25 * swapCurve - air * rise * 0.18;
  rightUpper -= 0.1 * air + 0.2 * landCurve + 0.62 * swapCurve;
  rightFore += 0.3 * swapCurve;

  // Jump anticipation: arms swing back/down as the knees load.
  leftUpper -= 0.55 * jumpPrep;
  rightUpper -= 0.4 * jumpPrep;
  leftFore += 0.2 * jumpPrep;
  rightFore += 0.15 * jumpPrep;

  // Wall clearance: elbows tuck, forearms lift the muzzle up and in so
  // the barrel clears the wall/cover instead of clipping through it.
  rightUpper += 0.34 * clearance;
  rightFore += 0.42 * clearance;
  rightZ = lerp(rightZ, 0.32, clearance);
  leftUpper += 0.3 * clearance;
  leftFore += 0.4 * clearance;
  leftZ = lerp(leftZ, 0.55, clearance);

  // Hit jolt: grip arm kicks, support hand slips a touch off the guard.
  rightUpper -= rig.hitDirZ * 0.22 * hit;
  rightFore += 0.18 * hit;
  leftUpper -= 0.16 * hit;
  leftZ -= rig.hitDirX * 0.18 * hit;

  // Recoil absorbed through elbows/shoulders
  rightFore += recoil * 0.11;
  leftFore += recoil * 0.07;
  rightUpper += recoil * 0.04;

  // Grenade throw: overhead whip with elbow extension and follow-through
  const throwing = rig.grenadeThrowTimer > 0;
  if (throwing) {
    const t = 1 - rig.grenadeThrowTimer / 0.35;
    leftUpper = 1.0 + Math.sin(t * Math.PI * 1.15) * 1.5 - t * 0.42;
    leftFore = 0.95 - t * 0.8;
    leftZ = 0.3;
  }

  // Cobertura GTA: escondido, arma baixa junto ao peito (pronta, sem
  // apontar para dentro da parede); no peek levanta para a linha de mira.
  if (coverK > 0.001) {
    const ready = coverK * (1 - peekK);
    rightUpper = lerp(rightUpper, 0.62, ready * 0.75);
    rightFore = lerp(rightFore, 0.72, ready * 0.75);
    leftUpper = lerp(leftUpper, 0.58, ready * 0.7);
    leftFore = lerp(leftFore, 0.66, ready * 0.7);
    leftZ = lerp(leftZ, 0.45, ready * 0.7);
  }

  // Faca: mão direita baixa/pronta e golpe em arco quando ataca
  // (fireRecoilTimer é o relógio do golpe); esquerda guarda o corpo.
  if (weaponId === 'faca') {
    const slash = recoil; // 1 no impacto do golpe, decai a 0
    rightUpper = lerp(0.72 + clampedPitch * 0.5, 1.55, slash);
    rightFore = lerp(0.55, 0.08, slash);
    rightZ = lerp(0.28, -0.35, slash);
    leftUpper = lerp(leftUpper, 0.85, 0.8);
    leftFore = lerp(leftFore, 0.75, 0.8);
    leftZ = lerp(leftZ, 0.55, 0.8);
  }
  const armLambda = throwing || recoil > 0.05 ? 24 : 15;
  rig.rightArmPivot.rotation.x = damp(rig.rightArmPivot.rotation.x, rightUpper, armLambda, step);
  rig.rightArmPivot.rotation.z = damp(rig.rightArmPivot.rotation.z, rightZ, 13, step);
  rig.rightForearmPivot.rotation.x = damp(rig.rightForearmPivot.rotation.x, rightFore, 17, step);
  rig.rightForearmPivot.rotation.z = 0;
  rig.leftArmPivot.rotation.x = damp(rig.leftArmPivot.rotation.x, leftUpper, armLambda, step);
  rig.leftArmPivot.rotation.z = damp(rig.leftArmPivot.rotation.z, leftZ, 13, step);
  rig.leftForearmPivot.rotation.x = damp(rig.leftForearmPivot.rotation.x, leftFore, 17, step);
  rig.leftForearmPivot.rotation.z = 0;

  // ---- Weapon holder: exact pitch compensation keeps the barrel on the aim
  // line through torso lean, elbow bend and recoil; offsets add the kick
  // back into the shoulder, reload cant and swap muzzle-drop.
  const desiredGunPitch =
    clampedPitch +
    recoil * 0.14 -
    0.38 * reload -
    0.28 * cradle -
    0.62 * swapCurve -
    0.12 * landCurve -
    0.18 * jumpPrep +
    // Muzzle rises toward vertical against a wall (never through it)
    0.95 * clearance +
    // Cobertura escondido: arma pronta na diagonal, cano para cima junto
    // ao corpo — nunca atravessada horizontal no peito nem dentro da parede.
    0.55 * coverK * (1 - peekK) -
    rig.hitDirZ * 0.3 * hit +
    air * (-0.05 * rise + 0.04 * fall);
  rig.weaponHolder.rotation.x =
    desiredGunPitch -
    rig.bodyPivot.rotation.x -
    rig.rightArmPivot.rotation.x -
    rig.rightForearmPivot.rotation.x;
  rig.weaponHolder.rotation.y = damp(
    rig.weaponHolder.rotation.y,
    0.01 - rig.turnLag * 0.8 - 0.2 * reload + 0.3 * swapCurve + cradleYaw * cradle + 0.18 * clearance,
    14,
    step,
  );
  rig.weaponHolder.rotation.z = damp(
    rig.weaponHolder.rotation.z,
    0.4 * reload + recoil * 0.05 + 0.22 * clearance + rig.hitDirX * 0.2 * hit +
      Math.sin(rig.animTime * 1.7) * 0.012 * aim,
    14,
    step,
  );
  rig.weaponHolder.position.x = damp(
    rig.weaponHolder.position.x,
    -0.05 - 0.02 * aim + 0.03 * Math.abs(rig.leanBlend) + 0.02 * clearance + coverSide * 0.07 * peekK,
    14,
    step,
  );
  rig.weaponHolder.position.y = damp(
    rig.weaponHolder.position.y,
    -0.12 - 0.07 * coverK * (1 - peekK) + (weaponId === 'bazuca' ? 0.07 : 0) + recoil * 0.045 + 0.08 * swapCurve + 0.03 * reload,
    22,
    step,
  );
  rig.weaponHolder.position.z = damp(
    rig.weaponHolder.position.z,
    // Push the whole weapon forward when aiming steeply (stock would
    // otherwise swing into the chest/face) and tuck it in at a wall.
    -0.16 - 0.07 * Math.abs(clampedPitch) + 0.05 * clearance,
    14,
    step,
  );

  // Muzzle flash only for the first ~45 ms of the recoil window, small and
  // translucent, seated on the active weapon's muzzle tip.
  const flashK = clamp((rig.fireRecoilTimer - 0.095) / 0.045, 0, 1);
  rig.muzzleFlash.visible = flashK > 0 && weaponId !== 'faca';
  if (flashK > 0) {
    const muzzleZ =
      weaponId === 'bazuca' ? -1.12 : weaponId === 'awpx' ? -0.86 : weaponId === 'scarh' ? -0.68 : weaponId === 'm870' ? -0.66 : weaponId === 'mpx9' ? -0.44 : -0.6;
    rig.muzzleFlash.position.set(0, weaponId === 'bazuca' ? 0.1 : 0.02, muzzleZ);
    const flicker = 0.85 + Math.random() * 0.3;
    rig.muzzleFlash.scale.set(0.75 * flicker, 0.75 * flicker, 1.9 * flicker);
    (rig.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = 0.5 * flashK;
  }
}
