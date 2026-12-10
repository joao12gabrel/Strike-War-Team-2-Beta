import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Package, Shield, Swords, Users } from 'lucide-react';
import { FactionSelectModal } from './components/FactionSelectModal';
import { FriendsLobbyModal, type RoomLobbyState } from './components/FriendsLobbyModal';
import { GameHUD } from './components/GameHUD';
import { GameOverModal } from './components/GameOverModal';
import { InventoryModal } from './components/InventoryModal';
import { MobileTouchControls } from './components/MobileTouchControls';
import { ScoreboardModal } from './components/ScoreboardModal';
import { WeaponWheel } from './components/WeaponWheel';
import {
  FACTIONS,
  levelFromXp,
  loadPlayerLoadout,
  type PlayerLoadout,
  savePlayerLoadout,
  SOLDIER_CHARACTERS,
} from './game/customization';
import { GameEngine, type OnlineMatchConfig } from './game/GameEngine';
import { MAP_CATALOG, type MapId } from './game/mapConfigs';
import {
  advanceLoadingElapsed,
  isLoadingComplete,
  loadingProgressFromElapsed,
  MATCH_LOADING_DURATION_MS,
  MATCH_LOADING_HOLD_MS,
} from './game/loadingProgress';
import {
  SocketIORoomTransport,
  type PublicRoomSummary,
  type RoomJoinRequestState,
  type RoomVisibility,
} from './game/networkProtocol';
import type {
  DifficultyId,
  GameModeId,
  GamePhase,
  HudSnapshot,
  MatchSummary,
  TeamId,
  WeaponId,
} from './game/types';

// Arte própria gerada para o projeto (ver docs/CREDITOS-ASSETS.md):
// hero do menu em retrato (telemóvel) e paisagem (PC/horizontal) e painel
// de identidade de cada mapa, recortado da folha de mapas sem texto gerado
// (os nomes/marcos vêm da UI). Gerados por docs/previews/gerar_identidade_menu.py.
// Imports reais: o Vite emite as imagens para dist/assets/ (hash), que é
// o que o espaço serve. Caminhos em texto './src/assets/...' partiam lá.
import menuHeroPortraitUrl from './assets/images/menu-hero-retrato.webp';
import menuHeroWideUrl from './assets/images/menu-hero-paisagem.webp';
import mapaBairroUrl from './assets/images/mapa-bairro.webp';
import mapaIndustrialUrl from './assets/images/mapa-industrial.webp';
import mapaLabirintoUrl from './assets/images/mapa-labirinto.webp';
import mapaPortoUrl from './assets/images/mapa-porto.webp';
import mapaVilaUrl from './assets/images/mapa-vila.webp';
import loadingPortraitUrl from './assets/images/loading-mapa-retrato.webp';
import loadingWideUrl from './assets/images/loading-mapa-paisagem.webp';
const MENU_HERO_PORTRAIT: string = menuHeroPortraitUrl;
const MENU_HERO_WIDE: string = menuHeroWideUrl;
const MAP_PREVIEW_IMAGES: Record<MapId, string> = {
  bairro_urbano: mapaBairroUrl,
  complexo_industrial: mapaIndustrialUrl,
  labirinto_noturno: mapaLabirintoUrl,
  porto_docas: mapaPortoUrl,
  vila_abandonada: mapaVilaUrl,
};
// Cena central da imagem de loading gerada (ponte/túnel, azul vs vermelho),
// recortada sem os painéis nem textos fictícios da imagem original.
const LOADING_PORTRAIT: string = loadingPortraitUrl;
const LOADING_WIDE: string = loadingWideUrl;
/** Dentro do espaço/app o jogo corre num iframe. Aí o requestFullscreen
 *  do WebView deixa o ecrã preto; em vez disso o jogo arranca logo em
 *  modo maximizado horizontal rodado, sem botão e sem fullscreen real. */
const IS_EMBEDDED = (() => {
  try { return window.self !== window.top; } catch { return true; }
})();

const MAP_TIPS: Record<MapId, string> = {
  bairro_urbano: 'Controla a ponte, mas não te esqueças do túnel oeste e das casas.',
  complexo_industrial: 'Usa a ponte e os contentores como cobertura; ouve os passos no hangar.',
  labirinto_noturno: 'Avança devagar nas esquinas cegas e segue as guias ciano.',
  porto_docas: 'Entre contentores e barris, guarda os flancos do cais.',
  vila_abandonada: 'As ruínas dão cobertura baixa — espreita antes de atravessar.',
};

const LOADING_TIPS: string[] = [
  'Encosta-te a uma parede e prime COBERTURA: miras e disparas espreitando sem te expores.',
  'A caixa mistério pode dar XP, escudo ou até uma bazuca temporária.',
  'Ouve o rádio: os bots anunciam o que vão fazer — usa isso contra eles.',
  'Zoom +/− ajusta a mira; sensibilidade boa ganha duelos.',
  'A vida no centro do mapa regenera — controla-a com a tua equipa.',
];

/** Pontos táticos decorativos do loading (posição %, atraso e cor). */
const LOADING_DOTS: Array<{ left: string; top: string; delay: string; color: string }> = [
  { left: '12%', top: '34%', delay: '0s', color: 'bg-cyan-300' },
  { left: '82%', top: '28%', delay: '0.5s', color: 'bg-amber-300' },
  { left: '68%', top: '52%', delay: '1s', color: 'bg-blue-300' },
  { left: '24%', top: '58%', delay: '1.4s', color: 'bg-red-300' },
  { left: '90%', top: '64%', delay: '0.8s', color: 'bg-cyan-200' },
  { left: '45%', top: '22%', delay: '1.8s', color: 'bg-amber-200' },
];

/** Ecrã de loading animado do mapa selecionado — só ao clicar
 *  JOGAR/SOBREVIVER (nunca ao abrir a app: o menu abre direto): fundo
 *  Ken Burns, varredura tática, pontos a flutuar, dica a
 *  trocar com fade e percentagem/barra a subir suaves. Só transform/
 *  opacity — leve no telemóvel e sem tapar nome do mapa/dica/barra. */
const MapLoadingScreen: React.FC<{ mapId: MapId; progress: number; wide?: boolean }> = ({ mapId, progress, wide = false }) => {
  const map = MAP_CATALOG[mapId];
  // Progresso já vem suave e monotónico da origem (rAF com dt limitado).
  // Usar o valor float diretamente: o estado intermédio com
  // efeito + transition CSS que aqui estava fazia a barra atrasar e depois
  // apanhar de repente (sensação de salto) e custava um render extra/frame.
  const shownPct = Math.min(100, Math.max(0, progress));
  const pct = Math.round(shownPct);
  // Imagem de fundo a entrar com fade quando estiver pronta, em vez de
  // aparecer de repente por cima do gradiente (pop-in no Android).
  const bgSrc = wide ? LOADING_WIDE : LOADING_PORTRAIT;
  const [bgLoadedSrc, setBgLoadedSrc] = useState<string | null>(null);
  // Dica do mapa primeiro; depois roda pelas dicas táticas com fade.
  const tips = [MAP_TIPS[mapId], ...LOADING_TIPS];
  const [tipIndex, setTipIndex] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setTipIndex((i) => (i + 1) % tips.length), 2600);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapId]);
  return (
    // fixed inset-0 (não absolute dentro do contentor com área segura):
    // a imagem enche o ecrã inteiro, sem a faixa preta de 72px em baixo
    // em retrato; quem respeita a área segura é o conteúdo (.loading-frame).
    <div className="fixed inset-0 z-[70] overflow-hidden bg-[radial-gradient(120%_90%_at_50%_20%,#2b3a5e_0%,#16203a_45%,#0b0d12_100%)]" role="status" aria-label={`A carregar ${map.name}`}>
      <picture className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <img
          src={bgSrc}
          alt=""
          referrerPolicy="no-referrer"
          fetchPriority="high"
          decoding="async"
          onLoad={() => setBgLoadedSrc(bgSrc)}
          className={`loading-kenburns w-full h-full object-cover object-[center_42%] brightness-[0.82] transition-opacity duration-500 ${bgLoadedSrc === bgSrc ? 'opacity-100' : 'opacity-0'}`}
        />
      </picture>
      <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-black/70 via-black/15 to-black/85" aria-hidden="true" />
      {/* Varredura de luz tática a atravessar o ecrã */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <div className="loading-scan absolute top-[-10%] bottom-[-10%] left-0 w-1/3 bg-gradient-to-r from-transparent via-cyan-200/14 to-transparent" />
      </div>
      {/* Pontos táticos a flutuar */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        {LOADING_DOTS.map((d, i) => (
          <span
            key={i}
            className={`loading-dot absolute h-1.5 w-1.5 rounded-full ${d.color} shadow-[0_0_10px_rgba(165,243,252,0.9)]`}
            style={{ left: d.left, top: d.top, animationDelay: d.delay }}
          />
        ))}
      </div>
      <div className="loading-frame relative h-full flex flex-col justify-between gap-2 max-w-6xl mx-auto w-full">
        <div className="loading-rise min-h-0">
          <div className="text-[10px] wide:text-xs font-bold tracking-[0.28em] text-amber-400 hud-text-shadow">
            4V4 TÁTICO · AZUL VS VERMELHO
          </div>
          <h1 className="font-display text-4xl wide:text-6xl short:text-[26px] compact:text-2xl font-extrabold tracking-wide leading-none hud-text-shadow mt-1">
            <span className="text-white">STRIKE </span>
            <span className="text-blue-400">WAR </span>
            <span className="text-red-400">TEAM </span>
            <span className="text-amber-400">2 </span>
            <span className="align-middle text-[0.42em] font-extrabold tracking-[0.18em] text-amber-300 border border-amber-400/60 rounded px-1.5 py-0.5">BETA</span>
          </h1>
          {/* Mapa selecionado */}
          <div className="loading-rise mt-4 wide:mt-6 short:mt-1.5 compact:mt-1.5 w-[min(240px,72%)] wide:w-[320px] short:w-[196px] compact:w-[176px]" style={{ animationDelay: '0.12s' }}>
            <div className="relative">
              {/* Halo de luz a respirar atrás do cartão do mapa */}
              <span aria-hidden="true" className="loading-glow absolute -inset-2 rounded-2xl bg-cyan-400/25 blur-xl pointer-events-none" />
              <div className="relative rounded-xl overflow-hidden border border-white/25 shadow-2xl">
              <img
                src={MAP_PREVIEW_IMAGES[mapId]}
                alt=""
                referrerPolicy="no-referrer"
                className="loading-kenburns-soft w-full h-[104px] wide:h-[140px] short:h-[62px] compact:h-[54px] object-cover"
              />
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[3px]"
                style={{
                  background: `linear-gradient(90deg, #${map.fogColor.toString(16).padStart(6, '0')}, #${map.dirLightHex.toString(16).padStart(6, '0')})`,
                }}
              />
              </div>
            </div>
            <div className="font-display text-2xl wide:text-4xl short:text-xl compact:text-lg font-extrabold uppercase leading-[1.02] text-white hud-text-shadow mt-2 compact:mt-1">
              {map.name}
            </div>
            <div className="text-[10px] wide:text-xs font-bold tracking-wider text-cyan-300 hud-text-shadow mt-0.5">
              {map.tag}
            </div>
            <div className="hidden wide:block compact:hidden text-xs font-semibold text-amber-200 hud-text-shadow mt-1">
              ◆ {map.landmark}
            </div>
          </div>
        </div>
        {/* Dica + progresso */}
        {/* Sem backdrop-blur: painel já é quase opaco e o blur por cima da
            imagem animada custava frames em Android modesto. shrink-0 para
            a dica/barra nunca serem cortadas em horizontal baixo. */}
        <div className="loading-rise shrink-0 rounded-2xl border border-white/20 bg-[#080b14]/95 shadow-2xl px-4 py-3.5 wide:px-6 wide:py-5 short:py-2.5 compact:px-3 compact:py-2" style={{ animationDelay: '0.22s' }}>
          <div className="text-[10px] font-extrabold tracking-[0.24em] text-amber-400">DICA</div>
          <p key={tipIndex} className="loading-tip text-[15px] wide:text-lg short:text-[13px] compact:text-xs font-semibold text-slate-50 leading-snug mt-0.5">
            {tips[tipIndex]}
          </p>
          <div className="flex items-end justify-between gap-3 mt-3 short:mt-1.5">
            <span className="font-mono-hud text-[11px] wide:text-xs font-bold tracking-[0.22em] text-slate-300">
              A CARREGAR O MAPA<span className="loading-ellipsis">…</span>
            </span>
            <span className="font-display text-3xl wide:text-4xl short:text-[22px] font-extrabold text-orange-400 leading-none tabular-nums">
              {pct}%
            </span>
          </div>
          <div
            className="h-3 wide:h-3.5 rounded-full bg-white/12 border border-white/15 overflow-hidden mt-1.5"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            {/* Sem transition de width: o rAF já atualiza todos os frames;
                a transition fazia a barra atrasar e apanhar aos saltos. */}
            <div
              className="relative h-full rounded-full overflow-hidden bg-gradient-to-r from-blue-500 via-amber-400 to-orange-500 shadow-[0_0_14px_rgba(249,115,22,0.75)]"
              style={{ width: `${shownPct}%` }}
            >
              <span aria-hidden="true" className="loading-bar-stripes absolute inset-0" />
              <span aria-hidden="true" className="loading-bar-shine absolute top-0 bottom-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Loading de entrada na partida isolado (só JOGAR/SOBREVIVER): o
 * progresso vive aqui dentro, por isso os frames de rAF só
 * re-renderizam este ecrã — antes cada frame fazia setState na App
 * inteira (árvore enorme) e o preenchimento engasgava em Android.
 * O relógio é virtual com dt limitado por frame
 * (advanceLoadingElapsed): se algo bloquear a thread principal, a
 * barra retoma de onde estava em vez de saltar. onComplete é chamado
 * uma única vez, já depois de mostrar os 100%.
 * Ao abrir a app NÃO há loading nenhum: a fase inicial é 'title' e o
 * menu aparece direto.
 */
const MatchLoadingScreen: React.FC<{
  mapId: MapId;
  wide?: boolean;
  onComplete: () => void;
}> = ({ mapId, wide = false, onComplete }) => {
  const [progress, setProgress] = useState(0);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  useEffect(() => {
    let raf = 0;
    let holdTimer = 0;
    let last: number | null = null;
    let elapsed = 0;
    let finished = false;
    const tick = (now: number) => {
      if (last === null) {
        last = now;
        raf = requestAnimationFrame(tick);
        return;
      }
      elapsed = advanceLoadingElapsed(elapsed, now - last);
      last = now;
      setProgress(loadingProgressFromElapsed(elapsed, MATCH_LOADING_DURATION_MS));
      if (!isLoadingComplete(elapsed, MATCH_LOADING_DURATION_MS)) {
        raf = requestAnimationFrame(tick);
      } else if (!finished) {
        finished = true;
        // Mostrar os 100% um instante antes de entrar: sem corte brusco.
        holdTimer = window.setTimeout(() => onCompleteRef.current(), MATCH_LOADING_HOLD_MS);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(holdTimer);
    };
  }, []);
  return <MapLoadingScreen mapId={mapId} progress={progress} wide={wide} />;
};

const INITIAL_HUD: HudSnapshot = {
  hp: 100,
  armor: 60,
  shield: 0,
  shieldMax: 50,
  inCover: false,
  coverLow: false,
  canCover: false,
  interactPrompt: null,
  tempWeaponSec: 0,
  tempWeaponLabel: null,
  adsZoom: 1,
  aimAssist: true,
  stamina: 100,
  staminaExhausted: false,
  staminaCooldownRemaining: 0,
  cameraPerspective: 'first',
  playerAlive: true,
  respawnTimer: 0,
  spawnProtected: false,
  killStreak: 0,
  streakBanner: null,
  medkitNotice: null,
  stance: 'standing',
  lean: 0,
  weaponId: 'vk7',
  unlockedWeapons: ['vk7', 'm870', 'awpx', 'faca'],
  grenadeType: 'frag',
  fragGrenades: 5,
  smokeGrenades: 2,
  currentMapId: 'bairro_urbano',
  tacticalPoints: 300,
  ammoInMag: 60,
  magSize: 60,
  reserveAmmo: null,
  isReloading: false,
  reloadProgress: 0,
  adsActive: false,
  adsTargetDistance: null,
  grenadeCharge: 0,
  grenadesThrown: 0,
  blueScore: 0,
  redScore: 0,
  blueAlive: 4,
  redAlive: 4,
  timeRemainingSec: 300,
  targetKills: 25,
  playerYaw: 0,
  nearestEnemyBearingDeg: null,
  hitMarkerTimer: 0,
  hitMarkerHeadshot: false,
  damageFlashTimer: 0,
  damageDirectionRad: null,
  inSmoke: false,
  currentZone: 'Base Azul',
  nearCoverSide: 0,
  healthStations: [],
  mysteryChests: [],
  shieldPickups: [],
  scoreboard: [],
  minimapBlips: [],
  radioFeed: [],
  killFeed: [],
  isOnline: false,
  playerTeam: 'blue',
  gameMode: 'equipas',
  survivalWave: 0,
  survivalWavesCleared: 0,
  survivalEnemiesAlive: 0,
  survivalEnemiesRemaining: 0,
  survivalWaveTotal: 0,
  survivalIntermissionSec: 0,
  crosshairColor: 'green',
  crosshairSize: 'normal',
  crosshairDot: true,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const socketTransportRef = useRef<SocketIORoomTransport | null>(null);

  // Sem loading ao abrir: menu direto. O único loading é o de entrada
  // na partida (JOGAR/SOBREVIVER), isolado em MatchLoadingScreen.
  const [phase, setPhase] = useState<GamePhase>('title');
  const [matchLoading, setMatchLoading] = useState(false);
  const pendingStartRef = useRef<{
    opts?: { blueBotCount?: number; redBotCount?: number; online?: OnlineMatchConfig };
    mapId: MapId;
    difficulty: DifficultyId;
    targetKills: number;
    mode: GameModeId;
  } | null>(null);
  const [gameMode, setGameMode] = useState<GameModeId>('equipas');
  const [difficulty, setDifficulty] = useState<DifficultyId>('tatico');
  const [selectedMap, setSelectedMap] = useState<MapId>('bairro_urbano');
  const [targetKills, setTargetKills] = useState<number>(25);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [matchSummary, setMatchSummary] = useState<MatchSummary | null>(null);
  const [weaponWheelOpen, setWeaponWheelOpen] = useState(false);
  const [scoreboardOnlyOpen, setScoreboardOnlyOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [fullscreenNotice, setFullscreenNotice] = useState<string | null>(null);
  const fullscreenNoticeTimerRef = useRef<number | null>(null);
  // Modo maximizado seguro dentro do espaço/app (iframe): ocupa toda a área
  // disponível sem chamar requestFullscreen, que neste ambiente deixa o
  // ecrã preto e parte o canvas/WebGL.
  // Arranque automático em tela cheia segura dentro do espaço/app: sem
  // clicar em botão nenhum. O botão passa a servir só para sair/voltar.
  const [maximized] = useState(
    () =>
      IS_EMBEDDED ||
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(pointer: coarse)').matches),
  );
  const [viewportSize, setViewportSize] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 0,
    h: typeof window !== 'undefined' ? window.innerHeight : 0,
  }));
  const [viewportPortrait, setViewportPortrait] = useState(
    () => typeof window !== 'undefined' && window.innerHeight > window.innerWidth,
  );
  useEffect(() => {
    const update = () => {
      setViewportPortrait(window.innerHeight > window.innerWidth);
      // Medidas em px reais (visualViewport): 100dvh/100dvw dentro do
      // iframe do espaço davam tamanhos errados em alguns WebViews e o
      // contentor rodado ficava fora do ecrã/preto.
      setViewportSize({
        w: Math.round(window.visualViewport?.width ?? window.innerWidth),
        h: Math.round(window.visualViewport?.height ?? window.innerHeight),
      });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.visualViewport?.addEventListener('resize', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, []);
  // SEM rotação forçada: em retrato o jogo renderiza na vertical, legível,
  // com margens seguras e scroll normal; a apresentação horizontal só
  // acontece quando o aparelho está mesmo em horizontal. Rodar o contentor
  // 90° em retrato cortava o menu/HUD, punha botões sobre as bordas de
  // gestos do Android (o toque saía do jogo) e tornava controlos
  // inalcançáveis — queixas repetidas do João e achado P0 da auditoria.
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [forceTouchHud, setForceTouchHud] = useState(false);
  const rotatedLandscape = false;
  const autoNoticeShownRef = useRef(false);
  useEffect(() => {
    if (!maximized || autoNoticeShownRef.current) return;
    autoNoticeShownRef.current = true;
    if (window.innerHeight > window.innerWidth) {
      setFullscreenNotice('Joga em retrato ou roda o telemóvel para horizontal — como preferires.');
      fullscreenNoticeTimerRef.current = window.setTimeout(() => setFullscreenNotice(null), 4200);
    }
  }, []);
  useEffect(() => {
    document.body.dataset.rotatedLandscape = rotatedLandscape ? '1' : '0';
    // Área útil real do jogo (rodado já desconta a área segura): marca
    // ecrãs pequenos para a variante CSS `compact` encolher HUD/menu/
    // loading de forma fluida em qualquer telemóvel Android.
    // Área útil = viewport menos as margens seguras do contentor
    // (72px em baixo em retrato / 40px em horizontal, 8px dos lados no
    // tátil). Sem descontar isto, um horizontal 360px de altura parecia
    // "não compacto" mas só tinha ~320px úteis e o HUD sobrepunha-se.
    const touchMargins = isTouchDevice || forceTouchHud;
    const usableW = viewportSize.w - (touchMargins ? 16 : 0);
    const usableH =
      viewportSize.h - (touchMargins ? (viewportPortrait ? 72 : 40) : 0);
    document.body.dataset.compact =
      (viewportPortrait && usableW < 380) || (!viewportPortrait && usableH < 340)
        ? '1'
        : '0';
  }, [rotatedLandscape, viewportSize, viewportPortrait, isTouchDevice, forceTouchHud]);
  // Definições de mira persistidas; defaults afinados (1,15/0,95) só para
  // quem ainda não guardou preferência.
  const [sensitivityX, setSensitivityX] = useState<number>(() => {
    try {
      const v = Number(window.localStorage.getItem('strike_war_team_sens_x'));
      return Number.isFinite(v) && v >= 0.3 && v <= 3.5 ? v : 1.15;
    } catch { return 1.15; }
  });
  const [sensitivityY, setSensitivityY] = useState<number>(() => {
    try {
      const v = Number(window.localStorage.getItem('strike_war_team_sens_y'));
      return Number.isFinite(v) && v >= 0.3 && v <= 3.5 ? v : 0.95;
    } catch { return 0.95; }
  });
  const [aimAssist, setAimAssist] = useState<boolean>(() => {
    try { return window.localStorage.getItem('strike_war_team_aim_assist') !== '0'; } catch { return true; }
  });
  const [adsZoom, setAdsZoom] = useState<number>(() => {
    try {
      const v = Number(window.localStorage.getItem('strike_war_team_ads_zoom'));
      return Number.isFinite(v) && v >= 0.8 && v <= 1.5 ? Math.round(v * 10) / 10 : 1;
    } catch { return 1; }
  });

  // Customization, CS:GO Side/Factions & Friends Lobby state
  const [loadout, setLoadout] = useState<PlayerLoadout>(() => loadPlayerLoadout());
  const [factionModalOpen, setFactionModalOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  // Convite ?sala=CODE: lobby aberto logo no menu (sem loading inicial).
  const [lobbyOpen, setLobbyOpen] = useState(
    () => typeof window !== 'undefined' && Boolean(new URLSearchParams(window.location.search).get('sala')),
  );
  const [room, setRoom] = useState<RoomLobbyState | null>(null);
  const [roomMemberId, setRoomMemberId] = useState<string | null>(null);
  const [roomMemberToken, setRoomMemberToken] = useState<string | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [roomBusy, setRoomBusy] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [publicRoomsBusy, setPublicRoomsBusy] = useState(false);
  const [joinRequests, setJoinRequests] = useState<RoomJoinRequestState[]>([]);
  const [pendingJoin, setPendingJoin] = useState<{
    code: string;
    requestId: string;
    requestToken: string;
    expiresAt: number;
  } | null>(null);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [installHelpOpen, setInstallHelpOpen] = useState(false);
  const [appInstalled, setAppInstalled] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.matchMedia?.('(display-mode: fullscreen)').matches ||
      (window.navigator as any).standalone === true;
    setAppInstalled(Boolean(standalone));
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const onInstalled = () => {
      setAppInstalled(true);
      setInstallPrompt(null);
      setInstallHelpOpen(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    if (appInstalled) return;
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice.catch(() => null);
      if (choice?.outcome === 'accepted') setAppInstalled(true);
      setInstallPrompt(null);
      return;
    }
    setInstallHelpOpen(true);
  };

  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;
  const roomMemberIdRef = useRef<string | null>(roomMemberId);
  roomMemberIdRef.current = roomMemberId;
  const loadoutRef = useRef<PlayerLoadout>(loadout);
  loadoutRef.current = loadout;

  // Sync document.body.dataset.state & refresh earned tactical points when returning to title/gameover
  useEffect(() => {
    document.body.dataset.state = phase;
    if (phase === 'title' || phase === 'gameover') {
      setLoadout(loadPlayerLoadout());
    }
  }, [phase]);

  // Menu & Shop Soundtrack Audio
  useEffect(() => {
    const mode: 'none' | 'menu' | 'shop' =
      phase === 'title'
        ? inventoryOpen || factionModalOpen
          ? 'shop'
          : 'menu'
        : 'none';
    engineRef.current?.setMenuMusicMode(mode);
    if (mode === 'none') return;
    const unlockMenuAudio = () => {
      engineRef.current?.setMenuMusicMode(mode);
    };
    window.addEventListener('pointerdown', unlockMenuAudio, { once: true });
    window.addEventListener('keydown', unlockMenuAudio, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockMenuAudio);
      window.removeEventListener('keydown', unlockMenuAudio);
    };
  }, [phase, inventoryOpen, factionModalOpen]);

  // Deteção PC vs telemóvel pelo ponteiro PRIMÁRIO (não por maxTouchPoints:
  // um PC com ecrã tátil tem maxTouchPoints > 0 mas o ponteiro principal é
  // o rato fino — aí o layout é teclado/rato, sem joystick nem botões
  // táteis). Em aparelhos híbridos manda o ÚLTIMO input usado em jogo:
  // tocar no ecrã mostra os controlos táteis, rato/teclado esconde-os.
  useEffect(() => {
    const coarse = window.matchMedia('(pointer: coarse)');
    const fine = window.matchMedia('(pointer: fine)');
    const detect = () => setIsTouchDevice(coarse.matches && !fine.matches);
    detect();
    coarse.addEventListener?.('change', detect);
    fine.addEventListener?.('change', detect);
    const onPointerDown = (e: PointerEvent) => {
      if (phaseRef.current !== 'playing') return;
      if (e.pointerType === 'touch') setIsTouchDevice(true);
      else if (e.pointerType === 'mouse') setIsTouchDevice(false);
    };
    const onKeyDown = () => {
      if (phaseRef.current === 'playing') setIsTouchDevice(false);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      coarse.removeEventListener?.('change', detect);
      fine.removeEventListener?.('change', detect);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);


  // Ao maximizar/desmaximizar, avisar o motor para redesenhar no novo tamanho.
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
    const t = window.setTimeout(() => window.dispatchEvent(new Event('resize')), 180);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
  }, [maximized]);

  // Rede de segurança: se algum caminho antigo colocar o iframe em fullscreen
  // (ecrã preto no espaço/app), sair imediatamente para recuperar o jogo.
  useEffect(() => {
    if (!IS_EMBEDDED) return;
    const recover = () => {
      if (document.fullscreenElement) {
        void Promise.resolve(document.exitFullscreen?.()).catch(() => {});
      }
      window.dispatchEvent(new Event('resize'));
    };
    document.addEventListener('fullscreenchange', recover);
    document.addEventListener('webkitfullscreenchange', recover);
    return () => {
      document.removeEventListener('fullscreenchange', recover);
      document.removeEventListener('webkitfullscreenchange', recover);
    };
  }, []);

  /**
   * Pausar sem deixar input preso: a mira (ADS) tem de desligar AINDA em
   * fase 'playing' — depois de setPhase('paused') o motor ignora
   * setAds(false) e a mira ficava ligada ao retomar. Fogo/joystick o
   * motor limpa na pausa, mas desligar aqui também é inofensivo.
   * A granada em carga é cancelada pelo setPhase (sem atirar).
   */
  const pauseGame = useCallback((scoreboardOnly: boolean) => {
    const engine = engineRef.current;
    engine?.setTouchFire(false);
    engine?.setJoystickInput(0, 0);
    engine?.setAds(false);
    setWeaponWheelOpen(false);
    setScoreboardOnlyOpen(scoreboardOnly);
    engine?.setPhase('paused');
    setPhase('paused');
  }, []);

  const handleSelectMap = useCallback((mapId: MapId) => {
    setSelectedMap(mapId);
    engineRef.current?.setMap(mapId);
  }, []);

  const handleStartMatch = useCallback(
    (overrideOpts?: { blueBotCount?: number; redBotCount?: number; online?: OnlineMatchConfig; mapId?: MapId }) => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      setMatchSummary(null);
      setWeaponWheelOpen(false);
      setScoreboardOnlyOpen(false);
      setFactionModalOpen(false);
      setInventoryOpen(false);
      setLobbyOpen(false);
      // Loading do mapa selecionado antes de entrar (a partida arranca
      // quando o progresso chega a 100%, no efeito abaixo).
      pendingStartRef.current = {
        opts: overrideOpts,
        mapId: overrideOpts?.mapId ?? selectedMap,
        difficulty,
        targetKills,
        // Sala online é sempre 4v4; Sobrevivência é só contra bots.
        mode: overrideOpts?.online ? 'equipas' : gameMode,
      };
      setMatchLoading(true);
    },
    [difficulty, targetKills, selectedMap, gameMode],
  );

  // Fim do loading de partida (já mostrou 100%): arrancar a partida
  // pendente. O preenchimento 0->100% suave corre isolado em
  // MatchLoadingScreen (relógio virtual, sem saltos em Android).
  const handleMatchLoadingComplete = useCallback(() => {
    const pending = pendingStartRef.current;
    pendingStartRef.current = null;
    setMatchLoading(false);
    if (!pending) return;
    setPhase('playing');
    engineRef.current?.applyLoadout(loadoutRef.current);
    engineRef.current?.startMatch(pending.difficulty, pending.targetKills, {
      ...pending.opts,
      mapId: pending.mapId,
      mode: pending.mode,
    });
  }, []);

  const handleStartRef = useRef(handleStartMatch);
  handleStartRef.current = handleStartMatch;

  const launchOnlineRoomMatch = useCallback((updated: RoomLobbyState) => {
    const transport = socketTransportRef.current;
    const memberId = roomMemberIdRef.current;
    if (!transport || !memberId) return;
    const me = updated.members.find((m) => m.id === memberId);
    if (!me) return;

    setSelectedMap(updated.mapId);
    engineRef.current?.setMap(updated.mapId);
    const blueHumans = updated.members.filter((m) => m.team === 'blue').length;
    const redHumans = updated.members.filter((m) => m.team === 'red').length;
    handleStartRef.current({
      mapId: updated.mapId,
      blueBotCount: updated.fillWithBots ? Math.max(0, 4 - blueHumans) : 0,
      redBotCount: updated.fillWithBots ? Math.max(0, 4 - redHumans) : 0,
      online: {
        transport,
        roomCode: updated.code,
        selfMemberId: memberId,
        selfTeam: me.team,
        isHost: me.isHost,
        fillWithBots: updated.fillWithBots,
        members: updated.members,
      },
    });
  }, []);

  const launchOnlineRef = useRef(launchOnlineRoomMatch);
  launchOnlineRef.current = launchOnlineRoomMatch;

  // Mount Three.js WebGL Engine once & initialize Socket.io client transport
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const transport = new SocketIORoomTransport();
    socketTransportRef.current = transport;
    const unsubConn = transport.onConnectionChange(setSocketConnected);
    const unsubRoomState = transport.on('room:state', (updated) => {
      setRoom(updated);
    });
    const unsubRoomStarted = transport.on('room:started', (updated) => {
      setRoom(updated);
      if (phaseRef.current !== 'playing') {
        launchOnlineRef.current(updated);
      }
    });
    const unsubRoomErr = transport.on('room:error', ({ message }) => {
      setRoomError(message);
    });
    const unsubJoinRequests = transport.on('room:join_requests', ({ requests }) => {
      setJoinRequests(requests);
    });

    const engine = new GameEngine(container, {
      onHudUpdate: (snap) => setHud(snap),
      onMatchEnd: (summary) => {
        setMatchSummary(summary);
        setWeaponWheelOpen(false);
        setScoreboardOnlyOpen(false);
        setPhase('gameover');
      },
    });
    engine.applyLoadout(loadPlayerLoadout());
    engine.setLookSensitivity(sensitivityX, sensitivityY);
    engine.setAimAssistEnabled(aimAssist);
    engine.setAdsZoom(adsZoom);
    engineRef.current = engine;
    // Menu direto ao abrir: pedir já a música do menu (o efeito de
    // música correu antes de o motor existir; o desbloqueio por gesto
    // continua a tratar da política de autoplay).
    engine.setMenuMusicMode('menu');

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      handleStartRef.current();
    }
    // Sem loading inicial: o menu já está visível (fase 'title') e o
    // motor arranca também em 'title' por omissão.

    return () => {
      unsubConn();
      unsubRoomState();
      unsubRoomStarted();
      unsubRoomErr();
      unsubJoinRequests();
      transport.disconnect();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keyboard shortcuts for Menu Start, Pause (Esc/P), and Weapon Wheel (B/V)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phaseRef.current === 'title' && !inventoryOpen && !lobbyOpen && !factionModalOpen) {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStartRef.current();
        }
        return;
      }

      if (phaseRef.current === 'playing') {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          e.preventDefault();
          pauseGame(false);
        } else if (e.code === 'KeyB') {
          e.preventDefault();
          setWeaponWheelOpen((prev) => !prev);
        } else if (e.code === 'Tab') {
          e.preventDefault();
          setScoreboardOnlyOpen((prev) => !prev);
        }
      } else if (phaseRef.current === 'paused') {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          e.preventDefault();
          engineRef.current?.setPhase('playing');
          setPhase('playing');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inventoryOpen, lobbyOpen, factionModalOpen, pauseGame]);

  // Apply loadout changes immediately to engine & localStorage
  const handleChangeLoadout = (next: PlayerLoadout) => {
    setLoadout(next);
    loadoutRef.current = next;
    savePlayerLoadout(next);
    engineRef.current?.applyLoadout(next);
  };

  // Auto-join if ?sala=CODE in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('sala');
    if (code && phase === 'title' && !room) {
      handleJoinRoom(code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const refreshPublicRooms = useCallback(async () => {
    setPublicRoomsBusy(true);
    try {
      const res = await fetch('/api/rooms/public');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Online indisponível nesta versão (sem servidor).');
      setPublicRooms(Array.isArray(data.rooms) ? data.rooms : []);
    } catch {
      setPublicRooms([]);
    } finally {
      setPublicRoomsBusy(false);
    }
  }, []);

  // Painel de salas públicas: atualiza ao abrir o lobby e a cada 5 s
  // enquanto não estamos numa sala (salas cheias/em jogo saem da lista).
  useEffect(() => {
    if (!lobbyOpen || room) return;
    void refreshPublicRooms();
    const timer = window.setInterval(() => void refreshPublicRooms(), 5000);
    return () => window.clearInterval(timer);
  }, [lobbyOpen, room, refreshPublicRooms]);

  const enterAcceptedRoom = useCallback((acceptedRoom: RoomLobbyState, memberId: string, memberToken: string) => {
    setRoom(acceptedRoom);
    setRoomMemberId(memberId);
    setRoomMemberToken(memberToken);
    roomMemberIdRef.current = memberId;
    setSelectedMap(acceptedRoom.mapId);
    engineRef.current?.setMap(acceptedRoom.mapId);
    socketTransportRef.current?.joinRoom(acceptedRoom.code, memberId, memberToken);
  }, []);

  // Pedido a sala pública: fica pendente até o anfitrião aceitar/recusar
  // (polling do estado com o token do pedido; expira no servidor).
  useEffect(() => {
    if (!pendingJoin) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(pendingJoin.code)}/requests/${encodeURIComponent(pendingJoin.requestId)}/status`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ requestToken: pendingJoin.requestToken }),
          },
        );
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.ok && data.status === 'accepted' && data.room && data.memberId && data.memberToken) {
          setPendingJoin(null);
          setRoomError(null);
          enterAcceptedRoom(data.room, data.memberId, data.memberToken);
        } else if (!res.ok || data.status === 'rejected' || data.status === 'expired' || data.status === 'cancelled') {
          setPendingJoin(null);
          setRoomError(
            data.status === 'rejected'
              ? 'O anfitrião recusou o teu pedido de entrada.'
              : 'O pedido de entrada expirou. Tenta outra sala.',
          );
          void refreshPublicRooms();
        }
      } catch {
        /* rede instável: o próximo poll tenta outra vez até expirar */
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 1500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [pendingJoin, enterAcceptedRoom, refreshPublicRooms]);

  const handleCreateRoom = async (fillWithBots: boolean, visibility: RoomVisibility = 'private') => {
    setRoomBusy(true);
    setRoomError(null);
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostName: loadout.playerName || 'JOGADOR',
          team: loadout.playerSide,
          camo: loadout.soldierCamo,
          faction: loadout.playerFaction,
          characterId: loadout.onlineCharacterId ?? loadout.characterId,
          customAppearance: loadout.customAppearance,
          fillWithBots,
          visibility,
          mapId: selectedMap,
          difficulty,
          targetKills,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao criar sala');
      setJoinRequests([]);
      enterAcceptedRoom(data.room, data.memberId, data.memberToken);
    } catch (err) {
      setRoomError(err instanceof TypeError ? 'Online indisponível nesta versão (sem servidor). Podes jogar contra bots no botão JOGAR.' : err instanceof Error ? err.message : 'Erro ao criar sala');
    } finally {
      setRoomBusy(false);
    }
  };

  const handleRequestPublicRoom = async (code: string) => {
    setRoomBusy(true);
    setRoomError(null);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/request-join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: loadout.playerName || 'CONVIDADO',
          camo: loadout.soldierCamo,
          faction: loadout.playerFaction,
          characterId: loadout.onlineCharacterId ?? loadout.characterId,
          customAppearance: loadout.customAppearance,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível pedir entrada');
      setPendingJoin({
        code: data.code,
        requestId: data.requestId,
        requestToken: data.requestToken,
        expiresAt: data.expiresAt,
      });
    } catch (err) {
      setRoomError(err instanceof TypeError ? 'Online indisponível nesta versão (sem servidor). Podes jogar contra bots no botão JOGAR.' : err instanceof Error ? err.message : 'Não foi possível pedir entrada');
      void refreshPublicRooms();
    } finally {
      setRoomBusy(false);
    }
  };

  const handleCancelPendingJoin = async () => {
    if (!pendingJoin) return;
    const pending = pendingJoin;
    setPendingJoin(null);
    try {
      await fetch(
        `/api/rooms/${encodeURIComponent(pending.code)}/requests/${encodeURIComponent(pending.requestId)}/cancel`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ requestToken: pending.requestToken }),
        },
      );
    } catch {
      /* o pedido expira sozinho no servidor */
    }
    void refreshPublicRooms();
  };

  const handleJoinRoom = async (code: string) => {
    setRoomBusy(true);
    setRoomError(null);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: loadout.playerName || 'CONVIDADO',
          camo: loadout.soldierCamo,
          faction: loadout.playerFaction,
          characterId: loadout.onlineCharacterId ?? loadout.characterId,
          customAppearance: loadout.customAppearance,
        }),
      });
      const data = await res.json();
      if (!res.ok && data.requiresApproval) {
        // Código de sala pública não salta a aceitação do anfitrião.
        setRoomBusy(false);
        await handleRequestPublicRoom(code);
        return;
      }
      if (!res.ok) throw new Error(data.error || 'Sala não encontrada');
      enterAcceptedRoom(data.room, data.memberId, data.memberToken);
    } catch (err) {
      setRoomError(err instanceof TypeError ? 'Online indisponível nesta versão (sem servidor). Podes jogar contra bots no botão JOGAR.' : err instanceof Error ? err.message : 'Sala não encontrada');
    } finally {
      setRoomBusy(false);
    }
  };

  const handleDecideJoinRequest = async (requestId: string, accept: boolean) => {
    if (!room || !roomMemberId || !roomMemberToken) return;
    setRoomBusy(true);
    setRoomError(null);
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(room.code)}/requests/${encodeURIComponent(requestId)}/decision`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ memberId: roomMemberId, memberToken: roomMemberToken, accept }),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível decidir o pedido');
      if (data.room) setRoom(data.room);
      setJoinRequests((prev) => prev.filter((r) => r.requestId !== requestId));
    } catch (err) {
      setRoomError(err instanceof Error ? err.message : 'Não foi possível decidir o pedido');
    } finally {
      setRoomBusy(false);
    }
  };

  const handleSwitchRoomTeam = (team: TeamId) => {
    if (!room || !roomMemberId) return;
    setRoomError(null);
    socketTransportRef.current?.switchTeam(team);
  };

  const handleToggleRoomBots = (fillWithBots: boolean) => {
    if (!room || !roomMemberId) return;
    socketTransportRef.current?.toggleFillBots(fillWithBots);
  };

  const handleSetRoomVisibility = (visibility: RoomVisibility) => {
    if (!room || !roomMemberId) return;
    setRoomError(null);
    socketTransportRef.current?.setVisibility(visibility);
  };

  const handleStartRoomMatch = async () => {
    if (!room || !roomMemberId || !roomMemberToken) return;
    setRoomBusy(true);
    setRoomError(null);
    try {
      // REST primeiro: não depende do socket estar vinculado neste instante
      // (reconexão após trocar de app fazia o clique falhar em silêncio).
      const res = await fetch(`/api/rooms/${encodeURIComponent(room.code)}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId: roomMemberId, memberToken: roomMemberToken }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Não foi possível iniciar a partida.');
      if (data.room) {
        setRoom(data.room);
        if (data.room.status === 'playing' && phaseRef.current !== 'playing') {
          launchOnlineRef.current(data.room);
        }
      }
    } catch (err) {
      // Fallback por socket (ex.: REST falhou mas o socket está vivo).
      socketTransportRef.current?.startMatch();
      setRoomError(err instanceof Error ? err.message : 'Não foi possível iniciar a partida.');
    } finally {
      setRoomBusy(false);
    }
  };

  const handleLeaveRoom = () => {
    socketTransportRef.current?.leaveRoom();
    setRoom(null);
    setRoomMemberId(null);
    setRoomMemberToken(null);
    setJoinRequests([]);
    void refreshPublicRooms();
  };

  const showTouchControls = phase === 'playing' && (isTouchDevice || forceTouchHud);
  const myFaction = FACTIONS[loadout.playerFaction];
  const oppFaction = FACTIONS[loadout.enemyFaction];
  const isBlue = loadout.playerSide === 'blue';
  const levelProgress = levelFromXp(loadout.xp ?? 0);
  const selectedCharacter = SOLDIER_CHARACTERS[loadout.characterId];

  return (
    <div
      className={
        maximized
          ? 'fixed z-[70] overflow-hidden bg-[#0b0d12]'
          : 'relative w-full h-full overflow-hidden bg-[#0b0d12]'
      }
      style={
        maximized
          ? rotatedLandscape
            ? {
                // Horizontal rodado com medidas px do viewport real e
                // ÁREA SEGURA: o contentor NÃO ocupa o ecrã físico inteiro.
                // As extremidades do horizontal caem sobre a barra de
                // estado (topo físico) e o gesto Home (fundo físico); os
                // lados caem sobre os gestos Voltar das bordas. Sem esta
                // margem, botões colados às bordas faziam o toque sair do
                // jogo (fotos do João). Margens: 36px nas extremidades,
                // 24px nos lados — tudo clicável fica longe dos gestos.
                width: `${Math.max(320, viewportSize.h - 72)}px`,
                height: `${Math.max(240, viewportSize.w - 48)}px`,
                left: '50%',
                top: '50%',
                transform: 'translate(-50%, -50%) rotate(90deg)',
                transformOrigin: 'center center',
              }
            : {
                // Área segura generosa: no WebView Android a
                // safe-area-inset-bottom vem a 0 e a barra de navegação
                // do telefone tapava joystick/AGACHAR/DISPARAR (fotos do
                // João). Em telemóvel o contentor inteiro sobe 72px em
                // retrato e 40px em horizontal; HUD/controlos/menu são
                // absolute dentro dele, por isso sobem juntos e ficam
                // totalmente visíveis e tocáveis acima dos gestos.
                top: isTouchDevice || forceTouchHud ? 'max(env(safe-area-inset-top, 0px), 8px)' : 'env(safe-area-inset-top, 0px)',
                right: isTouchDevice || forceTouchHud ? 'max(env(safe-area-inset-right, 0px), 8px)' : 'env(safe-area-inset-right, 0px)',
                bottom:
                  isTouchDevice || forceTouchHud
                    ? viewportPortrait
                      ? 'max(env(safe-area-inset-bottom, 0px), 72px)'
                      : 'max(env(safe-area-inset-bottom, 0px), 40px)'
                    : 'env(safe-area-inset-bottom, 0px)',
                left: isTouchDevice || forceTouchHud ? 'max(env(safe-area-inset-left, 0px), 8px)' : 'env(safe-area-inset-left, 0px)',
              }
          : undefined
      }
    >
      {/* Isolated WebGL Mount Container */}
      <div
        ref={mountRef}
        data-testid="game-canvas-container"
        className={`absolute inset-0 w-full h-full ${phase === 'playing' ? '' : 'pointer-events-none'}`}
      />

      {fullscreenNotice && (
        <div
          className="absolute left-1/2 top-3 z-[60] -translate-x-1/2 pointer-events-none rounded-lg border border-amber-300/40 bg-black/85 px-3 py-2 text-center text-[11px] font-bold text-amber-100 shadow-2xl"
          role="status"
        >
          {fullscreenNotice}
        </div>
      )}

      {/* Único loading: entrada na partida ao clicar JOGAR/SOBREVIVER
          (0% -> 100% suave). Ao abrir a app o menu aparece direto. */}
      {matchLoading && (
        <MatchLoadingScreen
          mapId={pendingStartRef.current?.mapId ?? selectedMap}
          wide={rotatedLandscape || !viewportPortrait}
          onComplete={handleMatchLoadingComplete}
        />
      )}

      {/* PROFESSIONAL CENTERED CS:GO / GTA TITLE MENU OVER LIVE 3D MAP FLYOVER */}
      {phase === 'title' && (
        <div className="menu-touch-targets absolute inset-0 z-30 overflow-y-auto bg-[#0b0d12]">
          {/* Hero de fundo: retrato no telemóvel, paisagem no PC/horizontal.
              Escurecido e atrás dos painéis — nunca tapa controlos. */}
          <picture className="absolute inset-0 pointer-events-none" aria-hidden="true">
            <img
              src={rotatedLandscape || !viewportPortrait ? MENU_HERO_WIDE : MENU_HERO_PORTRAIT}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-[center_30%] brightness-[0.62] saturate-[1.05]"
            />
          </picture>
          <div
            className="absolute inset-0 pointer-events-none bg-gradient-to-b from-black/60 via-black/25 to-black/85"
            aria-hidden="true"
          />
          <div className="relative z-10 min-h-full flex flex-col justify-between p-3 wide:p-6 lg:p-8 short:p-2.5 compact:p-2 gap-3 short:gap-1.5">
            {/* Top Navigation Bar */}
            <header className="flex flex-wrap items-center justify-between gap-2 max-w-6xl w-full mx-auto">
              <div>
                <div className="text-[10px] wide:text-xs short:text-[9px] font-bold tracking-[0.24em] text-amber-400 hud-text-shadow">
                  4V4 TÁTICO · BAIRRO AO ENTARDECER
                </div>
                <h1 className="font-display text-3xl wide:text-5xl short:text-2xl compact:text-[26px] font-extrabold tracking-tight leading-[0.92] mt-0.5 hud-text-shadow">
                  <span className="text-white">STRIKE </span>
                  <span className="text-blue-400">WAR </span>
                  <span className="text-red-400">TEAM </span>
                  <span className="text-amber-400">2 </span>
                  <span className="align-middle text-[0.42em] font-extrabold tracking-[0.18em] text-amber-300 border border-amber-400/60 rounded px-1.5 py-0.5">BETA</span>
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 wide:gap-2">
                <button
                  type="button"
                  onClick={() => setFactionModalOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-2 short:py-1 short:px-2.5 rounded-lg bg-[#101624]/92 border border-amber-400/45 hover:border-amber-300 text-[11px] wide:text-xs font-bold tracking-wide text-amber-300 transition-colors"
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span>FACÇÕES</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInventoryOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-2 short:py-1 short:px-2.5 rounded-lg bg-[#101624]/92 border border-white/15 hover:border-amber-400/60 text-[11px] wide:text-xs font-bold tracking-wide text-slate-100 transition-colors"
                >
                  <Package className="w-3.5 h-3.5 text-amber-400" />
                  <span>INVENTÁRIO</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    socketTransportRef.current?.ensureSocket();
                    setLobbyOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 short:py-1 short:px-2.5 rounded-lg bg-[#101624]/92 border border-white/15 hover:border-blue-400/60 text-[11px] wide:text-xs font-bold tracking-wide text-slate-100 transition-colors"
                >
                  <Users className="w-3.5 h-3.5 text-blue-400" />
                  <span>SALA AMIGOS</span>
                </button>

                {!appInstalled && (
                  <button
                    type="button"
                    onClick={() => void handleInstallApp()}
                    className="flex items-center gap-1.5 px-3 py-2 short:py-1 short:px-2.5 rounded-lg bg-emerald-600/90 border border-emerald-300/50 hover:bg-emerald-500 text-[11px] wide:text-xs font-bold tracking-wide text-white transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>INSTALAR APP</span>
                  </button>
                )}
              </div>
            </header>

            {/* Centered Professional Showcase Card */}
            <main className="w-full max-w-3xl mx-auto my-auto">
              <div className="rounded-2xl border border-white/15 bg-[#0c111b]/90 shadow-2xl overflow-hidden">
                {/* Centered Hero Key Art Banner */}
                <div className="relative h-36 wide:h-44 lg:h-52 short:h-[76px] compact:h-28 w-full overflow-hidden border-b border-white/10">
                  <img
                    src={MENU_HERO_WIDE}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-[72%_38%]"
                  />
                  <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-[#0c111b] via-[#0c111b]/30 to-black/40" />
                  <div className="absolute bottom-2.5 short:bottom-1.5 left-4 right-4 flex items-end justify-between gap-2">
                    <div>
                      <span className="text-[10px] short:text-[9px] font-bold tracking-[0.22em] text-amber-400">
                        OPERADOR · {loadout.playerName}
                      </span>
                      <div className="font-display text-xl wide:text-3xl short:text-lg font-extrabold tracking-wide text-white leading-none hud-text-shadow">
                        {gameMode === 'sobrevivencia'
                          ? 'SOBREVIVÊNCIA · ONDAS DE BOTS'
                          : 'COMBATE 4V4 · PONTE, TÚNEL & CASAS'}
                      </div>
                    </div>
                    <span className="hidden wide:inline-block px-2.5 py-1 rounded bg-black/65 border border-white/15 font-mono-hud text-[11px] short:text-[10px] font-bold text-slate-200">
                      PC + TELEMÓVEL
                    </span>
                  </div>
                </div>

                {/* CS:GO Side + Combatants VS Strip & Match Controls */}
                <div className="p-3 wide:p-5 short:p-2.5 compact:p-2 space-y-3 short:space-y-1.5">
                  {/* Side & Factions Row */}
                  <div className="grid grid-cols-1 wide:grid-cols-12 gap-2.5 short:gap-2 items-stretch">
                    {/* Quick Side Toggle */}
                    <div className="wide:col-span-4 flex flex-col justify-between rounded-xl bg-[#131a29] border border-white/10 p-2.5 short:p-1.5">
                      <div className="text-[10px] short:text-[9px] font-bold tracking-wider text-slate-400 mb-1">
                        TEU LADO (CS:GO)
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleChangeLoadout({ ...loadout, playerSide: 'blue' })}
                          className={`flex items-center justify-center gap-1 py-2 short:py-1.5 px-2 rounded-lg text-xs font-extrabold border transition-colors ${
                            isBlue
                              ? 'bg-blue-600 border-blue-400 text-white'
                              : 'bg-[#0c111b] border-white/10 text-slate-300 hover:text-white'
                          }`}
                        >
                          <Shield className="w-3.5 h-3.5" />
                          <span>AZUL</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleChangeLoadout({ ...loadout, playerSide: 'red' })}
                          className={`flex items-center justify-center gap-1 py-2 short:py-1.5 px-2 rounded-lg text-xs font-extrabold border transition-colors ${
                            !isBlue
                              ? 'bg-red-600 border-red-400 text-white'
                              : 'bg-[#0c111b] border-white/10 text-slate-300 hover:text-white'
                          }`}
                        >
                          <Swords className="w-3.5 h-3.5" />
                          <span>VERM.</span>
                        </button>
                      </div>
                    </div>

                    {/* Visual Factions VS Button */}
                    <button
                      type="button"
                      onClick={() => setFactionModalOpen(true)}
                      className="wide:col-span-8 flex items-center justify-between gap-2.5 rounded-xl bg-[#131a29] hover:bg-[#182135] border border-white/10 hover:border-amber-400/50 p-2.5 short:p-1.5 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src={myFaction.image}
                          alt={myFaction.name}
                          referrerPolicy="no-referrer"
                          className={`w-11 h-11 short:w-9 short:h-9 rounded-lg object-cover border-2 shrink-0 ${
                            isBlue ? 'border-blue-400' : 'border-red-400'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-[9px] font-bold tracking-wider text-slate-400">
                            QUEM ÉS
                          </div>
                          <div className="font-display text-base wide:text-lg short:text-base font-extrabold text-white leading-tight truncate">
                            {myFaction.name}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-center shrink-0 px-1">
                        <span className="font-display text-sm font-extrabold text-amber-400">VS</span>
                        <span className="text-[9px] font-bold text-slate-400">ALTERAR</span>
                      </div>

                      <div className="flex items-center gap-2 min-w-0 text-right">
                        <div className="min-w-0">
                          <div className="text-[9px] font-bold tracking-wider text-slate-400">
                            INIMIGOS
                          </div>
                          <div className="font-display text-base wide:text-lg short:text-base font-extrabold text-white leading-tight truncate">
                            {oppFaction.name}
                          </div>
                        </div>
                        <img
                          src={oppFaction.image}
                          alt={oppFaction.name}
                          referrerPolicy="no-referrer"
                          className={`w-11 h-11 short:w-9 short:h-9 rounded-lg object-cover border-2 shrink-0 ${
                            isBlue ? 'border-red-400' : 'border-blue-400'
                          }`}
                        />
                      </div>
                    </button>
                  </div>

                  {/* Personagem / Operador — seleção no menu principal */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] short:text-[9px] font-bold tracking-wider text-slate-400">
                        PERSONAGEM · {selectedCharacter.name.toUpperCase()} — {selectedCharacter.callsign}
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setInventoryOpen(true)}
                          className="px-2 py-1 rounded-md bg-cyan-600/80 hover:bg-cyan-500 text-[10px] font-extrabold text-white whitespace-nowrap"
                        >
                          🎨 PERSONALIZAR GRÁTIS
                        </button>
                        <span className="text-[10px] font-bold text-cyan-300 font-mono-hud">
                          XP {levelProgress.xpIntoLevel}/{levelProgress.xpForNextLevel}
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden mb-1.5" aria-label={`Nível ${levelProgress.level}`}>
                      <div
                        className="h-full bg-gradient-to-r from-cyan-400 to-amber-400 rounded-full transition-all"
                        style={{ width: `${Math.round(levelProgress.progress01 * 100)}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5 pb-1 -mx-0.5 px-0.5">
                      {Object.values(SOLDIER_CHARACTERS).map((ch) => {
                        const owned = ch.cost === 0 || loadout.unlockedCharacters.includes(ch.id);
                        const active = loadout.characterId === ch.id;
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            title={`${ch.name} — ${ch.role}`}
                            onClick={() => {
                              if (owned) {
                                handleChangeLoadout({
                                  ...loadout,
                                  characterId: ch.id,
                                  onlineCharacterId: ch.id,
                                  headgearId: loadout.unlockedHeadgear.includes(ch.defaultHeadgear)
                                    ? ch.defaultHeadgear
                                    : loadout.headgearId,
                                });
                              } else {
                                setInventoryOpen(true);
                              }
                            }}
                            className={`shrink-0 w-[104px] short:w-[94px] compact:w-[88px] rounded-xl border p-2 short:p-1.5 text-left transition-all ${
                              active
                                ? 'bg-blue-600/25 border-blue-400 text-white shadow-md'
                                : owned
                                  ? 'bg-[#131a29] border-white/10 text-slate-200 hover:bg-[#182135]'
                                  : 'bg-[#0d1220] border-white/5 text-slate-400 hover:border-amber-400/50'
                            }`}
                          >
                            {ch.image ? (
                              <img
                                src={ch.image}
                                alt={ch.name}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="block w-full h-16 short:h-12 compact:h-12 rounded-lg object-cover object-top border border-white/25 mb-1"
                              />
                            ) : (
                              <span
                                className="block w-9 h-9 rounded-full border-2 border-white/25 mb-1"
                                style={{ background: `linear-gradient(135deg, ${ch.swatchCss[0]} 50%, ${ch.swatchCss[1]} 50%)` }}
                              />
                            )}
                            <span className="block font-display text-[13px] font-extrabold leading-tight truncate">{ch.name}</span>
                            <span className="block text-[8px] font-bold tracking-wider text-cyan-300">{ch.callsign}</span>
                            <span className={`block text-[9px] font-extrabold mt-0.5 ${active ? 'text-emerald-300' : owned ? 'text-slate-300' : 'text-amber-300'}`}>
                              {active ? 'ATIVO' : owned ? (ch.cost === 0 ? 'GRÁTIS · ESCOLHER' : 'ESCOLHER') : `🔒 ${ch.cost} PTS`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* CS:GO Arena / Map Selector */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] short:text-[9px] font-bold tracking-wider text-slate-400">
                        ESCOLHER ARENA / MAPA TÁTICO
                      </span>
                      <span className="text-[10px] font-bold text-amber-300 font-mono-hud">
                        NÍVEL {levelProgress.level} · 🏆 {loadout.tacticalPoints ?? 0} PTS
                      </span>
                    </div>
                    <div className="grid grid-cols-2 wide:grid-cols-3 gap-1.5 max-h-[38vh] short:max-h-none overflow-y-auto short:overflow-visible pr-0.5">
                      {Object.values(MAP_CATALOG).map((m) => {
                        const active = selectedMap === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => handleSelectMap(m.id)}
                            aria-pressed={active}
                            title={`${m.name} — ${m.landmark}. Clima: ${m.clima}.`}
                            className={`group relative overflow-hidden rounded-xl border text-left transition-all ${
                              active
                                ? 'bg-amber-500/20 border-amber-400 text-white shadow-[0_0_0_1px_rgba(251,191,36,0.55),0_8px_20px_rgba(0,0,0,0.45)]'
                                : 'bg-[#131a29] border-white/10 text-slate-300 hover:border-white/35 hover:bg-[#182135]'
                            }`}
                          >
                            {/* Painel de identidade do mapa (arte própria,
                                sem texto gerado — nome/marco vêm da UI) */}
                            <span className="relative block h-16 wide:h-20 short:h-11 compact:h-10 overflow-hidden">
                              <img
                                src={MAP_PREVIEW_IMAGES[m.id]}
                                alt=""
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className={`w-full h-full object-cover transition-all duration-300 group-hover:scale-[1.04] ${
                                  active ? 'brightness-110 saturate-[1.08]' : 'brightness-[0.82]'
                                }`}
                              />
                              <span
                                aria-hidden="true"
                                className="absolute inset-0 pointer-events-none bg-gradient-to-t from-black/75 via-black/10 to-transparent"
                              />
                              {/* Faixa de identidade: névoa → luz do mapa */}
                              <span
                                aria-hidden="true"
                                className="absolute inset-x-0 bottom-0 h-[3px]"
                                style={{
                                  background: `linear-gradient(90deg, #${m.fogColor.toString(16).padStart(6, '0')}, #${m.dirLightHex.toString(16).padStart(6, '0')})`,
                                }}
                              />
                              <span className="absolute bottom-1 left-2 right-2 flex items-end justify-between gap-1">
                                <span className="font-display text-[13px] wide:text-[15px] font-extrabold leading-[1.02] text-white hud-text-shadow">
                                  {m.name}
                                </span>
                                {active && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-400 text-black text-[8px] font-extrabold shrink-0 shadow">
                                    ATIVO
                                  </span>
                                )}
                              </span>
                            </span>
                            <span className="block p-2 pt-1.5 short:p-1.5 short:pt-1">
                              <span className="block text-[8.5px] wide:text-[9px] font-bold tracking-wider text-cyan-300 line-clamp-1">
                                {m.tag}
                              </span>
                              <span className="block text-[9px] wide:text-[10px] font-semibold text-amber-200/95 leading-snug mt-0.5 line-clamp-1">
                                ◆ {m.landmark.split('+')[0].split(',')[0].trim()}
                              </span>
                              <span className="hidden wide:block text-[10px] text-slate-400 leading-snug mt-0.5 line-clamp-1">
                                {m.clima}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Modo de jogo: 4v4 clássico ou Sobrevivência (ondas) */}
                  <div>
                    <div className="text-[10px] short:text-[9px] font-bold tracking-wider text-slate-400 mb-1 short:mb-0.5">
                      MODO DE JOGO
                    </div>
                    <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Modo de jogo">
                      <button
                        type="button"
                        aria-pressed={gameMode === 'equipas'}
                        onClick={() => setGameMode('equipas')}
                        className={`min-h-11 rounded-xl border px-3 py-2 text-left transition-colors ${
                          gameMode === 'equipas'
                            ? 'bg-blue-600/25 border-blue-400 text-white'
                            : 'bg-[#131a29] border-white/10 text-slate-300 hover:border-white/35'
                        }`}
                      >
                        <span className="block font-display text-base short:text-sm font-extrabold leading-tight">
                          EQUIPAS 4V4
                        </span>
                        <span className="block text-[10px] font-semibold text-slate-300 leading-snug">
                          Azul vs vermelho, com a tua equipa de bots
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={gameMode === 'sobrevivencia'}
                        onClick={() => setGameMode('sobrevivencia')}
                        className={`min-h-11 rounded-xl border px-3 py-2 text-left transition-colors ${
                          gameMode === 'sobrevivencia'
                            ? 'bg-red-600/25 border-red-400 text-white'
                            : 'bg-[#131a29] border-white/10 text-slate-300 hover:border-white/35'
                        }`}
                      >
                        <span className="block font-display text-base short:text-sm font-extrabold leading-tight">
                          SOBREVIVÊNCIA
                        </span>
                        <span className="block text-[10px] font-semibold text-slate-300 leading-snug">
                          A solo contra ondas de bots · sem reentrada
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Difficulty + Target Kills + Play CTA */}
                  <div className="grid grid-cols-1 wide:grid-cols-12 gap-2.5 short:gap-2 items-end">
                    <div className="wide:col-span-4">
                      <div className="text-[10px] short:text-[9px] font-bold tracking-wider text-slate-400 mb-1 short:mb-0.5">
                        DIFICULDADE
                      </div>
                      <div className="grid grid-cols-3 gap-1 bg-[#131a29] p-1 rounded-lg border border-white/10">
                        {(['recruta', 'tatico', 'veterano'] as DifficultyId[]).map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setDifficulty(d)}
                            className={`py-1.5 short:py-1 rounded text-[11px] font-bold capitalize transition-colors ${
                              difficulty === d
                                ? 'bg-blue-600 text-white'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            {d === 'tatico' ? 'Tático' : d === 'recruta' ? 'Recruta' : 'Veterano'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="wide:col-span-3">
                      <div className="text-[10px] short:text-[9px] font-bold tracking-wider text-slate-400 mb-1 short:mb-0.5">
                        {gameMode === 'sobrevivencia' ? 'ONDAS' : 'ABATES'}
                      </div>
                      {gameMode === 'sobrevivencia' ? (
                        <div className="flex items-center min-h-[34px] bg-[#131a29] px-2.5 py-1.5 rounded-lg border border-red-400/30 text-[11px] font-bold text-red-200 leading-snug">
                          Ondas sem fim, cada vez mais fortes
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-1 bg-[#131a29] p-1 rounded-lg border border-white/10">
                          {[15, 25, 40].map((k) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() => setTargetKills(k)}
                              className={`py-1.5 short:py-1 rounded font-mono-hud text-xs font-bold transition-colors ${
                                targetKills === k
                                  ? 'bg-amber-500 text-black'
                                  : 'text-slate-300 hover:text-white'
                              }`}
                            >
                              {k}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="wide:col-span-5">
                      <button
                        type="button"
                        data-start="true"
                        onClick={() => handleStartMatch()}
                        className={`w-full py-3 short:py-2 px-5 rounded-xl active:scale-[0.99] font-display text-2xl wide:text-3xl short:text-xl font-extrabold tracking-wider text-white shadow-xl transition-all ${
                          isBlue
                            ? 'bg-blue-600 hover:bg-blue-500'
                            : 'bg-red-600 hover:bg-red-500'
                        }`}
                      >
                        {gameMode === 'sobrevivencia' ? 'SOBREVIVER' : 'JOGAR AGORA'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </main>

            {/* Bottom Controls Legend */}
            <footer className="max-w-6xl w-full mx-auto text-center text-[11px] text-slate-300/90 hud-text-shadow short:hidden">
              Telemóvel: Joystick mover/correr · COBERTURA encosta à parede · ABRIR caixa mistério · +/- zoom da mira · PC: WASD · X Cobertura · E Abrir/Inclinar · Q Inclinar · +/- Zoom · V 1ª/3ª Pessoa · R Recarregar · G/T Granadas · B Armas
            </footer>
          </div>
        </div>
      )}

      {/* ACTIVE GAMEPLAY HUD & TOUCH CONTROLS */}
      {(phase === 'playing' || phase === 'paused') && (
        <GameHUD
          hud={hud}
          touchActive={showTouchControls}
          onPauseClick={() => pauseGame(false)}
          onScoreboardClick={() => pauseGame(true)}
          onOpenWeaponWheel={() => setWeaponWheelOpen(true)}
          onToggleCamera={() => engineRef.current?.toggleCameraPerspective()}
        />
      )}

      <MobileTouchControls
        visible={showTouchControls && !weaponWheelOpen && !scoreboardOnlyOpen}
        adsActive={hud.adsActive}
        stance={hud.stance}
        grenadeType={hud.grenadeType}
        grenadeCharging={hud.grenadeCharge > 0}
        fragGrenades={hud.fragGrenades}
        smokeGrenades={hud.smokeGrenades}
        weaponId={hud.weaponId}
        staminaExhausted={hud.staminaExhausted}
        staminaCooldownRemaining={hud.staminaCooldownRemaining}
        onJoystickMove={(x, y) => engineRef.current?.setJoystickInput(x, y)}
        onLookDelta={(dx, dy) => engineRef.current?.applyLookDelta(dx, dy, true)}
        onFireChange={(active) => engineRef.current?.setTouchFire(active)}
        onSetAds={(active) => engineRef.current?.setAds(active)}
        onToggleCrouch={() => engineRef.current?.toggleCrouch()}
        onJump={() => engineRef.current?.triggerJump()}
        onReload={() => engineRef.current?.triggerReload()}
        onOpenWeapons={() => setWeaponWheelOpen(true)}
        onGrenadeStart={(type) => engineRef.current?.beginGrenadeCharge(type)}
        onGrenadeRelease={() => engineRef.current?.releaseGrenadeThrow()}
        canCover={hud.canCover}
        inCover={hud.inCover}
        interactPrompt={hud.interactPrompt}
        adsZoom={hud.adsZoom}
        onToggleCover={() => engineRef.current?.toggleCover()}
        onInteract={() => engineRef.current?.interact()}
        onAdjustZoom={(steps) => {
          engineRef.current?.adjustAdsZoom(steps);
          const z = engineRef.current?.getAdsZoom() ?? 1;
          setAdsZoom(z);
          try { window.localStorage.setItem('strike_war_team_ads_zoom', String(z)); } catch { /* privado */ }
        }}
      />

      {/* GTA V WEAPON WHEEL */}
      <WeaponWheel
        open={weaponWheelOpen && phase === 'playing'}
        activeWeapon={hud.weaponId}
        activeGrenade={hud.grenadeType}
        unlockedWeapons={hud.unlockedWeapons}
        fragGrenades={hud.fragGrenades}
        smokeGrenades={hud.smokeGrenades}
        onSelect={(id: WeaponId) => engineRef.current?.selectWeapon(id)}
        onSelectGrenade={(gt) => engineRef.current?.setGrenadeType(gt)}
        onClose={() => setWeaponWheelOpen(false)}
      />

      {/* PAUSE & SCOREBOARD MODAL */}
      <ScoreboardModal
        open={phase === 'paused' || scoreboardOnlyOpen}
        isPaused={!scoreboardOnlyOpen}
        roomCode={room?.code ?? null}
        blueScore={hud.blueScore}
        redScore={hud.redScore}
        targetKills={hud.targetKills}
        scoreboard={hud.scoreboard}
        gameMode={hud.gameMode}
        playerTeam={hud.playerTeam}
        survivalWave={hud.survivalWave}
        survivalWavesCleared={hud.survivalWavesCleared}
        survivalEnemiesRemaining={hud.survivalEnemiesRemaining}
        muted={muted}
        forceTouchHud={isTouchDevice || forceTouchHud}
        sensitivityX={sensitivityX}
        sensitivityY={sensitivityY}
        crosshairColor={loadout.crosshairColor}
        crosshairSize={loadout.crosshairSize}
        crosshairDot={loadout.crosshairDot}
        onToggleMute={() => {
          const next = !muted;
          setMuted(next);
          engineRef.current?.setMuted(next);
        }}
        onToggleTouchHud={() => {
          // Interruptor manual na pausa: liga força os controlos táteis,
          // desliga esconde-os (o último input em jogo pode voltar a
          // mostrá-los em aparelhos híbridos).
          if (isTouchDevice || forceTouchHud) {
            setIsTouchDevice(false);
            setForceTouchHud(false);
          } else {
            setForceTouchHud(true);
          }
        }}
        aimAssist={aimAssist}
        adsZoom={adsZoom}
        onToggleAimAssist={() => {
          const next = !aimAssist;
          setAimAssist(next);
          try { window.localStorage.setItem('strike_war_team_aim_assist', next ? '1' : '0'); } catch { /* privado */ }
          engineRef.current?.setAimAssistEnabled(next);
        }}
        onChangeAdsZoom={(val) => {
          setAdsZoom(val);
          try { window.localStorage.setItem('strike_war_team_ads_zoom', String(val)); } catch { /* privado */ }
          engineRef.current?.setAdsZoom(val);
        }}
        onChangeSensitivityX={(val) => {
          setSensitivityX(val);
          try { window.localStorage.setItem('strike_war_team_sens_x', String(val)); } catch { /* privado */ }
          engineRef.current?.setLookSensitivity(val, sensitivityY);
        }}
        onChangeSensitivityY={(val) => {
          setSensitivityY(val);
          try { window.localStorage.setItem('strike_war_team_sens_y', String(val)); } catch { /* privado */ }
          engineRef.current?.setLookSensitivity(sensitivityX, val);
        }}
        onChangeCrosshairColor={(c) => {
          const next = { ...loadout, crosshairColor: c };
          setLoadout(next);
          savePlayerLoadout(next);
          engineRef.current?.applyLoadout(next);
        }}
        onChangeCrosshairSize={(s) => {
          const next = { ...loadout, crosshairSize: s };
          setLoadout(next);
          savePlayerLoadout(next);
          engineRef.current?.applyLoadout(next);
        }}
        onChangeCrosshairDot={(d) => {
          const next = { ...loadout, crosshairDot: d };
          setLoadout(next);
          savePlayerLoadout(next);
          engineRef.current?.applyLoadout(next);
        }}
        onResume={() => {
          setScoreboardOnlyOpen(false);
          engineRef.current?.setPhase('playing');
          setPhase('playing');
        }}
        onRestart={() => {
          if (room) {
            handleStartRoomMatch();
          } else {
            handleStartMatch();
          }
        }}
        onReturnTitle={() => {
          setScoreboardOnlyOpen(false);
          engineRef.current?.setPhase('title');
          setPhase('title');
        }}
      />

      {/* GAME OVER MODAL + GEMINI DECISION 1 REVIEW */}
      <GameOverModal
        summary={phase === 'gameover' ? matchSummary : null}
        onPlayAgain={() => {
          if (room) {
            handleStartRoomMatch();
          } else {
            handleStartMatch();
          }
        }}
        onReturnMenu={() => {
          setMatchSummary(null);
          engineRef.current?.setPhase('title');
          setPhase('title');
        }}
      />

      {/* CS:GO SIDE & FACTION PICKER MODAL */}
      <FactionSelectModal
        open={factionModalOpen && phase === 'title'}
        loadout={loadout}
        onChangeLoadout={handleChangeLoadout}
        onClose={() => setFactionModalOpen(false)}
      />

      {/* INVENTORY & CAMOUFLAGE MODAL */}
      <InventoryModal
        open={inventoryOpen && phase === 'title'}
        loadout={loadout}
        onChangeLoadout={handleChangeLoadout}
        onClose={() => setInventoryOpen(false)}
      />


      {installHelpOpen && phase === 'title' && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/75 p-2 wide:p-3" role="dialog" aria-label="Instalar Strike War Team 2 Beta">
          <div className="w-full min-w-0 max-w-md max-h-full overflow-y-auto overflow-x-hidden overscroll-contain rounded-xl border border-white/15 bg-[#0e131d]/95 p-4 wide:p-5 text-slate-100 shadow-2xl">
            <h2 className="font-display text-2xl font-extrabold text-white">INSTALAR / BAIXAR APP</h2>
            <p className="mt-2 text-sm text-slate-300">
              A app instala a partir do site do jogo em HTTPS, sem loja. Depois de instalada, jogas contra bots mesmo sem internet; online continua a precisar de rede.
            </p>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-200">
              <li>Abre o site do jogo no <strong>Chrome Android</strong> (não dentro de outra app).</li>
              <li>Toca no menu <strong>⋮</strong> do Chrome.</li>
              <li>Escolhe <strong>Instalar app</strong> ou <strong>Adicionar ao ecrã principal</strong>.</li>
              <li>Confirma em <strong>Instalar</strong>. O ícone Strike War Team 2 Beta fica no telemóvel.</li>
            </ol>
            <p className="mt-3 text-xs text-slate-400">
              Se a opção não aparecer, atualiza a página uma vez e aguarda uns segundos; em iPhone usa Partilhar → Adicionar ao ecrã principal.
            </p>
            <button type="button" onClick={() => setInstallHelpOpen(false)} className="mt-4 w-full rounded-lg bg-blue-600 px-4 py-2.5 font-display text-lg font-bold text-white hover:bg-blue-500">
              COMPREENDI
            </button>
          </div>
        </div>
      )}

      {/* FRIENDS ROOM & INVITE MODAL (REAL-TIME SOCKET.IO) */}
      <FriendsLobbyModal
        open={lobbyOpen && phase === 'title'}
        playerName={loadout.playerName}
        soldierCamo={loadout.soldierCamo}
        onlineCharacterName={SOLDIER_CHARACTERS[loadout.onlineCharacterId ?? loadout.characterId].name}
        customAppearance={loadout.customAppearance}
        room={room}
        selfMemberId={roomMemberId}
        socketConnected={socketConnected}
        busy={roomBusy}
        error={roomError}
        publicRooms={publicRooms}
        publicRoomsBusy={publicRoomsBusy}
        joinRequests={joinRequests}
        pendingJoinCode={pendingJoin?.code ?? null}
        onRefreshPublicRooms={() => void refreshPublicRooms()}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onRequestPublicRoom={(code) => void handleRequestPublicRoom(code)}
        onCancelPendingJoin={() => void handleCancelPendingJoin()}
        onDecideJoinRequest={(requestId, accept) => void handleDecideJoinRequest(requestId, accept)}
        onSetVisibility={handleSetRoomVisibility}
        onSwitchTeam={handleSwitchRoomTeam}
        onToggleFillBots={handleToggleRoomBots}
        onStartRoomMatch={handleStartRoomMatch}
        onLeaveRoom={handleLeaveRoom}
        onClose={() => setLobbyOpen(false)}
      />
    </div>
  );
}
