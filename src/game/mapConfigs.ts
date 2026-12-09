export type MapId = 'bairro_urbano' | 'complexo_industrial' | 'labirinto_noturno' | 'porto_docas' | 'vila_abandonada';

export interface MapOption {
  id: MapId;
  name: string;
  tag: string;
  desc: string;
  style: string;
  /** Marco visual único do mapa (só visual, fora das rotas). */
  landmark: string;
  /** Clima/ambiente leve: partículas estáticas + manchas de chão. */
  clima: string;
  fogColor: number;
  fogDensity: number;
  ambientHex: number;
  dirLightHex: number;
}

export const MAP_CATALOG: Record<MapId, MapOption> = {
  bairro_urbano: {
    id: 'bairro_urbano',
    name: 'Bairro Tático',
    tag: 'CS:GO STYLE · URBANO',
    desc: 'Avenida fechada com quiosques, barricadas, casas mobiladas, ponte aérea, túnel e a Torre do Relógio. Sinalização AZUL/VERMELHO, PONTE, TÚNEL e zonas A/B.',
    style: 'Casas mobiladas, quiosques, becos fechados e placas de zona',
    landmark: 'Torre do Relógio a nordeste + bandeirinhas sobre a avenida',
    clima: 'Pólen/folhas quentes ao entardecer, poças no asfalto',
    fogColor: 0x3b314d,
    fogDensity: 0.0052,
    ambientHex: 0xaabbe8,
    dirLightHex: 0xffc68a,
  },
  complexo_industrial: {
    id: 'complexo_industrial',
    name: 'Complexo Industrial',
    tag: 'HANGAR FECHADO · CQC',
    desc: 'Hangar coberto com vigas de aço, pórtico-grua sobre a ponte, contentores empilhados e corredores apertados. Faixas amarelas de rota e placas AZUL/VERMELHO, A/B.',
    style: 'Hangar coberto, contentores, bancadas e sinalização industrial',
    landmark: 'Pórtico-grua amarelo sobre a ponte, cones de luz do hangar',
    clima: 'Poeira fria em suspensão, manchas de óleo',
    fogColor: 0x162235,
    fogDensity: 0.0088,
    ambientHex: 0xaec2d8,
    dirLightHex: 0x93dcff,
  },
  labirinto_noturno: {
    id: 'labirinto_noturno',
    name: 'Labirinto Noturno',
    tag: 'KILLHOUSE · NÉVOA DENSA',
    desc: 'Labirinto fechado de betão noturno com esquinas cegas, bunkers, névoa tática e torre de vigia. Guias ciano e placas luminosas de base, ponte, túnel e zonas A/B.',
    style: 'Muros de betão, consolas, emboscadas e guias ciano',
    landmark: 'Torre de vigia com anel ciano + lua crescente',
    clima: 'Névoa baixa e motas ciano, setas-guia no chão',
    fogColor: 0x091326,
    fogDensity: 0.0155,
    ambientHex: 0x5a76a1,
    dirLightHex: 0x7dd3fc,
  },
  porto_docas: {
    id: 'porto_docas',
    name: 'Porto das Docas',
    tag: 'DOCAS · AMANHECER',
    desc: 'Docas ao amanhecer: filas de contentores, barris e estantes de carga, água e farol a este, gruas no horizonte. Mesma arena tática, rotas de carga e passagem de serviço.',
    style: 'Contentores de doca, barris, gruas e luz quente do amanhecer',
    landmark: 'Farol às riscas no molhe este, feixe sobre as docas',
    clima: 'Salpicos do mar ao amanhecer, poças no cais',
    fogColor: 0x35304a,
    fogDensity: 0.0048,
    ambientHex: 0xffd9b0,
    dirLightHex: 0xffa257,
  },
  vila_abandonada: {
    id: 'vila_abandonada',
    name: 'Vila Abandonada',
    tag: 'RUÍNAS · CREPÚSCULO',
    desc: 'Vila em ruínas ao crepúsculo: muros partidos, quiosques abandonados, capela com sino, grafitti frio e a oficina queimada. Cobertura baixa e esquinas cegas, sem fechar rotas.',
    style: 'Muros partidos, quiosques em ruínas, grafitti e luz fria',
    landmark: 'Capela em ruínas com sino a nordeste, árvores mortas',
    clima: 'Cinza em suspensão, névoa fria nas ruínas',
    fogColor: 0x14202b,
    fogDensity: 0.0105,
    ambientHex: 0x7d94b8,
    dirLightHex: 0x9db8ff,
  },
};
