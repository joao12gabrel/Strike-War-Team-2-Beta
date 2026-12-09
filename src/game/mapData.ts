import type { BoxCollider, HealthStationDef, MysteryChestDef, RampCollider, ShieldPickupDef, Vec3, Waypoint } from './types';

export const MAP_BOUNDS = {
  minX: -45,
  maxX: 45,
  minZ: -55,
  maxZ: 55,
};

export const PLAYER_SPAWN: Vec3 = { x: 0, y: 0, z: 42 };

export const BLUE_SPAWNS: Vec3[] = [
  { x: 0, y: 0, z: 42 },
  { x: -7, y: 0, z: 46 },
  { x: 7, y: 0, z: 46 },
  { x: -16, y: 0, z: 43 },
];

export const RED_SPAWNS: Vec3[] = [
  { x: 0, y: 0, z: -42 },
  { x: -7, y: 0, z: -46 },
  { x: 7, y: 0, z: -46 },
  { x: 16, y: 0, z: -43 },
];

export const HEALTH_STATIONS: HealthStationDef[] = [
  // Vida do MEIO do mapa (todos os 5 partilham a arena): no tabuleiro da
  // ponte, faixa norte do carro central (x=0, z=-2.2, y=3.4). Equidistante
  // das duas bases (z=0), visível da avenida com farol, disputada — quem
  // quer curar no centro expõe-se na ponte. O centro literal no chão
  // (0,0,0) fica debaixo da ponte e dentro da barreira/estante central do
  // Labirinto/Industrial, por isso não serve. Verificado livre nos 5 mapas.
  { id: 'med_center_bridge', x: 0, y: 3.4, z: -2.2, label: 'Vida Central · Ponte', central: true },
  { id: 'med_tunnel_mid', x: -29.0, y: 0, z: -2.0, label: 'Posto Túnel Oeste' },
  { id: 'med_underpass', x: 8.0, y: -2.9, z: 0, label: 'Posto Subterrâneo' },
  { id: 'med_east_plaza', x: 35.5, y: 0, z: 0, label: 'Posto Praça Este' },
];

/**
 * Pickups de escudo: par com simetria rotacional na avenida (um por metade,
 * nenhum colado ao spawn), livres de estruturas nos 5 mapas. +40 de escudo
 * (teto 50), cooldown 30 s — ver pickups.ts.
 */
export const SHIELD_PICKUPS: ShieldPickupDef[] = [
  { id: 'shield_avenue_s', x: -5.0, y: 0, z: 20.0, label: 'Escudo da Avenida Sul' },
  { id: 'shield_avenue_n', x: 5.0, y: 0, z: -20.0, label: 'Escudo da Avenida Norte' },
];

export const MYSTERY_CHESTS: MysteryChestDef[] = [
  { id: 'chest_house_se', x: 24.8, y: 0.1, z: 19.2, label: 'Baú da Casa Sul-Este' },
  { id: 'chest_house_nw', x: -18.8, y: 0.1, z: -19.2, label: 'Baú do Armazém N-O' },
  { id: 'chest_tunnel', x: -31.8, y: 0, z: 0, label: 'Baú do Túnel Oeste' },
  { id: 'chest_underpass', x: 8.0, y: -2.9, z: -8.5, label: 'Baú Subterrâneo' },
];

export interface PropVisualDef {
  id: string;
  kind: 'crate' | 'hazard_crate' | 'barrier' | 'car' | 'tree' | 'streetlight' | 'dumpster' | 'ruin_wall';
  x: number;
  y: number;
  z: number;
  w?: number;
  h?: number;
  d?: number;
  rotY?: number;
  colorHex?: number;
}

export interface HouseDef {
  id: string;
  name: string;
  x: number; // center X
  z: number; // center Z
  w: number;
  d: number;
  h: number;
  wallColor: number;
  trimColor: number;
  doorSides: Array<'N' | 'S' | 'E' | 'W'>;
  windowSides: Array<'N' | 'S' | 'E' | 'W'>;
}

export const HOUSES: HouseDef[] = [
  {
    id: 'house_blue_east',
    name: 'Casa Sul-Este',
    x: 22,
    z: 18,
    w: 11,
    d: 10,
    h: 4.8,
    wallColor: 0xc26d48,
    trimColor: 0x3b3330,
    doorSides: ['W', 'S'],
    windowSides: ['N'],
  },
  {
    id: 'house_red_east',
    name: 'Casa Norte-Este',
    x: 22,
    z: -18,
    w: 11,
    d: 10,
    h: 4.8,
    wallColor: 0xb87e52,
    trimColor: 0x373230,
    doorSides: ['W', 'N'],
    windowSides: ['S'],
  },
  {
    id: 'house_blue_west',
    name: 'Armazém Sul-Oeste',
    x: -17,
    z: 18,
    w: 8.5,
    d: 9,
    h: 4.4,
    wallColor: 0x8f6b58,
    trimColor: 0x2f2d32,
    doorSides: ['E', 'S'],
    windowSides: ['N', 'W'],
  },
  {
    id: 'house_red_west',
    name: 'Armazém Norte-Oeste',
    x: -17,
    z: -18,
    w: 8.5,
    d: 9,
    h: 4.4,
    wallColor: 0x99654e,
    trimColor: 0x2f2d32,
    doorSides: ['E', 'N'],
    windowSides: ['S', 'W'],
  },
];

// Walkable rooftops + exterior stair landings on the two East houses
export interface RooftopDef {
  houseId: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
  landingMinX: number;
  landingMaxX: number;
  landingMinZ: number;
  landingMaxZ: number;
}

export const ROOFTOPS: RooftopDef[] = [
  {
    houseId: 'house_blue_east',
    minX: 16.3,
    maxX: 27.7,
    minZ: 12.8,
    maxZ: 23.2,
    topY: 5.15,
    landingMinX: 27.65,
    landingMaxX: 30.2,
    landingMinZ: 12.9,
    landingMaxZ: 14.8,
  },
  {
    houseId: 'house_red_east',
    minX: 16.3,
    maxX: 27.7,
    minZ: -23.2,
    maxZ: -12.8,
    topY: 5.15,
    landingMinX: 27.65,
    landingMaxX: 30.2,
    landingMinZ: -14.8,
    landingMaxZ: -12.9,
  },
];

// Bridge spans central avenue along X (-12..+12) at Z (-3.8..+3.8), deck top Y = 3.4
export const BRIDGE_DEF = {
  deckMinX: -12.5,
  deckMaxX: 12.5,
  deckMinZ: -3.8,
  deckMaxZ: 3.8,
  deckBottomY: 2.95,
  deckTopY: 3.4,
  westRampMinX: -21.5,
  westRampMaxX: -12.5,
  eastRampMinX: 12.5,
  eastRampMaxX: 21.5,
  rampMinZ: -3.4,
  rampMaxZ: 3.4,
};

// Cross-map illuminated tunnel on the West flank: X = -33..-24, Z = -30..+30, interior height 3.8m
export const TUNNEL_DEF = {
  minX: -33.5,
  maxX: -24.5,
  minZ: -30,
  maxZ: 30,
  wallThick: 0.7,
  roofY: 3.8,
  roofThick: 0.55,
  sideOpeningMinZ: -3.2,
  sideOpeningMaxZ: 3.2,
};

// Sunken pedestrian underpass running under the central street (X = 6..10, Z = -22..+22)
export const UNDERPASS_DEF = {
  minX: 6.0,
  maxX: 10.0,
  minZ: -22.0,
  maxZ: 22.0,
  tunnelMinZ: -14.0,
  tunnelMaxZ: 14.0,
  floorY: -2.9,
  ceilingY: -0.45,
};

/**
 * Secret service passage ("Passagem de Serviço"): a discreet ground-level
 * maintenance corridor squeezed between the West Tunnel's west wall and the
 * west alley. Entry is an unmarked opening in the tunnel's west wall on the
 * south half (Z = 18.8..21.2, behind the tunnel crate); it runs north under
 * a low roof and exits through its north end wall at Z = -34, behind a
 * barrier west of the red gate (~36m from the red spawn centre, so it is a
 * flank, not a spawn-camp). Usable in reverse by red. Floor stays Y = 0 and
 * roof underside is 3.4m, so existing floor/ceiling rules need no changes
 * and a full jump (apex head ~3.3m) never clips the roof.
 */
export const SECRET_PASSAGE_DEF = {
  minX: -36.6, // interior west face
  maxX: -34.2, // interior east face (= tunnel west wall outer face)
  minZ: -34.0, // north end wall inner face (exit)
  maxZ: 22.5, // south dead-end inner face
  roofY: 3.4,
  entryMinZ: 18.8,
  entryMaxZ: 21.2,
  entryLintelY: 2.6,
  exitMinX: -36.2,
  exitMaxX: -34.6,
  exitLintelY: 2.6,
};

/** Abandoned ruin corners on the east flank (mirrored S/N for 4v4 balance). */
export const ABANDONED_RUINS = [
  { id: 'oficina_abandonada', name: 'Oficina Abandonada', cx: 40, cz: 31, s: 1 },
  { id: 'armazem_ruinas', name: 'Armazém em Ruínas', cx: 40, cz: -31, s: -1 },
] as const;

export const RAMPS: RampCollider[] = [
  {
    id: 'bridge_ramp_west',
    axis: 'x',
    minX: BRIDGE_DEF.westRampMinX,
    maxX: BRIDGE_DEF.westRampMaxX,
    minZ: BRIDGE_DEF.rampMinZ,
    maxZ: BRIDGE_DEF.rampMaxZ,
    xStart: BRIDGE_DEF.westRampMinX,
    xEnd: BRIDGE_DEF.westRampMaxX,
    yStart: 0,
    yEnd: BRIDGE_DEF.deckTopY,
  },
  {
    id: 'bridge_ramp_east',
    axis: 'x',
    minX: BRIDGE_DEF.eastRampMinX,
    maxX: BRIDGE_DEF.eastRampMaxX,
    minZ: BRIDGE_DEF.rampMinZ,
    maxZ: BRIDGE_DEF.rampMaxZ,
    xStart: BRIDGE_DEF.eastRampMaxX,
    xEnd: BRIDGE_DEF.eastRampMinX,
    yStart: 0,
    yEnd: BRIDGE_DEF.deckTopY,
  },
  // Underpass South descent ramp (Z = 22 -> 14, Y = 0 -> -2.9)
  {
    id: 'underpass_ramp_south',
    axis: 'z',
    minX: UNDERPASS_DEF.minX,
    maxX: UNDERPASS_DEF.maxX,
    minZ: UNDERPASS_DEF.tunnelMaxZ,
    maxZ: UNDERPASS_DEF.maxZ,
    xStart: 0,
    xEnd: 0,
    zStart: UNDERPASS_DEF.maxZ,
    zEnd: UNDERPASS_DEF.tunnelMaxZ,
    yStart: 0,
    yEnd: UNDERPASS_DEF.floorY,
  },
  // Underpass North descent ramp (Z = -22 -> -14, Y = 0 -> -2.9)
  {
    id: 'underpass_ramp_north',
    axis: 'z',
    minX: UNDERPASS_DEF.minX,
    maxX: UNDERPASS_DEF.maxX,
    minZ: UNDERPASS_DEF.minZ,
    maxZ: UNDERPASS_DEF.tunnelMinZ,
    xStart: 0,
    xEnd: 0,
    zStart: UNDERPASS_DEF.minZ,
    zEnd: UNDERPASS_DEF.tunnelMinZ,
    yStart: 0,
    yEnd: UNDERPASS_DEF.floorY,
  },
  // Exterior metal stairs to Casa Sul-Este rooftop (X = 28.0..30.2, Z = 22.5 -> 14.5)
  {
    id: 'roof_stairs_blue_east',
    axis: 'z',
    minX: 28.0,
    maxX: 30.2,
    minZ: 14.5,
    maxZ: 22.5,
    xStart: 0,
    xEnd: 0,
    zStart: 22.5,
    zEnd: 14.5,
    yStart: 0,
    yEnd: 5.15,
  },
  // Exterior metal stairs to Casa Norte-Este rooftop (X = 28.0..30.2, Z = -22.5 -> -14.5)
  {
    id: 'roof_stairs_red_east',
    axis: 'z',
    minX: 28.0,
    maxX: 30.2,
    minZ: -22.5,
    maxZ: -14.5,
    xStart: 0,
    xEnd: 0,
    zStart: -22.5,
    zEnd: -14.5,
    yStart: 0,
    yEnd: 5.15,
  },
];

export const PROPS: PropVisualDef[] = [
  // Blue base cover (kept wide clear around spawn x=0, z=42)
  { id: 'crate_b1', kind: 'hazard_crate', x: -5.5, y: 0, z: 33, w: 2.2, h: 1.5, d: 2.2 },
  { id: 'crate_b2', kind: 'crate', x: 5.5, y: 0, z: 33, w: 2.0, h: 1.4, d: 2.0 },
  { id: 'barrier_b1', kind: 'barrier', x: -11, y: 0, z: 36, w: 3.4, h: 1.15, d: 0.7 },
  { id: 'barrier_b2', kind: 'barrier', x: 11, y: 0, z: 36, w: 3.4, h: 1.15, d: 0.7 },
  { id: 'car_blue_1', kind: 'car', x: 9.2, y: 0, z: 27.5, rotY: 0.25, colorHex: 0x3b6ea5 },

  // Red base cover
  { id: 'crate_r1', kind: 'hazard_crate', x: 5.5, y: 0, z: -33, w: 2.2, h: 1.5, d: 2.2 },
  { id: 'crate_r2', kind: 'crate', x: -5.5, y: 0, z: -33, w: 2.0, h: 1.4, d: 2.0 },
  { id: 'barrier_r1', kind: 'barrier', x: -11, y: 0, z: -36, w: 3.4, h: 1.15, d: 0.7 },
  { id: 'barrier_r2', kind: 'barrier', x: 11, y: 0, z: -36, w: 3.4, h: 1.15, d: 0.7 },
  { id: 'car_red_1', kind: 'car', x: -9.5, y: 0, z: -26, rotY: -0.2, colorHex: 0xa63a3a },

  // Central Avenue cover (under & around bridge, keeping Underpass X=6..10 clear)
  { id: 'car_ave_1', kind: 'car', x: -5.2, y: 0, z: 10.5, rotY: 0.12, colorHex: 0xd97706 },
  { id: 'car_ave_2', kind: 'car', x: -4.2, y: 0, z: -11.0, rotY: 3.02, colorHex: 0x475569 },
  { id: 'crate_under_1', kind: 'hazard_crate', x: -3.2, y: 0, z: 0, w: 1.8, h: 1.35, d: 1.8 },
  { id: 'crate_under_2', kind: 'crate', x: 2.8, y: 0, z: 0.5, w: 1.8, h: 1.35, d: 1.8 },
  { id: 'barrier_ave_1', kind: 'barrier', x: 0, y: 0, z: 16, w: 3.6, h: 1.15, d: 0.75 },
  { id: 'barrier_ave_2', kind: 'barrier', x: 0, y: 0, z: -16, w: 3.6, h: 1.15, d: 0.75 },

  // On top of the Bridge (Y = 3.4)
  { id: 'car_bridge', kind: 'car', x: 0, y: 3.4, z: 0.2, rotY: Math.PI / 2 + 0.08, colorHex: 0x64748b },
  { id: 'crate_bridge_1', kind: 'hazard_crate', x: -6.5, y: 3.4, z: -1.4, w: 1.6, h: 1.25, d: 1.6 },
  { id: 'crate_bridge_2', kind: 'crate', x: 6.5, y: 3.4, z: 1.4, w: 1.6, h: 1.25, d: 1.6 },

  // Inside the West Tunnel (X = -33.5..-24.5, Z = -30..+30)
  { id: 'car_tunnel', kind: 'car', x: -29.0, y: 0, z: 7.5, rotY: 0.15, colorHex: 0x7c2d12 },
  { id: 'crate_tunnel_1', kind: 'hazard_crate', x: -27.2, y: 0, z: -10.5, w: 1.7, h: 1.3, d: 1.7 },
  { id: 'crate_tunnel_2', kind: 'crate', x: -31.0, y: 0, z: -19.0, w: 1.6, h: 1.25, d: 1.6 },
  { id: 'crate_tunnel_3', kind: 'crate', x: -30.8, y: 0, z: 18.5, w: 1.6, h: 1.25, d: 1.6 },

  // Inside the Sunken Underpass (Y = -2.9, X = 6..10)
  { id: 'crate_sub_1', kind: 'crate', x: 7.1, y: UNDERPASS_DEF.floorY, z: 4.5, w: 1.1, h: 1.05, d: 1.1 },
  { id: 'crate_sub_2', kind: 'hazard_crate', x: 8.9, y: UNDERPASS_DEF.floorY, z: -4.5, w: 1.1, h: 1.05, d: 1.1 },

  // Inside houses (tables/crates for interior cover)
  { id: 'crate_hbe', kind: 'crate', x: 22, y: 0, z: 18, w: 1.8, h: 1.2, d: 1.8 },
  { id: 'crate_hre', kind: 'crate', x: 22, y: 0, z: -18, w: 1.8, h: 1.2, d: 1.8 },
  { id: 'crate_hbw', kind: 'crate', x: -17, y: 0, z: 18, w: 1.5, h: 1.15, d: 1.5 },
  { id: 'crate_hrw', kind: 'crate', x: -17, y: 0, z: -18, w: 1.5, h: 1.15, d: 1.5 },

  // Rooftop HVAC tactical cover (Y = 5.15)
  { id: 'hvac_roof_be', kind: 'crate', x: 21.5, y: 5.15, z: 18.0, w: 2.0, h: 1.15, d: 1.6 },
  { id: 'hvac_roof_re', kind: 'crate', x: 21.5, y: 5.15, z: -18.0, w: 2.0, h: 1.15, d: 1.6 },

  // East flank courtyard cover & Commercial Plaza (X = 31..43)
  { id: 'dumpster_e1', kind: 'dumpster', x: 32, y: 0, z: 6, w: 2.2, h: 1.45, d: 1.5 },
  { id: 'dumpster_e2', kind: 'dumpster', x: 32, y: 0, z: -6, w: 2.2, h: 1.45, d: 1.5 },
  { id: 'crate_e_mid', kind: 'hazard_crate', x: 26, y: 0, z: 0, w: 2.0, h: 1.4, d: 2.0 },
  { id: 'car_east_plaza', kind: 'car', x: 39.2, y: 0, z: 9.5, rotY: -0.28, colorHex: 0xeab308 },
  { id: 'crate_east_plaza_1', kind: 'hazard_crate', x: 39.0, y: 0, z: -8.5, w: 2.4, h: 1.55, d: 2.2 },
  { id: 'barrier_east_plaza', kind: 'barrier', x: 38.5, y: 0, z: 0, w: 0.75, h: 1.2, d: 3.4 },

  // West Flank Exterior Alleyway (X = -43..-35)
  { id: 'car_west_alley_s', kind: 'car', x: -39.2, y: 0, z: 16.0, rotY: 0.14, colorHex: 0x0284c7 },
  { id: 'car_west_alley_n', kind: 'car', x: -39.2, y: 0, z: -16.0, rotY: 2.95, colorHex: 0x4b5563 },
  { id: 'crate_west_alley_mid', kind: 'hazard_crate', x: -39.5, y: 0, z: 0, w: 2.2, h: 1.45, d: 2.2 },
  { id: 'dumpster_west_s', kind: 'dumpster', x: -37.2, y: 0, z: 29, w: 2.2, h: 1.45, d: 1.5 },
  { id: 'dumpster_west_n', kind: 'dumpster', x: -37.2, y: 0, z: -29, w: 2.2, h: 1.45, d: 1.5 },

  // Extra North/South plaza flanking cover
  { id: 'barrier_s_west', kind: 'barrier', x: -25, y: 0, z: 42, w: 3.6, h: 1.15, d: 0.75 },
  { id: 'barrier_n_east', kind: 'barrier', x: 25, y: 0, z: -42, w: 3.6, h: 1.15, d: 0.75 },

  // Secret service passage interior/exit cover (narrow crates hug the walls,
  // always leaving >= 1.4m of clear corridor; exit barrier is the cover you
  // emerge behind, with gaps on both sides)
  { id: 'crate_secret_1', kind: 'crate', x: -36.05, y: 0, z: 12.0, w: 0.9, h: 1.05, d: 0.9 },
  { id: 'crate_secret_2', kind: 'hazard_crate', x: -34.75, y: 0, z: -6.0, w: 0.9, h: 1.05, d: 0.9 },
  { id: 'crate_secret_3', kind: 'crate', x: -36.05, y: 0, z: -20.0, w: 0.9, h: 1.05, d: 0.9 },
  { id: 'barrier_secret_exit', kind: 'barrier', x: -35.4, y: 0, z: -37.2, w: 3.0, h: 1.15, d: 0.7 },
  { id: 'crate_secret_exit', kind: 'crate', x: -31.8, y: 0, z: -38.6, w: 1.5, h: 1.25, d: 1.5 },

  // Abandoned ruin corners (east flank, mirrored S/N): broken walls form an
  // open room with a wide west entrance + north/south gap; burnt car (SE)
  // and broken crates (NE) inside. Dead corners: no route is blocked.
  { id: 'ruin_s_east', kind: 'ruin_wall', x: 43.6, y: 0, z: 31, w: 0.6, h: 2.4, d: 8.0 },
  { id: 'ruin_s_south', kind: 'ruin_wall', x: 40.0, y: 0, z: 35.0, w: 7.2, h: 2.1, d: 0.6 },
  { id: 'ruin_s_west', kind: 'ruin_wall', x: 36.4, y: 0, z: 33.5, w: 0.6, h: 1.9, d: 3.0 },
  { id: 'ruin_s_north', kind: 'ruin_wall', x: 42.0, y: 0, z: 27.0, w: 3.2, h: 1.6, d: 0.6 },
  { id: 'burnt_car_oficina', kind: 'car', x: 40.2, y: 0, z: 31.0, rotY: 0.5, colorHex: 0x23272e },
  { id: 'crate_ruin_s1', kind: 'crate', x: 37.7, y: 0, z: 34.0, w: 1.2, h: 0.9, d: 1.2 },
  { id: 'crate_ruin_s2', kind: 'hazard_crate', x: 42.4, y: 0, z: 28.4, w: 1.1, h: 1.0, d: 1.1 },
  { id: 'ruin_n_east', kind: 'ruin_wall', x: 43.6, y: 0, z: -31, w: 0.6, h: 2.4, d: 8.0 },
  { id: 'ruin_n_north', kind: 'ruin_wall', x: 40.0, y: 0, z: -35.0, w: 7.2, h: 2.1, d: 0.6 },
  { id: 'ruin_n_west', kind: 'ruin_wall', x: 36.4, y: 0, z: -33.5, w: 0.6, h: 1.9, d: 3.0 },
  { id: 'ruin_n_south', kind: 'ruin_wall', x: 42.0, y: 0, z: -27.0, w: 3.2, h: 1.6, d: 0.6 },
  { id: 'crate_ruin_n1', kind: 'crate', x: 40.2, y: 0, z: -31.0, w: 1.8, h: 1.2, d: 1.8 },
  { id: 'crate_ruin_n2', kind: 'hazard_crate', x: 37.7, y: 0, z: -34.0, w: 1.2, h: 0.9, d: 1.2 },
  { id: 'crate_ruin_n3', kind: 'crate', x: 42.4, y: 0, z: -28.4, w: 1.1, h: 1.0, d: 1.1 },

  // Extra cover in dead zones (rotationally mirrored pairs, routes kept open)
  { id: 'car_ave_sw', kind: 'car', x: -8.8, y: 0, z: 31.5, rotY: 0.1, colorHex: 0x5b7a99 },
  { id: 'car_ave_ne', kind: 'car', x: 8.8, y: 0, z: -31.5, rotY: 3.04, colorHex: 0x8a5a3b },
  { id: 'car_east_north', kind: 'car', x: 39.0, y: 0, z: -16.0, rotY: 2.86, colorHex: 0x3f6212 },
  { id: 'barrier_maze_sw1', kind: 'barrier', x: -24.0, y: 0, z: 32.5, w: 4.0, h: 1.15, d: 0.7 },
  { id: 'barrier_maze_sw2', kind: 'barrier', x: -26.3, y: 0, z: 29.8, w: 0.7, h: 1.15, d: 4.6 },
  { id: 'barrier_maze_ne1', kind: 'barrier', x: 24.0, y: 0, z: -32.5, w: 4.0, h: 1.15, d: 0.7 },
  { id: 'barrier_maze_ne2', kind: 'barrier', x: 26.3, y: 0, z: -29.8, w: 0.7, h: 1.15, d: 4.6 },
  { id: 'crate_courtyard_s', kind: 'hazard_crate', x: 33.0, y: 0, z: 23.5, w: 2.0, h: 1.35, d: 2.0 },
  { id: 'crate_courtyard_n', kind: 'hazard_crate', x: 33.0, y: 0, z: -23.5, w: 2.0, h: 1.35, d: 2.0 },
  { id: 'barrier_lane_w', kind: 'barrier', x: -15.2, y: 0, z: 7.0, w: 0.7, h: 1.15, d: 3.6 },
  { id: 'barrier_lane_e', kind: 'barrier', x: 15.2, y: 0, z: -7.0, w: 0.7, h: 1.15, d: 3.6 },
  { id: 'dumpster_ave_s', kind: 'dumpster', x: -13.8, y: 0, z: 24.5, w: 2.2, h: 1.45, d: 1.5 },
  { id: 'dumpster_ave_n', kind: 'dumpster', x: 13.8, y: 0, z: -24.5, w: 2.2, h: 1.45, d: 1.5 },

  // Neighborhood trees & streetlights
  { id: 'tree_1', kind: 'tree', x: -12, y: 0, z: 27 },
  { id: 'tree_2', kind: 'tree', x: 15.8, y: 0, z: 32.5 },
  { id: 'tree_3', kind: 'tree', x: 15.8, y: 0, z: -32.5 },
  { id: 'tree_4', kind: 'tree', x: -12, y: 0, z: -27 },
  { id: 'tree_5', kind: 'tree', x: 35, y: 0, z: 26 },
  { id: 'tree_6', kind: 'tree', x: 35, y: 0, z: -26 },
  { id: 'tree_7', kind: 'tree', x: -41, y: 0, z: 34 },
  { id: 'tree_8', kind: 'tree', x: -41, y: 0, z: -34 },
  { id: 'lamp_1', kind: 'streetlight', x: -10.5, y: 0, z: 18 },
  { id: 'lamp_2', kind: 'streetlight', x: 11.4, y: 0, z: 18 },
  { id: 'lamp_3', kind: 'streetlight', x: -10.5, y: 0, z: -18 },
  { id: 'lamp_4', kind: 'streetlight', x: 11.4, y: 0, z: -18 },
  { id: 'lamp_5', kind: 'streetlight', x: 37.0, y: 0, z: 16 },
  { id: 'lamp_6', kind: 'streetlight', x: 37.0, y: 0, z: -16 },
];

function buildHouseWallColliders(h: HouseDef): BoxCollider[] {
  const cols: BoxCollider[] = [];
  const wallThick = 0.55;
  const doorW = 2.6;
  const winW = 2.8;
  const winBottom = 1.05;
  const winTop = 2.85;
  const halfW = h.w / 2;
  const halfD = h.d / 2;

  const addHorizontalWall = (side: 'N' | 'S', zPos: number) => {
    const hasDoor = h.doorSides.includes(side);
    const hasWin = h.windowSides.includes(side);
    if (hasDoor) {
      const segW = (h.w - doorW) / 2;
      cols.push({
        id: `${h.id}_${side}_L`,
        minX: h.x - halfW,
        maxX: h.x - halfW + segW,
        minY: 0,
        maxY: h.h,
        minZ: zPos - wallThick / 2,
        maxZ: zPos + wallThick / 2,
        blocksBullets: true,
        blocksMovement: true,
        isCover: true,
      });
      cols.push({
        id: `${h.id}_${side}_R`,
        minX: h.x + halfW - segW,
        maxX: h.x + halfW,
        minY: 0,
        maxY: h.h,
        minZ: zPos - wallThick / 2,
        maxZ: zPos + wallThick / 2,
        blocksBullets: true,
        blocksMovement: true,
        isCover: true,
      });
      // Lintel above door
      cols.push({
        id: `${h.id}_${side}_lintel`,
        minX: h.x - doorW / 2,
        maxX: h.x + doorW / 2,
        minY: 2.75,
        maxY: h.h,
        minZ: zPos - wallThick / 2,
        maxZ: zPos + wallThick / 2,
        blocksBullets: true,
        blocksMovement: true,
      });
    } else if (hasWin) {
      const segW = (h.w - winW) / 2;
      cols.push({
        id: `${h.id}_${side}_L`,
        minX: h.x - halfW,
        maxX: h.x - halfW + segW,
        minY: 0,
        maxY: h.h,
        minZ: zPos - wallThick / 2,
        maxZ: zPos + wallThick / 2,
        blocksBullets: true,
        blocksMovement: true,
        isCover: true,
      });
      cols.push({
        id: `${h.id}_${side}_R`,
        minX: h.x + halfW - segW,
        maxX: h.x + halfW,
        minY: 0,
        maxY: h.h,
        minZ: zPos - wallThick / 2,
        maxZ: zPos + wallThick / 2,
        blocksBullets: true,
        blocksMovement: true,
        isCover: true,
      });
      // Sill below window (crouched/waist height cover, clear open firing port above)
      cols.push({
        id: `${h.id}_${side}_sill`,
        minX: h.x - winW / 2,
        maxX: h.x + winW / 2,
        minY: 0,
        maxY: winBottom,
        minZ: zPos - wallThick / 2,
        maxZ: zPos + wallThick / 2,
        blocksBullets: true,
        blocksMovement: true,
        isCover: true,
      });
      // Header above window
      cols.push({
        id: `${h.id}_${side}_hdr`,
        minX: h.x - winW / 2,
        maxX: h.x + winW / 2,
        minY: winTop,
        maxY: h.h,
        minZ: zPos - wallThick / 2,
        maxZ: zPos + wallThick / 2,
        blocksBullets: true,
        blocksMovement: true,
      });
    } else {
      cols.push({
        id: `${h.id}_${side}`,
        minX: h.x - halfW,
        maxX: h.x + halfW,
        minY: 0,
        maxY: h.h,
        minZ: zPos - wallThick / 2,
        maxZ: zPos + wallThick / 2,
        blocksBullets: true,
        blocksMovement: true,
        isCover: true,
      });
    }
  };

  const addVerticalWall = (side: 'E' | 'W', xPos: number) => {
    const hasDoor = h.doorSides.includes(side);
    const hasWin = h.windowSides.includes(side);
    if (hasDoor) {
      const segD = (h.d - doorW) / 2;
      cols.push({
        id: `${h.id}_${side}_N`,
        minX: xPos - wallThick / 2,
        maxX: xPos + wallThick / 2,
        minY: 0,
        maxY: h.h,
        minZ: h.z - halfD,
        maxZ: h.z - halfD + segD,
        blocksBullets: true,
        blocksMovement: true,
        isCover: true,
      });
      cols.push({
        id: `${h.id}_${side}_S`,
        minX: xPos - wallThick / 2,
        maxX: xPos + wallThick / 2,
        minY: 0,
        maxY: h.h,
        minZ: h.z + halfD - segD,
        maxZ: h.z + halfD,
        blocksBullets: true,
        blocksMovement: true,
        isCover: true,
      });
      cols.push({
        id: `${h.id}_${side}_lintel`,
        minX: xPos - wallThick / 2,
        maxX: xPos + wallThick / 2,
        minY: 2.75,
        maxY: h.h,
        minZ: h.z - doorW / 2,
        maxZ: h.z + doorW / 2,
        blocksBullets: true,
        blocksMovement: true,
      });
    } else if (hasWin) {
      const segD = (h.d - winW) / 2;
      cols.push({
        id: `${h.id}_${side}_N`,
        minX: xPos - wallThick / 2,
        maxX: xPos + wallThick / 2,
        minY: 0,
        maxY: h.h,
        minZ: h.z - halfD,
        maxZ: h.z - halfD + segD,
        blocksBullets: true,
        blocksMovement: true,
        isCover: true,
      });
      cols.push({
        id: `${h.id}_${side}_S`,
        minX: xPos - wallThick / 2,
        maxX: xPos + wallThick / 2,
        minY: 0,
        maxY: h.h,
        minZ: h.z + halfD - segD,
        maxZ: h.z + halfD,
        blocksBullets: true,
        blocksMovement: true,
        isCover: true,
      });
      cols.push({
        id: `${h.id}_${side}_sill`,
        minX: xPos - wallThick / 2,
        maxX: xPos + wallThick / 2,
        minY: 0,
        maxY: winBottom,
        minZ: h.z - winW / 2,
        maxZ: h.z + winW / 2,
        blocksBullets: true,
        blocksMovement: true,
        isCover: true,
      });
      cols.push({
        id: `${h.id}_${side}_hdr`,
        minX: xPos - wallThick / 2,
        maxX: xPos + wallThick / 2,
        minY: winTop,
        maxY: h.h,
        minZ: h.z - winW / 2,
        maxZ: h.z + winW / 2,
        blocksBullets: true,
        blocksMovement: true,
      });
    } else {
      cols.push({
        id: `${h.id}_${side}`,
        minX: xPos - wallThick / 2,
        maxX: xPos + wallThick / 2,
        minY: 0,
        maxY: h.h,
        minZ: h.z - halfD,
        maxZ: h.z + halfD,
        blocksBullets: true,
        blocksMovement: true,
        isCover: true,
      });
    }
  };

  addHorizontalWall('N', h.z - halfD);
  addHorizontalWall('S', h.z + halfD);
  addVerticalWall('W', h.x - halfW);
  addVerticalWall('E', h.x + halfW);

  // Roof slab (blocks shots & serves as rooftop deck)
  cols.push({
    id: `${h.id}_roof`,
    minX: h.x - halfW - 0.2,
    maxX: h.x + halfW + 0.2,
    minY: h.h,
    maxY: h.h + 0.35,
    minZ: h.z - halfD - 0.2,
    maxZ: h.z + halfD + 0.2,
    blocksBullets: true,
    blocksMovement: true,
  });

  return cols;
}

export function buildStaticColliders(): BoxCollider[] {
  const cols: BoxCollider[] = [];

  // Houses
  for (const h of HOUSES) {
    cols.push(...buildHouseWallColliders(h));
  }

  // Rooftop Parapet Cover Walls & Stair Landings for walkable East rooftops
  for (const r of ROOFTOPS) {
    const roofY = r.topY;
    const parapetH = 0.92;
    const isBlue = r.houseId === 'house_blue_east';
    // Landing deck at stair top
    cols.push({
      id: `${r.houseId}_stair_landing`,
      minX: r.landingMinX,
      maxX: r.landingMaxX,
      minY: roofY - 0.35,
      maxY: roofY,
      minZ: r.landingMinZ,
      maxZ: r.landingMaxZ,
      blocksBullets: true,
      blocksMovement: true,
    });
    // West parapet (avenue-facing tactical cover)
    cols.push({
      id: `${r.houseId}_parapet_w`,
      minX: r.minX,
      maxX: r.minX + 0.36,
      minY: roofY,
      maxY: roofY + parapetH,
      minZ: r.minZ,
      maxZ: r.maxZ,
      blocksBullets: true,
      blocksMovement: true,
      isCover: true,
    });
    // North parapet
    cols.push({
      id: `${r.houseId}_parapet_n`,
      minX: r.minX,
      maxX: r.maxX,
      minY: roofY,
      maxY: roofY + parapetH,
      minZ: r.minZ,
      maxZ: r.minZ + 0.36,
      blocksBullets: true,
      blocksMovement: true,
      isCover: true,
    });
    // South parapet
    cols.push({
      id: `${r.houseId}_parapet_s`,
      minX: r.minX,
      maxX: r.maxX,
      minY: roofY,
      maxY: roofY + parapetH,
      minZ: r.maxZ - 0.36,
      maxZ: r.maxZ,
      blocksBullets: true,
      blocksMovement: true,
      isCover: true,
    });
    // East parapet (leaves entrance gap at stair landing)
    cols.push({
      id: `${r.houseId}_parapet_e`,
      minX: r.maxX - 0.36,
      maxX: r.maxX,
      minY: roofY,
      maxY: roofY + parapetH,
      minZ: isBlue ? 16.0 : r.minZ,
      maxZ: isBlue ? r.maxZ : -16.0,
      blocksBullets: true,
      blocksMovement: true,
      isCover: true,
    });
    // Solid enclosed support tower beneath stair landing (prevents floating landing & under-clipping)
    cols.push({
      id: `${r.houseId}_landing_support`,
      minX: r.landingMinX,
      maxX: r.landingMaxX,
      minY: 0,
      maxY: roofY - 0.35,
      minZ: r.landingMinZ,
      maxZ: r.landingMaxZ,
      blocksBullets: true,
      blocksMovement: true,
      isCover: true,
    });
    // Solid stepped support piers beneath exterior stairs (prevents walking under & clipping through steps)
    cols.push({
      id: `${r.houseId}_stair_under_upper`,
      minX: 27.85,
      maxX: 30.2,
      minY: 0,
      maxY: 3.35,
      minZ: isBlue ? 14.8 : -18.5,
      maxZ: isBlue ? 18.5 : -14.8,
      blocksBullets: true,
      blocksMovement: true,
      isCover: true,
    });
    cols.push({
      id: `${r.houseId}_stair_under_lower`,
      minX: 27.85,
      maxX: 30.2,
      minY: 0,
      maxY: 1.5,
      minZ: isBlue ? 18.5 : -21.2,
      maxZ: isBlue ? 21.2 : -18.5,
      blocksBullets: true,
      blocksMovement: true,
      isCover: true,
    });
  }

  // Bridge deck & guardrails & support pillars
  cols.push({
    id: 'bridge_deck',
    minX: BRIDGE_DEF.deckMinX,
    maxX: BRIDGE_DEF.deckMaxX,
    minY: BRIDGE_DEF.deckBottomY,
    maxY: BRIDGE_DEF.deckTopY,
    minZ: BRIDGE_DEF.deckMinZ,
    maxZ: BRIDGE_DEF.deckMaxZ,
    blocksBullets: true,
    blocksMovement: true,
  });
  // Guardrails (waist-high cover on top of bridge)
  cols.push({
    id: 'bridge_rail_n',
    minX: BRIDGE_DEF.deckMinX,
    maxX: BRIDGE_DEF.deckMaxX,
    minY: BRIDGE_DEF.deckTopY,
    maxY: BRIDGE_DEF.deckTopY + 1.05,
    minZ: BRIDGE_DEF.deckMinZ,
    maxZ: BRIDGE_DEF.deckMinZ + 0.35,
    blocksBullets: true,
    blocksMovement: true,
    isCover: true,
  });
  cols.push({
    id: 'bridge_rail_s',
    minX: BRIDGE_DEF.deckMinX,
    maxX: BRIDGE_DEF.deckMaxX,
    minY: BRIDGE_DEF.deckTopY,
    maxY: BRIDGE_DEF.deckTopY + 1.05,
    minZ: BRIDGE_DEF.deckMaxZ - 0.35,
    maxZ: BRIDGE_DEF.deckMaxZ,
    blocksBullets: true,
    blocksMovement: true,
    isCover: true,
  });
  // Bridge support pillars (at X = ±11.5, leaving wide 20m center passage)
  for (const px of [-11.5, 11.5]) {
    for (const pz of [-3.2, 3.2]) {
      cols.push({
        id: `bridge_pillar_${px}_${pz}`,
        minX: px - 0.55,
        maxX: px + 0.55,
        minY: 0,
        maxY: BRIDGE_DEF.deckBottomY,
        minZ: pz - 0.55,
        maxZ: pz + 0.55,
        blocksBullets: true,
        blocksMovement: true,
        isCover: true,
      });
    }
  }

  // Bridge end abutments (close the vertical drop under deck ends at X = ±12.5)
  cols.push({
    id: 'bridge_abutment_w',
    minX: -12.8,
    maxX: -12.3,
    minY: 0,
    maxY: BRIDGE_DEF.deckBottomY,
    minZ: -3.45,
    maxZ: 3.45,
    blocksBullets: true,
    blocksMovement: true,
    isCover: true,
  });
  cols.push({
    id: 'bridge_abutment_e',
    minX: 12.3,
    maxX: 12.8,
    minY: 0,
    maxY: BRIDGE_DEF.deckBottomY,
    minZ: -3.45,
    maxZ: 3.45,
    blocksBullets: true,
    blocksMovement: true,
    isCover: true,
  });

  // Stepped bullet-blocking core + solid side-skirt movement colliders for West & East bridge ramps
  const rampSteps = 6;
  for (let s = 0; s < rampSteps; s++) {
    const t0 = s / rampSteps;
    const t1 = (s + 1) / rampSteps;
    const wX0 = BRIDGE_DEF.westRampMinX + (BRIDGE_DEF.westRampMaxX - BRIDGE_DEF.westRampMinX) * t0;
    const wX1 = BRIDGE_DEF.westRampMinX + (BRIDGE_DEF.westRampMaxX - BRIDGE_DEF.westRampMinX) * t1;
    const wH = BRIDGE_DEF.deckTopY * ((t0 + t1) * 0.5);
    cols.push({
      id: `bridge_ramp_w_blk_${s}`,
      minX: wX0,
      maxX: wX1,
      minY: 0,
      maxY: Math.max(0.25, wH),
      minZ: BRIDGE_DEF.rampMinZ + 0.25,
      maxZ: BRIDGE_DEF.rampMaxZ - 0.25,
      blocksBullets: true,
      blocksMovement: false,
    });
    if (wH > 0.45) {
      for (const [side, sz0, sz1] of [
        ['n', BRIDGE_DEF.rampMinZ - 0.15, BRIDGE_DEF.rampMinZ + 0.25],
        ['s', BRIDGE_DEF.rampMaxZ - 0.25, BRIDGE_DEF.rampMaxZ + 0.15],
      ] as const) {
        cols.push({
          id: `bridge_ramp_w_side_${side}_${s}`,
          minX: wX0,
          maxX: wX1,
          minY: 0,
          maxY: Math.max(0.3, wH - 0.12),
          minZ: sz0,
          maxZ: sz1,
          blocksBullets: true,
          blocksMovement: true,
          isCover: true,
        });
      }
    }

    const eX0 = BRIDGE_DEF.eastRampMinX + (BRIDGE_DEF.eastRampMaxX - BRIDGE_DEF.eastRampMinX) * t0;
    const eX1 = BRIDGE_DEF.eastRampMinX + (BRIDGE_DEF.eastRampMaxX - BRIDGE_DEF.eastRampMinX) * t1;
    const eH = BRIDGE_DEF.deckTopY * (1 - (t0 + t1) * 0.5);
    cols.push({
      id: `bridge_ramp_e_blk_${s}`,
      minX: eX0,
      maxX: eX1,
      minY: 0,
      maxY: Math.max(0.25, eH),
      minZ: BRIDGE_DEF.rampMinZ + 0.25,
      maxZ: BRIDGE_DEF.rampMaxZ - 0.25,
      blocksBullets: true,
      blocksMovement: false,
    });
    if (eH > 0.45) {
      for (const [side, sz0, sz1] of [
        ['n', BRIDGE_DEF.rampMinZ - 0.15, BRIDGE_DEF.rampMinZ + 0.25],
        ['s', BRIDGE_DEF.rampMaxZ - 0.25, BRIDGE_DEF.rampMaxZ + 0.15],
      ] as const) {
        cols.push({
          id: `bridge_ramp_e_side_${side}_${s}`,
          minX: eX0,
          maxX: eX1,
          minY: 0,
          maxY: Math.max(0.3, eH - 0.12),
          minZ: sz0,
          maxZ: sz1,
          blocksBullets: true,
          blocksMovement: true,
          isCover: true,
        });
      }
    }
  }

  // West Tunnel walls & roof. The west wall is split around the secret
  // service-passage entry (Z = 18.8..21.2) with a lintel above the opening.
  cols.push({
    id: 'tunnel_wall_west',
    minX: TUNNEL_DEF.minX - TUNNEL_DEF.wallThick,
    maxX: TUNNEL_DEF.minX,
    minY: 0,
    maxY: TUNNEL_DEF.roofY,
    minZ: TUNNEL_DEF.minZ,
    maxZ: SECRET_PASSAGE_DEF.entryMinZ,
    blocksBullets: true,
    blocksMovement: true,
    isCover: true,
  });
  cols.push({
    id: 'tunnel_wall_west_s',
    minX: TUNNEL_DEF.minX - TUNNEL_DEF.wallThick,
    maxX: TUNNEL_DEF.minX,
    minY: 0,
    maxY: TUNNEL_DEF.roofY,
    minZ: SECRET_PASSAGE_DEF.entryMaxZ,
    maxZ: TUNNEL_DEF.maxZ,
    blocksBullets: true,
    blocksMovement: true,
    isCover: true,
  });
  cols.push({
    id: 'secret_entry_lintel',
    minX: TUNNEL_DEF.minX - TUNNEL_DEF.wallThick,
    maxX: TUNNEL_DEF.minX,
    minY: SECRET_PASSAGE_DEF.entryLintelY,
    maxY: TUNNEL_DEF.roofY,
    minZ: SECRET_PASSAGE_DEF.entryMinZ,
    maxZ: SECRET_PASSAGE_DEF.entryMaxZ,
    blocksBullets: true,
    blocksMovement: true,
  });

  // Secret service passage shell (west wall, east wall north of the tunnel,
  // dead-end + exit end walls, roof). Roof blocks bullets only: horizontal
  // movement collision against a slab overhead would shove a jumping actor
  // sideways, and the 3.4m underside is above jump head height anyway.
  const sp = SECRET_PASSAGE_DEF;
  cols.push(
    {
      id: 'secret_wall_west',
      minX: sp.minX - 0.4,
      maxX: sp.minX,
      minY: 0,
      maxY: sp.roofY,
      minZ: sp.minZ,
      maxZ: sp.maxZ,
      blocksBullets: true,
      blocksMovement: true,
      isCover: true,
    },
    {
      id: 'secret_wall_east_n',
      minX: sp.maxX,
      maxX: sp.maxX + 0.4,
      minY: 0,
      maxY: sp.roofY,
      minZ: sp.minZ,
      maxZ: TUNNEL_DEF.minZ,
      blocksBullets: true,
      blocksMovement: true,
      isCover: true,
    },
    {
      id: 'secret_end_south',
      minX: sp.minX - 0.4,
      maxX: sp.maxX + 0.4,
      minY: 0,
      maxY: sp.roofY,
      minZ: sp.maxZ,
      maxZ: sp.maxZ + 0.4,
      blocksBullets: true,
      blocksMovement: true,
      isCover: true,
    },
    {
      id: 'secret_end_north_w',
      minX: sp.minX - 0.4,
      maxX: sp.exitMinX,
      minY: 0,
      maxY: sp.roofY,
      minZ: sp.minZ - 0.4,
      maxZ: sp.minZ,
      blocksBullets: true,
      blocksMovement: true,
      isCover: true,
    },
    {
      id: 'secret_end_north_e',
      minX: sp.exitMaxX,
      maxX: sp.maxX + 0.4,
      minY: 0,
      maxY: sp.roofY,
      minZ: sp.minZ - 0.4,
      maxZ: sp.minZ,
      blocksBullets: true,
      blocksMovement: true,
      isCover: true,
    },
    {
      id: 'secret_exit_lintel',
      minX: sp.exitMinX,
      maxX: sp.exitMaxX,
      minY: sp.exitLintelY,
      maxY: sp.roofY,
      minZ: sp.minZ - 0.4,
      maxZ: sp.minZ,
      blocksBullets: true,
      blocksMovement: true,
    },
    {
      id: 'secret_roof',
      minX: sp.minX - 0.4,
      maxX: sp.maxX + 0.4,
      minY: sp.roofY,
      maxY: sp.roofY + 0.35,
      minZ: sp.minZ - 0.4,
      maxZ: sp.maxZ + 0.4,
      blocksBullets: true,
      blocksMovement: false,
    },
  );
  // East tunnel wall split into North and South halves + lintel over mid-tunnel side door
  cols.push({
    id: 'tunnel_wall_east_n',
    minX: TUNNEL_DEF.maxX,
    maxX: TUNNEL_DEF.maxX + TUNNEL_DEF.wallThick,
    minY: 0,
    maxY: TUNNEL_DEF.roofY,
    minZ: TUNNEL_DEF.minZ,
    maxZ: TUNNEL_DEF.sideOpeningMinZ,
    blocksBullets: true,
    blocksMovement: true,
    isCover: true,
  });
  cols.push({
    id: 'tunnel_wall_east_s',
    minX: TUNNEL_DEF.maxX,
    maxX: TUNNEL_DEF.maxX + TUNNEL_DEF.wallThick,
    minY: 0,
    maxY: TUNNEL_DEF.roofY,
    minZ: TUNNEL_DEF.sideOpeningMaxZ,
    maxZ: TUNNEL_DEF.maxZ,
    blocksBullets: true,
    blocksMovement: true,
    isCover: true,
  });
  cols.push({
    id: 'tunnel_wall_east_lintel',
    minX: TUNNEL_DEF.maxX,
    maxX: TUNNEL_DEF.maxX + TUNNEL_DEF.wallThick,
    minY: 2.85,
    maxY: TUNNEL_DEF.roofY,
    minZ: TUNNEL_DEF.sideOpeningMinZ,
    maxZ: TUNNEL_DEF.sideOpeningMaxZ,
    blocksBullets: true,
    blocksMovement: true,
  });
  cols.push({
    id: 'tunnel_roof',
    minX: TUNNEL_DEF.minX - TUNNEL_DEF.wallThick,
    maxX: TUNNEL_DEF.maxX + TUNNEL_DEF.wallThick,
    minY: TUNNEL_DEF.roofY,
    maxY: TUNNEL_DEF.roofY + TUNNEL_DEF.roofThick,
    minZ: TUNNEL_DEF.minZ,
    maxZ: TUNNEL_DEF.maxZ,
    blocksBullets: true,
    blocksMovement: true,
  });

  // Sunken Underground Underpass colliders (X = 6..10, Z = -22..+22)
  cols.push({
    id: 'underpass_wall_west',
    minX: UNDERPASS_DEF.minX - 0.55,
    maxX: UNDERPASS_DEF.minX,
    minY: UNDERPASS_DEF.floorY - 0.3,
    maxY: 0.0,
    minZ: UNDERPASS_DEF.minZ,
    maxZ: UNDERPASS_DEF.maxZ,
    blocksBullets: true,
    blocksMovement: true,
    isCover: true,
  });
  cols.push({
    id: 'underpass_wall_east',
    minX: UNDERPASS_DEF.maxX,
    maxX: UNDERPASS_DEF.maxX + 0.55,
    minY: UNDERPASS_DEF.floorY - 0.3,
    maxY: 0.0,
    minZ: UNDERPASS_DEF.minZ,
    maxZ: UNDERPASS_DEF.maxZ,
    blocksBullets: true,
    blocksMovement: true,
    isCover: true,
  });
  cols.push({
    id: 'underpass_roof_slab',
    minX: UNDERPASS_DEF.minX - 0.2,
    maxX: UNDERPASS_DEF.maxX + 0.2,
    minY: UNDERPASS_DEF.ceilingY,
    maxY: 0,
    minZ: UNDERPASS_DEF.tunnelMinZ,
    maxZ: UNDERPASS_DEF.tunnelMaxZ,
    blocksBullets: true,
    blocksMovement: false,
  });
  cols.push({
    id: 'underpass_floor_slab',
    minX: UNDERPASS_DEF.minX - 0.2,
    maxX: UNDERPASS_DEF.maxX + 0.2,
    minY: UNDERPASS_DEF.floorY - 0.35,
    maxY: UNDERPASS_DEF.floorY,
    minZ: UNDERPASS_DEF.minZ,
    maxZ: UNDERPASS_DEF.maxZ,
    blocksBullets: true,
    blocksMovement: false,
  });
  // Street-level safety guardrails around open stairpits (Z = 14..22 & -22..-14)
  for (const [label, zMin, zMax] of [
    ['s', UNDERPASS_DEF.tunnelMaxZ, UNDERPASS_DEF.maxZ],
    ['n', UNDERPASS_DEF.minZ, UNDERPASS_DEF.tunnelMinZ],
  ] as const) {
    cols.push({
      id: `underpass_rail_${label}_w`,
      minX: UNDERPASS_DEF.minX - 0.35,
      maxX: UNDERPASS_DEF.minX,
      minY: 0,
      maxY: 0.95,
      minZ: zMin,
      maxZ: zMax,
      blocksBullets: true,
      blocksMovement: true,
      isCover: true,
    });
    cols.push({
      id: `underpass_rail_${label}_e`,
      minX: UNDERPASS_DEF.maxX,
      maxX: UNDERPASS_DEF.maxX + 0.35,
      minY: 0,
      maxY: 0.95,
      minZ: zMin,
      maxZ: zMax,
      blocksBullets: true,
      blocksMovement: true,
      isCover: true,
    });
  }
  // End guardrails between covered street and open stairwells
  cols.push({
    id: 'underpass_parapet_s',
    minX: UNDERPASS_DEF.minX - 0.35,
    maxX: UNDERPASS_DEF.maxX + 0.35,
    minY: 0,
    maxY: 0.95,
    minZ: UNDERPASS_DEF.tunnelMaxZ - 0.35,
    maxZ: UNDERPASS_DEF.tunnelMaxZ,
    blocksBullets: true,
    blocksMovement: true,
    isCover: true,
  });
  cols.push({
    id: 'underpass_parapet_n',
    minX: UNDERPASS_DEF.minX - 0.35,
    maxX: UNDERPASS_DEF.maxX + 0.35,
    minY: 0,
    maxY: 0.95,
    minZ: UNDERPASS_DEF.tunnelMinZ,
    maxZ: UNDERPASS_DEF.tunnelMinZ + 0.35,
    blocksBullets: true,
    blocksMovement: true,
    isCover: true,
  });

  // Props
  for (const p of PROPS) {
    if (p.kind === 'car') {
      const rot = p.rotY ?? 0;
      const isRotated90 = Math.abs(Math.sin(rot)) > 0.7;
      const halfW = isRotated90 ? 2.2 : 1.05;
      const halfD = isRotated90 ? 1.05 : 2.2;
      cols.push({
        id: p.id,
        minX: p.x - halfW,
        maxX: p.x + halfW,
        minY: p.y,
        maxY: p.y + 1.45,
        minZ: p.z - halfD,
        maxZ: p.z + halfD,
        blocksBullets: true,
        blocksMovement: true,
        isCover: true,
      });
    } else if (p.kind === 'crate' || p.kind === 'hazard_crate' || p.kind === 'barrier' || p.kind === 'dumpster' || p.kind === 'ruin_wall') {
      const w = p.w ?? 1.8;
      const h = p.h ?? 1.3;
      const d = p.d ?? 1.8;
      cols.push({
        id: p.id,
        minX: p.x - w / 2,
        maxX: p.x + w / 2,
        minY: p.y,
        maxY: p.y + h,
        minZ: p.z - d / 2,
        maxZ: p.z + d / 2,
        blocksBullets: true,
        blocksMovement: true,
        isCover: true,
      });
    } else if (p.kind === 'tree') {
      cols.push({
        id: p.id,
        minX: p.x - 0.45,
        maxX: p.x + 0.45,
        minY: 0,
        maxY: 3.0,
        minZ: p.z - 0.45,
        maxZ: p.z + 0.45,
        blocksBullets: true,
        blocksMovement: true,
      });
    } else if (p.kind === 'streetlight') {
      cols.push({
        id: p.id,
        minX: p.x - 0.18,
        maxX: p.x + 0.18,
        minY: 0,
        maxY: 5.2,
        minZ: p.z - 0.18,
        maxZ: p.z + 0.18,
        blocksBullets: true,
        blocksMovement: true,
      });
    }
  }

  return cols;
}

export const STATIC_COLLIDERS: BoxCollider[] = buildStaticColliders();

export const WAYPOINTS: Waypoint[] = [
  // Blue Side
  { id: 'blue_base', x: 0, y: 0, z: 44, zone: 'Base Azul', neighbors: ['ave_south', 'blue_west_gate', 'blue_east_gate'] },
  { id: 'blue_west_gate', x: -17, y: 0, z: 36, zone: 'Entrada Sul do Túnel', neighbors: ['blue_base', 'tunnel_south', 'house_bw_in', 'ave_south', 'west_alley_s', 'lane_sw'] },
  { id: 'blue_east_gate', x: 18, y: 0, z: 35, zone: 'Rua Sul-Este', neighbors: ['blue_base', 'house_be_in', 'ave_south', 'east_courtyard_s', 'underpass_south', 'lane_se', 'east_ruin_s'] },
  { id: 'ave_south', x: 0, y: 0, z: 22, zone: 'Avenida Sul', neighbors: ['blue_base', 'ave_under_s', 'house_bw_in', 'house_be_in', 'blue_west_gate', 'blue_east_gate', 'underpass_south', 'lane_sw', 'lane_se'], isCover: true },
  { id: 'lane_sw', x: -8.5, y: 0, z: 21, zone: 'Avenida Sul', neighbors: ['blue_west_gate', 'ave_south', 'ave_under_s', 'west_ramp_foot', 'house_bw_in'], isCover: true },
  { id: 'lane_se', x: 3.5, y: 0, z: 21, zone: 'Avenida Sul', neighbors: ['blue_east_gate', 'ave_south', 'underpass_south', 'ave_under_s'], isCover: true },
  { id: 'house_bw_in', x: -17, y: 0, z: 18, zone: 'Armazém Sul-Oeste', neighbors: ['blue_west_gate', 'ave_south', 'west_ramp_foot', 'lane_sw'], isCover: true },
  { id: 'house_be_in', x: 22, y: 0, z: 18, zone: 'Casa Sul-Este', neighbors: ['blue_east_gate', 'ave_south', 'east_ramp_foot', 'east_courtyard_s'], isCover: true },

  // West Exterior Alleyway
  { id: 'west_alley_s', x: -39, y: 0, z: 25, zone: 'Beco Oeste', neighbors: ['blue_west_gate', 'tunnel_south', 'west_alley_mid'], isCover: true },
  { id: 'west_alley_mid', x: -39, y: 0, z: 0, zone: 'Beco Oeste', neighbors: ['west_alley_s', 'west_alley_n'], isCover: true },
  { id: 'west_alley_n', x: -39, y: 0, z: -25, zone: 'Beco Oeste', neighbors: ['red_west_gate', 'tunnel_north', 'west_alley_mid'], isCover: true },

  // Sunken Underground Underpass
  { id: 'underpass_south', x: 8.0, y: 0, z: 23.0, zone: 'Entrada Sul do Subterrâneo', neighbors: ['ave_south', 'blue_east_gate', 'underpass_mid', 'lane_se'] },
  { id: 'underpass_mid', x: 8.0, y: UNDERPASS_DEF.floorY, z: 0, zone: 'Túnel Subterrâneo', neighbors: ['underpass_south', 'underpass_north'], isUnderpass: true, isCover: true },
  { id: 'underpass_north', x: 8.0, y: 0, z: -23.0, zone: 'Entrada Norte do Subterrâneo', neighbors: ['ave_north', 'red_east_gate', 'underpass_mid', 'lane_ne'] },

  // East House Rooftops
  { id: 'roof_be', x: 22.0, y: 5.15, z: 18.0, zone: 'Telhado Sul-Este', neighbors: ['east_courtyard_s'], isRooftop: true, isCover: true },
  { id: 'roof_re', x: 22.0, y: 5.15, z: -18.0, zone: 'Telhado Norte-Este', neighbors: ['east_courtyard_n'], isRooftop: true, isCover: true },

  // Center / Bridge / Tunnel
  { id: 'ave_under_s', x: 0, y: 0, z: 9, zone: 'Sob a Ponte', neighbors: ['ave_south', 'ave_under_center', 'west_ramp_foot', 'east_ramp_foot', 'lane_sw', 'lane_se'], isCover: true },
  { id: 'ave_under_center', x: 0, y: 0, z: 0, zone: 'Avenida Central', neighbors: ['ave_under_s', 'ave_under_n'], isCover: true },
  { id: 'ave_under_n', x: 0, y: 0, z: -9, zone: 'Sob a Ponte', neighbors: ['ave_north', 'ave_under_center', 'west_ramp_foot', 'east_ramp_foot', 'lane_nw', 'lane_ne'], isCover: true },

  { id: 'west_ramp_foot', x: -22.2, y: 0, z: 0, zone: 'Rampa Oeste da Ponte', neighbors: ['house_bw_in', 'house_rw_in', 'ave_under_s', 'ave_under_n', 'bridge_west', 'tunnel_mid', 'lane_sw', 'lane_nw'] },
  { id: 'bridge_west', x: -9, y: 3.4, z: 0, zone: 'Ponte Central', neighbors: ['west_ramp_foot', 'bridge_center'], isBridge: true, isCover: true },
  { id: 'bridge_center', x: 0, y: 3.4, z: 0, zone: 'Topo da Ponte', neighbors: ['bridge_west', 'bridge_east'], isBridge: true, isCover: true },
  { id: 'bridge_east', x: 9, y: 3.4, z: 0, zone: 'Ponte Central', neighbors: ['bridge_center', 'east_ramp_foot'], isBridge: true, isCover: true },
  { id: 'east_ramp_foot', x: 22.2, y: 0, z: 0, zone: 'Rampa Este da Ponte', neighbors: ['house_be_in', 'house_re_in', 'ave_under_s', 'ave_under_n', 'bridge_east', 'east_mid'] },

  { id: 'tunnel_south', x: -29, y: 0, z: 24, zone: 'Túnel (Sul)', neighbors: ['blue_west_gate', 'tunnel_mid', 'west_alley_s', 'secret_entry'], isTunnel: true, isCover: true },
  { id: 'tunnel_mid', x: -29, y: 0, z: 0, zone: 'Túnel (Centro)', neighbors: ['tunnel_south', 'tunnel_north', 'west_ramp_foot'], isTunnel: true, isCover: true },
  { id: 'tunnel_north', x: -29, y: 0, z: -24, zone: 'Túnel (Norte)', neighbors: ['tunnel_mid', 'red_west_gate', 'west_alley_n'], isTunnel: true, isCover: true },

  { id: 'east_courtyard_s', x: 28.7, y: 0, z: 23.0, zone: 'Pátio Este', neighbors: ['blue_east_gate', 'house_be_in', 'east_mid', 'roof_be', 'east_plaza_s'], isCover: true },
  { id: 'east_mid', x: 35.5, y: 0, z: 0, zone: 'Praça Este', neighbors: ['east_courtyard_s', 'east_courtyard_n', 'east_ramp_foot', 'east_plaza_s', 'east_plaza_n'], isCover: true },
  { id: 'east_plaza_s', x: 39.5, y: 0, z: 14, zone: 'Praça Este', neighbors: ['east_courtyard_s', 'east_mid', 'east_ruin_s'], isCover: true },
  { id: 'east_plaza_n', x: 39.5, y: 0, z: -14, zone: 'Praça Este', neighbors: ['east_courtyard_n', 'east_mid', 'east_ruin_n'], isCover: true },
  { id: 'east_courtyard_n', x: 28.7, y: 0, z: -23.0, zone: 'Pátio Este', neighbors: ['red_east_gate', 'house_re_in', 'east_mid', 'roof_re', 'east_plaza_n'], isCover: true },

  // Red Side
  { id: 'house_rw_in', x: -17, y: 0, z: -18, zone: 'Armazém Norte-Oeste', neighbors: ['red_west_gate', 'ave_north', 'west_ramp_foot', 'lane_nw'], isCover: true },
  { id: 'house_re_in', x: 22, y: 0, z: -18, zone: 'Casa Norte-Este', neighbors: ['red_east_gate', 'ave_north', 'east_ramp_foot', 'east_courtyard_n'], isCover: true },
  { id: 'lane_nw', x: -8.5, y: 0, z: -21, zone: 'Avenida Norte', neighbors: ['red_west_gate', 'ave_north', 'ave_under_n', 'west_ramp_foot', 'house_rw_in'], isCover: true },
  { id: 'lane_ne', x: 3.5, y: 0, z: -21, zone: 'Avenida Norte', neighbors: ['red_east_gate', 'ave_north', 'underpass_north', 'ave_under_n'], isCover: true },
  { id: 'ave_north', x: 0, y: 0, z: -22, zone: 'Avenida Norte', neighbors: ['red_base', 'ave_under_n', 'house_rw_in', 'house_re_in', 'red_west_gate', 'red_east_gate', 'underpass_north', 'lane_nw', 'lane_ne'], isCover: true },
  { id: 'red_west_gate', x: -17, y: 0, z: -36, zone: 'Entrada Norte do Túnel', neighbors: ['red_base', 'tunnel_north', 'house_rw_in', 'ave_north', 'west_alley_n', 'lane_nw', 'secret_exit_lane'] },
  { id: 'red_east_gate', x: 18, y: 0, z: -35, zone: 'Rua Norte-Este', neighbors: ['red_base', 'house_re_in', 'ave_north', 'east_courtyard_n', 'underpass_north', 'lane_ne', 'east_ruin_n'] },
  { id: 'red_base', x: 0, y: 0, z: -44, zone: 'Base Vermelha', neighbors: ['ave_north', 'red_west_gate', 'red_east_gate'] },

  // Secret service passage (entry inside West Tunnel south -> exit west of
  // the red gate; reverse route works for red). Narrow, so bots only take
  // it when a flanker deliberately picks the far end (see botAI).
  { id: 'secret_entry', x: -35.4, y: 0, z: 20, zone: 'Passagem de Serviço', neighbors: ['tunnel_south', 'secret_mid_s'], isTunnel: true, isCover: true },
  { id: 'secret_mid_s', x: -35.4, y: 0, z: 6, zone: 'Passagem de Serviço', neighbors: ['secret_entry', 'secret_mid_n'], isTunnel: true, isCover: true },
  { id: 'secret_mid_n', x: -35.4, y: 0, z: -10, zone: 'Passagem de Serviço', neighbors: ['secret_mid_s', 'secret_north'], isTunnel: true, isCover: true },
  { id: 'secret_north', x: -35.4, y: 0, z: -26, zone: 'Passagem de Serviço', neighbors: ['secret_mid_n', 'secret_exit'], isTunnel: true, isCover: true },
  { id: 'secret_exit', x: -35.4, y: 0, z: -35.8, zone: 'Saída da Passagem', neighbors: ['secret_north', 'secret_exit_lane'], isCover: true },
  // Lane east from the exit, routed south of the industrial hangar pillar at (-23.2,-36)
  { id: 'secret_exit_lane', x: -23.2, y: 0, z: -33.4, zone: 'Saída da Passagem', neighbors: ['secret_exit', 'red_west_gate'] },

  // Abandoned ruin corners (east flank)
  { id: 'east_ruin_s', x: 38.6, y: 0, z: 28.6, zone: 'Oficina Abandonada', neighbors: ['east_plaza_s', 'blue_east_gate'], isCover: true },
  { id: 'east_ruin_n', x: 39, y: 0, z: -29, zone: 'Armazém em Ruínas', neighbors: ['east_plaza_n', 'red_east_gate'], isCover: true },
];
