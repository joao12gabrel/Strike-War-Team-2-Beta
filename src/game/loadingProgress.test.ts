import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceLoadingElapsed,
  isLoadingComplete,
  loadingProgressFromElapsed,
  MATCH_LOADING_DURATION_MS,
  LOADING_MAX_FRAME_MS,
} from './loadingProgress';

test('loading de partida: 0% no início, 100% só no fim, monotónico a 60fps', () => {
  let elapsed = 0;
  let prev = loadingProgressFromElapsed(elapsed);
  assert.equal(prev, 0);
  for (let frame = 0; frame < 200 && !isLoadingComplete(elapsed); frame++) {
    elapsed = advanceLoadingElapsed(elapsed, 1000 / 60);
    const value = loadingProgressFromElapsed(elapsed);
    assert.ok(value >= prev, `não recua no frame ${frame}: ${prev} -> ${value}`);
    assert.ok(value - prev < 3, `sem salto no frame ${frame}: ${prev} -> ${value}`);
    prev = value;
  }
  assert.ok(isLoadingComplete(elapsed), 'termina (não fica preso)');
  assert.equal(loadingProgressFromElapsed(elapsed), 100);
  // ~1,5 s a 60 fps: nem instantâneo nem arrastado.
  assert.ok(elapsed >= MATCH_LOADING_DURATION_MS);
  assert.ok(elapsed < MATCH_LOADING_DURATION_MS + 100);
});

test('loading de partida: bloqueio da thread principal não faz a barra saltar', () => {
  // Ex.: motor 3D a construir bloqueia 800 ms logo ao entrar na partida.
  let elapsed = advanceLoadingElapsed(0, 800);
  assert.equal(elapsed, LOADING_MAX_FRAME_MS);
  const afterBlock = loadingProgressFromElapsed(elapsed);
  assert.ok(afterBlock < 1, `após bloqueio continua perto do início: ${afterBlock}%`);
  // Bloqueio a meio também avança só um frame limitado.
  elapsed = advanceLoadingElapsed(750, 5000);
  assert.equal(elapsed, 750 + LOADING_MAX_FRAME_MS);
  const mid = loadingProgressFromElapsed(750);
  const after = loadingProgressFromElapsed(elapsed);
  assert.ok(after - mid < 8, `sem salto a meio: ${mid}% -> ${after}%`);
});

test('loading de partida: dt inválido/negativo nunca recua nem parte', () => {
  assert.equal(advanceLoadingElapsed(100, -50), 100);
  assert.equal(advanceLoadingElapsed(100, Number.NaN), 100);
  assert.equal(advanceLoadingElapsed(100, Number.POSITIVE_INFINITY), 100);
  assert.equal(advanceLoadingElapsed(Number.NaN, 16), 16);
  assert.equal(advanceLoadingElapsed(-100, 16), 16);
  assert.equal(isLoadingComplete(Number.NaN), false);
});

test('loading de partida: telemóvel lento (10fps) continua suave e termina', () => {
  let elapsed = 0;
  let prev = 0;
  let frames = 0;
  while (!isLoadingComplete(elapsed) && frames < 200) {
    elapsed = advanceLoadingElapsed(elapsed, 100);
    const value = loadingProgressFromElapsed(elapsed);
    assert.ok(value >= prev, 'monotónico a 10fps');
    assert.ok(value - prev < 8, `sem salto a 10fps: ${prev} -> ${value}`);
    prev = value;
    frames++;
  }
  assert.ok(isLoadingComplete(elapsed), 'termina mesmo a 10fps');
  assert.equal(prev, 100);
});
