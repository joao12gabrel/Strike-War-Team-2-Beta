import React, { useEffect, useRef, useState } from 'react';
import type { GrenadeType, StanceType, WeaponId } from '../game/types';

/** Vibração curta e discreta ao tocar (só onde o aparelho suporta). */
/** Captura do ponteiro sem rebentar se o dedo já saiu (corrida rara). */
const capturePointer = (e: React.PointerEvent<HTMLElement>) => {
  try {
    capturePointer(e);
  } catch {
    /* sem captura: pointerup/cancel no próprio botão continuam a valer */
  }
};

const tapHaptic = (ms = 8) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* sem suporte: feedback visual continua */
  }
};

/** Soma os eventos coalescidos do dedo (120 Hz) num delta único e suave. */
const coalescedDelta = (
  e: React.PointerEvent,
  last: { x: number; y: number },
): { dx: number; dy: number } => {
  const native = e.nativeEvent as PointerEvent;
  const events =
    typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
  if (events.length > 1) {
    let dx = 0;
    let dy = 0;
    let px = last.x;
    let py = last.y;
    for (const ev of events) {
      dx += ev.clientX - px;
      dy += ev.clientY - py;
      px = ev.clientX;
      py = ev.clientY;
    }
    return rotateDelta(dx, dy);
  }
  return rotateDelta(e.clientX - last.x, e.clientY - last.y);
};

/** Tela cheia rodada 90° dentro do espaço: converte deltas do dedo
 *  (eixos físicos do ecrã) para os eixos do jogo horizontal. */
const isRotatedLandscape = () =>
  typeof document !== 'undefined' && document.body.dataset.rotatedLandscape === '1';
const rotateDelta = (dx: number, dy: number): { dx: number; dy: number } =>
  isRotatedLandscape() ? { dx: dy, dy: -dx } : { dx, dy };

/** Ponto físico -> coordenadas locais da zona do joystick (rodado ou não). */
const toZoneLocal = (clientX: number, clientY: number, rect: DOMRect): { x: number; y: number } => {
  if (!isRotatedLandscape()) return { x: clientX - rect.left, y: clientY - rect.top };
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  return { x: rect.height / 2 + (clientY - cy), y: rect.width / 2 - (clientX - cx) };
};

interface MobileTouchControlsProps {
  visible: boolean;
  adsActive: boolean;
  stance: StanceType;
  grenadeType: GrenadeType;
  grenadeCharging: boolean;
  fragGrenades: number;
  smokeGrenades: number;
  staminaExhausted?: boolean;
  staminaCooldownRemaining?: number;
  onJoystickMove: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onFireChange: (active: boolean) => void;
  onSetAds: (active: boolean) => void;
  onToggleCrouch: () => void;
  onJump: () => void;
  onReload: () => void;
  onOpenWeapons: () => void;
  onGrenadeStart: (type?: GrenadeType) => void;
  onGrenadeRelease: () => void;
  canCover?: boolean;
  inCover?: boolean;
  interactPrompt?: string | null;
  adsZoom?: number;
  weaponId?: WeaponId;
  onToggleCover?: () => void;
  onInteract?: () => void;
  onAdjustZoom?: (steps: number) => void;
}

export const MobileTouchControls: React.FC<MobileTouchControlsProps> = ({
  visible,
  adsActive,
  stance,
  grenadeType,
  grenadeCharging,
  fragGrenades,
  smokeGrenades,
  staminaExhausted = false,
  staminaCooldownRemaining = 0,
  onJoystickMove,
  onLookDelta,
  onFireChange,
  onSetAds,
  onToggleCrouch,
  onJump,
  onReload,
  onOpenWeapons,
  onGrenadeStart,
  onGrenadeRelease,
  canCover = false,
  inCover = false,
  interactPrompt = null,
  adsZoom = 1,
  weaponId,
  onToggleCover,
  onInteract,
  onAdjustZoom,
}) => {
  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const joyZoneRect = useRef<DOMRect | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Smart MIRAR (Tap toggles lock; Hold & Drag aims and cleanly releases ADS on finger lift)
  const adsPointerId = useRef<number | null>(null);
  const adsDownState = useRef<{ time: number; startX: number; startY: number; lastX: number; lastY: number; wasAds: boolean; moved: boolean }>({
    time: 0,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    wasAds: false,
    moved: false,
  });

  // Fire pointer drag-aim tracking
  const firePointerId = useRef<number | null>(null);
  const fireLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const grenadePointerId = useRef<number | null>(null);

  const [floatingCenter, setFloatingCenter] = useState<{ x: number; y: number } | null>(null);
  const [knobPos, setKnobPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joySprinting, setJoySprinting] = useState(false);
  const [firePressed, setFirePressed] = useState(false);

  // Callbacks mais recentes para o reset poder correr em efeitos/listeners
  // sem re-registar nada a cada render (a App passa closures novas).
  const callbacksRef = useRef({ onJoystickMove, onFireChange, onSetAds, onGrenadeRelease });
  callbacksRef.current = { onJoystickMove, onFireChange, onSetAds, onGrenadeRelease };

  /**
   * Liberta TODO o input tátil em curso. Sem isto, esconder os controlos
   * (pausa, roda de armas, placar, troca para rato) com um dedo ainda no
   * ecrã desmontava os botões mas deixava os pointerIds presos nos refs:
   * o joystick/disparo/mira ficavam "ligados" no motor e, ao voltar, o
   * primeiro dedo novo era ignorado porque o id antigo nunca saiu.
   * `releaseGrenade=false` no blur: aí o motor já cancela a carga sem
   * atirar; chamar release aqui podia atirar a granada ao sair da app.
   */
  const resetAllTouchInput = (releaseGrenade: boolean) => {
    const cb = callbacksRef.current;
    const hadJoy = joyPointerId.current !== null;
    const hadFire = firePointerId.current !== null;
    const hadGrenade = grenadePointerId.current !== null;
    joyPointerId.current = null;
    lookPointerId.current = null;
    adsPointerId.current = null;
    firePointerId.current = null;
    grenadePointerId.current = null;
    setFloatingCenter(null);
    setKnobPos({ x: 0, y: 0 });
    setJoySprinting(false);
    setFirePressed(false);
    if (hadJoy) cb.onJoystickMove(0, 0);
    if (hadFire) cb.onFireChange(false);
    // Mira também quando estava travada por toque (sem dedo no botão):
    // esconder os controlos não pode deixar o ADS ligado ao regressar.
    cb.onSetAds(false);
    if (hadGrenade && releaseGrenade) cb.onGrenadeRelease();
  };
  const resetRef = useRef(resetAllTouchInput);
  resetRef.current = resetAllTouchInput;

  // Esconder (pausa/roda/placar/rato) ou desmontar: libertar tudo.
  // Na pausa a App desliga a mira ANTES de mudar de fase (em pausa o
  // motor ignora setAds); aqui o resto fica limpo na mesma.
  useEffect(() => {
    if (!visible) resetRef.current(true);
  }, [visible]);
  useEffect(() => () => resetRef.current(true), []);

  // Blur / app em segundo plano / gesto do sistema: os pointerup podem
  // nunca chegar. Limpar refs e estado visual para o regresso começar
  // do zero (o motor cancela fogo/joystick/granada no seu onBlur).
  useEffect(() => {
    const onBlur = () => resetRef.current(false);
    const onVisibility = () => {
      if (document.hidden) resetRef.current(false);
    };
    window.addEventListener('blur', onBlur);
    window.addEventListener('pagehide', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pagehide', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  if (!visible) return null;

  const maxRadius = 42;

  // Dynamic Floating Joystick anywhere on the left half of the screen
  const handleJoyZoneDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== null) return;
    e.stopPropagation();
    capturePointer(e);
    const rect = e.currentTarget.getBoundingClientRect();
    joyZoneRect.current = rect;
    joyPointerId.current = e.pointerId;
    // Origem afastada das bordas: o anel inteiro fica dentro da zona,
    // sem ficar por baixo do painel de vida nem cortado no ecrã.
    // Coordenadas locais da zona (válidas também rodado 90°).
    const margin = 58;
    const local = toZoneLocal(e.clientX, e.clientY, rect);
    const zoneW = isRotatedLandscape() ? rect.height : rect.width;
    const zoneH = isRotatedLandscape() ? rect.width : rect.height;
    const ox = Math.min(Math.max(local.x, margin), Math.max(margin, zoneW - margin));
    const oy = Math.min(Math.max(local.y, margin), Math.max(margin, zoneH - margin));
    joyOrigin.current = { x: ox, y: oy };
    setFloatingCenter({ x: ox, y: oy });
    setKnobPos({ x: 0, y: 0 });
    setJoySprinting(false);
    onJoystickMove(0, 0);
  };

  const handleJoyZoneMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    const rect0 = joyZoneRect.current;
    const localPt = rect0 ? toZoneLocal(e.clientX, e.clientY, rect0) : { x: e.clientX, y: e.clientY };
    let dx = localPt.x - joyOrigin.current.x;
    let dy = localPt.y - joyOrigin.current.y;
    let dist = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    // Joystick flutuante que segue o polegar: arrastar para lá do raio
    // desloca a origem em vez de o dedo "sair" do joystick.
    if (dist > maxRadius) {
      const excess = dist - maxRadius;
      joyOrigin.current = {
        x: joyOrigin.current.x + Math.cos(angle) * excess,
        y: joyOrigin.current.y + Math.sin(angle) * excess,
      };
      setFloatingCenter({ x: joyOrigin.current.x, y: joyOrigin.current.y });
      dx = localPt.x - joyOrigin.current.x;
      dy = localPt.y - joyOrigin.current.y;
      dist = Math.hypot(dx, dy);
    }
    const clamped = Math.min(maxRadius, dist);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    setKnobPos({ x: kx, y: ky });
    const rawMag = clamped / maxRadius;
    if (rawMag < 0.1) {
      setJoySprinting(false);
      onJoystickMove(0, 0);
      return;
    }
    // Curva fina em baixo (andar devagar/preciso) e cheia em cima
    // (correr sem ter de esmagar o polegar contra a borda).
    const t = (rawMag - 0.1) / 0.9;
    const boostedMag = Math.min(1, Math.pow(t, 1.15) * 1.12);
    const nx = Math.cos(angle) * boostedMag;
    const ny = Math.sin(angle) * boostedMag;
    setJoySprinting(boostedMag > 0.78);
    onJoystickMove(nx, ny);
  };

  const handleJoyZoneUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    joyPointerId.current = null;
    setFloatingCenter(null);
    setKnobPos({ x: 0, y: 0 });
    setJoySprinting(false);
    onJoystickMove(0, 0);
  };

  // Free look surface on right/upper screen
  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    lookPointerId.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
    capturePointer(e);
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const { dx, dy } = coalescedDelta(e, lookLast.current);
    lookLast.current = { x: e.clientX, y: e.clientY };
    onLookDelta(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
  };

  // Smart MIRAR handlers
  const handleAdsDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (adsPointerId.current !== null) return;
    e.stopPropagation();
    capturePointer(e);
    adsPointerId.current = e.pointerId;
    adsDownState.current = {
      time: performance.now(),
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      wasAds: adsActive,
      moved: false,
    };
    tapHaptic(8);
    if (!adsActive) {
      onSetAds(true);
    }
  };

  const handleAdsMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (adsPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    const st = adsDownState.current;
    const { dx, dy } = coalescedDelta(e, { x: st.lastX, y: st.lastY });
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    if (Math.hypot(e.clientX - st.startX, e.clientY - st.startY) > 6) {
      st.moved = true;
    }
    if (st.moved) {
      onLookDelta(dx, dy);
    }
  };

  const handleAdsUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (adsPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    adsPointerId.current = null;
    const st = adsDownState.current;
    const heldMs = performance.now() - st.time;
    if (st.moved || heldMs >= 240) {
      onSetAds(false);
    } else if (st.wasAds) {
      onSetAds(false);
    } else {
      onSetAds(true);
    }
  };

  const handleAdsCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (adsPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    adsPointerId.current = null;
    onSetAds(false);
  };

  // Fire button with thumb micro-aiming while firing
  const handleFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerId.current !== null) return;
    e.stopPropagation();
    capturePointer(e);
    firePointerId.current = e.pointerId;
    fireLast.current = { x: e.clientX, y: e.clientY };
    tapHaptic(6);
    setFirePressed(true);
    onFireChange(true);
  };

  const handleFireMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    const { dx, dy } = coalescedDelta(e, fireLast.current);
    fireLast.current = { x: e.clientX, y: e.clientY };
    onLookDelta(dx, dy);
  };

  const handleFireUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    firePointerId.current = null;
    setFirePressed(false);
    onFireChange(false);
  };

  const handleGrenadeDown = (type: GrenadeType, count: number) => (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (count <= 0 || grenadePointerId.current !== null) return;
    capturePointer(e);
    grenadePointerId.current = e.pointerId;
    tapHaptic(10);
    onGrenadeStart(type);
  };
  const handleGrenadeUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (grenadePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    grenadePointerId.current = null;
    onGrenadeRelease();
  };

  return (
    <div className="absolute inset-0 pointer-events-none z-20 select-none" onContextMenu={(e) => e.preventDefault()}>
      {/* Dynamic Floating Joystick Zone (restricted strictly to bottom-left corner) */}
      <div
        className="absolute left-0 bottom-0 w-[42%] h-[56%] short:w-[36%] short:h-[82%] pointer-events-auto touch-control"
        onPointerDown={handleJoyZoneDown}
        onPointerMove={handleJoyZoneMove}
        onPointerUp={handleJoyZoneUp}
        onPointerCancel={handleJoyZoneUp}
        onLostPointerCapture={handleJoyZoneUp}
        aria-label="Zona do joystick de movimento"
      >
        {/* Dynamic Floating Ring (under thumb when pressed, or clean bottom-left idle hint) */}
        <div
          style={
            floatingCenter
              ? {
                  left: `${floatingCenter.x}px`,
                  top: `${floatingCenter.y}px`,
                  transform: 'translate(-50%, -50%)',
                }
              : undefined
          }
          className={`pointer-events-none ${
            floatingCenter
              ? 'absolute'
              : 'absolute left-4 bottom-6 short:left-[142px] short:bottom-2 compact:left-3 compact:bottom-3 short:compact:left-[120px] short:compact:bottom-1.5 opacity-80'
          } w-28 h-28 short:w-24 short:h-24 compact:w-24 compact:h-24 short:compact:w-[88px] short:compact:h-[88px] rounded-full border-2 flex items-center justify-center ${
            staminaExhausted
              ? 'border-red-400/80 bg-red-950/35'
              : joySprinting
                ? 'border-amber-400/95 bg-amber-500/15'
                : 'border-white/30 bg-[#0e121b]/65'
          }`}
        >
          <div className="absolute inset-2 rounded-full border border-dashed border-white/15 pointer-events-none" />
          <div
            className={`w-[52px] h-[52px] short:w-11 short:h-11 compact:w-11 compact:h-11 rounded-full border shadow-md pointer-events-none ${
              staminaExhausted
                ? 'bg-red-400/70 border-red-200'
                : joySprinting
                  ? 'bg-amber-400/95 border-amber-100'
                  : 'bg-white/30 border-white/70'
            }`}
            style={{ transform: `translate(${knobPos.x}px, ${knobPos.y}px)` }}
          />
          {staminaExhausted ? (
            <span className="absolute -top-5 text-[9px] font-bold tracking-wider text-red-300 hud-text-shadow whitespace-nowrap">
              DESCANSO {Math.max(1, Math.ceil(staminaCooldownRemaining))}S
            </span>
          ) : (
            joySprinting && (
              <span className="absolute -top-5 text-[9px] font-bold tracking-wider text-amber-300 hud-text-shadow">
                CORRER
              </span>
            )
          )}
        </div>
      </div>

      {/* Free look Swipe Surface across right side and upper-left screen (leaving top bar free for buttons) */}
      <div
        className="absolute left-[42%] right-0 top-14 bottom-0 short:top-10 short:left-[36%] pointer-events-auto touch-control"
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        onLostPointerCapture={handleLookUp}
        aria-hidden="true"
      />

      {/* COBERTURA contextual: só aparece perto de parede/caixa/carro
          onde dá para esconder (canCover) ou já em cobertura (SAIR).
          Longe de cobertura não atrapalha o HUD. */}
      {(canCover || inCover) && (
        <div className="cover-pop absolute left-2 bottom-[252px] short:left-[142px] short:bottom-[106px] compact:left-1.5 compact:bottom-[228px] short:compact:left-[120px] short:compact:bottom-[96px] pointer-events-auto">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              tapHaptic(8);
              onToggleCover?.();
            }}
            aria-label={inCover ? 'Sair da cobertura' : 'Encostar à cobertura estilo GTA'}
            className={`touch-control h-12 min-w-[92px] short:h-11 short:min-w-[84px] compact:h-11 compact:min-w-[84px] compact:text-[9.5px] px-3 rounded-full border text-[10.5px] font-extrabold shadow-lg active:scale-90 active:brightness-125 transition-transform duration-75 ${
              inCover
                ? 'bg-emerald-500/90 border-emerald-200 text-black'
                : 'bg-[#121622]/92 border-emerald-400/90 text-emerald-200'
            }`}
          >
            {inCover ? 'SAIR COB.' : 'COBERTURA'}
          </button>
        </div>
      )}

      {/* Abrir caixa mistério: só aparece ao alcance, sem tapar a mira */}
      {interactPrompt && (
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            tapHaptic(8);
            onInteract?.();
          }}
          className="touch-control absolute left-1/2 -translate-x-1/2 bottom-[168px] short:bottom-[92px] pointer-events-auto h-[52px] px-6 rounded-full border-2 border-amber-300 bg-amber-500/90 text-black text-[12px] font-extrabold shadow-lg active:scale-90 active:brightness-125 transition-transform duration-75"
        >
          ABRIR CAIXA MISTÉRIO
        </button>
      )}

      {/* Zoom da mira +/- no bordo direito, longe do centro */}
      {/* short: 17% para não sobrepor a pilha de ação na altura útil do
          horizontal rodado com área segura (~342px) */}
      {adsActive && (<div className="absolute right-2 top-[38%] short:top-[17%] compact:right-1.5 compact:top-[36%] short:compact:top-[11%] flex flex-col items-center gap-1 short:gap-0.5 pointer-events-auto">
        <button
          type="button"
          aria-label="Aumentar zoom da mira"
          onPointerDown={(e) => {
            e.stopPropagation();
            tapHaptic(8);
            onAdjustZoom?.(1);
          }}
          className="touch-control w-11 h-11 short:w-10 short:h-10 compact:w-10 compact:h-10 rounded-full border border-white/30 bg-[#10141e]/85 text-[16px] font-extrabold text-slate-100 active:scale-90 active:brightness-125 transition-transform duration-75"
        >
          +
        </button>
        <span className="text-[9px] font-bold text-slate-200 hud-text-shadow">{adsZoom.toFixed(1)}x</span>
        <button
          type="button"
          aria-label="Diminuir zoom da mira"
          onPointerDown={(e) => {
            e.stopPropagation();
            tapHaptic(8);
            onAdjustZoom?.(-1);
          }}
          className="touch-control w-11 h-11 short:w-10 short:h-10 compact:w-10 compact:h-10 rounded-full border border-white/30 bg-[#10141e]/85 text-[16px] font-extrabold text-slate-100 active:scale-90 active:brightness-125 transition-transform duration-75"
        >
          −
        </button>
      </div>)}

      {/* Right Side: Ergonomic Action Stack (never overlapping top-right WeaponReadout) */}
      <div className="absolute right-2.5 bottom-5 short:right-2 short:bottom-2 compact:right-1.5 compact:bottom-2 flex flex-col items-end gap-2 compact:gap-1.5 pointer-events-auto">
        {/* Top utility row: ARMAS, FRAG & FUMO */}
        <div className="flex items-center gap-2 short:gap-1.5">
          <button
            type="button"
            onPointerDown={(e) => {
            e.stopPropagation();
            tapHaptic(8);
            onOpenWeapons();
          }}
            className="touch-control w-[52px] h-[52px] short:w-11 short:h-11 compact:w-11 compact:h-11 rounded-full border border-white/30 bg-[#10141e]/85 text-[10.5px] short:text-[9.5px] font-bold text-slate-100 active:scale-90 active:brightness-125 transition-transform duration-75"
          >
            ARMAS
          </button>
          <button
            type="button"
            disabled={fragGrenades <= 0}
            onPointerDown={handleGrenadeDown('frag', fragGrenades)}
            onPointerUp={handleGrenadeUp}
            onPointerCancel={handleGrenadeUp}
            onLostPointerCapture={handleGrenadeUp}
            className={`relative touch-control w-[52px] h-[52px] short:w-11 short:h-11 compact:w-11 compact:h-11 rounded-full border text-[10px] short:text-[9px] font-bold active:scale-90 active:brightness-125 transition-transform duration-75 ${
              fragGrenades <= 0
                ? 'border-white/10 bg-[#10141e]/50 text-slate-500 opacity-60'
                : grenadeCharging && grenadeType === 'frag'
                  ? 'bg-red-500 border-red-200 text-white'
                  : 'border-red-400/50 bg-[#10141e]/85 text-red-200'
            }`}
          >
            <span>FRAG</span>
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[9px] font-extrabold flex items-center justify-center border border-black/40">
              {fragGrenades}
            </span>
          </button>
          <button
            type="button"
            disabled={smokeGrenades <= 0}
            onPointerDown={handleGrenadeDown('smoke', smokeGrenades)}
            onPointerUp={handleGrenadeUp}
            onPointerCancel={handleGrenadeUp}
            onLostPointerCapture={handleGrenadeUp}
            className={`relative touch-control w-[52px] h-[52px] short:w-11 short:h-11 compact:w-11 compact:h-11 rounded-full border text-[10px] short:text-[9px] font-bold active:scale-90 active:brightness-125 transition-transform duration-75 ${
              smokeGrenades <= 0
                ? 'border-white/10 bg-[#10141e]/50 text-slate-500 opacity-60'
                : grenadeCharging && grenadeType === 'smoke'
                  ? 'bg-slate-200 border-white text-black'
                  : 'border-slate-300/45 bg-[#10141e]/85 text-slate-200'
            }`}
          >
            <span>FUMO</span>
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-sky-600 text-white text-[9px] font-extrabold flex items-center justify-center border border-black/40">
              {smokeGrenades}
            </span>
          </button>
        </div>

        {/* Middle tactical row: MIRAR (Tap/Hold+Drag), RECARR., SALTO */}
        <div className="flex items-center gap-2 short:gap-1.5">
          <button
            type="button"
            onPointerDown={handleAdsDown}
            onPointerMove={handleAdsMove}
            onPointerUp={handleAdsUp}
            onPointerCancel={handleAdsCancel}
            onLostPointerCapture={handleAdsCancel}
            className={`touch-control w-[52px] h-[52px] short:w-11 short:h-11 compact:w-11 compact:h-11 rounded-full border text-[10px] short:text-[9px] font-bold active:scale-90 active:brightness-125 transition-transform duration-75 ${
              adsActive
                ? 'bg-amber-500 border-amber-200 text-black'
                : 'bg-[#10141e]/88 border-amber-400/75 text-amber-300'
            }`}
          >
            {weaponId === 'faca' ? 'PESADO' : 'MIRAR'}
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
            e.stopPropagation();
            tapHaptic(8);
            onReload();
          }}
            className="touch-control w-[52px] h-[52px] short:w-11 short:h-11 compact:w-11 compact:h-11 rounded-full border border-white/25 bg-[#10141e]/85 text-[9.5px] short:text-[8.5px] tracking-tight font-bold text-slate-100 active:scale-90 active:brightness-125 transition-transform duration-75"
          >
            {weaponId === 'faca' ? 'COSTAS☠' : 'RECARR.'}
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
            e.stopPropagation();
            tapHaptic(8);
            onJump();
          }}
            className="touch-control w-[52px] h-[52px] short:w-11 short:h-11 compact:w-11 compact:h-11 rounded-full border border-white/25 bg-[#10141e]/85 text-[9.5px] short:text-[8.5px] font-bold text-slate-100 active:scale-90 active:brightness-125 transition-transform duration-75"
          >
            SALTO
          </button>
        </div>

        {/* Bottom primary row: AGACHAR + big red DISPARAR (supports thumb drag-aiming) */}
        <div className="flex items-end gap-2 short:gap-1.5">
          <button
            type="button"
            onPointerDown={(e) => {
            e.stopPropagation();
            tapHaptic(8);
            onToggleCrouch();
          }}
            className={`touch-control w-[58px] h-[58px] short:w-[52px] short:h-[52px] compact:w-[50px] compact:h-[50px] rounded-full border text-[10px] short:text-[9px] tracking-tight font-bold active:scale-90 active:brightness-125 transition-transform duration-75 ${
              stance === 'crouching'
                ? 'bg-blue-600 border-blue-300 text-white'
                : 'bg-[#10141e]/88 border-blue-400/70 text-blue-200'
            }`}
          >
            AGACHAR
          </button>

          <button
            type="button"
            onPointerDown={handleFireDown}
            onPointerMove={handleFireMove}
            onPointerUp={handleFireUp}
            onPointerCancel={handleFireUp}
            onLostPointerCapture={handleFireUp}
            className={`touch-control w-20 h-20 short:w-[68px] short:h-[68px] compact:w-[68px] compact:h-[68px] short:compact:w-[62px] short:compact:h-[62px] rounded-full border-2 text-[11.5px] short:text-[10px] font-extrabold tracking-normal text-white shadow-lg transition-transform duration-75 ${
              firePressed
                ? 'border-red-100 bg-red-500 scale-90 ring-4 ring-red-400/40'
                : 'border-red-400/90 bg-red-700/80'
            }`}
          >
            {weaponId === 'faca' ? 'ATACAR' : 'DISPARAR'}
          </button>
        </div>
      </div>
    </div>
  );
};
