/**
 * GERADO AUTOMATICAMENTE por docs/blender/criar_soldado.py (Blender 4.2).
 * Não editar à mão — alterar o script e voltar a correr:
 *   blender -b --python docs/blender/criar_soldado.py
 *
 * Soldado tático próprio do projeto (sem assets externos), decomposto em
 * primitivas parametrizadas leves para preview/menu na web.
 * Espaço Three.js: Y para cima, soldado virado para +Z, pés em y=0,
 * altura total ≈ 1.85 m (com NVG levantado).
 * size: box=[largura,altura,profundidade] · sphere=[rx,ry,rz] ·
 *       cylinder/cone=[raioTopo,raioBase,altura] (eixo Y).
 */

export type BlenderPartKind = 'box' | 'cylinder' | 'cone' | 'sphere';

export type BlenderPartRole =
  | 'uniform' | 'uniformDark' | 'vest' | 'helmet' | 'pouch' | 'backpack'
  | 'pad' | 'strap' | 'skin' | 'glove' | 'boot' | 'sole' | 'polymer'
  | 'metal' | 'metalDark' | 'visor' | 'lens' | 'accent';

export interface BlenderSoldierPart {
  name: string;
  kind: BlenderPartKind;
  role: BlenderPartRole;
  /** Cor base (equipa azul); o builder recolore por equipa/accent. */
  color: number;
  position: readonly [number, number, number];
  /** Euler XYZ em radianos. */
  rotation: readonly [number, number, number];
  size: readonly [number, number, number];
  /** Raio de arredondamento (só box). */
  bevel?: number;
  /** Escala elíptica XZ (só cylinder/cone). */
  ellipse?: readonly [number, number];
}

export const BLENDER_SOLDIER_META = {
  partCount: 135,
  estimatedTriangles: 13800,
  heightMeters: 1.85,
  source: 'docs/blender/soldado-tatico.blend',
} as const;

export const BLENDER_SOLDIER_PARTS: readonly BlenderSoldierPart[] = [
  { name: 'pelvis', kind: 'box', role: 'uniform', color: 0x33557f, position: [0.0, 0.96, -0.0], rotation: [0.0, -0.0, 0.0], size: [0.34, 0.2, 0.22], bevel: 0.05 },
  { name: 'cinto', kind: 'box', role: 'strap', color: 0x171b21, position: [0.0, 1.045, -0.0], rotation: [0.0, -0.0, 0.0], size: [0.365, 0.07, 0.245], bevel: 0.02 },
  { name: 'cinto_fivela', kind: 'box', role: 'metal', color: 0x4b5563, position: [0.0, 1.045, 0.128], rotation: [0.0, -0.0, 0.0], size: [0.09, 0.05, 0.02], bevel: 0.008 },
  { name: 'abdomen', kind: 'box', role: 'uniform', color: 0x33557f, position: [0.0, 1.14, -0.0], rotation: [0.0, -0.0, 0.0], size: [0.36, 0.2, 0.23], bevel: 0.055 },
  { name: 'peito', kind: 'box', role: 'uniform', color: 0x33557f, position: [0.0, 1.31, -0.0], rotation: [0.0, -0.0, 0.0], size: [0.43, 0.28, 0.26], bevel: 0.07 },
  { name: 'gola', kind: 'box', role: 'uniformDark', color: 0x274263, position: [0.0, 1.455, -0.01], rotation: [0.0, -0.0, 0.0], size: [0.21, 0.08, 0.19], bevel: 0.03 },
  { name: 'pescoco', kind: 'cylinder', role: 'skin', color: 0xc89878, position: [0.0, 1.5, -0.0], rotation: [0.0, -0.0, 0.0], size: [0.052, 0.052, 0.11] },
  { name: 'cabeca', kind: 'sphere', role: 'skin', color: 0xc89878, position: [0.0, 1.635, 0.008], rotation: [0.0, -0.0, 0.0], size: [0.094, 0.118, 0.104] },
  { name: 'balaclava', kind: 'box', role: 'uniformDark', color: 0x274263, position: [0.0, 1.562, 0.042], rotation: [0.0, -0.0, 0.0], size: [0.135, 0.115, 0.1], bevel: 0.04 },
  { name: 'nariz', kind: 'sphere', role: 'skin', color: 0xc89878, position: [0.0, 1.628, 0.104], rotation: [0.0, -0.0, 0.0], size: [0.017, 0.024, 0.02] },
  { name: 'oculos_visor', kind: 'box', role: 'visor', color: 0x10151c, position: [0.0, 1.672, 0.088], rotation: [0.0, -0.0, 0.0], size: [0.165, 0.058, 0.045], bevel: 0.018 },
  { name: 'oculos_correia', kind: 'cylinder', role: 'strap', color: 0x171b21, position: [0.0, 1.672, 0.005], rotation: [0.0, -0.0, 0.0], size: [0.104, 0.104, 0.034], ellipse: [1.0, 1.08] },
  { name: 'capacete_cupula', kind: 'sphere', role: 'helmet', color: 0x38699e, position: [0.0, 1.702, -0.004], rotation: [0.0, -0.0, 0.0], size: [0.126, 0.116, 0.137] },
  { name: 'capacete_aba', kind: 'cylinder', role: 'helmet', color: 0x38699e, position: [0.0, 1.662, -0.002], rotation: [0.0, -0.0, 0.0], size: [0.138, 0.138, 0.024], ellipse: [1.0, 1.09] },
  { name: 'capacete_banda', kind: 'cylinder', role: 'uniformDark', color: 0x274263, position: [0.0, 1.648, -0.002], rotation: [0.0, -0.0, 0.0], size: [0.128, 0.128, 0.045], ellipse: [1.0, 1.08] },
  { name: 'capacete_pala', kind: 'box', role: 'helmet', color: 0x38699e, position: [0.0, 1.662, 0.145], rotation: [-0.1222, -0.0, 0.0], size: [0.14, 0.016, 0.07], bevel: 0.0067 },
  { name: 'capacete_trilho_esq', kind: 'box', role: 'metalDark', color: 0x2a2e35, position: [0.128, 1.685, 0.01], rotation: [0.0, -0.0, 0.0], size: [0.022, 0.045, 0.15], bevel: 0.008 },
  { name: 'protetor_ouvido_esq', kind: 'sphere', role: 'pad', color: 0x2c313a, position: [0.112, 1.618, -0.005], rotation: [0.0, -0.0, 0.0], size: [0.032, 0.058, 0.052] },
  { name: 'capacete_trilho_dir', kind: 'box', role: 'metalDark', color: 0x2a2e35, position: [-0.128, 1.685, 0.01], rotation: [0.0, -0.0, 0.0], size: [0.022, 0.045, 0.15], bevel: 0.008 },
  { name: 'protetor_ouvido_dir', kind: 'sphere', role: 'pad', color: 0x2c313a, position: [-0.112, 1.618, -0.005], rotation: [0.0, -0.0, 0.0], size: [0.032, 0.058, 0.052] },
  { name: 'capacete_patch', kind: 'box', role: 'accent', color: 0x3b82f6, position: [0.131, 1.71, 0.055], rotation: [0.0, -0.0, 0.0], size: [0.012, 0.045, 0.07], bevel: 0.005 },
  { name: 'nvg_suporte', kind: 'box', role: 'metalDark', color: 0x2a2e35, position: [0.0, 1.715, 0.132], rotation: [0.0, -0.0, 0.0], size: [0.07, 0.06, 0.035], bevel: 0.01 },
  { name: 'nvg_ponte', kind: 'box', role: 'metalDark', color: 0x2a2e35, position: [0.0, 1.752, 0.148], rotation: [0.3142, -0.0, 0.0], size: [0.125, 0.035, 0.035], bevel: 0.01 },
  { name: 'nvg_tubo_esq', kind: 'cone', role: 'metalDark', color: 0x2a2e35, position: [0.045, 1.7865, 0.1625], rotation: [0.3991, -0.0, 0.0], size: [0.029, 0.032, 0.0901] },
  { name: 'nvg_lente_esq', kind: 'sphere', role: 'lens', color: 0x7dd3fc, position: [0.045, 1.832, 0.183], rotation: [0.0, -0.0, 0.0], size: [0.016, 0.016, 0.009] },
  { name: 'nvg_tubo_dir', kind: 'cone', role: 'metalDark', color: 0x2a2e35, position: [-0.045, 1.7865, 0.1625], rotation: [0.3991, -0.0, 0.0], size: [0.029, 0.032, 0.0901] },
  { name: 'nvg_lente_dir', kind: 'sphere', role: 'lens', color: 0x7dd3fc, position: [-0.045, 1.832, 0.183], rotation: [0.0, -0.0, 0.0], size: [0.016, 0.016, 0.009] },
  { name: 'capacete_lanterna', kind: 'cone', role: 'metalDark', color: 0x2a2e35, position: [-0.135, 1.69, 0.105], rotation: [1.5708, -0.0, 0.0], size: [0.02, 0.018, 0.06] },
  { name: 'capacete_lanterna_lente', kind: 'sphere', role: 'lens', color: 0x7dd3fc, position: [-0.135, 1.69, 0.14], rotation: [0.0, -0.0, 0.0], size: [0.015, 0.015, 0.008] },
  { name: 'colete_frente', kind: 'box', role: 'vest', color: 0x2a4a73, position: [0.0, 1.275, 0.148], rotation: [0.0, -0.0, 0.0], size: [0.335, 0.37, 0.075], bevel: 0.03 },
  { name: 'colete_frente_lado_esq', kind: 'box', role: 'vest', color: 0x2a4a73, position: [0.185, 1.275, 0.112], rotation: [0.0, -0.5585, 0.0], size: [0.11, 0.35, 0.07], bevel: 0.028 },
  { name: 'colete_lateral_esq', kind: 'box', role: 'vest', color: 0x2a4a73, position: [0.218, 1.2, -0.0], rotation: [0.0, -0.0, 0.0], size: [0.055, 0.2, 0.24], bevel: 0.02 },
  { name: 'colete_alca_ombro_esq', kind: 'box', role: 'strap', color: 0x171b21, position: [0.13, 1.452, -0.0], rotation: [0.0, -0.0, 0.0], size: [0.1, 0.035, 0.27], bevel: 0.012 },
  { name: 'colete_frente_lado_dir', kind: 'box', role: 'vest', color: 0x2a4a73, position: [-0.185, 1.275, 0.112], rotation: [0.0, 0.5585, 0.0], size: [0.11, 0.35, 0.07], bevel: 0.028 },
  { name: 'colete_lateral_dir', kind: 'box', role: 'vest', color: 0x2a4a73, position: [-0.218, 1.2, -0.0], rotation: [0.0, -0.0, 0.0], size: [0.055, 0.2, 0.24], bevel: 0.02 },
  { name: 'colete_alca_ombro_dir', kind: 'box', role: 'strap', color: 0x171b21, position: [-0.13, 1.452, -0.0], rotation: [0.0, -0.0, 0.0], size: [0.1, 0.035, 0.27], bevel: 0.012 },
  { name: 'colete_costas', kind: 'box', role: 'vest', color: 0x2a4a73, position: [0.0, 1.275, -0.148], rotation: [0.0, -0.0, 0.0], size: [0.36, 0.38, 0.075], bevel: 0.03 },
  { name: 'colete_protetor_pescoco', kind: 'box', role: 'vest', color: 0x2a4a73, position: [0.0, 1.472, -0.085], rotation: [0.0, -0.0, 0.0], size: [0.2, 0.09, 0.09], bevel: 0.03 },
  { name: 'molle_1', kind: 'box', role: 'strap', color: 0x171b21, position: [0.0, 1.415, 0.19], rotation: [0.0, -0.0, 0.0], size: [0.29, 0.026, 0.016], bevel: 0.006 },
  { name: 'molle_2', kind: 'box', role: 'strap', color: 0x171b21, position: [0.0, 1.372, 0.19], rotation: [0.0, -0.0, 0.0], size: [0.29, 0.026, 0.016], bevel: 0.006 },
  { name: 'molle_3', kind: 'box', role: 'strap', color: 0x171b21, position: [0.0, 1.329, 0.19], rotation: [0.0, -0.0, 0.0], size: [0.29, 0.026, 0.016], bevel: 0.006 },
  { name: 'patch_peito', kind: 'box', role: 'accent', color: 0x3b82f6, position: [0.095, 1.415, 0.192], rotation: [0.0, -0.0, 0.0], size: [0.085, 0.042, 0.012], bevel: 0.005 },
  { name: 'fita_nome', kind: 'box', role: 'strap', color: 0x171b21, position: [-0.085, 1.415, 0.192], rotation: [0.0, -0.0, 0.0], size: [0.11, 0.032, 0.012], bevel: 0.005 },
  { name: 'bolsa_carregador_1', kind: 'box', role: 'pouch', color: 0x33473a, position: [-0.112, 1.165, 0.205], rotation: [0.0, -0.0, 0.0], size: [0.095, 0.165, 0.062], bevel: 0.02 },
  { name: 'bolsa_carregador_aba_1', kind: 'box', role: 'strap', color: 0x171b21, position: [-0.112, 1.252, 0.208], rotation: [0.0, -0.0, 0.0], size: [0.1, 0.035, 0.066], bevel: 0.012 },
  { name: 'bolsa_carregador_2', kind: 'box', role: 'pouch', color: 0x33473a, position: [0.0, 1.165, 0.205], rotation: [0.0, -0.0, 0.0], size: [0.095, 0.165, 0.062], bevel: 0.02 },
  { name: 'bolsa_carregador_aba_2', kind: 'box', role: 'strap', color: 0x171b21, position: [0.0, 1.252, 0.208], rotation: [0.0, -0.0, 0.0], size: [0.1, 0.035, 0.066], bevel: 0.012 },
  { name: 'bolsa_carregador_3', kind: 'box', role: 'pouch', color: 0x33473a, position: [0.112, 1.165, 0.205], rotation: [0.0, -0.0, 0.0], size: [0.095, 0.165, 0.062], bevel: 0.02 },
  { name: 'bolsa_carregador_aba_3', kind: 'box', role: 'strap', color: 0x171b21, position: [0.112, 1.252, 0.208], rotation: [0.0, -0.0, 0.0], size: [0.1, 0.035, 0.066], bevel: 0.012 },
  { name: 'bolsa_radio', kind: 'box', role: 'pouch', color: 0x33473a, position: [0.205, 1.3, 0.145], rotation: [0.0, -0.3142, 0.0], size: [0.075, 0.15, 0.07], bevel: 0.018 },
  { name: 'radio', kind: 'box', role: 'metalDark', color: 0x2a2e35, position: [0.212, 1.385, 0.152], rotation: [0.0, -0.3142, 0.0], size: [0.055, 0.07, 0.045], bevel: 0.012 },
  { name: 'radio_antena', kind: 'cone', role: 'metalDark', color: 0x2a2e35, position: [0.24, 1.54, 0.1675], rotation: [0.0619, 0.0038, -0.1241], size: [0.003, 0.005, 0.2423] },
  { name: 'granada_flash_1', kind: 'cylinder', role: 'metal', color: 0x4b5563, position: [-0.205, 1.3, 0.15], rotation: [0.0, 0.2443, 0.0], size: [0.026, 0.026, 0.095] },
  { name: 'granada_flash_topo_1', kind: 'cylinder', role: 'accent', color: 0x3b82f6, position: [-0.217, 1.355, 0.15], rotation: [0.0, 0.2443, 0.0], size: [0.02, 0.02, 0.022] },
  { name: 'granada_flash_2', kind: 'cylinder', role: 'metal', color: 0x4b5563, position: [-0.205, 1.185, 0.15], rotation: [0.0, 0.2443, 0.0], size: [0.026, 0.026, 0.095] },
  { name: 'granada_flash_topo_2', kind: 'cylinder', role: 'accent', color: 0x3b82f6, position: [-0.217, 1.24, 0.15], rotation: [0.0, 0.2443, 0.0], size: [0.02, 0.02, 0.022] },
  { name: 'bolsa_cinto_costas', kind: 'box', role: 'pouch', color: 0x33473a, position: [-0.09, 1.03, -0.165], rotation: [0.0, -0.0, 0.0], size: [0.16, 0.13, 0.07], bevel: 0.025 },
  { name: 'cantil', kind: 'cylinder', role: 'pouch', color: 0x33473a, position: [0.17, 1.04, -0.15], rotation: [0.0, -0.0, 0.0], size: [0.042, 0.042, 0.15] },
  { name: 'mochila', kind: 'box', role: 'backpack', color: 0x3a5240, position: [0.0, 1.235, -0.275], rotation: [0.0, -0.0, 0.0], size: [0.345, 0.47, 0.185], bevel: 0.06 },
  { name: 'mochila_aba', kind: 'box', role: 'backpack', color: 0x3a5240, position: [0.0, 1.475, -0.28], rotation: [0.0, -0.0, 0.0], size: [0.32, 0.09, 0.2], bevel: 0.035 },
  { name: 'mochila_bolso', kind: 'box', role: 'pouch', color: 0x33473a, position: [0.0, 1.17, -0.385], rotation: [0.0, -0.0, 0.0], size: [0.24, 0.28, 0.055], bevel: 0.0231 },
  { name: 'mochila_patch', kind: 'box', role: 'accent', color: 0x3b82f6, position: [0.0, 1.3, -0.418], rotation: [0.0, -0.0, 0.0], size: [0.1, 0.055, 0.012], bevel: 0.005 },
  { name: 'mochila_bolso_lateral_esq', kind: 'box', role: 'pouch', color: 0x33473a, position: [0.2, 1.12, -0.27], rotation: [0.0, -0.0, 0.0], size: [0.07, 0.24, 0.15], bevel: 0.028 },
  { name: 'mochila_correia_esq', kind: 'box', role: 'strap', color: 0x171b21, position: [0.155, 1.24, -0.385], rotation: [0.0, -0.0, 0.0], size: [0.045, 0.4, 0.02], bevel: 0.008 },
  { name: 'mochila_bolso_lateral_dir', kind: 'box', role: 'pouch', color: 0x33473a, position: [-0.2, 1.12, -0.27], rotation: [0.0, -0.0, 0.0], size: [0.07, 0.24, 0.15], bevel: 0.028 },
  { name: 'mochila_correia_dir', kind: 'box', role: 'strap', color: 0x171b21, position: [-0.155, 1.24, -0.385], rotation: [0.0, -0.0, 0.0], size: [0.045, 0.4, 0.02], bevel: 0.008 },
  { name: 'mochila_rolo', kind: 'cylinder', role: 'uniformDark', color: 0x274263, position: [0.0, 1.545, -0.28], rotation: [0.0, -0.0, -1.5708], size: [0.062, 0.062, 0.34] },
  { name: 'tubo_hidratacao_1', kind: 'cylinder', role: 'strap', color: 0x171b21, position: [-0.155, 1.48, -0.13], rotation: [1.3761, -0.1104, 0.1342], size: [0.011, 0.011, 0.2256] },
  { name: 'tubo_hidratacao_2', kind: 'cylinder', role: 'strap', color: 0x171b21, position: [-0.1625, 1.44, 0.075], rotation: [2.126, 0.1206, -0.0671], size: [0.011, 0.011, 0.2252] },
  { name: 'ombro_esq', kind: 'sphere', role: 'uniform', color: 0x33557f, position: [0.235, 1.425, -0.0], rotation: [0.0, -0.0, 0.0], size: [0.092, 0.088, 0.092] },
  { name: 'ombreira_esq', kind: 'box', role: 'pad', color: 0x2c313a, position: [0.245, 1.475, -0.0], rotation: [0.0, -0.0, -0.2443], size: [0.13, 0.055, 0.15], bevel: 0.022 },
  { name: 'braco_esq', kind: 'cone', role: 'uniform', color: 0x33557f, position: [0.2825, 1.2525, 0.08], rotation: [2.3335, 0.9708, -0.4437], size: [0.06, 0.076, 0.392] },
  { name: 'cotoveleira_esq', kind: 'sphere', role: 'pad', color: 0x2c313a, position: [0.348, 1.07, 0.132], rotation: [0.0, -0.0, 0.0], size: [0.058, 0.066, 0.052] },
  { name: 'antebraco_esq', kind: 'cone', role: 'uniform', color: 0x33557f, position: [0.215, 1.155, 0.28], rotation: [0.7595, -0.2985, 0.7206], size: [0.044, 0.058, 0.3647] },
  { name: 'protetor_antebraco_esq', kind: 'cone', role: 'pad', color: 0x2c313a, position: [0.2127, 1.1565, 0.2824], rotation: [0.7595, -0.2985, 0.7206], size: [0.056, 0.064, 0.1532] },
  { name: 'luva_esq', kind: 'sphere', role: 'glove', color: 0x2b2f36, position: [0.13, 1.22, 0.46], rotation: [0.0, -0.0, 0.0], size: [0.048, 0.05, 0.058] },
  { name: 'luva_dedos_esq', kind: 'box', role: 'glove', color: 0x2b2f36, position: [0.13, 1.202, 0.505], rotation: [0.4189, 0.1745, 0.0], size: [0.075, 0.055, 0.045], bevel: 0.018 },
  { name: 'ombro_dir', kind: 'sphere', role: 'uniform', color: 0x33557f, position: [-0.235, 1.425, -0.0], rotation: [0.0, -0.0, 0.0], size: [0.092, 0.088, 0.092] },
  { name: 'ombreira_dir', kind: 'box', role: 'pad', color: 0x2c313a, position: [-0.245, 1.475, -0.0], rotation: [0.0, -0.0, 0.2443], size: [0.13, 0.055, 0.15], bevel: 0.022 },
  { name: 'braco_dir', kind: 'cone', role: 'uniform', color: 0x33557f, position: [-0.2875, 1.2775, 0.015], rotation: [0.1112, -0.5374, 2.7425], size: [0.06, 0.076, 0.3146] },
  { name: 'cotoveleira_dir', kind: 'sphere', role: 'pad', color: 0x2c313a, position: [-0.358, 1.12, 0.002], rotation: [0.0, -0.0, 0.0], size: [0.058, 0.066, 0.052] },
  { name: 'antebraco_dir', kind: 'cone', role: 'uniform', color: 0x33557f, position: [-0.215, 1.175, 0.12], rotation: [0.6393, 0.3482, -0.9768], size: [0.044, 0.058, 0.3209] },
  { name: 'protetor_antebraco_dir', kind: 'cone', role: 'pad', color: 0x2c313a, position: [-0.2125, 1.1759, 0.1218], rotation: [0.6393, 0.3482, -0.9768], size: [0.056, 0.064, 0.1348] },
  { name: 'luva_dir', kind: 'sphere', role: 'glove', color: 0x2b2f36, position: [-0.06, 1.225, 0.23], rotation: [0.0, -0.0, 0.0], size: [0.048, 0.05, 0.058] },
  { name: 'luva_dedos_dir', kind: 'box', role: 'glove', color: 0x2b2f36, position: [-0.06, 1.207, 0.275], rotation: [0.4189, -0.1745, 0.0], size: [0.075, 0.055, 0.045], bevel: 0.018 },
  { name: 'patch_braco_esq', kind: 'box', role: 'accent', color: 0x3b82f6, position: [0.318, 1.3, 0.085], rotation: [0.0, -0.3142, 0.0], size: [0.016, 0.06, 0.085], bevel: 0.006 },
  { name: 'relogio_dir', kind: 'box', role: 'metalDark', color: 0x2a2e35, position: [-0.185, 1.225, 0.205], rotation: [0.5236, 0.6109, 0.0], size: [0.055, 0.028, 0.055], bevel: 0.01 },
  { name: 'coxa_esq', kind: 'cone', role: 'uniform', color: 0x33557f, position: [0.122, 0.7275, 0.009], rotation: [0.3964, 1.4557, -2.6982], size: [0.072, 0.098, 0.4059] },
  { name: 'bolso_cargo_esq', kind: 'box', role: 'uniformDark', color: 0x274263, position: [0.2, 0.74, 0.01], rotation: [0.0, -0.0, 0.0], size: [0.045, 0.17, 0.13], bevel: 0.018 },
  { name: 'joelheira_esq', kind: 'box', role: 'pad', color: 0x2c313a, position: [0.132, 0.525, 0.08], rotation: [0.1047, -0.0, 0.0], size: [0.115, 0.15, 0.05], bevel: 0.021 },
  { name: 'joelheira_correia_esq', kind: 'box', role: 'strap', color: 0x171b21, position: [0.132, 0.43, 0.008], rotation: [0.0, -0.0, 0.0], size: [0.145, 0.032, 0.145], bevel: 0.012 },
  { name: 'canela_esq', kind: 'cone', role: 'uniform', color: 0x33557f, position: [0.137, 0.34, -0.0], rotation: [-3.0285, -0.5404, -0.0314], size: [0.05, 0.068, 0.3719] },
  { name: 'polaina_esq', kind: 'cylinder', role: 'boot', color: 0x3a3128, position: [0.142, 0.165, -0.018], rotation: [0.0, -0.0, 0.0], size: [0.062, 0.062, 0.13] },
  { name: 'bota_sola_esq', kind: 'box', role: 'sole', color: 0x1b1b1d, position: [0.145, 0.026, 0.052], rotation: [0.0, -0.1222, 0.0], size: [0.115, 0.052, 0.305], bevel: 0.018 },
  { name: 'bota_cabedal_esq', kind: 'box', role: 'boot', color: 0x3a3128, position: [0.145, 0.088, 0.034], rotation: [0.0, -0.1222, 0.0], size: [0.105, 0.085, 0.26], bevel: 0.032 },
  { name: 'bota_biqueira_esq', kind: 'sphere', role: 'boot', color: 0x3a3128, position: [0.145, 0.062, 0.177], rotation: [0.0, -0.0, 0.0], size: [0.054, 0.042, 0.062] },
  { name: 'bota_calcanhar_esq', kind: 'box', role: 'sole', color: 0x1b1b1d, position: [0.145, 0.045, -0.073], rotation: [0.0, -0.1222, 0.0], size: [0.1, 0.09, 0.06], bevel: 0.02 },
  { name: 'bota_atacador_esq_1', kind: 'box', role: 'strap', color: 0x171b21, position: [0.145, 0.132, 0.107], rotation: [0.0, -0.1222, 0.0], size: [0.085, 0.014, 0.028], bevel: 0.0059 },
  { name: 'bota_atacador_esq_2', kind: 'box', role: 'strap', color: 0x171b21, position: [0.145, 0.132, 0.052], rotation: [0.0, -0.1222, 0.0], size: [0.085, 0.014, 0.028], bevel: 0.0059 },
  { name: 'coxa_dir', kind: 'cone', role: 'uniform', color: 0x33557f, position: [-0.121, 0.7275, -0.006], rotation: [-0.0767, 1.1743, 3.0264], size: [0.072, 0.098, 0.4056] },
  { name: 'bolso_cargo_dir', kind: 'box', role: 'uniformDark', color: 0x274263, position: [-0.2, 0.74, 0.01], rotation: [0.0, -0.0, 0.0], size: [0.045, 0.17, 0.13], bevel: 0.018 },
  { name: 'joelheira_dir', kind: 'box', role: 'pad', color: 0x2c313a, position: [-0.13, 0.525, 0.05], rotation: [0.1047, -0.0, 0.0], size: [0.115, 0.15, 0.05], bevel: 0.021 },
  { name: 'joelheira_correia_dir', kind: 'box', role: 'strap', color: 0x171b21, position: [-0.13, 0.43, -0.022], rotation: [0.0, -0.0, 0.0], size: [0.145, 0.032, 0.145], bevel: 0.012 },
  { name: 'canela_dir', kind: 'cone', role: 'uniform', color: 0x33557f, position: [-0.14, 0.34, -0.0335], rotation: [-2.9627, 0.8659, 0.0828], size: [0.05, 0.068, 0.373] },
  { name: 'polaina_dir', kind: 'cylinder', role: 'boot', color: 0x3a3128, position: [-0.15, 0.165, -0.055], rotation: [0.0, -0.0, 0.0], size: [0.062, 0.062, 0.13] },
  { name: 'bota_sola_dir', kind: 'box', role: 'sole', color: 0x1b1b1d, position: [-0.152, 0.026, 0.012], rotation: [0.0, 0.1396, 0.0], size: [0.115, 0.052, 0.305], bevel: 0.018 },
  { name: 'bota_cabedal_dir', kind: 'box', role: 'boot', color: 0x3a3128, position: [-0.152, 0.088, -0.006], rotation: [0.0, 0.1396, 0.0], size: [0.105, 0.085, 0.26], bevel: 0.032 },
  { name: 'bota_biqueira_dir', kind: 'sphere', role: 'boot', color: 0x3a3128, position: [-0.152, 0.062, 0.137], rotation: [0.0, -0.0, 0.0], size: [0.054, 0.042, 0.062] },
  { name: 'bota_calcanhar_dir', kind: 'box', role: 'sole', color: 0x1b1b1d, position: [-0.152, 0.045, -0.113], rotation: [0.0, 0.1396, 0.0], size: [0.1, 0.09, 0.06], bevel: 0.02 },
  { name: 'bota_atacador_dir_1', kind: 'box', role: 'strap', color: 0x171b21, position: [-0.152, 0.132, 0.067], rotation: [0.0, 0.1396, 0.0], size: [0.085, 0.014, 0.028], bevel: 0.0059 },
  { name: 'bota_atacador_dir_2', kind: 'box', role: 'strap', color: 0x171b21, position: [-0.152, 0.132, 0.012], rotation: [0.0, 0.1396, 0.0], size: [0.085, 0.014, 0.028], bevel: 0.0059 },
  { name: 'coldre', kind: 'box', role: 'pouch', color: 0x33473a, position: [-0.225, 0.76, 0.01], rotation: [0.0, -0.0, 0.0], size: [0.055, 0.2, 0.11], bevel: 0.018 },
  { name: 'pistola_cabo', kind: 'box', role: 'polymer', color: 0x22262c, position: [-0.228, 0.885, -0.005], rotation: [0.2443, -0.0, 0.0], size: [0.04, 0.085, 0.055], bevel: 0.012 },
  { name: 'arma_coronha', kind: 'box', role: 'polymer', color: 0x22262c, position: [-0.1271, 1.3252, 0.1556], rotation: [0.1049, 0.7109, 0.0], size: [0.045, 0.105, 0.17], bevel: 0.016 },
  { name: 'arma_coronha_almofada', kind: 'box', role: 'strap', color: 0x171b21, position: [-0.1706, 1.3322, 0.1051], rotation: [0.1049, 0.7109, 0.0], size: [0.05, 0.12, 0.03], bevel: 0.01 },
  { name: 'arma_recetor', kind: 'box', role: 'metalDark', color: 0x2a2e35, position: [0.0002, 1.3167, 0.3035], rotation: [0.1049, 0.7109, 0.0], size: [0.052, 0.085, 0.24], bevel: 0.014 },
  { name: 'arma_carril_superior', kind: 'box', role: 'metal', color: 0x4b5563, position: [0.0427, 1.3622, 0.3528], rotation: [0.1049, 0.7109, 0.0], size: [0.034, 0.022, 0.34], bevel: 0.006 },
  { name: 'arma_guarda_mao', kind: 'box', role: 'polymer', color: 0x22262c, position: [0.1332, 1.2953, 0.458], rotation: [0.1049, 0.7109, 0.0], size: [0.058, 0.068, 0.2], bevel: 0.018 },
  { name: 'arma_guarda_mao_ranhura_1', kind: 'box', role: 'strap', color: 0x171b21, position: [0.1008, 1.3005, 0.4203], rotation: [0.1049, 0.7109, 0.0], size: [0.064, 0.05, 0.018], bevel: 0.005 },
  { name: 'arma_guarda_mao_ranhura_2', kind: 'box', role: 'strap', color: 0x171b21, position: [0.1365, 1.2948, 0.4617], rotation: [0.1049, 0.7109, 0.0], size: [0.064, 0.05, 0.018], bevel: 0.005 },
  { name: 'arma_guarda_mao_ranhura_3', kind: 'box', role: 'strap', color: 0x171b21, position: [0.1722, 1.289, 0.5032], rotation: [0.1049, 0.7109, 0.0], size: [0.064, 0.05, 0.018], bevel: 0.005 },
  { name: 'arma_cano', kind: 'cylinder', role: 'metalDark', color: 0x2a2e35, position: [0.2468, 1.277, 0.5898], rotation: [1.119, 0.5778, -0.8863], size: [0.0135, 0.0135, 0.18] },
  { name: 'arma_tapa_chamas', kind: 'cone', role: 'metal', color: 0x4b5563, position: [0.3231, 1.2647, 0.6784], rotation: [1.119, 0.5778, -0.8863], size: [0.019, 0.021, 0.055] },
  { name: 'arma_mira_frontal', kind: 'box', role: 'metalDark', color: 0x2a2e35, position: [0.2823, 1.3165, 0.6311], rotation: [0.1049, 0.7109, 0.0], size: [0.016, 0.055, 0.03], bevel: 0.005 },
  { name: 'arma_mira_otica', kind: 'cylinder', role: 'metalDark', color: 0x2a2e35, position: [0.0505, 1.4042, 0.3619], rotation: [1.119, 0.5778, -0.8863], size: [0.027, 0.027, 0.075] },
  { name: 'arma_mira_lente', kind: 'sphere', role: 'lens', color: 0x7dd3fc, position: [0.0768, 1.3999, 0.3924], rotation: [0.0, -0.0, 0.0], size: [0.021, 0.021, 0.01] },
  { name: 'arma_mira_suporte', kind: 'box', role: 'metalDark', color: 0x2a2e35, position: [0.0466, 1.3716, 0.3574], rotation: [0.1049, 0.7109, 0.0], size: [0.03, 0.035, 0.05], bevel: 0.006 },
  { name: 'arma_punho', kind: 'box', role: 'polymer', color: 0x22262c, position: [-0.0614, 1.2312, 0.2319], rotation: [0.4888, 0.7109, 0.0], size: [0.042, 0.125, 0.055], bevel: 0.016 },
  { name: 'arma_guarda_gatilho', kind: 'box', role: 'metalDark', color: 0x2a2e35, position: [-0.0202, 1.2577, 0.2797], rotation: [0.1049, 0.7109, 0.0], size: [0.02, 0.045, 0.09], bevel: 0.008 },
  { name: 'arma_carregador_1', kind: 'box', role: 'metalDark', color: 0x2a2e35, position: [0.0287, 1.2066, 0.3366], rotation: [-0.0697, 0.7109, 0.0], size: [0.04, 0.14, 0.07], bevel: 0.012 },
  { name: 'arma_carregador_2', kind: 'box', role: 'metalDark', color: 0x2a2e35, position: [0.0349, 1.105, 0.3437], rotation: [-0.3489, 0.7109, 0.0], size: [0.038, 0.11, 0.065], bevel: 0.012 },
  { name: 'arma_punho_frontal', kind: 'box', role: 'polymer', color: 0x22262c, position: [0.1437, 1.2081, 0.4701], rotation: [0.3492, 0.7109, 0.0], size: [0.04, 0.105, 0.05], bevel: 0.014 },
  { name: 'arma_lanterna', kind: 'box', role: 'metalDark', color: 0x2a2e35, position: [0.1439, 1.278, 0.5393], rotation: [0.1049, 0.7109, 0.0], size: [0.035, 0.04, 0.09], bevel: 0.01 },
  { name: 'arma_lanterna_lente', kind: 'sphere', role: 'lens', color: 0x7dd3fc, position: [0.1744, 1.2731, 0.5747], rotation: [0.0, -0.0, 0.0], size: [0.014, 0.014, 0.008] },
  { name: 'arma_detalhe_accent', kind: 'box', role: 'accent', color: 0x3b82f6, position: [0.0009, 1.3267, 0.3043], rotation: [0.1049, 0.7109, 0.0], size: [0.056, 0.03, 0.09], bevel: 0.006 },
];
