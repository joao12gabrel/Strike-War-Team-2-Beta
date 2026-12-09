import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ABANDONED_RUINS,
  BLUE_SPAWNS,
  HEALTH_STATIONS,
  HOUSES,
  MYSTERY_CHESTS,
  PROPS,
  SHIELD_PICKUPS,
  RED_SPAWNS,
  ROOFTOPS,
} from '../game/mapData';
import { MAP_CATALOG, type MapId } from '../game/mapConfigs';
import type { HealthStationHud, MinimapBlip, MysteryChestHud, ShieldPickupHud } from '../game/types';

/**
 * Identidade de cada mapa no minimapa. A arena tática (casas/ponte/túnel/
 * spawns do mapData) é a mesma nos 5 mapas — o que muda no jogo é o tema,
 * o clima e o marco visual (ver MAP_CATALOG). Por isso a base geométrica
 * fica igual (é a verdade do mapa) e cada mapa ganha paleta, etiqueta e
 * marco próprios: relógio, grua, torre de vigia, farol e capela.
 */
interface MapTheme {
  label: string;
  ground: [string, string, string];
  avenue: string;
  accent: string;
  overlay: string;
  overlayOpacity: number;
}
const MAP_THEMES: Record<MapId, MapTheme> = {
  bairro_urbano: {
    label: 'BAIRRO',
    ground: ['#2a2438', '#1e1a2c', '#262036'],
    avenue: '#3a3450',
    accent: '#fbbf24',
    overlay: '#f59e0b',
    overlayOpacity: 0.05,
  },
  complexo_industrial: {
    label: 'INDUSTRIAL',
    ground: ['#1d2733', '#141d28', '#1a2531'],
    avenue: '#2c3a4a',
    accent: '#facc15',
    overlay: '#38bdf8',
    overlayOpacity: 0.06,
  },
  labirinto_noturno: {
    label: 'LABIRINTO',
    ground: ['#101a2e', '#0a1220', '#0e1728'],
    avenue: '#1c2a44',
    accent: '#22d3ee',
    overlay: '#0ea5e9',
    overlayOpacity: 0.07,
  },
  porto_docas: {
    label: 'PORTO',
    ground: ['#2b2633', '#201c28', '#282231'],
    avenue: '#3d3547',
    accent: '#fb923c',
    overlay: '#f97316',
    overlayOpacity: 0.05,
  },
  vila_abandonada: {
    label: 'VILA',
    ground: ['#1f2a2c', '#16201f', '#1c2826'],
    avenue: '#2e3d3a',
    accent: '#a3b18a',
    overlay: '#64748b',
    overlayOpacity: 0.08,
  },
};

// Cores vivas das equipas: legíveis sobre as bases sombreadas e o asfalto.
const TEAM_FILL = { blue: '#2e90ff', red: '#ff3b30' } as const;
// Tempo que um inimigo continua assinalado (a desvanecer) na última posição
// avistada depois de sair de vista. Derivado dos blips existentes — o
// snapshot só traz visibleToPlayer (avistamento atual), sem recência.
const RECENT_ENEMY_MS = 3000;

interface MinimapProps {
  mapId?: MapId;
  blips: MinimapBlip[];
  healthStations?: HealthStationHud[];
  mysteryChests?: MysteryChestHud[];
  shieldPickups?: ShieldPickupHud[];
}

// Maps world X (-45..+45) -> 0..100, world Z (-55..+55) -> 0..100
// (norte = -Z = topo do minimapa)
function wx(x: number): number {
  return ((x + 45) / 90) * 100;
}
function wz(z: number): number {
  return ((z + 55) / 110) * 100;
}
/** Retângulo SVG a partir de limites do mundo (x1<x2, z1<z2). */
function R(x1: number, z1: number, x2: number, z2: number) {
  return { x: wx(x1), y: wz(z1), width: wx(x2) - wx(x1), height: wz(z2) - wz(z1) };
}
function hexCss(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`;
}

/**
 * Fundo tático estático (memoizado): quarteirões, ruas com faixas e
 * passadeiras, casas com telhado/portas/janelas, coberturas reais do
 * mapData (carros, caixas, barreiras, contentores, árvores, candeeiros),
 * ponte com rampas, túnel oeste, passagem subterrânea, passagem secreta
 * ténue, ruínas, zonas A/B, bases com spawns e grelha tática.
 * Só geometria/dados já existentes — nenhum dado novo de jogo.
 */
function useTacticalBackground(mapId: MapId) {
  return useMemo(() => {
    const theme = MAP_THEMES[mapId];
    const avenueDashes = [];
    for (let z = -52; z <= 52; z += 6) {
      if (Math.abs(z) < 7) continue; // sob a ponte não há faixa visível
      avenueDashes.push(
        <rect key={`av${z}`} {...R(-0.28, z, 0.28, z + 3)} fill="#f8e7b0" opacity="0.5" rx="0.3" />,
      );
    }
    const crossDashes = [];
    for (let x = -42; x <= 42; x += 6) {
      if (Math.abs(x) < 13 || (x > -35 && x < -23)) continue; // avenida + túnel
      crossDashes.push(
        <rect key={`cr${x}`} {...R(x, -0.28, x + 3, 0.28)} fill="#f8e7b0" opacity="0.35" rx="0.3" />,
      );
    }
    const crosswalk = (z: number) =>
      [-8.5, -5.7, -2.9, 2.9, 5.7, 8.5].map((x) => (
        <rect key={`cw${z}-${x}`} {...R(x - 1.1, z - 1.1, x + 1.1, z + 1.1)} fill="#e5e7eb" opacity="0.28" />
      ));

    const cover = PROPS.filter((p) => !p.id.includes('secret')).map((p) => {
      const cx = wx(p.x);
      const cy = wz(p.z);
      switch (p.kind) {
        case 'car': {
          const deg = (-(p.rotY ?? 0) * 180) / Math.PI;
          return (
            <g key={p.id} transform={`translate(${cx} ${cy}) rotate(${deg})`}>
              <rect x="-1.15" y="-2.45" width="2.3" height="4.9" rx="0.55" fill={hexCss(p.colorHex ?? 0x64748b)} stroke="#0b0f16" strokeWidth="0.45" />
              <rect x="-0.9" y="-1.15" width="1.8" height="1.9" rx="0.35" fill="#101826" opacity="0.85" />
              <rect x="-0.9" y="1.15" width="1.8" height="0.75" rx="0.3" fill="#dbeafe" opacity="0.35" />
            </g>
          );
        }
        case 'tree':
          return (
            <g key={p.id}>
              <ellipse cx={cx} cy={cy} rx="1.9" ry="1.55" fill="#14532d" opacity="0.9" />
              <ellipse cx={cx - 0.45} cy={cy - 0.4} rx="1.25" ry="1.0" fill="#22c55e" opacity="0.55" />
              <ellipse cx={cx} cy={cy} rx="0.38" ry="0.31" fill="#3f2d1d" />
            </g>
          );
        case 'streetlight':
          return (
            <g key={p.id}>
              <ellipse cx={cx} cy={cy} rx="1.7" ry="1.4" fill="#fbbf24" opacity="0.16" />
              <ellipse cx={cx} cy={cy} rx="0.55" ry="0.45" fill="#fde68a" stroke="#92400e" strokeWidth="0.3" />
            </g>
          );
        case 'barrier': {
          const w = p.w ?? 3.4;
          const d = p.d ?? 0.7;
          return (
            <g key={p.id}>
              <rect {...R(p.x - w / 2, p.z - d / 2, p.x + w / 2, p.z + d / 2)} fill="#cbd5e1" stroke="#334155" strokeWidth="0.4" rx="0.25" />
              <rect {...R(p.x - w / 2, p.z - d / 6, p.x + w / 2, p.z + d / 6)} fill="#f59e0b" opacity="0.9" />
            </g>
          );
        }
        case 'dumpster': {
          const w = p.w ?? 2.2;
          const d = p.d ?? 1.5;
          return (
            <g key={p.id}>
              <rect {...R(p.x - w / 2, p.z - d / 2, p.x + w / 2, p.z + d / 2)} fill="#1f4d3a" stroke="#0c241a" strokeWidth="0.4" rx="0.3" />
              <line x1={wx(p.x - w / 2)} y1={cy} x2={wx(p.x + w / 2)} y2={cy} stroke="#0c241a" strokeWidth="0.45" />
            </g>
          );
        }
        case 'ruin_wall': {
          const w = p.w ?? 1;
          const d = p.d ?? 1;
          return (
            <rect key={p.id} {...R(p.x - w / 2, p.z - d / 2, p.x + w / 2, p.z + d / 2)} fill="#6b5546" stroke="#a98a72" strokeWidth="0.35" />
          );
        }
        default: {
          // crate / hazard_crate
          const w = p.w ?? 1.8;
          const d = p.d ?? 1.8;
          const hazard = p.kind === 'hazard_crate';
          const r = R(p.x - w / 2, p.z - d / 2, p.x + w / 2, p.z + d / 2);
          return (
            <g key={p.id}>
              <rect {...r} fill={hazard ? '#8a6a2f' : '#5c6650'} stroke="#141a12" strokeWidth="0.4" rx="0.2" />
              <line x1={r.x} y1={r.y} x2={r.x + r.width} y2={r.y + r.height} stroke="#141a12" strokeWidth="0.35" opacity="0.7" />
              <line x1={r.x + r.width} y1={r.y} x2={r.x} y2={r.y + r.height} stroke="#141a12" strokeWidth="0.35" opacity="0.7" />
              {hazard && <rect x={r.x} y={r.y + r.height * 0.42} width={r.width} height={r.height * 0.16} fill="#f59e0b" opacity="0.85" />}
            </g>
          );
        }
      }
    });

    const houses = HOUSES.map((h) => {
      const r = R(h.x - h.w / 2, h.z - h.d / 2, h.x + h.w / 2, h.z + h.d / 2);
      const roof = { x: r.x + 1.1, y: r.y + 0.9, width: r.width - 2.2, height: r.height - 1.8 };
      const doorTick = (side: string, i: number) => {
        const t = 0.32 + i * 0.36;
        const common = { stroke: '#fde68a', strokeWidth: 1.15, strokeLinecap: 'round' as const };
        if (side === 'N') return <line key={side} x1={r.x + r.width * t - 1.4} y1={r.y} x2={r.x + r.width * t + 1.4} y2={r.y} {...common} />;
        if (side === 'S') return <line key={side} x1={r.x + r.width * t - 1.4} y1={r.y + r.height} x2={r.x + r.width * t + 1.4} y2={r.y + r.height} {...common} />;
        if (side === 'W') return <line key={side} x1={r.x} y1={r.y + r.height * t - 1.15} x2={r.x} y2={r.y + r.height * t + 1.15} {...common} />;
        return <line key={side} x1={r.x + r.width} y1={r.y + r.height * t - 1.15} x2={r.x + r.width} y2={r.y + r.height * t + 1.15} {...common} />;
      };
      return (
        <g key={h.id}>
          <rect x={r.x + 0.7} y={r.y + 0.9} width={r.width} height={r.height} fill="#000000" opacity="0.35" rx="0.6" />
          <rect {...r} fill={hexCss(h.wallColor)} stroke="#1c1410" strokeWidth="0.7" rx="0.6" />
          <rect {...roof} fill="url(#mm-roof)" stroke={hexCss(h.trimColor)} strokeWidth="0.55" rx="0.45" />
          <line x1={roof.x + 0.8} y1={roof.y + roof.height / 2} x2={roof.x + roof.width - 0.8} y2={roof.y + roof.height / 2} stroke="#000000" strokeWidth="0.6" opacity="0.35" />
          {[0.25, 0.5, 0.75].map((t) => (
            <line key={t} x1={roof.x + roof.width * t} y1={roof.y + 0.5} x2={roof.x + roof.width * t} y2={roof.y + roof.height - 0.5} stroke="#ffffff" strokeWidth="0.3" opacity="0.14" />
          ))}
          {h.doorSides.map(doorTick)}
          {h.windowSides.map((side) => (
            <g key={`w${side}`} fill="#bae6fd" opacity="0.75">
              {[0.3, 0.55, 0.8].map((t) =>
                side === 'N' || side === 'S' ? (
                  <rect key={t} x={r.x + r.width * t - 0.75} y={(side === 'N' ? r.y : r.y + r.height) - 0.35} width="1.5" height="0.7" />
                ) : (
                  <rect key={t} x={(side === 'W' ? r.x : r.x + r.width) - 0.35} y={r.y + r.height * t - 0.6} width="0.7" height="1.2" />
                ),
              )}
            </g>
          ))}
        </g>
      );
    });

    const spawnPads = (spawns: typeof BLUE_SPAWNS, color: string) =>
      spawns.map((s, i) => (
        <g key={`${color}-${i}`}>
          <ellipse cx={wx(s.x)} cy={wz(s.z)} rx="2.5" ry="2.05" fill="none" stroke={color} strokeWidth="0.55" opacity="0.75" />
          <ellipse cx={wx(s.x)} cy={wz(s.z)} rx="0.8" ry="0.65" fill={color} opacity="0.8" />
        </g>
      ));

    return (
      <>
        <defs>
          <linearGradient id="mm-ground" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={theme.ground[0]} />
            <stop offset="0.5" stopColor={theme.ground[1]} />
            <stop offset="1" stopColor={theme.ground[2]} />
          </linearGradient>
          <linearGradient id="mm-avenue" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor={theme.avenue} />
            <stop offset="0.5" stopColor={theme.ground[0]} />
            <stop offset="1" stopColor={theme.avenue} />
          </linearGradient>
          <linearGradient id="mm-base-red" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7f1d1d" stopOpacity="0.85" />
            <stop offset="1" stopColor="#450a0a" stopOpacity="0.25" />
          </linearGradient>
          <linearGradient id="mm-base-blue" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#172554" stopOpacity="0.25" />
            <stop offset="1" stopColor="#1d4ed8" stopOpacity="0.8" />
          </linearGradient>
          <linearGradient id="mm-roof" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#8a5a44" />
            <stop offset="0.55" stopColor="#6e4534" />
            <stop offset="1" stopColor="#54342a" />
          </linearGradient>
          <linearGradient id="mm-bridge" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7d8aa3" />
            <stop offset="0.5" stopColor="#55637c" />
            <stop offset="1" stopColor="#3d4a63" />
          </linearGradient>
          <linearGradient id="mm-tunnel" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#241a12" />
            <stop offset="0.5" stopColor="#4a3520" />
            <stop offset="1" stopColor="#241a12" />
          </linearGradient>
          <linearGradient id="mm-under" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#0b2b3f" />
            <stop offset="0.5" stopColor="#155e7d" />
            <stop offset="1" stopColor="#0b2b3f" />
          </linearGradient>
          <radialGradient id="mm-vignette" cx="0.5" cy="0.5" r="0.75">
            <stop offset="0.62" stopColor="#000000" stopOpacity="0" />
            <stop offset="1" stopColor="#000000" stopOpacity="0.42" />
          </radialGradient>
          <pattern id="mm-grid" width="10" height="8.18" patternUnits="userSpaceOnUse">
            <path d="M10 0H0V8.18" fill="none" stroke="#93c5fd" strokeWidth="0.22" opacity="0.16" />
          </pattern>
          <pattern id="mm-hatch-red" width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="1.15" height="3.4" fill="#ff3b30" opacity="0.16" />
          </pattern>
          <pattern id="mm-hatch-blue" width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <rect width="1.15" height="3.4" fill="#2e90ff" opacity="0.16" />
          </pattern>
          <pattern id="mm-speckle" width="4.6" height="3.8" patternUnits="userSpaceOnUse">
            <circle cx="0.8" cy="0.9" r="0.32" fill="#ffffff" opacity="0.10" />
            <circle cx="3.1" cy="2.4" r="0.26" fill="#000000" opacity="0.28" />
            <circle cx="1.9" cy="3.3" r="0.2" fill="#ffffff" opacity="0.07" />
          </pattern>
        </defs>

        {/* Chão / quarteirões */}
        <rect x="0" y="0" width="100" height="100" fill="url(#mm-ground)" />
        <rect {...R(-45, -55, -37, 55)} fill="#1e2739" />
        <rect {...R(31, -55, 45, 55)} fill="#212b3e" />
        <rect {...R(-23, -38, -11, 38)} fill="#1c2436" />
        <rect {...R(11, -38, 31, 38)} fill="#1d2538" />
        <rect x="0" y="0" width="100" height="100" fill="url(#mm-speckle)" />

        {/* Ruas: avenida central, transversal, praça este, beco oeste */}
        <rect {...R(-11, -55, 11, 55)} fill="url(#mm-avenue)" />
        <rect {...R(-45, -5.2, 45, 5.2)} fill="#2c3449" opacity="0.92" />
        <rect {...R(31, -38, 45, 38)} fill="#2a3247" opacity="0.75" />
        <rect {...R(-45, -38, -37.2, 38)} fill="#2a3247" opacity="0.75" />
        <rect {...R(-11, -55, -10.2, 55)} fill="#e5e7eb" opacity="0.32" />
        <rect {...R(10.2, -55, 11, 55)} fill="#e5e7eb" opacity="0.32" />
        {avenueDashes}
        {crossDashes}
        {crosswalk(9)}
        {crosswalk(-9)}

        {/* Bases */}
        <rect x="0" y="0" width="100" height={wz(-38)} fill="url(#mm-base-red)" />
        <rect x="0" y="0" width="100" height={wz(-38)} fill="url(#mm-hatch-red)" />
        <rect x="0" y={wz(38)} width="100" height={100 - wz(38)} fill="url(#mm-base-blue)" />
        <rect x="0" y={wz(38)} width="100" height={100 - wz(38)} fill="url(#mm-hatch-blue)" />
        <line x1="0" y1={wz(-38)} x2="100" y2={wz(-38)} stroke="#ff6b61" strokeWidth="0.65" strokeDasharray="3 1.6" opacity="0.85" />
        <line x1="0" y1={wz(38)} x2="100" y2={wz(38)} stroke="#5eb1ff" strokeWidth="0.65" strokeDasharray="3 1.6" opacity="0.85" />
        {spawnPads(RED_SPAWNS, '#ff8a80')}
        {spawnPads(BLUE_SPAWNS, '#8ec9ff')}

        {/* Passagem secreta: pista ténue a oeste do túnel (sem rótulo) */}
        <rect {...R(-36.6, -34, -34.2, 22.5)} fill="#f59e0b" opacity="0.07" />
        <rect {...R(-36.6, -34, -34.2, 22.5)} fill="none" stroke="#f59e0b" strokeWidth="0.55" strokeDasharray="1.1 2.3" opacity="0.42" />
        <ellipse cx={wx(-35.4)} cy={wz(-34)} rx="1.15" ry="0.94" fill="none" stroke="#f59e0b" strokeWidth="0.5" strokeDasharray="1 1" opacity="0.45" />

        {/* Túnel oeste */}
        <rect {...R(-33.5, -30, -24.5, 30)} fill="url(#mm-tunnel)" stroke="#d97706" strokeWidth="0.85" />
        <rect {...R(-32.6, -29, -25.4, 29)} fill="none" stroke="#fbbf24" strokeWidth="0.35" strokeDasharray="2.4 1.8" opacity="0.55" />
        {[-30, 30].map((z) => (
          <g key={`portal${z}`}>
            <rect {...R(-34.1, z - 1.1, -23.9, z + 1.1)} fill="#94a3b8" stroke="#1e293b" strokeWidth="0.45" rx="0.4" />
            <rect {...R(-32.8, z - 0.55, -25.2, z + 0.55)} fill="#0f0a06" />
          </g>
        ))}
        {/* abertura lateral a meio do túnel */}
        <rect {...R(-24.9, -3.2, -23.6, 3.2)} fill="#2c3449" />
        <text x={wx(-29)} y={wz(0)} textAnchor="middle" fontSize="4.7" fontWeight="800" fill="#fbbf24" letterSpacing="1.6" transform={`rotate(-90 ${wx(-29)} ${wz(0)})`}>
          TÚNEL
        </text>

        {/* Passagem subterrânea (sob a avenida, lado este) */}
        <rect {...R(6, -22, 10, 22)} fill="url(#mm-under)" stroke="#38bdf8" strokeWidth="0.8" strokeDasharray="2 1.3" />
        {[-18.5, 18.5].map((z) => (
          <g key={`under${z}`} stroke="#7dd3fc" strokeWidth="0.75" fill="none" opacity="0.9">
            <polyline points={`${wx(6.7)},${wz(z + (z > 0 ? 2.2 : -2.2))} ${wx(8)},${wz(z)} ${wx(9.3)},${wz(z + (z > 0 ? 2.2 : -2.2))}`} />
          </g>
        ))}
        <text x={wx(8)} y={wz(0)} textAnchor="middle" fontSize="3.5" fontWeight="800" fill="#bae6fd" letterSpacing="1.1" transform={`rotate(-90 ${wx(8)} ${wz(0)})`}>
          SUBTERRÂNEO
        </text>

        {/* Ruínas abandonadas (cantos este) */}
        {ABANDONED_RUINS.map((ruin) => (
          <g key={ruin.id}>
            <rect {...R(ruin.cx - 3.9, ruin.cz - 4.3, ruin.cx + 3.9, ruin.cz + 4.3)} fill="#3a2f28" opacity="0.72" stroke="#8a6a52" strokeWidth="0.55" strokeDasharray="2.2 1.4" />
            <text x={wx(ruin.cx)} y={wz(ruin.cz + ruin.s * 5.6)} textAnchor="middle" fontSize="3.1" fontWeight="700" fill="#c9a582" opacity="0.85">
              RUÍNA
            </text>
          </g>
        ))}

        {/* Casas + escadas de telhado */}
        {houses}
        {ROOFTOPS.map((roof) => {
          const r = R(roof.landingMinX, roof.landingMinZ, roof.landingMaxX, roof.landingMaxZ);
          return (
            <g key={roof.houseId}>
              <rect {...r} fill="#64748b" stroke="#1e293b" strokeWidth="0.45" />
              {[0.22, 0.45, 0.68].map((t) => (
                <line key={t} x1={r.x + 0.3} y1={r.y + r.height * t} x2={r.x + r.width - 0.3} y2={r.y + r.height * t} stroke="#e2e8f0" strokeWidth="0.4" opacity="0.7" />
              ))}
            </g>
          );
        })}

        {/* Coberturas reais (carros/caixas/barreiras/árvores/…) */}
        {cover}

        {/* Ponte central + rampas */}
        <rect x={wx(-21.5) + 0.6} y={wz(-3.8) + 0.9} width={wx(21.5) - wx(-21.5)} height={wz(3.8) - wz(-3.8)} fill="#000000" opacity="0.4" rx="0.7" />
        <rect {...R(-21.5, -3.8, 21.5, 3.8)} fill="url(#mm-bridge)" stroke="#cbd5e1" strokeWidth="0.8" rx="0.7" />
        <line x1={wx(-21.5)} y1={wz(-3.05)} x2={wx(21.5)} y2={wz(-3.05)} stroke="#fbbf24" strokeWidth="0.65" opacity="0.9" />
        <line x1={wx(-21.5)} y1={wz(3.05)} x2={wx(21.5)} y2={wz(3.05)} stroke="#fbbf24" strokeWidth="0.65" opacity="0.9" />
        {[-18.5, -15.5, 15.5, 18.5].map((x) => (
          <polyline
            key={`ramp${x}`}
            points={`${wx(x)},${wz(-1.9)} ${wx(x + (x < 0 ? 1.7 : -1.7))},${wz(0)} ${wx(x)},${wz(1.9)}`}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="0.8"
            opacity="0.8"
          />
        ))}
        {[-10, -3.4, 3.4, 10].map((x) => (
          <rect key={`dash${x}`} {...R(x - 1.5, -0.28, x + 1.5, 0.28)} fill="#ffffff" opacity="0.55" rx="0.3" />
        ))}
        <g>
          <rect x={wx(0) - 8.6} y={wz(0) - 2.55} width="17.2" height="5.1" rx="2.55" fill="#0b1220" opacity="0.82" stroke="#fbbf24" strokeWidth="0.5" />
          <text x={wx(0)} y={wz(0) + 1.75} textAnchor="middle" fontSize="4.7" fontWeight="800" fill="#fde68a" letterSpacing="1.2">
            PONTE
          </text>
        </g>

        {/* Zonas A (Praça Este) / B (Beco Oeste) */}
        {[
          { letter: 'A', x: 40.5, color: '#fbbf24' },
          { letter: 'B', x: -41, color: '#38bdf8' },
        ].map(({ letter, x, color }) => (
          <g key={letter}>
            <ellipse cx={wx(x)} cy={wz(0)} rx="4.6" ry="3.76" fill="#0b1220" opacity="0.72" stroke={color} strokeWidth="0.85" />
            <ellipse cx={wx(x)} cy={wz(0)} rx="3.55" ry="2.9" fill="none" stroke={color} strokeWidth="0.4" strokeDasharray="1.6 1.2" opacity="0.8" />
            <text x={wx(x)} y={wz(0) + 2.15} textAnchor="middle" fontSize="6" fontWeight="900" fill={color}>
              {letter}
            </text>
          </g>
        ))}

        {/* Tema do mapa selecionado: véu de cor + marco visual próprio.
            Só identidade — não inventa paredes/rotas que não existam. */}
        <rect x="0" y="0" width="100" height="100" fill={theme.overlay} opacity={theme.overlayOpacity} pointerEvents="none" />
        {mapId === 'bairro_urbano' && (
          <g pointerEvents="none">
            {/* Torre do Relógio (nordeste) + bandeirinhas sobre a avenida */}
            <ellipse cx={wx(38)} cy={wz(-44)} rx="3.4" ry="2.8" fill="#0b1220" opacity="0.85" stroke={theme.accent} strokeWidth="0.8" />
            <ellipse cx={wx(38)} cy={wz(-44)} rx="2.1" ry="1.72" fill="none" stroke="#fde68a" strokeWidth="0.7" />
            <line x1={wx(38)} y1={wz(-44)} x2={wx(38)} y2={wz(-44) - 1.5} stroke="#fde68a" strokeWidth="0.7" strokeLinecap="round" />
            <line x1={wx(38)} y1={wz(-44)} x2={wx(38) + 1.2} y2={wz(-44)} stroke="#fde68a" strokeWidth="0.7" strokeLinecap="round" />
            <text x={wx(38)} y={wz(-44) + 5.6} textAnchor="middle" fontSize="3.2" fontWeight="800" fill="#fde68a">RELÓGIO</text>
            {[-24, -12, 12, 24].map((z) => (
              <g key={`flag${z}`}>
                <line x1={wx(-9)} y1={wz(z)} x2={wx(9)} y2={wz(z)} stroke="#f8e7b0" strokeWidth="0.45" opacity="0.55" />
                {[-6, -2, 2, 6].map((x, i) => (
                  <polygon key={x} points={`${wx(x)},${wz(z)} ${wx(x) + 1.7},${wz(z)} ${wx(x) + 0.85},${wz(z) + 1.7}`} fill={i % 2 ? '#ff3b30' : '#2e90ff'} opacity="0.9" />
                ))}
              </g>
            ))}
          </g>
        )}
        {mapId === 'complexo_industrial' && (
          <g pointerEvents="none">
            {/* Pórtico-grua amarelo sobre a ponte + contentores empilhados */}
            <line x1={wx(-14)} y1={wz(-6.5)} x2={wx(-14)} y2={wz(6.5)} stroke={theme.accent} strokeWidth="1.5" opacity="0.95" />
            <line x1={wx(14)} y1={wz(-6.5)} x2={wx(14)} y2={wz(6.5)} stroke={theme.accent} strokeWidth="1.5" opacity="0.95" />
            <line x1={wx(-14)} y1={wz(0)} x2={wx(14)} y2={wz(0)} stroke={theme.accent} strokeWidth="1.1" strokeDasharray="3 1.6" opacity="0.9" />
            <rect x={wx(2) - 1.6} y={wz(0) - 1.5} width="3.2" height="3" fill="#0b1220" stroke={theme.accent} strokeWidth="0.7" />
            <text x={wx(0)} y={wz(-8.6)} textAnchor="middle" fontSize="3.4" fontWeight="800" fill="#fde047">GRUA</text>
            {[{ x: 36, z: -24 }, { x: 36, z: 24 }, { x: -40, z: -18 }, { x: -40, z: 18 }].map((c, i) => (
              <g key={`cont${i}`}>
                <rect {...R(c.x - 3.4, c.z - 5.5, c.x + 3.4, c.z + 5.5)} fill={i % 2 ? '#7c3f21' : '#1f4d5a'} stroke="#0b0f16" strokeWidth="0.5" opacity="0.92" />
                {[-3, 0, 3].map((dz) => (
                  <line key={dz} x1={wx(c.x - 3.4)} y1={wz(c.z + dz)} x2={wx(c.x + 3.4)} y2={wz(c.z + dz)} stroke="#0b0f16" strokeWidth="0.45" opacity="0.7" />
                ))}
              </g>
            ))}
            {/* Faixas de rota do hangar */}
            <rect {...R(-11, -38, -10.2, 38)} fill={theme.accent} opacity="0.5" />
            <rect {...R(10.2, -38, 11, 38)} fill={theme.accent} opacity="0.5" />
          </g>
        )}
        {mapId === 'labirinto_noturno' && (
          <g pointerEvents="none">
            {/* Guias ciano no chão + torre de vigia com anel ciano (NE) */}
            {[-28, 28].map((z) => (
              <line key={`guide${z}`} x1={wx(-20)} y1={wz(z)} x2={wx(20)} y2={wz(z)} stroke={theme.accent} strokeWidth="0.8" strokeDasharray="2.6 1.8" opacity="0.75" />
            ))}
            <line x1={wx(0)} y1={wz(-38)} x2={wx(0)} y2={wz(38)} stroke={theme.accent} strokeWidth="0.7" strokeDasharray="2.6 2.2" opacity="0.55" />
            <ellipse cx={wx(38)} cy={wz(-44)} rx="3.6" ry="2.95" fill="#0b1220" opacity="0.9" stroke={theme.accent} strokeWidth="0.9" />
            <ellipse cx={wx(38)} cy={wz(-44)} rx="2.2" ry="1.8" fill="none" stroke={theme.accent} strokeWidth="0.6" strokeDasharray="1.6 1.2" />
            <ellipse cx={wx(38)} cy={wz(-44)} rx="0.8" ry="0.65" fill={theme.accent} />
            <text x={wx(38)} y={wz(-44) + 5.8} textAnchor="middle" fontSize="3.2" fontWeight="800" fill="#a5f3fc">VIGIA</text>
            {/* Lua crescente */}
            <path d={`M ${wx(-40)} ${wz(-48)} a 3 2.45 0 1 0 2.2 4.6 a 2.4 1.96 0 1 1 -2.2 -4.6`} fill="#e0f2fe" opacity="0.9" />
          </g>
        )}
        {mapId === 'porto_docas' && (
          <g pointerEvents="none">
            {/* Água a este + farol às riscas no molhe + filas de contentores */}
            <rect {...R(41.5, -55, 45, 55)} fill="#155e7d" opacity="0.85" />
            {[-44, -28, -12, 4, 20, 36].map((z) => (
              <path key={`wave${z}`} d={`M ${wx(42)} ${wz(z)} q 0.8 -0.9 1.6 0 t 1.6 0`} fill="none" stroke="#bae6fd" strokeWidth="0.55" opacity="0.8" />
            ))}
            <ellipse cx={wx(38)} cy={wz(-44)} rx="3.2" ry="2.62" fill="#f8fafc" stroke="#991b1b" strokeWidth="0.9" />
            <ellipse cx={wx(38)} cy={wz(-44)} rx="1.9" ry="1.55" fill="#dc2626" />
            <ellipse cx={wx(38)} cy={wz(-44)} rx="0.8" ry="0.65" fill="#fef9c3" />
            <polygon points={`${wx(38)},${wz(-44)} ${wx(24)},${wz(-50)} ${wx(24)},${wz(-38)}`} fill="#fef9c3" opacity="0.18" />
            <text x={wx(38)} y={wz(-44) + 5.6} textAnchor="middle" fontSize="3.2" fontWeight="800" fill="#fed7aa">FAROL</text>
            {[{ x: 35, z: -20 }, { x: 35, z: 20 }, { x: -40, z: 0 }].map((c, i) => (
              <g key={`dock${i}`}>
                <rect {...R(c.x - 3.2, c.z - 6, c.x + 3.2, c.z + 6)} fill={i % 2 ? '#8a3324' : '#24506b'} stroke="#0b0f16" strokeWidth="0.5" opacity="0.92" />
                {[-3.5, 0, 3.5].map((dz) => (
                  <line key={dz} x1={wx(c.x - 3.2)} y1={wz(c.z + dz)} x2={wx(c.x + 3.2)} y2={wz(c.z + dz)} stroke="#0b0f16" strokeWidth="0.45" opacity="0.7" />
                ))}
              </g>
            ))}
          </g>
        )}
        {mapId === 'vila_abandonada' && (
          <g pointerEvents="none">
            {/* Capela em ruínas com sino (NE) + muros partidos/árvores mortas */}
            <g>
              <rect {...R(34.5, -48, 41.5, -40)} fill="#3a3f3a" stroke={theme.accent} strokeWidth="0.7" strokeDasharray="2.2 1.3" opacity="0.95" />
              <line x1={wx(38)} y1={wz(-47)} x2={wx(38)} y2={wz(-43.4)} stroke="#e7e5e4" strokeWidth="0.8" strokeLinecap="round" />
              <line x1={wx(36.6)} y1={wz(-45.8)} x2={wx(39.4)} y2={wz(-45.8)} stroke="#e7e5e4" strokeWidth="0.8" strokeLinecap="round" />
              <text x={wx(38)} y={wz(-44) + 6.4} textAnchor="middle" fontSize="3.2" fontWeight="800" fill="#d6d3c4">CAPELA</text>
            </g>
            {[{ x: -38, z: -26 }, { x: 36, z: 26 }, { x: -38, z: 30 }].map((t, i) => (
              <g key={`dead${i}`} stroke="#292524" strokeWidth="0.75" strokeLinecap="round">
                <line x1={wx(t.x)} y1={wz(t.z) + 1.8} x2={wx(t.x)} y2={wz(t.z) - 1.8} />
                <line x1={wx(t.x)} y1={wz(t.z) - 0.6} x2={wx(t.x) - 1.6} y2={wz(t.z) - 2.2} />
                <line x1={wx(t.x)} y1={wz(t.z) - 0.2} x2={wx(t.x) + 1.6} y2={wz(t.z) - 2.4} />
              </g>
            ))}
            {[{ x: -18, z: -30 }, { x: 20, z: 30 }].map((w, i) => (
              <polyline
                key={`broken${i}`}
                points={`${wx(w.x - 5)},${wz(w.z)} ${wx(w.x - 1.5)},${wz(w.z)} ${wx(w.x + 0.5)},${wz(w.z + 1.6)} ${wx(w.x + 5)},${wz(w.z + 1.6)}`}
                fill="none"
                stroke="#8a7a66"
                strokeWidth="1.1"
                strokeDasharray="2.4 1.1"
                opacity="0.85"
              />
            ))}
          </g>
        )}

        {/* Grelha tática + perímetro */}
        <rect x="0" y="0" width="100" height="100" fill="url(#mm-grid)" pointerEvents="none" />
        <rect x="0.7" y="0.7" width="98.6" height="98.6" fill="none" stroke="#e2e8f0" strokeWidth="0.55" opacity="0.5" />
        <rect x="2" y="2" width="96" height="96" fill="none" stroke="#0b1220" strokeWidth="0.5" opacity="0.65" />
        <rect x="0" y="0" width="100" height="100" fill="url(#mm-vignette)" pointerEvents="none" />
      </>
    );
  }, [mapId]);
}

export const Minimap: React.FC<MinimapProps> = ({ mapId = 'bairro_urbano', blips, healthStations, mysteryChests, shieldPickups }) => {
  const playerTeam = blips.find((p) => p.isPlayer)?.team ?? 'blue';
  // Última posição avistada de cada inimigo (congelada: nunca segue o
  // inimigo escondido, só marca onde foi visto pela última vez).
  const lastSeenRef = useRef(new Map<string, { x: number; z: number; at: number }>());
  const [now, setNow] = useState(() => Date.now());
  const background = useTacticalBackground(mapId);
  const theme = MAP_THEMES[mapId];

  useEffect(() => {
    const seen = lastSeenRef.current;
    for (const b of blips) {
      if (b.isPlayer || b.team === playerTeam) continue;
      if (!b.alive) seen.delete(b.id);
      else if (b.visibleToPlayer) seen.set(b.id, { x: b.x, z: b.z, at: Date.now() });
    }
  }, [blips, playerTeam]);

  useEffect(() => {
    lastSeenRef.current.clear();
  }, [mapId]);

  // Tick só enquanto houver rasto recente para desvanecer/expirar.
  useEffect(() => {
    const t = setInterval(() => {
      if (lastSeenRef.current.size > 0) setNow(Date.now());
    }, 200);
    return () => clearInterval(t);
  }, []);

  // Ordem de desenho: rasto recente < aliados < inimigos avistados < jogador.
  const markers = blips
    .filter((b) => b.alive)
    .map((b) => {
      if (b.isPlayer) return { blip: b, kind: 'player' as const, x: b.x, z: b.z, fade: 1 };
      if (b.team === playerTeam) return { blip: b, kind: 'ally' as const, x: b.x, z: b.z, fade: 1 };
      if (b.visibleToPlayer) return { blip: b, kind: 'enemy' as const, x: b.x, z: b.z, fade: 1 };
      const last = lastSeenRef.current.get(b.id);
      const age = last ? now - last.at : Infinity;
      if (!last || age >= RECENT_ENEMY_MS) return null;
      return { blip: b, kind: 'recent' as const, x: last.x, z: last.z, fade: 1 - age / RECENT_ENEMY_MS };
    })
    .filter((m) => m !== null)
    .sort((a, b) => {
      const rank = { recent: 0, ally: 1, enemy: 2, player: 3 } as const;
      return rank[a.kind] - rank[b.kind];
    });

  return (
    <div
      className="relative w-[76px] h-[93px] wide:w-[112px] wide:h-[137px] lg:w-[132px] lg:h-[161px] short:w-[72px] short:h-[88px] compact:w-[60px] compact:h-[73px] rounded-lg overflow-hidden border border-cyan-100/40 bg-[#0d1220]/92 shadow-[0_10px_28px_rgba(0,0,0,0.55),inset_0_0_0_1px_rgba(0,0,0,0.65)] shrink-0 [-webkit-text-size-adjust:100%]"
      style={{ containerType: 'inline-size' }}
      aria-label={`Minimapa tático — ${MAP_CATALOG[mapId].name}`}
    >
      {/* Cantos táticos */}
      <span className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-amber-300/90 rounded-tl-lg z-20 pointer-events-none" aria-hidden="true" />
      <span className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-amber-300/90 rounded-tr-lg z-20 pointer-events-none" aria-hidden="true" />
      <span className="absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-cyan-300/80 rounded-bl-lg z-20 pointer-events-none" aria-hidden="true" />
      <span className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-cyan-300/80 rounded-br-lg z-20 pointer-events-none" aria-hidden="true" />

      <div className="absolute top-1 left-1 z-10 flex items-center gap-0.5 wide:gap-1 pointer-events-none rounded bg-black/60 border border-white/15 px-1 wide:px-1.5 py-px">
        <span className="hidden wide:block w-1.5 h-1.5 rounded-full shrink-0 border border-white/80" style={{ backgroundColor: theme.accent }} aria-hidden="true" />
        <span
          className="font-extrabold tracking-normal text-white whitespace-nowrap leading-none"
          style={{ fontSize: 'clamp(5px, 8cqw, 9px)' }}
        >
          {theme.label}
        </span>
      </div>
      {/* Bússola: norte = topo */}
      <div
        className="absolute top-1 right-1 z-10 flex flex-col items-center leading-none pointer-events-none rounded-full border border-amber-200/50 bg-black/55 w-[17px] h-[17px] wide:w-[23px] wide:h-[23px] justify-center shadow shrink-0"
        aria-hidden="true"
      >
        <svg viewBox="-5 -6 10 8" className="w-[9px] h-[7px] wide:w-[11px] wide:h-[9px] block">
          <polygon points="0,-5.5 3.4,1.5 0,-0.4 -3.4,1.5" fill="#fbbf24" stroke="#451a03" strokeWidth="0.7" strokeLinejoin="round" />
        </svg>
        <span className="text-[7px] wide:text-[8px] font-black text-amber-200 -mt-px">N</span>
      </div>
      {/* Legenda curta: TU (seta) / AZUL (nós) / VERM (eles). No telemóvel
          sem pontos (não cabem em 76px): a cor vai no texto. */}
      <div
        className="absolute bottom-0 inset-x-0 z-10 flex items-center justify-between gap-px px-[3px] wide:px-1.5 py-[2.5px] bg-gradient-to-t from-black/85 via-black/70 to-black/35 backdrop-blur-[1px] border-t border-white/15 font-extrabold tracking-normal whitespace-nowrap text-white pointer-events-none"
        style={{ fontSize: 'clamp(5px, 8.2cqw, 10px)' }}
        aria-hidden="true"
      >
        <span className="flex items-center gap-[2px]">
          <svg viewBox="-5 -6 10 12" className="w-[6px] h-[8px] wide:w-[9px] wide:h-[11px] block shrink-0">
            <polygon points="0,-5.5 4,4.5 0,2.2 -4,4.5" fill={TEAM_FILL[playerTeam]} stroke="#ffffff" strokeWidth="1.1" />
          </svg>
          TU
        </span>
        <span className="flex items-center gap-[2px] text-blue-300">
          <span className="hidden wide:block w-2 h-2 rounded-full border border-white shrink-0 shadow-[0_0_5px_rgba(46,144,255,0.9)]" style={{ backgroundColor: TEAM_FILL.blue }} />
          AZUL
        </span>
        <span className="flex items-center gap-[2px] text-red-300">
          <span className="hidden wide:block w-2 h-2 rounded-full border border-white shrink-0 shadow-[0_0_5px_rgba(255,59,48,0.9)]" style={{ backgroundColor: TEAM_FILL.red }} />
          VERM
        </span>
      </div>

      <svg viewBox="0 0 100 100" className="w-full h-full block">
        {background}

        {/* Postos de saúde (cruz verde) */}
        {HEALTH_STATIONS.map((hs) => {
          const st = healthStations?.find((h) => h.id === hs.id);
          const ready = st ? st.ready : true;
          const cx = wx(hs.x);
          const cy = wz(hs.z);
          return (
            <g key={hs.id} opacity={ready ? 0.97 : 0.35}>
              {hs.central && (
                <ellipse cx={cx} cy={cy} rx="4.4" ry="3.6" fill="none" stroke="#6ee7b7" strokeWidth="0.8" opacity="0.9" />
              )}
              <ellipse cx={cx} cy={cy} rx="2.9" ry="2.37" fill="#34d399" opacity="0.22" />
              <ellipse cx={cx} cy={cy} rx="2.25" ry="1.84" fill="#064e3b" stroke="#6ee7b7" strokeWidth="0.65" />
              <line x1={cx - 1.25} y1={cy} x2={cx + 1.25} y2={cy} stroke="#a7f3d0" strokeWidth="0.95" strokeLinecap="round" />
              <line x1={cx} y1={cy - 1.02} x2={cx} y2={cy + 1.02} stroke="#a7f3d0" strokeWidth="0.95" strokeLinecap="round" />
            </g>
          );
        })}

        {/* Baús mistério (losango dourado) */}
        {MYSTERY_CHESTS.map((mc) => {
          const st = mysteryChests?.find((c) => c.id === mc.id);
          const ready = st ? st.ready : true;
          const cx = wx(mc.x);
          const cy = wz(mc.z);
          return (
            <g key={mc.id} opacity={ready ? 0.97 : 0.3}>
              <polygon
                points={`${cx},${cy - 3.1} ${cx + 2.9},${cy} ${cx},${cy + 2.55} ${cx - 2.9},${cy}`}
                fill="#fbbf24"
                opacity="0.25"
              />
              <polygon
                points={`${cx},${cy - 2.6} ${cx + 2.45},${cy} ${cx},${cy + 2.13} ${cx - 2.45},${cy}`}
                fill="#f59e0b"
                stroke="#fff7d6"
                strokeWidth="0.55"
                strokeLinejoin="round"
              />
              <ellipse cx={cx} cy={cy} rx="0.62" ry="0.5" fill="#451a03" />
            </g>
          );
        })}

        {/* Escudos (círculo ciano) */}
        {SHIELD_PICKUPS.map((sp) => {
          const st = shieldPickups?.find((h) => h.id === sp.id);
          const ready = st ? st.ready : true;
          const cx = wx(sp.x);
          const cy = wz(sp.z);
          return (
            <g key={sp.id} opacity={ready ? 0.97 : 0.3}>
              <ellipse cx={cx} cy={cy} rx="2.7" ry="2.21" fill="#22d3ee" opacity="0.25" />
              <ellipse cx={cx} cy={cy} rx="1.9" ry="1.55" fill="#083344" stroke="#67e8f9" strokeWidth="0.7" />
              <polygon
                points={`${cx},${cy - 1.25} ${cx + 1.05},${cy} ${cx},${cy + 1.25} ${cx - 1.05},${cy}`}
                fill="#a5f3fc"
              />
            </g>
          );
        })}

        {/* Marcadores: halo escuro + contorno branco + brilho da equipa.
            Raios em unidades do viewBox (100 = largura do mapa): aliado 3.6,
            inimigo 4.0, anel do jogador 7.0 — legível no telemóvel sem
            tapar o mapa. ry = r × 0.818 compensa o esticamento vertical
            do contentor (76×93) para ficarem redondos. */}
        {markers.map(({ blip: b, kind, x, z, fade }) => {
          const cx = wx(x);
          const cy = wz(z);
          const deg = (-b.yaw * 180) / Math.PI;
          if (kind === 'player') {
            return (
              <g key={b.id}>
                {/* cone de visão */}
                <g transform={`translate(${cx} ${cy}) rotate(${deg})`}>
                  <polygon points="0,0 -6.4,-11.5 6.4,-11.5" fill={TEAM_FILL[b.team]} opacity="0.20" />
                  <polygon points="0,0 -6.4,-11.5 6.4,-11.5" fill="none" stroke={TEAM_FILL[b.team]} strokeWidth="0.45" opacity="0.45" />
                </g>
                <ellipse cx={cx} cy={cy} rx={7.9} ry={6.46} fill={TEAM_FILL[b.team]} opacity={0.22} />
                <ellipse cx={cx} cy={cy} rx={7.0} ry={5.73} fill="none" stroke="#05070c" strokeWidth={2.7} opacity={0.55} />
                <ellipse cx={cx} cy={cy} rx={7.0} ry={5.73} fill="none" stroke="#ffffff" strokeWidth={1.25} />
                <ellipse cx={cx} cy={cy} rx={5.55} ry={4.54} fill="none" stroke={TEAM_FILL[b.team]} strokeWidth={0.7} strokeDasharray="2.4 1.8" opacity={0.95} />
                <g transform={`translate(${cx}, ${cy}) rotate(${deg})`}>
                  <polygon
                    points="0,-5.4 4.6,4.1 0,2.1 -4.6,4.1"
                    fill={TEAM_FILL[b.team]}
                    stroke="#ffffff"
                    strokeWidth={1.6}
                    strokeLinejoin="round"
                    style={{ paintOrder: 'stroke' }}
                  />
                  <polygon points="0,-3.4 1.7,1.2 0,0.2 -1.7,1.2" fill="#ffffff" opacity="0.85" />
                </g>
              </g>
            );
          }
          const r = kind === 'ally' ? 3.6 : 4.0;
          return (
            <g key={b.id} opacity={kind === 'recent' ? 0.25 + 0.65 * fade : 1}>
              {kind === 'enemy' && (
                <ellipse cx={cx} cy={cy} rx={5.6} ry={4.58} fill="none" stroke={TEAM_FILL[b.team]} strokeWidth={1.2}>
                  <animate attributeName="rx" values="5.6;9.6" dur="1.4s" repeatCount="indefinite" />
                  <animate attributeName="ry" values="4.58;7.85" dur="1.4s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.9;0" dur="1.4s" repeatCount="indefinite" />
                </ellipse>
              )}
              {kind === 'recent' && (
                <ellipse
                  cx={cx}
                  cy={cy}
                  rx={5.9}
                  ry={4.83}
                  fill="none"
                  stroke={TEAM_FILL[b.team]}
                  strokeWidth={1.05}
                  strokeDasharray="2.2 1.7"
                />
              )}
              <ellipse cx={cx} cy={cy} rx={r + 1.7} ry={(r + 1.7) * 0.818} fill={TEAM_FILL[b.team]} opacity={0.28} />
              <ellipse cx={cx} cy={cy} rx={r + 1.15} ry={(r + 1.15) * 0.818} fill="#05070c" opacity={0.6} />
              <ellipse
                cx={cx}
                cy={cy}
                rx={r}
                ry={r * 0.818}
                fill={TEAM_FILL[b.team]}
                stroke="#ffffff"
                strokeWidth={1.25}
              />
              {/* risco de direção + núcleo branco */}
              <g transform={`translate(${cx} ${cy}) rotate(${deg})`}>
                <polygon points={`0,${-r - 1.5} 1.35,${-r + 0.9} -1.35,${-r + 0.9}`} fill="#ffffff" stroke="#05070c" strokeWidth="0.45" strokeLinejoin="round" />
              </g>
              <ellipse cx={cx - r * 0.3} cy={cy - r * 0.3} rx={r * 0.34} ry={r * 0.28} fill="#ffffff" opacity={0.9} />
            </g>
          );
        })}
      </svg>
    </div>
  );
};
