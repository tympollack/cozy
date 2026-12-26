import { describe, it, expect } from 'vitest';
import {
  calculateCallingCardTransfer,
  calculateChallengeReward,
  calculateDailyResetPoints,
  calculateRewardSplit,
  calculateWarmBrewCredit,
} from '@/lib/pointLedger';

describe('pointLedger pure reward & split calculations', () => {
  it('splits points 50/50 when group_id is active', () => {
    expect(calculateRewardSplit({ totalPoints: 50, groupId: 'grp-123' })).toEqual({
      personalPoints: 25,
      groupPoints: 25,
      isGroupActive: true,
    });

    // Odd totals preserve exact conservation of points
    expect(calculateRewardSplit({ totalPoints: 25, groupId: 'grp-123' })).toEqual({
      personalPoints: 12,
      groupPoints: 13,
      isGroupActive: true,
    });
  });

  it('awards 100% personal points when user is solo', () => {
    expect(calculateRewardSplit({ totalPoints: 50, groupId: null })).toEqual({
      personalPoints: 50,
      groupPoints: 0,
      isGroupActive: false,
    });
    expect(calculateRewardSplit({ totalPoints: 25, groupId: '   ' })).toEqual({
      personalPoints: 25,
      groupPoints: 0,
      isGroupActive: false,
    });
  });

  it('supports custom split ratios and rejects invalid inputs', () => {
    expect(
      calculateRewardSplit({ totalPoints: 100, groupId: 'grp-1', splitRatio: 0.3 })
    ).toEqual({
      personalPoints: 70,
      groupPoints: 30,
      isGroupActive: true,
    });

    expect(() => calculateRewardSplit({ totalPoints: -5, groupId: 'grp-1' })).toThrow(RangeError);
    expect(() => calculateRewardSplit({ totalPoints: Number.NaN, groupId: 'grp-1' })).toThrow(RangeError);
    expect(() =>
      calculateRewardSplit({ totalPoints: 10, groupId: 'grp-1', splitRatio: 1.5 })
    ).toThrow(RangeError);
    expect(() =>
      calculateRewardSplit({ totalPoints: 10, groupId: 'grp-1', splitRatio: -0.1 })
    ).toThrow(RangeError);
  });

  it('calculates daily reset points for dual, single, and empty modes', () => {
    expect(calculateDailyResetPoints(true, true)).toBe(50);
    expect(calculateDailyResetPoints(true, false)).toBe(25);
    expect(calculateDailyResetPoints(false, true)).toBe(25);
    expect(calculateDailyResetPoints(false, false)).toBe(0);
  });

  it('returns +5/+5 mutual Warm Brew credit', () => {
    expect(calculateWarmBrewCredit()).toEqual({
      senderPoints: 5,
      recipientPoints: 5,
    });
  });

  it('calculates weekly group challenge rewards with multiplier validation', () => {
    expect(calculateChallengeReward()).toEqual({
      personalPoints: 15,
      groupBonusPoints: 38,
    });
    expect(calculateChallengeReward(2)).toEqual({
      personalPoints: 15,
      groupBonusPoints: 50,
    });
    expect(() => calculateChallengeReward(0)).toThrow(RangeError);
    expect(() => calculateChallengeReward(-1)).toThrow(RangeError);
  });

  it('calculates Calling Card escrow, acceptance, and refund deltas', () => {
    expect(calculateCallingCardTransfer('send')).toEqual({
      senderDelta: -5,
      recipientDelta: 0,
    });
    expect(calculateCallingCardTransfer('accept')).toEqual({
      senderDelta: 0,
      recipientDelta: 5,
    });
    expect(calculateCallingCardTransfer('decline')).toEqual({
      senderDelta: 5,
      recipientDelta: 0,
    });
  });
});
