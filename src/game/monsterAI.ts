import { distance2D, getFloorHeightAt, lineOfSightClear, resolveEntityCollision } from './collision';
import { MONSTER_WAYPOINTS } from './mapData';
import type { DoorDef, MonsterAIState, Vec3 } from './types';

export interface MonsterActor {
  x: number;
  y: number;
  z: number;
  yaw: number;
  state: MonsterAIState;
  waypointIndex: number;
  stateTimer: number;
  investigateTarget: Vec3 | null;
  targetPlayerId: string | null;
  attackCooldown: number;
  attackWindup: number;
  visibleInFog: boolean;
  fogVanishTimer: number;
}

export interface PlayerPerceptionTarget {
  id: string;
  x: number;
  y: number;
  z: number;
  alive: boolean;
  sprinting: boolean;
  crouching: boolean;
  flashlightOn: boolean;
  noiseLevel: number; // 0..1 from footsteps, radio, door slams
}

export interface MonsterTickResult {
  attackedPlayerId: string | null;
  damageDealt: number;
  openedDoorId: string | null;
  stateChangedTo: MonsterAIState | null;
}

export function createInitialMonster(): MonsterActor {
  return {
    x: 0,
    y: 0,
    z: -10,
    yaw: 0,
    state: 'PATROL',
    waypointIndex: 0,
    stateTimer: 0,
    investigateTarget: null,
    targetPlayerId: null,
    attackCooldown: 0,
    attackWindup: 0,
    visibleInFog: true,
    fogVanishTimer: 0,
  };
}

function moveTowards(
  monster: MonsterActor,
  targetX: number,
  targetZ: number,
  speed: number,
  dt: number,
  doors: DoorDef[]
): void {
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
    z: monster.z + nz * step,
  };
  const resolved = resolveEntityCollision(proposed, 0.55, 2.2, doors);
  monster.x = resolved.x;
  monster.z = resolved.z;
  monster.y = getFloorHeightAt(monster.x, monster.z, monster.y);
}

export function stepMonsterAI(
  monster: MonsterActor,
  players: PlayerPerceptionTarget[],
  doors: DoorDef[],
  dt: number
): MonsterTickResult {
  const prevState = monster.state;
  const result: MonsterTickResult = {
    attackedPlayerId: null,
    damageDealt: 0,
    openedDoorId: null,
    stateChangedTo: null,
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
    monster.state = 'IDLE';
    monster.targetPlayerId = null;
    return result;
  }

  // Perception pass: sight + hearing
  let seenTarget: PlayerPerceptionTarget | null = null;
  let minSightDist = Infinity;
  let heardTarget: PlayerPerceptionTarget | null = null;
  let maxNoiseScore = 0;

  for (const p of livingPlayers) {
    const d = distance2D(monster.x, monster.z, p.x, p.z);
    const sightRange = p.flashlightOn ? 20 : p.crouching ? 10 : 15;
    if (
      d <= sightRange &&
      lineOfSightClear(
        { x: monster.x, y: monster.y, z: monster.z },
        { x: p.x, y: p.y, z: p.z },
        doors
      )
    ) {
      if (d < minSightDist) {
        minSightDist = d;
        seenTarget = p;
      }
    }

    const hearingRadius = p.sprinting ? 18 : p.noiseLevel > 0.5 ? 22 : p.crouching ? 4 : 9;
    if (d <= hearingRadius && (p.sprinting || p.noiseLevel > 0.35)) {
      const score = (hearingRadius - d) + p.noiseLevel * 10;
      if (score > maxNoiseScore) {
        maxNoiseScore = score;
        heardTarget = p;
      }
    }
  }

  // Monster can open unlocked closed doors directly in its path
  for (const door of doors) {
    if (!door.isOpen && !door.locked && door.id !== 'door_exit_gate') {
      const dDoor = distance2D(monster.x, monster.z, door.x, door.z);
      if (dDoor < 2.1 && Math.abs(monster.y - door.y) < 1.5) {
        door.isOpen = true;
        result.openedDoorId = door.id;
      }
    }
  }

  // State machine transitions
  if (seenTarget) {
    monster.targetPlayerId = seenTarget.id;
    monster.investigateTarget = { x: seenTarget.x, y: seenTarget.y, z: seenTarget.z };
    if (minSightDist <= 1.95 && monster.attackCooldown <= 0) {
      monster.state = 'ATTACK';
      if (monster.attackWindup <= 0) {
        monster.attackWindup = 0.38;
      }
    } else if (monster.state !== 'ATTACK') {
      monster.state = 'CHASE';
    }
  } else if (monster.state === 'CHASE' || monster.state === 'ATTACK') {
    // Lost sight — switch to SEARCH around last known position
    monster.state = 'SEARCH';
    monster.stateTimer = 5.5;
    monster.attackWindup = 0;
  } else if (heardTarget) {
    monster.state = 'INVESTIGATE';
    monster.investigateTarget = { x: heardTarget.x, y: heardTarget.y, z: heardTarget.z };
    monster.stateTimer = 5.0;
  }

  // State execution
  switch (monster.state) {
    case 'IDLE': {
      if (monster.stateTimer <= 0) {
        monster.state = 'PATROL';
      }
      break;
    }

    case 'PATROL': {
      const wp = MONSTER_WAYPOINTS[monster.waypointIndex % MONSTER_WAYPOINTS.length];
      const dist = distance2D(monster.x, monster.z, wp.x, wp.z);
      if (dist < 1.1) {
        monster.waypointIndex = (monster.waypointIndex + 1) % MONSTER_WAYPOINTS.length;
        // Occasionally vanish briefly into the fog between patrol nodes
        if (monster.waypointIndex % 4 === 0 && monster.fogVanishTimer <= 0) {
          monster.visibleInFog = false;
          monster.fogVanishTimer = 2.2;
        }
        monster.state = 'IDLE';
        monster.stateTimer = 1.2;
      } else {
        moveTowards(monster, wp.x, wp.z, 2.75, dt, doors);
      }
      break;
    }

    case 'INVESTIGATE': {
      if (!monster.investigateTarget || monster.stateTimer <= 0) {
        monster.state = 'SEARCH';
        monster.stateTimer = 3.5;
        break;
      }
      const d = distance2D(monster.x, monster.z, monster.investigateTarget.x, monster.investigateTarget.z);
      if (d < 1.2) {
        monster.state = 'SEARCH';
        monster.stateTimer = 3.5;
      } else {
        moveTowards(monster, monster.investigateTarget.x, monster.investigateTarget.z, 3.6, dt, doors);
      }
      break;
    }

    case 'CHASE': {
      const target = livingPlayers.find((p) => p.id === monster.targetPlayerId) || seenTarget;
      if (!target) {
        monster.state = 'SEARCH';
        monster.stateTimer = 5.0;
        break;
      }
      monster.visibleInFog = true;
      moveTowards(monster, target.x, target.z, 5.25, dt, doors);
      break;
    }

    case 'ATTACK': {
      const target = livingPlayers.find((p) => p.id === monster.targetPlayerId);
      if (!target) {
        monster.state = 'SEARCH';
        monster.stateTimer = 4.0;
        monster.attackWindup = 0;
        break;
      }
      const d = distance2D(monster.x, monster.z, target.x, target.z);
      if (d > 2.6) {
        monster.attackWindup = 0;
        monster.state = 'CHASE';
        break;
      }
      monster.yaw = Math.atan2(target.x - monster.x, target.z - monster.z);
      monster.attackWindup -= dt;
      if (monster.attackWindup <= 0) {
        result.attackedPlayerId = target.id;
        result.damageDealt = 40;
        monster.attackCooldown = 1.85;
        monster.attackWindup = 0;
        monster.state = 'CHASE';
      }
      break;
    }

    case 'SEARCH': {
      // Sweep yaw looking around for hidden players
      monster.yaw += Math.sin(monster.stateTimer * 3.0) * dt * 2.2;
      if (monster.investigateTarget) {
        const d = distance2D(monster.x, monster.z, monster.investigateTarget.x, monster.investigateTarget.z);
        if (d > 1.3) {
          moveTowards(monster, monster.investigateTarget.x, monster.investigateTarget.z, 3.1, dt, doors);
        }
      }
      if (monster.stateTimer <= 0) {
        monster.investigateTarget = null;
        monster.targetPlayerId = null;
        monster.state = 'PATROL';
      }
      break;
    }
  }

  if (monster.state !== prevState) {
    result.stateChangedTo = monster.state;
  }

  return result;
}
