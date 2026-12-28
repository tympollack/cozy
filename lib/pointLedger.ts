/**
 * Pure point ledger calculation helpers — zero DB or browser dependencies.
 * Used for deterministic reward splits, daily resets, Warm Brew credits,
 * group challenges, and Neighbor Calling Card transfers.
 */

export const CALLING_CARD_COST = 5;
export const WARM_BREW_CREDIT = 5;
export const CHALLENGE_PERSONAL_POINTS = 15;
export const CHALLENGE_GROUP_BASE_POINTS = 25;

export interface RewardSplitInput {
  totalPoints: number;
  groupId: string | null | undefined;
  splitRatio?: number;
}

export interface RewardSplitResult {
  personalPoints: number;
  groupPoints: number;
  isGroupActive: boolean;
}

export function calculateRewardSplit({
  totalPoints,
  groupId,
  splitRatio = 0.5,
}: RewardSplitInput): RewardSplitResult {
  if (!Number.isFinite(totalPoints) || totalPoints < 0) {
    throw new RangeError('totalPoints must be a non-negative finite number.');
  }
  if (!Number.isFinite(splitRatio) || splitRatio < 0 || splitRatio > 1) {
    throw new RangeError('splitRatio must be a finite number between 0 and 1.');
  }

  const normalizedGroupId = typeof groupId === 'string' ? groupId.trim() : '';
  if (!normalizedGroupId) {
    return {
      personalPoints: totalPoints,
      groupPoints: 0,
      isGroupActive: false,
    };
  }

  const groupPoints = Math.round(totalPoints * splitRatio);
  const personalPoints = totalPoints - groupPoints;
  return {
    personalPoints,
    groupPoints,
    isGroupActive: true,
  };
}

export function calculateDailyResetPoints(hasLight: boolean, hasDark: boolean): number {
  if (hasLight && hasDark) return 50;
  if (hasLight || hasDark) return 25;
  return 0;
}

export function calculateWarmBrewCredit(): {
  senderPoints: number;
  recipientPoints: number;
} {
  return {
    senderPoints: WARM_BREW_CREDIT,
    recipientPoints: WARM_BREW_CREDIT,
  };
}

export function calculateChallengeReward(multiplier: number = 1.5): {
  personalPoints: number;
  groupBonusPoints: number;
} {
  if (!Number.isFinite(multiplier) || multiplier <= 0) {
    throw new RangeError('multiplier must be a positive finite number.');
  }
  return {
    personalPoints: CHALLENGE_PERSONAL_POINTS,
    groupBonusPoints: Math.round(CHALLENGE_GROUP_BASE_POINTS * multiplier),
  };
}

export function calculateCallingCardTransfer(
  action: 'send' | 'accept' | 'decline'
): {
  senderDelta: number;
  recipientDelta: number;
} {
  switch (action) {
    case 'send':
      return { senderDelta: -CALLING_CARD_COST, recipientDelta: 0 };
    case 'accept':
      return { senderDelta: 0, recipientDelta: CALLING_CARD_COST };
    case 'decline':
      return { senderDelta: CALLING_CARD_COST, recipientDelta: 0 };
  }
}
