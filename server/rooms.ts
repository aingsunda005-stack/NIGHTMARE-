import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import { distance2D, getFloorHeightAt, resolveEntityCollision } from '../src/game/collision';
import {
  createInitialDoors,
  createInitialItems,
  EXIT_GATE_POS,
  GENERATOR_POS,
  PLAYER_SPAWN,
} from '../src/game/mapData';
import { createInitialMonster, stepMonsterAI, type MonsterActor, type PlayerPerceptionTarget } from '../src/game/monsterAI';
import { applyGeneratorRepair } from '../src/game/rules';
import type {
  DoorDef,
  PlayerAnimState,
  RemotePlayerState,
  RoomState,
  RoomSummary,
  WorldItem,
} from '../src/game/types';

interface ServerPlayer extends RemotePlayerState {
  socketId: string;
  reconnectToken: string;
  disconnectedAt: number | null;
  noiseLevel: number;
  partsInBag: number;
  keysOwned: string[];
  cluesFound: number;
}

interface ServerRoom {
  roomId: string;
  name: string;
  isPrivate: boolean;
  hostId: string;
  status: 'waiting' | 'playing';
  maxPlayers: number;
  players: Map<string, ServerPlayer>;
  doors: DoorDef[];
  items: WorldItem[];
  monster: MonsterActor;
  generatorPartsInstalled: number;
  generatorPartsRequired: number;
  exitUnlocked: boolean;
  matchElapsed: number;
  lastTickMs: number;
}

function generateRoomId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function defaultAnim(): PlayerAnimState {
  return {
    moving: false,
    sprinting: false,
    crouching: false,
    jumping: false,
    interacting: false,
    hurtTimer: 0,
    dead: false,
    flashlightOn: true,
  };
}

export class RoomManager {
  private io: Server;
  private rooms = new Map<string, ServerRoom>();
  private socketToPlayer = new Map<string, { roomId: string; playerId: string }>();
  private tickInterval: NodeJS.Timeout | null = null;

  constructor(io: Server) {
    this.io = io;
    this.tickInterval = setInterval(() => this.tickAllRooms(), 66); // ~15Hz authoritative sim
  }

  public dispose(): void {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
  }

  private toPublicRoomState(room: ServerRoom): RoomState {
    return {
      roomId: room.roomId,
      name: room.name,
      isPrivate: room.isPrivate,
      hostId: room.hostId,
      status: room.status,
      maxPlayers: room.maxPlayers,
      generatorPartsInstalled: room.generatorPartsInstalled,
      generatorPartsRequired: room.generatorPartsRequired,
      exitUnlocked: room.exitUnlocked,
      matchElapsed: room.matchElapsed,
      players: Array.from(room.players.values()).map((p) => ({
        id: p.id,
        username: p.username,
        characterId: p.characterId,
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: p.yaw,
        pitch: p.pitch,
        hp: p.hp,
        alive: p.alive,
        ready: p.ready,
        isHost: p.isHost,
        anim: p.anim,
      })),
    };
  }

  public getPublicRooms(): RoomSummary[] {
    const list: RoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.isPrivate) continue;
      list.push({
        roomId: room.roomId,
        name: room.name,
        isPrivate: room.isPrivate,
        hostId: room.hostId,
        playerCount: room.players.size,
        maxPlayers: room.maxPlayers,
        status: room.status,
      });
    }
    return list;
  }

  private broadcastRoomList(): void {
    this.io.emit('rooms:list', this.getPublicRooms());
  }

  private broadcastRoomState(room: ServerRoom): void {
    this.io.to(room.roomId).emit('room:state', this.toPublicRoomState(room));
  }

  public handleConnection(socket: Socket): void {
    socket.emit('rooms:list', this.getPublicRooms());

    socket.on('rooms:fetch', () => {
      socket.emit('rooms:list', this.getPublicRooms());
    });

    socket.on('room:create', (payload: {
      roomName?: string;
      isPrivate?: boolean;
      username?: string;
      characterId?: string;
    }, ack?: (res: unknown) => void) => {
      this.leaveCurrentRoom(socket);

      let roomId = generateRoomId();
      while (this.rooms.has(roomId)) {
        roomId = generateRoomId();
      }

      const playerId = crypto.randomUUID();
      const reconnectToken = crypto.randomBytes(16).toString('hex');
      const username = String(payload?.username || 'Survivor').trim().slice(0, 24) || 'Survivor';
      const characterId = String(payload?.characterId || 'survivor_jacket').slice(0, 32);
      const roomName = String(payload?.roomName || `${username}'s Ward`).trim().slice(0, 32) || 'Hospital Ward';

      const player: ServerPlayer = {
        id: playerId,
        socketId: socket.id,
        reconnectToken,
        disconnectedAt: null,
        username,
        characterId,
        x: PLAYER_SPAWN.x,
        y: PLAYER_SPAWN.y,
        z: PLAYER_SPAWN.z,
        yaw: 0,
        pitch: 0,
        hp: 100,
        alive: true,
        ready: true,
        isHost: true,
        anim: defaultAnim(),
        noiseLevel: 0,
        partsInBag: 0,
        keysOwned: [],
        cluesFound: 0,
      };

      const room: ServerRoom = {
        roomId,
        name: roomName,
        isPrivate: Boolean(payload?.isPrivate),
        hostId: playerId,
        status: 'waiting',
        maxPlayers: 4,
        players: new Map([[playerId, player]]),
        doors: createInitialDoors(),
        items: createInitialItems(),
        monster: createInitialMonster(),
        generatorPartsInstalled: 0,
        generatorPartsRequired: 5,
        exitUnlocked: false,
        matchElapsed: 0,
        lastTickMs: Date.now(),
      };

      this.rooms.set(roomId, room);
      this.socketToPlayer.set(socket.id, { roomId, playerId });
      socket.join(roomId);

      const state = this.toPublicRoomState(room);
      ack?.({ ok: true, playerId, reconnectToken, room: state });
      this.broadcastRoomState(room);
      this.broadcastRoomList();
    });

    socket.on('room:join', (payload: {
      roomId?: string;
      username?: string;
      characterId?: string;
      reconnectToken?: string;
    }, ack?: (res: unknown) => void) => {
      const code = String(payload?.roomId || '').trim().toUpperCase();
      const room = this.rooms.get(code);
      if (!room) {
        ack?.({ ok: false, error: 'Room not found.' });
        return;
      }

      // Check reconnect token first
      if (payload?.reconnectToken) {
        for (const p of room.players.values()) {
          if (p.reconnectToken === payload.reconnectToken) {
            this.leaveCurrentRoom(socket);
            p.socketId = socket.id;
            p.disconnectedAt = null;
            this.socketToPlayer.set(socket.id, { roomId: code, playerId: p.id });
            socket.join(code);
            const state = this.toPublicRoomState(room);
            ack?.({
              ok: true,
              reconnected: true,
              playerId: p.id,
              reconnectToken: p.reconnectToken,
              room: state,
              doors: room.doors,
              items: room.items,
            });
            this.broadcastRoomState(room);
            return;
          }
        }
      }

      if (room.status === 'playing') {
        ack?.({ ok: false, error: 'Match already in progress.' });
        return;
      }
      if (room.players.size >= room.maxPlayers) {
        ack?.({ ok: false, error: 'Room is full (4/4 players).' });
        return;
      }

      this.leaveCurrentRoom(socket);

      const playerId = crypto.randomUUID();
      const reconnectToken = crypto.randomBytes(16).toString('hex');
      const username = String(payload?.username || 'Survivor').trim().slice(0, 24) || 'Survivor';
      const characterId = String(payload?.characterId || 'survivor_jacket').slice(0, 32);
      const spawnOffset = (room.players.size - 1) * 1.4;

      const player: ServerPlayer = {
        id: playerId,
        socketId: socket.id,
        reconnectToken,
        disconnectedAt: null,
        username,
        characterId,
        x: PLAYER_SPAWN.x + spawnOffset,
        y: PLAYER_SPAWN.y,
        z: PLAYER_SPAWN.z,
        yaw: 0,
        pitch: 0,
        hp: 100,
        alive: true,
        ready: false,
        isHost: false,
        anim: defaultAnim(),
        noiseLevel: 0,
        partsInBag: 0,
        keysOwned: [],
        cluesFound: 0,
      };

      room.players.set(playerId, player);
      this.socketToPlayer.set(socket.id, { roomId: code, playerId });
      socket.join(code);

      const state = this.toPublicRoomState(room);
      ack?.({ ok: true, playerId, reconnectToken, room: state });
      this.broadcastRoomState(room);
      this.broadcastRoomList();
    });

    socket.on('room:ready', (payload: { ready?: boolean }) => {
      const ctx = this.getContext(socket);
      if (!ctx) return;
      ctx.player.ready = Boolean(payload?.ready);
      this.broadcastRoomState(ctx.room);
    });

    socket.on('room:leave', () => {
      this.leaveCurrentRoom(socket);
    });

    socket.on('match:start', (ack?: (res: unknown) => void) => {
      const ctx = this.getContext(socket);
      if (!ctx) {
        ack?.({ ok: false, error: 'Not in a room.' });
        return;
      }
      if (ctx.room.hostId !== ctx.player.id) {
        ack?.({ ok: false, error: 'Only host can start the match.' });
        return;
      }
      const allReady = Array.from(ctx.room.players.values()).every((p) => p.ready || p.isHost);
      if (!allReady) {
        ack?.({ ok: false, error: 'All players must be Ready.' });
        return;
      }

      ctx.room.status = 'playing';
      ctx.room.doors = createInitialDoors();
      ctx.room.items = createInitialItems();
      ctx.room.monster = createInitialMonster();
      ctx.room.generatorPartsInstalled = 0;
      ctx.room.exitUnlocked = false;
      ctx.room.matchElapsed = 0;
      ctx.room.lastTickMs = Date.now();

      let idx = 0;
      for (const p of ctx.room.players.values()) {
        p.x = PLAYER_SPAWN.x + (idx - (ctx.room.players.size - 1) * 0.5) * 1.4;
        p.y = PLAYER_SPAWN.y;
        p.z = PLAYER_SPAWN.z;
        p.yaw = 0;
        p.pitch = 0;
        p.hp = 100;
        p.alive = true;
        p.partsInBag = 0;
        p.keysOwned = [];
        p.cluesFound = 0;
        p.anim = defaultAnim();
        idx++;
      }

      this.io.to(ctx.room.roomId).emit('match:started', {
        room: this.toPublicRoomState(ctx.room),
        doors: ctx.room.doors,
        items: ctx.room.items,
        monster: {
          x: ctx.room.monster.x,
          y: ctx.room.monster.y,
          z: ctx.room.monster.z,
          yaw: ctx.room.monster.yaw,
          state: ctx.room.monster.state,
          visibleInFog: ctx.room.monster.visibleInFog,
          targetPlayerId: ctx.room.monster.targetPlayerId,
          attackCooldown: ctx.room.monster.attackCooldown,
        },
      });
      this.broadcastRoomList();
      ack?.({ ok: true });
    });

    socket.on('player:update', (payload: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      anim: PlayerAnimState;
      noiseLevel?: number;
    }) => {
      const ctx = this.getContext(socket);
      if (!ctx || ctx.room.status !== 'playing' || !ctx.player.alive) return;

      // Server-authoritative clamping & wall collision validation
      const maxStep = 2.5;
      const dx = Number(payload.x) - ctx.player.x;
      const dz = Number(payload.z) - ctx.player.z;
      const dist = Math.hypot(dx, dz);
      let targetX = Number(payload.x);
      let targetZ = Number(payload.z);
      if (!Number.isFinite(targetX) || !Number.isFinite(targetZ)) return;
      if (dist > maxStep) {
        targetX = ctx.player.x + (dx / dist) * maxStep;
        targetZ = ctx.player.z + (dz / dist) * maxStep;
      }

      const resolved = resolveEntityCollision(
        { x: targetX, y: ctx.player.y, z: targetZ },
        0.38,
        1.75,
        ctx.room.doors
      );
      ctx.player.x = resolved.x;
      ctx.player.z = resolved.z;
      ctx.player.y = getFloorHeightAt(resolved.x, resolved.z, Number(payload.y) || ctx.player.y);
      ctx.player.yaw = Number(payload.yaw) || 0;
      ctx.player.pitch = Number(payload.pitch) || 0;
      ctx.player.noiseLevel = Math.max(0, Math.min(1, Number(payload.noiseLevel) || 0));
      if (payload.anim) {
        ctx.player.anim = {
          moving: Boolean(payload.anim.moving),
          sprinting: Boolean(payload.anim.sprinting),
          crouching: Boolean(payload.anim.crouching),
          jumping: Boolean(payload.anim.jumping),
          interacting: Boolean(payload.anim.interacting),
          hurtTimer: Math.max(0, Number(payload.anim.hurtTimer) || 0),
          dead: !ctx.player.alive,
          flashlightOn: Boolean(payload.anim.flashlightOn),
        };
      }
    });

    socket.on('world:interact', (payload: { kind: 'item' | 'door' | 'generator' | 'exit'; targetId?: string }) => {
      const ctx = this.getContext(socket);
      if (!ctx || ctx.room.status !== 'playing' || !ctx.player.alive) return;

      const { room, player } = ctx;

      if (payload.kind === 'item' && payload.targetId) {
        const item = room.items.find((i) => i.id === payload.targetId && !i.collected);
        if (!item) return;
        if (distance2D(player.x, player.z, item.x, item.z) > 3.5) return;

        item.collected = true;
        if (item.type === 'generator_part' || item.type === 'fuse') {
          player.partsInBag += 1;
        } else if (item.type === 'key' && item.keyTag) {
          player.keysOwned.push(item.keyTag);
        } else if (item.type === 'medkit') {
          player.hp = Math.min(100, player.hp + 45);
        } else if (item.type === 'clue') {
          player.cluesFound += 1;
        }
        this.io.to(room.roomId).emit('world:itemCollected', {
          itemId: item.id,
          playerId: player.id,
          itemType: item.type,
          itemName: item.name,
        });
      } else if (payload.kind === 'door' && payload.targetId) {
        const door = room.doors.find((d) => d.id === payload.targetId);
        if (!door) return;
        if (distance2D(player.x, player.z, door.x, door.z) > 3.8) return;

        if (door.locked) {
          if (door.requiresKey === 'generator_power' && room.exitUnlocked) {
            door.locked = false;
            door.isOpen = true;
          } else if (door.requiresKey && player.keysOwned.includes(door.requiresKey)) {
            door.locked = false;
            door.isOpen = true;
          } else {
            socket.emit('world:notice', { message: 'Door is locked.' });
            return;
          }
        } else {
          door.isOpen = !door.isOpen;
        }
        this.io.to(room.roomId).emit('world:doorToggled', {
          doorId: door.id,
          isOpen: door.isOpen,
          locked: door.locked,
        });
      } else if (payload.kind === 'generator') {
        if (distance2D(player.x, player.z, GENERATOR_POS.x, GENERATOR_POS.z) > 4.2) return;
        const repair = applyGeneratorRepair(player.partsInBag, room.generatorPartsInstalled);
        player.partsInBag = repair.partsInBag;
        room.generatorPartsInstalled = repair.partsInstalled;
        if (repair.powered) {
          room.exitUnlocked = true;
          const exitDoor = room.doors.find((d) => d.id === 'door_exit_gate');
          if (exitDoor) {
            exitDoor.locked = false;
            exitDoor.isOpen = true;
          }
        }
        this.io.to(room.roomId).emit('world:generatorUpdated', {
          partsInstalled: room.generatorPartsInstalled,
          exitUnlocked: room.exitUnlocked,
        });
      } else if (payload.kind === 'exit') {
        if (room.exitUnlocked && distance2D(player.x, player.z, EXIT_GATE_POS.x, EXIT_GATE_POS.z) < 4.5) {
          room.status = 'waiting';
          this.io.to(room.roomId).emit('match:ended', {
            outcome: 'escaped',
            elapsedSeconds: Math.round(room.matchElapsed),
            partsFound: room.generatorPartsInstalled,
          });
          this.broadcastRoomState(room);
        }
      }
    });

    socket.on('disconnect', () => {
      const mapping = this.socketToPlayer.get(socket.id);
      if (!mapping) return;
      const room = this.rooms.get(mapping.roomId);
      this.socketToPlayer.delete(socket.id);
      if (!room) return;

      const player = room.players.get(mapping.playerId);
      if (!player) return;

      if (room.status === 'playing') {
        // Keep slot briefly for reconnection
        player.disconnectedAt = Date.now();
      } else {
        this.removePlayerFromRoom(room, player.id);
      }
    });
  }

  private getContext(socket: Socket): { room: ServerRoom; player: ServerPlayer } | null {
    const mapping = this.socketToPlayer.get(socket.id);
    if (!mapping) return null;
    const room = this.rooms.get(mapping.roomId);
    if (!room) return null;
    const player = room.players.get(mapping.playerId);
    if (!player) return null;
    return { room, player };
  }

  private leaveCurrentRoom(socket: Socket): void {
    const mapping = this.socketToPlayer.get(socket.id);
    if (!mapping) return;
    this.socketToPlayer.delete(socket.id);
    socket.leave(mapping.roomId);

    const room = this.rooms.get(mapping.roomId);
    if (!room) return;
    this.removePlayerFromRoom(room, mapping.playerId);
  }

  private removePlayerFromRoom(room: ServerRoom, playerId: string): void {
    room.players.delete(playerId);
    if (room.players.size === 0) {
      this.rooms.delete(room.roomId);
      this.broadcastRoomList();
      return;
    }
    if (room.hostId === playerId) {
      const nextHost = room.players.values().next().value;
      if (nextHost) {
        nextHost.isHost = true;
        nextHost.ready = true;
        room.hostId = nextHost.id;
      }
    }
    this.broadcastRoomState(room);
    this.broadcastRoomList();
  }

  private tickAllRooms(): void {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      const dt = Math.min(0.1, (now - room.lastTickMs) / 1000);
      room.lastTickMs = now;

      // Clean up players disconnected > 35s
      for (const p of room.players.values()) {
        if (p.disconnectedAt && now - p.disconnectedAt > 35000) {
          this.removePlayerFromRoom(room, p.id);
        }
      }
      if (!this.rooms.has(room.roomId)) continue;
      if (room.status !== 'playing') continue;

      room.matchElapsed += dt;

      const perceptionTargets: PlayerPerceptionTarget[] = [];
      for (const p of room.players.values()) {
        perceptionTargets.push({
          id: p.id,
          x: p.x,
          y: p.y,
          z: p.z,
          alive: p.alive,
          sprinting: p.anim.sprinting,
          crouching: p.anim.crouching,
          flashlightOn: p.anim.flashlightOn,
          noiseLevel: p.noiseLevel,
        });
      }

      const aiRes = stepMonsterAI(room.monster, perceptionTargets, room.doors, dt);

      if (aiRes.openedDoorId) {
        const door = room.doors.find((d) => d.id === aiRes.openedDoorId);
        if (door) {
          this.io.to(room.roomId).emit('world:doorToggled', {
            doorId: door.id,
            isOpen: door.isOpen,
            locked: door.locked,
          });
        }
      }

      if (aiRes.attackedPlayerId) {
        const victim = room.players.get(aiRes.attackedPlayerId);
        if (victim && victim.alive) {
          victim.hp = Math.max(0, victim.hp - aiRes.damageDealt);
          victim.anim.hurtTimer = 0.6;
          if (victim.hp <= 0) {
            victim.alive = false;
            victim.anim.dead = true;
          }
          this.io.to(room.roomId).emit('player:damaged', {
            playerId: victim.id,
            hp: victim.hp,
            alive: victim.alive,
          });
        }
      }

      // Check if all players died or any alive player crossed exit gate
      const playersArr = Array.from(room.players.values());
      const anyAlive = playersArr.some((p) => p.alive);
      if (!anyAlive && playersArr.length > 0) {
        room.status = 'waiting';
        this.io.to(room.roomId).emit('match:ended', {
          outcome: 'caught',
          elapsedSeconds: Math.round(room.matchElapsed),
          partsFound: room.generatorPartsInstalled,
        });
        this.broadcastRoomState(room);
        continue;
      }

      if (room.exitUnlocked) {
        const escapedPlayer = playersArr.find(
          (p) => p.alive && p.z <= EXIT_GATE_POS.z - 0.8
        );
        if (escapedPlayer) {
          room.status = 'waiting';
          this.io.to(room.roomId).emit('match:ended', {
            outcome: 'escaped',
            elapsedSeconds: Math.round(room.matchElapsed),
            partsFound: room.generatorPartsInstalled,
          });
          this.broadcastRoomState(room);
          continue;
        }
      }

      this.io.to(room.roomId).emit('match:sync', {
        matchElapsed: room.matchElapsed,
        players: playersArr.map((p) => ({
          id: p.id,
          x: p.x,
          y: p.y,
          z: p.z,
          yaw: p.yaw,
          pitch: p.pitch,
          hp: p.hp,
          alive: p.alive,
          anim: p.anim,
        })),
        monster: {
          x: room.monster.x,
          y: room.monster.y,
          z: room.monster.z,
          yaw: room.monster.yaw,
          state: room.monster.state,
          visibleInFog: room.monster.visibleInFog,
          targetPlayerId: room.monster.targetPlayerId,
          attackCooldown: room.monster.attackCooldown,
        },
      });
    }
  }
}
