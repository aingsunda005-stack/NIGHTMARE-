import { MAP_BOUNDS, MAP_WALLS, RAMPS } from './mapData';
import type { AABB, DoorDef, Vec3 } from './types';

export function distance2D(ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  return Math.hypot(dx, dz);
}

export function distance3D(a: Vec3, b: Vec3): number {
  return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
}

export function getDoorAABB(door: DoorDef): AABB {
  const halfW = door.width * 0.5;
  const halfT = 0.28;
  if (door.axis === 'x') {
    return {
      id: door.id,
      minX: door.x - halfW,
      maxX: door.x + halfW,
      minY: door.y,
      maxY: door.y + door.height,
      minZ: door.z - halfT,
      maxZ: door.z + halfT,
      blocksSight: true,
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
    blocksSight: true,
  };
}

export function getFloorHeightAt(x: number, z: number, currentY = 0): number {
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

export function resolveCircleAABB(
  pos: { x: number; y: number; z: number },
  radius: number,
  actorHeight: number,
  box: AABB
): void {
  // Vertical overlap check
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
    pos.x += (dx / dist) * push;
    pos.z += (dz / dist) * push;
  } else {
    // Center is inside box; push out along shallowest axis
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

export function resolveEntityCollision(
  pos: { x: number; y: number; z: number },
  radius: number,
  actorHeight: number,
  doors: DoorDef[]
): { x: number; y: number; z: number } {
  const next = { x: pos.x, y: pos.y, z: pos.z };

  // Two passes prevent corner tunneling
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

function segmentIntersectsAABB2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  box: AABB
): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dz = bz - az;

  const checks: [number, number][] = [
    [-dx, ax - box.minX],
    [dx, box.maxX - ax],
    [-dz, az - box.minZ],
    [dz, box.maxZ - az],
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

export function lineOfSightClear(
  from: Vec3,
  to: Vec3,
  doors: DoorDef[]
): boolean {
  // Different floor elevations without stair line
  if (Math.abs(from.y - to.y) > 2.2) {
    return false;
  }
  const midY = (from.y + to.y) * 0.5 + 1.0;

  for (const wall of MAP_WALLS) {
    if (wall.blocksSight === false) continue;
    if (midY < wall.minY || midY > wall.maxY) continue;
    if (segmentIntersectsAABB2D(from.x, from.z, to.x, to.z, wall)) {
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
