import { io, type Socket } from 'socket.io-client';
import type {
  DoorDef,
  MonsterNetState,
  PlayerAnimState,
  RoomState,
  RoomSummary,
  WorldItem,
} from '../game/types';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'offline';

export interface MultiplayerCallbacks {
  onStatusChange?: (status: ConnectionStatus, error?: string) => void;
  onRoomList?: (rooms: RoomSummary[]) => void;
  onRoomState?: (room: RoomState) => void;
  onMatchStarted?: (payload: {
    room: RoomState;
    doors: DoorDef[];
    items: WorldItem[];
    monster: MonsterNetState;
  }) => void;
  onMatchSync?: (payload: {
    matchElapsed: number;
    players: Array<{
      id: string;
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      hp: number;
      alive: boolean;
      anim: PlayerAnimState;
    }>;
    monster: MonsterNetState;
  }) => void;
  onItemCollected?: (payload: {
    itemId: string;
    playerId: string;
    itemType: string;
    itemName: string;
  }) => void;
  onDoorToggled?: (payload: { doorId: string; isOpen: boolean; locked: boolean }) => void;
  onGeneratorUpdated?: (payload: { partsInstalled: number; exitUnlocked: boolean }) => void;
  onPlayerDamaged?: (payload: { playerId: string; hp: number; alive: boolean }) => void;
  onMatchEnded?: (payload: {
    outcome: 'escaped' | 'caught';
    elapsedSeconds: number;
    partsFound: number;
  }) => void;
  onNotice?: (message: string) => void;
}

const RECONNECT_STORAGE_KEY = 'nightmare_mp_session_v1';

export class MultiplayerClient {
  private socket: Socket | null = null;
  private status: ConnectionStatus = 'disconnected';
  private callbacks: MultiplayerCallbacks = {};
  public localPlayerId: string | null = null;
  public currentRoomId: string | null = null;
  private reconnectToken: string | null = null;

  public setCallbacks(cb: MultiplayerCallbacks): void {
    this.callbacks = cb;
  }

  public getStatus(): ConnectionStatus {
    return this.status;
  }

  public connect(backendUrl?: string): void {
    const targetUrl = backendUrl && backendUrl.trim().length > 0 ? backendUrl.trim() : undefined;
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }

    this.setStatus('connecting');
    this.socket = io(targetUrl, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 4,
      timeout: 5000,
    });

    this.socket.on('connect', () => {
      this.setStatus('connected');
      this.socket?.emit('rooms:fetch');
      this.tryAutoReconnect();
    });

    this.socket.on('connect_error', (err) => {
      this.setStatus('offline', err.message || 'Multiplayer server unreachable');
    });

    this.socket.on('disconnect', () => {
      if (this.status !== 'offline') {
        this.setStatus('disconnected');
      }
    });

    this.socket.on('rooms:list', (rooms: RoomSummary[]) => {
      this.callbacks.onRoomList?.(rooms);
    });

    this.socket.on('room:state', (room: RoomState) => {
      this.currentRoomId = room.roomId;
      this.callbacks.onRoomState?.(room);
    });

    this.socket.on('match:started', (payload) => {
      this.callbacks.onMatchStarted?.(payload);
    });

    this.socket.on('match:sync', (payload) => {
      this.callbacks.onMatchSync?.(payload);
    });

    this.socket.on('world:itemCollected', (payload) => {
      this.callbacks.onItemCollected?.(payload);
    });

    this.socket.on('world:doorToggled', (payload) => {
      this.callbacks.onDoorToggled?.(payload);
    });

    this.socket.on('world:generatorUpdated', (payload) => {
      this.callbacks.onGeneratorUpdated?.(payload);
    });

    this.socket.on('player:damaged', (payload) => {
      this.callbacks.onPlayerDamaged?.(payload);
    });

    this.socket.on('match:ended', (payload) => {
      this.callbacks.onMatchEnded?.(payload);
    });

    this.socket.on('world:notice', (payload: { message: string }) => {
      if (payload?.message) this.callbacks.onNotice?.(payload.message);
    });
  }

  private setStatus(next: ConnectionStatus, error?: string): void {
    this.status = next;
    this.callbacks.onStatusChange?.(next, error);
  }

  public fetchRooms(): void {
    this.socket?.emit('rooms:fetch');
  }

  public createRoom(params: {
    roomName: string;
    isPrivate: boolean;
    username: string;
    characterId: string;
  }): Promise<{ ok: boolean; room?: RoomState; error?: string }> {
    return new Promise((resolve) => {
      if (!this.socket || !this.socket.connected) {
        resolve({ ok: false, error: 'Server offline. Use Offline Practice Mode.' });
        return;
      }
      this.socket.emit('room:create', params, (res: {
        ok: boolean;
        playerId?: string;
        reconnectToken?: string;
        room?: RoomState;
        error?: string;
      }) => {
        if (res?.ok && res.playerId && res.room) {
          this.localPlayerId = res.playerId;
          this.currentRoomId = res.room.roomId;
          this.reconnectToken = res.reconnectToken || null;
          this.saveSession();
        }
        resolve(res || { ok: false, error: 'Failed to create room.' });
      });
    });
  }

  public joinRoom(params: {
    roomId: string;
    username: string;
    characterId: string;
    reconnectToken?: string;
  }): Promise<{
    ok: boolean;
    reconnected?: boolean;
    room?: RoomState;
    doors?: DoorDef[];
    items?: WorldItem[];
    error?: string;
  }> {
    return new Promise((resolve) => {
      if (!this.socket || !this.socket.connected) {
        resolve({ ok: false, error: 'Server offline. Use Offline Practice Mode.' });
        return;
      }
      this.socket.emit('room:join', params, (res: {
        ok: boolean;
        reconnected?: boolean;
        playerId?: string;
        reconnectToken?: string;
        room?: RoomState;
        doors?: DoorDef[];
        items?: WorldItem[];
        error?: string;
      }) => {
        if (res?.ok && res.playerId && res.room) {
          this.localPlayerId = res.playerId;
          this.currentRoomId = res.room.roomId;
          this.reconnectToken = res.reconnectToken || null;
          this.saveSession();
        }
        resolve(res || { ok: false, error: 'Failed to join room.' });
      });
    });
  }

  public setReady(ready: boolean): void {
    this.socket?.emit('room:ready', { ready });
  }

  public leaveRoom(): void {
    this.socket?.emit('room:leave');
    this.localPlayerId = null;
    this.currentRoomId = null;
    this.reconnectToken = null;
    this.clearSession();
  }

  public startMatch(): Promise<{ ok: boolean; error?: string }> {
    return new Promise((resolve) => {
      if (!this.socket || !this.socket.connected) {
        resolve({ ok: false, error: 'Not connected to server.' });
        return;
      }
      this.socket.emit('match:start', (res: { ok: boolean; error?: string }) => {
        resolve(res || { ok: false, error: 'Could not start match.' });
      });
    });
  }

  public sendPlayerUpdate(payload: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    anim: PlayerAnimState;
    noiseLevel: number;
  }): void {
    if (this.socket && this.socket.connected && this.currentRoomId) {
      this.socket.emit('player:update', payload);
    }
  }

  public sendInteract(kind: 'item' | 'door' | 'generator' | 'exit', targetId?: string): void {
    if (this.socket && this.socket.connected && this.currentRoomId) {
      this.socket.emit('world:interact', { kind, targetId });
    }
  }

  private saveSession(): void {
    try {
      if (this.currentRoomId && this.reconnectToken) {
        sessionStorage.setItem(
          RECONNECT_STORAGE_KEY,
          JSON.stringify({
            roomId: this.currentRoomId,
            reconnectToken: this.reconnectToken,
          })
        );
      }
    } catch {
      // ignore
    }
  }

  private clearSession(): void {
    try {
      sessionStorage.removeItem(RECONNECT_STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  private tryAutoReconnect(): void {
    if (this.currentRoomId) return;
    try {
      const raw = sessionStorage.getItem(RECONNECT_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as { roomId: string; reconnectToken: string };
      if (saved.roomId && saved.reconnectToken) {
        void this.joinRoom({
          roomId: saved.roomId,
          username: 'Survivor',
          characterId: 'survivor_jacket',
          reconnectToken: saved.reconnectToken,
        }).then((res) => {
          if (!res.ok) this.clearSession();
        });
      }
    } catch {
      // ignore
    }
  }
}

export const multiplayerClient = new MultiplayerClient();
