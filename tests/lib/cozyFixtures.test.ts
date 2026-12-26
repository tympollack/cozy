import { describe, it, expect, vi, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import {
  COZY_MOCK_SNAPSHOT,
  MOCK_GROUPS,
  MOCK_POSTS,
  MOCK_TRANSACTIONS,
  MOCK_USERS,
  validateMockFixtures,
} from '@/lib/mock/cozyFixtures';

const mockCreateServerClient = vi.fn<() => unknown>(() => {
  throw new Error('Supabase must not be called in mock mode');
});

vi.mock('@/lib/supabase', () => ({
  createServerClient: () => mockCreateServerClient(),
  createServiceClient: () => {
    throw new Error('Service client must not be called in mock mode');
  },
}));

describe('cozyFixtures mock sandbox', () => {
  const origMockMode = process.env.NEXT_PUBLIC_COZY_MOCK_MODE;
  const origServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const origAdminKey = process.env.ADMIN_API_KEY;

  afterEach(() => {
    if (origMockMode === undefined) delete process.env.NEXT_PUBLIC_COZY_MOCK_MODE;
    else process.env.NEXT_PUBLIC_COZY_MOCK_MODE = origMockMode;
    if (origServiceKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = origServiceKey;
    if (origAdminKey === undefined) delete process.env.ADMIN_API_KEY;
    else process.env.ADMIN_API_KEY = origAdminKey;
    mockCreateServerClient.mockReset();
    mockCreateServerClient.mockImplementation(() => {
      throw new Error('Supabase must not be called in mock mode');
    });
  });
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

  it('serves seeded posts from getFeed and groups from getMyGroups without calling Supabase in mock mode', async () => {
    process.env.NEXT_PUBLIC_COZY_MOCK_MODE = 'true';
    const { getFeed } = await import('@/app/actions/postActions');
    const { getMyGroups } = await import('@/app/actions/groupActions');

    const feed = await getFeed();
    expect(feed.posts).toHaveLength(4);
    expect(feed.nextCursor).toBeNull();

    const groups = await getMyGroups();
    expect(groups).toHaveLength(2);
    expect(groups[0].group.name).toBe('Cedar Porch Household');
    expect(groups[1].group.name).toBe('Mossy Hearth Village');
    expect(mockCreateServerClient).not.toHaveBeenCalled();
  });

  it('rejects mock/placeholder SUPABASE_SERVICE_ROLE_KEY on POST /api/maps', async () => {
    process.env.NEXT_PUBLIC_COZY_MOCK_MODE = 'false';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-role-key-not-a-secret';
    delete process.env.ADMIN_API_KEY;
    mockCreateServerClient.mockImplementation(() => ({
      auth: {
        getUser: async () => ({ data: { user: null }, error: null }),
      },
    }));

    const { POST } = await import('@/app/api/maps/route');
    const req = new NextRequest('http://localhost:3000/api/maps', {
      method: 'POST',
      headers: { Authorization: 'Bearer mock-service-role-key-not-a-secret' },
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });
});
