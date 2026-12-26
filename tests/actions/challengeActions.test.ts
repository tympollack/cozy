import { describe, it, expect, vi, beforeEach } from 'vitest';
import { completeGroupChallenge } from '@/app/actions/challengeActions';

const mockGetUser = vi.fn();
const mockScheduleHubBountyCompletion = vi.fn();
const mockRecordTransaction = vi.fn();

let mockMembership: { role: string } | null = null;
let mockChallenge: { id: string; group_id: string; multiplier: number; completed_user_ids: string[] } | null = null;
let mockLastChallengeFilters: Array<[string, unknown]> = [];

vi.mock('@/app/actions/ledgerActions', () => ({
  recordPointTransaction: (...args: unknown[]) => mockRecordTransaction(...args),
}));

vi.mock('@/lib/services/hubBountyBridge', () => ({
  scheduleHubBountyCompletion: (...args: unknown[]) => mockScheduleHubBountyCompletion(...args),
}));

vi.mock('@/lib/supabase', () => ({
  createServerClient: async () => ({
    auth: { getUser: mockGetUser },
  }),
  createServiceClient: () => ({
    schema: () => ({
      from: (table: string) => ({
        select: () => {
          const filters: Array<[string, unknown]> = [];
          const chain = {
            eq: (col: string, val: unknown) => {
              filters.push([col, val]);
              return chain;
            },
            maybeSingle: () => {
              if (table === 'group_members') {
                return Promise.resolve({ data: mockMembership, error: null });
              }
              if (table === 'group_challenges') {
                mockLastChallengeFilters = filters;
                const matchesAll =
                  mockChallenge &&
                  filters.every(([col, val]) => (mockChallenge as Record<string, unknown>)[col] === val);
                return Promise.resolve({ data: matchesAll ? mockChallenge : null, error: null });
              }
              return Promise.resolve({ data: null, error: null });
            },
            single: () => {
              if (table === 'users') return Promise.resolve({ data: { points: 50 }, error: null });
              if (table === 'groups') return Promise.resolve({ data: { pooled_points: 100 }, error: null });
              return Promise.resolve({ data: null, error: null });
            },
          };
          return chain;
        },
        update: () => ({
          eq: () => Promise.resolve({ data: null, error: null }),
        }),
        insert: () => Promise.resolve({ data: null, error: null }),
      }),
    }),
  }),
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));

describe('completeGroupChallenge authorization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMembership = { role: 'member' };
    mockChallenge = null;
    mockLastChallengeFilters = [];
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    mockRecordTransaction.mockResolvedValue(true);
  });

  it('rejects nonmembers without awarding points or attesting to Hub', async () => {
    mockMembership = null;
    const res = await completeGroupChallenge('group-1', '11111111-1111-1111-1111-111111111111');
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/member/i);
    expect(mockRecordTransaction).not.toHaveBeenCalled();
    expect(mockScheduleHubBountyCompletion).not.toHaveBeenCalled();
  });

  it('rejects unknown or foreign-group challenges without attesting to Hub', async () => {
    mockChallenge = {
      id: '22222222-2222-2222-2222-222222222222',
      group_id: 'other-group',
      multiplier: 2,
      completed_user_ids: [],
    };
    const res = await completeGroupChallenge('group-1', '22222222-2222-2222-2222-222222222222');
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/not found/i);
    expect(mockLastChallengeFilters).toContainEqual(['group_id', 'group-1']);
    expect(mockRecordTransaction).not.toHaveBeenCalled();
    expect(mockScheduleHubBountyCompletion).not.toHaveBeenCalled();
  });

  it('completes a valid member challenge and schedules Hub attestation via after()', async () => {
    mockChallenge = {
      id: '33333333-3333-3333-3333-333333333333',
      group_id: 'group-1',
      multiplier: 2,
      completed_user_ids: [],
    };
    const res = await completeGroupChallenge('group-1', '33333333-3333-3333-3333-333333333333');
    expect(res.success).toBe(true);
    expect(res.newPersonalPoints).toBe(65);
    expect(res.newGroupPoints).toBe(150);
    expect(mockScheduleHubBountyCompletion).toHaveBeenCalledTimes(1);
    expect(mockScheduleHubBountyCompletion).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        bountySlug: 'cozy-weekly-group-challenge',
        proofRef: '33333333-3333-3333-3333-333333333333',
      })
    );
  });
});
