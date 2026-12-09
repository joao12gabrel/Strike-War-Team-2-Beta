export type TeamId = 'blue' | 'red';
export type WeaponId = 'vk7' | 'm870' | 'awpx' | 'mpx9' | 'scarh' | 'bazuca' | 'faca';
export type GrenadeType = 'frag' | 'smoke';
export type DifficultyId = 'recruta' | 'tatico' | 'veterano';
/** equipas = 4v4 clássico (bots/online); sobrevivencia = ondas de bots, offline. */
export type GameModeId = 'equipas' | 'sobrevivencia';
// Sem fase de loading inicial: a app abre direto no menu ('title').
// O loading de entrada na partida é só um overlay (MatchLoadingScreen).
export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';
export type StanceType = 'standing' | 'crouching' | 'sprinting';
export type CameraPerspective = 'first' | 'third';
export type CrosshairColor = 'green' | 'cyan' | 'red' | 'yellow' | 'white';
export type CrosshairSize = 'small' | 'normal' | 'large';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface SmokeCloudZone {
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface BoxCollider {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  blocksBullets?: boolean;
  blocksMovement?: boolean;
  isCover?: boolean;
  label?: string;
}

export interface RampCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yStart: number; // height at start coordinate
  yEnd: number; // height at end coordinate
  xStart: number;
  xEnd: number;
  axis?: 'x' | 'z';
  zStart?: number;
  zEnd?: number;
}

export interface Waypoint {
  id: string;
  x: number;
  y: number;
  z: number;
  zone: string;
  neighbors: string[];
  isCover?: boolean;
  isTunnel?: boolean;
  isUnderpass?: boolean;
  isBridge?: boolean;
  isRooftop?: boolean;
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortLabel: string;
  role: string;
  magSize: number;
  fireInterval: number;
  reloadDuration: number;
  damage: number;
  headshotMult: number;
  pellets: number;
  spreadHip: number;
  spreadAds: number;
  adsFov: number;
  range: number;
  recoilKick: number;
  automatic: boolean;
  unlockCost: number;
  /** Só bazuca: foguetes de reserva por partida (sem reposição no respawn). */
  reservePerMatch?: number;
  /** Só bazuca: raio da explosão em área (m). */
  blastRadius?: number;
}

export interface ActorStats {
  id: string;
  name: string;
  team: TeamId;
  isPlayer: boolean;
  kills: number;
  deaths: number;
  assists?: number;
  headshots?: number;
  shotsFired?: number;
  shotsHit?: number;
  damageDealt: number;
  alive: boolean;
  hp: number;
  armor: number;
  shield?: number;
}

export interface RadioMessage {
  id: string;
  sender: string;
  team: TeamId;
  text: string;
  timestamp: number;
}

export interface KillFeedItem {
  id: string;
  killerName: string;
  killerTeam: TeamId;
  victimName: string;
  victimTeam: TeamId;
  weaponLabel: string;
  headshot: boolean;
  timestamp: number;
}

export interface HealthStationDef {
  id: string;
  x: number;
  y: number;
  z: number;
  label: string;
  /** Posto do meio do mapa (ponte): mais vida, cooldown mais longo, farol visível. */
  central?: boolean;
}

export interface ShieldPickupDef {
  id: string;
  x: number;
  y: number;
  z: number;
  label: string;
}

export interface ShieldPickupHud {
  id: string;
  label: string;
  x: number;
  z: number;
  ready: boolean;
  cooldownRemaining: number;
  distToPlayer: number;
}

export interface HealthStationHud {
  id: string;
  label: string;
  ready: boolean;
  cooldownRemaining: number;
  distToPlayer: number;
}

export interface MysteryChestDef {
  id: string;
  x: number;
  y: number;
  z: number;
  label: string;
}

export interface MysteryChestHud {
  id: string;
  label: string;
  x: number;
  z: number;
  ready: boolean;
  cooldownRemaining: number;
  distToPlayer: number;
}

export interface MinimapBlip {
  id: string;
  x: number;
  z: number;
  yaw: number;
  team: TeamId;
  isPlayer: boolean;
  alive: boolean;
  visibleToPlayer: boolean;
}

export type MapId = 'bairro_urbano' | 'complexo_industrial' | 'labirinto_noturno' | 'porto_docas' | 'vila_abandonada';

export interface HudSnapshot {
  hp: number;
  armor: number;
  /** Escudo de energia 0..50 (pickup/caixa), separado do colete. */
  shield: number;
  shieldMax: number;
  /** Encostado a cobertura estilo GTA. */
  inCover: boolean;
  coverLow: boolean;
  /** Há cobertura encostável ao alcance (botão contextual acende). */
  canCover: boolean;
  /** Prompt contextual (ex.: abrir caixa mistério), null = nenhum. */
  interactPrompt: string | null;
  /** Segundos restantes da arma temporária da caixa (0 = nenhuma). */
  tempWeaponSec: number;
  tempWeaponLabel: string | null;
  /** Zoom de mira ajustável 0.8..1.5 (persistido). */
  adsZoom: number;
  aimAssist: boolean;
  stamina: number;
  staminaExhausted: boolean;
  staminaCooldownRemaining: number;
  cameraPerspective: CameraPerspective;
  playerAlive: boolean;
  respawnTimer: number;
  spawnProtected: boolean;
  killStreak: number;
  streakBanner: string | null;
  medkitNotice: string | null;
  stance: StanceType;
  lean: -1 | 0 | 1;
  weaponId: WeaponId;
  unlockedWeapons: WeaponId[];
  grenadeType: GrenadeType;
  fragGrenades: number;
  smokeGrenades: number;
  currentMapId: MapId;
  tacticalPoints: number;
  ammoInMag: number;
  magSize: number;
  /** Reserva limitada (bazuca); null = munição infinita das outras armas. */
  reserveAmmo: number | null;
  isReloading: boolean;
  reloadProgress: number;
  adsActive: boolean;
  adsTargetDistance: number | null;
  grenadeCharge: number; // 0..1 while holding grenade throw
  grenadesThrown: number;
  blueScore: number;
  redScore: number;
  blueAlive: number;
  redAlive: number;
  timeRemainingSec: number;
  targetKills: number;
  playerYaw: number;
  nearestEnemyBearingDeg: number | null;
  hitMarkerTimer: number;
  hitMarkerHeadshot: boolean;
  damageFlashTimer: number;
  damageDirectionRad: number | null;
  inSmoke: boolean;
  currentZone: string;
  nearCoverSide: -1 | 0 | 1;
  healthStations: HealthStationHud[];
  mysteryChests: MysteryChestHud[];
  shieldPickups: ShieldPickupHud[];
  scoreboard: ActorStats[];
  minimapBlips: MinimapBlip[];
  radioFeed: RadioMessage[];
  killFeed: KillFeedItem[];
  isOnline: boolean;
  playerTeam: TeamId;
  /** Modo atual; campos survival* só têm significado em 'sobrevivencia'. */
  gameMode: GameModeId;
  survivalWave: number;
  survivalWavesCleared: number;
  survivalEnemiesAlive: number;
  /** Vivos + em fila de entrada desta onda. */
  survivalEnemiesRemaining: number;
  survivalWaveTotal: number;
  /** Segundos até à próxima onda (0 = onda a decorrer). */
  survivalIntermissionSec: number;
  crosshairColor: CrosshairColor;
  crosshairSize: CrosshairSize;
  crosshairDot: boolean;
}

export interface RoundStat {
  round: number;
  label: string;
  blueKills: number;
  redKills: number;
  playerKills: number;
  playerDeaths: number;
  accuracyPct: number;
  headshots: number;
}

export interface WeaponAccuracyStat {
  weaponId: WeaponId;
  label: string;
  shotsFired: number;
  shotsHit: number;
  kills: number;
}

export interface MatchMedal {
  id: 'mvp' | 'headhunter' | 'playmaker' | 'heavy_hitter';
  title: string;
  subtitle: string;
  winnerId: string;
  winnerName: string;
  winnerTeam: TeamId;
  isPlayer: boolean;
  metricLabel: string;
  bonusPoints: number;
}

export interface MatchSummary {
  winner: TeamId | 'draw';
  gameMode?: GameModeId;
  /** Sobrevivência: onda em que caíste / ondas limpas / inimigos derrotados. */
  survivalWave?: number;
  survivalWavesCleared?: number;
  survivalEnemiesDefeated?: number;
  blueScore: number;
  redScore: number;
  targetKills: number;
  durationSec: number;
  difficulty: DifficultyId;
  playerKills: number;
  playerDeaths: number;
  playerAssists?: number;
  playerShotsFired: number;
  playerShotsHit: number;
  playerHeadshots: number;
  playerDamageDealt: number;
  playerGrenadeKills: number;
  mysteryChestsOpened: number;
  pointsEarned: number;
  xpEarned?: number;
  roundStats: RoundStat[];
  weaponAccuracy: WeaponAccuracyStat[];
  medals?: MatchMedal[];
  scoreboard: ActorStats[];
}

export interface TacticalReviewResult {
  combatStyle: 'assault' | 'sniper' | 'flanker' | 'support';
  disciplineScore: number; // 0..1 normalized from rubric
  disciplineLabel: string;
  promoteDifficulty: boolean;
  promoteConfidence: number;
}
