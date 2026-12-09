import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { type FootstepSurface, ProceduralAudioEngine } from './audioEngine';
import {
  assignBotGoal,
  assignSupportAction,
  clearBotPathCache,
  type BotActorState,
  type BotPerceptionTarget,
  type BotRole,
  findNearestWaypoint,
  getDifficultyTuning,
  notifyBotAlert,
  notifyBotHeardShot,
  resetBotAIState,
  stepBotAI,
} from './botAI';
import {
  DEFAULT_LOADOUT,
  type CustomAccessoryId,
  killRewardBase,
  matchEndRewardBase,
  rewardPoints,
  type PlayerLoadout,
  type SoldierCharacterId,
  resolveSoldierPalette,
  savePlayerLoadout,
  type WeaponSkinId,
} from './customization';
import { MAP_CATALOG, type MapId } from './mapConfigs';
import {
  BLUE_SPAWNS,
  BRIDGE_DEF,
  HEALTH_STATIONS,
  MYSTERY_CHESTS,
  SHIELD_PICKUPS,
  PLAYER_SPAWN,
  RED_SPAWNS,
  STATIC_COLLIDERS,
  TUNNEL_DEF,
  UNDERPASS_DEF,
} from './mapData';
import { generateTacticalMapLayout } from './mapGenerator';
import {
  adsFovWithZoom,
  applyLayeredDamage,
  CENTER_HEALTH,
  CHEST_COOLDOWN_SEC,
  CHEST_INTERACT_RADIUS,
  CHEST_OPEN_CHANNEL_SEC,
  clampAdsZoom,
  chooseCoverPeekSide,
  findCoverSurface,
  rollMysteryReward,
  SHIELD_MAX,
  SHIELD_PICKUP_AMOUNT,
  SHIELD_PICKUP_COOLDOWN_SEC,
  SIDE_HEALTH,
  type ChestReward,
  type CoverSurface,
} from './pickups';
import {
  LocalBotTransport,
  type MatchTransport,
  type RoomMemberState,
  type SocketIORoomTransport,
} from './networkProtocol';
import { createMaterialBank, type MaterialBank } from './proceduralMaterials';
import {
  blindFireClear,
  calculateGrenadeBlastDamage,
  cameraBackDistance,
  checkMatchWinner,
  clampCoverTangentCoord,
  computeMatchAwards,
  coverBodyPeekOffset,
  coverCameraOffset,
  coverEdgeDistance,
  coverEyePeekOffset,
  coverMuzzlePoint,
  coverPeekRelativeSign,
  coverPeekSideSwitch,
  ensureCoverMuzzleClear,
  coverPeekShotClear,
  coverPeekShotOffset,
  coverRigYaw,
  coverSlideSpeed,
  coverWeaponClearance,
  crosshairTargetDistance,
  detectNearCoverSide,
  getZoneLabel,
  hasLineOfSight,
  muzzlePoint,
  raycastEnvironment,
  resolveFloorAndCeiling,
  resolveHorizontalCollision,
  safeLeanOffset,
  shotDirectionFromMuzzle,
  sortScoreboard,
  viewmodelLayout,
} from './rules';
import {
  animateSoldierRig,
  type ArticulatedSoldierRig,
  buildWeaponMesh,
  createArticulatedSoldier,
  gaitPhaseRate,
  triggerSoldierDeath,
  triggerSoldierHitReact,
  updateSoldierHudTag,
  weaponReachMeters,
} from './soldierModel';
import type {
  ActorStats,
  CameraPerspective,
  DifficultyId,
  GameModeId,
  GamePhase,
  GrenadeType,
  HealthStationHud,
  HudSnapshot,
  KillFeedItem,
  MatchSummary,
  MinimapBlip,
  MysteryChestHud,
  RadioMessage,
  ShieldPickupHud,
  RoundStat,
  SmokeCloudZone,
  StanceType,
  TeamId,
  Vec3,
  WeaponAccuracyStat,
  WeaponId,
} from './types';
import {
  BAZUCA_BLAST_RADIUS,
  BAZUCA_PROJECTILE_GRAVITY,
  BAZUCA_PROJECTILE_SPEED,
  BAZUCA_RESERVE_PER_MATCH,
  BAZUCA_SELF_DAMAGE_MULT,
  calculateDamageWithFalloff,
  getWeaponSpread,
  knifeDamage,
  KNIFE_RANGE,
  WEAPON_ORDER,
  WEAPONS,
} from './weapons';
import { buildNeighborhoodWorld, type WorldVisuals } from './worldBuilder';
import {
  isSurvivalWaveCleared,
  SURVIVAL_FIRST_WAVE_DELAY_SEC,
  SURVIVAL_INTERMISSION_SEC,
  SURVIVAL_POOL_SIZE,
  survivalEnduranceBonus,
  survivalKillPoints,
  survivalWaveConfig,
  survivalWeaponForSpawn,
} from './survival';

// 8 nomes: o 4v4 usa os 4 primeiros; a Sobrevivência usa o pool todo.
const BLUE_NAMES = ['RAFA', 'TIAGO', 'MIGUEL', 'DIAS', 'HUGO', 'NUNO', 'PEDRO', 'RUI'];
const RED_NAMES = ['KIKO', 'BRUNO', 'DUARTE', 'VITOR', 'ANDRÉ', 'FÁBIO', 'GONÇALO', 'IVO'];

// Credible ground speeds (m/s). Was: walk 6.2 / sprint 9.4 / crouch 3.8 —
// faster than a real sprint with kit, which made strafing feel floaty.
// Now: walk is a brisk tactical jog, sprint is a hard run that still
// crosses the map fast, crouch is a slow stalk. Server anti-teleport
// ceiling is set coherently above MOVE_SPRINT (see server.ts).
const MOVE_WALK = 5.2;
const MOVE_SPRINT = 7.6;
const MOVE_CROUCH = 2.7;
const MOVE_EXHAUSTED = 4.4;
const BOT_BASE_SPEED = 4.8; // x AI multiplier: walk 4.4 / sprint 6.1 / crouch 3.0

interface ActiveGrenade {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuse: number;
  maxFuse: number;
  trailTimer: number;
  grenadeType: GrenadeType;
  ownerId: string;
  ownerTeam: TeamId;
  group: THREE.Group;
  fragVisual: THREE.Group;
  smokeVisual: THREE.Group;
  fuseLedMat: THREE.MeshBasicMaterial;
}

interface ActiveRocket {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  travelled: number;
  trailTimer: number;
  ownerId: string;
  ownerTeam: TeamId;
  /** Visual de outro jogador online: explode em FX, dano vem do servidor. */
  isRemoteVisual: boolean;
  group: THREE.Group;
  flameMat: THREE.MeshBasicMaterial;
}

interface ExplosionFx {
  active: boolean;
  age: number;
  duration: number;
  scale: number;
  fireball: THREE.Mesh;
  fireballMat: THREE.MeshBasicMaterial;
  shockwave: THREE.Mesh;
  shockwaveMat: THREE.MeshBasicMaterial;
  light: THREE.PointLight;
}

interface ActiveSmokeCloud {
  active: boolean;
  x: number;
  y: number;
  z: number;
  life: number;
  maxLife: number;
  radius: number;
  group: THREE.Group;
  puffs: THREE.Mesh[];
  puffMat: THREE.MeshStandardMaterial;
}

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  gravity: number;
  /** Floor restitution 0..1 (casings/debris bounce, smoke/dust = 0). */
  bounce: number;
  color: THREE.Color;
}

interface PooledDustPuff {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
}

interface PooledImpactDecal {
  active: boolean;
  age: number;
  maxLife: number;
  group: THREE.Group;
  holeMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
}

interface PooledTracer {
  active: boolean;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

interface PooledWorldFlash {
  active: boolean;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

export interface OnlineMatchConfig {
  transport: SocketIORoomTransport;
  roomCode: string;
  selfMemberId: string;
  selfTeam: TeamId;
  isHost: boolean;
  fillWithBots: boolean;
  members: RoomMemberState[];
}

interface RemotePlayerActor {
  id: string;
  name: string;
  team: TeamId;
  camo: PlayerLoadout['soldierCamo'];
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  yaw: number;
  targetYaw: number;
  pitch: number;
  targetPitch: number;
  crouching: boolean;
  sprinting: boolean;
  lean: -1 | 0 | 1;
  weaponId: WeaponId;
  reloading: boolean;
  alive: boolean;
  hp: number;
  armor: number;
  shield: number;
  kills: number;
  deaths: number;
  assists: number;
  headshots: number;
  shotsFired: number;
  shotsHit: number;
  damageDealt: number;
  rig: ArticulatedSoldierRig;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMatchEnd: (summary: MatchSummary) => void;
}

const fwdX0 = (yaw: number) => -Math.sin(yaw);
const fwdZ0 = (yaw: number) => -Math.cos(yaw);
const rightX0 = (yaw: number) => Math.cos(yaw);
const rightZ0 = (yaw: number) => -Math.sin(yaw);

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private audio = new ProceduralAudioEngine();
  private transport: MatchTransport = new LocalBotTransport();
  private onlineConfig: OnlineMatchConfig | null = null;
  private onlineUnsubs: Array<() => void> = [];
  private remotePlayers = new Map<string, RemotePlayerActor>();
  private netSeq = 0;
  private netStateAccum = 0;
  private botSnapAccum = 0;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private mats!: MaterialBank;
  private worldVisuals!: WorldVisuals;
  private isSoftwareGl = false;
  private currentMapId: MapId = 'bairro_urbano';
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private muzzleFlashLight!: THREE.PointLight;

  private frameId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;
  private resizeTimers: number[] = [];
  private contextLost = false;
  private lastViewportW = 0;
  private lastViewportH = 0;
  // Transição suave 1.ª<->3.ª pessoa e câmara ao ombro estabilizada.
  private cameraBlend = 0; // 0=1.ª, 1=3.ª
  private thirdCamPos = new THREE.Vector3();
  private thirdCamInit = false;
  private thirdBackSmooth = 3.15;
  private thirdShoulderSmooth = 0.82;
  // Qualidade automática por FPS: 0=alta, 1=média, 2=baixa (histerese p/ não oscilar)
  private qualityTier = 0;
  private fpsAccumTime = 0;
  private fpsAccumFrames = 0;
  private qualityCooldown = 4; // segundos antes da 1.ª avaliação (arranque/menus)
  private goodWindows = 0;
  private clock = new THREE.Clock();
  private hudEmitAccum = 0;
  private phase: GamePhase = 'title';
  private difficulty: DifficultyId = 'tatico';
  private gameMode: GameModeId = 'equipas';
  // Sobrevivência: onda atual/limpas, fila de entrada, pausas e pool.
  private survivalWave = 0;
  private survivalWavesCleared = 0;
  private survivalQueued = 0;
  private survivalWaveTotal = 0;
  private survivalSpawnIndex = 0;
  private survivalSpawnTimer = 0;
  private survivalIntermissionTimer = 0;
  private survivalHuntTimer = 0;
  private survivalGameOverTimer = 0;
  private survivalDefeated = 0;
  /** Bots do pool que já entraram alguma vez (placar/minimapa/corpos). */
  private survivalDeployedIds = new Set<string>();
  private survivalBotMaxHp = new Map<string, number>();
  private targetKills = 25;
  private matchDurationSec = 300;
  private timeRemainingSec = 300;
  private matchElapsedSec = 0;
  private hitstopTimer = 0;
  private cameraTrauma = 0;
  private camPunchPitch = 0;
  private camPunchYaw = 0;
  private camPunchRoll = 0;
  private vmPunchZ = 0;
  private vmPunchPitch = 0;
  private vmPunchYaw = 0;
  private vmPunchRoll = 0;
  private fovKick = 0;

  // Player state
  private player = {
    team: 'blue' as TeamId,
    x: PLAYER_SPAWN.x,
    y: 0,
    z: PLAYER_SPAWN.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    hp: 100,
    armor: 60,
    shield: 0,
    alive: true,
    respawnTimer: 0,
    deathPos: null as { x: number; y: number; z: number; yaw: number } | null,
    spawnShieldTimer: 2.0,
    grounded: true,
    /** Explosion/bullet knockback velocity, decays with ground friction. */
    kx: 0,
    kz: 0,
    crouching: false,
    sprinting: false,
    stamina: 100,
    staminaExhausted: false,
    staminaCooldownRemaining: 0,
    lean: 0 as -1 | 0 | 1,
    currentLeanOffset: 0,
    weaponId: 'vk7' as WeaponId,
    grenadeType: 'frag' as GrenadeType,
    fragGrenades: 5,
    smokeGrenades: 2,
    magAmmo: {
      vk7: WEAPONS.vk7.magSize,
      m870: WEAPONS.m870.magSize,
      awpx: WEAPONS.awpx.magSize,
      mpx9: WEAPONS.mpx9.magSize,
      scarh: WEAPONS.scarh.magSize,
      bazuca: WEAPONS.bazuca.magSize,
      faca: 0,
    } as Record<WeaponId, number>,
    bazucaReserve: BAZUCA_RESERVE_PER_MATCH,
    isReloading: false,
    reloadTimer: 0,
    fireCooldown: 0,
    adsActive: false,
    recoilPitch: 0,
    footstepTimer: 0,
    walkBobPhase: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    killStreak: 0,
    lastKillTime: -100,
    streakBanner: null as string | null,
    streakBannerTimer: 0,
    medkitNotice: null as string | null,
    medkitNoticeTimer: 0,
    shotsFired: 0,
    shotsHit: 0,
    headshots: 0,
    damageDealt: 0,
    grenadeKills: 0,
    hitMarkerTimer: 0,
    hitMarkerHeadshot: false,
    damageFlashTimer: 0,
    damageDirectionRad: null as number | null,
    grenadesThrown: 0,
  };

  private cameraPerspective: CameraPerspective = 'first';
  // Cobertura GTA: superfície encostada + espreitar (0..1) e lado do peek.
  private cover: (CoverSurface & { peek: number; peekSide: -1 | 1; peekLocked: boolean }) | null = null;
  private coverCandidate: CoverSurface | null = null;
  private coverSnap: { x: number; z: number } | null = null;
  private coverSnapTimer = 0;
  /** Vista anterior à cobertura: GTA passa a 3.ª pessoa em cobertura e
   *  regressa à vista que tinhas ao sair. Null = já estavas em 3.ª. */
  private preCoverPerspective: CameraPerspective | null = null;
  /** Blind fire (disparar sem mirar em cobertura): só o braço/arma
   *  sai por cima/à volta; cabeça e corpo ficam protegidos. */
  private blindFireBlend = 0;
  /** Blind fire pedido a meio de parede alta: fica pendente (sem gastar
   *  munição na parede) enquanto o corpo desliza para o canto; dispara
   *  assim que a arma passa o canto, se o gatilho continuar premido. */
  private pendingBlindFireTimer = 0;
  // Caixa mistério: abertura com canal curto (cancelável ao afastar/morrer).
  private pendingChest: { id: string; timer: number } | null = null;
  private chestPromptId: string | null = null;
  // Arma temporária da caixa (expira / perde-se ao morrer; sem desbloqueio).
  private tempWeapon: { id: WeaponId; expiresAt: number; prevWeapon: WeaponId } | null = null;
  private shieldPickupTimers = new Map<string, number>();
  // Acessibilidade/mira: assistência leve desligável + zoom ADS persistido (App).
  private aimAssistEnabled = true;
  private adsZoom = 1;
  private localPlayerRig: ArticulatedSoldierRig | null = null;
  private mysteryChestTimers = new Map<string, number>();
  private mysteryChestsOpened = 0;
  private matchPointsEarned = 0;
  private weaponStats: Record<WeaponId, { shotsFired: number; shotsHit: number; kills: number }> = {
    vk7: { shotsFired: 0, shotsHit: 0, kills: 0 },
    m870: { shotsFired: 0, shotsHit: 0, kills: 0 },
    awpx: { shotsFired: 0, shotsHit: 0, kills: 0 },
    mpx9: { shotsFired: 0, shotsHit: 0, kills: 0 },
    scarh: { shotsFired: 0, shotsHit: 0, kills: 0 },
    bazuca: { shotsFired: 0, shotsHit: 0, kills: 0 },
    faca: { shotsFired: 0, shotsHit: 0, kills: 0 },
  };
  private roundBuckets: Array<{
    round: number;
    label: string;
    blueKills: number;
    redKills: number;
    playerKills: number;
    playerDeaths: number;
    shotsFired: number;
    shotsHit: number;
    headshots: number;
  }> = [];

  // Input states
  private keys = new Set<string>();
  private joyMove = { x: 0, y: 0 };
  private touchFiring = false;
  private mouseFiring = false;
  private grenadeCharging = false;
  private grenadeCharge = 0;
  private grenadeChargeStartTime = 0;
  private lookSensitivityX = 1.35;
  private lookSensitivityY = 1.05;
  /**
   * Rotação de toque ainda por aplicar (rad). O arrastar do dedo chega
   * em rajadas irregulares; aplicar tudo de uma vez dá jitter. Guardar e
   * libertar com damping rápido (λ=34, ~30 ms) suaviza sem atraso
   * percetível — a mira continua a seguir o dedo.
   */
  private pendingLookYaw = 0;
  private pendingLookPitch = 0;
  /** Histerese do sprint por joystick: liga a 0,78, só desliga a 0,68. */
  private joySprintLatch = false;
  private loadout: PlayerLoadout = { ...DEFAULT_LOADOUT };
  private rightGloveMat!: THREE.MeshStandardMaterial;

  // First-person viewmodel & grenade throw rig
  private viewmodelRoot = new THREE.Group();
  private viewmodelWeapons!: Record<WeaponId, THREE.Group>;
  private vmRightHand!: THREE.Mesh;
  private vmLeftHand!: THREE.Mesh;
  private vmRightForearm!: THREE.Group;
  private vmLeftForearm!: THREE.Group;
  private muzzleFlashMesh!: THREE.Mesh;
  private muzzleFlashTimer = 0;
  private weaponDrawTimer = 0;
  /** 0..1 progresso do golpe de faca em 1.ª pessoa (animação). */
  private knifeSwingTimer = 0;
  private knifeHeavySwing = false;
  private botKnifeRestore = new Map<string, { until: number; prev: WeaponId }>();
  private lookSwayX = 0;
  private lookSwayY = 0;
  // Viewmodel landing-dip spring + air/strafe sway blends (animation only)
  private vmLandDip = 0;
  private vmLandDipVel = 0;
  private vmAirBlend = 0;
  private vmStrafeSway = 0;
  /** Smoothed 0..1 muzzle-vs-wall proximity for the viewmodel raise. */
  private vmWallClearance = 0;
  /** Jump anticipation: 80 ms knee-load dip before takeoff (vy stays 7.5). */
  private jumpPrepTimer = 0;
  private jumpQueued = false;
  /** Per-bot knockback velocity (explosions shove bots like the player). */
  private botKnockback = new Map<string, { x: number; z: number }>();
  private lastFootstepStep = 0;
  private heldGrenadeRoot = new THREE.Group();
  private heldFragVisual!: THREE.Group;
  private heldSmokeVisual!: THREE.Group;
  private grenadeThrowSwingTimer = 0;
  private grenadeArcLine!: THREE.Line;
  private grenadeArcMat!: THREE.LineBasicMaterial;
  private grenadeArcPositions = new Float32Array(22 * 3);
  private grenadeLandingRing!: THREE.Mesh;
  private grenadeLandingRingMat!: THREE.MeshBasicMaterial;

  // Bots & Rigs
  private bots: BotActorState[] = [];
  private botRigs = new Map<string, ArticulatedSoldierRig>();

  // Match scores & feeds
  private blueScore = 0;
  private redScore = 0;
  private radioFeed: RadioMessage[] = [];
  private killFeed: KillFeedItem[] = [];
  private msgSeq = 0;
  private lastRadioChirpTime = -10;

  // Pooled projectiles, explosions, smoke clouds, health stations & radio replies
  private grenades: ActiveGrenade[] = [];
  private rockets: ActiveRocket[] = [];
  private explosions: ExplosionFx[] = [];
  private smokeClouds: ActiveSmokeCloud[] = [];
  private healthStationTimers = new Map<string, number>();
  private recentDamagers = new Map<string, Map<string, { time: number; team: TeamId; name: string; damage: number }>>();
  private pendingRadioReplies: Array<{ dueTime: number; sender: string; team: TeamId; text: string }> = [];
  /** Último tiro de cada ator (perceção: ameaça a disparar) e último apoio
   *  de equipa atribuído por rádio, para não haver spam de respostas. */
  private actorLastShotTime = new Map<string, number>();
  private lastTeamSupportTime: Record<TeamId, number> = { blue: -100, red: -100 };

  /** Tiros são ouvidos pelos bots inimigos próximos (posição aproximada). */
  private notifyBotsHeardShot(pos: Vec3, shooterTeam: TeamId, loudness = 1): void {
    for (const bot of this.bots) {
      notifyBotHeardShot(bot, pos, shooterTeam, this.matchElapsedSec, loudness);
    }
  }
  private particles: PooledParticle[] = [];
  private particleMesh!: THREE.InstancedMesh;
  private dustPuffs: PooledDustPuff[] = [];
  private impactDecals: PooledImpactDecal[] = [];
  private nextImpactDecalIdx = 0;
  private tracers: PooledTracer[] = [];
  private worldFlashes: PooledWorldFlash[] = [];

  // Pre-allocated math scratch (Zero GC in loop)
  private readonly _v1 = new THREE.Vector3();
  private readonly _v2 = new THREE.Vector3();
  private readonly _v3 = new THREE.Vector3();
  private readonly _mat4 = new THREE.Matrix4();
  private readonly _quat = new THREE.Quaternion();
  private readonly _scale = new THREE.Vector3();
  private flyoverAngle = 0.25;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.initRendererAndScene();
    this.initViewmodel();
    this.initLocalPlayerRig();
    this.initPools();
    this.spawnAllBots();
    this.bindEvents();
    this.pushRadio('RAFA', 'blue', 'Equipa pronta. Mantém os olhos abertos.');
    this.startLoop();
  }

  private detectSoftwareWebGL(): boolean {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  }

  private initRendererAndScene(): void {
    this.isSoftwareGl = this.detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    const coarseTouch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    this.qualityTier = coarseTouch ? 1 : 0;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 0.65 : this.pixelRatioForTier());
    // updateStyle=false: o CSS manda no tamanho visual (100% do contentor);
    // setSize com estilo em px deixava o canvas com o tamanho antigo após
    // fullscreen/rotação quando o resize chegava atrasado -> faixas/tela preta.
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight, false);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.position = 'absolute';
    this.renderer.domElement.style.inset = '0';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);
    window.requestAnimationFrame(() => {
      if (!this.disposed) this.onResize();
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x282136);
    this.scene.fog = new THREE.FogExp2(0x3a2d3e, 0.0068);

    const aspect = (this.container.clientWidth || window.innerWidth) / Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(72, aspect, 0.05, 320);
    this.scene.add(this.camera);

    // Mandatory studio environment reflection (RoomEnvironment) on hardware GPUs
    if (!this.isSoftwareGl) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environmentIntensity = 0.75;
      pmrem.dispose();
    }

    // Warm sunset directional key + cool twilight hemisphere fill
    this.hemiLight = new THREE.HemisphereLight(0x8b9bd4, 0x4a382c, this.isSoftwareGl ? 1.35 : 1.12);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffb470, 1.95);
    this.sunLight.position.set(28, 40, -52);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const shadowSize = this.isSoftwareGl ? 1024 : this.qualityTier === 0 ? 2048 : this.qualityTier === 1 ? 1536 : 1024;
    this.sunLight.shadow.mapSize.width = shadowSize;
    this.sunLight.shadow.mapSize.height = shadowSize;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 165;
    this.sunLight.shadow.camera.left = -52;
    this.sunLight.shadow.camera.right = 52;
    this.sunLight.shadow.camera.top = 62;
    this.sunLight.shadow.camera.bottom = -62;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.022;
    this.sunLight.shadow.radius = 2.5;
    this.scene.add(this.sunLight);

    // Cool opposite rim/fill directional light for crisp 3D edge separation
    this.rimLight = new THREE.DirectionalLight(0x7dd3fc, this.isSoftwareGl ? 0.35 : 0.62);
    this.rimLight.position.set(-28, 22, 48);
    this.scene.add(this.rimLight);

    // Dynamic muzzle flash point light
    this.muzzleFlashLight = new THREE.PointLight(0xffb454, 0, 12, 1.7);
    this.scene.add(this.muzzleFlashLight);

    this.mats = createMaterialBank(this.renderer, this.isSoftwareGl);
    this.worldVisuals = buildNeighborhoodWorld(this.scene, this.mats, this.isSoftwareGl, this.currentMapId);
    const initialMap = generateTacticalMapLayout(Date.now(), this.currentMapId);
    STATIC_COLLIDERS.length = 0;
    clearBotPathCache();
    STATIC_COLLIDERS.push(...initialMap.props);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private getSkinForWeapon(wId: WeaponId): WeaponSkinId {
    if (wId === 'm870') return this.loadout.m870Skin ?? 'padrao';
    if (wId === 'awpx') return this.loadout.awpxSkin ?? 'padrao';
    if (wId === 'mpx9') return this.loadout.mpx9Skin ?? 'padrao';
    if (wId === 'scarh') return this.loadout.scarhSkin ?? 'padrao';
    if (wId === 'bazuca') return this.loadout.bazucaSkin ?? 'padrao';
    return this.loadout.vk7Skin ?? 'padrao';
  }

  private initLocalPlayerRig(): void {
    if (this.localPlayerRig) {
      this.scene.remove(this.localPlayerRig.root);
      this.localPlayerRig.dispose();
    }
    this.localPlayerRig = createArticulatedSoldier(
      this.player.team,
      this.mats.shadowDiscTexture,
      this.loadout.soldierCamo,
      undefined,
      this.loadout.playerFaction,
      {
        // Online usa o personagem gratuito escolhido/criado; offline a base da loja.
        characterId: this.onlineConfig
          ? (this.loadout.unlockedCharacters?.includes(this.loadout.onlineCharacterId) ||
              ['operador_alpha', 'capitao_ramos', 'alien_zorvax', 'robo_nucleo9', 'peixe_barbatanas'].includes(this.loadout.onlineCharacterId)
              ? this.loadout.onlineCharacterId
              : this.loadout.characterId)
          : this.loadout.characterId,
        outfitStyle: this.loadout.outfitStyle,
        headgearId: this.loadout.headgearId,
        weaponSkinId: this.getSkinForWeapon(this.player.weaponId),
        attachments: this.loadout.attachments,
        customAppearance: this.loadout.customAppearance,
      },
    );
    this.localPlayerRig.root.visible = false;
    this.scene.add(this.localPlayerRig.root);
  }

  private initViewmodel(): void {
    this.viewmodelWeapons = {
      vk7: buildWeaponMesh('vk7', this.loadout.vk7Skin, this.loadout.attachments),
      m870: buildWeaponMesh('m870', this.loadout.m870Skin ?? 'padrao', this.loadout.attachments),
      awpx: buildWeaponMesh('awpx', this.loadout.awpxSkin, this.loadout.attachments),
      mpx9: buildWeaponMesh('mpx9', this.loadout.mpx9Skin ?? 'padrao', this.loadout.attachments),
      scarh: buildWeaponMesh('scarh', this.loadout.scarhSkin ?? 'padrao', this.loadout.attachments),
      bazuca: buildWeaponMesh('bazuca', this.loadout.bazucaSkin ?? 'padrao', this.loadout.attachments),
      faca: buildWeaponMesh('faca', 'padrao'),
    };
    this.viewmodelWeapons.m870.visible = false;
    this.viewmodelWeapons.awpx.visible = false;
    this.viewmodelWeapons.mpx9.visible = false;
    this.viewmodelWeapons.scarh.visible = false;
    this.viewmodelWeapons.bazuca.visible = false;
    this.viewmodelWeapons.faca.visible = false;

    const sleevePalette = resolveSoldierPalette(
      this.player.team,
      this.loadout.playerFaction,
      this.loadout.soldierCamo,
    );
    // Luva/manga em tons táticos escuros: a cor viva da equipa (azul/
    // vermelho berrante) em 1.ª pessoa lia-se como tubos de plástico.
    const tacticalSleeve = new THREE.Color(sleevePalette.primaryHex)
      .lerp(new THREE.Color(0x1e242b), 0.9);
    this.rightGloveMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.8 });
    const fingerMat = new THREE.MeshStandardMaterial({ color: 0x171920, roughness: 0.85 });
    // Luvas com dedos: palma + 4 dedos enrolados e polegar, para se ler
    // "mão a segurar" em vez de uma esfera colada à arma.
    // side: +1 mão direita (punho), -1 mão esquerda (guarda-mão). Os
    // dedos enrolam em sentidos opostos — antes as duas mãos eram a
    // mesma peça e a esquerda lia-se atravessada no guarda-mão.
    const makeGlove = (mat: THREE.Material, side: 1 | -1): THREE.Mesh => {
      const grip = side > 0;
      // Mão com VOLUME realista (antes fininha, parecia palito nas fotos
      // do João): palma larga e alta a envolver o punho/guarda-mão,
      // dorso com placa acolchoada, dedos grossos com duas falanges
      // enroladas e polegar forte do outro lado.
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 12), mat);
      palm.scale.set(0.92, 1.02, 1.42);
      const fingerGeo = new THREE.CapsuleGeometry(0.0165, 0.04, 4, 10);
      const tipGeo = new THREE.CapsuleGeometry(0.014, 0.026, 4, 10);
      // Direita: dedos enrolam à volta do punho, pontas para a esquerda.
      // Esquerda: palma sob o guarda-mão, dedos sobem pelo lado direito.
      const fingerSide = grip ? -1 : 1;
      for (let i = 0; i < 4; i++) {
        const f = new THREE.Mesh(fingerGeo, fingerMat);
        f.position.set(fingerSide * (0.036 - i * 0.005), -0.048, -0.045 + i * 0.03);
        f.rotation.set(grip ? 0.5 : 1.15, 0, fingerSide * 1.25);
        palm.add(f);
        const tip = new THREE.Mesh(tipGeo, fingerMat);
        tip.position.set(fingerSide * (0.052 - i * 0.005), -0.026, -0.045 + i * 0.03);
        tip.rotation.set(grip ? 0.2 : 0.7, 0, fingerSide * 0.45);
        palm.add(tip);
      }
      // Polegar do lado oposto aos dedos, ao longo da arma.
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.042, 4, 10), fingerMat);
      thumb.position.set(-fingerSide * 0.042, -0.014, grip ? -0.012 : 0.036);
      thumb.rotation.set(0.9, 0, fingerSide * 0.7);
      palm.add(thumb);
      // Dorso acolchoado + nós dos dedos: lê-se luva tática, não esfera.
      const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.028, 0.11), fingerMat);
      knuckle.position.set(0, 0.048, -0.006);
      knuckle.rotation.x = 0.12;
      palm.add(knuckle);
      const backPlate = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), mat);
      backPlate.scale.set(0.95, 0.55, 1.35);
      backPlate.position.set(0, 0.038, 0.028);
      palm.add(backPlate);
      // Pulso: liga a palma à manga sem estrangulamento fino.
      const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.046, 0.07, 12), mat);
      wrist.position.set(0, -0.028, 0.075);
      wrist.rotation.x = 1.05;
      palm.add(wrist);
      return palm;
    };
    const rightHand = makeGlove(this.rightGloveMat, 1);
    this.vmRightHand = rightHand;
    rightHand.position.set(0.025, -0.095, 0.115);
    rightHand.rotation.set(0.15, 0.18, -0.32); // palma contra o punho inclinado
    const leftHand = makeGlove(fingerMat, -1);
    this.vmLeftHand = leftHand;
    leftHand.position.set(-0.035, -0.075, -0.24);
    leftHand.rotation.set(-0.1, -0.12, 0.28); // palma sob o guarda-mão

    // Braços proporcionais em metros reais (a escala do viewmodel é
    // ~0,85, não 0,47): antebraço punho->cotovelo ~0,28 m e braço
    // cotovelo->fora de quadro ~0,33 m, manga tapered com juntas
    // esféricas (sem tampas de tubo nem estrangulamento no pulso).
    // Saem pelo fundo/lado do ecrã, centro livre, sem cortes visíveis.
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: tacticalSleeve,
      roughness: 0.92,
    });
    const makeArm = (side: 1 | -1): THREE.Group => {
      const arm = new THREE.Group();
      // Relativo à mão (grupo posicionado no punho/guarda-mão).
      const wrist = new THREE.Vector3(side * 0.015, -0.035, 0.055);
      const elbow = new THREE.Vector3(
        side * (side > 0 ? 0.155 : 0.17),
        -0.285,
        side > 0 ? 0.19 : 0.23,
      );
      const exit = new THREE.Vector3(
        side * (side > 0 ? 0.29 : 0.32),
        -0.59,
        side > 0 ? 0.33 : 0.38,
      );
      const segment = (a: THREE.Vector3, b: THREE.Vector3, r1: number, r2: number, mat: THREE.Material) => {
        const dir = b.clone().sub(a);
        const len = dir.length();
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, len, 16), mat);
        mesh.position.copy(a).add(b).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        return mesh;
      };
      const joint = (at: THREE.Vector3, r: number, mat: THREE.Material) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), mat);
        m.position.copy(at);
        m.scale.set(1, 0.92, 1.08);
        return m;
      };
      // Antebraço com músculo: mais grosso a meio, afina no pulso.
      const foreMid = wrist.clone().lerp(elbow, 0.45);
      arm.add(segment(wrist, foreMid, 0.044, 0.056, sleeveMat));
      arm.add(segment(foreMid, elbow, 0.056, 0.05, sleeveMat));
      arm.add(joint(foreMid, 0.056, sleeveMat));
      // Braço/manga superior mais larga até sair de quadro.
      arm.add(segment(elbow, exit, 0.054, 0.072, sleeveMat));
      arm.add(joint(elbow, 0.058, sleeveMat));
      arm.add(joint(wrist, 0.045, sleeveMat));
      // Punho da manga + velcro junto à luva.
      arm.add(segment(wrist.clone().lerp(elbow, 0.06), wrist.clone().lerp(elbow, 0.3), 0.049, 0.054, fingerMat));
      // Dobra de tecido junto ao cotovelo (quebra a leitura de tubo).
      arm.add(segment(elbow.clone().lerp(exit, 0.08), elbow.clone().lerp(exit, 0.22), 0.062, 0.06, sleeveMat));
      const elbowPad = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), fingerMat);
      elbowPad.position.copy(elbow).add(new THREE.Vector3(side * 0.012, -0.018, 0.02));
      elbowPad.scale.set(1, 0.8, 1.1);
      arm.add(elbowPad);
      return arm;
    };
    const rightForearm = makeArm(1);
    this.vmRightForearm = rightForearm;
    const leftForearm = makeArm(-1);
    this.vmLeftForearm = leftForearm;

    // Clarão de boca do cano bem visível em 1.ª pessoa: cone aditivo a sair
    // da ponta da arma (antes era uma esfera minúscula de 32 ms que quase
    // não se via). Curto e deslocado para a direita/baixo com a arma, por
    // isso não tapa a mira nem os tiros seguintes.
    const flashGeo = new THREE.ConeGeometry(0.085, 0.36, 8, 1, true);
    flashGeo.rotateX(-Math.PI / 2);
    flashGeo.translate(0, 0, -0.18);
    this.muzzleFlashMesh = new THREE.Mesh(
      flashGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffc65c,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    this.muzzleFlashMesh.scale.set(1, 1, 1);
    this.muzzleFlashMesh.position.set(0, 0.02, -0.62);
    this.muzzleFlashMesh.visible = false;

    this.viewmodelRoot.add(
      this.viewmodelWeapons.vk7,
      this.viewmodelWeapons.m870,
      this.viewmodelWeapons.awpx,
      this.viewmodelWeapons.mpx9,
      this.viewmodelWeapons.scarh,
      this.viewmodelWeapons.bazuca,
      rightHand,
      leftHand,
      rightForearm,
      leftForearm,
      this.muzzleFlashMesh,
    );
    this.viewmodelRoot.scale.setScalar(0.85);
    this.viewmodelRoot.position.set(0.13, -0.19, -0.59);
    // Viewmodel completo sem cortes: desenha por cima da parede próxima
    // (antes a arma/braços eram cortados pela geometria ao encostar).
    this.viewmodelRoot.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.renderOrder = 999;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) { m.depthTest = false; m.depthWrite = false; }
      }
    });
    this.camera.add(this.viewmodelRoot);

    // Held first-person grenade model (shown when pulling pin / swinging throw)
    const heldFrag = this.buildGrenadeModel('frag');
    const heldSmoke = this.buildGrenadeModel('smoke');
    this.heldFragVisual = heldFrag.fragVisual;
    this.heldSmokeVisual = heldSmoke.smokeVisual;
    this.heldFragVisual.visible = true;
    this.heldSmokeVisual.visible = true;
    this.heldGrenadeRoot.add(this.heldFragVisual, this.heldSmokeVisual);
    this.heldGrenadeRoot.scale.setScalar(0.58);
    this.heldGrenadeRoot.position.set(-0.20, -0.22, -0.46);
    this.heldGrenadeRoot.visible = false;
    this.camera.add(this.heldGrenadeRoot);

    // Grenade trajectory arc preview line + impact landing target ring
    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', new THREE.BufferAttribute(this.grenadeArcPositions, 3));
    this.grenadeArcMat = new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.9 });
    this.grenadeArcLine = new THREE.Line(arcGeo, this.grenadeArcMat);
    this.grenadeArcLine.visible = false;
    this.grenadeArcLine.frustumCulled = false;
    this.scene.add(this.grenadeArcLine);

    this.grenadeLandingRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    this.grenadeLandingRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.52, 24), this.grenadeLandingRingMat);
    this.grenadeLandingRing.rotation.x = -Math.PI / 2;
    this.grenadeLandingRing.visible = false;
    this.scene.add(this.grenadeLandingRing);
  }

  private buildGrenadeModel(kind: GrenadeType): {
    root: THREE.Group;
    fragVisual: THREE.Group;
    smokeVisual: THREE.Group;
    fuseLedMat: THREE.MeshBasicMaterial;
  } {
    const root = new THREE.Group();
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.72 });
    const spoonMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.8 });
    const fuseLedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    // M67 Frag Visual
    const fragVisual = new THREE.Group();
    const fragBodyMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.55, metalness: 0.32 });
    const fragBandMat = new THREE.MeshStandardMaterial({ color: 0x29410c, roughness: 0.65, metalness: 0.25 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), fragBodyMat);
    body.scale.set(1, 1.15, 1);
    const eqBand = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.122, 0.04, 10), fragBandMat);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.055, 8), metalMat);
    neck.position.y = 0.135;
    const spoon = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.13, 0.018), spoonMat);
    spoon.position.set(0.052, 0.08, 0);
    spoon.rotation.z = -0.22;
    const pinRing = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.005, 6, 12), spoonMat);
    pinRing.position.set(-0.04, 0.145, 0);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), fuseLedMat);
    led.position.set(0, 0.168, 0);
    fragVisual.add(body, eqBand, neck, spoon, pinRing, led);

    // M18 Smoke Canister Visual
    const smokeVisual = new THREE.Group();
    const canMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.52, metalness: 0.45 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.45, metalness: 0.2 });
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.26, 10), canMat);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.055, 10), stripeMat);
    stripe.position.y = 0.03;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.068, 0.04, 10), metalMat);
    cap.position.y = 0.145;
    smokeVisual.add(can, stripe, cap);

    fragVisual.visible = kind === 'frag';
    smokeVisual.visible = kind === 'smoke';
    root.add(fragVisual, smokeVisual);
    return { root, fragVisual, smokeVisual, fuseLedMat };
  }

  private initPools(): void {
    // Detailed 3D Grenade pool (8)
    for (let i = 0; i < 8; i++) {
      const built = this.buildGrenadeModel('frag');
      built.root.visible = false;
      this.scene.add(built.root);
      this.grenades.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        fuse: 0,
        maxFuse: 2.05,
        trailTimer: 0,
        grenadeType: 'frag',
        ownerId: '',
        ownerTeam: 'blue',
        group: built.root,
        fragVisual: built.fragVisual,
        smokeVisual: built.smokeVisual,
        fuseLedMat: built.fuseLedMat,
      });
    }

    // Pool de foguetes da bazuca (10: até 8 humanos online + margem)
    for (let i = 0; i < 10; i++) {
      const group = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x5b6b35, roughness: 0.5, metalness: 0.35 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.048, 0.34, 10), bodyMat);
      body.rotation.x = Math.PI / 2;
      const ogiva = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.2, 10), bodyMat);
      ogiva.rotation.x = -Math.PI / 2;
      ogiva.position.z = -0.27;
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10),
        new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45, metalness: 0.3 }),
      );
      band.rotation.x = Math.PI / 2;
      band.position.z = -0.16;
      const finMat = new THREE.MeshStandardMaterial({ color: 0x3f4a26, roughness: 0.6, metalness: 0.3 });
      for (let f = 0; f < 4; f++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.11, 0.12), finMat);
        fin.position.z = 0.16;
        fin.rotation.z = (f * Math.PI) / 2;
        // desloca a barbatana para fora do eixo antes de rodar o conjunto
        fin.geometry.translate(0, 0.055, 0);
        group.add(fin);
      }
      const flameMat = new THREE.MeshBasicMaterial({
        color: 0xffb454, transparent: true, opacity: 0.85, depthWrite: false,
      });
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.22, 8), flameMat);
      flame.rotation.x = Math.PI / 2;
      flame.position.z = 0.3;
      group.add(body, ogiva, band, flame);
      group.visible = false;
      this.scene.add(group);
      this.rockets.push({
        active: false, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0,
        life: 0, travelled: 0, trailTimer: 0,
        ownerId: '', ownerTeam: 'blue', isRemoteVisual: false,
        group, flameMat,
      });
    }

    // Explosion fireball + shockwave + dynamic blast light pool (3)
    const fbGeo = new THREE.SphereGeometry(1, 14, 10);
    const swGeo = new THREE.RingGeometry(0.62, 1.0, 28);
    for (let i = 0; i < 3; i++) {
      const fireballMat = new THREE.MeshBasicMaterial({
        color: 0xffedd5,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const fireball = new THREE.Mesh(fbGeo, fireballMat);
      fireball.visible = false;
      this.scene.add(fireball);

      const shockwaveMat = new THREE.MeshBasicMaterial({
        color: 0xfb923c,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const shockwave = new THREE.Mesh(swGeo, shockwaveMat);
      shockwave.rotation.x = -Math.PI / 2;
      shockwave.visible = false;
      this.scene.add(shockwave);

      const light = new THREE.PointLight(0xff7b24, 0, 24, 1.6);
      this.scene.add(light);

      this.explosions.push({
        active: false,
        age: 0,
        duration: 0.5,
        scale: 1,
        fireball,
        fireballMat,
        shockwave,
        shockwaveMat,
        light,
      });
    }

    // Smoke cloud pool (4 simultaneous clouds with billowing 3D spheres)
    const puffGeo = new THREE.IcosahedronGeometry(1.75, 1);
    const puffOffsets: Array<[number, number, number, number]> = [
      [0, 1.3, 0, 1.35],
      [-1.5, 1.1, 0.9, 1.1],
      [1.5, 1.2, -0.8, 1.12],
      [0.4, 2.2, 1.1, 1.05],
      [-0.8, 1.5, -1.4, 1.08],
    ];
    for (let i = 0; i < 4; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const puffMat = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.95,
        metalness: 0.0,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const puffs: THREE.Mesh[] = [];
      for (const [ox, oy, oz, sc] of puffOffsets) {
        const pm = new THREE.Mesh(puffGeo, puffMat);
        pm.position.set(ox, oy, oz);
        pm.scale.setScalar(sc);
        group.add(pm);
        puffs.push(pm);
      }
      this.scene.add(group);
      this.smokeClouds.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        life: 0,
        maxLife: 10.5,
        radius: 5.4,
        group,
        puffs,
        puffMat,
      });
    }

    // Instanced particle pool (420 faceted shards/sparks/embers/dust)
    const pGeo = new THREE.OctahedronGeometry(0.11, 0);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, 420);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 420; i++) {
      this._mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, this._mat4);
      this.particleMesh.setColorAt(i, new THREE.Color(0xf59e0b));
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        scale: 1,
        gravity: 14,
        bounce: 0.3,
        color: new THREE.Color(0xf59e0b),
      });
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Expanding surface dust/cement puff pool (36)
    const dustGeo = new THREE.DodecahedronGeometry(0.14, 0);
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xd6d3d1,
        roughness: 1.0,
        metalness: 0.0,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(dustGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.dustPuffs.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.75,
        startScale: 0.65,
        endScale: 2.4,
        baseOpacity: 0.48,
        mesh,
        mat,
      });
    }

    // Bullet impact wall/floor crater decals (ring buffer of 56)
    const holeGeo = new THREE.CircleGeometry(0.042, 8);
    const ringGeo = new THREE.RingGeometry(0.042, 0.11, 10);
    for (let i = 0; i < 56; i++) {
      const group = new THREE.Group();
      const holeMat = new THREE.MeshBasicMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      });
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xd6d3d1,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      });
      const holeMesh = new THREE.Mesh(holeGeo, holeMat);
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      group.add(ringMesh, holeMesh);
      group.visible = false;
      this.scene.add(group);
      this.impactDecals.push({
        active: false,
        age: 0,
        maxLife: 14.0,
        group,
        holeMat,
        ringMat,
      });
    }

    // Tracer pool (40): traçador grosso, brilhante e aditivo, visível da
    // boca da arma até ao impacto (antes: 1,4 cm, opacidade 0,45 e 42 ms —
    // praticamente invisível no telemóvel). Fade rápido no fim para não
    // acumular nem tapar a vista em rajada.
    const tGeo = new THREE.BoxGeometry(0.032, 0.032, 1.4);
    for (let i = 0; i < 40; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffe27a,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(tGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.tracers.push({ active: false, life: 0, maxLife: 0.1, mesh, mat });
    }

    // Clarão de boca do cano no mundo (3.ª pessoa, bots e jogadores online):
    // cone aditivo curto na ponta da arma de quem dispara.
    const wfGeo = new THREE.ConeGeometry(0.13, 0.5, 8, 1, true);
    wfGeo.rotateX(-Math.PI / 2);
    wfGeo.translate(0, 0, -0.25);
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffc65c,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(wfGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.worldFlashes.push({ active: false, life: 0, maxLife: 0.07, mesh, mat });
    }
  }

  private spawnAllBots(blueCount = 3, redCount = 4): void {
    // Clear previous rigs
    for (const rig of this.botRigs.values()) {
      this.scene.remove(rig.root);
      rig.dispose();
    }
    this.botRigs.clear();
    this.bots = [];

    const roles: BotRole[] = ['breacher', 'flanker', 'bridge', 'support'];
    const weapons: WeaponId[] = ['vk7', 'mpx9', 'scarh', 'awpx', 'm870'];

    // Blue Teammates
    for (let i = 0; i < blueCount; i++) {
      const sp = BLUE_SPAWNS[(i + 1) % BLUE_SPAWNS.length];
      const role = roles[i % roles.length];
      const weaponId = weapons[i % weapons.length];
      const wp = findNearestWaypoint(sp);
      const bot: BotActorState = {
        id: `blue_bot_${i}`,
        name: BLUE_NAMES[i],
        team: 'blue',
        role,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: 0,
        pitch: 0,
        hp: 100,
        armor: 50,
        shield: 0,
        alive: true,
        respawnTimer: 0,
        weaponId,
        ammoInMag: WEAPONS[weaponId].magSize,
        isReloading: false,
        reloadTimer: 0,
        fireCooldown: 0.4,
        grenadeCooldown: 6 + i * 3,
        crouching: false,
        sprinting: false,
        lean: 0,
        currentWaypointId: wp.id,
        targetWaypointId: wp.id,
        pathQueue: [],
        lastKnownEnemyPos: null,
        lastSeenEnemyTime: -100,
        lastSeenEnemyZone: '',
        targetEnemyId: null,
        targetAcquiredTime: -100,
        burstShotsLeft: 3,
        burstPauseTimer: 0,
        strafeSign: 1,
        strafeSwitchTimer: 1,
        underFireTimer: 0,
        radioCooldown: 2 + i * 2,
        footstepTimer: 0,
        stuckTimer: 0,
        kills: 0,
        deaths: 0,
        assists: 0,
        headshots: 0,
        shotsFired: 0,
        shotsHit: 0,
        damageDealt: 0,
      };
      this.bots.push(bot);
      const isAlly = this.player.team === 'blue';
      const rig = createArticulatedSoldier(
        'blue',
        this.mats.shadowDiscTexture,
        isAlly ? this.loadout.soldierCamo : undefined,
        bot.name,
        isAlly ? this.loadout.playerFaction : this.loadout.enemyFaction,
        {
          characterId: (['alien_zorvax', 'robo_nucleo9', 'peixe_barbatanas', 'operador_alpha'] as SoldierCharacterId[])[i % 4],
          customAppearance: isAlly
            ? { ...(this.loadout.botCustomAppearance ?? this.loadout.customAppearance), accessory: (['nenhum', 'antenas', 'aureola_circuito', 'chapeu_capitao'] as CustomAccessoryId[])[i % 4] }
            : undefined,
        },
        isAlly ? 'ally' : 'enemy',
      );
      rig.root.position.set(bot.x, bot.y, bot.z);
      this.scene.add(rig.root);
      this.botRigs.set(bot.id, rig);
    }

    // Red Bots
    for (let i = 0; i < redCount; i++) {
      const sp = RED_SPAWNS[(i + (this.player.team === 'red' ? 1 : 0)) % RED_SPAWNS.length];
      const role = roles[i % roles.length];
      const weaponId = weapons[i % weapons.length];
      const wp = findNearestWaypoint(sp);
      const bot: BotActorState = {
        id: `red_bot_${i}`,
        name: RED_NAMES[i],
        team: 'red',
        role,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: Math.PI,
        pitch: 0,
        hp: 100,
        armor: 50,
        shield: 0,
        alive: true,
        respawnTimer: 0,
        weaponId,
        ammoInMag: WEAPONS[weaponId].magSize,
        isReloading: false,
        reloadTimer: 0,
        fireCooldown: 0.6,
        grenadeCooldown: 8 + i * 3,
        crouching: false,
        sprinting: false,
        lean: 0,
        currentWaypointId: wp.id,
        targetWaypointId: wp.id,
        pathQueue: [],
        lastKnownEnemyPos: null,
        lastSeenEnemyTime: -100,
        lastSeenEnemyZone: '',
        targetEnemyId: null,
        targetAcquiredTime: -100,
        burstShotsLeft: 3,
        burstPauseTimer: 0,
        strafeSign: -1,
        strafeSwitchTimer: 1,
        underFireTimer: 0,
        radioCooldown: 4 + i * 2,
        footstepTimer: 0,
        stuckTimer: 0,
        kills: 0,
        deaths: 0,
        assists: 0,
        headshots: 0,
        shotsFired: 0,
        shotsHit: 0,
        damageDealt: 0,
      };
      this.bots.push(bot);
      const isAlly = this.player.team === 'red';
      const rig = createArticulatedSoldier(
        'red',
        this.mats.shadowDiscTexture,
        isAlly ? this.loadout.soldierCamo : undefined,
        bot.name,
        isAlly ? this.loadout.playerFaction : this.loadout.enemyFaction,
        {
          characterId: (['alien_zorvax', 'robo_nucleo9', 'peixe_barbatanas', 'operador_alpha'] as SoldierCharacterId[])[i % 4],
          customAppearance: isAlly
            ? { ...(this.loadout.botCustomAppearance ?? this.loadout.customAppearance), accessory: (['nenhum', 'antenas', 'aureola_circuito', 'chapeu_capitao'] as CustomAccessoryId[])[i % 4] }
            : undefined,
        },
        isAlly ? 'ally' : 'enemy',
      );
      rig.root.position.set(bot.x, bot.y, bot.z);
      this.scene.add(rig.root);
      this.botRigs.set(bot.id, rig);
    }
  }

  public applyLoadout(next: PlayerLoadout): void {
    this.loadout = { ...next };
    if (this.phase === 'title') {
      this.player.team = next.playerSide;
    }
    const sleevePalette = resolveSoldierPalette(
      this.player.team,
      this.loadout.playerFaction,
      this.loadout.soldierCamo,
    );
    if (this.rightGloveMat) {
      this.rightGloveMat.color.setHex(0x1c2026);
    }
    if (this.viewmodelWeapons) {
      this.viewmodelRoot.remove(
        this.viewmodelWeapons.vk7,
        this.viewmodelWeapons.m870,
        this.viewmodelWeapons.awpx,
        this.viewmodelWeapons.mpx9,
        this.viewmodelWeapons.scarh,
        this.viewmodelWeapons.bazuca,
        this.viewmodelWeapons.faca,
      );
      this.viewmodelWeapons = {
        vk7: buildWeaponMesh('vk7', this.loadout.vk7Skin, this.loadout.attachments),
        m870: buildWeaponMesh('m870', this.loadout.m870Skin ?? 'padrao', this.loadout.attachments),
        awpx: buildWeaponMesh('awpx', this.loadout.awpxSkin, this.loadout.attachments),
        mpx9: buildWeaponMesh('mpx9', this.loadout.mpx9Skin ?? 'padrao', this.loadout.attachments),
        scarh: buildWeaponMesh('scarh', this.loadout.scarhSkin ?? 'padrao', this.loadout.attachments),
        bazuca: buildWeaponMesh('bazuca', this.loadout.bazucaSkin ?? 'padrao', this.loadout.attachments),
        faca: buildWeaponMesh('faca', 'padrao'),
      };
      this.viewmodelWeapons.vk7.visible = this.player.weaponId === 'vk7';
      this.viewmodelWeapons.m870.visible = this.player.weaponId === 'm870';
      this.viewmodelWeapons.awpx.visible = this.player.weaponId === 'awpx';
      this.viewmodelWeapons.mpx9.visible = this.player.weaponId === 'mpx9';
      this.viewmodelWeapons.scarh.visible = this.player.weaponId === 'scarh';
      this.viewmodelWeapons.bazuca.visible = this.player.weaponId === 'bazuca';
      this.viewmodelWeapons.faca.visible = this.player.weaponId === 'faca';
      this.viewmodelRoot.add(
        this.viewmodelWeapons.vk7,
        this.viewmodelWeapons.m870,
        this.viewmodelWeapons.awpx,
        this.viewmodelWeapons.mpx9,
        this.viewmodelWeapons.scarh,
        this.viewmodelWeapons.bazuca,
        this.viewmodelWeapons.faca,
      );
      // Armas reconstruídas herdam o anti-corte do viewmodel (antes só
      // as iniciais tinham depthTest desligado e a nova era cortada
      // pela parede próxima).
      this.viewmodelRoot.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.renderOrder = 999;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) { m.depthTest = false; m.depthWrite = false; }
        }
      });
    }
    this.initLocalPlayerRig();
    if (this.phase === 'title') {
      this.spawnAllBots(
        this.player.team === 'blue' ? 3 : 4,
        this.player.team === 'red' ? 3 : 4,
      );
    }
  }

  private clearRemotePlayers(): void {
    for (const unsub of this.onlineUnsubs) unsub();
    this.onlineUnsubs = [];
    for (const rp of this.remotePlayers.values()) {
      this.scene.remove(rp.rig.root);
      rp.rig.dispose();
    }
    this.remotePlayers.clear();
  }

  private setupOnlineListeners(cfg: OnlineMatchConfig): void {
    const t = cfg.transport;

    for (const m of cfg.members) {
      if (m.id === cfg.selfMemberId) continue;
      const rig = createArticulatedSoldier(
        m.team,
        this.mats.shadowDiscTexture,
        m.camo,
        m.name,
        m.faction ?? 'humanos',
        { characterId: m.characterId, customAppearance: m.customAppearance },
        m.team === cfg.selfTeam ? 'ally' : 'enemy',
      );
      rig.root.position.set(m.x, m.y, m.z);
      rig.root.rotation.y = m.yaw;
      this.scene.add(rig.root);
      this.remotePlayers.set(m.id, {
        id: m.id,
        name: m.name,
        team: m.team,
        camo: m.camo,
        x: m.x,
        y: m.y,
        z: m.z,
        targetX: m.x,
        targetY: m.y,
        targetZ: m.z,
        yaw: m.yaw,
        targetYaw: m.yaw,
        pitch: m.pitch,
        targetPitch: m.pitch,
        crouching: m.crouching,
        sprinting: m.sprinting,
        lean: m.lean,
        weaponId: m.weaponId,
        reloading: m.reloading,
        alive: m.alive,
        hp: m.hp,
        armor: m.armor,
        shield: m.shield ?? 0,
        kills: m.kills,
        deaths: m.deaths,
        assists: 0,
        headshots: 0,
        shotsFired: 0,
        shotsHit: 0,
        damageDealt: m.damageDealt,
        rig,
      });
    }

    this.onlineUnsubs.push(
      t.on('room:state', (room) => {
        if (!this.onlineConfig) return;
        const me = room.members.find((m) => m.id === cfg.selfMemberId);
        if (me) this.onlineConfig.isHost = me.isHost;
        // Add any newly joined player
        for (const m of room.members) {
          if (m.id === cfg.selfMemberId || this.remotePlayers.has(m.id)) continue;
          const rig = createArticulatedSoldier(
            m.team,
            this.mats.shadowDiscTexture,
            m.camo,
            m.name,
            m.faction ?? 'humanos',
            { characterId: m.characterId, customAppearance: m.customAppearance },
            m.team === cfg.selfTeam ? 'ally' : 'enemy',
          );
          rig.root.position.set(m.x, m.y, m.z);
          this.scene.add(rig.root);
          this.remotePlayers.set(m.id, {
            id: m.id,
            name: m.name,
            team: m.team,
            camo: m.camo,
            x: m.x,
            y: m.y,
            z: m.z,
            targetX: m.x,
            targetY: m.y,
            targetZ: m.z,
            yaw: m.yaw,
            targetYaw: m.yaw,
            pitch: m.pitch,
            targetPitch: m.pitch,
            crouching: m.crouching,
            sprinting: m.sprinting,
            lean: m.lean,
            weaponId: m.weaponId,
            reloading: m.reloading,
            alive: m.alive,
            hp: m.hp,
            armor: m.armor,
            shield: m.shield ?? 0,
            kills: m.kills,
            deaths: m.deaths,
            assists: 0,
            headshots: 0,
            shotsFired: 0,
            shotsHit: 0,
            damageDealt: m.damageDealt,
            rig,
          });
        }
      }),
      t.on('player:state', (pkt) => {
        const rp = this.remotePlayers.get(pkt.id);
        if (!rp) return;
        rp.targetX = pkt.x;
        rp.targetY = pkt.y;
        rp.targetZ = pkt.z;
        rp.targetYaw = pkt.yaw;
        rp.targetPitch = pkt.pitch;
        rp.crouching = pkt.crouching;
        rp.sprinting = pkt.sprinting;
        rp.lean = pkt.lean;
        rp.weaponId = pkt.weaponId;
        rp.reloading = pkt.reloading;
      }),
      t.on('player:fire', (pkt) => {
        const origin: Vec3 = { x: pkt.origin[0], y: pkt.origin[1], z: pkt.origin[2] };
        const dir: Vec3 = { x: pkt.dir[0], y: pkt.dir[1], z: pkt.dir[2] };
        const playerEye: Vec3 = {
          x: this.player.x,
          y: this.player.y + (this.player.crouching ? 1.08 : 1.56),
          z: this.player.z,
        };
        const occluded = !hasLineOfSight(playerEye, origin, STATIC_COLLIDERS, []);
        if (pkt.weaponId === 'bazuca') {
          this.audio.playRocketLaunch(origin, false, occluded);
          const shooterTeam = this.remotePlayers.get(pkt.shooterId)?.team ?? (pkt.shooterTeam as TeamId);
          this.spawnRocket(
            { x: origin.x + dir.x * 0.4, y: origin.y - 0.05 + dir.y * 0.4, z: origin.z + dir.z * 0.4 },
            dir,
            pkt.shooterId,
            shooterTeam,
            true,
          );
          const srp = this.remotePlayers.get(pkt.shooterId);
          if (srp) {
            srp.shotsFired += 1;
            srp.rig.fireRecoilTimer = 0.14;
          }
          return;
        }
        if (pkt.weaponId === 'faca') {
          this.audio.playKnifeSwing(false, false, false);
          const krp = this.remotePlayers.get(pkt.shooterId);
          if (krp) krp.rig.fireRecoilTimer = 0.28;
          return;
        }
        this.audio.playGunshot(pkt.weaponId, origin, false, false, occluded);
        {
          const remoteMuzzle: Vec3 = origin; // já é a boca da arma
          this.spawnWorldMuzzleFlash(remoteMuzzle, dir, pkt.weaponId === 'm870' || pkt.weaponId === 'awpx' ? 1.35 : 1);
          this.spawnMuzzleSmoke(remoteMuzzle, dir);
        }
        const shooterRp = this.remotePlayers.get(pkt.shooterId);
        this.actorLastShotTime.set(pkt.shooterId, this.matchElapsedSec);
        if (shooterRp) this.notifyBotsHeardShot(origin, shooterRp.team);
        if (shooterRp) {
          shooterRp.shotsFired += WEAPONS[pkt.weaponId].pellets;
          shooterRp.rig.fireRecoilTimer = 0.14;
        }
        const envHit = raycastEnvironment(origin, dir, WEAPONS[pkt.weaponId].range, STATIC_COLLIDERS);
        const dist = envHit ? envHit.distance : 55;
        const end: Vec3 = {
          x: origin.x + dir.x * dist,
          y: origin.y + dir.y * dist,
          z: origin.z + dir.z * dist,
        };
        this.spawnTracer(origin, end); // origem enviada = boca da arma
        if (envHit) {
          this.spawnEnvironmentImpactFx(envHit.hitPoint, envHit.normal, envHit.colliderId);
        }
      }),
      t.on('player:damaged', (pkt) => {
        if (pkt.targetId === cfg.selfMemberId) {
          if (!this.player.alive) return;
          this.player.hp = pkt.hp;
          this.player.armor = pkt.armor;
          if (pkt.shield !== undefined) this.player.shield = pkt.shield;
          this.player.damageFlashTimer = 0.34;
          this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.36);
          this.player.damageDirectionRad = Math.atan2(
            pkt.sourcePos.x - this.player.x,
            -(pkt.sourcePos.z - this.player.z),
          );
          this.audio.playPlayerHurt();
          const push = this.localPushDir(this.player.x, this.player.z, this.player.yaw, pkt.sourcePos);
          this.camPunchPitch += push.z * 0.07;
          this.camPunchYaw += -push.x * 0.06;
          this.camPunchRoll += -push.x * 0.07;
          this.vmPunchZ += 0.025;
          if (this.localPlayerRig) triggerSoldierHitReact(this.localPlayerRig, push.x, push.z, 0.55);
          const shoveLen = Math.hypot(this.player.x - pkt.sourcePos.x, this.player.z - pkt.sourcePos.z) || 1;
          this.player.kx += ((this.player.x - pkt.sourcePos.x) / shoveLen) * 0.8;
          this.player.kz += ((this.player.z - pkt.sourcePos.z) / shoveLen) * 0.8;
        } else {
          const rp = this.remotePlayers.get(pkt.targetId);
          if (rp) {
            rp.hp = pkt.hp;
            rp.armor = pkt.armor;
            if (pkt.shield !== undefined) rp.shield = pkt.shield;
            const push = this.localPushDir(rp.x, rp.z, rp.yaw, pkt.sourcePos);
            triggerSoldierHitReact(rp.rig, push.x, push.z, 0.55);
          }
        }
      }),
      t.on('player:killed', (pkt) => {
        this.blueScore = pkt.blueScore;
        this.redScore = pkt.redScore;
        if (pkt.killerId === cfg.selfMemberId) {
          this.player.kills = pkt.killerKills;
          this.hitstopTimer = 0.045;
        } else {
          const killerRp = this.remotePlayers.get(pkt.killerId);
          if (killerRp) killerRp.kills = pkt.killerKills;
        }

        const killerRp = this.remotePlayers.get(pkt.killerId);
        if (pkt.victimId === cfg.selfMemberId) {
          this.player.hp = 0;
          this.player.shield = 0;
          this.exitCover();
          this.pendingChest = null;
          this.expireTempWeapon(true);
          this.player.alive = false;
          this.player.deaths = pkt.victimDeaths;
          this.player.respawnTimer = 3.2;
          this.player.adsActive = false;
          this.player.kx = 0;
          this.player.kz = 0;
          this.jumpQueued = false;
          this.player.deathPos = {
            x: this.player.x,
            y: this.player.y,
            z: this.player.z,
            yaw: this.player.yaw,
          };
          if (this.localPlayerRig) {
            const src = killerRp ? { x: killerRp.x, y: killerRp.y, z: killerRp.z } : this.player;
            const fall = this.localPushDir(this.player.x, this.player.z, this.player.yaw, src);
            triggerSoldierDeath(this.localPlayerRig, fall.x, fall.z, pkt.headshot ? 0.8 : 0.6);
          }
          this.hitstopTimer = 0.06;
        } else {
          const victimRp = this.remotePlayers.get(pkt.victimId);
          if (victimRp) {
            victimRp.hp = 0;
            victimRp.alive = false;
            victimRp.deaths = pkt.victimDeaths;
            const src =
              pkt.killerId === cfg.selfMemberId
                ? { x: this.player.x, y: this.player.y, z: this.player.z }
                : killerRp
                  ? { x: killerRp.x, y: killerRp.y, z: killerRp.z }
                  : victimRp;
            const fall = this.localPushDir(victimRp.x, victimRp.z, victimRp.yaw, src);
            triggerSoldierDeath(victimRp.rig, fall.x, fall.z, pkt.headshot ? 0.8 : 0.6);
          }
        }

        this.killFeed.unshift({
          id: `kf_${++this.msgSeq}`,
          killerName: pkt.killerName,
          killerTeam: pkt.killerTeam,
          victimName: pkt.victimName,
          victimTeam: pkt.victimTeam,
          weaponLabel: pkt.weaponLabel,
          headshot: pkt.headshot,
          timestamp: performance.now(),
        });
        if (this.killFeed.length > 4) this.killFeed.pop();
      }),
      t.on('player:respawned', (pkt) => {
        const rp = this.remotePlayers.get(pkt.id);
        if (!rp) return;
        rp.alive = true;
        rp.hp = pkt.hp;
        rp.armor = pkt.armor;
        rp.shield = pkt.shield ?? 0;
        rp.x = pkt.x;
        rp.y = pkt.y;
        rp.z = pkt.z;
        rp.targetX = pkt.x;
        rp.targetY = pkt.y;
        rp.targetZ = pkt.z;
      }),
      t.on('player:grenade', (pkt) => {
        this.spawnGrenade(pkt.origin, pkt.velocity, pkt.ownerId, pkt.ownerTeam, true, pkt.grenadeType ?? 'frag');
        this.audio.playGrenadeThrow();
      }),
      t.on('player:pickup_granted', (pkt) => {
        // Servidor validou distância+cooldown: aplica vida/colete/escudo
        // autoritativos e sincroniza o cooldown local visual.
        const cd =
          pkt.kind === 'chest'
            ? CHEST_COOLDOWN_SEC
            : pkt.kind === 'shield'
              ? SHIELD_PICKUP_COOLDOWN_SEC
              : HEALTH_STATIONS.find((h) => h.id === pkt.pickupId)?.central
                ? CENTER_HEALTH.cooldownSec
                : SIDE_HEALTH.cooldownSec;
        if (pkt.kind === 'health') this.healthStationTimers.set(pkt.pickupId, cd);
        else if (pkt.kind === 'shield') this.shieldPickupTimers.set(pkt.pickupId, cd);
        else this.mysteryChestTimers.set(pkt.pickupId, cd);
        if (pkt.memberId === cfg.selfMemberId) {
          this.player.hp = pkt.hp;
          this.player.armor = pkt.armor;
          this.player.shield = pkt.shield;
        } else {
          const rp = this.remotePlayers.get(pkt.memberId);
          if (rp) {
            rp.hp = pkt.hp;
            rp.armor = pkt.armor;
            rp.shield = pkt.shield;
          }
        }
        this.emitHud();
      }),
      t.on('bot:snapshot', (pkt) => {
        if (this.onlineConfig?.isHost) return;
        for (const snap of pkt.bots) {
          const bot = this.bots.find((b) => b.id === snap.id);
          if (!bot) continue;
          bot.x = THREE.MathUtils.lerp(bot.x, snap.x, 0.55);
          bot.y = THREE.MathUtils.lerp(bot.y, snap.y, 0.55);
          bot.z = THREE.MathUtils.lerp(bot.z, snap.z, 0.55);
          bot.yaw = snap.yaw;
          bot.pitch = snap.pitch;
          bot.crouching = snap.crouching;
          bot.lean = snap.lean;
          bot.isReloading = snap.reloading;
          bot.alive = snap.alive;
          bot.hp = snap.hp;
          bot.armor = snap.armor;
          bot.shield = snap.shield ?? bot.shield ?? 0;
          bot.kills = snap.kills;
          bot.deaths = snap.deaths;
          bot.damageDealt = snap.damageDealt;
          bot.weaponId = snap.weaponId;
        }
      }),
      t.on('bot:killed', (pkt) => {
        this.blueScore = pkt.blueScore;
        this.redScore = pkt.redScore;
        this.killFeed.unshift({
          id: `kf_${++this.msgSeq}`,
          killerName: pkt.killerName,
          killerTeam: pkt.killerTeam,
          victimName: pkt.victimName,
          victimTeam: pkt.victimTeam,
          weaponLabel: pkt.weaponLabel,
          headshot: pkt.headshot,
          timestamp: performance.now(),
        });
        if (this.killFeed.length > 4) this.killFeed.pop();
      }),
      t.on('room:scores', (pkt) => {
        this.blueScore = pkt.blueScore;
        this.redScore = pkt.redScore;
        this.timeRemainingSec = pkt.timeRemainingSec;
      }),
      t.on('match:ended', (pkt) => {
        this.blueScore = pkt.blueScore;
        this.redScore = pkt.redScore;
        if (this.phase === 'playing' || this.phase === 'paused') {
          this.finishMatch(pkt.winner);
        }
      }),
    );
  }

  public setMap(mapId: MapId): void {
    if (this.currentMapId === mapId && this.worldVisuals) return;
    this.currentMapId = mapId;
    if (this.worldVisuals) {
      this.worldVisuals.dispose();
    }
    this.worldVisuals = buildNeighborhoodWorld(this.scene, this.mats, this.isSoftwareGl, this.currentMapId);
    const mapCfg = MAP_CATALOG[mapId] ?? MAP_CATALOG.bairro_urbano;
    this.scene.background = new THREE.Color(mapCfg.fogColor);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(mapCfg.fogColor);
      this.scene.fog.density = mapCfg.fogDensity;
    }
    if (this.hemiLight) {
      this.hemiLight.color.setHex(mapCfg.ambientHex);
      this.hemiLight.intensity = mapId === 'labirinto_noturno' ? (this.isSoftwareGl ? 1.15 : 0.92) : (this.isSoftwareGl ? 1.35 : 1.12);
    }
    if (this.sunLight) {
      this.sunLight.color.setHex(mapCfg.dirLightHex);
      this.sunLight.intensity = mapId === 'labirinto_noturno' ? 1.45 : mapId === 'complexo_industrial' ? 1.7 : 1.95;
    }
    if (this.rimLight) {
      this.rimLight.color.setHex(mapId === 'labirinto_noturno' ? 0x38bdf8 : mapId === 'complexo_industrial' ? 0xf59e0b : 0x7dd3fc);
      this.rimLight.intensity = mapId === 'labirinto_noturno' ? 0.72 : 0.58;
    }
    const procMap = generateTacticalMapLayout(Date.now(), this.currentMapId);
    STATIC_COLLIDERS.length = 0;
    clearBotPathCache();
    STATIC_COLLIDERS.push(...procMap.props);
    this.emitHud();
  }

  public getEffectiveMagSize(wId: WeaponId): number {
    const base = WEAPONS[wId].magSize;
    if (wId === 'faca') return 0;
    if (wId === 'bazuca') return base; // 1 foguete: sem carregador estendido
    return this.loadout.attachments?.magazine === 'estendido' ? Math.round(base * 1.35) : base;
  }

  public getEffectiveReloadDuration(wId: WeaponId): number {
    const base = WEAPONS[wId].reloadDuration;
    if (wId === 'faca') return 0;
    if (wId === 'bazuca') return base; // recarga lenta fixa de 3,5 s
    return this.loadout.attachments?.grip === 'punho_tatico' ? base * 0.75 : base;
  }

  // ------------------------------------------------- Sobrevivência
  private get isSurvival(): boolean {
    return this.gameMode === 'sobrevivencia' && !this.onlineConfig;
  }

  private survivalEnemiesAlive(): number {
    return this.bots.filter((b) => b.alive && b.team !== this.player.team).length;
  }

  /** Credita PTS+XP juntos, como abates/assistências/medais do 4v4. */
  private awardSurvivalPoints(points: number): void {
    if (points <= 0) return;
    this.matchPointsEarned += points;
    this.loadout.tacticalPoints = (this.loadout.tacticalPoints ?? 0) + points;
    this.loadout.xp = (this.loadout.xp ?? 0) + points;
    savePlayerLoadout(this.loadout);
  }

  /** Credita PTS+XP com bónus online (+25%); devolve o creditado. */
  private awardPoints(base: number): number {
    const credited = rewardPoints(base, Boolean(this.onlineConfig) && !this.isSurvival);
    if (credited <= 0) return 0;
    this.matchPointsEarned += credited;
    this.loadout.tacticalPoints = (this.loadout.tacticalPoints ?? 0) + credited;
    this.loadout.xp = (this.loadout.xp ?? 0) + credited;
    savePlayerLoadout(this.loadout);
    return credited;
  }

  private beginSurvivalWave(wave: number): void {
    const cfg = survivalWaveConfig(wave);
    this.survivalWave = cfg.wave;
    this.survivalWaveTotal = cfg.totalEnemies;
    this.survivalQueued = cfg.totalEnemies;
    this.survivalSpawnIndex = 0;
    this.survivalSpawnTimer = cfg.spawnIntervalSec;
    this.survivalHuntTimer = 10;
    // Gráfico de fim de jogo por onda (reutiliza os buckets de ronda).
    this.roundBuckets.push({
      round: cfg.wave,
      label: `O${cfg.wave}`,
      blueKills: 0,
      redKills: 0,
      playerKills: 0,
      playerDeaths: 0,
      shotsFired: 0,
      shotsHit: 0,
      headshots: 0,
    });
    const first = Math.min(cfg.maxSimultaneous, this.survivalQueued);
    for (let i = 0; i < first; i++) this.deploySurvivalEnemy();
    this.player.streakBanner = `ONDA ${cfg.wave} — ${cfg.totalEnemies} INIMIGOS`;
    this.player.streakBannerTimer = 2.8;
    const leader = this.bots.find((b) => b.alive);
    if (leader) {
      this.pendingRadioReplies.push({
        dueTime: this.matchElapsedSec + 0.6,
        sender: leader.name,
        team: leader.team,
        text: `Onda ${cfg.wave}: a avançar, ele está sozinho.`,
      });
    }
    this.emitHud();
  }

  /** Tira um bot do pool (novo ou caído em onda anterior) para a onda. */
  private deploySurvivalEnemy(): void {
    if (this.survivalQueued <= 0) return;
    const cfg = survivalWaveConfig(this.survivalWave);
    const bot =
      this.bots.find((b) => !b.alive && !this.survivalDeployedIds.has(b.id)) ??
      this.bots.find((b) => !b.alive);
    if (!bot) return;
    // Entrada pela base inimiga, longe do jogador (sem spawn em cima dele
    // se ele estiver a campar a base oposta): escolhe entre os 2 spawns
    // mais afastados, com jitter pequeno resolvido contra colisões.
    const spawns = bot.team === 'blue' ? BLUE_SPAWNS : RED_SPAWNS;
    const byDistance = [...spawns].sort(
      (a, b) =>
        Math.hypot(b.x - this.player.x, b.z - this.player.z) -
        Math.hypot(a.x - this.player.x, a.z - this.player.z),
    );
    const sp = byDistance[Math.floor(Math.random() * Math.min(2, byDistance.length))];
    const safe = resolveHorizontalCollision(
      sp.x + (Math.random() - 0.5) * 2.4,
      sp.z + (Math.random() - 0.5) * 2.4,
      sp.y,
      1.78,
      0.44,
    );
    bot.x = safe.x;
    bot.y = resolveFloorAndCeiling(safe.x, safe.z, sp.y + 0.5).floorY;
    bot.z = safe.z;
    bot.vx = 0;
    bot.vy = 0;
    bot.vz = 0;
    bot.yaw = bot.team === 'blue' ? 0 : Math.PI;
    bot.pitch = 0;
    bot.hp = cfg.enemyHp;
    bot.armor = cfg.enemyArmor;
    bot.shield = 0;
    bot.inCover = false;
    bot.alive = true;
    bot.respawnTimer = 0;
    bot.weaponId = survivalWeaponForSpawn(cfg.wave, this.survivalSpawnIndex);
    bot.ammoInMag = WEAPONS[bot.weaponId].magSize;
    bot.isReloading = false;
    bot.reloadTimer = 0;
    bot.fireCooldown = 0.9 + Math.random() * 0.6;
    bot.grenadeCooldown = 7 + Math.random() * 6;
    bot.crouching = false;
    bot.sprinting = false;
    bot.lean = 0;
    const wp = findNearestWaypoint(bot);
    bot.currentWaypointId = wp.id;
    bot.targetWaypointId = wp.id;
    resetBotAIState(bot, this.matchElapsedSec);
    bot.burstShotsLeft = getDifficultyTuning(this.difficulty).burstSize;
    bot.burstPauseTimer = 0;
    this.botKnockback.delete(bot.id);
    this.survivalDeployedIds.add(bot.id);
    this.survivalBotMaxHp.set(bot.id, cfg.enemyHp);
    this.survivalQueued--;
    this.survivalSpawnIndex++;
    const rig = this.botRigs.get(bot.id);
    if (rig) {
      rig.root.visible = true;
      rig.root.position.set(bot.x, bot.y, bot.z);
      rig.root.rotation.y = bot.yaw;
    }
    // Sabem a zona aproximada do sobrevivente (rádio), não a posição
    // exata: investigam/caçam em vez de patrulhar sem nunca o encontrar.
    notifyBotAlert(
      bot,
      { x: this.player.x, y: this.player.y, z: this.player.z },
      this.matchElapsedSec,
      16,
    );
  }

  private stepSurvival(dt: number): void {
    if (!this.player.alive) {
      // Sem reentrada: câmara de morte curta e depois o fim de jogo.
      this.survivalGameOverTimer -= dt;
      if (this.survivalGameOverTimer <= 0) {
        this.finishMatch(this.player.team === 'blue' ? 'red' : 'blue');
      }
      return;
    }
    // Pulso de caça: quem perdeu o contacto recebe a zona aproximada
    // outra vez, para a onda convergir em vez de ficar espalhada.
    this.survivalHuntTimer -= dt;
    if (this.survivalHuntTimer <= 0) {
      this.survivalHuntTimer = 12;
      for (const bot of this.bots) {
        if (bot.alive) {
          notifyBotAlert(
            bot,
            { x: this.player.x, y: this.player.y, z: this.player.z },
            this.matchElapsedSec,
            14,
          );
        }
      }
    }
    if (this.survivalIntermissionTimer > 0) {
      this.survivalIntermissionTimer -= dt;
      if (this.survivalIntermissionTimer <= 0) {
        this.beginSurvivalWave(this.survivalWave + 1);
      }
      return;
    }
    const cfg = survivalWaveConfig(this.survivalWave);
    if (this.survivalQueued > 0) {
      this.survivalSpawnTimer -= dt;
      if (this.survivalSpawnTimer <= 0 && this.survivalEnemiesAlive() < cfg.maxSimultaneous) {
        this.deploySurvivalEnemy();
        this.survivalSpawnTimer = cfg.spawnIntervalSec;
        this.emitHud();
      }
      return;
    }
    if (isSurvivalWaveCleared(this.survivalWave, this.survivalEnemiesAlive(), this.survivalQueued)) {
      this.survivalWavesCleared = this.survivalWave;
      const bonus = cfg.waveClearBonus;
      this.awardSurvivalPoints(bonus);
      // Respiro entre ondas: vida/colete parciais, 1 frag e carregadores
      // cheios (a bazuca mantém a reserva da partida, como no respawn).
      this.player.hp = Math.min(100, Math.max(this.player.hp, 70));
      this.player.armor = Math.min(60, this.player.armor + 25);
      this.player.fragGrenades = Math.min(5, this.player.fragGrenades + 1);
      for (const id of WEAPON_ORDER) {
        if (id !== 'bazuca') this.player.magAmmo[id] = this.getEffectiveMagSize(id);
      }
      this.survivalIntermissionTimer = SURVIVAL_INTERMISSION_SEC;
      this.player.streakBanner = `ONDA ${this.survivalWave} LIMPA! (+${bonus} PTS)`;
      this.player.streakBannerTimer = 3;
      this.player.medkitNotice = `PRÓXIMA ONDA EM ${SURVIVAL_INTERMISSION_SEC}S · VIDA/COLETE REPOSTOS`;
      this.player.medkitNoticeTimer = 3;
      this.pushRadio('COMANDO', this.player.team, `Onda ${this.survivalWave} limpa. Prepara-te para a próxima.`);
      this.emitHud();
    }
  }

  public startMatch(
    difficulty: DifficultyId,
    targetKills: number,
    options?: {
      blueBotCount?: number;
      redBotCount?: number;
      online?: OnlineMatchConfig;
      mapId?: MapId;
      mode?: GameModeId;
    },
  ): void {
    this.audio.ensureStarted();
    this.audio.setAmbientActive(true);
    this.clearRemotePlayers();
    this.onlineConfig = options?.online ?? null;
    this.transport = options?.online ? options.online.transport : new LocalBotTransport();
    this.netSeq = 0;
    this.netStateAccum = 0;
    this.botSnapAccum = 0;

    if (options?.mapId && options.mapId !== this.currentMapId) {
      this.setMap(options.mapId);
    } else {
      const procMap = generateTacticalMapLayout(Date.now(), this.currentMapId);
      STATIC_COLLIDERS.length = 0;
    clearBotPathCache();
      STATIC_COLLIDERS.push(...procMap.props);
    }

    this.difficulty = difficulty;
    // Sobrevivência é só contra bots, sem servidor: com online cai
    // sempre para o 4v4 clássico, mesmo se o menu pedir ondas.
    this.gameMode = options?.mode === 'sobrevivencia' && !options?.online ? 'sobrevivencia' : 'equipas';
    this.survivalWave = 0;
    this.survivalWavesCleared = 0;
    // HUD honesto logo no arranque: onda 1 já conta como a caminho.
    this.survivalQueued = this.isSurvival ? survivalWaveConfig(1).totalEnemies : 0;
    this.survivalWaveTotal = this.survivalQueued;
    this.survivalSpawnIndex = 0;
    this.survivalSpawnTimer = 0;
    this.survivalIntermissionTimer = this.isSurvival ? SURVIVAL_FIRST_WAVE_DELAY_SEC : 0;
    this.survivalHuntTimer = 0;
    this.survivalGameOverTimer = 0;
    this.survivalDefeated = 0;
    this.survivalDeployedIds.clear();
    this.survivalBotMaxHp.clear();
    this.targetKills = targetKills;
    // Na Sobrevivência não há relógio a terminar: o HUD mostra o tempo
    // decorrido (emitHud) e a partida acaba quando o jogador cai.
    this.timeRemainingSec = this.isSurvival ? 0 : this.matchDurationSec;
    this.matchElapsedSec = 0;
    this.blueScore = 0;
    this.redScore = 0;
    this.radioFeed = [];
    this.killFeed = [];

    const selfTeam: TeamId = options?.online?.selfTeam ?? this.loadout.playerSide ?? 'blue';
    const spawnPt = selfTeam === 'blue' ? PLAYER_SPAWN : RED_SPAWNS[0];
    this.player.team = selfTeam;
    if (this.rightGloveMat) {
      this.rightGloveMat.color.setHex(
        resolveSoldierPalette(selfTeam, this.loadout.playerFaction, this.loadout.soldierCamo).primaryHex,
      );
    }
    this.player.x = spawnPt.x;
    this.player.y = spawnPt.y;
    this.player.z = spawnPt.z;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.vz = 0;
    this.player.kx = 0;
    this.player.kz = 0;
    this.jumpQueued = false;
    this.vmWallClearance = 0;
    this.botKnockback.clear();
    this.player.yaw = selfTeam === 'blue' ? 0 : Math.PI;
    this.player.pitch = 0;
    this.player.hp = 100;
    this.player.armor = 60;
    this.player.shield = 0;
    this.exitCover();
    this.pendingChest = null;
    this.tempWeapon = null;
    this.player.alive = true;
    this.player.respawnTimer = 0;
    this.player.deathPos = null;
    this.player.spawnShieldTimer = 2.0;
    this.player.grounded = true;
    this.player.crouching = false;
    this.player.sprinting = false;
    this.player.stamina = 100;
    this.player.staminaExhausted = false;
    this.player.staminaCooldownRemaining = 0;
    this.player.lean = 0;
    this.player.currentLeanOffset = 0;
    this.player.weaponId = 'vk7';
    this.player.grenadeType = 'frag';
    this.player.fragGrenades = 5;
    this.player.smokeGrenades = 2;
    this.player.magAmmo = {
      vk7: this.getEffectiveMagSize('vk7'),
      m870: this.getEffectiveMagSize('m870'),
      awpx: this.getEffectiveMagSize('awpx'),
      mpx9: this.getEffectiveMagSize('mpx9'),
      scarh: this.getEffectiveMagSize('scarh'),
      bazuca: this.getEffectiveMagSize('bazuca'),
      faca: 0,
    };
    this.player.bazucaReserve = BAZUCA_RESERVE_PER_MATCH;
    this.player.isReloading = false;
    this.player.reloadTimer = 0;
    this.player.fireCooldown = 0;
    this.player.adsActive = false;
    this.player.recoilPitch = 0;
    this.player.kills = 0;
    this.player.deaths = 0;
    this.player.assists = 0;
    this.player.killStreak = 0;
    this.player.lastKillTime = -100;
    this.player.streakBanner = null;
    this.player.streakBannerTimer = 0;
    this.player.medkitNotice = null;
    this.player.medkitNoticeTimer = 0;
    this.player.shotsFired = 0;
    this.player.shotsHit = 0;
    this.player.headshots = 0;
    this.player.damageDealt = 0;
    this.player.grenadeKills = 0;
    this.player.hitMarkerTimer = 0;
    this.player.damageFlashTimer = 0;
    this.player.grenadesThrown = 0;
    this.camPunchPitch = 0;
    this.camPunchYaw = 0;
    this.camPunchRoll = 0;
    this.vmPunchZ = 0;
    this.vmPunchPitch = 0;
    this.vmPunchYaw = 0;
    this.vmPunchRoll = 0;
    this.fovKick = 0;
    this.pendingRadioReplies = [];
    this.healthStationTimers.clear();
    this.mysteryChestTimers.clear();
    this.shieldPickupTimers.clear();
    this.recentDamagers.clear();
    this.mysteryChestsOpened = 0;
    this.matchPointsEarned = 0;
    this.weaponStats = {
      vk7: { shotsFired: 0, shotsHit: 0, kills: 0 },
      m870: { shotsFired: 0, shotsHit: 0, kills: 0 },
      awpx: { shotsFired: 0, shotsHit: 0, kills: 0 },
      mpx9: { shotsFired: 0, shotsHit: 0, kills: 0 },
      scarh: { shotsFired: 0, shotsHit: 0, kills: 0 },
      bazuca: { shotsFired: 0, shotsHit: 0, kills: 0 },
      faca: { shotsFired: 0, shotsHit: 0, kills: 0 },
    };
    // Sobrevivência: um bucket por onda, criado em beginSurvivalWave.
    this.roundBuckets = this.isSurvival ? [] : Array.from({ length: 5 }, (_, idx) => ({
      round: idx + 1,
      label: `R${idx + 1}`,
      blueKills: 0,
      redKills: 0,
      playerKills: 0,
      playerDeaths: 0,
      shotsFired: 0,
      shotsHit: 0,
      headshots: 0,
    }));
    this.initLocalPlayerRig();

    for (const g of this.grenades) {
      g.active = false;
      g.group.visible = false;
    }
    for (const r of this.rockets) {
      r.active = false;
      r.group.visible = false;
    }
    for (const ex of this.explosions) {
      ex.active = false;
      ex.fireball.visible = false;
      ex.shockwave.visible = false;
      ex.light.intensity = 0;
    }
    for (const sc of this.smokeClouds) {
      sc.active = false;
      sc.group.visible = false;
    }
    for (const dp of this.dustPuffs) {
      dp.active = false;
      dp.mesh.visible = false;
    }
    for (const dec of this.impactDecals) {
      dec.active = false;
      dec.group.visible = false;
    }

    if (this.isSurvival) {
      // A solo contra o pool inimigo: ninguém entra até à onda 1.
      const enemyTeam: TeamId = selfTeam === 'blue' ? 'red' : 'blue';
      this.spawnAllBots(
        enemyTeam === 'blue' ? SURVIVAL_POOL_SIZE : 0,
        enemyTeam === 'red' ? SURVIVAL_POOL_SIZE : 0,
      );
      for (const bot of this.bots) {
        bot.alive = false;
        bot.hp = 0;
        bot.respawnTimer = 0;
        const rig = this.botRigs.get(bot.id);
        if (rig) rig.root.visible = false;
      }
      this.player.medkitNotice = 'SOBREVIVÊNCIA · SEM REENTRADA — AGUENTA AS ONDAS';
      this.player.medkitNoticeTimer = 3.2;
      this.pushRadio('COMANDO', selfTeam, 'Sobrevivência: estás sozinho. Se caíres, termina.');
    } else {
      const defaultBlueBots = selfTeam === 'blue' ? 3 : 4;
      const defaultRedBots = selfTeam === 'red' ? 3 : 4;
      this.spawnAllBots(options?.blueBotCount ?? defaultBlueBots, options?.redBotCount ?? defaultRedBots);
    }

    // Conversas de rádio entre aliados/inimigos: só offline (bots).
    if (options?.online) {
      this.setupOnlineListeners(options.online);
    } else if (!this.isSurvival) {
      const leadAlly = selfTeam === 'blue' ? 'RAFA' : 'KIKO';
      const leadEnemy = selfTeam === 'blue' ? 'KIKO' : 'RAFA';
      const enemyTeam: TeamId = selfTeam === 'blue' ? 'red' : 'blue';
      // Abertura verdadeira: os líderes assumem já a rota que anunciam;
      // os restantes escolhem objetivos por papel/lane no primeiro tick.
      const allyBot = this.bots.find((b) => b.name === leadAlly);
      if (allyBot) {
        assignBotGoal(allyBot, { waypointId: 'ave_under_center', kind: 'patrol' }, 0, { announce: false });
      }
      this.pushRadio(leadAlly, selfTeam, 'A avançar pela Rua Central. Cuidado com o túnel e a ponte.');
      const enemyBot = this.bots.find((b) => b.name === leadEnemy);
      if (enemyBot) {
        assignBotGoal(enemyBot, { waypointId: 'bridge_center', kind: 'patrol' }, 0, { announce: false });
        this.pendingRadioReplies.push({
          dueTime: 2.0,
          sender: leadEnemy,
          team: enemyTeam,
          text: 'A avançar para a Ponte. Olhos abertos.',
        });
      }
    }

    this.camera.position.set(this.player.x, this.player.y + 1.56, this.player.z);
    this.camera.rotation.set(0, this.player.yaw, 0, 'YXZ');
    this.camera.fov = 72;
    this.camera.updateProjectionMatrix();
    this.setPhase('playing');
    this.emitHud();
  }

  public setPhase(next: GamePhase): void {
    this.phase = next;
    if (next === 'playing') {
      this.viewmodelRoot.visible = this.cameraPerspective === 'first';
      this.audio.setMenuMusicMode('none');
      this.audio.setAmbientActive(true);
    } else {
      this.viewmodelRoot.visible = false;
      if (this.localPlayerRig) this.localPlayerRig.root.visible = false;
      this.heldGrenadeRoot.visible = false;
      this.grenadeArcLine.visible = false;
      this.grenadeLandingRing.visible = false;
      this.audio.setAmbientActive(false);
      this.keys.clear();
      this.mouseFiring = false;
      this.touchFiring = false;
      this.joyMove.x = 0;
      this.joyMove.y = 0;
      this.grenadeCharging = false;
      this.grenadeCharge = 0;
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    }
  }

  public setMenuMusicMode(mode: 'none' | 'menu' | 'shop'): void {
    this.audio.setMenuMusicMode(mode);
  }

  public toggleCameraPerspective(): void {
    if (this.cover) {
      // Em cobertura a vista é 3.ª pessoa (GTA); V troca a vista a que
      // regressas ao sair, sem partir a cobertura.
      const returnView = this.preCoverPerspective ?? 'third';
      this.preCoverPerspective = returnView === 'first' ? 'third' : 'first';
      this.audio.scheduleClick(0, 620, 920, 0.04, 0.12, 'triangle');
      this.emitHud();
      return;
    }
    this.cameraPerspective = this.cameraPerspective === 'first' ? 'third' : 'first';
    this.audio.scheduleClick(0, 620, 920, 0.04, 0.12, 'triangle');
    this.emitHud();
  }

  public setCameraPerspective(p: CameraPerspective): void {
    if (this.cover) {
      this.preCoverPerspective = p;
      this.emitHud();
      return;
    }
    if (this.cameraPerspective === p) return;
    this.cameraPerspective = p;
    this.emitHud();
  }

  /** Sai da cobertura por qualquer via e regressa à vista anterior. */
  private exitCover(): void {
    if (!this.cover) return;
    this.cover = null;
    this.coverSnap = null;
    this.blindFireBlend = 0;
    this.pendingBlindFireTimer = 0;
    if (this.preCoverPerspective) {
      this.cameraPerspective = this.preCoverPerspective;
      this.preCoverPerspective = null;
    }
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  public setLookSensitivity(sensX: number, sensY = sensX): void {
    this.lookSensitivityX = THREE.MathUtils.clamp(sensX, 0.3, 3.5);
    this.lookSensitivityY = THREE.MathUtils.clamp(sensY, 0.3, 3.5);
  }

  public setAimAssistEnabled(enabled: boolean): void {
    this.aimAssistEnabled = enabled;
    this.emitHud();
  }

  public setAdsZoom(zoom: number): void {
    this.adsZoom = clampAdsZoom(zoom);
    this.emitHud();
  }

  /** Botões +/- e teclas +/-/roda: passo de 0,1 entre 0,8x e 1,5x. */
  public adjustAdsZoom(deltaSteps: number): void {
    this.setAdsZoom(this.adsZoom + deltaSteps * 0.1);
    try {
      window.localStorage.setItem('strike_war_team_ads_zoom', String(this.adsZoom));
    } catch {
      /* modo privado */
    }
    this.player.medkitNotice = `ZOOM DE MIRA ${this.adsZoom.toFixed(1)}x`;
    this.player.medkitNoticeTimer = 1.1;
    this.emitHud();
  }

  public getAdsZoom(): number {
    return this.adsZoom;
  }

  /**
   * Superfície utilizável a partir daqui: o jogador tem de estar em
   * frente à face (não já para lá do canto, do lado exposto) — senão o
   * encosto arrastava-o à volta da esquina exposto de costas.
   */
  private usableCoverSurface(surf: CoverSurface | null): CoverSurface | null {
    if (!surf) return null;
    const tCoord = surf.nx !== 0 ? this.player.z : this.player.x;
    if (tCoord < surf.tMin - 0.45 || tCoord > surf.tMax + 0.45) return null;
    return surf;
  }

  /**
   * Cobertura estilo GTA (tecla X / botão COBERTURA): encosta à parede,
   * caixa ou carro mais próximo; repetir, saltar, correr ou empurrar para
   * longe da parede sai suavemente. Mirar/disparar espreita (peek).
   */
  public toggleCover(): void {
    if (this.phase !== 'playing' || !this.player.alive) return;
    if (!this.cover && !this.player.grounded) return; // encostar só no chão
    this.audio.ensureStarted();
    if (this.cover) {
      this.exitCover();
      this.coverSnap = null;
      this.player.medkitNotice = 'SAÍSTE DA COBERTURA';
      this.player.medkitNoticeTimer = 1.0;
      this.emitHud();
      return;
    }
    const surf = this.usableCoverSurface(
      this.coverCandidate ??
        findCoverSurface(this.player.x, this.player.y, this.player.z, this.player.yaw, STATIC_COLLIDERS),
    );
    if (!surf) {
      this.player.medkitNotice = 'SEM COBERTURA AQUI — ENCOSTA A UMA PAREDE/CAIXA/CARRO';
      this.player.medkitNoticeTimer = 1.6;
      this.emitHud();
      return;
    }
    // Encosta: costas/ombro junto à face (0,46 m), sem atravessar.
    // A coordenada ao longo da parede é puxada para DENTRO da face
    // (≥0,5 m de cada canto): junto ao canto, o ponto mais próximo é a
    // esquina e o corpo ficava meio fora da parede, exposto na rua
    // (fotos do João). Agora encosta sempre atrás da parede.
    const tFace = surf.nx !== 0 ? surf.faceZ : surf.faceX;
    const tClamped = clampCoverTangentCoord(tFace, surf.tMin, surf.tMax);
    const faceInX = surf.nx !== 0 ? surf.faceX : tClamped;
    const faceInZ = surf.nz !== 0 ? surf.faceZ : tClamped;
    const targetX = faceInX + surf.nx * 0.46;
    const targetZ = faceInZ + surf.nz * 0.46;
    const resolved = resolveHorizontalCollision(
      targetX,
      targetZ,
      this.player.y,
      this.player.crouching ? 1.25 : 1.78,
      0.44,
    );
    // Entrada suave (sem teleporte): desliza até encostar em ~0,25 s.
    this.coverSnap = { x: resolved.x, z: resolved.z };
    this.coverSnapTimer = 0.7; // encosto inicial apenas; nunca puxa para sempre
    this.player.vx = 0;
    this.player.vz = 0;
    this.player.lean = 0;
    this.player.sprinting = false;
    if (surf.low) this.player.crouching = true;
    const aim0 = this.getPlayerAimDirection();
    this.cover = { ...surf, faceX: faceInX, faceZ: faceInZ, peek: 0, peekSide: aim0.x * surf.tx + aim0.z * surf.tz >= 0 ? 1 : -1, peekLocked: false };
    // GTA: cobertura é sempre em 3.ª pessoa — vês para lá da parede
    // com o personagem protegido. Ao sair, volta à vista anterior.
    if (this.cameraPerspective === 'first') {
      this.preCoverPerspective = 'first';
      this.cameraPerspective = 'third';
    } else {
      this.preCoverPerspective = null;
    }
    this.player.medkitNotice = surf.low
      ? 'COBERTURA BAIXA — MIRAR ESPREITA POR CIMA · DISPARAR SEM MIRAR = BLIND FIRE · X SAI'
      : 'EM COBERTURA — MIRAR ESPREITA NO CANTO · DISPARAR SEM MIRAR = BLIND FIRE · X SAI';
    this.player.medkitNoticeTimer = 1.8;
    this.audio.scheduleClick(0, 420, 300, 0.05, 0.1, 'triangle');
    this.emitHud();
  }

  /** Interagir contextual (E / botão ABRIR): caixa mistério ao alcance. */
  public interact(): boolean {
    if (this.phase !== 'playing' || !this.player.alive || this.pendingChest) return false;
    const chest = MYSTERY_CHESTS.find((c) => c.id === this.chestPromptId);
    if (!chest) return false;
    if ((this.mysteryChestTimers.get(chest.id) ?? 0) > 0) return false;
    this.audio.ensureStarted();
    this.pendingChest = { id: chest.id, timer: CHEST_OPEN_CHANNEL_SEC };
    this.player.medkitNotice = 'A ABRIR CAIXA MISTÉRIO…';
    this.player.medkitNoticeTimer = CHEST_OPEN_CHANNEL_SEC + 0.2;
    this.emitHud();
    return true;
  }

  /**
   * Posição do OLHO/arma no peek (câmara, mira, origem do tiro): pode
   * passar o canto. O corpo (rig/hitbox) usa coverBodyPos — antes os
   * dois partilhavam um deslocamento de 0,62 m e o tronco inteiro
   * saía de trás da parede, exposto de costas ao lado dela.
   */
  private exposedPlayerPos(): { x: number; y: number; z: number } {
    if (!this.cover || this.cover.peek <= 0.01) {
      return { x: this.player.x, y: this.player.y, z: this.player.z };
    }
    if (this.cover.low) {
      // Baixa: olho levanta por cima e desloca para o lado do peek
      // (antes ficava no centro e a câmara, deslocada para um canto
      // fixo, fazia a mira convergir inclinada para a caixa).
      const off = 0.18 * this.cover.peek * this.cover.peekSide;
      return {
        x: this.player.x + this.cover.tx * off,
        y: this.player.y,
        z: this.player.z + this.cover.tz * off,
      };
    }
    const off = coverEyePeekOffset(this.coverEdgeDist(), this.cover.peek) * this.cover.peekSide;
    return {
      x: this.player.x + this.cover.tx * off,
      y: this.player.y,
      z: this.player.z + this.cover.tz * off,
    };
  }

  /** Centro do corpo no peek: sempre atrás do canto (só ombro espreita). */
  private coverBodyPos(): { x: number; y: number; z: number } {
    if (!this.cover || this.cover.peek <= 0.01 || this.cover.low) {
      return { x: this.player.x, y: this.player.y, z: this.player.z };
    }
    const off = coverBodyPeekOffset(this.coverEdgeDist(), this.cover.peek) * this.cover.peekSide;
    return {
      x: this.player.x + this.cover.tx * off,
      y: this.player.y,
      z: this.player.z + this.cover.tz * off,
    };
  }

  /** Distância do corpo ao canto da cobertura no lado do peek (m). */
  private coverEdgeDist(): number {
    if (!this.cover) return Infinity;
    const tCoord = this.cover.nx !== 0 ? this.player.z : this.player.x;
    const tSign = this.cover.nx !== 0 ? this.cover.tz : this.cover.tx;
    return coverEdgeDistance(tCoord, tSign, this.cover.peekSide, this.cover.tMin, this.cover.tMax);
  }

  /**
   * Escolhe e BLOQUEIA o lado do peek uma vez (mirar ou blind fire).
   * Fica bloqueado enquanto a mira/gatilho estiver ativo: o boneco
   * nunca troca de lado sozinho a meio do peek.
   */
  private ensureCoverPeekLocked(manualAlong = 0): void {
    if (!this.cover) return;
    const aim = this.getPlayerAimDirection();
    const alongAim = aim.x * this.cover.tx + aim.z * this.cover.tz;
    if (this.cover.peekLocked) {
      // Troca deliberada de canto: mirar claramente para o outro lado
      // ou deslizar forte para lá troca o lado (com histerese — pequenas
      // variações nunca invertem). Antes o lado ficava preso ao inicial
      // e no outro canto não dava para atirar / os tiros iam inclinados.
      const next = coverPeekSideSwitch(this.cover.peekSide, alongAim, manualAlong);
      if (next !== this.cover.peekSide) {
        this.cover.peekSide = next;
        this.cover.peek *= 0.25; // recolhe antes de espreitar no outro canto
        this.blindFireBlend *= 0.25;
      }
      return;
    }
    const tCoord = this.cover.nx !== 0 ? this.player.z : this.player.x;
    const tSign = this.cover.nx !== 0 ? this.cover.tz : this.cover.tx;
    const edgePos = coverEdgeDistance(tCoord, tSign, 1, this.cover.tMin, this.cover.tMax);
    const edgeNeg = coverEdgeDistance(tCoord, tSign, -1, this.cover.tMin, this.cover.tMax);
    this.cover.peekSide = chooseCoverPeekSide(alongAim, edgePos, edgeNeg, this.cover.peekSide);
    this.cover.peekLocked = true;
  }

  /**
   * Lean efetivo (olho/câmara/tiro partilham o mesmo valor): travado
   * por parede lateral para nunca disparar através do canto. Em
   * cobertura o lean é zero — quem expõe é o peek.
   */
  private currentSafeLeanOffset(): number {
    if (this.cover) return 0;
    const raw = this.player.currentLeanOffset;
    if (Math.abs(raw) <= 0.02) return raw;
    const sign = Math.sign(raw);
    const rightX = Math.cos(this.player.yaw);
    const rightZ = -Math.sin(this.player.yaw);
    const eyeHeight = this.player.crouching ? 1.08 : 1.56;
    const wall = raycastEnvironment(
      { x: this.player.x, y: this.player.y + eyeHeight, z: this.player.z },
      { x: rightX * sign, y: 0, z: rightZ * sign },
      Math.abs(raw) + 0.18,
      STATIC_COLLIDERS,
    );
    return safeLeanOffset(raw, wall ? wall.distance : null);
  }

  private expireTempWeapon(onDeath = false): void {
    if (!this.tempWeapon) return;
    const temp = this.tempWeapon;
    this.tempWeapon = null;
    if (temp.id === 'bazuca' && !(this.loadout.unlockedWeapons ?? []).includes('bazuca')) {
      this.player.magAmmo.bazuca = 0;
    }
    if (this.player.weaponId === temp.id && !(this.loadout.unlockedWeapons ?? []).includes(temp.id)) {
      // Volta à arma anterior sem passar pela validação de desbloqueio.
      this.player.weaponId = temp.prevWeapon;
      this.player.isReloading = false;
      this.player.adsActive = false;
      this.weaponDrawTimer = 0.3;
      for (const id of WEAPON_ORDER) {
        if (this.viewmodelWeapons?.[id]) this.viewmodelWeapons[id].visible = id === temp.prevWeapon;
      }
    }
    if (!onDeath && this.phase === 'playing') {
      this.player.medkitNotice = `ARMA TEMPORÁRIA ${WEAPONS[temp.id].shortLabel} TERMINOU`;
      this.player.medkitNoticeTimer = 1.6;
    }
  }

  // Mobile / HUD Control Hooks
  public setJoystickInput(x: number, y: number): void {
    this.joyMove.x = Math.max(-1, Math.min(1, x));
    this.joyMove.y = Math.max(-1, Math.min(1, y));
  }

  public applyLookDelta(dx: number, dy: number, isTouch = false): void {
    if (this.phase !== 'playing' || !this.player.alive) return;
    const rawMag = Math.hypot(dx, dy);

    if (isTouch) {
      // Curva previsível 1:1 com o dedo; só um empurrão suave em
      // flicks rápidos (antes chegava a 1,95x e a câmara "fugia").
      // dx/dy chegam em píxeis reais do ecrã (sem multiplicadores por
      // botão), por isso olhar, mirar e disparar a arrastar têm
      // exatamente a mesma sensibilidade.
      const flickBoost = rawMag > 12 ? Math.min(1.3, 1.0 + (rawMag - 12) * 0.012) : 1.0;
      // ADS reduz a sensibilidade em proporção do zoom da mira:
      // zoom 1,0x -> 0,66 | 1,5x -> 0,54 | luneta AWP -> 0,40.
      const adsFactor = this.player.adsActive
        ? this.player.weaponId === 'awpx'
          ? 0.4
          : 0.66 / Math.sqrt(this.adsZoom)
        : 1.0;

      // Assistência de mira LEVE e desligável (só telemóvel): magnetismo
      // suave quando a mira já está quase no alvo e há linha de vista
      // (antes puxava através de paredes e ignorava jogadores online).
      // Nunca roda a câmara sozinha: só abranda/puxa um pouco enquanto o
      // dedo arrasta. Sem aimbot.
      let touchFriction = 1.0;
      if (this.aimAssistEnabled) {
        const aimDir = this.getPlayerAimDirection();
        const eye = this.exposedPlayerPos();
        const eyeY = this.player.y + (this.player.crouching ? 1.08 : 1.56);
        let best: { x: number; y: number; z: number; crouching: boolean } | null = null;
        let bestDot = 0.988; // cone estreito (~9 graus)
        let bestDist = 80;
        const consider = (x: number, y: number, z: number, crouching: boolean) => {
          const tx = x - eye.x;
          const ty = y + (crouching ? 0.92 : 1.32) - eyeY;
          const tz = z - eye.z;
          const dist = Math.hypot(tx, ty, tz);
          if (dist < 1.2 || dist > 70) return;
          const dot = (tx * aimDir.x + ty * aimDir.y + tz * aimDir.z) / dist;
          if (dot <= bestDot) return;
          if (
            !hasLineOfSight(
              { x: eye.x, y: eyeY, z: eye.z },
              { x, y: y + (crouching ? 0.92 : 1.32), z },
              STATIC_COLLIDERS,
              [],
            )
          ) {
            return;
          }
          bestDot = dot;
          bestDist = dist;
          best = { x, y, z, crouching };
        };
        for (const b of this.bots) {
          if (b.alive && b.team !== this.player.team) consider(b.x, b.y, b.z, b.crouching);
        }
        for (const rp of this.remotePlayers.values()) {
          if (rp.alive && rp.team !== this.player.team) consider(rp.x, rp.y, rp.z, rp.crouching);
        }
        if (best) {
          const target = best as { x: number; y: number; z: number; crouching: boolean };
          touchFriction = bestDot > 0.997 ? 0.9 : 0.95;
          if (rawMag > 0.35 && bestDist > 1.2) {
            const tx = target.x - eye.x;
            const ty = target.y + (target.crouching ? 0.92 : 1.32) - eyeY;
            const tz = target.z - eye.z;
            const targetYaw = Math.atan2(-tx, -tz);
            let yawDiff = targetYaw - this.player.yaw;
            while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
            while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
            const horiz = Math.hypot(tx, tz);
            const targetPitch = Math.atan2(ty, Math.max(0.1, horiz));
            const pitchDiff = targetPitch - this.player.pitch;
            const pullStrength = Math.min(0.1, 0.03 + rawMag * 0.0025);
            this.pendingLookYaw += yawDiff * pullStrength;
            this.pendingLookPitch += pitchDiff * pullStrength * 0.8;
          }
        }
      }

      // Ganho base: com os defaults 1,15/0,95 dá ~0,38°/px horizontal
      // e ~0,32°/px vertical — atravessar o ecrã roda ~150°, sem a
      // twitchiness anterior (~0,56°/px + boost até 1,95x).
      const baseTouchGain = 0.0058;
      const sensX = baseTouchGain * this.lookSensitivityX * adsFactor * flickBoost * touchFriction;
      const sensY = baseTouchGain * this.lookSensitivityY * adsFactor * flickBoost * touchFriction;
      this.pendingLookYaw -= dx * sensX;
      this.pendingLookPitch -= dy * sensY;
    } else {
      const accel = rawMag > 14 ? Math.min(1.25, 1.0 + (rawMag - 14) * 0.01) : 1.0;
      const adsFactor = this.player.adsActive ? (this.player.weaponId === 'awpx' ? 0.38 : 0.68) : 1.0;
      const baseMouseGain = 0.0024;
      const sensX = baseMouseGain * this.lookSensitivityX * adsFactor * accel;
      const sensY = baseMouseGain * this.lookSensitivityY * adsFactor * accel;
      this.player.yaw -= dx * sensX;
      this.player.pitch = THREE.MathUtils.clamp(this.player.pitch - dy * sensY, -1.35, 1.35);
    }

    this.lookSwayX = THREE.MathUtils.clamp(this.lookSwayX - dx * 0.0005, -0.045, 0.045);
    this.lookSwayY = THREE.MathUtils.clamp(this.lookSwayY + dy * 0.0004, -0.035, 0.035);
  }

  public quickTurn180(): void {
    if (this.phase !== 'playing' || !this.player.alive) return;
    this.audio.ensureStarted();
    this.pendingLookYaw = 0;
    this.pendingLookPitch = 0;
    this.player.yaw = (this.player.yaw + Math.PI) % (Math.PI * 2);
    this.audio.scheduleClick(0, 320, 140, 0.06, 0.12, 'sine');
    this.emitHud();
  }

  public setTouchFire(active: boolean): void {
    this.audio.ensureStarted();
    this.touchFiring = active;
    if (active && this.phase === 'playing') {
      this.player.sprinting = false;
      this.tryPlayerFire();
    }
  }

  public toggleAds(): void {
    if (this.phase !== 'playing') return;
    this.audio.ensureStarted();
    // Com a faca, MIRAR/botão direito = golpe pesado (estilo CS:GO).
    if (this.player.weaponId === 'faca') { this.tryKnifeAttack(true); return; }
    this.player.adsActive = !this.player.adsActive;
    if (this.player.adsActive) this.player.sprinting = false;
    this.emitHud();
  }

  public setAds(active: boolean): void {
    if (this.phase !== 'playing') return;
    this.audio.ensureStarted();
    if (this.player.weaponId === 'faca') {
      if (active) this.tryKnifeAttack(true);
      return;
    }
    if (this.player.adsActive === active) return;
    this.player.adsActive = active;
    if (active) this.player.sprinting = false;
    this.emitHud();
  }

  public setGrenadeType(type: GrenadeType): void {
    this.player.grenadeType = type;
    this.emitHud();
  }

  public toggleCrouch(): void {
    if (this.phase !== 'playing') return;
    // agachar em cobertura não sai (GTA): só botão SAIR, correr ou saltar
    this.player.crouching = !this.player.crouching;
    if (this.player.crouching) this.player.sprinting = false;
    this.emitHud();
  }

  public triggerJump(): void {
    if (this.phase !== 'playing' || !this.player.alive) return;
    this.exitCover(); // saltar sai da cobertura
    this.audio.ensureStarted();
    if (this.player.grounded && !this.jumpQueued) {
      // 80 ms anticipation: knees load and arms swing back (rig jumpPrep
      // + viewmodel dip in stepPlayer), then takeoff. Short enough to
      // still feel responsive, long enough to read as a real jump prep.
      this.jumpQueued = true;
      this.jumpPrepTimer = 0.08;
      this.player.crouching = false;
    }
  }

  private executeJumpTakeoff(): void {
    // vy 7.5 with gravity 18.5 => apex 7.5^2/(2*18.5) ~= 1.52 m.
    // Still far below bridge-deck (feet >= 2.40 m) and rooftop (>= 4.50 m)
    // floor thresholds, and horizontal colliders/map bounds are unchanged,
    // so the jump cannot climb walls/bridge or leave the map.
    this.player.vy = 7.5;
    this.player.grounded = false;
    this.vmLandDipVel += 0.2; // viewmodel lags down on takeoff push
    this.audio.playJump();
    this.spawnParticles({ x: this.player.x, y: this.player.y + 0.08, z: this.player.z }, 12, 0xd6d3d1, 3.8, 0.52);
    this.spawnParticles({ x: this.player.x, y: this.player.y + 0.12, z: this.player.z }, 8, 0x94a3b8, 2.8, 0.48);
  }

  public toggleLean(dir: -1 | 1): void {
    if (this.phase !== 'playing') return;
    if (this.cover) return; // em cobertura quem expõe é o peek, não o lean
    this.player.lean = this.player.lean === dir ? 0 : dir;
    this.emitHud();
  }

  public selectWeapon(id: WeaponId): void {
    if (this.player.weaponId === id) return;
    const isStarter = id === 'vk7' || id === 'm870' || id === 'awpx' || id === 'faca';
    const isTemp = this.tempWeapon?.id === id;
    if (!isStarter && !isTemp && !(this.loadout.unlockedWeapons ?? []).includes(id)) {
      this.player.medkitNotice = `DESBLOQUEIA ${WEAPONS[id].shortLabel} NO INVENTÁRIO!`;
      this.player.medkitNoticeTimer = 1.8;
      this.emitHud();
      return;
    }
    this.audio.ensureStarted();
    this.player.weaponId = id;
    this.player.isReloading = false;
    this.player.reloadTimer = 0;
    this.player.adsActive = false;
    this.weaponDrawTimer = 0.34; // full lower-then-raise draw curve
    this.audio.scheduleClick(0.02, 540, 860, 0.04, 0.12, 'triangle');
    this.viewmodelWeapons.vk7.visible = id === 'vk7';
    this.viewmodelWeapons.m870.visible = id === 'm870';
    this.viewmodelWeapons.awpx.visible = id === 'awpx';
    this.viewmodelWeapons.mpx9.visible = id === 'mpx9';
    this.viewmodelWeapons.scarh.visible = id === 'scarh';
    this.viewmodelWeapons.bazuca.visible = id === 'bazuca';
    this.viewmodelWeapons.faca.visible = id === 'faca';
    this.emitHud();
  }

  public triggerReload(): void {
    if (this.phase !== 'playing' || !this.player.alive) return;
    if (this.player.weaponId === 'faca') return; // faca não recarrega
    this.audio.ensureStarted();
    const effectiveMag = this.getEffectiveMagSize(this.player.weaponId);
    if (this.player.isReloading || this.player.magAmmo[this.player.weaponId] >= effectiveMag) return;
    if (
      this.player.weaponId === 'bazuca' &&
      (this.player.bazucaReserve <= 0 ||
        (this.tempWeapon?.id === 'bazuca' && !(this.loadout.unlockedWeapons ?? []).includes('bazuca')))
    ) {
      this.player.medkitNotice = 'SEM FOGUETES! RESERVA ESGOTADA NESTA PARTIDA';
      this.player.medkitNoticeTimer = 2.0;
      this.audio.scheduleClick(0, 180, 90, 0.04, 0.14, 'sawtooth');
      this.emitHud();
      return;
    }
    this.player.isReloading = true;
    this.player.reloadTimer = this.getEffectiveReloadDuration(this.player.weaponId);
    this.player.adsActive = false;
    this.audio.playReload(this.player.weaponId);
    this.emitHud();
  }

  public beginGrenadeCharge(overrideType?: GrenadeType): void {
    if (this.phase !== 'playing' || !this.player.alive) return;
    this.audio.ensureStarted();
    const targetType = overrideType ?? this.player.grenadeType;
    if (targetType === 'frag' && this.player.fragGrenades <= 0) {
      this.player.medkitNotice = 'SEM GRANADAS DE FRAG!';
      this.player.medkitNoticeTimer = 1.6;
      this.audio.scheduleClick(0, 180, 90, 0.04, 0.14, 'sawtooth');
      this.emitHud();
      return;
    }
    if (targetType === 'smoke' && this.player.smokeGrenades <= 0) {
      this.player.medkitNotice = 'SEM GRANADAS DE FUMO!';
      this.player.medkitNoticeTimer = 1.6;
      this.audio.scheduleClick(0, 180, 90, 0.04, 0.14, 'sawtooth');
      this.emitHud();
      return;
    }
    this.player.grenadeType = targetType;
    this.grenadeCharging = true;
    this.grenadeCharge = 0.28;
    this.grenadeChargeStartTime = performance.now();
    const isSmoke = targetType === 'smoke';
    this.grenadeArcMat.color.setHex(isSmoke ? 0x7dd3fc : 0xf59e0b);
    this.grenadeLandingRingMat.color.setHex(isSmoke ? 0x7dd3fc : 0xf59e0b);
    this.heldFragVisual.visible = !isSmoke;
    this.heldSmokeVisual.visible = isSmoke;
    this.audio.playGrenadePin();
    this.emitHud();
  }

  public releaseGrenadeThrow(): void {
    if (!this.grenadeCharging) return;
    this.grenadeCharging = false;
    this.grenadeArcLine.visible = false;
    this.grenadeLandingRing.visible = false;
    if (this.phase !== 'playing' || !this.player.alive) return;

    const chargeDuration = (performance.now() - this.grenadeChargeStartTime) / 1000;
    // Quick tap (< 0.22s) throws with strong combat toss speed like in CS:GO/GTA
    const power = chargeDuration < 0.22 ? 22.0 : (8.0 + this.grenadeCharge * 24.0);
    const dir = this.getPlayerAimDirection();
    const eyeY = this.player.y + (this.player.crouching ? 1.08 : 1.56);
    const origin = { x: this.player.x + dir.x * 0.6, y: eyeY, z: this.player.z + dir.z * 0.6 };
    const velocity = { x: dir.x * power, y: dir.y * power + 4.4, z: dir.z * power };
    const gType = this.player.grenadeType;

    if (gType === 'frag') {
      if (this.player.fragGrenades <= 0) return;
      this.player.fragGrenades--;
    } else {
      if (this.player.smokeGrenades <= 0) return;
      this.player.smokeGrenades--;
    }

    this.spawnGrenade(origin, velocity, 'player', this.player.team, false, gType);
    if (this.onlineConfig) {
      this.onlineConfig.transport.sendGrenade(origin, velocity, gType);
    } else if (Math.random() < 0.72) {
      // Survival-only reactive enemy/ally callout when player throws a grenade
      const enemy = this.bots.find((b) => b.team !== this.player.team && b.alive && Math.hypot(b.x - this.player.x, b.z - this.player.z) < 34);
      if (enemy) {
        if (gType === 'smoke') {
          notifyBotAlert(enemy, { x: this.player.x, y: this.player.y, z: this.player.z }, this.matchElapsedSec, 10);
          this.pendingRadioReplies.push({
            dueTime: this.matchElapsedSec + 0.55,
            sender: enemy.name,
            team: enemy.team,
            text: 'Estão a lançar fumo! A verificar esse flanco.',
          });
        } else {
          // Sai mesmo da zona: objetivo de cobertura longe do jogador.
          const moved = assignSupportAction(
            enemy,
            { x: this.player.x, y: this.player.y, z: this.player.z },
            this.matchElapsedSec,
            'cover',
          );
          this.pendingRadioReplies.push({
            dueTime: this.matchElapsedSec + 0.55,
            sender: enemy.name,
            team: enemy.team,
            text: moved ? `Granada a chegar! ${moved.text}` : 'Granada a chegar! Saiam daí!',
          });
        }
      }
    }
    this.grenadeThrowSwingTimer = 0.28;
    this.player.grenadesThrown++;
    this.audio.playGrenadeThrow();
    this.grenadeCharge = 0;
    this.emitHud();
  }

  public requestPointerLock(): void {
    if (this.phase !== 'playing') return;
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (!isTouch && document.pointerLockElement !== this.renderer.domElement) {
      this.renderer.domElement.requestPointerLock?.();
    }
  }

  private getPlayerAimDirection(): Vec3 {
    const pitch = this.player.pitch + this.player.recoilPitch;
    const cp = Math.cos(pitch);
    return {
      x: -Math.sin(this.player.yaw) * cp,
      y: Math.sin(pitch),
      z: -Math.cos(this.player.yaw) * cp,
    };
  }

  /**
   * 0..1 proximity of a wall/cover in front of the muzzle. Raycasts from
   * the chest along the aim; 1 = muzzle would be inside the wall, so the
   * pose raises/tucks the weapon instead of clipping through geometry.
   * Low cover below chest height correctly does not trigger it.
   */
  private weaponWallClearance(
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    weaponId: WeaponId,
    crouching: boolean,
  ): number {
    const reach = weaponReachMeters(weaponId);
    const cp = Math.cos(pitch);
    const dir: Vec3 = { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
    const origin: Vec3 = { x, y: y + (crouching ? 1.05 : 1.42), z };
    const hit = raycastEnvironment(origin, dir, reach + 0.3, STATIC_COLLIDERS);
    if (!hit) return 0;
    return THREE.MathUtils.clamp(1 - (hit.distance - 0.22) / reach, 0, 1);
  }

  /** Push direction (source -> victim) in victim-local space for flinch/fall. */
  private localPushDir(
    victimX: number,
    victimZ: number,
    victimYaw: number,
    sourcePos: Vec3,
  ): { x: number; z: number } {
    let dx = victimX - sourcePos.x;
    let dz = victimZ - sourcePos.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) {
      // Point-blank / self blast: push straight back from facing.
      return { x: 0, z: 1 };
    }
    dx /= len;
    dz /= len;
    const rightX = Math.cos(victimYaw);
    const rightZ = -Math.sin(victimYaw);
    const backX = Math.sin(victimYaw);
    const backZ = Math.cos(victimYaw);
    return { x: dx * rightX + dz * rightZ, z: dx * backX + dz * backZ };
  }

  private spawnGrenade(
    origin: Vec3,
    vel: Vec3,
    ownerId: string,
    ownerTeam: TeamId,
    isRemoteVisual = false,
    grenadeType: GrenadeType = 'frag',
  ): void {
    const slot = this.grenades.find((g) => !g.active) ?? this.grenades[0];
    slot.active = true;
    slot.x = origin.x;
    slot.y = origin.y;
    slot.z = origin.z;
    slot.vx = vel.x;
    slot.vy = vel.y;
    slot.vz = vel.z;
    slot.maxFuse = grenadeType === 'smoke' ? 1.55 : 2.15;
    slot.fuse = slot.maxFuse;
    slot.trailTimer = 0.03;
    slot.grenadeType = grenadeType;
    slot.ownerId = ownerId;
    slot.ownerTeam = ownerTeam;
    (slot as ActiveGrenade & { isRemoteVisual?: boolean }).isRemoteVisual = isRemoteVisual;
    slot.fragVisual.visible = grenadeType === 'frag';
    slot.smokeVisual.visible = grenadeType === 'smoke';
    slot.fuseLedMat.color.setHex(0xef4444);
    slot.group.position.set(origin.x, origin.y, origin.z);
    slot.group.visible = true;
  }

  private spawnExplosionFx(pos: Vec3, scale = 1): void {
    const fx = this.explosions.find((e) => !e.active) ?? this.explosions[0];
    fx.active = true;
    fx.age = 0;
    fx.duration = 0.48;
    fx.scale = scale;
    fx.fireball.position.set(pos.x, pos.y + 0.35, pos.z);
    fx.fireball.scale.setScalar(0.5);
    fx.fireballMat.opacity = 0.95;
    fx.fireballMat.color.setHex(0xfef9c3);
    fx.fireball.visible = true;

    fx.shockwave.position.set(pos.x, Math.max(0.08, pos.y + 0.05), pos.z);
    fx.shockwave.scale.setScalar(0.6);
    fx.shockwaveMat.opacity = 0.85;
    fx.shockwave.visible = true;

    fx.light.position.set(pos.x, pos.y + 1.1, pos.z);
    fx.light.intensity = this.isSoftwareGl ? 5.0 : 10.0;
  }

  private spawnParticles(
    pos: Vec3,
    count: number,
    colorHex: number,
    speed = 5.5,
    life = 0.45,
    gravity = 14,
    scale = 1,
    bounce = gravity > 8 ? 0.32 : 0,
  ): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.x = pos.x;
      p.y = pos.y;
      p.z = pos.z;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.7;
      const sp = speed * (0.4 + Math.random() * 0.8);
      p.vx = Math.sin(phi) * Math.cos(theta) * sp;
      p.vy = Math.cos(phi) * sp + 1.2;
      p.vz = Math.sin(phi) * Math.sin(theta) * sp;
      p.maxLife = life * (0.7 + Math.random() * 0.6);
      p.life = p.maxLife;
      p.scale = (0.7 + Math.random() * 0.9) * scale;
      p.gravity = gravity;
      p.bounce = bounce;
      p.color.setHex(colorHex);
      spawned++;
      if (spawned >= count) break;
    }
  }

  private spawnDirectionalParticles(
    pos: Vec3,
    normal: Vec3,
    count: number,
    colorHex: number,
    speed = 5.5,
    life = 0.45,
    coneSpread = 0.78,
    gravity = 15.0,
    scale = 0.9,
    bounce = gravity > 8 ? 0.38 : 0,
  ): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.x = pos.x + normal.x * 0.03;
      p.y = pos.y + normal.y * 0.03;
      p.z = pos.z + normal.z * 0.03;

      let dx = normal.x + (Math.random() - 0.5) * 2 * coneSpread;
      let dy = normal.y + (Math.random() - 0.5) * 2 * coneSpread + 0.12;
      let dz = normal.z + (Math.random() - 0.5) * 2 * coneSpread;
      const dot = dx * normal.x + dy * normal.y + dz * normal.z;
      if (dot < 0.15) {
        dx += normal.x * (0.35 - dot);
        dy += normal.y * (0.35 - dot);
        dz += normal.z * (0.35 - dot);
      }
      const len = Math.max(0.001, Math.hypot(dx, dy, dz));
      const sp = speed * (0.45 + Math.random() * 0.85);
      p.vx = (dx / len) * sp;
      p.vy = (dy / len) * sp;
      p.vz = (dz / len) * sp;
      p.maxLife = life * (0.72 + Math.random() * 0.56);
      p.life = p.maxLife;
      p.scale = scale * (0.65 + Math.random() * 0.75);
      p.gravity = gravity;
      p.bounce = bounce;
      p.color.setHex(colorHex);
      spawned++;
      if (spawned >= count) break;
    }
  }

  /**
   * Body-hit feedback kept discreet: a small directional spray along the
   * shot line (never a big opaque blob in the shooter's face), drops
   * fall with gravity and die on the floor.
   */
  private spawnHitParticles(point: Vec3, dir: Vec3, headshot: boolean): void {
    this.spawnDirectionalParticles(
      point,
      dir,
      headshot ? 6 : 4,
      0x991b1b,
      2.6,
      0.32,
      0.55,
      15,
      0.34,
      0.15,
    );
    this.spawnDirectionalParticles(
      point,
      { x: -dir.x * 0.4, y: 0.5, z: -dir.z * 0.4 },
      2,
      0xdc2626,
      1.6,
      0.26,
      0.7,
      15,
      0.3,
      0.15,
    );
  }

  private spawnDustPuff(
    pos: Vec3,
    normal: Vec3,
    colorHex: number,
    speed: number,
    life: number,
    startScale: number,
    endScale: number,
    opacity = 0.48,
  ): void {
    const slot = this.dustPuffs.find((d) => !d.active) ?? this.dustPuffs[0];
    slot.active = true;
    slot.x = pos.x + normal.x * 0.06;
    slot.y = pos.y + normal.y * 0.06;
    slot.z = pos.z + normal.z * 0.06;
    slot.vx = normal.x * speed + (Math.random() - 0.5) * 0.85;
    slot.vy = normal.y * speed + 0.35 + Math.random() * 0.45;
    slot.vz = normal.z * speed + (Math.random() - 0.5) * 0.85;
    slot.maxLife = life * (0.8 + Math.random() * 0.4);
    slot.life = slot.maxLife;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.baseOpacity = opacity;
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = opacity;
    slot.mesh.position.set(slot.x, slot.y, slot.z);
    slot.mesh.scale.setScalar(startScale);
    slot.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    slot.mesh.visible = true;
  }

  private spawnImpactDecal(pos: Vec3, normal: Vec3, ringColorHex: number, scale = 1.0): void {
    const slot = this.impactDecals[this.nextImpactDecalIdx];
    this.nextImpactDecalIdx = (this.nextImpactDecalIdx + 1) % this.impactDecals.length;
    slot.active = true;
    slot.age = 0;
    slot.group.position.set(
      pos.x + normal.x * 0.016,
      pos.y + normal.y * 0.016,
      pos.z + normal.z * 0.016,
    );
    this._v1.set(0, 0, 1);
    this._v2.set(normal.x, normal.y, normal.z).normalize();
    slot.group.quaternion.setFromUnitVectors(this._v1, this._v2);
    slot.group.rotateZ(Math.random() * Math.PI * 2);
    slot.group.scale.setScalar(scale * (0.85 + Math.random() * 0.35));
    slot.ringMat.color.setHex(ringColorHex);
    slot.ringMat.opacity = 0.72;
    slot.holeMat.opacity = 0.92;
    slot.group.visible = true;
  }

  private classifyImpactSurface(colliderId?: string): 'concrete' | 'brick' | 'wood' | 'metal' | 'sand' | 'asphalt' {
    if (!colliderId) return 'concrete';
    const id = colliderId.toLowerCase();
    if (id === 'floor') {
      return this.currentMapId === 'bairro_urbano' ? 'asphalt' : 'concrete';
    }
    if (id.includes('crate') || id.includes('wood') || id.includes('workbench')) {
      return 'wood';
    }
    if (id.includes('sb_') || id.includes('sandbag')) {
      return 'sand';
    }
    if (
      id.includes('cont') ||
      id.includes('car') ||
      id.includes('dumpster') ||
      id.includes('rack') ||
      id.includes('steel') ||
      id.includes('locker') ||
      id.includes('barrel') ||
      id.includes('console')
    ) {
      return 'metal';
    }
    if (id.includes('kiosk') || (id.includes('house') && this.currentMapId === 'bairro_urbano')) {
      return 'brick';
    }
    return 'concrete';
  }

  private spawnEnvironmentImpactFx(hitPoint: Vec3, normal: Vec3, colliderId?: string): void {
    const surface = this.classifyImpactSurface(colliderId);
    const ricochet = surface === 'metal' ? Math.random() < 0.65 : Math.random() < 0.24;
    this.audio.playImpact(hitPoint, ricochet);
    // Faísca brilhante imediata no ponto de impacto, para se ver onde o tiro bateu.
    this.spawnDirectionalParticles(hitPoint, normal, 3, 0xfff3b0, 5.5, 0.14, 0.7, 10.0, 0.5, 0.3);

    if (surface === 'metal') {
      this.spawnDirectionalParticles(hitPoint, normal, 5, 0xfef08a, 6.5, 0.16, 0.92, 12.0, 0.42);
      this.spawnDirectionalParticles(hitPoint, normal, 3, 0xf97316, 5.0, 0.18, 0.85, 13.0, 0.38);
      this.spawnDustPuff(hitPoint, normal, 0xcbd5e1, 1.0, 0.3, 0.32, 0.85, 0.2);
      this.spawnImpactDecal(hitPoint, normal, 0x475569, 0.78);
    } else if (surface === 'brick') {
      this.spawnDirectionalParticles(hitPoint, normal, 1, 0xfef08a, 4.5, 0.1, 0.6, 10.0, 0.4);
      this.spawnDirectionalParticles(hitPoint, normal, 4, 0xb45309, 4.4, 0.3, 0.78, 16.5, 0.5);
      this.spawnDirectionalParticles(hitPoint, normal, 3, 0xe7e5e4, 1.9, 0.45, 0.95, 2.4, 0.55);
      this.spawnDustPuff(hitPoint, normal, 0xd6c7b8, 1.0, 0.42, 0.4, 1.25, 0.26);
      this.spawnDustPuff(hitPoint, normal, 0xe7e5e4, 0.6, 0.5, 0.35, 1.4, 0.18);
      this.spawnImpactDecal(hitPoint, normal, 0xd6c7b8, 1.12);
    } else if (surface === 'wood') {
      this.spawnDirectionalParticles(hitPoint, normal, 4, 0xd97706, 4.6, 0.28, 0.82, 15.0, 0.5);
      this.spawnDirectionalParticles(hitPoint, normal, 2, 0x78350f, 3.5, 0.3, 0.75, 16.0, 0.45);
      this.spawnDustPuff(hitPoint, normal, 0xe7e5e4, 0.85, 0.38, 0.38, 1.1, 0.22);
      this.spawnImpactDecal(hitPoint, normal, 0x92400e, 0.95);
    } else if (surface === 'sand') {
      this.spawnDirectionalParticles(hitPoint, normal, 5, 0xd6b88d, 4.0, 0.32, 0.88, 14.5, 0.5);
      this.spawnDustPuff(hitPoint, normal, 0xd6b88d, 1.0, 0.45, 0.42, 1.3, 0.26);
      this.spawnDustPuff(hitPoint, normal, 0xe7d3b5, 0.6, 0.5, 0.35, 1.4, 0.18);
    } else {
      // Concrete & Asphalt: sharp cement chips + lingering suspended cement dust plume + bullet hole crater
      this.spawnDirectionalParticles(hitPoint, normal, 2, 0xfef08a, 4.8, 0.09, 0.65, 10.0, 0.4);
      this.spawnDirectionalParticles(hitPoint, normal, 4, 0xa8a29e, 4.5, 0.3, 0.82, 16.5, 0.5);
      this.spawnDirectionalParticles(hitPoint, normal, 3, 0x78716c, 3.5, 0.32, 0.72, 17.0, 0.45);
      this.spawnDirectionalParticles(hitPoint, normal, 3, 0xe7e5e4, 1.8, 0.45, 0.96, 2.1, 0.55);
      this.spawnDustPuff(hitPoint, normal, 0xd6d3d1, 1.05, 0.45, 0.42, 1.3, 0.27);
      this.spawnDustPuff(hitPoint, normal, 0xe7e5e4, 0.6, 0.52, 0.35, 1.45, 0.19);
      this.spawnImpactDecal(hitPoint, normal, surface === 'asphalt' ? 0x94a3b8 : 0xd6d3d1, 1.08);
    }
  }

  private spawnTracer(from: Vec3, to: Vec3): void {
    const dist = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    if (dist < 0.25) return;
    const slot = this.tracers.find((t) => !t.active) ?? this.tracers[0];
    slot.active = true;
    // ~100 ms: tempo suficiente para o olho seguir o tiro até ao impacto,
    // curto o bastante para rajadas não virarem uma parede de luz.
    slot.maxLife = 0.1;
    slot.life = slot.maxLife;
    slot.mat.opacity = 0.95;
    this._v1.set(from.x, from.y, from.z);
    this._v2.set(to.x, to.y, to.z);
    slot.mesh.position.copy(this._v1).lerp(this._v2, 0.5);
    slot.mesh.scale.set(1, 1, Math.max(0.05, dist / 1.4));
    slot.mesh.lookAt(this._v2);
    slot.mesh.visible = true;
  }

  /** Clarão visível na boca da arma de quem dispara (mundo/3.ª pessoa). */
  private spawnWorldMuzzleFlash(pos: Vec3, dir: Vec3, scale = 1): void {
    const slot = this.worldFlashes.find((f) => !f.active) ?? this.worldFlashes[0];
    slot.active = true;
    slot.maxLife = 0.07;
    slot.life = slot.maxLife;
    slot.mat.opacity = 0.95;
    slot.mesh.position.set(pos.x, pos.y, pos.z);
    this._v1.set(pos.x + dir.x, pos.y + dir.y, pos.z + dir.z);
    slot.mesh.lookAt(this._v1);
    const s = scale * (0.85 + Math.random() * 0.4);
    slot.mesh.scale.set(s, s, s * (0.9 + Math.random() * 0.5));
    slot.mesh.rotateZ(Math.random() * Math.PI * 2);
    slot.mesh.visible = true;
  }

  /** Fumo leve a sair do cano, a subir e dissipar sem tapar a mira. */
  private spawnMuzzleSmoke(pos: Vec3, dir: Vec3): void {
    this.spawnDustPuff(
      pos,
      { x: dir.x * 0.6, y: 0.55, z: dir.z * 0.6 },
      0xd8d3c8,
      0.9,
      0.42,
      0.16,
      0.55,
      0.16,
    );
  }


  /** Faca grátis estilo CS:GO: leve (DISPARAR), pesado (MIRAR/botão
   *  direito), costas = dano letal. Sem munição/recarga/traçador. */
  public tryKnifeAttack(heavy: boolean): void {
    if (this.phase !== 'playing' || !this.player.alive || this.player.weaponId !== 'faca') return;
    if (this.player.fireCooldown > 0 || this.grenadeCharging) return;
    this.audio.ensureStarted();
    this.player.fireCooldown = heavy ? 0.72 : WEAPONS.faca.fireInterval;
    this.player.sprinting = false;
    this.player.spawnShieldTimer = 0;
    this.knifeSwingTimer = heavy ? 0.5 : 0.34;
    this.knifeHeavySwing = heavy;
    if (this.localPlayerRig) this.localPlayerRig.fireRecoilTimer = heavy ? 0.4 : 0.28;
    this.player.shotsFired++;
    this.weaponStats.faca.shotsFired++;
    const rb = this.getCurrentRoundBucket();
    if (rb) rb.shotsFired++;
    const origin: Vec3 = { x: this.player.x, y: this.player.y + 1.35, z: this.player.z };
    const aim = this.getPlayerAimDirection();
    if (this.onlineConfig) {
      this.onlineConfig.transport.sendFire({
        weaponId: 'faca',
        origin: [origin.x, origin.y, origin.z],
        dir: [aim.x, aim.y, aim.z],
        timestamp: performance.now(),
        heavy,
      });
    }
    // Alvo inimigo mais próximo dentro do alcance e do cone de mira,
    // sem parede pelo meio.
    type Cand = { id: string; x: number; y: number; z: number; yaw: number; remote: boolean; dist: number };
    let best: Cand | null = null;
    const consider = (c: Cand) => {
      if (c.dist > KNIFE_RANGE || Math.abs(c.y - this.player.y) > 1.6) return;
      const dx = c.x - this.player.x; const dz = c.z - this.player.z;
      const len = Math.hypot(dx, dz) || 1;
      const dot = (dx / len) * aim.x + (dz / len) * aim.z;
      if (dot < 0.22 && c.dist > 1.05) return;
      const eye: Vec3 = { x: this.player.x, y: this.player.y + 1.45, z: this.player.z };
      const to: Vec3 = { x: dx / len, y: 0, z: dz / len };
      const wall = raycastEnvironment(eye, to, c.dist, STATIC_COLLIDERS);
      if (wall && wall.distance < c.dist - 0.35) return;
      if (!best || c.dist < best.dist) best = c;
    };
    for (const bot of this.bots) {
      if (!bot.alive || bot.team === this.player.team) continue;
      consider({ id: bot.id, x: bot.x, y: bot.y, z: bot.z, yaw: bot.yaw, remote: false, dist: Math.hypot(bot.x - this.player.x, bot.z - this.player.z) });
    }
    for (const rp of this.remotePlayers.values()) {
      if (!rp.alive || rp.team === this.player.team) continue;
      consider({ id: rp.id, x: rp.x, y: rp.y, z: rp.z, yaw: rp.yaw, remote: true, dist: Math.hypot(rp.x - this.player.x, rp.z - this.player.z) });
    }
    if (!best) {
      this.audio.playKnifeSwing(heavy, false, false);
      return;
    }
    const target: Cand = best;
    const { damage, backstab } = knifeDamage(heavy, target.yaw, this.player.x, this.player.z, target.x, target.z);
    this.audio.playKnifeSwing(heavy, true, backstab);
    const hitPoint: Vec3 = { x: target.x, y: target.y + 1.25, z: target.z };
    this.spawnHitParticles(hitPoint, aim, backstab);
    if (backstab) {
      this.player.streakBanner = 'FACADA NAS COSTAS! ☠';
      this.player.streakBannerTimer = 2.2;
    }
    if (target.remote && this.onlineConfig) {
      this.player.shotsHit++;
      this.weaponStats.faca.shotsHit++;
      this.player.damageDealt += damage;
      this.player.hitMarkerTimer = 0.18;
      this.player.hitMarkerHeadshot = backstab;
      this.audio.playHitMarker(backstab);
      this.onlineConfig.transport.sendHit({
        targetId: target.id, damage, headshot: false, weaponLabel: 'FACA', origin, heavy,
      });
      const rp = this.remotePlayers.get(target.id);
      if (rp) {
        const push = this.localPushDir(rp.x, rp.z, rp.yaw, origin);
        triggerSoldierHitReact(rp.rig, push.x, push.z, backstab ? 0.9 : 0.55);
      }
    } else {
      this.applyDamage(target.id, 'player', this.player.team, damage, 'FACA', false, origin);
    }
    this.emitHud();
  }

  private tryPlayerFire(): void {
    if (this.phase !== 'playing' || !this.player.alive) return;
    if (this.player.weaponId === 'faca') { this.tryKnifeAttack(false); return; }
    if (this.player.isReloading || this.player.fireCooldown > 0 || this.grenadeCharging) return;

    const wId = this.player.weaponId;
    if (this.player.magAmmo[wId] <= 0) {
      this.triggerReload();
      return;
    }

    const spec = WEAPONS[wId];
    // Parede alta a meio: blind fire e peek ADS só disparam com a arma
    // já passada do canto. Antes disso o disparo fica pendente (sem
    // gastar munição/cooldown contra a própria cobertura) enquanto o
    // corpo desliza para o canto; dispara ao chegar com gatilho premido.
    if (this.cover && !this.cover.low) {
      this.ensureCoverPeekLocked();
      const clear = this.player.adsActive
        ? coverPeekShotClear(this.coverEdgeDist())
        : blindFireClear(this.coverEdgeDist());
      if (!clear) {
        this.pendingBlindFireTimer = 3;
        if (!this.player.adsActive) this.blindFireBlend = 1;
        this.player.medkitNotice = this.player.adsActive
          ? 'A ESPREITAR NO CANTO…'
          : 'BLIND FIRE — A CHEGAR AO CANTO…';
        this.player.medkitNoticeTimer = 0.5;
        return;
      }
    }
    this.pendingBlindFireTimer = 0;
    this.player.sprinting = false;
    this.player.spawnShieldTimer = 0;
    this.player.magAmmo[wId]--;
    this.player.fireCooldown = spec.fireInterval;
    this.player.shotsFired += spec.pellets;
    this.weaponStats[wId].shotsFired += spec.pellets;
    const rbFire = this.getCurrentRoundBucket();
    if (rbFire) rbFire.shotsFired += spec.pellets;
    if (this.localPlayerRig) this.localPlayerRig.fireRecoilTimer = 0.14;

    const isSuppressed = wId !== 'bazuca' && this.loadout.attachments?.barrel === 'supressor';
    let kick = spec.recoilKick;
    if (wId !== 'bazuca' && this.loadout.attachments?.barrel === 'compensador') kick *= 0.65;
    else if (isSuppressed) kick *= 0.75;
    this.player.recoilPitch = Math.min(0.16, this.player.recoilPitch + kick);

    // CS:GO-style directional camera viewpunch, viewmodel kickback & micro FOV pulse
    const adsScale = this.player.adsActive ? 0.55 : 1.0;
    const attPunchScale = wId !== 'bazuca' && this.loadout.attachments?.barrel === 'compensador' ? 0.72 : isSuppressed ? 0.8 : 1.0;
    const punchStrength =
      (wId === 'bazuca' ? 0.05 : wId === 'awpx' ? 0.045 : wId === 'm870' ? 0.038 : wId === 'scarh' ? 0.021 : wId === 'mpx9' ? 0.009 : 0.014) *
      adsScale *
      attPunchScale;
    this.camPunchPitch = THREE.MathUtils.clamp(this.camPunchPitch + punchStrength, -0.04, 0.11);
    this.camPunchYaw = THREE.MathUtils.clamp(
      this.camPunchYaw + (Math.random() - 0.5) * punchStrength * 0.75,
      -0.06,
      0.06,
    );
    this.camPunchRoll = THREE.MathUtils.clamp(
      this.camPunchRoll + (Math.random() - 0.5) * punchStrength * 1.35,
      -0.08,
      0.08,
    );
    this.vmPunchZ = THREE.MathUtils.clamp(
      this.vmPunchZ + (wId === 'bazuca' ? 0.075 : wId === 'awpx' ? 0.06 : wId === 'm870' ? 0.055 : 0.028) * attPunchScale,
      0,
      0.13,
    );
    this.vmPunchPitch = THREE.MathUtils.clamp(
      this.vmPunchPitch + (wId === 'bazuca' ? 0.12 : wId === 'awpx' ? 0.1 : wId === 'm870' ? 0.09 : 0.04) * attPunchScale,
      0,
      0.24,
    );
    this.vmPunchYaw = THREE.MathUtils.clamp(
      this.vmPunchYaw + (Math.random() - 0.5) * 0.045,
      -0.06,
      0.06,
    );
    this.vmPunchRoll = THREE.MathUtils.clamp(
      this.vmPunchRoll + (Math.random() > 0.5 ? 1 : -1) * (wId === 'vk7' || wId === 'mpx9' ? 0.035 : 0.07),
      -0.12,
      0.12,
    );
    this.fovKick = THREE.MathUtils.clamp(
      this.fovKick + (wId === 'bazuca' ? 1.6 : wId === 'awpx' ? 1.4 : wId === 'm870' ? 1.0 : 0.45) * adsScale,
      0,
      4.0,
    );

    this.muzzleFlashTimer = wId === 'bazuca' ? 0.09 : wId === 'm870' || wId === 'awpx' ? 0.075 : 0.06;
    this.cameraTrauma = Math.min(1, this.cameraTrauma + (wId === 'bazuca' ? 0.24 : wId === 'awpx' ? 0.2 : wId === 'm870' ? 0.14 : 0.07));

    // Cobertura baixa em ADS: o tiro sai já da altura de pé (peek por
    // cima), sem esperar a animação de levantar — senão os primeiros
    // tiros batiam na caixa/carro.
    const eyeY =
      this.player.y +
      (this.cover?.low && this.player.adsActive ? 1.56 : this.player.crouching ? 1.08 : 1.56);
    const rightX = Math.cos(this.player.yaw);
    const rightZ = -Math.sin(this.player.yaw);
    const exposedShot = this.exposedPlayerPos();
    // Lean do tiro = lean seguro da câmara (travado por parede lateral):
    // nunca disparar através do canto com o olho ainda atrás dele.
    const leanOff = this.currentSafeLeanOffset();
    // Blind fire GTA: sem mirar em cobertura, só a arma sai por cima
    // (cobertura baixa) ou à volta do canto (alta); cabeça/corpo não
    // se expõem (hitbox continua escondida) e a precisão cai muito.
    const blindFire = Boolean(this.cover && !this.player.adsActive);
    let origin: Vec3 = {
      x: exposedShot.x + rightX * leanOff,
      y: eyeY,
      z: exposedShot.z + rightZ * leanOff,
    };
    if (this.cover && !this.cover.low && this.player.adsActive) {
      // Peek em ADS perto do canto: origem já com a exposição final,
      // para os tiros dos primeiros ~0,2 s não baterem na cobertura
      // enquanto a animação do peek ainda está a sair.
      const edgeDist = this.coverEdgeDist();
      const animated = coverEyePeekOffset(edgeDist, this.cover.peek);
      const off = coverPeekShotOffset(edgeDist, animated) * this.cover.peekSide;
      origin = {
        x: this.player.x + this.cover.tx * off,
        y: eyeY,
        z: this.player.z + this.cover.tz * off,
      };
    }
    if (this.cover?.low && this.player.adsActive) {
      origin = {
        x: this.player.x + this.cover.tx * 0.18 * this.cover.peekSide,
        y: eyeY,
        z: this.player.z + this.cover.tz * 0.18 * this.cover.peekSide,
      };
    }
    if (blindFire && this.cover) {
      if (this.cover.low) {
        origin = {
          x: this.player.x + this.cover.tx * 0.18 * this.cover.peekSide,
          y: this.player.y + this.cover.height + 0.22,
          z: this.player.z + this.cover.tz * 0.18 * this.cover.peekSide,
        };
      } else {
        const reach = Math.min(0.7, Math.max(0.5, this.coverEdgeDist() + 0.32));
        origin = {
          x: this.player.x + this.cover.tx * reach * this.cover.peekSide,
          y: this.player.y + 1.42,
          z: this.player.z + this.cover.tz * reach * this.cover.peekSide,
        };
      }
      this.blindFireBlend = 1;
    }

    const isMoving = Math.hypot(this.player.vx, this.player.vz) > 0.6;
    let spread = getWeaponSpread(wId, this.player.adsActive, isMoving, this.player.sprinting, this.player.crouching);
    // Strafe controlado a mirar: dispersão extra menor (jogabilidade fácil).
    if (this.player.adsActive && isMoving && !this.player.sprinting) spread *= 0.82;
    if (this.cover && this.cover.peek > 0.5) spread *= 0.9; // apoiado na cobertura
    if (blindFire) spread *= 2.8; // blind fire: muito menos preciso (GTA)
    if (wId !== 'bazuca' && this.loadout.attachments?.optic === 'laser') spread *= 0.70;

    const aimDir = this.getPlayerAimDirection();
    // Ponto sob a mira: em 3.ª pessoa é o raio da câmara pelo centro do
    // ecrã; em 1.ª/blind é a direção de mira ao alcance. A bala nasce
    // na BOCA DA ARMA e vai para este ponto — antes nascia no olho e o
    // traçador começava ao lado/acima da arma, a "desviar" da mira.
    let targetPoint: Vec3 = {
      x: origin.x + aimDir.x * spec.range,
      y: origin.y + aimDir.y * spec.range,
      z: origin.z + aimDir.z * spec.range,
    };
    const inThirdPerson = this.cameraPerspective === 'third' && !(this.player.adsActive && wId === 'awpx');
    if (inThirdPerson && !blindFire) {
      const camPos: Vec3 = {
        x: this.camera.position.x,
        y: this.camera.position.y,
        z: this.camera.position.z,
      };
      const fwd = this.camera.getWorldDirection(this._v3);
      const crosshairDir: Vec3 = { x: fwd.x, y: fwd.y, z: fwd.z };
      const camHit = raycastEnvironment(camPos, crosshairDir, spec.range, STATIC_COLLIDERS);
      const actorDists: Array<number | null> = [];
      for (const bot of this.bots) {
        if (!bot.alive) continue;
        const bt = this.rayIntersectSoldierCylinder(camPos, crosshairDir, bot.x, bot.y, bot.z, bot.crouching, spec.range);
        actorDists.push(bt ? bt.dist : null);
      }
      for (const rp of this.remotePlayers.values()) {
        if (!rp.alive) continue;
        const rt = this.rayIntersectSoldierCylinder(camPos, crosshairDir, rp.x, rp.y, rp.z, rp.crouching, spec.range);
        actorDists.push(rt ? rt.dist : null);
      }
      // Impactos entre a câmara e a arma (parede traseira/corpo) não são
      // o alvo; sem impacto válido converge ao alcance da arma.
      const camToOrigin = Math.hypot(origin.x - camPos.x, origin.y - camPos.y, origin.z - camPos.z);
      const tDist = crosshairTargetDistance(
        camToOrigin,
        // A própria cobertura sob a mira não é o alvo: convergir para
        // ela inclinava a bala para a caixa/parede ao espreitar.
        camHit && !(this.cover && camHit.colliderId === this.cover.colliderId)
          ? camHit.distance
          : null,
        actorDists,
        spec.range,
      );
      const dist = tDist ?? spec.range;
      targetPoint = {
        x: camPos.x + crosshairDir.x * dist,
        y: camPos.y + crosshairDir.y * dist,
        z: camPos.z + crosshairDir.z * dist,
      };
    }

    // Boca da arma: ombro direito, abaixo da linha do olho, à frente.
    // No peek o olho já está passado do canto, por isso a boca fica
    // mais perto do olho para não voltar a entrar na parede; no blind
    // fire a origem já É a arma no canto/por cima da cobertura.
    let muzzleWorldPos: Vec3 = this.cover
      ? // Cobertura (peek/blind, alta ou baixa): boca na moldura da
        // parede, deslocada para o lado do peek — espelho exato nos
        // dois cantos. O ombro direito fixo recolhia a boca atrás do
        // canto esquerdo e expunha-a no direito.
        coverMuzzlePoint(
          origin,
          this.cover.tx,
          this.cover.tz,
          this.cover.peekSide,
          aimDir,
          wId === 'bazuca' ? 0.18 : 0.1,
          blindFire ? 0.02 : 0.13,
          blindFire ? 0.3 : wId === 'bazuca' ? 0.85 : 0.55,
        )
      : wId === 'bazuca'
        ? muzzlePoint(origin, rightX, rightZ, aimDir, 0.24, -0.04, 0.85)
        : inThirdPerson
          ? muzzlePoint(origin, rightX, rightZ, aimDir, 0.24, 0.16, 0.78)
          : muzzlePoint(origin, rightX, rightZ, aimDir, 0.13, 0.12, 0.62);
    if (this.cover && !this.cover.low) {
      const tSign = this.cover.nx !== 0 ? this.cover.tz : this.cover.tx;
      const cornerCoord =
        this.cover.peekSide * tSign > 0 ? this.cover.tMax : this.cover.tMin;
      muzzleWorldPos = ensureCoverMuzzleClear(
        muzzleWorldPos,
        this.cover.nx !== 0 ? this.cover.faceCoord : cornerCoord,
        this.cover.nz !== 0 ? this.cover.faceCoord : cornerCoord,
        this.cover.tx,
        this.cover.tz,
        this.cover.peekSide,
      );
    }
    const baseDir = shotDirectionFromMuzzle(muzzleWorldPos, targetPoint, aimDir);
    origin = muzzleWorldPos; // bala, traçador, clarão e rede nascem aqui
    this.muzzleFlashLight.position.set(muzzleWorldPos.x, muzzleWorldPos.y, muzzleWorldPos.z);
    this.muzzleFlashLight.intensity = isSuppressed ? 0.9 : 3.0;
    if (!isSuppressed && wId !== 'bazuca') {
      // Faíscas curtas na ponta do cano + fumo leve: o tiro vê-se a sair da
      // arma sem acumular partículas à frente da mira.
      this.spawnDirectionalParticles(muzzleWorldPos, baseDir, 3, 0xfef08a, 3.2, 0.12, 0.35, 6, 0.32, 0);
      this.spawnMuzzleSmoke(muzzleWorldPos, baseDir);
      if (inThirdPerson) {
        this.spawnWorldMuzzleFlash(muzzleWorldPos, baseDir, wId === 'm870' || wId === 'awpx' ? 1.35 : 1);
      }
    }
    // Ejected brass: small casing thrown right/up in a tight cone, clear of
    // the sight line (was a random-hemisphere 15-35 cm blob 0.36 m from the
    // camera, re-spawned every shot and lingering 0.34 s in front of the aim).
    if (wId === 'bazuca') {
      // Sopro traseiro: poucas partículas pequenas para trás/baixo, longe
      // do centro do ecrã (nunca tapam a mira).
      this.spawnDirectionalParticles(
        {
          x: origin.x - baseDir.x * 1.1,
          y: origin.y - 0.05,
          z: origin.z - baseDir.z * 1.1,
        },
        { x: -baseDir.x, y: -0.25, z: -baseDir.z },
        6,
        0xd6d3d1,
        3.2,
        0.4,
        0.45,
        1.2,
        0.4,
      );
      this.spawnDustPuff(
        {
          x: origin.x - baseDir.x * 1.35,
          y: origin.y - 0.25,
          z: origin.z - baseDir.z * 1.35,
        },
        { x: -baseDir.x, y: 0.15, z: -baseDir.z },
        0xe7e5e4,
        1.4,
        0.55,
        0.3,
        1.0,
        0.16,
      );
    } else this.spawnDirectionalParticles(
      {
        x: origin.x + rightX * 0.08 - baseDir.x * 0.25,
        y: origin.y + 0.03,
        z: origin.z + rightZ * 0.08 - baseDir.z * 0.25,
      },
      { x: rightX * 0.92, y: 0.39, z: rightZ * 0.92 },
      1,
      0xfbbf24,
      2.4,
      0.95, // falls to the floor and bounces once or twice as brass
      0.22,
      12.0,
      0.55,
      0.48,
    );

    if (wId === 'bazuca') this.audio.playRocketLaunch(origin, true);
    else this.audio.playGunshot(wId, origin, true, isSuppressed);
    this.actorLastShotTime.set('player', this.matchElapsedSec);
    this.notifyBotsHeardShot(origin, this.player.team, wId === 'bazuca' ? 1.5 : isSuppressed ? 0.55 : 1);
    if (this.onlineConfig) {
      this.onlineConfig.transport.sendFire({
        weaponId: wId,
        origin: [origin.x, origin.y, origin.z],
        dir: [baseDir.x, baseDir.y, baseDir.z],
        timestamp: performance.now(),
      });
    }

    if (wId === 'bazuca') {
      const dir: Vec3 = {
        x: baseDir.x + (Math.random() - 0.5) * spread,
        y: baseDir.y + (Math.random() - 0.5) * spread,
        z: baseDir.z + (Math.random() - 0.5) * spread,
      };
      const len = Math.hypot(dir.x, dir.y, dir.z);
      dir.x /= len;
      dir.y /= len;
      dir.z /= len;
      // Nasce à boca do tubo, na direção do ponto sob a mira.
      this.spawnRocket(
        {
          x: origin.x + dir.x * 0.15,
          y: origin.y + dir.y * 0.15,
          z: origin.z + dir.z * 0.15,
        },
        dir,
        'player',
        this.player.team,
        false,
      );
      if (!this.onlineConfig && Math.random() < 0.8) {
        const enemy = this.bots.find(
          (b) => b.team !== this.player.team && b.alive && Math.hypot(b.x - this.player.x, b.z - this.player.z) < 42,
        );
        if (enemy) {
          const moved = assignSupportAction(
            enemy,
            { x: this.player.x, y: this.player.y, z: this.player.z },
            this.matchElapsedSec,
            'cover',
          );
          this.pendingRadioReplies.push({
            dueTime: this.matchElapsedSec + 0.5,
            sender: enemy.name,
            team: enemy.team,
            text: moved ? `BAZUCA! Foguete a chegar — ${moved.text}` : 'BAZUCA! Foguete a chegar!',
          });
        }
      }
    } else for (let p = 0; p < spec.pellets; p++) {
      const dir: Vec3 = {
        x: baseDir.x + (Math.random() - 0.5) * spread,
        y: baseDir.y + (Math.random() - 0.5) * spread,
        z: baseDir.z + (Math.random() - 0.5) * spread,
      };
      const len = Math.hypot(dir.x, dir.y, dir.z);
      dir.x /= len;
      dir.y /= len;
      dir.z /= len;
      this.resolveShotRay('player', this.player.team, wId, origin, dir);
    }

    if (this.player.magAmmo[wId] === 0) {
      this.triggerReload();
    }
  }

  private resolveShotRay(
    attackerId: string,
    attackerTeam: TeamId,
    weaponId: WeaponId,
    origin: Vec3,
    dir: Vec3,
    tracerStart?: Vec3,
  ): void {
    const spec = WEAPONS[weaponId];
    const envHit = raycastEnvironment(origin, dir, spec.range, STATIC_COLLIDERS);
    const maxDist = envHit ? envHit.distance : spec.range;

    let hitActorId: string | null = null;
    let hitIsRemoteHuman = false;
    let isHeadshot = false;
    let hitDist = maxDist;

    // Check enemy bots
    for (const bot of this.bots) {
      if (!bot.alive || bot.team === attackerTeam) continue;
      const t = this.rayIntersectSoldierCylinder(origin, dir, bot.x, bot.y, bot.z, bot.crouching, hitDist);
      if (t !== null && t.dist < hitDist) {
        hitDist = t.dist;
        hitActorId = bot.id;
        hitIsRemoteHuman = false;
        isHeadshot = t.headshot;
      }
    }

    // Check enemy remote human players (Socket.io multiplayer)
    for (const rp of this.remotePlayers.values()) {
      if (!rp.alive || rp.team === attackerTeam) continue;
      const t = this.rayIntersectSoldierCylinder(origin, dir, rp.x, rp.y, rp.z, rp.crouching, hitDist);
      if (t !== null && t.dist < hitDist) {
        hitDist = t.dist;
        hitActorId = rp.id;
        hitIsRemoteHuman = true;
        isHeadshot = t.headshot;
      }
    }

    // Check local player if shot from opposing team
    if (attackerTeam !== this.player.team && this.player.alive) {
      const exposedTarget = this.coverBodyPos(); // hitbox = corpo protegido, não o olho
      const t = this.rayIntersectSoldierCylinder(
        origin,
        dir,
        exposedTarget.x,
        exposedTarget.y,
        exposedTarget.z,
        this.player.crouching,
        hitDist,
        // Escondido atrás de cobertura baixa, a hitbox não passa o topo
        // dela; ao espreitar por cima (peek) volta a expor-se.
        this.cover?.low && this.cover.peek < 0.5 ? this.cover.height + 0.04 : undefined,
      );
      if (t !== null && t.dist < hitDist) {
        hitDist = t.dist;
        hitActorId = 'player';
        hitIsRemoteHuman = false;
        isHeadshot = t.headshot;
      }
    }

    const endPoint: Vec3 = {
      x: origin.x + dir.x * hitDist,
      y: origin.y + dir.y * hitDist,
      z: origin.z + dir.z * hitDist,
    };

    // Traçador nasce EXATAMENTE na boca da arma (origem do tiro do
    // jogador; bots passam a boca visual) e vai ao impacto: colinear
    // com a bala, sem nascer 0,6-0,95 m à frente nem ao lado da arma.
    const start = tracerStart ?? origin;
    if (Math.hypot(endPoint.x - start.x, endPoint.y - start.y, endPoint.z - start.z) > 0.3) {
      this.spawnTracer(start, endPoint);
    }

    if (hitActorId) {
      const dmg = calculateDamageWithFalloff(weaponId, hitDist, isHeadshot);
      if (dmg > 0) {
        if (hitIsRemoteHuman && this.onlineConfig) {
          if (attackerId === 'player') {
            this.player.shotsHit++;
            if (isHeadshot) this.player.headshots++;
            this.player.damageDealt += dmg;
            this.player.hitMarkerTimer = 0.16;
            this.player.hitMarkerHeadshot = isHeadshot;
            this.audio.playHitMarker(isHeadshot);
            this.onlineConfig.transport.sendHit({
              targetId: hitActorId,
              damage: dmg,
              headshot: isHeadshot,
              weaponLabel: spec.shortLabel,
              origin,
            });
          } else if (this.onlineConfig.isHost) {
            const ab = this.bots.find((b) => b.id === attackerId);
            if (ab) {
              ab.damageDealt += dmg;
              this.onlineConfig.transport.sendHit({
                targetId: hitActorId,
                damage: dmg,
                headshot: isHeadshot,
                weaponLabel: spec.shortLabel,
                origin,
                overrideAttackerId: ab.id,
                overrideAttackerName: ab.name,
                overrideAttackerTeam: ab.team,
              });
            }
          }
          const rp = this.remotePlayers.get(hitActorId);
          if (rp) {
            const push = this.localPushDir(rp.x, rp.z, rp.yaw, origin);
            triggerSoldierHitReact(rp.rig, push.x, push.z, isHeadshot ? 0.65 : 0.45);
          }
          this.spawnHitParticles(endPoint, dir, isHeadshot);
        } else {
          this.applyDamage(hitActorId, attackerId, attackerTeam, dmg, spec.shortLabel, isHeadshot, origin);
          this.spawnHitParticles(endPoint, dir, isHeadshot);
        }
      }
    } else if (envHit) {
      this.spawnEnvironmentImpactFx(endPoint, envHit.normal, envHit.colliderId);
    }
  }

  private rayIntersectSoldierCylinder(
    origin: Vec3,
    dir: Vec3,
    sx: number,
    sy: number,
    sz: number,
    crouching: boolean,
    maxDist: number,
    heightCap?: number,
  ): { dist: number; headshot: boolean } | null {
    const height = Math.min(crouching ? 1.28 : 1.78, heightCap ?? Infinity);
    const radius = 0.42;
    const a = dir.x * dir.x + dir.z * dir.z;
    if (a < 1e-6) return null;
    const ox = origin.x - sx;
    const oz = origin.z - sz;
    const b = 2 * (ox * dir.x + oz * dir.z);
    const c = ox * ox + oz * oz - radius * radius;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;
    const sqrtD = Math.sqrt(disc);
    const t = (-b - sqrtD) / (2 * a);
    if (t < 0.1 || t > maxDist) return null;
    const hitY = origin.y + dir.y * t;
    if (hitY < sy || hitY > sy + height) return null;
    const headshot = hitY >= sy + height - 0.36;
    return { dist: t, headshot };
  }

  private getCurrentRoundBucket() {
    if (this.roundBuckets.length === 0) return null;
    // Sobrevivência: estatísticas da onda atual (último bucket criado).
    if (this.isSurvival) return this.roundBuckets[this.roundBuckets.length - 1];
    const scoreProgress = (this.blueScore + this.redScore) / Math.max(2, this.targetKills * 1.6);
    const timeProgress = this.matchElapsedSec / Math.max(60, this.matchDurationSec);
    const progress = Math.max(scoreProgress, timeProgress);
    const idx = Math.min(this.roundBuckets.length - 1, Math.floor(progress * this.roundBuckets.length));
    return this.roundBuckets[idx];
  }

  private applyDamage(
    victimId: string,
    attackerId: string,
    attackerTeam: TeamId,
    rawDmg: number,
    weaponLabel: string,
    headshot: boolean,
    sourcePos: Vec3,
    opts?: { countAsHit?: boolean },
  ): void {
    let attackerName = 'TU';
    if (attackerId === 'player' && opts?.countAsHit !== false) {
      this.player.shotsHit++;
      if (headshot) this.player.headshots++;
      this.player.damageDealt += rawDmg;
      this.player.hitMarkerTimer = 0.16;
      this.player.hitMarkerHeadshot = headshot;
      this.audio.playHitMarker(headshot);
      const rbHit = this.getCurrentRoundBucket();
      if (rbHit) {
        rbHit.shotsHit++;
        if (headshot) rbHit.headshots++;
      }
      if (weaponLabel !== 'GRANADA') {
        // Pela etiqueta, não pela arma atual (o foguete pode explodir já
        // com outra arma na mão).
        const matched = WEAPON_ORDER.find((id) => WEAPONS[id].shortLabel === weaponLabel);
        if (matched) this.weaponStats[matched].shotsHit++;
      }
    } else {
      const ab = this.bots.find((b) => b.id === attackerId);
      if (ab) {
        attackerName = ab.name;
        ab.damageDealt += rawDmg;
        if (weaponLabel !== 'GRANADA') {
          ab.shotsHit = (ab.shotsHit ?? 0) + 1;
        }
        if (headshot) {
          ab.headshots = (ab.headshots ?? 0) + 1;
        }
      }
    }

    if (victimId === 'player') {
      if (!this.player.alive || this.player.spawnShieldTimer > 0) return;
      const diffTuning = getDifficultyTuning(this.difficulty);
      const scaled = attackerId === 'player' ? rawDmg : Math.max(1, Math.round(rawDmg * diffTuning.botDamageMult));
      const layered = applyLayeredDamage(this.player.shield, this.player.armor, this.player.hp, scaled, {
        armorRate: 0.45,
        headshot,
        explosive: weaponLabel === 'GRANADA' || weaponLabel === 'BAZUCA',
      });
      this.player.shield = layered.shield;
      this.player.armor = layered.armor;
      let dmg = layered.hpDamage;
      if (attackerTeam !== this.player.team && dmg > 0) {
        let map = this.recentDamagers.get('player');
        if (!map) {
          map = new Map();
          this.recentDamagers.set('player', map);
        }
        const prev = map.get(attackerId);
        map.set(attackerId, {
          time: this.matchElapsedSec,
          team: attackerTeam,
          name: attackerName,
          damage: (prev?.damage ?? 0) + dmg,
        });
      }
      this.player.hp = layered.hp;
      this.player.damageFlashTimer = 0.34;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.32);
      this.player.damageDirectionRad = Math.atan2(sourcePos.x - this.player.x, -(sourcePos.z - this.player.z));
      this.audio.playPlayerHurt();
      // GTA-style reaction: camera punches away from the shot, the
      // viewmodel jolts, the 3rd-person body flinches along the push
      // direction, and explosions physically shove (cover already cut
      // the damage, so the shove is cut with it).
      const explosive = weaponLabel === 'GRANADA' || weaponLabel === 'BAZUCA';
      const push = this.localPushDir(this.player.x, this.player.z, this.player.yaw, sourcePos);
      const strength = explosive
        ? Math.min(1, 0.35 + dmg / 70)
        : Math.min(0.75, 0.25 + dmg / 90 + (headshot ? 0.2 : 0));
      this.camPunchPitch += push.z * 0.045 * strength * 2;
      this.camPunchYaw += -push.x * 0.04 * strength * 2;
      this.camPunchRoll += -push.x * 0.05 * strength * 2;
      this.vmPunchZ += 0.03 * strength;
      this.vmPunchPitch += push.z * 0.08 * strength;
      this.vmPunchRoll += -push.x * 0.1 * strength;
      if (this.localPlayerRig) {
        triggerSoldierHitReact(this.localPlayerRig, push.x, push.z, strength);
      }
      const shove = explosive ? Math.min(6.5, dmg * 0.1) : Math.min(0.5, dmg * 0.012);
      const shoveLen = Math.hypot(this.player.x - sourcePos.x, this.player.z - sourcePos.z) || 1;
      this.player.kx += ((this.player.x - sourcePos.x) / shoveLen) * shove;
      this.player.kz += ((this.player.z - sourcePos.z) / shoveLen) * shove;
      if (explosive && dmg > 18) {
        this.player.vy = Math.max(this.player.vy, Math.min(3.6, dmg * 0.05));
        this.player.grounded = false;
      }

      if (this.player.hp <= 0) {
        this.player.alive = false;
        this.player.deaths++;
        const rbDeath = this.getCurrentRoundBucket();
        if (rbDeath) rbDeath.playerDeaths++;
        this.player.killStreak = 0;
        this.player.deathPos = {
          x: this.player.x,
          y: this.player.y,
          z: this.player.z,
          yaw: this.player.yaw,
        };
        this.player.respawnTimer = 3.0;
        // Sobrevivência: cair termina a corrida (fim após a câmara de morte).
        if (this.isSurvival) this.survivalGameOverTimer = 2.4;
        this.player.shield = 0;
        this.exitCover();
        this.pendingChest = null;
        this.expireTempWeapon(true);
        this.player.adsActive = false;
        this.player.kx = 0;
        this.player.kz = 0;
        this.jumpQueued = false;
        if (this.localPlayerRig) {
          const fall = this.localPushDir(this.player.x, this.player.z, this.player.yaw, sourcePos);
          triggerSoldierDeath(
            this.localPlayerRig,
            fall.x,
            fall.z,
            weaponLabel === 'GRANADA' || weaponLabel === 'BAZUCA' ? 1 : headshot ? 0.8 : 0.55,
          );
        }
        this.hitstopTimer = 0.06;
        this.audio.playCsGoDeath();
        this.handleKill(attackerId, attackerTeam, attackerName, 'TU', this.player.team, weaponLabel, headshot, 'player');
      }
      return;
    }

    const bot = this.bots.find((b) => b.id === victimId);
    if (!bot || !bot.alive) return;
    const layeredBot = applyLayeredDamage(bot.shield ?? 0, bot.armor, bot.hp, rawDmg, {
      armorRate: 0.4,
      headshot,
      explosive: weaponLabel === 'GRANADA' || weaponLabel === 'BAZUCA',
    });
    bot.shield = layeredBot.shield;
    bot.armor = layeredBot.armor;
    let dmg = layeredBot.hpDamage;
    if (attackerTeam !== bot.team && dmg > 0) {
      let map = this.recentDamagers.get(bot.id);
      if (!map) {
        map = new Map();
        this.recentDamagers.set(bot.id, map);
      }
      const prev = map.get(attackerId);
      map.set(attackerId, {
        time: this.matchElapsedSec,
        team: attackerTeam,
        name: attackerName,
        damage: (prev?.damage ?? 0) + dmg,
      });
    }
    bot.hp = layeredBot.hp;
    bot.underFireTimer = 1.6;
    bot.lastKnownEnemyPos = { ...sourcePos };
    bot.lastSeenEnemyTime = this.matchElapsedSec;
    bot.lastSeenEnemyZone = getZoneLabel(sourcePos.x, sourcePos.y, sourcePos.z);
    bot.memorySource = 'damaged';
    bot.alertLevel = 1;

    const rig = this.botRigs.get(bot.id);
    const explosive = weaponLabel === 'GRANADA' || weaponLabel === 'BAZUCA';
    const push = this.localPushDir(bot.x, bot.z, bot.yaw, sourcePos);
    const strength = explosive
      ? Math.min(1, 0.35 + dmg / 70)
      : Math.min(0.75, 0.25 + dmg / 90 + (headshot ? 0.2 : 0));
    if (rig) triggerSoldierHitReact(rig, push.x, push.z, strength);
    // Physical shove, scaled by the damage that actually got through
    // armour/cover — a bot behind a wall barely moves.
    const shove = explosive ? Math.min(6.5, dmg * 0.1) : Math.min(0.6, dmg * 0.014);
    const shoveLen = Math.hypot(bot.x - sourcePos.x, bot.z - sourcePos.z) || 1;
    const kb = this.botKnockback.get(bot.id) ?? { x: 0, z: 0 };
    kb.x += ((bot.x - sourcePos.x) / shoveLen) * shove;
    kb.z += ((bot.z - sourcePos.z) / shoveLen) * shove;
    this.botKnockback.set(bot.id, kb);
    if (explosive && dmg > 18) bot.vy = Math.max(bot.vy, Math.min(3.6, dmg * 0.05));

    if (bot.hp <= 0) {
      if (rig) {
        triggerSoldierDeath(rig, push.x, push.z, explosive ? 1 : headshot ? 0.8 : 0.55);
      }
      bot.alive = false;
      bot.shield = 0;
      bot.inCover = false;
      bot.deaths++;
      bot.respawnTimer = 3.4;
      if (attackerId === 'player') {
        this.hitstopTimer = 0.045;
      }
      this.handleKill(attackerId, attackerTeam, attackerName, bot.name, bot.team, weaponLabel, headshot, bot.id);
    }
  }

  private handleKill(
    attackerId: string,
    attackerTeam: TeamId,
    attackerName: string,
    victimName: string,
    victimTeam: TeamId,
    weaponLabel: string,
    headshot: boolean,
    victimId?: string,
  ): void {
    // Award assists to teammates who significantly damaged the victim within the last 10s
    if (victimId) {
      const contributors = this.recentDamagers.get(victimId);
      if (contributors) {
        for (const [cId, contrib] of contributors.entries()) {
          if (cId === attackerId || contrib.team !== attackerTeam) continue;
          if (this.matchElapsedSec - contrib.time > 10.0 || contrib.damage < 15) continue;
          if (cId === 'player') {
            this.player.assists++;
            const assistPts = this.awardPoints(20);
            if (this.player.streakBannerTimer <= 0) {
              this.player.medkitNotice = `ASSISTÊNCIA EM ${victimName}! (+${assistPts} PTS)`;
              this.player.medkitNoticeTimer = 2.1;
            }
          } else {
            const assistBot = this.bots.find((b) => b.id === cId);
            if (assistBot) {
              assistBot.assists = (assistBot.assists ?? 0) + 1;
            } else {
              const assistRp = this.remotePlayers.get(cId);
              if (assistRp) assistRp.assists++;
            }
          }
        }
        this.recentDamagers.delete(victimId);
      }
    }

    const rbKill = this.getCurrentRoundBucket();
    if (attackerTeam !== victimTeam) {
      if (rbKill) {
        if (attackerTeam === 'blue') rbKill.blueKills++;
        else rbKill.redKills++;
      }
      if (attackerId === 'player') {
        this.player.kills++;
        if (rbKill) rbKill.playerKills++;
        if (weaponLabel === 'GRANADA') this.player.grenadeKills++;
        else {
          const matchedWep = WEAPON_ORDER.find((id) => WEAPONS[id].shortLabel === weaponLabel);
          if (matchedWep) this.weaponStats[matchedWep].kills++;
        }
        if (this.matchElapsedSec - this.player.lastKillTime <= 12) {
          this.player.killStreak++;
        } else {
          this.player.killStreak = 1;
        }
        this.player.lastKillTime = this.matchElapsedSec;
        this.player.hp = Math.min(100, this.player.hp + 15);
        this.audio.playKillConfirm(this.player.killStreak);

        // Sobrevivência paga menos por abate (há muitos mais por sessão).
        const ptsAwarded = this.isSurvival
          ? survivalKillPoints(headshot, weaponLabel === 'GRANADA')
          : killRewardBase(headshot, weaponLabel);
        if (this.isSurvival) this.awardSurvivalPoints(ptsAwarded);
        const creditedPts = this.isSurvival ? ptsAwarded : this.awardPoints(ptsAwarded);

        this.player.streakBanner =
          this.player.killStreak >= 4
            ? `IMPARÁVEL · SÉRIE ${this.player.killStreak}! (+${creditedPts} PTS)`
            : this.player.killStreak === 3
              ? `TRIPLO ABATE! (+${creditedPts} PTS)`
              : this.player.killStreak === 2
                ? `DUPLO ABATE! (+${creditedPts} PTS)`
                : `ABATE! (+${creditedPts} PTS)`;
        this.player.streakBannerTimer = 2.6;

        if (!this.onlineConfig && Math.random() < 0.45) {
          const ally = this.bots.find((b) => b.team === this.player.team && b.alive);
          if (ally) {
            this.pendingRadioReplies.push({
              dueTime: this.matchElapsedSec + 0.7,
              sender: ally.name,
              team: ally.team,
              text: weaponLabel === 'BAZUCA' ? 'Foguete certeiro!' : weaponLabel === 'GRANADA' ? 'Bela granada!' : 'Boa eliminação!',
            });
          }
        }
        if (!this.onlineConfig) {
          this.reactToTeammateDown(victimTeam, victimName, victimId);
        }
      } else {
        const ab = this.bots.find((b) => b.id === attackerId);
        if (ab) ab.kills++;
        if (!this.onlineConfig) {
          this.reactToTeammateDown(victimTeam, victimName, victimId);
        }
      }
      if (this.isSurvival && victimTeam !== this.player.team) this.survivalDefeated++;
      if (attackerTeam === 'blue') this.blueScore++;
      else this.redScore++;

      if (this.onlineConfig) {
        this.onlineConfig.transport.sendBotKill({
          killerId: attackerId,
          killerName: attackerName,
          killerTeam: attackerTeam,
          victimName,
          victimTeam,
          weaponLabel,
          headshot,
        });
      }
    }

    this.killFeed.unshift({
      id: `kf_${++this.msgSeq}`,
      killerName: attackerName,
      killerTeam: attackerTeam,
      victimName,
      victimTeam,
      weaponLabel,
      headshot,
      timestamp: performance.now(),
    });
    if (this.killFeed.length > 4) this.killFeed.pop();

    // Sobrevivência não tem objetivo de abates: só termina quando cais.
    if (!this.onlineConfig && !this.isSurvival) {
      const winner = checkMatchWinner(this.blueScore, this.redScore, this.targetKills, this.timeRemainingSec);
      if (winner) {
        this.finishMatch(winner);
      }
    }
  }

  private finishMatch(winner: TeamId | 'draw'): void {
    if (this.phase === 'gameover') return; // idempotente: sem bónus duplicados
    this.setPhase('gameover');
    if (this.isSurvival) {
      // Sem bónus de vitória: bónus de resistência pelas ondas limpas.
      this.awardSurvivalPoints(survivalEnduranceBonus(this.survivalWavesCleared));
    } else {
      // Nunca mãos vazias: vitória 180, empate 90, derrota 70 (+25% online).
      this.awardPoints(
        matchEndRewardBase(winner === 'draw' ? 'draw' : winner === this.player.team ? 'win' : 'loss'),
      );
    }

    const scoreboard = this.buildScoreboard();
    const medals = computeMatchAwards(scoreboard);
    let medalBonus = 0;
    for (const medal of medals) {
      if (medal.isPlayer) medalBonus += medal.bonusPoints;
    }
    if (medalBonus > 0) this.awardPoints(medalBonus);

    const roundStats: RoundStat[] = this.roundBuckets.map((rb) => ({
      round: rb.round,
      label: rb.label,
      blueKills: rb.blueKills,
      redKills: rb.redKills,
      playerKills: rb.playerKills,
      playerDeaths: rb.playerDeaths,
      accuracyPct: rb.shotsFired > 0 ? Math.round((rb.shotsHit / rb.shotsFired) * 100) : 0,
      headshots: rb.headshots,
    }));

    const weaponAccuracy: WeaponAccuracyStat[] = WEAPON_ORDER.map((id) => ({
      weaponId: id,
      label: WEAPONS[id].shortLabel,
      shotsFired: this.weaponStats[id].shotsFired,
      shotsHit: this.weaponStats[id].shotsHit,
      kills: this.weaponStats[id].kills,
    }));

    const summary: MatchSummary = {
      winner,
      gameMode: this.gameMode,
      survivalWave: this.isSurvival ? Math.max(1, this.survivalWave) : undefined,
      survivalWavesCleared: this.isSurvival ? this.survivalWavesCleared : undefined,
      survivalEnemiesDefeated: this.isSurvival ? this.survivalDefeated : undefined,
      blueScore: this.blueScore,
      redScore: this.redScore,
      targetKills: this.targetKills,
      durationSec: Math.round(this.matchElapsedSec),
      difficulty: this.difficulty,
      playerKills: this.player.kills,
      playerDeaths: this.player.deaths,
      playerAssists: this.player.assists,
      playerShotsFired: this.player.shotsFired,
      playerShotsHit: this.player.shotsHit,
      playerHeadshots: this.player.headshots,
      playerDamageDealt: this.player.damageDealt,
      playerGrenadeKills: this.player.grenadeKills,
      mysteryChestsOpened: this.mysteryChestsOpened,
      pointsEarned: this.matchPointsEarned,
      xpEarned: this.matchPointsEarned,
      roundStats,
      weaponAccuracy,
      medals,
      scoreboard,
    };
    this.emitHud();
    this.callbacks.onMatchEnd(summary);
  }

  /**
   * Companheiro abatido: os dois colegas vivos mais próximos assumem mesmo
   * a investigação/cobertura dessa zona (e só o primeiro anuncia, com a
   * ação que vai executar); os restantes ficam alerta com posição aproximada.
   */
  private reactToTeammateDown(victimTeam: TeamId, victimName: string, victimId?: string): void {
    const victimBot = victimId ? this.bots.find((b) => b.id === victimId) : undefined;
    const victimPos: Vec3 = victimBot
      ? { x: victimBot.x, y: victimBot.y, z: victimBot.z }
      : { x: this.player.x, y: this.player.y, z: this.player.z };
    const mates = this.bots
      .filter((b) => b.team === victimTeam && b.alive && b.id !== victimId)
      .sort(
        (a, b) =>
          Math.hypot(a.x - victimPos.x, a.z - victimPos.z) -
          Math.hypot(b.x - victimPos.x, b.z - victimPos.z),
      );
    let announced = false;
    mates.forEach((mate, idx) => {
      if (idx < 2) {
        const assigned = assignSupportAction(
          mate,
          victimPos,
          this.matchElapsedSec,
          idx === 0 ? 'investigate' : 'support',
        );
        if (assigned && !announced) {
          announced = true;
          this.pendingRadioReplies.push({
            dueTime: this.matchElapsedSec + 0.8,
            sender: mate.name,
            team: mate.team,
            text: `Abateram o ${victimName}! ${assigned.text}`,
          });
          return;
        }
        if (assigned) return;
      }
      notifyBotAlert(mate, victimPos, this.matchElapsedSec, 11);
    });
    if (!announced && mates.length > 0) {
      // Todos em combate/feridos: só o facto, sem prometer manobra.
      const mate = mates[0];
      this.pendingRadioReplies.push({
        dueTime: this.matchElapsedSec + 0.8,
        sender: mate.name,
        team: mate.team,
        text: `Abateram o ${victimName}! Atenção a esse setor!`,
      });
    }
  }

  private pushRadio(sender: string, team: TeamId, text: string): void {
    // Strictly suppress all AI/radio chatter in online multiplayer rooms
    if (this.onlineConfig) return;
    this.radioFeed.unshift({
      id: `rad_${++this.msgSeq}`,
      sender,
      team,
      text,
      timestamp: performance.now(),
    });
    if (this.radioFeed.length > 4) this.radioFeed.pop();
    if (this.phase === 'playing') {
      // Rádio escrito + bip/estática leves (sem vozes TTS).
      if (this.matchElapsedSec - this.lastRadioChirpTime >= 2.8) {
        this.lastRadioChirpTime = this.matchElapsedSec;
        this.audio.playRadioChirp(team === this.player.team);
      }
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.scheduleResize);
    window.addEventListener('orientationchange', this.scheduleResize);
    window.addEventListener('pageshow', this.scheduleResize);
    document.addEventListener('fullscreenchange', this.scheduleResize);
    document.addEventListener('webkitfullscreenchange', this.scheduleResize);
    window.visualViewport?.addEventListener('resize', this.scheduleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.scheduleResize);
      this.resizeObserver.observe(this.container);
    }
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: true });
  }

  private onContextMenu = (e: MouseEvent) => e.preventDefault();

  private onWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing' || !this.player.adsActive) return;
    this.adjustAdsZoom(e.deltaY < 0 ? 1 : -1);
  };

  // Fullscreen/rotação em iframe/app: o tamanho final pode só estabilizar
  // alguns frames depois do evento. Reagendar em cascata evita ficar com
  // drawing-buffer antigo (tela preta/faixas) sem perder a partida.
  private scheduleResize = () => {
    this.onResize();
    for (const delay of [60, 180, 420]) {
      const id = window.setTimeout(() => this.onResize(), delay);
      this.resizeTimers.push(id);
    }
  };

  private onResize = () => {
    // clientWidth/Height = tamanho de layout (correto mesmo com o jogo
    // rodado 90° na tela cheia do espaço; o bounding rect daria as
    // dimensões físicas trocadas e deformava/preto o canvas).
    const w = Math.round(this.container.clientWidth || window.visualViewport?.width || window.innerWidth);
    const h = Math.round(this.container.clientHeight || window.visualViewport?.height || window.innerHeight);
    if (w < 2 || h < 2) return; // transição: manter último tamanho válido
    if (w === this.lastViewportW && h === this.lastViewportH) return;
    this.lastViewportW = w;
    this.lastViewportH = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.isSoftwareGl ? 0.65 : this.pixelRatioForTier());
    this.renderer.setSize(w, h, false);
    if (!this.contextLost) this.renderer.render(this.scene, this.camera);
  };

  private onContextLost = (e: Event) => {
    e.preventDefault(); // permite restauro em vez de canvas morto/preto
    this.contextLost = true;
    this.onBlur();
  };

  private onContextRestored = () => {
    this.contextLost = false;
    this.lastViewportW = 0;
    this.lastViewportH = 0;
    this.clock.getDelta();
    this.scheduleResize();
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.onBlur();
    } else {
      this.clock.getDelta(); // descarta o salto de tempo escondido
      this.scheduleResize();
    }
  };

  private onBlur = () => {
    this.keys.clear();
    this.mouseFiring = false;
    this.touchFiring = false;
    this.player.adsActive = false;
    this.joySprintLatch = false;
    this.joyMove.x = 0;
    this.joyMove.y = 0;
    this.grenadeCharging = false;
    this.grenadeArcLine.visible = false;
    this.grenadeLandingRing.visible = false;
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
    if (this.phase !== 'playing') return;

    if (e.code === 'Space') {
      e.preventDefault();
      this.triggerJump();
    } else if ((e.code === 'KeyC' || e.code === 'ControlLeft') && !e.repeat) {
      this.toggleCrouch();
    } else if (e.code === 'KeyR') {
      this.triggerReload();
    } else if (e.code === 'KeyQ' && !e.repeat) {
      this.toggleLean(-1);
    } else if (e.code === 'KeyE' && !e.repeat) {
      // E contextual: abre a caixa mistério se houver prompt; senão inclina.
      if (!this.interact()) this.toggleLean(1);
    } else if (e.code === 'KeyX' && !e.repeat) {
      this.toggleCover();
    } else if (e.code === 'Equal' || e.code === 'NumpadAdd') {
      this.adjustAdsZoom(1);
    } else if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
      this.adjustAdsZoom(-1);
    } else if (e.code === 'KeyF' && !e.repeat) {
      this.toggleAds();
    } else if (e.code === 'KeyG' && !e.repeat) {
      this.beginGrenadeCharge();
    } else if (e.code === 'KeyT' && !e.repeat) {
      this.beginGrenadeCharge('smoke');
    } else if (e.code === 'KeyV' && !e.repeat) {
      this.toggleCameraPerspective();
    } else if (e.code === 'Digit1') {
      this.selectWeapon('vk7');
    } else if (e.code === 'Digit2') {
      this.selectWeapon('m870');
    } else if (e.code === 'Digit3') {
      this.selectWeapon('awpx');
    } else if (e.code === 'Digit4') {
      this.selectWeapon('mpx9');
    } else if (e.code === 'Digit5') {
      this.selectWeapon('scarh');
    } else if (e.code === 'Digit6') {
      this.selectWeapon('bazuca');
    } else if (e.code === 'Digit7') {
      this.selectWeapon('faca');
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if ((e.code === 'KeyG' || e.code === 'KeyT') && this.grenadeCharging) {
      this.releaseGrenadeThrow();
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    if (document.pointerLockElement === this.renderer.domElement) {
      this.applyLookDelta(e.movementX, e.movementY);
    }
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    this.audio.ensureStarted();
    if (e.button === 2) {
      this.toggleAds();
      return;
    }
    if (e.button === 0) {
      this.requestPointerLock();
      this.mouseFiring = true;
      this.tryPlayerFire();
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouseFiring = false;
  };

  private pixelRatioForTier(): number {
    const dpr = window.devicePixelRatio || 1;
    if (this.qualityTier === 0) return Math.min(dpr, 2);
    if (this.qualityTier === 1) return Math.min(dpr, 1.5);
    return Math.min(dpr, 1.15);
  }

  private applyQualityTier(): void {
    if (this.isSoftwareGl) return;
    this.renderer.setPixelRatio(this.pixelRatioForTier());
    this.onResize();
    const shadowSize = this.qualityTier === 0 ? 2048 : this.qualityTier === 1 ? 1536 : 1024;
    if (this.sunLight.shadow.mapSize.width !== shadowSize) {
      this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    // Nível baixo: menos luzes dinâmicas caras, compensado com ambiente
    this.rimLight.intensity = this.qualityTier === 2 ? 0.3 : 0.62;
    this.muzzleFlashLight.distance = this.qualityTier === 2 ? 6 : 8;
  }

  private sampleQuality(rawDt: number): void {
    if (this.isSoftwareGl || rawDt <= 0 || rawDt > 0.25) return; // ignora troca de separador
    if (this.qualityCooldown > 0) { this.qualityCooldown -= rawDt; return; }
    this.fpsAccumTime += rawDt;
    this.fpsAccumFrames++;
    if (this.fpsAccumTime < 2) return;
    const fps = this.fpsAccumFrames / this.fpsAccumTime;
    this.fpsAccumTime = 0;
    this.fpsAccumFrames = 0;
    if (fps < 45 && this.qualityTier < 2) {
      this.qualityTier++;
      this.goodWindows = 0;
      this.qualityCooldown = 5;
      this.applyQualityTier();
    } else if (fps > 58 && this.qualityTier > 0) {
      // Só sobe após 2 janelas boas seguidas (evita oscilação)
      if (++this.goodWindows >= 2) {
        this.qualityTier--;
        this.goodWindows = 0;
        this.qualityCooldown = 6;
        this.applyQualityTier();
      }
    } else {
      this.goodWindows = 0;
    }
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      if (this.contextLost) { this.frameId = requestAnimationFrame(tick); return; }
      this.sampleQuality(rawDt);

      if (this.phase === 'title') {
        this.stepTitleFlyover(dt);
      } else if (this.phase === 'playing') {
        this.stepGameplay(dt);
      }

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    // Render frame 0 synchronously so viewport is immediately populated
    tick();
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (!sync) {
      this.frameId = window.setTimeout(cb, 160);
      return;
    }
    gl.flush();
    let polls = 0;
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      polls++;
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED && polls < 8) {
        this.frameId = window.setTimeout(poll, 8);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 160);
      }
    };
    this.frameId = window.setTimeout(poll, 8);
  }

  private stepTitleFlyover(dt: number): void {
    this.flyoverAngle += dt * 0.14;
    const r = 34;
    const cx = Math.sin(this.flyoverAngle) * r;
    const cz = Math.cos(this.flyoverAngle) * (r + 10);
    this.camera.position.set(cx, 13.5 + Math.sin(this.flyoverAngle * 1.7) * 2.2, cz);
    this.camera.lookAt(0, 2.5, 0);
    this.camera.fov = 66;
    this.camera.updateProjectionMatrix();

    // Animate bots lightly patrolling during title flyover so world feels alive
    for (const bot of this.bots) {
      const rig = this.botRigs.get(bot.id);
      if (rig) {
        rig.root.position.set(bot.x, bot.y, bot.z);
        rig.root.rotation.y = bot.yaw;
        animateSoldierRig(rig, dt, 0, false, 0, 0, false, true, bot.weaponId);
      }
    }
  }

  private stepGameplay(dt: number): void {
    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.9);
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    this.matchElapsedSec += dt;
    if (this.isSurvival) {
      this.stepSurvival(dt);
      if (this.phase === 'gameover') return;
    } else if (!this.onlineConfig) {
      this.timeRemainingSec = Math.max(0, this.timeRemainingSec - dt);
      if (this.timeRemainingSec <= 0) {
        const winner = checkMatchWinner(this.blueScore, this.redScore, this.targetKills, 0) ?? 'draw';
        this.finishMatch(winner);
        return;
      }
    }

    this.stepPlayer(dt);
    this.stepRemotePlayers(dt);
    this.stepBots(dt);
    this.stepHealthStations(dt);
    this.stepShieldPickups(dt);
    this.stepMysteryChests(dt);
    this.stepGrenades(dt);
    this.stepRockets(dt);
    this.stepSmokeClouds(dt);
    this.stepParticlesAndTracers(dt);

    // Process delayed conversational squad & enemy radio replies (Survival mode only)
    if (!this.onlineConfig && this.pendingRadioReplies.length > 0) {
      const due: typeof this.pendingRadioReplies = [];
      const later: typeof this.pendingRadioReplies = [];
      for (const r of this.pendingRadioReplies) {
        if (this.matchElapsedSec >= r.dueTime) due.push(r);
        else later.push(r);
      }
      this.pendingRadioReplies = later;
      for (const d of due) {
        this.pushRadio(d.sender, d.team, d.text);
      }
    }

    if (this.onlineConfig) {
      this.netStateAccum += dt;
      if (this.netStateAccum >= 0.05) {
        this.netStateAccum = 0;
        const exposed = this.coverBodyPos(); // rede vê o corpo, não o olho do peek
        this.onlineConfig.transport.sendPlayerState({
          seq: ++this.netSeq,
          x: exposed.x,
          y: exposed.y,
          z: exposed.z,
          yaw: this.player.yaw,
          pitch: this.player.pitch,
          crouching: this.player.crouching,
          sprinting: this.player.sprinting,
          lean: this.player.lean,
          weaponId: this.player.weaponId,
          reloading: this.player.isReloading,
        });
      }
      if (this.onlineConfig.isHost && this.bots.length > 0) {
        this.botSnapAccum += dt;
        if (this.botSnapAccum >= 0.085) {
          this.botSnapAccum = 0;
          this.onlineConfig.transport.sendBotSnapshot(
            this.bots.map((b) => ({
              id: b.id,
              name: b.name,
              team: b.team,
              weaponId: b.weaponId,
              x: b.x,
              y: b.y,
              z: b.z,
              yaw: b.yaw,
              pitch: b.pitch,
              crouching: b.crouching,
              lean: b.lean,
              reloading: b.isReloading,
              alive: b.alive,
              hp: b.hp,
              armor: b.armor,
              shield: b.shield ?? 0,
              kills: b.kills,
              deaths: b.deaths,
              damageDealt: b.damageDealt,
            })),
          );
        }
      }
    }

    const inTunnel =
      this.player.x >= TUNNEL_DEF.minX &&
      this.player.x <= TUNNEL_DEF.maxX &&
      this.player.z >= TUNNEL_DEF.minZ &&
      this.player.z <= TUNNEL_DEF.maxZ;
    const inUnderpass =
      this.player.y < -0.5 &&
      this.player.x >= UNDERPASS_DEF.minX - 0.5 &&
      this.player.x <= UNDERPASS_DEF.maxX + 0.5 &&
      this.player.z >= UNDERPASS_DEF.minZ &&
      this.player.z <= UNDERPASS_DEF.maxZ;
    const currentZone = getZoneLabel(this.player.x, this.player.y, this.player.z);
    const inHouse = currentZone.includes('Casa') || currentZone.includes('Armazém');

    this.audio.updateListener(
      { x: this.player.x, y: this.player.y + 1.55, z: this.player.z },
      this.player.yaw,
      inTunnel || inUnderpass || inHouse,
    );

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private stepRemotePlayers(dt: number): void {
    const activeSmokeZones: SmokeCloudZone[] = this.smokeClouds
      .filter((s) => s.active)
      .map((s) => ({ x: s.x, y: s.y, z: s.z, radius: s.radius }));
    const playerEye: Vec3 = {
      x: this.player.x,
      y: this.player.y + (this.player.crouching ? 1.08 : 1.56),
      z: this.player.z,
    };

    for (const rp of this.remotePlayers.values()) {
      const prevX = rp.x;
      const prevY = rp.y;
      const prevZ = rp.z;
      rp.x = THREE.MathUtils.damp(rp.x, rp.targetX, 16, dt);
      rp.y = THREE.MathUtils.damp(rp.y, rp.targetY, 16, dt);
      rp.z = THREE.MathUtils.damp(rp.z, rp.targetZ, 16, dt);
      // Shortest-angle yaw interpolation
      let dyaw = rp.targetYaw - rp.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      rp.yaw += dyaw * Math.min(1, 16 * dt);
      rp.pitch = THREE.MathUtils.damp(rp.pitch, rp.targetPitch, 16, dt);

      const speed = Math.hypot(rp.x - prevX, rp.z - prevZ) / Math.max(0.001, dt);
      const verticalSpeed = (rp.y - prevY) / Math.max(0.001, dt);
      const rpFloorY = resolveFloorAndCeiling(rp.x, rp.z, rp.y).floorY;
      rp.rig.root.position.set(rp.x, rp.y, rp.z);
      rp.rig.root.rotation.y = rp.yaw;
      animateSoldierRig(
        rp.rig,
        dt,
        speed,
        rp.crouching,
        rp.lean,
        rp.pitch,
        rp.reloading,
        rp.alive,
        rp.weaponId,
        false,
        {
          airborne: rp.y > rpFloorY + 0.12,
          verticalSpeed,
          weaponClearance: rp.alive
            ? this.weaponWallClearance(rp.x, rp.y, rp.z, rp.yaw, rp.pitch, rp.weaponId, rp.crouching)
            : 0,
          shieldFrac: rp.shield / SHIELD_MAX,
          strafe:
            speed > 0.4
              ? THREE.MathUtils.clamp(
                  (((rp.x - prevX) / Math.max(0.001, dt)) * Math.cos(rp.yaw) +
                    ((rp.z - prevZ) / Math.max(0.001, dt)) * -Math.sin(rp.yaw)) /
                    speed,
                  -1,
                  1,
                )
              : 0,
        },
      );
      const isAlly = rp.team === this.player.team;
      const dist = Math.hypot(rp.x - playerEye.x, rp.z - playerEye.z);
      const spotted =
        rp.alive &&
        (isAlly
          ? dist < 85
          : dist < 74 &&
            hasLineOfSight(
              playerEye,
              { x: rp.x, y: rp.y + (rp.crouching ? 0.85 : 1.32), z: rp.z },
              STATIC_COLLIDERS,
              activeSmokeZones,
            ));
      updateSoldierHudTag(rp.rig, spotted, rp.hp, 100);
    }
  }

  private getSurfaceAt(x: number, y: number, z: number): FootstepSurface {
    if (y > 4.6) return 'rooftop';
    if (y > 0.35 && Math.abs(z) < 4.2 && Math.abs(x) <= 22.0) return 'metal';
    if (
      x >= 27.3 &&
      x <= 30.2 &&
      ((z >= 12.8 && z <= 23.0) || (z >= -23.0 && z <= -12.8))
    ) {
      return 'metal';
    }
    const zLbl = getZoneLabel(x, y, z);
    if (zLbl.includes('Túnel') || zLbl.includes('Subterrâneo')) return 'tunnel';
    if (zLbl.includes('Casa') || zLbl.includes('Armazém')) return 'indoor';
    if (this.currentMapId === 'complexo_industrial') {
      if (
        Math.abs(x - 14.8) < 3.6 ||
        Math.abs(x + 14.8) < 3.6 ||
        (Math.abs(x - 36.2) < 5.3 && Math.abs(z) < 23.0)
      ) {
        return 'metal';
      }
      return 'concrete';
    }
    if (this.currentMapId === 'labirinto_noturno') return 'concrete';
    if (
      Math.abs(x - 14.8) < 3.6 ||
      Math.abs(x + 14.8) < 3.6 ||
      (Math.abs(x - 36.2) < 5.3 && Math.abs(z) < 23.0)
    ) {
      return 'concrete';
    }
    return 'asphalt';
  }

  private stepPlayer(dt: number): void {
    // Libertar a rotação de toque suavizada (ver pendingLookYaw).
    if (this.pendingLookYaw !== 0 || this.pendingLookPitch !== 0) {
      const k = 1 - Math.exp(-34 * dt);
      const applyYaw = this.pendingLookYaw * k;
      const applyPitch = this.pendingLookPitch * k;
      this.pendingLookYaw -= applyYaw;
      this.pendingLookPitch -= applyPitch;
      if (Math.abs(this.pendingLookYaw) < 1e-5) this.pendingLookYaw = 0;
      if (Math.abs(this.pendingLookPitch) < 1e-5) this.pendingLookPitch = 0;
      if (this.player.alive && this.phase === 'playing') {
        this.player.yaw += applyYaw;
        this.player.pitch = THREE.MathUtils.clamp(this.player.pitch + applyPitch, -1.35, 1.35);
      } else {
        this.pendingLookYaw = 0;
        this.pendingLookPitch = 0;
      }
    }
    this.player.hitMarkerTimer = Math.max(0, this.player.hitMarkerTimer - dt);
    this.player.damageFlashTimer = Math.max(0, this.player.damageFlashTimer - dt);
    this.player.fireCooldown = Math.max(0, this.player.fireCooldown - dt);
    this.player.spawnShieldTimer = Math.max(0, this.player.spawnShieldTimer - dt);
    this.player.streakBannerTimer = Math.max(0, this.player.streakBannerTimer - dt);
    if (this.player.streakBannerTimer <= 0) this.player.streakBanner = null;
    this.player.medkitNoticeTimer = Math.max(0, this.player.medkitNoticeTimer - dt);
    if (this.player.medkitNoticeTimer <= 0) this.player.medkitNotice = null;
    this.player.recoilPitch = THREE.MathUtils.damp(this.player.recoilPitch, 0, 16, dt);
    this.camPunchPitch = THREE.MathUtils.damp(this.camPunchPitch, 0, 18, dt);
    this.camPunchYaw = THREE.MathUtils.damp(this.camPunchYaw, 0, 18, dt);
    this.camPunchRoll = THREE.MathUtils.damp(this.camPunchRoll, 0, 16, dt);
    this.vmPunchZ = THREE.MathUtils.damp(this.vmPunchZ, 0, 22, dt);
    this.vmPunchPitch = THREE.MathUtils.damp(this.vmPunchPitch, 0, 20, dt);
    this.vmPunchYaw = THREE.MathUtils.damp(this.vmPunchYaw, 0, 18, dt);
    this.vmPunchRoll = THREE.MathUtils.damp(this.vmPunchRoll, 0, 18, dt);
    this.fovKick = THREE.MathUtils.damp(this.fovKick, 0, 16, dt);
    this.weaponDrawTimer = Math.max(0, this.weaponDrawTimer - dt);
    this.lookSwayX = THREE.MathUtils.damp(this.lookSwayX, 0, 11, dt);
    this.lookSwayY = THREE.MathUtils.damp(this.lookSwayY, 0, 11, dt);
    this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
    this.muzzleFlashMesh.visible = this.muzzleFlashTimer > 0 && this.cameraPerspective === 'first';
    if (this.muzzleFlashMesh.visible) {
      const flashZ =
        this.player.weaponId === 'bazuca' ? -1.12 : this.player.weaponId === 'awpx' ? -0.86 : this.player.weaponId === 'scarh' ? -0.68 : this.player.weaponId === 'm870' ? -0.66 : this.player.weaponId === 'mpx9' ? -0.44 : -0.6;
      this.muzzleFlashMesh.position.z = flashZ;
      this.muzzleFlashMesh.position.y = this.player.weaponId === 'bazuca' ? 0.1 : 0.02;
      // Variação por tiro para o clarão não parecer um autocolante fixo.
      const fs = 0.85 + Math.random() * 0.45;
      this.muzzleFlashMesh.scale.set(fs, fs, 0.9 + Math.random() * 0.6);
      this.muzzleFlashMesh.rotation.z = Math.random() * Math.PI * 2;
    }
    if (this.muzzleFlashLight) {
      this.muzzleFlashLight.intensity = this.muzzleFlashTimer > 0 ? Math.min(1, this.muzzleFlashTimer / 0.032) * 3.0 : 0;
    }

    if (this.tempWeapon && this.matchElapsedSec >= this.tempWeapon.expiresAt) {
      this.expireTempWeapon();
    }
    // Contexto para botões/teclas: cobertura encostável + caixa ao alcance.
    // Histerese: o botão contextual aparece a ≤1,7 m e só desaparece a
    // >1,95 m da mesma superfície — sem piscar na fronteira.
    if (this.player.alive && !this.cover) {
      const prev = this.coverCandidate;
      const found = this.usableCoverSurface(
        findCoverSurface(
          this.player.x,
          this.player.y,
          this.player.z,
          this.player.yaw,
          STATIC_COLLIDERS,
          prev ? 1.95 : 1.7,
        ),
      );
      this.coverCandidate =
        found && (found.distance <= 1.7 || (prev && found.colliderId === prev.colliderId))
          ? found
          : null;
    } else {
      this.coverCandidate = null;
    }
    this.chestPromptId = null;
    if (this.player.alive && !this.pendingChest) {
      for (const chest of MYSTERY_CHESTS) {
        if ((this.mysteryChestTimers.get(chest.id) ?? 0) > 0) continue;
        const d = Math.hypot(this.player.x - chest.x, this.player.y - chest.y, this.player.z - chest.z);
        if (d <= CHEST_INTERACT_RADIUS) {
          this.chestPromptId = chest.id;
          break;
        }
      }
    }

    if (!this.player.alive) {
      this.player.respawnTimer = Math.max(0, this.player.respawnTimer - dt);
      const dp = this.player.deathPos ?? {
        x: this.player.x,
        y: this.player.y,
        z: this.player.z,
        yaw: this.player.yaw,
      };
      if (this.player.respawnTimer <= 0 && !this.isSurvival) {
        // Respawn at team base spawn point (nunca na Sobrevivência)
        const baseSpawn = this.player.team === 'blue' ? PLAYER_SPAWN : RED_SPAWNS[0];
        const safeXZ = resolveHorizontalCollision(baseSpawn.x, baseSpawn.z, baseSpawn.y, 1.78, 0.44);
        const { floorY } = resolveFloorAndCeiling(safeXZ.x, safeXZ.z, baseSpawn.y + 0.5);
        this.player.x = safeXZ.x;
        this.player.y = floorY;
        this.player.z = safeXZ.z;
        this.player.vx = 0;
        this.player.vy = 0;
        this.player.vz = 0;
        this.player.kx = 0;
        this.player.kz = 0;
        this.jumpQueued = false;
        this.vmWallClearance = 0;
        this.player.yaw = this.player.team === 'blue' ? 0 : Math.PI;
        this.player.pitch = 0;
        this.player.hp = 100;
        this.player.armor = 60;
        this.player.shield = 0;
        this.exitCover();
        this.pendingChest = null;
        this.player.alive = true;
        this.player.deathPos = null;
        this.player.spawnShieldTimer = 2.4;
        this.player.lean = 0;
        this.player.crouching = false;
        this.player.fragGrenades = 5;
        this.player.smokeGrenades = 2;
        this.player.stamina = 100;
        this.player.staminaExhausted = false;
        this.player.staminaCooldownRemaining = 0;
        const bazucaMagBeforeRespawn = this.player.magAmmo.bazuca;
        this.player.magAmmo = {
          vk7: this.getEffectiveMagSize('vk7'),
          m870: this.getEffectiveMagSize('m870'),
          awpx: this.getEffectiveMagSize('awpx'),
          mpx9: this.getEffectiveMagSize('mpx9'),
          scarh: this.getEffectiveMagSize('scarh'),
          // Sem reposição: foguetes são por partida, não por vida.
          bazuca: bazucaMagBeforeRespawn,
          faca: 0,
        };
        this.player.isReloading = false;
        this.audio.playMedkitPickup();
        this.audio.playRadioChirp(true);
        if (this.onlineConfig) {
          this.onlineConfig.transport.sendRespawn(safeXZ.x, floorY, safeXZ.z);
        }
      } else {
        this.viewmodelRoot.visible = false;
        this.heldGrenadeRoot.visible = false;
        this.grenadeArcLine.visible = false;
        this.grenadeLandingRing.visible = false;
        if (this.localPlayerRig) {
          this.localPlayerRig.root.visible = true;
          this.localPlayerRig.root.position.set(dp.x, dp.y, dp.z);
          this.localPlayerRig.root.rotation.y = dp.yaw;
          animateSoldierRig(this.localPlayerRig, dt, 0, false, 0, 0, false, false, this.player.weaponId);
        }
        const { ceilingY } = resolveFloorAndCeiling(dp.x, dp.z, dp.y + 0.5);
        const progress = Math.max(0, 3.0 - this.player.respawnTimer);
        const pullBack = 2.4 + progress * 0.35;
        const backDir = { x: Math.sin(dp.yaw), y: 0.38, z: Math.cos(dp.yaw) };
        const piv = { x: dp.x, y: dp.y + 0.9, z: dp.z };
        const wallClip = raycastEnvironment(piv, backDir, pullBack + 0.3, STATIC_COLLIDERS);
        const safeBack = wallClip ? Math.max(0.7, wallClip.distance - 0.3) : pullBack;
        this.camera.position.set(
          dp.x + backDir.x * safeBack,
          Math.min(ceilingY - 0.3, dp.y + 1.35 + progress * 0.45),
          dp.z + backDir.z * safeBack,
        );
        this.camera.lookAt(dp.x, dp.y + 0.45, dp.z);
        return;
      }
    }

    if (this.knifeSwingTimer > 0) this.knifeSwingTimer = Math.max(0, this.knifeSwingTimer - dt);
    // Reload tick
    if (this.player.isReloading) {
      this.player.reloadTimer -= dt;
      if (this.player.reloadTimer <= 0) {
        this.player.isReloading = false;
        if (this.player.weaponId === 'bazuca') {
          if (this.player.bazucaReserve > 0) {
            this.player.bazucaReserve--;
            this.player.magAmmo.bazuca = 1;
          }
        } else {
          this.player.magAmmo[this.player.weaponId] = this.getEffectiveMagSize(this.player.weaponId);
        }
      }
    }

    // Auto-fire if holding trigger on automatic weapon
    if ((this.mouseFiring || this.touchFiring) && WEAPONS[this.player.weaponId].automatic) {
      this.tryPlayerFire();
    }

    // Movement input (WASD + Mobile Joystick)
    let inX = 0;
    let inZ = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inZ += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inX += 1;

    inX += this.joyMove.x;
    inZ += this.joyMove.y;

    const mag = Math.hypot(inX, inZ);
    const clampedMag = Math.min(1, mag);
    if (mag > 1) {
      inX /= mag;
      inZ /= mag;
    }

    // Athletic sprint + 6-second exhaustion rest mechanic
    const joyMag = Math.hypot(this.joyMove.x, this.joyMove.y);
    if (joyMag > 0.78) this.joySprintLatch = true;
    else if (joyMag < 0.68) this.joySprintLatch = false;
    const joySprint = this.joySprintLatch;
    const keySprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const wantsSprint = clampedMag > 0.25 && (joySprint || keySprint) && !this.player.crouching && !this.player.adsActive;
    const sprintDrain = wantsSprint && !this.cover;

    if (this.player.staminaExhausted) {
      this.player.staminaCooldownRemaining = Math.max(0, this.player.staminaCooldownRemaining - dt);
      this.player.sprinting = false;
      if (this.player.staminaCooldownRemaining <= 0) {
        this.player.staminaExhausted = false;
        this.player.stamina = 100;
        this.player.medkitNotice = 'FÔLEGO RECUPERADO!';
        this.player.medkitNoticeTimer = 1.5;
      }
    } else if (sprintDrain && this.player.stamina > 0) {
      this.player.sprinting = true;
      this.player.stamina = Math.max(0, this.player.stamina - 28 * dt);
      if (this.player.stamina <= 0) {
        this.player.staminaExhausted = true;
        this.player.staminaCooldownRemaining = 6.0;
        this.player.sprinting = false;
        this.audio.playExhaustedBreath();
        this.player.medkitNotice = 'SEM FÔLEGO! DESCANSA 6s';
        this.player.medkitNoticeTimer = 2.4;
      }
    } else {
      this.player.sprinting = false;
      this.player.stamina = Math.min(100, this.player.stamina + 26 * dt);
    }

    // Cobertura GTA: correr (sprint) sai; o movimento desliza ao longo da
    // parede (tangente) e empurrar forte para longe dela também sai.
    // Só sai a correr se empurrar deliberadamente para longe da parede;
    // deslizar rápido ao longo dela nunca larga a cobertura sozinho.
    if (this.cover && wantsSprint) {
      const awayNow =
        (rightX0(this.player.yaw) * inX + fwdX0(this.player.yaw) * -inZ) * this.cover.nx +
        (rightZ0(this.player.yaw) * inX + fwdZ0(this.player.yaw) * -inZ) * this.cover.nz;
      if (awayNow > 0.55) this.exitCover();
    }
    const baseSpeed = this.cover
      ? this.cover.low
        ? 1.9
        : 2.3
      : this.player.crouching
        ? MOVE_CROUCH
        : this.player.sprinting
          ? MOVE_SPRINT
          : this.player.staminaExhausted
            ? MOVE_EXHAUSTED
            : MOVE_WALK;
    const adsPenalty = this.player.adsActive ? 0.74 : 1.0;
    // Directional credibility: backpedalling and strafing are slower
    // than running forward (no full-speed backwards sprint). A disparar,
    // o strafe fica quase cheio e suave (sem penalidade extra de tiro).
    const firingNow = this.mouseFiring || this.touchFiring;
    const dirFactor =
      inZ > 0.25 ? 0.82 : Math.abs(inX) > 0.7 && Math.abs(inZ) < 0.35 ? (firingNow ? 0.98 : 0.92) : 1.0;
    const moveSpeed = baseSpeed * (this.cover ? 1 : adsPenalty) * dirFactor * (this.player.weaponId === 'faca' && !this.cover ? 1.09 : 1); // faca na mão corre mais (CS)

    const fwdX = -Math.sin(this.player.yaw);
    const fwdZ = -Math.cos(this.player.yaw);
    const rightX = Math.cos(this.player.yaw);
    const rightZ = -Math.sin(this.player.yaw);

    let worldMoveX = rightX * inX + fwdX * -inZ;
    let worldMoveZ = rightZ * inX + fwdZ * -inZ;
    if (this.cover && this.coverSnap) {
      this.coverSnapTimer -= dt;
      const snapDx = this.coverSnap.x - this.player.x;
      const snapDz = this.coverSnap.z - this.player.z;
      if (this.coverSnapTimer <= 0 || Math.hypot(snapDx, snapDz) < 0.03 || clampedMag > 0.35) {
        this.coverSnap = null;
      } else {
        worldMoveX += snapDx * 2.4;
        worldMoveZ += snapDz * 2.4;
      }
    }
    if (this.cover && clampedMag > 0.05) {
      const away = worldMoveX * this.cover.nx + worldMoveZ * this.cover.nz;
      if (false) {
        // nunca sair só por mexer o joystick (pedido do João)
      } else {
        let along = worldMoveX * this.cover.tx + worldMoveZ * this.cover.tz;
        // Deslizar pára nas bordas da face: no canto espreita-se, não se
        // sai da cobertura a andar de lado sem perceber (estilo GTA).
        const tCoord = this.cover.nx !== 0 ? this.player.z : this.player.x;
        const tSign = this.cover.nx !== 0 ? this.cover.tz : this.cover.tx;
        if (this.cover.tMax - this.cover.tMin <= 1.0) {
          along = 0; // face estreita: corpo centrado, sem sair pelos cantos
        } else {
          const room = along * tSign > 0
            ? this.cover.tMax - 0.5 - tCoord
            : tCoord - (this.cover.tMin + 0.5);
          if (room < 0.25) along *= Math.max(0, room / 0.25);
        }
        worldMoveX = this.cover.tx * along;
        worldMoveZ = this.cover.tz * along;
        // Face acompanha o deslize (antes ficava no ponto de entrada e a
        // cobertura largava ao fim de ~1 m a deslizar).
        this.cover.faceX = this.cover.nx !== 0 ? this.cover.faceCoord : this.player.x;
        this.cover.faceZ = this.cover.nz !== 0 ? this.cover.faceCoord : this.player.z;
        const faceDist =
          (this.player.x - this.cover.faceX) * this.cover.nx +
          (this.player.z - this.cover.faceZ) * this.cover.nz;
        const pull = THREE.MathUtils.clamp((0.46 - faceDist) * 2.2, -0.6, 0.6);
        worldMoveX += this.cover.nx * pull * 0.35;
        worldMoveZ += this.cover.nz * pull * 0.35;
      }
    }

    // Deslize controlado até ao canto (parede alta): mirar (ADS) ou
    // blind fire leva o corpo ao canto do lado BLOQUEADO, a velocidade
    // limitada e a abrandar à chegada — sem o boneco mexer sozinho
    // (só com mira/gatilho ativos, nunca inverte de lado, pára no
    // canto). Input manual ao longo da parede manda e pausa o deslize;
    // sair continua a ser só deliberado (SAIR/salto/sprint para longe).
    if (this.cover && !this.cover.low) {
      const firingHeld = this.mouseFiring || this.touchFiring;
      // Mirar também desliza (antes só o gatilho: em ADS a meio da
      // parede o peek inclinava mas nunca chegava ao canto e os tiros
      // batiam na cobertura). Lado bloqueado, pára no inseto.
      if (firingHeld || this.player.adsActive) {
        this.ensureCoverPeekLocked();
        const alongInput =
          (rightX * inX + fwdX * -inZ) * this.cover.tx +
          (rightZ * inX + fwdZ * -inZ) * this.cover.tz;
        this.ensureCoverPeekLocked(alongInput);
        const manualAlong = Math.abs(alongInput) > 0.18;
        const ahead = raycastEnvironment(
          { x: this.player.x, y: this.player.y + 0.6, z: this.player.z },
          { x: this.cover.tx * this.cover.peekSide, y: 0, z: this.cover.tz * this.cover.peekSide },
          0.62,
          STATIC_COLLIDERS,
        );
        const slideSpeed = coverSlideSpeed(this.coverEdgeDist(), {
          blindFire: !this.player.adsActive && firingHeld,
          blocked: Boolean(ahead && ahead.distance < 0.58),
          manualAlong,
        });
        if (slideSpeed > 0) {
          const alongNow = worldMoveX * this.cover.tx + worldMoveZ * this.cover.tz;
          const normalNow = worldMoveX * this.cover.nx + worldMoveZ * this.cover.nz;
          const alongTarget = (this.cover.peekSide * slideSpeed) / Math.max(0.1, moveSpeed);
          if (Math.abs(alongTarget) > Math.abs(alongNow)) {
            worldMoveX = this.cover.tx * alongTarget + this.cover.nx * normalNow;
            worldMoveZ = this.cover.tz * alongTarget + this.cover.nz * normalNow;
          }
        }
      }
    }

    // Ground: firm acceleration/braking. Air: weak control, momentum
    // (and explosion knockback) carries through the jump arc.
    const accelLambda = this.player.grounded ? (clampedMag > 0.05 ? (firingNow ? 16 : 13) : 17) : 3.2;
    this.player.vx = THREE.MathUtils.damp(this.player.vx, worldMoveX * moveSpeed, accelLambda, dt);
    this.player.vz = THREE.MathUtils.damp(this.player.vz, worldMoveZ * moveSpeed, accelLambda, dt);
    // Em cobertura sem input nem deslize de tiro: paragem total, sem deriva.
    if (this.cover && clampedMag <= 0.05 && !firingNow && !this.coverSnap) {
      if (Math.hypot(this.player.vx, this.player.vz) < 0.22) { this.player.vx = 0; this.player.vz = 0; }
    }
    // Knockback decays with friction (slower in the air)
    const knockDecay = Math.exp(-(this.player.grounded ? 7.5 : 1.6) * dt);
    this.player.kx *= knockDecay;
    this.player.kz *= knockDecay;
    if (Math.abs(this.player.kx) < 0.02) this.player.kx = 0;
    if (Math.abs(this.player.kz) < 0.02) this.player.kz = 0;

    const nextX = this.player.x + (this.player.vx + this.player.kx) * dt;
    const nextZ = this.player.z + (this.player.vz + this.player.kz) * dt;
    const actorHeight = this.player.crouching ? 1.25 : 1.78;

    // Sub-step horizontal collision so athletic sprinting never tunnels through walls
    const moveDx = nextX - this.player.x;
    const moveDz = nextZ - this.player.z;
    const moveDist = Math.hypot(moveDx, moveDz);
    const subSteps = moveDist > 0.16 ? Math.min(4, Math.ceil(moveDist / 0.16)) : 1;
    let curX = this.player.x;
    let curZ = this.player.z;
    for (let s = 1; s <= subSteps; s++) {
      const resolvedXZ = resolveHorizontalCollision(
        curX + moveDx / subSteps,
        curZ + moveDz / subSteps,
        this.player.y,
        actorHeight,
        0.44,
      );
      curX = resolvedXZ.x;
      curZ = resolvedXZ.z;
    }
    this.player.x = curX;
    this.player.z = curZ;

    // Soft body separation: soldiers are solid — no walking through a
    // teammate/enemy and ending up inside his model (weapon included).
    for (const bot of this.bots) {
      if (!bot.alive || Math.abs(bot.y - this.player.y) > 1.4) continue;
      const dx = this.player.x - bot.x;
      const dz = this.player.z - bot.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.001 && d < 0.72) {
        const push = ((0.72 - d) / d) * 0.85;
        const resolved = resolveHorizontalCollision(
          this.player.x + dx * push,
          this.player.z + dz * push,
          this.player.y,
          actorHeight,
          0.44,
        );
        this.player.x = resolved.x;
        this.player.z = resolved.z;
      }
    }
    for (const rp of this.remotePlayers.values()) {
      if (!rp.alive || Math.abs(rp.y - this.player.y) > 1.4) continue;
      const dx = this.player.x - rp.x;
      const dz = this.player.z - rp.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.001 && d < 0.72) {
        const push = ((0.72 - d) / d) * 0.85;
        const resolved = resolveHorizontalCollision(
          this.player.x + dx * push,
          this.player.z + dz * push,
          this.player.y,
          actorHeight,
          0.44,
        );
        this.player.x = resolved.x;
        this.player.z = resolved.z;
      }
    }

    // Corpo travado no slot da cobertura: separação de corpos e
    // knockback não empurram o soldado para lá do canto nem para a rua
    // exposto — sair continua a ser só deliberado (SAIR/salto/sprint
    // para longe). Durante o encosto inicial (coverSnap) não trava.
    if (this.cover && !this.coverSnap) {
      const tCoord = this.cover.nx !== 0 ? this.player.z : this.player.x;
      const tClamped = clampCoverTangentCoord(tCoord, this.cover.tMin, this.cover.tMax);
      if (this.cover.nx !== 0) this.player.z = tClamped;
      else this.player.x = tClamped;
      this.cover.faceX = this.cover.nx !== 0 ? this.cover.faceCoord : this.player.x;
      this.cover.faceZ = this.cover.nz !== 0 ? this.cover.faceCoord : this.player.z;
      const faceDist =
        (this.player.x - this.cover.faceX) * this.cover.nx +
        (this.player.z - this.cover.faceZ) * this.cover.nz;
      const clampedDist = THREE.MathUtils.clamp(faceDist, 0.4, 0.58);
      this.player.x += this.cover.nx * (clampedDist - faceDist);
      this.player.z += this.cover.nz * (clampedDist - faceDist);
      const resolved = resolveHorizontalCollision(
        this.player.x,
        this.player.z,
        this.player.y,
        actorHeight,
        0.44,
      );
      this.player.x = resolved.x;
      this.player.z = resolved.z;
    }

    // Jump anticipation -> takeoff
    if (this.jumpQueued) {
      this.jumpPrepTimer -= dt;
      if (this.jumpPrepTimer <= 0) {
        this.jumpQueued = false;
        if (this.player.grounded && this.player.alive) this.executeJumpTakeoff();
      }
    }

    // Gravity & Floor/Ceiling
    const wasGrounded = this.player.grounded;
    this.player.vy -= 18.5 * dt;
    this.player.y += this.player.vy * dt;

    const { floorY, ceilingY } = resolveFloorAndCeiling(this.player.x, this.player.z, this.player.y);
    if (this.player.y <= floorY) {
      if (!wasGrounded && this.player.vy < -2.2) {
        // Landing impulse for the camera/viewmodel dip spring (animation only)
        this.vmLandDipVel += THREE.MathUtils.clamp((-this.player.vy - 2.2) / 5.5, 0, 1) * 0.62;
      }
      if (!wasGrounded && this.player.vy < -3.5) {
        this.audio.playLand(
          { x: this.player.x, y: this.player.y, z: this.player.z },
          true,
          this.getSurfaceAt(this.player.x, floorY, this.player.z),
        );
        this.spawnParticles({ x: this.player.x, y: floorY + 0.08, z: this.player.z }, 10, 0xcbd5e1, 3.2, 0.45);
      }
      this.player.y = floorY;
      this.player.vy = 0;
      this.player.grounded = true;
    } else {
      this.player.grounded = false;
    }
    if (this.player.y + actorHeight > ceilingY) {
      this.player.y = Math.max(floorY, ceilingY - actorHeight);
      if (this.player.vy > 0) this.player.vy = 0;
    }

    // Footsteps locked to the gait cycle: phase advances with ground
    // speed at gaitPhaseRate (same rate the rig legs use) and a step
    // sounds each time the phase crosses a multiple of π — i.e. exactly
    // when a foot plants, at any speed, instead of a fixed timer.
    const horizSpeed = Math.hypot(this.player.vx, this.player.vz);
    if (this.player.grounded && horizSpeed > 0.7) {
      this.player.walkBobPhase +=
        horizSpeed * dt * gaitPhaseRate(this.player.crouching, this.player.sprinting);
      const stepIndex = Math.floor(this.player.walkBobPhase / Math.PI);
      if (stepIndex !== this.lastFootstepStep) {
        this.lastFootstepStep = stepIndex;
        const surf = this.getSurfaceAt(this.player.x, this.player.y, this.player.z);
        this.audio.playFootstep(
          this.player.sprinting,
          { x: this.player.x, y: this.player.y, z: this.player.z },
          true,
          surf,
          this.player.crouching,
        );
      }
    } else {
      this.lastFootstepStep = Math.floor(this.player.walkBobPhase / Math.PI);
    }

    // Peek da cobertura: só MIRAR espreita. O lado é escolhido uma vez
    // ao começar a mirar/disparar e fica BLOQUEADO enquanto a mira ou o
    // gatilho estiverem ativos; o deslize até ao canto (acima) é
    // despoletado por essa ação e pára no canto — nunca oscila.
    if (this.cover) {
      const peekTarget = this.player.adsActive ? 1 : 0;
      const firingHeld = this.mouseFiring || this.touchFiring;
      const manualAlongNow =
        (rightX * inX + fwdX * -inZ) * this.cover.tx +
        (rightZ * inX + fwdZ * -inZ) * this.cover.tz;
      if (this.player.adsActive || firingHeld) this.ensureCoverPeekLocked(manualAlongNow);
      if (!this.player.adsActive && !firingHeld && this.cover.peek < 0.05 && this.blindFireBlend < 0.08) {
        this.cover.peekLocked = false;
      }
      const blindTarget = !this.player.adsActive && firingHeld ? 1 : 0;
      this.blindFireBlend = THREE.MathUtils.damp(this.blindFireBlend, blindTarget, 14, dt);
      this.cover.peek = THREE.MathUtils.damp(this.cover.peek, peekTarget, 11, dt);
      // Tiro pendente (blind ou peek ADS a meio da parede): ao chegar
      // ao canto dispara se o gatilho continuar premido; largar o
      // gatilho cancela. Sem gastar munição contra a própria cobertura.
      if (this.pendingBlindFireTimer > 0) {
        this.pendingBlindFireTimer -= dt;
        const clear = this.cover.low
          ? true
          : this.player.adsActive
            ? coverPeekShotClear(this.coverEdgeDist())
            : blindFireClear(this.coverEdgeDist());
        if (!firingHeld || this.pendingBlindFireTimer <= 0) {
          this.pendingBlindFireTimer = 0;
        } else if (clear) {
          this.pendingBlindFireTimer = 0;
          this.tryPlayerFire();
        }
      }
      if (this.cover.low) {
        // Baixa: escondido agachado, exposto de pé ao espreitar por cima.
        this.player.crouching = this.cover.peek < 0.5;
      }
      // Sem saída involuntária: knockback/separação são travados no
      // slot (acima); sair é só SAIR, salto ou sprint para longe.
    }

    // GTA-style Lean offset with smooth damping + wall-clipping raycast guard
    const targetLeanOffset = this.cover ? 0 : this.player.lean * 0.54;
    this.player.currentLeanOffset = THREE.MathUtils.damp(this.player.currentLeanOffset, targetLeanOffset, 13, dt);

    const eyeHeight = this.player.crouching ? 1.08 : 1.56;
    // Mesmo lean seguro da origem do tiro (parede lateral trava os dois).
    const leanOffsetSafe = this.currentSafeLeanOffset();

    // Landing/takeoff dip spring (under-damped, settles in ~0.4 s)
    this.vmLandDipVel += (-110 * this.vmLandDip - 13 * this.vmLandDipVel) * dt;
    this.vmLandDip = THREE.MathUtils.clamp(this.vmLandDip + this.vmLandDipVel * dt, -0.03, 0.09);
    this.vmAirBlend = THREE.MathUtils.damp(this.vmAirBlend, this.player.grounded ? 0 : 1, 12, dt);
    this.vmStrafeSway = THREE.MathUtils.damp(this.vmStrafeSway, -inX * 0.022, 10, dt);

    const jumpPrepK = this.jumpQueued ? 1 - this.jumpPrepTimer / 0.08 : 0;
    const bobY =
      -0.055 * jumpPrepK +
      (this.player.grounded
        ? Math.sin(this.player.walkBobPhase * 2) *
          (this.player.sprinting ? 0.036 : this.player.crouching ? 0.01 : 0.016) *
          Math.min(1, horizSpeed / 4.2)
        : 0) -
      this.vmLandDip * 0.5;
    const shake = this.cameraTrauma * this.cameraTrauma * 0.04;
    const camPitch = this.player.pitch + this.player.recoilPitch + this.camPunchPitch + (Math.random() - 0.5) * shake * 0.6;
    const camYaw = this.player.yaw + this.camPunchYaw;
    const leanRoll = -leanOffsetSafe * 0.16 + this.vmStrafeSway * 0.7;

    const wantThird = this.cameraPerspective === 'third' && !(this.player.adsActive && this.player.weaponId === 'awpx');
    this.cameraBlend = THREE.MathUtils.damp(this.cameraBlend, wantThird ? 1 : 0, 10, dt);
    if (Math.abs(this.cameraBlend - (wantThird ? 1 : 0)) < 0.002) this.cameraBlend = wantThird ? 1 : 0;
    const inThirdPerson = this.cameraBlend > 0.5;

    // Muzzle-vs-wall proximity drives both the 3rd-person rig raise and
    // the 1st-person viewmodel raise (fast attack, slower release).
    const clearanceRaw = this.weaponWallClearance(
      this.player.x + rightX * leanOffsetSafe,
      this.player.y,
      this.player.z + rightZ * leanOffsetSafe,
      this.player.yaw,
      this.player.pitch,
      this.player.weaponId,
      this.player.crouching,
    );
    this.vmWallClearance = THREE.MathUtils.damp(
      this.vmWallClearance,
      clearanceRaw,
      clearanceRaw > this.vmWallClearance ? 24 : 9,
      dt,
    );
    const wallClearance = this.vmWallClearance;

    const exposedPos = this.exposedPlayerPos(); // olho (câmara/mira)
    const bodyPos = this.coverBodyPos(); // tronco protegido atrás do canto
    if (this.localPlayerRig) {
      this.localPlayerRig.root.visible = this.cameraBlend > 0.03;
      this.localPlayerRig.root.position.set(bodyPos.x, bodyPos.y, bodyPos.z);
      // Em cobertura (GTA): escondido costas/ombro square à parede;
      // peek/blind roda para a mira com a arma a apontar à frente/lateral.
      let rigYaw = this.player.yaw;
      if (this.cover) {
        const coverYaw = Math.atan2(-this.cover.nx, -this.cover.nz);
        rigYaw = coverRigYaw(coverYaw, this.player.yaw, this.cover.peek, this.blindFireBlend);
      }
      this.localPlayerRig.root.rotation.y = rigYaw;
      animateSoldierRig(
        this.localPlayerRig,
        dt,
        horizSpeed,
        this.player.crouching,
        this.player.lean,
        this.player.pitch + this.player.recoilPitch,
        this.player.isReloading,
        true,
        this.player.weaponId,
        this.player.spawnShieldTimer > 0,
        {
          airborne: !this.player.grounded,
          verticalSpeed: this.player.vy,
          aiming: this.player.adsActive,
          // Em cobertura a clearance bruta (~1 encostado) somava com a
          // pose pronta e punha a arma vertical; capada pela regra.
          weaponClearance: coverWeaponClearance(
            wallClearance,
            Boolean(this.cover),
            this.cover?.peek ?? 0,
            this.blindFireBlend,
          ),
          jumpPrep: jumpPrepK,
          shieldFrac: this.player.shield / SHIELD_MAX,
          inCover: Boolean(this.cover),
          coverPeek: Math.max(this.cover?.peek ?? 0, this.blindFireBlend * 0.85),
          coverSide: this.cover
            ? coverPeekRelativeSign(this.cover.tx, this.cover.tz, this.cover.peekSide, rightX, rightZ)
            : 1,
          strafe: THREE.MathUtils.clamp(inX, -1, 1),
          reloadProgress: this.player.isReloading
            ? THREE.MathUtils.clamp(
                1 - this.player.reloadTimer / Math.max(0.2, this.getEffectiveReloadDuration(this.player.weaponId)),
                0,
                1,
              )
            : undefined,
        },
      );
    }

    {
      // Câmara ao ombro estabilizada: ombro/distância suavizados (encolhe
      // rápido junto a parede, expande devagar), posição com damping e
      // olhar para o ponto de mira — a mira fica centrada e a arma do
      // soldado aponta para onde a mira aponta, sem tapar o centro.
      const portraitCam = this.camera.aspect < 1.05;
      let shoulderTarget =
        (this.player.adsActive ? 0.52 : portraitCam ? 0.62 : 0.78) + leanOffsetSafe * 0.55;
      if (this.cover) {
        // Cobertura: ombro sempre do lado do peek (também a mirar, senão
        // a câmara atravessava o corpo para o outro lado).
        shoulderTarget = 0; // deslocamento lateral em cobertura é pela tangente (coverCamSide)
      }
      if (Math.abs(shoulderTarget) > 0.02) {
        const sSign = Math.sign(shoulderTarget);
        const shoulderWall = raycastEnvironment(
          { x: this.player.x, y: this.player.y + 1.55, z: this.player.z },
          { x: rightX * sSign, y: 0, z: rightZ * sSign },
          Math.abs(shoulderTarget) + 0.22,
          STATIC_COLLIDERS,
        );
        if (shoulderWall) shoulderTarget = sSign * Math.max(0, shoulderWall.distance - 0.22);
      }
      this.thirdShoulderSmooth = THREE.MathUtils.damp(
        this.thirdShoulderSmooth, shoulderTarget,
        Math.abs(shoulderTarget) < Math.abs(this.thirdShoulderSmooth) ? 26 : 8, dt,
      );
      const shoulderOffset = this.thirdShoulderSmooth;
      // Pivô = corpo protegido (não o olho do peek): os raycasts da
      // câmara nascem fora da parede e a formação não gira à volta do
      // olho exposto. O deslocamento de cobertura entra no thirdPos.
      let pivX = bodyPos.x + rightX * shoulderOffset;
      let pivY = bodyPos.y + (this.cover && !this.player.adsActive ? 1.72 : this.player.crouching ? 1.24 : 1.6) + bobY * 0.35;
      let pivZ = bodyPos.z + rightZ * shoulderOffset;
      // O pivô também não entra em paredes (corredor apertado / canto
      // em L): trava o segmento cabeça->pivô antes da geometria, senão
      // todos os raycasts seguintes nasciam dentro da parede.
      {
        const hx = bodyPos.x;
        const hy = bodyPos.y + 1.56;
        const hz = bodyPos.z;
        const dx = pivX - hx;
        const dy = pivY - hy;
        const dz = pivZ - hz;
        const len = Math.hypot(dx, dy, dz);
        if (len > 0.05) {
          const hit = raycastEnvironment(
            { x: hx, y: hy, z: hz },
            { x: dx / len, y: dy / len, z: dz / len },
            len,
            STATIC_COLLIDERS,
          );
          if (hit && hit.distance < len) {
            const allowed = Math.max(0, hit.distance - 0.15) / len;
            pivX = hx + dx * allowed;
            pivY = hy + dy * allowed;
            pivZ = hz + dz * allowed;
          }
        }
      }
      const cp = Math.cos(camPitch);
      const lookDir = {
        x: -Math.sin(camYaw) * cp,
        y: Math.sin(camPitch),
        z: -Math.cos(camYaw) * cp,
      };
      const desiredBack = this.player.adsActive
        ? this.cover ? 2.6 : 2.0
        : this.cover
          ? portraitCam ? 3.1 : 2.85
          : this.player.sprinting
            ? 3.5
            : portraitCam ? 3.55 : 3.05;
      const wallHit = raycastEnvironment(
        { x: pivX, y: pivY, z: pivZ },
        { x: -lookDir.x, y: -lookDir.y, z: -lookDir.z },
        desiredBack + 0.35,
        STATIC_COLLIDERS,
      );
      // Nunca através da parede traseira: em corredor a câmara fica
      // perto e sobe (abaixo), em vez do mínimo forçado antigo que a
      // punha do outro lado da parede.
      const safeBack = cameraBackDistance(desiredBack, wallHit ? wallHit.distance : null);
      this.thirdBackSmooth = THREE.MathUtils.damp(
        this.thirdBackSmooth, safeBack, safeBack < this.thirdBackSmooth ? 30 : 6, dt,
      );
      const back = Math.min(this.thirdBackSmooth, safeBack + 0.02);
      const thirdPos = new THREE.Vector3(
        pivX - lookDir.x * back,
        THREE.MathUtils.clamp(
          pivY - lookDir.y * back * 0.55 + 0.12,
          floorY + 0.45,
          Math.max(floorY + 0.5, ceilingY - 0.3),
        ),
        pivZ - lookDir.z * back,
      );
      if (this.cover) {
        // Formação GTA de cobertura: câmara atrás na NORMAL da parede
        // (fora dela), deslocada para o lado do peek e acima da cabeça
        // escondido — vê o canto e os inimigos com o corpo protegido em
        // primeiro plano. Antes ficava atrás da mira (através da parede
        // quando se mirava para o outro lado) e a formação partia-se.
        // Mirar para fora da parede devolve a câmara normal (peso 0).
        const off = coverCameraOffset(
          this.cover.nx,
          this.cover.nz,
          this.cover.tx,
          this.cover.tz,
          this.cover.peekSide,
          Math.max(this.cover.peek, this.blindFireBlend),
          portraitCam,
          lookDir.x * this.cover.nx + lookDir.z * this.cover.nz,
        );
        const coverCamPos = new THREE.Vector3(
          bodyPos.x + off.x,
          THREE.MathUtils.clamp(
            bodyPos.y + off.y,
            floorY + 0.45,
            Math.max(floorY + 0.5, ceilingY - 0.3),
          ),
          bodyPos.z + off.z,
        );
        thirdPos.lerp(coverCamPos, off.weight);
      }
      // Distância mínima à cabeça só a SUBIR: empurrar na horizontal
      // (antes: +0,9 m na normal da cobertura) furava a parede traseira
      // em corredores. Se o teto não deixar subir, aceita ficar perto.
      {
        const headY = bodyPos.y + 1.56;
        const minCamDist = this.cover ? 1.55 : 1.1;
        const horiz = Math.hypot(thirdPos.x - bodyPos.x, thirdPos.z - bodyPos.z);
        const dist = Math.hypot(horiz, thirdPos.y - headY);
        if (dist < minCamDist && horiz < minCamDist) {
          const needY = headY + Math.sqrt(minCamDist * minCamDist - horiz * horiz);
          thirdPos.y = Math.min(
            Math.max(thirdPos.y, needY),
            Math.max(floorY + 0.5, ceilingY - 0.25),
          );
        }
      }
      if (!this.thirdCamInit || this.thirdCamPos.distanceTo(thirdPos) > 6) {
        this.thirdCamPos.copy(thirdPos);
        this.thirdCamInit = true;
      } else {
        const k = 1 - Math.exp(-(this.player.adsActive ? 22 : 15) * dt);
        this.thirdCamPos.lerp(thirdPos, k);
      }
      // O smoothing pode cortar cantos: trava o segmento pivô->câmara
      // antes de qualquer parede, todos os frames.
      {
        const dx = this.thirdCamPos.x - pivX;
        const dy = this.thirdCamPos.y - pivY;
        const dz = this.thirdCamPos.z - pivZ;
        const len = Math.hypot(dx, dy, dz);
        if (len > 0.05) {
          const hit = raycastEnvironment(
            { x: pivX, y: pivY, z: pivZ },
            { x: dx / len, y: dy / len, z: dz / len },
            len,
            STATIC_COLLIDERS,
          );
          if (hit && hit.distance < len - 0.02) {
            const allowed = Math.max(0.04, hit.distance - 0.22) / len;
            this.thirdCamPos.set(pivX + dx * allowed, pivY + dy * allowed, pivZ + dz * allowed);
          }
        }
      }
      // Em cobertura e escondido (sem espreitar), a câmara de 1.ª
      // pessoa recua da parede e sobe um pouco — como a câmara GTA —
      // para veres o campo e os inimigos em vez de só tijolo branco.
      // Ao espreitar (peek→1) volta ao olho exposto no canto.
      const coverPull = this.cover ? 1 - this.cover.peek : 0;
      // Anti-clipping 1.ª pessoa: se há parede logo à frente do olho,
      // a câmara recua para nunca ficar dentro da parede a ver só tijolo.
      const eyeFwdHit = raycastEnvironment(
        { x: exposedPos.x, y: exposedPos.y + eyeHeight, z: exposedPos.z },
        lookDir, 0.95, STATIC_COLLIDERS,
      );
      const eyePull = eyeFwdHit ? Math.max(0, 0.95 - eyeFwdHit.distance) : 0;
      const firstPos = new THREE.Vector3(
        exposedPos.x + rightX * leanOffsetSafe - lookDir.x * eyePull + (this.cover ? this.cover.nx * 0.85 * coverPull : 0),
        exposedPos.y + eyeHeight + bobY + (this.cover && !this.cover.low ? 0.34 * coverPull : 0),
        exposedPos.z + rightZ * leanOffsetSafe - lookDir.z * eyePull + (this.cover ? this.cover.nz * 0.85 * coverPull : 0),
      );
      const blend = this.cameraBlend * this.cameraBlend * (3 - 2 * this.cameraBlend);
      this.camera.position.lerpVectors(firstPos, this.thirdCamPos, blend);
      // Transição 1.ª<->3.ª também não corta paredes: trava o segmento
      // olho->câmara antes da geometria (só com blend 3.ª ativo).
      if (blend > 0.03) {
        const ex = exposedPos.x;
        const ey = exposedPos.y + eyeHeight;
        const ez = exposedPos.z;
        const dx = this.camera.position.x - ex;
        const dy = this.camera.position.y - ey;
        const dz = this.camera.position.z - ez;
        const len = Math.hypot(dx, dy, dz);
        if (len > 0.1) {
          const hit = raycastEnvironment(
            { x: ex, y: ey, z: ez },
            { x: dx / len, y: dy / len, z: dz / len },
            len,
            STATIC_COLLIDERS,
          );
          if (hit && hit.distance < len - 0.02) {
            const allowed = Math.max(0.04, hit.distance - 0.18) / len;
            this.camera.position.set(ex + dx * allowed, ey + dy * allowed, ez + dz * allowed);
          }
        }
      }
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake;
      // Orientação: 1.ª pessoa por Euler; 3.ª a olhar para o ponto de mira
      // a partir do olho exposto (crosshair = direção real do tiro).
      const firstQuat = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(camPitch, camYaw, leanRoll + this.camPunchRoll, 'YXZ'),
      );
      const aimDist = 14;
      const aimPoint = new THREE.Vector3(
        exposedPos.x + rightX * leanOffsetSafe + lookDir.x * aimDist,
        exposedPos.y + eyeHeight + lookDir.y * aimDist,
        exposedPos.z + rightZ * leanOffsetSafe + lookDir.z * aimDist,
      );
      const m = new THREE.Matrix4().lookAt(this.thirdCamPos, aimPoint, new THREE.Vector3(0, 1, 0));
      const thirdQuat = new THREE.Quaternion().setFromRotationMatrix(m);
      const rollQuat = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 0, 1), leanRoll * 0.5 + this.camPunchRoll,
      );
      thirdQuat.multiply(rollQuat);
      this.camera.quaternion.slerpQuaternions(firstQuat, thirdQuat, blend);
    }

    // FOV smoothing
    const spec = WEAPONS[this.player.weaponId];
    const isPortrait = this.camera.aspect < 1.05;
    const baseFov = isPortrait ? Math.min(80, 72 + (1.05 - this.camera.aspect) * 18) : 72;
    const sprintFov = Math.min(88, baseFov + 5); // matches the slower sprint
    const targetFov =
      (this.player.adsActive ? adsFovWithZoom(spec.adsFov, this.adsZoom) : this.player.sprinting ? sprintFov : baseFov) +
      this.fovKick;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 15, dt);
    this.camera.updateProjectionMatrix();

    // First-person viewmodel animation (hidden during 3rd-person or optical ADS)
    // ADS mostra a arma centrada (exceto luneta AWP, que usa overlay).
    this.viewmodelRoot.visible = !this.cover && this.cameraBlend < 0.35 && !(this.player.adsActive && this.player.weaponId === 'awpx');
    // Gloves seated on each weapon's real grips (pistol grip / foregrip /
    // pump / handguard), forearms trailing down-out of frame. Positions
    // are in viewmodel space, matching buildWeaponMesh geometry.
    const gripPose: Record<WeaponId, { r: [number, number, number]; l: [number, number, number] }> = {
      vk7: { r: [0.025, -0.095, 0.115], l: [-0.035, -0.075, -0.24] },
      m870: { r: [0.025, -0.085, 0.14], l: [-0.03, -0.08, -0.31] },
      awpx: { r: [0.025, -0.095, 0.115], l: [-0.035, -0.075, -0.3] },
      mpx9: { r: [0.025, -0.095, 0.115], l: [-0.03, -0.1, -0.2] },
      scarh: { r: [0.025, -0.095, 0.115], l: [-0.035, -0.075, -0.28] },
      bazuca: { r: [0.02, -0.035, 0.04], l: [-0.025, -0.05, -0.46] },
      faca: { r: [0.02, -0.03, 0.02], l: [-0.16, -0.18, -0.12] },
    };
    const gp = gripPose[this.player.weaponId];
    // Mão esquerda na recarga: sai do guarda-mão, vai buscar o carregador
    // em baixo, encaixa no poço e puxa a culatra antes de voltar — em
    // vez de ficar colada à arma enquanto ela se mexe sozinha.
    let leftHandOffX = 0;
    let leftHandOffY = 0;
    let leftHandOffZ = 0;
    if (this.player.isReloading) {
      const reloadDur = Math.max(0.2, this.getEffectiveReloadDuration(this.player.weaponId));
      const rp = THREE.MathUtils.clamp(1 - this.player.reloadTimer / reloadDur, 0, 1);
      const bump = (center: number, width: number) =>
        Math.max(0, 1 - Math.abs(rp - center) / width);
      const toBelt = bump(0.22, 0.22); // desce ao cinto
      const toMagwell = bump(0.52, 0.2); // sobe com o carregador
      const rack = bump(0.82, 0.14); // puxa a culatra
      leftHandOffY = -0.17 * toBelt - 0.09 * toMagwell - 0.02 * rack;
      leftHandOffZ = 0.13 * toBelt + 0.05 * toMagwell + 0.09 * rack;
      leftHandOffX = 0.035 * toBelt + 0.015 * toMagwell;
    } else if (this.grenadeCharging) {
      // Mão esquerda vai à granada segurada ao lado.
      leftHandOffX = -0.1;
      leftHandOffY = -0.08;
      leftHandOffZ = 0.06;
    }
    const handLambda = 18;
    this.vmRightHand.position.set(gp.r[0], gp.r[1], gp.r[2]);
    this.vmRightForearm.position.set(gp.r[0], gp.r[1], gp.r[2]);
    this.vmLeftHand.position.x = THREE.MathUtils.damp(this.vmLeftHand.position.x, gp.l[0] + leftHandOffX, handLambda, dt);
    this.vmLeftHand.position.y = THREE.MathUtils.damp(this.vmLeftHand.position.y, gp.l[1] + leftHandOffY, handLambda, dt);
    this.vmLeftHand.position.z = THREE.MathUtils.damp(this.vmLeftHand.position.z, gp.l[2] + leftHandOffZ, handLambda, dt);
    this.vmLeftForearm.position.copy(this.vmLeftHand.position);
    // Layout proporcional (regra pura): escala ~0,85, arma perto,
    // centro livre na anca, ADS centrado com a mira no centro.
    const vmLayout = viewmodelLayout({
      portrait: isPortrait,
      ads: this.player.adsActive,
      sprinting: this.player.sprinting,
      grenadeCharging: this.grenadeCharging,
      clearance: wallClearance,
      adsFovRatio:
        Math.tan(THREE.MathUtils.degToRad(targetFov) / 2) /
        Math.tan(THREE.MathUtils.degToRad(baseFov) / 2),
    });
    const targetVmX = vmLayout.x;
    const targetVmY = vmLayout.y - 0.03 * jumpPrepK;
    const targetVmZ = vmLayout.z;
    // Figure-8 weapon bob scaled by gait: sprint > walk > crouch, none in air
    const bobScale =
      Math.min(1, horizSpeed / 4.2) * (1 - this.vmAirBlend) * (1 - wallClearance * 0.7) * (this.player.adsActive ? 0.25 : 1);
    const bobAmpX = this.player.sprinting ? 0.026 : this.player.crouching ? 0.007 : 0.014;
    const bobAmpY = this.player.sprinting ? 0.03 : this.player.crouching ? 0.008 : 0.015;
    const sprintBobX = Math.cos(this.player.walkBobPhase) * bobAmpX * bobScale;
    const sprintBobY = Math.abs(Math.sin(this.player.walkBobPhase)) * bobAmpY * bobScale;
    // Idle breathing sway when standing still
    const idleSway =
      horizSpeed < 0.4 && this.player.grounded
        ? Math.sin(performance.now() * 0.0017) * 0.004
        : 0;
    // Respiração ao mirar parado: micro-movimento vivo sem sair da mira.
    const adsBreath =
      this.player.adsActive && horizSpeed < 0.6 && this.player.grounded
        ? Math.sin(performance.now() * 0.0013) * 0.0022
        : 0;

    // Weapon swap: smooth lower-then-raise over the full draw timer
    const drawDip =
      this.weaponDrawTimer > 0
        ? Math.sin(Math.PI * (1 - this.weaponDrawTimer / 0.34)) * 0.1
        : 0;
    // In the air the gun drops a touch and tilts with vertical velocity
    const airDropY = this.vmAirBlend * 0.035;
    const airTiltX = THREE.MathUtils.clamp(this.player.vy * 0.011, -0.09, 0.09) * this.vmAirBlend;
    this.viewmodelRoot.position.x = THREE.MathUtils.damp(
      this.viewmodelRoot.position.x,
      targetVmX + sprintBobX + this.lookSwayX + this.vmStrafeSway,
      16,
      dt,
    );
    this.viewmodelRoot.position.y = THREE.MathUtils.damp(
      this.viewmodelRoot.position.y,
      targetVmY - sprintBobY - drawDip - this.lookSwayY - this.vmLandDip - airDropY + idleSway + adsBreath,
      16,
      dt,
    );
    this.viewmodelRoot.position.z = THREE.MathUtils.damp(this.viewmodelRoot.position.z, targetVmZ + this.player.recoilPitch * 0.55 + this.vmPunchZ, 22, dt);
    // Contra-escala suave em ADS (na regra de layout): o FOV estreita
    // mas a arma/mãos mantêm proporção e o centro fica livre.
    const vmScaleNow = THREE.MathUtils.damp(this.viewmodelRoot.scale.x, vmLayout.scale, 14, dt);
    this.viewmodelRoot.scale.setScalar(vmScaleNow);

    const sprintYaw =
      this.player.weaponId === 'bazuca' ? 0.18 : this.player.weaponId === 'awpx' ? 0.34 : 0.55;
    let vmRotY = (this.player.sprinting ? sprintYaw * (1 - wallClearance) : 0.04) + this.vmPunchYaw;
    let vmRotX =
      this.player.recoilPitch * 1.45 +
      this.vmPunchPitch -
      drawDip * 2.0 -
      airTiltX +
      0.42 * wallClearance -
      0.12 * jumpPrepK;
    let vmRotZ =
      this.vmPunchRoll +
      Math.sin(this.player.walkBobPhase) * (this.player.sprinting ? 0.045 : 0.02) * bobScale -
      this.vmStrafeSway * 1.6 -
      this.player.lean * 0.05;
    if (this.player.weaponId === 'faca' && this.knifeSwingTimer > 0) {
      const k = 1 - this.knifeSwingTimer / (this.knifeHeavySwing ? 0.5 : 0.34);
      const arc = Math.sin(Math.min(1, k) * Math.PI);
      vmRotY += (this.knifeHeavySwing ? -1.15 : -0.85) * arc + 0.35 * k;
      vmRotX += (this.knifeHeavySwing ? -0.55 : -0.3) * arc;
      vmRotZ += 0.7 * arc;
    } else if (this.player.weaponId === 'faca') {
      vmRotY += 0.28; vmRotZ += 0.18; // lâmina pronta, diagonal
    }
    if (this.player.isReloading) {
      // Progress-driven reload: cant in, mag dip mid-cycle, rack at the end
      const reloadDur = Math.max(0.2, this.getEffectiveReloadDuration(this.player.weaponId));
      const rp = THREE.MathUtils.clamp(1 - this.player.reloadTimer / reloadDur, 0, 1);
      const cant = Math.sin(Math.PI * Math.min(1, rp * 1.12));
      vmRotX = -0.12 - 0.34 * cant + (rp > 0.82 ? Math.sin(((rp - 0.82) / 0.18) * Math.PI) * 0.16 : 0);
      vmRotY = 0.04 + 0.24 * cant;
      vmRotZ += 0.42 * cant;
    } else if (this.grenadeCharging) {
      vmRotX = -0.28;
    }
    this.viewmodelRoot.rotation.x = THREE.MathUtils.damp(this.viewmodelRoot.rotation.x, vmRotX, 20, dt);
    this.viewmodelRoot.rotation.y = THREE.MathUtils.damp(this.viewmodelRoot.rotation.y, vmRotY - this.lookSwayX * 1.4, 15, dt);
    this.viewmodelRoot.rotation.z = THREE.MathUtils.damp(this.viewmodelRoot.rotation.z, vmRotZ, 20, dt);

    // Held grenade animation when charging or throwing
    if (this.grenadeThrowSwingTimer > 0) {
      this.grenadeThrowSwingTimer = Math.max(0, this.grenadeThrowSwingTimer - dt);
    }
    if (this.grenadeCharging && !this.player.adsActive && !inThirdPerson) {
      this.heldGrenadeRoot.visible = true;
      const pullBack = this.grenadeCharge * 0.08;
      // Granada na mão esquerda real (posição do viewmodel + mão), não
      // num ponto fixo desligado do braço.
      const vmS = this.viewmodelRoot.scale.x;
      this.heldGrenadeRoot.position.set(
        this.viewmodelRoot.position.x + vmS * (this.vmLeftHand.position.x - 0.01),
        this.viewmodelRoot.position.y + vmS * (this.vmLeftHand.position.y + 0.03) - pullBack * 0.4,
        this.viewmodelRoot.position.z + vmS * (this.vmLeftHand.position.z - 0.03) + pullBack,
      );
      this.heldGrenadeRoot.rotation.set(0.25 + pullBack * 2, 0.35, -0.2);
    } else if (this.grenadeThrowSwingTimer > 0 && !this.player.adsActive && !inThirdPerson) {
      this.heldGrenadeRoot.visible = true;
      const swing = 1 - this.grenadeThrowSwingTimer / 0.28;
      this.heldGrenadeRoot.position.set(isPortrait ? -0.12 : -0.18, -0.20 + swing * 0.08, -0.48 - swing * 0.35);
      this.heldGrenadeRoot.rotation.set(-swing * 1.3, 0.2, 0);
    } else {
      this.heldGrenadeRoot.visible = false;
    }

    // Grenade charge & trajectory preview arc
    if (this.grenadeCharging) {
      this.grenadeCharge = Math.min(1, this.grenadeCharge + dt * 0.9);
      this.updateGrenadeArcPreview();
    }
  }

  private updateGrenadeArcPreview(): void {
    const power = 8.0 + this.grenadeCharge * 24.0;
    const dir = this.getPlayerAimDirection();
    const eyeY = this.player.y + (this.player.crouching ? 1.08 : 1.56);
    let px = this.player.x + dir.x * 0.6;
    let py = eyeY;
    let pz = this.player.z + dir.z * 0.6;
    let vx = dir.x * power;
    let vy = dir.y * power + 4.4;
    let vz = dir.z * power;

    const stepDt = 0.055;
    let landed = false;
    let hitX = px;
    let hitY = Math.max(0.06, py);
    let hitZ = pz;

    for (let i = 0; i < 22; i++) {
      this.grenadeArcPositions[i * 3] = px;
      this.grenadeArcPositions[i * 3 + 1] = Math.max(0.05, py);
      this.grenadeArcPositions[i * 3 + 2] = pz;
      if (landed) continue;

      vy -= 18.0 * stepDt;
      const nx = px + vx * stepDt;
      const ny = py + vy * stepDt;
      const nz = pz + vz * stepDt;

      const res = resolveHorizontalCollision(nx, nz, Math.max(0, py), 0.25, 0.16);
      if (Math.abs(res.x - nx) > 0.01) vx *= -0.5;
      if (Math.abs(res.z - nz) > 0.01) vz *= -0.5;
      px = res.x;
      pz = res.z;

      const { floorY, ceilingY } = resolveFloorAndCeiling(px, pz, Math.max(-2.9, py));
      if (ny <= floorY + 0.12) {
        py = floorY + 0.08;
        hitX = px;
        hitY = py;
        hitZ = pz;
        landed = true;
      } else if (ny >= ceilingY - 0.12) {
        py = ceilingY - 0.12;
        vy = -Math.abs(vy) * 0.45;
      } else {
        py = ny;
        hitX = px;
        hitY = Math.max(0.06, floorY + 0.08);
        hitZ = pz;
      }
    }
    (this.grenadeArcLine.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    this.grenadeArcLine.visible = true;

    this.grenadeLandingRing.position.set(hitX, hitY, hitZ);
    const pulse = 0.92 + Math.sin(performance.now() * 0.012) * 0.14;
    this.grenadeLandingRing.scale.setScalar(pulse);
    this.grenadeLandingRing.visible = true;
  }

  private stepBots(dt: number): void {
    // Non-host clients in online rooms only animate bots from host snapshots
    if (this.onlineConfig && !this.onlineConfig.isHost) {
      for (const bot of this.bots) {
        const rig = this.botRigs.get(bot.id);
        if (rig) {
          rig.root.position.set(bot.x, bot.y, bot.z);
          rig.root.rotation.y = bot.yaw;
          animateSoldierRig(
            rig,
            dt,
            bot.alive ? 2.5 : 0,
            bot.crouching,
            bot.lean,
            bot.pitch,
            bot.isReloading,
            bot.alive,
            bot.weaponId,
            false,
            {
              airborne: bot.y > resolveFloorAndCeiling(bot.x, bot.z, bot.y).floorY + 0.08,
              weaponClearance: coverWeaponClearance(
                bot.alive
                  ? this.weaponWallClearance(bot.x, bot.y, bot.z, bot.yaw, bot.pitch, bot.weaponId, bot.crouching)
                  : 0,
                Boolean(bot.inCover),
                bot.inCover && bot.lean !== 0 ? 0.85 : 0,
                0,
              ),
              shieldFrac: (bot.shield ?? 0) / SHIELD_MAX,
              inCover: Boolean(bot.inCover),
            },
          );
        }
      }
      return;
    }

    const recentlyFired = (id: string) =>
      this.matchElapsedSec - (this.actorLastShotTime.get(id) ?? -100) < 0.4;
    const exposedForBots = this.coverBodyPos(); // bots miram o corpo protegido
    const targets: BotPerceptionTarget[] = [
      {
        id: 'player',
        x: exposedForBots.x,
        y: exposedForBots.y,
        z: exposedForBots.z,
        alive: this.player.alive,
        crouching: this.player.crouching,
        team: this.player.team,
        speed: Math.hypot(this.player.vx, this.player.vz),
        sprinting: this.player.sprinting,
        firing: recentlyFired('player'),
      },
      ...Array.from(this.remotePlayers.values()).map((rp) => ({
        id: rp.id,
        x: rp.x,
        y: rp.y,
        z: rp.z,
        alive: rp.alive,
        crouching: rp.crouching,
        team: rp.team,
        sprinting: rp.sprinting,
        firing: recentlyFired(rp.id),
      })),
      ...this.bots.map((b) => ({
        id: b.id,
        x: b.x,
        y: b.y,
        z: b.z,
        alive: b.alive,
        crouching: b.crouching,
        team: b.team,
        speed: Math.hypot(b.vx, b.vz),
        sprinting: b.sprinting,
        firing: recentlyFired(b.id),
      })),
    ];

    const tuning = getDifficultyTuning(this.difficulty);
    const activeSmokeZones: SmokeCloudZone[] = this.smokeClouds
      .filter((s) => s.active)
      .map((s) => ({ x: s.x, y: s.y, z: s.z, radius: s.radius }));
    const readyMedStations = HEALTH_STATIONS.filter((hs) => (this.healthStationTimers.get(hs.id) ?? 0) <= 0);

    for (const bot of this.bots) {
      const rig = this.botRigs.get(bot.id);
      if (!bot.alive && this.isSurvival) {
        // Sem respawn automático: quem entra é o controlador de ondas.
        // Reserva nunca destacada fica invisível; caídos ficam no chão.
        const deployed = this.survivalDeployedIds.has(bot.id);
        if (rig) {
          rig.root.visible = deployed;
          if (deployed) {
            rig.root.position.set(bot.x, bot.y, bot.z);
            animateSoldierRig(rig, dt, 0, false, 0, 0, false, false, bot.weaponId);
          }
        }
        continue;
      }
      if (!bot.alive) {
        bot.respawnTimer -= dt;
        if (bot.respawnTimer <= 0) {
          const spawns = bot.team === 'blue' ? BLUE_SPAWNS : RED_SPAWNS;
          const sp = spawns[Math.floor(Math.random() * spawns.length)];
          bot.x = sp.x;
          bot.y = sp.y;
          bot.z = sp.z;
          bot.hp = 100;
          bot.armor = 50;
          bot.shield = 0;
          bot.inCover = false;
          bot.alive = true;
          bot.ammoInMag = WEAPONS[bot.weaponId].magSize;
          bot.isReloading = false;
          resetBotAIState(bot, this.matchElapsedSec);
          bot.burstShotsLeft = tuning.burstSize;
          bot.burstPauseTimer = 0;
          bot.vx = 0;
          bot.vy = 0;
          bot.vz = 0;
          this.botKnockback.delete(bot.id);
        }
        if (rig) {
          rig.root.position.set(bot.x, bot.y, bot.z);
          animateSoldierRig(rig, dt, 0, false, 0, 0, false, false, bot.weaponId);
        }
        continue;
      }

      // Reload tick
      if (bot.isReloading) {
        bot.reloadTimer -= dt;
        if (bot.reloadTimer <= 0) {
          bot.isReloading = false;
          bot.ammoInMag = WEAPONS[bot.weaponId].magSize;
        }
      }

      const ai = stepBotAI(
        bot,
        dt,
        this.matchElapsedSec,
        targets,
        this.difficulty,
        activeSmokeZones,
        readyMedStations,
        {
          teammates: this.bots
            .filter((other) => other.team === bot.team && other.id !== bot.id)
            .map((other) => ({
              id: other.id,
              x: other.x,
              y: other.y,
              z: other.z,
              alive: other.alive,
              role: other.role,
              goalWaypointId: other.goalWaypointId,
            })),
        },
      );
      // Rádio offline: o texto já vem da ação real do bot (botAI). Um
      // contacto/sob-fogo pode chamar UM colega para apoio real — a resposta
      // é gerada a partir do objetivo que esse colega acabou de assumir,
      // nunca frases genéricas de manobras que ninguém executa.
      if (ai.radioText && !this.onlineConfig) {
        this.pushRadio(bot.name, bot.team, ai.radioText);
        const kind = ai.radioAction?.kind;
        const wantsSupport = kind === 'contact' || kind === 'under_fire' || kind === 'investigate';
        if (
          wantsSupport &&
          this.matchElapsedSec - this.lastTeamSupportTime[bot.team] > 9 &&
          Math.random() < 0.8
        ) {
          const focus: Vec3 = bot.lastKnownEnemyPos
            ? { ...bot.lastKnownEnemyPos }
            : { x: bot.x, y: bot.y, z: bot.z };
          const candidates = this.bots
            .filter((other) => other.team === bot.team && other.id !== bot.id && other.alive)
            .sort(
              (a, b) =>
                Math.hypot(a.x - focus.x, a.z - focus.z) - Math.hypot(b.x - focus.x, b.z - focus.z),
            );
          for (const responder of candidates) {
            const assigned = assignSupportAction(
              responder,
              focus,
              this.matchElapsedSec,
              kind === 'investigate' ? 'investigate' : 'support',
            );
            if (assigned) {
              this.lastTeamSupportTime[bot.team] = this.matchElapsedSec;
              this.pendingRadioReplies.push({
                dueTime: this.matchElapsedSec + 0.85 + Math.random() * 0.45,
                sender: responder.name,
                team: responder.team,
                text: `Recebido. ${assigned.text}`,
              });
              break;
            }
          }
        }
      }

      // Recarga proativa decidida pela IA (fora de contacto, carregador baixo)
      if (ai.wantsReload && !bot.isReloading && bot.ammoInMag < WEAPONS[bot.weaponId].magSize) {
        bot.isReloading = true;
        bot.reloadTimer = WEAPONS[bot.weaponId].reloadDuration;
        if (!this.onlineConfig && bot.radioCooldown <= 0 && Math.random() < 0.4) {
          bot.radioCooldown = 7;
          bot.lastRadioTime = this.matchElapsedSec;
          this.pushRadio(bot.name, bot.team, 'A recarregar, a manter a posição.');
        }
      }

      // Movement & sub-stepped physics
      const prevBotX = bot.x;
      const prevBotZ = bot.z;
      const prevBotFloor = resolveFloorAndCeiling(bot.x, bot.z, bot.y).floorY;
      const wasBotGrounded = bot.y <= prevBotFloor + 0.06;

      const speed = BOT_BASE_SPEED * ai.speedMultiplier;
      bot.vx = ai.moveDir.x * speed;
      bot.vz = ai.moveDir.z * speed;
      // Explosion/bullet knockback rides on top of AI movement
      const kb = this.botKnockback.get(bot.id);
      let kbX = 0;
      let kbZ = 0;
      if (kb) {
        const decay = Math.exp(-7.5 * dt);
        kb.x *= decay;
        kb.z *= decay;
        if (Math.abs(kb.x) < 0.02 && Math.abs(kb.z) < 0.02) this.botKnockback.delete(bot.id);
        else {
          kbX = kb.x;
          kbZ = kb.z;
        }
      }
      const totalVx = bot.vx + kbX;
      const totalVz = bot.vz + kbZ;

      const botMoveDist = Math.hypot(totalVx * dt, totalVz * dt);
      const botSubSteps = botMoveDist > 0.16 ? Math.min(4, Math.ceil(botMoveDist / 0.16)) : 1;
      let bx = bot.x;
      let bz = bot.z;
      for (let s = 1; s <= botSubSteps; s++) {
        const resolved = resolveHorizontalCollision(
          bx + (totalVx * dt) / botSubSteps,
          bz + (totalVz * dt) / botSubSteps,
          bot.y,
          1.75,
          0.44,
        );
        bx = resolved.x;
        bz = resolved.z;
      }
      bot.x = bx;
      bot.z = bz;
      // Solid bodies: bots don't stack inside each other or the player
      for (const other of this.bots) {
        if (other === bot || !other.alive || Math.abs(other.y - bot.y) > 1.4) continue;
        const dx = bot.x - other.x;
        const dz = bot.z - other.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 0.7) {
          const resolved = resolveHorizontalCollision(
            bot.x + (dx / d) * (0.7 - d) * 0.5,
            bot.z + (dz / d) * (0.7 - d) * 0.5,
            bot.y,
            1.75,
            0.44,
          );
          bot.x = resolved.x;
          bot.z = resolved.z;
        }
      }

      if (ai.wantsJump && wasBotGrounded && bot.vy <= 0.1 && !bot.crouching) {
        bot.vy = 7.5;
      }
      const prevBotVy = bot.vy;
      bot.vy -= 18.5 * dt;
      bot.y += bot.vy * dt;
      const { floorY } = resolveFloorAndCeiling(bot.x, bot.z, bot.y);
      if (bot.y <= floorY) {
        if (!wasBotGrounded && prevBotVy < -3.5) {
          this.audio.playLand(
            { x: bot.x, y: bot.y, z: bot.z },
            false,
            this.getSurfaceAt(bot.x, floorY, bot.z),
          );
        }
        bot.y = floorY;
        bot.vy = 0;
      }

      // Track stuck state for automatic obstacle detouring
      const actualMoved = Math.hypot(bot.x - prevBotX, bot.z - prevBotZ);
      const horizSpeed = Math.hypot(bot.vx, bot.vz);
      if (horizSpeed > 0.8 && actualMoved < horizSpeed * dt * 0.28) {
        bot.stuckTimer = (bot.stuckTimer ?? 0) + dt;
      } else {
        bot.stuckTimer = Math.max(0, (bot.stuckTimer ?? 0) - dt * 2.5);
      }

      const playerEarPos: Vec3 = {
        x: this.player.x,
        y: this.player.y + (this.player.crouching ? 1.08 : 1.56),
        z: this.player.z,
      };

      // Dynamic surface footsteps for bots (sprint / walk / crouch)
      if (bot.y <= floorY + 0.06 && horizSpeed > 0.8) {
        bot.footstepTimer -= dt;
        if (bot.footstepTimer <= 0) {
          // One step per π of gait phase at the bot's actual speed
          bot.footstepTimer =
            Math.PI / Math.max(0.6, horizSpeed * gaitPhaseRate(bot.crouching, bot.sprinting));
          const surf = this.getSurfaceAt(bot.x, bot.y, bot.z);
          const footOccluded = !hasLineOfSight(playerEarPos, { x: bot.x, y: bot.y + 0.25, z: bot.z }, STATIC_COLLIDERS, []);
          this.audio.playFootstep(
            bot.sprinting,
            { x: bot.x, y: bot.y, z: bot.z },
            false,
            surf,
            bot.crouching,
            footOccluded,
          );
        }
      }

      // Faca do bot: alvo colado (<2 m) = golpe corpo a corpo em vez
      // de tiro; costas do alvo = dano letal, como o jogador.
      {
        const restore = this.botKnifeRestore.get(bot.id);
        if (restore && this.matchElapsedSec >= restore.until) {
          bot.weaponId = restore.prev;
          this.botKnifeRestore.delete(bot.id);
        }
        if (ai.wantsFire && bot.fireCooldown <= 0 && !bot.isReloading) {
          type BCand = { id: string; x: number; y: number; z: number; yaw: number; remote: boolean; dist: number };
          let bBest: BCand | null = null;
          const bConsider = (c: BCand) => {
            if (c.dist <= 2.0 && Math.abs(c.y - bot.y) <= 1.6 && (!bBest || c.dist < bBest.dist)) bBest = c;
          };
          if (this.player.alive && this.player.team !== bot.team) {
            bConsider({ id: 'player', x: this.player.x, y: this.player.y, z: this.player.z, yaw: this.player.yaw, remote: false, dist: Math.hypot(this.player.x - bot.x, this.player.z - bot.z) });
          }
          for (const other of this.bots) {
            if (other === bot || !other.alive || other.team === bot.team) continue;
            bConsider({ id: other.id, x: other.x, y: other.y, z: other.z, yaw: other.yaw, remote: false, dist: Math.hypot(other.x - bot.x, other.z - bot.z) });
          }
          if (this.onlineConfig?.isHost) {
            for (const rp of this.remotePlayers.values()) {
              if (!rp.alive || rp.team === bot.team) continue;
              bConsider({ id: rp.id, x: rp.x, y: rp.y, z: rp.z, yaw: rp.yaw, remote: true, dist: Math.hypot(rp.x - bot.x, rp.z - bot.z) });
            }
          }
          if (bBest) {
            const target: BCand = bBest;
            const { damage, backstab } = knifeDamage(false, target.yaw, bot.x, bot.z, target.x, target.z);
            bot.fireCooldown = 0.62;
            if (bot.weaponId !== 'faca') {
              this.botKnifeRestore.set(bot.id, { until: this.matchElapsedSec + 0.55, prev: bot.weaponId });
              bot.weaponId = 'faca';
            } else {
              const r = this.botKnifeRestore.get(bot.id);
              if (r) r.until = this.matchElapsedSec + 0.55;
            }
            if (rig) rig.fireRecoilTimer = 0.32;
            this.audio.playKnifeSwing(backstab, true, backstab);
            const origin: Vec3 = { x: bot.x, y: bot.y + 1.35, z: bot.z };
            this.spawnHitParticles({ x: target.x, y: target.y + 1.25, z: target.z }, ai.aimDir, backstab);
            if (target.remote && this.onlineConfig?.isHost) {
              this.onlineConfig.transport.sendHit({
                targetId: target.id, damage, headshot: false, weaponLabel: 'FACA', origin,
                overrideAttackerId: bot.id, overrideAttackerName: bot.name, overrideAttackerTeam: bot.team,
              });
            } else {
              this.applyDamage(target.id, bot.id, bot.team, damage, 'FACA', false, origin);
            }
          }
        }
      }

      // Firing (com a faca na mão o bot não dispara a arma)
      if (ai.wantsFire && !bot.isReloading && bot.weaponId !== 'faca') {
        const spec = WEAPONS[bot.weaponId];
        if (bot.ammoInMag <= 0) {
          bot.isReloading = true;
          bot.reloadTimer = spec.reloadDuration;
        } else {
          bot.ammoInMag--;
          bot.shotsFired = (bot.shotsFired ?? 0) + spec.pellets;
          bot.fireCooldown = spec.fireInterval * tuning.fireRateScale;
          if (rig) rig.fireRecoilTimer = 0.14;
          const eyePos: Vec3 = { x: bot.x, y: bot.y + (bot.crouching ? 1.1 : 1.52), z: bot.z };
          const shotOccluded = !hasLineOfSight(playerEarPos, eyePos, STATIC_COLLIDERS, []);
          this.audio.playGunshot(bot.weaponId, eyePos, false, false, shotOccluded);
          // Boca da arma do bot: clarão, fumo, cápsula e traçador nascem aqui.
          const botRightLen = Math.max(1e-6, Math.hypot(ai.aimDir.z, ai.aimDir.x));
          const botMuzzle: Vec3 = muzzlePoint(
            eyePos,
            -ai.aimDir.z / botRightLen,
            ai.aimDir.x / botRightLen,
            ai.aimDir,
            0.18,
            0.14,
            0.72,
          );
          {
            this.spawnWorldMuzzleFlash(botMuzzle, ai.aimDir, bot.weaponId === 'm870' || bot.weaponId === 'awpx' ? 1.35 : 1);
            const distToPlayer = Math.hypot(bot.x - this.player.x, bot.z - this.player.z);
            if (distToPlayer < 34) {
              this.spawnMuzzleSmoke(botMuzzle, ai.aimDir);
              const rX = -ai.aimDir.z;
              const rZ = ai.aimDir.x;
              this.spawnDirectionalParticles(
                botMuzzle,
                { x: rX * 0.92, y: 0.39, z: rZ * 0.92 },
                1,
                0xfbbf24,
                2.2,
                0.9,
                0.22,
                12.0,
                0.5,
                0.48,
              );
            }
          }
          this.actorLastShotTime.set(bot.id, this.matchElapsedSec);
          this.notifyBotsHeardShot(eyePos, bot.team, bot.weaponId === 'awpx' ? 1.25 : 1);
          for (let p = 0; p < spec.pellets; p++) {
            const spread = spec.pellets > 1 ? 0.065 : 0.018;
            const d: Vec3 = {
              x: ai.aimDir.x + (Math.random() - 0.5) * spread,
              y: ai.aimDir.y + (Math.random() - 0.5) * spread,
              z: ai.aimDir.z + (Math.random() - 0.5) * spread,
            };
            const l = Math.hypot(d.x, d.y, d.z);
            d.x /= l;
            d.y /= l;
            d.z /= l;
            this.resolveShotRay(bot.id, bot.team, bot.weaponId, eyePos, d, botMuzzle);
          }
          if (bot.ammoInMag <= 0) {
            bot.isReloading = true;
            bot.reloadTimer = spec.reloadDuration;
            if (!this.onlineConfig && bot.radioCooldown <= 0 && Math.random() < 0.45) {
              bot.radioCooldown = 7;
              bot.lastRadioTime = this.matchElapsedSec;
              this.pushRadio(bot.name, bot.team, 'A recarregar! Cobertura, por favor!');
            }
          }
        }
      }

      // Frag or Smoke grenade throw
      if ((ai.wantsGrenade || ai.wantsSmokeGrenade) && ai.grenadeTarget) {
        const dx = ai.grenadeTarget.x - bot.x;
        const dz = ai.grenadeTarget.z - bot.z;
        const dist = Math.max(1, Math.hypot(dx, dz));
        const power = Math.min(20, dist * 0.92 + 5);
        if (rig) rig.grenadeThrowTimer = 0.35;
        this.spawnGrenade(
          { x: bot.x, y: bot.y + 1.55, z: bot.z },
          { x: (dx / dist) * power, y: 6.2, z: (dz / dist) * power },
          bot.id,
          bot.team,
          false,
          ai.wantsSmokeGrenade ? 'smoke' : 'frag',
        );
      }

      if (rig) {
        rig.root.position.set(bot.x, bot.y, bot.z);
        rig.root.rotation.y = bot.yaw;
        animateSoldierRig(
          rig,
          dt,
          horizSpeed,
          bot.crouching,
          bot.lean,
          bot.pitch,
          bot.isReloading,
          bot.alive,
          bot.weaponId,
          false,
          {
            airborne: bot.y > floorY + 0.08,
            verticalSpeed: bot.vy,
            weaponClearance: coverWeaponClearance(
              this.weaponWallClearance(
                bot.x,
                bot.y,
                bot.z,
                bot.yaw,
                bot.pitch,
                bot.weaponId,
                bot.crouching,
              ),
              Boolean(bot.inCover),
              bot.inCover && bot.lean !== 0 ? 0.85 : 0,
              0,
            ),
            shieldFrac: (bot.shield ?? 0) / SHIELD_MAX,
            inCover: Boolean(bot.inCover),
            coverPeek: bot.inCover && bot.lean !== 0 ? 0.85 : 0,
            strafe:
              horizSpeed > 0.4
                ? THREE.MathUtils.clamp(
                    (bot.vx * Math.cos(bot.yaw) + bot.vz * -Math.sin(bot.yaw)) / horizSpeed,
                    -1,
                    1,
                  )
                : 0,
            reloadProgress: bot.isReloading
              ? THREE.MathUtils.clamp(
                  1 - bot.reloadTimer / Math.max(0.2, WEAPONS[bot.weaponId].reloadDuration),
                  0,
                  1,
                )
              : undefined,
          },
        );
        const isAlly = bot.team === this.player.team;
        const playerEye: Vec3 = {
          x: this.player.x,
          y: this.player.y + (this.player.crouching ? 1.08 : 1.56),
          z: this.player.z,
        };
        const dist = Math.hypot(bot.x - playerEye.x, bot.z - playerEye.z);
        const spotted =
          bot.alive &&
          (isAlly
            ? dist < 85
            : dist < 74 &&
              hasLineOfSight(
                playerEye,
                { x: bot.x, y: bot.y + (bot.crouching ? 0.85 : 1.32), z: bot.z },
                STATIC_COLLIDERS,
                activeSmokeZones,
              ));
        updateSoldierHudTag(rig, spotted, bot.hp, this.survivalBotMaxHp.get(bot.id) ?? 100);
      }
    }
  }

  private stepHealthStations(dt: number): void {
    const tNow = this.matchElapsedSec;
    for (const hs of HEALTH_STATIONS) {
      const cfg = hs.central ? CENTER_HEALTH : SIDE_HEALTH;
      const prevCd = this.healthStationTimers.get(hs.id) ?? 0;
      const cd = Math.max(0, prevCd - dt);
      this.healthStationTimers.set(hs.id, cd);
      const ready = cd <= 0;

      const vis = this.worldVisuals.healthStations.find((v) => v.id === hs.id);
      if (vis) {
        vis.crossGroup.rotation.y += dt * (ready ? 1.8 : 0.4);
        vis.crossGroup.position.y = 1.08 + Math.sin(tNow * 2.6) * 0.08;
        const crossDist = Math.hypot(this.player.x - hs.x, this.player.z - hs.z);
        const crossScale = THREE.MathUtils.clamp((crossDist - 0.6) / 2.2, 0.38, 1) * (hs.central ? 1.45 : 1);
        vis.crossGroup.scale.setScalar(crossScale);
        vis.crossMat.emissiveIntensity = ready ? 1.45 : 0.15;
        vis.ringMat.emissiveIntensity = ready ? 1.1 : 0.12;
        if (vis.beamMat) vis.beamMat.opacity = ready ? 0.15 + Math.sin(tNow * 2.4) * 0.05 : 0.03;
      }

      if (!ready) continue;

      // Jogador local: online pede validação ao servidor (vida/colete
      // autoritativos); offline aplica já. Cooldown local otimista nos dois.
      if (this.player.alive && (this.player.hp < 100 || this.player.armor < 60)) {
        const dp = Math.hypot(this.player.x - hs.x, this.player.y - hs.y, this.player.z - hs.z);
        if (dp < cfg.radius) {
          this.healthStationTimers.set(hs.id, cfg.cooldownSec);
          if (this.onlineConfig) {
            this.onlineConfig.transport.sendPickupClaim('health', hs.id);
          } else {
            this.player.hp = Math.min(100, this.player.hp + cfg.heal);
            this.player.armor = Math.min(60, this.player.armor + cfg.armor);
          }
          this.audio.playMedkitPickup();
          this.spawnParticles({ x: hs.x, y: hs.y + 0.6, z: hs.z }, 24, 0x10b981, 4.2, 0.7);
          this.spawnParticles({ x: hs.x, y: hs.y + 0.9, z: hs.z }, 16, 0x6ee7b7, 3.5, 0.55);
          this.player.medkitNotice = hs.central
            ? `VIDA CENTRAL: +${cfg.heal} VIDA · +${cfg.armor} COLETE`
            : `${hs.label}: +${cfg.heal} VIDA · +${cfg.armor} COLETE`;
          this.player.medkitNoticeTimer = 2.8;
          continue;
        }
      }

      // Bots feridos usam os postos (incl. o central, via waypoint da ponte).
      for (const bot of this.bots) {
        if (!bot.alive || bot.hp >= 85) continue;
        const db = Math.hypot(bot.x - hs.x, bot.y - hs.y, bot.z - hs.z);
        if (db < cfg.radius) {
          bot.hp = Math.min(100, bot.hp + 40);
          // Teto do colete da onda (Sobrevivência passa dos 50 do 4v4;
          // sem isto o posto BAIXAVA o colete de um bot de onda alta).
          bot.armor = Math.min(
            this.isSurvival ? survivalWaveConfig(this.survivalWave).enemyArmor : 50,
            bot.armor + 15,
          );
          this.healthStationTimers.set(hs.id, cfg.cooldownSec);
          this.spawnParticles({ x: hs.x, y: hs.y + 0.6, z: hs.z }, 18, 0x10b981, 3.8, 0.6);
          break;
        }
      }
    }
  }

  private stepShieldPickups(dt: number): void {
    const tNow = this.matchElapsedSec;
    for (const sp of SHIELD_PICKUPS) {
      const cd = Math.max(0, (this.shieldPickupTimers.get(sp.id) ?? 0) - dt);
      this.shieldPickupTimers.set(sp.id, cd);
      const ready = cd <= 0;
      const vis = this.worldVisuals.shieldPickups.find((v) => v.id === sp.id);
      if (vis) {
        const core = vis.group.getObjectByName('shield-core');
        if (core) {
          core.rotation.y += dt * (ready ? 2.4 : 0.5);
          core.position.y = 1.0 + Math.sin(tNow * 2.8) * 0.09;
          core.visible = ready;
        }
        vis.coreMat.emissiveIntensity = ready ? 1.5 : 0.15;
        vis.ringMat.emissiveIntensity = ready ? 1.1 : 0.12;
        vis.beamMat.opacity = ready ? 0.11 + Math.sin(tNow * 2.6) * 0.04 : 0.02;
      }
      if (!ready) continue;

      if (this.player.alive && this.player.shield < SHIELD_MAX) {
        const dp = Math.hypot(this.player.x - sp.x, this.player.y - sp.y, this.player.z - sp.z);
        if (dp < 2.3) {
          this.shieldPickupTimers.set(sp.id, SHIELD_PICKUP_COOLDOWN_SEC);
          if (this.onlineConfig) {
            this.onlineConfig.transport.sendPickupClaim('shield', sp.id);
          } else {
            this.player.shield = Math.min(SHIELD_MAX, this.player.shield + SHIELD_PICKUP_AMOUNT);
          }
          this.audio.playMedkitPickup();
          this.spawnParticles({ x: sp.x, y: sp.y + 0.8, z: sp.z }, 22, 0x22d3ee, 4.4, 0.7);
          this.player.medkitNotice = `ESCUDO +${SHIELD_PICKUP_AMOUNT} (ABSORVE DANO ANTES DA VIDA)`;
          this.player.medkitNoticeTimer = 2.4;
          continue;
        }
      }
      for (const bot of this.bots) {
        if (!bot.alive || (bot.shield ?? 0) >= SHIELD_MAX) continue;
        const db = Math.hypot(bot.x - sp.x, bot.y - sp.y, bot.z - sp.z);
        if (db < 2.3) {
          bot.shield = Math.min(SHIELD_MAX, (bot.shield ?? 0) + SHIELD_PICKUP_AMOUNT);
          this.shieldPickupTimers.set(sp.id, SHIELD_PICKUP_COOLDOWN_SEC);
          this.spawnParticles({ x: sp.x, y: sp.y + 0.8, z: sp.z }, 16, 0x22d3ee, 3.8, 0.6);
          break;
        }
      }
    }
  }

  private stepMysteryChests(dt: number): void {
    const tNow = this.matchElapsedSec;
    // Canal de abertura: 0,55 s junto à caixa; afastar/morrer cancela.
    if (this.pendingChest) {
      const chest = MYSTERY_CHESTS.find((c) => c.id === this.pendingChest?.id);
      const dist = chest
        ? Math.hypot(this.player.x - chest.x, this.player.y - chest.y, this.player.z - chest.z)
        : Infinity;
      if (!chest || !this.player.alive || dist > CHEST_INTERACT_RADIUS + 0.7) {
        this.pendingChest = null;
        this.player.medkitNotice = 'ABERTURA CANCELADA';
        this.player.medkitNoticeTimer = 1.2;
      } else {
        this.pendingChest.timer -= dt;
        if (this.pendingChest.timer <= 0) {
          this.pendingChest = null;
          this.openMysteryChest(chest.id);
        }
      }
    }

    for (const chest of MYSTERY_CHESTS) {
      const cd = Math.max(0, (this.mysteryChestTimers.get(chest.id) ?? 0) - dt);
      this.mysteryChestTimers.set(chest.id, cd);
      const ready = cd <= 0;
      const opening = this.pendingChest?.id === chest.id;

      const vis = this.worldVisuals.mysteryChests.find((v) => v.id === chest.id);
      if (vis) {
        // Tampa fechada pronta, a abrir durante o canal, aberta em cooldown.
        const lidTarget = opening ? -0.7 : ready ? 0 : -1.2;
        vis.lidPivot.rotation.x = THREE.MathUtils.damp(vis.lidPivot.rotation.x, lidTarget, 8, dt);
        vis.diamondMesh.visible = ready;
        vis.diamondMesh.rotation.y += dt * 2.2;
        vis.diamondMesh.position.y = 0.95 + Math.sin(tNow * 3.1) * 0.08;
        vis.glowMat.emissiveIntensity = ready ? 1.35 : 0.15;
        vis.beaconMat.opacity = ready ? 0.24 + Math.sin(tNow * 3.0) * 0.08 : 0.03;
      }
    }
  }

  private openMysteryChest(chestId: string): void {
    const chest = MYSTERY_CHESTS.find((c) => c.id === chestId);
    if (!chest || !this.player.alive) return;
    if ((this.mysteryChestTimers.get(chestId) ?? 0) > 0) return;
    this.mysteryChestTimers.set(chestId, CHEST_COOLDOWN_SEC);
    this.mysteryChestsOpened++;
    this.audio.playMysteryChestOpen();

    let reward: ChestReward = rollMysteryReward(Math.random());
    // Épico: arma temporária útil — SCAR-H, ou MPX-9 se já a tiveres e
    // não tiveres a MPX-9; se tiveres ambas, vira escudo/vida extra.
    if (reward.rarity === 'epico') {
      const owned = this.loadout.unlockedWeapons ?? [];
      if (owned.includes('scarh') && !owned.includes('mpx9')) {
        reward = { ...reward, tempWeapon: 'mpx9' };
      } else if (owned.includes('scarh') && owned.includes('mpx9')) {
        reward = { ...reward, tempWeapon: null, tempWeaponSec: 0, points: reward.points + 25 };
      }
    }
    if (reward.rarity === 'lendario' && (this.loadout.unlockedWeapons ?? []).includes('bazuca')) {
      reward = { ...reward, tempWeapon: 'scarh' };
    }

    const rarityColor =
      reward.rarity === 'lendario'
        ? 0xf472b6
        : reward.rarity === 'epico'
          ? 0xa78bfa
          : reward.rarity === 'raro'
            ? 0x38bdf8
            : 0xfbbf24;
    this.spawnParticles({ x: chest.x, y: chest.y + 0.7, z: chest.z }, 30, rarityColor, 5.4, 0.9);
    this.spawnParticles({ x: chest.x, y: chest.y + 0.9, z: chest.z }, 18, 0xffffff, 4.2, 0.7);

    // Economia: XP/pontos modestos, sem desbloqueios permanentes.
    const creditedChestPts = this.awardPoints(reward.points);
    this.player.fragGrenades = Math.min(5, this.player.fragGrenades + reward.frag);
    this.player.smokeGrenades = Math.min(2, this.player.smokeGrenades + reward.smoke);

    if (this.onlineConfig) {
      // Vida/escudo da tabela validados e concedidos pelo servidor.
      this.onlineConfig.transport.sendPickupClaim('chest', chestId, reward.rarity);
    } else {
      this.player.shield = Math.min(SHIELD_MAX, this.player.shield + reward.shield);
      this.player.hp = Math.min(100, this.player.hp + reward.heal);
    }

    const parts: string[] = [`+${creditedChestPts} PTS/XP`];
    if (reward.shield > 0) parts.push(`ESCUDO +${reward.shield}`);
    if (reward.heal > 0) parts.push(`VIDA +${reward.heal}`);
    if (reward.frag > 0) parts.push(`+${reward.frag} FRAG`);
    if (reward.smoke > 0) parts.push(`+${reward.smoke} FUMO`);
    if (reward.tempWeapon) {
      const prevWeapon =
        this.tempWeapon && this.player.weaponId === this.tempWeapon.id
          ? this.tempWeapon.prevWeapon
          : this.player.weaponId;
      this.tempWeapon = {
        id: reward.tempWeapon,
        expiresAt: this.matchElapsedSec + reward.tempWeaponSec,
        prevWeapon: prevWeapon === reward.tempWeapon ? 'vk7' : prevWeapon,
      };
      if (reward.tempWeapon === 'bazuca') {
        // Um foguete temporário, sem tocar na reserva da partida.
        this.player.magAmmo.bazuca = Math.max(this.player.magAmmo.bazuca, 1);
      } else {
        this.player.magAmmo[reward.tempWeapon] = this.getEffectiveMagSize(reward.tempWeapon);
      }
      parts.push(`${WEAPONS[reward.tempWeapon].shortLabel} TEMPORÁRIA ${reward.tempWeaponSec}S`);
      this.selectWeapon(reward.tempWeapon);
    }
    this.player.medkitNotice = `CAIXA MISTÉRIO ${reward.rarityLabel}! ${parts.join(' · ')}`;
    this.player.medkitNoticeTimer = 3.6;
    this.emitHud();
  }

  private deploySmokeCloud(pos: Vec3): void {
    const slot = this.smokeClouds.find((s) => !s.active) ?? this.smokeClouds[0];
    slot.active = true;
    slot.x = pos.x;
    slot.y = pos.y;
    slot.z = pos.z;
    slot.life = slot.maxLife;
    slot.group.position.set(pos.x, pos.y, pos.z);
    slot.group.scale.setScalar(0.32);
    slot.group.visible = true;
    slot.puffMat.opacity = 0.78;
    this.audio.playSmokeDeploy(pos);
    this.spawnParticles(pos, 26, 0xe2e8f0, 5.2, 0.95);
    this.spawnParticles(pos, 10, 0x94a3b8, 3.6, 1.15);
  }

  private stepSmokeClouds(dt: number): void {
    for (const sc of this.smokeClouds) {
      if (!sc.active) continue;
      sc.life -= dt;
      if (sc.life <= 0) {
        sc.active = false;
        sc.group.visible = false;
        continue;
      }
      const elapsed = sc.maxLife - sc.life;
      const expand = Math.min(1, 0.32 + (elapsed / 0.85) * 0.68);
      sc.group.scale.setScalar(expand);
      sc.group.rotation.y += dt * 0.25;
      const fade = sc.life < 2.5 ? sc.life / 2.5 : 1;
      sc.puffMat.opacity = 0.78 * fade;
    }
  }


  private spawnRocket(
    origin: Vec3,
    dir: Vec3,
    ownerId: string,
    ownerTeam: TeamId,
    isRemoteVisual: boolean,
  ): void {
    const slot = this.rockets.find((r) => !r.active) ?? this.rockets[0];
    slot.active = true;
    slot.x = origin.x;
    slot.y = origin.y;
    slot.z = origin.z;
    slot.vx = dir.x * BAZUCA_PROJECTILE_SPEED;
    slot.vy = dir.y * BAZUCA_PROJECTILE_SPEED;
    slot.vz = dir.z * BAZUCA_PROJECTILE_SPEED;
    slot.life = WEAPONS.bazuca.range / BAZUCA_PROJECTILE_SPEED;
    slot.travelled = 0;
    slot.trailTimer = 0;
    slot.ownerId = ownerId;
    slot.ownerTeam = ownerTeam;
    slot.isRemoteVisual = isRemoteVisual;
    slot.group.position.set(origin.x, origin.y, origin.z);
    slot.group.lookAt(origin.x + dir.x, origin.y + dir.y, origin.z + dir.z);
    slot.group.visible = true;
  }

  private stepRockets(dt: number): void {
    for (const r of this.rockets) {
      if (!r.active) continue;
      r.life -= dt;
      r.vy -= BAZUCA_PROJECTILE_GRAVITY * dt;
      const speed = Math.hypot(r.vx, r.vy, r.vz);
      const segTotal = speed * dt;
      const steps = Math.max(1, Math.min(6, Math.ceil(segTotal / 0.3)));
      let exploded = false;
      for (let i = 0; i < steps && !exploded; i++) {
        const prev: Vec3 = { x: r.x, y: r.y, z: r.z };
        const nx = r.x + (r.vx * dt) / steps;
        const ny = r.y + (r.vy * dt) / steps;
        const nz = r.z + (r.vz * dt) / steps;
        const segLen = Math.hypot(nx - prev.x, ny - prev.y, nz - prev.z);
        const dir: Vec3 = {
          x: (nx - prev.x) / Math.max(1e-5, segLen),
          y: (ny - prev.y) / Math.max(1e-5, segLen),
          z: (nz - prev.z) / Math.max(1e-5, segLen),
        };
        const envHit = raycastEnvironment(prev, dir, segLen, STATIC_COLLIDERS);
        // Colisão com atores inimigos (ponto no cilindro do soldado);
        // colegas de equipa não bloqueiam nem sofrem dano (fogo amigo off).
        let actorHit = false;
        const pointInSoldier = (sx: number, sy: number, sz: number, crouching: boolean) => {
          const h = crouching ? 1.28 : 1.78;
          return Math.hypot(nx - sx, nz - sz) < 0.44 && ny >= sy - 0.05 && ny <= sy + h;
        };
        for (const bot of this.bots) {
          if (bot.alive && bot.team !== r.ownerTeam && pointInSoldier(bot.x, bot.y, bot.z, bot.crouching)) {
            actorHit = true;
            break;
          }
        }
        if (!actorHit) {
          for (const rp of this.remotePlayers.values()) {
            if (rp.alive && rp.team !== r.ownerTeam && pointInSoldier(rp.x, rp.y, rp.z, rp.crouching)) {
              actorHit = true;
              break;
            }
          }
        }
        if (
          !actorHit &&
          this.player.alive &&
          r.ownerTeam !== this.player.team &&
          pointInSoldier(this.player.x, this.player.y, this.player.z, this.player.crouching)
        ) {
          actorHit = true;
        }
        const { floorY, ceilingY } = resolveFloorAndCeiling(nx, nz, ny);
        if (actorHit && !envHit) {
          r.x = nx; r.y = ny; r.z = nz;
          this.detonateRocket(r, { x: nx, y: ny, z: nz });
          exploded = true;
        } else if (envHit) {
          this.detonateRocket(r, envHit.hitPoint);
          exploded = true;
        } else if (ny <= floorY + 0.05) {
          this.detonateRocket(r, { x: nx, y: floorY + 0.05, z: nz });
          exploded = true;
        } else if (ny >= ceilingY - 0.05) {
          this.detonateRocket(r, { x: nx, y: ceilingY - 0.05, z: nz });
          exploded = true;
        } else {
          r.x = nx; r.y = ny; r.z = nz;
          r.travelled += segLen;
        }
      }
      if (exploded) continue;
      if (r.life <= 0) {
        this.detonateRocket(r, { x: r.x, y: r.y, z: r.z });
        continue;
      }
      r.group.position.set(r.x, r.y, r.z);
      r.group.lookAt(r.x + r.vx, r.y + r.vy, r.z + r.vz);
      r.flameMat.opacity = 0.65 + Math.random() * 0.35;
      // Rasto de fumo fino: 1 partícula pequena de cada vez, atrás do
      // foguete — nunca uma nuvem à frente da mira.
      r.trailTimer -= dt;
      if (r.trailTimer <= 0) {
        r.trailTimer = 0.035;
        const inv = 1 / Math.max(1, speed);
        this.spawnDirectionalParticles(
          { x: r.x - r.vx * inv * 0.35, y: r.y - r.vy * inv * 0.35, z: r.z - r.vz * inv * 0.35 },
          { x: -r.vx * inv, y: -r.vy * inv + 0.12, z: -r.vz * inv },
          1,
          0xe7e5e4,
          1.1,
          0.45,
          0.22,
          0.35,
          0.32,
        );
      }
    }
  }

  private detonateRocket(r: ActiveRocket, pos: Vec3): void {
    r.active = false;
    r.group.visible = false;
    const playerEar: Vec3 = {
      x: this.player.x,
      y: this.player.y + (this.player.crouching ? 1.08 : 1.56),
      z: this.player.z,
    };
    const occluded = !hasLineOfSight(playerEar, pos, STATIC_COLLIDERS, []);
    this.audio.playRocketExplosion(pos, occluded);
    this.spawnExplosionFx(pos, 0.8);
    // Explosão contida (~38 partículas pequenas): lê-se bem sem tapar a vista
    // de quem disparou, ao contrário das nuvens grandes antigas.
    this.spawnParticles(pos, 8, 0xffffff, 9.0, 0.22, 10, 0.5);
    this.spawnParticles(pos, 14, 0xf97316, 8.0, 0.45, 12, 0.6);
    this.spawnParticles({ x: pos.x, y: pos.y + 0.4, z: pos.z }, 8, 0x44403c, 3.0, 0.8, 1.0, 0.7);
    this.spawnParticles(pos, 8, 0xa8a29e, 11.0, 0.5, 15, 0.35);

    const distToPlayer = Math.hypot(this.player.x - pos.x, this.player.y + 0.9 - pos.y, this.player.z - pos.z);
    if (distToPlayer < 18) {
      this.cameraTrauma = Math.min(1, this.cameraTrauma + (1 - distToPlayer / 18) * 0.85);
    }
    if (r.isRemoteVisual) return; // dano online vem do servidor

    const blastDamage = (tx: number, ty: number, tz: number): number => {
      const d = Math.hypot(tx - pos.x, ty + 0.9 - pos.y, tz - pos.z);
      if (d >= BAZUCA_BLAST_RADIUS) return 0;
      const los = hasLineOfSight(pos, { x: tx, y: ty + 0.9, z: tz }, STATIC_COLLIDERS, []);
      return Math.round(calculateDamageWithFalloff('bazuca', d, false) * (los ? 1 : 0.22));
    };

    // Dano próprio reduzido (35%): disparar colado a uma parede dói, mas
    // não é suicídio instantâneo com colete cheio.
    if (r.ownerId === 'player' && this.player.alive && this.player.spawnShieldTimer <= 0) {
      const selfDmg = Math.round(blastDamage(this.player.x, this.player.y, this.player.z) * BAZUCA_SELF_DAMAGE_MULT);
      if (selfDmg > 0) {
        if (this.onlineConfig) {
          this.onlineConfig.transport.sendHit({
            targetId: this.onlineConfig.selfMemberId,
            damage: selfDmg,
            headshot: false,
            weaponLabel: 'BAZUCA',
            origin: pos,
          });
        } else {
          this.applyDamage('player', 'player', this.player.team, selfDmg, 'BAZUCA', false, pos, {
            countAsHit: false,
          });
        }
      }
    } else if (this.player.alive && r.ownerTeam !== this.player.team) {
      const dmg = blastDamage(this.player.x, this.player.y, this.player.z);
      if (dmg > 0) this.applyDamage('player', r.ownerId, r.ownerTeam, dmg, 'BAZUCA', false, pos);
    }

    if (this.onlineConfig && r.ownerId === 'player') {
      for (const rp of this.remotePlayers.values()) {
        if (!rp.alive || rp.team === r.ownerTeam) continue;
        const dmg = blastDamage(rp.x, rp.y, rp.z);
        if (dmg > 0) {
          this.player.shotsHit++;
          this.player.damageDealt += dmg;
          this.player.hitMarkerTimer = 0.16;
          this.player.hitMarkerHeadshot = false;
          this.weaponStats.bazuca.shotsHit++;
          this.audio.playHitMarker(false);
          const push = this.localPushDir(rp.x, rp.z, rp.yaw, pos);
          triggerSoldierHitReact(rp.rig, push.x, push.z, 0.9);
          this.onlineConfig.transport.sendHit({
            targetId: rp.id,
            damage: dmg,
            headshot: false,
            weaponLabel: 'BAZUCA',
            origin: pos,
          });
        }
      }
    }

    for (const bot of this.bots) {
      if (!bot.alive || bot.team === r.ownerTeam) continue;
      const dmg = blastDamage(bot.x, bot.y, bot.z);
      if (dmg > 0) {
        // Bots reagem via applyDamage: underFire + última posição conhecida.
        this.applyDamage(bot.id, r.ownerId, r.ownerTeam, dmg, 'BAZUCA', false, pos);
      }
    }
  }

  private stepGrenades(dt: number): void {
    for (const g of this.grenades) {
      if (!g.active) continue;
      g.fuse -= dt;

      // Sub-stepped ballistic integration: a 32 m/s throw moves ~0.5 m
      // per frame, enough to tunnel a thin wall in one step.
      const speed0 = Math.hypot(g.vx, g.vy, g.vz);
      const subSteps = Math.max(1, Math.min(5, Math.ceil((speed0 * dt) / 0.14)));
      const sdt = dt / subSteps;
      for (let s = 0; s < subSteps; s++) {
        g.vy -= 18.0 * sdt;
        // Light air drag so long throws arc and settle credibly
        const drag = Math.exp(-0.12 * sdt);
        g.vx *= drag;
        g.vz *= drag;
        const nx = g.x + g.vx * sdt;
        const nz = g.z + g.vz * sdt;
        const ny = g.y + g.vy * sdt;

        // Horizontal wall bounce with tangential friction
        const res = resolveHorizontalCollision(nx, nz, Math.max(-2.9, g.y), 0.25, 0.16);
        if (Math.abs(res.x - nx) > 0.01) {
          if (Math.abs(g.vx) > 1.4) this.audio.playGrenadeBounce({ x: g.x, y: g.y, z: g.z }, Math.abs(g.vx));
          g.vx *= -0.52;
          g.vz *= 0.82;
        }
        if (Math.abs(res.z - nz) > 0.01) {
          if (Math.abs(g.vz) > 1.4) this.audio.playGrenadeBounce({ x: g.x, y: g.y, z: g.z }, Math.abs(g.vz));
          g.vz *= -0.52;
          g.vx *= 0.82;
        }
        g.x = res.x;
        g.z = res.z;

        const { floorY, ceilingY } = resolveFloorAndCeiling(g.x, g.z, Math.max(-2.9, g.y));
        if (ny <= floorY + 0.14) {
          g.y = floorY + 0.14;
          if (Math.abs(g.vy) > 1.6) {
            this.audio.playGrenadeBounce({ x: g.x, y: g.y, z: g.z }, Math.abs(g.vy));
            g.vy = -g.vy * 0.44;
            g.vx *= 0.72;
            g.vz *= 0.72;
          } else {
            // Rolling: ground friction bleeds speed until it rests
            g.vy = 0;
            const roll = Math.exp(-2.6 * sdt);
            g.vx *= roll;
            g.vz *= roll;
            if (Math.hypot(g.vx, g.vz) < 0.12) {
              g.vx = 0;
              g.vz = 0;
            }
          }
        } else if (ny >= ceilingY - 0.14) {
          g.y = ceilingY - 0.14;
          g.vy = -Math.abs(g.vy) * 0.5;
        } else {
          g.y = ny;
        }
      }

      g.group.position.set(g.x, g.y, g.z);
      const speed = Math.hypot(g.vx, g.vy, g.vz);
      // Spin follows travel speed and dies out as it rolls to rest
      g.group.rotation.x += dt * Math.min(11, speed * 0.85);
      g.group.rotation.z += dt * Math.min(9, speed * 0.6);

      // Fuse blinking LED + flight sparks/smoke trail
      if (g.grenadeType === 'frag') {
        const blinkFreq = g.fuse < 0.7 ? 24 : 10;
        const lit = Math.sin(g.fuse * blinkFreq) > 0;
        g.fuseLedMat.color.setHex(lit ? 0xfef08a : 0xef4444);
      }

      g.trailTimer -= dt;
      if (g.trailTimer <= 0 && (speed > 1.4 || g.fuse < 0.65)) {
        g.trailTimer = 0.045;
        this.spawnParticles(
          { x: g.x, y: g.y, z: g.z },
          1,
          g.grenadeType === 'smoke' ? 0xcbd5e1 : 0xfbbf24,
          1.3,
          0.24,
        );
      }

      if (g.fuse <= 0) {
        this.detonateGrenade(g);
      }
    }
  }

  private detonateGrenade(g: ActiveGrenade): void {
    g.active = false;
    g.group.visible = false;
    const isRemoteVisual = (g as ActiveGrenade & { isRemoteVisual?: boolean }).isRemoteVisual;
    const pos: Vec3 = { x: g.x, y: g.y, z: g.z };

    if (g.grenadeType === 'smoke') {
      this.deploySmokeCloud(pos);
      return;
    }

    const playerEar: Vec3 = {
      x: this.player.x,
      y: this.player.y + (this.player.crouching ? 1.08 : 1.56),
      z: this.player.z,
    };
    const occluded = !hasLineOfSight(playerEar, pos, STATIC_COLLIDERS, []);
    this.audio.playExplosion(pos, occluded);
    this.spawnExplosionFx(pos);
    // Advanced multi-layered blast particles: core ignition flash, fireball cloud, burning embers, rising smoke & crater shrapnel
    this.spawnParticles(pos, 28, 0xffffff, 14.0, 0.28);
    this.spawnParticles(pos, 42, 0xf97316, 12.0, 0.65);
    this.spawnParticles(pos, 28, 0xdc2626, 9.8, 0.58);
    this.spawnParticles({ x: pos.x, y: pos.y + 0.6, z: pos.z }, 32, 0x1e293b, 5.5, 1.25);
    this.spawnParticles(pos, 26, 0x64748b, 15.0, 0.85);

    const distToPlayer = Math.hypot(this.player.x - g.x, this.player.y + 0.9 - g.y, this.player.z - g.z);
    if (distToPlayer < 20) {
      this.cameraTrauma = Math.min(1, this.cameraTrauma + (1 - distToPlayer / 20) * 0.95);
    }

    if (isRemoteVisual) return;

    // Apply blast damage to local player, remote enemy players, & enemy bots
    if (this.player.alive && g.ownerTeam !== this.player.team) {
      const losP = hasLineOfSight(pos, { x: this.player.x, y: this.player.y + 0.9, z: this.player.z }, STATIC_COLLIDERS, []);
      const dmg = Math.round(calculateGrenadeBlastDamage(distToPlayer) * (losP ? 1 : 0.22));
      if (dmg > 0) {
        this.applyDamage('player', g.ownerId, g.ownerTeam, dmg, 'GRANADA', false, pos);
      }
    }

    if (this.onlineConfig && g.ownerId === 'player') {
      for (const rp of this.remotePlayers.values()) {
        if (!rp.alive || rp.team === g.ownerTeam) continue;
        const d = Math.hypot(rp.x - g.x, rp.y + 0.9 - g.y, rp.z - g.z);
        const losR = hasLineOfSight(pos, { x: rp.x, y: rp.y + 0.9, z: rp.z }, STATIC_COLLIDERS, []);
        const dmg = Math.round(calculateGrenadeBlastDamage(d) * (losR ? 1 : 0.22));
        if (dmg > 0) {
          this.onlineConfig.transport.sendHit({
            targetId: rp.id,
            damage: dmg,
            headshot: false,
            weaponLabel: 'GRANADA',
            origin: pos,
          });
        }
      }
    }

    for (const bot of this.bots) {
      if (!bot.alive || bot.team === g.ownerTeam) continue;
      const d = Math.hypot(bot.x - g.x, bot.y + 0.9 - g.y, bot.z - g.z);
      const losB = hasLineOfSight(pos, { x: bot.x, y: bot.y + 0.9, z: bot.z }, STATIC_COLLIDERS, []);
      const dmg = Math.round(calculateGrenadeBlastDamage(d) * (losB ? 1 : 0.22));
      if (dmg > 0) {
        this.applyDamage(bot.id, g.ownerId, g.ownerTeam, dmg, 'GRANADA', false, pos);
      }
    }
  }

  private stepParticlesAndTracers(dt: number): void {
    // Animate active 3D explosion fireballs, shockwaves & dynamic blast light
    for (const ex of this.explosions) {
      if (!ex.active) continue;
      ex.age += dt;
      const t = ex.age / ex.duration;
      if (t >= 1) {
        ex.active = false;
        ex.fireball.visible = false;
        ex.shockwave.visible = false;
        ex.light.intensity = 0;
        continue;
      }
      const easeOut = 1 - Math.pow(1 - t, 3);
      ex.fireball.scale.setScalar((0.5 + easeOut * 4.2) * ex.scale);
      ex.fireballMat.opacity = Math.max(0, (1 - t) * 0.92);
      ex.fireballMat.color.setHex(t < 0.25 ? 0xfef9c3 : t < 0.55 ? 0xf97316 : 0x7c2d12);

      ex.shockwave.scale.setScalar((0.6 + easeOut * 7.8) * ex.scale);
      ex.shockwaveMat.opacity = Math.max(0, (1 - t) * 0.82);

      ex.light.intensity = (this.isSoftwareGl ? 5.0 : 10.0) * Math.max(0, 1 - t * 1.45);
    }

    let anyDirty = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this._mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, this._mat4);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.vy < 0 && p.bounce > 0) {
        const floorY = resolveFloorAndCeiling(p.x, p.z, p.y).floorY;
        if (p.y <= floorY + 0.035) {
          p.y = floorY + 0.035;
          if (p.vy < -1.1) {
            p.vy = -p.vy * p.bounce;
            p.vx *= 0.72;
            p.vz *= 0.72;
          } else {
            // Settled: slide to a stop on the ground for the rest of life
            p.vy = 0;
            const friction = Math.exp(-9 * dt);
            p.vx *= friction;
            p.vz *= friction;
          }
        }
      } else if (p.y < -2.86) {
        p.y = -2.86; // tunnel floor guard for non-bouncing dust
      }
      const s = p.scale * (p.life / p.maxLife);
      this._v1.set(p.x, p.y, p.z);
      this._scale.set(s, s, s);
      this._mat4.compose(this._v1, this._quat, this._scale);
      this.particleMesh.setMatrixAt(i, this._mat4);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (anyDirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }

    // Expanding surface dust & cement puffs
    for (const dp of this.dustPuffs) {
      if (!dp.active) continue;
      dp.life -= dt;
      if (dp.life <= 0) {
        dp.active = false;
        dp.mesh.visible = false;
        continue;
      }
      const progress = 1 - dp.life / dp.maxLife;
      const drag = Math.pow(0.06, dt);
      dp.vx *= drag;
      dp.vz *= drag;
      dp.vy = dp.vy * drag + 0.35 * dt;
      dp.x += dp.vx * dt;
      dp.y = Math.max(0.05, dp.y + dp.vy * dt);
      dp.z += dp.vz * dt;
      dp.mesh.position.set(dp.x, dp.y, dp.z);
      dp.mesh.rotation.y += dt * 1.1;
      const sc = dp.startScale + (dp.endScale - dp.startScale) * progress;
      dp.mesh.scale.setScalar(sc);
      dp.mat.opacity = dp.baseOpacity * (1 - progress) * (1 - progress);
    }

    // Bullet impact decals fade out gently near end of lifetime
    for (const dec of this.impactDecals) {
      if (!dec.active) continue;
      dec.age += dt;
      if (dec.age >= dec.maxLife) {
        dec.active = false;
        dec.group.visible = false;
        continue;
      }
      const rem = dec.maxLife - dec.age;
      if (rem < 2.5) {
        const fade = Math.max(0, rem / 2.5);
        dec.holeMat.opacity = 0.92 * fade;
        dec.ringMat.opacity = 0.72 * fade;
      }
    }

    for (const t of this.tracers) {
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        t.mesh.visible = false;
      } else {
        // Brilho cheio na primeira metade, fade rápido depois.
        const frac = t.life / t.maxLife;
        t.mat.opacity = frac > 0.5 ? 0.95 : 0.95 * (frac / 0.5);
      }
    }

    for (const f of this.worldFlashes) {
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.active = false;
        f.mesh.visible = false;
      } else {
        f.mat.opacity = 0.95 * (f.life / f.maxLife);
      }
    }
  }

  private buildScoreboard(): ActorStats[] {
    const rows: ActorStats[] = [
      {
        id: 'player',
        name: this.loadout.playerName || 'TU',
        team: this.player.team,
        isPlayer: true,
        kills: this.player.kills,
        deaths: this.player.deaths,
        assists: this.player.assists,
        headshots: this.player.headshots,
        shotsFired: this.player.shotsFired,
        shotsHit: this.player.shotsHit,
        damageDealt: this.player.damageDealt,
        alive: this.player.alive,
        hp: this.player.hp,
        armor: this.player.armor,
        shield: Math.ceil(this.player.shield),
      },
      ...Array.from(this.remotePlayers.values()).map((rp) => ({
        id: rp.id,
        name: rp.name,
        team: rp.team,
        isPlayer: false,
        kills: rp.kills,
        deaths: rp.deaths,
        assists: rp.assists,
        headshots: rp.headshots,
        shotsFired: rp.shotsFired,
        shotsHit: rp.shotsHit,
        damageDealt: rp.damageDealt,
        alive: rp.alive,
        hp: rp.hp,
        armor: rp.armor,
        shield: Math.ceil(rp.shield),
      })),
      // Sobrevivência: reserva do pool ainda não destacada não entra
      // no placar (só quem já entrou numa onda).
      ...this.bots
        .filter((b) => !this.isSurvival || this.survivalDeployedIds.has(b.id))
        .map((b) => ({
          id: b.id,
          name: b.name,
          team: b.team,
          isPlayer: false,
          kills: b.kills,
          deaths: b.deaths,
          assists: b.assists ?? 0,
          headshots: b.headshots ?? 0,
          shotsFired: b.shotsFired ?? 0,
          shotsHit: b.shotsHit ?? 0,
          damageDealt: b.damageDealt,
          alive: b.alive,
          hp: b.hp,
          armor: b.armor,
          shield: Math.ceil(b.shield ?? 0),
        })),
    ];
    return sortScoreboard(rows);
  }

  public emitHud(): void {
    const stance: StanceType = this.player.crouching
      ? 'crouching'
      : this.player.sprinting
        ? 'sprinting'
        : 'standing';

    let blueAlive = this.player.team === 'blue' && this.player.alive ? 1 : 0;
    let redAlive = this.player.team === 'red' && this.player.alive ? 1 : 0;
    let nearestEnemyDist = Infinity;
    let nearestEnemyBearingDeg: number | null = null;

    const activeSmokeZonesForBlips: SmokeCloudZone[] = this.smokeClouds
      .filter((sc) => sc.active)
      .map((sc) => ({ x: sc.x, y: sc.y, z: sc.z, radius: sc.radius }));

    const blips: MinimapBlip[] = [
      {
        id: 'player',
        x: this.player.x,
        z: this.player.z,
        yaw: this.player.yaw,
        team: this.player.team,
        isPlayer: true,
        alive: this.player.alive,
        visibleToPlayer: true,
      },
    ];

    for (const rp of this.remotePlayers.values()) {
      if (rp.team === 'blue' && rp.alive) blueAlive++;
      if (rp.team === 'red' && rp.alive) redAlive++;
      const dist = Math.hypot(rp.x - this.player.x, rp.z - this.player.z);
      if (rp.team !== this.player.team && rp.alive && dist < nearestEnemyDist) {
        nearestEnemyDist = dist;
        const angleToEnemy = Math.atan2(rp.x - this.player.x, -(rp.z - this.player.z));
        nearestEnemyBearingDeg = ((angleToEnemy * 180) / Math.PI + 360) % 360;
      }
      blips.push({
        id: rp.id,
        x: rp.x,
        z: rp.z,
        yaw: rp.yaw,
        team: rp.team,
        isPlayer: false,
        alive: rp.alive,
        visibleToPlayer:
          rp.team === this.player.team ||
          dist < 7 ||
          (dist < 30 &&
            hasLineOfSight(
              { x: this.player.x, y: this.player.y + 1.5, z: this.player.z },
              { x: rp.x, y: rp.y + 1.4, z: rp.z },
              STATIC_COLLIDERS,
              activeSmokeZonesForBlips,
            )),
      });
    }

    for (const b of this.bots) {
      // Reserva da Sobrevivência: sem blip nem contagem de vivos.
      if (this.isSurvival && !this.survivalDeployedIds.has(b.id)) continue;
      if (b.team === 'blue' && b.alive) blueAlive++;
      if (b.team === 'red' && b.alive) redAlive++;
      const dist = Math.hypot(b.x - this.player.x, b.z - this.player.z);
      if (b.team !== this.player.team && b.alive && dist < nearestEnemyDist) {
        nearestEnemyDist = dist;
        const angleToEnemy = Math.atan2(b.x - this.player.x, -(b.z - this.player.z));
        nearestEnemyBearingDeg = ((angleToEnemy * 180) / Math.PI + 360) % 360;
      }
      blips.push({
        id: b.id,
        x: b.x,
        z: b.z,
        yaw: b.yaw,
        team: b.team,
        isPlayer: false,
        alive: b.alive,
        visibleToPlayer:
          b.team === this.player.team ||
          b.underFireTimer > 0 ||
          dist < 7 ||
          (dist < 30 &&
            hasLineOfSight(
              { x: this.player.x, y: this.player.y + 1.5, z: this.player.z },
              { x: b.x, y: b.y + 1.4, z: b.z },
              STATIC_COLLIDERS,
              activeSmokeZonesForBlips,
            )),
      });
    }

    const effReload = this.getEffectiveReloadDuration(this.player.weaponId);
    const reloadProgress = this.player.isReloading
      ? Math.max(0, Math.min(1, 1 - this.player.reloadTimer / effReload))
      : 0;

    const nearCoverSide = detectNearCoverSide(this.player.x, this.player.y, this.player.z, this.player.yaw);

    let adsTargetDistance: number | null = null;
    if (this.player.adsActive && this.player.alive) {
      const eyeY = this.player.y + (this.player.crouching ? 1.08 : 1.56);
      const aimDir = this.getPlayerAimDirection();
      const envHit = raycastEnvironment({ x: this.player.x, y: eyeY, z: this.player.z }, aimDir, 155, STATIC_COLLIDERS);
      adsTargetDistance = envHit ? Math.round(envHit.distance) : 155;
    }

    const inSmoke = this.smokeClouds.some(
      (sc) => sc.active && Math.hypot(this.player.x - sc.x, this.player.y + 1.0 - sc.y, this.player.z - sc.z) < sc.radius * 0.9,
    );

    const activeSmokeZones: SmokeCloudZone[] = this.smokeClouds
      .filter((s) => s.active)
      .map((s) => ({ x: s.x, y: s.y, z: s.z, radius: s.radius }));

    const healthStations: HealthStationHud[] = HEALTH_STATIONS.map((hs) => {
      const cd = this.healthStationTimers.get(hs.id) ?? 0;
      return {
        id: hs.id,
        label: hs.label,
        ready: cd <= 0,
        cooldownRemaining: Math.ceil(cd),
        distToPlayer: Math.round(Math.hypot(this.player.x - hs.x, this.player.y - hs.y, this.player.z - hs.z)),
      };
    });

    const mysteryChests: MysteryChestHud[] = MYSTERY_CHESTS.map((mc) => {
      const cd = this.mysteryChestTimers.get(mc.id) ?? 0;
      return {
        id: mc.id,
        label: mc.label,
        x: mc.x,
        z: mc.z,
        ready: cd <= 0,
        cooldownRemaining: Math.ceil(cd),
        distToPlayer: Math.round(Math.hypot(this.player.x - mc.x, this.player.y - mc.y, this.player.z - mc.z)),
      };
    });

    // Update bot visibility respecting active smoke clouds too
    for (const blip of blips) {
      if (blip.isPlayer || blip.team === this.player.team || !blip.alive) continue;
      if (activeSmokeZones.length > 0 && blip.visibleToPlayer) {
        const clear = hasLineOfSight(
          { x: this.player.x, y: this.player.y + 1.5, z: this.player.z },
          { x: blip.x, y: 1.4, z: blip.z },
          STATIC_COLLIDERS,
          activeSmokeZones,
        );
        if (!clear && Math.hypot(blip.x - this.player.x, blip.z - this.player.z) > 10) {
          blip.visibleToPlayer = false;
        }
      }
    }

    const shieldPickups: ShieldPickupHud[] = SHIELD_PICKUPS.map((sp) => {
      const cd = this.shieldPickupTimers.get(sp.id) ?? 0;
      return {
        id: sp.id,
        label: sp.label,
        x: sp.x,
        z: sp.z,
        ready: cd <= 0,
        cooldownRemaining: Math.ceil(cd),
        distToPlayer: Math.round(Math.hypot(this.player.x - sp.x, this.player.y - sp.y, this.player.z - sp.z)),
      };
    });
    const unlockedWeapons = Array.from(new Set<WeaponId>([...(this.loadout.unlockedWeapons ?? ['vk7', 'm870', 'awpx']), 'faca']));
    if (this.tempWeapon && !unlockedWeapons.includes(this.tempWeapon.id)) {
      unlockedWeapons.push(this.tempWeapon.id);
    }

    this.callbacks.onHudUpdate({
      hp: this.player.hp,
      armor: this.player.armor,
      shield: Math.ceil(this.player.shield),
      shieldMax: SHIELD_MAX,
      inCover: Boolean(this.cover),
      coverLow: Boolean(this.cover?.low),
      canCover: Boolean(this.cover || this.coverCandidate),
      interactPrompt: this.pendingChest
        ? 'A ABRIR CAIXA MISTÉRIO…'
        : this.chestPromptId
          ? 'ABRIR CAIXA MISTÉRIO'
          : null,
      tempWeaponSec: this.tempWeapon
        ? Math.max(0, Math.ceil(this.tempWeapon.expiresAt - this.matchElapsedSec))
        : 0,
      tempWeaponLabel: this.tempWeapon ? WEAPONS[this.tempWeapon.id].shortLabel : null,
      adsZoom: this.adsZoom,
      aimAssist: this.aimAssistEnabled,
      stamina: Math.round(this.player.stamina),
      staminaExhausted: this.player.staminaExhausted,
      staminaCooldownRemaining: +this.player.staminaCooldownRemaining.toFixed(1),
      cameraPerspective: this.cameraPerspective,
      playerAlive: this.player.alive,
      respawnTimer: this.player.respawnTimer,
      spawnProtected: this.player.spawnShieldTimer > 0,
      killStreak: this.player.killStreak,
      streakBanner: this.player.streakBanner,
      medkitNotice: this.player.medkitNotice,
      stance,
      lean: this.player.lean,
      weaponId: this.player.weaponId,
      unlockedWeapons,
      grenadeType: this.player.grenadeType,
      fragGrenades: this.player.fragGrenades,
      smokeGrenades: this.player.smokeGrenades,
      currentMapId: this.currentMapId,
      tacticalPoints: this.loadout.tacticalPoints ?? 0,
      ammoInMag: this.player.magAmmo[this.player.weaponId],
      magSize: this.getEffectiveMagSize(this.player.weaponId),
      reserveAmmo: this.player.weaponId === 'bazuca' ? this.player.bazucaReserve : null,
      isReloading: this.player.isReloading,
      reloadProgress,
      adsActive: this.player.adsActive,
      adsTargetDistance,
      grenadeCharge: this.grenadeCharging ? this.grenadeCharge : 0,
      grenadesThrown: this.player.grenadesThrown,
      blueScore: this.blueScore,
      redScore: this.redScore,
      blueAlive,
      redAlive,
      // Sobrevivência: tempo decorrido (sem contagem decrescente).
      timeRemainingSec: this.isSurvival
        ? Math.floor(this.matchElapsedSec)
        : Math.ceil(this.timeRemainingSec),
      targetKills: this.targetKills,
      playerYaw: this.player.yaw,
      nearestEnemyBearingDeg,
      hitMarkerTimer: this.player.hitMarkerTimer,
      hitMarkerHeadshot: this.player.hitMarkerHeadshot,
      damageFlashTimer: this.player.damageFlashTimer,
      damageDirectionRad: this.player.damageDirectionRad,
      inSmoke,
      currentZone: getZoneLabel(this.player.x, this.player.y, this.player.z),
      nearCoverSide,
      healthStations,
      mysteryChests,
      shieldPickups,
      scoreboard: this.buildScoreboard(),
      minimapBlips: blips,
      radioFeed: this.onlineConfig ? [] : [...this.radioFeed],
      killFeed: [...this.killFeed],
      isOnline: Boolean(this.onlineConfig),
      playerTeam: this.player.team,
      gameMode: this.gameMode,
      survivalWave: this.survivalWave,
      survivalWavesCleared: this.survivalWavesCleared,
      survivalEnemiesAlive: this.isSurvival ? this.survivalEnemiesAlive() : 0,
      survivalEnemiesRemaining: this.isSurvival
        ? this.survivalEnemiesAlive() + this.survivalQueued
        : 0,
      survivalWaveTotal: this.survivalWaveTotal,
      survivalIntermissionSec: Math.max(0, Math.ceil(this.survivalIntermissionTimer)),
      crosshairColor: this.loadout.crosshairColor ?? 'green',
      crosshairSize: this.loadout.crosshairSize ?? 'normal',
      crosshairDot: this.loadout.crosshairDot ?? true,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.scheduleResize);
    window.removeEventListener('orientationchange', this.scheduleResize);
    window.removeEventListener('pageshow', this.scheduleResize);
    document.removeEventListener('fullscreenchange', this.scheduleResize);
    document.removeEventListener('webkitfullscreenchange', this.scheduleResize);
    window.visualViewport?.removeEventListener('resize', this.scheduleResize);
    this.resizeObserver?.disconnect();
    for (const id of this.resizeTimers) window.clearTimeout(id);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);

    this.clearRemotePlayers();
    if (this.localPlayerRig) this.localPlayerRig.dispose();
    for (const rig of this.botRigs.values()) rig.dispose();
    this.worldVisuals.dispose();
    this.mats.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
