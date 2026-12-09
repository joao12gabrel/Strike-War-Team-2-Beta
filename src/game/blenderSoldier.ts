import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  BLENDER_SOLDIER_META,
  BLENDER_SOLDIER_PARTS,
  type BlenderPartRole,
  type BlenderSoldierPart,
} from './blenderSoldierData';
import {
  BLENDER_CHARACTER_VARIANTS,
  BLENDER_FACTION_VARIANTS,
  type BlenderVariantPart,
} from './blenderSoldierVariants';
import { SOLDIER_CHARACTERS, type FactionId, type SoldierCharacterId } from './customization';
import type { TeamId } from './types';

/**
 * Preview leve do soldado tático modelado no Blender
 * (docs/blender/soldado-tatico.blend, gerado por docs/blender/criar_soldado.py).
 *
 * Reconstrói o soldado a partir de primitivas parametrizadas exportadas do
 * Blender (blenderSoldierData.ts, ~26 KB) — sem GLTF, sem loaders, sem
 * dependências novas. Pensado para menu/preview de personagem; o soldado
 * articulado do jogo continua a ser o de soldierModel.ts.
 *
 * Espaço: pés em y=0, altura ≈1.85 m (com NVG levantado), virado para +Z.
 * Rodar o grupo ~25° em Y mostra melhor a arma em diagonal no peito.
 *
 * Exemplo:
 *   const preview = buildBlenderSoldierPreview('blue', 0x3b82f6);
 *   preview.rotation.y = 0.45;
 *   scene.add(preview);
 *   // ao remover: disposeBlenderSoldierPreview(preview);
 *
 * Variantes (docs/blender/criar_variantes.py → blenderSoldierVariants.ts):
 * cada operador/facção soma peças extra procedurais (sniper com arma longa/
 * mira, médica com cruz/mochila, pesado com ombreiras, recon com capuz,
 * cyborg com visor/placas, mercenário com máscara…), paleta e escala de
 * silhueta sobre a mesma base — sem ficheiros pesados por personagem.
 * characterId e faction combinam (equipamento do operador + da facção).
 */

export interface BlenderSoldierPreviewOptions {
  /** Sombras projetadas/recebidas em cada parte (default: true). */
  shadows?: boolean;
  /** Operador (equipamento/cores/silhueta + tom de pele de customization). */
  characterId?: SoldierCharacterId;
  /** Facção (equipamento/cores somados aos do operador). */
  faction?: FactionId;
  /** Tom de pele explícito; por omissão o do characterId. */
  skinHex?: number | string;
}

/** Cores por papel; uniform/vest/helmet mudam com a equipa, accent com o parâmetro. */
const TEAM_PALETTES: Record<TeamId, Partial<Record<BlenderPartRole, number>>> = {
  blue: { uniform: 0x33557f, uniformDark: 0x274263, vest: 0x2a4a73, helmet: 0x38699e },
  red: { uniform: 0x7a3535, uniformDark: 0x5c2828, vest: 0x6e2f2f, helmet: 0x8f3d3d },
};

const ROLE_MATERIAL: Record<BlenderPartRole, { roughness: number; metalness: number }> = {
  uniform: { roughness: 0.92, metalness: 0 },
  uniformDark: { roughness: 0.95, metalness: 0 },
  vest: { roughness: 0.9, metalness: 0 },
  helmet: { roughness: 0.75, metalness: 0.05 },
  pouch: { roughness: 0.95, metalness: 0 },
  backpack: { roughness: 0.95, metalness: 0 },
  pad: { roughness: 0.85, metalness: 0 },
  strap: { roughness: 0.95, metalness: 0 },
  skin: { roughness: 0.65, metalness: 0 },
  glove: { roughness: 0.9, metalness: 0 },
  boot: { roughness: 0.88, metalness: 0 },
  sole: { roughness: 0.98, metalness: 0 },
  polymer: { roughness: 0.7, metalness: 0.1 },
  metal: { roughness: 0.45, metalness: 0.75 },
  metalDark: { roughness: 0.5, metalness: 0.7 },
  visor: { roughness: 0.18, metalness: 0.35 },
  lens: { roughness: 0.12, metalness: 0.2 },
  accent: { roughness: 0.6, metalness: 0.05 },
};

type AnyPart = BlenderSoldierPart | BlenderVariantPart;

function parseHex(value: number | string): number {
  return typeof value === 'string'
    ? Number.parseInt(value.replace(/^#/, ''), 16)
    : value;
}

function geometryFor(part: AnyPart): THREE.BufferGeometry {
  const [a, b, c] = part.size;
  switch (part.kind) {
    case 'box': {
      const radius = Math.min(part.bevel ?? 0.01, Math.min(a, b, c) * 0.45);
      return radius > 0.002
        ? new RoundedBoxGeometry(a, b, c, 1, radius)
        : new THREE.BoxGeometry(a, b, c);
    }
    case 'sphere':
      // Esfera unitária escalada pelos raios na mesh (ver scale abaixo).
      return new THREE.SphereGeometry(1, 12, 8);
    case 'cylinder':
    case 'cone':
      return new THREE.CylinderGeometry(a, b, c, 12);
  }
}

export function buildBlenderSoldierPreview(
  team: TeamId,
  accentHex: number | string,
  options: BlenderSoldierPreviewOptions = {},
): THREE.Group {
  const shadows = options.shadows ?? true;
  const accent = parseHex(accentHex);
  const palette = TEAM_PALETTES[team];

  const character = options.characterId
    ? BLENDER_CHARACTER_VARIANTS[options.characterId]
    : undefined;
  const faction = options.faction
    ? BLENDER_FACTION_VARIANTS[options.faction]
    : undefined;
  const variants = [character, faction].filter((v) => v !== undefined);
  // Paleta da variante sobrepõe a da equipa (facção depois do operador).
  const paletteOverride: Partial<Record<BlenderPartRole, number>> = Object.assign(
    {}, character?.palette, faction?.palette,
  );
  const hidePrefixes = variants.flatMap((v) => v.hidePrefixes);
  const skin = options.skinHex !== undefined
    ? parseHex(options.skinHex)
    : options.characterId
      ? SOLDIER_CHARACTERS[options.characterId].skinHex
      : undefined;

  const group = new THREE.Group();
  group.name = `blenderSoldierPreview_${team}`;
  group.userData.characterId = options.characterId ?? null;
  group.userData.faction = options.faction ?? null;
  group.userData.heightMeters = BLENDER_SOLDIER_META.heightMeters;

  // Silhueta da variante (volume/altura) num grupo interior, para o grupo
  // exterior continuar livre para rotação/posição do chamador.
  const inner = new THREE.Group();
  inner.name = 'blenderSoldierVariantScale';
  inner.scale.set(
    (character?.scale[0] ?? 1) * (faction?.scale[0] ?? 1),
    (character?.scale[1] ?? 1) * (faction?.scale[1] ?? 1),
    (character?.scale[2] ?? 1) * (faction?.scale[2] ?? 1),
  );
  group.add(inner);

  // Geometrias/materiais partilhados dentro desta instância (partes iguais
  // reutilizam; disposeBlenderSoldierPreview liberta tudo de uma vez).
  const geometries = new Map<string, THREE.BufferGeometry>();
  const materials = new Map<string, THREE.MeshStandardMaterial>();

  const colorFor = (part: AnyPart): number => {
    const fixed = (part as BlenderVariantPart).colorHex;
    if (fixed !== undefined) return fixed;
    if (part.role === 'accent') return accent;
    if (part.role === 'skin' && skin !== undefined) return skin;
    return paletteOverride[part.role] ?? palette[part.role] ?? part.color ?? 0x888888;
  };

  const materialFor = (part: AnyPart): THREE.MeshStandardMaterial => {
    const color = colorFor(part);
    const key = `${part.role}|${color}`;
    let material = materials.get(key);
    if (!material) {
      material = new THREE.MeshStandardMaterial({
        color,
        ...ROLE_MATERIAL[part.role],
        // Lentes/visores/núcleos com brilho próprio (cyborg, NVG, miras).
        ...(part.role === 'lens'
          ? { emissive: color, emissiveIntensity: 0.45 }
          : {}),
      });
      material.name = `blenderSoldier_${part.role}`;
      materials.set(key, material);
    }
    return material;
  };

  const baseParts = BLENDER_SOLDIER_PARTS.filter(
    (part) => !hidePrefixes.some((prefix) => part.name.startsWith(prefix)),
  );
  const allParts: readonly AnyPart[] = [
    ...baseParts,
    ...variants.flatMap((v) => v.extraParts),
  ];
  group.userData.partCount = allParts.length;
  group.userData.estimatedTriangles = Math.round(
    (BLENDER_SOLDIER_META.estimatedTriangles / BLENDER_SOLDIER_META.partCount)
      * allParts.length,
  );

  for (const part of allParts) {
    const key = `${part.kind}|${part.size.join(',')}|${part.bevel ?? ''}`;
    let geometry = geometries.get(key);
    if (!geometry) {
      geometry = geometryFor(part);
      geometries.set(key, geometry);
    }
    const mesh = new THREE.Mesh(geometry, materialFor(part));
    mesh.name = part.name;
    mesh.position.set(part.position[0], part.position[1], part.position[2]);
    mesh.rotation.set(part.rotation[0], part.rotation[1], part.rotation[2]);
    if (part.kind === 'sphere') {
      mesh.scale.set(part.size[0], part.size[1], part.size[2]);
    } else if (part.ellipse) {
      mesh.scale.set(part.ellipse[0], 1, part.ellipse[1]);
    }
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    inner.add(mesh);
  }

  return group;
}

/** Liberta geometrias/materiais criados por buildBlenderSoldierPreview. */
export function disposeBlenderSoldierPreview(group: THREE.Group): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  group.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      geometries.add(object.geometry);
      const material = object.material as THREE.Material | THREE.Material[];
      if (Array.isArray(material)) material.forEach((m) => materials.add(m));
      else materials.add(material);
    }
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
  group.clear();
}
