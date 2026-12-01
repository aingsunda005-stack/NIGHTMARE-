import type { MatchSummary, UserProfile } from './types';

export const GENERATOR_PARTS_REQUIRED = 5;

export interface MatchProgress {
  partsCollected: number;
  partsInstalled: number;
  generatorPowered: boolean;
  exitUnlocked: boolean;
}

export function xpForNextLevel(level: number): number {
  return 200 + (Math.max(1, level) - 1) * 120;
}

export function applyMatchRewards(
  profile: UserProfile,
  summary: MatchSummary
): UserProfile {
  const next = { ...profile };
  next.matchesPlayed += 1;
  if (summary.outcome === 'escaped') {
    next.escapes += 1;
  } else {
    next.deaths += 1;
  }
  next.xp += summary.xpEarned;
  next.coins += summary.coinsEarned;

  while (next.xp >= xpForNextLevel(next.level)) {
    next.xp -= xpForNextLevel(next.level);
    next.level += 1;
  }
  return next;
}

export function calculateMatchRewards(
  outcome: 'escaped' | 'caught',
  partsFound: number,
  cluesFound: number,
  elapsedSeconds: number
): { xpEarned: number; coinsEarned: number } {
  const baseXp = outcome === 'escaped' ? 240 : 65;
  const speedBonus = outcome === 'escaped' && elapsedSeconds < 300 ? 80 : 0;
  const xpEarned = baseXp + partsFound * 35 + cluesFound * 25 + speedBonus;
  const coinsEarned = (outcome === 'escaped' ? 120 : 25) + partsFound * 20 + cluesFound * 15;
  return { xpEarned, coinsEarned };
}

export function canClaimDailyReward(lastDailyClaim: string, todayIsoDate: string): boolean {
  return lastDailyClaim !== todayIsoDate;
}

export function purchaseShopItem(
  profile: UserProfile,
  itemId: string,
  price: number
): { ok: boolean; profile: UserProfile; reason?: string } {
  if (profile.unlockedItems.includes(itemId)) {
    return { ok: false, profile, reason: 'Already owned' };
  }
  if (profile.coins < price) {
    return { ok: false, profile, reason: 'Not enough salvage coins' };
  }
  return {
    ok: true,
    profile: {
      ...profile,
      coins: profile.coins - price,
      unlockedItems: [...profile.unlockedItems, itemId],
    },
  };
}

export function canRepairGenerator(partsInBag: number, partsInstalled: number): boolean {
  return partsInBag > 0 && partsInstalled < GENERATOR_PARTS_REQUIRED;
}

export function applyGeneratorRepair(
  partsInBag: number,
  partsInstalled: number
): { partsInBag: number; partsInstalled: number; powered: boolean } {
  if (!canRepairGenerator(partsInBag, partsInstalled)) {
    return {
      partsInBag,
      partsInstalled,
      powered: partsInstalled >= GENERATOR_PARTS_REQUIRED,
    };
  }
  const needed = GENERATOR_PARTS_REQUIRED - partsInstalled;
  const used = Math.min(partsInBag, needed);
  const nextInstalled = partsInstalled + used;
  return {
    partsInBag: partsInBag - used,
    partsInstalled: nextInstalled,
    powered: nextInstalled >= GENERATOR_PARTS_REQUIRED,
  };
}
