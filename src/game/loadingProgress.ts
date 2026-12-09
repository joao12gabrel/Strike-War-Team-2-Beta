import { loadingProgressAt } from './pickups';

/**
 * Progresso do loading de entrada na partida (JOGAR/SOBREVIVER) sem saltos em Android.
 *
 * O problema de medir só o relógio de parede (`now - start`): se a thread
 * principal bloquear a construir o motor 3D/texturas (comum ao preparar a partida),
 * o rAF pára e, quando volta, o valor salta de repente (ex.: 0% -> 60%).
 * Aqui o tempo do loading é *virtual*: cada frame avança no máximo
 * MAX_FRAME_MS, por isso um bloqueio apenas alonga ligeiramente o loading
 * em vez de o fazer saltar. A 60 fps (dt ~16,7 ms) e até 20 fps o ritmo é
 * o real; abaixo disso o preenchimento continua suave e monotónico.
 */
export const LOADING_MAX_FRAME_MS = 50;

/** Duração nominal do preenchimento 0% -> 100% do loading de partida. */
export const MATCH_LOADING_DURATION_MS = 1500;

/** Tempo a mostrar os 100% antes de entrar na partida. */
export const MATCH_LOADING_HOLD_MS = 220;

/**
 * Avança o relógio virtual do loading um frame. dt inválido/negativo não
 * anda para trás; dt enorme (bloqueio, aba escondida) é limitado.
 */
export function advanceLoadingElapsed(elapsedMs: number, frameDeltaMs: number): number {
  const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  const dt = Number.isFinite(frameDeltaMs) ? frameDeltaMs : 0;
  return elapsed + Math.min(LOADING_MAX_FRAME_MS, Math.max(0, dt));
}

/** Progresso 0-100 (ease-in-out) a partir do relógio virtual. */
export function loadingProgressFromElapsed(
  elapsedMs: number,
  durationMs: number = MATCH_LOADING_DURATION_MS,
): number {
  return loadingProgressAt(elapsedMs, durationMs);
}

/** true quando o relógio virtual já completou a duração. */
export function isLoadingComplete(
  elapsedMs: number,
  durationMs: number = MATCH_LOADING_DURATION_MS,
): boolean {
  return Number.isFinite(elapsedMs) && elapsedMs >= durationMs;
}
