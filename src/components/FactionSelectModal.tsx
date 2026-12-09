import React from 'react';
import { Shield, Swords, X } from 'lucide-react';
import {
  FACTIONS,
  type FactionId,
  type PlayerLoadout,
} from '../game/customization';
import type { TeamId } from '../game/types';

interface FactionSelectModalProps {
  open: boolean;
  loadout: PlayerLoadout;
  onChangeLoadout: (next: PlayerLoadout) => void;
  onClose: () => void;
}

export const FactionSelectModal: React.FC<FactionSelectModalProps> = ({
  open,
  loadout,
  onChangeLoadout,
  onClose,
}) => {
  if (!open) return null;

  const factionList = Object.values(FACTIONS);
  const playerFaction = FACTIONS[loadout.playerFaction];
  const enemyFaction = FACTIONS[loadout.enemyFaction];

  const selectSide = (side: TeamId) => {
    onChangeLoadout({ ...loadout, playerSide: side });
  };

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 p-2.5 wide:p-5"
      role="dialog"
      aria-label="Selecionar Lado e Combatentes"
    >
      <div className="w-full min-w-0 max-w-4xl max-h-full overflow-y-auto overflow-x-hidden overscroll-contain rounded-xl border border-white/15 bg-[#0c111b] p-3 wide:p-6 shadow-2xl text-slate-100">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
          <div>
            <div className="text-[10px] font-bold tracking-[0.22em] text-amber-400">
              CONFIGURAÇÃO CS:GO · 4V4
            </div>
            <h2 className="font-display text-[22px] wide:text-3xl font-extrabold tracking-wide text-white leading-none mt-0.5">
              ESCOLHER LADO &amp; COMBATENTES
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3 wide:px-4 py-2 whitespace-nowrap rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold tracking-wide text-white transition-colors"
            >
              CONFIRMAR
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 1. Side Selection: Blue vs Red */}
        <div className="mt-4">
          <div className="text-[11px] font-bold tracking-wider text-slate-400 mb-2">
            1. ESCOLHE O TEU LADO NA PARTIDA
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => selectSide('blue')}
              className={`flex min-w-0 flex-col items-start gap-1.5 p-2.5 wide:p-3 rounded-lg border text-left transition-all ${
                loadout.playerSide === 'blue'
                  ? 'bg-blue-600/25 border-blue-400 ring-1 ring-blue-400/50 text-white'
                  : 'bg-[#141a28] border-white/10 text-slate-300 hover:bg-[#1a2234]'
              }`}
            >
              {/* Ícone + ATIVO em fluxo (nunca absoluto sobre o título);
                  título em largura total, quebra entre palavras em
                  ecrãs estreitos em vez de ser cortado. */}
              <div className="flex items-center gap-2 min-w-0 w-full">
                <div className="w-8 h-8 wide:w-9 wide:h-9 rounded-lg bg-blue-600/30 border border-blue-400/50 flex items-center justify-center shrink-0">
                  <Shield className="w-4.5 h-4.5 wide:w-5 wide:h-5 text-blue-300" />
                </div>
                {loadout.playerSide === 'blue' && (
                  <span className="ml-auto shrink-0 text-[9px] font-bold tracking-wider px-1.5 py-0.5 rounded bg-blue-500 text-white">
                    ATIVO
                  </span>
                )}
              </div>
              <div className="min-w-0 w-full">
                <div className="font-display text-[17px] wide:text-xl font-extrabold leading-[1.05] text-balance">
                  EQUIPA AZUL
                </div>
                <div className="text-[10px] wide:text-[11px] text-blue-200/80 leading-snug mt-0.5">
                  Base Sul · Defesa &amp; Contra-Ataque
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => selectSide('red')}
              className={`flex min-w-0 flex-col items-start gap-1.5 p-2.5 wide:p-3 rounded-lg border text-left transition-all ${
                loadout.playerSide === 'red'
                  ? 'bg-red-600/25 border-red-400 ring-1 ring-red-400/50 text-white'
                  : 'bg-[#141a28] border-white/10 text-slate-300 hover:bg-[#1a2234]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0 w-full">
                <div className="w-8 h-8 wide:w-9 wide:h-9 rounded-lg bg-red-600/30 border border-red-400/50 flex items-center justify-center shrink-0">
                  <Swords className="w-4.5 h-4.5 wide:w-5 wide:h-5 text-red-300" />
                </div>
                {loadout.playerSide === 'red' && (
                  <span className="ml-auto shrink-0 text-[9px] font-bold tracking-wider px-1.5 py-0.5 rounded bg-red-500 text-white">
                    ATIVO
                  </span>
                )}
              </div>
              <div className="min-w-0 w-full">
                <div className="font-display text-[17px] wide:text-xl font-extrabold leading-[1.05] text-balance">
                  EQUIPA VERMELHA
                </div>
                <div className="text-[10px] wide:text-[11px] text-red-200/80 leading-snug mt-0.5">
                  Base Norte · Assalto &amp; Flanqueio
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* Live VS Matchup Summary Banner */}
        <div className="mt-4 rounded-xl border border-white/10 bg-[#121826] p-2.5 wide:p-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 wide:gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <img
              src={playerFaction.image}
              alt={playerFaction.name}
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
              className={`w-10 h-10 wide:w-12 wide:h-12 rounded-lg object-cover border-2 shrink-0 ${
                loadout.playerSide === 'blue' ? 'border-blue-400' : 'border-red-400'
              }`}
            />
            <div className="min-w-0">
              <div className="text-[9px] wide:text-[10px] font-bold tracking-wider text-slate-400 whitespace-nowrap">
                A TUA EQUIPA
              </div>
              <div className="font-display text-base wide:text-lg font-extrabold leading-tight text-white break-words">
                {playerFaction.name}
              </div>
            </div>
          </div>

          <div className="px-2.5 py-1 rounded bg-amber-500/15 border border-amber-400/40 font-display text-base font-extrabold text-amber-300 shrink-0">
            VS
          </div>

          <div className="flex items-center justify-end gap-2.5 min-w-0 flex-1 text-right">
            <div className="min-w-0">
              <div className="text-[9px] wide:text-[10px] font-bold tracking-wider text-slate-400 whitespace-nowrap">
                ADVERSÁRIOS
              </div>
              <div className="font-display text-base wide:text-lg font-extrabold leading-tight text-white break-words">
                {enemyFaction.name}
              </div>
            </div>
            <img
              src={enemyFaction.image}
              alt={enemyFaction.name}
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
              className={`w-10 h-10 wide:w-12 wide:h-12 rounded-lg object-cover border-2 shrink-0 ${
                loadout.playerSide === 'blue' ? 'border-red-400' : 'border-blue-400'
              }`}
            />
          </div>
        </div>

        {/* 2. Two Columns: Who You Are vs Who You Battle */}
        <div className="grid grid-cols-1 wider:grid-cols-2 gap-4 mt-4">
          {/* Player Faction Column */}
          <div>
            <div className="text-[11px] font-bold tracking-wider text-blue-300 mb-2">
              2. QUEM QUERES SER (A TUA FACÇÃO)
            </div>
            <div className="space-y-2">
              {factionList.map((f) => {
                const selected = loadout.playerFaction === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onChangeLoadout({ ...loadout, playerFaction: f.id as FactionId })}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-lg border text-left transition-all ${
                      selected
                        ? 'bg-blue-600/20 border-blue-400 text-white'
                        : 'bg-[#151c2a] border-white/10 text-slate-300 hover:bg-[#1b2436]'
                    }`}
                  >
                    <img
                      src={f.image}
                      alt={f.name}
                      referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
                      className="w-14 h-14 wide:w-16 wide:h-16 rounded-lg object-cover border border-white/20 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-display text-xl font-extrabold leading-none">
                          {f.name}
                        </span>
                        <span className="text-[9px] font-bold tracking-wider px-1.5 py-0.5 rounded bg-white/10 text-amber-300 whitespace-nowrap">
                          {f.trait}
                        </span>
                      </div>
                      <div className="text-[10px] font-bold tracking-wider text-slate-400 mt-0.5">
                        {f.tag}
                      </div>
                      <p className="text-[11px] text-slate-300/90 line-clamp-2 mt-1 leading-snug">
                        {f.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Enemy Faction Column */}
          <div>
            <div className="text-[11px] font-bold tracking-wider text-red-300 mb-2">
              3. QUEM VAIS ENFRENTAR (INIMIGOS)
            </div>
            <div className="space-y-2">
              {factionList.map((f) => {
                const selected = loadout.enemyFaction === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onChangeLoadout({ ...loadout, enemyFaction: f.id as FactionId })}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-lg border text-left transition-all ${
                      selected
                        ? 'bg-red-600/20 border-red-400 text-white'
                        : 'bg-[#151c2a] border-white/10 text-slate-300 hover:bg-[#1b2436]'
                    }`}
                  >
                    <img
                      src={f.image}
                      alt={f.name}
                      referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
                      className="w-14 h-14 wide:w-16 wide:h-16 rounded-lg object-cover border border-white/20 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-display text-xl font-extrabold leading-none">
                          {f.name}
                        </span>
                        <span className="text-[9px] font-bold tracking-wider px-1.5 py-0.5 rounded bg-white/10 text-red-300 whitespace-nowrap">
                          {f.trait}
                        </span>
                      </div>
                      <div className="text-[10px] font-bold tracking-wider text-slate-400 mt-0.5">
                        {f.tag}
                      </div>
                      <p className="text-[11px] text-slate-300/90 line-clamp-2 mt-1 leading-snug">
                        {f.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
