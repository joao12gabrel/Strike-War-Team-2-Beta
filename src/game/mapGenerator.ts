import type { BoxCollider } from './types';
import { buildStaticColliders } from './mapData';
import type { MapId } from './mapConfigs';

export type MapStructureKind =
  | 'concrete_wall'
  | 'brick_kiosk'
  | 'sandbag_bunker'
  | 'container'
  | 'steel_shelf'
  | 'workbench'
  | 'barrel_cluster'
  | 'wood_table'
  | 'locker'
  | 'tactical_console'
  | 'steel_pillar';

export interface MapStructureDef {
  id: string;
  kind: MapStructureKind;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  colorHex?: number;
  label: string;
}

export interface ProceduralMapConfig {
  seed: number;
  mapId: MapId;
  structures: MapStructureDef[];
  props: BoxCollider[];
}

function getHouseInteriorFurniture(mapId: MapId): MapStructureDef[] {
  if (mapId === 'complexo_industrial' || mapId === 'porto_docas') {
    return [
      { id: 'furn_ind_se_1', kind: 'workbench', x: 18.2, y: 0, z: 14.3, w: 1.7, h: 0.95, d: 0.9, label: 'Bancada Industrial' },
      { id: 'furn_ind_se_2', kind: 'steel_shelf', x: 25.8, y: 0, z: 20.9, w: 1.1, h: 2.1, d: 2.2, label: 'Estante de Peças' },
      { id: 'furn_ind_se_3', kind: 'barrel_cluster', x: 25.6, y: 0, z: 14.4, w: 1.2, h: 1.05, d: 1.2, label: 'Barris de Óleo' },
      { id: 'furn_ind_ne_1', kind: 'workbench', x: 18.2, y: 0, z: -14.3, w: 1.7, h: 0.95, d: 0.9, label: 'Bancada Industrial' },
      { id: 'furn_ind_ne_2', kind: 'steel_shelf', x: 25.8, y: 0, z: -20.9, w: 1.1, h: 2.1, d: 2.2, label: 'Estante de Peças' },
      { id: 'furn_ind_ne_3', kind: 'barrel_cluster', x: 25.6, y: 0, z: -14.4, w: 1.2, h: 1.05, d: 1.2, label: 'Barris de Óleo' },
      { id: 'furn_ind_sw_1', kind: 'workbench', x: -19.5, y: 0, z: 14.9, w: 1.6, h: 0.95, d: 0.9, label: 'Bancada de Ferramentas' },
      { id: 'furn_ind_sw_2', kind: 'barrel_cluster', x: -14.3, y: 0, z: 14.9, w: 1.1, h: 1.05, d: 1.1, label: 'Tambores Químicos' },
      { id: 'furn_ind_nw_1', kind: 'workbench', x: -19.5, y: 0, z: -14.9, w: 1.6, h: 0.95, d: 0.9, label: 'Bancada de Ferramentas' },
      { id: 'furn_ind_nw_2', kind: 'barrel_cluster', x: -14.3, y: 0, z: -14.9, w: 1.1, h: 1.05, d: 1.1, label: 'Tambores Químicos' },
    ];
  }

  if (mapId === 'labirinto_noturno') {
    return [
      { id: 'furn_lab_se_1', kind: 'tactical_console', x: 18.2, y: 0, z: 14.4, w: 1.8, h: 1.25, d: 0.9, label: 'Consola de Comando' },
      { id: 'furn_lab_se_2', kind: 'locker', x: 25.8, y: 0, z: 21.0, w: 1.0, h: 2.0, d: 2.0, label: 'Armário Tático' },
      { id: 'furn_lab_se_3', kind: 'sandbag_bunker', x: 25.3, y: 0, z: 14.5, w: 1.6, h: 1.05, d: 0.9, label: 'Sacos de Areia' },
      { id: 'furn_lab_ne_1', kind: 'tactical_console', x: 18.2, y: 0, z: -14.4, w: 1.8, h: 1.25, d: 0.9, label: 'Consola de Comando' },
      { id: 'furn_lab_ne_2', kind: 'locker', x: 25.8, y: 0, z: -21.0, w: 1.0, h: 2.0, d: 2.0, label: 'Armário Tático' },
      { id: 'furn_lab_ne_3', kind: 'sandbag_bunker', x: 25.3, y: 0, z: -14.5, w: 1.6, h: 1.05, d: 0.9, label: 'Sacos de Areia' },
      { id: 'furn_lab_sw_1', kind: 'tactical_console', x: -19.5, y: 0, z: 14.9, w: 1.6, h: 1.25, d: 0.9, label: 'Terminal de Radar' },
      { id: 'furn_lab_sw_2', kind: 'locker', x: -14.2, y: 0, z: 14.9, w: 1.0, h: 1.95, d: 1.2, label: 'Cacifo de Armas' },
      { id: 'furn_lab_nw_1', kind: 'tactical_console', x: -19.5, y: 0, z: -14.9, w: 1.6, h: 1.25, d: 0.9, label: 'Terminal de Radar' },
      { id: 'furn_lab_nw_2', kind: 'locker', x: -14.2, y: 0, z: -14.9, w: 1.0, h: 1.95, d: 1.2, label: 'Cacifo de Armas' },
    ];
  }

  return [
    { id: 'furn_urb_se_1', kind: 'wood_table', x: 18.2, y: 0, z: 14.4, w: 1.7, h: 0.85, d: 1.0, label: 'Mesa de Madeira' },
    { id: 'furn_urb_se_2', kind: 'locker', x: 25.8, y: 0, z: 21.0, w: 1.0, h: 2.0, d: 2.0, label: 'Estante Doméstica' },
    { id: 'furn_urb_se_3', kind: 'wood_table', x: 25.4, y: 0, z: 14.5, w: 1.4, h: 0.85, d: 0.95, label: 'Secretária' },
    { id: 'furn_urb_ne_1', kind: 'wood_table', x: 18.2, y: 0, z: -14.4, w: 1.7, h: 0.85, d: 1.0, label: 'Mesa de Madeira' },
    { id: 'furn_urb_ne_2', kind: 'locker', x: 25.8, y: 0, z: -21.0, w: 1.0, h: 2.0, d: 2.0, label: 'Estante Doméstica' },
    { id: 'furn_urb_ne_3', kind: 'wood_table', x: 25.4, y: 0, z: -14.5, w: 1.4, h: 0.85, d: 0.95, label: 'Secretária' },
    { id: 'furn_urb_sw_1', kind: 'wood_table', x: -19.5, y: 0, z: 14.9, w: 1.5, h: 0.85, d: 0.9, label: 'Mesa de Apoio' },
    { id: 'furn_urb_sw_2', kind: 'steel_shelf', x: -14.2, y: 0, z: 14.9, w: 1.1, h: 1.9, d: 1.1, label: 'Prateleira Metálica' },
    { id: 'furn_urb_nw_1', kind: 'wood_table', x: -19.5, y: 0, z: -14.9, w: 1.5, h: 0.85, d: 0.9, label: 'Mesa de Apoio' },
    { id: 'furn_urb_nw_2', kind: 'steel_shelf', x: -14.2, y: 0, z: -14.9, w: 1.1, h: 1.9, d: 1.1, label: 'Prateleira Metálica' },
  ];
}

export function getMapStructures(mapId: MapId): MapStructureDef[] {
  const interiors = getHouseInteriorFurniture(mapId);

  if (mapId === 'complexo_industrial') {
    const industrialZone: MapStructureDef[] = [
      // S-curve cargo barriers closing long central lanes from both spawns (keeps Z>=31 & X=6..10 & bridge ramps clear)
      { id: 'ind_cont_s1', kind: 'container', x: -4.2, y: 0, z: 25.2, w: 2.8, h: 2.8, d: 6.0, colorHex: 0x1e3a8a, label: 'Contentor Azul Sul' },
      { id: 'ind_rack_s1', kind: 'steel_shelf', x: 2.4, y: 0, z: 27.6, w: 3.4, h: 2.4, d: 1.6, label: 'Estante de Carga Sul' },
      { id: 'ind_cont_n1', kind: 'container', x: 4.2, y: 0, z: -25.2, w: 2.8, h: 2.8, d: 6.0, colorHex: 0x991b1b, label: 'Contentor Vermelho Norte' },
      { id: 'ind_rack_n1', kind: 'steel_shelf', x: -2.4, y: 0, z: -27.6, w: 3.4, h: 2.4, d: 1.6, label: 'Estante de Carga Norte' },

      // Tight mid-hangar shipping containers & racks (height under bridge capped <=2.6m, zero car/prop overlap)
      { id: 'ind_cont_m1', kind: 'container', x: 1.8, y: 0, z: -11.5, w: 2.4, h: 2.8, d: 5.0, colorHex: 0x334155, label: 'Contentor Central Norte' },
      { id: 'ind_cont_m2', kind: 'container', x: -10.8, y: 0, z: -11.0, w: 2.4, h: 2.8, d: 5.0, colorHex: 0xb45309, label: 'Contentor Amarelo Norte' },
      { id: 'ind_cont_m3', kind: 'container', x: 1.8, y: 0, z: 11.5, w: 2.4, h: 2.8, d: 5.0, colorHex: 0x0f766e, label: 'Contentor Ciano Sul' },
      { id: 'ind_cont_m4', kind: 'container', x: -10.8, y: 0, z: 11.0, w: 2.4, h: 2.8, d: 5.0, colorHex: 0x1e3a8a, label: 'Contentor Azul Sul-Centro' },
      { id: 'ind_cont_w1', kind: 'container', x: -7.5, y: 0, z: -1.8, w: 4.6, h: 2.6, d: 2.4, colorHex: 0x991b1b, label: 'Contentor Transversal Oeste' },
      { id: 'ind_rack_mid', kind: 'steel_shelf', x: -1.6, y: 0, z: 0.2, w: 2.0, h: 2.5, d: 3.4, label: 'Estante Divisória Central' },

      // Flank cargo alleys & loading docks
      { id: 'ind_cont_f1', kind: 'container', x: 13.5, y: 0, z: 10.5, w: 2.5, h: 2.8, d: 5.0, colorHex: 0x334155, label: 'Contentor Doca Este' },
      { id: 'ind_cont_f2', kind: 'container', x: -13.5, y: 0, z: -10.5, w: 2.5, h: 2.8, d: 5.0, colorHex: 0xb45309, label: 'Contentor Doca Oeste' },
      { id: 'ind_cont_ep1', kind: 'container', x: 35.4, y: 0, z: 11.0, w: 2.6, h: 2.8, d: 5.2, colorHex: 0x0f766e, label: 'Contentor Pátio Este Sul' },
      { id: 'ind_cont_ep2', kind: 'container', x: 35.4, y: 0, z: -11.0, w: 2.6, h: 2.8, d: 5.2, colorHex: 0x1e3a8a, label: 'Contentor Pátio Este Norte' },
      { id: 'ind_cont_wa1', kind: 'container', x: -38.8, y: 0, z: 6.8, w: 2.6, h: 2.8, d: 5.0, colorHex: 0x991b1b, label: 'Contentor Corredor Oeste' },
      { id: 'ind_cont_wa2', kind: 'container', x: -38.8, y: 0, z: -6.8, w: 2.6, h: 2.8, d: 5.0, colorHex: 0x334155, label: 'Contentor Corredor Norte-Oeste' },

      // Solid structural H-beam pillars aligned with roof trusses (with real colliders!)
      { id: 'ind_col_sw1', kind: 'steel_pillar', x: -23.2, y: 0, z: 36, w: 0.8, h: 12.0, d: 0.8, label: 'Pilar Aço Sul-Oeste' },
      { id: 'ind_col_se1', kind: 'steel_pillar', x: 23.2, y: 0, z: 36, w: 0.8, h: 12.0, d: 0.8, label: 'Pilar Aço Sul-Este' },
      { id: 'ind_col_nw1', kind: 'steel_pillar', x: -23.2, y: 0, z: -36, w: 0.8, h: 12.0, d: 0.8, label: 'Pilar Aço Norte-Oeste' },
      { id: 'ind_col_ne1', kind: 'steel_pillar', x: 23.2, y: 0, z: -36, w: 0.8, h: 12.0, d: 0.8, label: 'Pilar Aço Norte-Este' },
      { id: 'ind_col_w1', kind: 'steel_pillar', x: -36.5, y: 0, z: 36, w: 0.8, h: 12.0, d: 0.8, label: 'Pilar Aço Flanco Sul-Oeste' },
      { id: 'ind_col_e1', kind: 'steel_pillar', x: 36.5, y: 0, z: 36, w: 0.8, h: 12.0, d: 0.8, label: 'Pilar Aço Flanco Sul-Este' },
      { id: 'ind_col_w2', kind: 'steel_pillar', x: -36.5, y: 0, z: -36, w: 0.8, h: 12.0, d: 0.8, label: 'Pilar Aço Flanco Norte-Oeste' },
      { id: 'ind_col_e2', kind: 'steel_pillar', x: 36.5, y: 0, z: -36, w: 0.8, h: 12.0, d: 0.8, label: 'Pilar Aço Flanco Norte-Este' },

      // Industrial barrels & workbenches outside loading bays
      { id: 'ind_bar_1', kind: 'barrel_cluster', x: 1.5, y: 0, z: 20.5, w: 1.5, h: 1.1, d: 1.5, label: 'Grupo de Barris Sul' },
      { id: 'ind_bar_2', kind: 'barrel_cluster', x: -1.5, y: 0, z: -20.5, w: 1.5, h: 1.1, d: 1.5, label: 'Grupo de Barris Norte' },
      { id: 'ind_wb_1', kind: 'workbench', x: -20.5, y: 0, z: 29.0, w: 3.2, h: 1.0, d: 1.2, label: 'Bancada Logística Sul' },
      { id: 'ind_wb_2', kind: 'workbench', x: 20.5, y: 0, z: -29.0, w: 3.2, h: 1.0, d: 1.2, label: 'Bancada Logística Norte' },
    ];
    return [...industrialZone, ...interiors];
  }

  if (mapId === 'labirinto_noturno') {
    const labyrinthZone: MapStructureDef[] = [
      // Dense concrete killhouse maze walls keeping bridge deck & ramps (Z = -4.2..4.2) 100% clear!
      { id: 'lab_wall_s1', kind: 'concrete_wall', x: -4.2, y: 0, z: 27.5, w: 6.2, h: 3.2, d: 0.7, label: 'Muro Killhouse Sul-Oeste' },
      { id: 'lab_wall_s2', kind: 'concrete_wall', x: 4.5, y: 0, z: 23.8, w: 5.4, h: 3.2, d: 0.7, label: 'Muro Killhouse Sul-Este' },
      { id: 'lab_wall_n1', kind: 'concrete_wall', x: 4.2, y: 0, z: -27.5, w: 6.2, h: 3.2, d: 0.7, label: 'Muro Killhouse Norte-Este' },
      { id: 'lab_wall_n2', kind: 'concrete_wall', x: -4.5, y: 0, z: -23.8, w: 5.4, h: 3.2, d: 0.7, label: 'Muro Killhouse Norte-Oeste' },

      { id: 'lab_wall_m1', kind: 'concrete_wall', x: 0.0, y: 0, z: -15.5, w: 8.6, h: 3.2, d: 0.7, label: 'Parede Labirinto Norte' },
      { id: 'lab_wall_m2', kind: 'concrete_wall', x: 0.0, y: 0, z: 15.5, w: 8.6, h: 3.2, d: 0.7, label: 'Parede Labirinto Sul' },
      { id: 'lab_wall_m3', kind: 'concrete_wall', x: -8.6, y: 0, z: -8.6, w: 0.7, h: 3.2, d: 7.4, label: 'Corredor Cego Norte-Oeste' },
      { id: 'lab_wall_m4', kind: 'concrete_wall', x: 2.6, y: 0, z: -8.6, w: 0.7, h: 3.2, d: 7.2, label: 'Corredor Cego Norte-Este' },
      { id: 'lab_wall_m5', kind: 'concrete_wall', x: -8.6, y: 0, z: 8.6, w: 0.7, h: 3.2, d: 7.4, label: 'Corredor Cego Sul-Oeste' },
      { id: 'lab_wall_m6', kind: 'concrete_wall', x: 2.6, y: 0, z: 8.6, w: 0.7, h: 3.2, d: 7.2, label: 'Corredor Cego Sul-Este' },

      // Split East/West dividers cleanly around bridge ramps (Z = -4.5..4.5 open!)
      { id: 'lab_wall_w_n', kind: 'concrete_wall', x: -11.6, y: 0, z: -8.4, w: 0.7, h: 3.2, d: 6.4, label: 'Divisória Oeste Norte' },
      { id: 'lab_wall_w_s', kind: 'concrete_wall', x: -11.6, y: 0, z: 8.4, w: 0.7, h: 3.2, d: 6.4, label: 'Divisória Oeste Sul' },
      { id: 'lab_wall_e_n', kind: 'concrete_wall', x: 13.8, y: 0, z: -8.4, w: 0.7, h: 3.2, d: 6.4, label: 'Divisória Este Norte' },
      { id: 'lab_wall_e_s', kind: 'concrete_wall', x: 13.8, y: 0, z: 8.4, w: 0.7, h: 3.2, d: 6.4, label: 'Divisória Este Sul' },

      // Under-bridge barrier kept at h=2.6m (strictly below bridge_deckBottomY 2.95m!)
      { id: 'lab_wall_mid', kind: 'concrete_wall', x: -1.6, y: 0, z: 0.0, w: 3.4, h: 2.6, d: 0.7, label: 'Barreira Central Betão' },

      // Flank bunker maze walls
      { id: 'lab_wall_e1', kind: 'concrete_wall', x: 33.6, y: 0, z: 8.5, w: 6.2, h: 3.2, d: 0.7, label: 'Bunker Este Sul' },
      { id: 'lab_wall_e2', kind: 'concrete_wall', x: 33.6, y: 0, z: -8.5, w: 6.2, h: 3.2, d: 0.7, label: 'Bunker Este Norte' },
      { id: 'lab_wall_e3', kind: 'concrete_wall', x: 41.8, y: 0, z: 0.0, w: 0.7, h: 3.2, d: 9.0, label: 'Corredor Bunker Este' },
      { id: 'lab_wall_w1', kind: 'concrete_wall', x: -38.8, y: 0, z: 9.0, w: 5.2, h: 3.2, d: 0.7, label: 'Muro Beco Oeste Sul' },
      { id: 'lab_wall_w2', kind: 'concrete_wall', x: -38.8, y: 0, z: -9.0, w: 5.2, h: 3.2, d: 0.7, label: 'Muro Beco Oeste Norte' },
      { id: 'lab_wall_sw', kind: 'concrete_wall', x: -21.0, y: 0, z: 29.0, w: 5.4, h: 3.2, d: 0.7, label: 'Chicane Sul-Oeste' },
      { id: 'lab_wall_ne', kind: 'concrete_wall', x: 21.0, y: 0, z: -29.0, w: 5.4, h: 3.2, d: 0.7, label: 'Chicane Norte-Este' },

      // Sandbag ambush nests inside maze corners
      { id: 'lab_sb_1', kind: 'sandbag_bunker', x: 1.5, y: 0, z: 20.5, w: 2.6, h: 1.15, d: 1.0, label: 'Ninho de Sacos Sul' },
      { id: 'lab_sb_2', kind: 'sandbag_bunker', x: -1.5, y: 0, z: -20.5, w: 2.6, h: 1.15, d: 1.0, label: 'Ninho de Sacos Norte' },
    ];
    return [...labyrinthZone, ...interiors];
  }

  if (mapId === 'porto_docas') {
    // Dockyard at dawn: container rows + cargo racks. Same arena skeleton,
    // spawns and routes as the other maps; every structure keeps the spawn
    // lane (x=0, z>=34), underpass pit (x=6..10), bridge ramps (z=+-3.4),
    // tunnel interior, secret passage (x=-37..-33.8) and ruin corners clear.
    const dockZone: MapStructureDef[] = [
      { id: 'dock_cont_s1', kind: 'container', x: -4.5, y: 0, z: 26.0, w: 2.8, h: 2.8, d: 6.0, colorHex: 0x0f766e, label: 'Contentor Doca Sul' },
      { id: 'dock_rack_s1', kind: 'steel_shelf', x: 2.8, y: 0, z: 29.5, w: 3.4, h: 2.4, d: 1.6, label: 'Estante de Carga Sul' },
      { id: 'dock_cont_n1', kind: 'container', x: 4.5, y: 0, z: -26.0, w: 2.8, h: 2.8, d: 6.0, colorHex: 0xb45309, label: 'Contentor Doca Norte' },
      { id: 'dock_rack_n1', kind: 'steel_shelf', x: -2.8, y: 0, z: -29.5, w: 3.4, h: 2.4, d: 1.6, label: 'Estante de Carga Norte' },
      { id: 'dock_cont_m1', kind: 'container', x: -8.6, y: 0, z: 12.5, w: 2.6, h: 2.8, d: 5.0, colorHex: 0x1e3a8a, label: 'Contentor Cais Sul-Oeste' },
      { id: 'dock_cont_m2', kind: 'container', x: -8.6, y: 0, z: -12.5, w: 2.6, h: 2.8, d: 5.0, colorHex: 0x991b1b, label: 'Contentor Cais Norte-Oeste' },
      { id: 'dock_rack_m1', kind: 'steel_shelf', x: 1.5, y: 0, z: 12.5, w: 3.0, h: 2.4, d: 1.6, label: 'Estante Cais Sul' },
      { id: 'dock_rack_m2', kind: 'steel_shelf', x: 1.5, y: 0, z: -12.5, w: 3.0, h: 2.4, d: 1.6, label: 'Estante Cais Norte' },
      { id: 'dock_cont_e1', kind: 'container', x: 34.0, y: 0, z: 18.0, w: 2.6, h: 2.8, d: 6.0, colorHex: 0x0f766e, label: 'Contentor Pátio Sul' },
      { id: 'dock_cont_e2', kind: 'container', x: 34.0, y: 0, z: -18.0, w: 2.6, h: 2.8, d: 6.0, colorHex: 0x334155, label: 'Contentor Pátio Norte' },
      { id: 'dock_cont_e3', kind: 'container', x: 41.8, y: 0, z: 3.0, w: 2.6, h: 2.8, d: 6.0, colorHex: 0xb45309, label: 'Contentor Beira-Cais Sul' },
      { id: 'dock_cont_e4', kind: 'container', x: 41.8, y: 0, z: -3.0, w: 2.6, h: 2.8, d: 6.0, colorHex: 0x1e3a8a, label: 'Contentor Beira-Cais Norte' },
      { id: 'dock_bar_w1', kind: 'barrel_cluster', x: -39.0, y: 0, z: 9.5, w: 1.5, h: 1.1, d: 1.5, label: 'Barris Beco Sul' },
      { id: 'dock_bar_w2', kind: 'barrel_cluster', x: -39.0, y: 0, z: -9.5, w: 1.5, h: 1.1, d: 1.5, label: 'Barris Beco Norte' },
      { id: 'dock_edge_sw', kind: 'concrete_wall', x: -12.0, y: 0, z: 20.0, w: 0.7, h: 1.2, d: 6.0, label: 'Murete do Cais Sul-Oeste' },
      { id: 'dock_edge_ne', kind: 'concrete_wall', x: 12.0, y: 0, z: -20.0, w: 0.7, h: 1.2, d: 6.0, label: 'Murete do Cais Norte-Este' },
      { id: 'dock_edge_nw', kind: 'concrete_wall', x: -12.0, y: 0, z: -20.0, w: 0.7, h: 1.2, d: 6.0, label: 'Murete do Cais Norte-Oeste' },
      { id: 'dock_edge_se', kind: 'concrete_wall', x: 12.0, y: 0, z: 20.0, w: 0.7, h: 1.2, d: 6.0, label: 'Murete do Cais Sul-Este' },
      { id: 'dock_wb_s', kind: 'workbench', x: -20.0, y: 0, z: 32.0, w: 3.2, h: 1.0, d: 1.2, label: 'Bancada Logística Sul' },
      { id: 'dock_wb_n', kind: 'workbench', x: 20.0, y: 0, z: -32.0, w: 3.2, h: 1.0, d: 1.2, label: 'Bancada Logística Norte' },
    ];
    return [...dockZone, ...interiors];
  }

  if (mapId === 'vila_abandonada') {
    // Abandoned village at dusk: broken low walls, ruined kiosks, sandbags.
    // Lower than the night labyrinth and offset, so sightlines stay open and
    // no route (avenue, tunnel, underpass, secret passage, ruins) is sealed.
    const ruinZone: MapStructureDef[] = [
      { id: 'vila_wall_s1', kind: 'concrete_wall', x: -3.0, y: 0, z: 24.0, w: 6.0, h: 2.2, d: 0.7, label: 'Muro Partido Sul' },
      { id: 'vila_wall_n1', kind: 'concrete_wall', x: 3.0, y: 0, z: -24.0, w: 6.0, h: 2.2, d: 0.7, label: 'Muro Partido Norte' },
      { id: 'vila_wall_s2', kind: 'concrete_wall', x: 3.2, y: 0, z: 18.0, w: 4.6, h: 1.6, d: 0.7, label: 'Murete em Ruínas Sul' },
      { id: 'vila_wall_n2', kind: 'concrete_wall', x: -3.2, y: 0, z: -18.0, w: 4.6, h: 1.6, d: 0.7, label: 'Murete em Ruínas Norte' },
      { id: 'vila_wall_m1', kind: 'concrete_wall', x: -8.5, y: 0, z: 8.0, w: 0.7, h: 2.4, d: 6.0, label: 'Parede Caída Sul-Oeste' },
      { id: 'vila_wall_m2', kind: 'concrete_wall', x: -8.5, y: 0, z: -8.0, w: 0.7, h: 2.4, d: 6.0, label: 'Parede Caída Norte-Oeste' },
      { id: 'vila_kiosk_es', kind: 'brick_kiosk', x: 33.0, y: 0, z: 15.0, w: 3.4, h: 2.6, d: 2.4, label: 'Quiosque Abandonado Sul' },
      { id: 'vila_kiosk_en', kind: 'brick_kiosk', x: 33.0, y: 0, z: -15.0, w: 3.4, h: 2.6, d: 2.4, label: 'Quiosque Abandonado Norte' },
      { id: 'vila_sb_w1', kind: 'sandbag_bunker', x: -39.0, y: 0, z: 8.0, w: 3.4, h: 1.3, d: 1.1, label: 'Barricada Beco Sul' },
      { id: 'vila_sb_w2', kind: 'sandbag_bunker', x: -39.0, y: 0, z: -8.0, w: 3.4, h: 1.3, d: 1.1, label: 'Barricada Beco Norte' },
      { id: 'vila_wall_e1', kind: 'concrete_wall', x: 38.0, y: 0, z: 20.0, w: 5.0, h: 1.8, d: 0.7, label: 'Muro da Praça Sul' },
      { id: 'vila_wall_e2', kind: 'concrete_wall', x: 38.0, y: 0, z: -20.0, w: 5.0, h: 1.8, d: 0.7, label: 'Muro da Praça Norte' },
      { id: 'vila_chk_sw', kind: 'concrete_wall', x: -10.0, y: 0, z: 30.0, w: 4.2, h: 2.0, d: 0.7, label: 'Posto Abandonado Sul-Oeste' },
      { id: 'vila_chk_ne', kind: 'concrete_wall', x: 14.0, y: 0, z: -30.0, w: 4.2, h: 2.0, d: 0.7, label: 'Posto Abandonado Norte-Este' },
      { id: 'vila_chk_se', kind: 'concrete_wall', x: 14.0, y: 0, z: 30.0, w: 3.8, h: 1.7, d: 0.7, label: 'Murete Sul-Este' },
      { id: 'vila_chk_nw', kind: 'concrete_wall', x: -10.0, y: 0, z: -30.0, w: 3.8, h: 1.7, d: 0.7, label: 'Murete Norte-Oeste' },
      { id: 'vila_bar_s', kind: 'barrel_cluster', x: -2.0, y: 0, z: 20.5, w: 1.5, h: 1.1, d: 1.5, label: 'Barris Enferrujados Sul' },
      { id: 'vila_bar_n', kind: 'barrel_cluster', x: 2.0, y: 0, z: -20.5, w: 1.5, h: 1.1, d: 1.5, label: 'Barris Enferrujados Norte' },
      { id: 'vila_sb_m1', kind: 'sandbag_bunker', x: 1.8, y: 0, z: 11.5, w: 3.6, h: 1.25, d: 1.1, label: 'Trincheira Sul-Centro' },
      { id: 'vila_sb_m2', kind: 'sandbag_bunker', x: 1.6, y: 0, z: -11.5, w: 3.6, h: 1.25, d: 1.1, label: 'Trincheira Norte-Centro' },
    ];
    return [...ruinZone, ...interiors];
  }

  // Bairro Urbano — Remodeled Closed CS:GO Mid-Lane Kiosks, Sandbags & Checkpoints
  const urbanZone: MapStructureDef[] = [
    { id: 'urb_kiosk_s', kind: 'brick_kiosk', x: -3.2, y: 0, z: 23.0, w: 4.4, h: 2.7, d: 2.6, label: 'Quiosque Sul da Avenida' },
    { id: 'urb_kiosk_n', kind: 'brick_kiosk', x: -2.8, y: 0, z: -23.0, w: 4.4, h: 2.7, d: 2.6, label: 'Quiosque Norte da Avenida' },
    { id: 'urb_sb_s1', kind: 'sandbag_bunker', x: 1.8, y: 0, z: 11.5, w: 3.6, h: 1.25, d: 1.1, label: 'Trincheira Sul-Centro' },
    { id: 'urb_sb_n1', kind: 'sandbag_bunker', x: 1.6, y: 0, z: -11.5, w: 3.6, h: 1.25, d: 1.1, label: 'Trincheira Norte-Centro' },
    { id: 'urb_wall_m1', kind: 'concrete_wall', x: -7.5, y: 0, z: 5.5, w: 2.8, h: 2.3, d: 1.2, label: 'Murete Central Sul' },
    { id: 'urb_wall_m2', kind: 'concrete_wall', x: -7.8, y: 0, z: -5.5, w: 2.8, h: 2.3, d: 1.2, label: 'Murete Central Norte' },
    { id: 'urb_chk_sw', kind: 'concrete_wall', x: -9.5, y: 0, z: 28.5, w: 4.2, h: 2.4, d: 0.7, label: 'Posto Controlo Sul-Oeste' },
    { id: 'urb_chk_se', kind: 'concrete_wall', x: 13.5, y: 0, z: 29.0, w: 3.8, h: 2.3, d: 0.7, label: 'Posto Controlo Sul-Este' },
    { id: 'urb_chk_nw', kind: 'concrete_wall', x: -9.5, y: 0, z: -28.5, w: 4.2, h: 2.4, d: 0.7, label: 'Posto Controlo Norte-Oeste' },
    { id: 'urb_chk_ne', kind: 'concrete_wall', x: 13.5, y: 0, z: -29.0, w: 3.8, h: 2.3, d: 0.7, label: 'Posto Controlo Norte-Este' },
    { id: 'urb_kiosk_es', kind: 'brick_kiosk', x: 34.0, y: 0, z: 12.0, w: 3.4, h: 2.6, d: 2.4, label: 'Banca Comercial Sul' },
    { id: 'urb_kiosk_en', kind: 'brick_kiosk', x: 34.0, y: 0, z: -12.0, w: 3.4, h: 2.6, d: 2.4, label: 'Banca Comercial Norte' },
    { id: 'urb_sb_w1', kind: 'sandbag_bunker', x: -38.5, y: 0, z: 7.5, w: 3.4, h: 1.3, d: 1.1, label: 'Barricada Beco Oeste Sul' },
    { id: 'urb_sb_w2', kind: 'sandbag_bunker', x: -38.5, y: 0, z: -7.5, w: 3.4, h: 1.3, d: 1.1, label: 'Barricada Beco Oeste Norte' },
  ];

  return [...urbanZone, ...interiors];
}

export function generateTacticalMapLayout(seed = Date.now(), mapId: MapId = 'bairro_urbano'): ProceduralMapConfig {
  const baseColliders = buildStaticColliders();
  const structures = getMapStructures(mapId);

  for (const s of structures) {
    baseColliders.push({
      id: s.id,
      minX: s.x - s.w / 2,
      maxX: s.x + s.w / 2,
      minY: s.y,
      maxY: s.y + s.h,
      minZ: s.z - s.d / 2,
      maxZ: s.z + s.d / 2,
      blocksBullets: true,
      blocksMovement: true,
      isCover: true,
      label: s.label,
    });
  }

  return {
    seed,
    mapId,
    structures,
    props: baseColliders,
  };
}
