import { describe, it, expect } from 'vitest';
import {
  COZY_MOCK_SNAPSHOT,
  MOCK_GROUPS,
  MOCK_POSTS,
  MOCK_TRANSACTIONS,
  MOCK_USERS,
  validateMockFixtures,
} from '@/lib/mock/cozyFixtures';

describe('cozyFixtures mock sandbox', () => {
  it('validates the default deterministic snapshot cleanly', () => {
    const result = validateMockFixtures(COZY_MOCK_SNAPSHOT);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('includes Sunshine, Cozy (neutral), and Raincloud users', () => {
    expect(MOCK_USERS).toHaveLength(3);
    const vibes = MOCK_USERS.map((u) => u.vibe_status);
    expect(vibes).toContain('sunshine');
    expect(vibes).toContain('neutral');
    expect(vibes).toContain('raincloud');
  });

  it('includes 1 Household pool and 1 Village pool', () => {
    expect(MOCK_GROUPS.filter((g) => g.type === 'household')).toHaveLength(1);
    expect(MOCK_GROUPS.filter((g) => g.type === 'village')).toHaveLength(1);
  });

  it('includes 4 Light/Dark room posts with stickers and Geohash-4 hashes only', () => {
    expect(MOCK_POSTS).toHaveLength(4);
    for (const post of MOCK_POSTS) {
      expect(post.light_img_url).toBeTruthy();
      expect(post.dark_img_url).toBeTruthy();
      expect(post.obfuscated_location_hash).toHaveLength(4);
      expect(post.stickers.length).toBeGreaterThan(0);
      expect('exact_lat' in post).toBe(false);
      expect('exact_lng' in post).toBe(false);
      expect('postcard_pin' in post).toBe(false);
    }
  });

  it('includes sample ledger transactions', () => {
    expect(MOCK_TRANSACTIONS.length).toBeGreaterThan(0);
  });

  it('rejects snapshots missing required fixtures or exposing raw GPS', () => {
    const badSnapshot = {
      ...COZY_MOCK_SNAPSHOT,
      users: [MOCK_USERS[0]],
      groups: [],
      posts: [
        {
          ...MOCK_POSTS[0],
          obfuscated_location_hash: 'dr5regw',
          exact_lat: 40.7128,
        } as typeof MOCK_POSTS[number],
      ],
      transactions: [],
    };
    const result = validateMockFixtures(badSnapshot);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(4);
  });
});
