import * as THREE from 'three';
// Real CC0 photo textures (ambientCG, see docs/CREDITOS-ASSETS.md), shrunk
// to 512px colour / 256px normal+ORM WebP (~164 KB for all six sets).
// They upgrade the procedural sets in place once loaded; if a file fails
// to load the procedural canvas simply stays (fallback, no broken maps).
import asphaltColorUrl from '../assets/textures/asphalt010_color.webp';
import asphaltNormalUrl from '../assets/textures/asphalt010_normal.webp';
import asphaltOrmUrl from '../assets/textures/asphalt010_orm.webp';
import concreteColorUrl from '../assets/textures/concrete034_color.webp';
import concreteNormalUrl from '../assets/textures/concrete034_normal.webp';
import concreteOrmUrl from '../assets/textures/concrete034_orm.webp';
import bricksColorUrl from '../assets/textures/bricks097_color.webp';
import bricksNormalUrl from '../assets/textures/bricks097_normal.webp';
import bricksOrmUrl from '../assets/textures/bricks097_orm.webp';
import corrugatedColorUrl from '../assets/textures/corrugatedsteel005_color.webp';
import corrugatedNormalUrl from '../assets/textures/corrugatedsteel005_normal.webp';
import corrugatedOrmUrl from '../assets/textures/corrugatedsteel005_orm.webp';
import tilesColorUrl from '../assets/textures/tiles141_color.webp';
import tilesNormalUrl from '../assets/textures/tiles141_normal.webp';
import tilesOrmUrl from '../assets/textures/tiles141_orm.webp';
import woodColorUrl from '../assets/textures/wood095_color.webp';
import woodNormalUrl from '../assets/textures/wood095_normal.webp';
import woodOrmUrl from '../assets/textures/wood095_orm.webp';

/**
 * Procedural PBR material bank — 100% own/generated in canvas, no files.
 *
 * Each surface is painted once as three aligned canvases:
 *   colour  (sRGB albedo, with dirt / wear / painted occlusion)
 *   height  (grayscale relief -> tangent-space normal map via Sobel)
 *   ORM     (packed: R = ambient occlusion, G = roughness, B = metalness)
 * One ORM texture feeds aoMap + roughnessMap + metalnessMap (three reads
 * .r / .g / .b respectively), so a surface costs colour + normal + ORM
 * instead of five maps. Normal/ORM are generated at half the colour
 * resolution (quarter on software GL) to keep phone memory flat.
 *
 * Dielectrics (asphalt, concrete, brick, wood...) have metalness 0 in the
 * ORM blue channel; only bare/worn metal is metallic. envMapIntensity is
 * set per material because the scene environment (RoomEnvironment) is a
 * bright studio: rough surfaces get a whisper of it, metal/glass get the
 * reflections.
 */
export interface MaterialBank {
  asphalt: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  houseFloor: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  tunnelWall: THREE.MeshStandardMaterial;
  bridgeDeck: THREE.MeshStandardMaterial;
  diamondPlate: THREE.MeshStandardMaterial;
  crateWood: THREE.MeshStandardMaterial;
  /** Real wood grain (Wood095 CC0) for pallets / workbench tops. */
  woodPlank: THREE.MeshStandardMaterial;
  crateHazard: THREE.MeshStandardMaterial;
  barrier: THREE.MeshStandardMaterial;
  brickWall: THREE.MeshStandardMaterial;
  metalDark: THREE.MeshStandardMaterial;
  metalCorrugatedTex: THREE.CanvasTexture;
  /**
   * Normal + ORM companions of metalCorrugatedTex (same repeat), exposed so
   * callers that build their own material from the corrugated map (cars,
   * drums, roofs) can opt into the same PBR response as metalDark:
   *   new MeshStandardMaterial({ map, normalMap, aoMap: orm,
   *     roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1 })
   */
  metalCorrugatedNormalTex: THREE.CanvasTexture;
  metalCorrugatedOrmTex: THREE.CanvasTexture;
  glass: THREE.MeshPhysicalMaterial;
  rubber: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  lampGlow: THREE.MeshStandardMaterial;
  /** Shared flat paint colours for map signage / edge marking (reused, never per-object). */
  paintBlue: THREE.MeshStandardMaterial;
  paintRed: THREE.MeshStandardMaterial;
  paintWhite: THREE.MeshStandardMaterial;
  paintYellow: THREE.MeshStandardMaterial;
  paintOrange: THREE.MeshStandardMaterial;
  /** Unlit accent for night-map guide strips (no dynamic light cost). */
  glowCyan: THREE.MeshBasicMaterial;
  /** Few shared canvas sign plates: base / route / zone callouts, legible at range. */
  signTextures: {
    azul: THREE.CanvasTexture;
    vermelho: THREE.CanvasTexture;
    ponte: THREE.CanvasTexture;
    tunel: THREE.CanvasTexture;
    subterraneo: THREE.CanvasTexture;
    zonaA: THREE.CanvasTexture;
    zonaB: THREE.CanvasTexture;
  };
  /**
   * Own generic place dressing (no real brands/names copied): street
   * plates, industrial signs, door numbers and abstract graffiti.
   */
  placeTextures: {
    ruaFlores: THREE.CanvasTexture;
    ruaPorto: THREE.CanvasTexture;
    armazem: THREE.CanvasTexture;
    saida: THREE.CanvasTexture;
    setor: THREE.CanvasTexture;
    /** Storytelling plates, one voice per map (own fictional wording). */
    cafe: THREE.CanvasTexture;
    oficina: THREE.CanvasTexture;
    hangar: THREE.CanvasTexture;
    silencio: THREE.CanvasTexture;
    cais: THREE.CanvasTexture;
    vila: THREE.CanvasTexture;
    graffiti: THREE.CanvasTexture;
    /** Warm (bairro/porto) and cold/ash (labirinto/vila) graffiti variants. */
    graffitiQuente: THREE.CanvasTexture;
    graffitiFrio: THREE.CanvasTexture;
    /** One painted mural per map: sol/casas, engrenagem, lua, ondas/barco, casa partida. */
    muralBairro: THREE.CanvasTexture;
    muralIndustrial: THREE.CanvasTexture;
    muralLabirinto: THREE.CanvasTexture;
    muralPorto: THREE.CanvasTexture;
    muralVila: THREE.CanvasTexture;
    portas: THREE.CanvasTexture[];
  };
  skyTexture: THREE.CanvasTexture;
  nightSkyTexture: THREE.CanvasTexture;
  shadowDiscTexture: THREE.CanvasTexture;
  dispose: () => void;
}

// ---------------------------------------------------------------------------
// Canvas plumbing
// ---------------------------------------------------------------------------

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

// Deterministic pseudo-random helper for consistent textures
function seededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

/** The three aligned canvases painted per surface. */
interface Surface {
  color: HTMLCanvasElement;
  height: HTMLCanvasElement;
  orm: HTMLCanvasElement;
}

interface Painter {
  surf: Surface;
  ctx: CanvasRenderingContext2D;
  htx: CanvasRenderingContext2D;
  otx: CanvasRenderingContext2D;
  w: number;
  h: number;
  rand: () => number;
}

/**
 * Start a surface filled with its base albedo / relief / ORM values.
 * ORM values are absolute: ao 0-255 (255 = unoccluded), rough 0-255
 * (255 = fully rough), metal 0 or 255.
 */
function painter(
  w: number,
  h: number,
  seed: number,
  baseColor: string,
  baseHeight: number,
  ao: number,
  rough: number,
  metal: number,
): Painter {
  const [color, ctx] = makeCanvas(w, h);
  const [height, htx] = makeCanvas(w, h);
  const [orm, otx] = makeCanvas(w, h);
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, w, h);
  htx.fillStyle = gray(baseHeight);
  htx.fillRect(0, 0, w, h);
  otx.fillStyle = ormColor(ao, rough, metal);
  otx.fillRect(0, 0, w, h);
  return { surf: { color, height, orm }, ctx, htx, otx, w, h, rand: seededRand(seed) };
}

function gray(v: number, a = 1): string {
  const n = Math.max(0, Math.min(255, Math.round(v)));
  return a >= 1 ? `rgb(${n},${n},${n})` : `rgba(${n},${n},${n},${a})`;
}

function ormColor(ao: number, rough: number, metal: number, a = 1): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return a >= 1
    ? `rgb(${c(ao)},${c(rough)},${c(metal)})`
    : `rgba(${c(ao)},${c(rough)},${c(metal)},${a})`;
}

/**
 * Draw at (x, y) plus wrapped copies when the shape crosses an edge, so
 * repeating surfaces tile without visible seams. `r` is the shape radius.
 */
function wrapped(p: Painter, x: number, y: number, r: number, draw: (x: number, y: number) => void): void {
  draw(x, y);
  const xs = x < r ? [x + p.w] : x > p.w - r ? [x - p.w] : [];
  const ys = y < r ? [y + p.h] : y > p.h - r ? [y - p.h] : [];
  for (const wx of xs) draw(wx, y);
  for (const wy of ys) draw(x, wy);
  for (const wx of xs) for (const wy of ys) draw(wx, wy);
}

/** Soft radial blotch (stain, dust, tonal variation) on one context. */
function blotch(
  p: Painter,
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rgba: string,
): void {
  wrapped(p, x, y, r, (wx, wy) => {
    const g = ctx.createRadialGradient(wx, wy, 0, wx, wy, r);
    g.addColorStop(0, rgba);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(wx, wy, r, 0, Math.PI * 2);
    ctx.fill();
  });
}

/**
 * Fine grain speckle across colour + height (+ optional ORM roughness
 * jitter). This is what stops large surfaces reading as flat tint.
 */
function speckle(
  p: Painter,
  count: number,
  size: number,
  light: string,
  dark: string,
  heightAmp = 26,
): void {
  const { ctx, htx, rand, w, h } = p;
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const s = 1 + rand() * size;
    ctx.fillStyle = rand() > 0.5 ? light : dark;
    ctx.fillRect(x, y, s, s);
    htx.fillStyle = gray(128 + (rand() - 0.5) * 2 * heightAmp, 0.55);
    htx.fillRect(x, y, s, s);
  }
}

/** Hairline crack: dark + recessed + occluded, wandering downwards. */
function crack(p: Painter, x: number, y: number, steps: number, stepLen: number, width = 1.6): void {
  const pts: Array<[number, number]> = [[x, y]];
  let cx = x;
  let cy = y;
  for (let s = 0; s < steps; s++) {
    cx += (p.rand() - 0.5) * stepLen * 1.6;
    cy += stepLen * (0.6 + p.rand() * 0.7);
    pts.push([cx, cy]);
  }
  const stroke = (ctx: CanvasRenderingContext2D, style: string, wdt: number) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = wdt;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (const [px, py] of pts.slice(1)) ctx.lineTo(px, py);
    ctx.stroke();
  };
  stroke(p.ctx, 'rgba(10,12,16,0.42)', width);
  stroke(p.htx, gray(40), width + 0.8);
  stroke(p.otx, ormColor(120, 245, 0, 0.8), width + 1.6);
}

/** Vertical weather streaks + grime gathering at the foot of a panel. */
function weatherStreaks(p: Painter, count: number, strength = 1): void {
  const { ctx, otx, rand, w, h } = p;
  for (let i = 0; i < count; i++) {
    const sx = rand() * w;
    const sy = rand() * h * 0.35;
    const len = h * (0.18 + rand() * 0.45);
    const wid = 2 + rand() * 7;
    const grad = ctx.createLinearGradient(0, sy, 0, sy + len);
    grad.addColorStop(0, `rgba(28,34,44,${0.17 * strength})`);
    grad.addColorStop(1, 'rgba(28,34,44,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, sy, wid, len);
    const ograd = otx.createLinearGradient(0, sy, 0, sy + len);
    ograd.addColorStop(0, ormColor(224, 248, 0, 0.5 * strength));
    ograd.addColorStop(1, ormColor(224, 248, 0, 0));
    otx.fillStyle = ograd;
    otx.fillRect(sx, sy, wid, len);
  }
  const foot = ctx.createLinearGradient(0, h * 0.78, 0, h);
  foot.addColorStop(0, 'rgba(16,20,28,0)');
  foot.addColorStop(1, `rgba(16,20,28,${0.24 * strength})`);
  ctx.fillStyle = foot;
  ctx.fillRect(0, h * 0.78, w, h * 0.22);
  const ofoot = otx.createLinearGradient(0, h * 0.78, 0, h);
  ofoot.addColorStop(0, ormColor(208, 250, 0, 0));
  ofoot.addColorStop(1, ormColor(208, 250, 0, 0.65 * strength));
  otx.fillStyle = ofoot;
  otx.fillRect(0, h * 0.78, w, h * 0.22);
}

/** Recessed seam/joint: dark line, low height, occluded + rough in ORM. */
function seamH(p: Painter, y: number, width: number, ao = 105): void {
  p.ctx.fillStyle = 'rgba(12,16,22,0.5)';
  p.ctx.fillRect(0, y - width / 2, p.w, width);
  p.ctx.fillStyle = 'rgba(255,255,255,0.10)';
  p.ctx.fillRect(0, y + width / 2, p.w, 1.5);
  p.htx.fillStyle = gray(38);
  p.htx.fillRect(0, y - width / 2, p.w, width);
  p.otx.fillStyle = ormColor(ao, 248, 0);
  p.otx.fillRect(0, y - width / 2 - 1, p.w, width + 2);
}

function seamV(p: Painter, x: number, width: number, ao = 105): void {
  p.ctx.fillStyle = 'rgba(12,16,22,0.5)';
  p.ctx.fillRect(x - width / 2, 0, width, p.h);
  p.ctx.fillStyle = 'rgba(255,255,255,0.10)';
  p.ctx.fillRect(x + width / 2, 0, 1.5, p.h);
  p.htx.fillStyle = gray(38);
  p.htx.fillRect(x - width / 2, 0, width, p.h);
  p.otx.fillStyle = ormColor(ao, 248, 0);
  p.otx.fillRect(x - width / 2 - 1, 0, width + 2, p.h);
}

// ---------------------------------------------------------------------------
// Height -> normal, canvas -> textures
// ---------------------------------------------------------------------------

/**
 * Tangent-space normal map from a height canvas (Sobel, wrap-around so it
 * tiles). Green-up (OpenGL) convention, matching three.js: canvas y grows
 * downwards while v grows upwards, hence ny = +dy in canvas space.
 */
function heightToNormalCanvas(height: HTMLCanvasElement, size: number, strength: number): HTMLCanvasElement {
  const [small, sctx] = makeCanvas(size, size);
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(height, 0, 0, size, size);
  const src = sctx.getImageData(0, 0, size, size).data;
  const [out, octx] = makeCanvas(size, size);
  const img = octx.createImageData(size, size);
  const dst = img.data;
  const at = (x: number, y: number) =>
    src[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx =
        at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) -
        (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      const dy =
        at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) -
        (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
      const nx = -dx * strength;
      const ny = dy * strength;
      const inv = 1 / Math.hypot(nx, ny, 1);
      const i = (y * size + x) * 4;
      dst[i] = (nx * inv * 0.5 + 0.5) * 255;
      dst[i + 1] = (ny * inv * 0.5 + 0.5) * 255;
      dst[i + 2] = (inv * 0.5 + 0.5) * 255;
      dst[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

function downscale(canvas: HTMLCanvasElement, size: number): HTMLCanvasElement {
  if (canvas.width === size && canvas.height === size) return canvas;
  const [out, ctx] = makeCanvas(size, size);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, size, size);
  return out;
}

interface PbrSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  ormMap: THREE.CanvasTexture;
}

interface PbrOptions {
  /** Normal-map edge length (default: half the colour size). */
  normalSize?: number;
  /** ORM edge length (default: half the colour size). */
  ormSize?: number;
  /** Sobel strength baked into the normal map. */
  strength?: number;
  wrap?: boolean;
}

function makeTexture(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  rx: number,
  ry: number,
  srgb: boolean,
  wrap: boolean,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.repeat.set(rx, ry);
  tex.anisotropy = maxAniso;
  return tex;
}

function pbrSet(
  surf: Surface,
  maxAniso: number,
  rx: number,
  ry: number,
  detailScale: number,
  opts: PbrOptions = {},
): PbrSet {
  const wrap = opts.wrap ?? true;
  const half = Math.max(64, Math.round((surf.color.width / 2) * detailScale));
  const normalSize = Math.max(64, Math.round((opts.normalSize ?? half * 2) * detailScale));
  const ormSize = Math.max(64, Math.round((opts.ormSize ?? half * 2) * detailScale));
  return {
    map: makeTexture(surf.color, maxAniso, rx, ry, true, wrap),
    normalMap: makeTexture(
      heightToNormalCanvas(surf.height, normalSize, opts.strength ?? 1),
      maxAniso, rx, ry, false, wrap,
    ),
    // ORM is sampled at grazing angles far less critically than albedo:
    // cap its anisotropy to save bandwidth on phone GPUs.
    ormMap: makeTexture(downscale(surf.orm, ormSize), Math.min(4, maxAniso), rx, ry, false, wrap),
  };
}

interface PbrMaterialOptions {
  color?: number;
  envMapIntensity: number;
  normalScale?: number;
  aoMapIntensity?: number;
}

function pbrMaterial(set: PbrSet, opts: PbrMaterialOptions): THREE.MeshStandardMaterial {
  const ns = opts.normalScale ?? 0.85;
  return new THREE.MeshStandardMaterial({
    map: set.map,
    normalMap: set.normalMap,
    normalScale: new THREE.Vector2(ns, ns),
    aoMap: set.ormMap,
    aoMapIntensity: opts.aoMapIntensity ?? 1,
    roughnessMap: set.ormMap,
    metalnessMap: set.ormMap,
    // Multiplied by the ORM channels, which carry the absolute values.
    roughness: 1,
    metalness: 1,
    color: opts.color ?? 0xffffff,
    envMapIntensity: opts.envMapIntensity,
  });
}

// ---------------------------------------------------------------------------
// Surface painters
// ---------------------------------------------------------------------------

function paintAsphalt(seed: number): Surface {
  const p = painter(512, 512, seed, '#363d49', 128, 238, 218, 0);
  const { ctx, htx, otx, rand } = p;

  // Large tonal variation: weathered tar vs sun-bleached patches (wrapped).
  for (let i = 0; i < 42; i++) {
    const dark = rand() > 0.45;
    blotch(p, ctx, rand() * 512, rand() * 512, 26 + rand() * 80,
      dark ? 'rgba(20,24,32,0.30)' : 'rgba(92,102,120,0.20)');
    blotch(p, otx, rand() * 512, rand() * 512, 30 + rand() * 70,
      dark ? ormColor(246, 196, 0, 0.35) : ormColor(248, 242, 0, 0.35));
  }

  // Rectangular repair patches: darker, smoother (fresher tar), raised edge.
  for (let i = 0; i < 4; i++) {
    const x = 30 + rand() * 380;
    const y = 30 + rand() * 380;
    const w = 70 + rand() * 130;
    const h = 50 + rand() * 90;
    ctx.fillStyle = 'rgba(24,28,37,0.55)';
    ctx.fillRect(x, y, w, h);
    otx.fillStyle = ormColor(226, 168, 0, 0.75);
    otx.fillRect(x, y, w, h);
    htx.fillStyle = gray(142, 0.8);
    htx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(8,10,14,0.65)';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    otx.strokeStyle = ormColor(120, 150, 0, 0.9);
    otx.lineWidth = 4;
    otx.strokeRect(x, y, w, h);
  }

  // Oil / fuel stains: near-black and glossy (low roughness catches sky).
  for (let i = 0; i < 7; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 14 + rand() * 38;
    blotch(p, ctx, x, y, r, 'rgba(10,12,17,0.5)');
    blotch(p, otx, x, y, r, ormColor(235, 82, 0, 0.8));
  }

  // Aggregate stone grit: light quartz flecks + dark basalt, with relief.
  for (let i = 0; i < 11000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = 34 + Math.floor(rand() * 78);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 9})`;
    ctx.fillRect(x, y, 2, 2);
    htx.fillStyle = gray(96 + rand() * 84, 0.7);
    htx.fillRect(x, y, 2, 2);
  }
  // Dust settled in the low spots: pale + fully rough.
  for (let i = 0; i < 16; i++) {
    blotch(p, ctx, rand() * 512, rand() * 512, 18 + rand() * 44, 'rgba(148,140,124,0.13)');
  }

  // Tar seams + hairline cracks (kept off the edges so tiling stays clean).
  ctx.strokeStyle = 'rgba(12,14,19,0.38)';
  ctx.lineWidth = 2.6;
  otx.strokeStyle = ormColor(190, 105, 0, 0.8);
  otx.lineWidth = 3.4;
  for (const [x1, y1, x2, y2] of [[40, 150, 470, 190], [120, 480, 210, 40]] as const) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    otx.beginPath(); otx.moveTo(x1, y1); otx.lineTo(x2, y2); otx.stroke();
  }
  for (let k = 0; k < 6; k++) crack(p, 60 + rand() * 390, 40 + rand() * 300, 9, 20);

  return p.surf;
}

function paintConcrete(baseHex: string, seed: number): Surface {
  const p = painter(512, 512, seed, baseHex, 150, 242, 205, 0);
  const { ctx, htx, otx, rand } = p;

  // Formwork tonal drift + faint horizontal board lines.
  for (let i = 0; i < 26; i++) {
    blotch(p, ctx, rand() * 512, rand() * 512, 40 + rand() * 110,
      rand() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(30,41,59,0.09)');
  }
  for (let y = 32; y < 512; y += 64) {
    ctx.fillStyle = 'rgba(30,41,59,0.05)';
    ctx.fillRect(0, y, 512, 2);
    htx.fillStyle = gray(138, 0.5);
    htx.fillRect(0, y, 512, 2);
  }
  // Efflorescence (pale salt bloom) + smoother worn patches.
  for (let i = 0; i < 10; i++) {
    blotch(p, ctx, rand() * 512, rand() * 512, 16 + rand() * 46, 'rgba(240,244,248,0.10)');
  }
  for (let i = 0; i < 8; i++) {
    blotch(p, otx, rand() * 512, rand() * 512, 30 + rand() * 70, ormColor(244, 168, 0, 0.4));
  }

  speckle(p, 5200, 2.4, 'rgba(255,255,255,0.07)', 'rgba(15,23,42,0.09)', 30);
  // Pitting / blowholes.
  for (let i = 0; i < 260; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 1 + rand() * 2.6;
    ctx.fillStyle = 'rgba(30,41,59,0.28)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    htx.fillStyle = gray(70, 0.85);
    htx.beginPath(); htx.arc(x, y, r, 0, Math.PI * 2); htx.fill();
    otx.fillStyle = ormColor(150, 240, 0, 0.7);
    otx.beginPath(); otx.arc(x, y, r + 0.6, 0, Math.PI * 2); otx.fill();
  }

  weatherStreaks(p, 30, 1);
  for (let k = 0; k < 3; k++) crack(p, 70 + rand() * 370, 30 + rand() * 200, 8, 22, 1.2);

  // Precast panel seams (two stacked panels) + formwork tie holes.
  seamH(p, 2, 5, 95);
  seamH(p, 256, 5, 95);
  seamV(p, 2, 5, 110);
  for (const hx of [56, 456]) {
    for (const hy of [48, 208, 304, 464]) {
      ctx.fillStyle = 'rgba(15,23,42,0.42)';
      ctx.beginPath(); ctx.arc(hx, hy, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath(); ctx.arc(hx, hy + 4, 4, 0, Math.PI); ctx.fill();
      htx.fillStyle = gray(42);
      htx.beginPath(); htx.arc(hx, hy, 5, 0, Math.PI * 2); htx.fill();
      otx.fillStyle = ormColor(105, 242, 0);
      otx.beginPath(); otx.arc(hx, hy, 6.5, 0, Math.PI * 2); otx.fill();
      // Rust weep below each tie hole.
      const g = ctx.createLinearGradient(0, hy, 0, hy + 44);
      g.addColorStop(0, 'rgba(146,84,44,0.28)');
      g.addColorStop(1, 'rgba(146,84,44,0)');
      ctx.fillStyle = g;
      ctx.fillRect(hx - 2.5, hy, 5, 44);
    }
  }
  return p.surf;
}

function paintSidewalk(): Surface {
  const p = painter(512, 512, 303, '#8d99a9', 120, 240, 198, 0);
  const { ctx, htx, otx, rand } = p;
  const step = 128; // 4x4 slabs per tile

  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const lum = 146 + Math.floor(rand() * 26);
      const warm = Math.floor(rand() * 8);
      ctx.fillStyle = `rgb(${lum + warm},${lum + 4},${lum + 12})`;
      ctx.fillRect(x, y, step, step);
      // Slightly domed slab: raised centre in height, worn smoother there.
      const g = htx.createRadialGradient(x + step / 2, y + step / 2, 8, x + step / 2, y + step / 2, step * 0.62);
      g.addColorStop(0, gray(178));
      g.addColorStop(1, gray(128));
      htx.fillStyle = g;
      htx.fillRect(x, y, step, step);
      const og = otx.createRadialGradient(x + step / 2, y + step / 2, 8, x + step / 2, y + step / 2, step * 0.6);
      og.addColorStop(0, ormColor(246, 162, 0, 0.75));
      og.addColorStop(1, ormColor(240, 205, 0, 0));
      otx.fillStyle = og;
      otx.fillRect(x, y, step, step);
      // Occasional stained / cracked slab.
      if (rand() > 0.72) blotch(p, ctx, x + rand() * step, y + rand() * step, 22 + rand() * 34, 'rgba(52,58,66,0.20)');
    }
  }

  speckle(p, 7000, 2.2, 'rgba(255,255,255,0.08)', 'rgba(15,23,42,0.09)', 26);
  // Chewing-gum spots + dark scuffs.
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = 'rgba(38,42,50,0.5)';
    ctx.beginPath();
    ctx.arc(rand() * 512, rand() * 512, 1.6 + rand() * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let k = 0; k < 4; k++) crack(p, 60 + rand() * 390, 40 + rand() * 320, 7, 18, 1.3);

  // Expansion joints: recessed, dirt-filled, occluded.
  for (let i = 0; i <= 512; i += step) {
    seamH(p, i % 512, 6, 104);
    seamV(p, i % 512, 6, 104);
  }
  // Dirt washed into the joints.
  for (let i = 0; i < 500; i++) {
    const onH = rand() > 0.5;
    const along = rand() * 512;
    const joint = Math.floor(rand() * 4) * step + (rand() - 0.5) * 9;
    ctx.fillStyle = 'rgba(70,62,50,0.30)';
    ctx.fillRect(onH ? along : joint, onH ? joint : along, 3, 3);
  }
  return p.surf;
}

function paintBrick(baseHex: string): Surface {
  // Mortar bed first: recessed, sandy, fully rough, occluded.
  const p = painter(512, 512, 404, '#7e7468', 66, 118, 246, 0);
  const { ctx, htx, otx, rand } = p;
  const base = new THREE.Color(baseHex);
  const rows = 12;
  const cols = 4;
  const rowH = 512 / rows;
  const colW = 512 / cols;
  const mortar = 5;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const bx = col * colW + offset + mortar / 2;
      const by = r * rowH + mortar / 2;
      const bw = colW - mortar;
      const bh = rowH - mortar;
      // Per-brick firing variation: shade + hue drift, occasional dark
      // over-fired or pale under-fired brick.
      const roll = rand();
      const shade = roll > 0.93 ? 0.62 : roll < 0.08 ? 1.22 : 0.84 + rand() * 0.3;
      const bc = base.clone().multiplyScalar(shade);
      bc.r = Math.min(1, bc.r * (0.94 + rand() * 0.12));
      bc.b = Math.min(1, bc.b * (0.9 + rand() * 0.16));
      ctx.fillStyle = `#${bc.getHexString()}`;
      ctx.fillRect(bx, by, bw, bh);
      // Bevel: lit top edge, shaded bottom edge; height domes the face.
      ctx.fillStyle = 'rgba(255,235,220,0.13)';
      ctx.fillRect(bx, by, bw, 3);
      ctx.fillStyle = 'rgba(20,8,4,0.22)';
      ctx.fillRect(bx, by + bh - 3, bw, 3);
      htx.fillStyle = gray(168);
      htx.fillRect(bx, by, bw, bh);
      htx.fillStyle = gray(196);
      htx.fillRect(bx + 4, by + 3, bw - 8, bh - 6);
      const rough = 208 + Math.floor(rand() * 34);
      otx.fillStyle = ormColor(244, rough, 0);
      otx.fillRect(bx, by, bw, bh);
      // AO gradient where the brick meets the mortar (top + bottom).
      const aoTop = otx.createLinearGradient(0, by, 0, by + 5);
      aoTop.addColorStop(0, ormColor(168, rough, 0, 0.75));
      aoTop.addColorStop(1, ormColor(168, rough, 0, 0));
      otx.fillStyle = aoTop;
      otx.fillRect(bx, by, bw, 5);
      const aoBot = otx.createLinearGradient(0, by + bh - 5, 0, by + bh);
      aoBot.addColorStop(0, ormColor(158, rough, 0, 0));
      aoBot.addColorStop(1, ormColor(158, rough, 0, 0.8));
      otx.fillStyle = aoBot;
      otx.fillRect(bx, by + bh - 5, bw, 5);
      // Spalls / chips on some bricks.
      if (rand() > 0.78) {
        const sx = bx + rand() * bw * 0.8;
        const sy = by + rand() * bh * 0.7;
        ctx.fillStyle = 'rgba(60,34,24,0.4)';
        ctx.beginPath(); ctx.ellipse(sx, sy, 5 + rand() * 9, 3 + rand() * 5, rand(), 0, Math.PI * 2); ctx.fill();
        htx.fillStyle = gray(96, 0.8);
        htx.beginPath(); htx.ellipse(sx, sy, 6 + rand() * 9, 4 + rand() * 5, 0, 0, Math.PI * 2); htx.fill();
      }
    }
  }

  // Kiln texture: pitting + sand grain over brick and mortar alike.
  speckle(p, 6500, 2.4, 'rgba(255,240,225,0.06)', 'rgba(24,12,6,0.09)', 34);
  // Mortar sand + hairline mortar cracks.
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(226,218,200,0.16)' : 'rgba(52,46,38,0.18)';
    ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }
  // Efflorescence + general soot/dust variation (no directional grime:
  // the texture repeats vertically up the wall).
  for (let i = 0; i < 9; i++) blotch(p, ctx, rand() * 512, rand() * 512, 20 + rand() * 52, 'rgba(238,234,224,0.10)');
  for (let i = 0; i < 9; i++) blotch(p, ctx, rand() * 512, rand() * 512, 24 + rand() * 60, 'rgba(30,22,18,0.13)');
  return p.surf;
}

function paintCorrugated(): Surface {
  // Light galvanised base: callers tint it via material colour.
  const p = painter(256, 256, 505, '#c3ccd6', 128, 240, 128, 232);
  const { ctx, htx, otx, rand } = p;

  // Galvanised spangle: crystalline blotches, slightly varied roughness.
  for (let i = 0; i < 130; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 6 + rand() * 18;
    blotch(p, ctx, x, y, r, rand() > 0.5 ? 'rgba(240,245,250,0.14)' : 'rgba(120,134,152,0.14)');
    blotch(p, otx, x, y, r, ormColor(240, 96 + rand() * 70, 232, 0.4));
  }

  // Corrugated ribs: colour shading + true sinusoidal relief + AO valleys.
  const rib = 32;
  for (let x = 0; x < 256; x += rib) {
    const grad = ctx.createLinearGradient(x, 0, x + rib, 0);
    grad.addColorStop(0, 'rgba(70,84,102,0.55)');
    grad.addColorStop(0.32, 'rgba(255,255,255,0.20)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(52,64,80,0.6)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, rib, 256);
    const hgrad = htx.createLinearGradient(x, 0, x + rib, 0);
    hgrad.addColorStop(0, gray(52));
    hgrad.addColorStop(0.5, gray(216));
    hgrad.addColorStop(1, gray(52));
    htx.fillStyle = hgrad;
    htx.fillRect(x, 0, rib, 256);
    const ograd = otx.createLinearGradient(x, 0, x + rib, 0);
    ograd.addColorStop(0, ormColor(184, 150, 232, 0.75));
    ograd.addColorStop(0.5, ormColor(246, 112, 232, 0.75));
    ograd.addColorStop(1, ormColor(184, 150, 232, 0.75));
    otx.fillStyle = ograd;
    otx.fillRect(x, 0, rib, 256);
  }

  // Screw rows on rib crests, each with a rust weep.
  for (const sy of [36, 128, 220]) {
    for (let x = rib / 2; x < 256; x += rib * 2) {
      ctx.fillStyle = '#5b6a7a';
      ctx.beginPath(); ctx.arc(x, sy, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.arc(x - 1, sy - 1, 1.2, 0, Math.PI * 2); ctx.fill();
      htx.fillStyle = gray(238);
      htx.beginPath(); htx.arc(x, sy, 3.2, 0, Math.PI * 2); htx.fill();
      const g = ctx.createLinearGradient(0, sy, 0, sy + 52);
      g.addColorStop(0, 'rgba(150,84,40,0.4)');
      g.addColorStop(1, 'rgba(150,84,40,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 2, sy + 2, 4, 52);
      const og = otx.createLinearGradient(0, sy, 0, sy + 52);
      og.addColorStop(0, ormColor(225, 242, 36, 0.75));
      og.addColorStop(1, ormColor(225, 242, 36, 0));
      otx.fillStyle = og;
      otx.fillRect(x - 2, sy + 2, 4, 52);
    }
  }

  // Rust bloom patches: orange-brown, rough, barely metallic.
  for (let i = 0; i < 22; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 5 + rand() * 20;
    blotch(p, ctx, x, y, r, 'rgba(146,80,42,0.34)');
    blotch(p, ctx, x, y, r * 0.55, 'rgba(102,52,26,0.36)');
    blotch(p, otx, x, y, r, ormColor(222, 246, 30, 0.8));
    blotch(p, htx, x, y, r, gray(96, 0.5));
  }
  // Bright scratches through to bare metal: smooth + fully metallic.
  for (let i = 0; i < 42; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const len = 5 + rand() * 20;
    const ang = (rand() - 0.5) * 0.9 + (rand() > 0.7 ? Math.PI / 2 : 0);
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;
    ctx.strokeStyle = 'rgba(238,244,250,0.34)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
    otx.strokeStyle = ormColor(246, 62, 255, 0.9);
    otx.beginPath(); otx.moveTo(x, y); otx.lineTo(x2, y2); otx.stroke();
    htx.strokeStyle = gray(84, 0.7);
    htx.beginPath(); htx.moveTo(x, y); htx.lineTo(x2, y2); htx.stroke();
  }
  speckle(p, 900, 1.8, 'rgba(255,255,255,0.06)', 'rgba(40,50,64,0.08)', 18);
  return p.surf;
}

function paintDiamondPlate(): Surface {
  const p = painter(256, 256, 515, '#3d4a5c', 104, 226, 150, 238);
  const { ctx, htx, otx, rand } = p;

  // Brushed / scuffed plate field.
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(210,222,236,0.06)' : 'rgba(16,22,32,0.10)';
    ctx.fillRect(rand() * 256, rand() * 256, 8 + rand() * 26, 1);
  }
  for (let i = 0; i < 14; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 8 + rand() * 26;
    blotch(p, ctx, x, y, r, 'rgba(138,76,40,0.26)'); // rust in the recesses
    blotch(p, otx, x, y, r, ormColor(214, 240, 44, 0.75));
  }

  // Raised tread bars: polished bright tops (smooth, metallic), AO skirt.
  const step = 32;
  const bar = (cx: number, cy: number, ang: number) => {
    for (const [c2, style, wdt] of [
      [otx, ormColor(128, 170, 238), 7] as const,
      [htx, gray(226), 5] as const,
      [ctx, '#7e92a9', 4.4] as const,
      [otx, ormColor(248, 74, 255), 3.4] as const,
    ]) {
      c2.save();
      c2.translate(cx, cy);
      c2.rotate(ang);
      c2.fillStyle = style;
      c2.beginPath();
      c2.ellipse(0, 0, 8.5, wdt / 2, 0, 0, Math.PI * 2);
      c2.fill();
      c2.restore();
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.fillStyle = 'rgba(240,246,252,0.42)';
    ctx.beginPath();
    ctx.ellipse(-1, -0.8, 6.4, 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      bar(x + 9, y + 9, Math.PI / 4);
      bar(x + 25, y + 25, -Math.PI / 4);
    }
  }
  seamH(p, 1, 3, 130);
  seamV(p, 1, 3, 130);
  return p.surf;
}

function paintHazard(): Surface {
  const p = painter(256, 256, 525, '#2e3745', 140, 240, 152, 0);
  const { ctx, htx, otx, rand } = p;
  ctx.fillStyle = '#d9a514';
  otx.fillStyle = ormColor(242, 138, 0);
  for (let i = -256; i < 512; i += 52) {
    const stripe = (c2: CanvasRenderingContext2D) => {
      c2.beginPath();
      c2.moveTo(i, 0);
      c2.lineTo(i + 26, 0);
      c2.lineTo(i + 26 - 256, 256);
      c2.lineTo(i - 256, 256);
      c2.closePath();
      c2.fill();
    };
    stripe(ctx);
    stripe(otx);
  }
  // Paint wear: chips down to dark steel (metallic, smoother) + rust specks.
  for (let i = 0; i < 420; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const s = 1 + rand() * 3.4;
    const rust = rand() > 0.72;
    ctx.fillStyle = rust ? 'rgba(140,78,40,0.8)' : 'rgba(52,60,72,0.85)';
    ctx.fillRect(x, y, s, s * 0.7);
    otx.fillStyle = rust ? ormColor(230, 242, 40) : ormColor(244, 88, 255);
    otx.fillRect(x, y, s, s * 0.7);
    htx.fillStyle = gray(104, 0.8);
    htx.fillRect(x, y, s, s * 0.7);
  }
  for (let i = 0; i < 60; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    ctx.strokeStyle = 'rgba(226,234,244,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rand() - 0.5) * 36, y + (rand() - 0.5) * 12); ctx.stroke();
  }
  // Dirt film + frame + corner bolts.
  for (let i = 0; i < 12; i++) blotch(p, ctx, rand() * 256, rand() * 256, 18 + rand() * 40, 'rgba(34,30,24,0.16)');
  ctx.strokeStyle = '#1c2531';
  ctx.lineWidth = 15;
  ctx.strokeRect(8, 8, 240, 240);
  htx.strokeStyle = gray(196);
  htx.lineWidth = 15;
  htx.strokeRect(8, 8, 240, 240);
  otx.strokeStyle = ormColor(238, 118, 120);
  otx.lineWidth = 15;
  otx.strokeRect(8, 8, 240, 240);
  for (const bx of [20, 236]) {
    for (const by of [20, 236]) {
      ctx.fillStyle = '#9fb0c2';
      ctx.beginPath(); ctx.arc(bx, by, 4.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(20,26,34,0.8)';
      ctx.fillRect(bx - 3, by - 0.8, 6, 1.6);
      htx.fillStyle = gray(242);
      htx.beginPath(); htx.arc(bx, by, 4.4, 0, Math.PI * 2); htx.fill();
      otx.fillStyle = ormColor(248, 70, 255);
      otx.beginPath(); otx.arc(bx, by, 4.4, 0, Math.PI * 2); otx.fill();
    }
  }
  return p.surf;
}

function paintWoodCrate(): Surface {
  const p = painter(256, 256, 606, '#8a6038', 150, 242, 226, 0);
  const { ctx, htx, otx, rand } = p;
  const plankH = 36;

  for (let y = 0; y < 256; y += plankH) {
    const tone = 0.86 + rand() * 0.28;
    const c = new THREE.Color('#96693c').multiplyScalar(tone);
    ctx.fillStyle = `#${c.getHexString()}`;
    ctx.fillRect(0, y, 256, plankH);
    // Wavy grain: long sine strokes, darker latewood + pale earlywood.
    for (let gLine = 0; gLine < 13; gLine++) {
      const gy = y + 3 + rand() * (plankH - 6);
      const amp = 0.8 + rand() * 2.2;
      const phase = rand() * Math.PI * 2;
      const dark = rand() > 0.32;
      ctx.strokeStyle = dark ? 'rgba(62,38,16,0.34)' : 'rgba(214,172,118,0.30)';
      ctx.lineWidth = dark ? 1.3 : 2;
      htx.strokeStyle = gray(dark ? 112 : 168, 0.65);
      htx.lineWidth = 1.4;
      for (const c2 of [ctx, htx]) {
        c2.beginPath();
        for (let x = 0; x <= 256; x += 16) {
          const yy = gy + Math.sin(phase + x * 0.045) * amp;
          if (x === 0) c2.moveTo(x, yy); else c2.lineTo(x, yy);
        }
        c2.stroke();
      }
    }
    // Knot with concentric rings on some planks.
    if (rand() > 0.55) {
      const kx = 24 + rand() * 208;
      const ky = y + plankH / 2 + (rand() - 0.5) * 10;
      for (let ring = 5; ring >= 1; ring--) {
        ctx.strokeStyle = `rgba(56,34,14,${0.24 + (5 - ring) * 0.1})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(kx, ky, ring * 3.1, ring * 1.9, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#3c2610';
      ctx.beginPath(); ctx.ellipse(kx, ky, 3, 2, 0, 0, Math.PI * 2); ctx.fill();
      htx.fillStyle = gray(96, 0.8);
      htx.beginPath(); htx.ellipse(kx, ky, 7, 4.4, 0, 0, Math.PI * 2); htx.fill();
    }
    // Plank gap: recessed + occluded.
    seamH(p, y + plankH - 1, 3, 122);
  }

  // Weathered grey patches + dust.
  for (let i = 0; i < 10; i++) blotch(p, ctx, rand() * 256, rand() * 256, 16 + rand() * 42, 'rgba(150,142,128,0.16)');
  speckle(p, 1200, 2, 'rgba(255,226,190,0.06)', 'rgba(40,24,10,0.10)', 22);

  // Frame + diagonal brace, raised, with nail heads.
  const frame = (draw: (c2: CanvasRenderingContext2D) => void) => {
    ctx.strokeStyle = '#6e4a26';
    ctx.lineWidth = 19;
    draw(ctx);
    htx.strokeStyle = gray(206);
    htx.lineWidth = 19;
    draw(htx);
    otx.strokeStyle = ormColor(240, 204, 0, 0.85);
    otx.lineWidth = 19;
    draw(otx);
  };
  frame((c2) => c2.strokeRect(10, 10, 236, 236));
  frame((c2) => {
    c2.beginPath();
    c2.moveTo(16, 240);
    c2.lineTo(240, 16);
    c2.stroke();
  });
  // Grain along the frame (simple darker streaks) + nails.
  for (let i = 0; i < 130; i++) {
    ctx.fillStyle = 'rgba(46,28,12,0.20)';
    const edge = rand() > 0.5;
    ctx.fillRect(edge ? rand() * 256 : (rand() > 0.5 ? 3 : 246), edge ? (rand() > 0.5 ? 3 : 246) : rand() * 256, 10 + rand() * 22, 1.2);
  }
  for (const [nx, ny] of [[14, 14], [242, 14], [14, 242], [242, 242], [128, 12], [128, 244], [12, 128], [244, 128]] as const) {
    ctx.fillStyle = '#4b4238';
    ctx.beginPath(); ctx.arc(nx, ny, 2.6, 0, Math.PI * 2); ctx.fill();
    htx.fillStyle = gray(238);
    htx.beginPath(); htx.arc(nx, ny, 2.6, 0, Math.PI * 2); htx.fill();
    otx.fillStyle = ormColor(246, 96, 255);
    otx.beginPath(); otx.arc(nx, ny, 2.6, 0, Math.PI * 2); otx.fill();
  }
  return p.surf;
}

function paintHouseTile(): Surface {
  const p = painter(256, 256, 707, '#574c40', 92, 128, 244, 0);
  const { ctx, htx, otx, rand } = p;
  const step = 64;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      const checker = ((x + y) / step) % 2 === 0;
      const tone = (checker ? 1.06 : 0.9) * (0.94 + rand() * 0.12);
      const c = new THREE.Color('#7a6a58').multiplyScalar(tone);
      ctx.fillStyle = `#${c.getHexString()}`;
      ctx.fillRect(x + 3, y + 3, step - 6, step - 6);
      // Stone mottle inside the tile.
      for (let i = 0; i < 7; i++) {
        blotch(p, ctx, x + rand() * step, y + rand() * step, 6 + rand() * 16,
          rand() > 0.5 ? 'rgba(255,244,224,0.08)' : 'rgba(28,22,16,0.10)');
      }
      // Bevel + polished centre (low roughness = soft sheen indoors).
      ctx.fillStyle = 'rgba(255,250,238,0.14)';
      ctx.fillRect(x + 3, y + 3, step - 6, 2.4);
      ctx.fillStyle = 'rgba(16,12,8,0.26)';
      ctx.fillRect(x + 3, y + step - 5.4, step - 6, 2.4);
      htx.fillStyle = gray(176);
      htx.fillRect(x + 3, y + 3, step - 6, step - 6);
      htx.fillStyle = gray(196);
      htx.fillRect(x + 8, y + 8, step - 16, step - 16);
      const og = otx.createRadialGradient(x + step / 2, y + step / 2, 6, x + step / 2, y + step / 2, step * 0.58);
      og.addColorStop(0, ormColor(248, 104, 0, 0.9));
      og.addColorStop(1, ormColor(240, 168, 0, 0.9));
      otx.fillStyle = og;
      otx.fillRect(x + 3, y + 3, step - 6, step - 6);
    }
  }
  speckle(p, 1600, 2, 'rgba(255,248,232,0.06)', 'rgba(20,16,10,0.08)', 18);
  for (let i = 0; i <= 256; i += step) {
    seamH(p, i % 256, 5, 114);
    seamV(p, i % 256, 5, 114);
  }
  return p.surf;
}

function paintFoliage(): Surface {
  const p = painter(256, 256, 808, '#2c5230', 110, 228, 242, 0);
  const { ctx, htx, otx, rand } = p;
  // Leaf clusters: overlapping ellipses from deep shade to sunlit tips,
  // each with matching relief + occlusion in the gaps.
  const greens = ['#1e3d24', '#2a552f', '#386b3b', '#4a8547', '#639a52', '#7fb069'];
  for (let i = 0; i < 900; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 5 + rand() * 13;
    const depth = rand();
    const col = greens[Math.min(greens.length - 1, Math.floor(depth * greens.length))];
    wrapped(p, x, y, r, (wx, wy) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(wx, wy, r, r * (0.55 + rand() * 0.4), rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      htx.fillStyle = gray(84 + depth * 140, 0.85);
      htx.beginPath();
      htx.ellipse(wx, wy, r, r * 0.7, 0, 0, Math.PI * 2);
      htx.fill();
      otx.fillStyle = ormColor(152 + depth * 100, 244, 0, 0.55);
      otx.beginPath();
      otx.ellipse(wx, wy, r, r * 0.7, 0, 0, Math.PI * 2);
      otx.fill();
    });
  }
  // Sunlit speckle on top.
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = rand() > 0.4 ? 'rgba(190,230,150,0.20)' : 'rgba(16,36,20,0.25)';
    ctx.fillRect(rand() * 256, rand() * 256, 2.4, 2.4);
  }
  return p.surf;
}

function paintBark(): Surface {
  const p = painter(256, 256, 818, '#4e3826', 128, 238, 248, 0);
  const { ctx, htx, otx, rand } = p;
  // Vertical ridges (wrapped horizontally so trunks tile around).
  for (let i = 0; i < 46; i++) {
    const x = rand() * 256;
    const wdt = 5 + rand() * 13;
    const tone = 0.75 + rand() * 0.55;
    const c = new THREE.Color('#6b4c30').multiplyScalar(tone);
    wrapped(p, x, 128, wdt, (wx) => {
      ctx.fillStyle = `#${c.getHexString()}`;
      ctx.fillRect(wx - wdt / 2, 0, wdt, 256);
      htx.fillStyle = gray(150 + rand() * 70, 0.9);
      htx.fillRect(wx - wdt / 2, 0, wdt, 256);
    });
  }
  // Deep fissures: dark, recessed, occluded, wandering vertically.
  for (let i = 0; i < 38; i++) {
    let x = rand() * 256;
    const wdt = 1.6 + rand() * 3.4;
    for (let y = 0; y < 256; y += 14) {
      x += (rand() - 0.5) * 5;
      wrapped(p, x, y, 6, (wx, wy) => {
        ctx.fillStyle = 'rgba(24,14,8,0.75)';
        ctx.fillRect(wx - wdt / 2, wy, wdt, 15);
        htx.fillStyle = gray(36, 0.92);
        htx.fillRect(wx - wdt / 2, wy, wdt, 15);
        otx.fillStyle = ormColor(124, 250, 0, 0.9);
        otx.fillRect(wx - wdt / 2 - 1, wy, wdt + 2, 15);
      });
    }
  }
  speckle(p, 1800, 2.2, 'rgba(226,196,158,0.08)', 'rgba(20,12,6,0.12)', 36);
  // Moss in the shaded fissures.
  for (let i = 0; i < 16; i++) {
    blotch(p, ctx, rand() * 256, rand() * 256, 8 + rand() * 22, 'rgba(74,110,58,0.28)');
  }
  return p.surf;
}

/** Shared micro-relief normal for rubber / glass (no colour map). */
function microNormalTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const rand = seededRand(828);
  ctx.fillStyle = gray(128);
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = gray(84 + rand() * 92, 0.7);
    ctx.fillRect(rand() * 128, rand() * 128, 2, 2);
  }
  // A few soft undulations so reflections break up instead of mirroring.
  const p = { w: 128, h: 128 } as Painter;
  for (let i = 0; i < 26; i++) {
    blotch(p, ctx, rand() * 128, rand() * 128, 10 + rand() * 26, gray(rand() > 0.5 ? 168 : 92, 0.35));
  }
  const tex = new THREE.CanvasTexture(heightToNormalCanvas(c, 128, 0.85));
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAniso;
  return tex;
}

// ---------------------------------------------------------------------------
// Sky, signs, contact shadow
// ---------------------------------------------------------------------------

function paintSkyClouds(
  ctx: CanvasRenderingContext2D,
  rand: () => number,
  count: number,
  yMin: number,
  yMax: number,
  tint: string,
  alpha: number,
): void {
  for (let i = 0; i < count; i++) {
    const x = rand() * 1024;
    const y = yMin + rand() * (yMax - yMin);
    const w = 90 + rand() * 300;
    const h = 7 + rand() * 20;
    // Drawn at x and x±1024 so the dome seam stays invisible.
    for (const wx of [x - 1024, x, x + 1024]) {
      const g = ctx.createRadialGradient(wx, y, 0, wx, y, w / 2);
      g.addColorStop(0, tint.replace('A', String(alpha * (0.5 + rand() * 0.5))));
      g.addColorStop(1, tint.replace('A', '0'));
      ctx.save();
      ctx.translate(wx, y);
      ctx.scale(1, h / w);
      ctx.translate(-wx, -y);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(wx, y, w / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

function makeDuskSkyTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 512);
  const rand = seededRand(909);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#101d3d');
  grad.addColorStop(0.26, '#24356a');
  grad.addColorStop(0.44, '#5d4470');
  grad.addColorStop(0.60, '#c05f3e');
  grad.addColorStop(0.72, '#f59a3c');
  grad.addColorStop(0.80, '#fbbf24');
  grad.addColorStop(0.88, '#6b4250');
  grad.addColorStop(1.0, '#232231');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // High cirrus catching the last light + darker low cloud bellies.
  paintSkyClouds(ctx, rand, 26, 40, 210, 'rgba(214,196,232,A)', 0.16);
  paintSkyClouds(ctx, rand, 22, 230, 360, 'rgba(255,176,102,A)', 0.20);
  paintSkyClouds(ctx, rand, 14, 300, 400, 'rgba(66,44,74,A)', 0.22);

  // Sun glow + small hot disc just above the horizon.
  const sunGlow = ctx.createRadialGradient(512, 384, 8, 512, 384, 190);
  sunGlow.addColorStop(0, 'rgba(255,240,190,0.95)');
  sunGlow.addColorStop(0.18, 'rgba(255,190,90,0.55)');
  sunGlow.addColorStop(0.5, 'rgba(249,130,60,0.22)');
  sunGlow.addColorStop(1, 'rgba(245,130,52,0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(220, 170, 584, 342);
  ctx.fillStyle = 'rgba(255,246,214,0.95)';
  ctx.beginPath();
  ctx.arc(512, 384, 17, 0, Math.PI * 2);
  ctx.fill();

  // Horizon haze band softens the ground/sky join.
  const haze = ctx.createLinearGradient(0, 396, 0, 452);
  haze.addColorStop(0, 'rgba(251,191,116,0)');
  haze.addColorStop(0.55, 'rgba(251,191,116,0.20)');
  haze.addColorStop(1, 'rgba(60,44,58,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 396, 1024, 56);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeNightSkyTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 512);
  const rand = seededRand(919);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#03081a');
  grad.addColorStop(0.4, '#0a1734');
  grad.addColorStop(0.7, '#13294e');
  grad.addColorStop(0.85, '#1d3358');
  grad.addColorStop(1.0, '#0c1424');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Faint milky-way band + thin night clouds.
  paintSkyClouds(ctx, rand, 18, 30, 220, 'rgba(165,195,235,A)', 0.07);
  paintSkyClouds(ctx, rand, 12, 240, 380, 'rgba(30,48,84,A)', 0.20);

  // Stars: varied brightness/size, a few with a cross sparkle, wrapped.
  for (let i = 0; i < 420; i++) {
    const sx = rand() * 1024;
    const sy = Math.pow(rand(), 1.35) * 400;
    const a = 0.25 + rand() * 0.75;
    const warm = rand() > 0.8;
    ctx.fillStyle = warm ? `rgba(255,232,196,${a})` : `rgba(226,238,255,${a})`;
    const s = rand() > 0.92 ? 2.2 : 1.2;
    for (const wx of [sx - 1024, sx, sx + 1024]) ctx.fillRect(wx, sy, s, s);
    if (rand() > 0.965) {
      ctx.fillStyle = `rgba(210,230,255,${a * 0.4})`;
      ctx.fillRect(sx - 4, sy + 0.4, 10, 1);
      ctx.fillRect(sx + 0.4, sy - 4, 1, 10);
    }
  }

  // Moon: glow, disc, maria shading, terminator shadow.
  const moonGlow = ctx.createRadialGradient(760, 142, 6, 760, 142, 96);
  moonGlow.addColorStop(0, 'rgba(240,249,255,0.85)');
  moonGlow.addColorStop(0.25, 'rgba(147,197,253,0.34)');
  moonGlow.addColorStop(1, 'rgba(56,189,248,0)');
  ctx.fillStyle = moonGlow;
  ctx.fillRect(640, 22, 240, 240);
  ctx.fillStyle = '#e8f1fb';
  ctx.beginPath();
  ctx.arc(760, 142, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(148,170,198,0.5)';
  for (const [mx, my, mr] of [[752, 134, 6], [768, 150, 5], [758, 154, 3.6], [770, 132, 3]] as const) {
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }
  const term = ctx.createRadialGradient(776, 142, 8, 760, 142, 24);
  term.addColorStop(0, 'rgba(10,20,40,0)');
  term.addColorStop(1, 'rgba(10,20,40,0.34)');
  ctx.fillStyle = term;
  ctx.beginPath();
  ctx.arc(760, 142, 21, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Contact-shadow disc: dense core (ambient occlusion right under the feet)
 * with a long soft penumbra, instead of one linear radial fade. Callers
 * multiply by material opacity (~0.45), so the core lands near 0.4 alpha.
 */
function makeShadowDiscTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 126);
  g.addColorStop(0.0, 'rgba(6,8,14,0.90)');
  g.addColorStop(0.28, 'rgba(6,8,14,0.84)');
  g.addColorStop(0.48, 'rgba(6,8,14,0.60)');
  g.addColorStop(0.66, 'rgba(6,8,14,0.34)');
  g.addColorStop(0.82, 'rgba(6,8,14,0.15)');
  g.addColorStop(0.94, 'rgba(6,8,14,0.04)');
  g.addColorStop(1.0, 'rgba(6,8,14,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  // Slightly darker, tighter core offset toward the feet.
  const core = ctx.createRadialGradient(128, 134, 2, 128, 134, 62);
  core.addColorStop(0, 'rgba(4,6,10,0.34)');
  core.addColorStop(1, 'rgba(4,6,10,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * One shared CS:GO-style callout plate: near-black board, accent frame and
 * top bar, heavy white lettering auto-fitted to the plate, small sub-line.
 * Drawn once per label in the material bank and reused by every map.
 */
function makeSignTexture(label: string, sub: string, accent: string, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160);
  const rand = seededRand(label.length * 131 + sub.length);
  // Brushed dark metal plate with a top-light gradient.
  const grad = ctx.createLinearGradient(0, 0, 0, 160);
  grad.addColorStop(0, '#16213a');
  grad.addColorStop(0.5, '#0b1220');
  grad.addColorStop(1, '#070d18');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 160);
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.10)';
    ctx.fillRect(rand() * 512, rand() * 160, 14 + rand() * 40, 1);
  }
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 16);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 7;
  ctx.strokeRect(7, 7, 498, 146);
  // Corner screws.
  for (const [sx, sy] of [[24, 32], [488, 32], [24, 136], [488, 136]] as const) {
    ctx.fillStyle = '#8fa2b8';
    ctx.beginPath(); ctx.arc(sx, sy, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(10,16,26,0.85)';
    ctx.fillRect(sx - 3.2, sy - 0.9, 6.4, 1.8);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  let fontPx = 88;
  ctx.font = `900 ${fontPx}px Arial, Helvetica, sans-serif`;
  while (ctx.measureText(label).width > 452 && fontPx > 34) {
    fontPx -= 6;
    ctx.font = `900 ${fontPx}px Arial, Helvetica, sans-serif`;
  }
  // Soft drop shadow keeps lettering legible against the plate at range.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(label, 258, 81);
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(label, 256, 78);

  ctx.font = '700 30px Arial, Helvetica, sans-serif';
  ctx.fillStyle = accent;
  ctx.fillText(sub, 256, 132);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Generic enamel place plate (street / warehouse / sector), own wording:
 * coloured board, white keyline, heavy lettering + small sub-line.
 */
function makePlacePlateTexture(
  label: string,
  sub: string,
  bg: string,
  accent: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 144);
  const rand = seededRand(label.length * 977 + sub.length * 31);
  const grad = ctx.createLinearGradient(0, 0, 0, 144);
  grad.addColorStop(0, bg);
  grad.addColorStop(1, '#0a101d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 144);
  // Enamel wear: faint scratches + a couple of chips at the corners.
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(rand() * 512, rand() * 144, 8 + rand() * 30, 1);
  }
  ctx.strokeStyle = '#e8eef6';
  ctx.lineWidth = 5;
  ctx.strokeRect(9, 9, 494, 126);
  ctx.fillStyle = accent;
  ctx.fillRect(9, 118, 494, 7);
  for (const [sx, sy] of [[26, 26], [486, 26]] as const) {
    ctx.fillStyle = '#aebdd0';
    ctx.beginPath(); ctx.arc(sx, sy, 4.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let fontPx = 62;
  ctx.font = `900 ${fontPx}px Arial, Helvetica, sans-serif`;
  while (ctx.measureText(label).width > 440 && fontPx > 30) {
    fontPx -= 5;
    ctx.font = `900 ${fontPx}px Arial, Helvetica, sans-serif`;
  }
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText(label, 258, 60);
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(label, 256, 57);
  ctx.font = '700 26px Arial, Helvetica, sans-serif';
  ctx.fillStyle = accent;
  ctx.fillText(sub, 256, 101);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/** Small square door-number plate, own generic numbering. */
function makeDoorNumberTexture(num: string, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(160, 160);
  const grad = ctx.createLinearGradient(0, 0, 0, 160);
  grad.addColorStop(0, '#1d4e89');
  grad.addColorStop(1, '#102c4e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 160, 160);
  ctx.strokeStyle = '#e8eef6';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 144, 144);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 84px Arial, Helvetica, sans-serif';
  ctx.fillText(num, 80, 74);
  ctx.font = '700 22px Arial, Helvetica, sans-serif';
  ctx.fillStyle = '#93c5fd';
  ctx.fillText('RUA', 80, 130);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Abstract spray graffiti, own shapes only (no letters/tags copied):
 * translucent colour clouds, arcs, slashes and drips on transparency,
 * so it sits on brick/concrete like paint. Render with transparent:true.
 */
function makeGraffitiTexture(
  maxAniso: number,
  seed = 4242,
  colours = ['rgba(45,212,191,', 'rgba(251,146,60,', 'rgba(232,121,249,', 'rgba(56,189,248,'],
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  const rand = seededRand(seed);
  // Soft spray clouds (many faint dots = overspray grain).
  for (let blob = 0; blob < 7; blob++) {
    const bx = 60 + rand() * 392;
    const by = 60 + rand() * 120;
    const br = 34 + rand() * 62;
    const col = colours[blob % colours.length];
    for (let i = 0; i < 260; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = Math.pow(rand(), 0.6) * br;
      ctx.fillStyle = `${col}${0.05 + rand() * 0.16})`;
      ctx.beginPath();
      ctx.arc(bx + Math.cos(ang) * dist, by + Math.sin(ang) * dist * 0.62, 2 + rand() * 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Bold arcs + slashes over the clouds.
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.strokeStyle = `${colours[i % colours.length]}0.75)`;
    ctx.lineWidth = 7 + rand() * 9;
    ctx.beginPath();
    if (i % 2 === 0) {
      ctx.arc(90 + rand() * 330, 70 + rand() * 110, 26 + rand() * 54, rand() * 3, rand() * 3 + 2.4);
    } else {
      const x = 50 + rand() * 380;
      const y = 60 + rand() * 120;
      ctx.moveTo(x, y);
      ctx.lineTo(x + 50 + rand() * 90, y - 24 + rand() * 48);
    }
    ctx.stroke();
  }
  // Paint drips running down from the piece.
  for (let i = 0; i < 14; i++) {
    const x = 50 + rand() * 412;
    const y = 120 + rand() * 60;
    const len = 22 + rand() * 62;
    ctx.strokeStyle = `${colours[i % colours.length]}0.5)`;
    ctx.lineWidth = 2.4 + rand() * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + len);
    ctx.stroke();
    ctx.fillStyle = `${colours[i % colours.length]}0.55)`;
    ctx.beginPath();
    ctx.arc(x, y + len, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * One weathered painted mural per map (own abstract shapes, no brands):
 * bairro = sun over rooftops, industrial = gear + hazard band, labirinto =
 * moon over maze lines, porto = waves + boat + lighthouse stripes, vila =
 * cracked house + bare tree. Opaque wash so it reads as paint on the wall;
 * scratches/chips keep it from looking like a clean billboard.
 */
function makeMuralTexture(
  kind: 'bairro' | 'industrial' | 'labirinto' | 'porto' | 'vila',
  maxAniso: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  const rand = seededRand(kind.length * 733 + 17);
  const bg: Record<typeof kind, [string, string]> = {
    bairro: ['#7c4a2d', '#4a2c1c'],
    industrial: ['#334155', '#1c2735'],
    labirinto: ['#12233d', '#081426'],
    porto: ['#155e63', '#0b3438'],
    vila: ['#4c4a3e', '#2c2b24'],
  };
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, bg[kind][0]);
  grad.addColorStop(1, bg[kind][1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);
  ctx.lineCap = 'round';

  if (kind === 'bairro') {
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath(); ctx.arc(150, 92, 46, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(251,191,36,0.8)';
    ctx.lineWidth = 7;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(150 + Math.cos(a) * 58, 92 + Math.sin(a) * 58);
      ctx.lineTo(150 + Math.cos(a) * 78, 92 + Math.sin(a) * 78);
      ctx.stroke();
    }
    const roofs = ['#b91c1c', '#0f766e', '#b45309', '#1d4e89', '#7c2d12'];
    roofs.forEach((col, i) => {
      const x = 30 + i * 96;
      const h = 62 + (i % 3) * 22;
      ctx.fillStyle = '#e7d8c3';
      ctx.fillRect(x, 256 - h, 78, h);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(x - 6, 256 - h); ctx.lineTo(x + 39, 256 - h - 34); ctx.lineTo(x + 84, 256 - h);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(x + 28, 256 - h + 22, 20, 24);
    });
  } else if (kind === 'industrial') {
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 26;
    ctx.beginPath(); ctx.arc(170, 128, 74, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 20;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(170 + Math.cos(a) * 84, 128 + Math.sin(a) * 84);
      ctx.lineTo(170 + Math.cos(a) * 112, 128 + Math.sin(a) * 112);
      ctx.stroke();
    }
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.arc(170, 128, 26, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#f59e0b' : '#111827';
      ctx.save();
      ctx.translate(330 + i * 30, 196);
      ctx.rotate(-0.6);
      ctx.fillRect(-11, -46, 22, 92);
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(226,232,240,0.9)';
    ctx.font = '900 54px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('H-2', 330, 92);
  } else if (kind === 'labirinto') {
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath(); ctx.arc(392, 78, 44, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = bg.labirinto[0];
    ctx.beginPath(); ctx.arc(416, 64, 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(224,242,254,0.85)';
    for (let i = 0; i < 42; i++) ctx.fillRect(rand() * 500, rand() * 150, 3, 3);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 9;
    const maze: Array<[number, number, number, number]> = [
      [40, 226, 300, 226], [40, 226, 40, 130], [40, 130, 210, 130],
      [210, 130, 210, 190], [110, 190, 300, 190], [300, 190, 300, 110],
      [300, 110, 440, 110], [440, 110, 440, 226], [360, 226, 470, 226],
    ];
    for (const [x1, y1, x2, y2] of maze) {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath(); ctx.arc(40, 226, 10, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'porto') {
    // Lighthouse stripes at right, boat + waves across the bottom.
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#e7e5e4' : '#b91c1c';
      ctx.fillRect(428 - i * 2, 52 + i * 34, 44 + i * 4, 34);
    }
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(436, 30, 28, 24);
    ctx.fillStyle = 'rgba(253,230,138,0.35)';
    ctx.beginPath();
    ctx.moveTo(436, 42); ctx.lineTo(210, 96); ctx.lineTo(436, 70);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7c2d12';
    ctx.beginPath();
    ctx.moveTo(90, 176); ctx.lineTo(300, 176); ctx.lineTo(262, 212); ctx.lineTo(128, 212);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(196, 168); ctx.lineTo(196, 84); ctx.lineTo(262, 168);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 8;
    for (const wy of [222, 240]) {
      ctx.beginPath();
      for (let x = 16; x <= 496; x += 16) {
        const y = wy + Math.sin(x / 34) * 6;
        if (x === 16) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else {
    // Vila: cracked house, bare tree, crows.
    ctx.fillStyle = '#a89f8d';
    ctx.fillRect(120, 118, 170, 112);
    ctx.fillStyle = '#57534e';
    ctx.beginPath();
    ctx.moveTo(104, 122); ctx.lineTo(205, 58); ctx.lineTo(250, 96); ctx.lineTo(306, 122);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(182, 166, 44, 64);
    ctx.fillRect(138, 140, 32, 32);
    ctx.strokeStyle = 'rgba(28,25,23,0.85)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(250, 118); ctx.lineTo(232, 156); ctx.lineTo(254, 188); ctx.lineTo(238, 228);
    ctx.stroke();
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(392, 232); ctx.lineTo(400, 128); ctx.stroke();
    ctx.lineWidth = 6;
    for (const [x2, y2] of [[348, 84], [404, 66], [452, 92], [362, 116], [444, 128]] as const) {
      ctx.beginPath(); ctx.moveTo(400, 128); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 5;
    for (const [cx, cy] of [[88, 62], [150, 42], [330, 52]] as const) {
      ctx.beginPath();
      ctx.moveTo(cx - 16, cy); ctx.quadraticCurveTo(cx - 5, cy - 11, cx, cy);
      ctx.quadraticCurveTo(cx + 5, cy - 11, cx + 16, cy);
      ctx.stroke();
    }
  }

  // Weathering: scratches, chips, drip stains over every mural.
  for (let i = 0; i < 130; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.13)';
    ctx.fillRect(rand() * 512, rand() * 256, 6 + rand() * 34, 1.4);
  }
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(rand() * 512, 0, 3 + rand() * 5, 40 + rand() * 120);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

// ---------------------------------------------------------------------------
// Real CC0 texture upgrade (procedural canvas = instant fallback)
// ---------------------------------------------------------------------------

/**
 * Swap a texture's image in place once the real file loads. Mutating the
 * existing texture (instead of replacing it on the material) means every
 * material that captured it at build time — perimeter walls, containers,
 * drums, tunnel props — picks the photo texture up too, with its own
 * repeat/wrap/anisotropy untouched. Load failure keeps the procedural art.
 */
function upgradeTextureImage(tex: THREE.Texture, url: string): void {
  const img = new Image();
  img.onload = () => {
    tex.image = img;
    tex.needsUpdate = true;
  };
  img.src = url;
}

function upgradePbrSet(
  set: PbrSet,
  colorUrl: string,
  normalUrl: string,
  ormUrl: string,
  extraColorTex?: THREE.Texture,
): void {
  upgradeTextureImage(set.map, colorUrl);
  if (extraColorTex) upgradeTextureImage(extraColorTex, colorUrl);
  upgradeTextureImage(set.normalMap, normalUrl);
  upgradeTextureImage(set.ormMap, ormUrl);
}

// Brick houses get per-colour cached materials outside the bank, so the
// real Bricks097 maps are loaded once module-wide and applied to the bank
// set, the shared relief and every house material (present or future).
let realBrickImages: { color: HTMLImageElement; normal: HTMLImageElement; orm: HTMLImageElement } | null = null;
let brickLoadStarted = false;
const brickBankSets: PbrSet[] = [];
const brickHouseTargets: Array<{ mat: THREE.MeshStandardMaterial; map: THREE.CanvasTexture; colorHex: number }> = [];

function applyRealBrickToHouse(target: (typeof brickHouseTargets)[number]): void {
  if (!realBrickImages) return;
  (target.map as unknown as THREE.Texture).image = realBrickImages.color;
  target.map.needsUpdate = true;
  // Photo brick is already red-brown: keep only a whisper of the house
  // tint so the four buildings still read as different addresses.
  target.mat.color.copy(new THREE.Color(0xffffff).lerp(new THREE.Color(target.colorHex), 0.32));
  target.mat.needsUpdate = true;
}

function ensureRealBrickLoaded(): void {
  if (brickLoadStarted) return;
  brickLoadStarted = true;
  const load = (url: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  Promise.all([load(bricksColorUrl), load(bricksNormalUrl), load(bricksOrmUrl)])
    .then(([color, normal, orm]) => {
      realBrickImages = { color, normal, orm };
      for (const set of brickBankSets) {
        (set.map as unknown as THREE.Texture).image = color;
        set.map.needsUpdate = true;
        (set.normalMap as unknown as THREE.Texture).image = normal;
        set.normalMap.needsUpdate = true;
        (set.ormMap as unknown as THREE.Texture).image = orm;
        set.ormMap.needsUpdate = true;
      }
      if (brickRelief) {
        (brickRelief.normalMap as unknown as THREE.Texture).image = normal;
        brickRelief.normalMap.needsUpdate = true;
        (brickRelief.ormMap as unknown as THREE.Texture).image = orm;
        brickRelief.ormMap.needsUpdate = true;
      }
      brickHouseTargets.forEach(applyRealBrickToHouse);
    })
    .catch(() => {
      // Fallback: procedural brick stays; allow a later retry.
      brickLoadStarted = false;
    });
}

// ---------------------------------------------------------------------------
// Bank assembly
// ---------------------------------------------------------------------------

export function createMaterialBank(renderer: THREE.WebGLRenderer, isSoftwareGl: boolean): MaterialBank {
  const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
  // Software GL: normal/ORM at quarter colour resolution (still real PBR,
  // just softer) — the automatic quality path stays light.
  const detail = isSoftwareGl ? 0.5 : 1;
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };
  const trackSet = (s: PbrSet): PbrSet => {
    textures.push(s.map, s.normalMap, s.ormMap);
    return s;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Asphalt: bridge deck gets its own albedo variation/repeat but shares
  // the (random aggregate) normal+ORM — misalignment is invisible there.
  const asphaltSet = trackSet(pbrSet(paintAsphalt(101), maxAniso, 14, 18, detail,
    { normalSize: 256, ormSize: 128, strength: 0.75 }));
  const bridgeMap = trackTex(makeTexture(paintAsphalt(102).color, maxAniso, 6, 2, true, true));

  const concreteSet = trackSet(pbrSet(paintConcrete('#c3cedd', 211), maxAniso, 6, 3, detail,
    { normalSize: 256, ormSize: 256, strength: 0.85 }));
  // Tunnel walls wear real station tiles (Tiles141): repeat ratio makes
  // the square grid read as rectangular bond along the long walls.
  const tunnelSet = trackSet(pbrSet(paintConcrete('#a9b8ca', 222), maxAniso, 10, 2, detail,
    { normalSize: 128, ormSize: 128, strength: 0.9 }));
  const sidewalkSet = trackSet(pbrSet(paintSidewalk(), maxAniso, 2, 24, detail,
    { normalSize: 256, ormSize: 256, strength: 0.95 }));
  const brickSet = trackSet(pbrSet(paintBrick('#b86848'), maxAniso, 2.2, 1.5, detail,
    { normalSize: 256, ormSize: 256, strength: 1.0 }));
  const corrugatedSet = trackSet(pbrSet(paintCorrugated(), maxAniso, 3, 2, detail,
    { normalSize: 256, ormSize: 128, strength: 1.5 }));
  const diamondSet = trackSet(pbrSet(paintDiamondPlate(), maxAniso, 12, 16, detail,
    { normalSize: 256, ormSize: 128, strength: 1.25 }));
  const woodSet = trackSet(pbrSet(paintWoodCrate(), maxAniso, 1, 1, detail,
    { normalSize: 256, ormSize: 128, strength: 0.95, wrap: false }));
  const woodPlankSet = trackSet(pbrSet(paintWoodCrate(), maxAniso, 1, 1, detail,
    { normalSize: 128, ormSize: 128, strength: 0.8 }));
  const hazardSet = trackSet(pbrSet(paintHazard(), maxAniso, 1, 1, detail,
    { normalSize: 128, ormSize: 128, strength: 0.85, wrap: false }));
  const houseSet = trackSet(pbrSet(paintHouseTile(), maxAniso, 4, 4, detail,
    { normalSize: 128, ormSize: 128, strength: 1.05 }));
  const foliageSet = trackSet(pbrSet(paintFoliage(), maxAniso, 2, 2, detail,
    { normalSize: 128, ormSize: 128, strength: 1.25 }));
  const barkSet = trackSet(pbrSet(paintBark(), maxAniso, 2, 1, detail,
    { normalSize: 128, ormSize: 128, strength: 1.35 }));
  const microNormal = trackTex(microNormalTexture(maxAniso));

  // Upgrade the big surfaces to real CC0 photo textures (ambientCG):
  // asphalt avenue/bridge, concrete walls/barriers, brick kiosk+houses,
  // corrugated industrial cladding/containers, tiled tunnel, wood planks.
  // Sidewalk/house tile/diamond plate/hazard/foliage/bark stay procedural
  // (their painted joints/frame/checker would be lost in a photo swap).
  upgradePbrSet(asphaltSet, asphaltColorUrl, asphaltNormalUrl, asphaltOrmUrl, bridgeMap);
  upgradePbrSet(concreteSet, concreteColorUrl, concreteNormalUrl, concreteOrmUrl);
  upgradePbrSet(corrugatedSet, corrugatedColorUrl, corrugatedNormalUrl, corrugatedOrmUrl);
  upgradePbrSet(tunnelSet, tilesColorUrl, tilesNormalUrl, tilesOrmUrl);
  upgradePbrSet(woodPlankSet, woodColorUrl, woodNormalUrl, woodOrmUrl);
  brickBankSets.push(brickSet);
  ensureRealBrickLoaded();

  const asphalt = trackMat(pbrMaterial(asphaltSet, { envMapIntensity: 0.28, normalScale: 0.8 }));
  const bridgeDeck = trackMat(pbrMaterial(
    { map: bridgeMap, normalMap: asphaltSet.normalMap, ormMap: asphaltSet.ormMap },
    { envMapIntensity: 0.28, normalScale: 0.8 },
  ));
  const sidewalk = trackMat(pbrMaterial(sidewalkSet, { envMapIntensity: 0.32, normalScale: 0.85 }));
  const houseFloor = trackMat(pbrMaterial(houseSet, { envMapIntensity: 0.55, normalScale: 0.7 }));
  const concrete = trackMat(pbrMaterial(concreteSet,
    { color: 0xdde5ee, envMapIntensity: 0.35, normalScale: 0.8 }));
  const tunnelWall = trackMat(pbrMaterial(tunnelSet,
    { color: 0xb9c9da, envMapIntensity: 0.42, normalScale: 0.85 }));
  const diamondPlate = trackMat(pbrMaterial(diamondSet, { envMapIntensity: 0.9, normalScale: 0.9 }));
  const crateWood = trackMat(pbrMaterial(woodSet, { envMapIntensity: 0.22, normalScale: 0.85 }));
  const woodPlank = trackMat(pbrMaterial(woodPlankSet,
    { color: 0xc79a68, envMapIntensity: 0.22, normalScale: 0.7 }));
  const crateHazard = trackMat(pbrMaterial(hazardSet, { envMapIntensity: 0.55, normalScale: 0.6 }));
  const barrier = trackMat(pbrMaterial(concreteSet,
    // Lighter than the walls/floor around it so low cover silhouettes pop.
    { color: 0xf4f7fb, envMapIntensity: 0.38, normalScale: 0.8 }));
  const brickWall = trackMat(pbrMaterial(brickSet, { envMapIntensity: 0.25, normalScale: 0.9 }));
  const metalDark = trackMat(pbrMaterial(corrugatedSet,
    { color: 0x93a5ba, envMapIntensity: 1.0, normalScale: 1.0 }));

  const glass = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x8fc3e8,
      roughness: 0.07,
      metalness: 0,
      transparent: true,
      opacity: 0.55,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      ior: 1.5,
      specularIntensity: 1.1,
      // Faint micro-relief breaks the studio reflection up like real
      // slightly-imperfect glazing; no transmission (too costly on phones).
      normalMap: microNormal,
      normalScale: new THREE.Vector2(0.12, 0.12),
      envMapIntensity: 1.7,
    }),
  );
  const rubber = trackMat(new THREE.MeshStandardMaterial({
    color: 0x1a1f28,
    roughness: 0.94,
    metalness: 0,
    normalMap: microNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    envMapIntensity: 0.3,
  }));
  const foliage = trackMat(pbrMaterial(foliageSet, { envMapIntensity: 0.18, normalScale: 0.95 }));
  const bark = trackMat(pbrMaterial(barkSet, { envMapIntensity: 0.15, normalScale: 1.0 }));
  const lampGlow = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xffb03a,
      emissiveIntensity: 2.3,
      roughness: 0.35,
      metalness: 0,
      envMapIntensity: 0.3,
    }),
  );

  // Painted surfaces: dielectric semi-gloss, a little environment sheen.
  const paint = (color: number) =>
    trackMat(new THREE.MeshStandardMaterial({
      color, roughness: 0.42, metalness: 0, envMapIntensity: 0.6,
    }));
  const paintBlue = paint(0x2563eb);
  const paintRed = paint(0xdc2626);
  const paintWhite = paint(0xe8edf3);
  const paintYellow = paint(0xf59e0b);
  const paintOrange = paint(0xea580c);
  const glowCyan = trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false }));

  const signTextures = {
    azul: trackTex(makeSignTexture('AZUL', 'BASE · SPAWN SUL', '#3b82f6', maxAniso)),
    vermelho: trackTex(makeSignTexture('VERMELHO', 'BASE · SPAWN NORTE', '#ef4444', maxAniso)),
    ponte: trackTex(makeSignTexture('PONTE', 'TRAVESSIA CENTRAL', '#f59e0b', maxAniso)),
    tunel: trackTex(makeSignTexture('TÚNEL', 'FLANCO OESTE', '#f59e0b', maxAniso)),
    subterraneo: trackTex(makeSignTexture('SUBTERRÂNEO', 'PASSAGEM INFERIOR', '#38bdf8', maxAniso)),
    zonaA: trackTex(makeSignTexture('A', 'PRAÇA ESTE', '#f59e0b', maxAniso)),
    zonaB: trackTex(makeSignTexture('B', 'BECO OESTE', '#38bdf8', maxAniso)),
  };

  const placeTextures = {
    ruaFlores: trackTex(makePlacePlateTexture('RUA DAS FLORES', 'BAIRRO · ESTE', '#1d4e89', '#93c5fd', maxAniso)),
    ruaPorto: trackTex(makePlacePlateTexture('RUA DO PORTO', 'BAIRRO · OESTE', '#1d4e89', '#93c5fd', maxAniso)),
    armazem: trackTex(makePlacePlateTexture('ARMAZÉM 3', 'CARGA E DESCARGA', '#7c2d12', '#fdba74', maxAniso)),
    saida: trackTex(makePlacePlateTexture('SAÍDA', 'PORTÃO · SETA NO CHÃO', '#14532d', '#86efac', maxAniso)),
    setor: trackTex(makePlacePlateTexture('SETOR 7', 'LABIRINTO NOTURNO', '#164e63', '#67e8f9', maxAniso)),
    cafe: trackTex(makePlacePlateTexture('CAFÉ CENTRAL', 'ESPLANADA · ABERTO', '#713f12', '#fcd34d', maxAniso)),
    oficina: trackTex(makePlacePlateTexture('OFICINA', 'REPARAÇÕES · FECHADO', '#44403c', '#fbbf24', maxAniso)),
    hangar: trackTex(makePlacePlateTexture('HANGAR 2', 'CARGA PESADA', '#713f12', '#fbbf24', maxAniso)),
    silencio: trackTex(makePlacePlateTexture('SILÊNCIO', 'VIGIA · SETOR 7', '#164e63', '#67e8f9', maxAniso)),
    cais: trackTex(makePlacePlateTexture('CAIS 4', 'DOCAS · AMANHECER', '#134e4a', '#5eead4', maxAniso)),
    vila: trackTex(makePlacePlateTexture('BEM-VINDO À VILA', 'VOLTE SEMPRE', '#3f4a3a', '#d6d3a8', maxAniso)),
    graffiti: trackTex(makeGraffitiTexture(maxAniso)),
    graffitiQuente: trackTex(makeGraffitiTexture(maxAniso, 9173,
      ['rgba(251,146,60,', 'rgba(239,68,68,', 'rgba(250,204,21,', 'rgba(244,114,182,'])),
    graffitiFrio: trackTex(makeGraffitiTexture(maxAniso, 5511,
      ['rgba(148,163,184,', 'rgba(56,189,248,', 'rgba(100,116,139,', 'rgba(45,212,191,'])),
    muralBairro: trackTex(makeMuralTexture('bairro', maxAniso)),
    muralIndustrial: trackTex(makeMuralTexture('industrial', maxAniso)),
    muralLabirinto: trackTex(makeMuralTexture('labirinto', maxAniso)),
    muralPorto: trackTex(makeMuralTexture('porto', maxAniso)),
    muralVila: trackTex(makeMuralTexture('vila', maxAniso)),
    portas: ['12', '27', '48', '63'].map((n) => trackTex(makeDoorNumberTexture(n, maxAniso))),
  };

  const skyTexture = trackTex(makeDuskSkyTexture());
  const nightSkyTexture = trackTex(makeNightSkyTexture());
  const shadowDiscTexture = trackTex(makeShadowDiscTexture(maxAniso));

  return {
    asphalt,
    sidewalk,
    houseFloor,
    concrete,
    tunnelWall,
    bridgeDeck,
    diamondPlate,
    crateWood,
    woodPlank,
    crateHazard,
    barrier,
    brickWall,
    metalDark,
    metalCorrugatedTex: corrugatedSet.map,
    metalCorrugatedNormalTex: corrugatedSet.normalMap,
    metalCorrugatedOrmTex: corrugatedSet.ormMap,
    glass,
    rubber,
    foliage,
    bark,
    lampGlow,
    paintBlue,
    paintRed,
    paintWhite,
    paintYellow,
    paintOrange,
    glowCyan,
    signTextures,
    placeTextures,
    skyTexture,
    nightSkyTexture,
    shadowDiscTexture,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

// Brick relief/ORM are colour-independent: paint once, share across every
// house colour. Materials are cached per colour too — previously each call
// allocated a fresh 512px texture + material per house.
const brickMaterialCache = new Map<number, THREE.MeshStandardMaterial>();
let brickRelief: { normalMap: THREE.CanvasTexture; ormMap: THREE.CanvasTexture } | null = null;

export function createBrickWallMaterial(colorHex: number): THREE.MeshStandardMaterial {
  const cached = brickMaterialCache.get(colorHex);
  if (cached) return cached;
  const hexStr = `#${new THREE.Color(colorHex).getHexString()}`;
  const surf = paintBrick(hexStr);
  if (!brickRelief) {
    const set = pbrSet(surf, 4, 2.2, 1.5, 1, { normalSize: 256, ormSize: 256, strength: 1.0 });
    brickRelief = { normalMap: set.normalMap, ormMap: set.ormMap };
    // set.map is the same canvas as surf.color; reused below, not leaked.
    const mat = pbrMaterial(set, { envMapIntensity: 0.25, normalScale: 0.9 });
    brickMaterialCache.set(colorHex, mat);
    registerBrickHouse(mat, set.map, colorHex);
    return mat;
  }
  const map = makeTexture(surf.color, 4, 2.2, 1.5, true, true);
  const mat = pbrMaterial(
    { map, normalMap: brickRelief.normalMap, ormMap: brickRelief.ormMap },
    { envMapIntensity: 0.25, normalScale: 0.9 },
  );
  brickMaterialCache.set(colorHex, mat);
  registerBrickHouse(mat, map, colorHex);
  return mat;
}

/** Queue a house brick material for the real Bricks097 upgrade. */
function registerBrickHouse(
  mat: THREE.MeshStandardMaterial,
  map: THREE.CanvasTexture,
  colorHex: number,
): void {
  const target = { mat, map, colorHex };
  brickHouseTargets.push(target);
  if (realBrickImages) {
    applyRealBrickToHouse(target);
    // Relief may have been painted after the photo maps arrived.
    (brickRelief!.normalMap as unknown as THREE.Texture).image = realBrickImages.normal;
    brickRelief!.normalMap.needsUpdate = true;
    (brickRelief!.ormMap as unknown as THREE.Texture).image = realBrickImages.orm;
    brickRelief!.ormMap.needsUpdate = true;
  } else {
    ensureRealBrickLoaded();
  }
}
