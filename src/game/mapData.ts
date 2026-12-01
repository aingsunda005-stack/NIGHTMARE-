import type { AABB, DoorDef, RampDef, Vec3, WorldItem, ZoneId, ZoneRegion } from './types';

export const MAP_BOUNDS = {
  minX: -48,
  maxX: 48,
  minZ: -54,
  maxZ: 42,
};

export const PLAYER_SPAWN: Vec3 = { x: 0, y: 0, z: 12 };

export const GENERATOR_POS: Vec3 = { x: 0, y: -3.2, z: -26 };

export const EXIT_GATE_POS: Vec3 = { x: 0, y: 0, z: -46 };

export const MONSTER_WAYPOINTS: Vec3[] = [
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

export const ZONES: ZoneRegion[] = [
  { id: 'lobby', label: 'Main Reception Lobby', minX: -10, maxX: 10, minY: -0.5, maxY: 5, minZ: 4, maxZ: 20 },
  { id: 'corridor', label: 'Central Dark Corridor', minX: -5, maxX: 5, minY: -0.5, maxY: 5, minZ: -20, maxZ: 4 },
  { id: 'operating_room', label: 'Operating Theater', minX: -24, maxX: -6, minY: -0.5, maxY: 5, minZ: -6, maxZ: 10 },
  { id: 'patient_ward', label: 'Patient Ward B', minX: 6, maxX: 24, minY: -0.5, maxY: 5, minZ: -6, maxZ: 10 },
  { id: 'morgue', label: 'Sub-Level Morgue', minX: -24, maxX: -6, minY: -0.5, maxY: 5, minZ: -22, maxZ: -6 },
  { id: 'storage', label: 'Medical Storage', minX: 6, maxX: 24, minY: -0.5, maxY: 5, minZ: -22, maxZ: -6 },
  { id: 'basement', label: 'Generator Basement', minX: -8, maxX: 8, minY: -4.2, maxY: -0.5, minZ: -32, maxZ: -16 },
  { id: 'backyard', label: 'Hospital Courtyard', minX: -24, maxX: 24, minY: -0.5, maxY: 6, minZ: -36, maxZ: -22 },
  { id: 'forest', label: 'Foggy Perimeter Forest', minX: -48, maxX: 48, minY: -0.5, maxY: 12, minZ: -54, maxZ: -36 },
];

// Ramp connecting Ground Corridor (z = -12, y = 0) down to Basement Generator Room (z = -20, y = -3.2)
export const RAMPS: RampDef[] = [
  {
    id: 'basement_stairs',
    minX: -2.2,
    maxX: 2.2,
    minZ: -20,
    maxZ: -12,
    startZ: -12,
    endZ: -20,
    startY: 0,
    endY: -3.2,
  },
];

// Helper to construct wall AABBs cleanly (height = 4.2m on ground floor)
function wall(
  id: string,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  minY = 0,
  maxY = 4.2,
  blocksSight = true
): AABB {
  return { id, minX, maxX, minY, maxY, minZ, maxZ, blocksSight };
}

// Hospital layout:
// Ground floor spans x in [-24, 24], z in [-22, 20].
// Wide 4m doorways allow smooth player & monster traversal.
export const MAP_WALLS: AABB[] = [
  // Front South facade (z = 20) with boarded entrance
  wall('south_facade_left', -24, -2.5, 19.6, 20.4),
  wall('south_facade_right', 2.5, 24, 19.6, 20.4),
  wall('south_entrance_barricade', -2.5, 2.5, 19.6, 20.4, 0, 2.5, false),

  // West & East outer hospital walls
  wall('west_outer_wall', -24.4, -23.6, -22, 20),
  wall('east_outer_wall', 23.6, 24.4, -22, 20),

  // North wall (z = -22) splitting into left/right backyard exits (wide side corridors at x = -14..-10 and x = 10..14)
  wall('north_wall_w1', -24, -14, -22.4, -21.6),
  wall('north_wall_center', -10, 10, -22.4, -21.6),
  wall('north_wall_e1', 14, 24, -22.4, -21.6),

  // Lobby to Corridor divider (z = 4), wide central doorway x in [-2.2, 2.2]
  wall('lobby_north_left', -24, -2.2, 3.6, 4.4),
  wall('lobby_north_right', 2.2, 24, 3.6, 4.4),

  // Central Corridor West Wall (x = -5), with doorway to Operating Room (z in [-1.5, 1.5]) and Morgue (z in [-16, -13])
  wall('corr_west_1', -5.4, -4.6, 1.5, 4),
  wall('corr_west_2', -5.4, -4.6, -13, -1.5),
  wall('corr_west_3', -5.4, -4.6, -22, -16),

  // Central Corridor East Wall (x = 5), with doorway to Patient Ward (z in [-1.5, 1.5]) and Storage (z in [-16, -13])
  wall('corr_east_1', 4.6, 5.4, 1.5, 4),
  wall('corr_east_2', 4.6, 5.4, -13, -1.5),
  wall('corr_east_3', 4.6, 5.4, -22, -16),

  // Divider between Operating Room & Morgue (z = -6, x in [-24, -5]), doorway x in [-16, -13]
  wall('op_morgue_div_1', -24, -16, -6.4, -5.6),
  wall('op_morgue_div_2', -13, -5, -6.4, -5.6),

  // Divider between Patient Ward & Storage (z = -6, x in [5, 24]), doorway x in [13, 16]
  wall('ward_store_div_1', 5, 13, -6.4, -5.6),
  wall('ward_store_div_2', 16, 24, -6.4, -5.6),

  // Lobby reception desk obstacle
  wall('lobby_desk', -3.2, 3.2, 13.5, 15.0, 0, 1.2, false),

  // Basement walls (y from -3.4 to 0) enclosing Generator Room (x in [-8, 8], z in [-32, -20])
  wall('base_west', -8.4, -7.6, -32, -12, -3.4, 0),
  wall('base_east', 7.6, 8.4, -32, -12, -3.4, 0),
  wall('base_north', -8.4, 8.4, -32.4, -31.6, -3.4, 0),
  wall('base_stair_left', -3.0, -2.2, -20, -12, -3.4, 0),
  wall('base_stair_right', 2.2, 3.0, -20, -12, -3.4, 0),

  // Generator core solid box
  wall('generator_box', -1.8, 1.8, -28.0, -25.0, -3.2, -1.0, false),

  // Outdoor Forest Perimeter Fences & Gate (z = -46)
  wall('forest_fence_west', -48, -3.0, -46.4, -45.6, 0, 3.2, false),
  wall('forest_fence_east', 3.0, 48, -46.4, -45.6, 0, 3.2, false),
  wall('forest_side_west', -48.4, -47.6, -54, 24, 0, 3.2, false),
  wall('forest_side_east', 47.6, 48.4, -54, 24, 0, 3.2, false),
];

export function createInitialDoors(): DoorDef[] {
  return [
    {
      id: 'door_lobby_main',
      x: 0,
      y: 0,
      z: 4,
      axis: 'x',
      width: 4.2,
      height: 3.1,
      locked: false,
      isOpen: false,
      zone: 'lobby',
    },
    {
      id: 'door_operating',
      x: -5,
      y: 0,
      z: 0,
      axis: 'z',
      width: 2.8,
      height: 3.0,
      locked: false,
      isOpen: false,
      zone: 'operating_room',
    },
    {
      id: 'door_patient_ward',
      x: 5,
      y: 0,
      z: 0,
      axis: 'z',
      width: 2.8,
      height: 3.0,
      locked: false,
      isOpen: false,
      zone: 'patient_ward',
    },
    {
      id: 'door_morgue',
      x: -5,
      y: 0,
      z: -14.5,
      axis: 'z',
      width: 2.8,
      height: 3.0,
      locked: true,
      requiresKey: 'morgue_key',
      isOpen: false,
      zone: 'morgue',
    },
    {
      id: 'door_storage',
      x: 5,
      y: 0,
      z: -14.5,
      axis: 'z',
      width: 2.8,
      height: 3.0,
      locked: false,
      isOpen: false,
      zone: 'storage',
    },
    {
      id: 'door_backyard_west',
      x: -12,
      y: 0,
      z: -22,
      axis: 'x',
      width: 3.8,
      height: 3.0,
      locked: false,
      isOpen: false,
      zone: 'backyard',
    },
    {
      id: 'door_backyard_east',
      x: 12,
      y: 0,
      z: -22,
      axis: 'x',
      width: 3.8,
      height: 3.0,
      locked: false,
      isOpen: false,
      zone: 'backyard',
    },
    {
      id: 'door_exit_gate',
      x: 0,
      y: 0,
      z: -46,
      axis: 'x',
      width: 5.8,
      height: 3.2,
      locked: true,
      requiresKey: 'generator_power',
      isOpen: false,
      zone: 'forest',
    },
  ];
}

export function createInitialItems(): WorldItem[] {
  return [
    // 5 Generator Components across the hospital wings & courtyard
    {
      id: 'part_fuse',
      type: 'fuse',
      name: 'High-Voltage Fuse',
      description: 'Generator Component 1/5 — Heavy industrial fuse cartridge.',
      x: -15,
      y: 0.7,
      z: 3,
      collected: false,
      zone: 'operating_room',
    },
    {
      id: 'part_coil',
      type: 'generator_part',
      name: 'Copper Alternator Coil',
      description: 'Generator Component 2/5 — Wound copper stator coil.',
      x: 16,
      y: 0.7,
      z: 2,
      collected: false,
      zone: 'patient_ward',
    },
    {
      id: 'part_fuel',
      type: 'generator_part',
      name: 'Diesel Fuel Canister',
      description: 'Generator Component 3/5 — Pressurized reserve diesel.',
      x: 17,
      y: 0.7,
      z: -15,
      collected: false,
      zone: 'storage',
    },
    {
      id: 'part_spark',
      type: 'generator_part',
      name: 'Ignition Relay Module',
      description: 'Generator Component 4/5 — Heavy-duty starter relay.',
      x: -16,
      y: 0.7,
      z: -16,
      collected: false,
      zone: 'morgue',
    },
    {
      id: 'part_breaker',
      type: 'generator_part',
      name: 'Master Breaker Lever',
      description: 'Generator Component 5/5 — Main courtyard gate breaker.',
      x: -14,
      y: 0.7,
      z: -33,
      collected: false,
      zone: 'backyard',
    },
    // Keys, Medkits, Batteries, Radio, Clues
    {
      id: 'key_morgue',
      type: 'key',
      name: 'Morgue Brass Key',
      description: 'Unlocks the sub-level Morgue wing.',
      x: 18,
      y: 0.7,
      z: 7,
      collected: false,
      zone: 'patient_ward',
      keyTag: 'morgue_key',
    },
    {
      id: 'medkit_1',
      type: 'medkit',
      name: 'Trauma First-Aid Kit',
      description: 'Restores +45 HP immediately.',
      x: -10,
      y: 0.7,
      z: 7,
      collected: false,
      zone: 'operating_room',
    },
    {
      id: 'medkit_2',
      type: 'medkit',
      name: 'Field Bandage Pack',
      description: 'Restores +45 HP immediately.',
      x: 11,
      y: 0.7,
      z: -29,
      collected: false,
      zone: 'backyard',
    },
    {
      id: 'battery_1',
      type: 'battery',
      name: 'Lithium Cell Pack',
      description: 'Recharges flashlight battery by +55%.',
      x: 5.5,
      y: 0.7,
      z: 14,
      collected: false,
      zone: 'lobby',
    },
    {
      id: 'battery_2',
      type: 'battery',
      name: 'Reserve Cell Pack',
      description: 'Recharges flashlight battery by +55%.',
      x: 12,
      y: 0.7,
      z: -11,
      collected: false,
      zone: 'storage',
    },
    {
      id: 'radio_1',
      type: 'radio',
      name: 'Emergency Scanner Radio',
      description: 'Detects The Watcher proximity & emits distraction static.',
      x: -5.5,
      y: 0.7,
      z: 15,
      collected: false,
      zone: 'lobby',
    },
    {
      id: 'clue_1',
      type: 'clue',
      name: 'Dr. Mercer Log #14',
      description: '"Power failed at 02:14. Five generator parts scattered across OR, Ward, Storage, Morgue, and Courtyard. Do NOT run when It is near."',
      x: 0,
      y: 1.25,
      z: 13.8,
      collected: false,
      zone: 'lobby',
    },
    {
      id: 'clue_2',
      type: 'clue',
      name: 'Security Memo',
      description: '"Morgue key was left in Patient Ward B. Basement stairs lie down the central north corridor."',
      x: -1,
      y: 0.7,
      z: -5,
      collected: false,
      zone: 'corridor',
    },
  ];
}

export function getZoneAtPosition(x: number, y: number, z: number): { id: ZoneId; label: string } {
  if (y < -1.0) {
    return { id: 'basement', label: 'Generator Basement' };
  }
  for (const zone of ZONES) {
    if (
      x >= zone.minX &&
      x <= zone.maxX &&
      y >= zone.minY &&
      y <= zone.maxY &&
      z >= zone.minZ &&
      z <= zone.maxZ
    ) {
      return { id: zone.id, label: zone.label };
    }
  }
  return { id: 'forest', label: 'Foggy Perimeter Forest' };
}
