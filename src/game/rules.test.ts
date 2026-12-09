import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blindFireClear,
  calculateGrenadeBlastDamage,
  cameraBackDistance,
  checkMatchWinner,
  clampCoverTangentCoord,
  computeMatchAwards,
  convergeShotDirection,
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
  BAZUCA_BLAST_RADIUS,
  BAZUCA_PRICE,
  BAZUCA_RESERVE_PER_MATCH,
  BAZUCA_SELF_DAMAGE_MULT,
  calculateDamageWithFalloff,
  getWeaponSpread,
  knifeDamage,
  KNIFE_BACKSTAB_DAMAGE,
  WEAPON_ORDER,
  WEAPONS,
} from './weapons';
import {
  DEFAULT_LOADOUT,
  FACTIONS,
  FREE_CHARACTER_IDS,
  killRewardBase,
  matchEndRewardBase,
  onlinePrice,
  rewardPoints,
  sanitizeCustomAppearance,
  generateRoomCode,
  HEADGEAR_STYLES,
  isValidRoomCode,
  MENU_HERO_IMAGE,
  OUTFIT_STYLES,
  resolveSoldierPalette,
  SOLDIER_CAMOS,
  SOLDIER_CHARACTERS,
  levelFromXp,
  xpForLevel,
  WEAPON_SKINS,
} from './customization';
import { computeWaypointPath, findNearestWaypoint, getDifficultyTuning } from './botAI';
import { BLUE_SPAWNS, HEALTH_STATIONS, MYSTERY_CHESTS, PLAYER_SPAWN, RED_SPAWNS, SECRET_PASSAGE_DEF, STATIC_COLLIDERS, WAYPOINTS } from './mapData';
import { SocketIORoomTransport } from './networkProtocol';
import { calculateSpatialAudio } from './audioEngine';
import {
  isSurvivalWaveCleared,
  SURVIVAL_POOL_SIZE,
  survivalEnduranceBonus,
  survivalKillPoints,
  survivalWaveConfig,
  survivalWeaponForSpawn,
} from './survival';

test('bridge floor and ceiling allow walking both underneath and on top of bridge', () => {
  const under = resolveFloorAndCeiling(0, 0, 0.0);
  assert.equal(under.floorY, 0);
  assert.ok(under.ceilingY < 3.4, 'under-bridge ceiling prevents snapping onto bridge deck');

  const onBridge = resolveFloorAndCeiling(0, 0, 3.4);
  assert.equal(onBridge.floorY, 3.4);
  assert.ok(onBridge.ceilingY > 10);

  // West ramp midpoint at x=-17 (between -21.5 and -12.5) should be ~1.7m high
  const onRamp = resolveFloorAndCeiling(-17, 0, 1.8);
  assert.ok(onRamp.floorY > 1.4 && onRamp.floorY < 2.0);
});

test('all Blue and Red spawns are open and unobstructed', () => {
  for (const sp of [...BLUE_SPAWNS, ...RED_SPAWNS]) {
    const resolved = resolveHorizontalCollision(sp.x, sp.z, sp.y, 1.78, 0.44, STATIC_COLLIDERS);
    assert.equal(resolved.x, sp.x);
    assert.equal(resolved.z, sp.z);
  }

  const forwardHit = raycastEnvironment(
    { x: PLAYER_SPAWN.x, y: 1.56, z: PLAYER_SPAWN.z },
    { x: 0, y: 0, z: -1 },
    8,
    STATIC_COLLIDERS,
  );
  assert.equal(forwardHit, null, 'player spawn must face a clear lane with >= 8m ahead');
});

test('bot waypoint pathfinding routes cleanly through tunnel and bridge', () => {
  const start = findNearestWaypoint({ x: -29, y: 0, z: 24 });
  const path = computeWaypointPath(start.id, 'tunnel_north');
  assert.ok(path.includes('tunnel_mid') && path.includes('tunnel_north'));

  const bridgePath = computeWaypointPath('west_ramp_foot', 'bridge_center');
  assert.deepEqual(bridgePath, ['bridge_west', 'bridge_center']);
});

test('zone labels identify tunnel, bridge, houses, and bases in Portuguese', () => {
  assert.equal(getZoneLabel(-29, 0, 0), 'no Túnel');
  assert.equal(getZoneLabel(0, 3.4, 0), 'na Ponte');
  assert.equal(getZoneLabel(0, 0, 0), 'na Avenida Central');
  assert.equal(getZoneLabel(22, 0, 18), 'na Casa Sul-Este');
  assert.equal(getZoneLabel(0, 0, 42), 'na Base Azul');
});

test('weapon damage, spread, and grenade blast math are calibrated', () => {
  assert.ok(WEAPONS.vk7.magSize >= 30 && WEAPONS.vk7.magSize <= 60);
  const headDmg = calculateDamageWithFalloff('awpx', 20, true);
  const bodyDmg = calculateDamageWithFalloff('awpx', 20, false);
  assert.ok(headDmg > bodyDmg);
  assert.ok(getWeaponSpread('vk7', true, false, false, false) < getWeaponSpread('vk7', false, false, true, false));

  assert.equal(calculateGrenadeBlastDamage(1.0), 115);
  assert.equal(calculateGrenadeBlastDamage(8.0), 0);
});

test('match winner and scoreboard sorting work deterministically', () => {
  assert.equal(checkMatchWinner(25, 19, 25, 120), 'blue');
  assert.equal(checkMatchWinner(14, 25, 25, 120), 'red');
  assert.equal(checkMatchWinner(10, 10, 25, 0), 'draw');
  assert.equal(checkMatchWinner(10, 8, 25, 120), null);

  const sorted = sortScoreboard([
    { id: 'a', name: 'A', team: 'blue', isPlayer: false, kills: 3, deaths: 2, damageDealt: 300, alive: true, hp: 100, armor: 50 },
    { id: 'b', name: 'B', team: 'red', isPlayer: false, kills: 5, deaths: 1, damageDealt: 500, alive: true, hp: 100, armor: 50 },
  ]);
  assert.equal(sorted[0].id, 'b');
});

test('customization presets, factions, room code validation, and SocketIORoomTransport', () => {
  assert.ok('azul_tatico' in SOLDIER_CAMOS && 'urbano_noturno' in SOLDIER_CAMOS);
  assert.ok('ouro_urbano' in WEAPON_SKINS && 'cobalto' in WEAPON_SKINS);
  assert.ok('humanos' in FACTIONS && 'cyborgs' in FACTIONS && 'mercenarios' in FACTIONS);
  // Facções novas (pedido do João): aliens/robôs/peixes selecionáveis na
  // lista de facções, com imagem e nome — não só como operadores do menu.
  for (const fid of ['aliens', 'robos', 'peixes'] as const) {
    assert.ok(FACTIONS[fid], `facção ${fid} existe`);
    assert.ok(FACTIONS[fid].name.length > 2, `facção ${fid} tem nome`);
    assert.ok(typeof FACTIONS[fid].image === 'string' && FACTIONS[fid].image.length > 0, `facção ${fid} tem imagem`);
  }
  assert.equal(Object.keys(FACTIONS).length, 6, 'seis facções no total');
  assert.equal(DEFAULT_LOADOUT.playerSide, 'blue');
  assert.equal(DEFAULT_LOADOUT.playerFaction, 'humanos');
  assert.equal(DEFAULT_LOADOUT.enemyFaction, 'cyborgs');
  assert.ok(MENU_HERO_IMAGE.includes('menu_hero_centerpiece') && MENU_HERO_IMAGE.endsWith('.webp'));

  const redHumano = resolveSoldierPalette('red', 'humanos', 'azul_tatico');
  assert.equal(redHumano.primaryHex, 0xb91c1c);
  assert.equal(redHumano.helmetHex, 0xdc2626);
  const blueHumano = resolveSoldierPalette('blue', 'humanos', 'azul_tatico');
  assert.equal(blueHumano.primaryHex, 0x1d4ed8);

  const code = generateRoomCode();
  assert.equal(isValidRoomCode(code), true);
  assert.equal(isValidRoomCode('ab'), false);

  const transport = new SocketIORoomTransport();
  assert.equal(transport.mode, 'socketio-room');
  assert.equal(transport.connected, false);
});

test('sunken underpass, East rooftops, and exterior stairs resolve vertical geometry accurately', () => {
  const inSub = resolveFloorAndCeiling(8, 0, -2.8);
  assert.equal(inSub.floorY, -2.9);
  assert.ok(inSub.ceilingY < 0);

  const subRampMid = resolveFloorAndCeiling(8, 18, -1.4);
  assert.ok(subRampMid.floorY < -1.0 && subRampMid.floorY > -2.0);

  const onRoof = resolveFloorAndCeiling(22, 18, 5.15);
  assert.equal(onRoof.floorY, 5.15);

  const onStairMid = resolveFloorAndCeiling(28.5, 18.5, 2.5);
  assert.ok(onStairMid.floorY > 2.2 && onStairMid.floorY < 2.9);

  assert.equal(getZoneLabel(8, -2.9, 0), 'no Túnel Subterrâneo');
  assert.equal(getZoneLabel(22, 5.15, 18), 'no Telhado Sul-Este');
  assert.equal(getZoneLabel(-39, 0, 0), 'no Beco Oeste');
  assert.equal(getZoneLabel(36, 0, 0), 'na Praça Este');
});

test('smoke clouds block line of sight, bridge ramps block bullets, and bot difficulty scales fairly', () => {
  const from = { x: 0, y: 1.5, z: 12 };
  const to = { x: 0, y: 1.5, z: -12 };
  assert.equal(hasLineOfSight(from, to, STATIC_COLLIDERS, []), true);
  assert.equal(
    hasLineOfSight(from, to, STATIC_COLLIDERS, [{ x: 0, y: 0, z: 0, radius: 5.4 }]),
    false,
  );

  // Shooting through solid west bridge ramp (x=-17, y=0.8) must be blocked by ramp bullet collider
  const rampHit = raycastEnvironment(
    { x: -17, y: 0.8, z: 6 },
    { x: 0, y: 0, z: -1 },
    12,
    STATIC_COLLIDERS,
  );
  assert.ok(rampHit !== null && rampHit.distance < 4, 'bridge ramp must block bullets');

  // Health stations & bot difficulty sanity
  assert.equal(HEALTH_STATIONS.length, 4);
  const rec = getDifficultyTuning('recruta');
  const tat = getDifficultyTuning('tatico');
  const vet = getDifficultyTuning('veterano');
  assert.ok(rec.reactionDelay > tat.reactionDelay && tat.reactionDelay > vet.reactionDelay);
  assert.ok(rec.botDamageMult < tat.botDamageMult && tat.botDamageMult < vet.botDamageMult);
  assert.ok(tat.botDamageMult < 0.7);
});

test('both Blue and Red bots generate tactical Portuguese radio callouts on enemy contact', async () => {
  const { stepBotAI } = await import('./botAI');
  const makeBot = (id: string, team: 'blue' | 'red', z: number) => ({
    id,
    name: team === 'blue' ? 'RAFA' : 'KIKO',
    team,
    role: 'support' as const,
    x: 0,
    y: 0,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: team === 'blue' ? 0 : Math.PI,
    pitch: 0,
    hp: 100,
    armor: 50,
    alive: true,
    respawnTimer: 0,
    weaponId: 'vk7' as const,
    ammoInMag: 60,
    isReloading: false,
    reloadTimer: 0,
    fireCooldown: 0,
    grenadeCooldown: 5,
    crouching: false,
    sprinting: false,
    lean: 0 as const,
    currentWaypointId: 'ave_south',
    targetWaypointId: 'ave_north',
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
    radioCooldown: 0,
    footstepTimer: 0,
    kills: 0,
    deaths: 0,
    damageDealt: 0,
  });

  const blueBot = makeBot('b1', 'blue', 12);
  const redBot = makeBot('r1', 'red', 4);
  const targets = [
    { id: 'b1', x: 0, y: 0, z: 12, alive: true, crouching: false, team: 'blue' as const },
    { id: 'r1', x: 0, y: 0, z: 4, alive: true, crouching: false, team: 'red' as const },
  ];

  const blueRes = stepBotAI(blueBot, 0.016, 10, targets, 'tatico', [], []);
  const redRes = stepBotAI(redBot, 0.016, 10, targets, 'tatico', [], []);
  assert.ok(typeof blueRes.radioText === 'string' && blueRes.radioText.length > 5);
  assert.ok(typeof redRes.radioText === 'string' && redRes.radioText.length > 5);
});

test('all five maps keep spawns, spawn lane, and health stations unobstructed', async () => {
  const { generateTacticalMapLayout } = await import('./mapGenerator');
  const mapIds = ['bairro_urbano', 'complexo_industrial', 'labirinto_noturno', 'porto_docas', 'vila_abandonada'] as const;

  for (const mapId of mapIds) {
    const layout = generateTacticalMapLayout(42, mapId);
    assert.ok(layout.structures.length >= 20, `${mapId} should include closed CS:GO structures and interior furniture`);

    for (const sp of [...BLUE_SPAWNS, ...RED_SPAWNS]) {
      const resolved = resolveHorizontalCollision(sp.x, sp.z, sp.y, 1.78, 0.44, layout.props);
      assert.equal(resolved.x, sp.x, `${mapId} spawn x=${sp.x},z=${sp.z} blocked`);
      assert.equal(resolved.z, sp.z, `${mapId} spawn x=${sp.x},z=${sp.z} blocked`);
    }

    const forwardHit = raycastEnvironment(
      { x: PLAYER_SPAWN.x, y: 1.56, z: PLAYER_SPAWN.z },
      { x: 0, y: 0, z: -1 },
      8,
      layout.props,
    );
    assert.equal(forwardHit, null, `${mapId} player spawn lane >= 8m must be unobstructed`);

    for (const hs of HEALTH_STATIONS) {
      const resolved = resolveHorizontalCollision(hs.x, hs.z, hs.y, 1.78, 0.44, layout.props);
      assert.equal(resolved.x, hs.x, `${mapId} health station ${hs.id} blocked`);
      assert.equal(resolved.z, hs.z, `${mapId} health station ${hs.id} blocked`);
    }
  }

  // Industrial interior steel pillars must block movement so players/bots cannot walk through pillars
  const indLayout = generateTacticalMapLayout(42, 'complexo_industrial');
  const pillarTest = resolveHorizontalCollision(-23.2, -35.5, 0, 1.78, 0.44, indLayout.props);
  assert.ok(
    Math.hypot(pillarTest.x - -23.2, pillarTest.z - -35.5) > 0.25,
    'industrial steel pillar must push actor out horizontally',
  );

  // Labyrinth East bridge deck & ramp must stay free of concrete maze walls
  const labLayout = generateTacticalMapLayout(42, 'labirinto_noturno');
  const bridgeClear = resolveHorizontalCollision(14.0, 0, 2.2, 1.78, 0.44, labLayout.props);
  assert.equal(bridgeClear.x, 14.0);
  assert.equal(bridgeClear.z, 0);
});

test('bot AI detours around obstacles, recovers from stuck state, and tracks ambush fire', async () => {
  const { stepBotAI } = await import('./botAI');
  const bot = {
    id: 'b_nav',
    name: 'RAFA',
    team: 'blue' as const,
    role: 'support' as const,
    x: 0,
    y: 0,
    z: 18,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: Math.PI, // looking South, away from attacker at North
    pitch: 0,
    hp: 65,
    armor: 50,
    alive: true,
    respawnTimer: 0,
    weaponId: 'vk7' as const,
    ammoInMag: 60,
    isReloading: false,
    reloadTimer: 0,
    fireCooldown: 0,
    grenadeCooldown: 5,
    crouching: false,
    sprinting: false,
    lean: 0 as const,
    currentWaypointId: 'ave_south',
    targetWaypointId: 'ave_under_s',
    pathQueue: [],
    lastKnownEnemyPos: { x: 0, y: 0, z: -2 },
    lastSeenEnemyTime: 9.5,
    lastSeenEnemyZone: 'na Avenida Norte',
    targetEnemyId: null,
    targetAcquiredTime: -100,
    burstShotsLeft: 3,
    burstPauseTimer: 0,
    strafeSign: 1,
    strafeSwitchTimer: 1,
    underFireTimer: 1.2,
    radioCooldown: 0,
    footstepTimer: 0,
    stuckTimer: 0.9,
    kills: 0,
    deaths: 0,
    damageDealt: 0,
  };

  const initialYaw = bot.yaw;
  const res = stepBotAI(bot, 0.1, 10, [], 'tatico', [], []);
  assert.equal(bot.stuckTimer, 0, 'stuckTimer should reset and pick a detour waypoint');
  assert.notEqual(bot.yaw, initialYaw, 'bot under fire should rotate toward lastKnownEnemyPos');
  assert.ok(Math.hypot(res.moveDir.x, res.moveDir.z) > 0.9);
});

test('6 weapons, expanded character/outfit shop, balanced economy, and Mystery Chests are valid', () => {
  assert.deepEqual(WEAPON_ORDER, ['vk7', 'm870', 'awpx', 'mpx9', 'scarh', 'bazuca', 'faca']);
  assert.ok(WEAPONS.mpx9.unlockCost > 0 && WEAPONS.scarh.unlockCost > WEAPONS.mpx9.unlockCost);
  assert.ok(calculateDamageWithFalloff('scarh', 25, true) > calculateDamageWithFalloff('mpx9', 25, false));

  assert.equal(Object.keys(SOLDIER_CHARACTERS).length, 14);
  assert.equal(Object.keys(OUTFIT_STYLES).length, 6);
  assert.equal(Object.keys(HEADGEAR_STYLES).length, 6);
  assert.equal(DEFAULT_LOADOUT.tacticalPoints, 300);
  assert.equal(DEFAULT_LOADOUT.xp, 0);
  // Economia profissional: itens bons são objetivo, não compra imediata
  assert.ok(WEAPONS.mpx9.unlockCost >= 1500 && WEAPONS.scarh.unlockCost >= 3000);
  // Bazuca: item mais caro da loja, acima do premium de 4500
  assert.equal(WEAPONS.bazuca.unlockCost, BAZUCA_PRICE);
  assert.ok(BAZUCA_PRICE >= 5500 && BAZUCA_PRICE <= 6500);
  assert.ok(BAZUCA_PRICE > SOLDIER_CHARACTERS.fantasma_zero.cost);
  assert.ok(BAZUCA_PRICE > WEAPONS.scarh.unlockCost);
  assert.equal(WEAPONS.bazuca.magSize, 1);
  assert.equal(WEAPONS.bazuca.reservePerMatch, BAZUCA_RESERVE_PER_MATCH);
  assert.equal(BAZUCA_RESERVE_PER_MATCH, 3);
  assert.ok(WEAPONS.bazuca.reloadDuration >= 3.4 && WEAPONS.bazuca.reloadDuration <= 3.6);
  assert.equal(WEAPONS.bazuca.automatic, false);
  assert.ok(!DEFAULT_LOADOUT.unlockedWeapons.includes('bazuca'), 'bazuca compra-se, não vem desbloqueada');
  assert.equal(DEFAULT_LOADOUT.bazucaSkin, 'padrao');
  assert.ok(SOLDIER_CHARACTERS.fantasma_zero.cost >= 4000);
  assert.equal(SOLDIER_CHARACTERS.operador_alpha.cost, 0);
  assert.equal(SOLDIER_CHARACTERS.capitao_ramos.cost, 0);
  assert.ok(DEFAULT_LOADOUT.unlockedCharacters.includes('capitao_ramos'));
  // Níveis: sobe com XP e cada nível pede mais que o anterior
  assert.equal(levelFromXp(0).level, 1);
  assert.ok(levelFromXp(5000).level > levelFromXp(500).level);
  assert.ok(xpForLevel(5) - xpForLevel(4) > xpForLevel(3) - xpForLevel(2));

  assert.equal(MYSTERY_CHESTS.length, 4);
  for (const ch of MYSTERY_CHESTS) {
    const resolved = resolveHorizontalCollision(ch.x, ch.z, ch.y, 1.78, 0.44, STATIC_COLLIDERS);
    assert.equal(resolved.x, ch.x, `Mystery chest ${ch.id} should remain reachable`);
    assert.equal(resolved.z, ch.z, `Mystery chest ${ch.id} should remain reachable`);
  }
});

test('Bairro Urbano bridge ramp side-skirts, stair piers, and underpass walls block unwanted pass-through', () => {
  // Bridge west ramp side-skirt prevents walking sideways through ramp slope at x=-17, z=2.9
  const skirtCheck = resolveHorizontalCollision(-17, 2.9, 0.2, 1.78, 0.44, STATIC_COLLIDERS);
  assert.notEqual(skirtCheck.z, 2.9, 'bridge ramp side-skirt should push player away laterally');

  // Underpass concrete side wall blocks walking through at x=6.2 (pressing into maxX=6.0 wall), z=0, y=-2.8
  const underWall = resolveHorizontalCollision(6.2, 0, -2.8, 1.78, 0.44, STATIC_COLLIDERS);
  assert.ok(underWall.x >= 6.4, 'underpass wall should block lateral clip');

  // High ground stair pier blocks walking under solid stair base
  const stairPierCheck = resolveHorizontalCollision(29.0, 21.5, 0, 1.78, 0.44, STATIC_COLLIDERS);
  assert.ok(
    stairPierCheck.x !== 29.0 || stairPierCheck.z !== 21.5,
    'exterior stair support pier should block walking underneath solid stairs',
  );
});

test('computeMatchAwards selects MVP, headshot accuracy, assists, and heavy hitter winners', () => {
  const awards = computeMatchAwards([
    {
      id: 'player',
      name: 'TU',
      team: 'blue',
      isPlayer: true,
      kills: 10,
      deaths: 2,
      assists: 2,
      headshots: 4,
      damageDealt: 1100,
      alive: true,
      hp: 100,
      armor: 60,
    },
    {
      id: 'b1',
      name: 'RAFA',
      team: 'blue',
      isPlayer: false,
      kills: 6,
      deaths: 4,
      assists: 7,
      headshots: 5,
      damageDealt: 950,
      alive: true,
      hp: 100,
      armor: 50,
    },
    {
      id: 'r1',
      name: 'KIKO',
      team: 'red',
      isPlayer: false,
      kills: 8,
      deaths: 5,
      assists: 1,
      headshots: 2,
      damageDealt: 1450,
      alive: true,
      hp: 100,
      armor: 50,
    },
  ]);

  assert.equal(awards.length, 4);
  assert.equal(awards.find((m) => m.id === 'mvp')?.winnerId, 'player');
  assert.equal(awards.find((m) => m.id === 'headhunter')?.winnerId, 'b1');
  assert.equal(awards.find((m) => m.id === 'playmaker')?.winnerId, 'b1');
  assert.equal(awards.find((m) => m.id === 'heavy_hitter')?.winnerId, 'r1');
});

test('raycastEnvironment returns surface normal and colliderId for directional wall impacts', () => {
  const floorHit = raycastEnvironment(
    { x: 0, y: 2.0, z: 42 },
    { x: 0, y: -1, z: 0 },
    10,
    STATIC_COLLIDERS,
  );
  assert.ok(floorHit !== null);
  assert.equal(floorHit.colliderId, 'floor');
  assert.deepEqual(floorHit.normal, { x: 0, y: 1, z: 0 });

  const wallHit = raycastEnvironment(
    { x: -21, y: 1.5, z: 10 },
    { x: -1, y: 0, z: 0 },
    10,
    STATIC_COLLIDERS,
  );
  assert.ok(wallHit !== null);
  assert.deepEqual(wallHit.normal, { x: 1, y: 0, z: 0 });
});

test('calculateSpatialAudio correctly attenuates distance, pans stereo direction, and muffles occluded sound', () => {
  const listenerPos = { x: 0, y: 1.6, z: 0 };
  const listenerYaw = 0; // Facing negative Z

  // Sound directly to the right (positive X)
  const soundRight = calculateSpatialAudio(listenerPos, listenerYaw, { x: 10, y: 1.6, z: 0 });
  assert.ok(soundRight.pan > 0.8, 'Sound to listener right pans heavily positive');
  assert.ok(soundRight.gain < 1.0 && soundRight.gain > 0.4);

  // Sound directly to the left (negative X)
  const soundLeft = calculateSpatialAudio(listenerPos, listenerYaw, { x: -10, y: 1.6, z: 0 });
  assert.ok(soundLeft.pan < -0.8, 'Sound to listener left pans heavily negative');

  // Occluded sound through solid barrier
  const unoccluded = calculateSpatialAudio(listenerPos, listenerYaw, { x: 0, y: 1.6, z: 20 }, 100, false);
  const occluded = calculateSpatialAudio(listenerPos, listenerYaw, { x: 0, y: 1.6, z: 20 }, 100, true);

  assert.ok(occluded.gain < unoccluded.gain, 'Occluded audio has lower gain');
  assert.ok(occluded.cutoffHz <= 880, 'Occluded audio has muffled low-pass frequency filter');
  assert.ok(occluded.echoSend > unoccluded.echoSend, 'Occluded audio receives higher reverberant reflection');
});

test('DEFAULT_LOADOUT contains valid tactical crosshair customization settings', () => {
  assert.equal(typeof DEFAULT_LOADOUT.crosshairColor, 'string');
  assert.ok(['green', 'cyan', 'red', 'yellow', 'white'].includes(DEFAULT_LOADOUT.crosshairColor));
  assert.ok(['small', 'normal', 'large', 'dot_only'].includes(DEFAULT_LOADOUT.crosshairSize));
  assert.equal(typeof DEFAULT_LOADOUT.crosshairDot, 'boolean');
});

test('bazuca blast damage falls off with distance from explosion centre', () => {
  assert.equal(BAZUCA_BLAST_RADIUS, 6.5);
  assert.equal(calculateDamageWithFalloff('bazuca', 0, false), 165);
  assert.equal(calculateDamageWithFalloff('bazuca', 1.8, false), 165);
  const mid = calculateDamageWithFalloff('bazuca', 3.5, false);
  const edge = calculateDamageWithFalloff('bazuca', 6.0, false);
  assert.ok(mid > edge && edge > 0, `mid=${mid} edge=${edge}`);
  assert.ok(mid >= 70 && mid <= 90);
  assert.ok(edge >= 15 && edge <= 30);
  assert.equal(calculateDamageWithFalloff('bazuca', BAZUCA_BLAST_RADIUS, false), 0);
  assert.equal(calculateDamageWithFalloff('bazuca', 20, false), 0);
  // Sem bónus de headshot em dano de área
  assert.equal(
    calculateDamageWithFalloff('bazuca', 2.5, true),
    calculateDamageWithFalloff('bazuca', 2.5, false),
  );
  // Dano próprio reduzido: centro não mata com colete cheio (58 antes do colete)
  const selfCentre = Math.round(165 * BAZUCA_SELF_DAMAGE_MULT);
  assert.ok(selfCentre >= 50 && selfCentre <= 62);
  // Mais forte que a granada no centro, raio semelhante
  assert.ok(WEAPONS.bazuca.damage > calculateGrenadeBlastDamage(0));
});

test('secret service passage is traversable, walled, and bot-routable on every map', async () => {
  const { generateTacticalMapLayout } = await import('./mapGenerator');
  const mapIds = ['bairro_urbano', 'complexo_industrial', 'labirinto_noturno', 'porto_docas', 'vila_abandonada'] as const;
  // Tunnel south -> hidden entry -> corridor -> north exit -> lane -> red gate
  const route: Array<[number, number]> = [
    [-29, 24], [-32, 20], [-35.4, 20], [-35.4, -26], [-35.4, -35.8], [-23.2, -33.4], [-17, -36],
  ];
  for (const mapId of mapIds) {
    const cols = generateTacticalMapLayout(42, mapId).props;
    let px = route[0][0];
    let pz = route[0][1];
    for (let i = 1; i < route.length; i++) {
      const [tx, tz] = route[i];
      const steps = Math.ceil(Math.hypot(tx - px, tz - pz) / 0.25);
      for (let k = 1; k <= steps; k++) {
        const x = px + ((tx - px) * k) / steps;
        const z = pz + ((tz - pz) * k) / steps;
        const r = resolveHorizontalCollision(x, z, 0, 1.78, 0.44, cols);
        assert.ok(
          Math.hypot(r.x - x, r.z - z) <= 0.45,
          `${mapId} secret route blocked near ${x.toFixed(1)},${z.toFixed(1)}`,
        );
      }
      px = tx;
      pz = tz;
    }
    // Corridor west wall and tunnel west wall (outside the entry) must block
    const westWall = resolveHorizontalCollision(SECRET_PASSAGE_DEF.minX - 0.2, 0, 0, 1.78, 0.44, cols);
    assert.ok(Math.abs(westWall.x - (SECRET_PASSAGE_DEF.minX - 0.2)) > 0.2, `${mapId} secret west wall must block`);
    const tunnelWall = resolveHorizontalCollision(-33.85, 10, 0, 1.78, 0.44, cols);
    assert.ok(Math.abs(tunnelWall.x - -33.85) > 0.2, `${mapId} tunnel west wall must block outside entry`);
    // Abandoned ruin waypoints stay open
    for (const [x, z] of [[38.6, 28.6], [39, -29]] as const) {
      const r = resolveHorizontalCollision(x, z, 0, 1.78, 0.44, cols);
      assert.equal(r.x, x, `${mapId} ruin ${x},${z} blocked`);
      assert.equal(r.z, z, `${mapId} ruin ${x},${z} blocked`);
    }
  }

  // Bot graph: secret route exists both ways and every waypoint is reachable
  const secretPath = computeWaypointPath('tunnel_south', 'secret_exit');
  assert.deepEqual(secretPath, ['secret_entry', 'secret_mid_s', 'secret_mid_n', 'secret_north', 'secret_exit']);
  const reversePath = computeWaypointPath('red_base', 'secret_entry');
  assert.ok(reversePath.includes('secret_exit') && reversePath[reversePath.length - 1] === 'secret_entry');
  const byId = new Map(WAYPOINTS.map((w) => [w.id, w]));
  const seen = new Set<string>(['blue_base']);
  const queue = ['blue_base'];
  while (queue.length > 0) {
    const cur = queue.pop()!;
    for (const n of byId.get(cur)!.neighbors) {
      if (!seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  assert.equal(seen.size, WAYPOINTS.length, 'every waypoint must be reachable from blue_base');
});

// ---------------------------------------------------------------------------
// IA dos bots: objetivos, memória, rádio verdadeiro, anti-preso, combate
// ---------------------------------------------------------------------------

function makeAiBot(overrides: Record<string, unknown> = {}) {
  return {
    id: 'blue_bot_0',
    name: 'RAFA',
    team: 'blue' as const,
    role: 'support' as const,
    x: 0,
    y: 0,
    z: 22,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    hp: 100,
    armor: 50,
    alive: true,
    respawnTimer: 0,
    weaponId: 'vk7' as const,
    ammoInMag: 60,
    isReloading: false,
    reloadTimer: 0,
    fireCooldown: 0,
    grenadeCooldown: 5,
    crouching: false,
    sprinting: false,
    lean: 0 as const,
    currentWaypointId: 'ave_south',
    targetWaypointId: 'ave_south',
    pathQueue: [] as string[],
    lastKnownEnemyPos: null as { x: number; y: number; z: number } | null,
    lastSeenEnemyTime: -100,
    lastSeenEnemyZone: '',
    targetEnemyId: null as string | null,
    targetAcquiredTime: -100,
    burstShotsLeft: 3,
    burstPauseTimer: 0,
    strafeSign: 1,
    strafeSwitchTimer: 1,
    underFireTimer: 0,
    radioCooldown: 0,
    footstepTimer: 0,
    kills: 0,
    deaths: 0,
    damageDealt: 0,
    ...overrides,
  };
}

test('bot goals are varied, role/lane based, coordinated and not omniscient', async () => {
  const { chooseBotGoal } = await import('./botAI');
  const enemyAtRedBase = [{ x: 0, y: 0, z: -44, alive: true }];

  // Support sem memória: patrulha variada, nunca vai à base inimiga exata
  // nem persegue sempre o waypoint do inimigo (sem omnisciência).
  const goals = new Set<string>();
  let enemyWaypointPicks = 0;
  for (let i = 0; i < 90; i++) {
    const bot = makeAiBot({ id: `blue_bot_${i % 4}` });
    const choice = chooseBotGoal(bot as never, enemyAtRedBase, [], 10);
    goals.add(choice.waypointId);
    if (choice.waypointId === 'ave_north' || choice.waypointId === 'red_base') enemyWaypointPicks++;
    assert.notEqual(choice.waypointId, 'red_base');
    assert.notEqual(choice.waypointId, 'blue_base');
  }
  assert.ok(goals.size >= 6, `objetivos pouco variados: ${[...goals].join(',')}`);
  assert.ok(enemyWaypointPicks < 35, 'support não deve perseguir a posição exata do inimigo');

  // Coordenação: objetivo já reclamado por colega é evitado.
  const claimed = ['bridge_center', 'tunnel_north', 'east_mid', 'ave_under_center'];
  for (let i = 0; i < 60; i++) {
    const bot = makeAiBot({ role: 'bridge' });
    const choice = chooseBotGoal(bot as never, enemyAtRedBase, [], 10, {
      teammates: claimed.map((goalWaypointId, k) => ({
        id: `mate_${k}`,
        x: 0,
        y: 0,
        z: 30,
        alive: true,
        goalWaypointId,
      })),
    });
    assert.ok(!claimed.includes(choice.waypointId), `objetivo reclamado escolhido: ${choice.waypointId}`);
  }

  // Flanker usa a passagem secreta ocasionalmente (extremo oposto), sem ser sempre.
  let secretPicks = 0;
  for (let i = 0; i < 140; i++) {
    const bot = makeAiBot({ role: 'flanker', x: -17, z: 36, currentWaypointId: 'blue_west_gate' });
    if (chooseBotGoal(bot as never, enemyAtRedBase, [], 10).waypointId === 'secret_exit') secretPicks++;
  }
  assert.ok(secretPicks >= 2 && secretPicks < 80, `secret_exit picks=${secretPicks}`);
  let secretPicksRed = 0;
  for (let i = 0; i < 140; i++) {
    const bot = makeAiBot({
      id: 'red_bot_1',
      team: 'red',
      role: 'flanker',
      x: -17,
      z: -36,
      yaw: Math.PI,
      currentWaypointId: 'red_west_gate',
    });
    if (chooseBotGoal(bot as never, [{ x: 0, y: 0, z: 44, alive: true }], [], 10).waypointId === 'secret_entry') {
      secretPicksRed++;
    }
  }
  assert.ok(secretPicksRed >= 2, `secret_entry picks=${secretPicksRed}`);

  // Dificuldade: reação/erro/turno escalam de forma justa.
  const rec = getDifficultyTuning('recruta');
  const tat = getDifficultyTuning('tatico');
  const vet = getDifficultyTuning('veterano');
  assert.ok(rec.aimError > tat.aimError && tat.aimError > vet.aimError);
  assert.ok(rec.turnRate < tat.turnRate && tat.turnRate < vet.turnRate);
  assert.ok(rec.fovDeg < tat.fovDeg && tat.fovDeg < vet.fovDeg);
});

test('bot radio announces exactly the route/goal the bot assumed', async () => {
  const { stepBotAI, assignSupportAction } = await import('./botAI');
  const byId = new Map(WAYPOINTS.map((w) => [w.id, w]));
  let radios = 0;
  for (const team of ['blue', 'red'] as const) {
    for (const role of ['flanker', 'bridge', 'breacher', 'support'] as const) {
      const bot = makeAiBot({
        id: `${team}_${role}`,
        team,
        role,
        x: 0,
        z: team === 'blue' ? 40 : -40,
        yaw: team === 'blue' ? 0 : Math.PI,
        currentWaypointId: team === 'blue' ? 'blue_base' : 'red_base',
        targetWaypointId: team === 'blue' ? 'blue_base' : 'red_base',
      }) as ReturnType<typeof makeAiBot> & Record<string, unknown>;
      for (let i = 0; i < 45; i++) {
        bot.goalWaypointId = undefined;
        bot.goalKind = undefined;
        bot.radioCooldown = 0;
        bot.lastRadioTime = -100;
        bot.pendingRadio = null;
        const res = stepBotAI(bot as never, 0.05, 20 + i, [], 'tatico', [], []);
        if (!res.radioText) continue;
        radios++;
        assert.ok(res.radioAction, `rádio sem ação: ${res.radioText}`);
        assert.equal(
          res.radioAction!.goalWaypointId,
          bot.goalWaypointId,
          `rádio "${res.radioText}" não corresponde ao objetivo ${String(bot.goalWaypointId)}`,
        );
        const routeIds = [bot.targetWaypointId, ...(bot.pathQueue as string[]), bot.goalWaypointId as string];
        const routeWps = routeIds.map((id) => byId.get(id)).filter(Boolean);
        if (res.radioText.includes('pela Ponte')) {
          assert.ok(routeWps.some((w) => w!.isBridge), `anunciou Ponte sem rota pela ponte: ${routeIds}`);
        }
        if (res.radioText.includes('pelo Túnel')) {
          assert.ok(routeWps.some((w) => w!.isTunnel), `anunciou Túnel sem rota pelo túnel: ${routeIds}`);
        }
        if (res.radioText.includes('subterrâneo')) {
          assert.ok(routeWps.some((w) => w!.isUnderpass), `anunciou subterrâneo sem rota: ${routeIds}`);
        }
        if (res.radioText.includes('flanco oeste')) {
          assert.ok(routeIds.some((id) => id.startsWith('secret_')), `flanco oeste sem passagem: ${routeIds}`);
        }
        const goal = byId.get(bot.goalWaypointId as string)!;
        if (res.radioText.includes('pela esquerda')) {
          assert.ok(team === 'blue' ? goal.x < -14 : goal.x > 20, `esquerda errada p/ ${team}: ${goal.id}`);
        }
        if (res.radioText.includes('pela direita')) {
          assert.ok(team === 'blue' ? goal.x > 20 : goal.x < -14, `direita errada p/ ${team}: ${goal.id}`);
        }
      }
    }
  }
  assert.ok(radios >= 10, `poucos rádios de objetivo recolhidos: ${radios}`);

  // Apoio chamado por rádio: objetivo real de cobertura, não o ponto exato.
  const helper = makeAiBot({ x: 18, z: 35 }) as ReturnType<typeof makeAiBot> & Record<string, unknown>;
  const assigned = assignSupportAction(helper as never, { x: 0, y: 0, z: 0 }, 30, 'support');
  assert.ok(assigned, 'colega livre deve aceitar apoio');
  assert.equal(helper.goalKind, 'support');
  assert.equal(assigned!.action.goalWaypointId, helper.goalWaypointId);
  const goalWp = byId.get(helper.goalWaypointId as string)!;
  const dFocus = Math.hypot(goalWp.x - 0, goalWp.z - 0);
  assert.ok(dFocus >= 5 && dFocus <= 26, `cobertura a ${dFocus}m do foco`);
  assert.ok(assigned!.text.includes(goalWp.zone), 'texto de apoio deve nomear a zona real');
});

test('bot memory: heard shots are investigated with uncertainty, then trail is lost', async () => {
  const { stepBotAI, notifyBotHeardShot, effectiveMemory } = await import('./botAI');
  const bot = makeAiBot() as ReturnType<typeof makeAiBot> & Record<string, unknown>;
  const heard = notifyBotHeardShot(bot as never, { x: 0, y: 0, z: -9 }, 'red', 10);
  assert.equal(heard, true);
  const memNow = effectiveMemory(bot as never, 10)!;
  const memLater = effectiveMemory(bot as never, 15)!;
  assert.ok(memLater.uncertainty > memNow.uncertainty, 'incerteza deve crescer sem ver o inimigo');
  assert.equal(effectiveMemory(bot as never, 30), null, 'memória antiga expira');

  const res = stepBotAI(bot as never, 0.05, 10.1, [], 'tatico', [], []);
  assert.equal(bot.goalKind, 'investigate');
  const byId = new Map(WAYPOINTS.map((w) => [w.id, w]));
  const goal = byId.get(bot.goalWaypointId as string)!;
  assert.ok(Math.hypot(goal.x - 0, goal.z - -9) <= memNow.uncertainty + 17);
  assert.ok(Math.hypot(res.moveDir.x, res.moveDir.z) > 0.5, 'investigar implica mexer-se');

  // Busca esgotada: limpa memória e volta a patrulhar (com pausa curta só).
  const searcher = makeAiBot({
    lastKnownEnemyPos: { x: 0, y: 0, z: 9 },
    lastSeenEnemyTime: 19,
    goalKind: 'search',
    goalWaypointId: 'ave_south',
    goalSetTime: 19.5,
    goalDeadline: 40,
    searchQueue: [],
  }) as ReturnType<typeof makeAiBot> & Record<string, unknown>;
  stepBotAI(searcher as never, 0.05, 20, [], 'tatico', [], []);
  assert.equal(searcher.lastKnownEnemyPos, null, 'rasto perdido limpa a memória');
  assert.notEqual(searcher.goalKind, 'search');
  let moved = false;
  for (let i = 0; i < 40 && !moved; i++) {
    const r = stepBotAI(searcher as never, 0.1, 20.1 + i * 0.1, [], 'tatico', [], []);
    if (Math.hypot(r.moveDir.x, r.moveDir.z) > 0.5) moved = true;
  }
  assert.ok(moved, 'depois da busca o bot volta a andar');
});

test('bot anti-stuck: no progress triggers escape and cover hold expires', async () => {
  const { stepBotAI, assignBotGoal } = await import('./botAI');
  const bot = makeAiBot({ radioCooldown: 99 }) as ReturnType<typeof makeAiBot> & Record<string, unknown>;
  assignBotGoal(bot as never, { waypointId: 'ave_north', kind: 'patrol' }, 10, { announce: false });
  const firstTarget = bot.targetWaypointId;
  let movingTicks = 0;
  let changed = false;
  for (let i = 0; i < 70; i++) {
    // Posição fixa = preso numa parede; a IA tem de reagir sozinha.
    const res = stepBotAI(bot as never, 0.1, 10.1 + i * 0.1, [], 'tatico', [], []);
    if (Math.hypot(res.moveDir.x, res.moveDir.z) > 0.5) movingTicks++;
    if (bot.targetWaypointId !== firstTarget || bot.goalWaypointId !== 'ave_north' || (bot.escapeStage as number) > 0) {
      changed = true;
    }
  }
  assert.ok(changed, 'sem progresso deve sidestep/replanear/trocar objetivo');
  assert.ok(movingTicks >= 55, `bot preso deve tentar mexer-se (${movingTicks}/70)`);

  const holder = makeAiBot({
    underFireTimer: 1.0,
    lastKnownEnemyPos: { x: 0, y: 0, z: -9 },
    lastSeenEnemyTime: 9.9,
    goalKind: 'cover',
    goalWaypointId: 'ave_south',
    goalSetTime: 10,
    goalDeadline: 40,
    radioCooldown: 99,
  }) as ReturnType<typeof makeAiBot> & Record<string, unknown>;
  let resumed = false;
  for (let i = 0; i < 50 && !resumed; i++) {
    const res = stepBotAI(holder as never, 0.1, 10.1 + i * 0.1, [], 'tatico', [], []);
    if (Math.hypot(res.moveDir.x, res.moveDir.z) > 0.5 && i > 2) resumed = true;
  }
  assert.ok(resumed, 'cobertura é pausa curta (peek), nunca acampamento');

  // Heal: espera uma vez pelo posto e depois reavalia (não fica parado).
  const healer = makeAiBot({
    hp: 45,
    goalKind: 'heal',
    goalWaypointId: 'ave_south',
    goalSetTime: 10,
    goalDeadline: 40,
    radioCooldown: 99,
  }) as ReturnType<typeof makeAiBot> & Record<string, unknown>;
  let healerMoved = false;
  for (let i = 0; i < 50 && !healerMoved; i++) {
    const res = stepBotAI(healer as never, 0.1, 10.1 + i * 0.1, [], 'tatico', [], HEALTH_STATIONS);
    if (Math.hypot(res.moveDir.x, res.moveDir.z) > 0.5 && i > 2) healerMoved = true;
  }
  assert.ok(healerMoved, 'bot ferido não fica parado à espera do posto');
});

test('bot perception: FOV, fair target priority, reaction time and friendly line', async () => {
  const { stepBotAI } = await import('./botAI');
  const tgt = (id: string, team: 'blue' | 'red', x: number, z: number) => ({
    id, x, y: 0, z, alive: true, crouching: false, team,
  });

  // Atrás, parado e silencioso: não vê (sem olhos na nuca).
  const blind = makeAiBot({ id: 'red_bot_0', team: 'red', x: 0, z: 0, yaw: Math.PI, radioCooldown: 99 });
  const blindRes = stepBotAI(blind as never, 0.05, 10, [tgt('player', 'blue', 0, -10)], 'tatico', [], []);
  assert.equal(blind.targetEnemyId, null);
  assert.equal(blindRes.wantsFire, false);

  // Prioridade justa: colega azul perto ganha ao jogador longe.
  const shooter = makeAiBot({ id: 'red_bot_0', team: 'red', x: 0, z: 0, yaw: Math.PI, radioCooldown: 99 });
  const first = stepBotAI(
    shooter as never, 0.05, 10,
    [tgt('player', 'blue', 0, 24), tgt('blue_bot_9', 'blue', 2, 9)],
    'tatico', [], [],
  );
  assert.equal(shooter.targetEnemyId, 'blue_bot_9');
  assert.equal(first.wantsFire, false, 'tempo de reação antes do primeiro tiro');
  const later = stepBotAI(
    shooter as never, 0.05, 10.9,
    [tgt('player', 'blue', 0, 24), tgt('blue_bot_9', 'blue', 2, 9)],
    'tatico', [], [],
  );
  assert.equal(later.wantsFire, true, 'depois da reação dispara contra quem vê');

  // Colega na linha de tiro: não dispara através dele.
  const careful = makeAiBot({ id: 'red_bot_0', team: 'red', x: 0, z: 0, yaw: Math.PI, radioCooldown: 99 });
  stepBotAI(careful as never, 0.05, 10, [tgt('player', 'blue', 0, 14), tgt('red_bot_9', 'red', 0, 7)], 'tatico', [], []);
  const blocked = stepBotAI(
    careful as never, 0.05, 11,
    [tgt('player', 'blue', 0, 14), tgt('red_bot_9', 'red', 0, 7)],
    'tatico', [], [],
  );
  assert.equal(blocked.wantsFire, false);
});

test('bot grenades are announced in the same tick and never onto teammates', async () => {
  const { stepBotAI } = await import('./botAI');
  const setup = () =>
    makeAiBot({
      x: -17,
      z: 18,
      yaw: 0,
      grenadeCooldown: 0,
      decisionTimer: 0,
      lastKnownEnemyPos: { x: -29, y: 0, z: 0 },
      lastSeenEnemyTime: 9,
      lastSeenEnemyZone: 'no Túnel',
      goalKind: 'investigate',
      goalWaypointId: 'tunnel_mid',
      goalSetTime: 10,
      goalDeadline: 30,
      targetWaypointId: 'tunnel_mid',
      radioCooldown: 99,
    }) as ReturnType<typeof makeAiBot> & Record<string, unknown>;

  let throws = 0;
  for (let i = 0; i < 90; i++) {
    const bot = setup();
    const res = stepBotAI(bot as never, 0.05, 10, [], 'tatico', [], []);
    if (res.wantsGrenade) {
      throws++;
      assert.ok(res.radioText?.includes('Granada'), 'granada sempre com aviso no mesmo tick');
      assert.equal(res.radioAction?.kind, 'grenade');
      assert.ok(res.grenadeTarget && Math.hypot(res.grenadeTarget.x - -29, res.grenadeTarget.z - 0) < 0.1);
    }
  }
  assert.ok(throws >= 1, 'bot deve por vezes granadar inimigo atrás de cobertura');

  for (let i = 0; i < 50; i++) {
    const bot = setup();
    const res = stepBotAI(
      bot as never, 0.05, 10,
      [{ id: 'blue_bot_9', x: -29, y: 0, z: 0, alive: true, crouching: false, team: 'blue' as const }],
      'tatico', [], [],
    );
    assert.equal(res.wantsGrenade, false, 'nunca granada para cima de colega');
  }
});

test('bot jumps occasionally under fire in the open, never bunny-hopping', async () => {
  const { stepBotAI } = await import('./botAI');
  let jumps = 0;
  for (let trial = 0; trial < 60; trial++) {
    const bot = makeAiBot({
      id: 'red_bot_0', team: 'red', x: 0, z: 0, yaw: Math.PI,
      underFireTimer: 1.2, radioCooldown: 99, decisionTimer: 0, jumpCooldown: 0,
    }) as ReturnType<typeof makeAiBot> & Record<string, unknown>;
    const enemy = [{ id: 'player', x: 0, y: 0, z: 16, alive: true, crouching: false, team: 'blue' as const }];
    const res = stepBotAI(bot as never, 0.05, 10, enemy, 'tatico', [], []);
    if (res.wantsJump) {
      jumps++;
      assert.ok((bot.jumpCooldown as number) >= 5, 'salto tem cooldown longo');
    }
  }
  assert.ok(jumps >= 1 && jumps < 40, `saltos=${jumps}/60 decisões`);
});

// --- Pickups / escudo / caixa mistério / cobertura / zoom ---
import {
  adsFovWithZoom,
  applyLayeredDamage,
  CENTER_HEALTH,
  CHEST_COOLDOWN_SEC,
  chooseCoverPeekSide,
  clampAdsZoom,
  coverPeekOffset,
  findCoverSurface,
  loadingProgressAt,
  tracerStartPoint,
  rollMysteryReward,
  SHIELD_MAX,
  SHIELD_PICKUP_AMOUNT,
} from './pickups';
import { SHIELD_PICKUPS } from './mapData';
import { generateTacticalMapLayout } from './mapGenerator';
import { MAP_CATALOG } from './mapConfigs';
import type { MapId } from './types';

test('escudo absorve antes do colete e da vida, sem ser vida 1:1', () => {
  const normal = applyLayeredDamage(50, 60, 100, 40, { armorRate: 0.45 });
  assert.equal(normal.shieldAbsorbed, 26); // 65% de 40
  assert.ok(normal.hpDamage < 14 && normal.hpDamage > 0);
  assert.equal(normal.shield, 24);
  const head = applyLayeredDamage(50, 60, 100, 40, { armorRate: 0.45, headshot: true });
  assert.equal(head.shieldAbsorbed, 16); // headshot fura mais o escudo
  assert.ok(head.hpDamage > normal.hpDamage);
  const boom = applyLayeredDamage(50, 60, 100, 40, { armorRate: 0.45, explosive: true });
  assert.equal(boom.shieldAbsorbed, 32); // explosão: escudo protege mais
  const noShield = applyLayeredDamage(0, 60, 100, 40, { armorRate: 0.45 });
  assert.equal(noShield.shieldAbsorbed, 0);
  assert.equal(noShield.armorAbsorbed, 18);
  assert.equal(noShield.hp, 100 - 22);
  const capped = applyLayeredDamage(5, 0, 100, 100, { armorRate: 0.45 });
  assert.equal(capped.shield, 0);
  assert.ok(capped.hp >= 0);
});

test('caixa mistério: raridades equilibradas, sem desbloqueios permanentes', () => {
  assert.equal(rollMysteryReward(0).rarity, 'comum');
  assert.equal(rollMysteryReward(0.54).rarity, 'comum');
  assert.equal(rollMysteryReward(0.55).rarity, 'raro');
  assert.equal(rollMysteryReward(0.84).rarity, 'raro');
  assert.equal(rollMysteryReward(0.85).rarity, 'epico');
  assert.equal(rollMysteryReward(0.969).rarity, 'epico');
  assert.equal(rollMysteryReward(0.97).rarity, 'lendario');
  assert.equal(rollMysteryReward(0.999).rarity, 'lendario');
  const epico = rollMysteryReward(0.9);
  assert.equal(epico.tempWeapon, 'scarh');
  assert.ok(epico.tempWeaponSec > 0);
  const lendario = rollMysteryReward(0.99);
  assert.equal(lendario.tempWeapon, 'bazuca');
  // Valor esperado de XP abaixo de um abate (45): não parte a economia.
  let ev = 0;
  for (let i = 0; i < 1000; i++) ev += rollMysteryReward(i / 1000).points;
  ev /= 1000;
  assert.ok(ev > 15 && ev < 40, `EV=${ev}`);
  assert.ok(CHEST_COOLDOWN_SEC >= 40);
});

test('vida central única no meio do mapa e escudos simétricos', () => {
  const central = HEALTH_STATIONS.filter((h) => h.central);
  assert.equal(central.length, 1);
  assert.equal(central[0].x, 0);
  assert.ok(Math.abs(central[0].z) < 3, 'no meio (z≈0), equidistante das bases');
  assert.ok(CENTER_HEALTH.heal >= 45 && CENTER_HEALTH.cooldownSec >= 15);
  assert.equal(SHIELD_PICKUPS.length, 2);
  assert.equal(SHIELD_PICKUPS[0].x, -SHIELD_PICKUPS[1].x);
  assert.equal(SHIELD_PICKUPS[0].z, -SHIELD_PICKUPS[1].z);
  assert.ok(SHIELD_PICKUP_AMOUNT < SHIELD_MAX);
});

test('pickups e spawns livres nos 5 mapas', () => {
  const mapIds = Object.keys(MAP_CATALOG) as MapId[];
  assert.equal(mapIds.length, 5);
  for (const mapId of mapIds) {
    const colliders = generateTacticalMapLayout(12345, mapId).props;
    const points = [
      ...BLUE_SPAWNS,
      ...RED_SPAWNS,
      ...HEALTH_STATIONS,
      ...MYSTERY_CHESTS,
      ...SHIELD_PICKUPS,
    ];
    for (const p of points) {
      const resolved = resolveHorizontalCollision(p.x, p.z, p.y, 1.78, 0.44, colliders);
      const drift = Math.hypot(resolved.x - p.x, resolved.z - p.z);
      assert.ok(drift < 0.05, `${mapId}: ponto (${p.x},${p.y},${p.z}) dentro de collider (drift ${drift})`);
    }
  }
});

test('cobertura GTA: encontra parede/caixa baixa e rejeita poste fino', () => {
  const wall = [{ id: 'wall', minX: -3, maxX: 3, minY: 0, maxY: 2.6, minZ: -1, maxZ: -0.6 }];
  const surf = findCoverSurface(0, 0, 0, 0, wall); // a olhar para -Z
  assert.ok(surf, 'parede à frente é cobertura');
  assert.equal(surf.low, false);
  assert.ok(Math.abs(surf.nz - 1) < 0.01);
  const crate = [{ id: 'crate', minX: -1, maxX: 1, minY: 0, maxY: 1.1, minZ: -1.4, maxZ: -0.6 }];
  const low = findCoverSurface(0, 0, 0, 0, crate);
  assert.ok(low && low.low, 'caixa de 1,1 m é cobertura baixa');
  const pole = [{ id: 'pole', minX: -0.15, maxX: 0.15, minY: 0, maxY: 3, minZ: -1, maxZ: -0.7 }];
  assert.equal(findCoverSurface(0, 0, 0, 0, pole), null, 'poste fino não é cobertura');
  const behind = [{ id: 'behind', minX: -3, maxX: 3, minY: 0, maxY: 2.6, minZ: 0.6, maxZ: 1 }];
  assert.ok(findCoverSurface(0, 0, 0, 0, behind), 'parede atrás conta: encostar de costas estilo GTA');
  const house = [{ id: 'house', minX: -4, maxX: 4, minY: 0, maxY: 6, minZ: -1, maxZ: -0.6 }];
  assert.ok(findCoverSurface(0, 0, 0, 0, house), 'parede alta de casa é cobertura');
  assert.equal(findCoverSurface(0, 0, 0, 0, []), null);
  // Bordas da face para o deslize GTA parar nos cantos (peek sem sair).
  assert.equal(surf.tMin, -3);
  assert.equal(surf.tMax, 3);
  assert.ok(Math.abs(surf.faceCoord - -0.6) < 0.01);
  // Contentor alto ao lado (face X): cobertura alta com tangente em Z.
  const container = [{ id: 'cont', minX: 0.6, maxX: 3, minY: 0, maxY: 2.6, minZ: -3, maxZ: 3 }];
  const side = findCoverSurface(0, 0, 0, -Math.PI / 2, container); // a olhar para +X
  assert.ok(side && !side.low, 'contentor é cobertura alta');
  assert.ok(Math.abs(side.nx + 1) < 0.01 && Math.abs(side.tz) > 0.99);
  assert.equal(side.tMin, -3);
  assert.equal(side.tMax, 3);
  // Botão contextual: longe da parede não há cobertura; histerese mantém
  // a mesma superfície até 1,95 m para o botão não piscar na fronteira.
  assert.equal(findCoverSurface(0, 0, 1.25, 0, wall), null, 'a 1,85 m ainda não aparece');
  assert.ok(findCoverSurface(0, 0, 1.25, 0, wall, 1.95), 'histerese mantém até 1,95 m');
  assert.equal(findCoverSurface(0, 0, 2.5, 0, wall, 1.95), null, 'longe desaparece');
});

test('cobertura: peek estável, câmara fora da cabeça e bala alinhada com a mira', () => {
  // Lado do peek: mira lateral clara manda; mira em frente usa canto próximo;
  // pequenas variações não invertem o lado (boneco não mexe sozinho).
  assert.equal(chooseCoverPeekSide(0.8, 3, 0.4, -1), 1);
  assert.equal(chooseCoverPeekSide(-0.8, 0.4, 3, 1), -1);
  assert.equal(chooseCoverPeekSide(0.1, 2.5, 0.6, 1), -1, 'canto negativo mais próximo');
  assert.equal(chooseCoverPeekSide(-0.1, 0.6, 2.5, -1), 1, 'canto positivo mais próximo');
  assert.equal(chooseCoverPeekSide(0.05, 1.0, 1.05, -1), -1, 'empate mantém lado atual');
  assert.equal(chooseCoverPeekSide(-0.2, 1.0, 1.05, 1), 1, 'variação pequena não inverte');
  // Offset do peek é inclinação limitada e proporcional, sem teleporte.
  assert.equal(coverPeekOffset(2, 0), 0);
  assert.ok(coverPeekOffset(2, 1) <= 0.62);
  assert.ok(coverPeekOffset(0.1, 1) >= 0.45);
  assert.ok(coverPeekOffset(0.5, 0.5) < coverPeekOffset(0.5, 1));
  // Câmara NUNCA atravessa a parede traseira (corredores): sem mínimo
  // forçado, fica antes da parede com margem (o motor sobe-a).
  assert.ok(cameraBackDistance(2.7, 0.4) <= 0.4 - 0.28 + 1e-9 || cameraBackDistance(2.7, 0.4) === 0.12);
  assert.ok(cameraBackDistance(3.6, 1.2) < 1.2, 'antes da parede traseira');
  assert.equal(cameraBackDistance(3.6, null), 3.6);
  assert.ok(Math.abs(cameraBackDistance(3.6, 2.0) - 1.72) < 1e-9);
  // Traçador nasce sobre a linha de tiro: colinear com origem->alvo.
  const origin = { x: 1, y: 1.56, z: 2 };
  const dir = { x: 0.6, y: 0.1, z: -0.79 };
  const start = tracerStartPoint(origin, dir, 0.8);
  const cross = {
    x: (start.y - origin.y) * dir.z - (start.z - origin.z) * dir.y,
    y: (start.z - origin.z) * dir.x - (start.x - origin.x) * dir.z,
    z: (start.x - origin.x) * dir.y - (start.y - origin.y) * dir.x,
  };
  assert.ok(Math.hypot(cross.x, cross.y, cross.z) < 1e-9, 'sem desvio lateral/vertical');
});

test('cobertura: deslize ao canto, tiro do peek, blind fire, lean e convergência', () => {
  // Distância ao canto nos dois lados/orientações da tangente.
  assert.equal(coverEdgeDistance(0, 1, 1, -3, 3), 3);
  assert.equal(coverEdgeDistance(0, 1, -1, -3, 3), 3);
  assert.equal(coverEdgeDistance(2.5, -1, 1, -3, 3), 5.5);
  assert.equal(coverEdgeDistance(2.5, -1, -1, -3, 3), 0.5);
  // Deslize controlado: teto de velocidade, abranda à chegada, pára no
  // inseto do canto e nunca inverte; bloqueado/manual não desliza.
  assert.equal(coverSlideSpeed(3), 2.4);
  assert.equal(coverSlideSpeed(3, { blindFire: true }), 3.1);
  assert.ok(coverSlideSpeed(0.8) < coverSlideSpeed(1.5));
  assert.ok(coverSlideSpeed(0.6) > 0 && coverSlideSpeed(0.6) < 0.5);
  assert.equal(coverSlideSpeed(0.5), 0, 'no canto pára');
  assert.equal(coverSlideSpeed(0.3), 0, 'passado o inseto não inverte');
  assert.equal(coverSlideSpeed(3, { blocked: true }), 0);
  assert.equal(coverSlideSpeed(3, { manualAlong: true }), 0, 'input manual manda');
  // Simulação do deslize a meio de parede alta: chega ao canto em
  // tempo finito, monotonicamente (sem oscilar de lado).
  let edge = 3;
  let prev = edge;
  for (let t = 0; t < 3 && edge > 0.52; t += 1 / 60) {
    edge -= coverSlideSpeed(edge) / 60;
    assert.ok(edge <= prev + 1e-9, 'monotónico até ao canto');
    prev = edge;
  }
  assert.ok(edge <= 0.52, `chegou ao canto (edge=${edge})`);
  // Tiro do peek nos primeiros ~0,2 s: perto do canto a origem já passa
  // o canto mesmo com a animação a meio; a meio da parede não teleporta.
  assert.ok(coverPeekShotOffset(0.5, coverPeekOffset(0.5, 0.2)) > 0.5, 'origem passa o canto');
  assert.ok(coverPeekShotOffset(0.7, 0.1) > 0.7);
  assert.equal(coverPeekShotOffset(3, 0.1), 0.1, 'meio da parede: sem teleporte');
  assert.ok(coverPeekShotOffset(0.5, 0.62) >= 0.62, 'nunca recua a origem animada');
  // Blind fire só com a arma já passada do canto.
  assert.equal(blindFireClear(3), false);
  assert.equal(blindFireClear(0.56), false);
  assert.equal(blindFireClear(0.55), true);
  assert.equal(blindFireClear(0.5), true);
  // Lean seguro: parede lateral trava olho e tiro no mesmo valor.
  assert.equal(safeLeanOffset(0.54, null), 0.54);
  assert.ok(Math.abs(safeLeanOffset(0.54, 0.5) - 0.32) < 1e-9, 'pára 0,18 m antes da parede');
  assert.equal(safeLeanOffset(0.54, 0.1), 0, 'parede colada: sem lean');
  assert.ok(Math.abs(safeLeanOffset(-0.54, 0.5) + 0.32) < 1e-9);
  assert.equal(safeLeanOffset(2, null), 0.54, 'teto do lean');
  // Convergência 3.ª pessoa: alvo sob a mira real da câmara; impactos
  // entre câmara e arma ignorados; tiro passa pelo ponto da mira.
  const cam = { x: 0.62, y: 1.7, z: 3 };
  const origin = { x: 0, y: 1.56, z: 0 };
  const crosshair = { x: 0, y: 0, z: -1 };
  const camToOrigin = Math.hypot(origin.x - cam.x, origin.y - cam.y, origin.z - cam.z);
  assert.equal(crosshairTargetDistance(camToOrigin, 1.2, [null], 80), null, 'parede atrás do jogador ignorada');
  assert.equal(crosshairTargetDistance(camToOrigin, 20, [8, null], 80), 8, 'inimigo sob a mira manda');
  assert.equal(crosshairTargetDistance(camToOrigin, 6, [8], 80), 6, 'parede à frente oclui');
  const dir = convergeShotDirection(origin, cam, crosshair, 8, { x: 0, y: 0, z: -1 }, 80);
  // Ponto da mira a 8 m da câmara: (0.62, 1.7, -5). O tiro da origem
  // tem de passar por ele (colinear origem->ponto).
  const target = { x: 0.62, y: 1.7, z: -5 };
  const toTarget = { x: target.x - origin.x, y: target.y - origin.y, z: target.z - origin.z };
  const tl = Math.hypot(toTarget.x, toTarget.y, toTarget.z);
  assert.ok(Math.abs(dir.x - toTarget.x / tl) < 1e-9);
  assert.ok(Math.abs(dir.y - toTarget.y / tl) < 1e-9);
  assert.ok(Math.abs(dir.z - toTarget.z / tl) < 1e-9);
  // Sem alvo: converge ao alcance, quase paralelo à mira.
  const far = convergeShotDirection(origin, cam, crosshair, null, { x: 0, y: 0, z: -1 }, 80);
  assert.ok(far.z < -0.99 && Math.abs(far.x) < 0.02);
  // Alvo colado/atrás da origem: cai para a direção de mira, sem tiro lateral.
  const close = convergeShotDirection(origin, cam, crosshair, camToOrigin + 0.3, { x: 0, y: 0, z: -1 }, 80);
  assert.ok(close.z < -0.9, `fallback estável (${close.x},${close.y},${close.z})`);
});

test('loading inicial preenche suave de 0 a 100 sem saltos nem começar a meio', () => {
  assert.equal(loadingProgressAt(0, 1400), 0);
  assert.equal(loadingProgressAt(-50, 1400), 0);
  assert.equal(loadingProgressAt(1400, 1400), 100);
  assert.equal(loadingProgressAt(9999, 1400), 100);
  let prev = 0;
  for (let t = 0; t <= 1400; t += 16) {
    const v = loadingProgressAt(t, 1400);
    assert.ok(v >= prev, `monotónico em ${t}ms`);
    assert.ok(v - prev < 3, `sem salto brusco em ${t}ms: ${prev}->${v}`);
    prev = v;
  }
  assert.ok(loadingProgressAt(700, 1400) > 40 && loadingProgressAt(700, 1400) < 60);
});

test('zoom ADS limitado e FOV coerente', () => {
  assert.equal(clampAdsZoom(0.2), 0.8);
  assert.equal(clampAdsZoom(9), 1.5);
  assert.equal(clampAdsZoom(1.26), 1.3);
  assert.ok(adsFovWithZoom(50, 1.5) < adsFovWithZoom(50, 1));
  assert.ok(adsFovWithZoom(50, 0.8) > 50);
  assert.ok(adsFovWithZoom(12, 1.5) >= 10);
});

test('saltar para cima de caixa assenta no topo, sem snap ao lado/por baixo', () => {
  const crate = [{ id: 'crate', minX: -1, maxX: 1, minY: 0, maxY: 1.1, minZ: -1, maxZ: 1 }];
  const onTop = resolveFloorAndCeiling(0, 0, 1.35, crate);
  assert.equal(onTop.floorY, 1.1);
  const beside = resolveFloorAndCeiling(1.6, 0, 0, crate);
  assert.equal(beside.floorY, 0);
  const under = resolveFloorAndCeiling(0, 0, 0, crate);
  assert.equal(under.floorY, 0, 'por baixo não faz snap para o topo');
});

test('sobrevivência: ondas progressivas com tetos (pool, total, HP, bónus)', () => {
  const w1 = survivalWaveConfig(1);
  assert.equal(w1.totalEnemies, 4);
  assert.equal(w1.maxSimultaneous, 4);
  assert.equal(w1.enemyHp, 100);
  let prev = w1;
  for (let w = 2; w <= 30; w++) {
    const cfg = survivalWaveConfig(w);
    assert.ok(cfg.totalEnemies >= prev.totalEnemies, `total onda ${w}`);
    assert.ok(cfg.maxSimultaneous >= prev.maxSimultaneous, `simultâneos onda ${w}`);
    assert.ok(cfg.enemyHp >= prev.enemyHp && cfg.enemyArmor >= prev.enemyArmor, `HP/colete onda ${w}`);
    assert.ok(cfg.maxSimultaneous <= SURVIVAL_POOL_SIZE, 'nunca acima do pool de rigs');
    assert.ok(cfg.totalEnemies <= 30 && cfg.enemyHp <= 170 && cfg.enemyArmor <= 90, 'tetos tardios');
    assert.ok(cfg.spawnIntervalSec >= 1.2 && cfg.waveClearBonus <= 100, 'intervalo/bónus com teto');
    prev = cfg;
  }
  assert.equal(survivalWaveConfig(0).wave, 1, 'onda inválida cai para 1');
  assert.equal(survivalWaveConfig(3).totalEnemies, 8);
  assert.ok(survivalWaveConfig(9).maxSimultaneous === SURVIVAL_POOL_SIZE);
});

test('sobrevivência: armas escalam por onda sem bazuca para bots', () => {
  for (let i = 0; i < 12; i++) {
    assert.ok(['vk7', 'mpx9'].includes(survivalWeaponForSpawn(1, i)), 'onda 1 só armas base');
    assert.notEqual(survivalWeaponForSpawn(12, i), 'bazuca');
  }
  assert.equal(survivalWeaponForSpawn(3, 2), 'scarh');
  assert.equal(survivalWeaponForSpawn(4, 3), 'm870');
  assert.equal(survivalWeaponForSpawn(5, 4), 'awpx');
  assert.equal(survivalWeaponForSpawn(5, 0), 'vk7');
});

test('sobrevivência: economia abaixo do 4v4 e onda limpa só sem vivos/fila', () => {
  // 4v4 paga 45/70/60; sobrevivência tem de pagar menos por abate.
  assert.equal(survivalKillPoints(false, false), 30);
  assert.equal(survivalKillPoints(true, false), 45);
  assert.equal(survivalKillPoints(false, true), 40);
  assert.equal(survivalEnduranceBonus(0), 0);
  assert.equal(survivalEnduranceBonus(3), 60);
  assert.equal(survivalEnduranceBonus(99), 150, 'bónus final com teto');
  assert.equal(isSurvivalWaveCleared(0, 0, 0), false, 'antes da onda 1 não está limpa');
  assert.equal(isSurvivalWaveCleared(2, 1, 0), false);
  assert.equal(isSurvivalWaveCleared(2, 0, 3), false, 'fila de entrada conta');
  assert.equal(isSurvivalWaveCleared(2, 0, 0), true);
});

test('cobertura: corpo protegido atrás do canto, olho/arma espreitam', () => {
  // No inseto do canto (edge=0,5) o centro do corpo fica ≥0,30 m atrás
  // da esquina — nunca exposto de costas ao lado da parede.
  for (const edge of [0.5, 0.6, 0.9, 2, 5]) {
    const body = coverBodyPeekOffset(edge, 1);
    assert.ok(edge - body >= 0.3 - 1e-9, `edge=${edge} body=${body}`);
    assert.ok(body <= 0.34, 'inclinação do tronco limitada');
  }
  assert.equal(coverBodyPeekOffset(0.5, 0), 0, 'escondido não desloca');
  assert.ok(coverBodyPeekOffset(0.5, 0.5) < coverBodyPeekOffset(0.5, 1), 'proporcional ao peek');
  // Olho passa o canto no peek completo perto da esquina.
  assert.ok(coverEyePeekOffset(0.5, 1) > 0.5, 'olho passado do canto');
  assert.ok(coverEyePeekOffset(0.5, 1) <= 0.72);
  assert.equal(coverEyePeekOffset(3, 0), 0);
  // Tiro ADS só livre com origem passada do canto; meio da parede espera.
  assert.equal(coverPeekShotClear(3), false);
  assert.equal(coverPeekShotClear(0.9), false);
  assert.equal(coverPeekShotClear(0.6), true);
  assert.equal(coverPeekShotClear(0.5), true);
  // Coordenada travada na face; face estreita centra sem sair.
  assert.equal(clampCoverTangentCoord(10, -3, 3), 2.5);
  assert.equal(clampCoverTangentCoord(-10, -3, 3), -2.5);
  assert.equal(clampCoverTangentCoord(0.4, -0.4, 0.4), 0, 'face de 0,8 m centra');
  assert.equal(clampCoverTangentCoord(1, -3, 3), 1);
});

test('cobertura: arma nunca vertical, rig square escondido e para a mira no peek', () => {
  // Clearance bruta ~1 encostado à parede: escondido só toque diagonal,
  // peek/blind zero (arma à frente/lateral, nunca vertical/atravessada).
  assert.ok(coverWeaponClearance(1, true, 0, 0) <= 0.1);
  assert.equal(coverWeaponClearance(1, true, 1, 0), 0);
  assert.equal(coverWeaponClearance(1, true, 0, 1), 0);
  assert.ok(coverWeaponClearance(1, true, 0.3, 0) < 0.1);
  assert.equal(coverWeaponClearance(0.8, false, 0, 0), 0.8, 'fora de cobertura intacto');
  // Yaw do rig: escondido costas à parede mesmo a mirar através dela;
  // peek completo roda para a mira; wrap correto.
  const coverYaw = 0; // costas à parede a sul, a olhar para +Z... (normal +Z)
  assert.ok(Math.abs(coverRigYaw(coverYaw, Math.PI, 0, 0)) < 0.2, 'escondido square');
  assert.ok(Math.abs(coverRigYaw(coverYaw, Math.PI / 2, 1, 0) - Math.PI / 2) < 1e-9, 'peek para a mira');
  assert.ok(Math.abs(coverRigYaw(coverYaw, -Math.PI / 2, 0, 1) + Math.PI / 2) < 1e-9, 'blind lateral');
  const wrapped = coverRigYaw(3.0, -3.0, 1, 0);
  assert.ok(Math.abs(Math.sin(wrapped) - Math.sin(-3.0)) < 1e-9, 'wrap de ângulo');
});

test('cobertura: câmara fora da parede/cabeça, lado do peek, vê o canto', () => {
  // Parede a norte do jogador: normal (0,1) para o jogador, tangente (1,0).
  const hidden = coverCameraOffset(0, 1, 1, 0, 1, 0, true, -1);
  assert.ok(hidden.z > 2.4, 'atrás na normal, fora da parede');
  assert.ok(hidden.x > 0.4, 'deslocada para o lado do peek');
  assert.ok(hidden.y > 1.9, 'acima da cabeça escondido: vê canto/inimigos');
  assert.equal(hidden.weight, 1, 'mirar através da parede usa formação de cobertura');
  const peek = coverCameraOffset(0, 1, 1, 0, -1, 1, false, 0);
  assert.ok(peek.x < 0, 'peek esquerdo desloca a câmara para a esquerda');
  assert.ok(peek.y < hidden.y, 'ao espreitar baixa para o ombro');
  assert.ok(Math.hypot(peek.x, peek.z) > 1.55, 'fora da cabeça');
  const outward = coverCameraOffset(0, 1, 1, 0, 1, 0, false, 1);
  assert.equal(outward.weight, 0, 'mirar para fora devolve câmara normal');
});

test('cobertura: os DOIS cantos disparam — troca de lado, boca simétrica e livre', () => {
  // Troca deliberada de canto com histerese: variação pequena não
  // inverte; mirar/deslizar claramente para o outro lado troca.
  assert.equal(coverPeekSideSwitch(1, -0.2), 1, 'variação pequena mantém');
  assert.equal(coverPeekSideSwitch(-1, 0.2), -1, 'variação pequena mantém');
  assert.equal(coverPeekSideSwitch(1, -0.8), -1, 'mirar para o outro canto troca');
  assert.equal(coverPeekSideSwitch(-1, 0.8), 1, 'mirar para o outro canto troca');
  assert.equal(coverPeekSideSwitch(1, 0, -0.9), -1, 'deslizar forte troca');
  assert.equal(coverPeekSideSwitch(-1, 0, 0.9), 1, 'deslizar forte troca');
  assert.equal(coverPeekSideSwitch(1, 0.9), 1, 'mirar para o mesmo lado mantém');
  // Mira lateral moderada já escolhe o lado da mira (não o canto próximo).
  assert.equal(chooseCoverPeekSide(0.25, 0.5, 3, -1), 1);
  assert.equal(chooseCoverPeekSide(-0.25, 3, 0.5, 1), -1);

  // Nas 4 orientações de parede e nos 2 cantos: corpo protegido atrás
  // da esquina, olho e boca da arma passados do canto com a MESMA
  // margem (espelho exato — antes o ombro direito fixo recolhia a
  // boca num dos lados e o tiro batia na cobertura/inclinava).
  const normals = [
    { nx: 0, nz: 1 }, { nx: 0, nz: -1 }, { nx: 1, nz: 0 }, { nx: -1, nz: 0 },
  ];
  for (const { nx, nz } of normals) {
    const tx = -nz;
    const tz = nx;
    const tMin = -3;
    const tMax = 3;
    for (const side of [1, -1] as const) {
      const tSign = nx !== 0 ? tz : tx;
      const cornerCoord = side * tSign > 0 ? tMax : tMin;
      const cornerX = nx !== 0 ? -nx * 0.6 : cornerCoord;
      const cornerZ = nz !== 0 ? -nz * 0.6 : cornerCoord;
      // Corpo no inseto do canto, 0,46 m atrás da face.
      const bodyT = cornerCoord - side * tSign * 0.5;
      const body = {
        x: (nx !== 0 ? -nx * 0.6 + nx * 0.46 : bodyT),
        y: 0,
        z: (nz !== 0 ? -nz * 0.6 + nz * 0.46 : bodyT),
      };
      const edge = coverEdgeDistance(nx !== 0 ? body.z : body.x, tSign, side, tMin, tMax);
      assert.ok(Math.abs(edge - 0.5) < 1e-9, `inseto n=(${nx},${nz}) lado=${side}`);
      assert.ok(edge - coverBodyPeekOffset(edge, 1) >= 0.3, 'corpo protegido atrás do canto');
      // Mirar para fora, quase perpendicular (pior caso p/ a boca).
      const aim = { x: -nx, y: 0, z: -nz };
      const eyeOff = coverPeekShotOffset(edge, coverEyePeekOffset(edge, 1)) * side;
      const eye = { x: body.x + tx * eyeOff, y: 1.56, z: body.z + tz * eyeOff };
      const muzzle = ensureCoverMuzzleClear(
        coverMuzzlePoint(eye, tx, tz, side, aim, 0.1, 0.13, 0.55),
        cornerX, cornerZ, tx, tz, side,
      );
      const beyond = (muzzle.x - cornerX) * tx * side + (muzzle.z - cornerZ) * tz * side;
      assert.ok(beyond >= 0.18 - 1e-9, `boca passada do canto n=(${nx},${nz}) lado=${side}: ${beyond}`);
      // Bala boca->alvo à frente: não cruza a face da cobertura.
      const target = { x: muzzle.x + aim.x * 10, y: 1.5, z: muzzle.z + aim.z * 10 };
      const dir = shotDirectionFromMuzzle(muzzle, target, aim);
      assert.ok(dir.x * -nx + dir.z * -nz > 0.98, 'tiro direito para a frente, sem inclinar');
      // Sinal relativo espelha entre cantos.
      const rightX = -aim.z;
      const rightZ = aim.x;
      const rel = coverPeekRelativeSign(tx, tz, side, rightX, rightZ);
      assert.equal(rel, coverPeekRelativeSign(tx, tz, side === 1 ? -1 : 1, rightX, rightZ) === 1 ? -1 : 1);
    }
  }
});

test('tiro nasce na boca da arma e vai ao ponto da mira sem desviar', () => {
  const eye = { x: 0, y: 1.56, z: 0 };
  const aim = { x: 0, y: 0, z: -1 };
  const muzzle = muzzlePoint(eye, 1, 0, aim, 0.24, 0.16, 0.78);
  assert.ok(muzzle.x > 0.2 && muzzle.y < eye.y && muzzle.z < -0.7, 'ombro direito, abaixo do olho, à frente');
  // Alvo sob a mira a 8 m: direção boca->alvo passa exatamente por ele.
  const target = { x: 0.62, y: 1.7, z: -5 };
  const dir = shotDirectionFromMuzzle(muzzle, target, aim);
  const toTarget = { x: target.x - muzzle.x, y: target.y - muzzle.y, z: target.z - muzzle.z };
  const tl = Math.hypot(toTarget.x, toTarget.y, toTarget.z);
  assert.ok(Math.abs(dir.x - toTarget.x / tl) < 1e-9);
  assert.ok(Math.abs(dir.y - toTarget.y / tl) < 1e-9);
  assert.ok(Math.abs(dir.z - toTarget.z / tl) < 1e-9);
  // Traçador boca->impacto colinear com a direção da bala (cross ~0).
  const impact = { x: muzzle.x + dir.x * 6, y: muzzle.y + dir.y * 6, z: muzzle.z + dir.z * 6 };
  const cross = {
    x: (impact.y - muzzle.y) * dir.z - (impact.z - muzzle.z) * dir.y,
    y: (impact.z - muzzle.z) * dir.x - (impact.x - muzzle.x) * dir.z,
    z: (impact.x - muzzle.x) * dir.y - (impact.y - muzzle.y) * dir.x,
  };
  assert.ok(Math.hypot(cross.x, cross.y, cross.z) < 1e-9, 'sem desvio lateral/vertical');
  // Alvo colado/atrás da boca: cai para a direção de mira, sem tiro lateral.
  const close = shotDirectionFromMuzzle(muzzle, { x: muzzle.x, y: muzzle.y, z: muzzle.z + 2 }, aim);
  assert.ok(close.z < -0.99);
});

test('1.ª pessoa: braços/arma proporcionais, centro livre, ADS centrado sem cortes', () => {
  const hipP = viewmodelLayout({ portrait: true, ads: false });
  const hipL = viewmodelLayout({ portrait: false, ads: false });
  assert.ok(hipP.scale >= 0.8, `escala proporcional (${hipP.scale}), não 0,47`);
  assert.ok(hipP.x > 0.08 && hipP.y < -0.12, 'anca à direita/baixo: centro livre');
  assert.ok(hipL.x > hipP.x, 'landscape mais ao lado');
  assert.ok(hipP.z > -0.65, 'arma perto, não afastada');
  // Culatra mais longa (z local 0,49) à frente do near plane: sem cortes.
  assert.ok(hipP.z + hipP.scale * 0.49 < -0.12, 'culatra fora do near plane');
  const ads = viewmodelLayout({ portrait: true, ads: true, adsFovRatio: 0.64 });
  assert.equal(ads.x, 0, 'ADS centrado');
  assert.ok(Math.abs(ads.y + ads.scale * 0.095) < 1e-9, 'mira exatamente no centro');
  assert.ok(ads.scale > 0.65, 'ADS mantém proporção das mãos/braços');
  assert.ok(ads.z + ads.scale * 0.49 < -0.12, 'ADS sem cortes');
  const zoomed = viewmodelLayout({ portrait: false, ads: true, adsFovRatio: 0.41 });
  assert.ok(Math.abs(zoomed.y + zoomed.scale * 0.095) < 1e-9, 'mira centrada a qualquer zoom');
  assert.ok(zoomed.scale > 0.55, 'zoom não encolhe os braços a palitos');
  const clear = viewmodelLayout({ portrait: true, ads: false, clearance: 1 });
  assert.ok(clear.y > hipP.y && clear.z > hipP.z, 'junto a parede levanta/recua um toque');
});


test('faca grátis: leve/pesado/costas letal, sem munição', () => {
  assert.equal(WEAPONS.faca.unlockCost, 0);
  assert.ok(DEFAULT_LOADOUT.unlockedWeapons.includes('faca'));
  // Vítima a olhar para -Z (yaw 0): frente z-1, costas z+1, lado x+1.
  assert.deepEqual(knifeDamage(false, 0, 0, -1, 0, 0), { damage: 55, backstab: false });
  assert.deepEqual(knifeDamage(true, 0, 0, -1, 0, 0), { damage: 85, backstab: false });
  assert.deepEqual(knifeDamage(false, 0, 1, 0, 0, 0), { damage: 55, backstab: false });
  const back = knifeDamage(false, 0, 0, 1, 0, 0);
  assert.equal(back.backstab, true);
  assert.equal(back.damage, KNIFE_BACKSTAB_DAMAGE);
  assert.ok(back.damage >= 100, 'costas mata mesmo com colete típico');
  assert.equal(calculateDamageWithFalloff('faca', 2, false), 55);
  assert.equal(calculateDamageWithFalloff('faca', 30, false), 0);
});

test('personagens novos grátis com imagem; personalização livre sanitizada', () => {
  for (const id of ['alien_zorvax', 'robo_nucleo9', 'peixe_barbatanas'] as const) {
    assert.equal(SOLDIER_CHARACTERS[id].cost, 0, id);
    assert.ok(SOLDIER_CHARACTERS[id].free, id);
    assert.ok(SOLDIER_CHARACTERS[id].image, `${id} tem imagem no menu`);
    assert.ok(FREE_CHARACTER_IDS.includes(id));
    assert.ok(DEFAULT_LOADOUT.unlockedCharacters.includes(id));
  }
  const custom = sanitizeCustomAppearance({
    bodyColor: '#12AB34', accentColor: 'vermelho', faceColor: '#65a30d',
    faceStyle: 'sorriso', bodyStyle: 'robusto', accessory: 'antenas',
  });
  assert.equal(custom.bodyColor, '#12ab34', 'cor livre qualquer #rrggbb');
  assert.equal(custom.accentColor, '#fbbf24', 'cor inválida cai no padrão');
  assert.equal(custom.faceStyle, 'sorriso');
  assert.equal(custom.bodyStyle, 'robusto');
  assert.equal(sanitizeCustomAppearance({ faceStyle: 'x', accessory: 'y' }).faceStyle, 'normal');
  assert.ok(DEFAULT_LOADOUT.botCustomAppearance, 'bots da equipa personalizáveis');
});

test('economia: online +18% e mais itens; offline alcançável', () => {
  assert.equal(onlinePrice(0), 0);
  assert.ok(onlinePrice(1000) > 1000 && onlinePrice(1000) <= 1250, 'um pouco mais caro');
  assert.equal(onlinePrice(1800), 2130);
  const exclusives = [
    ...Object.values(OUTFIT_STYLES), ...Object.values(HEADGEAR_STYLES),
    ...Object.values(SOLDIER_CAMOS), ...Object.values(WEAPON_SKINS),
  ].filter((i) => i.onlineOnly);
  assert.ok(exclusives.length >= 5, 'loja online tem mais itens');
  // Loop satisfatório nos dois modos, nenhum impossível:
  assert.equal(killRewardBase(false, 'VK-7'), 45);
  assert.equal(killRewardBase(true, 'VK-7'), 70);
  assert.equal(killRewardBase(false, 'FACA'), 80);
  assert.ok(matchEndRewardBase('loss') > 0, 'derrota também paga');
  assert.equal(rewardPoints(100, true), 125, 'online +25% recompensas');
  assert.ok(rewardPoints(100, true) / onlinePrice(100) > 1, 'online progride apesar dos +18%');
  // Partida típica offline: 6 abates + 2 assistências + derrota.
  const typical = 6 * 45 + 2 * 20 + matchEndRewardBase('loss');
  assert.ok(typical >= 380 && typical <= 450, `típica ${typical}`);
  // Boa: 9 abates (2 headshots) + vitória + medalha média.
  const good = 7 * 45 + 2 * 70 + matchEndRewardBase('win') + 55;
  assert.ok(DEFAULT_LOADOUT.tacticalPoints + good * 3 >= WEAPONS.mpx9.unlockCost, 'MPX em 3 partidas boas');
  assert.ok(DEFAULT_LOADOUT.tacticalPoints + typical * 4 >= WEAPONS.mpx9.unlockCost, 'MPX em 4 típicas');
  assert.ok(DEFAULT_LOADOUT.tacticalPoints + good * 9 >= WEAPONS.bazuca.unlockCost, 'bazuca em 9 boas');
  assert.ok(DEFAULT_LOADOUT.tacticalPoints + typical * 15 >= WEAPONS.bazuca.unlockCost, 'bazuca em 15 típicas');
});
