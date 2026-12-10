import { io, type Socket } from 'socket.io-client';
import type { CustomAppearance, FactionId, SoldierCamoId, SoldierCharacterId } from './customization';
import type { DifficultyId, GrenadeType, MapId, TeamId, Vec3, WeaponId } from './types';

export interface RoomMemberState {
  id: string;
  name: string;
  team: TeamId;
  camo: SoldierCamoId;
  faction?: FactionId;
  characterId?: SoldierCharacterId;
  /** Personagem personalizado grátis criado pelo jogador. */
  customAppearance?: CustomAppearance;
  isHost: boolean;
  connected: boolean;
  kills: number;
  deaths: number;
  damageDealt: number;
  hp: number;
  armor: number;
  shield?: number;
  alive: boolean;
  weaponId: WeaponId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  crouching: boolean;
  sprinting: boolean;
  lean: -1 | 0 | 1;
  reloading: boolean;
}

export type RoomVisibility = 'public' | 'private';

export interface RoomLobbyState {
  code: string;
  visibility: RoomVisibility;
  mapId: MapId;
  mode: 'equipas';
  fillWithBots: boolean;
  difficulty: DifficultyId;
  targetKills: number;
  status: 'waiting' | 'playing' | 'gameover';
  blueScore: number;
  redScore: number;
  timeRemainingSec: number;
  members: RoomMemberState[];
}

export interface RemoteBotSnapshot {
  id: string;
  name: string;
  team: TeamId;
  weaponId: WeaponId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  crouching: boolean;
  lean: -1 | 0 | 1;
  reloading: boolean;
  alive: boolean;
  hp: number;
  armor: number;
  shield?: number;
  kills: number;
  deaths: number;
  damageDealt: number;
}

export interface PlayerStatePacket {
  id: string;
  seq: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  crouching: boolean;
  sprinting: boolean;
  lean: -1 | 0 | 1;
  weaponId: WeaponId;
  reloading: boolean;
}

export interface FirePacket {
  shooterId: string;
  shooterTeam: TeamId;
  weaponId: WeaponId;
  origin: [number, number, number];
  dir: [number, number, number];
  timestamp: number;
  /** Faca: golpe pesado. */
  heavy?: boolean;
}

export interface HitPacket {
  attackerId: string;
  targetId: string;
  damage: number;
  headshot: boolean;
  weaponLabel: string;
  origin: Vec3;
  /** Faca: golpe pesado (servidor recalcula dano/costas). */
  heavy?: boolean;
}

export interface DamagedPacket {
  targetId: string;
  attackerId: string;
  damage: number;
  hp: number;
  armor: number;
  shield?: number;
  sourcePos: Vec3;
}

export type PickupKind = 'health' | 'shield' | 'chest';

export interface PickupClaimPacket {
  kind: PickupKind;
  pickupId: string;
  /** Só caixa: raridade sorteada no cliente; servidor concede vida/escudo da tabela. */
  rarity?: 'comum' | 'raro' | 'epico' | 'lendario';
}

export interface PickupGrantedPacket {
  memberId: string;
  kind: PickupKind;
  pickupId: string;
  hp: number;
  armor: number;
  shield: number;
}

export interface KilledPacket {
  killerId: string;
  killerName: string;
  killerTeam: TeamId;
  victimId: string;
  victimName: string;
  victimTeam: TeamId;
  weaponLabel: string;
  headshot: boolean;
  blueScore: number;
  redScore: number;
  killerKills: number;
  victimDeaths: number;
}

export interface GrenadePacket {
  ownerId: string;
  ownerTeam: TeamId;
  origin: Vec3;
  velocity: Vec3;
  grenadeType?: GrenadeType;
}

export interface PublicRoomSummary {
  code: string;
  hostName: string;
  visibility: 'public';
  mapId: MapId;
  mode: 'equipas';
  difficulty: DifficultyId;
  targetKills: number;
  fillWithBots: boolean;
  bluePlayers: number;
  redPlayers: number;
  totalPlayers: number;
  maxPlayers: 8;
  spots: number;
}

export interface RoomJoinRequestState {
  requestId: string;
  code: string;
  name: string;
  requestedAt: number;
  expiresAt: number;
}

export interface BotKillCreditPacket {
  killerId: string;
  killerName: string;
  killerTeam: TeamId;
  victimName: string;
  victimTeam: TeamId;
  weaponLabel: string;
  headshot: boolean;
}

export interface ScoresPacket {
  blueScore: number;
  redScore: number;
  timeRemainingSec: number;
}

export interface MatchEndedPacket {
  winner: TeamId | 'draw';
  blueScore: number;
  redScore: number;
}

export interface ClientToServerEvents {
  'room:join': (payload: { code: string; memberId: string; memberToken: string }) => void;
  'room:leave': (payload: { code: string; memberId: string }) => void;
  'room:switch_team': (payload: { code: string; memberId: string; team: TeamId }) => void;
  'room:toggle_bots': (payload: { code: string; memberId: string; fillWithBots: boolean }) => void;
  'room:set_visibility': (payload: { code: string; memberId: string; visibility: RoomVisibility }) => void;
  'room:start': (payload: { code: string; memberId: string; memberToken?: string }) => void;
  'player:state': (payload: Omit<PlayerStatePacket, 'id'>) => void;
  'player:fire': (payload: Omit<FirePacket, 'shooterId' | 'shooterTeam'>) => void;
  'player:hit': (payload: Omit<HitPacket, 'attackerId'> & { overrideAttackerId?: string; overrideAttackerName?: string; overrideAttackerTeam?: TeamId }) => void;
  'player:respawn': (payload: { x: number; y: number; z: number }) => void;
  'player:pickup': (payload: PickupClaimPacket) => void;
  'player:grenade': (payload: Omit<GrenadePacket, 'ownerId' | 'ownerTeam'>) => void;
  'bot:snapshot': (payload: { bots: RemoteBotSnapshot[] }) => void;
  'bot:kill': (payload: BotKillCreditPacket) => void;
}

export interface ServerToClientEvents {
  'room:state': (room: RoomLobbyState) => void;
  'room:started': (room: RoomLobbyState) => void;
  'room:error': (payload: { message: string }) => void;
  'player:state': (payload: PlayerStatePacket) => void;
  'player:fire': (payload: FirePacket) => void;
  'player:damaged': (payload: DamagedPacket) => void;
  'player:killed': (payload: KilledPacket) => void;
  'player:respawned': (payload: { id: string; x: number; y: number; z: number; hp: number; armor: number; shield?: number }) => void;
  'player:pickup_granted': (payload: PickupGrantedPacket) => void;
  'player:grenade': (payload: GrenadePacket) => void;
  'room:join_requests': (payload: { code: string; requests: RoomJoinRequestState[] }) => void;
  'bot:snapshot': (payload: { bots: RemoteBotSnapshot[] }) => void;
  'bot:killed': (payload: KilledPacket) => void;
  'room:scores': (payload: ScoresPacket) => void;
  'match:ended': (payload: MatchEndedPacket) => void;
}

export interface MatchTransport {
  readonly mode: 'local-bots' | 'socketio-room';
  readonly connected: boolean;
  readonly roomCode: string | null;
  disconnect(): void;
}

export class LocalBotTransport implements MatchTransport {
  readonly mode = 'local-bots' as const;
  readonly connected = false;
  readonly roomCode: string | null = null;
  disconnect(): void {}
}

export class SocketIORoomTransport implements MatchTransport {
  readonly mode = 'socketio-room' as const;
  roomCode: string | null = null;
  memberId: string | null = null;
  private memberToken: string | null = null;
  private socket: Socket<ServerToClientEvents, ClientToServerEvents> | null = null;
  private connectionListeners = new Set<(connected: boolean) => void>();

  get connected(): boolean {
    return Boolean(this.socket?.connected);
  }

  ensureSocket(): Socket<ServerToClientEvents, ClientToServerEvents> {
    if (this.socket) return this.socket;

    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({
      path: '/socket.io/',
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
    });

    socket.on('connect', () => {
      for (const cb of this.connectionListeners) cb(true);
      if (this.roomCode && this.memberId && this.memberToken) {
        socket.emit('room:join', { code: this.roomCode, memberId: this.memberId, memberToken: this.memberToken });
      }
    });

    socket.on('disconnect', () => {
      for (const cb of this.connectionListeners) cb(false);
    });

    this.socket = socket;
    return socket;
  }

  onConnectionChange(cb: (connected: boolean) => void): () => void {
    this.connectionListeners.add(cb);
    cb(this.connected);
    return () => this.connectionListeners.delete(cb);
  }

  joinRoom(code: string, memberId: string, memberToken: string): void {
    this.roomCode = code;
    this.memberId = memberId;
    this.memberToken = memberToken;
    const s = this.ensureSocket();
    if (s.connected) {
      s.emit('room:join', { code, memberId, memberToken });
    }
  }

  leaveRoom(): void {
    if (this.socket?.connected && this.roomCode && this.memberId) {
      this.socket.emit('room:leave', { code: this.roomCode, memberId: this.memberId });
    }
    this.roomCode = null;
    this.memberId = null;
    this.memberToken = null;
  }

  switchTeam(team: TeamId): void {
    if (!this.socket || !this.roomCode || !this.memberId) return;
    this.socket.emit('room:switch_team', { code: this.roomCode, memberId: this.memberId, team });
  }

  toggleFillBots(fillWithBots: boolean): void {
    if (!this.socket || !this.roomCode || !this.memberId) return;
    this.socket.emit('room:toggle_bots', { code: this.roomCode, memberId: this.memberId, fillWithBots });
  }

  setVisibility(visibility: RoomVisibility): void {
    if (!this.socket || !this.roomCode || !this.memberId) return;
    this.socket.emit('room:set_visibility', { code: this.roomCode, memberId: this.memberId, visibility });
  }

  startMatch(): void {
    if (!this.roomCode || !this.memberId) return;
    const s = this.ensureSocket();
    // Se o socket caiu (troca de app/separador), o emit fica em fila e o
    // token permite ao servidor revincular mesmo se chegar antes do join.
    s.emit('room:start', {
      code: this.roomCode,
      memberId: this.memberId,
      memberToken: this.memberToken ?? undefined,
    });
  }

  sendPlayerState(payload: Omit<PlayerStatePacket, 'id'>): void {
    if (this.socket?.connected) {
      this.socket.emit('player:state', payload);
    }
  }

  sendFire(payload: Omit<FirePacket, 'shooterId' | 'shooterTeam'>): void {
    if (this.socket?.connected) {
      this.socket.emit('player:fire', payload);
    }
  }

  sendHit(
    payload: Omit<HitPacket, 'attackerId'> & {
      overrideAttackerId?: string;
      overrideAttackerName?: string;
      overrideAttackerTeam?: TeamId;
    },
  ): void {
    if (this.socket?.connected) {
      this.socket.emit('player:hit', payload);
    }
  }

  sendPickupClaim(kind: PickupKind, pickupId: string, rarity?: PickupClaimPacket['rarity']): void {
    if (this.socket?.connected) {
      this.socket.emit('player:pickup', { kind, pickupId, rarity });
    }
  }

  sendRespawn(x: number, y: number, z: number): void {
    if (this.socket?.connected) {
      this.socket.emit('player:respawn', { x, y, z });
    }
  }

  sendGrenade(origin: Vec3, velocity: Vec3, grenadeType: GrenadeType = 'frag'): void {
    if (this.socket?.connected) {
      this.socket.emit('player:grenade', { origin, velocity, grenadeType });
    }
  }

  sendBotSnapshot(bots: RemoteBotSnapshot[]): void {
    if (this.socket?.connected) {
      this.socket.emit('bot:snapshot', { bots });
    }
  }

  sendBotKill(payload: BotKillCreditPacket): void {
    if (this.socket?.connected) {
      this.socket.emit('bot:kill', payload);
    }
  }

  on<K extends keyof ServerToClientEvents>(event: K, handler: ServerToClientEvents[K]): () => void {
    const s = this.ensureSocket();
    s.on(event, handler as never);
    return () => {
      s.off(event, handler as never);
    };
  }

  disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.roomCode = null;
    this.memberId = null;
    this.memberToken = null;
    this.connectionListeners.clear();
  }
}
