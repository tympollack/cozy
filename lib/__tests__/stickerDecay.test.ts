import { describe, it, expect } from 'vitest';
import {
  DEFAULT_STICKER_DECAY_DAYS,
  STICKER_OPACITY_FLOOR,
  calcReupCost,
  calcStickerOpacity,
} from '@/lib/stickerMath';

const MS_PER_DAY = 1000 * 60 * 60 * 24;

describe('stickerMath (20-day decay & re-up pricing)', () => {
  const baseTime = Date.parse('2026-12-01T12:00:00.000Z');
  const baseIso = new Date(baseTime).toISOString();
  const decayRateFor20Days = 1 / DEFAULT_STICKER_DECAY_DAYS; // 0.05/day

  it('decays linearly across 20 days and clamps at the 0.20 ghost floor', () => {
    expect(calcStickerOpacity(baseIso, decayRateFor20Days, baseTime)).toBeCloseTo(1.0, 5);
    expect(calcStickerOpacity(baseIso, decayRateFor20Days, baseTime + 10 * MS_PER_DAY)).toBeCloseTo(0.5, 5);
    expect(calcStickerOpacity(baseIso, decayRateFor20Days, baseTime + 16 * MS_PER_DAY)).toBeCloseTo(0.2, 5);
    expect(calcStickerOpacity(baseIso, decayRateFor20Days, baseTime + 20 * MS_PER_DAY)).toBe(STICKER_OPACITY_FLOOR);
    expect(calcStickerOpacity(baseIso, decayRateFor20Days, baseTime + 45 * MS_PER_DAY)).toBe(STICKER_OPACITY_FLOOR);
  });

  it('clamps future timestamps to 1.0 instead of exceeding full opacity', () => {
    expect(calcStickerOpacity(baseIso, decayRateFor20Days, baseTime - 3 * MS_PER_DAY)).toBe(1.0);
  });

  it('resets opacity back to 1.0 when re-upped with a fresh timestamp', () => {
    const day18 = baseTime + 18 * MS_PER_DAY;
    expect(calcStickerOpacity(baseIso, decayRateFor20Days, day18)).toBe(STICKER_OPACITY_FLOOR);

    const reupIso = new Date(day18).toISOString();
    expect(calcStickerOpacity(reupIso, decayRateFor20Days, day18)).toBe(1.0);
    expect(calcStickerOpacity(reupIso, decayRateFor20Days, day18 + 10 * MS_PER_DAY)).toBeCloseTo(0.5, 5);
  });

  it('uses Date.now() by default when nowMs is omitted', () => {
    const recentIso = new Date().toISOString();
    const opacity = calcStickerOpacity(recentIso, decayRateFor20Days);
    expect(opacity).toBeGreaterThan(0.99);
    expect(opacity).toBeLessThanOrEqual(1.0);
  });

  it('computes proportional discounted re-up costs with a minimum of 1 point', () => {
    expect(calcReupCost(20, 1.0)).toBe(20);
    expect(calcReupCost(20, 0.5)).toBe(10);
    expect(calcReupCost(20, STICKER_OPACITY_FLOOR)).toBe(4);
    expect(calcReupCost(3, STICKER_OPACITY_FLOOR)).toBe(1);
    expect(calcReupCost(0, 0.5)).toBe(1);
  });
});
