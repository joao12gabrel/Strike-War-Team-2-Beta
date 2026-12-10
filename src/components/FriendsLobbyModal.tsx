import React, { useState } from 'react';
import { Copy, Check, Globe, Lock, RefreshCw, Users, Wifi, WifiOff } from 'lucide-react';
import type { PublicRoomSummary, RoomJoinRequestState, RoomLobbyState, RoomVisibility } from '../game/networkProtocol';
import { MAP_CATALOG } from '../game/mapConfigs';
import type { TeamId } from '../game/types';
import type { CustomAppearance, SoldierCamoId } from '../game/customization';

export type { RoomLobbyState };

interface FriendsLobbyModalProps {
  open: boolean;
  playerName: string;
  soldierCamo: SoldierCamoId;
  onlineCharacterName?: string;
  customAppearance?: CustomAppearance;
  room: RoomLobbyState | null;
  selfMemberId: string | null;
  socketConnected: boolean;
  busy: boolean;
  error: string | null;
  publicRooms: PublicRoomSummary[];
  publicRoomsBusy: boolean;
  joinRequests: RoomJoinRequestState[];
  pendingJoinCode: string | null;
  onRefreshPublicRooms: () => void;
  onCreateRoom: (fillWithBots: boolean, visibility: RoomVisibility) => void;
  onJoinRoom: (code: string) => void;
  onRequestPublicRoom: (code: string) => void;
  onCancelPendingJoin: () => void;
  onDecideJoinRequest: (requestId: string, accept: boolean) => void;
  onSetVisibility: (visibility: RoomVisibility) => void;
  onSwitchTeam: (team: TeamId) => void;
  onToggleFillBots: (fill: boolean) => void;
  onStartRoomMatch: () => void;
  onLeaveRoom: () => void;
  onClose: () => void;
}

export const FriendsLobbyModal: React.FC<FriendsLobbyModalProps> = ({
  open,
  onlineCharacterName,
  customAppearance,
  room,
  selfMemberId,
  socketConnected,
  busy,
  error,
  publicRooms,
  publicRoomsBusy,
  joinRequests,
  pendingJoinCode,
  onRefreshPublicRooms,
  onCreateRoom,
  onJoinRoom,
  onRequestPublicRoom,
  onCancelPendingJoin,
  onDecideJoinRequest,
  onSetVisibility,
  onSwitchTeam,
  onToggleFillBots,
  onStartRoomMatch,
  onLeaveRoom,
  onClose,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [createVisibility, setCreateVisibility] = useState<RoomVisibility>('private');

  if (!open) return null;

  const inviteUrl =
    room && typeof window !== 'undefined'
      ? `${window.location.origin}/?sala=${encodeURIComponent(room.code)}`
      : '';

  const copyInvite = () => {
    if (!inviteUrl) return;
    navigator.clipboard?.writeText(inviteUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const selfMember = room?.members.find((m) => m.id === selfMemberId);
  const blueMembers = room?.members.filter((m) => m.team === 'blue') ?? [];
  const redMembers = room?.members.filter((m) => m.team === 'red') ?? [];

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/75 p-2 wide:p-6"
      role="dialog"
      aria-label="Sala com Amigos"
    >
      <div className="w-full min-w-0 max-w-2xl max-h-full overflow-y-auto overflow-x-hidden overscroll-contain rounded-xl border border-white/15 bg-[#0e131d]/95 p-3 wide:p-6 shadow-2xl text-slate-100">
        <div className="flex items-start justify-between gap-2 wide:gap-4 pb-3 border-b border-white/10">
          <div className="flex items-start gap-2 wide:gap-2.5 min-w-0 flex-1">
            <Users className="w-5 h-5 wide:w-6 wide:h-6 text-blue-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h2 className="font-display text-[21px] leading-tight wide:text-3xl font-extrabold tracking-wide text-white text-balance">
                SALA COM AMIGOS (4V4)
              </h2>
              <p className="text-xs text-slate-400">
                Online focado no jogo: sem chat nem voz. Para falar, usa Discord ou outra app externa.
              </p>
              {onlineCharacterName && (
                <p className="text-[11px] font-bold text-cyan-300 mt-1 flex items-center gap-1.5 flex-wrap">
                  <span>🎨 O teu personagem online (grátis): {onlineCharacterName}</span>
                  {customAppearance && (
                    <span className="flex gap-1" aria-hidden="true">
                      {[customAppearance.bodyColor, customAppearance.accentColor, customAppearance.faceColor].map((c) => (
                        <span key={c} className="w-3.5 h-3.5 rounded-full border border-white/40" style={{ backgroundColor: c }} />
                      ))}
                    </span>
                  )}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 whitespace-nowrap px-3 wide:px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-slate-200 transition-colors"
          >
            FECHAR
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-lg bg-red-950/60 border border-red-500/40 px-3 py-2 text-xs text-red-200">
            {error}
          </div>
        )}

        {!room ? (
          <>
          <div className="grid grid-cols-1 wide:grid-cols-2 gap-4 mt-5">
            {/* Create Room */}
            <div className="rounded-lg border border-white/10 bg-[#141a28] p-4 flex flex-col justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-bold text-white">CRIAR SALA</h3>
                <p className="text-xs text-slate-400 mt-1">
                  Privada entra por código/convite. Pública aparece na lista e tu aceitas ou recusas cada pedido.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="Visibilidade da sala">
                  <button type="button" onClick={() => setCreateVisibility('private')} className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold ${createVisibility === 'private' ? 'bg-amber-500 text-black' : 'bg-white/10 text-slate-300'}`}>
                    <Lock className="w-3.5 h-3.5" /> PRIVADA
                  </button>
                  <button type="button" onClick={() => setCreateVisibility('public')} className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold ${createVisibility === 'public' ? 'bg-emerald-500 text-black' : 'bg-white/10 text-slate-300'}`}>
                    <Globe className="w-3.5 h-3.5" /> PÚBLICA
                  </button>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onCreateRoom(true, createVisibility)}
                  className="w-full py-2.5 px-2 wide:px-4 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 font-display text-base wide:text-lg font-bold tracking-wide text-white transition-colors"
                >
                  CRIAR SALA (AMIGOS + BOTS)
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onCreateRoom(false, createVisibility)}
                  className="w-full py-2 px-2 wide:px-4 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-50 text-xs font-bold tracking-wide text-slate-200 transition-colors"
                >
                  CRIAR SALA (SÓ AMIGOS)
                </button>
              </div>
            </div>

            {/* Join Room */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (joinCode.trim()) onJoinRoom(joinCode.trim().toUpperCase());
              }}
              className="rounded-lg border border-white/10 bg-[#141a28] p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <h3 className="font-display text-xl font-bold text-white">ENTRAR POR CÓDIGO</h3>
                <p className="text-xs text-slate-400 mt-1">
                  Insere o código da sala (ex: SWT-4821K7) enviado pelo teu amigo.
                </p>
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="SWT-XXXXXX"
                  maxLength={10}
                  aria-label="Código da sala"
                  className="mt-3 w-full rounded-lg bg-[#0c1018] border border-white/15 px-3 py-2.5 font-mono-hud text-sm font-bold tracking-widest text-white uppercase focus:outline-none focus:border-amber-400"
                />
              </div>
              <button
                type="submit"
                disabled={busy || joinCode.trim().length < 4}
                className="w-full py-2.5 px-2 wide:px-4 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 font-display text-base wide:text-lg font-bold tracking-wide text-black transition-colors"
              >
                ENTRAR NA SALA
              </button>
            </form>
          </div>

        {!room && (
          <section className="mt-4 rounded-lg border border-emerald-500/25 bg-[#111a24] p-4" aria-label="Salas públicas abertas">
            <div className="flex flex-wrap items-start justify-between gap-2 wide:gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-xl font-bold text-white">SALAS PÚBLICAS ABERTAS</h3>
                <p className="text-xs text-slate-400">Salas em espera com vagas. Pedes entrada e o anfitrião aceita ou recusa.</p>
              </div>
              <button type="button" onClick={onRefreshPublicRooms} disabled={publicRoomsBusy} className="flex shrink-0 items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-bold text-slate-200 disabled:opacity-50">
                <RefreshCw className={`w-3.5 h-3.5 ${publicRoomsBusy ? 'animate-spin' : ''}`} /> ATUALIZAR
              </button>
            </div>
            {pendingJoinCode && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-xs text-amber-100">
                <span>Pedido enviado para <strong>{pendingJoinCode}</strong>. A aguardar aceitação do anfitrião…</span>
                <button type="button" onClick={onCancelPendingJoin} className="rounded bg-white/10 px-2.5 py-1.5 font-bold text-white">CANCELAR</button>
              </div>
            )}
            <div className="mt-3 space-y-2">
              {publicRooms.length === 0 ? (
                <p className="rounded-lg bg-black/25 px-3 py-3 text-xs text-slate-400">
                  {publicRoomsBusy ? 'A procurar salas públicas…' : 'Sem salas públicas com vagas agora. Cria uma pública ou entra por código privado.'}
                </p>
              ) : publicRooms.map((summary) => (
                <div key={summary.code} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-black/30 px-3 py-2.5">
                  <div className="min-w-0 text-xs">
                    <div className="font-bold text-white">{MAP_CATALOG[summary.mapId].name} · EQUIPAS 4V4</div>
                    <div className="mt-0.5 text-slate-400">
                      Anfitrião {summary.hostName} · {summary.totalPlayers}/8 jogadores ({summary.bluePlayers} azul · {summary.redPlayers} vermelho) · {summary.spots} {summary.spots === 1 ? 'vaga' : 'vagas'} · primeiro a {summary.targetKills}{summary.fillWithBots ? ' · bots' : ' · só amigos'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy || Boolean(pendingJoinCode)}
                    onClick={() => onRequestPublicRoom(summary.code)}
                    className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
                  >
                    PEDIR ENTRADA
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
          </>
        ) : (
          <div className="mt-4 space-y-4">
            {/* Room Code + Socket.io Status + Invite Link */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#141a28] border border-amber-500/30 p-3.5">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-bold text-slate-400">
                  <span>CÓDIGO DA SALA</span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold">
                    {socketConnected ? (
                      <>
                        <Wifi className="w-3 h-3 text-emerald-400" />
                        <span className="text-emerald-300">Socket.io ligado</span>
                      </>
                    ) : (
                      <>
                        <WifiOff className="w-3 h-3 text-amber-400" />
                        <span className="text-amber-300">A ligar...</span>
                      </>
                    )}
                  </span>
                </div>
                <div className="font-mono-hud text-2xl font-extrabold tracking-widest text-amber-400">
                  {room.code}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={copyInvite}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition-colors"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'LINK COPIADO' : 'COPIAR CONVITE'}</span>
                </button>
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="px-3 py-2 rounded-lg bg-red-600/80 hover:bg-red-600 text-xs font-bold text-white"
                >
                  SAIR
                </button>
              </div>
            </div>


            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#141a28] border border-white/10 px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-slate-200">
                {room.visibility === 'public' ? 'Sala pública' : 'Sala privada'} · {MAP_CATALOG[room.mapId].name} · Equipas 4v4
              </span>
              {selfMember?.isHost && room.status === 'waiting' && (
                <button
                  type="button"
                  onClick={() => onSetVisibility(room.visibility === 'public' ? 'private' : 'public')}
                  className="rounded bg-white/10 px-3 py-1.5 font-bold text-slate-100 hover:bg-white/15"
                >
                  {room.visibility === 'public' ? 'TORNAR PRIVADA' : 'TORNAR PÚBLICA'}
                </button>
              )}
            </div>

            {selfMember?.isHost && joinRequests.length > 0 && (
              <section className="rounded-lg border border-emerald-500/35 bg-emerald-950/25 p-3.5" aria-label="Pedidos de entrada">
                <h3 className="text-xs font-bold tracking-wider text-emerald-200">PEDIDOS DE ENTRADA</h3>
                <div className="mt-2 space-y-2">
                  {joinRequests.map((request) => (
                    <div key={request.requestId} className="flex flex-wrap items-center justify-between gap-2 rounded bg-black/30 px-3 py-2 text-xs">
                      <span className="font-bold text-white">{request.name} quer entrar</span>
                      <span className="flex gap-2">
                        <button type="button" disabled={busy} onClick={() => onDecideJoinRequest(request.requestId, true)} className="rounded bg-emerald-600 px-3 py-1.5 font-bold text-white disabled:opacity-40">ACEITAR</button>
                        <button type="button" disabled={busy} onClick={() => onDecideJoinRequest(request.requestId, false)} className="rounded bg-red-600/80 px-3 py-1.5 font-bold text-white disabled:opacity-40">RECUSAR</button>
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Mode Toggle (Friends + Bots vs Friends Only) */}
            {selfMember?.isHost && (
              <div className="flex items-center justify-between rounded-lg bg-[#141a28] border border-white/10 px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-slate-200">
                  Preencher vagas livres com Bots inteligentes
                </span>
                <button
                  type="button"
                  onClick={() => onToggleFillBots(!room.fillWithBots)}
                  className={`px-3 py-1 rounded font-bold transition-colors ${
                    room.fillWithBots ? 'bg-blue-600 text-white' : 'bg-white/10 text-slate-400'
                  }`}
                >
                  {room.fillWithBots ? 'BOTS ATIVOS' : 'SÓ AMIGOS'}
                </button>
              </div>
            )}

            {/* 4v4 Squad Slots */}
            <div className="grid grid-cols-1 wide:grid-cols-2 gap-3">
              {/* Blue Team */}
              <div className="rounded-lg border border-blue-500/35 bg-blue-950/25 p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold tracking-wider text-blue-300">EQUIPA AZUL (4)</span>
                  <button
                    type="button"
                    onClick={() => onSwitchTeam('blue')}
                    disabled={selfMember?.team === 'blue'}
                    className="px-2 py-1 rounded bg-blue-600/60 hover:bg-blue-600 disabled:opacity-40 text-[10px] font-bold text-white"
                  >
                    ENTRAR AZUL
                  </button>
                </div>
                <div className="space-y-1.5">
                  {[0, 1, 2, 3].map((slot) => {
                    const member = blueMembers[slot];
                    return (
                      <div
                        key={slot}
                        className="flex items-center justify-between rounded bg-black/30 px-2.5 py-1.5 text-xs"
                      >
                        <span className={member ? 'font-bold text-white' : 'text-slate-500'}>
                          {member
                            ? `${member.name}${member.id === selfMemberId ? ' (TU)' : ''}`
                            : room.fillWithBots
                              ? 'Bot Tático Azul'
                              : 'Vaga Livre'}
                        </span>
                        {member?.isHost && (
                          <span className="text-[10px] font-bold text-amber-400">ANFITRIÃO</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Red Team */}
              <div className="rounded-lg border border-red-500/35 bg-red-950/25 p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold tracking-wider text-red-300">EQUIPA VERMELHA (4)</span>
                  <button
                    type="button"
                    onClick={() => onSwitchTeam('red')}
                    disabled={selfMember?.team === 'red'}
                    className="px-2 py-1 rounded bg-red-600/60 hover:bg-red-600 disabled:opacity-40 text-[10px] font-bold text-white"
                  >
                    ENTRAR VERM.
                  </button>
                </div>
                <div className="space-y-1.5">
                  {[0, 1, 2, 3].map((slot) => {
                    const member = redMembers[slot];
                    return (
                      <div
                        key={slot}
                        className="flex items-center justify-between rounded bg-black/30 px-2.5 py-1.5 text-xs"
                      >
                        <span className={member ? 'font-bold text-white' : 'text-slate-500'}>
                          {member
                            ? `${member.name}${member.id === selfMemberId ? ' (TU)' : ''}`
                            : room.fillWithBots
                              ? 'Bot Tático Vermelho'
                              : 'Vaga Livre'}
                        </span>
                        {member?.isHost && (
                          <span className="text-[10px] font-bold text-amber-400">ANFITRIÃO</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              {selfMember?.isHost ? (
                <button
                  type="button"
                  onClick={onStartRoomMatch}
                  className="w-full wide:w-auto px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 font-display text-xl font-bold tracking-wide text-white transition-colors"
                >
                  INICIAR PARTIDA DA SALA
                </button>
              ) : (
                <div className="text-xs text-slate-300">
                  A aguardar que o anfitrião inicie a partida...
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
