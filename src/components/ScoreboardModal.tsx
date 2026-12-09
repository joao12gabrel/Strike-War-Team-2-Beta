import React from 'react';
import { Volume2, VolumeX, Smartphone } from 'lucide-react';
import type { ActorStats, GameModeId, TeamId } from '../game/types';
import type { CrosshairColor, CrosshairSize } from '../game/customization';

interface ScoreboardModalProps {
  open: boolean;
  isPaused: boolean;
  roomCode?: string | null;
  blueScore: number;
  redScore: number;
  targetKills: number;
  scoreboard: ActorStats[];
  gameMode?: GameModeId;
  playerTeam?: TeamId;
  survivalWave?: number;
  survivalWavesCleared?: number;
  survivalEnemiesRemaining?: number;
  muted: boolean;
  forceTouchHud: boolean;
  sensitivityX: number;
  sensitivityY: number;
  crosshairColor: CrosshairColor;
  crosshairSize: CrosshairSize;
  crosshairDot: boolean;
  onToggleMute: () => void;
  onToggleTouchHud: () => void;
  aimAssist?: boolean;
  adsZoom?: number;
  onToggleAimAssist?: () => void;
  onChangeAdsZoom?: (val: number) => void;
  onChangeSensitivityX: (val: number) => void;
  onChangeSensitivityY: (val: number) => void;
  onChangeCrosshairColor: (c: CrosshairColor) => void;
  onChangeCrosshairSize: (s: CrosshairSize) => void;
  onChangeCrosshairDot: (d: boolean) => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export const ScoreboardModal: React.FC<ScoreboardModalProps> = ({
  open,
  isPaused,
  roomCode,
  blueScore,
  redScore,
  targetKills,
  scoreboard,
  gameMode = 'equipas',
  playerTeam = 'blue',
  survivalWave = 0,
  survivalWavesCleared = 0,
  survivalEnemiesRemaining = 0,
  muted,
  forceTouchHud,
  sensitivityX,
  sensitivityY,
  crosshairColor,
  crosshairSize,
  crosshairDot,
  onToggleMute,
  onToggleTouchHud,
  aimAssist = true,
  adsZoom = 1,
  onToggleAimAssist,
  onChangeAdsZoom,
  onChangeSensitivityX,
  onChangeSensitivityY,
  onChangeCrosshairColor,
  onChangeCrosshairSize,
  onChangeCrosshairDot,
  onResume,
  onRestart,
  onReturnTitle,
}) => {
  if (!open) return null;

  const blueRows = scoreboard.filter((r) => r.team === 'blue');
  const redRows = scoreboard.filter((r) => r.team === 'red');
  const isSurvival = gameMode === 'sobrevivencia';

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 p-2 wide:p-6"
      role="dialog"
      aria-label={isPaused ? 'Jogo em Pausa e Placar' : 'Placar da Partida'}
    >
      <div className="w-full min-w-0 max-w-2xl max-h-full overflow-y-auto overflow-x-hidden overscroll-contain rounded-xl border border-white/15 bg-[#0f131d]/95 p-3 wide:p-6 shadow-2xl text-slate-100">
        <div className="flex items-start justify-between gap-2 wide:gap-4 pb-3 border-b border-white/10">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[21px] leading-tight wide:text-3xl font-extrabold tracking-wide text-white text-balance">
              {isSurvival
                ? isPaused
                  ? 'PAUSA · SOBREVIVÊNCIA'
                  : 'PLACAR · SOBREVIVÊNCIA'
                : isPaused
                  ? 'PAUSA · PLACAR 4V4'
                  : 'PLACAR DA PARTIDA'}
            </h2>
            <p className="text-xs text-slate-400">
              {isSurvival
                ? `Onda ${Math.max(1, survivalWave)} · ${survivalWavesCleared} ${survivalWavesCleared === 1 ? 'onda limpa' : 'ondas limpas'} · restam ${survivalEnemiesRemaining} inimigos · sem reentrada`
                : `${roomCode ? `Sala Online ${roomCode} · ` : ''}Primeiro a ${targetKills} abates · Equipa Azul ${blueScore} — ${redScore} Equipa Vermelha`}
            </p>
          </div>
          <button
            type="button"
            onClick={onResume}
            className="shrink-0 whitespace-nowrap px-3 wide:px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs wide:text-sm font-bold text-white transition-colors"
          >
            CONTINUAR
          </button>
        </div>

        {/* Teams Grid */}
        <div className="grid grid-cols-1 wider:grid-cols-2 gap-4 my-4">
          {/* Blue Team */}
          <div className="rounded-lg border border-blue-500/30 bg-blue-950/25 overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 py-2 bg-blue-900/40 text-[11px] wide:text-xs font-bold tracking-wide wide:tracking-wider text-blue-200">
              <span className="min-w-0 break-words">{isSurvival ? (playerTeam === 'blue' ? 'SOBREVIVENTE · AZUL' : 'ONDAS INIMIGAS · AZUL') : 'EQUIPA AZUL'}</span>
              <span className="font-mono-hud text-base text-white shrink-0">{blueScore}</span>
            </div>
            <table className="w-full table-fixed text-[10px] wide:text-xs">
              <colgroup><col className="w-[34%]" /><col className="w-[16%]" /><col className="w-[16%]" /><col className="w-[16%]" /><col className="w-[18%]" /></colgroup>
              <thead>
                <tr className="text-slate-400 border-b border-white/10">
                  <th className="text-left px-2 wide:px-3 py-1.5 truncate">SOLDADO</th>
                  <th className="text-right px-1 wide:px-2 py-1.5 truncate">ABATES</th>
                  <th className="text-right px-1 wide:px-2 py-1.5 truncate">ASSIST.</th>
                  <th className="text-right px-1 wide:px-2 py-1.5 truncate">MORTES</th>
                  <th className="text-right px-2 wide:px-3 py-1.5 truncate">DANO</th>
                </tr>
              </thead>
              <tbody>
                {blueRows.map((row) => (
                  <tr
                    key={row.id}
                    className={`border-b border-white/5 ${row.isPlayer ? 'bg-blue-500/15 font-bold text-white' : 'text-slate-200'}`}
                  >
                    <td className="px-2 wide:px-3 py-2 truncate">
                      <span>{row.name}</span>
                      {!row.alive && <span className="text-[10px] text-slate-400">(ABAT.)</span>}
                    </td>
                    <td className="text-right px-1 wide:px-2 py-2 font-mono-hud tabular-nums">{row.kills}</td>
                    <td className="text-right px-1 wide:px-2 py-2 font-mono-hud tabular-nums text-cyan-300">{row.assists ?? 0}</td>
                    <td className="text-right px-1 wide:px-2 py-2 font-mono-hud tabular-nums">{row.deaths}</td>
                    <td className="text-right px-2 wide:px-3 py-2 font-mono-hud tabular-nums">{row.damageDealt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Red Team */}
          <div className="rounded-lg border border-red-500/30 bg-red-950/25 overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 py-2 bg-red-900/40 text-[11px] wide:text-xs font-bold tracking-wide wide:tracking-wider text-red-200">
              <span className="min-w-0 break-words">{isSurvival ? (playerTeam === 'red' ? 'SOBREVIVENTE · VERMELHO' : 'ONDAS INIMIGAS · VERMELHO') : 'EQUIPA VERMELHA'}</span>
              <span className="font-mono-hud text-base text-white shrink-0">{redScore}</span>
            </div>
            <table className="w-full table-fixed text-[10px] wide:text-xs">
              <colgroup><col className="w-[34%]" /><col className="w-[16%]" /><col className="w-[16%]" /><col className="w-[16%]" /><col className="w-[18%]" /></colgroup>
              <thead>
                <tr className="text-slate-400 border-b border-white/10">
                  <th className="text-left px-2 wide:px-3 py-1.5 truncate">SOLDADO</th>
                  <th className="text-right px-1 wide:px-2 py-1.5 truncate">ABATES</th>
                  <th className="text-right px-1 wide:px-2 py-1.5 truncate">ASSIST.</th>
                  <th className="text-right px-1 wide:px-2 py-1.5 truncate">MORTES</th>
                  <th className="text-right px-2 wide:px-3 py-1.5 truncate">DANO</th>
                </tr>
              </thead>
              <tbody>
                {redRows.map((row) => (
                  <tr key={row.id} className="border-b border-white/5 text-slate-200">
                    <td className="px-2 wide:px-3 py-2 truncate">
                      <span>{row.name}</span>
                      {!row.alive && <span className="text-[10px] text-slate-400">(ABAT.)</span>}
                    </td>
                    <td className="text-right px-1 wide:px-2 py-2 font-mono-hud tabular-nums">{row.kills}</td>
                    <td className="text-right px-1 wide:px-2 py-2 font-mono-hud tabular-nums text-cyan-300">{row.assists ?? 0}</td>
                    <td className="text-right px-1 wide:px-2 py-2 font-mono-hud tabular-nums">{row.deaths}</td>
                    <td className="text-right px-2 wide:px-3 py-2 font-mono-hud tabular-nums">{row.damageDealt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Custom Crosshair Editor */}
        {(() => {
          const previewColorHex =
            crosshairColor === 'cyan'
              ? '#38bdf8'
              : crosshairColor === 'red'
                ? '#ef4444'
                : crosshairColor === 'yellow'
                  ? '#fbbf24'
                  : crosshairColor === 'white'
                    ? '#ffffff'
                    : '#34d399';
          const previewGap = crosshairSize === 'small' ? 6 : crosshairSize === 'large' ? 14 : 9;
          return (
            <div className="my-3 p-3 rounded-lg bg-white/5 border border-white/10 flex flex-col wide:flex-row items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold text-white tracking-wide mb-1.5 flex items-center gap-1.5">
                  <span>EDITOR DE RETÍCULA (CROSSHAIR)</span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                  <label className="flex items-center gap-1.5">
                    <span>Cor:</span>
                    <select
                      value={crosshairColor}
                      onChange={(e) => onChangeCrosshairColor(e.target.value as CrosshairColor)}
                      className="rounded bg-[#151c2b] border border-white/20 px-2 py-1 text-xs text-white font-bold"
                    >
                      <option value="green">Verde</option>
                      <option value="cyan">Ciano</option>
                      <option value="red">Vermelho</option>
                      <option value="yellow">Amarelo</option>
                      <option value="white">Branco</option>
                    </select>
                  </label>

                  <label className="flex items-center gap-1.5">
                    <span>Tamanho:</span>
                    <select
                      value={crosshairSize}
                      onChange={(e) => onChangeCrosshairSize(e.target.value as CrosshairSize)}
                      className="rounded bg-[#151c2b] border border-white/20 px-2 py-1 text-xs text-white font-bold"
                    >
                      <option value="small">Pequena</option>
                      <option value="normal">Normal</option>
                      <option value="large">Grande</option>
                    </select>
                  </label>

                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={crosshairDot}
                      onChange={(e) => onChangeCrosshairDot(e.target.checked)}
                      className="rounded accent-emerald-400"
                    />
                    <span>Ponto Central</span>
                  </label>
                </div>
              </div>

              {/* Live Preview Box */}
              <div className="flex flex-col items-center justify-center w-24 h-16 rounded bg-black/60 border border-white/15 relative overflow-hidden shrink-0">
                <span className="absolute text-[9px] text-slate-400 top-1 left-1.5">PREVIEW</span>
                <div className="relative w-8 h-8 flex items-center justify-center">
                  <span
                    className="absolute w-2.5 h-0.5 shadow"
                    style={{ backgroundColor: previewColorHex, transform: `translateX(${-previewGap}px)` }}
                  />
                  <span
                    className="absolute w-2.5 h-0.5 shadow"
                    style={{ backgroundColor: previewColorHex, transform: `translateX(${previewGap}px)` }}
                  />
                  <span
                    className="absolute h-2.5 w-0.5 shadow"
                    style={{ backgroundColor: previewColorHex, transform: `translateY(${-previewGap}px)` }}
                  />
                  <span
                    className="absolute h-2.5 w-0.5 shadow"
                    style={{ backgroundColor: previewColorHex, transform: `translateY(${previewGap}px)` }}
                  />
                  {crosshairDot && (
                    <span
                      className="w-1 h-1 rounded-full shadow"
                      style={{ backgroundColor: previewColorHex }}
                    />
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Settings & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleMute}
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-100"
            >
              {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
              <span>{muted ? 'SOM DESLIGADO' : 'SOM LIGADO'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleTouchHud}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                forceTouchHud ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50' : 'bg-white/10 text-slate-200'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span>CONTROLOS TÁCTEIS</span>
            </button>

            <div className="flex flex-wrap items-center gap-3 px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10">
              <label className="flex items-center gap-2 text-xs text-slate-200">
                <span className="font-semibold text-slate-300">Sensib. Horiz.</span>
                <input
                  type="range"
                  min="0.4"
                  max="3.0"
                  step="0.05"
                  value={sensitivityX}
                  onChange={(e) => onChangeSensitivityX(Number(e.target.value))}
                  className="w-16 wide:w-24 accent-amber-400"
                />
                <span className="font-mono-hud text-[11px] font-bold text-amber-300 w-9 text-right">
                  {sensitivityX.toFixed(2)}x
                </span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-200">
                <span className="font-semibold text-slate-300">Sensib. Vert.</span>
                <input
                  type="range"
                  min="0.4"
                  max="3.0"
                  step="0.05"
                  value={sensitivityY}
                  onChange={(e) => onChangeSensitivityY(Number(e.target.value))}
                  className="w-16 wide:w-24 accent-cyan-400"
                />
                <span className="font-mono-hud text-[11px] font-bold text-cyan-300 w-9 text-right">
                  {sensitivityY.toFixed(2)}x
                </span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-200">
                <span className="font-semibold text-slate-300">Zoom mira</span>
                <input
                  type="range"
                  min="0.8"
                  max="1.5"
                  step="0.1"
                  value={adsZoom}
                  onChange={(e) => onChangeAdsZoom?.(Number(e.target.value))}
                  className="w-16 wide:w-24 accent-fuchsia-400"
                />
                <span className="font-mono-hud text-[11px] font-bold text-fuchsia-300 w-9 text-right">
                  {adsZoom.toFixed(1)}x
                </span>
              </label>
              <button
                type="button"
                onClick={() => onToggleAimAssist?.()}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  aimAssist ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/50' : 'bg-white/10 text-slate-300'
                }`}
              >
                ASSIST. MIRA {aimAssist ? 'LIGADA' : 'DESLIGADA'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRestart}
              className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-colors"
            >
              REINICIAR
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="px-3.5 py-2 rounded-lg bg-red-600/80 hover:bg-red-600 text-xs font-bold text-white transition-colors"
            >
              SAIR PARA O MENU
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
