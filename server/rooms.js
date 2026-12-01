import crypto from 'node:crypto';

const MAP_BOUNDS = { minX: -48, maxX: 48, minZ: -54, maxZ: 42 };
const PLAYER_SPAWN = { x: 0, y: 0, z: 12 };
const GENERATOR_POS = { x: 0, y: -3.2, z: -26 };
const EXIT_GATE_POS = { x: 0, y: 0, z: -46 };

const MONSTER_WAYPOINTS = [
  { x: 0, y: 0, z: -4 },
  { x: -12, y: 0, z: 4 },
  { x: -16, y: 0, z: -10 },
  { x: 14, y: 0, z: 4 },
  { x: 16, y: 0, z: -10 },
  { x: 0, y: -3.2, z: -22 },
  { x: -10, y: 0, z: -30 },
  { x: 10, y: 0, z: -30 },
  { x: 0, y: 0, z: -38 },
];

const MAP_WALLS = [
  { minX: -24, maxX: -2.5, minY: 0, maxY: 4.2, minZ: 19.6, maxZ: 20.4, blocksSight: true },
  { minX: 2.5, maxX: 24, minY: 0, maxY: 4.2, minZ: 19.6, maxZ: 20.4, blocksSight: true },
  { minX: -2.5, maxX: 2.5, minY: 0, maxY: 2.5, minZ: 19.6, maxZ: 20.4, blocksSight: false },
  { minX: -24.4, maxX: -23.6, minY: 0, maxY: 4.2, minZ: -22, maxZ: 20, blocksSight: true },
  { minX: 23.6, maxX: 24.4, minY: 0, maxY: 4.2, minZ: -22, maxZ: 20, blocksSight: true },
  { minX: -24, maxX: -14, minY: 0, maxY: 4.2, minZ: -22.4, maxZ: -21.6, blocksSight: true },
  { minX: -10, maxX: 10, minY: 0, maxY: 4.2, minZ: -22.4, maxZ: -21.6, blocksSight: true },
  { minX: 14, maxX: 24, minY: 0, maxY: 4.2, minZ: -22.4, maxZ: -21.6, blocksSight: true },
  { minX: -24, maxX: -2.2, minY: 0, maxY: 4.2, minZ: 3.6, maxZ: 4.4, blocksSight: true },
  { minX: 2.2, maxX: 24, minY: 0, maxY: 4.2, minZ: 3.6, maxZ: 4.4, blocksSight: true },
  { minX: -5.4, maxX: -4.6, minY: 0, maxY: 4.2, minZ: 1.5, maxZ: 4, blocksSight: true },
  { minX: -5.4, maxX: -4.6, minY: 0, maxY: 4.2, minZ: -13, maxZ: -1.5, blocksSight: true },
  { minX: -5.4, maxX: -4.6, minY: 0, maxY: 4.2, minZ: -22, maxZ: -16, blocksSight: true },
  { minX: 4.6, maxX: 5.4, minY: 0, maxY: 4.2, minZ: 1.5, maxZ: 4, blocksSight: true },
  { minX: 4.6, maxX: 5.4, minY: 0, maxY: 4.2, minZ: -13, maxZ: -1.5, blocksSight: true },
  { minX: 4.6, maxX: 5.4, minY: 0, maxY: 4.2, minZ: -22, maxZ: -16, blocksSight: true },
  { minX: -24, maxX: -16, minY: 0, maxY: 4.2, minZ: -6.4, maxZ: -5.6, blocksSight: true },
  { minX: -13, maxX: -5, minY: 0, maxY: 4.2, minZ: -6.4, maxZ: -5.6, blocksSight: true },
  { minX: 5, maxX: 13, minY: 0, maxY: 4.2, minZ: -6.4, maxZ: -5.6, blocksSight: true },
  { minX: 16, maxX: 24, minY: 0, maxY: 4.2, minZ: -6.4, maxZ: -5.6, blocksSight: true },
  { minX: -3.2, maxX: 3.2, minY: 0, maxY: 1.2, minZ: 13.5, maxZ: 15.0, blocksSight: false },
  { minX: -8.4, maxX: -7.6, minY: -3.4, maxY: 0, minZ: -32, maxZ: -12, blocksSight: true },
  { minX: 7.6, maxX: 8.4, minY: -3.4, maxY: 0, minZ: -32, maxZ: -12, blocksSight: true },
  { minX: -8.4, maxX: 8.4, minY: -3.4, maxY: 0, minZ: -32.4, maxZ: -31.6, blocksSight: true },
  { minX: -3.0, maxX: -2.2, minY: -3.4, maxY: 0, minZ: -20, maxZ: -12, blocksSight: true },
  { minX: 2.2, maxX: 3.0, minY: -3.4, maxY: 0, minZ: -20, maxZ: -12, blocksSight: true },
  { minX: -1.8, maxX: 1.8, minY: -3.2, maxY: -1.0, minZ: -28.0, maxZ: -25.0, blocksSight: false },
  { minX: -48, maxX: -3.0, minY: 0, maxY: 3.2, minZ: -46.4, maxZ: -45.6, blocksSight: false },
  { minX: 3.0, maxX: 48, minY: 0, maxY: 3.2, minZ: -46.4, maxZ: -45.6, blocksSight: false },
  { minX: -48.4, maxX: -47.6, minY: 0, maxY: 3.2, minZ: -54, maxZ: 24, blocksSight: false },
  { minX: 47.6, maxX: 48.4, minY: 0, maxY: 3.2, minZ: -54, maxZ: 24, blocksSight: false },
];

function createInitialDoors() {
  return [
    { id: 'door_lobby_main', x: 0, y: 0, z: 4, axis: 'x', width: 4.2, height: 3.1, locked: false, isOpen: false, zone: 'lobby' },
    { id: 'door_operating', x: -5, y: 0, z: 0, axis: 'z', width: 2.8, height: 3.0, locked: false, isOpen: false, zone: 'operating_room' },
    { id: 'door_patient_ward', x: 5, y: 0, z: 0, axis: 'z', width: 2.8, height: 3.0, locked: false, isOpen: false, zone: 'patient_ward' },
    { id: 'door_morgue', x: -5, y: 0, z: -14.5, axis: 'z', width: 2.8, height: 3.0, locked: true, requiresKey: 'morgue_key', isOpen: false, zone: 'morgue' },
    { id: 'door_storage', x: 5, y: 0, z: -14.5, axis: 'z', width: 2.8, height: 3.0, locked: false, isOpen: false, zone: 'storage' },
    { id: 'door_backyard_west', x: -12, y: 0, z: -22, axis: 'x', width: 3.8, height: 3.0, locked: false, isOpen: false, zone: 'backyard' },
    { id: 'door_backyard_east', x: 12, y: 0, z: -22, axis: 'x', width: 3.8, height: 3.0, locked: false, isOpen: false, zone: 'backyard' },
    { id: 'door_exit_gate', x: 0, y: 0, z: -46, axis: 'x', width: 5.8, height: 3.2, locked: true, requiresKey: 'generator_power', isOpen: false, zone: 'forest' },
  ];
}

function createInitialItems() {
  return [
    { id: 'part_fuse', type: 'fuse', name: 'High-Voltage Fuse', description: 'Generator Component 1/5', x: -15, y: 0.7, z: 3, collected: false, zone: 'operating_room' },
    { id: 'part_coil', type: 'generator_part', name: 'Copper Alternator Coil', description: 'Generator Component 2/5', x: 16, y: 0.7, z: 2, collected: false, zone: 'patient_ward' },
    { id: 'part_fuel', type: 'generator_part', name: 'Diesel Fuel Canister', description: 'Generator Component 3/5', x: 17, y: 0.7, z: -15, collected: false, zone: 'storage' },
    { id: 'part_spark', type: 'generator_part', name: 'Ignition Relay Module', description: 'Generator Component 4/5', x: -16, y: 0.7, z: -16, collected: false, zone: 'morgue' },
    { id: 'part_breaker', type: 'generator_part', name: 'Master Breaker Lever', description: 'Generator Component 5/5', x: -14, y: 0.7, z: -33, collected: false, zone: 'backyard' },
    { id: 'key_morgue', type: 'key', name: 'Morgue Brass Key', description: 'Unlocks Morgue', x: 18, y: 0.7, z: 7, collected: false, zone: 'patient_ward', keyTag: 'morgue_key' },
    { id: 'medkit_1', type: 'medkit', name: 'Trauma First-Aid Kit', description: '+45 HP', x: -10, y: 0.7, z: 7, collected: false, zone: 'operating_room' },
    { id: 'medkit_2', type: 'medkit', name: 'Field Bandage Pack', description: '+45 HP', x: 11, y: 0.7, z: -29, collected: false, zone: 'backyard' },
    { id: 'battery_1', type: 'battery', name: 'Lithium Cell Pack', description: '+55% Battery', x: 5.5, y: 0.7, z: 14, collected: false, zone: 'lobby' },
    { id: 'battery_2', type: 'battery', name: 'Reserve Cell Pack', description: '+55% Battery', x: 12, y: 0.7, z: -11, collected: false, zone: 'storage' },
    { id: 'radio_1', type: 'radio', name: 'Emergency Scanner Radio', description: 'Proximity Scanner', x: -5.5, y: 0.7, z: 15, collected: false, zone: 'lobby' },
    { id: 'clue_1', type: 'clue', name: 'Dr. Mercer Log #14', description: 'Generator components scattered across wings.', x: 0, y: 1.25, z: 13.8, collected: false, zone: 'lobby' },
    { id: 'clue_2', type: 'clue', name: 'Security Memo', description: 'Morgue key in Patient Ward B.', x: -1, y: 0.7, z: -5, collected: false, zone: 'corridor' },
  ];
}

function getFloorHeightAt(x, z, currentY = 0) {
  if (x >= -2.2 && x <= 2.2 && z >= -20 && z <= -12) {
    const t = Math.max(0, Math.min(1, (z - -12) / (-20 - -12)));
    return -3.2 * t;
  }
  if (x >= -8 && x <= 8 && z >= -32 && z <= -20 && currentY < -0.8) return -3.2;
  return 0;
}

function getDoorAABB(door) {
  const halfW = door.width * 0.5;
  const halfT = 0.28;
  return door.axis === 'x'
    ? { minX: door.x - halfW, maxX: door.x + halfW, minY: door.y, maxY: door.y + door.height, minZ: door.z - halfT, maxZ: door.z + halfT }
    : { minX: door.x - halfT, maxX: door.x + halfT, minY: door.y, maxY: door.y + door.height, minZ: door.z - halfW, maxZ: door.z + halfW };
}

function resolveCircleAABB(pos, radius, height, box) {
  if (pos.y + height <= box.minY || pos.y + 0.15 >= box.maxY) return;
  const cx = Math.max(box.minX, Math.min(pos.x, box.maxX));
  const cz = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
  const dx = pos.x - cx;
  const dz = pos.z - cz;
  const dSq = dx * dx + dz * dz;
  if (dSq >= radius * radius) return;
  if (dSq > 1e-8) {
    const d = Math.sqrt(dSq);
    pos.x += (dx / d) * (radius - d);
    pos.z += (dz / d) * (radius - d);
  }
}

function resolveEntityCollision(pos, radius, height, doors) {
  const next = { x: pos.x, y: pos.y, z: pos.z };
  for (let p = 0; p < 2; p++) {
    for (const w of MAP_WALLS) resolveCircleAABB(next, radius, height, w);
    for (const d of doors) if (!d.isOpen) resolveCircleAABB(next, radius, height, getDoorAABB(d));
  }
  next.x = Math.max(MAP_BOUNDS.minX + radius, Math.min(MAP_BOUNDS.maxX - radius, next.x));
  next.z = Math.max(MAP_BOUNDS.minZ + radius, Math.min(MAP_BOUNDS.maxZ - radius, next.z));
  return next;
}

function segBox(ax, az, bx, bz, box) {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dz = bz - az;
  for (const [p, q] of [[-dx, ax - box.minX], [dx, box.maxX - ax], [-dz, az - box.minZ], [dz, box.maxZ - az]]) {
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
      else { if (r < t0) return false; if (r < t1) t1 = r; }
    }
  }
  return t0 <= t1;
}

function lineOfSightClear(from, to, doors) {
  if (Math.abs(from.y - to.y) > 2.2) return false;
  const midY = (from.y + to.y) * 0.5 + 1.0;
  for (const w of MAP_WALLS) {
    if (w.blocksSight === false || midY < w.minY || midY > w.maxY) continue;
    if (segBox(from.x, from.z, to.x, to.z, w)) return false;
  }
  for (const d of doors) {
    if (d.isOpen) continue;
    const b = getDoorAABB(d);
    if (midY >= b.minY && midY <= b.maxY && segBox(from.x, from.z, to.x, to.z, b)) return false;
  }
  return true;
}

function generateRoomId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function defaultAnim() {
  return { moving: false, sprinting: false, crouching: false, jumping: false, interacting: false, hurtTimer: 0, dead: false, flashlightOn: true };
}

export class StandaloneRoomManager {
  constructor(io) {
    this.io = io;
    this.rooms = new Map();
    this.socketToPlayer = new Map();
    this.tickInterval = setInterval(() => this.tickAllRooms(), 66);
  }

  getPublicRooms() {
    const out = [];
    for (const r of this.rooms.values()) {
      if (!r.isPrivate) {
        out.push({ roomId: r.roomId, name: r.name, isPrivate: r.isPrivate, hostId: r.hostId, playerCount: r.players.size, maxPlayers: r.maxPlayers, status: r.status });
      }
    }
    return out;
  }

  toPublicRoomState(room) {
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
        id: p.id, username: p.username, characterId: p.characterId, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, hp: p.hp, alive: p.alive, ready: p.ready, isHost: p.isHost, anim: p.anim,
      })),
    };
  }

  handleConnection(socket) {
    socket.emit('rooms:list', this.getPublicRooms());
    socket.on('rooms:fetch', () => socket.emit('rooms:list', this.getPublicRooms()));

    socket.on('room:create', (payload, ack) => {
      this.leaveCurrentRoom(socket);
      let roomId = generateRoomId();
      while (this.rooms.has(roomId)) roomId = generateRoomId();
      const playerId = crypto.randomUUID();
      const reconnectToken = crypto.randomBytes(16).toString('hex');
      const username = String(payload?.username || 'Survivor').trim().slice(0, 24) || 'Survivor';
      const player = {
        id: playerId, socketId: socket.id, reconnectToken, disconnectedAt: null,
        username, characterId: String(payload?.characterId || 'survivor_jacket'),
        ...PLAYER_SPAWN, yaw: 0, pitch: 0, hp: 100, alive: true, ready: true, isHost: true,
        anim: defaultAnim(), noiseLevel: 0, partsInBag: 0, keysOwned: [], cluesFound: 0,
      };
      const room = {
        roomId, name: String(payload?.roomName || `${username}'s Ward`).slice(0, 32),
        isPrivate: Boolean(payload?.isPrivate), hostId: playerId, status: 'waiting', maxPlayers: 4,
        players: new Map([[playerId, player]]), doors: createInitialDoors(), items: createInitialItems(),
        monster: { x: 0, y: 0, z: -10, yaw: 0, state: 'PATROL', waypointIndex: 0, stateTimer: 0, investigateTarget: null, targetPlayerId: null, attackCooldown: 0, attackWindup: 0, visibleInFog: true, fogVanishTimer: 0 },
        generatorPartsInstalled: 0, generatorPartsRequired: 5, exitUnlocked: false, matchElapsed: 0, lastTickMs: Date.now(),
      };
      this.rooms.set(roomId, room);
      this.socketToPlayer.set(socket.id, { roomId, playerId });
      socket.join(roomId);
      ack?.({ ok: true, playerId, reconnectToken, room: this.toPublicRoomState(room) });
      this.io.to(roomId).emit('room:state', this.toPublicRoomState(room));
      this.io.emit('rooms:list', this.getPublicRooms());
    });

    socket.on('room:join', (payload, ack) => {
      const code = String(payload?.roomId || '').trim().toUpperCase();
      const room = this.rooms.get(code);
      if (!room) return ack?.({ ok: false, error: 'Room not found.' });
      if (payload?.reconnectToken) {
        for (const p of room.players.values()) {
          if (p.reconnectToken === payload.reconnectToken) {
            this.leaveCurrentRoom(socket);
            p.socketId = socket.id;
            p.disconnectedAt = null;
            this.socketToPlayer.set(socket.id, { roomId: code, playerId: p.id });
            socket.join(code);
            ack?.({ ok: true, reconnected: true, playerId: p.id, reconnectToken: p.reconnectToken, room: this.toPublicRoomState(room), doors: room.doors, items: room.items });
            this.io.to(code).emit('room:state', this.toPublicRoomState(room));
            return;
          }
        }
      }
      if (room.status === 'playing') return ack?.({ ok: false, error: 'Match already in progress.' });
      if (room.players.size >= room.maxPlayers) return ack?.({ ok: false, error: 'Room full (4/4).' });
      this.leaveCurrentRoom(socket);
      const playerId = crypto.randomUUID();
      const reconnectToken = crypto.randomBytes(16).toString('hex');
      const player = {
        id: playerId, socketId: socket.id, reconnectToken, disconnectedAt: null,
        username: String(payload?.username || 'Survivor').trim().slice(0, 24) || 'Survivor',
        characterId: String(payload?.characterId || 'survivor_jacket'),
        x: PLAYER_SPAWN.x + (room.players.size - 1) * 1.4, y: 0, z: PLAYER_SPAWN.z,
        yaw: 0, pitch: 0, hp: 100, alive: true, ready: false, isHost: false,
        anim: defaultAnim(), noiseLevel: 0, partsInBag: 0, keysOwned: [], cluesFound: 0,
      };
      room.players.set(playerId, player);
      this.socketToPlayer.set(socket.id, { roomId: code, playerId });
      socket.join(code);
      ack?.({ ok: true, playerId, reconnectToken, room: this.toPublicRoomState(room) });
      this.io.to(code).emit('room:state', this.toPublicRoomState(room));
      this.io.emit('rooms:list', this.getPublicRooms());
    });

    socket.on('room:ready', (payload) => {
      const ctx = this.getCtx(socket);
      if (!ctx) return;
      ctx.player.ready = Boolean(payload?.ready);
      this.io.to(ctx.room.roomId).emit('room:state', this.toPublicRoomState(ctx.room));
    });

    socket.on('room:leave', () => this.leaveCurrentRoom(socket));

    socket.on('match:start', (ack) => {
      const ctx = this.getCtx(socket);
      if (!ctx || ctx.room.hostId !== ctx.player.id) return ack?.({ ok: false, error: 'Only host can start.' });
      const room = ctx.room;
      room.status = 'playing';
      room.doors = createInitialDoors();
      room.items = createInitialItems();
      room.generatorPartsInstalled = 0;
      room.exitUnlocked = false;
      room.matchElapsed = 0;
      room.lastTickMs = Date.now();
      let idx = 0;
      for (const p of room.players.values()) {
        p.x = PLAYER_SPAWN.x + (idx - (room.players.size - 1) * 0.5) * 1.4;
        p.y = 0; p.z = PLAYER_SPAWN.z; p.hp = 100; p.alive = true; p.partsInBag = 0; p.keysOwned = []; p.anim = defaultAnim();
        idx++;
      }
      this.io.to(room.roomId).emit('match:started', { room: this.toPublicRoomState(room), doors: room.doors, items: room.items, monster: room.monster });
      this.io.emit('rooms:list', this.getPublicRooms());
      ack?.({ ok: true });
    });

    socket.on('player:update', (payload) => {
      const ctx = this.getCtx(socket);
      if (!ctx || ctx.room.status !== 'playing' || !ctx.player.alive) return;
      const resolved = resolveEntityCollision({ x: Number(payload.x) || 0, y: ctx.player.y, z: Number(payload.z) || 0 }, 0.38, 1.75, ctx.room.doors);
      ctx.player.x = resolved.x;
      ctx.player.z = resolved.z;
      ctx.player.y = getFloorHeightAt(resolved.x, resolved.z, Number(payload.y) || 0);
      ctx.player.yaw = Number(payload.yaw) || 0;
      ctx.player.pitch = Number(payload.pitch) || 0;
      ctx.player.noiseLevel = Math.max(0, Math.min(1, Number(payload.noiseLevel) || 0));
      if (payload.anim) ctx.player.anim = { ...defaultAnim(), ...payload.anim, dead: !ctx.player.alive };
    });

    socket.on('world:interact', (payload) => {
      const ctx = this.getCtx(socket);
      if (!ctx || ctx.room.status !== 'playing' || !ctx.player.alive) return;
      const { room, player } = ctx;
      if (payload.kind === 'item') {
        const item = room.items.find((i) => i.id === payload.targetId && !i.collected);
        if (!item || Math.hypot(player.x - item.x, player.z - item.z) > 3.5) return;
        item.collected = true;
        if (item.type === 'generator_part' || item.type === 'fuse') player.partsInBag++;
        if (item.type === 'key' && item.keyTag) player.keysOwned.push(item.keyTag);
        if (item.type === 'medkit') player.hp = Math.min(100, player.hp + 45);
        this.io.to(room.roomId).emit('world:itemCollected', { itemId: item.id, playerId: player.id, itemType: item.type, itemName: item.name });
      } else if (payload.kind === 'door') {
        const door = room.doors.find((d) => d.id === payload.targetId);
        if (!door || Math.hypot(player.x - door.x, player.z - door.z) > 3.8) return;
        if (door.locked) {
          if ((door.requiresKey === 'generator_power' && room.exitUnlocked) || (door.requiresKey && player.keysOwned.includes(door.requiresKey))) {
            door.locked = false; door.isOpen = true;
          } else return;
        } else door.isOpen = !door.isOpen;
        this.io.to(room.roomId).emit('world:doorToggled', { doorId: door.id, isOpen: door.isOpen, locked: door.locked });
      } else if (payload.kind === 'generator') {
        if (Math.hypot(player.x - GENERATOR_POS.x, player.z - GENERATOR_POS.z) > 4.2) return;
        const used = Math.min(player.partsInBag, 5 - room.generatorPartsInstalled);
        player.partsInBag -= used;
        room.generatorPartsInstalled += used;
        if (room.generatorPartsInstalled >= 5) {
          room.exitUnlocked = true;
          const gate = room.doors.find((d) => d.id === 'door_exit_gate');
          if (gate) { gate.locked = false; gate.isOpen = true; }
        }
        this.io.to(room.roomId).emit('world:generatorUpdated', { partsInstalled: room.generatorPartsInstalled, exitUnlocked: room.exitUnlocked });
      }
    });

    socket.on('disconnect', () => {
      const m = this.socketToPlayer.get(socket.id);
      if (!m) return;
      this.socketToPlayer.delete(socket.id);
      const room = this.rooms.get(m.roomId);
      if (!room) return;
      const p = room.players.get(m.playerId);
      if (!p) return;
      if (room.status === 'playing') p.disconnectedAt = Date.now();
      else this.removePlayer(room, p.id);
    });
  }

  getCtx(socket) {
    const m = this.socketToPlayer.get(socket.id);
    if (!m) return null;
    const room = this.rooms.get(m.roomId);
    const player = room?.players.get(m.playerId);
    return room && player ? { room, player } : null;
  }

  leaveCurrentRoom(socket) {
    const m = this.socketToPlayer.get(socket.id);
    if (!m) return;
    this.socketToPlayer.delete(socket.id);
    socket.leave(m.roomId);
    const room = this.rooms.get(m.roomId);
    if (room) this.removePlayer(room, m.playerId);
  }

  removePlayer(room, playerId) {
    room.players.delete(playerId);
    if (room.players.size === 0) {
      this.rooms.delete(room.roomId);
    } else {
      if (room.hostId === playerId) {
        const next = room.players.values().next().value;
        if (next) { next.isHost = true; next.ready = true; room.hostId = next.id; }
      }
      this.io.to(room.roomId).emit('room:state', this.toPublicRoomState(room));
    }
    this.io.emit('rooms:list', this.getPublicRooms());
  }

  tickAllRooms() {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      const dt = Math.min(0.1, (now - room.lastTickMs) / 1000);
      room.lastTickMs = now;
      if (room.status !== 'playing') continue;
      room.matchElapsed += dt;
      const m = room.monster;
      m.attackCooldown = Math.max(0, m.attackCooldown - dt);
      const living = Array.from(room.players.values()).filter((p) => p.alive);
      if (living.length === 0) {
        room.status = 'waiting';
        this.io.to(room.roomId).emit('match:ended', { outcome: 'caught', elapsedSeconds: Math.round(room.matchElapsed), partsFound: room.generatorPartsInstalled });
        continue;
      }
      let target = null;
      let minD = Infinity;
      for (const p of living) {
        const d = Math.hypot(p.x - m.x, p.z - m.z);
        if (d < 18 && lineOfSightClear(m, p, room.doors) && d < minD) { minD = d; target = p; }
      }
      if (target) {
        const dx = target.x - m.x; const dz = target.z - m.z;
        const d = Math.hypot(dx, dz) || 1;
        m.yaw = Math.atan2(dx, dz);
        m.state = d < 1.9 ? 'ATTACK' : 'CHASE';
        if (d < 1.9 && m.attackCooldown <= 0) {
          target.hp = Math.max(0, target.hp - 40);
          if (target.hp <= 0) { target.alive = false; target.anim.dead = true; }
          m.attackCooldown = 1.85;
          this.io.to(room.roomId).emit('player:damaged', { playerId: target.id, hp: target.hp, alive: target.alive });
        } else {
          const res = resolveEntityCollision({ x: m.x + (dx / d) * 5.1 * dt, y: m.y, z: m.z + (dz / d) * 5.1 * dt }, 0.55, 2.2, room.doors);
          m.x = res.x; m.z = res.z; m.y = getFloorHeightAt(m.x, m.z, m.y);
        }
      } else {
        m.state = 'PATROL';
        const wp = MONSTER_WAYPOINTS[m.waypointIndex % MONSTER_WAYPOINTS.length];
        const dx = wp.x - m.x; const dz = wp.z - m.z; const d = Math.hypot(dx, dz);
        if (d < 1.1) m.waypointIndex = (m.waypointIndex + 1) % MONSTER_WAYPOINTS.length;
        else {
          m.yaw = Math.atan2(dx, dz);
          const res = resolveEntityCollision({ x: m.x + (dx / d) * 2.75 * dt, y: m.y, z: m.z + (dz / d) * 2.75 * dt }, 0.55, 2.2, room.doors);
          m.x = res.x; m.z = res.z; m.y = getFloorHeightAt(m.x, m.z, m.y);
        }
      }
      if (room.exitUnlocked && living.some((p) => p.z <= EXIT_GATE_POS.z - 0.8)) {
        room.status = 'waiting';
        this.io.to(room.roomId).emit('match:ended', { outcome: 'escaped', elapsedSeconds: Math.round(room.matchElapsed), partsFound: room.generatorPartsInstalled });
        continue;
      }
      this.io.to(room.roomId).emit('match:sync', {
        matchElapsed: room.matchElapsed,
        players: Array.from(room.players.values()).map((p) => ({ id: p.id, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, hp: p.hp, alive: p.alive, anim: p.anim })),
        monster: { x: m.x, y: m.y, z: m.z, yaw: m.yaw, state: m.state, visibleInFog: m.visibleInFog, targetPlayerId: target?.id || null, attackCooldown: m.attackCooldown },
      });
    }
  }
}
