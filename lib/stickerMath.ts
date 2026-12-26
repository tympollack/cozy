/**
 * Sticker decay math — pure functions, safe to import in both
 * Server Actions and Client Components.
 *
 * Kept in lib/ (not app/actions/) so it carries no 'use server' constraint.
 */

export const STICKER_OPACITY_FLOOR = 0.2;
export const DEFAULT_STICKER_DECAY_DAYS = 20;

/**
 * Calculates the current CSS opacity of a sticker based on how much time
 * has passed since its last Re-Up.
 *
 * Formula: 1.0 - (daysSinceReup × decayRatePerDay)
 * Range:   clamped to [STICKER_OPACITY_FLOOR, 1.0]
 */
export function calcStickerOpacity(
  lastReupAt: string,
  decayRatePerDay: number,
  nowMs: number = Date.now()
): number {
  const msPerDay = 1000 * 60 * 60 * 24;
  const daysSince = (nowMs - new Date(lastReupAt).getTime()) / msPerDay;
  const raw = 1.0 - daysSince * decayRatePerDay;
  return Math.min(1.0, Math.max(raw, STICKER_OPACITY_FLOOR));
}

/**
 * Returns the discounted Re-Up cost.
 *
 * Discount is proportional to how much opacity has been lost:
 *   e.g. sticker at 50% opacity (50% gone) → 50% discount → 50% of originalCost.
 * Always costs at least 1 point.
 */
export function calcReupCost(
  originalCost: number,
  currentOpacity: number
): number {
  const decayFraction = 1.0 - currentOpacity; // 0 (full) → 0.8 (ghost floor)
  const discountedCost = Math.ceil(originalCost * (1 - decayFraction));
  return Math.max(discountedCost, 1);
}
