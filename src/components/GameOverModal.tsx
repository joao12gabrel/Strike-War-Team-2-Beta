import React, { useEffect, useState } from 'react';
import { Award, Crosshair, Flame, Trophy, Users } from 'lucide-react';
import { computeMatchAwards } from '../game/rules';
import type { MatchMedal, MatchSummary, TacticalReviewResult } from '../game/types';

interface GameOverModalProps {
  summary: MatchSummary | null;
  onPlayAgain: () => void;
  onReturnMenu: () => void;
}

const STYLE_LABELS: Record<TacticalReviewResult['combatStyle'], string> = {
  assault: 'Assalto Frontal',
  sniper: 'Atirador de Precisão',
  flanker: 'Flanqueador Tático',
  support: 'Apoio de Esquadra',
};

const DIFFICULTY_LABELS: Record<MatchSummary['difficulty'], string> = {
  recruta: 'Recruta',
  tatico: 'Tático',
  veterano: 'Veterano',
};

function renderMedalEmblem(id: MatchMedal['id']) {
  if (id === 'mvp') return <Trophy className="w-4 h-4 text-amber-300 shrink-0" />;
  if (id === 'headhunter') return <Crosshair className="w-4 h-4 text-red-300 shrink-0" />;
  if (id === 'playmaker') return <Users className="w-4 h-4 text-cyan-300 shrink-0" />;
  return <Flame className="w-4 h-4 text-orange-300 shrink-0" />;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  summary,
  onPlayAgain,
  onReturnMenu,
}) => {
  const [review, setReview] = useState<TacticalReviewResult | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  useEffect(() => {
    if (!summary) {
      setReview(null);
      setReviewError(null);
      return;
    }
    let cancelled = false;
    setReviewLoading(true);
    setReviewError(null);
    fetch('/api/tactical-review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(summary),
    })
      .then(async (res) => {
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `HTTP ${res.status}`);
        }
        return (await res.json()) as TacticalReviewResult;
      })
      .then((data) => {
        if (!cancelled) setReview(data);
      })
      .catch((err: Error) => {
        if (!cancelled) setReviewError('Análise tática indisponível sem servidor.');
      })
      .finally(() => {
        if (!cancelled) setReviewLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [summary]);

  if (!summary) return null;

  const playerTeam = summary.scoreboard.find((r) => r.isPlayer)?.team ?? 'blue';
  const isDraw = summary.winner === 'draw';
  const playerWon = !isDraw && summary.winner === playerTeam;
  const accuracy =
    summary.playerShotsFired > 0
      ? Math.round((summary.playerShotsHit / summary.playerShotsFired) * 100)
      : 0;
  const hsRate =
    summary.playerKills > 0
      ? Math.min(100, Math.round((summary.playerHeadshots / summary.playerKills) * 100))
      : 0;
  const playerAssists =
    summary.playerAssists ?? summary.scoreboard.find((r) => r.isPlayer)?.assists ?? 0;

  const medals =
    summary.medals && summary.medals.length > 0
      ? summary.medals
      : computeMatchAwards(summary.scoreboard);
  const mvpWinnerId = medals.find((m) => m.id === 'mvp')?.winnerId ?? null;
  const playerMedalCount = medals.filter((m) => m.isPlayer).length;

  const mins = Math.floor(summary.durationSec / 60);
  const secs = summary.durationSec % 60;
  const durationText = `${mins}:${secs.toString().padStart(2, '0')}`;

  const isSurvival = summary.gameMode === 'sobrevivencia';
  // Gráfico com largura fixa: na Sobrevivência mostra as últimas 5 ondas.
  const roundStats = isSurvival
    ? (summary.roundStats ?? []).slice(-5)
    : (summary.roundStats ?? []);
  const maxRoundKills = Math.max(
    4,
    ...roundStats.map((r) => Math.max(r.blueKills, r.redKills, r.playerKills)),
  );
  const weaponAccuracy = (summary.weaponAccuracy ?? []).filter(
    (w) => w.shotsFired > 0 || w.kills > 0,
  );

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 p-2 wide:p-6"
      role="dialog"
      aria-label="Fim de Jogo"
    >
      <div className="w-full min-w-0 max-w-3xl max-h-full overflow-y-auto overflow-x-hidden rounded-xl border border-white/15 bg-[#0e131d]/95 p-3 wide:p-6 shadow-2xl text-slate-100">
        {/* Result Banner */}
        <div className="text-center pb-4 border-b border-white/10">
          <div
            className={`font-display text-3xl wide:text-5xl font-extrabold tracking-wide text-balance ${
              isSurvival ? 'text-amber-400' : playerWon ? 'text-blue-400' : isDraw ? 'text-amber-400' : 'text-red-400'
            }`}
          >
            {isSurvival
              ? 'SOBREVIVÊNCIA TERMINADA'
              : isDraw
                ? 'EMPATE TÁTICO'
                : summary.winner === 'blue'
                  ? 'EQUIPA AZUL VENCEU'
                  : 'EQUIPA VERMELHA VENCEU'}
          </div>
          <div className="mt-1 font-mono-hud tabular-nums text-lg font-bold text-slate-200">
            {isSurvival
              ? `CHEGASTE À ONDA ${summary.survivalWave ?? 1} · ${summary.survivalWavesCleared ?? 0} ${(summary.survivalWavesCleared ?? 0) === 1 ? 'ONDA LIMPA' : 'ONDAS LIMPAS'} · ${summary.survivalEnemiesDefeated ?? summary.playerKills} INIMIGOS DERROTADOS`
              : `AZUL ${summary.blueScore} — ${summary.redScore} VERMELHO`}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-400">
            <span>Dificuldade: {DIFFICULTY_LABELS[summary.difficulty]}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-hud tabular-nums">Duração: {durationText}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-hud tabular-nums">
              {isSurvival
                ? `Recompensa: +${summary.pointsEarned ?? 0} PTS · +${summary.xpEarned ?? summary.pointsEarned ?? 0} XP`
                : `Objetivo: ${summary.targetKills} abates`}
            </span>
          </div>
        </div>

        {/* Post-Match Medals & MVP Showcase */}
        {medals.length > 0 && (
          <section className="my-4" aria-label="Medalhas e Prémios da Partida">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-300 shrink-0" />
                <h3 className="text-xs font-bold tracking-wider text-slate-200">
                  MEDALHAS E PRÉMIOS DA PARTIDA
                </h3>
              </div>
              {playerMedalCount > 0 && (
                <span className="text-xs font-medium text-emerald-300 font-mono-hud tabular-nums">
                  {playerMedalCount} {playerMedalCount === 1 ? 'medalha conquistada' : 'medalhas conquistadas'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 wide:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {medals.map((medal) => {
                const isMvp = medal.id === 'mvp';
                return (
                  <div
                    key={medal.id}
                    className={`rounded-lg border p-3 transition-colors ${
                      medal.isPlayer
                        ? 'border-amber-400/45 bg-amber-500/10'
                        : isMvp
                          ? 'border-amber-400/25 bg-[#151c2c]'
                          : 'border-white/10 bg-[#131926]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-[11px] font-bold text-slate-200 truncate">
                        {medal.title}
                      </span>
                      {renderMedalEmblem(medal.id)}
                    </div>
                    <div className="text-base font-extrabold text-white truncate">
                      {medal.winnerName}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                      <span className={medal.winnerTeam === 'blue' ? 'text-blue-400 font-semibold' : 'text-red-400 font-semibold'}>
                        {medal.winnerTeam === 'blue' ? 'Equipa Azul' : 'Equipa Vermelha'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{medal.subtitle}</span>
                    </div>
                    <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between gap-2 text-[11px] font-mono-hud tabular-nums">
                      <span className="font-bold text-slate-200">{medal.metricLabel}</span>
                      {medal.isPlayer && (
                        <span className="font-bold text-emerald-300">+{medal.bonusPoints} PTS</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Player Match Stats */}
        <div className="grid grid-cols-2 wide:grid-cols-4 gap-2.5 my-4">
          <div className="rounded-lg bg-white/5 border border-white/10 p-2.5 text-center">
            <div className="text-[11px] text-slate-400">ABATES</div>
            <div className="font-mono-hud tabular-nums text-xl font-bold text-white">{summary.playerKills}</div>
          </div>
          <div className="rounded-lg bg-white/5 border border-white/10 p-2.5 text-center">
            <div className="text-[11px] text-slate-400">ASSISTÊNCIAS</div>
            <div className="font-mono-hud tabular-nums text-xl font-bold text-cyan-300">{playerAssists}</div>
          </div>
          <div className="rounded-lg bg-white/5 border border-white/10 p-2.5 text-center">
            <div className="text-[11px] text-slate-400">MORTES</div>
            <div className="font-mono-hud tabular-nums text-xl font-bold text-white">{summary.playerDeaths}</div>
          </div>
          <div className="rounded-lg bg-white/5 border border-white/10 p-2.5 text-center">
            <div className="text-[11px] text-slate-400">PRECISÃO</div>
            <div className="font-mono-hud tabular-nums text-xl font-bold text-amber-400">{accuracy}%</div>
          </div>
        </div>

        {/* Secondary Telemetry & Rewards Strip */}
        <div className="grid grid-cols-2 wide:grid-cols-4 gap-2 mb-4 text-center">
          <div className="rounded-lg bg-[#141b29] border border-white/10 px-2.5 py-2">
            <div className="text-[10px] text-slate-400">TIROS NA CABEÇA</div>
            <div className="font-mono-hud tabular-nums text-sm font-extrabold text-red-300">
              {summary.playerHeadshots} ({hsRate}%)
            </div>
          </div>
          <div className="rounded-lg bg-[#141b29] border border-white/10 px-2.5 py-2">
            <div className="text-[10px] text-slate-400">DANO CAUSADO</div>
            <div className="font-mono-hud tabular-nums text-sm font-extrabold text-blue-300">
              {summary.playerDamageDealt}
            </div>
          </div>
          <div className="rounded-lg bg-[#141b29] border border-white/10 px-2.5 py-2">
            <div className="text-[10px] text-slate-400">BAÚS MISTÉRIO</div>
            <div className="font-mono-hud tabular-nums text-sm font-extrabold text-amber-300">
              {summary.mysteryChestsOpened ?? 0} ABERTOS
            </div>
          </div>
          <div className="rounded-lg bg-[#141b29] border border-white/10 px-2.5 py-2">
            <div className="text-[10px] text-slate-400">RECOMPENSA TOTAL</div>
            <div className="font-mono-hud tabular-nums text-sm font-extrabold text-emerald-300">
              +{summary.pointsEarned ?? 0} PTS · +{summary.xpEarned ?? summary.pointsEarned ?? 0} XP
            </div>
          </div>
        </div>

        {/* Post-Game Analytics Charts: Kills by Round & Accuracy by Weapon */}
        <div className="grid grid-cols-1 wider:grid-cols-2 gap-3 mb-4">
          {/* Chart 1: Kills per Round SVG */}
          <div className="rounded-lg border border-white/10 bg-[#131926] p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold tracking-wider text-cyan-300">
                {isSurvival ? 'ABATES POR ONDA' : 'ABATES POR RONDA'}
              </span>
              <div className="flex items-center gap-2 text-[9px] text-slate-300">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-blue-500 inline-block" /> Azul
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-red-500 inline-block" /> Verm.
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-amber-400 inline-block" /> Tu
                </span>
              </div>
            </div>
            <svg viewBox="0 0 260 120" className="w-full h-28 block">
              {[0, 0.5, 1].map((t) => {
                const y = 96 - t * 76;
                return (
                  <g key={t}>
                    <line x1="20" y1={y} x2="252" y2={y} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
                    <text x="16" y={y + 3} textAnchor="end" fontSize="8" fill="#94a3b8">
                      {Math.round(maxRoundKills * t)}
                    </text>
                  </g>
                );
              })}
              {roundStats.map((rs, idx) => {
                const groupX = 28 + idx * 45;
                const bH = Math.max(2, (rs.blueKills / maxRoundKills) * 76);
                const rH = Math.max(2, (rs.redKills / maxRoundKills) * 76);
                const pH = Math.max(2, (rs.playerKills / maxRoundKills) * 76);
                return (
                  <g key={rs.round}>
                    <rect x={groupX} y={96 - bH} width="9" height={bH} rx="1.5" fill="#3b82f6" />
                    <rect x={groupX + 11} y={96 - rH} width="9" height={rH} rx="1.5" fill="#ef4444" />
                    <rect x={groupX + 22} y={96 - pH} width="9" height={pH} rx="1.5" fill="#fbbf24" />
                    <text
                      x={groupX + 15}
                      y="111"
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="bold"
                      fill="#cbd5e1"
                    >
                      {rs.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Chart 2: Weapon Accuracy SVG */}
          <div className="rounded-lg border border-white/10 bg-[#131926] p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold tracking-wider text-amber-300">
                PRECISÃO POR ARMA
              </span>
              <span className="text-[9.5px] font-mono-hud tabular-nums text-slate-400">
                {summary.playerShotsHit}/{summary.playerShotsFired} TIROS
              </span>
            </div>
            {weaponAccuracy.length === 0 ? (
              <div className="h-28 flex items-center justify-center text-xs text-slate-400">
                Sem disparos registados nesta partida.
              </div>
            ) : (
              <div className="space-y-2 py-1">
                {weaponAccuracy.map((wa) => {
                  const pct =
                    wa.shotsFired > 0
                      ? Math.min(100, Math.round((wa.shotsHit / wa.shotsFired) * 100))
                      : 0;
                  return (
                    <div key={wa.weaponId}>
                      <div className="flex items-center justify-between text-[10.5px] mb-0.5">
                        <span className="font-bold text-slate-100">
                          {wa.label}{' '}
                          <span className="text-[9.5px] font-normal text-slate-400">
                            ({wa.kills} abates)
                          </span>
                        </span>
                        <span className="font-mono-hud tabular-nums font-bold text-amber-300">
                          {pct}% · {wa.shotsHit}/{wa.shotsFired}
                        </span>
                      </div>
                      <svg viewBox="0 0 200 10" className="w-full h-2.5 block">
                        <rect x="0" y="1" width="200" height="8" rx="4" fill="rgba(255,255,255,0.08)" />
                        <rect
                          x="0"
                          y="1"
                          width={Math.max(4, (pct / 100) * 200)}
                          height="8"
                          rx="4"
                          fill={pct >= 45 ? '#34d399' : pct >= 25 ? '#fbbf24' : '#60a5fa'}
                        />
                      </svg>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Calibrated Tactical Debriefing */}
        <div className="rounded-lg border border-white/10 bg-[#141b29] p-3.5 mb-4">
          <div className="text-xs font-bold tracking-wider text-slate-400 mb-1.5">
            AVALIAÇÃO TÁTICA DA PARTIDA
          </div>
          {reviewLoading && (
            <div className="text-xs text-slate-300">A analisar desempenho em combate...</div>
          )}
          {review && (
            <div className="grid grid-cols-1 wide:grid-cols-3 gap-2.5 text-xs">
              <div>
                <div className="text-slate-400">Perfil de Combate</div>
                <div className="font-bold text-white mt-0.5">{STYLE_LABELS[review.combatStyle]}</div>
              </div>
              <div>
                <div className="text-slate-400">Disciplina Tática</div>
                <div className="font-mono-hud tabular-nums font-bold text-amber-300 mt-0.5">
                  {Math.round(review.disciplineScore * 100)} / 100 · {review.disciplineLabel}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Nível Seguinte</div>
                <div className="font-bold text-blue-300 mt-0.5">
                  {review.promoteDifficulty ? 'Pronto para subir dificuldade' : 'Manter dificuldade atual'}
                </div>
              </div>
            </div>
          )}
          {reviewError && !reviewLoading && (
            <div className="text-xs text-slate-400">
              Avaliação tática indisponível ({reviewError}).
            </div>
          )}
        </div>

        {/* Complete Match Scoreboard */}
        <div className="rounded-lg border border-white/10 overflow-x-auto mb-5">
          <table className="w-full text-xs">
            <thead className="bg-white/5 text-slate-400">
              <tr>
                <th className="text-left px-3 py-2">SOLDADO</th>
                <th className="text-left px-2 py-2">EQUIPA</th>
                <th className="text-right px-2 py-2">ABATES</th>
                <th className="text-right px-2 py-2">ASSIST.</th>
                <th className="text-right px-2 py-2">MORTES</th>
                <th className="text-right px-2 py-2">HS%</th>
                <th className="text-right px-3 py-2">DANO</th>
              </tr>
            </thead>
            <tbody>
              {summary.scoreboard.map((row) => {
                const rowHsPct =
                  row.kills > 0
                    ? Math.min(100, Math.round(((row.headshots ?? 0) / row.kills) * 100))
                    : 0;
                const isMvp = row.id === mvpWinnerId;
                return (
                  <tr
                    key={row.id}
                    className={`border-t border-white/5 ${row.isPlayer ? 'bg-blue-500/15 font-bold text-white' : 'text-slate-300'}`}
                  >
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span>{row.name}</span>
                      {isMvp && (
                        <span className="ml-2 text-[10px] font-bold text-amber-300">MVP</span>
                      )}
                    </td>
                    <td className={`px-2 py-2 whitespace-nowrap ${row.team === 'blue' ? 'text-blue-400' : 'text-red-400'}`}>
                      {row.team === 'blue' ? 'AZUL' : 'VERM.'}
                    </td>
                    <td className="text-right px-2 py-2 font-mono-hud tabular-nums">{row.kills}</td>
                    <td className="text-right px-2 py-2 font-mono-hud tabular-nums text-cyan-300">
                      {row.assists ?? 0}
                    </td>
                    <td className="text-right px-2 py-2 font-mono-hud tabular-nums">{row.deaths}</td>
                    <td className="text-right px-2 py-2 font-mono-hud tabular-nums text-red-300">
                      {rowHsPct}%
                    </td>
                    <td className="text-right px-3 py-2 font-mono-hud tabular-nums">{row.damageDealt}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="flex-1 min-w-0 py-3 px-3 wide:px-5 rounded-lg bg-blue-600 hover:bg-blue-500 font-display text-lg wide:text-xl font-bold tracking-wide text-white transition-colors"
          >
            VOLTAR A JOGAR
          </button>
          <button
            type="button"
            onClick={onReturnMenu}
            className="min-w-0 py-3 px-3 wide:px-5 rounded-lg bg-white/10 hover:bg-white/20 font-display text-lg wide:text-xl font-bold tracking-wide text-slate-200 transition-colors"
          >
            MENU
          </button>
        </div>
      </div>
    </div>
  );
};
