import { describe, it, expect, vi, beforeEach } from 'vitest';
import { completeGroupChallenge, getGroupChallenges } from '@/app/actions/challengeActions';

const mockGetUser = vi.fn();
const mockScheduleHubBountyCompletion = vi.fn();
const mockRpc = vi.fn();

let mockMembership: { role: string } | null = null;
let mockPresetLookupRow: { id: string } | null = null;
let mockChallengeListRows: Array<Record<string, unknown>> = [];
let mockLastIsFilters: Array<[string, unknown]> = [];
let mockLastEqFilters: Array<[string, unknown]> = [];
let mockLastRange: [number, number] | null = null;

vi.mock('@/lib/services/hubBountyBridge', () => ({
  scheduleHubBountyCompletion: (...args: unknown[]) => mockScheduleHubBountyCompletion(...args),
}));

vi.mock('@/lib/supabase', () => ({
  createServerClient: async () => ({
    auth: { getUser: mockGetUser },
  }),
  createServiceClient: () => ({
    schema: () => ({
      rpc: (...args: unknown[]) => mockRpc(...args),
      from: (table: string) => ({
        select: () => {
          const filters: Array<[string, unknown]> = [];
          const isFilters: Array<[string, unknown]> = [];
          const chain = {
            eq: (col: string, val: unknown) => {
              filters.push([col, val]);
              mockLastEqFilters = filters;
              return chain;
            },
            is: (col: string, val: unknown) => {
              isFilters.push([col, val]);
              mockLastIsFilters = isFilters;
              return chain;
            },
            order: () => chain,
            range: (from: number, to: number) => {
              mockLastRange = [from, to];
              return Promise.resolve({ data: mockChallengeListRows, error: null });
            },
            maybeSingle: () => {
              if (table === 'group_members') {
                return Promise.resolve({ data: mockMembership, error: null });
              }
              if (table === 'group_challenges') {
                return Promise.resolve({ data: mockPresetLookupRow, error: null });
              }
              return Promise.resolve({ data: null, error: null });
            },
            single: () => {
              if (table === 'group_challenges') {
                return Promise.resolve({ data: mockPresetLookupRow, error: null });
              }
              return Promise.resolve({ data: null, error: null });
            },
          };
          return chain;
        },
        insert: () => ({
          select: () => ({
            single: () => Promise.resolve({ data: mockPresetLookupRow, error: null }),
          }),
        }),
      }),
    }),
  }),
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));

describe('completeGroupChallenge authorization & atomicity', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMembership = { role: 'member' };
    mockPresetLookupRow = null;
    mockChallengeListRows = [];
    mockLastIsFilters = [];
    mockLastEqFilters = [];
    mockLastRange = null;
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    mockRpc.mockResolvedValue({
      data: [
        {
          success: true,
          already_completed: false,
          new_personal_points: 65,
          new_group_points: 150,
          multiplier: 2,
          error_message: null,
        },
      ],
      error: null,
    });
  });

  it('rejects nonmembers without calling RPC or attesting to Hub', async () => {
    mockMembership = null;
    const res = await completeGroupChallenge('group-1', '11111111-1111-1111-1111-111111111111');
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/member/i);
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockScheduleHubBountyCompletion).not.toHaveBeenCalled();
  });

  it('rejects unknown or foreign-group challenges without attesting to Hub', async () => {
    mockRpc.mockResolvedValue({
      data: [
        {
          success: false,
          already_completed: false,
          new_personal_points: null,
          new_group_points: null,
          multiplier: null,
          error_message: 'Challenge not found for this group.',
        },
      ],
      error: null,
    });

    const res = await completeGroupChallenge('group-1', '22222222-2222-2222-2222-222222222222');
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/not found/i);
    expect(mockRpc).toHaveBeenCalledWith('complete_group_challenge', {
      p_group_id: 'group-1',
      p_user_id: 'user-1',
      p_challenge_id: '22222222-2222-2222-2222-222222222222',
    });
    expect(mockScheduleHubBountyCompletion).not.toHaveBeenCalled();
  });

  it('rejects duplicate completion from RPC without scheduling Hub attestation', async () => {
    mockRpc.mockResolvedValue({
      data: [
        {
          success: false,
          already_completed: true,
          new_personal_points: null,
          new_group_points: null,
          multiplier: 1.5,
          error_message: 'Challenge already completed by user.',
        },
      ],
      error: null,
    });

    const res = await completeGroupChallenge('group-1', '33333333-3333-3333-3333-333333333333');
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/already completed/i);
    expect(mockScheduleHubBountyCompletion).not.toHaveBeenCalled();
  });

  it('completes a valid member challenge atomically and schedules Hub attestation', async () => {
    const res = await completeGroupChallenge('group-1', '33333333-3333-3333-3333-333333333333');
    expect(res.success).toBe(true);
    expect(res.newPersonalPoints).toBe(65);
    expect(res.newGroupPoints).toBe(150);
    expect(mockRpc).toHaveBeenCalledWith('complete_group_challenge', {
      p_group_id: 'group-1',
      p_user_id: 'user-1',
      p_challenge_id: '33333333-3333-3333-3333-333333333333',
    });
    expect(mockScheduleHubBountyCompletion).toHaveBeenCalledTimes(1);
    expect(mockScheduleHubBountyCompletion).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        bountySlug: 'cozy-weekly-group-challenge',
        proofRef: '33333333-3333-3333-3333-333333333333',
      })
    );
  });

  it('resolves preset challenges by preset_key before calling atomic RPC', async () => {
    mockPresetLookupRow = { id: '44444444-4444-4444-4444-444444444444' };
    const res = await completeGroupChallenge('group-1', 'c1');
    expect(res.success).toBe(true);
    expect(mockLastEqFilters).toContainEqual(['preset_key', 'c1']);
    expect(mockRpc).toHaveBeenCalledWith('complete_group_challenge', {
      p_group_id: 'group-1',
      p_user_id: 'user-1',
      p_challenge_id: '44444444-4444-4444-4444-444444444444',
    });
  });

  it('paginates custom challenges excluding preset_key rows', async () => {
    mockChallengeListRows = [
      {
        id: 'ch-1',
        group_id: 'group-1',
        title: 'Custom 1',
        description: 'Desc 1',
        multiplier: 1.5,
        created_by: 'admin-1',
        created_at: '2026-12-28T00:00:00Z',
        completed_user_ids: ['user-1'],
        preset_key: null,
      },
      {
        id: 'ch-2',
        group_id: 'group-1',
        title: 'Custom 2',
        description: 'Desc 2',
        multiplier: 2.0,
        created_by: 'admin-1',
        created_at: '2026-12-27T00:00:00Z',
        completed_user_ids: [],
        preset_key: null,
      },
      {
        id: 'ch-3',
        group_id: 'group-1',
        title: 'Custom 3',
        description: 'Desc 3',
        multiplier: 1.25,
        created_by: 'admin-1',
        created_at: '2026-12-26T00:00:00Z',
        completed_user_ids: [],
        preset_key: null,
      },
    ];

    const page = await getGroupChallenges('group-1', 2, 2);
    expect(mockLastIsFilters).toContainEqual(['preset_key', null]);
    expect(mockLastRange).toEqual([2, 4]);
    expect(page.hasMore).toBe(true);
    expect(page.challenges).toHaveLength(2);
    expect(page.challenges[0].completedUserIds).toEqual(['user-1']);
    expect(page.challenges[0].presetKey).toBeNull();
  });
});
