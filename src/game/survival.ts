import type { WeaponId } from './types';

/**
 * Modo Sobrevivência (offline, contra bots): regras puras das ondas.
 *
 * O jogador luta a solo, no lado que escolheu no menu (azul/vermelho),
 * contra ondas progressivas de bots da equipa oposta, reutilizando o
 * motor, a IA, os mapas e a economia existentes. Sem servidor: nunca
 * entra numa sala online (o GameEngine força 'equipas' se houver online).
 *
 * Economia calibrada para não partir a loja: um abate normal vale
 * 45 PTS (70 headshot) no 4v4; na Sobrevivência há muitos mais abates
 * por sessão, por isso cada um vale menos (30/45/40) e os bónus de
 * onda/fim são modestos e com teto. PTS e XP sobem juntos, como no
 * resto do jogo (matchPointsEarned alimenta os dois).
 */

/** Pool de bots inimigos reutilizados entre ondas (rigs criados 1 vez). */
export const SURVIVAL_POOL_SIZE = 8;

/** Pausa entre ondas (s): tempo para curar/recarregar e respirar. */
export const SURVIVAL_INTERMISSION_SEC = 6;
/** Pausa inicial antes da onda 1 (s), depois do loading do mapa. */
export const SURVIVAL_FIRST_WAVE_DELAY_SEC = 2.2;

export interface SurvivalWaveConfig {
  wave: number;
  /** Inimigos totais da onda (vivos + em fila de entrada). */
  totalEnemies: number;
  /** Máximo de inimigos vivos ao mesmo tempo (protege o telemóvel). */
  maxSimultaneous: number;
  enemyHp: number;
  enemyArmor: number;
  /** Intervalo entre entradas de reforços quando há vaga (s). */
  spawnIntervalSec: number;
  /** Bónus PTS/XP por limpar a onda. */
  waveClearBonus: number;
}

export function survivalWaveConfig(wave: number): SurvivalWaveConfig {
  const w = Math.max(1, Math.floor(wave) || 1);
  return {
    wave: w,
    // 4, 6, 8, 10, ... com teto: a dificuldade tardia vem de HP/
    // colete/armas/simultâneos, não de uma fila infinita.
    totalEnemies: Math.min(30, 4 + (w - 1) * 2),
    maxSimultaneous: Math.min(SURVIVAL_POOL_SIZE, 3 + Math.ceil(w / 2)),
    enemyHp: 100 + Math.min(70, (w - 1) * 8),
    enemyArmor: 40 + Math.min(50, (w - 1) * 6),
    spawnIntervalSec: Math.max(1.2, 3.2 - (w - 1) * 0.25),
    waveClearBonus: Math.min(100, 25 + w * 10),
  };
}

/**
 * Arma de cada inimigo que entra, determinística por onda/ordem de
 * entrada: cedo só VK-7/MPX-9; SCAR-H da onda 3, M870 da 4 e AWP-X
 * (rara, 1 em cada 5 entradas) da 5. Nunca bazuca para bots.
 */
export function survivalWeaponForSpawn(wave: number, spawnIndex: number): WeaponId {
  const w = Math.max(1, Math.floor(wave) || 1);
  const i = Math.max(0, Math.floor(spawnIndex) || 0);
  if (w >= 5 && i % 5 === 4) return 'awpx';
  if (w >= 4 && i % 4 === 3) return 'm870';
  if (w >= 3 && i % 3 === 2) return 'scarh';
  return i % 2 === 1 ? 'mpx9' : 'vk7';
}

/** PTS/XP por abate na Sobrevivência (menos que no 4v4, ver topo). */
export function survivalKillPoints(headshot: boolean, grenade: boolean): number {
  if (headshot) return 45;
  if (grenade) return 40;
  return 30;
}

/** Bónus final de resistência PTS/XP, com teto (só com ondas limpas). */
export function survivalEnduranceBonus(wavesCleared: number): number {
  return Math.min(150, Math.max(0, Math.floor(wavesCleared) || 0) * 20);
}

/** Onda limpa = ninguém vivo nem em fila (e já houve onda). */
export function isSurvivalWaveCleared(wave: number, enemiesAlive: number, enemiesQueued: number): boolean {
  return wave >= 1 && enemiesAlive <= 0 && enemiesQueued <= 0;
}
