import React from 'react';
import { Eye, LayoutGrid, Pause } from 'lucide-react';
import type { HudSnapshot } from '../game/types';
import { WEAPONS } from '../game/weapons';
import { Minimap } from './Minimap';

interface GameHUDProps {
  hud: HudSnapshot;
  touchActive: boolean;
  onPauseClick: () => void;
  onScoreboardClick: () => void;
  onOpenWeaponWheel: () => void;
  onToggleCamera: () => void;
}

function formatTimer(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function yawToHeadingDeg(yaw: number): number {
  return (((-yaw * 180) / Math.PI) % 360 + 360) % 360;
}

function headingToCompassLabel(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  return dirs[Math.round(deg / 45) % 8];
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  touchActive,
  onPauseClick,
  onScoreboardClick,
  onOpenWeaponWheel,
  onToggleCamera,
}) => {
  const weapon = WEAPONS[hud.weaponId];
  const headingDeg = yawToHeadingDeg(hud.playerYaw);
  const compassLabel = headingToCompassLabel(headingDeg);
  const showAds = hud.adsActive && hud.playerAlive;
  const showAwpScope = showAds && hud.weaponId === 'awpx';
  const showHoloSight =
    showAds && (hud.weaponId === 'vk7' || hud.weaponId === 'mpx9' || hud.weaponId === 'scarh');
  const showShotgunSight = showAds && hud.weaponId === 'm870';
  const showBazucaSight = showAds && hud.weaponId === 'bazuca';

  let enemyRelativeDeg: number | null = null;
  if (hud.nearestEnemyBearingDeg !== null) {
    let diff = hud.nearestEnemyBearingDeg - headingDeg;
    while (diff > 180) diff -= 360;
    while (diff < -180) diff += 360;
    if (Math.abs(diff) <= 55) {
      enemyRelativeDeg = diff;
    }
  }

  const stanceText =
    hud.stance === 'crouching' ? 'AGACHADO' : hud.stance === 'sprinting' ? 'A CORRER' : 'EM PÉ';
  const grenadeLabel =
    hud.grenadeType === 'smoke'
      ? `FUMO ${hud.smokeGrenades}/2`
      : `FRAG ${hud.fragGrenades}/5`;

  return (
    <div className="absolute inset-0 pointer-events-none z-[25] overflow-hidden">
      {/* Smoke Cloud Vision Veil */}
      {hud.inSmoke && hud.playerAlive && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle, rgba(203,213,225,0.42) 0%, rgba(148,163,184,0.68) 70%, rgba(100,116,139,0.78) 100%)',
          }}
        />
      )}

      {/* Vinheta cinematográfica subtil (grade HD, sem custo GPU 3D) */}
      <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse at center, transparent 62%, rgba(5,8,18,0.28) 100%)' }} />
      {/* Peripheral Damage Flash Vignette */}
      {hud.damageFlashTimer > 0 && hud.playerAlive && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            boxShadow: `inset 0 0 90px rgba(220, 38, 38, ${Math.min(0.65, hud.damageFlashTimer * 2)})`,
          }}
        />
      )}

      {/* Animated Directional Damage Indicator */}
      {hud.damageFlashTimer > 0 && hud.playerAlive && hud.damageDirectionRad !== null && (() => {
        let relAngle = hud.damageDirectionRad - hud.playerYaw;
        while (relAngle > Math.PI) relAngle -= Math.PI * 2;
        while (relAngle < -Math.PI) relAngle += Math.PI * 2;
        const deg = (relAngle * 180) / Math.PI;
        return (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div
              className="absolute w-14 h-14 rounded-full border-2 border-red-500 animate-ping opacity-80"
              style={{
                transform: `rotate(${deg}deg) translateY(-105px)`,
              }}
            />
            <div
              className="absolute px-2.5 py-0.5 rounded bg-red-950/90 border border-red-500 text-[10px] font-extrabold text-red-200 shadow-lg tracking-wider"
              style={{
                transform: `rotate(${deg}deg) translateY(-120px) rotate(-${deg}deg)`,
              }}
            >
              ⚠ FOGO ÀS {Math.round((deg + 360) % 360)}°
            </div>
          </div>
        );
      })()}

      {/* GTA-Style ABATIDO 3-Second Respawn Overlay */}
      {!hud.playerAlive && (
        <div
          className="absolute inset-0 z-30 pointer-events-none flex flex-col items-center justify-center px-4 text-center"
          style={{
            background:
              'radial-gradient(circle, rgba(15, 18, 26, 0.45) 0%, rgba(127, 29, 29, 0.65) 70%, rgba(10, 10, 14, 0.9) 100%)',
          }}
        >
          <div className="px-8 py-4 rounded-xl bg-black/75 border-y-2 border-red-500/80 shadow-2xl">
            <div className="font-display text-5xl wide:text-7xl font-extrabold tracking-widest text-red-500 hud-text-shadow">
              ABATIDO
            </div>
            <div className="font-mono-hud text-xs wide:text-sm font-bold tracking-wider text-slate-200 mt-1.5">
              {hud.gameMode === 'sobrevivencia'
                ? `SOBREVIVÊNCIA TERMINADA · ONDA ${Math.max(1, hud.survivalWave)} · ${hud.survivalWavesCleared} ${hud.survivalWavesCleared === 1 ? 'ONDA LIMPA' : 'ONDAS LIMPAS'}`
                : `A REGRESSAR AO MESMO LOCAL EM ${Math.max(0.1, hud.respawnTimer).toFixed(1)}S...`}
            </div>
          </div>
        </div>
      )}

      {/* AWP-X Telescopic Optical Scope with Rangefinder */}
      {showAwpScope && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
          <svg viewBox="0 0 400 400" className="w-full h-full max-w-[100vmax] max-h-[100vmax]" preserveAspectRatio="xMidYMid slice">
            <defs>
              <mask id="awp-scope-mask">
                <rect width="400" height="400" fill="white" />
                <circle cx="200" cy="200" r="122" fill="black" />
              </mask>
              <radialGradient id="awp-lens-glint" cx="35%" cy="30%" r="65%">
                <stop offset="0%" stopColor="rgba(56, 189, 248, 0.14)" />
                <stop offset="100%" stopColor="rgba(56, 189, 248, 0)" />
              </radialGradient>
            </defs>
            <rect width="400" height="400" fill="rgba(5, 8, 14, 0.95)" mask="url(#awp-scope-mask)" />
            <circle cx="200" cy="200" r="122" fill="url(#awp-lens-glint)" stroke="#334155" strokeWidth="4.5" />
            <circle cx="200" cy="200" r="118" fill="none" stroke="#0f172a" strokeWidth="2" />
            <line x1="78" y1="200" x2="322" y2="200" stroke="rgba(15, 23, 42, 0.92)" strokeWidth="1.2" />
            <line x1="200" y1="78" x2="200" y2="322" stroke="rgba(15, 23, 42, 0.92)" strokeWidth="1.2" />
            {[-65, -40, -18, 18, 40, 65].map((d) => (
              <React.Fragment key={d}>
                <line x1={200 + d} y1="196" x2={200 + d} y2="204" stroke="#ef4444" strokeWidth="1.1" />
                <line x1="196" y1={200 + d} x2="204" y2={200 + d} stroke="#ef4444" strokeWidth="1.1" />
              </React.Fragment>
            ))}
            <circle cx="200" cy="200" r="2.2" fill="#ef4444" />
          </svg>
          {hud.adsTargetDistance !== null && (
            <div className="absolute left-1/2 top-[60%] -translate-x-1/2 font-mono-hud text-[11px] font-bold text-cyan-300 bg-black/70 px-2 py-0.5 rounded border border-cyan-400/30">
              DIST: {hud.adsTargetDistance}m · ZOOM 4X
            </div>
          )}
        </div>
      )}

      {/* VK-7 Holographic Reflex Optic */}
      {showHoloSight && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
          <svg viewBox="0 0 220 220" className="w-28 h-28 wide:w-36 wide:h-36 opacity-90">
            <rect
              x="26"
              y="26"
              width="168"
              height="168"
              rx="22"
              fill="none"
              stroke="rgba(30, 41, 59, 0.55)"
              strokeWidth="3"
            />
            <rect
              x="32"
              y="32"
              width="156"
              height="156"
              rx="18"
              fill="none"
              stroke="rgba(148, 163, 184, 0.38)"
              strokeWidth="1.5"
            />
            <circle cx="110" cy="110" r="22" fill="none" stroke="rgba(239, 68, 68, 0.78)" strokeWidth="1.6" strokeDasharray="6 4" />
            <line x1="80" y1="110" x2="96" y2="110" stroke="#ef4444" strokeWidth="1.8" />
            <line x1="124" y1="110" x2="140" y2="110" stroke="#ef4444" strokeWidth="1.8" />
            <line x1="110" y1="80" x2="110" y2="96" stroke="#ef4444" strokeWidth="1.8" />
            <line x1="110" y1="124" x2="110" y2="140" stroke="#ef4444" strokeWidth="1.8" />
            <circle cx="110" cy="110" r="2.6" fill="#f87171" />
          </svg>
          {hud.adsTargetDistance !== null && (
            <div className="absolute left-1/2 top-[58%] -translate-x-1/2 font-mono-hud text-[10px] font-bold text-amber-300 bg-black/65 px-2 py-0.5 rounded border border-amber-400/35">
              {hud.adsTargetDistance}m
            </div>
          )}
        </div>
      )}

      {/* M870 Tactical Ghost Ring Sight */}
      {showShotgunSight && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
          <svg viewBox="0 0 220 220" className="w-28 h-28 wide:w-36 wide:h-36 opacity-90">
            <circle cx="110" cy="110" r="54" fill="none" stroke="rgba(30, 41, 59, 0.55)" strokeWidth="3.5" />
            <circle cx="110" cy="110" r="50" fill="none" stroke="rgba(251, 191, 36, 0.55)" strokeWidth="1.5" />
            <rect x="108.5" y="96" width="3" height="14" rx="1" fill="#34d399" />
            <circle cx="110" cy="110" r="2.4" fill="#fbbf24" />
          </svg>
          {hud.adsTargetDistance !== null && (
            <div className="absolute left-1/2 top-[58%] -translate-x-1/2 font-mono-hud text-[10px] font-bold text-emerald-300 bg-black/65 px-2 py-0.5 rounded border border-emerald-400/35">
              {hud.adsTargetDistance}m
            </div>
          )}
        </div>
      )}

      {/* Bazuca Optical Sight with drop marks (rocket falls with distance) */}
      {showBazucaSight && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
          <svg viewBox="0 0 220 220" className="w-28 h-28 wide:w-36 wide:h-36 opacity-90">
            <circle cx="110" cy="110" r="58" fill="none" stroke="rgba(30, 41, 59, 0.55)" strokeWidth="3.5" />
            <circle cx="110" cy="110" r="54" fill="none" stroke="rgba(251, 191, 36, 0.55)" strokeWidth="1.5" />
            <line x1="110" y1="62" x2="110" y2="158" stroke="rgba(251, 191, 36, 0.75)" strokeWidth="1.4" />
            <line x1="62" y1="110" x2="158" y2="110" stroke="rgba(251, 191, 36, 0.75)" strokeWidth="1.4" />
            {[126, 140, 152].map((y, i) => (
              <line key={y} x1={102 - i * 3} y1={y} x2={118 + i * 3} y2={y} stroke="#fbbf24" strokeWidth="1.6" />
            ))}
            <circle cx="110" cy="110" r="2.6" fill="#f59e0b" />
          </svg>
          {hud.adsTargetDistance !== null && (
            <div className="absolute left-1/2 top-[58%] -translate-x-1/2 font-mono-hud text-[10px] font-bold text-amber-300 bg-black/65 px-2 py-0.5 rounded border border-amber-400/35">
              {hud.adsTargetDistance}m · APONTA ACIMA
            </div>
          )}
        </div>
      )}

      {/* Center Crosshair (hidden during optical ADS sights or death) */}
      {!showAds && hud.playerAlive && (() => {
        const crosshairColorHex =
          hud.crosshairColor === 'cyan'
            ? '#38bdf8'
            : hud.crosshairColor === 'red'
              ? '#ef4444'
              : hud.crosshairColor === 'yellow'
                ? '#fbbf24'
                : hud.crosshairColor === 'white'
                  ? '#ffffff'
                  : '#34d399';
        const baseGap =
          hud.crosshairSize === 'small' ? 5 : hud.crosshairSize === 'large' ? 14 : 9;
        const gap = hud.stance === 'sprinting' ? baseGap + 5 : hud.stance === 'crouching' ? Math.max(3, baseGap - 3) : baseGap;
        const wClass = hud.crosshairSize === 'small' ? 'w-2 h-0.5' : hud.crosshairSize === 'large' ? 'w-3.5 h-0.5' : 'w-2.5 h-0.5';
        const hClass = hud.crosshairSize === 'small' ? 'h-2 w-0.5' : hud.crosshairSize === 'large' ? 'h-3.5 w-0.5' : 'h-2.5 w-0.5';

        return (
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
            <div className="relative w-8 h-8 flex items-center justify-center">
              <span
                className={`absolute ${wClass} shadow transition-transform duration-75`}
                style={{ backgroundColor: crosshairColorHex, transform: `translateX(${-gap}px)` }}
              />
              <span
                className={`absolute ${wClass} shadow transition-transform duration-75`}
                style={{ backgroundColor: crosshairColorHex, transform: `translateX(${gap}px)` }}
              />
              <span
                className={`absolute ${hClass} shadow transition-transform duration-75`}
                style={{ backgroundColor: crosshairColorHex, transform: `translateY(${-gap}px)` }}
              />
              <span
                className={`absolute ${hClass} shadow transition-transform duration-75`}
                style={{ backgroundColor: crosshairColorHex, transform: `translateY(${gap}px)` }}
              />
              {hud.crosshairDot && (
                <span
                  className="w-1 h-1 rounded-full shadow"
                  style={{ backgroundColor: crosshairColorHex }}
                />
              )}
            </div>
          </div>
        );
      })()}

      {/* Centered Hitmarker (works in hipfire and optical ADS sights) */}
      {hud.hitMarkerTimer > 0 && hud.playerAlive && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center">
          <svg viewBox="0 0 24 24" className="w-6 h-6">
            <path
              d="M5 5l4 4M19 5l-4 4M5 19l4-4M19 19l-4-4"
              stroke={hud.hitMarkerHeadshot ? '#ef4444' : '#ffffff'}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        </div>
      )}

      {/* TOP BAR: Minimap (Left) | Match Score + Compass + Toasts (Center) | Pause + Grid (Right) */}
      <div className="flex items-start justify-between gap-1.5 compact:gap-1 p-1.5 wide:p-3.5 short:p-1.5 compact:p-1.5">
        {/* Top-Left: Minimap + Conversational Radio Feed (Survival mode only) */}
        <div className="flex flex-col short:flex-row short:items-start gap-1.5 compact:gap-1 w-[80px] compact:w-[64px] wide:w-auto wide:max-w-[270px] short:w-auto short:max-w-[222px] shrink-0">
          <Minimap mapId={hud.currentMapId} blips={hud.minimapBlips} healthStations={hud.healthStations} mysteryChests={hud.mysteryChests} shieldPickups={hud.shieldPickups} />
          {!hud.isOnline && hud.radioFeed.length > 0 && (
            <div className="flex flex-col gap-1 w-full short:w-auto short:max-w-[142px] compact:short:max-w-[108px]">
              {hud.radioFeed.slice(0, 3).map((msg, idx) => {
                const isAlly = msg.team === hud.playerTeam;
                return (
                  <div
                    key={msg.id}
                    className={`rounded-md bg-[#0e121b]/84 border ${
                      isAlly ? 'border-blue-400/20' : 'border-red-400/25'
                    } px-1.5 wide:px-2 py-1 text-[9px] wide:text-[11px] short:text-[9.5px] leading-tight break-words ${
                      idx === 1 ? 'hidden wide:block short:hidden opacity-90' : idx >= 2 ? 'hidden wider:block short:hidden opacity-75' : ''
                    }`}
                  >
                    <span className={`font-bold ${msg.team === 'blue' ? 'text-blue-400' : 'text-red-400'}`}>
                      {msg.sender}
                      <span className="text-[9px] font-semibold opacity-80">
                        {isAlly ? ' · ALIADO' : ' · INIMIGO'}
                      </span>
                      :{' '}
                    </span>
                    <span className="text-slate-100">{msg.text}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top-Center: 4v4 Scoreboard Strip + Compass + Spawn Shield / Streak / Medkit Toasts */}
        <div className="flex flex-col items-center gap-1 min-w-0 flex-1 compact:scale-[0.86] compact:origin-top">
          {hud.gameMode === 'sobrevivencia' ? (
            <div
              className="flex max-w-full items-stretch rounded-md overflow-hidden border border-red-400/35 bg-[#0d111a]/88 shadow-lg"
              aria-label={`Sobrevivência, onda ${Math.max(1, hud.survivalWave)}, restam ${hud.survivalEnemiesRemaining} inimigos`}
            >
              <div
                className={`flex items-center gap-1 wide:gap-2 px-1 wide:px-2.5 py-1 text-white whitespace-nowrap ${
                  hud.playerTeam === 'blue' ? 'bg-blue-700/80' : 'bg-red-700/80'
                }`}
              >
                <div className="leading-none">
                  <div className="text-[10px] font-bold tracking-wider">TU</div>
                  <div className="compact:hidden text-[8px] wide:text-[9px] text-white/85 whitespace-nowrap">ABATES</div>
                </div>
                <span className="font-mono-hud text-base wide:text-lg font-extrabold">
                  {hud.playerTeam === 'blue' ? hud.blueScore : hud.redScore}
                </span>
              </div>

              <div className="px-1.5 wide:px-2.5 py-1 text-center flex flex-col justify-center bg-[#0b0e16]">
                <div className="font-display text-xs wide:text-sm font-extrabold text-amber-300 leading-none whitespace-nowrap">
                  ONDA {Math.max(1, hud.survivalWave)}
                </div>
                <div className="text-[8px] compact:text-[7px] font-semibold tracking-wide compact:tracking-normal text-slate-300 mt-0.5 whitespace-nowrap">
                  {hud.survivalIntermissionSec > 0
                    ? `PRÓXIMA EM ${hud.survivalIntermissionSec}S · ${formatTimer(hud.timeRemainingSec)}`
                    : `RESTAM ${hud.survivalEnemiesRemaining}/${hud.survivalWaveTotal} · ${formatTimer(hud.timeRemainingSec)}`}
                </div>
              </div>

              <div
                className={`flex items-center gap-1 wide:gap-2 px-1 wide:px-2.5 py-1 text-white whitespace-nowrap ${
                  hud.playerTeam === 'blue' ? 'bg-red-700/80' : 'bg-blue-700/80'
                }`}
              >
                <span className="font-mono-hud text-base wide:text-lg font-extrabold">
                  {hud.survivalEnemiesRemaining}
                </span>
                <div className="leading-none text-right">
                  <div className="text-[10px] compact:text-[9px] font-bold tracking-wide compact:tracking-normal">INIMIGOS</div>
                  <div className="text-[8px] wide:text-[9px] text-white/85 whitespace-nowrap">
                    {hud.survivalEnemiesAlive} VIVOS
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex max-w-full items-stretch rounded-md overflow-hidden border border-white/15 bg-[#0d111a]/88 shadow-lg">
              <div className="flex items-center gap-1 wide:gap-2 px-1 wide:px-2.5 py-1 bg-blue-700/80 text-white whitespace-nowrap">
                <div className="leading-none">
                  <div className="text-[10px] font-bold tracking-wider">AZUL</div>
                  <div className="compact:hidden text-[8px] wide:text-[9px] text-blue-100 whitespace-nowrap">{hud.blueAlive} VIVOS</div>
                </div>
                <span className="font-mono-hud text-base wide:text-lg font-extrabold">{hud.blueScore}</span>
              </div>

              <div className="px-1.5 wide:px-2.5 py-1 text-center flex flex-col justify-center bg-[#0b0e16]">
                <div className="font-mono-hud text-xs wide:text-sm font-bold text-white leading-none">
                  {formatTimer(hud.timeRemainingSec)}
                </div>
                <div className="compact:hidden text-[8px] font-semibold tracking-wider text-slate-400 mt-0.5 whitespace-nowrap">
                  PRIMEIRO A {hud.targetKills}
                </div>
              </div>

              <div className="flex items-center gap-1 wide:gap-2 px-1 wide:px-2.5 py-1 bg-red-700/80 text-white whitespace-nowrap">
                <span className="font-mono-hud text-base wide:text-lg font-extrabold">{hud.redScore}</span>
                <div className="leading-none text-right">
                  <div className="text-[10px] font-bold tracking-wider">VERM.</div>
                  <div className="compact:hidden text-[8px] wide:text-[9px] text-red-100 whitespace-nowrap">{hud.redAlive} VIVOS</div>
                </div>
              </div>
            </div>
          )}

          {/* Compass Strip */}
          <div className="relative w-20 compact:w-16 wide:w-44 h-4 wide:h-5 rounded bg-[#0d111a]/85 border border-white/15 flex items-center justify-center overflow-hidden">
            <span className="absolute top-0 left-1/2 -translate-x-1/2 w-0.5 h-1.5 bg-amber-400" />
            <span className="font-mono-hud text-[10px] wide:text-[11px] font-bold text-slate-100">{compassLabel}</span>
            {enemyRelativeDeg !== null && (
              <span
                className="absolute w-2 h-2 rounded-full bg-red-500 border border-white/80"
                style={{ left: `calc(50% + ${(enemyRelativeDeg / 55) * 42}%)`, transform: 'translateX(-50%)' }}
              />
            )}
          </div>

          {/* Spawn Protection / Streak / Health Station Toast */}
          {(hud.spawnProtected || hud.medkitNotice || hud.streakBanner) && hud.playerAlive && (
            <div
              className={`flex flex-col items-center gap-1 ${
                touchActive
                  ? 'absolute left-1/2 -translate-x-1/2 top-[134px] wide:static wide:translate-x-0 short:static short:translate-x-0'
                  : ''
              }`}
            >
              {hud.spawnProtected && (
                <div className="px-2.5 py-0.5 rounded-full bg-cyan-950/90 border border-cyan-400/60 text-[9px] wide:text-[10px] font-bold tracking-wider text-cyan-200 whitespace-nowrap">
                  ESCUDO DE REENTRADA
                </div>
              )}
              {hud.medkitNotice && (
                <div className="px-3 py-0.5 rounded-md bg-emerald-950/90 border border-emerald-400/60 text-[10px] wide:text-xs font-extrabold tracking-wide text-emerald-200 whitespace-nowrap">
                  {hud.medkitNotice}
                </div>
              )}
              {hud.streakBanner && (
                <div className="px-3 py-0.5 rounded-md bg-amber-950/90 border border-amber-400/70 font-display text-xs wide:text-sm font-extrabold tracking-wider text-amber-300 whitespace-nowrap">
                  {hud.streakBanner}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Top-Right: Camera Toggle, Pause & Scoreboard + Kill Feed */}
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <div className="flex items-center gap-1 wide:gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={onPauseClick}
              aria-label="Pausa"
              className="pointer-events-auto w-11 h-11 short:w-9 short:h-9 short:compact:w-9 short:compact:h-9 rounded-md bg-[#0d111a]/85 border border-white/15 hover:bg-white/15 flex items-center justify-center text-white transition-colors"
            >
              <Pause className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onScoreboardClick}
              aria-label="Placar"
              className="pointer-events-auto w-11 h-11 short:w-9 short:h-9 short:compact:w-9 short:compact:h-9 rounded-md bg-[#0d111a]/85 border border-white/15 hover:bg-white/15 flex items-center justify-center text-white transition-colors"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>

          {hud.killFeed.slice(0, 2).map((kf) => (
            <div
              key={kf.id}
              className="hidden wide:flex items-center gap-1.5 rounded bg-[#0d111a]/80 border border-white/10 px-2 py-0.5 text-[10px]"
            >
              <span className={kf.killerTeam === 'blue' ? 'text-blue-400 font-bold' : 'text-red-400 font-bold'}>
                {kf.killerName}
              </span>
              <span className="text-slate-400">[{kf.weaponLabel}{kf.headshot ? ' ★' : ''}]</span>
              <span className={kf.victimTeam === 'blue' ? 'text-blue-300' : 'text-red-300'}>{kf.victimName}</span>
            </div>
          ))}
        </div>
      </div>

      {/* BOTTOM-LEFT: Health, Armor, Stance & Zone. On touch portrait it sits
          ABOVE the joystick ring so the two never overlap. */}
      <div
        className={`absolute rounded-lg bg-[#0d111a]/88 border border-white/15 shadow-lg ${
          touchActive
            ? 'left-2 bottom-[136px] w-32 px-2.5 py-1.5 short:left-2 short:bottom-2 short:w-[124px] short:px-2 compact:left-1.5 compact:w-[112px] compact:px-2 compact:py-1 compact:bottom-[126px] short:compact:bottom-1.5'
            : 'left-3 bottom-3 w-36 wide:w-48 px-3 py-2'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className={`font-mono-hud ${touchActive ? 'text-lg' : 'text-xl wide:text-2xl'} font-extrabold text-white leading-none`}>{hud.hp}</span>
          <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className={`h-full transition-all duration-150 ${hud.hp <= 30 ? 'bg-red-500' : 'bg-blue-500'}`}
              style={{ width: `${Math.max(0, Math.min(100, hud.hp))}%` }}
            />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 mt-1.5 short:mt-1">
          <span className="text-[9px] wide:text-[10px] font-bold tracking-wider text-slate-400">COLETE</span>
          <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-slate-300 transition-all duration-150"
              style={{ width: `${Math.max(0, Math.min(100, hud.armor))}%` }}
            />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 mt-1.5 short:mt-1">
          <span className={`text-[9px] wide:text-[10px] font-bold tracking-wider ${hud.shield > 0 ? 'text-cyan-300' : 'text-slate-500'}`}>
            ESCUDO {hud.shield}/{hud.shieldMax}
          </span>
          <div className="flex-1 h-1.5 rounded-full bg-cyan-950/80 overflow-hidden">
            <div
              className="h-full bg-cyan-300 transition-all duration-150"
              style={{ width: `${Math.max(0, Math.min(100, (hud.shield / Math.max(1, hud.shieldMax)) * 100))}%` }}
            />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 mt-1">
          <span
            className={`text-[8.5px] wide:text-[9.5px] font-bold tracking-wider ${
              hud.staminaExhausted ? 'text-red-300' : 'text-cyan-300/90'
            }`}
          >
            {hud.staminaExhausted
              ? `DESCANSO ${Math.max(1, Math.ceil(hud.staminaCooldownRemaining))}S`
              : 'FÔLEGO'}
          </span>
          <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className={`h-full transition-all duration-100 ${
                hud.staminaExhausted
                  ? 'bg-red-500 animate-pulse'
                  : hud.stamina < 30
                    ? 'bg-amber-400'
                    : 'bg-cyan-400'
              }`}
              style={{ width: `${Math.max(0, Math.min(100, hud.stamina))}%` }}
            />
          </div>
        </div>
        <div className="flex items-center justify-between text-[9px] wide:text-[10px] font-bold tracking-wider mt-1.5 short:mt-1">
          <span className="text-blue-300">
            {hud.inCover ? (hud.coverLow ? 'COBERTURA BAIXA' : 'EM COBERTURA') : stanceText}
            {!hud.inCover && hud.lean !== 0 ? (hud.lean === -1 ? ' · ◀' : ' · ▶') : ''}
          </span>
          {!touchActive && <span className="text-slate-400 truncate max-w-[72px]">{hud.currentZone}</span>}
        </div>
      </div>

      {/* WEAPON READOUT CARD: Top-Right below buttons on mobile (ZERO overlap with touch controls), Bottom-Right on Desktop */}
      <div
        className={`absolute ${
          touchActive
            ? 'top-[68px] right-2 short:top-2 short:right-[90px] px-2 py-1 w-[118px] short:w-[112px] compact:top-[64px] compact:right-1.5 compact:w-[102px] short:compact:top-1.5 short:compact:right-[90px]'
            : 'bottom-3 right-3 px-3 py-2 min-w-[184px]'
        } rounded-lg bg-[#0d111a]/88 border border-amber-500/35 shadow-lg text-right`}
      >
        <div className="text-[9px] wide:text-[10px] font-bold tracking-wider text-amber-400">{weapon.name}</div>
        <div className={`font-mono-hud ${touchActive ? 'text-lg wide:text-xl' : 'text-2xl'} font-extrabold text-white leading-tight`}>
          {hud.weaponId === 'faca' ? '∞' : hud.isReloading ? 'RECARR...' : hud.ammoInMag}{' '}
          <span className="text-xs wide:text-sm font-normal text-slate-400">
            {hud.weaponId === 'faca' ? 'COSTAS = ABATE' : `/ ${hud.reserveAmmo !== null ? `${hud.reserveAmmo} FOG.` : '∞'}`}
          </span>
        </div>
        {hud.isReloading && (
          <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden my-1">
            <div
              className="h-full bg-amber-400"
              style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
            />
          </div>
        )}
        {!touchActive && (
          <div className="text-[9px] wide:text-[10px] font-bold tracking-wider text-slate-300">
            MIRA{' '}
            <span className={hud.adsActive ? 'text-amber-300' : 'text-slate-400'}>
              {hud.adsActive ? 'LIGADA' : 'DESLIGADA'}
            </span>
          </div>
        )}
        <div className={`${touchActive ? 'text-[8.5px] whitespace-nowrap' : 'text-[9px] wide:text-[10px]'} short:hidden font-semibold text-slate-400`}>
          {touchActive ? '' : 'GRANADA '}
          <span className="text-slate-200">{grenadeLabel}</span>
          <span className="ml-1 text-amber-300/80">· {hud.tacticalPoints} PTS</span>
          {!touchActive && (
            <button
              type="button"
              onClick={onOpenWeaponWheel}
              className="pointer-events-auto ml-2 px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[9px] text-amber-300"
            >
              [B] ARMAS
            </button>
          )}
        </div>
      </div>

      {/* Prompt contextual (PC): caixa mistério ao alcance */}
      {!touchActive && hud.interactPrompt && hud.playerAlive && (
        <div className="absolute left-1/2 -translate-x-1/2 bottom-[64px] rounded-full border-2 border-amber-300 bg-amber-500/90 px-4 py-1.5 text-[12px] font-extrabold text-black shadow-lg">
          E — {hud.interactPrompt}
        </div>
      )}
      {!touchActive && (hud.canCover || hud.inCover) && hud.playerAlive && !hud.interactPrompt && (
        <div className="absolute left-1/2 -translate-x-1/2 bottom-[64px] rounded-full border border-emerald-400/80 bg-[#0d111a]/85 px-3.5 py-1 text-[11px] font-bold text-emerald-200">
          {hud.inCover ? 'X — SAIR DA COBERTURA' : 'X — ENCOSTAR À COBERTURA'}
        </div>
      )}
      {hud.tempWeaponLabel && hud.tempWeaponSec > 0 && (
        <div className="absolute left-1/2 -translate-x-1/2 top-[86px] short:top-[70px] rounded-full border border-fuchsia-400/70 bg-[#0d111a]/85 px-3 py-0.5 text-[10px] font-extrabold tracking-wider text-fuchsia-200">
          {hud.tempWeaponLabel} TEMPORÁRIA · {hud.tempWeaponSec}S
        </div>
      )}
      {!touchActive && hud.adsActive && (
        <div className="absolute right-3 top-[38%] short:hidden rounded bg-[#0d111a]/70 px-1.5 py-0.5 text-[10px] font-bold text-slate-200">
          ZOOM {hud.adsZoom.toFixed(1)}x
        </div>
      )}

      {/* Botão de visão discreto (só telemóvel): pequeno, semi-transparente,
          na margem direita sob o zoom +/− — fora do minimapa, do placar e
          da mira. Esconde-se ao mirar (ADS) e morto, quando não faz falta.
          No PC não aparece: troca-se com a tecla V (ver ajuda em baixo). */}
      {touchActive && hud.playerAlive && !hud.adsActive && (
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onToggleCamera();
          }}
          aria-label="Alternar perspetiva 1ª ou 3ª pessoa"
          title="Alternar 1ª / 3ª Pessoa"
          className="pointer-events-auto absolute right-2 top-[38%] compact:top-[36%] short:right-auto short:left-2 short:top-auto short:bottom-[112px] compact:short:left-1.5 compact:short:bottom-[106px] w-11 h-11 rounded-full border flex flex-col items-center justify-center gap-0 opacity-80 active:opacity-100 active:scale-90 transition-transform duration-75 touch-control"
          style={{
            backgroundColor: hud.cameraPerspective === 'third' ? 'rgba(8,145,178,0.35)' : 'rgba(13,17,26,0.72)',
            borderColor: hud.cameraPerspective === 'third' ? 'rgba(103,232,249,0.7)' : 'rgba(255,255,255,0.25)',
            color: hud.cameraPerspective === 'third' ? '#a5f3fc' : '#e2e8f0',
          }}
        >
          <Eye className="w-4 h-4" />
          <span className="text-[8px] font-extrabold leading-none">
            {hud.cameraPerspective === 'third' ? '3ªP' : '1ªP'}
          </span>
        </button>
      )}

      {/* Desktop Control Hint Line (PC: teclado/rato, sem layout tátil) */}
      {!touchActive && (
        <div className="flex short:hidden absolute bottom-2.5 left-1/2 -translate-x-1/2 max-w-[96%] text-center rounded-2xl lg:rounded-full bg-[#0b0d12]/70 border border-white/10 px-3.5 py-1 text-[10px] lg:text-[11px] text-slate-200 lg:whitespace-nowrap">
          WASD Mover · X Cobertura · E Abrir/Inclinar · Q Inclinar · Botão Dir./F Mirar (faca: pesado) · +/- Zoom · C Agachar · Shift Correr · V 1ª/3ªP · R Recarr. · 7 Faca · G/T Granadas · B Armas
        </div>
      )}
    </div>
  );
};
