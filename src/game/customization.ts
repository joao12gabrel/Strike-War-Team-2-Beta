import type { TeamId, WeaponId } from './types';
// Imagens importadas (não caminhos em texto): o Vite emite-as para
// dist/assets/ com hash. Caminhos './src/assets/...' só resolviam se a
// pasta src/ fosse servida — no espaço (só index.html + assets/) partiam.
import menuHeroImageUrl from '../assets/images/menu_hero_centerpiece_1796796312504.webp';
import factionHumanoImageUrl from '../assets/images/faction_humano_1796796312313.webp';
import factionCyborgImageUrl from '../assets/images/faction_cyborg_1796796313188.webp';
import factionMercenaryImageUrl from '../assets/images/faction_mercenary_1796796313543.webp';
import alienZorvaxImageUrl from '../assets/images/personagem-alien-zorvax.webp';
import roboNucleo9ImageUrl from '../assets/images/personagem-robo-nucleo9.webp';
import peixeBarbatanasImageUrl from '../assets/images/personagem-peixe-barbatanas.webp';

export type SoldierCamoId =
  | 'azul_tatico'
  | 'urbano_noturno'
  | 'deserto_bairro'
  | 'digital_cinza'
  | 'preto_operativo'
  | 'camuflagem_floresta'
  | 'neve_artica'
  | 'cyber_neon'
  | 'resgate_laranja'
  | 'roxo_noturno'
  | 'multicam_bairro'
  | 'neon_online'
  | 'galaxia_online';
export type WeaponSkinId =
  | 'padrao'
  | 'cobalto'
  | 'ouro_urbano'
  | 'carmesim'
  | 'esmeralda'
  | 'obsidiana'
  | 'cyber_dragao'
  | 'fibra_carbono'
  | 'areia_tatica'
  | 'gelo_artico'
  | 'vulcao'
  | 'galaxia_online'
  | 'ouro_online';

export type CrosshairColor = 'green' | 'cyan' | 'red' | 'yellow' | 'white';
export type CrosshairSize = 'small' | 'normal' | 'large';

export type SoldierCharacterId =
  | 'operador_alpha'
  | 'espectro_silva'
  | 'sentinela_kosta'
  | 'nomada_vega'
  | 'fantasma_zero'
  | 'falcao_mendes'
  | 'muralha_rocha'
  | 'capitao_ramos'
  | 'sargento_lima'
  | 'medica_costa'
  | 'atirador_reis'
  | 'alien_zorvax'
  | 'robo_nucleo9'
  | 'peixe_barbatanas';

export type OutfitStyleId =
  | 'padrao_tatico'
  | 'jaqueta_urbana'
  | 'armadura_assalto'
  | 'stealth_capuz'
  | 'colete_resgate'
  | 'traje_online';

export type HeadgearId =
  | 'capacete_tatico'
  | 'boina_comando'
  | 'mascara_espectro'
  | 'visor_cyber'
  | 'bone_tatico'
  | 'coroa_circuito';

export type BarrelAttachmentId = 'padrao' | 'supressor' | 'compensador';
export type OpticAttachmentId = 'padrao' | 'mira_holo' | 'laser';
export type MagAttachmentId = 'padrao' | 'estendido';
export type GripAttachmentId = 'padrao' | 'punho_tatico';

export interface WeaponAttachments {
  barrel: BarrelAttachmentId;
  optic: OpticAttachmentId;
  magazine: MagAttachmentId;
  grip: GripAttachmentId;
}

export interface AttachmentOption<T extends string> {
  id: T;
  name: string;
  desc: string;
  perk: string;
  cost: number;
}

export const ATTACHMENTS_CATALOG = {
  barrel: [
    { id: 'padrao', name: 'Cano Padrão', desc: 'Configuração original', perk: 'Equilibrado', cost: 0 },
    { id: 'supressor', name: 'Supressor Tático', desc: 'Disparo silenciado & furtivo', perk: 'Som Silencioso · -25% Recuo', cost: 1350 },
    { id: 'compensador', name: 'Compensador F-1', desc: 'Direcionamento de gases de saída', perk: '-35% Recuo Vertical', cost: 1100 },
  ] as AttachmentOption<BarrelAttachmentId>[],
  optic: [
    { id: 'padrao', name: 'Mira Metálica', desc: 'Miras abertas de ferro', perk: 'Visão Limpa', cost: 0 },
    { id: 'mira_holo', name: 'Mira Holográfica', desc: 'Retículo digital com projeção LED', perk: 'Alvo Rápido · Retículo Protetor', cost: 850 },
    { id: 'laser', name: 'Laser Tático Verde', desc: 'Feixe laser para tiro sem mirar', perk: '-30% Dispersão de Tiro', cost: 1000 },
  ] as AttachmentOption<OpticAttachmentId>[],
  magazine: [
    { id: 'padrao', name: 'Pente Padrão', desc: 'Capacidade de fábrica', perk: 'Peso Normal', cost: 0 },
    { id: 'estendido', name: 'Carregador Estendido', desc: 'Capacidade aumentada em 35%', perk: '+35% Balas por Pente', cost: 1600 },
  ] as AttachmentOption<MagAttachmentId>[],
  grip: [
    { id: 'padrao', name: 'Sem Punho', desc: 'Empunhadura básica', perk: 'Padrão', cost: 0 },
    { id: 'punho_tatico', name: 'Punho Vertical Tático', desc: 'Controlo ergonómico e manuseio rápido', perk: '-25% Tempo de Recarga', cost: 1350 },
  ] as AttachmentOption<GripAttachmentId>[],
};

export interface SoldierCharacterSpec {
  id: SoldierCharacterId;
  name: string;
  callsign: string;
  role: string;
  skinHex: number;
  accentHex: number;
  defaultHeadgear: HeadgearId;
  cost: number;
  swatchCss: [string, string];
  /** Espécie visual; omissão = humano. */
  species?: 'humano' | 'alien' | 'robo' | 'peixe';
  /** Arte do cartão no menu inicial (gerada com IA, coerente com o modelo 3D). */
  image?: string;
  /** Personagem sempre grátis (também fora do online). */
  free?: boolean;
}

export const SOLDIER_CHARACTERS: Record<SoldierCharacterId, SoldierCharacterSpec> = {
  operador_alpha: {
    id: 'operador_alpha',
    name: 'Vasco "Alpha"',
    callsign: 'ASSALTO',
    role: 'Operador de linha da frente equilibrado.',
    skinHex: 0xd6a580,
    accentHex: 0x3b82f6,
    defaultHeadgear: 'capacete_tatico',
    cost: 0,
    swatchCss: ['#d6a580', '#3b82f6'],
  },
  espectro_silva: {
    id: 'espectro_silva',
    name: 'Diogo "Espectro"',
    callsign: 'RECON',
    role: 'Especialista em flanqueio noturno e emboscadas.',
    skinHex: 0x8d5b3e,
    accentHex: 0x22c55e,
    defaultHeadgear: 'boina_comando',
    cost: 1200,
    swatchCss: ['#8d5b3e', '#22c55e'],
  },
  sentinela_kosta: {
    id: 'sentinela_kosta',
    name: 'Helena "Sentinela"',
    callsign: 'ATIRADORA',
    role: 'Tiro de precisão e controlo de ângulos elevados.',
    skinHex: 0xe8be9e,
    accentHex: 0xf59e0b,
    defaultHeadgear: 'visor_cyber',
    cost: 1700,
    swatchCss: ['#e8be9e', '#f59e0b'],
  },
  nomada_vega: {
    id: 'nomada_vega',
    name: 'Mateus "Nómada"',
    callsign: 'BREACHER',
    role: 'Invasão rápida em zonas fechadas e CQC.',
    skinHex: 0x6b422a,
    accentHex: 0xef4444,
    defaultHeadgear: 'mascara_espectro',
    cost: 2250,
    swatchCss: ['#6b422a', '#ef4444'],
  },
  fantasma_zero: {
    id: 'fantasma_zero',
    name: 'Unidade "Zero"',
    callsign: 'ELITE OPS',
    role: 'Operativo tático de elite com armadura reforçada.',
    skinHex: 0x334155,
    accentHex: 0x06b6d4,
    defaultHeadgear: 'visor_cyber',
    cost: 4500,
    swatchCss: ['#334155', '#06b6d4'],
  },
  falcao_mendes: {
    id: 'falcao_mendes',
    name: 'Inês "Falcão"',
    callsign: 'SNIPER',
    role: 'Olho de falcão na ponte e nos telhados.',
    skinHex: 0xc98d64,
    accentHex: 0xa855f7,
    defaultHeadgear: 'bone_tatico',
    cost: 1950,
    swatchCss: ['#c98d64', '#a855f7'],
  },
  muralha_rocha: {
    id: 'muralha_rocha',
    name: 'Rui "Muralha"',
    callsign: 'SUPORTE',
    role: 'Segura a linha e cobre o avanço da equipa.',
    skinHex: 0x7a4b2e,
    accentHex: 0xf97316,
    defaultHeadgear: 'capacete_tatico',
    cost: 2500,
    swatchCss: ['#7a4b2e', '#f97316'],
  },
  capitao_ramos: {
    id: 'capitao_ramos',
    name: 'Capitão Ramos',
    callsign: 'COMANDO',
    role: 'Líder de esquadrão: ordens claras e avanço coordenado.',
    skinHex: 0xb07a52,
    accentHex: 0x2563eb,
    defaultHeadgear: 'boina_comando',
    cost: 0,
    swatchCss: ['#b07a52', '#2563eb'],
  },
  sargento_lima: {
    id: 'sargento_lima',
    name: 'Sargento Lima',
    callsign: 'ASSALTO PESADO',
    role: 'Entrada agressiva pela ponte e pelo túnel.',
    skinHex: 0x5c3a26,
    accentHex: 0xdc2626,
    defaultHeadgear: 'mascara_espectro',
    cost: 1800,
    swatchCss: ['#5c3a26', '#dc2626'],
  },
  medica_costa: {
    id: 'medica_costa',
    name: 'Marta "Costa"',
    callsign: 'MÉDICA DE COMBATE',
    role: 'Mantém a equipa viva junto às estações de vida.',
    skinHex: 0xe0ac8a,
    accentHex: 0x10b981,
    defaultHeadgear: 'bone_tatico',
    cost: 2600,
    swatchCss: ['#e0ac8a', '#10b981'],
  },
  atirador_reis: {
    id: 'atirador_reis',
    name: 'Tomás "Reis"',
    callsign: 'MARKSMAN',
    role: 'Precisão cirúrgica a longa distância com SCAR-H/AWP-X.',
    skinHex: 0x9c6b4a,
    accentHex: 0xeab308,
    defaultHeadgear: 'visor_cyber',
    cost: 3800,
    swatchCss: ['#9c6b4a', '#eab308'],
  },
  alien_zorvax: {
    id: 'alien_zorvax',
    name: 'Zorvax, o Alien',
    callsign: 'EXTRATERRESTRE',
    role: 'Visitante de outro planeta: antenas, olhos grandes e pele verde. Grátis para todos.',
    skinHex: 0x65a30d,
    accentHex: 0xa3e635,
    defaultHeadgear: 'visor_cyber',
    cost: 0,
    swatchCss: ['#65a30d', '#a3e635'],
    species: 'alien',
    free: true,
    image: alienZorvaxImageUrl,
  },
  robo_nucleo9: {
    id: 'robo_nucleo9',
    name: 'Núcleo-9',
    callsign: 'SUPERCOMPUTADOR',
    role: 'Supercomputador de combate com ecrã facial e circuitos luminosos. Grátis para todos.',
    skinHex: 0x64748b,
    accentHex: 0x22d3ee,
    defaultHeadgear: 'visor_cyber',
    cost: 0,
    swatchCss: ['#64748b', '#22d3ee'],
    species: 'robo',
    free: true,
    image: roboNucleo9ImageUrl,
  },
  peixe_barbatanas: {
    id: 'peixe_barbatanas',
    name: 'Capitão Barbatanas',
    callsign: 'PEIXE PIRATA',
    role: 'Peixe aventureiro dos sete mares, com barbatanas, cauda e chapéu de capitão. Grátis para todos.',
    skinHex: 0x38bdf8,
    accentHex: 0xf97316,
    defaultHeadgear: 'bone_tatico',
    cost: 0,
    swatchCss: ['#38bdf8', '#f97316'],
    species: 'peixe',
    free: true,
    image: peixeBarbatanasImageUrl,
  },
};

/**
 * Economia calibrada (pedido do João):
 * - Personagem base + personalização (cor/cara/aspeto/acessório) GRÁTIS.
 * - Extras da loja (armas, skins, fardas, operadores pagos) custam
 *   pontos/XP e o que se compra offline TRANSFERE para o online.
 * - A loja online tem MAIS itens (exclusivos onlineOnly) e os preços
 *   online são um pouco mais caros (+18%) do que offline.
 * - Offline alcançável: abate 45 PTS, vitória 180 PTS, início 300 PTS
 *   => MPX-9 (1800) em ~3-4 partidas boas, SCAR-H (3200) em ~6,
 *   bazuca (6000) em ~11 — desafio sem ser impossível.
 */
export const ONLINE_PRICE_MULTIPLIER = 1.18;
export function onlinePrice(offlineCost: number): number {
  if (offlineCost <= 0) return 0;
  return Math.ceil((offlineCost * ONLINE_PRICE_MULTIPLIER) / 10) * 10;
}
/**
 * Loop viciante sem impossíveis (offline e online):
 * - Online paga +25% PTS/XP (preços +18% => progresso líquido até um
 *   pouco mais rápido online, compensando filas/espera).
 * - Nunca se sai de mãos vazias: derrota 70, empate 90, vitória 180.
 * - Partida típica offline (6 abates, 2 assist., derrota) ≈ 410 PTS;
 *   boa (9 abates c/ headshots, vitória, medalha) ≈ 750 PTS.
 *   MPX-9 em 3-4 partidas, SCAR-H em 5-8, bazuca em 9-15.
 */
export const ONLINE_REWARD_MULTIPLIER = 1.25;
export function rewardPoints(base: number, online: boolean): number {
  return Math.round(base * (online ? ONLINE_REWARD_MULTIPLIER : 1));
}
export function killRewardBase(headshot: boolean, weaponLabel: string): number {
  if (weaponLabel === 'FACA') return 80;
  if (headshot) return 70;
  if (weaponLabel === 'GRANADA') return 60;
  return 45;
}
export function matchEndRewardBase(result: 'win' | 'draw' | 'loss'): number {
  return result === 'win' ? 180 : result === 'draw' ? 90 : 70;
}

/** Personagens novos sempre grátis, online e offline. */
export const FREE_CHARACTER_IDS: SoldierCharacterId[] = [
  'operador_alpha', 'capitao_ramos', 'alien_zorvax', 'robo_nucleo9', 'peixe_barbatanas',
];

/**
 * Personalização GRÁTIS do personagem online: qualquer jogador pode criar
 * o seu personagem (base + cores + acessório) sem pontos/XP e levá-lo para
 * o online. Armas/skins da loja continuam a custar pontos.
 */
export type CustomAccessoryId = 'nenhum' | 'antenas' | 'chapeu_capitao' | 'barbatana' | 'moicano' | 'aureola_circuito';
/** Estilo de cara grátis: olhos/expressão/visor. */
export type CustomFaceStyleId = 'normal' | 'olhos_grandes' | 'visor_led' | 'sorriso' | 'zangado' | 'oculos';
/** Aspeto do corpo grátis (só visual, mesma hitbox). */
export type CustomBodyStyleId = 'normal' | 'robusto' | 'esguio';
export interface CustomAppearance {
  /** Só se aplica depois de o jogador personalizar (não apaga camo/farda paga). */
  enabled: boolean;
  /** Cor principal do corpo/farda (qualquer #rrggbb, liberdade total). */
  bodyColor: string;
  /** Cor de destaque (colete/luzes/acessório). */
  accentColor: string;
  /** Cor da cara/pele/escamas/cabeça. */
  faceColor: string;
  faceStyle: CustomFaceStyleId;
  bodyStyle: CustomBodyStyleId;
  accessory: CustomAccessoryId;
}
export const CUSTOM_FACE_STYLES: Array<{ id: CustomFaceStyleId; name: string }> = [
  { id: 'normal', name: 'Cara normal' },
  { id: 'olhos_grandes', name: 'Olhos grandes' },
  { id: 'visor_led', name: 'Visor LED' },
  { id: 'sorriso', name: 'Sorriso' },
  { id: 'zangado', name: 'Zangado' },
  { id: 'oculos', name: 'Óculos escuros' },
];
export const CUSTOM_BODY_STYLES: Array<{ id: CustomBodyStyleId; name: string }> = [
  { id: 'normal', name: 'Aspeto normal' },
  { id: 'robusto', name: 'Robusto' },
  { id: 'esguio', name: 'Esguio' },
];
/** Tons de cara/pele sugeridos (o seletor de cor livre aceita qualquer cor). */
export const CUSTOM_FACE_PALETTE: string[] = [
  '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#5c3a21', '#65a30d',
  '#38bdf8', '#64748b', '#f472b6', '#a3e635', '#f8fafc', '#334155',
];
export const CUSTOM_COLOR_PALETTE: string[] = [
  '#1d4ed8', '#dc2626', '#16a34a', '#65a30d', '#0891b2', '#7c3aed',
  '#db2777', '#ea580c', '#eab308', '#f8fafc', '#334155', '#111827',
  '#38bdf8', '#a3e635', '#f472b6', '#fbbf24',
];
export const CUSTOM_ACCESSORIES: Array<{ id: CustomAccessoryId; name: string }> = [
  { id: 'nenhum', name: 'Sem acessório' },
  { id: 'antenas', name: 'Antenas alien' },
  { id: 'chapeu_capitao', name: 'Chapéu de capitão' },
  { id: 'barbatana', name: 'Barbatana' },
  { id: 'moicano', name: 'Moicano' },
  { id: 'aureola_circuito', name: 'Aurélio de circuito' },
];
export const DEFAULT_CUSTOM_APPEARANCE: CustomAppearance = {
  enabled: false,
  bodyColor: '#1d4ed8',
  accentColor: '#fbbf24',
  faceColor: '#e0ac69',
  faceStyle: 'normal',
  bodyStyle: 'normal',
  accessory: 'nenhum',
};
export const DEFAULT_BOT_CUSTOM_APPEARANCE: CustomAppearance = {
  enabled: false,
  bodyColor: '#0f766e',
  accentColor: '#22d3ee',
  faceColor: '#c68642',
  faceStyle: 'normal',
  bodyStyle: 'normal',
  accessory: 'nenhum',
};
export function sanitizeCustomAppearance(raw: unknown): CustomAppearance {
  const r = (raw ?? {}) as Partial<CustomAppearance>;
  // Liberdade total de cor: qualquer #rrggbb válido; resto cai no padrão.
  const color = (v: unknown, fallback: string) =>
    typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : fallback;
  return {
    enabled: r.enabled === true,
    bodyColor: color(r.bodyColor, DEFAULT_CUSTOM_APPEARANCE.bodyColor),
    accentColor: color(r.accentColor, DEFAULT_CUSTOM_APPEARANCE.accentColor),
    faceColor: color(r.faceColor, DEFAULT_CUSTOM_APPEARANCE.faceColor),
    faceStyle: CUSTOM_FACE_STYLES.some((f) => f.id === r.faceStyle)
      ? (r.faceStyle as CustomFaceStyleId)
      : 'normal',
    bodyStyle: CUSTOM_BODY_STYLES.some((b) => b.id === r.bodyStyle)
      ? (r.bodyStyle as CustomBodyStyleId)
      : 'normal',
    accessory: CUSTOM_ACCESSORIES.some((a) => a.id === r.accessory)
      ? (r.accessory as CustomAccessoryId)
      : 'nenhum',
  };
}

export interface OutfitStyleSpec {
  id: OutfitStyleId;
  name: string;
  desc: string;
  cost: number;
  /** Só se compra na loja online (mais itens online). */
  onlineOnly?: boolean;
}

export const OUTFIT_STYLES: Record<OutfitStyleId, OutfitStyleSpec> = {
  padrao_tatico: {
    id: 'padrao_tatico',
    name: 'Farda Tática Padrão',
    desc: 'Colete balístico leve e bolsos de combate',
    cost: 0,
  },
  jaqueta_urbana: {
    id: 'jaqueta_urbana',
    name: 'Jaqueta Urbana Street',
    desc: 'Casaco desportivo reforçado com gola alta e faixas laterais',
    cost: 900,
  },
  armadura_assalto: {
    id: 'armadura_assalto',
    name: 'Armadura Pesada Juggernaut',
    desc: 'Ombreiras blindadas e peitoral em placa cerâmica dupla',
    cost: 1600,
  },
  stealth_capuz: {
    id: 'stealth_capuz',
    name: 'Traje Sombra Recon',
    desc: 'Tecido escuro perfilado com cinto utilitário e luvas carbono',
    cost: 2050,
  },
  colete_resgate: {
    id: 'colete_resgate',
    name: 'Colete Resgate',
    desc: 'Colete laranja de resgate com faixas refletoras e cruz médica',
    cost: 1100,
  },
  traje_online: {
    id: 'traje_online',
    name: 'Traje Neon Online',
    desc: 'Exclusivo da loja online: farda escura com brilho de circuito',
    cost: 1900,
    onlineOnly: true,
  },
};

export interface HeadgearSpec {
  id: HeadgearId;
  name: string;
  desc: string;
  cost: number;
  onlineOnly?: boolean;
}

export const HEADGEAR_STYLES: Record<HeadgearId, HeadgearSpec> = {
  capacete_tatico: {
    id: 'capacete_tatico',
    name: 'Capacete Balístico',
    desc: 'Capacete militar clássico com óculos de proteção',
    cost: 0,
  },
  boina_comando: {
    id: 'boina_comando',
    name: 'Boina Comando',
    desc: 'Boina tática inclinada com auricular de rádio',
    cost: 750,
  },
  mascara_espectro: {
    id: 'mascara_espectro',
    name: 'Máscara Balaclava',
    desc: 'Balaclava integral com óculos táticos escuros',
    cost: 1250,
  },
  visor_cyber: {
    id: 'visor_cyber',
    name: 'Capacete Visor LED',
    desc: 'Capacete fechado com visor luminoso panorâmico',
    cost: 1800,
  },
  bone_tatico: {
    id: 'bone_tatico',
    name: 'Boné Tático + Headset',
    desc: 'Boné de pala com auricular de rádio e microfone',
    cost: 650,
  },
  coroa_circuito: {
    id: 'coroa_circuito',
    name: 'Coroa de Circuito',
    desc: 'Exclusivo online: coroa luminosa de campeão das salas',
    cost: 1500,
    onlineOnly: true,
  },
};

export type FactionId = 'humanos' | 'cyborgs' | 'mercenarios' | 'aliens' | 'robos' | 'peixes';

export interface FactionSpec {
  id: FactionId;
  name: string;
  tag: string;
  subtitle: string;
  trait: string;
  image: string;
  accentHex: string;
}

export const MENU_HERO_IMAGE: string = menuHeroImageUrl;

export const FACTIONS: Record<FactionId, FactionSpec> = {
  humanos: {
    id: 'humanos',
    name: 'Humanos',
    tag: 'FORÇAS ESPECIAIS',
    subtitle: 'Operadores táticos urbanos com capacete balístico e rádio de esquadrão.',
    trait: 'Assalto Tático',
    image: factionHumanoImageUrl,
    accentHex: '#3b82f6',
  },
  cyborgs: {
    id: 'cyborgs',
    name: 'Cyborgs',
    tag: 'UNIDADE CIBERNÉTICA',
    subtitle: 'Chassis titânio reforçado e visor ótico luminoso de alta precisão.',
    trait: 'Blindagem Titânio',
    image: factionCyborgImageUrl,
    accentHex: '#06b6d4',
  },
  mercenarios: {
    id: 'mercenarios',
    name: 'Mercenários',
    tag: 'COMANDO SOMBRA',
    subtitle: 'Infantaria pesada com máscara balística e ombreiras blindadas.',
    trait: 'Força Bruta',
    image: factionMercenaryImageUrl,
    accentHex: '#f59e0b',
  },
  aliens: {
    id: 'aliens',
    name: 'Aliens',
    tag: 'EXTRATERRESTRES',
    subtitle: 'Zorvax e a sua espécie: antenas luminosas, olhos enormes e tecnologia de outro planeta.',
    trait: 'Tecnologia Alienígena',
    image: alienZorvaxImageUrl,
    accentHex: '#84cc16',
  },
  robos: {
    id: 'robos',
    name: 'Robôs',
    tag: 'SUPERCOMPUTADORES',
    subtitle: 'Núcleo-9 e as máquinas de combate: ecrã facial, circuitos luminosos e precisão de computador.',
    trait: 'Precisão de Máquina',
    image: roboNucleo9ImageUrl,
    accentHex: '#22d3ee',
  },
  peixes: {
    id: 'peixes',
    name: 'Peixes Piratas',
    tag: 'SETE MARES',
    subtitle: 'O Capitão Barbatanas e a sua tripulação: barbatanas, cauda e chapéu de capitão dos sete mares.',
    trait: 'Abordagem Pirata',
    image: peixeBarbatanasImageUrl,
    accentHex: '#38bdf8',
  },
};

export interface SoldierCamoSpec {
  id: SoldierCamoId;
  name: string;
  subtitle: string;
  uniformHex: number;
  vestHex: number;
  helmetHex: number;
  cost: number;
  swatchCss: [string, string, string];
  onlineOnly?: boolean;
}

export interface WeaponSkinSpec {
  id: WeaponSkinId;
  name: string;
  bodyHex: number;
  accentHex: number;
  metalness: number;
  roughness: number;
  cost: number;
  swatchCss: [string, string];
  onlineOnly?: boolean;
}

export interface PlayerLoadout {
  playerName: string;
  playerSide: TeamId;
  playerFaction: FactionId;
  enemyFaction: FactionId;
  characterId: SoldierCharacterId;
  /** Personagem usado no online: escolha livre/grátis, independente da loja offline. */
  onlineCharacterId: SoldierCharacterId;
  /** Cores/acessório criados pelo jogador, grátis, transferidos para o online. */
  customAppearance: CustomAppearance;
  /** Personalização grátis dos bots da equipa do jogador (offline). */
  botCustomAppearance: CustomAppearance;
  outfitStyle: OutfitStyleId;
  headgearId: HeadgearId;
  soldierCamo: SoldierCamoId;
  vk7Skin: WeaponSkinId;
  m870Skin: WeaponSkinId;
  awpxSkin: WeaponSkinId;
  mpx9Skin: WeaponSkinId;
  scarhSkin: WeaponSkinId;
  bazucaSkin: WeaponSkinId;
  attachments: WeaponAttachments;
  unlockedWeapons: WeaponId[];
  unlockedCharacters: SoldierCharacterId[];
  unlockedOutfits: OutfitStyleId[];
  unlockedHeadgear: HeadgearId[];
  unlockedCamos: SoldierCamoId[];
  unlockedSkins: WeaponSkinId[];
  unlockedAttachments: string[];
  tacticalPoints: number;
  /** XP total acumulado (não gastável) — define o nível do jogador. */
  xp: number;
  crosshairColor: CrosshairColor;
  crosshairSize: CrosshairSize;
  crosshairDot: boolean;
}

export const SOLDIER_CAMOS: Record<SoldierCamoId, SoldierCamoSpec> = {
  azul_tatico: {
    id: 'azul_tatico',
    name: 'Azul Tático',
    subtitle: 'Padrão Strike War Team 2 Beta',
    uniformHex: 0x1d4ed8,
    vestHex: 0x1e3a8a,
    helmetHex: 0x2563eb,
    cost: 0,
    swatchCss: ['#1d4ed8', '#1e3a8a', '#2563eb'],
  },
  urbano_noturno: {
    id: 'urbano_noturno',
    name: 'Urbano Noturno',
    subtitle: 'Operações ao entardecer',
    uniformHex: 0x1e293b,
    vestHex: 0x0f172a,
    helmetHex: 0x2563eb,
    cost: 650,
    swatchCss: ['#1e293b', '#0f172a', '#2563eb'],
  },
  deserto_bairro: {
    id: 'deserto_bairro',
    name: 'Areia do Bairro',
    subtitle: 'Camuflagem betão e tijolo',
    uniformHex: 0x8c7051,
    vestHex: 0x4b3b2c,
    helmetHex: 0x1d4ed8,
    cost: 750,
    swatchCss: ['#8c7051', '#4b3b2c', '#1d4ed8'],
  },
  digital_cinza: {
    id: 'digital_cinza',
    name: 'Digital Cinza',
    subtitle: 'Aço urbano e cobalto',
    uniformHex: 0x475569,
    vestHex: 0x334155,
    helmetHex: 0x3b82f6,
    cost: 900,
    swatchCss: ['#475569', '#334155', '#3b82f6'],
  },
  preto_operativo: {
    id: 'preto_operativo',
    name: 'Preto Operativo',
    subtitle: 'Stealth total urbano',
    uniformHex: 0x090d16,
    vestHex: 0x030712,
    helmetHex: 0x111827,
    cost: 1200,
    swatchCss: ['#090d16', '#030712', '#3b82f6'],
  },
  camuflagem_floresta: {
    id: 'camuflagem_floresta',
    name: 'Floresta Tática',
    subtitle: 'Verde oliva e castanho',
    uniformHex: 0x14532d,
    vestHex: 0x064e3b,
    helmetHex: 0x166534,
    cost: 1050,
    swatchCss: ['#14532d', '#064e3b', '#22c55e'],
  },
  neve_artica: {
    id: 'neve_artica',
    name: 'Neve Ártica',
    subtitle: 'Branco e cinza alpino',
    uniformHex: 0xf1f5f9,
    vestHex: 0xe2e8f0,
    helmetHex: 0x94a3b8,
    cost: 1350,
    swatchCss: ['#f1f5f9', '#cbd5e1', '#38bdf8'],
  },
  cyber_neon: {
    id: 'cyber_neon',
    name: 'Cyber Neon',
    subtitle: 'Azul ciano e grafite',
    uniformHex: 0x0f172a,
    vestHex: 0x0891b2,
    helmetHex: 0x22d3ee,
    cost: 1800,
    swatchCss: ['#0f172a', '#0891b2', '#22d3ee'],
  },
  resgate_laranja: {
    id: 'resgate_laranja',
    name: 'Resgate Laranja',
    subtitle: 'Alta visibilidade tática',
    uniformHex: 0x9a3412,
    vestHex: 0x7c2d12,
    helmetHex: 0xf97316,
    cost: 850,
    swatchCss: ['#9a3412', '#7c2d12', '#f97316'],
  },
  roxo_noturno: {
    id: 'roxo_noturno',
    name: 'Roxo Noturno',
    subtitle: 'Operações furtivas violeta',
    uniformHex: 0x3b0764,
    vestHex: 0x2e1065,
    helmetHex: 0x7c3aed,
    cost: 1250,
    swatchCss: ['#3b0764', '#2e1065', '#7c3aed'],
  },
  multicam_bairro: {
    id: 'multicam_bairro',
    name: 'Multicam do Bairro',
    subtitle: 'Oliva, areia e betão misturados',
    uniformHex: 0x5b6236,
    vestHex: 0x44402a,
    helmetHex: 0x78716c,
    cost: 1450,
    swatchCss: ['#5b6236', '#44402a', '#a8a29e'],
  },
  neon_online: {
    id: 'neon_online',
    name: 'Neon Online',
    subtitle: 'Exclusivo online · ciano elétrico',
    uniformHex: 0x164e63,
    vestHex: 0x0e7490,
    helmetHex: 0x22d3ee,
    cost: 1600,
    swatchCss: ['#164e63', '#0e7490', '#22d3ee'],
    onlineOnly: true,
  },
  galaxia_online: {
    id: 'galaxia_online',
    name: 'Galáxia Online',
    subtitle: 'Exclusivo online · roxo cósmico',
    uniformHex: 0x3b0764,
    vestHex: 0x581c87,
    helmetHex: 0xa855f7,
    cost: 2100,
    swatchCss: ['#3b0764', '#581c87', '#a855f7'],
    onlineOnly: true,
  },
};

export const WEAPON_SKINS: Record<WeaponSkinId, WeaponSkinSpec> = {
  padrao: {
    id: 'padrao',
    name: 'Aço Fosco',
    bodyHex: 0x1e2430,
    accentHex: 0x3f4756,
    metalness: 0.72,
    roughness: 0.36,
    cost: 0,
    swatchCss: ['#1e2430', '#3f4756'],
  },
  cobalto: {
    id: 'cobalto',
    name: 'Cobalto Azul',
    bodyHex: 0x1d4ed8,
    accentHex: 0x60a5fa,
    metalness: 0.78,
    roughness: 0.25,
    cost: 550,
    swatchCss: ['#1d4ed8', '#60a5fa'],
  },
  ouro_urbano: {
    id: 'ouro_urbano',
    name: 'Ouro Urbano',
    bodyHex: 0xb45309,
    accentHex: 0xfbbf24,
    metalness: 0.88,
    roughness: 0.22,
    cost: 1450,
    swatchCss: ['#b45309', '#fbbf24'],
  },
  carmesim: {
    id: 'carmesim',
    name: 'Carmesim Tático',
    bodyHex: 0x991b1b,
    accentHex: 0xf87171,
    metalness: 0.72,
    roughness: 0.28,
    cost: 850,
    swatchCss: ['#991b1b', '#f87171'],
  },
  esmeralda: {
    id: 'esmeralda',
    name: 'Esmeralda',
    bodyHex: 0x065f46,
    accentHex: 0x34d399,
    metalness: 0.68,
    roughness: 0.3,
    cost: 850,
    swatchCss: ['#065f46', '#34d399'],
  },
  obsidiana: {
    id: 'obsidiana',
    name: 'Obsidiana Mística',
    bodyHex: 0x120e1f,
    accentHex: 0xa855f7,
    metalness: 0.85,
    roughness: 0.2,
    cost: 1350,
    swatchCss: ['#120e1f', '#a855f7'],
  },
  cyber_dragao: {
    id: 'cyber_dragao',
    name: 'Cyber Dragão',
    bodyHex: 0x083344,
    accentHex: 0x06b6d4,
    metalness: 0.82,
    roughness: 0.24,
    cost: 1600,
    swatchCss: ['#083344', '#06b6d4'],
  },
  fibra_carbono: {
    id: 'fibra_carbono',
    name: 'Fibra de Carbono',
    bodyHex: 0x18181b,
    accentHex: 0x71717a,
    metalness: 0.65,
    roughness: 0.42,
    cost: 700,
    swatchCss: ['#18181b', '#71717a'],
  },
  areia_tatica: {
    id: 'areia_tatica',
    name: 'Areia Tática (padrão)',
    bodyHex: 0xa98a5f,
    accentHex: 0x6b5636,
    metalness: 0.45,
    roughness: 0.55,
    cost: 1000,
    swatchCss: ['#a98a5f', '#6b5636'],
  },
  gelo_artico: {
    id: 'gelo_artico',
    name: 'Gelo Ártico (padrão)',
    bodyHex: 0xdbeafe,
    accentHex: 0x38bdf8,
    metalness: 0.35,
    roughness: 0.32,
    cost: 1200,
    swatchCss: ['#dbeafe', '#38bdf8'],
  },
  vulcao: {
    id: 'vulcao',
    name: 'Vulcão (padrão)',
    bodyHex: 0x292524,
    accentHex: 0xf97316,
    metalness: 0.6,
    roughness: 0.4,
    cost: 1700,
    swatchCss: ['#292524', '#f97316'],
  },
  galaxia_online: {
    id: 'galaxia_online',
    name: 'Galáxia Online',
    bodyHex: 0x2e1065,
    accentHex: 0xc084fc,
    metalness: 0.65,
    roughness: 0.3,
    cost: 1900,
    swatchCss: ['#2e1065', '#c084fc'],
    onlineOnly: true,
  },
  ouro_online: {
    id: 'ouro_online',
    name: 'Ouro Online 24k',
    bodyHex: 0x92400e,
    accentHex: 0xfbbf24,
    metalness: 0.9,
    roughness: 0.22,
    cost: 2400,
    swatchCss: ['#92400e', '#fbbf24'],
    onlineOnly: true,
  },
};

export const DEFAULT_ATTACHMENTS: WeaponAttachments = {
  barrel: 'padrao',
  optic: 'padrao',
  magazine: 'padrao',
  grip: 'padrao',
};

export const DEFAULT_LOADOUT: PlayerLoadout = {
  playerName: 'JOGADOR',
  playerSide: 'blue',
  playerFaction: 'humanos',
  enemyFaction: 'cyborgs',
  characterId: 'operador_alpha',
  onlineCharacterId: 'operador_alpha',
  customAppearance: { ...DEFAULT_CUSTOM_APPEARANCE },
  botCustomAppearance: { ...DEFAULT_BOT_CUSTOM_APPEARANCE },
  outfitStyle: 'padrao_tatico',
  headgearId: 'capacete_tatico',
  soldierCamo: 'azul_tatico',
  vk7Skin: 'padrao',
  m870Skin: 'padrao',
  awpxSkin: 'padrao',
  mpx9Skin: 'padrao',
  scarhSkin: 'padrao',
  bazucaSkin: 'padrao',
  attachments: DEFAULT_ATTACHMENTS,
  unlockedWeapons: ['vk7', 'm870', 'awpx', 'faca'],
  unlockedCharacters: [...FREE_CHARACTER_IDS],
  unlockedOutfits: ['padrao_tatico'],
  unlockedHeadgear: ['capacete_tatico'],
  unlockedCamos: ['azul_tatico'],
  unlockedSkins: ['padrao'],
  unlockedAttachments: [],
  tacticalPoints: 300,
  xp: 0,
  crosshairColor: 'green',
  crosshairSize: 'normal',
  crosshairDot: true,
};

const STORAGE_KEY = 'strike_war_team_loadout_v4';

export function loadPlayerLoadout(): PlayerLoadout {
  if (typeof window === 'undefined') return { ...DEFAULT_LOADOUT };
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem('strike_war_team_loadout_v3') ||
      window.localStorage.getItem('strike_war_team_loadout_v2') ||
      window.localStorage.getItem('strike_war_team_loadout_v1');
    if (!raw) return { ...DEFAULT_LOADOUT };
    const parsed = JSON.parse(raw) as Partial<PlayerLoadout>;
    const validWeapons = Array.isArray(parsed.unlockedWeapons)
      ? parsed.unlockedWeapons.filter((w): w is WeaponId =>
          ['vk7', 'm870', 'awpx', 'mpx9', 'scarh', 'bazuca', 'faca'].includes(w),
        )
      : [];
    const mergedWeapons = Array.from(new Set<WeaponId>([...DEFAULT_LOADOUT.unlockedWeapons, ...validWeapons]));
    return {
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName.trim().length > 0
          ? parsed.playerName.trim().slice(0, 14).toUpperCase()
          : DEFAULT_LOADOUT.playerName,
      playerSide: parsed.playerSide === 'red' ? 'red' : 'blue',
      playerFaction:
        parsed.playerFaction && parsed.playerFaction in FACTIONS
          ? parsed.playerFaction
          : DEFAULT_LOADOUT.playerFaction,
      enemyFaction:
        parsed.enemyFaction && parsed.enemyFaction in FACTIONS
          ? parsed.enemyFaction
          : DEFAULT_LOADOUT.enemyFaction,
      characterId:
        parsed.characterId && parsed.characterId in SOLDIER_CHARACTERS
          ? parsed.characterId
          : DEFAULT_LOADOUT.characterId,
      onlineCharacterId:
        parsed.onlineCharacterId && parsed.onlineCharacterId in SOLDIER_CHARACTERS
          ? parsed.onlineCharacterId
          : parsed.characterId && parsed.characterId in SOLDIER_CHARACTERS
            ? parsed.characterId
            : DEFAULT_LOADOUT.onlineCharacterId,
      customAppearance: sanitizeCustomAppearance(parsed.customAppearance),
      botCustomAppearance: parsed.botCustomAppearance
        ? sanitizeCustomAppearance(parsed.botCustomAppearance)
        : { ...DEFAULT_BOT_CUSTOM_APPEARANCE },
      outfitStyle:
        parsed.outfitStyle && parsed.outfitStyle in OUTFIT_STYLES
          ? parsed.outfitStyle
          : DEFAULT_LOADOUT.outfitStyle,
      headgearId:
        parsed.headgearId && parsed.headgearId in HEADGEAR_STYLES
          ? parsed.headgearId
          : DEFAULT_LOADOUT.headgearId,
      soldierCamo:
        parsed.soldierCamo && parsed.soldierCamo in SOLDIER_CAMOS
          ? parsed.soldierCamo
          : DEFAULT_LOADOUT.soldierCamo,
      vk7Skin:
        parsed.vk7Skin && parsed.vk7Skin in WEAPON_SKINS
          ? parsed.vk7Skin
          : DEFAULT_LOADOUT.vk7Skin,
      m870Skin:
        parsed.m870Skin && parsed.m870Skin in WEAPON_SKINS
          ? parsed.m870Skin
          : DEFAULT_LOADOUT.m870Skin,
      awpxSkin:
        parsed.awpxSkin && parsed.awpxSkin in WEAPON_SKINS
          ? parsed.awpxSkin
          : DEFAULT_LOADOUT.awpxSkin,
      mpx9Skin:
        parsed.mpx9Skin && parsed.mpx9Skin in WEAPON_SKINS
          ? parsed.mpx9Skin
          : DEFAULT_LOADOUT.mpx9Skin,
      scarhSkin:
        parsed.scarhSkin && parsed.scarhSkin in WEAPON_SKINS
          ? parsed.scarhSkin
          : DEFAULT_LOADOUT.scarhSkin,
      // Migração segura: loadouts antigos não têm bazucaSkin -> padrão.
      bazucaSkin:
        parsed.bazucaSkin && parsed.bazucaSkin in WEAPON_SKINS
          ? parsed.bazucaSkin
          : DEFAULT_LOADOUT.bazucaSkin,
      attachments: {
        barrel: parsed.attachments?.barrel ?? DEFAULT_ATTACHMENTS.barrel,
        optic: parsed.attachments?.optic ?? DEFAULT_ATTACHMENTS.optic,
        magazine: parsed.attachments?.magazine ?? DEFAULT_ATTACHMENTS.magazine,
        grip: parsed.attachments?.grip ?? DEFAULT_ATTACHMENTS.grip,
      },
      unlockedWeapons: mergedWeapons,
      unlockedCharacters: Array.isArray(parsed.unlockedCharacters) && parsed.unlockedCharacters.length > 0
        ? Array.from(new Set([...FREE_CHARACTER_IDS, ...parsed.unlockedCharacters.filter((c) => c in SOLDIER_CHARACTERS)])) as SoldierCharacterId[]
        : [...DEFAULT_LOADOUT.unlockedCharacters],
      unlockedOutfits: Array.isArray(parsed.unlockedOutfits) && parsed.unlockedOutfits.length > 0
        ? Array.from(new Set(['padrao_tatico', ...parsed.unlockedOutfits])) as OutfitStyleId[]
        : [...DEFAULT_LOADOUT.unlockedOutfits],
      unlockedHeadgear: Array.isArray(parsed.unlockedHeadgear) && parsed.unlockedHeadgear.length > 0
        ? Array.from(new Set(['capacete_tatico', ...parsed.unlockedHeadgear])) as HeadgearId[]
        : [...DEFAULT_LOADOUT.unlockedHeadgear],
      unlockedCamos: Array.isArray(parsed.unlockedCamos) && parsed.unlockedCamos.length > 0
        ? Array.from(new Set(['azul_tatico', ...parsed.unlockedCamos])) as SoldierCamoId[]
        : [...DEFAULT_LOADOUT.unlockedCamos],
      unlockedSkins: Array.isArray(parsed.unlockedSkins) && parsed.unlockedSkins.length > 0
        ? Array.from(new Set(['padrao', ...parsed.unlockedSkins])) as WeaponSkinId[]
        : [...DEFAULT_LOADOUT.unlockedSkins],
      unlockedAttachments: Array.isArray(parsed.unlockedAttachments) ? parsed.unlockedAttachments : [],
      tacticalPoints: typeof parsed.tacticalPoints === 'number' ? parsed.tacticalPoints : DEFAULT_LOADOUT.tacticalPoints,
      xp: typeof parsed.xp === 'number' && parsed.xp >= 0 ? Math.floor(parsed.xp) : 0,
      crosshairColor: ['green', 'cyan', 'red', 'yellow', 'white'].includes(parsed.crosshairColor as string)
        ? (parsed.crosshairColor as CrosshairColor)
        : DEFAULT_LOADOUT.crosshairColor,
      crosshairSize: ['small', 'normal', 'large'].includes(parsed.crosshairSize as string)
        ? (parsed.crosshairSize as CrosshairSize)
        : DEFAULT_LOADOUT.crosshairSize,
      crosshairDot: typeof parsed.crosshairDot === 'boolean' ? parsed.crosshairDot : DEFAULT_LOADOUT.crosshairDot,
    };
  } catch {
    return { ...DEFAULT_LOADOUT };
  }
}

export function savePlayerLoadout(loadout: PlayerLoadout): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(loadout));
  } catch {
    // ignore storage quota errors
  }
}

export function isValidRoomCode(code: string): boolean {
  return /^[A-Z0-9-]{4,10}$/.test(code.trim().toUpperCase());
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `SWT-${suffix}`;
}

export interface ResolvedSoldierPalette {
  primaryHex: number;
  secondaryHex: number;
  helmetHex: number;
  metalness: number;
  roughness: number;
}

export function resolveSoldierPalette(
  team: TeamId,
  factionId: FactionId = 'humanos',
  camoId?: SoldierCamoId,
): ResolvedSoldierPalette {
  const teamUniform = team === 'blue' ? 0x1d4ed8 : 0xb91c1c;
  const teamVest = team === 'blue' ? 0x1e3a8a : 0x7f1d1d;
  const teamHelmet = team === 'blue' ? 0x2563eb : 0xdc2626;

  if (factionId === 'cyborgs') {
    return {
      primaryHex: team === 'blue' ? 0x334155 : 0x451a1f,
      secondaryHex: team === 'blue' ? 0x0e7490 : 0x991b1b,
      helmetHex: team === 'blue' ? 0x64748b : 0x991b1b,
      metalness: 0.72,
      roughness: 0.34,
    };
  }
  if (factionId === 'mercenarios') {
    return {
      primaryHex: team === 'blue' ? 0x263445 : 0x4a1919,
      secondaryHex: 0x18181b,
      helmetHex: team === 'blue' ? 0x3b82f6 : 0xb91c1c,
      metalness: 0.28,
      roughness: 0.62,
    };
  }
  if (factionId === 'aliens') {
    return {
      primaryHex: team === 'blue' ? 0x3f6212 : 0x713f12,
      secondaryHex: 0x365314,
      helmetHex: team === 'blue' ? 0x65a30d : 0xa3e635,
      metalness: 0.15,
      roughness: 0.6,
    };
  }
  if (factionId === 'robos') {
    return {
      primaryHex: team === 'blue' ? 0x334155 : 0x451a1f,
      secondaryHex: 0x1e293b,
      helmetHex: team === 'blue' ? 0x475569 : 0x7f1d1d,
      metalness: 0.8,
      roughness: 0.3,
    };
  }
  if (factionId === 'peixes') {
    return {
      primaryHex: team === 'blue' ? 0x0369a1 : 0x9a3412,
      secondaryHex: 0x7c2d12,
      helmetHex: 0x111827,
      metalness: 0.2,
      roughness: 0.55,
    };
  }

  const camo = camoId ? SOLDIER_CAMOS[camoId] : null;
  if (!camo) {
    return {
      primaryHex: teamUniform,
      secondaryHex: teamVest,
      helmetHex: teamHelmet,
      metalness: 0.08,
      roughness: 0.78,
    };
  }
  if (team === 'blue') {
    return {
      primaryHex: camo.uniformHex,
      secondaryHex: camo.vestHex,
      helmetHex: camo.helmetHex,
      metalness: 0.08,
      roughness: 0.78,
    };
  }
  return {
    primaryHex: camoId === 'azul_tatico' ? teamUniform : camo.uniformHex,
    secondaryHex: teamVest,
    helmetHex: teamHelmet,
    metalness: 0.08,
    roughness: 0.78,
  };
}


/** Progressão profissional: cada nível pede mais XP que o anterior. */
export function xpForLevel(level: number): number {
  // XP total necessário para atingir `level` (nível 1 = 0 XP)
  if (level <= 1) return 0;
  return Math.round(400 * Math.pow(level - 1, 1.55));
}

export interface LevelProgress {
  level: number;
  xp: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  progress01: number;
}

export function levelFromXp(xp: number): LevelProgress {
  const total = Math.max(0, Math.floor(xp || 0));
  let level = 1;
  while (xpForLevel(level + 1) <= total && level < 99) level++;
  const base = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return {
    level,
    xp: total,
    xpIntoLevel: total - base,
    xpForNextLevel: next - base,
    progress01: next > base ? Math.min(1, (total - base) / (next - base)) : 1,
  };
}
