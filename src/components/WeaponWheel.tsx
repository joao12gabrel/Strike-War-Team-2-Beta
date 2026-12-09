import React, { useState } from 'react';
import { WEAPONS } from '../game/weapons';
import type { GrenadeType, WeaponId } from '../game/types';

interface WeaponWheelProps {
  open: boolean;
  activeWeapon: WeaponId;
  activeGrenade: GrenadeType;
  unlockedWeapons?: WeaponId[];
  fragGrenades?: number;
  smokeGrenades?: number;
  onSelect: (id: WeaponId) => void;
  onSelectGrenade: (type: GrenadeType) => void;
  onClose: () => void;
}

type WheelSlotId = WeaponId | GrenadeType;

interface WheelSlot {
  id: WheelSlotId;
  kind: 'weapon' | 'grenade';
  keyLabel: string;
  label: string;
  sublabel: string;
  ammoText: string;
  startDeg: number;
  endDeg: number;
}

const SECTOR_SPAN = 360 / 9;
const BASE_START = -90 - SECTOR_SPAN / 2;

const SLOTS: WheelSlot[] = [
  {
    id: 'vk7',
    kind: 'weapon',
    keyLabel: '1',
    label: 'VK-7',
    sublabel: 'Automática · 60 bal.',
    ammoText: `${WEAPONS.vk7.magSize} / ∞`,
    startDeg: BASE_START,
    endDeg: BASE_START + SECTOR_SPAN,
  },
  {
    id: 'm870',
    kind: 'weapon',
    keyLabel: '2',
    label: 'M870',
    sublabel: 'Caçadeira · 36 bal.',
    ammoText: `${WEAPONS.m870.magSize} / ∞`,
    startDeg: BASE_START + SECTOR_SPAN,
    endDeg: BASE_START + SECTOR_SPAN * 2,
  },
  {
    id: 'awpx',
    kind: 'weapon',
    keyLabel: '3',
    label: 'AWP-X',
    sublabel: 'Sniper · 30 bal.',
    ammoText: `${WEAPONS.awpx.magSize} / ∞`,
    startDeg: BASE_START + SECTOR_SPAN * 2,
    endDeg: BASE_START + SECTOR_SPAN * 3,
  },
  {
    id: 'mpx9',
    kind: 'weapon',
    keyLabel: '4',
    label: 'MPX-9',
    sublabel: 'SMG CQC · 45 bal.',
    ammoText: `${WEAPONS.mpx9.magSize} / ∞`,
    startDeg: BASE_START + SECTOR_SPAN * 3,
    endDeg: BASE_START + SECTOR_SPAN * 4,
  },
  {
    id: 'scarh',
    kind: 'weapon',
    keyLabel: '5',
    label: 'SCAR-H',
    sublabel: 'Carabina 7.62 · 32 bal.',
    ammoText: `${WEAPONS.scarh.magSize} / ∞`,
    startDeg: BASE_START + SECTOR_SPAN * 4,
    endDeg: BASE_START + SECTOR_SPAN * 5,
  },
  {
    id: 'bazuca',
    kind: 'weapon',
    keyLabel: '6',
    label: 'BAZUCA',
    sublabel: 'Lança-foguetes · 1+3/partida',
    ammoText: `${WEAPONS.bazuca.magSize} + ${WEAPONS.bazuca.reservePerMatch ?? 3}`,
    startDeg: BASE_START + SECTOR_SPAN * 5,
    endDeg: BASE_START + SECTOR_SPAN * 6,
  },
  {
    id: 'faca',
    kind: 'weapon',
    keyLabel: '7',
    label: 'FACA',
    sublabel: 'Grátis · Costas = abate',
    ammoText: '∞',
    startDeg: BASE_START + SECTOR_SPAN * 6,
    endDeg: BASE_START + SECTOR_SPAN * 7,
  },
  {
    id: 'frag',
    kind: 'grenade',
    keyLabel: 'G',
    label: 'FRAG',
    sublabel: 'Granada Explosiva',
    ammoText: '5',
    startDeg: BASE_START + SECTOR_SPAN * 7,
    endDeg: BASE_START + SECTOR_SPAN * 8,
  },
  {
    id: 'smoke',
    kind: 'grenade',
    keyLabel: 'T',
    label: 'FUMO',
    sublabel: 'Granada de Fumo',
    ammoText: '2',
    startDeg: BASE_START + SECTOR_SPAN * 8,
    endDeg: BASE_START + SECTOR_SPAN * 9,
  },
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeSectorPath(cx: number, cy: number, rInner: number, rOuter: number, startDeg: number, endDeg: number): string {
  const gap = 2.0;
  const s = startDeg + gap;
  const e = endDeg - gap;
  const p1 = polarToCartesian(cx, cy, rOuter, s);
  const p2 = polarToCartesian(cx, cy, rOuter, e);
  const p3 = polarToCartesian(cx, cy, rInner, e);
  const p4 = polarToCartesian(cx, cy, rInner, s);
  const large = e - s > 180 ? 1 : 0;
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 ${large} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 ${large} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

const SlotGlyph: React.FC<{ id: WheelSlotId }> = ({ id }) => {
  if (id === 'vk7') {
    return (
      <svg viewBox="0 0 64 24" className="w-11 h-4 fill-current">
        <rect x="6" y="8" width="34" height="5" rx="1" />
        <rect x="40" y="9" width="18" height="2.5" />
        <rect x="18" y="13" width="5" height="8" rx="1" transform="rotate(12 20 13)" />
        <rect x="2" y="8" width="7" height="7" rx="1" />
      </svg>
    );
  }
  if (id === 'm870') {
    return (
      <svg viewBox="0 0 64 24" className="w-11 h-4 fill-current">
        <rect x="14" y="8" width="24" height="5" rx="1" />
        <rect x="38" y="8.5" width="22" height="2.8" />
        <rect x="30" y="11.5" width="14" height="3" rx="1" />
        <polygon points="4,10 14,8 14,13 5,16" />
      </svg>
    );
  }
  if (id === 'awpx') {
    return (
      <svg viewBox="0 0 64 24" className="w-11 h-4 fill-current">
        <rect x="12" y="9" width="26" height="4.5" rx="1" />
        <rect x="38" y="9.5" width="23" height="2" />
        <rect x="19" y="5" width="14" height="3" rx="1" />
        <rect x="3" y="9" width="10" height="6" rx="1" />
      </svg>
    );
  }
  if (id === 'mpx9') {
    return (
      <svg viewBox="0 0 64 24" className="w-11 h-4 fill-current">
        <rect x="14" y="7" width="24" height="5" rx="1" />
        <rect x="38" y="8" width="14" height="2.8" />
        <rect x="27" y="12" width="4" height="9" rx="0.8" />
        <rect x="16" y="12" width="4" height="7" rx="0.8" transform="rotate(12 18 12)" />
        <rect x="6" y="8" width="8" height="3" rx="0.8" />
      </svg>
    );
  }
  if (id === 'scarh') {
    return (
      <svg viewBox="0 0 64 24" className="w-11 h-4 fill-current">
        <rect x="10" y="7.5" width="32" height="5.5" rx="1" />
        <rect x="42" y="8.8" width="18" height="2.4" />
        <rect x="22" y="4.5" width="14" height="2.5" rx="0.8" />
        <rect x="24" y="13" width="6" height="8" rx="1" transform="rotate(8 26 13)" />
        <polygon points="2,7.5 10,7.5 10,14 2,13" />
      </svg>
    );
  }
  if (id === 'bazuca') {
    return (
      <svg viewBox="0 0 64 24" className="w-11 h-4 fill-current">
        <polygon points="52,7 62,12 52,17" />
        <rect x="14" y="8.5" width="38" height="7" rx="2" />
        <polygon points="4,6 14,8.5 14,15.5 4,18" />
        <rect x="24" y="4" width="10" height="3.5" rx="1" />
        <rect x="20" y="15.5" width="4" height="7" rx="1" />
        <rect x="38" y="15.5" width="4" height="7" rx="1" />
      </svg>
    );
  }
  if (id === 'faca') {
    return (
      <svg viewBox="0 0 64 24" className="w-11 h-4 fill-current">
        <polygon points="26,4 58,10 60,13 28,16" />
        <rect x="20" y="5" width="4" height="13" rx="1" />
        <rect x="4" y="9" width="16" height="6" rx="2" />
      </svg>
    );
  }
  if (id === 'frag') {
    return (
      <svg viewBox="0 0 28 28" className="w-6 h-6 fill-current">
        <rect x="11" y="3" width="6" height="4" rx="1" />
        <path d="M17 5h3v3" fill="none" stroke="currentColor" strokeWidth="2" />
        <ellipse cx="14" cy="16" rx="7" ry="8.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 28 28" className="w-6 h-6 fill-current">
      <rect x="10" y="3" width="8" height="3" rx="1" />
      <rect x="9" y="7" width="10" height="16" rx="2" />
      <line x1="9" y1="12" x2="19" y2="12" stroke="#0f172a" strokeWidth="1.5" />
      <line x1="9" y1="18" x2="19" y2="18" stroke="#0f172a" strokeWidth="1.5" />
    </svg>
  );
};

export const WeaponWheel: React.FC<WeaponWheelProps> = ({
  open,
  activeWeapon,
  activeGrenade,
  unlockedWeapons = ['vk7', 'm870', 'awpx', 'faca'],
  fragGrenades = 5,
  smokeGrenades = 2,
  onSelect,
  onSelectGrenade,
  onClose,
}) => {
  const [hovered, setHovered] = useState<WheelSlotId | null>(null);

  if (!open) return null;

  const isSlotUnlocked = (slot: WheelSlot) =>
    slot.kind === 'grenade' || slot.id === 'faca' || unlockedWeapons.includes(slot.id as WeaponId);

  const activeSlot =
    SLOTS.find((s) => s.id === hovered) ?? SLOTS.find((s) => s.id === activeWeapon) ?? SLOTS[0];

  const handleChoose = (slot: WheelSlot) => {
    if (!isSlotUnlocked(slot)) return;
    if (slot.kind === 'weapon') {
      onSelect(slot.id as WeaponId);
    } else {
      onSelectGrenade(slot.id as GrenadeType);
    }
    onClose();
  };

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-3"
      onClick={onClose}
      role="dialog"
      aria-label="Roda de Armas"
    >
      <div
        className="relative aspect-square w-[min(340px,100%)] wide:w-[410px] short:w-[272px] compact:w-[252px] max-h-full select-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Radial SVG Backdrop Sectors */}
        <svg viewBox="0 0 360 360" className="w-full h-full drop-shadow-2xl">
          <circle cx="180" cy="180" r="172" fill="rgba(11, 15, 25, 0.9)" stroke="rgba(255,255,255,0.14)" strokeWidth="2" />
          {SLOTS.map((slot) => {
            const unlocked = isSlotUnlocked(slot);
            const isSelected = slot.id === activeWeapon || slot.id === activeGrenade;
            const isHovered = hovered === slot.id;
            const path = describeSectorPath(180, 180, 68, 168, slot.startDeg, slot.endDeg);
            return (
              <path
                key={slot.id}
                d={path}
                fill={
                  !unlocked
                    ? 'rgba(15, 20, 32, 0.85)'
                    : isHovered
                      ? 'rgba(245, 158, 11, 0.36)'
                      : isSelected
                        ? 'rgba(37, 99, 235, 0.34)'
                        : 'rgba(26, 33, 50, 0.92)'
                }
                stroke={
                  !unlocked
                    ? 'rgba(255,255,255,0.06)'
                    : isHovered || isSelected
                      ? '#fbbf24'
                      : 'rgba(255,255,255,0.12)'
                }
                strokeWidth={isHovered || isSelected ? '2.4' : '1.2'}
              />
            );
          })}
          <circle cx="180" cy="180" r="64" fill="#0d121d" stroke="rgba(245, 158, 11, 0.45)" strokeWidth="2" />
        </svg>

        {/* Interactive Sector Hit Buttons positioned along ring */}
        {SLOTS.map((slot) => {
          const unlocked = isSlotUnlocked(slot);
          const midDeg = (slot.startDeg + slot.endDeg) / 2;
          const pos = polarToCartesian(50, 50, 33.5, midDeg);
          const isSelected = slot.id === activeWeapon || slot.id === activeGrenade;
          return (
            <button
              key={slot.id}
              type="button"
              disabled={!unlocked}
              aria-label={`${slot.label} · ${slot.sublabel}`}
              onMouseEnter={() => setHovered(slot.id)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => handleChoose(slot)}
              style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center gap-0.5 w-20 h-16 compact:w-16 compact:h-14 rounded-full transition-transform ${
                !unlocked
                  ? 'text-slate-500 opacity-55 cursor-not-allowed'
                  : isSelected
                    ? 'text-amber-300 cursor-pointer hover:scale-105'
                    : 'text-slate-100 cursor-pointer hover:scale-105'
              }`}
            >
              <SlotGlyph id={slot.id} />
              <span className="font-display text-xs wide:text-sm font-extrabold tracking-wide leading-none">
                {slot.label}
              </span>
              <span className="font-mono-hud text-[8.5px] text-slate-300 leading-none">
                {!unlocked
                  ? 'BLOQ.'
                  : `[${slot.keyLabel}] ${slot.id === 'frag' ? `${fragGrenades}/5` : slot.id === 'smoke' ? `${smokeGrenades}/2` : slot.ammoText}`}
              </span>
            </button>
          );
        })}

        {/* Center Info Hub & Close */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[112px] h-[112px] compact:w-[88px] compact:h-[88px] rounded-full flex flex-col items-center justify-center text-center px-2 pointer-events-auto">
          <div className="text-[9px] font-bold tracking-widest text-amber-400 leading-none">
            ARSENAL
          </div>
          <div className="font-display text-base wide:text-lg font-extrabold text-white leading-tight mt-0.5">
            {activeSlot.label}
          </div>
          <div className="text-[9px] text-slate-300 leading-tight truncate max-w-[100px]">
            {isSlotUnlocked(activeSlot) ? activeSlot.sublabel : 'Desbloquear na Loja'}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="mt-1.5 px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[9px] font-bold tracking-wider text-slate-200"
          >
            FECHAR
          </button>
        </div>
      </div>
    </div>
  );
};
