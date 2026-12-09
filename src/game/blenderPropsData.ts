/**
 * GERADO AUTOMATICAMENTE por docs/blender/criar_props.py (Blender 4.2).
 * Não editar à mão — alterar o script e voltar a correr:
 *   blender -b --python docs/blender/criar_props.py
 *
 * Props de mapa próprios do projeto (sem assets externos), decompostos
 * em primitivas parametrizadas leves. Espaço Three.js: Y cima, frente
 * +Z, base em y=0, metros. Papel 'accent' é recoloreável na web.
 */

export type BlenderPropId =
  | 'caixa_militar' | 'barreira' | 'barril' | 'cone' | 'placa_sinalizacao' | 'modulo_ponte' | 'portal_tunel' | 'sacos_areia';

export type BlenderPropRole =
  | 'concrete' | 'concreteDark' | 'metal' | 'metalDark' | 'olive' | 'wood' | 'orange' | 'white' | 'hazard' | 'accent' | 'lens' | 'rubber' | 'sand';

export interface BlenderPropPart {
  name: string;
  kind: 'box' | 'cylinder' | 'cone' | 'sphere';
  role: BlenderPropRole;
  /** Cor base; o builder recolore o papel 'accent'. */
  color: number;
  position: readonly [number, number, number];
  rotation: readonly [number, number, number];
  size: readonly [number, number, number];
  bevel?: number;
}

export interface BlenderPropSpec {
  id: BlenderPropId;
  label: string;
  /** Dimensões aproximadas [largura, altura, profundidade] em metros. */
  sizeMeters: readonly [number, number, number];
  parts: readonly BlenderPropPart[];
}

export const BLENDER_PROP_ROLE_MATERIAL: Record<
  BlenderPropRole,
  { roughness: number; metalness: number }
> = {
  concrete: { roughness: 0.95, metalness: 0.0 },
  concreteDark: { roughness: 0.95, metalness: 0.0 },
  metal: { roughness: 0.45, metalness: 0.75 },
  metalDark: { roughness: 0.55, metalness: 0.65 },
  olive: { roughness: 0.9, metalness: 0.0 },
  wood: { roughness: 0.92, metalness: 0.0 },
  orange: { roughness: 0.8, metalness: 0.0 },
  white: { roughness: 0.7, metalness: 0.0 },
  hazard: { roughness: 0.75, metalness: 0.0 },
  accent: { roughness: 0.65, metalness: 0.05 },
  lens: { roughness: 0.2, metalness: 0.1 },
  rubber: { roughness: 0.98, metalness: 0.0 },
  sand: { roughness: 0.98, metalness: 0.0 },
};

export const BLENDER_PROPS: Record<BlenderPropId, BlenderPropSpec> = {
  caixa_militar: {
    id: 'caixa_militar',
    label: "Caixa militar",
    sizeMeters: [1.06, 0.62, 0.7],
    parts: [
      { name: 'corpo', kind: 'box', role: 'olive', position: [0.0, 0.29, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.95, 0.5, 0.62], color: 0x4b5a3e, bevel: 0.03 },
      { name: 'tampa', kind: 'box', role: 'olive', position: [0.0, 0.565, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.99, 0.09, 0.66], color: 0x4b5a3e, bevel: 0.025 },
      { name: 'tampa_rebordo', kind: 'box', role: 'metalDark', position: [0.0, 0.515, 0.0], rotation: [0.0, 0.0, 0.0], size: [1.0, 0.035, 0.67], color: 0x2e343c },
      { name: 'placa_frente', kind: 'box', role: 'white', position: [0.0, 0.34, 0.318], rotation: [0.0, 0.0, 0.0], size: [0.42, 0.2, 0.014], color: 0xe8eaed },
      { name: 'placa_risco', kind: 'box', role: 'accent', position: [0.0, 0.34, 0.328], rotation: [0.0, 0.0, 0.0], size: [0.34, 0.045, 0.01], color: 0x2563eb },
      { name: 'placa_risco2', kind: 'box', role: 'metalDark', position: [0.0, 0.27, 0.328], rotation: [0.0, 0.0, 0.0], size: [0.26, 0.03, 0.01], color: 0x2e343c },
      { name: 'canto_-1_-1', kind: 'box', role: 'metalDark', position: [-0.455, 0.29, -0.29], rotation: [0.0, 0.0, 0.0], size: [0.07, 0.54, 0.07], color: 0x2e343c, bevel: 0.015 },
      { name: 'pe_-1_-1', kind: 'box', role: 'rubber', position: [-0.4, 0.025, -0.24], rotation: [0.0, 0.0, 0.0], size: [0.12, 0.05, 0.12], color: 0x1f2226 },
      { name: 'canto_-1_1', kind: 'box', role: 'metalDark', position: [-0.455, 0.29, 0.29], rotation: [0.0, 0.0, 0.0], size: [0.07, 0.54, 0.07], color: 0x2e343c, bevel: 0.015 },
      { name: 'pe_-1_1', kind: 'box', role: 'rubber', position: [-0.4, 0.025, 0.24], rotation: [0.0, 0.0, 0.0], size: [0.12, 0.05, 0.12], color: 0x1f2226 },
      { name: 'pega_-1', kind: 'box', role: 'metalDark', position: [-0.53, 0.36, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.035, 0.045, 0.3], color: 0x2e343c, bevel: 0.012 },
      { name: 'pega_montante_a_-1', kind: 'box', role: 'metalDark', position: [-0.5, 0.36, 0.14], rotation: [0.0, 0.0, 0.0], size: [0.06, 0.04, 0.04], color: 0x2e343c },
      { name: 'pega_montante_b_-1', kind: 'box', role: 'metalDark', position: [-0.5, 0.36, -0.14], rotation: [0.0, 0.0, 0.0], size: [0.06, 0.04, 0.04], color: 0x2e343c },
      { name: 'fecho_-1', kind: 'box', role: 'metal', position: [-0.3, 0.5, 0.33], rotation: [0.0, 0.0, 0.0], size: [0.09, 0.13, 0.03], color: 0x6b7684, bevel: 0.01 },
      { name: 'canto_1_-1', kind: 'box', role: 'metalDark', position: [0.455, 0.29, -0.29], rotation: [0.0, 0.0, 0.0], size: [0.07, 0.54, 0.07], color: 0x2e343c, bevel: 0.015 },
      { name: 'pe_1_-1', kind: 'box', role: 'rubber', position: [0.4, 0.025, -0.24], rotation: [0.0, 0.0, 0.0], size: [0.12, 0.05, 0.12], color: 0x1f2226 },
      { name: 'canto_1_1', kind: 'box', role: 'metalDark', position: [0.455, 0.29, 0.29], rotation: [0.0, 0.0, 0.0], size: [0.07, 0.54, 0.07], color: 0x2e343c, bevel: 0.015 },
      { name: 'pe_1_1', kind: 'box', role: 'rubber', position: [0.4, 0.025, 0.24], rotation: [0.0, 0.0, 0.0], size: [0.12, 0.05, 0.12], color: 0x1f2226 },
      { name: 'pega_1', kind: 'box', role: 'metalDark', position: [0.53, 0.36, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.035, 0.045, 0.3], color: 0x2e343c, bevel: 0.012 },
      { name: 'pega_montante_a_1', kind: 'box', role: 'metalDark', position: [0.5, 0.36, 0.14], rotation: [0.0, 0.0, 0.0], size: [0.06, 0.04, 0.04], color: 0x2e343c },
      { name: 'pega_montante_b_1', kind: 'box', role: 'metalDark', position: [0.5, 0.36, -0.14], rotation: [0.0, 0.0, 0.0], size: [0.06, 0.04, 0.04], color: 0x2e343c },
      { name: 'fecho_1', kind: 'box', role: 'metal', position: [0.3, 0.5, 0.33], rotation: [0.0, 0.0, 0.0], size: [0.09, 0.13, 0.03], color: 0x6b7684, bevel: 0.01 },
      { name: 'nervura_1', kind: 'box', role: 'metalDark', position: [-0.3, 0.29, 0.315], rotation: [0.0, 0.0, 0.0], size: [0.05, 0.46, 0.02], color: 0x2e343c },
      { name: 'nervura_2', kind: 'box', role: 'metalDark', position: [0.0, 0.29, 0.315], rotation: [0.0, 0.0, 0.0], size: [0.05, 0.46, 0.02], color: 0x2e343c },
      { name: 'nervura_3', kind: 'box', role: 'metalDark', position: [0.3, 0.29, 0.315], rotation: [0.0, 0.0, 0.0], size: [0.05, 0.46, 0.02], color: 0x2e343c },
    ],
  },
  barreira: {
    id: 'barreira',
    label: "Barreira de betão",
    sizeMeters: [2.02, 1.02, 0.6],
    parts: [
      { name: 'base', kind: 'box', role: 'concreteDark', position: [0.0, 0.09, 0.0], rotation: [0.0, 0.0, 0.0], size: [2.0, 0.18, 0.58], color: 0x6b7280, bevel: 0.02 },
      { name: 'corpo_inferior', kind: 'box', role: 'concrete', position: [0.0, 0.36, 0.0], rotation: [0.0, 0.0, 0.0], size: [2.0, 0.38, 0.44], color: 0x9aa0a6, bevel: 0.03 },
      { name: 'corpo_superior', kind: 'box', role: 'concrete', position: [0.0, 0.68, 0.0], rotation: [0.0, 0.0, 0.0], size: [2.0, 0.34, 0.26], color: 0x9aa0a6, bevel: 0.03 },
      { name: 'topo', kind: 'box', role: 'concreteDark', position: [0.0, 0.89, 0.0], rotation: [0.0, 0.0, 0.0], size: [2.02, 0.09, 0.3], color: 0x6b7280, bevel: 0.02 },
      { name: 'refletor_esq', kind: 'box', role: 'lens', position: [-0.82, 0.72, 0.14], rotation: [0.0, 0.0, 0.0], size: [0.12, 0.06, 0.02], color: 0xfde68a },
      { name: 'refletor_dir', kind: 'box', role: 'lens', position: [0.82, 0.72, 0.14], rotation: [0.0, 0.0, 0.0], size: [0.12, 0.06, 0.02], color: 0xfde68a },
      { name: 'olhal_esq', kind: 'box', role: 'metal', position: [-0.6, 0.97, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.05, 0.09, 0.03], color: 0x6b7684 },
      { name: 'olhal_dir', kind: 'box', role: 'metal', position: [0.6, 0.97, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.05, 0.09, 0.03], color: 0x6b7684 },
      { name: 'risco_perigo_1', kind: 'box', role: 'hazard', position: [-0.8, 0.36, 0.232], rotation: [0.0, 0.0, 0.5585], size: [0.16, 0.34, 0.018], color: 0xe8b81c },
      { name: 'risco_perigo_tras_1', kind: 'box', role: 'hazard', position: [-0.8, 0.36, -0.232], rotation: [0.0, 0.0, -0.5585], size: [0.16, 0.34, 0.018], color: 0xe8b81c },
      { name: 'risco_perigo_2', kind: 'box', role: 'hazard', position: [-0.4, 0.36, 0.232], rotation: [0.0, 0.0, 0.5585], size: [0.16, 0.34, 0.018], color: 0xe8b81c },
      { name: 'risco_perigo_tras_2', kind: 'box', role: 'hazard', position: [-0.4, 0.36, -0.232], rotation: [0.0, 0.0, -0.5585], size: [0.16, 0.34, 0.018], color: 0xe8b81c },
      { name: 'risco_perigo_3', kind: 'box', role: 'hazard', position: [0.0, 0.36, 0.232], rotation: [0.0, 0.0, 0.5585], size: [0.16, 0.34, 0.018], color: 0xe8b81c },
      { name: 'risco_perigo_tras_3', kind: 'box', role: 'hazard', position: [0.0, 0.36, -0.232], rotation: [0.0, 0.0, -0.5585], size: [0.16, 0.34, 0.018], color: 0xe8b81c },
      { name: 'risco_perigo_4', kind: 'box', role: 'hazard', position: [0.4, 0.36, 0.232], rotation: [0.0, 0.0, 0.5585], size: [0.16, 0.34, 0.018], color: 0xe8b81c },
      { name: 'risco_perigo_tras_4', kind: 'box', role: 'hazard', position: [0.4, 0.36, -0.232], rotation: [0.0, 0.0, -0.5585], size: [0.16, 0.34, 0.018], color: 0xe8b81c },
      { name: 'risco_perigo_5', kind: 'box', role: 'hazard', position: [0.8, 0.36, 0.232], rotation: [0.0, 0.0, 0.5585], size: [0.16, 0.34, 0.018], color: 0xe8b81c },
      { name: 'risco_perigo_tras_5', kind: 'box', role: 'hazard', position: [0.8, 0.36, -0.232], rotation: [0.0, 0.0, -0.5585], size: [0.16, 0.34, 0.018], color: 0xe8b81c },
    ],
  },
  barril: {
    id: 'barril',
    label: "Barril industrial",
    sizeMeters: [0.67, 1.03, 0.67],
    parts: [
      { name: 'corpo', kind: 'cylinder', role: 'accent', position: [0.0, 0.475, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.32, 0.32, 0.95], color: 0x2563eb },
      { name: 'tampa', kind: 'cylinder', role: 'metalDark', position: [0.0, 0.965, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.3, 0.32, 0.05], color: 0x2e343c },
      { name: 'fundo', kind: 'cylinder', role: 'metalDark', position: [0.0, 0.025, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.325, 0.325, 0.05], color: 0x2e343c },
      { name: 'banda_perigo', kind: 'cylinder', role: 'hazard', position: [0.0, 0.52, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.328, 0.328, 0.11], color: 0xe8b81c },
      { name: 'placa', kind: 'box', role: 'white', position: [0.0, 0.72, 0.318], rotation: [0.0, 0.0, 0.0], size: [0.24, 0.16, 0.014], color: 0xe8eaed },
      { name: 'placa_risco', kind: 'box', role: 'metalDark', position: [0.0, 0.72, 0.328], rotation: [0.0, 0.0, 0.0], size: [0.18, 0.04, 0.01], color: 0x2e343c },
      { name: 'bocal', kind: 'cylinder', role: 'metal', position: [0.16, 1.0, 0.1], rotation: [0.0, 0.0, 0.0], size: [0.045, 0.045, 0.045], color: 0x6b7684 },
      { name: 'nervura_1', kind: 'cylinder', role: 'metalDark', position: [0.0, 0.18, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.335, 0.335, 0.035], color: 0x2e343c },
      { name: 'nervura_2', kind: 'cylinder', role: 'metalDark', position: [0.0, 0.36, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.335, 0.335, 0.035], color: 0x2e343c },
      { name: 'nervura_3', kind: 'cylinder', role: 'metalDark', position: [0.0, 0.7, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.335, 0.335, 0.035], color: 0x2e343c },
      { name: 'nervura_4', kind: 'cylinder', role: 'metalDark', position: [0.0, 0.86, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.335, 0.335, 0.035], color: 0x2e343c },
    ],
  },
  cone: {
    id: 'cone',
    label: "Cone de sinalização",
    sizeMeters: [0.38, 0.72, 0.38],
    parts: [
      { name: 'base', kind: 'box', role: 'rubber', position: [0.0, 0.025, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.38, 0.05, 0.38], color: 0x1f2226, bevel: 0.015 },
      { name: 'corpo', kind: 'cone', role: 'orange', position: [0.0, 0.36, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.035, 0.175, 0.64], color: 0xe85d1f },
      { name: 'banda_branca', kind: 'cone', role: 'white', position: [0.0, 0.38, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.098, 0.128, 0.17], color: 0xe8eaed },
      { name: 'banda_refletora', kind: 'cone', role: 'lens', position: [0.0, 0.56, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.058, 0.075, 0.07], color: 0xfde68a },
      { name: 'topo', kind: 'sphere', role: 'orange', position: [0.0, 0.685, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.037, 0.03, 0.037], color: 0xe85d1f },
    ],
  },
  placa_sinalizacao: {
    id: 'placa_sinalizacao',
    label: "Placa de sinalização",
    sizeMeters: [1.16, 2.3, 0.55],
    parts: [
      { name: 'base', kind: 'box', role: 'concreteDark', position: [0.0, 0.09, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.55, 0.18, 0.55], color: 0x6b7280, bevel: 0.02 },
      { name: 'poste', kind: 'cylinder', role: 'metal', position: [0.0, 1.15, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.04, 0.045, 2.15], color: 0x6b7684 },
      { name: 'poste_colar', kind: 'cylinder', role: 'metalDark', position: [0.0, 0.32, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.065, 0.065, 0.09], color: 0x2e343c },
      { name: 'placa_moldura', kind: 'box', role: 'metalDark', position: [0.0, 1.95, 0.0], rotation: [0.0, 0.0, 0.0], size: [1.16, 0.7, 0.05], color: 0x2e343c, bevel: 0.02 },
      { name: 'placa_face', kind: 'box', role: 'white', position: [0.0, 1.95, 0.032], rotation: [0.0, 0.0, 0.0], size: [1.06, 0.6, 0.02], color: 0xe8eaed },
      { name: 'placa_face_tras', kind: 'box', role: 'white', position: [0.0, 1.95, -0.032], rotation: [0.0, 0.0, 0.0], size: [1.06, 0.6, 0.02], color: 0xe8eaed },
      { name: 'placa_faixa', kind: 'box', role: 'accent', position: [0.0, 2.16, 0.045], rotation: [0.0, 0.0, 0.0], size: [1.06, 0.13, 0.012], color: 0x2563eb },
      { name: 'placa_faixa_tras', kind: 'box', role: 'accent', position: [0.0, 2.16, -0.045], rotation: [0.0, 0.0, 0.0], size: [1.06, 0.13, 0.012], color: 0x2563eb },
      { name: 'seta_frente_1_1', kind: 'box', role: 'metalDark', position: [-0.28, 1.95, 0.048], rotation: [0.0, 0.0, -0.6632], size: [0.3, 0.075, 0.012], color: 0x2e343c },
      { name: 'seta_frente_1_2', kind: 'box', role: 'metalDark', position: [-0.28, 1.77, 0.048], rotation: [0.0, 0.0, 0.6632], size: [0.3, 0.075, 0.012], color: 0x2e343c },
      { name: 'seta_frente_2_1', kind: 'box', role: 'metalDark', position: [0.05, 1.95, 0.048], rotation: [0.0, 0.0, -0.6632], size: [0.3, 0.075, 0.012], color: 0x2e343c },
      { name: 'seta_frente_2_2', kind: 'box', role: 'metalDark', position: [0.05, 1.77, 0.048], rotation: [0.0, 0.0, 0.6632], size: [0.3, 0.075, 0.012], color: 0x2e343c },
      { name: 'seta_tras_1_1', kind: 'box', role: 'metalDark', position: [0.28, 1.95, -0.048], rotation: [0.0, 0.0, 0.6632], size: [0.3, 0.075, 0.012], color: 0x2e343c },
      { name: 'seta_tras_1_2', kind: 'box', role: 'metalDark', position: [0.28, 1.77, -0.048], rotation: [0.0, 0.0, -0.6632], size: [0.3, 0.075, 0.012], color: 0x2e343c },
      { name: 'seta_tras_2_1', kind: 'box', role: 'metalDark', position: [-0.05, 1.95, -0.048], rotation: [0.0, 0.0, 0.6632], size: [0.3, 0.075, 0.012], color: 0x2e343c },
      { name: 'seta_tras_2_2', kind: 'box', role: 'metalDark', position: [-0.05, 1.77, -0.048], rotation: [0.0, 0.0, -0.6632], size: [0.3, 0.075, 0.012], color: 0x2e343c },
      { name: 'parafuso_-1_-1', kind: 'cylinder', role: 'metal', position: [-0.5, 1.68, 0.045], rotation: [1.5708, 0.0, 0.0], size: [0.018, 0.018, 0.02], color: 0x6b7684 },
      { name: 'parafuso_-1_1', kind: 'cylinder', role: 'metal', position: [-0.5, 2.22, 0.045], rotation: [1.5708, 0.0, 0.0], size: [0.018, 0.018, 0.02], color: 0x6b7684 },
      { name: 'parafuso_1_-1', kind: 'cylinder', role: 'metal', position: [0.5, 1.68, 0.045], rotation: [1.5708, 0.0, 0.0], size: [0.018, 0.018, 0.02], color: 0x6b7684 },
      { name: 'parafuso_1_1', kind: 'cylinder', role: 'metal', position: [0.5, 2.22, 0.045], rotation: [1.5708, 0.0, 0.0], size: [0.018, 0.018, 0.02], color: 0x6b7684 },
    ],
  },
  modulo_ponte: {
    id: 'modulo_ponte',
    label: "Módulo de ponte",
    sizeMeters: [4.2, 1.66, 2.2],
    parts: [
      { name: 'tabuleiro', kind: 'box', role: 'concreteDark', position: [0.0, 0.55, 0.0], rotation: [0.0, 0.0, 0.0], size: [4.2, 0.18, 2.2], color: 0x6b7280, bevel: 0.02 },
      { name: 'piso_metal', kind: 'box', role: 'metalDark', position: [0.0, 0.655, 0.0], rotation: [0.0, 0.0, 0.0], size: [4.2, 0.03, 1.9], color: 0x2e343c },
      { name: 'viga_esq', kind: 'box', role: 'metal', position: [-1.4, 0.36, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.22, 0.24, 2.0], color: 0x6b7684 },
      { name: 'viga_dir', kind: 'box', role: 'metal', position: [1.4, 0.36, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.22, 0.24, 2.0], color: 0x6b7684 },
      { name: 'pilar_esq', kind: 'box', role: 'concrete', position: [-1.4, 0.12, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.5, 0.24, 1.6], color: 0x9aa0a6, bevel: 0.02 },
      { name: 'pilar_dir', kind: 'box', role: 'concrete', position: [1.4, 0.12, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.5, 0.24, 1.6], color: 0x9aa0a6, bevel: 0.02 },
      { name: 'borda_perigo_-1', kind: 'box', role: 'hazard', position: [0.0, 0.665, -1.02], rotation: [0.0, 0.0, 0.0], size: [4.2, 0.035, 0.14], color: 0xe8b81c },
      { name: 'corrimao_-1', kind: 'box', role: 'metal', position: [0.0, 1.62, -1.04], rotation: [0.0, 0.0, 0.0], size: [4.2, 0.07, 0.07], color: 0x6b7684, bevel: 0.02 },
      { name: 'corrimao_meio_-1', kind: 'box', role: 'metal', position: [0.0, 1.18, -1.04], rotation: [0.0, 0.0, 0.0], size: [4.2, 0.045, 0.045], color: 0x6b7684 },
      { name: 'faixa_accent_-1', kind: 'box', role: 'accent', position: [0.0, 1.42, -1.045], rotation: [0.0, 0.0, 0.0], size: [4.2, 0.06, 0.02], color: 0x2563eb },
      { name: 'poste_-1_1', kind: 'box', role: 'metalDark', position: [-2.0, 1.14, -1.04], rotation: [0.0, 0.0, 0.0], size: [0.07, 0.96, 0.07], color: 0x2e343c, bevel: 0.012 },
      { name: 'poste_-1_2', kind: 'box', role: 'metalDark', position: [-1.0, 1.14, -1.04], rotation: [0.0, 0.0, 0.0], size: [0.07, 0.96, 0.07], color: 0x2e343c, bevel: 0.012 },
      { name: 'poste_-1_3', kind: 'box', role: 'metalDark', position: [0.0, 1.14, -1.04], rotation: [0.0, 0.0, 0.0], size: [0.07, 0.96, 0.07], color: 0x2e343c, bevel: 0.012 },
      { name: 'poste_-1_4', kind: 'box', role: 'metalDark', position: [1.0, 1.14, -1.04], rotation: [0.0, 0.0, 0.0], size: [0.07, 0.96, 0.07], color: 0x2e343c, bevel: 0.012 },
      { name: 'poste_-1_5', kind: 'box', role: 'metalDark', position: [2.0, 1.14, -1.04], rotation: [0.0, 0.0, 0.0], size: [0.07, 0.96, 0.07], color: 0x2e343c, bevel: 0.012 },
      { name: 'diagonal_-1_1', kind: 'box', role: 'metal', position: [-1.5, 1.38, -1.04], rotation: [0.0, 0.0, -0.9076], size: [0.05, 0.62, 0.04], color: 0x6b7684 },
      { name: 'diagonal_-1_2', kind: 'box', role: 'metal', position: [-0.5, 1.38, -1.04], rotation: [0.0, 0.0, 0.9076], size: [0.05, 0.62, 0.04], color: 0x6b7684 },
      { name: 'diagonal_-1_3', kind: 'box', role: 'metal', position: [0.5, 1.38, -1.04], rotation: [0.0, 0.0, -0.9076], size: [0.05, 0.62, 0.04], color: 0x6b7684 },
      { name: 'diagonal_-1_4', kind: 'box', role: 'metal', position: [1.5, 1.38, -1.04], rotation: [0.0, 0.0, 0.9076], size: [0.05, 0.62, 0.04], color: 0x6b7684 },
      { name: 'borda_perigo_1', kind: 'box', role: 'hazard', position: [0.0, 0.665, 1.02], rotation: [0.0, 0.0, 0.0], size: [4.2, 0.035, 0.14], color: 0xe8b81c },
      { name: 'corrimao_1', kind: 'box', role: 'metal', position: [0.0, 1.62, 1.04], rotation: [0.0, 0.0, 0.0], size: [4.2, 0.07, 0.07], color: 0x6b7684, bevel: 0.02 },
      { name: 'corrimao_meio_1', kind: 'box', role: 'metal', position: [0.0, 1.18, 1.04], rotation: [0.0, 0.0, 0.0], size: [4.2, 0.045, 0.045], color: 0x6b7684 },
      { name: 'faixa_accent_1', kind: 'box', role: 'accent', position: [0.0, 1.42, 1.045], rotation: [0.0, 0.0, 0.0], size: [4.2, 0.06, 0.02], color: 0x2563eb },
      { name: 'poste_1_1', kind: 'box', role: 'metalDark', position: [-2.0, 1.14, 1.04], rotation: [0.0, 0.0, 0.0], size: [0.07, 0.96, 0.07], color: 0x2e343c, bevel: 0.012 },
      { name: 'poste_1_2', kind: 'box', role: 'metalDark', position: [-1.0, 1.14, 1.04], rotation: [0.0, 0.0, 0.0], size: [0.07, 0.96, 0.07], color: 0x2e343c, bevel: 0.012 },
      { name: 'poste_1_3', kind: 'box', role: 'metalDark', position: [0.0, 1.14, 1.04], rotation: [0.0, 0.0, 0.0], size: [0.07, 0.96, 0.07], color: 0x2e343c, bevel: 0.012 },
      { name: 'poste_1_4', kind: 'box', role: 'metalDark', position: [1.0, 1.14, 1.04], rotation: [0.0, 0.0, 0.0], size: [0.07, 0.96, 0.07], color: 0x2e343c, bevel: 0.012 },
      { name: 'poste_1_5', kind: 'box', role: 'metalDark', position: [2.0, 1.14, 1.04], rotation: [0.0, 0.0, 0.0], size: [0.07, 0.96, 0.07], color: 0x2e343c, bevel: 0.012 },
      { name: 'diagonal_1_1', kind: 'box', role: 'metal', position: [-1.5, 1.38, 1.04], rotation: [0.0, 0.0, -0.9076], size: [0.05, 0.62, 0.04], color: 0x6b7684 },
      { name: 'diagonal_1_2', kind: 'box', role: 'metal', position: [-0.5, 1.38, 1.04], rotation: [0.0, 0.0, 0.9076], size: [0.05, 0.62, 0.04], color: 0x6b7684 },
      { name: 'diagonal_1_3', kind: 'box', role: 'metal', position: [0.5, 1.38, 1.04], rotation: [0.0, 0.0, -0.9076], size: [0.05, 0.62, 0.04], color: 0x6b7684 },
      { name: 'diagonal_1_4', kind: 'box', role: 'metal', position: [1.5, 1.38, 1.04], rotation: [0.0, 0.0, 0.9076], size: [0.05, 0.62, 0.04], color: 0x6b7684 },
      { name: 'risco_piso_1', kind: 'box', role: 'white', position: [-1.75, 0.675, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.34, 0.012, 0.1], color: 0xe8eaed },
      { name: 'risco_piso_2', kind: 'box', role: 'white', position: [-1.05, 0.675, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.34, 0.012, 0.1], color: 0xe8eaed },
      { name: 'risco_piso_3', kind: 'box', role: 'white', position: [-0.35, 0.675, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.34, 0.012, 0.1], color: 0xe8eaed },
      { name: 'risco_piso_4', kind: 'box', role: 'white', position: [0.35, 0.675, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.34, 0.012, 0.1], color: 0xe8eaed },
      { name: 'risco_piso_5', kind: 'box', role: 'white', position: [1.05, 0.675, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.34, 0.012, 0.1], color: 0xe8eaed },
      { name: 'risco_piso_6', kind: 'box', role: 'white', position: [1.75, 0.675, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.34, 0.012, 0.1], color: 0xe8eaed },
    ],
  },
  portal_tunel: {
    id: 'portal_tunel',
    label: "Portal de túnel",
    sizeMeters: [4.4, 3.62, 0.85],
    parts: [
      { name: 'lintel', kind: 'box', role: 'concrete', position: [0.0, 3.25, 0.0], rotation: [0.0, 0.0, 0.0], size: [4.4, 0.72, 0.68], color: 0x9aa0a6, bevel: 0.04 },
      { name: 'lintel_faixa', kind: 'box', role: 'accent', position: [0.0, 3.02, 0.35], rotation: [0.0, 0.0, 0.0], size: [4.4, 0.14, 0.02], color: 0x2563eb },
      { name: 'placa', kind: 'box', role: 'white', position: [0.0, 3.32, 0.355], rotation: [0.0, 0.0, 0.0], size: [1.5, 0.44, 0.025], color: 0xe8eaed },
      { name: 'placa_risco', kind: 'box', role: 'metalDark', position: [0.0, 3.32, 0.372], rotation: [0.0, 0.0, 0.0], size: [1.1, 0.09, 0.012], color: 0x2e343c },
      { name: 'placa_risco2', kind: 'box', role: 'accent', position: [0.0, 3.18, 0.372], rotation: [0.0, 0.0, 0.0], size: [0.8, 0.05, 0.012], color: 0x2563eb },
      { name: 'pilar_-1', kind: 'box', role: 'concrete', position: [-1.95, 1.45, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.55, 2.9, 0.65], color: 0x9aa0a6, bevel: 0.04 },
      { name: 'plinto_-1', kind: 'box', role: 'concreteDark', position: [-1.95, 0.14, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.78, 0.28, 0.85], color: 0x6b7280, bevel: 0.02 },
      { name: 'moldura_interior_-1', kind: 'box', role: 'hazard', position: [-1.64, 1.45, 0.34], rotation: [0.0, 0.0, 0.0], size: [0.09, 2.9, 0.02], color: 0xe8b81c },
      { name: 'risco_pilar_-1_1', kind: 'box', role: 'hazard', position: [-1.95, 0.55, 0.335], rotation: [0.0, 0.0, -0.5236], size: [0.34, 0.16, 0.018], color: 0xe8b81c },
      { name: 'risco_pilar_-1_2', kind: 'box', role: 'hazard', position: [-1.95, 1.17, 0.335], rotation: [0.0, 0.0, -0.5236], size: [0.34, 0.16, 0.018], color: 0xe8b81c },
      { name: 'risco_pilar_-1_3', kind: 'box', role: 'hazard', position: [-1.95, 1.79, 0.335], rotation: [0.0, 0.0, -0.5236], size: [0.34, 0.16, 0.018], color: 0xe8b81c },
      { name: 'risco_pilar_-1_4', kind: 'box', role: 'hazard', position: [-1.95, 2.41, 0.335], rotation: [0.0, 0.0, -0.5236], size: [0.34, 0.16, 0.018], color: 0xe8b81c },
      { name: 'pilar_1', kind: 'box', role: 'concrete', position: [1.95, 1.45, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.55, 2.9, 0.65], color: 0x9aa0a6, bevel: 0.04 },
      { name: 'plinto_1', kind: 'box', role: 'concreteDark', position: [1.95, 0.14, 0.0], rotation: [0.0, 0.0, 0.0], size: [0.78, 0.28, 0.85], color: 0x6b7280, bevel: 0.02 },
      { name: 'moldura_interior_1', kind: 'box', role: 'hazard', position: [1.64, 1.45, 0.34], rotation: [0.0, 0.0, 0.0], size: [0.09, 2.9, 0.02], color: 0xe8b81c },
      { name: 'risco_pilar_1_1', kind: 'box', role: 'hazard', position: [1.95, 0.55, 0.335], rotation: [0.0, 0.0, 0.5236], size: [0.34, 0.16, 0.018], color: 0xe8b81c },
      { name: 'risco_pilar_1_2', kind: 'box', role: 'hazard', position: [1.95, 1.17, 0.335], rotation: [0.0, 0.0, 0.5236], size: [0.34, 0.16, 0.018], color: 0xe8b81c },
      { name: 'risco_pilar_1_3', kind: 'box', role: 'hazard', position: [1.95, 1.79, 0.335], rotation: [0.0, 0.0, 0.5236], size: [0.34, 0.16, 0.018], color: 0xe8b81c },
      { name: 'risco_pilar_1_4', kind: 'box', role: 'hazard', position: [1.95, 2.41, 0.335], rotation: [0.0, 0.0, 0.5236], size: [0.34, 0.16, 0.018], color: 0xe8b81c },
      { name: 'luz_suporte_1', kind: 'box', role: 'metalDark', position: [-1.2, 2.86, 0.18], rotation: [0.0, 0.0, 0.0], size: [0.16, 0.07, 0.3], color: 0x2e343c, bevel: 0.015 },
      { name: 'luz_1', kind: 'box', role: 'lens', position: [-1.2, 2.82, 0.3], rotation: [0.0, 0.0, 0.0], size: [0.13, 0.035, 0.12], color: 0xfde68a },
      { name: 'luz_suporte_2', kind: 'box', role: 'metalDark', position: [0.0, 2.86, 0.18], rotation: [0.0, 0.0, 0.0], size: [0.16, 0.07, 0.3], color: 0x2e343c, bevel: 0.015 },
      { name: 'luz_2', kind: 'box', role: 'lens', position: [0.0, 2.82, 0.3], rotation: [0.0, 0.0, 0.0], size: [0.13, 0.035, 0.12], color: 0xfde68a },
      { name: 'luz_suporte_3', kind: 'box', role: 'metalDark', position: [1.2, 2.86, 0.18], rotation: [0.0, 0.0, 0.0], size: [0.16, 0.07, 0.3], color: 0x2e343c, bevel: 0.015 },
      { name: 'luz_3', kind: 'box', role: 'lens', position: [1.2, 2.82, 0.3], rotation: [0.0, 0.0, 0.0], size: [0.13, 0.035, 0.12], color: 0xfde68a },
    ],
  },
  sacos_areia: {
    id: 'sacos_areia',
    label: "Sacos de areia",
    sizeMeters: [1.9, 0.96, 0.72],
    parts: [
      { name: 'saco_1', kind: 'box', role: 'sand', position: [-0.72, 0.14, -0.16], rotation: [0.0, -0.0698, 0.0], size: [0.4, 0.24, 0.34], color: 0xa68f66, bevel: 0.09 },
      { name: 'saco_2', kind: 'box', role: 'sand', position: [-0.72, 0.14, 0.16], rotation: [0.0, 0.0, 0.0], size: [0.4, 0.24, 0.34], color: 0xa68f66, bevel: 0.09 },
      { name: 'saco_3', kind: 'box', role: 'olive', position: [-0.36, 0.14, -0.16], rotation: [0.0, 0.0698, 0.0], size: [0.4, 0.24, 0.34], color: 0x4b5a3e, bevel: 0.09 },
      { name: 'saco_4', kind: 'box', role: 'sand', position: [-0.36, 0.14, 0.16], rotation: [0.0, 0.1396, 0.0], size: [0.4, 0.24, 0.34], color: 0xa68f66, bevel: 0.09 },
      { name: 'saco_5', kind: 'box', role: 'sand', position: [0.0, 0.14, -0.16], rotation: [0.0, -0.1396, 0.0], size: [0.4, 0.24, 0.34], color: 0xa68f66, bevel: 0.09 },
      { name: 'saco_6', kind: 'box', role: 'olive', position: [0.0, 0.14, 0.16], rotation: [0.0, -0.0698, 0.0], size: [0.4, 0.24, 0.34], color: 0x4b5a3e, bevel: 0.09 },
      { name: 'saco_7', kind: 'box', role: 'sand', position: [0.36, 0.14, -0.16], rotation: [0.0, 0.0, 0.0], size: [0.4, 0.24, 0.34], color: 0xa68f66, bevel: 0.09 },
      { name: 'saco_8', kind: 'box', role: 'sand', position: [0.36, 0.14, 0.16], rotation: [0.0, 0.0698, 0.0], size: [0.4, 0.24, 0.34], color: 0xa68f66, bevel: 0.09 },
      { name: 'saco_9', kind: 'box', role: 'olive', position: [0.72, 0.14, -0.16], rotation: [0.0, 0.1396, 0.0], size: [0.4, 0.24, 0.34], color: 0x4b5a3e, bevel: 0.09 },
      { name: 'saco_10', kind: 'box', role: 'sand', position: [0.72, 0.14, 0.16], rotation: [0.0, -0.1396, 0.0], size: [0.4, 0.24, 0.34], color: 0xa68f66, bevel: 0.09 },
      { name: 'saco_11', kind: 'box', role: 'sand', position: [-0.54, 0.38, -0.16], rotation: [0.0, -0.0698, 0.0], size: [0.4, 0.24, 0.34], color: 0xa68f66, bevel: 0.09 },
      { name: 'saco_12', kind: 'box', role: 'olive', position: [-0.54, 0.38, 0.16], rotation: [0.0, 0.0, 0.0], size: [0.4, 0.24, 0.34], color: 0x4b5a3e, bevel: 0.09 },
      { name: 'saco_13', kind: 'box', role: 'sand', position: [-0.18, 0.38, -0.16], rotation: [0.0, 0.0698, 0.0], size: [0.4, 0.24, 0.34], color: 0xa68f66, bevel: 0.09 },
      { name: 'saco_14', kind: 'box', role: 'sand', position: [-0.18, 0.38, 0.16], rotation: [0.0, 0.1396, 0.0], size: [0.4, 0.24, 0.34], color: 0xa68f66, bevel: 0.09 },
      { name: 'saco_15', kind: 'box', role: 'olive', position: [0.18, 0.38, -0.16], rotation: [0.0, -0.1396, 0.0], size: [0.4, 0.24, 0.34], color: 0x4b5a3e, bevel: 0.09 },
      { name: 'saco_16', kind: 'box', role: 'sand', position: [0.18, 0.38, 0.16], rotation: [0.0, -0.0698, 0.0], size: [0.4, 0.24, 0.34], color: 0xa68f66, bevel: 0.09 },
      { name: 'saco_17', kind: 'box', role: 'sand', position: [0.54, 0.38, -0.16], rotation: [0.0, 0.0, 0.0], size: [0.4, 0.24, 0.34], color: 0xa68f66, bevel: 0.09 },
      { name: 'saco_18', kind: 'box', role: 'olive', position: [0.54, 0.38, 0.16], rotation: [0.0, 0.0698, 0.0], size: [0.4, 0.24, 0.34], color: 0x4b5a3e, bevel: 0.09 },
      { name: 'saco_19', kind: 'box', role: 'sand', position: [0.9, 0.38, -0.16], rotation: [0.0, 0.1396, 0.0], size: [0.4, 0.24, 0.34], color: 0xa68f66, bevel: 0.09 },
      { name: 'saco_20', kind: 'box', role: 'sand', position: [0.9, 0.38, 0.16], rotation: [0.0, -0.1396, 0.0], size: [0.4, 0.24, 0.34], color: 0xa68f66, bevel: 0.09 },
      { name: 'saco_21', kind: 'box', role: 'olive', position: [-0.72, 0.62, -0.16], rotation: [0.0, -0.0698, 0.0], size: [0.4, 0.24, 0.34], color: 0x4b5a3e, bevel: 0.09 },
      { name: 'saco_22', kind: 'box', role: 'sand', position: [-0.72, 0.62, 0.16], rotation: [0.0, 0.0, 0.0], size: [0.4, 0.24, 0.34], color: 0xa68f66, bevel: 0.09 },
      { name: 'saco_23', kind: 'box', role: 'sand', position: [-0.36, 0.62, -0.16], rotation: [0.0, 0.0698, 0.0], size: [0.4, 0.24, 0.34], color: 0xa68f66, bevel: 0.09 },
      { name: 'saco_24', kind: 'box', role: 'olive', position: [-0.36, 0.62, 0.16], rotation: [0.0, 0.1396, 0.0], size: [0.4, 0.24, 0.34], color: 0x4b5a3e, bevel: 0.09 },
      { name: 'saco_25', kind: 'box', role: 'sand', position: [0.0, 0.62, -0.16], rotation: [0.0, -0.1396, 0.0], size: [0.4, 0.24, 0.34], color: 0xa68f66, bevel: 0.09 },
      { name: 'saco_26', kind: 'box', role: 'sand', position: [0.0, 0.62, 0.16], rotation: [0.0, -0.0698, 0.0], size: [0.4, 0.24, 0.34], color: 0xa68f66, bevel: 0.09 },
      { name: 'saco_27', kind: 'box', role: 'olive', position: [0.36, 0.62, -0.16], rotation: [0.0, 0.0, 0.0], size: [0.4, 0.24, 0.34], color: 0x4b5a3e, bevel: 0.09 },
      { name: 'saco_28', kind: 'box', role: 'sand', position: [0.36, 0.62, 0.16], rotation: [0.0, 0.0698, 0.0], size: [0.4, 0.24, 0.34], color: 0xa68f66, bevel: 0.09 },
      { name: 'saco_topo', kind: 'box', role: 'olive', position: [0.0, 0.84, 0.0], rotation: [0.0, 0.1396, 0.0], size: [0.42, 0.22, 0.36], color: 0x4b5a3e, bevel: 0.09 },
    ],
  },
};
