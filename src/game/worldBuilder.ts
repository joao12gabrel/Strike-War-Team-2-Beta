import * as THREE from 'three';
import {
  BRIDGE_DEF,
  HEALTH_STATIONS,
  HOUSES,
  MYSTERY_CHESTS,
  PROPS,
  SHIELD_PICKUPS,
  RAMPS,
  ROOFTOPS,
  SECRET_PASSAGE_DEF,
  TUNNEL_DEF,
  UNDERPASS_DEF,
} from './mapData';
import { buildBlenderProp } from './blenderProps';
import type { MapId } from './mapConfigs';
import { getMapStructures, type MapStructureDef } from './mapGenerator';
import { createBrickWallMaterial, type MaterialBank } from './proceduralMaterials';

export interface HealthStationVisualHandle {
  id: string;
  crossGroup: THREE.Group;
  ringMat: THREE.MeshStandardMaterial;
  crossMat: THREE.MeshStandardMaterial;
  /** Farol vertical (só posto central; null nos laterais). */
  beamMat: THREE.MeshBasicMaterial | null;
  central: boolean;
}

export interface ShieldPickupVisualHandle {
  id: string;
  group: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshStandardMaterial;
  beamMat: THREE.MeshBasicMaterial;
}

export interface MysteryChestVisualHandle {
  id: string;
  lidPivot: THREE.Group;
  diamondMesh: THREE.Mesh;
  glowMat: THREE.MeshStandardMaterial;
  beaconMat: THREE.MeshStandardMaterial;
}

export interface WorldVisuals {
  healthStations: HealthStationVisualHandle[];
  mysteryChests: MysteryChestVisualHandle[];
  shieldPickups: ShieldPickupVisualHandle[];
  dispose: () => void;
}

function buildCompositeCar(
  colorHex: number,
  mats: MaterialBank,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const car = new THREE.Group();
  // Clean car paint (no map): the shared corrugated texture is real
  // ribbed steel now, which belongs on containers/cladding, not bodywork.
  const paintMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.32,
    metalness: 0.35,
    envMapIntensity: 0.9,
  });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.58, 4.15), paintMat);
  chassis.position.y = 0.52;
  chassis.castShadow = true;
  chassis.receiveShadow = true;

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.56, 2.05), paintMat);
  cabin.position.set(0, 1.06, 0.15);
  cabin.castShadow = true;

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.44, 0.08), mats.glass);
  windshield.position.set(0, 1.04, -0.88);
  windshield.rotation.x = -0.35;

  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.42, 0.08), mats.glass);
  rearGlass.position.set(0, 1.04, 1.18);
  rearGlass.rotation.x = 0.32;

  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.22, 0.16), mats.metalDark);
  bumperF.position.set(0, 0.34, -2.08);
  const bumperR = bumperF.clone();
  bumperR.position.z = 2.08;

  const headlightMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.6 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.5 });
  disposables.push(paintMat, headlightMat, tailMat);
  for (const sx of [-0.65, 0.65]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.06), headlightMat);
    hl.position.set(sx, 0.55, -2.08);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.06), tailMat);
    tl.position.set(sx, 0.55, 2.08);
    car.add(hl, tl);
  }

  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  disposables.push(wheelGeo);
  const wheelPositions: Array<[number, number]> = [
    [-0.92, -1.28],
    [0.92, -1.28],
    [-0.92, 1.28],
    [0.92, 1.28],
  ];
  for (const [wx, wz] of wheelPositions) {
    const tire = new THREE.Mesh(wheelGeo, mats.rubber);
    tire.position.set(wx, 0.32, wz);
    tire.castShadow = true;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.24, 8), mats.barrier);
    hub.rotation.z = Math.PI / 2;
    hub.position.copy(tire.position);
    car.add(tire, hub);
  }

  car.add(chassis, cabin, windshield, rearGlass, bumperF, bumperR);
  return car;
}

function buildCompositeTree(mats: MaterialBank): THREE.Group {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.8, 8), mats.bark);
  trunk.position.y = 1.4;
  trunk.castShadow = true;

  const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 0), mats.foliage);
  crown1.position.set(0, 3.4, 0);
  crown1.castShadow = true;
  const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), mats.foliage);
  crown2.position.set(0.65, 2.9, 0.45);
  const crown3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), mats.foliage);
  crown3.position.set(-0.6, 3.0, -0.4);

  tree.add(trunk, crown1, crown2, crown3);
  return tree;
}

function buildStreetlight(mats: MaterialBank, coolNight = false): THREE.Group {
  const lamp = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 5.2, 8), mats.metalDark);
  pole.position.y = 2.6;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.09, 0.09), mats.metalDark);
  arm.position.set(0.45, 5.15, 0);
  const fixture = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.24), mats.metalDark);
  fixture.position.set(0.92, 5.08, 0);
  const bulbMat = coolNight
    ? new THREE.MeshBasicMaterial({ color: 0xbae6fd })
    : mats.lampGlow;
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, 0.18), bulbMat);
  bulb.position.set(0.92, 5.01, 0);
  lamp.add(pole, arm, fixture, bulb);
  return lamp;
}

function buildMapStructureMesh(
  s: MapStructureDef,
  mapId: MapId,
  mats: MaterialBank,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const grp = new THREE.Group();
  grp.position.set(s.x, s.y, s.z);

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  if (s.kind === 'container') {
    const cMat = track(
      new THREE.MeshStandardMaterial({
        map: mats.metalCorrugatedTex,
        color: s.colorHex ?? 0x1e3a8a,
        roughness: 0.54,
        metalness: 0.48,
      }),
    );
    const box = new THREE.Mesh(track(new THREE.BoxGeometry(s.w, s.h, s.d)), cMat);
    box.position.y = s.h / 2;
    box.castShadow = true;
    box.receiveShadow = true;
    grp.add(box);

    const topFrame = new THREE.Mesh(track(new THREE.BoxGeometry(s.w + 0.08, 0.14, s.d + 0.08)), mats.metalDark);
    topFrame.position.y = s.h - 0.05;
    const botFrame = new THREE.Mesh(track(new THREE.BoxGeometry(s.w + 0.08, 0.14, s.d + 0.08)), mats.metalDark);
    botFrame.position.y = 0.07;
    grp.add(topFrame, botFrame);

    const stripeMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 }));
    const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(s.w + 0.03, 0.12, s.d * 0.86)), stripeMat);
    stripe.position.y = s.h * 0.52;
    grp.add(stripe);
    return grp;
  }

  if (s.kind === 'brick_kiosk') {
    const counterMat = track(new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.58 }));
    const awningMat = track(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.68 }));

    const base = new THREE.Mesh(track(new THREE.BoxGeometry(s.w, s.h * 0.48, s.d)), mats.brickWall);
    base.position.y = s.h * 0.24;
    base.castShadow = true;
    base.receiveShadow = true;
    grp.add(base);

    const counter = new THREE.Mesh(track(new THREE.BoxGeometry(s.w + 0.14, 0.12, s.d + 0.16)), counterMat);
    counter.position.y = s.h * 0.5;
    grp.add(counter);

    const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(s.w * 0.88, s.h * 0.45, s.d * 0.32)), mats.brickWall);
    backWall.position.set(0, s.h * 0.72, 0);
    backWall.castShadow = true;
    grp.add(backWall);

    const roof = new THREE.Mesh(track(new THREE.BoxGeometry(s.w + 0.35, 0.18, s.d + 0.4)), awningMat);
    roof.position.y = s.h - 0.08;
    roof.castShadow = true;
    grp.add(roof);
    return grp;
  }

  if (s.kind === 'sandbag_bunker') {
    const bagMat = track(new THREE.MeshStandardMaterial({ color: 0x9b8660, roughness: 0.94 }));
    const darkWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x452c1b, roughness: 0.88 }));
    const rows = 4;
    const rowH = s.h / rows;
    for (let r = 0; r < rows; r++) {
      const cols = Math.max(2, Math.round(s.w / 0.85));
      const bagW = s.w / cols;
      for (let c = 0; c < cols; c++) {
        const bag = new THREE.Mesh(track(new THREE.BoxGeometry(bagW * 0.94, rowH * 0.9, s.d * 0.92)), bagMat);
        const jitter = r % 2 === 0 ? 0.04 : -0.04;
        bag.position.set(-s.w / 2 + bagW * (c + 0.5) + jitter, rowH * (r + 0.5), 0);
        bag.castShadow = true;
        bag.receiveShadow = true;
        grp.add(bag);
      }
    }
    for (const sx of [-s.w / 2 + 0.12, s.w / 2 - 0.12]) {
      const post = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, s.h + 0.1, 0.14)), darkWoodMat);
      post.position.set(sx, (s.h + 0.1) / 2, s.d / 2 - 0.08);
      grp.add(post);
    }
    // Pale top board: a crisp head-height line over the soft bag rows.
    const topBoard = new THREE.Mesh(track(new THREE.BoxGeometry(s.w + 0.06, 0.07, s.d + 0.06)), mats.paintWhite);
    topBoard.position.y = s.h + 0.02;
    topBoard.castShadow = true;
    grp.add(topBoard);
    return grp;
  }

  if (s.kind === 'concrete_wall') {
    const isNight = mapId === 'labirinto_noturno' || mapId === 'vila_abandonada';
    const wallMat = isNight
      ? track(
          new THREE.MeshStandardMaterial({
            map: mats.tunnelWall.map,
            color: mapId === 'vila_abandonada' ? 0x5c5648 : 0x4b5c74,
            roughness: 0.84,
            metalness: 0.18,
          }),
        )
      : mats.concrete;
    const capMat = track(new THREE.MeshStandardMaterial({ color: 0x263348, roughness: 0.86 }));

    const wall = new THREE.Mesh(track(new THREE.BoxGeometry(s.w, s.h - 0.16, s.d)), wallMat);
    wall.position.y = (s.h - 0.16) / 2;
    wall.castShadow = true;
    wall.receiveShadow = true;

    const cap = new THREE.Mesh(track(new THREE.BoxGeometry(s.w + 0.12, 0.16, s.d + 0.12)), capMat);
    cap.position.y = s.h - 0.08;
    grp.add(wall, cap);

    // Accent line just under the cap on every map (cyan glow at night,
    // hazard yellow in the hangar, white paint in the bairro) so the top
    // edge of the cover reads instantly against the floor behind it.
    const strip = new THREE.Mesh(
      track(new THREE.BoxGeometry(s.w + 0.04, 0.08, s.d + 0.04)),
      mapId === 'labirinto_noturno' ? mats.glowCyan : mapId === 'complexo_industrial' || mapId === 'porto_docas' ? mats.paintYellow : mats.paintWhite,
    );
    strip.position.y = s.h - 0.35;
    grp.add(strip);
    return grp;
  }

  if (s.kind === 'steel_shelf') {
    const rackMat = mats.metalDark;
    const shelfMat = mats.diamondPlate;
    for (const px of [-s.w / 2 + 0.06, s.w / 2 - 0.06]) {
      for (const pz of [-s.d / 2 + 0.06, s.d / 2 - 0.06]) {
        const post = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, s.h, 0.1)), rackMat);
        post.position.set(px, s.h / 2, pz);
        post.castShadow = true;
        grp.add(post);
      }
    }
    for (const frac of [0.22, 0.56, 0.92]) {
      const deck = new THREE.Mesh(track(new THREE.BoxGeometry(s.w, 0.08, s.d)), shelfMat);
      deck.position.y = s.h * frac;
      deck.castShadow = true;
      grp.add(deck);
      if (frac < 0.8) {
        const box = new THREE.Mesh(track(new THREE.BoxGeometry(s.w * 0.65, s.h * 0.24, s.d * 0.65)), mats.crateWood);
        box.position.y = s.h * frac + s.h * 0.14;
        grp.add(box);
      }
    }
    return grp;
  }

  if (s.kind === 'wood_table') {
    const chairMat = track(new THREE.MeshStandardMaterial({ color: 0x3f2a1d, roughness: 0.85 }));
    const top = new THREE.Mesh(track(new THREE.BoxGeometry(s.w, 0.08, s.d)), mats.crateWood);
    top.position.y = s.h - 0.04;
    top.castShadow = true;
    top.receiveShadow = true;
    grp.add(top);

    for (const lx of [-s.w / 2 + 0.09, s.w / 2 - 0.09]) {
      for (const lz of [-s.d / 2 + 0.09, s.d / 2 - 0.09]) {
        const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.09, s.h - 0.08, 0.09)), mats.bark);
        leg.position.set(lx, (s.h - 0.08) / 2, lz);
        grp.add(leg);
      }
    }
    const seat = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.06, 0.45)), chairMat);
    seat.position.set(0, 0.45, s.d / 2 + 0.22);
    const back = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.48, 0.06)), chairMat);
    back.position.set(0, 0.69, s.d / 2 + 0.42);
    grp.add(seat, back);
    return grp;
  }

  if (s.kind === 'workbench') {
    const steelMat = mats.metalDark;
    const viseMat = track(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45, metalness: 0.5 }));
    const base = new THREE.Mesh(track(new THREE.BoxGeometry(s.w * 0.94, s.h * 0.86, s.d * 0.9)), steelMat);
    base.position.y = s.h * 0.43;
    base.castShadow = true;
    const top = new THREE.Mesh(track(new THREE.BoxGeometry(s.w, 0.1, s.d)), mats.woodPlank);
    top.position.y = s.h - 0.05;
    const tool = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.18, 0.24)), viseMat);
    tool.position.set(-s.w * 0.25, s.h + 0.09, 0);
    grp.add(base, top, tool);
    return grp;
  }

  if (s.kind === 'barrel_cluster') {
    const drumMat1 = track(new THREE.MeshStandardMaterial({ map: mats.metalCorrugatedTex, color: 0xb91c1c, roughness: 0.46, metalness: 0.55 }));
    const drumMat2 = track(new THREE.MeshStandardMaterial({ map: mats.metalCorrugatedTex, color: 0xd97706, roughness: 0.48, metalness: 0.52 }));
    const drumGeo = track(new THREE.CylinderGeometry(0.32, 0.32, s.h, 12));
    const offsets: Array<[number, number, THREE.Material]> = [
      [-0.32, -0.22, drumMat1],
      [0.32, -0.18, drumMat2],
      [0.0, 0.3, drumMat1],
    ];
    for (const [ox, oz, mat] of offsets) {
      const m = new THREE.Mesh(drumGeo, mat);
      m.position.set(ox, s.h / 2, oz);
      m.castShadow = true;
      m.receiveShadow = true;
      grp.add(m);
    }
    return grp;
  }

  if (s.kind === 'locker') {
    const lockMat = track(new THREE.MeshStandardMaterial({ map: mats.metalCorrugatedTex, color: 0x475569, roughness: 0.5, metalness: 0.58 }));
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(s.w, s.h, s.d)), lockMat);
    body.position.y = s.h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    const trim = new THREE.Mesh(track(new THREE.BoxGeometry(s.w + 0.04, 0.08, s.d + 0.04)), mats.metalDark);
    trim.position.y = s.h - 0.04;
    grp.add(body, trim);
    return grp;
  }

  if (s.kind === 'steel_pillar') {
    const hazardMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 }));
    const col = new THREE.Mesh(track(new THREE.BoxGeometry(s.w, s.h, s.d)), mats.metalDark);
    col.position.y = s.h / 2;
    col.castShadow = true;
    col.receiveShadow = true;
    const basePlinth = new THREE.Mesh(track(new THREE.BoxGeometry(s.w + 0.24, 0.22, s.d + 0.24)), mats.diamondPlate);
    basePlinth.position.y = 0.11;
    const topCap = new THREE.Mesh(track(new THREE.BoxGeometry(s.w + 0.24, 0.22, s.d + 0.24)), mats.metalDark);
    topCap.position.y = s.h - 0.11;
    const hazardBand = new THREE.Mesh(track(new THREE.BoxGeometry(s.w + 0.04, 0.28, s.d + 0.04)), hazardMat);
    hazardBand.position.y = 1.25;
    grp.add(col, basePlinth, topCap, hazardBand);
    return grp;
  }

  // tactical_console
  const consoleMat = mats.metalDark;
  const screenMat = track(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  const desk = new THREE.Mesh(track(new THREE.BoxGeometry(s.w, s.h * 0.65, s.d)), consoleMat);
  desk.position.y = s.h * 0.325;
  desk.castShadow = true;
  const monitor = new THREE.Mesh(track(new THREE.BoxGeometry(s.w * 0.72, s.h * 0.36, 0.1)), consoleMat);
  monitor.position.set(0, s.h * 0.84, -s.d * 0.2);
  const screen = new THREE.Mesh(track(new THREE.BoxGeometry(s.w * 0.62, s.h * 0.26, 0.02)), screenMat);
  screen.position.set(0, s.h * 0.84, -s.d * 0.14);
  grp.add(desk, monitor, screen);
  return grp;
}

/**
 * CS:GO-style readability polish shared by all three maps: callout signage
 * (AZUL / VERMELHO / PONTE / TÚNEL / SUBTERRÂNEO / A / B), team-colour base
 * aprons with spawn-pad frames and exit chevrons, painted route edge lines,
 * guide stripes inside the tunnel/underpass, and a handful of light props
 * (cones, pallets, corner barrels) tucked against walls or at route edges.
 *
 * Purely visual: no colliders are added and nothing sits in a route, so
 * layout, spawns and cover behaviour are untouched. Materials and the seven
 * sign textures come from the shared bank; only ~70 small meshes are added.
 */
function buildMapPolish(
  mapId: MapId,
  mats: MaterialBank,
  periH: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const grp = new THREE.Group();
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const isLabyrinth = mapId === 'labirinto_noturno';
  // Route accent per map: hazard yellow (hangar/docks), cyan glow (night), white (bairro/vila).
  const accent = isLabyrinth ? mats.glowCyan : mapId === 'complexo_industrial' || mapId === 'porto_docas' ? mats.paintYellow : mats.paintWhite;
  const hazard = isLabyrinth ? mats.glowCyan : mats.paintYellow;

  const addBox = (
    mat: THREE.Material,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    rotY = 0,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.receiveShadow = true;
    grp.add(mesh);
    return mesh;
  };

  const signMats = new Map<THREE.Texture, THREE.MeshBasicMaterial>();
  const addSign = (
    tex: THREE.CanvasTexture,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    rotY = 0,
    flat = false,
    transparent = false,
  ) => {
    let mat = signMats.get(tex);
    if (!mat) {
      mat = track(
        new THREE.MeshBasicMaterial({
          map: tex,
          toneMapped: false,
          transparent,
          depthWrite: !transparent,
          polygonOffset: transparent,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        }),
      );
      signMats.set(tex, mat);
    }
    const mesh = new THREE.Mesh(track(new THREE.PlaneGeometry(w, h)), mat);
    mesh.position.set(x, y, z);
    if (flat) mesh.rotation.set(-Math.PI / 2, 0, rotY);
    else mesh.rotation.y = rotY;
    grp.add(mesh);
  };

  // Wall-sign size adapts to each map's perimeter height (3.4 / 12.2 / 5.2).
  const signH = Math.min(2.0, Math.max(1.5, periH * 0.5));
  const signW = signH * 3.2;
  const signY = Math.min(4.4, Math.max(2.05, periH * 0.62));

  // --- Bases: colour apron, spawn-pad frame, exit chevron, wall stripe + sign
  const bases = [
    { tex: mats.signTextures.azul, paint: mats.paintBlue, tint: 0x2563eb, s: 1 },
    { tex: mats.signTextures.vermelho, paint: mats.paintRed, tint: 0xdc2626, s: -1 },
  ];
  const chevronGeo = track(new THREE.BoxGeometry(1.7, 0.04, 0.34));
  for (const b of bases) {
    const apronMat = track(
      new THREE.MeshBasicMaterial({
        color: b.tint,
        transparent: true,
        opacity: 0.1,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    const apron = new THREE.Mesh(track(new THREE.PlaneGeometry(34, 17)), apronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(0, 0.014, 45 * b.s);
    grp.add(apron);

    // Frame around the existing 14x7 spawn pad (centre z = ±42).
    addBox(b.paint, 14.4, 0.05, 0.28, 0, 0.035, 42 * b.s - 3.6 * b.s);
    addBox(b.paint, 14.4, 0.05, 0.28, 0, 0.035, 42 * b.s + 3.6 * b.s);
    addBox(b.paint, 0.28, 0.05, 7.4, -7.1, 0.035, 42 * b.s);
    addBox(b.paint, 0.28, 0.05, 7.4, 7.1, 0.035, 42 * b.s);

    // Painted chevron on the exit line, apex pointing toward mid.
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(chevronGeo, b.paint);
      arm.position.set(0.75 * side, 0.03, 37.15 * b.s);
      arm.rotation.y = -side * b.s * (Math.PI / 4);
      grp.add(arm);
    }

    addBox(b.paint, 30, 0.45, 0.1, 0, 0.6, 55.52 * b.s);
    addSign(b.tex, signW, signH, 0, signY, 55.5 * b.s, b.s > 0 ? Math.PI : 0);
  }

  // --- Zone callouts on the flank perimeter walls
  addSign(mats.signTextures.zonaA, signW, signH, 45.5, signY, 0, -Math.PI / 2);
  addSign(mats.signTextures.zonaB, signW, signH, -45.5, signY, 0, Math.PI / 2);

  // --- Painted avenue edge lines (flat paint, clear of the underpass rails)
  addBox(accent, 0.22, 0.03, 96, -10.9, 0.02, 0);
  addBox(accent, 0.22, 0.03, 96, 10.9, 0.02, 0);

  // --- Bridge: rail top caps, PONTE plates on both rail faces, pillar bands
  const deckW = BRIDGE_DEF.deckMaxX - BRIDGE_DEF.deckMinX;
  for (const rz of [BRIDGE_DEF.deckMinZ + 0.16, BRIDGE_DEF.deckMaxZ - 0.16]) {
    addBox(hazard, deckW, 0.09, 0.42, 0, BRIDGE_DEF.deckTopY + 1.08, rz);
  }
  addSign(mats.signTextures.ponte, 3.6, 1.12, 0, BRIDGE_DEF.deckTopY + 0.55, BRIDGE_DEF.deckMaxZ + 0.03, 0);
  addSign(mats.signTextures.ponte, 3.6, 1.12, 0, BRIDGE_DEF.deckTopY + 0.55, BRIDGE_DEF.deckMinZ - 0.03, Math.PI);
  for (const px of [-11.5, 11.5]) {
    for (const pz of [-3.2, 3.2]) addBox(hazard, 1.26, 0.3, 1.26, px, 1.15, pz);
  }

  // --- West tunnel: TÚNEL plate on the side-opening lintel, interior guide
  // stripes, and accent portal frames at both open ends
  addSign(mats.signTextures.tunel, 3.2, 1.0, TUNNEL_DEF.maxX + TUNNEL_DEF.wallThick + 0.03, 3.32, 0, Math.PI / 2);
  addBox(accent, 0.06, 0.18, 57, TUNNEL_DEF.minX + 0.04, 2.3, 0);
  for (const segZ of [-16.6, 16.6]) addBox(accent, 0.06, 0.18, 26.4, TUNNEL_DEF.maxX - 0.04, 2.3, segZ);
  for (const endZ of [TUNNEL_DEF.minZ - 0.04, TUNNEL_DEF.maxZ + 0.04]) {
    addBox(hazard, TUNNEL_DEF.wallThick + 0.06, TUNNEL_DEF.roofY, 0.08, TUNNEL_DEF.minX - TUNNEL_DEF.wallThick / 2, TUNNEL_DEF.roofY / 2, endZ);
    addBox(hazard, TUNNEL_DEF.wallThick + 0.06, TUNNEL_DEF.roofY, 0.08, TUNNEL_DEF.maxX + TUNNEL_DEF.wallThick / 2, TUNNEL_DEF.roofY / 2, endZ);
  }

  // --- Sunken underpass: painted floor plates at both entrances (readable
  // on approach) and guide stripes along the covered section
  addSign(mats.signTextures.subterraneo, 3.8, 1.19, 8, 0.03, 23.9, 0, true);
  addSign(mats.signTextures.subterraneo, 3.8, 1.19, 8, 0.03, -23.9, Math.PI, true);
  addBox(mats.glowCyan, 0.06, 0.16, 27, UNDERPASS_DEF.minX + 0.04, -1.1, 0);
  addBox(mats.glowCyan, 0.06, 0.16, 27, UNDERPASS_DEF.maxX - 0.04, -1.1, 0);

  // --- Place dressing (own generic wording/art, visual only): street
  // plates in the bairro, warehouse/exit plates in the hangar, sector
  // plate at night, abstract graffiti on the flank walls, a door number
  // beside each building's first door, and painted road arrows/stop
  // lines on the avenue. Nothing here has a collider or blocks a route.
  const place = mats.placeTextures;
  if (mapId === 'bairro_urbano' || mapId === 'vila_abandonada') {
    addSign(place.ruaFlores, 4.4, 1.24, 18, 2.5, 55.55, Math.PI);
    addSign(place.ruaPorto, 4.4, 1.24, -18, 2.5, -55.55, 0);
  } else if (mapId === 'complexo_industrial' || mapId === 'porto_docas') {
    // East wall z=-20 is reserved for the per-map mural (buildMapIdentity).
    addSign(place.armazem, 5.2, 1.46, 45.55, 3.4, -38, -Math.PI / 2);
    addSign(place.saida, 4.2, 1.18, -45.55, 3.4, 18, Math.PI / 2);
  } else {
    addSign(place.setor, 4.6, 1.29, 18, 3.6, 55.55, Math.PI);
    addSign(place.setor, 4.6, 1.29, -18, 3.6, -55.55, 0);
  }
  // Graffiti pieces on both flank perimeter walls (offset from the A/B
  // callouts at z=0 so both stay readable; sized to the wall height).
  const grafH = Math.min(3.6, periH - 0.35);
  // Graffiti palette follows the map's climate: warm spray in the bairro /
  // docks, cold ash tones at night / in the ruins, mixed in the hangar.
  const grafTex =
    mapId === 'bairro_urbano' || mapId === 'porto_docas'
      ? place.graffitiQuente
      : mapId === 'labirinto_noturno' || mapId === 'vila_abandonada'
        ? place.graffitiFrio
        : place.graffiti;
  addSign(grafTex, grafH * 2, grafH, 45.55, grafH / 2 + 0.12, 20, -Math.PI / 2, false, true);
  addSign(grafTex, grafH * 2, grafH, -45.55, grafH / 2 + 0.12, -20, Math.PI / 2, false, true);
  HOUSES.forEach((h, i) => {
    const tex = place.portas[i % place.portas.length];
    const side = h.doorSides[0];
    const off = 1.95; // beside the 2.6-wide door opening, on solid wall
    if (side === 'S') addSign(tex, 0.62, 0.62, h.x + off, 2.15, h.z + h.d / 2 + 0.3, 0);
    else if (side === 'N') addSign(tex, 0.62, 0.62, h.x - off, 2.15, h.z - h.d / 2 - 0.3, Math.PI);
    else if (side === 'W') addSign(tex, 0.62, 0.62, h.x - h.w / 2 - 0.3, 2.15, h.z + off, -Math.PI / 2);
    else addSign(tex, 0.62, 0.62, h.x + h.w / 2 + 0.3, 2.15, h.z - off, Math.PI / 2);
  });
  // Road arrows + stop lines: two flat chevron arrows pointing toward
  // mid on each half of the avenue, clear of the underpass pit (x 6..10).
  for (const sgn of [1, -1]) {
    addBox(mats.paintWhite, 7.5, 0.03, 0.42, -3.4, 0.02, 29.5 * sgn);
    for (const ax of [-5.2, 1.8]) {
      for (const armSide of [-1, 1]) {
        const arm = addBox(accent, 1.9, 0.03, 0.4, ax + 0.62 * armSide, 0.02, 33.5 * sgn);
        arm.rotation.y = armSide * sgn * (Math.PI / 4);
      }
      addBox(accent, 0.42, 0.03, 2.6, ax, 0.02, 35.6 * sgn);
    }
  }

  // --- Light props: cones marking ramp feet / underpass corners (route
  // edges only), pallets flat against the flank walls, barrels in the
  // dead perimeter corners. Shared geometry throughout.
  const coneGeo = track(new THREE.ConeGeometry(0.23, 0.58, 12));
  const coneBandGeo = track(new THREE.CylinderGeometry(0.135, 0.175, 0.15, 12));
  const coneSpots: Array<[number, number]> = [
    [-22.4, -4.4], [-22.4, 4.4], [22.4, -4.4], [22.4, 4.4],
    [5.0, 23.2], [11.0, 23.2], [5.0, -23.2], [11.0, -23.2],
  ];
  for (const [cx, cz] of coneSpots) {
    const cone = new THREE.Mesh(coneGeo, mats.paintOrange);
    cone.position.set(cx, 0.29, cz);
    cone.castShadow = true;
    const band = new THREE.Mesh(coneBandGeo, mats.paintWhite);
    band.position.set(cx, 0.32, cz);
    grp.add(cone, band);
  }

  for (const [px, pz] of [[44.9, 19], [-44.9, -19]] as Array<[number, number]>) {
    for (const off of [-0.45, 0, 0.45]) addBox(mats.woodPlank, 1.25, 0.05, 0.24, px, 0.14, pz + off);
    for (const off of [-0.48, 0.48]) addBox(mats.woodPlank, 0.18, 0.1, 1.25, px + off, 0.05, pz);
  }

  // Detailed Blender props (docs/blender/criar_props.py) in the same dead
  // perimeter corners as the old plain barrels — same footprint/positions,
  // no new collisions or layout. Geometries/materials are shared globally
  // by blenderProps, so these few groups stay cheap on mobile.
  for (const [bx, bz] of [[44.6, 53.6], [-44.6, 53.6], [44.6, -53.6], [-44.6, -53.6]] as Array<[number, number]>) {
    const barrel = buildBlenderProp('barril', {
      accentHex: bz > 0 ? 0x2563eb : 0xdc2626,
    });
    barrel.position.set(bx, 0, bz);
    barrel.rotation.y = bz > 0 ? Math.PI : 0;
    grp.add(barrel);
  }
  // One military crate tucked beside a barrel in each base corner.
  for (const s of [1, -1]) {
    const crate = buildBlenderProp('caixa_militar', {
      accentHex: s > 0 ? 0x2563eb : 0xdc2626,
    });
    crate.position.set(43.1 * s, 0, 53.9 * s);
    crate.rotation.y = s > 0 ? -0.35 : Math.PI - 0.35;
    grp.add(crate);
  }

  // --- Secret service passage dressing (visual only): dark floor strip,
  // faint amber guide lights on the west wall, a discreet hazard frame
  // around the tunnel entry, graffiti inside, and a leaning corrugated
  // panel in the south dead end. No sign outside: it stays a secret.
  const sp = SECRET_PASSAGE_DEF;
  addBox(mats.metalDark, sp.maxX - sp.minX, 0.03, sp.maxZ - sp.minZ, (sp.minX + sp.maxX) / 2, 0.015, (sp.minZ + sp.maxZ) / 2);
  for (let gz = -28; gz <= 16; gz += 8) {
    addBox(mats.lampGlow, 0.06, 0.12, 0.55, sp.minX + 0.05, 2.25, gz);
  }
  for (const fz of [sp.entryMinZ - 0.07, sp.entryMaxZ + 0.07]) {
    addBox(hazard, 0.06, sp.entryLintelY, 0.14, TUNNEL_DEF.minX + 0.04, sp.entryLintelY / 2, fz);
  }
  addBox(hazard, 0.06, 0.14, sp.entryMaxZ - sp.entryMinZ + 0.28, TUNNEL_DEF.minX + 0.04, sp.entryLintelY + 0.07, (sp.entryMinZ + sp.entryMaxZ) / 2);
  for (const fx of [sp.exitMinX - 0.07, sp.exitMaxX + 0.07]) {
    addBox(hazard, 0.14, sp.exitLintelY, 0.06, fx, sp.exitLintelY / 2, sp.minZ - 0.44);
  }
  addSign(place.graffiti, 3.6, 1.8, sp.minX + 0.04, 1.35, 15.5, Math.PI / 2, false, true);
  addSign(place.graffiti, 3.6, 1.8, sp.minX - 0.44, 1.5, -27, -Math.PI / 2, false, true);
  const leaningPanel = addBox(mats.metalDark, 0.08, 1.9, 1.5, sp.minX + 0.35, 0.88, 21.9);
  leaningPanel.rotation.z = 0.22;

  // --- Abandoned ruin corners dressing: graffiti on the inner east walls,
  // a faded warehouse plate outside, flat rubble slabs (no colliders, they
  // read as debris you step over) and a broken tilted lamp in the oficina.
  for (const sgn of [1, -1]) {
    addSign(place.graffiti, 5.0, 2.2, 43.27, 1.25, 31 * sgn, -Math.PI / 2, false, true);
    addBox(mats.concrete, 1.3, 0.09, 0.9, 38.3, 0.045, 30.2 * sgn, 0.4 * sgn);
    addBox(mats.concrete, 0.9, 0.09, 0.7, 41.8, 0.045, 33.4 * sgn, -0.3 * sgn);
    addBox(mats.woodPlank, 1.6, 0.06, 0.35, 39.2, 0.03, 27.9 * sgn, 0.7 * sgn);
  }
  // South ruin is the Oficina (burnt car inside), north ruin the Armazém:
  // the plates now say so, matching the radio/minimap zone names.
  addSign(place.oficina, 3.0, 0.85, 40, 1.55, 35.34, 0);
  addSign(place.saida, 3.0, 0.85, 40, 1.55, -35.34, Math.PI);
  const brokenPole = addBox(mats.metalDark, 0.09, 3.4, 0.09, 42.6, 1.55, 33.8);
  brokenPole.rotation.z = 0.16;
  addBox(mats.lampGlow, 0.42, 0.08, 0.2, 42.05, 3.18, 33.8);

  return grp;
}

/**
 * Per-map identity layer: one unmistakable landmark, one painted mural, one
 * storytelling plate, cheap static atmosphere (a single Points cloud of
 * dust/pollen/spray/ash + flat ground patches: puddles, oil, mist, ash) and
 * subtle route cues (amber chevrons into the secret passage, accent strips
 * + floor chevrons at the rooftop stairs).
 *
 * Everything is visual only: landmarks sit outside the perimeter or high
 * above head height, patches/decals are flat, particles have no collision.
 * No colliders, spawns, waypoints or cover change, so 4v4 balance, bots and
 * online play are untouched. Geometries are shared unit shapes scaled per
 * mesh and materials are a handful per map (~90 small meshes + 1 draw call
 * of particles). Nothing animates here: a flickering lamp / drifting dust
 * would need a per-frame hook in GameEngine, so the "faulty" hangar light
 * is simply dimmer and warmer than the others (static emissive).
 */
function buildMapIdentity(
  mapId: MapId,
  mats: MaterialBank,
  periH: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const grp = new THREE.Group();
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Shared unit geometries, scaled per mesh.
  const unitBox = track(new THREE.BoxGeometry(1, 1, 1));
  const unitCyl = track(new THREE.CylinderGeometry(0.5, 0.5, 1, 14));
  const unitCone = track(new THREE.ConeGeometry(0.5, 1, 14));
  const unitSphere = track(new THREE.SphereGeometry(0.5, 10, 8));
  const unitCircle = track(new THREE.CircleGeometry(0.5, 24));
  const unitPlane = track(new THREE.PlaneGeometry(1, 1));
  const unitRock = track(new THREE.DodecahedronGeometry(0.5, 0));
  const unitTorus = track(new THREE.TorusGeometry(0.5, 0.13, 8, 20));

  const std = (color: number, roughness = 0.85, metalness = 0.05) =>
    track(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  const glow = (color: number, intensity = 1.6) =>
    track(
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: intensity,
        roughness: 0.4,
      }),
    );
  const flatMat = (color: number, opacity: number) =>
    track(
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
  const beamMat = (color: number, opacity: number) =>
    track(
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );

  type V3 = [number, number, number];
  const place = (mesh: THREE.Mesh, p: V3, s: V3, rot: V3 = [0, 0, 0]): THREE.Mesh => {
    mesh.position.set(p[0], p[1], p[2]);
    mesh.scale.set(s[0], s[1], s[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    grp.add(mesh);
    return mesh;
  };
  const box = (mat: THREE.Material, p: V3, s: V3, rot: V3 = [0, 0, 0]) =>
    place(new THREE.Mesh(unitBox, mat), p, s, rot);
  const cyl = (mat: THREE.Material, p: V3, s: V3, rot: V3 = [0, 0, 0]) =>
    place(new THREE.Mesh(unitCyl, mat), p, s, rot);
  const cone = (mat: THREE.Material, p: V3, s: V3, rot: V3 = [0, 0, 0]) =>
    place(new THREE.Mesh(unitCone, mat), p, s, rot);
  const ball = (mat: THREE.Material, p: V3, s: V3, rot: V3 = [0, 0, 0]) =>
    place(new THREE.Mesh(unitSphere, mat), p, s, rot);

  /** Thin cylinder between two points (cables, branches, bunting string). */
  const rod = (mat: THREE.Material, a: V3, b: V3, r: number) => {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va);
    const mesh = new THREE.Mesh(unitCyl, mat);
    mesh.position.copy(va).add(vb).multiplyScalar(0.5);
    mesh.scale.set(r * 2, dir.length(), r * 2);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    grp.add(mesh);
    return mesh;
  };
  /** Tapered translucent light beam/cone between two points. */
  const beam = (mat: THREE.Material, a: V3, b: V3, rA: number, rB: number) => {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va);
    const geo = track(new THREE.CylinderGeometry(rA, rB, 1, 14, 1, true));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(va).add(vb).multiplyScalar(0.5);
    mesh.scale.set(1, dir.length(), 1);
    // Cylinder +Y end (radiusTop=rA) points back toward `a`.
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), va.clone().sub(vb).normalize());
    grp.add(mesh);
    return mesh;
  };
  const sign = (tex: THREE.CanvasTexture, w: number, h: number, p: V3, rotY: number) => {
    const mat = track(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    place(new THREE.Mesh(unitPlane, mat), p, [w, h, 1], [0, rotY, 0]);
  };
  /** Flat ground patch (puddle / oil / mist / ash), rx/rz are radii. */
  const patch = (mat: THREE.Material, x: number, z: number, rx: number, rz: number, y = 0.028) =>
    place(new THREE.Mesh(unitCircle, mat), [x, y, z], [rx * 2, rz * 2, 1], [-Math.PI / 2, 0, 0]);

  const placeTex = mats.placeTextures;
  const accent =
    mapId === 'labirinto_noturno'
      ? mats.glowCyan
      : mapId === 'complexo_industrial' || mapId === 'porto_docas'
        ? mats.paintYellow
        : mats.paintWhite;

  // --- Mural (east wall, z=-20) + storytelling plate -----------------------
  const muralTex =
    mapId === 'bairro_urbano'
      ? placeTex.muralBairro
      : mapId === 'complexo_industrial'
        ? placeTex.muralIndustrial
        : mapId === 'labirinto_noturno'
          ? placeTex.muralLabirinto
          : mapId === 'porto_docas'
            ? placeTex.muralPorto
            : placeTex.muralVila;
  const muralH = Math.min(4.6, Math.max(2.6, periH - 0.5));
  sign(muralTex, muralH * 2, muralH, [45.55, muralH / 2 + 0.15, -20], -Math.PI / 2);

  const storyTex =
    mapId === 'bairro_urbano'
      ? placeTex.cafe
      : mapId === 'complexo_industrial'
        ? placeTex.hangar
        : mapId === 'labirinto_noturno'
          ? placeTex.silencio
          : mapId === 'porto_docas'
            ? placeTex.cais
            : placeTex.vila;
  if (mapId === 'complexo_industrial' || mapId === 'porto_docas') {
    // East wall already carries ARMAZÉM 3 + mural: plate goes on the south
    // perimeter, clear of the base sign (x=0) and street plates (x=±18).
    sign(storyTex, 5.2, 1.46, [-32, Math.min(3.4, periH - 0.8), 55.55], Math.PI);
  } else {
    sign(storyTex, 4.6, 1.29, [45.55, Math.min(2.6, periH - 0.75), -29.5], -Math.PI / 2);
  }

  // --- Atmosphere: one static Points cloud + ground patches ----------------
  const clima: Record<MapId, { count: number; color: number; size: number; opacity: number; yMax: number }> = {
    bairro_urbano: { count: 200, color: 0xfcd9a0, size: 0.11, opacity: 0.5, yMax: 4.5 },
    complexo_industrial: { count: 240, color: 0xbdd3ea, size: 0.09, opacity: 0.42, yMax: 9 },
    labirinto_noturno: { count: 260, color: 0x9fd8f5, size: 0.13, opacity: 0.4, yMax: 2.4 },
    porto_docas: { count: 210, color: 0xffe3c2, size: 0.1, opacity: 0.48, yMax: 5 },
    vila_abandonada: { count: 240, color: 0xc9c4b8, size: 0.12, opacity: 0.45, yMax: 3.6 },
  };
  const cl = clima[mapId];
  let seed = 1234567 + mapId.length * 7919;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
  const positions = new Float32Array(cl.count * 3);
  for (let i = 0; i < cl.count; i++) {
    positions[i * 3] = -44 + rand() * 88;
    positions[i * 3 + 1] = 0.3 + rand() * cl.yMax;
    positions[i * 3 + 2] = -54 + rand() * 108;
  }
  const pointsGeo = track(new THREE.BufferGeometry());
  pointsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const pointsMat = track(
    new THREE.PointsMaterial({
      color: cl.color,
      size: cl.size,
      sizeAttenuation: true,
      transparent: true,
      opacity: cl.opacity,
      depthWrite: false,
    }),
  );
  grp.add(new THREE.Points(pointsGeo, pointsMat));

  // Ground patches in rotationally symmetric pairs (no side reads richer).
  if (mapId === 'bairro_urbano' || mapId === 'porto_docas') {
    const puddle = track(
      new THREE.MeshStandardMaterial({
        color: mapId === 'porto_docas' ? 0x2e4a5e : 0x35486b,
        roughness: 0.12,
        metalness: 0.25,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    for (const [px, pz, r] of [[-6, 20, 2.2], [6, -20, 2.2], [14, 30, 1.7], [-14, -30, 1.7], [36, 5, 2.4], [-36, -5, 2.4]] as const) {
      patch(puddle, px, pz, r, r * 0.62);
    }
  } else if (mapId === 'complexo_industrial') {
    const oil = flatMat(0x0b0f16, 0.5);
    for (const [px, pz, r] of [[1.5, 20.5, 1.9], [-1.5, -20.5, 1.9], [35.4, 11, 2.3], [-35.4, -11, 2.3], [-10.8, 11, 1.8], [10.8, -11, 1.8]] as const) {
      patch(oil, px, pz, r, r * 0.7);
    }
  } else {
    // Low mist (labirinto/vila) hugging the ground at route mouths + ruins.
    const mist = flatMat(mapId === 'vila_abandonada' ? 0xaebfd0 : 0x8fc7e8, 0.08);
    for (const [px, pz, r] of [[0, 18, 5], [0, -18, 5], [35, 0, 4.4], [-39, 12, 3.6], [39, -12, 3.6], [40, 31, 3.4], [40, -31, 3.4]] as const) {
      patch(mist, px, pz, r, r * 0.6, 0.09);
    }
    if (mapId === 'vila_abandonada') {
      const ash = flatMat(0x8f8b82, 0.2);
      for (const [px, pz, r] of [[-4, 14, 2.6], [4, -14, 2.6], [33, 15, 2.2], [33, -15, 2.2], [40, 31, 2.8], [40, -31, 2.8]] as const) {
        patch(ash, px, pz, r, r * 0.66);
      }
    }
  }

  // --- Route cues (all maps): secret passage + rooftop stairs --------------
  // Three faint amber chevrons on the tunnel floor point west into the
  // unmarked opening (entry z=18.8..21.2); a worn dark patch marks the
  // threshold. Subtle on purpose: a clue, not a signpost.
  for (let i = 0; i < 3; i++) {
    const cx = -30.4 - i * 1.15;
    for (const side of [-1, 1]) {
      const arm = box(mats.lampGlow, [cx, 0.035, 20 + side * 0.34], [1.05, 0.03, 0.17]);
      arm.rotation.y = side * 0.62;
    }
  }
  patch(flatMat(0x14100c, 0.32), -33.9, 20, 1.5, 1.15, 0.032);

  // Rooftop stairs: accent strip along the outer handrail + floor chevron
  // at each stair foot, so the vertical route reads from the courtyard.
  const stairLen = Math.hypot(8, 5.15);
  for (const s of [1, -1]) {
    const strip = box(accent, [30.22, 5.15 / 2 + 0.98, s * 18.5], [0.1, 0.12, stairLen]);
    strip.rotation.x = s * Math.atan2(5.15, 8);
    for (const side of [-1, 1]) {
      const arm = box(accent, [29.1 + side * 0.42, 0.035, s * 24.3], [1.15, 0.03, 0.2]);
      arm.rotation.y = side * s * (Math.PI / 4);
    }
  }

  // --- Landmark + story objects per map ------------------------------------
  if (mapId === 'bairro_urbano') {
    // Torre do Relógio beyond the north-east skyline: brick shaft, lit clock
    // face turned to the arena, pyramid cap. Orientation landmark only.
    const trim = std(0x3b3330, 0.8);
    box(mats.brickWall, [60, 10, -38], [7, 20, 7]);
    box(trim, [60, 20.4, -38], [7.8, 0.8, 7.8]);
    const cap = cone(std(0x7c2d12, 0.75), [60, 23.4, -38], [9.4, 5.2, 9.4]);
    cap.rotation.y = Math.PI / 4;
    cyl(trim, [60, 26.6, -38], [0.22, 1.6, 0.22]);
    ball(glow(0xfbbf24, 1.8), [60, 27.6, -38], [0.55, 0.55, 0.55]);
    const face = place(new THREE.Mesh(unitCircle, glow(0xfef3c7, 1.1)), [56.42, 17.2, -38], [4.6, 4.6, 1], [0, -Math.PI / 2, 0]);
    face.castShadow = false;
    box(trim, [56.34, 17.85, -38], [0.08, 1.5, 0.24]); // hour hand
    const minute = box(trim, [56.34, 17.2, -37.35], [0.08, 0.24, 1.5]);
    minute.rotation.x = 0.5;
    for (const wy of [6, 10.5, 14]) {
      box(glow(0xfbbf24, 1.2), [56.46, wy, -38], [0.1, 1.5, 1.1]);
    }
    // Festive bunting strung between the avenue streetlights (z=±18),
    // sagging well above head height; colours mirror between halves.
    const flagMats = [mats.paintBlue, mats.paintWhite, mats.paintRed, mats.paintYellow];
    const stringMat = std(0x1f2937, 0.9);
    for (const s of [1, -1]) {
      let prev: V3 = [-10.5, 5.05, 18 * s];
      for (let i = 1; i <= 13; i++) {
        const t = i / 13;
        const x = -10.5 + t * 21.9;
        const y = 5.05 - Math.sin(t * Math.PI) * 0.8;
        const p: V3 = [x, y, 18 * s];
        rod(stringMat, prev, p, 0.022);
        if (i < 13) {
          const flag = box(flagMats[(s > 0 ? i : 13 - i) % 4], [x, y - 0.38, 18 * s], [0.58, 0.72, 0.04]);
          flag.rotation.z = (i % 2 ? 1 : -1) * 0.1;
        }
        prev = p;
      }
    }
    // Flower planters against the four buildings (symmetric, off-route).
    const planterMat = std(0x6b4a35, 0.9);
    const flowerMats = [glow(0xf472b6, 0.35), glow(0xfacc15, 0.35), glow(0xf8fafc, 0.3)];
    for (const [px, pz] of [[15.9, 26], [-15.9, 26], [15.9, -26], [-15.9, -26]] as const) {
      box(planterMat, [px, 0.32, pz], [2.2, 0.64, 0.8]);
      ball(mats.foliage, [px, 0.85, pz], [2.1, 0.75, 0.85]);
      for (let f = 0; f < 5; f++) {
        ball(flowerMats[f % 3], [px - 0.8 + f * 0.4, 1.12, pz + (f % 2 ? 0.18 : -0.18)], [0.2, 0.2, 0.2]);
      }
    }
  } else if (mapId === 'complexo_industrial') {
    // Yellow gantry crane spanning the hangar over the bridge: runway rails,
    // bridge beam, trolley, cable and empty spreader bar high above the deck.
    const craneMat = std(0xd97706, 0.5, 0.45);
    for (const rx of [-20, 20]) box(mats.metalDark, [rx, 11.15, 0], [0.55, 0.55, 84]);
    box(craneMat, [0, 10.45, 0], [42, 0.95, 1.15]);
    box(mats.crateHazard, [0, 9.9, 0], [42, 0.22, 1.2]);
    for (const rx of [-20, 20]) box(craneMat, [rx, 10.9, 0], [1.6, 0.7, 2.6]);
    box(mats.metalDark, [-6, 9.75, 0], [2.2, 0.85, 1.7]);
    cyl(mats.metalDark, [-6, 8.7, 0], [0.09, 1.5, 0.09]);
    box(craneMat, [-6, 7.85, 0], [0.7, 0.5, 0.7]);
    box(mats.metalDark, [-6, 7.5, 0], [4.6, 0.28, 0.5]);
    // Static light cones under the bay lights; the north-east one is the
    // "faulty" lamp: dimmer and warmer (no per-frame flicker available).
    const coneMat = beamMat(0xbae6fd, 0.05);
    const faultyMat = beamMat(0xfb923c, 0.028);
    for (const [lx, lz] of [[-14, 18], [14, 18], [-14, -18], [14, -18]] as const) {
      beam(lx === 14 && lz === -18 ? faultyMat : coneMat, [lx, 11.2, lz], [lx, 5.6, lz], 0.55, 2.6);
    }
    // Cable spools in dead corners (rotational pair).
    const spoolMat = mats.woodPlank;
    for (const s of [1, -1]) {
      const spool = cyl(spoolMat, [42 * s, 0.85, 48 * s], [1.7, 1.1, 1.7], [0, 0, Math.PI / 2]);
      spool.castShadow = true;
      cyl(mats.metalDark, [42 * s, 0.85, 48 * s], [0.55, 1.3, 0.55], [0, 0, Math.PI / 2]);
    }
  } else if (mapId === 'labirinto_noturno') {
    // Watchtower monolith east of the arena: dark shaft, cyan slit and ring.
    const towerMat = std(0x1b2739, 0.85, 0.2);
    box(towerMat, [58, 9.5, 0], [6, 19, 6]);
    box(towerMat, [58, 19.4, 0], [7, 0.8, 7]);
    box(mats.glowCyan, [54.92, 10, 0], [0.16, 13, 0.55]);
    const ring = place(new THREE.Mesh(unitTorus, mats.glowCyan), [54.8, 15.5, 0], [4.4, 4.4, 4.4], [0, Math.PI / 2, 0]);
    ring.castShadow = false;
    ball(glow(0xef4444, 1.8), [58, 20.3, 0], [0.5, 0.5, 0.5]);
    // Crescent moon + halo high over the north-east.
    const moonMat = track(new THREE.MeshBasicMaterial({ color: 0xe8f4ff, fog: false }));
    place(new THREE.Mesh(unitCircle, beamMat(0x7dd3fc, 0.16)), [82, 44, -92], [30, 30, 1], [0, -0.65, 0]);
    place(new THREE.Mesh(unitCircle, moonMat), [82, 44, -92], [17, 17, 1], [0, -0.65, 0]);
    const biteMat = track(new THREE.MeshBasicMaterial({ color: 0x0a1830, fog: false }));
    place(new THREE.Mesh(unitCircle, biteMat), [86.5, 47, -90.5], [14.5, 14.5, 1], [0, -0.65, 0]);
    // Crossing searchlight beams from the east flood towers (static).
    const searchMat = beamMat(0x7dd3fc, 0.045);
    beam(searchMat, [44.6, 8.4, 36], [14, 0.4, -10], 0.4, 3.4);
    beam(searchMat, [44.6, 8.4, -36], [14, 0.4, 10], 0.4, 3.4);
    // Red beacons on the six flood masts + cyan floor chevrons at the
    // avenue maze mouths, pointing toward mid.
    const beaconMat = glow(0xef4444, 1.7);
    for (const [mx, mz] of [[-45.2, -36], [45.2, -36], [-45.2, 0], [45.2, 0], [-45.2, 36], [45.2, 36]] as const) {
      ball(beaconMat, [mx, 8.95, mz], [0.42, 0.42, 0.42]);
    }
    for (const s of [1, -1]) {
      for (const side of [-1, 1]) {
        const arm = box(mats.glowCyan, [side * 0.55, 0.035, s * 31.5], [1.5, 0.03, 0.24]);
        arm.rotation.y = -side * s * (Math.PI / 4);
      }
    }
  } else if (mapId === 'porto_docas') {
    // Striped lighthouse on the east mole, beam sweeping (statically) over
    // the docks; rocks at its foot, gulls frozen in the dawn sky.
    const redMat = std(0xb91c1c, 0.7);
    const whiteMat = std(0xe7e5e4, 0.75);
    for (let i = 0; i < 5; i++) {
      const d = 5.6 - i * 0.45;
      cyl(i % 2 ? whiteMat : redMat, [74, 2 + i * 4, -4], [d, 4.05, d]);
    }
    cyl(mats.metalDark, [74, 20.3, -4], [4.8, 0.55, 4.8]);
    cyl(glow(0xfde68a, 2.0), [74, 21.7, -4], [2.7, 2.3, 2.7]);
    cone(redMat, [74, 24.1, -4], [3.9, 2.6, 3.9]);
    beam(beamMat(0xfde68a, 0.055), [72.5, 21.7, -4], [28, 1.5, 12], 0.9, 5.2);
    const rockMat = std(0x3f4753, 0.95);
    for (const [rx, rz, rs] of [[70, -9, 3.4], [78, -8, 2.6], [71, 1.5, 2.8], [77.5, 0.5, 3.8]] as const) {
      place(new THREE.Mesh(unitRock, rockMat), [rx, 0.2, rz], [rs, rs * 0.55, rs], [0, rx, 0]);
    }
    const gullMat = std(0xf1f5f9, 0.8);
    for (const [gx, gy, gz] of [[56, 17, -18], [62, 20, -8], [58, 15, 8], [66, 22, 14], [52, 19, 20]] as const) {
      for (const side of [-1, 1]) {
        const wing = box(gullMat, [gx + side * 0.55, gy + 0.18, gz], [1.25, 0.07, 0.3]);
        wing.rotation.z = side * 0.42;
      }
    }
    // Life rings on the east wall + rope coils in the plaza corners.
    const ringMat = std(0xea580c, 0.65);
    for (const rz of [14, -14]) {
      place(new THREE.Mesh(unitTorus, ringMat), [45.45, 2.1, rz], [1.35, 1.35, 1.35], [0, Math.PI / 2, 0]);
    }
    const ropeMat = std(0xa68a5f, 0.95);
    for (const s of [1, -1]) {
      place(new THREE.Mesh(unitTorus, ropeMat), [43, 0.14, 24 * s], [1.5, 1.5, 0.55], [Math.PI / 2, 0, 0]);
      place(new THREE.Mesh(unitTorus, ropeMat), [43, 0.34, 24 * s], [1.05, 1.05, 0.5], [Math.PI / 2, 0, 0]);
    }
  } else {
    // Vila: ruined chapel north-east of the arena — nave with a half-collapsed
    // roof, bell tower with a faint lit arch, tilted cross.
    const chapelMat = std(0x6e675c, 0.95);
    const roofMat = std(0x4a3a30, 0.92);
    box(chapelMat, [64, 4.5, -34], [16, 9, 12]);
    const roofA = box(roofMat, [64, 10.6, -36.9], [17, 0.35, 7.4]);
    roofA.rotation.x = 0.52;
    const roofB = box(roofMat, [66, 9.7, -30.4], [12, 0.35, 6.4]);
    roofB.rotation.x = -0.78; // collapsed half, sagging into the nave
    box(chapelMat, [57.5, 8.5, -39.5], [5, 17, 5]);
    box(roofMat, [57.5, 17.4, -39.5], [5.8, 0.7, 5.8]);
    box(glow(0xfbbf24, 0.85), [54.92, 13.6, -39.5], [0.14, 3.1, 1.9]);
    cone(std(0x2c2a26, 0.7, 0.4), [54.75, 13.1, -39.5], [1.15, 1.5, 1.15]);
    const crossV = box(std(0x3a362f, 0.9), [57.5, 18.9, -39.5], [0.22, 2.6, 0.22]);
    crossV.rotation.z = 0.14;
    const crossH = box(std(0x3a362f, 0.9), [57.32, 19.35, -39.5], [0.2, 0.2, 1.5]);
    crossH.rotation.z = 0.14;
    for (const wz of [-35.5, -31.5]) {
      box(glow(0xfbbf24, 0.55), [55.92, 5.2, wz], [0.14, 2.6, 1.3]);
    }
    // Dead trees in rotational dead corners + crows on the ruin walls +
    // ivy creeping over the oficina/armazém masonry.
    const deadMat = std(0x35302a, 0.95);
    for (const s of [1, -1]) {
      const tx = -43 * s;
      const tz = 49 * s;
      rod(deadMat, [tx, 0, tz], [tx + 0.5 * s, 3.6, tz - 0.4 * s], 0.21);
      rod(deadMat, [tx + 0.5 * s, 3.6, tz - 0.4 * s], [tx - 1.5 * s, 5.2, tz + 0.6 * s], 0.09);
      rod(deadMat, [tx + 0.5 * s, 3.6, tz - 0.4 * s], [tx + 2.0 * s, 5.6, tz - 1.2 * s], 0.08);
      rod(deadMat, [tx + 0.35 * s, 2.6, tz - 0.3 * s], [tx - 1.7 * s, 3.9, tz - 1.4 * s], 0.07);
    }
    const crowMat = std(0x111318, 0.9);
    for (const [cx, cy, cz] of [[43.6, 2.62, 28.2], [43.6, 2.62, -33.8], [42, 1.85, 27]] as const) {
      ball(crowMat, [cx, cy, cz], [0.52, 0.42, 0.34]);
      ball(crowMat, [cx - 0.26, cy + 0.2, cz], [0.26, 0.26, 0.26]);
      const tail = box(crowMat, [cx + 0.34, cy + 0.05, cz], [0.42, 0.07, 0.2]);
      tail.rotation.z = -0.5;
    }
    const ivyMat = std(0x2f4a2c, 0.95);
    for (const s of [1, -1]) {
      ball(ivyMat, [43.2, 1.5, 29.2 * s], [0.5, 2.2, 2.6]);
      ball(ivyMat, [43.25, 0.9, 33.4 * s], [0.45, 1.5, 1.8]);
      ball(ivyMat, [38.2, 1.1, 34.6 * s], [2.0, 1.7, 0.45]);
    }
    // Fallen village signpost in the north-west dead corner.
    const post = cyl(deadMat, [-42.5, 0.5, -49], [0.14, 2.6, 0.14], [0, 0, 1.25]);
    post.castShadow = false;
    box(mats.woodPlank, [-41.6, 0.28, -49.6], [1.7, 0.42, 0.08], [0.2, 0.5, 0.15]);
  }

  return grp;
}

export function buildNeighborhoodWorld(
  scene: THREE.Scene,
  mats: MaterialBank,
  isSoftwareGl: boolean,
  mapId: MapId = 'bairro_urbano',
): WorldVisuals {
  const worldGroup = new THREE.Group();
  const ownedDisposables: Array<{ dispose: () => void }> = [];
  const healthStations: HealthStationVisualHandle[] = [];
  const mysteryChests: MysteryChestVisualHandle[] = [];
  const shieldPickups: ShieldPickupVisualHandle[] = [];

  const isIndustrial = mapId === 'complexo_industrial';
  const isLabyrinth = mapId === 'labirinto_noturno';
  const isPorto = mapId === 'porto_docas';
  const isVila = mapId === 'vila_abandonada';

  // 1. Map-specific Sky Dome
  const skyGeo = new THREE.SphereGeometry(240, 24, 16);
  const skyMat = isIndustrial
    ? new THREE.MeshBasicMaterial({ color: 0x162235, side: THREE.BackSide, fog: false })
    : isLabyrinth || isVila
      ? new THREE.MeshBasicMaterial({ map: mats.nightSkyTexture, side: THREE.BackSide, fog: false })
      : new THREE.MeshBasicMaterial({ map: mats.skyTexture, side: THREE.BackSide, fog: false });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  worldGroup.add(skyDome);
  ownedDisposables.push(skyGeo, skyMat);

  // 2. Outer skirt ground + split arena ground around sunken underpass pit
  const outerGroundMat = new THREE.MeshStandardMaterial({
    color: isLabyrinth ? 0x101829 : isIndustrial ? 0x202a3b : 0x2c323d,
    roughness: 0.94,
  });
  ownedDisposables.push(outerGroundMat);
  const skirtSpecs: Array<[number, number, number, number]> = [
    [0, -113.5, 340, 113],
    [0, 113.5, 340, 113],
    [-108.5, 0, 123, 114],
    [108.5, 0, 123, 114],
  ];
  for (const [sx, sz, sw, sd] of skirtSpecs) {
    const g = new THREE.PlaneGeometry(sw, sd);
    const m = new THREE.Mesh(g, outerGroundMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(sx, -0.02, sz);
    m.receiveShadow = true;
    worldGroup.add(m);
    ownedDisposables.push(g);
  }

  // Playable arena floor slabs around Sunken Underpass pit (X=6..10, Z=-22..+22)
  const asphaltSlabs: Array<[number, number, number, number]> = [
    [-20.5, 0, 53, 114],
    [28.5, 0, 37, 114],
    [8, -39.5, 4, 35],
    [8, 39.5, 4, 35],
  ];
  const floorMat = isIndustrial
    ? mats.diamondPlate
    : isLabyrinth || isVila
      ? new THREE.MeshStandardMaterial({
          map: mats.asphalt.map,
          color: isVila ? 0x77806e : 0x8fa3bd,
          roughness: 0.86,
          metalness: 0.14,
        })
      : mats.asphalt;
  if (isLabyrinth || isVila) ownedDisposables.push(floorMat);

  for (const [ax, az, aw, ad] of asphaltSlabs) {
    const g = new THREE.PlaneGeometry(aw, ad);
    const m = new THREE.Mesh(g, floorMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(ax, 0, az);
    m.receiveShadow = true;
    worldGroup.add(m);
    ownedDisposables.push(g);
  }

  // Sidewalks / Loading Platforms flanking central lane
  const swGeo = new THREE.BoxGeometry(7.2, 0.08, 108);
  const padMat = isIndustrial ? mats.metalDark : mats.sidewalk;
  for (const sx of [-14.8, 14.8]) {
    const sw = new THREE.Mesh(swGeo, padMat);
    sw.position.set(sx, 0.04, 0);
    sw.receiveShadow = true;
    worldGroup.add(sw);
  }
  const eastPlazaGeo = new THREE.BoxGeometry(10.5, 0.07, 46);
  const eastPlazaPad = new THREE.Mesh(eastPlazaGeo, padMat);
  eastPlazaPad.position.set(36.2, 0.035, 0);
  eastPlazaPad.receiveShadow = true;
  worldGroup.add(eastPlazaPad);
  ownedDisposables.push(swGeo, eastPlazaGeo);

  // Lane markings
  const stripeGeo = new THREE.PlaneGeometry(0.32, 3.2);
  const stripeMat = new THREE.MeshBasicMaterial({
    color: isIndustrial ? 0xf59e0b : isLabyrinth ? 0x38bdf8 : 0xe5e7eb,
    transparent: isLabyrinth,
    opacity: isLabyrinth ? 0.38 : 1,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  for (let z = -48; z <= 48; z += 7.5) {
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(0, 0.018, z);
    worldGroup.add(stripe);
  }
  if (!isLabyrinth && !isIndustrial) {
    const crossGeo = new THREE.PlaneGeometry(0.75, 2.2);
    for (const cz of [-25, 25]) {
      for (let cx = -9; cx <= 4; cx += 1.6) {
        const cw = new THREE.Mesh(crossGeo, stripeMat);
        cw.rotation.x = -Math.PI / 2;
        cw.position.set(cx, 0.018, cz);
        worldGroup.add(cw);
      }
    }
    ownedDisposables.push(crossGeo);
  }
  ownedDisposables.push(stripeGeo, stripeMat);

  // Perimeter walls
  const periH = isIndustrial ? 12.2 : isLabyrinth ? 5.2 : isPorto ? 4.2 : isVila ? 3.8 : 3.4;
  const perimeterWallMat = isIndustrial
    ? new THREE.MeshStandardMaterial({ map: mats.metalCorrugatedTex, color: 0x7d8ea3, roughness: 0.62, metalness: 0.5 })
    : isPorto
      ? new THREE.MeshStandardMaterial({ map: mats.metalCorrugatedTex, color: 0x4f7d86, roughness: 0.66, metalness: 0.42 })
      : isLabyrinth
        ? new THREE.MeshStandardMaterial({ map: mats.concrete.map, color: 0x334155, roughness: 0.88 })
        : isVila
          ? new THREE.MeshStandardMaterial({ map: mats.concrete.map, color: 0x55584c, roughness: 0.92 })
          : mats.concrete;
  if (isIndustrial || isLabyrinth || isPorto || isVila) ownedDisposables.push(perimeterWallMat);

  const periNS = new THREE.BoxGeometry(94, periH, 1.2);
  for (const pz of [-56.2, 56.2]) {
    const wall = new THREE.Mesh(periNS, perimeterWallMat);
    wall.position.set(0, periH / 2, pz);
    wall.receiveShadow = true;
    worldGroup.add(wall);
  }
  const periEW = new THREE.BoxGeometry(1.2, periH, 114);
  for (const px of [-46.2, 46.2]) {
    const wall = new THREE.Mesh(periEW, perimeterWallMat);
    wall.position.set(px, periH / 2, 0);
    wall.receiveShadow = true;
    worldGroup.add(wall);
  }
  ownedDisposables.push(periNS, periEW);

  // INDUSTRIAL ENCLOSED HANGAR ROOF, TRUSSES & OVERHEAD BAY LIGHTS
  if (isIndustrial) {
    const roofDeckMat = new THREE.MeshStandardMaterial({ map: mats.metalCorrugatedTex, color: 0x46586e, roughness: 0.82, metalness: 0.35 });
    const trussMat = mats.metalDark;
    const bayLightMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    ownedDisposables.push(roofDeckMat, bayLightMat);

    for (const wx of [-26.5, 26.5]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(39, 0.35, 114), roofDeckMat);
      wing.position.set(wx, 12.2, 0);
      worldGroup.add(wing);
    }
    const centerRoof = new THREE.Mesh(new THREE.BoxGeometry(14, 0.35, 114), mats.glass);
    centerRoof.position.set(0, 12.22, 0);
    worldGroup.add(centerRoof);

    for (let tz = -36; tz <= 36; tz += 18) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(92, 0.75, 0.6), trussMat);
      beam.position.set(0, 11.75, tz);
      worldGroup.add(beam);

      for (const px of [-45.2, 45.2]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.7, 12.0, 0.7), trussMat);
        col.position.set(px, 6.0, tz);
        worldGroup.add(col);
      }

      for (const lx of [-14, 0, 14]) {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.7), bayLightMat);
        lamp.position.set(lx, 11.3, tz);
        worldGroup.add(lamp);
      }
    }
  } else if (isLabyrinth) {
    const towerMat = mats.metalDark;
    const floodMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    ownedDisposables.push(floodMat);

    for (const [tx, tz] of [
      [-45.2, -36], [45.2, -36],
      [-45.2, 0], [45.2, 0],
      [-45.2, 36], [45.2, 36],
    ]) {
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.48, 8.6, 0.48), towerMat);
      mast.position.set(tx, 4.3, tz);
      const armX = tx < 0 ? tx + 0.55 : tx - 0.55;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.24), towerMat);
      arm.position.set(armX, 8.6, tz);
      const head = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.34, 1.3), floodMat);
      head.position.set(armX, 8.42, tz);
      worldGroup.add(mast, arm, head);
    }
  } else if (isPorto) {
    // Dock backdrop (visual only, outside the perimeter): water to the east,
    // two crane silhouettes and stacked containers on the quay.
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x155e6b, roughness: 0.25, metalness: 0.35 });
    const craneMat = new THREE.MeshStandardMaterial({ color: 0x2c3542, roughness: 0.8, metalness: 0.3 });
    ownedDisposables.push(waterMat, craneMat);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(150, 240), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(122, -0.35, 0);
    worldGroup.add(water);
    ownedDisposables.push(water.geometry);
    for (const cz of [-26, 22]) {
      const legA = new THREE.Mesh(new THREE.BoxGeometry(1.2, 26, 1.2), craneMat);
      legA.position.set(62, 13, cz - 7);
      const legB = legA.clone();
      legB.position.z = cz + 7;
      const boom = new THREE.Mesh(new THREE.BoxGeometry(30, 1.4, 1.4), craneMat);
      boom.position.set(72, 25.4, cz);
      const mast = new THREE.Mesh(new THREE.BoxGeometry(1.0, 9, 1.0), craneMat);
      mast.position.set(60, 29.5, cz);
      const cable = new THREE.Mesh(new THREE.BoxGeometry(0.14, 13, 0.14), craneMat);
      cable.position.set(82, 18.5, cz);
      const hookBox = new THREE.Mesh(new THREE.BoxGeometry(6, 2.6, 2.6),
        new THREE.MeshStandardMaterial({ map: mats.metalCorrugatedTex, color: 0xb45309, roughness: 0.6, metalness: 0.4 }));
      hookBox.position.set(82, 10.6, cz);
      ownedDisposables.push(legA.geometry, boom.geometry, mast.geometry, cable.geometry, hookBox.geometry, hookBox.material as THREE.Material);
      worldGroup.add(legA, legB, boom, mast, cable, hookBox);
    }
    const stackColors = [0x0f766e, 0x1e3a8a, 0x991b1b, 0xb45309];
    stackColors.forEach((c, i) => {
      const m = new THREE.MeshStandardMaterial({ map: mats.metalCorrugatedTex, color: c, roughness: 0.62, metalness: 0.4 });
      ownedDisposables.push(m);
      const box = new THREE.Mesh(new THREE.BoxGeometry(12, 2.8, 2.8), m);
      box.position.set(54, 1.4 + (i % 2) * 2.85, -34 + i * 15);
      ownedDisposables.push(box.geometry);
      worldGroup.add(box);
    });
  } else {
    const skyBuildingMat = new THREE.MeshStandardMaterial({ color: isVila ? 0x1c2420 : 0x262e45, roughness: 0.88, metalness: 0.12 });
    const winGlowMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    ownedDisposables.push(skyBuildingMat, winGlowMat);

    const skylineSpecs: Array<[number, number, number, number, number]> = [
      [-64, -64, 16, 26, 16],
      [-34, -72, 18, 34, 15],
      [0, -76, 20, 42, 16],
      [34, -72, 18, 30, 15],
      [64, -62, 16, 24, 16],
      [-66, 0, 14, 20, 22],
      [66, 0, 14, 22, 22],
      [-64, 62, 16, 24, 16],
      [0, 76, 22, 28, 16],
      [64, 62, 16, 26, 16],
    ];
    const winGeo = new THREE.BoxGeometry(1.5, 1.1, 0.2);
    ownedDisposables.push(winGeo);
    for (const [bx, bz, bw, bh, bd] of skylineSpecs) {
      const bGeo = new THREE.BoxGeometry(bw, bh, bd);
      const bMesh = new THREE.Mesh(bGeo, skyBuildingMat);
      bMesh.position.set(bx, bh / 2 - 0.1, bz);
      worldGroup.add(bMesh);
      ownedDisposables.push(bGeo);

      const faceZ = bz < 0 ? bz + bd / 2 + 0.05 : bz - bd / 2 - 0.05;
      for (let wy = 7; wy < bh - 4; wy += 6.5) {
        const wMesh = new THREE.Mesh(winGeo, winGlowMat);
        wMesh.position.set(bx + ((wy % 13) - 6) * 0.45, wy, faceZ);
        worldGroup.add(wMesh);
      }
    }
  }

  // 3. Enterable Buildings
  for (const h of HOUSES) {
    const wallMat = isIndustrial
      ? new THREE.MeshStandardMaterial({ map: mats.metalCorrugatedTex, color: 0x7d92ad, roughness: 0.5, metalness: 0.55 })
      : isPorto
        ? new THREE.MeshStandardMaterial({ map: mats.metalCorrugatedTex, color: 0x64808c, roughness: 0.58, metalness: 0.45 })
        : isLabyrinth
          ? new THREE.MeshStandardMaterial({ map: mats.concrete.map, color: 0x334155, roughness: 0.86, metalness: 0.18 })
          : createBrickWallMaterial(isVila ? 0x6e4a3a : h.wallColor);
    const trimMat = new THREE.MeshStandardMaterial({
      color: isIndustrial ? 0x1e293b : isLabyrinth ? 0x162033 : isPorto ? 0x1f3a42 : isVila ? 0x2c2a26 : h.trimColor,
      roughness: 0.72,
      metalness: 0.15,
    });
    ownedDisposables.push(wallMat, trimMat);

    const houseGrp = new THREE.Group();
    const halfW = h.w / 2;
    const halfD = h.d / 2;
    const wallT = 0.55;
    const doorW = 2.6;
    const winW = 2.8;
    const winBottom = 1.05;
    const winTop = 2.85;

    const fl = new THREE.Mesh(new THREE.BoxGeometry(h.w - 0.3, 0.1, h.d - 0.3), mats.houseFloor);
    fl.position.set(h.x, 0.05, h.z);
    fl.receiveShadow = true;
    houseGrp.add(fl);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(h.w + 0.5, 0.35, h.d + 0.5), trimMat);
    roof.position.set(h.x, h.h + 0.175, h.z);
    roof.castShadow = true;
    roof.receiveShadow = true;
    houseGrp.add(roof);

    const addWallSeg = (cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, mat = wallMat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      m.position.set(cx, cy, cz);
      m.castShadow = true;
      m.receiveShadow = true;
      houseGrp.add(m);
    };

    // Team-colour lintel stripe over every door: blue half vs red half of
    // the map is readable from down the avenue, whichever building it is.
    const doorAccent = h.z > 0 ? mats.paintBlue : mats.paintRed;

    const buildNS = (side: 'N' | 'S', zPos: number) => {
      if (h.doorSides.includes(side)) {
        const segW = (h.w - doorW) / 2;
        addWallSeg(h.x - halfW + segW / 2, h.h / 2, zPos, segW, h.h, wallT);
        addWallSeg(h.x + halfW - segW / 2, h.h / 2, zPos, segW, h.h, wallT);
        addWallSeg(h.x, (2.75 + h.h) / 2, zPos, doorW, h.h - 2.75, wallT);
        addWallSeg(h.x, 2.78, zPos, doorW + 0.14, 0.1, wallT + 0.12, mats.metalDark);
        addWallSeg(h.x, 3.02, zPos, doorW + 0.34, 0.24, wallT + 0.18, doorAccent);
      } else if (h.windowSides.includes(side)) {
        const segW = (h.w - winW) / 2;
        addWallSeg(h.x - halfW + segW / 2, h.h / 2, zPos, segW, h.h, wallT);
        addWallSeg(h.x + halfW - segW / 2, h.h / 2, zPos, segW, h.h, wallT);
        addWallSeg(h.x, winBottom / 2, zPos, winW, winBottom, wallT);
        addWallSeg(h.x, winBottom + 0.04, zPos, winW + 0.12, 0.08, wallT + 0.14, mats.metalDark);
        addWallSeg(h.x, (winTop + h.h) / 2, zPos, winW, h.h - winTop, wallT);
        addWallSeg(h.x, winTop - 0.04, zPos, winW + 0.12, 0.08, wallT + 0.14, mats.metalDark);
      } else {
        addWallSeg(h.x, h.h / 2, zPos, h.w, h.h, wallT);
      }
    };

    const buildEW = (side: 'E' | 'W', xPos: number) => {
      if (h.doorSides.includes(side)) {
        const segD = (h.d - doorW) / 2;
        addWallSeg(xPos, h.h / 2, h.z - halfD + segD / 2, wallT, h.h, segD);
        addWallSeg(xPos, h.h / 2, h.z + halfD - segD / 2, wallT, h.h, segD);
        addWallSeg(xPos, (2.75 + h.h) / 2, h.z, wallT, h.h - 2.75, doorW);
        addWallSeg(xPos, 2.78, h.z, wallT + 0.12, 0.1, doorW + 0.14, mats.metalDark);
        addWallSeg(xPos, 3.02, h.z, wallT + 0.18, 0.24, doorW + 0.34, doorAccent);
      } else if (h.windowSides.includes(side)) {
        const segD = (h.d - winW) / 2;
        addWallSeg(xPos, h.h / 2, h.z - halfD + segD / 2, wallT, h.h, segD);
        addWallSeg(xPos, h.h / 2, h.z + halfD - segD / 2, wallT, h.h, segD);
        addWallSeg(xPos, winBottom / 2, h.z, wallT, winBottom, winW);
        addWallSeg(xPos, winBottom + 0.04, h.z, wallT + 0.14, 0.08, winW + 0.12, mats.metalDark);
        addWallSeg(xPos, (winTop + h.h) / 2, h.z, wallT, h.h - winTop, winW);
        addWallSeg(xPos, winTop - 0.04, h.z, wallT + 0.14, 0.08, winW + 0.12, mats.metalDark);
      } else {
        addWallSeg(xPos, h.h / 2, h.z, wallT, h.h, h.d);
      }
    };

    buildNS('N', h.z - halfD);
    buildNS('S', h.z + halfD);
    buildEW('W', h.x - halfW);
    buildEW('E', h.x + halfW);

    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.6), mats.lampGlow);
    bulb.position.set(h.x, h.h - 0.1, h.z);
    houseGrp.add(bulb);

    worldGroup.add(houseGrp);
  }

  // 3b. Walkable East Rooftop Parapets, Stair Landings & Exterior Steel Stairs (shifted clear to X=28.0..30.2)
  for (const r of ROOFTOPS) {
    const isBlue = r.houseId === 'house_blue_east';
    const roofY = r.topY;
    const pH = 0.92;
    const rw = r.maxX - r.minX;
    const rd = r.maxZ - r.minZ;
    const rcx = (r.minX + r.maxX) / 2;
    const rcz = (r.minZ + r.maxZ) / 2;

    const addParapet = (cx: number, cz: number, sx: number, sz: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, pH, sz), mats.concrete);
      m.position.set(cx, roofY + pH / 2, cz);
      m.castShadow = true;
      m.receiveShadow = true;
      worldGroup.add(m);
    };
    addParapet(r.minX + 0.18, rcz, 0.36, rd);
    addParapet(rcx, r.minZ + 0.18, rw, 0.36);
    addParapet(rcx, r.maxZ - 0.18, rw, 0.36);
    const eMin = isBlue ? 16.0 : r.minZ;
    const eMax = isBlue ? r.maxZ : -16.0;
    addParapet(r.maxX - 0.18, (eMin + eMax) / 2, 0.36, Math.abs(eMax - eMin));

    const lw = r.landingMaxX - r.landingMinX;
    const ld = r.landingMaxZ - r.landingMinZ;
    const lcx = (r.landingMinX + r.landingMaxX) / 2;
    const lcz = (r.landingMinZ + r.landingMaxZ) / 2;

    const landing = new THREE.Mesh(new THREE.BoxGeometry(lw, 0.35, ld), mats.diamondPlate);
    landing.position.set(lcx, roofY - 0.175, lcz);
    landing.castShadow = true;
    landing.receiveShadow = true;
    worldGroup.add(landing);

    // Solid enclosed support tower directly beneath the top stair landing (grounds landing cleanly!)
    const landingTower = new THREE.Mesh(new THREE.BoxGeometry(lw - 0.1, roofY - 0.35, ld - 0.08), mats.concrete);
    landingTower.position.set(lcx, (roofY - 0.35) / 2, lcz);
    landingTower.castShadow = true;
    landingTower.receiveShadow = true;
    const landingTrim = new THREE.Mesh(new THREE.BoxGeometry(lw + 0.08, 0.16, ld + 0.08), mats.metalDark);
    landingTrim.position.set(lcx, roofY - 0.38, lcz);
    worldGroup.add(landingTower, landingTrim);

    // Perimeter safety railings around the landing (east outer rail + end rail matching parapet)
    const outerRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, ld + 0.35), mats.barrier);
    outerRail.position.set(30.15, roofY + 0.85, lcz);
    const farEdgeZ = isBlue ? r.landingMinZ + 0.08 : r.landingMaxZ - 0.08;
    const endRail = new THREE.Mesh(new THREE.BoxGeometry(lw, 0.08, 0.08), mats.barrier);
    endRail.position.set(lcx, roofY + 0.85, farEdgeZ);
    const cornerPost = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.94, 0.09), mats.metalDark);
    cornerPost.position.set(30.15, roofY + 0.44, farEdgeZ);
    const houseCornerPost = cornerPost.clone();
    houseCornerPost.position.set(27.75, roofY + 0.44, farEdgeZ);
    worldGroup.add(outerRail, endRail, cornerPost, houseCornerPost);

    const stairZStart = isBlue ? 22.5 : -22.5;
    const stairZEnd = isBlue ? 14.5 : -14.5;
    const stairX = 29.1;
    const stepCount = 15;
    const stepGeo = new THREE.BoxGeometry(2.15, 0.42, 0.72);
    ownedDisposables.push(stepGeo);
    for (let s = 0; s < stepCount; s++) {
      const t = (s + 0.5) / stepCount;
      const stepY = t * roofY - 0.18;
      const stepZ = stairZStart + (stairZEnd - stairZStart) * t;
      const stepMesh = new THREE.Mesh(stepGeo, mats.diamondPlate);
      stepMesh.position.set(stairX, stepY, stepZ);
      stepMesh.castShadow = true;
      stepMesh.receiveShadow = true;
      worldGroup.add(stepMesh);
    }
    const stairLen = Math.hypot(8.0, roofY);
    const stairTilt = isBlue ? Math.atan2(roofY, 8.0) : -Math.atan2(roofY, 8.0);
    for (const sx of [28.02, 30.15]) {
      const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.46, stairLen + 0.2), mats.metalDark);
      stringer.position.set(sx, roofY / 2 - 0.16, (stairZStart + stairZEnd) / 2);
      stringer.rotation.x = stairTilt;
      stringer.castShadow = true;
      worldGroup.add(stringer);

      const handrail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, stairLen), mats.barrier);
      handrail.position.set(sx, roofY / 2 + 0.85, (stairZStart + stairZEnd) / 2);
      handrail.rotation.x = stairTilt;
      worldGroup.add(handrail);

      for (const pt of [0.06, 0.36, 0.68, 0.96]) {
        const postY = pt * roofY;
        const postZ = stairZStart + (stairZEnd - stairZStart) * pt;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.94, 0.08), mats.metalDark);
        post.position.set(sx, postY + 0.42, postZ);
        post.castShadow = true;
        worldGroup.add(post);
      }
    }
    // Stepped solid concrete support piers beneath stairs (matches physical colliders cleanly!)
    const upperPier = new THREE.Mesh(new THREE.BoxGeometry(2.3, 3.35, 3.7), mats.concrete);
    upperPier.position.set(29.02, 1.675, isBlue ? 16.65 : -16.65);
    upperPier.castShadow = true;
    upperPier.receiveShadow = true;
    const lowerPier = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.5, 2.7), mats.concrete);
    lowerPier.position.set(29.02, 0.75, isBlue ? 19.85 : -19.85);
    lowerPier.castShadow = true;
    lowerPier.receiveShadow = true;
    worldGroup.add(upperPier, lowerPier);
  }

  // 4. Central Overpass Catwalk / Bridge + end abutments & ramp side skirts
  const bridgeGrp = new THREE.Group();
  const deckW = BRIDGE_DEF.deckMaxX - BRIDGE_DEF.deckMinX;
  const deckD = BRIDGE_DEF.deckMaxZ - BRIDGE_DEF.deckMinZ;
  const deckH = BRIDGE_DEF.deckTopY - BRIDGE_DEF.deckBottomY;
  const deckMat = isIndustrial ? mats.diamondPlate : mats.bridgeDeck;
  const deckMesh = new THREE.Mesh(new THREE.BoxGeometry(deckW, deckH, deckD), deckMat);
  deckMesh.position.set(0, BRIDGE_DEF.deckBottomY + deckH / 2, 0);
  deckMesh.castShadow = true;
  deckMesh.receiveShadow = true;
  bridgeGrp.add(deckMesh);

  const railGeo = new THREE.BoxGeometry(deckW, 1.05, 0.32);
  for (const rz of [BRIDGE_DEF.deckMinZ + 0.16, BRIDGE_DEF.deckMaxZ - 0.16]) {
    const rail = new THREE.Mesh(railGeo, isIndustrial ? mats.crateHazard : mats.barrier);
    rail.position.set(0, BRIDGE_DEF.deckTopY + 0.525, rz);
    rail.castShadow = true;
    bridgeGrp.add(rail);
  }

  // Bridge end abutments matching bridge_abutment_w / _e colliders
  const abutmentGeo = new THREE.BoxGeometry(0.55, BRIDGE_DEF.deckBottomY, 6.9);
  for (const ax of [-12.55, 12.55]) {
    const ab = new THREE.Mesh(abutmentGeo, mats.concrete);
    ab.position.set(ax, BRIDGE_DEF.deckBottomY / 2, 0);
    ab.castShadow = true;
    ab.receiveShadow = true;
    bridgeGrp.add(ab);
  }

  const pillarGeo = new THREE.BoxGeometry(1.1, BRIDGE_DEF.deckBottomY, 1.1);
  for (const px of [-11.5, 11.5]) {
    for (const pz of [-3.2, 3.2]) {
      const pil = new THREE.Mesh(pillarGeo, mats.concrete);
      pil.position.set(px, BRIDGE_DEF.deckBottomY / 2, pz);
      pil.castShadow = true;
      pil.receiveShadow = true;
      bridgeGrp.add(pil);
    }
  }

  for (const r of RAMPS) {
    if (r.axis === 'z') continue;
    const len = r.maxX - r.minX;
    const rampShape = new THREE.Shape();
    if (r.yEnd > r.yStart && r.xEnd > r.xStart) {
      rampShape.moveTo(0, 0);
      rampShape.lineTo(len, 0);
      rampShape.lineTo(len, BRIDGE_DEF.deckTopY);
      rampShape.closePath();
    } else {
      rampShape.moveTo(0, 0);
      rampShape.lineTo(len, 0);
      rampShape.lineTo(0, BRIDGE_DEF.deckTopY);
      rampShape.closePath();
    }
    const rampDepth = r.maxZ - r.minZ;
    const rampGeo = new THREE.ExtrudeGeometry(rampShape, { depth: rampDepth, bevelEnabled: false });
    const rampMesh = new THREE.Mesh(rampGeo, deckMat);
    rampMesh.position.set(r.minX, 0, r.minZ);
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    bridgeGrp.add(rampMesh);

    // Concrete ramp side curb beams along North & South edges of ramp
    const rampLen = Math.hypot(len, BRIDGE_DEF.deckTopY);
    const tilt = r.xEnd > r.xStart ? Math.atan2(BRIDGE_DEF.deckTopY, len) : -Math.atan2(BRIDGE_DEF.deckTopY, len);
    const sideCurbGeo = new THREE.BoxGeometry(rampLen, 0.36, 0.32);
    for (const rz of [r.minZ + 0.16, r.maxZ - 0.16]) {
      const curb = new THREE.Mesh(sideCurbGeo, mats.barrier);
      curb.position.set((r.minX + r.maxX) / 2, BRIDGE_DEF.deckTopY / 2 + 0.15, rz);
      curb.rotation.z = tilt;
      curb.castShadow = true;
      bridgeGrp.add(curb);
    }
    ownedDisposables.push(rampGeo, sideCurbGeo);
  }
  worldGroup.add(bridgeGrp);
  ownedDisposables.push(railGeo, pillarGeo, abutmentGeo);

  // 4b. Sunken Pedestrian Underpass
  const underGrp = new THREE.Group();
  const uW = UNDERPASS_DEF.maxX - UNDERPASS_DEF.minX;
  const uCx = (UNDERPASS_DEF.minX + UNDERPASS_DEF.maxX) / 2;
  const uFullLen = UNDERPASS_DEF.maxZ - UNDERPASS_DEF.minZ;
  const uWallH = Math.abs(UNDERPASS_DEF.floorY);

  const uFloor = new THREE.Mesh(new THREE.BoxGeometry(uW + 0.6, 0.35, uFullLen), mats.tunnelWall);
  uFloor.position.set(uCx, UNDERPASS_DEF.floorY - 0.175, 0);
  uFloor.receiveShadow = true;
  underGrp.add(uFloor);

  for (const wx of [UNDERPASS_DEF.minX - 0.275, UNDERPASS_DEF.maxX + 0.275]) {
    const uWall = new THREE.Mesh(new THREE.BoxGeometry(0.55, uWallH, uFullLen), mats.tunnelWall);
    uWall.position.set(wx, UNDERPASS_DEF.floorY / 2, 0);
    uWall.receiveShadow = true;
    underGrp.add(uWall);
  }

  const uCovLen = UNDERPASS_DEF.tunnelMaxZ - UNDERPASS_DEF.tunnelMinZ;
  const uRoof = new THREE.Mesh(new THREE.BoxGeometry(uW, 0.45, uCovLen), floorMat);
  uRoof.position.set(uCx, -0.225, 0);
  uRoof.receiveShadow = true;
  underGrp.add(uRoof);

  const buildUnderpassRamp = (zMin: number, zMax: number, southSlope: boolean) => {
    const len = zMax - zMin;
    const shape = new THREE.Shape();
    if (southSlope) {
      shape.moveTo(0, 0);
      shape.lineTo(len, 0);
      shape.lineTo(len, uWallH);
      shape.closePath();
    } else {
      shape.moveTo(0, 0);
      shape.lineTo(len, 0);
      shape.lineTo(0, uWallH);
      shape.closePath();
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: uW, bevelEnabled: false });
    geo.rotateY(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mats.sidewalk);
    mesh.position.set(UNDERPASS_DEF.maxX, UNDERPASS_DEF.floorY, zMin);
    mesh.receiveShadow = true;
    underGrp.add(mesh);
    ownedDisposables.push(geo);
  };
  buildUnderpassRamp(UNDERPASS_DEF.tunnelMaxZ, UNDERPASS_DEF.maxZ, true);
  buildUnderpassRamp(UNDERPASS_DEF.minZ, UNDERPASS_DEF.tunnelMinZ, false);

  for (const [zMin, zMax] of [
    [UNDERPASS_DEF.tunnelMaxZ, UNDERPASS_DEF.maxZ],
    [UNDERPASS_DEF.minZ, UNDERPASS_DEF.tunnelMinZ],
  ]) {
    const len = zMax - zMin;
    const zMid = (zMin + zMax) / 2;
    for (const rx of [UNDERPASS_DEF.minX - 0.18, UNDERPASS_DEF.maxX + 0.18]) {
      const rMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.92, len), mats.barrier);
      rMesh.position.set(rx, 0.46, zMid);
      rMesh.castShadow = true;
      underGrp.add(rMesh);

      const capPost = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.02, 0.34), mats.metalDark);
      capPost.position.set(rx, 0.51, zMid > 0 ? zMax : zMin);
      capPost.castShadow = true;
      underGrp.add(capPost);
    }
  }
  for (const pz of [UNDERPASS_DEF.tunnelMaxZ - 0.18, UNDERPASS_DEF.tunnelMinZ + 0.18]) {
    const pMesh = new THREE.Mesh(new THREE.BoxGeometry(uW, 0.92, 0.28), mats.barrier);
    pMesh.position.set(uCx, 0.46, pz);
    pMesh.castShadow = true;
    underGrp.add(pMesh);
  }

  const uLampGeo = new THREE.BoxGeometry(1.1, 0.08, 0.38);
  for (const uz of [-8, 0, 8]) {
    const ul = new THREE.Mesh(uLampGeo, mats.lampGlow);
    ul.position.set(uCx, UNDERPASS_DEF.ceilingY - 0.04, uz);
    underGrp.add(ul);
  }
  ownedDisposables.push(uLampGeo);
  if (!isSoftwareGl) {
    const uLight = new THREE.PointLight(0x38bdf8, 12, 18, 1.4);
    uLight.position.set(uCx, UNDERPASS_DEF.ceilingY - 0.4, 0);
    underGrp.add(uLight);
  }
  worldGroup.add(underGrp);

  // 5. Cross-Map Illuminated Tunnel (with side doorway lintel!)
  const tunnelGrp = new THREE.Group();
  const tLen = TUNNEL_DEF.maxZ - TUNNEL_DEF.minZ;
  const tWidth = TUNNEL_DEF.maxX - TUNNEL_DEF.minX;
  const tCenterX = (TUNNEL_DEF.minX + TUNNEL_DEF.maxX) / 2;

  // West wall split around the secret passage entry (matches colliders)
  const spDef = SECRET_PASSAGE_DEF;
  const westNorthLen = spDef.entryMinZ - TUNNEL_DEF.minZ;
  const tWestWall = new THREE.Mesh(
    new THREE.BoxGeometry(TUNNEL_DEF.wallThick, TUNNEL_DEF.roofY, westNorthLen),
    mats.tunnelWall,
  );
  tWestWall.position.set(TUNNEL_DEF.minX - TUNNEL_DEF.wallThick / 2, TUNNEL_DEF.roofY / 2, TUNNEL_DEF.minZ + westNorthLen / 2);
  tWestWall.castShadow = true;
  tWestWall.receiveShadow = true;
  const westSouthLen = TUNNEL_DEF.maxZ - spDef.entryMaxZ;
  const tWestWallS = new THREE.Mesh(
    new THREE.BoxGeometry(TUNNEL_DEF.wallThick, TUNNEL_DEF.roofY, westSouthLen),
    mats.tunnelWall,
  );
  tWestWallS.position.set(TUNNEL_DEF.minX - TUNNEL_DEF.wallThick / 2, TUNNEL_DEF.roofY / 2, spDef.entryMaxZ + westSouthLen / 2);
  tWestWallS.castShadow = true;
  tWestWallS.receiveShadow = true;
  const entryLintel = new THREE.Mesh(
    new THREE.BoxGeometry(TUNNEL_DEF.wallThick, TUNNEL_DEF.roofY - spDef.entryLintelY, spDef.entryMaxZ - spDef.entryMinZ),
    mats.tunnelWall,
  );
  entryLintel.position.set(
    TUNNEL_DEF.minX - TUNNEL_DEF.wallThick / 2,
    (TUNNEL_DEF.roofY + spDef.entryLintelY) / 2,
    (spDef.entryMinZ + spDef.entryMaxZ) / 2,
  );
  entryLintel.castShadow = true;
  tunnelGrp.add(tWestWall, tWestWallS, entryLintel);

  // Secret service passage shell (matches secret_* colliders in mapData)
  const spLen = spDef.maxZ - spDef.minZ;
  const spCz = (spDef.minZ + spDef.maxZ) / 2;
  const secretParts: Array<[number, number, number, number, number, number]> = [
    // [w, h, d, x, y, z]
    [0.4, spDef.roofY, spLen, spDef.minX - 0.2, spDef.roofY / 2, spCz], // west wall
    [0.4, spDef.roofY, TUNNEL_DEF.minZ - spDef.minZ, spDef.maxX + 0.2, spDef.roofY / 2, (spDef.minZ + TUNNEL_DEF.minZ) / 2], // east wall N
    [spDef.maxX - spDef.minX + 0.8, spDef.roofY, 0.4, (spDef.minX + spDef.maxX) / 2, spDef.roofY / 2, spDef.maxZ + 0.2], // dead end
    [spDef.exitMinX - (spDef.minX - 0.4), spDef.roofY, 0.4, (spDef.minX - 0.4 + spDef.exitMinX) / 2, spDef.roofY / 2, spDef.minZ - 0.2], // exit wall W
    [spDef.maxX + 0.4 - spDef.exitMaxX, spDef.roofY, 0.4, (spDef.exitMaxX + spDef.maxX + 0.4) / 2, spDef.roofY / 2, spDef.minZ - 0.2], // exit wall E
    [spDef.exitMaxX - spDef.exitMinX, spDef.roofY - spDef.exitLintelY, 0.4, (spDef.exitMinX + spDef.exitMaxX) / 2, (spDef.roofY + spDef.exitLintelY) / 2, spDef.minZ - 0.2], // exit lintel
  ];
  for (const [pw, ph, pd, px, py, pz] of secretParts) {
    const part = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), mats.tunnelWall);
    part.position.set(px, py, pz);
    part.castShadow = true;
    part.receiveShadow = true;
    tunnelGrp.add(part);
    ownedDisposables.push(part.geometry);
  }
  const secretRoof = new THREE.Mesh(
    new THREE.BoxGeometry(spDef.maxX - spDef.minX + 0.9, 0.35, spLen + 0.9),
    mats.concrete,
  );
  secretRoof.position.set((spDef.minX + spDef.maxX) / 2, spDef.roofY + 0.175, spCz);
  secretRoof.castShadow = true;
  secretRoof.receiveShadow = true;
  tunnelGrp.add(secretRoof);
  ownedDisposables.push(secretRoof.geometry);
  // Dim amber ceiling strips inside the passage (emissive only, cheap)
  const secretStripGeo = new THREE.BoxGeometry(0.7, 0.06, 0.35);
  for (let sz = -26; sz <= 18; sz += 11) {
    const strip = new THREE.Mesh(secretStripGeo, mats.lampGlow);
    strip.position.set((spDef.minX + spDef.maxX) / 2, spDef.roofY - 0.04, sz);
    tunnelGrp.add(strip);
  }
  ownedDisposables.push(secretStripGeo);
  if (!isSoftwareGl) {
    const secretLight = new THREE.PointLight(0xff9a3c, 7, 17, 1.6);
    secretLight.position.set((spDef.minX + spDef.maxX) / 2, spDef.roofY - 0.6, -4);
    tunnelGrp.add(secretLight);
  }

  const northLen = TUNNEL_DEF.sideOpeningMinZ - TUNNEL_DEF.minZ;
  const tEastN = new THREE.Mesh(
    new THREE.BoxGeometry(TUNNEL_DEF.wallThick, TUNNEL_DEF.roofY, northLen),
    mats.tunnelWall,
  );
  tEastN.position.set(
    TUNNEL_DEF.maxX + TUNNEL_DEF.wallThick / 2,
    TUNNEL_DEF.roofY / 2,
    TUNNEL_DEF.minZ + northLen / 2,
  );
  tEastN.castShadow = true;
  tEastN.receiveShadow = true;

  const southLen = TUNNEL_DEF.maxZ - TUNNEL_DEF.sideOpeningMaxZ;
  const tEastS = new THREE.Mesh(
    new THREE.BoxGeometry(TUNNEL_DEF.wallThick, TUNNEL_DEF.roofY, southLen),
    mats.tunnelWall,
  );
  tEastS.position.set(
    TUNNEL_DEF.maxX + TUNNEL_DEF.wallThick / 2,
    TUNNEL_DEF.roofY / 2,
    TUNNEL_DEF.sideOpeningMaxZ + southLen / 2,
  );
  tEastS.castShadow = true;
  tEastS.receiveShadow = true;

  const lintelW = TUNNEL_DEF.sideOpeningMaxZ - TUNNEL_DEF.sideOpeningMinZ;
  const lintelH = TUNNEL_DEF.roofY - 2.85;
  const tEastLintel = new THREE.Mesh(
    new THREE.BoxGeometry(TUNNEL_DEF.wallThick, lintelH, lintelW),
    mats.tunnelWall,
  );
  tEastLintel.position.set(TUNNEL_DEF.maxX + TUNNEL_DEF.wallThick / 2, 2.85 + lintelH / 2, 0);
  tEastLintel.castShadow = true;

  const tRoof = new THREE.Mesh(
    new THREE.BoxGeometry(tWidth + TUNNEL_DEF.wallThick * 2, TUNNEL_DEF.roofThick, tLen),
    mats.concrete,
  );
  tRoof.position.set(tCenterX, TUNNEL_DEF.roofY + TUNNEL_DEF.roofThick / 2, 0);
  tRoof.castShadow = true;
  tRoof.receiveShadow = true;

  tunnelGrp.add(tEastN, tEastS, tEastLintel, tRoof);

  const stripGeo = new THREE.BoxGeometry(1.5, 0.08, 0.45);
  for (let lz = -24; lz <= 24; lz += 12) {
    const strip = new THREE.Mesh(stripGeo, mats.lampGlow);
    strip.position.set(tCenterX, TUNNEL_DEF.roofY - 0.05, lz);
    tunnelGrp.add(strip);
  }
  ownedDisposables.push(stripGeo);

  if (!isSoftwareGl) {
    const tColor = isLabyrinth ? 0x38bdf8 : 0xffb454;
    const tLight1 = new THREE.PointLight(tColor, 18, 26, 1.5);
    tLight1.position.set(tCenterX, TUNNEL_DEF.roofY - 0.5, -14);
    const tLight2 = new THREE.PointLight(tColor, 18, 26, 1.5);
    tLight2.position.set(tCenterX, TUNNEL_DEF.roofY - 0.5, 14);
    const bridgeLight = new THREE.PointLight(tColor, 10, 18, 1.5);
    bridgeLight.position.set(0, BRIDGE_DEF.deckBottomY - 0.35, 0);
    tunnelGrp.add(tLight1, tLight2, bridgeLight);
  } else {
    const tLightMid = new THREE.PointLight(0xffb454, 22, 42, 1.3);
    tLightMid.position.set(tCenterX, TUNNEL_DEF.roofY - 0.5, 0);
    tunnelGrp.add(tLightMid);
  }
  worldGroup.add(tunnelGrp);

  // 6. Base Tactical Props
  for (const p of PROPS) {
    if (p.kind === 'car') {
      const car = buildCompositeCar(p.colorHex ?? 0x475569, mats, ownedDisposables);
      car.position.set(p.x, p.y, p.z);
      car.rotation.y = p.rotY ?? 0;
      worldGroup.add(car);
      if (p.id.startsWith('burnt_')) {
        // Burnt-out wreck: slight sag + dark scorch patch under the body
        car.rotation.z = 0.035;
        car.position.y = p.y - 0.06;
        const scorchMat = new THREE.MeshBasicMaterial({
          color: 0x0a0a0c,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
        const scorch = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 5.6), scorchMat);
        scorch.rotation.x = -Math.PI / 2;
        scorch.rotation.z = -(p.rotY ?? 0);
        scorch.position.set(p.x, p.y + 0.02, p.z);
        worldGroup.add(scorch);
        ownedDisposables.push(scorch.geometry, scorchMat);
      }
    } else if (p.kind === 'tree') {
      if (!isIndustrial && !isLabyrinth) {
        const tree = buildCompositeTree(mats);
        tree.position.set(p.x, p.y, p.z);
        worldGroup.add(tree);
      }
    } else if (p.kind === 'streetlight') {
      if (!isIndustrial) {
        const lamp = buildStreetlight(mats, isLabyrinth || isVila);
        lamp.position.set(p.x, p.y, p.z);
        lamp.rotation.y = p.x < 0 ? 0 : Math.PI;
        worldGroup.add(lamp);
      }
    } else if (p.kind === 'ruin_wall') {
      // Broken ruin wall: brick body with an uneven top (two stub blocks of
      // different heights) so the silhouette reads as collapsed masonry.
      const w = p.w ?? 0.6;
      const h = p.h ?? 2.0;
      const d = p.d ?? 0.6;
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.35, d), mats.brickWall);
      body.position.set(p.x, p.y + (h - 0.35) / 2, p.z);
      body.castShadow = true;
      body.receiveShadow = true;
      worldGroup.add(body);
      ownedDisposables.push(body.geometry);
      const alongX = w >= d;
      const seed = p.id.length % 3;
      for (let i = 0; i < 3; i++) {
        const frac = (i + 0.5) / 3;
        const stubH = 0.35 - ((i + seed) % 3) * 0.11;
        const stub = new THREE.Mesh(
          new THREE.BoxGeometry(alongX ? w / 3 : w, stubH, alongX ? d : d / 3),
          mats.brickWall,
        );
        stub.position.set(
          alongX ? p.x - w / 2 + w * frac : p.x,
          p.y + h - 0.35 + stubH / 2,
          alongX ? p.z : p.z - d / 2 + d * frac,
        );
        stub.castShadow = true;
        worldGroup.add(stub);
        ownedDisposables.push(stub.geometry);
      }
    } else {
      const w = p.w ?? 1.8;
      const h = p.h ?? 1.3;
      const d = p.d ?? 1.8;
      const mat =
        p.kind === 'hazard_crate'
          ? mats.crateHazard
          : p.kind === 'barrier'
            ? mats.barrier
            : p.kind === 'dumpster'
              ? mats.metalDark
              : isIndustrial
                ? mats.crateHazard
                : mats.crateWood;
      const geo = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(p.x, p.y + h / 2, p.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      worldGroup.add(mesh);
      ownedDisposables.push(geo);

      // Plain-faced low cover (concrete barriers, dumpsters) gets a pale
      // top rim so its head-height edge separates from the floor. Crates
      // already carry a framed border in their textures, so they skip it.
      if (p.kind === 'barrier' || p.kind === 'dumpster') {
        const rimGeo = new THREE.BoxGeometry(w + 0.07, 0.07, d + 0.07);
        const rim = new THREE.Mesh(rimGeo, p.kind === 'dumpster' ? mats.paintYellow : mats.paintWhite);
        rim.position.set(p.x, p.y + h + 0.02, p.z);
        rim.castShadow = true;
        worldGroup.add(rim);
        ownedDisposables.push(rimGeo);
      }
    }
  }

  // 7. Mid-map Health Stations (Postos de Saúde)
  const baseGeo = new THREE.CylinderGeometry(0.95, 1.08, 0.14, 16);
  const ringGeo = new THREE.RingGeometry(0.75, 1.0, 20);
  const crossVGeo = new THREE.BoxGeometry(0.19, 0.56, 0.13);
  const crossHGeo = new THREE.BoxGeometry(0.56, 0.19, 0.13);
  ownedDisposables.push(baseGeo, ringGeo, crossVGeo, crossHGeo);

  for (const hs of HEALTH_STATIONS) {
    const pod = new THREE.Group();
    pod.position.set(hs.x, hs.y, hs.z);

    const plinth = new THREE.Mesh(baseGeo, mats.metalDark);
    plinth.position.y = 0.07;
    pod.add(plinth);

    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 1.1,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.15;
    pod.add(ring);

    const crossMat = new THREE.MeshStandardMaterial({
      color: 0x6ee7b7,
      emissive: 0x10b981,
      emissiveIntensity: 1.4,
      roughness: 0.25,
    });
    const crossGroup = new THREE.Group();
    crossGroup.position.y = 1.05;
    crossGroup.add(new THREE.Mesh(crossVGeo, crossMat), new THREE.Mesh(crossHGeo, crossMat));
    if (hs.central) crossGroup.scale.setScalar(1.45);
    pod.add(crossGroup);

    // Farol do posto central: coluna de luz verde visível da avenida toda
    // (o meio do mapa tem de se ler à distância, sem tapar a mira de perto:
    // translúcida e sem escrita de profundidade).
    let beamMat: THREE.MeshBasicMaterial | null = null;
    if (hs.central) {
      beamMat = new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const beamGeo = new THREE.CylinderGeometry(0.34, 0.55, 7.5, 12, 1, true);
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.y = 3.75;
      pod.add(beam);
      ownedDisposables.push(beamGeo, beamMat);
    }

    ownedDisposables.push(ringMat, crossMat);
    healthStations.push({ id: hs.id, crossGroup, ringMat, crossMat, beamMat, central: Boolean(hs.central) });
    worldGroup.add(pod);
  }

  // 7b. Mystery Chests (Baús Mistério)
  const chestBoxGeo = new THREE.BoxGeometry(0.98, 0.44, 0.64);
  const chestLidGeo = new THREE.BoxGeometry(1.02, 0.16, 0.68);
  const trimBandGeo = new THREE.BoxGeometry(1.04, 0.08, 0.69);
  const latchGeo = new THREE.BoxGeometry(0.18, 0.14, 0.06);
  const diamondGeo = new THREE.OctahedronGeometry(0.22, 0);
  const beaconGeo = new THREE.RingGeometry(0.68, 0.88, 20);
  ownedDisposables.push(chestBoxGeo, chestLidGeo, trimBandGeo, latchGeo, diamondGeo, beaconGeo);

  for (const mc of MYSTERY_CHESTS) {
    const grp = new THREE.Group();
    grp.position.set(mc.x, mc.y, mc.z);

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.78,
    });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.1,
      side: THREE.DoubleSide,
    });

    const body = new THREE.Mesh(chestBoxGeo, mats.metalDark);
    body.position.y = 0.22;
    body.castShadow = true;
    grp.add(body);

    const band = new THREE.Mesh(trimBandGeo, goldMat);
    band.position.y = 0.41;
    grp.add(band);

    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.44, -0.32);
    const lid = new THREE.Mesh(chestLidGeo, mats.crateWood);
    lid.position.set(0, 0.08, 0.32);
    lid.castShadow = true;
    const lidGold = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.05, 0.16), goldMat);
    lidGold.position.set(0, 0.17, 0.32);
    const latch = new THREE.Mesh(latchGeo, glowMat);
    latch.position.set(0, 0.01, 0.66);
    lidPivot.add(lid, lidGold, latch);
    grp.add(lidPivot);

    const diamondMesh = new THREE.Mesh(diamondGeo, glowMat);
    diamondMesh.position.set(0, 1.15, 0);
    grp.add(diamondMesh);

    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.rotation.x = -Math.PI / 2;
    beacon.position.y = 0.03;
    grp.add(beacon);

    // Feixe dourado curto: a caixa lê-se como "coisa rara" ao longe.
    const chestBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const chestBeamGeo = new THREE.CylinderGeometry(0.2, 0.38, 3.4, 10, 1, true);
    const chestBeam = new THREE.Mesh(chestBeamGeo, chestBeamMat);
    chestBeam.position.y = 1.7;
    grp.add(chestBeam);
    ownedDisposables.push(chestBeamGeo, chestBeamMat);

    ownedDisposables.push(goldMat, glowMat, beaconMat, lidGold.geometry);
    mysteryChests.push({ id: mc.id, lidPivot, diamondMesh, glowMat, beaconMat });
    worldGroup.add(grp);
  }

  // 7c. Shield pickups (escudo de energia): núcleo octaédrico ciano a
  // flutuar sobre anel, com feixe curto — distinto da cruz verde e do
  // dourado das caixas.
  const shieldCoreGeo = new THREE.OctahedronGeometry(0.34, 0);
  const shieldRingGeo = new THREE.RingGeometry(0.55, 0.8, 20);
  const shieldBeamGeo = new THREE.CylinderGeometry(0.16, 0.34, 3.0, 10, 1, true);
  ownedDisposables.push(shieldCoreGeo, shieldRingGeo, shieldBeamGeo);
  for (const sp of SHIELD_PICKUPS) {
    const grp = new THREE.Group();
    grp.position.set(sp.x, sp.y, sp.z);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xa5f3fc,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.5,
      roughness: 0.18,
      metalness: 0.25,
    });
    const core = new THREE.Mesh(shieldCoreGeo, coreMat);
    core.position.y = 1.0;
    core.name = 'shield-core';
    grp.add(core);
    const sRingMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 1.1,
      side: THREE.DoubleSide,
    });
    const sRing = new THREE.Mesh(shieldRingGeo, sRingMat);
    sRing.rotation.x = -Math.PI / 2;
    sRing.position.y = 0.06;
    grp.add(sRing);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(shieldBeamGeo, beamMat);
    beam.position.y = 1.5;
    grp.add(beam);
    ownedDisposables.push(coreMat, sRingMat, beamMat);
    shieldPickups.push({ id: sp.id, group: grp, coreMat, ringMat: sRingMat, beamMat });
    worldGroup.add(grp);
  }

  // Base visual markers
  const padGeo = new THREE.PlaneGeometry(14, 7);
  const bluePadMat = new THREE.MeshBasicMaterial({
    color: 0x2563eb,
    transparent: true,
    opacity: 0.22,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const redPadMat = new THREE.MeshBasicMaterial({
    color: 0xdc2626,
    transparent: true,
    opacity: 0.22,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const bPad = new THREE.Mesh(padGeo, bluePadMat);
  bPad.rotation.x = -Math.PI / 2;
  bPad.position.set(0, 0.022, 42);
  const rPad = new THREE.Mesh(padGeo, redPadMat);
  rPad.rotation.x = -Math.PI / 2;
  rPad.position.set(0, 0.022, -42);
  worldGroup.add(bPad, rPad);
  ownedDisposables.push(padGeo, bluePadMat, redPadMat);

  // 8. Map-specific CS:GO Closed Arena Zones, Kiosks, Hangar Containers, Killhouse Walls & Interior 3D Furniture
  const mapStructures = getMapStructures(mapId);
  for (const s of mapStructures) {
    const structMesh = buildMapStructureMesh(s, mapId, mats, ownedDisposables);
    worldGroup.add(structMesh);
  }

  // 9. Signage, base colour coding, route paint and light props (visual only)
  worldGroup.add(buildMapPolish(mapId, mats, periH, ownedDisposables));

  // 10. Per-map identity: landmark, mural, story plate, static atmosphere
  // and route cues (visual only, see buildMapIdentity).
  worldGroup.add(buildMapIdentity(mapId, mats, periH, ownedDisposables));

  scene.add(worldGroup);

  return {
    healthStations,
    mysteryChests,
    shieldPickups,
    dispose: () => {
      scene.remove(worldGroup);
      ownedDisposables.forEach((d) => d.dispose());
    },
  };
}
