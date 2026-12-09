import type { Vec3, WeaponId } from './types';

export type FootstepSurface = 'asphalt' | 'metal' | 'concrete' | 'indoor' | 'tunnel' | 'rooftop';

/**
 * Rich Procedural Web Audio API spatial sound engine — 100% síntese própria,
 * 0 KB de ficheiros de áudio (ver docs/CREDITOS-ASSETS.md).
 * Features master DynamicsCompressor, directional stereo pan, air-absorption lowpass,
 * canyon slapback echo, indoor/tunnel reflection mode, layered weapon transients
 * (estalo + corpo + cauda), mechanical bolt/pump cycles, dynamic surface footsteps,
 * smoke hiss, medkit chime, killstreak ping, and GTA wasted thud.
 *
 * Música de menu/loja: composição procedural original em Ré menor, sequenciada
 * por lookahead scheduler (timer de 25 ms a agendar ~0,12 s à frente no relógio
 * do AudioContext, sem o jitter de um setInterval por passo). Bus de música
 * próprio com fade de entrada/saída, reverb de convolução gerado por código e
 * delay pontuado para o arpejo/motivo. Só arranca depois de interação do
 * utilizador (autoplay) e o mute global continua a silenciar tudo.
 */
export function calculateSpatialAudio(
  listenerPos: Vec3,
  listenerYaw: number,
  sourcePos: Vec3,
  maxDist = 100,
  occluded = false,
): { gain: number; pan: number; cutoffHz: number; echoSend: number; dist: number } {
  const dx = sourcePos.x - listenerPos.x;
  const dy = sourcePos.y - listenerPos.y;
  const dz = sourcePos.z - listenerPos.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.8) {
    return { gain: 1.0, pan: 0, cutoffHz: 17500, echoSend: 0.08, dist };
  }
  const norm = Math.min(1, dist / maxDist);
  let gain = Math.max(0.015, Math.pow(1 - norm, 1.8));
  const rightX = Math.cos(listenerYaw);
  const rightZ = -Math.sin(listenerYaw);
  const dirX = dx / dist;
  const dirZ = dz / dist;
  const pan = Math.max(-0.96, Math.min(0.96, dirX * rightX + dirZ * rightZ));
  let cutoffHz = 17000 * Math.pow(1 - norm, 2.3) + 650;
  let echoSend = Math.min(0.55, 0.08 + norm * 0.44);

  // Obstacle / Wall Occlusion:
  // If a solid wall, tunnel pier, or building blocks direct sound line of sight,
  // sound energy is absorbed by concrete/brick and high frequencies are heavily muffled
  if (occluded) {
    gain *= 0.45;
    cutoffHz = Math.min(cutoffHz, 880);
    echoSend = Math.min(0.68, echoSend * 1.55);
  }

  return { gain, pan, cutoffHz, echoSend, dist };
}

export class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private echoDelay: DelayNode | null = null;
  private echoFeedback: GainNode | null = null;
  private echoFilter: BiquadFilterNode | null = null;
  private roomDelay: DelayNode | null = null;
  private roomGain: GainNode | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientTimer: number | null = null;
  private menuMusicMode: 'none' | 'menu' | 'shop' = 'none';
  private menuMusicTimer: number | null = null;
  private menuMusicStep = 0;
  private menuMusicNextStepTime = 0;
  // Bus de música: ganho (fades) -> compressor; sends de reverb/delay próprios.
  private musicGain: GainNode | null = null;
  private musicReverb: ConvolverNode | null = null;
  private musicDelay: DelayNode | null = null;
  private footstepSide = 1; // alterna pé esquerdo/direito nos passos locais
  private muted = false;
  private activeGunVoices = 0;

  private listenerPos: Vec3 = { x: 0, y: 1.6, z: 0 };
  private listenerYaw = 0;
  private inEnclosedSpace = false;

  ensureStarted(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.002;
      this.compressor.release.value = 0.18;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.8;

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Shared white/pink-ish noise buffer (2.0s)
      const sampleRate = this.ctx.sampleRate;
      const len = Math.floor(sampleRate * 2.0);
      const buf = this.ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      let pink = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        pink = pink * 0.92 + white * 0.08; // componente rosa: corpo sem aspereza
        data[i] = Math.max(-1, Math.min(1, white * 0.72 + pink * 2.4));
      }
      this.noiseBuffer = buf;

      // Outdoor urban canyon slapback echo bus
      this.echoDelay = this.ctx.createDelay(1.0);
      this.echoDelay.delayTime.value = 0.22;
      this.echoFeedback = this.ctx.createGain();
      this.echoFeedback.gain.value = 0.3;
      this.echoFilter = this.ctx.createBiquadFilter();
      this.echoFilter.type = 'lowpass';
      this.echoFilter.frequency.value = 1250;

      this.echoDelay.connect(this.echoFilter);
      this.echoFilter.connect(this.echoFeedback);
      this.echoFeedback.connect(this.echoDelay);
      this.echoFilter.connect(this.compressor);

      // Indoor / tunnel early-reflection bus
      this.roomDelay = this.ctx.createDelay(0.4);
      this.roomDelay.delayTime.value = 0.048;
      this.roomGain = this.ctx.createGain();
      this.roomGain.gain.value = 0.26;
      const roomFilter = this.ctx.createBiquadFilter();
      roomFilter.type = 'bandpass';
      roomFilter.frequency.value = 900;
      roomFilter.Q.value = 0.6;
      this.roomDelay.connect(roomFilter);
      roomFilter.connect(this.roomGain);
      this.roomGain.connect(this.compressor);
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.8, this.ctx.currentTime, 0.03);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setAmbientActive(active: boolean): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer) return;
    if (active && !this.ambientSource) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 230;
      filter.Q.value = 0.65;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.026;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.compressor);
      src.start();
      this.ambientSource = src;
      this.ambientGain = gain;
      // Vento a respirar (LFO lento no filtro)
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 0.07;
      lfoGain.gain.value = 85;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
      // Pássaros distantes ocasionais (só exterior)
      const chirp = () => {
        this.ambientTimer = window.setTimeout(chirp, 6000 + Math.random() * 9000);
        if (this.muted || this.inEnclosedSpace || !this.ctx || this.ctx.state !== 'running') return;
        const base = 2400 + Math.random() * 900;
        const n = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) {
          this.scheduleClick(i * 0.14, base, base * (1.15 + Math.random() * 0.2), 0.09, 0.012, 'sine');
        }
      };
      this.ambientTimer = window.setTimeout(chirp, 3500);
    } else if (!active && this.ambientGain) {
      this.ambientGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    } else if (active && this.ambientGain) {
      this.ambientGain.gain.setTargetAtTime(0.026, this.ctx.currentTime, 0.12);
    }
  }

  /**
   * Música de menu/loja — composição procedural original (Ré menor).
   * Menu: 88 BPM, 8 compassos Dm–Dm–Bb–Gm–Dm–Dm–Bb–A (i–i–VI–iv–i–i–VI–V),
   * baixo pulsante, pad detunado, percussão suave, arpejo com delay pontuado
   * e motivo esparso; a intensidade cresce ao longo do loop.
   * Loja: 76 BPM, 4 compassos Dm–Bb–F–Gm, sem caixa, baixo longo e arpejo
   * rarefeito — a mesma família harmónica, mais calma para comprar.
   * Scheduler lookahead: timer de 25 ms agenda passos de semicolcheia até
   * 0,12 s à frente no relógio do AudioContext (sem jitter de setInterval).
   * Transições com fade no bus de música; só arranca após interação.
   */
  setMenuMusicMode(mode: 'none' | 'menu' | 'shop'): void {
    if (this.menuMusicMode === mode) {
      // Re-chamada típica do primeiro pointerdown/keydown: desbloqueia o
      // AudioContext (autoplay) e garante o scheduler a correr.
      if (mode !== 'none') {
        this.ensureStarted();
        this.startMusicScheduler();
      }
      return;
    }
    const previous = this.menuMusicMode;
    this.menuMusicMode = mode;

    if (mode === 'none') {
      if (this.menuMusicTimer !== null) {
        window.clearInterval(this.menuMusicTimer);
        this.menuMusicTimer = null;
      }
      this.fadeMusicTo(0, 0.16); // caudas já agendadas morrem no fade
      return;
    }

    // Não criar AudioContext antes de qualquer interação (política de
    // autoplay): fica registado o modo e a re-chamada no gesto arranca.
    if (!this.ctx && typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.hasBeenActive) {
      return;
    }
    this.ensureStarted();
    if (!this.ctx || !this.compressor) return;
    this.ensureMusicChain();

    const now = this.ctx.currentTime;
    const target = mode === 'menu' ? 0.6 : 0.5;
    if (this.musicDelay) {
      const dottedEighth = (60 / (mode === 'menu' ? 88 : 76) / 4) * 3;
      this.musicDelay.delayTime.setTargetAtTime(dottedEighth, now, 0.1);
    }
    this.menuMusicStep = 0;
    this.menuMusicNextStepTime = Math.max(this.menuMusicNextStepTime, now + 0.08);
    if (previous === 'none') {
      this.menuMusicNextStepTime = now + 0.08;
      this.fadeMusicTo(target, 0.4); // entrada suave (~1,2 s até ao nível)
    } else if (this.musicGain) {
      // menu <-> loja: mergulho curto e subida já no novo andamento/arranjo
      const g = this.musicGain.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value), now);
      g.setTargetAtTime(0.0001, now, 0.1);
      g.setTargetAtTime(target, now + 0.32, 0.28);
    }
    this.startMusicScheduler();
  }

  private startMusicScheduler(): void {
    if (this.menuMusicTimer !== null || this.menuMusicMode === 'none') return;
    if (!this.ctx || !this.compressor) return;
    this.ensureMusicChain();
    if (this.menuMusicNextStepTime < this.ctx.currentTime) {
      this.menuMusicNextStepTime = this.ctx.currentTime + 0.08;
      this.fadeMusicTo(this.menuMusicMode === 'menu' ? 0.6 : 0.5, 0.4);
    }
    const tick = () => {
      if (!this.ctx || this.menuMusicMode === 'none') return;
      if (this.ctx.state !== 'running') return; // suspenso: espera pelo gesto
      const now = this.ctx.currentTime;
      if (this.menuMusicNextStepTime < now - 0.05) {
        this.menuMusicNextStepTime = now + 0.06; // retoma sem rajada de passos
      }
      const bpm = this.menuMusicMode === 'menu' ? 88 : 76;
      const stepDur = 60 / bpm / 4;
      while (this.menuMusicNextStepTime < now + 0.12) {
        this.scheduleMusicStep(this.menuMusicStep, this.menuMusicNextStepTime, this.menuMusicMode);
        this.menuMusicStep++;
        this.menuMusicNextStepTime += stepDur;
      }
    };
    tick();
    this.menuMusicTimer = window.setInterval(tick, 25);
  }

  private fadeMusicTo(target: number, tau: number): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const g = this.musicGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.0001, g.value), now);
    g.setTargetAtTime(Math.max(0.0001, target), now, tau);
  }

  /** Bus de música + reverb de convolução gerado + delay pontuado (1x). */
  private ensureMusicChain(): void {
    if (!this.ctx || !this.compressor || this.musicGain) return;
    const ctx = this.ctx;
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0.0001;
    this.musicGain.connect(this.compressor);

    // Impulso de reverb sintético: ruído estéreo com decaimento exponencial
    const dur = 1.7;
    const len = Math.floor(ctx.sampleRate * dur);
    const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
      }
    }
    this.musicReverb = ctx.createConvolver();
    this.musicReverb.buffer = impulse;
    const reverbOut = ctx.createGain();
    reverbOut.gain.value = 0.5;
    const reverbLp = ctx.createBiquadFilter();
    reverbLp.type = 'lowpass';
    reverbLp.frequency.value = 3200;
    this.musicReverb.connect(reverbLp);
    reverbLp.connect(reverbOut);
    reverbOut.connect(this.musicGain);

    // Delay pontuado (3 semicolcheias) com feedback filtrado, para arpejo/motivo
    this.musicDelay = ctx.createDelay(1.5);
    this.musicDelay.delayTime.value = (60 / 88 / 4) * 3;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 2400;
    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.34;
    const delayOut = ctx.createGain();
    delayOut.gain.value = 0.42;
    this.musicDelay.connect(delayFilter);
    delayFilter.connect(delayFeedback);
    delayFeedback.connect(this.musicDelay);
    delayFilter.connect(delayOut);
    delayOut.connect(this.musicGain);
  }

  private static midiHz(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  private musicTone(
    time: number,
    midi: number,
    dur: number,
    vol: number,
    type: OscillatorType,
    opts: { detune?: number; cutoff?: number; attack?: number; reverb?: number; delay?: number; pan?: number; glideToMidi?: number } = {},
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(ProceduralAudioEngine.midiHz(midi), time);
    if (opts.glideToMidi !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(ProceduralAudioEngine.midiHz(opts.glideToMidi), time + dur);
    }
    if (opts.detune) osc.detune.value = opts.detune;
    const gain = ctx.createGain();
    const attack = opts.attack ?? 0.01;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + attack);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + dur);
    let head: AudioNode = osc;
    if (opts.cutoff) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = opts.cutoff;
      osc.connect(filter);
      head = filter;
    }
    head.connect(gain);
    if (opts.pan) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = opts.pan;
      gain.connect(panner);
      panner.connect(this.musicGain);
    } else {
      gain.connect(this.musicGain);
    }
    if (opts.reverb && this.musicReverb) {
      const send = ctx.createGain();
      send.gain.value = opts.reverb;
      gain.connect(send);
      send.connect(this.musicReverb);
    }
    if (opts.delay && this.musicDelay) {
      const send = ctx.createGain();
      send.gain.value = opts.delay;
      gain.connect(send);
      send.connect(this.musicDelay);
    }
    osc.start(time);
    osc.stop(time + dur + 0.05);
  }

  private musicNoise(
    time: number,
    dur: number,
    vol: number,
    filterType: BiquadFilterType,
    freq: number,
    freqEnd?: number,
    q = 0.8,
    attack = 0.004,
  ): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, time);
    if (freqEnd) filter.frequency.exponentialRampToValueAtTime(freqEnd, time + dur);
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + attack);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(time, Math.random() * 1.2);
    src.stop(time + dur + 0.03);
  }

  private scheduleMusicStep(step: number, time: number, mode: 'menu' | 'shop'): void {
    const bpm = mode === 'menu' ? 88 : 76;
    const stepDur = 60 / bpm / 4;
    const barDur = stepDur * 16;
    const s16 = step % 16;
    const bars = mode === 'menu' ? 8 : 4;
    const bar = Math.floor(step / 16) % bars;
    // [raiz do baixo (MIDI), notas do acorde do pad (MIDI)]
    const progression: Array<[number, number[]]> =
      mode === 'menu'
        ? [
            [38, [50, 53, 57]], // Dm
            [38, [50, 53, 57]], // Dm
            [34, [46, 50, 53]], // Bb
            [43, [43, 46, 50]], // Gm
            [38, [50, 53, 57]], // Dm
            [38, [50, 53, 57]], // Dm
            [34, [46, 50, 53]], // Bb
            [33, [45, 49, 52]], // A (dominante -> resolve no loop)
          ]
        : [
            [38, [50, 53, 57]], // Dm
            [34, [46, 50, 53]], // Bb
            [41, [45, 48, 53]], // F
            [43, [43, 46, 50]], // Gm
          ];
    const [root, chord] = progression[bar];
    const intensity = mode === 'shop' ? 0.45 : bar < 2 ? 0.55 : bar < 4 ? 0.8 : 1;

    // Pad cinematográfico: par detunado por nota, ataque lento, cauda no reverb
    if (s16 === 0) {
      for (const note of chord) {
        for (const detune of [-7, 7]) {
          this.musicTone(time, note, barDur + 0.4, mode === 'menu' ? 0.015 : 0.017, 'sawtooth', {
            detune,
            cutoff: mode === 'menu' ? 780 : 640,
            attack: mode === 'menu' ? 0.45 : 0.65,
            reverb: 0.55,
          });
        }
      }
      // Drone de raiz por baixo do pad
      this.musicTone(time, root, barDur + 0.2, 0.028, 'sine', { attack: 0.3, reverb: 0.2 });
      // Impacto grave suave no arranque de cada metade do loop do menu
      if (mode === 'menu' && (bar === 0 || bar === 4)) {
        this.musicTone(time, 38, 0.9, 0.11, 'sine', { glideToMidi: 26, attack: 0.005, reverb: 0.35 });
        this.musicNoise(time, 0.35, 0.02, 'lowpass', 900, 180);
      }
    }

    // Baixo pulsante (menu) / longo e calmo (loja): serra filtrada + sub sine
    const bassSteps = mode === 'menu' ? [0, 3, 6, 8, 11, 14] : [0, 8, 11];
    if (bassSteps.includes(s16)) {
      const accent = s16 === 0 || s16 === 8;
      const octaveUp = mode === 'menu' && (s16 === 6 || s16 === 14);
      const note = root + (octaveUp ? 12 : 0);
      const dur = mode === 'menu' ? stepDur * 2.4 : stepDur * (s16 === 11 ? 3 : 6);
      this.musicTone(time, note, dur, (accent ? 0.075 : 0.055) * (mode === 'shop' ? 0.85 : 1), 'sawtooth', {
        cutoff: accent ? 520 : 380,
        attack: 0.008,
      });
      this.musicTone(time, note, dur, accent ? 0.06 : 0.042, 'sine', { attack: 0.006 });
    }

    // Percussão suave: bombo contido, caixa/rim só com intensidade, pratos discretos
    const kickSteps = mode === 'menu' ? (bar >= 4 ? [0, 8, 10] : [0, 8]) : [0, 8];
    if (kickSteps.includes(s16)) {
      this.musicTone(time, 43, 0.16, mode === 'menu' ? 0.15 * intensity + 0.04 : 0.075, 'sine', {
        glideToMidi: 29,
        attack: 0.003,
      });
      this.musicNoise(time, 0.03, 0.012, 'highpass', 2400);
    }
    if (mode === 'menu' && bar >= 2 && (s16 === 4 || s16 === 12)) {
      this.musicNoise(time, 0.11, 0.026 * intensity, 'bandpass', 1750, 900, 0.9);
      this.musicTone(time, 57, 0.07, 0.018 * intensity, 'triangle', { glideToMidi: 50 });
    }
    if (mode === 'menu' ? s16 % 4 === 2 : s16 === 4 || s16 === 12) {
      const open = mode === 'menu' && s16 === 14 && bar >= 4;
      this.musicNoise(time, open ? 0.16 : 0.045, (mode === 'menu' ? 0.011 : 0.006) * intensity + 0.003, 'highpass', open ? 6200 : 7600);
    }
    // Riser discreto no último compasso do menu, a resolver no downbeat
    if (mode === 'menu' && bar === bars - 1 && s16 === 12) {
      this.musicNoise(time, stepDur * 4, 0.016, 'bandpass', 420, 2600, 1.4, stepDur * 3.2);
    }

    // Arpejo tático com delay pontuado (notas do acorde, registo médio-agudo)
    const arpSteps = mode === 'menu' ? (bar >= 2 ? [0, 3, 6, 10, 12] : [0, 10]) : [0, 6, 10];
    if (arpSteps.includes(s16)) {
      const idx = arpSteps.indexOf(s16) % chord.length;
      const note = chord[idx] + 12 + (mode === 'menu' && s16 === 12 ? 12 : 0);
      this.musicTone(time, note, stepDur * 3.2, mode === 'menu' ? 0.032 : 0.026, 'triangle', {
        cutoff: 2600,
        attack: 0.006,
        delay: 0.5,
        reverb: 0.3,
        pan: idx === 1 ? 0.22 : idx === 2 ? -0.22 : 0,
      });
    }

    // Motivo melódico esparso (só nas frases de resposta, nunca a tapar a UI)
    const motif: Record<string, number> =
      mode === 'menu'
        ? { '2:0': 69, '2:6': 72, '2:10': 74, '3:0': 72, '3:8': 70, '6:0': 69, '6:6': 72, '6:10': 77, '7:0': 76, '7:8': 73 }
        : { '1:0': 69, '1:10': 65, '3:0': 67, '3:10': 62 };
    const motifNote = motif[`${bar}:${s16}`];
    if (motifNote) {
      this.musicTone(time, motifNote, stepDur * 7, 0.04, 'triangle', {
        cutoff: 3000,
        attack: 0.02,
        delay: 0.45,
        reverb: 0.6,
      });
      this.musicTone(time, motifNote + 12, stepDur * 5, 0.012, 'sine', { attack: 0.015, reverb: 0.5 });
    }
  }

  updateListener(pos: Vec3, yaw: number, inEnclosedSpace = false): void {
    this.listenerPos.x = pos.x;
    this.listenerPos.y = pos.y;
    this.listenerPos.z = pos.z;
    this.listenerYaw = yaw;
    this.inEnclosedSpace = inEnclosedSpace;
    if (this.ambientGain && this.ctx) {
      const targetGain = inEnclosedSpace ? 0.042 : 0.026;
      this.ambientGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.15);
    }
  }

  private computeSpatial(
    sourcePos: Vec3,
    maxDist = 100,
    occluded = false,
  ): { gain: number; pan: number; cutoffHz: number; echoSend: number; dist: number } {
    return calculateSpatialAudio(this.listenerPos, this.listenerYaw, sourcePos, maxDist, occluded);
  }

  public scheduleClick(offsetSec: number, freqStart: number, freqEnd: number, dur: number, vol: number, type: OscillatorType = 'triangle'): void {
    if (!this.ctx || !this.compressor) return;
    const t = this.ctx.currentTime + offsetSec;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + dur);
    // Ataque de 3 ms: sem estalido digital, mantém o transiente mecânico
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.compressor);
    osc.start(t);
    osc.stop(t + dur + 0.01);
    // Harmónico de oitava discreto: corpo metálico sem aspereza
    if (freqStart >= 300 && freqStart <= 2600 && vol >= 0.05) {
      const harm = this.ctx.createOscillator();
      const hg = this.ctx.createGain();
      harm.type = 'sine';
      harm.frequency.setValueAtTime(freqStart * 2, t);
      harm.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd * 2), t + dur * 0.7);
      hg.gain.setValueAtTime(0.0001, t);
      hg.gain.linearRampToValueAtTime(vol * 0.16, t + 0.002);
      hg.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.7);
      harm.connect(hg);
      hg.connect(this.compressor);
      harm.start(t);
      harm.stop(t + dur * 0.7 + 0.01);
    }
    // Transiente de ruído filtrado nos cliques graves (ferrolho/mag/UI)
    if (this.noiseBuffer && freqStart < 1300 && vol >= 0.1) {
      this.noiseAt(offsetSec, 0.028, vol * 0.35, 'bandpass', Math.max(700, freqStart * 2.4), freqStart * 1.4, 1.1);
    }
  }

  /** Ruído filtrado curto para mecânica/roupa/UI (destino: compressor). */
  private noiseAt(
    offsetSec: number,
    dur: number,
    vol: number,
    type: BiquadFilterType,
    freq: number,
    freqEnd?: number,
    q = 0.9,
  ): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer) return;
    const t = this.ctx.currentTime + offsetSec;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t);
    if (freqEnd) filter.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.compressor);
    src.start(t, Math.random() * 1.2);
    src.stop(t + dur + 0.02);
  }

  playGunshot(
    weaponId: WeaponId,
    sourcePos: Vec3,
    isLocalPlayer: boolean,
    suppressed = false,
    occluded = false,
  ): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const spatial = isLocalPlayer
      ? { gain: suppressed ? 0.45 : 0.94, pan: 0, cutoffHz: suppressed ? 4500 : 18000, echoSend: suppressed ? 0.04 : (this.inEnclosedSpace ? 0.28 : 0.16), dist: 0.4 }
      : this.computeSpatial(sourcePos, 115, occluded);

    if (spatial.gain <= 0.02) return;
    // Teto de vozes: rajadas de 8 combatentes não saturam o Android.
    if (!isLocalPlayer && this.activeGunVoices >= 10) return;
    this.activeGunVoices++;

    const outFilter = this.ctx.createBiquadFilter();
    outFilter.type = 'lowpass';
    outFilter.frequency.value = occluded
      ? Math.min(spatial.cutoffHz, 920)
      : suppressed
        ? Math.min(spatial.cutoffHz, 3800)
        : (this.inEnclosedSpace && !isLocalPlayer ? Math.min(spatial.cutoffHz, 2600) : spatial.cutoffHz);

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = spatial.pan;

    const masterOut = this.ctx.createGain();
    masterOut.gain.value = spatial.gain;

    outFilter.connect(panner);
    panner.connect(masterOut);
    masterOut.connect(this.compressor);

    if (this.echoDelay && spatial.echoSend > 0.04) {
      const echoGain = this.ctx.createGain();
      echoGain.gain.value = spatial.gain * spatial.echoSend;
      panner.connect(echoGain);
      echoGain.connect(this.echoDelay);
    }
    if (this.roomDelay && (this.inEnclosedSpace || isLocalPlayer)) {
      const roomSend = this.ctx.createGain();
      roomSend.gain.value = spatial.gain * (this.inEnclosedSpace ? 0.45 : 0.14);
      panner.connect(roomSend);
      roomSend.connect(this.roomDelay);
    }

    window.setTimeout(() => { this.activeGunVoices = Math.max(0, this.activeGunVoices - 1); try { masterOut.disconnect(); panner.disconnect(); outFilter.disconnect(); } catch { /* já desligado */ } }, 1300);
    const pitchJitter = 0.95 + Math.random() * 0.1;

    // Layer 1: Supersonic powder crack (noise burst)
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const noiseFilter = this.ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    const noiseEnv = this.ctx.createGain();

    // Layer 2: Low-end chest punch
    const subOsc = this.ctx.createOscillator();
    const subEnv = this.ctx.createGain();

    // Layer 3: Sharp metallic receiver transient
    const snapOsc = this.ctx.createOscillator();
    const snapEnv = this.ctx.createGain();

    if (weaponId === 'vk7') {
      noiseFilter.frequency.setValueAtTime((suppressed ? 1450 : 2400) * pitchJitter, now);
      noiseFilter.frequency.exponentialRampToValueAtTime(suppressed ? 420 : 950, now + (suppressed ? 0.065 : 0.11));
      noiseFilter.Q.value = suppressed ? 1.1 : 0.65;
      noiseEnv.gain.setValueAtTime(suppressed ? 0.34 : 0.75, now);
      noiseEnv.gain.exponentialRampToValueAtTime(0.001, now + (suppressed ? 0.075 : 0.14));

      subOsc.type = 'triangle';
      subOsc.frequency.setValueAtTime((suppressed ? 155 : 210) * pitchJitter, now);
      subOsc.frequency.exponentialRampToValueAtTime(42, now + (suppressed ? 0.055 : 0.09));
      subEnv.gain.setValueAtTime(suppressed ? 0.32 : 0.62, now);
      subEnv.gain.exponentialRampToValueAtTime(0.001, now + (suppressed ? 0.06 : 0.095));

      snapOsc.type = suppressed ? 'triangle' : 'square';
      snapOsc.frequency.setValueAtTime((suppressed ? 950 : 1450) * pitchJitter, now);
      snapOsc.frequency.exponentialRampToValueAtTime(280, now + 0.022);
      snapEnv.gain.setValueAtTime(suppressed ? 0.15 : 0.24, now);
      snapEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.026);

      if (isLocalPlayer) {
        this.scheduleClick(0.08 + Math.random() * 0.03, 3400, 2200, 0.022, suppressed ? 0.06 : 0.045, 'sine');
      }
    } else if (weaponId === 'm870') {
      noiseFilter.frequency.setValueAtTime((suppressed ? 820 : 1150) * pitchJitter, now);
      noiseFilter.frequency.exponentialRampToValueAtTime(suppressed ? 240 : 380, now + (suppressed ? 0.14 : 0.25));
      noiseFilter.Q.value = suppressed ? 0.85 : 0.45;
      noiseEnv.gain.setValueAtTime(suppressed ? 0.48 : 1.05, now);
      noiseEnv.gain.exponentialRampToValueAtTime(0.001, now + (suppressed ? 0.16 : 0.29));

      subOsc.type = suppressed ? 'triangle' : 'sawtooth';
      subOsc.frequency.setValueAtTime((suppressed ? 115 : 145) * pitchJitter, now);
      subOsc.frequency.exponentialRampToValueAtTime(32, now + (suppressed ? 0.11 : 0.18));
      subEnv.gain.setValueAtTime(suppressed ? 0.42 : 0.85, now);
      subEnv.gain.exponentialRampToValueAtTime(0.001, now + (suppressed ? 0.12 : 0.2));

      snapOsc.type = suppressed ? 'triangle' : 'sawtooth';
      snapOsc.frequency.setValueAtTime((suppressed ? 540 : 780) * pitchJitter, now);
      snapOsc.frequency.exponentialRampToValueAtTime(160, now + 0.045);
      snapEnv.gain.setValueAtTime(suppressed ? 0.16 : 0.32, now);
      snapEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

      if (isLocalPlayer) {
        this.scheduleClick(0.22, 620, 420, 0.04, 0.14, 'square');
        this.scheduleClick(0.31, 780, 520, 0.045, 0.16, 'square');
      }
    } else if (weaponId === 'mpx9') {
      // Crisp high-tempo 9mm SMG bark
      noiseFilter.frequency.setValueAtTime((suppressed ? 1700 : 3200) * pitchJitter, now);
      noiseFilter.frequency.exponentialRampToValueAtTime(suppressed ? 520 : 1250, now + (suppressed ? 0.048 : 0.075));
      noiseFilter.Q.value = suppressed ? 1.2 : 0.85;
      noiseEnv.gain.setValueAtTime(suppressed ? 0.28 : 0.62, now);
      noiseEnv.gain.exponentialRampToValueAtTime(0.001, now + (suppressed ? 0.055 : 0.095));

      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime((suppressed ? 190 : 265) * pitchJitter, now);
      subOsc.frequency.exponentialRampToValueAtTime(68, now + 0.055);
      subEnv.gain.setValueAtTime(suppressed ? 0.24 : 0.48, now);
      subEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

      snapOsc.type = 'triangle';
      snapOsc.frequency.setValueAtTime((suppressed ? 1350 : 2100) * pitchJitter, now);
      snapOsc.frequency.exponentialRampToValueAtTime(480, now + 0.018);
      snapEnv.gain.setValueAtTime(suppressed ? 0.14 : 0.26, now);
      snapEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.022);

      if (isLocalPlayer) {
        this.scheduleClick(0.075 + Math.random() * 0.025, 4200, 2900, 0.016, suppressed ? 0.048 : 0.036, 'sine');
      }
    } else if (weaponId === 'scarh') {
      // Deep punchy 7.62mm Battle Rifle crack
      noiseFilter.frequency.setValueAtTime((suppressed ? 1200 : 1850) * pitchJitter, now);
      noiseFilter.frequency.exponentialRampToValueAtTime(suppressed ? 340 : 620, now + (suppressed ? 0.09 : 0.16));
      noiseFilter.Q.value = suppressed ? 0.95 : 0.55;
      noiseEnv.gain.setValueAtTime(suppressed ? 0.42 : 0.92, now);
      noiseEnv.gain.exponentialRampToValueAtTime(0.001, now + (suppressed ? 0.11 : 0.2));

      subOsc.type = suppressed ? 'triangle' : 'sawtooth';
      subOsc.frequency.setValueAtTime((suppressed ? 145 : 195) * pitchJitter, now);
      subOsc.frequency.exponentialRampToValueAtTime(36, now + (suppressed ? 0.08 : 0.13));
      subEnv.gain.setValueAtTime(suppressed ? 0.38 : 0.78, now);
      subEnv.gain.exponentialRampToValueAtTime(0.001, now + (suppressed ? 0.085 : 0.14));

      snapOsc.type = suppressed ? 'triangle' : 'square';
      snapOsc.frequency.setValueAtTime((suppressed ? 920 : 1520) * pitchJitter, now);
      snapOsc.frequency.exponentialRampToValueAtTime(290, now + 0.028);
      snapEnv.gain.setValueAtTime(suppressed ? 0.18 : 0.32, now);
      snapEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

      if (isLocalPlayer) {
        this.scheduleClick(0.095 + Math.random() * 0.03, 3600, 2350, 0.022, suppressed ? 0.062 : 0.048, 'sine');
      }
    } else if (weaponId === 'bazuca') {
      // Lançamento de foguete: whoosh grave que sobe e cai (motor + sopro
      // traseiro), sem estalo supersónico de bala. Supressor não se aplica.
      noiseFilter.frequency.setValueAtTime(420 * pitchJitter, now);
      noiseFilter.frequency.exponentialRampToValueAtTime(1900 * pitchJitter, now + 0.16);
      noiseFilter.frequency.exponentialRampToValueAtTime(380, now + 0.62);
      noiseFilter.Q.value = 0.55;
      noiseEnv.gain.setValueAtTime(0.0001, now);
      noiseEnv.gain.linearRampToValueAtTime(1.05, now + 0.045);
      noiseEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.68);

      subOsc.type = 'sawtooth';
      subOsc.frequency.setValueAtTime(120 * pitchJitter, now);
      subOsc.frequency.exponentialRampToValueAtTime(30, now + 0.34);
      subEnv.gain.setValueAtTime(0.85, now);
      subEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

      snapOsc.type = 'triangle';
      snapOsc.frequency.setValueAtTime(640 * pitchJitter, now);
      snapOsc.frequency.exponentialRampToValueAtTime(150, now + 0.09);
      snapEnv.gain.setValueAtTime(0.3, now);
      snapEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    } else {
      // AWP-X heavy thunderous sniper crack (or stealth suppressed subsonic thump) + bolt cycle
      noiseFilter.frequency.setValueAtTime((suppressed ? 1100 : 1750) * pitchJitter, now);
      noiseFilter.frequency.exponentialRampToValueAtTime(suppressed ? 260 : 420, now + (suppressed ? 0.16 : 0.36));
      noiseFilter.Q.value = suppressed ? 0.9 : 0.4;
      noiseEnv.gain.setValueAtTime(suppressed ? 0.52 : 1.15, now);
      noiseEnv.gain.exponentialRampToValueAtTime(0.001, now + (suppressed ? 0.19 : 0.42));

      subOsc.type = suppressed ? 'triangle' : 'sawtooth';
      subOsc.frequency.setValueAtTime((suppressed ? 175 : 255) * pitchJitter, now);
      subOsc.frequency.exponentialRampToValueAtTime(28, now + (suppressed ? 0.13 : 0.26));
      subEnv.gain.setValueAtTime(suppressed ? 0.52 : 0.95, now);
      subEnv.gain.exponentialRampToValueAtTime(0.001, now + (suppressed ? 0.15 : 0.28));

      snapOsc.type = suppressed ? 'triangle' : 'square';
      snapOsc.frequency.setValueAtTime((suppressed ? 1100 : 1950) * pitchJitter, now);
      snapOsc.frequency.exponentialRampToValueAtTime(380, now + 0.035);
      snapEnv.gain.setValueAtTime(suppressed ? 0.2 : 0.38, now);
      snapEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

      if (isLocalPlayer) {
        this.scheduleClick(0.34, 880, 620, 0.045, 0.15, 'triangle');
        this.scheduleClick(0.46, 520, 840, 0.05, 0.17, 'square');
      }
    }

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseEnv);
    noiseEnv.connect(outFilter);

    // Estalo inicial (só sem supressor) + cauda longa de pressão/ar:
    // é a cauda que vende calibre e distância, sempre dentro do filtro
    // espacial/oclusão, por isso tiros longe/atrás de parede abafam-na.
    if (!suppressed && weaponId !== 'bazuca') {
      const crack = this.ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const crackHp = this.ctx.createBiquadFilter();
      crackHp.type = 'highpass';
      crackHp.frequency.value = 3200;
      const crackEnv = this.ctx.createGain();
      crackEnv.gain.setValueAtTime(0.34, now);
      crackEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
      crack.connect(crackHp);
      crackHp.connect(crackEnv);
      crackEnv.connect(outFilter);
      crack.start(now, Math.random() * 1.2);
      crack.stop(now + 0.035);
    }
    const tailDur = weaponId === 'bazuca' ? 0.75 : weaponId === 'awpx' ? 0.85 : weaponId === 'm870' ? 0.6 : weaponId === 'scarh' ? 0.48 : weaponId === 'mpx9' ? 0.24 : 0.36;
    const tail = this.ctx.createBufferSource();
    tail.buffer = this.noiseBuffer;
    tail.loop = true;
    const tailLp = this.ctx.createBiquadFilter();
    tailLp.type = 'lowpass';
    tailLp.frequency.setValueAtTime(suppressed ? 700 : 2400, now);
    tailLp.frequency.exponentialRampToValueAtTime(160, now + tailDur);
    const tailEnv = this.ctx.createGain();
    tailEnv.gain.setValueAtTime(0.0001, now);
    tailEnv.gain.linearRampToValueAtTime(suppressed ? 0.05 : 0.17, now + 0.018);
    tailEnv.gain.exponentialRampToValueAtTime(0.001, now + tailDur);
    tail.connect(tailLp);
    tailLp.connect(tailEnv);
    tailEnv.connect(outFilter);
    tail.start(now, Math.random() * 1.2);
    tail.stop(now + tailDur + 0.03);

    // Camada extra: corpo/resonância da arma (distingue calibre sem pesar)
    const bodyOsc = this.ctx.createOscillator();
    const bodyEnv = this.ctx.createGain();
    const bodyFreq = weaponId === 'bazuca' ? 64 : weaponId === 'awpx' ? 92 : weaponId === 'm870' ? 78 : weaponId === 'scarh' ? 105 : weaponId === 'mpx9' ? 165 : 128;
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(bodyFreq * pitchJitter, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(bodyFreq * 0.55, now + 0.16);
    bodyEnv.gain.setValueAtTime(suppressed ? 0.12 : 0.3, now);
    bodyEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    bodyOsc.connect(bodyEnv);
    bodyEnv.connect(outFilter);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.2);

    subOsc.connect(subEnv);
    subEnv.connect(outFilter);

    snapOsc.connect(snapEnv);
    snapEnv.connect(outFilter);

    noise.start(now);
    noise.stop(now + (weaponId === 'bazuca' ? 0.72 : 0.46));
    subOsc.start(now);
    subOsc.stop(now + 0.32);
    snapOsc.start(now);
    snapOsc.stop(now + 0.08);
  }

  /** Faca: assobio da lâmina no ar; impacto seco/metálico se acertar. */
  playKnifeSwing(heavy = false, hit = false, backstab = false): void {
    if (!this.ctx || !this.compressor || this.muted) return;
    this.noiseAt(0, heavy ? 0.22 : 0.16, heavy ? 0.22 : 0.16, 'bandpass', heavy ? 900 : 1400, heavy ? 2600 : 3400, 1.6);
    this.scheduleClick(0.02, heavy ? 700 : 1100, heavy ? 1800 : 2400, 0.1, 0.05, 'sine');
    if (hit) {
      this.scheduleClick(0.07, backstab ? 180 : 240, 60, 0.12, backstab ? 0.42 : 0.3, 'triangle');
      this.noiseAt(0.07, 0.1, 0.18, 'lowpass', 900, 300);
      if (backstab) this.scheduleClick(0.1, 1500, 2400, 0.12, 0.16, 'sine');
    }
  }

  playReload(weaponId: WeaponId): void {
    if (weaponId === 'faca') return;
    if (!this.ctx || !this.compressor || this.muted) return;
    if (weaponId === 'bazuca') {
      // Recarga lenta (3,5 s): baixar o tubo, foguete novo a raspar para
      // dentro, assentamento pesado e fecho de segurança no fim.
      this.noiseAt(0.08, 0.22, 0.1, 'bandpass', 620, 300, 1.0);
      this.scheduleClick(0.12, 240, 120, 0.12, 0.26, 'triangle');
      this.noiseAt(0.85, 0.85, 0.09, 'bandpass', 1500, 750, 1.15); // ogiva a deslizar
      this.scheduleClick(1.72, 180, 90, 0.16, 0.32, 'sine'); // assentamento
      this.noiseAt(1.78, 0.14, 0.12, 'lowpass', 520, 220);
      this.scheduleClick(2.55, 520, 340, 0.05, 0.2, 'square'); // trava
      this.scheduleClick(3.18, 840, 560, 0.05, 0.26, 'square'); // fecho pronto
      this.noiseAt(3.2, 0.08, 0.1, 'bandpass', 2200, 1300, 1.3);
      return;
    }
    if (weaponId === 'm870') {
      // Caçadeira: cartuchos um a um (inserção com raspão) + bomba final
      for (let i = 0; i < 4; i++) {
        this.scheduleClick(0.15 + i * 0.28, 520 - i * 30, 300, 0.05, 0.2, 'square');
        this.scheduleClick(0.24 + i * 0.28, 900, 640, 0.035, 0.14, 'triangle');
        this.noiseAt(0.17 + i * 0.28, 0.07, 0.07, 'bandpass', 1500, 800, 1.2);
      }
      this.noiseAt(1.32, 0.12, 0.1, 'bandpass', 900, 2100, 1.0); // bomba: ferrolho a deslizar
      this.scheduleClick(1.35, 620, 420, 0.045, 0.2, 'square');
      this.scheduleClick(1.46, 820, 560, 0.05, 0.24, 'square');
      return;
    }
    const isQuick = weaponId === 'mpx9';
    const isHeavy = weaponId === 'awpx';
    const isBattle = weaponId === 'scarh';
    if (isBattle) this.scheduleClick(0.02, 300, 150, 0.09, 0.26, 'triangle');
    // Mecânica: carregador a sair/entrar, mola e ferrolho a raspar
    this.noiseAt(0.05, 0.06, 0.09, 'bandpass', 1100, 600, 1.3);
    this.noiseAt(isQuick ? 0.24 : 0.3, 0.09, 0.11, 'lowpass', 700, 260);
    this.noiseAt(isHeavy ? 0.98 : isQuick ? 0.6 : 0.78, 0.14, 0.08, 'bandpass', 800, 1900, 1.1);
    this.noiseAt(isHeavy ? 1.56 : isQuick ? 1.0 : 1.26, 0.07, 0.12, 'bandpass', 2400, 1300, 1.4);
    this.scheduleClick(0.04, 780, 520, 0.04, 0.22, 'square');
    this.scheduleClick(0.11, 620, 390, 0.045, 0.18, 'square');
    this.scheduleClick(isQuick ? 0.22 : 0.28, 340, 180, 0.08, 0.2, 'triangle');
    this.scheduleClick(isHeavy ? 1.02 : isQuick ? 0.65 : 0.82, 450, 720, 0.07, 0.28, 'square');
    this.scheduleClick(isHeavy ? 1.14 : isQuick ? 0.74 : 0.92, 850, 610, 0.04, 0.24, 'triangle');
    this.scheduleClick(isHeavy ? 1.62 : isQuick ? 1.05 : 1.32, 1050, 540, 0.075, 0.34, 'square');
  }

  playFootstep(
    sprinting: boolean,
    sourcePos: Vec3,
    isLocalPlayer: boolean,
    surface: FootstepSurface = 'asphalt',
    crouching = false,
    occluded = false,
  ): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer || this.muted) return;
    const spatial = isLocalPlayer
      ? { gain: crouching ? 0.085 : sprinting ? 0.30 : 0.17, pan: 0, cutoffHz: 3600 }
      : this.computeSpatial(sourcePos, crouching ? 16 : 38, occluded);
    if (spatial.gain <= 0.018) return;

    const now = this.ctx.currentTime;
    const pitchJit = 0.92 + Math.random() * 0.16;
    const intensity = crouching ? 0.55 : sprinting ? 1.15 : 0.85;

    const panner = this.ctx.createStereoPanner();
    // Passos locais alternam ligeiramente esquerda/direita (pé a pé)
    if (isLocalPlayer) this.footstepSide = -this.footstepSide;
    panner.pan.value = isLocalPlayer ? this.footstepSide * 0.14 : spatial.pan;
    panner.connect(this.compressor);

    // Subtle enclosed echo for tunnels, indoor rooms, or underground passages
    if (this.roomDelay && (surface === 'tunnel' || surface === 'indoor')) {
      const roomSend = this.ctx.createGain();
      roomSend.gain.value = spatial.gain * (surface === 'tunnel' ? 0.38 : 0.22);
      panner.connect(roomSend);
      roomSend.connect(this.roomDelay);
    }

    // Layer 1: Boot sole grit / scuff
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = surface === 'metal' || surface === 'rooftop' ? 'bandpass' : 'lowpass';
    let baseFreq = sprinting ? 820 : 480;
    if (surface === 'metal' || surface === 'rooftop') {
      baseFreq = sprinting ? 1420 : 1040;
      filter.Q.value = 1.6;
    } else if (surface === 'concrete') {
      baseFreq = sprinting ? 1050 : 660;
    } else if (surface === 'indoor') {
      baseFreq = sprinting ? 720 : 440;
    } else if (surface === 'tunnel') {
      baseFreq = sprinting ? 560 : 340;
    }
    if (crouching) baseFreq *= 0.72;
    filter.frequency.value = Math.min(spatial.cutoffHz, baseFreq * pitchJit);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(spatial.gain * 0.42 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (sprinting ? 0.095 : 0.072));
    src.connect(filter);
    filter.connect(g);
    g.connect(panner);
    src.start(now);
    src.stop(now + 0.11);

    // Layer 2: Heel impact / deck resonance
    if (isLocalPlayer || spatial.gain > 0.12) {
      const isMetallic = surface === 'metal' || surface === 'rooftop';
      const thud = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      thud.type = isMetallic ? 'triangle' : 'sine';
      const fStart = isMetallic
        ? (sprinting ? 340 : 270)
        : surface === 'concrete'
          ? (sprinting ? 128 : 96)
          : surface === 'tunnel'
            ? (sprinting ? 95 : 75)
            : (sprinting ? 112 : 86);
      thud.frequency.setValueAtTime((crouching ? fStart * 0.8 : fStart) * pitchJit, now);
      thud.frequency.exponentialRampToValueAtTime(isMetallic ? 115 : 40, now + 0.062);
      tg.gain.setValueAtTime(spatial.gain * (isMetallic ? 0.34 : 0.28) * intensity, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
      thud.connect(tg);
      tg.connect(panner);
      thud.start(now);
      thud.stop(now + 0.075);
    }

    // Arrasto da biqueira a sair do chão (ritmo de corrida/caminhada)
    if (!crouching && (isLocalPlayer || spatial.gain > 0.15)) {
      const scuff = this.ctx.createBufferSource();
      scuff.buffer = this.noiseBuffer;
      const scuffBp = this.ctx.createBiquadFilter();
      scuffBp.type = 'bandpass';
      scuffBp.frequency.value = Math.min(spatial.cutoffHz, (surface === 'metal' || surface === 'rooftop' ? 2600 : 1700) * pitchJit);
      scuffBp.Q.value = 1.3;
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(spatial.gain * 0.1 * intensity, now + 0.045);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      scuff.connect(scuffBp);
      scuffBp.connect(sg);
      sg.connect(panner);
      scuff.start(now + 0.045);
      scuff.stop(now + 0.12);
    }
    // Anel metálico de chapa/grade em metal e telhado
    if ((surface === 'metal' || surface === 'rooftop') && spatial.gain > 0.08) {
      const ring = this.ctx.createOscillator();
      const rg2 = this.ctx.createGain();
      ring.type = 'sine';
      ring.frequency.setValueAtTime(1950 * pitchJit, now);
      ring.frequency.exponentialRampToValueAtTime(1420, now + 0.09);
      rg2.gain.setValueAtTime(spatial.gain * 0.07 * intensity, now);
      rg2.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      ring.connect(rg2);
      rg2.connect(panner);
      ring.start(now);
      ring.stop(now + 0.11);
    }

    // Layer 3: Tactical rig/cloth gear rustle when sprinting upright
    if (sprinting && !crouching && (isLocalPlayer || spatial.gain > 0.18)) {
      const rustle = this.ctx.createBufferSource();
      rustle.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.min(spatial.cutoffHz, 2350 * pitchJit);
      bp.Q.value = 1.1;
      const rg = this.ctx.createGain();
      rg.gain.setValueAtTime(spatial.gain * 0.11, now + 0.015);
      rg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      rustle.connect(bp);
      bp.connect(rg);
      rg.connect(panner);
      rustle.start(now + 0.015);
      rustle.stop(now + 0.095);
    }
  }

  playJump(): void {
    if (!this.ctx || !this.compressor || this.muted) return;
    this.scheduleClick(0, 110, 235, 0.11, 0.18, 'sine');
    this.scheduleClick(0.02, 900, 1500, 0.07, 0.03, 'triangle'); // roupa/equipamento
    this.noiseAt(0, 0.09, 0.06, 'lowpass', 620, 240); // impulso da bota no chão
    this.noiseAt(0.03, 0.14, 0.035, 'bandpass', 1300, 2400, 0.9); // tecido a subir
  }

  playLand(sourcePos?: Vec3, isLocalPlayer = true, surface: FootstepSurface = 'asphalt'): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer || this.muted) return;
    const spatial = isLocalPlayer || !sourcePos
      ? { gain: 0.34, pan: 0, cutoffHz: 3200 }
      : this.computeSpatial(sourcePos, 32);
    if (spatial.gain <= 0.03) return;

    const now = this.ctx.currentTime;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = spatial.pan;
    panner.connect(this.compressor);

    const isMetallic = surface === 'metal' || surface === 'rooftop';
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = isMetallic ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isMetallic ? 240 : 120, now);
    osc.frequency.exponentialRampToValueAtTime(isMetallic ? 78 : 34, now + 0.14);
    og.gain.setValueAtTime(spatial.gain * 0.72, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(og);
    og.connect(panner);
    osc.start(now);
    osc.stop(now + 0.16);

    const grit = this.ctx.createBufferSource();
    grit.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.min(spatial.cutoffHz, isMetallic ? 1800 : 880);
    const gg = this.ctx.createGain();
    gg.gain.setValueAtTime(spatial.gain * 0.45, now);
    gg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    grit.connect(lp);
    lp.connect(gg);
    gg.connect(panner);
    grit.start(now);
    grit.stop(now + 0.12);
    // Segundo apoio + chocalho do equipamento a assentar
    this.scheduleClick(0.09, isMetallic ? 190 : 96, 44, 0.09, spatial.gain * 0.3, 'sine');
    if (isLocalPlayer) this.noiseAt(0.07, 0.09, 0.045, 'bandpass', 2100, 1200, 1.6);
  }

  playImpact(sourcePos: Vec3, ricochet: boolean): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer || this.muted) return;
    const spatial = this.computeSpatial(sourcePos, 68);
    if (spatial.gain <= 0.035) return;
    const now = this.ctx.currentTime;

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = spatial.pan;
    panner.connect(this.compressor);

    if (ricochet) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const base = 1850 + Math.random() * 850;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 0.42, now + 0.17);
      g.gain.setValueAtTime(spatial.gain * 0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(panner);
      osc.start(now);
      osc.stop(now + 0.19);
    } else {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = Math.min(spatial.cutoffHz, 2600);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(spatial.gain * 0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      src.connect(filter);
      filter.connect(g);
      g.connect(panner);
      src.start(now);
      src.stop(now + 0.075);

      const thump = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      thump.type = 'triangle';
      thump.frequency.setValueAtTime(165 + Math.random() * 45, now);
      thump.frequency.exponentialRampToValueAtTime(48, now + 0.055);
      tg.gain.setValueAtTime(spatial.gain * 0.22, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      thump.connect(tg);
      tg.connect(panner);
      thump.start(now);
      thump.stop(now + 0.065);
    }
  }

  playGrenadePin(): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    // Metallic safety ring pull + spoon click
    this.scheduleClick(0, 1850, 2950, 0.045, 0.17, 'sine');
    this.scheduleClick(0.055, 1320, 740, 0.04, 0.14, 'triangle');
    this.scheduleClick(0.11, 2400, 1650, 0.03, 0.09, 'sine');

    const scrape = this.ctx.createBufferSource();
    scrape.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 3400;
    bp.Q.value = 1.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    scrape.connect(bp);
    bp.connect(g);
    g.connect(this.compressor);
    scrape.start(now);
    scrape.stop(now + 0.08);
  }

  playGrenadeThrow(): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(360, now);
    filter.frequency.exponentialRampToValueAtTime(1850, now + 0.11);
    filter.frequency.exponentialRampToValueAtTime(620, now + 0.24);
    filter.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.34, now + 0.07);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.compressor);
    src.start(now);
    src.stop(now + 0.26);
    // Subtle wrist/sleeve flick punch
    this.scheduleClick(0.03, 180, 68, 0.08, 0.16, 'sine');
  }

  playGrenadeBounce(sourcePos: Vec3, impactSpeed = 6): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer || this.muted) return;
    const spatial = this.computeSpatial(sourcePos, 54);
    if (spatial.gain <= 0.035) return;
    const speedScale = Math.max(0.35, Math.min(1.15, impactSpeed / 9.5));
    const now = this.ctx.currentTime;

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = spatial.pan;
    panner.connect(this.compressor);

    if (this.roomDelay && this.inEnclosedSpace) {
      const rs = this.ctx.createGain();
      rs.gain.value = spatial.gain * 0.25;
      panner.connect(rs);
      rs.connect(this.roomDelay);
    }

    // Hollow metallic shell clack (two-mode ring)
    const osc1 = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(1180 + Math.random() * 140, now);
    osc1.frequency.exponentialRampToValueAtTime(420, now + 0.065);
    g1.gain.setValueAtTime(spatial.gain * 0.28 * speedScale, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc1.connect(g1);
    g1.connect(panner);
    osc1.start(now);
    osc1.stop(now + 0.08);

    const osc2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(2480 + Math.random() * 240, now);
    osc2.frequency.exponentialRampToValueAtTime(1650, now + 0.05);
    g2.gain.setValueAtTime(spatial.gain * 0.14 * speedScale, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc2.connect(g2);
    g2.connect(panner);
    osc2.start(now);
    osc2.stop(now + 0.06);

    // Concrete grit scuff
    const grit = this.ctx.createBufferSource();
    grit.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = Math.min(spatial.cutoffHz, 1900);
    const gg = this.ctx.createGain();
    gg.gain.setValueAtTime(spatial.gain * 0.16 * speedScale, now);
    gg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    grit.connect(bp);
    bp.connect(gg);
    gg.connect(panner);
    grit.start(now);
    grit.stop(now + 0.05);
  }

  playExplosion(sourcePos: Vec3, occluded = false): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer || this.muted) return;
    const spatial = this.computeSpatial(sourcePos, 140, occluded);
    const now = this.ctx.currentTime;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = occluded ? Math.min(spatial.cutoffHz, 650) : Math.min(spatial.cutoffHz, 3400);

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = spatial.pan;

    const gain = this.ctx.createGain();
    gain.gain.value = Math.max(0.18, spatial.gain * (occluded ? 0.72 : 1.15));

    filter.connect(panner);
    panner.connect(gain);
    gain.connect(this.compressor);

    if (this.echoDelay) {
      const echoG = this.ctx.createGain();
      echoG.gain.value = Math.max(0.12, spatial.gain) * (occluded ? 0.75 : 0.62);
      panner.connect(echoG);
      echoG.connect(this.echoDelay);
    }
    if (this.roomDelay) {
      const roomG = this.ctx.createGain();
      roomG.gain.value = Math.max(0.1, spatial.gain) * (this.inEnclosedSpace ? 0.58 : 0.24);
      panner.connect(roomG);
      roomG.connect(this.roomDelay);
    }

    // Layer 1: Supersonic initial pressure crack (muffled if blocked by obstacle)
    const crack = this.ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const crackHp = this.ctx.createBiquadFilter();
    crackHp.type = 'highpass';
    crackHp.frequency.value = occluded ? 280 : 650;
    const crackEnv = this.ctx.createGain();
    crackEnv.gain.setValueAtTime(occluded ? 0.24 : 1.15, now);
    crackEnv.gain.exponentialRampToValueAtTime(0.001, now + (occluded ? 0.08 : 0.14));
    crack.connect(crackHp);
    crackHp.connect(crackEnv);
    crackEnv.connect(filter);
    crack.start(now);
    crack.stop(now + 0.16);

    // Layer 2: Deep chest-thumping sub-bass shockwave (penetrates through building walls)
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(occluded ? 95 : 112, now);
    sub.frequency.exponentialRampToValueAtTime(18, now + 0.82);
    const sEnv = this.ctx.createGain();
    sEnv.gain.setValueAtTime(occluded ? 1.05 : 1.2, now);
    sEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    sub.connect(sEnv);
    sEnv.connect(filter);
    sub.start(now);
    sub.stop(now + 0.94);

    // Layer 3: Expanding fireball roar & air blast tail
    const roar = this.ctx.createBufferSource();
    roar.buffer = this.noiseBuffer;
    const roarLp = this.ctx.createBiquadFilter();
    roarLp.type = 'lowpass';
    roarLp.frequency.setValueAtTime(occluded ? 580 : 1400, now);
    roarLp.frequency.exponentialRampToValueAtTime(occluded ? 90 : 160, now + 1.35);
    const nEnv = this.ctx.createGain();
    nEnv.gain.setValueAtTime(0.15, now);
    nEnv.gain.linearRampToValueAtTime(occluded ? 0.65 : 1.15, now + 0.035);
    nEnv.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
    roar.connect(roarLp);
    roarLp.connect(nEnv);
    nEnv.connect(filter);
    roar.start(now);
    roar.stop(now + 1.45);

    // Layer 4: Scattered shrapnel & falling debris micro-impacts (direct LOS only)
    if (!occluded && spatial.gain > 0.14) {
      for (let d = 0; d < 5; d++) {
        const delay = 0.14 + d * 0.12 + Math.random() * 0.08;
        const deb = this.ctx.createBufferSource();
        deb.buffer = this.noiseBuffer;
        const debBp = this.ctx.createBiquadFilter();
        debBp.type = 'bandpass';
        debBp.frequency.value = 1100 + Math.random() * 1900;
        debBp.Q.value = 1.4;
        const debPan = this.ctx.createStereoPanner();
        debPan.pan.value = Math.max(-0.95, Math.min(0.95, spatial.pan + (Math.random() - 0.5) * 0.7));
        const debG = this.ctx.createGain();
        debG.gain.setValueAtTime(spatial.gain * (0.24 - d * 0.03), now + delay);
        debG.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.08);
        deb.connect(debBp);
        debBp.connect(debG);
        debG.connect(debPan);
        debPan.connect(this.compressor);
        deb.start(now + delay);
        deb.stop(now + delay + 0.09);
      }
    }

    // Rumble secundário: reflexões graves a rolar pela rua/túnel
    const rumble = this.ctx.createOscillator();
    const rumbleEnv = this.ctx.createGain();
    rumble.type = 'sine';
    rumble.frequency.setValueAtTime(54, now + 0.12);
    rumble.frequency.exponentialRampToValueAtTime(26, now + 1.5);
    rumbleEnv.gain.setValueAtTime(0.0001, now + 0.12);
    rumbleEnv.gain.linearRampToValueAtTime(occluded ? 0.5 : 0.38, now + 0.3);
    rumbleEnv.gain.exponentialRampToValueAtTime(0.001, now + 1.55);
    rumble.connect(rumbleEnv);
    rumbleEnv.connect(filter);
    rumble.start(now + 0.12);
    rumble.stop(now + 1.6);

    // Layer 5: Subtle concussive ear-ringing only when direct line of sight (< 9.5m)
    if (!occluded && spatial.dist < 9.5) {
      const ringStrength = (1 - spatial.dist / 9.5) * 0.055;
      const ring = this.ctx.createOscillator();
      const rg = this.ctx.createGain();
      ring.type = 'sine';
      ring.frequency.setValueAtTime(3450, now + 0.06);
      rg.gain.setValueAtTime(ringStrength, now + 0.06);
      rg.gain.exponentialRampToValueAtTime(0.0005, now + 1.05);
      ring.connect(rg);
      rg.connect(this.compressor);
      ring.start(now + 0.06);
      ring.stop(now + 1.1);
    }
  }

  /** Whoosh de lançamento da bazuca (espacial, com oclusão). */
  playRocketLaunch(sourcePos: Vec3, isLocalPlayer: boolean, occluded = false): void {
    this.playGunshot('bazuca', sourcePos, isLocalPlayer, false, occluded);
  }

  /**
   * Explosão do foguete: mais grave e curta que a granada, com estilhaços
   * metálicos — distingue-se da granada sem tapar o resto do som.
   */
  playRocketExplosion(sourcePos: Vec3, occluded = false): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer || this.muted) return;
    const spatial = this.computeSpatial(sourcePos, 150, occluded);
    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = occluded ? Math.min(spatial.cutoffHz, 560) : Math.min(spatial.cutoffHz, 2600);
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = spatial.pan;
    const gain = this.ctx.createGain();
    gain.gain.value = Math.max(0.16, spatial.gain * (occluded ? 0.7 : 1.2));
    filter.connect(panner);
    panner.connect(gain);
    gain.connect(this.compressor);
    if (this.echoDelay) {
      const echoG = this.ctx.createGain();
      echoG.gain.value = Math.max(0.1, spatial.gain) * (occluded ? 0.7 : 0.55);
      panner.connect(echoG);
      echoG.connect(this.echoDelay);
    }
    if (this.roomDelay) {
      const roomG = this.ctx.createGain();
      roomG.gain.value = Math.max(0.08, spatial.gain) * (this.inEnclosedSpace ? 0.55 : 0.2);
      panner.connect(roomG);
      roomG.connect(this.roomDelay);
    }
    // Estouro inicial + sub grave profundo
    const crack = this.ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const crackHp = this.ctx.createBiquadFilter();
    crackHp.type = 'highpass';
    crackHp.frequency.value = occluded ? 240 : 520;
    const crackEnv = this.ctx.createGain();
    crackEnv.gain.setValueAtTime(occluded ? 0.2 : 1.0, now);
    crackEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    crack.connect(crackHp);
    crackHp.connect(crackEnv);
    crackEnv.connect(filter);
    crack.start(now);
    crack.stop(now + 0.14);
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(occluded ? 82 : 96, now);
    sub.frequency.exponentialRampToValueAtTime(16, now + 0.95);
    const sEnv = this.ctx.createGain();
    sEnv.gain.setValueAtTime(occluded ? 1.0 : 1.3, now);
    sEnv.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    sub.connect(sEnv);
    sEnv.connect(filter);
    sub.start(now);
    sub.stop(now + 1.05);
    // Rugido da bola de fogo (mais curto que o da granada)
    const roar = this.ctx.createBufferSource();
    roar.buffer = this.noiseBuffer;
    const roarLp = this.ctx.createBiquadFilter();
    roarLp.type = 'lowpass';
    roarLp.frequency.setValueAtTime(occluded ? 480 : 1150, now);
    roarLp.frequency.exponentialRampToValueAtTime(120, now + 1.05);
    const nEnv = this.ctx.createGain();
    nEnv.gain.setValueAtTime(0.12, now);
    nEnv.gain.linearRampToValueAtTime(occluded ? 0.55 : 1.05, now + 0.03);
    nEnv.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
    roar.connect(roarLp);
    roarLp.connect(nEnv);
    nEnv.connect(filter);
    roar.start(now);
    roar.stop(now + 1.15);
    // Estilhaços metálicos a cair (só com linha de vista)
    if (!occluded && spatial.gain > 0.12) {
      for (let d = 0; d < 4; d++) {
        const delay = 0.18 + d * 0.16 + Math.random() * 0.07;
        this.scheduleClick(delay, 1900 + Math.random() * 1600, 900, 0.05, spatial.gain * 0.1, 'triangle');
      }
    }
  }

  playSmokeDeploy(sourcePos: Vec3): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer || this.muted) return;
    const spatial = this.computeSpatial(sourcePos, 90);
    if (spatial.gain <= 0.03) return;
    const now = this.ctx.currentTime;

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = spatial.pan;
    panner.connect(this.compressor);

    // Canister cap pop
    const pop = this.ctx.createOscillator();
    const pg = this.ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(420, now);
    pop.frequency.exponentialRampToValueAtTime(105, now + 0.09);
    pg.gain.setValueAtTime(spatial.gain * 0.54, now);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    pop.connect(pg);
    pg.connect(panner);
    pop.start(now);
    pop.stop(now + 0.12);

    // Pressurized gas jet hiss (~2.2s)
    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3600, now);
    bp.frequency.exponentialRampToValueAtTime(1350, now + 1.9);
    bp.Q.value = 0.75;
    const hg = this.ctx.createGain();
    hg.gain.setValueAtTime(0.01, now);
    hg.gain.linearRampToValueAtTime(spatial.gain * 0.48, now + 0.07);
    hg.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
    hiss.connect(bp);
    bp.connect(hg);
    hg.connect(panner);
    hiss.start(now);
    hiss.stop(now + 2.05);
  }

  playRadioChirp(isAlly: boolean): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    // Abertura de canal: bip duplo aliado / simples grave inimigo + estática
    this.scheduleClick(0, isAlly ? 1180 : 780, isAlly ? 1420 : 660, 0.032, 0.06, 'sine');
    this.scheduleClick(0.045, isAlly ? 1420 : 660, isAlly ? 1180 : 780, 0.028, 0.045, 'sine');
    if (isAlly) this.scheduleClick(0.09, 1560, 1560, 0.024, 0.035, 'sine');
    this.noiseAt(0, 0.05, 0.028, 'bandpass', 2400, 1600, 1.8);
    const squelch = this.ctx.createBufferSource();
    squelch.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2100;
    bp.Q.value = 2.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.03, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    squelch.connect(bp);
    bp.connect(g);
    g.connect(this.compressor);
    squelch.start(now + 0.02);
    squelch.stop(now + 0.07);
  }

  playHitMarker(headshot: boolean): void {
    if (!this.ctx || !this.compressor || this.muted) return;
    // Tactile kevlar/flesh thump + unmistakable CS:GO-style hit / headshot dink
    this.scheduleClick(0, headshot ? 210 : 175, 68, 0.045, 0.16, 'triangle');
    this.scheduleClick(0, headshot ? 1680 : 960, headshot ? 2420 : 620, 0.068, 0.26, 'sine');
    if (headshot) {
      this.scheduleClick(0.032, 2240, 2950, 0.085, 0.24, 'triangle');
    }
  }

  playKillConfirm(streak: number): void {
    if (!this.ctx || !this.compressor || this.muted) return;
    const base = 520 + Math.min(4, streak) * 90;
    this.scheduleClick(0, 120, 55, 0.09, 0.22, 'sine'); // tick grave de confirmação
    this.scheduleClick(0, base, base * 1.25, 0.09, 0.18, 'sine');
    this.scheduleClick(0.07, base * 1.25, base * 1.5, 0.12, 0.2, 'triangle');
    this.scheduleClick(0.14, base * 2, base * 2.4, 0.14, 0.07, 'sine'); // brilho final
  }

  playMedkitPickup(): void {
    if (!this.ctx || !this.compressor || this.muted) return;
    this.scheduleClick(0, 523.25, 659.25, 0.11, 0.22, 'sine');
    this.scheduleClick(0.09, 659.25, 783.99, 0.16, 0.24, 'sine');
    this.scheduleClick(0.18, 783.99, 1046.5, 0.22, 0.18, 'triangle');
  }

  playMysteryChestOpen(): void {
    if (!this.ctx || !this.compressor || this.muted) return;
    // Metallic chest unlatch + ascending golden treasure arpeggio
    this.scheduleClick(0, 420, 880, 0.07, 0.22, 'square');
    this.scheduleClick(0.07, 587.33, 659.25, 0.14, 0.22, 'triangle');
    this.scheduleClick(0.15, 783.99, 880.0, 0.16, 0.24, 'sine');
    this.scheduleClick(0.24, 1046.5, 1174.66, 0.24, 0.25, 'sine');
    this.scheduleClick(0.34, 1318.5, 1567.98, 0.28, 0.18, 'triangle');
  }

  playExhaustedBreath(): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const exhale = this.ctx.createBufferSource();
    exhale.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(720, now);
    bp.frequency.exponentialRampToValueAtTime(280, now + 0.48);
    bp.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    exhale.connect(bp);
    bp.connect(g);
    g.connect(this.compressor);
    exhale.start(now);
    exhale.stop(now + 0.54);
  }

  playWasted(): void {
    if (!this.ctx || !this.compressor || this.muted) return;
    // Deep GTA-style low bass drop + heartbeat
    this.scheduleClick(0, 110, 28, 0.75, 0.55, 'sawtooth');
    this.scheduleClick(0.04, 72, 34, 0.45, 0.45, 'sine');
    this.scheduleClick(0.55, 68, 36, 0.22, 0.28, 'sine');
    this.scheduleClick(1.15, 64, 34, 0.22, 0.24, 'sine');
  }

  playCsGoDeath(): void {
    if (!this.ctx || !this.compressor || this.muted) return;
    const now = this.ctx.currentTime;
    // CS:GO style death: heavy body drop thud + tactical radio flatline beep
    this.scheduleClick(0, 140, 42, 0.35, 0.42, 'sawtooth');
    this.scheduleClick(0.06, 95, 30, 0.28, 0.35, 'triangle');
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(980, now + 0.15);
    g.gain.setValueAtTime(0.04, now + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.65);
    osc.connect(g);
    g.connect(this.compressor);
    osc.start(now + 0.15);
    osc.stop(now + 0.7);
  }

  playPlayerHurt(): void {
    if (!this.ctx || !this.compressor || this.muted) return;
    this.scheduleClick(0, 155, 60, 0.14, 0.26, 'sawtooth');
    this.scheduleClick(0, 82, 44, 0.2, 0.3, 'sine'); // impacto no colete
    this.scheduleClick(0.05, 640, 380, 0.06, 0.08, 'triangle');
    this.noiseAt(0, 0.07, 0.12, 'bandpass', 900, 420, 1.0); // pancada no tecido/colete
    this.scheduleClick(0.16, 66, 40, 0.14, 0.16, 'sine'); // batimento de alerta
  }

  // ---------------------------------------------------------------------------
  // UI (clique / compra / erro) — síntese curta e limpa sobre a música
  // ---------------------------------------------------------------------------

  playUiClick(): void {
    if (!this.ctx || !this.compressor || this.muted) return;
    this.scheduleClick(0, 1650, 1250, 0.035, 0.09, 'sine');
    this.noiseAt(0, 0.02, 0.03, 'highpass', 4200);
  }

  playUiBack(): void {
    if (!this.ctx || !this.compressor || this.muted) return;
    this.scheduleClick(0, 980, 720, 0.05, 0.09, 'triangle');
    this.noiseAt(0, 0.025, 0.025, 'bandpass', 2200, 1400, 1.4);
  }

  playUiPurchase(): void {
    if (!this.ctx || !this.compressor || this.muted) return;
    // Confirmação grave + moedas sintetizadas (dois parciais inarmónicos)
    this.scheduleClick(0, 180, 90, 0.09, 0.16, 'sine');
    this.scheduleClick(0.02, 2093, 2093, 0.14, 0.09, 'sine');
    this.scheduleClick(0.02, 2637, 2637, 0.1, 0.05, 'sine');
    this.scheduleClick(0.11, 2637, 2637, 0.2, 0.1, 'sine');
    this.scheduleClick(0.11, 3520, 3520, 0.14, 0.045, 'sine');
  }

  playUiError(): void {
    if (!this.ctx || !this.compressor || this.muted) return;
    this.scheduleClick(0, 220, 196, 0.09, 0.14, 'square');
    this.scheduleClick(0.11, 196, 165, 0.13, 0.14, 'square');
    this.noiseAt(0, 0.05, 0.03, 'lowpass', 900, 500);
  }

  // Rádio: só mensagens escritas no HUD + bip/estática leves
  // (playRadioChirp). As vozes TTS foram removidas a pedido do João.

  dispose(): void {
    if (this.menuMusicTimer !== null) {
      window.clearInterval(this.menuMusicTimer);
      this.menuMusicTimer = null;
    }
    if (this.ambientTimer !== null) {
      window.clearTimeout(this.ambientTimer);
      this.ambientTimer = null;
    }
    try {
      this.ambientSource?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.ambientSource = null;
  }
}
