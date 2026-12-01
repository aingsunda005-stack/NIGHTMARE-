import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getFloorHeightAt,
  lineOfSightClear,
  resolveEntityCollision,
} from './collision';
import { createInitialDoors, PLAYER_SPAWN } from './mapData';
import { createInitialMonster, stepMonsterAI } from './monsterAI';
import {
  applyGeneratorRepair,
  applyMatchRewards,
  calculateMatchRewards,
  canClaimDailyReward,
  purchaseShopItem,
} from './rules';
import type { UserProfile } from './types';

test('player spawn sits on ground floor with zero wall collisions', () => {
  const doors = createInitialDoors();
  const resolved = resolveEntityCollision(PLAYER_SPAWN, 0.4, 1.75, doors);
  assert.equal(Math.round(resolved.x * 100) / 100, PLAYER_SPAWN.x);
  assert.equal(Math.round(resolved.z * 100) / 100, PLAYER_SPAWN.z);
  assert.equal(getFloorHeightAt(PLAYER_SPAWN.x, PLAYER_SPAWN.z, 0), 0);
});

test('collision prevents walking through walls and closed doors, allows open doors', () => {
  const doors = createInitialDoors();
  // Try pushing through closed main lobby door at z = 4 from z = 4.2
  const blocked = resolveEntityCollision({ x: 0, y: 0, z: 4.15 }, 0.4, 1.75, doors);
  assert.ok(blocked.z >= 4.4, `Expected z >= 4.4 when door closed, got ${blocked.z}`);

  // Open the door and walk through
  doors[0].isOpen = true;
  const passed = resolveEntityCollision({ x: 0, y: 0, z: 4.15 }, 0.4, 1.75, doors);
  assert.equal(passed.z, 4.15);
});

test('basement stair ramp smoothly interpolates floor elevation from 0 to -3.2', () => {
  assert.equal(getFloorHeightAt(0, -12, 0), 0);
  const midY = getFloorHeightAt(0, -16, -1.5);
  assert.ok(Math.abs(midY - -1.6) < 0.05, `Expected -1.6 at mid-stair, got ${midY}`);
  assert.equal(getFloorHeightAt(0, -20, -3.2), -3.2);
  assert.equal(getFloorHeightAt(0, -26, -3.2), -3.2);
});

test('line of sight is blocked by solid walls and closed doors', () => {
  const doors = createInitialDoors();
  // Across lobby wall (z=4) with closed door
  assert.equal(
    lineOfSightClear({ x: 0, y: 0, z: 8 }, { x: 0, y: 0, z: 0 }, doors),
    false
  );
  // Open lobby door -> clear LOS down central corridor
  doors[0].isOpen = true;
  assert.equal(
    lineOfSightClear({ x: 0, y: 0, z: 8 }, { x: 0, y: 0, z: 0 }, doors),
    true
  );
  // Across solid wall into operating room
  assert.equal(
    lineOfSightClear({ x: 0, y: 0, z: 0 }, { x: -12, y: 0, z: 5 }, doors),
    false
  );
});

test('The Watcher AI transitions through PATROL -> INVESTIGATE -> CHASE -> ATTACK -> SEARCH', () => {
  const doors = createInitialDoors();
  doors[0].isOpen = true;
  const monster = createInitialMonster();
  monster.x = 0;
  monster.y = 0;
  monster.z = -5;

  // Player sprinting behind wall triggers INVESTIGATE
  const res1 = stepMonsterAI(
    monster,
    [
      {
        id: 'p1',
        x: -10,
        y: 0,
        z: 6,
        alive: true,
        sprinting: true,
        crouching: false,
        flashlightOn: false,
        noiseLevel: 0.8,
      },
    ],
    doors,
    0.1
  );
  assert.equal(monster.state, 'INVESTIGATE');
  assert.equal(res1.stateChangedTo, 'INVESTIGATE');

  // Player steps directly into corridor sightline within 1.5m -> ATTACK
  const res2 = stepMonsterAI(
    monster,
    [
      {
        id: 'p1',
        x: monster.x,
        y: 0,
        z: monster.z + 1.4,
        alive: true,
        sprinting: false,
        crouching: false,
        flashlightOn: true,
        noiseLevel: 0,
      },
    ],
    doors,
    0.5
  );
  assert.equal(res2.attackedPlayerId, 'p1');
  assert.equal(res2.damageDealt, 40);

  // Player disappears behind wall -> SEARCH
  stepMonsterAI(
    monster,
    [
      {
        id: 'p1',
        x: -15,
        y: 0,
        z: 5,
        alive: true,
        sprinting: false,
        crouching: true,
        flashlightOn: false,
        noiseLevel: 0,
      },
    ],
    doors,
    0.1
  );
  assert.equal(monster.state, 'SEARCH');
});

test('generator repair powers exit gate at 5 components', () => {
  const step1 = applyGeneratorRepair(3, 0);
  assert.equal(step1.partsInstalled, 3);
  assert.equal(step1.partsInBag, 0);
  assert.equal(step1.powered, false);

  const step2 = applyGeneratorRepair(2, step1.partsInstalled);
  assert.equal(step2.partsInstalled, 5);
  assert.equal(step2.partsInBag, 0);
  assert.equal(step2.powered, true);
});

test('account progression, daily reward, and shop rules work deterministically', () => {
  const baseProfile: UserProfile = {
    uid: 'guest-1',
    username: 'Mercer',
    avatarId: 'avatar_paramedic',
    characterId: 'survivor_jacket',
    level: 1,
    xp: 0,
    coins: 100,
    matchesPlayed: 0,
    escapes: 0,
    deaths: 0,
    unlockedItems: ['survivor_jacket'],
    lastDailyClaim: '2026-11-30',
    isGuest: true,
  };

  assert.equal(canClaimDailyReward(baseProfile.lastDailyClaim, '2026-12-01'), true);
  assert.equal(canClaimDailyReward('2026-12-01', '2026-12-01'), false);

  const rewards = calculateMatchRewards('escaped', 5, 2, 220);
  const leveled = applyMatchRewards(baseProfile, {
    outcome: 'escaped',
    elapsedSeconds: 220,
    partsFound: 5,
    partsRequired: 5,
    cluesFound: 2,
    xpEarned: rewards.xpEarned,
    coinsEarned: rewards.coinsEarned,
    mode: 'solo',
  });
  assert.ok(leveled.level >= 2);
  assert.equal(leveled.escapes, 1);

  const buy = purchaseShopItem(leveled, 'survivor_hazmat', 150);
  assert.equal(buy.ok, true);
  assert.ok(buy.profile.unlockedItems.includes('survivor_hazmat'));

  const dup = purchaseShopItem(buy.profile, 'survivor_hazmat', 150);
  assert.equal(dup.ok, false);
});
