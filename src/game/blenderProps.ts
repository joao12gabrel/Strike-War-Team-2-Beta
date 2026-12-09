import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  BLENDER_PROPS,
  BLENDER_PROP_ROLE_MATERIAL,
  type BlenderPropId,
  type BlenderPropPart,
} from './blenderPropsData';

export type { BlenderPropId } from './blenderPropsData';
export { BLENDER_PROPS } from './blenderPropsData';

/**
 * Props de mapa modelados no Blender (docs/blender/props.blend, gerados por
 * docs/blender/criar_props.py) reconstruídos a partir de primitivas
 * parametrizadas leves (blenderPropsData.ts) — sem GLTF nem loaders.
 *
 * Caixa militar, barreira, barril, cone, placa de sinalização, módulo de
 * ponte, portal de túnel e sacos de areia. Base em y=0, frente +Z, metros.
 * O papel 'accent' recolore por equipa/mapa via options.accentHex.
 *
 * Geometrias/materiais são partilhados globalmente entre instâncias (cache
 * pequena e reutilizável entre mapas), por isso disposeBlenderProp só
 * desliga o grupo — não liberta os recursos partilhados.
 *
 * Exemplo:
 *   const barril = buildBlenderProp('barril', { accentHex: 0x2563eb });
 *   barril.position.set(44.6, 0, 53.6);
 *   scene.add(barril);
 */

export interface BlenderPropOptions {
  /** Cor do papel 'accent' (default: azul da base). */
  accentHex?: number | string;
  /** Sombras projetadas/recebidas em cada parte (default: true). */
  shadows?: boolean;
}

const geometryCache = new Map<string, THREE.BufferGeometry>();
const materialCache = new Map<string, THREE.MeshStandardMaterial>();

function geometryFor(part: BlenderPropPart): THREE.BufferGeometry {
  const key = `${part.kind}|${part.size.join(',')}|${part.bevel ?? ''}`;
  let geometry = geometryCache.get(key);
  if (geometry) return geometry;
  const [a, b, c] = part.size;
  switch (part.kind) {
    case 'box': {
      const radius = Math.min(part.bevel ?? 0.01, Math.min(a, b, c) * 0.45);
      geometry = radius > 0.002
        ? new RoundedBoxGeometry(a, b, c, 1, radius)
        : new THREE.BoxGeometry(a, b, c);
      break;
    }
    case 'sphere':
      geometry = new THREE.SphereGeometry(1, 12, 8);
      break;
    case 'cylinder':
    case 'cone':
      geometry = new THREE.CylinderGeometry(a, b, c, 14);
      break;
  }
  geometryCache.set(key, geometry);
  return geometry;
}

function materialFor(part: BlenderPropPart, accent: number): THREE.MeshStandardMaterial {
  const color = part.role === 'accent' ? accent : part.color;
  const key = `${part.role}|${color}`;
  let material = materialCache.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({
      color,
      ...BLENDER_PROP_ROLE_MATERIAL[part.role],
      ...(part.role === 'lens'
        ? { emissive: color, emissiveIntensity: 0.5 }
        : {}),
    });
    material.name = `blenderProp_${part.role}`;
    materialCache.set(key, material);
  }
  return material;
}

export function buildBlenderProp(
  id: BlenderPropId,
  options: BlenderPropOptions = {},
): THREE.Group {
  const spec = BLENDER_PROPS[id];
  const shadows = options.shadows ?? true;
  const accent = typeof options.accentHex === 'string'
    ? Number.parseInt(options.accentHex.replace(/^#/, ''), 16)
    : options.accentHex ?? 0x2563eb;

  const group = new THREE.Group();
  group.name = `blenderProp_${id}`;
  group.userData.propId = id;
  group.userData.partCount = spec.parts.length;
  group.userData.sizeMeters = spec.sizeMeters;

  for (const part of spec.parts) {
    const mesh = new THREE.Mesh(geometryFor(part), materialFor(part, accent));
    mesh.name = part.name;
    mesh.position.set(part.position[0], part.position[1], part.position[2]);
    mesh.rotation.set(part.rotation[0], part.rotation[1], part.rotation[2]);
    if (part.kind === 'sphere') {
      mesh.scale.set(part.size[0], part.size[1], part.size[2]);
    }
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    group.add(mesh);
  }
  return group;
}

/**
 * Desliga o grupo da cena. Geometrias/materiais são partilhados globalmente
 * entre instâncias de props e ficam em cache para reutilização entre mapas.
 */
export function disposeBlenderProp(group: THREE.Group): void {
  group.removeFromParent();
  group.clear();
}
