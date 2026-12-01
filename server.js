// server.ts
import express from "express";
import http from "node:http";
import path from "node:path";
import { Server as SocketIOServer } from "socket.io";

// server/rooms.ts
import crypto from "node:crypto";

// src/game/mapData.ts
var MAP_BOUNDS = {
  minX: -48,
  maxX: 48,
  minZ: -54,
  maxZ: 42
};
var PLAYER_SPAWN = { x: 0, y: 0, z: 12 };
var GENERATOR_POS = { x: 0, y: -3.2, z: -26 };
var EXIT_GATE_POS = { x: 0, y: 0, z: -46 };
var MONSTER_WAYPOINTS = [
  { x: 0, y: 0, z: -4 },
  { x: -12, y: 0, z: 4 },
  { x: -16, y: 0, z: -10 },
  { x: 14, y: 0, z: 4 },
  { x: 16, y: 0, z: -10 },
  { x: 0, y: -3.2, z: -22 },
  { x: -10, y: 0, z: -30 },
  { x: 10, y: 0, z: -30 },
  { x: 0, y: 0, z: -38 }
];
var RAMPS = [
  {
    id: "basement_stairs",
    minX: -2.2,
    maxX: 2.2,
    minZ: -20,
    maxZ: -12,
    startZ: -12,
    endZ: -20,
    startY: 0,
    endY: -3.2
  }
];
function wall(id, minX, maxX, minZ, maxZ, minY = 0, maxY = 4.2, blocksSight = true) {
  return { id, minX, maxX, minY, maxY, minZ, maxZ, blocksSight };
}
var MAP_WALLS = [
  // Front South facade (z = 20) with boarded entrance
  wall("south_facade_left", -24, -2.5, 19.6, 20.4),
  wall("south_facade_right", 2.5, 24, 19.6, 20.4),
  wall("south_entrance_barricade", -2.5, 2.5, 19.6, 20.4, 0, 2.5, false),
  // West & East outer hospital walls
  wall("west_outer_wall", -24.4, -23.6, -22, 20),
  wall("east_outer_wall", 23.6, 24.4, -22, 20),
  // North wall (z = -22) splitting into left/right backyard exits (wide side corridors at x = -14..-10 and x = 10..14)
  wall("north_wall_w1", -24, -14, -22.4, -21.6),
  wall("north_wall_center", -10, 10, -22.4, -21.6),
  wall("north_wall_e1", 14, 24, -22.4, -21.6),
  // Lobby to Corridor divider (z = 4), wide central doorway x in [-2.2, 2.2]
  wall("lobby_north_left", -24, -2.2, 3.6, 4.4),
  wall("lobby_north_right", 2.2, 24, 3.6, 4.4),
  // Central Corridor West Wall (x = -5), with doorway to Operating Room (z in [-1.5, 1.5]) and Morgue (z in [-16, -13])
  wall("corr_west_1", -5.4, -4.6, 1.5, 4),
  wall("corr_west_2", -5.4, -4.6, -13, -1.5),
  wall("corr_west_3", -5.4, -4.6, -22, -16),
  // Central Corridor East Wall (x = 5), with doorway to Patient Ward (z in [-1.5, 1.5]) and Storage (z in [-16, -13])
  wall("corr_east_1", 4.6, 5.4, 1.5, 4),
  wall("corr_east_2", 4.6, 5.4, -13, -1.5),
  wall("corr_east_3", 4.6, 5.4, -22, -16),
  // Divider between Operating Room & Morgue (z = -6, x in [-24, -5]), doorway x in [-16, -13]
  wall("op_morgue_div_1", -24, -16, -6.4, -5.6),
  wall("op_morgue_div_2", -13, -5, -6.4, -5.6),
  // Divider between Patient Ward & Storage (z = -6, x in [5, 24]), doorway x in [13, 16]
  wall("ward_store_div_1", 5, 13, -6.4, -5.6),
  wall("ward_store_div_2", 16, 24, -6.4, -5.6),
  // Lobby reception desk obstacle
  wall("lobby_desk", -3.2, 3.2, 13.5, 15, 0, 1.2, false),
  // Basement walls (y from -3.4 to 0) enclosing Generator Room (x in [-8, 8], z in [-32, -20])
  wall("base_west", -8.4, -7.6, -32, -12, -3.4, 0),
  wall("base_east", 7.6, 8.4, -32, -12, -3.4, 0),
  wall("base_north", -8.4, 8.4, -32.4, -31.6, -3.4, 0),
  wall("base_stair_left", -3, -2.2, -20, -12, -3.4, 0),
  wall("base_stair_right", 2.2, 3, -20, -12, -3.4, 0),
  // Generator core solid box
  wall("generator_box", -1.8, 1.8, -28, -25, -3.2, -1, false),
  // Outdoor Forest Perimeter Fences & Gate (z = -46)
  wall("forest_fence_west", -48, -3, -46.4, -45.6, 0, 3.2, false),
  wall("forest_fence_east", 3, 48, -46.4, -45.6, 0, 3.2, false),
  wall("forest_side_west", -48.4, -47.6, -54, 24, 0, 3.2, false),
  wall("forest_side_east", 47.6, 48.4, -54, 24, 0, 3.2, false)
];
function createInitialDoors() {
  return [
    {
      id: "door_lobby_main",
      x: 0,
      y: 0,
      z: 4,
      axis: "x",
      width: 4.2,
      height: 3.1,
      locked: false,
      isOpen: false,
      zone: "lobby"
    },
    {
      id: "door_operating",
      x: -5,
      y: 0,
      z: 0,
      axis: "z",
      width: 2.8,
      height: 3,
      locked: false,
      isOpen: false,
      zone: "operating_room"
    },
    {
      id: "door_patient_ward",
      x: 5,
      y: 0,
      z: 0,
      axis: "z",
      width: 2.8,
      height: 3,
      locked: false,
      isOpen: false,
      zone: "patient_ward"
    },
    {
      id: "door_morgue",
      x: -5,
      y: 0,
      z: -14.5,
      axis: "z",
      width: 2.8,
      height: 3,
      locked: true,
      requiresKey: "morgue_key",
      isOpen: false,
      zone: "morgue"
    },
    {
      id: "door_storage",
      x: 5,
      y: 0,
      z: -14.5,
      axis: "z",
      width: 2.8,
      height: 3,
      locked: false,
      isOpen: false,
      zone: "storage"
    },
    {
      id: "door_backyard_west",
      x: -12,
      y: 0,
      z: -22,
      axis: "x",
      width: 3.8,
      height: 3,
      locked: false,
      isOpen: false,
      zone: "backyard"
    },
    {
      id: "door_backyard_east",
      x: 12,
      y: 0,
      z: -22,
      axis: "x",
      width: 3.8,
      height: 3,
      locked: false,
      isOpen: false,
      zone: "backyard"
    },
    {
      id: "door_exit_gate",
      x: 0,
      y: 0,
      z: -46,
      axis: "x",
      width: 5.8,
      height: 3.2,
      locked: true,
      requiresKey: "generator_power",
      isOpen: false,
      zone: "forest"
    }
  ];
}
function createInitialItems() {
  return [
    // 5 Generator Components across the hospital wings & courtyard
    {
      id: "part_fuse",
      type: "fuse",
      name: "High-Voltage Fuse",
      description: "Generator Component 1/5 \u2014 Heavy industrial fuse cartridge.",
      x: -15,
      y: 0.7,
      z: 3,
      collected: false,
      zone: "operating_room"
    },
    {
      id: "part_coil",
      type: "generator_part",
      name: "Copper Alternator Coil",
      description: "Generator Component 2/5 \u2014 Wound copper stator coil.",
      x: 16,
      y: 0.7,
      z: 2,
      collected: false,
      zone: "patient_ward"
    },
    {
      id: "part_fuel",
      type: "generator_part",
      name: "Diesel Fuel Canister",
      description: "Generator Component 3/5 \u2014 Pressurized reserve diesel.",
      x: 17,
      y: 0.7,
      z: -15,
      collected: false,
      zone: "storage"
    },
    {
      id: "part_spark",
      type: "generator_part",
      name: "Ignition Relay Module",
      description: "Generator Component 4/5 \u2014 Heavy-duty starter relay.",
      x: -16,
      y: 0.7,
      z: -16,
      collected: false,
      zone: "morgue"
    },
    {
      id: "part_breaker",
      type: "generator_part",
      name: "Master Breaker Lever",
      description: "Generator Component 5/5 \u2014 Main courtyard gate breaker.",
      x: -14,
      y: 0.7,
      z: -33,
      collected: false,
      zone: "backyard"
    },
    // Keys, Medkits, Batteries, Radio, Clues
    {
      id: "key_morgue",
      type: "key",
      name: "Morgue Brass Key",
      description: "Unlocks the sub-level Morgue wing.",
      x: 18,
      y: 0.7,
      z: 7,
      collected: false,
      zone: "patient_ward",
      keyTag: "morgue_key"
    },
    {
      id: "medkit_1",
      type: "medkit",
      name: "Trauma First-Aid Kit",
      description: "Restores +45 HP immediately.",
      x: -10,
      y: 0.7,
      z: 7,
      collected: false,
      zone: "operating_room"
    },
    {
      id: "medkit_2",
      type: "medkit",
      name: "Field Bandage Pack",
      description: "Restores +45 HP immediately.",
      x: 11,
      y: 0.7,
      z: -29,
      collected: false,
      zone: "backyard"
    },
    {
      id: "battery_1",
      type: "battery",
      name: "Lithium Cell Pack",
      description: "Recharges flashlight battery by +55%.",
      x: 5.5,
      y: 0.7,
      z: 14,
      collected: false,
      zone: "lobby"
    },
    {
      id: "battery_2",
      type: "battery",
      name: "Reserve Cell Pack",
      description: "Recharges flashlight battery by +55%.",
      x: 12,
      y: 0.7,
      z: -11,
      collected: false,
      zone: "storage"
    },
    {
      id: "radio_1",
      type: "radio",
      name: "Emergency Scanner Radio",
      description: "Detects The Watcher proximity & emits distraction static.",
      x: -5.5,
      y: 0.7,
      z: 15,
      collected: false,
      zone: "lobby"
    },
    {
      id: "clue_1",
      type: "clue",
      name: "Dr. Mercer Log #14",
      description: '"Power failed at 02:14. Five generator parts scattered across OR, Ward, Storage, Morgue, and Courtyard. Do NOT run when It is near."',
      x: 0,
      y: 1.25,
      z: 13.8,
      collected: false,
      zone: "lobby"
    },
    {
      id: "clue_2",
      type: "clue",
      name: "Security Memo",
      description: '"Morgue key was left in Patient Ward B. Basement stairs lie down the central north corridor."',
      x: -1,
      y: 0.7,
      z: -5,
      collected: false,
      zone: "corridor"
    }
  ];
}

// src/game/collision.ts
function distance2D(ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  return Math.hypot(dx, dz);
}
function getDoorAABB(door) {
  const halfW = door.width * 0.5;
  const halfT = 0.28;
  if (door.axis === "x") {
    return {
      id: door.id,
      minX: door.x - halfW,
      maxX: door.x + halfW,
      minY: door.y,
      maxY: door.y + door.height,
      minZ: door.z - halfT,
      maxZ: door.z + halfT,
      blocksSight: true
    };
  }
  return {
    id: door.id,
    minX: door.x - halfT,
    maxX: door.x + halfT,
    minY: door.y,
    maxY: door.y + door.height,
    minZ: door.z - halfW,
    maxZ: door.z + halfW,
    blocksSight: true
  };
}
function getFloorHeightAt(x, z, currentY = 0) {
  for (const ramp of RAMPS) {
    if (x >= ramp.minX && x <= ramp.maxX && z >= ramp.minZ && z <= ramp.maxZ) {
      const t = (z - ramp.startZ) / (ramp.endZ - ramp.startZ);
      const clampedT = Math.max(0, Math.min(1, t));
      return ramp.startY + (ramp.endY - ramp.startY) * clampedT;
    }
  }
  if (x >= -8 && x <= 8 && z >= -32 && z <= -20 && currentY < -0.8) {
    return -3.2;
  }
  return 0;
}
function resolveCircleAABB(pos, radius, actorHeight, box) {
  const actorMinY = pos.y + 0.15;
  const actorMaxY = pos.y + actorHeight;
  if (actorMaxY <= box.minY || actorMinY >= box.maxY) {
    return;
  }
  const closestX = Math.max(box.minX, Math.min(pos.x, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
  const dx = pos.x - closestX;
  const dz = pos.z - closestZ;
  const distSq = dx * dx + dz * dz;
  if (distSq >= radius * radius) {
    return;
  }
  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    pos.x += dx / dist * push;
    pos.z += dz / dist * push;
  } else {
    const leftPen = Math.abs(pos.x - box.minX);
    const rightPen = Math.abs(box.maxX - pos.x);
    const topPen = Math.abs(pos.z - box.minZ);
    const bottomPen = Math.abs(box.maxZ - pos.z);
    const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
    if (minPen === leftPen) pos.x = box.minX - radius;
    else if (minPen === rightPen) pos.x = box.maxX + radius;
    else if (minPen === topPen) pos.z = box.minZ - radius;
    else pos.z = box.maxZ + radius;
  }
}
function resolveEntityCollision(pos, radius, actorHeight, doors) {
  const next = { x: pos.x, y: pos.y, z: pos.z };
  for (let pass = 0; pass < 2; pass++) {
    for (const box of MAP_WALLS) {
      resolveCircleAABB(next, radius, actorHeight, box);
    }
    for (const door of doors) {
      if (!door.isOpen) {
        resolveCircleAABB(next, radius, actorHeight, getDoorAABB(door));
      }
    }
  }
  next.x = Math.max(MAP_BOUNDS.minX + radius, Math.min(MAP_BOUNDS.maxX - radius, next.x));
  next.z = Math.max(MAP_BOUNDS.minZ + radius, Math.min(MAP_BOUNDS.maxZ - radius, next.z));
  return next;
}
function segmentIntersectsAABB2D(ax, az, bx, bz, box) {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dz = bz - az;
  const checks = [
    [-dx, ax - box.minX],
    [dx, box.maxX - ax],
    [-dz, az - box.minZ],
    [dz, box.maxZ - az]
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}
function lineOfSightClear(from, to, doors) {
  if (Math.abs(from.y - to.y) > 2.2) {
    return false;
  }
  const midY = (from.y + to.y) * 0.5 + 1;
  for (const wall2 of MAP_WALLS) {
    if (wall2.blocksSight === false) continue;
    if (midY < wall2.minY || midY > wall2.maxY) continue;
    if (segmentIntersectsAABB2D(from.x, from.z, to.x, to.z, wall2)) {
      return false;
    }
  }
  for (const door of doors) {
    if (door.isOpen) continue;
    const box = getDoorAABB(door);
    if (midY < box.minY || midY > box.maxY) continue;
    if (segmentIntersectsAABB2D(from.x, from.z, to.x, to.z, box)) {
      return false;
    }
  }
  return true;
}

// src/game/monsterAI.ts
function createInitialMonster() {
  return {
    x: 0,
    y: 0,
    z: -10,
    yaw: 0,
    state: "PATROL",
    waypointIndex: 0,
    stateTimer: 0,
    investigateTarget: null,
    targetPlayerId: null,
    attackCooldown: 0,
    attackWindup: 0,
    visibleInFog: true,
    fogVanishTimer: 0
  };
}
function moveTowards(monster, targetX, targetZ, speed, dt, doors) {
  const dx = targetX - monster.x;
  const dz = targetZ - monster.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05) return;
  const step = Math.min(dist, speed * dt);
  const nx = dx / dist;
  const nz = dz / dist;
  monster.yaw = Math.atan2(nx, nz);
  const proposed = {
    x: monster.x + nx * step,
    y: monster.y,
    z: monster.z + nz * step
  };
  const resolved = resolveEntityCollision(proposed, 0.55, 2.2, doors);
  monster.x = resolved.x;
  monster.z = resolved.z;
  monster.y = getFloorHeightAt(monster.x, monster.z, monster.y);
}
function stepMonsterAI(monster, players, doors, dt) {
  const prevState = monster.state;
  const result = {
    attackedPlayerId: null,
    damageDealt: 0,
    openedDoorId: null,
    stateChangedTo: null
  };
  monster.stateTimer = Math.max(0, monster.stateTimer - dt);
  monster.attackCooldown = Math.max(0, monster.attackCooldown - dt);
  if (monster.fogVanishTimer > 0) {
    monster.fogVanishTimer = Math.max(0, monster.fogVanishTimer - dt);
    if (monster.fogVanishTimer === 0) {
      monster.visibleInFog = true;
    }
  }
  const livingPlayers = players.filter((p) => p.alive);
  if (livingPlayers.length === 0) {
    monster.state = "IDLE";
    monster.targetPlayerId = null;
    return result;
  }
  let seenTarget = null;
  let minSightDist = Infinity;
  let heardTarget = null;
  let maxNoiseScore = 0;
  for (const p of livingPlayers) {
    const d = distance2D(monster.x, monster.z, p.x, p.z);
    const sightRange = p.flashlightOn ? 20 : p.crouching ? 10 : 15;
    if (d <= sightRange && lineOfSightClear(
      { x: monster.x, y: monster.y, z: monster.z },
      { x: p.x, y: p.y, z: p.z },
      doors
    )) {
      if (d < minSightDist) {
        minSightDist = d;
        seenTarget = p;
      }
    }
    const hearingRadius = p.sprinting ? 18 : p.noiseLevel > 0.5 ? 22 : p.crouching ? 4 : 9;
    if (d <= hearingRadius && (p.sprinting || p.noiseLevel > 0.35)) {
      const score = hearingRadius - d + p.noiseLevel * 10;
      if (score > maxNoiseScore) {
        maxNoiseScore = score;
        heardTarget = p;
      }
    }
  }
  for (const door of doors) {
    if (!door.isOpen && !door.locked && door.id !== "door_exit_gate") {
      const dDoor = distance2D(monster.x, monster.z, door.x, door.z);
      if (dDoor < 2.1 && Math.abs(monster.y - door.y) < 1.5) {
        door.isOpen = true;
        result.openedDoorId = door.id;
      }
    }
  }
  if (seenTarget) {
    monster.targetPlayerId = seenTarget.id;
    monster.investigateTarget = { x: seenTarget.x, y: seenTarget.y, z: seenTarget.z };
    if (minSightDist <= 1.95 && monster.attackCooldown <= 0) {
      monster.state = "ATTACK";
      if (monster.attackWindup <= 0) {
        monster.attackWindup = 0.38;
      }
    } else if (monster.state !== "ATTACK") {
      monster.state = "CHASE";
    }
  } else if (monster.state === "CHASE" || monster.state === "ATTACK") {
    monster.state = "SEARCH";
    monster.stateTimer = 5.5;
    monster.attackWindup = 0;
  } else if (heardTarget) {
    monster.state = "INVESTIGATE";
    monster.investigateTarget = { x: heardTarget.x, y: heardTarget.y, z: heardTarget.z };
    monster.stateTimer = 5;
  }
  switch (monster.state) {
    case "IDLE": {
      if (monster.stateTimer <= 0) {
        monster.state = "PATROL";
      }
      break;
    }
    case "PATROL": {
      const wp = MONSTER_WAYPOINTS[monster.waypointIndex % MONSTER_WAYPOINTS.length];
      const dist = distance2D(monster.x, monster.z, wp.x, wp.z);
      if (dist < 1.1) {
        monster.waypointIndex = (monster.waypointIndex + 1) % MONSTER_WAYPOINTS.length;
        if (monster.waypointIndex % 4 === 0 && monster.fogVanishTimer <= 0) {
          monster.visibleInFog = false;
          monster.fogVanishTimer = 2.2;
        }
        monster.state = "IDLE";
        monster.stateTimer = 1.2;
      } else {
        moveTowards(monster, wp.x, wp.z, 2.75, dt, doors);
      }
      break;
    }
    case "INVESTIGATE": {
      if (!monster.investigateTarget || monster.stateTimer <= 0) {
        monster.state = "SEARCH";
        monster.stateTimer = 3.5;
        break;
      }
      const d = distance2D(monster.x, monster.z, monster.investigateTarget.x, monster.investigateTarget.z);
      if (d < 1.2) {
        monster.state = "SEARCH";
        monster.stateTimer = 3.5;
      } else {
        moveTowards(monster, monster.investigateTarget.x, monster.investigateTarget.z, 3.6, dt, doors);
      }
      break;
    }
    case "CHASE": {
      const target = livingPlayers.find((p) => p.id === monster.targetPlayerId) || seenTarget;
      if (!target) {
        monster.state = "SEARCH";
        monster.stateTimer = 5;
        break;
      }
      monster.visibleInFog = true;
      moveTowards(monster, target.x, target.z, 5.25, dt, doors);
      break;
    }
    case "ATTACK": {
      const target = livingPlayers.find((p) => p.id === monster.targetPlayerId);
      if (!target) {
        monster.state = "SEARCH";
        monster.stateTimer = 4;
        monster.attackWindup = 0;
        break;
      }
      const d = distance2D(monster.x, monster.z, target.x, target.z);
      if (d > 2.6) {
        monster.attackWindup = 0;
        monster.state = "CHASE";
        break;
      }
      monster.yaw = Math.atan2(target.x - monster.x, target.z - monster.z);
      monster.attackWindup -= dt;
      if (monster.attackWindup <= 0) {
        result.attackedPlayerId = target.id;
        result.damageDealt = 40;
        monster.attackCooldown = 1.85;
        monster.attackWindup = 0;
        monster.state = "CHASE";
      }
      break;
    }
    case "SEARCH": {
      monster.yaw += Math.sin(monster.stateTimer * 3) * dt * 2.2;
      if (monster.investigateTarget) {
        const d = distance2D(monster.x, monster.z, monster.investigateTarget.x, monster.investigateTarget.z);
        if (d > 1.3) {
          moveTowards(monster, monster.investigateTarget.x, monster.investigateTarget.z, 3.1, dt, doors);
        }
      }
      if (monster.stateTimer <= 0) {
        monster.investigateTarget = null;
        monster.targetPlayerId = null;
        monster.state = "PATROL";
      }
      break;
    }
  }
  if (monster.state !== prevState) {
    result.stateChangedTo = monster.state;
  }
  return result;
}

// src/game/rules.ts
var GENERATOR_PARTS_REQUIRED = 5;
function canRepairGenerator(partsInBag, partsInstalled) {
  return partsInBag > 0 && partsInstalled < GENERATOR_PARTS_REQUIRED;
}
function applyGeneratorRepair(partsInBag, partsInstalled) {
  if (!canRepairGenerator(partsInBag, partsInstalled)) {
    return {
      partsInBag,
      partsInstalled,
      powered: partsInstalled >= GENERATOR_PARTS_REQUIRED
    };
  }
  const needed = GENERATOR_PARTS_REQUIRED - partsInstalled;
  const used = Math.min(partsInBag, needed);
  const nextInstalled = partsInstalled + used;
  return {
    partsInBag: partsInBag - used,
    partsInstalled: nextInstalled,
    powered: nextInstalled >= GENERATOR_PARTS_REQUIRED
  };
}

// server/rooms.ts
function generateRoomId() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}
function defaultAnim() {
  return {
    moving: false,
    sprinting: false,
    crouching: false,
    jumping: false,
    interacting: false,
    hurtTimer: 0,
    dead: false,
    flashlightOn: true
  };
}
var RoomManager = class {
  constructor(io) {
    this.rooms = /* @__PURE__ */ new Map();
    this.socketToPlayer = /* @__PURE__ */ new Map();
    this.tickInterval = null;
    this.io = io;
    this.tickInterval = setInterval(() => this.tickAllRooms(), 66);
  }
  dispose() {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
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
        anim: p.anim
      }))
    };
  }
  getPublicRooms() {
    const list = [];
    for (const room of this.rooms.values()) {
      if (room.isPrivate) continue;
      list.push({
        roomId: room.roomId,
        name: room.name,
        isPrivate: room.isPrivate,
        hostId: room.hostId,
        playerCount: room.players.size,
        maxPlayers: room.maxPlayers,
        status: room.status
      });
    }
    return list;
  }
  broadcastRoomList() {
    this.io.emit("rooms:list", this.getPublicRooms());
  }
  broadcastRoomState(room) {
    this.io.to(room.roomId).emit("room:state", this.toPublicRoomState(room));
  }
  handleConnection(socket) {
    socket.emit("rooms:list", this.getPublicRooms());
    socket.on("rooms:fetch", () => {
      socket.emit("rooms:list", this.getPublicRooms());
    });
    socket.on("room:create", (payload, ack) => {
      this.leaveCurrentRoom(socket);
      let roomId = generateRoomId();
      while (this.rooms.has(roomId)) {
        roomId = generateRoomId();
      }
      const playerId = crypto.randomUUID();
      const reconnectToken = crypto.randomBytes(16).toString("hex");
      const username = String(payload?.username || "Survivor").trim().slice(0, 24) || "Survivor";
      const characterId = String(payload?.characterId || "survivor_jacket").slice(0, 32);
      const roomName = String(payload?.roomName || `${username}'s Ward`).trim().slice(0, 32) || "Hospital Ward";
      const player = {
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
        cluesFound: 0
      };
      const room = {
        roomId,
        name: roomName,
        isPrivate: Boolean(payload?.isPrivate),
        hostId: playerId,
        status: "waiting",
        maxPlayers: 4,
        players: /* @__PURE__ */ new Map([[playerId, player]]),
        doors: createInitialDoors(),
        items: createInitialItems(),
        monster: createInitialMonster(),
        generatorPartsInstalled: 0,
        generatorPartsRequired: 5,
        exitUnlocked: false,
        matchElapsed: 0,
        lastTickMs: Date.now()
      };
      this.rooms.set(roomId, room);
      this.socketToPlayer.set(socket.id, { roomId, playerId });
      socket.join(roomId);
      const state = this.toPublicRoomState(room);
      ack?.({ ok: true, playerId, reconnectToken, room: state });
      this.broadcastRoomState(room);
      this.broadcastRoomList();
    });
    socket.on("room:join", (payload, ack) => {
      const code = String(payload?.roomId || "").trim().toUpperCase();
      const room = this.rooms.get(code);
      if (!room) {
        ack?.({ ok: false, error: "Room not found." });
        return;
      }
      if (payload?.reconnectToken) {
        for (const p of room.players.values()) {
          if (p.reconnectToken === payload.reconnectToken) {
            this.leaveCurrentRoom(socket);
            p.socketId = socket.id;
            p.disconnectedAt = null;
            this.socketToPlayer.set(socket.id, { roomId: code, playerId: p.id });
            socket.join(code);
            const state2 = this.toPublicRoomState(room);
            ack?.({
              ok: true,
              reconnected: true,
              playerId: p.id,
              reconnectToken: p.reconnectToken,
              room: state2,
              doors: room.doors,
              items: room.items
            });
            this.broadcastRoomState(room);
            return;
          }
        }
      }
      if (room.status === "playing") {
        ack?.({ ok: false, error: "Match already in progress." });
        return;
      }
      if (room.players.size >= room.maxPlayers) {
        ack?.({ ok: false, error: "Room is full (4/4 players)." });
        return;
      }
      this.leaveCurrentRoom(socket);
      const playerId = crypto.randomUUID();
      const reconnectToken = crypto.randomBytes(16).toString("hex");
      const username = String(payload?.username || "Survivor").trim().slice(0, 24) || "Survivor";
      const characterId = String(payload?.characterId || "survivor_jacket").slice(0, 32);
      const spawnOffset = (room.players.size - 1) * 1.4;
      const player = {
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
        cluesFound: 0
      };
      room.players.set(playerId, player);
      this.socketToPlayer.set(socket.id, { roomId: code, playerId });
      socket.join(code);
      const state = this.toPublicRoomState(room);
      ack?.({ ok: true, playerId, reconnectToken, room: state });
      this.broadcastRoomState(room);
      this.broadcastRoomList();
    });
    socket.on("room:ready", (payload) => {
      const ctx = this.getContext(socket);
      if (!ctx) return;
      ctx.player.ready = Boolean(payload?.ready);
      this.broadcastRoomState(ctx.room);
    });
    socket.on("room:leave", () => {
      this.leaveCurrentRoom(socket);
    });
    socket.on("match:start", (ack) => {
      const ctx = this.getContext(socket);
      if (!ctx) {
        ack?.({ ok: false, error: "Not in a room." });
        return;
      }
      if (ctx.room.hostId !== ctx.player.id) {
        ack?.({ ok: false, error: "Only host can start the match." });
        return;
      }
      const allReady = Array.from(ctx.room.players.values()).every((p) => p.ready || p.isHost);
      if (!allReady) {
        ack?.({ ok: false, error: "All players must be Ready." });
        return;
      }
      ctx.room.status = "playing";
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
      this.io.to(ctx.room.roomId).emit("match:started", {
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
          attackCooldown: ctx.room.monster.attackCooldown
        }
      });
      this.broadcastRoomList();
      ack?.({ ok: true });
    });
    socket.on("player:update", (payload) => {
      const ctx = this.getContext(socket);
      if (!ctx || ctx.room.status !== "playing" || !ctx.player.alive) return;
      const maxStep = 2.5;
      const dx = Number(payload.x) - ctx.player.x;
      const dz = Number(payload.z) - ctx.player.z;
      const dist = Math.hypot(dx, dz);
      let targetX = Number(payload.x);
      let targetZ = Number(payload.z);
      if (!Number.isFinite(targetX) || !Number.isFinite(targetZ)) return;
      if (dist > maxStep) {
        targetX = ctx.player.x + dx / dist * maxStep;
        targetZ = ctx.player.z + dz / dist * maxStep;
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
          flashlightOn: Boolean(payload.anim.flashlightOn)
        };
      }
    });
    socket.on("world:interact", (payload) => {
      const ctx = this.getContext(socket);
      if (!ctx || ctx.room.status !== "playing" || !ctx.player.alive) return;
      const { room, player } = ctx;
      if (payload.kind === "item" && payload.targetId) {
        const item = room.items.find((i) => i.id === payload.targetId && !i.collected);
        if (!item) return;
        if (distance2D(player.x, player.z, item.x, item.z) > 3.5) return;
        item.collected = true;
        if (item.type === "generator_part" || item.type === "fuse") {
          player.partsInBag += 1;
        } else if (item.type === "key" && item.keyTag) {
          player.keysOwned.push(item.keyTag);
        } else if (item.type === "medkit") {
          player.hp = Math.min(100, player.hp + 45);
        } else if (item.type === "clue") {
          player.cluesFound += 1;
        }
        this.io.to(room.roomId).emit("world:itemCollected", {
          itemId: item.id,
          playerId: player.id,
          itemType: item.type,
          itemName: item.name
        });
      } else if (payload.kind === "door" && payload.targetId) {
        const door = room.doors.find((d) => d.id === payload.targetId);
        if (!door) return;
        if (distance2D(player.x, player.z, door.x, door.z) > 3.8) return;
        if (door.locked) {
          if (door.requiresKey === "generator_power" && room.exitUnlocked) {
            door.locked = false;
            door.isOpen = true;
          } else if (door.requiresKey && player.keysOwned.includes(door.requiresKey)) {
            door.locked = false;
            door.isOpen = true;
          } else {
            socket.emit("world:notice", { message: "Door is locked." });
            return;
          }
        } else {
          door.isOpen = !door.isOpen;
        }
        this.io.to(room.roomId).emit("world:doorToggled", {
          doorId: door.id,
          isOpen: door.isOpen,
          locked: door.locked
        });
      } else if (payload.kind === "generator") {
        if (distance2D(player.x, player.z, GENERATOR_POS.x, GENERATOR_POS.z) > 4.2) return;
        const repair = applyGeneratorRepair(player.partsInBag, room.generatorPartsInstalled);
        player.partsInBag = repair.partsInBag;
        room.generatorPartsInstalled = repair.partsInstalled;
        if (repair.powered) {
          room.exitUnlocked = true;
          const exitDoor = room.doors.find((d) => d.id === "door_exit_gate");
          if (exitDoor) {
            exitDoor.locked = false;
            exitDoor.isOpen = true;
          }
        }
        this.io.to(room.roomId).emit("world:generatorUpdated", {
          partsInstalled: room.generatorPartsInstalled,
          exitUnlocked: room.exitUnlocked
        });
      } else if (payload.kind === "exit") {
        if (room.exitUnlocked && distance2D(player.x, player.z, EXIT_GATE_POS.x, EXIT_GATE_POS.z) < 4.5) {
          room.status = "waiting";
          this.io.to(room.roomId).emit("match:ended", {
            outcome: "escaped",
            elapsedSeconds: Math.round(room.matchElapsed),
            partsFound: room.generatorPartsInstalled
          });
          this.broadcastRoomState(room);
        }
      }
    });
    socket.on("disconnect", () => {
      const mapping = this.socketToPlayer.get(socket.id);
      if (!mapping) return;
      const room = this.rooms.get(mapping.roomId);
      this.socketToPlayer.delete(socket.id);
      if (!room) return;
      const player = room.players.get(mapping.playerId);
      if (!player) return;
      if (room.status === "playing") {
        player.disconnectedAt = Date.now();
      } else {
        this.removePlayerFromRoom(room, player.id);
      }
    });
  }
  getContext(socket) {
    const mapping = this.socketToPlayer.get(socket.id);
    if (!mapping) return null;
    const room = this.rooms.get(mapping.roomId);
    if (!room) return null;
    const player = room.players.get(mapping.playerId);
    if (!player) return null;
    return { room, player };
  }
  leaveCurrentRoom(socket) {
    const mapping = this.socketToPlayer.get(socket.id);
    if (!mapping) return;
    this.socketToPlayer.delete(socket.id);
    socket.leave(mapping.roomId);
    const room = this.rooms.get(mapping.roomId);
    if (!room) return;
    this.removePlayerFromRoom(room, mapping.playerId);
  }
  removePlayerFromRoom(room, playerId) {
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
  tickAllRooms() {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      const dt = Math.min(0.1, (now - room.lastTickMs) / 1e3);
      room.lastTickMs = now;
      for (const p of room.players.values()) {
        if (p.disconnectedAt && now - p.disconnectedAt > 35e3) {
          this.removePlayerFromRoom(room, p.id);
        }
      }
      if (!this.rooms.has(room.roomId)) continue;
      if (room.status !== "playing") continue;
      room.matchElapsed += dt;
      const perceptionTargets = [];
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
          noiseLevel: p.noiseLevel
        });
      }
      const aiRes = stepMonsterAI(room.monster, perceptionTargets, room.doors, dt);
      if (aiRes.openedDoorId) {
        const door = room.doors.find((d) => d.id === aiRes.openedDoorId);
        if (door) {
          this.io.to(room.roomId).emit("world:doorToggled", {
            doorId: door.id,
            isOpen: door.isOpen,
            locked: door.locked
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
          this.io.to(room.roomId).emit("player:damaged", {
            playerId: victim.id,
            hp: victim.hp,
            alive: victim.alive
          });
        }
      }
      const playersArr = Array.from(room.players.values());
      const anyAlive = playersArr.some((p) => p.alive);
      if (!anyAlive && playersArr.length > 0) {
        room.status = "waiting";
        this.io.to(room.roomId).emit("match:ended", {
          outcome: "caught",
          elapsedSeconds: Math.round(room.matchElapsed),
          partsFound: room.generatorPartsInstalled
        });
        this.broadcastRoomState(room);
        continue;
      }
      if (room.exitUnlocked) {
        const escapedPlayer = playersArr.find(
          (p) => p.alive && p.z <= EXIT_GATE_POS.z - 0.8
        );
        if (escapedPlayer) {
          room.status = "waiting";
          this.io.to(room.roomId).emit("match:ended", {
            outcome: "escaped",
            elapsedSeconds: Math.round(room.matchElapsed),
            partsFound: room.generatorPartsInstalled
          });
          this.broadcastRoomState(room);
          continue;
        }
      }
      this.io.to(room.roomId).emit("match:sync", {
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
          anim: p.anim
        })),
        monster: {
          x: room.monster.x,
          y: room.monster.y,
          z: room.monster.z,
          yaw: room.monster.yaw,
          state: room.monster.state,
          visibleInFog: room.monster.visibleInFog,
          targetPlayerId: room.monster.targetPlayerId,
          attackCooldown: room.monster.attackCooldown
        }
      });
    }
  }
};

// server.ts
var PORT = Number(process.env.PORT) || 3e3;
var isProd = process.env.NODE_ENV === "production";
async function startServer() {
  const app = express();
  app.use(express.json());
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", game: "NIGHTMARE: THE ABANDONED" });
  });
  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    },
    transports: ["websocket", "polling"]
  });
  const roomManager = new RoomManager(io);
  io.on("connection", (socket) => {
    roomManager.handleConnection(socket);
  });
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`[NIGHTMARE] Server listening on http://0.0.0.0:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
