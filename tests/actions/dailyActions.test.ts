import { describe, it, expect, vi, beforeEach } from 'vitest';
import { checkDailyResetStatus, submitDailySpaceReset } from '@/app/actions/dailyActions';

const mockGetUser = vi.fn();
const mockRpc = vi.fn();
const mockRecordTransaction = vi.fn();
const mockScheduleHubBountyCompletion = vi.fn();

// Mock Supabase, Ledger & Hub Bounty Bridge
vi.mock('@/app/actions/ledgerActions', () => ({
  recordPointTransaction: (...args: unknown[]) => mockRecordTransaction(...args),
}));

vi.mock('@/lib/services/hubBountyBridge', () => ({
  scheduleHubBountyCompletion: (...args: unknown[]) => mockScheduleHubBountyCompletion(...args),
}));

let mockPostsTable: Array<Record<string, unknown>> = [];
let mockUsersTable: Record<string, { points: number }> = {};
let mockGroupsTable: Record<string, { pooled_points: number }> = {};
let mockGroupMembersTable: Array<{ user_id: string; group_id: string }> = [];
let mockTransactionsTable: Array<{ id: string; user_id: string; transaction_type: string; created_at?: string }> = [];
let mockNotificationsTable: Array<{ id: string; user_id: string; type: string; is_read: boolean; metadata: any; created_at?: string }> = [];
const mockServiceRpc = vi.fn();

vi.mock('@/lib/supabase', () => ({
  createServerClient: async () => ({
    auth: {
      getUser: mockGetUser,
    },
    schema: () => ({
      rpc: (...args: unknown[]) => mockRpc(...args),
    }),
  }),
  createServiceClient: () => ({
    schema: () => ({
      rpc: (...args: unknown[]) => mockServiceRpc(...args),
      from: (tableName: string) => ({
        select: (cols: string) => ({
          eq: (col1: string, val1: unknown) => ({
            gte: () => {
              const res = {
                data: mockPostsTable.filter((p) => p[col1] === val1),
                error: null,
              };
              return {
                order: () => Promise.resolve(res),
                eq: (col2: string, val2: unknown) =>
                  Promise.resolve({
                    data: mockPostsTable.filter((p) => p[col1] === val1 && p[col2] === val2),
                    error: null,
                  }),
                then: (resolve: (val: unknown) => void) => Promise.resolve(res).then(resolve),
              };
            },
            eq: (col2: string, val2: unknown) => {
              if (tableName === 'notifications') {
                return {
                  gte: () => Promise.resolve({
                    data: mockNotificationsTable.filter((n) => (n as any)[col1] === val1 && (n as any)[col2] === val2),
                    error: null,
                  }),
                };
              }
              if (tableName === 'transactions') {
                return {
                  gte: () => ({
                    limit: () => Promise.resolve({
                      data: mockTransactionsTable.filter((t) => t.user_id === val1 && t.transaction_type === val2),
                      error: null,
                    }),
                  }),
                };
              }
              return {
                maybeSingle: () => {
                  const found = mockPostsTable.find((p) => p[col1] === val1 && p[col2] === val2);
                  return Promise.resolve({ data: found || null, error: null });
                },
              };
            },
            single: () => {
              if (tableName === 'users') {
                const user = mockUsersTable[val1 as string];
                return Promise.resolve({ data: user ? { points: user.points } : null, error: user ? null : { message: 'User not found' } });
              }
              if (tableName === 'groups') {
                const group = mockGroupsTable[val1 as string];
                return Promise.resolve({ data: group ? { pooled_points: group.pooled_points } : null, error: null });
              }
              return Promise.resolve({ data: null, error: null });
            },
            limit: () => {
              if (tableName === 'group_members') {
                return Promise.resolve({
                  data: mockGroupMembersTable.filter((m) => m.user_id === val1),
                  error: null,
                });
              }
              return Promise.resolve({ data: [], error: null });
            },
            then: (resolve: (val: unknown) => void) => {
              if (tableName === 'group_members') {
                return Promise.resolve({
                  data: mockGroupMembersTable.filter((m) => m.user_id === val1),
                  error: null,
                }).then(resolve);
              }
              return Promise.resolve({ data: [], error: null }).then(resolve);
            },
          }),
        }),
        update: (data: Record<string, unknown>) => ({
          eq: (col: string, val: string) => {
            if (tableName === 'users' && data.points !== undefined) {
              if (mockUsersTable[val]) {
                mockUsersTable[val].points = data.points as number;
              } else {
                mockUsersTable[val] = { points: data.points as number };
              }
            }
            if (tableName === 'groups' && data.pooled_points !== undefined) {
              if (mockGroupsTable[val]) {
                mockGroupsTable[val].pooled_points = data.pooled_points as number;
              } else {
                mockGroupsTable[val] = { pooled_points: data.pooled_points as number };
              }
            }
            if (tableName === 'notifications') {
              const notif = mockNotificationsTable.find((n) => (n as any)[col] === val);
              if (notif) {
                Object.assign(notif, data);
              }
            }
            return Promise.resolve({ data: null, error: null });
          },
        }),
      }),
    }),
  }),
}));

describe('Daily Task & Habit Engine (dailyActions.ts)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPostsTable = [];
    mockNotificationsTable = [];
    mockUsersTable = { 'user-123': { points: 100 } };
    mockGroupsTable = { 'group-abc': { pooled_points: 200 } };
    mockGroupMembersTable = [{ user_id: 'user-123', group_id: 'group-abc' }];
    mockTransactionsTable = [];
    mockRecordTransaction.mockResolvedValue(true);
    mockScheduleHubBountyCompletion.mockReset();
    mockServiceRpc.mockReset();
    mockServiceRpc.mockResolvedValue({ data: [{ awarded: true, expansion_tokens: 1 }], error: null });
    mockRpc.mockResolvedValue({ data: { personal_points: 125, groups_updated: 1 }, error: null });
  });

  describe('checkDailyResetStatus', () => {
    it('returns error when user is unauthenticated', async () => {
      mockGetUser.mockResolvedValue({ data: { user: null }, error: new Error('Auth error') });
      const result = await checkDailyResetStatus();
      expect(result.success).toBe(false);
      expect(result.error).toMatch(/Authentication required/i);
    });

    it('returns hasResetToday = false when no posts submitted today', async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } }, error: null });
      mockPostsTable = [];

      const result = await checkDailyResetStatus();
      expect(result.success).toBe(true);
      expect(result.hasResetToday).toBe(false);
      expect(result.hasLight).toBe(false);
      expect(result.hasDark).toBe(false);
      expect(result.isDualMode).toBe(false);
    });

    it('identifies single light room post submitted today', async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } }, error: null });
      mockPostsTable = [
        {
          id: 'post-1',
          user_id: 'user-123',
          light_img_url: 'https://r2.cozy.dev/light-1.webp',
          dark_img_url: null,
          created_at: new Date().toISOString(),
        },
      ];

      const result = await checkDailyResetStatus();
      expect(result.success).toBe(true);
      expect(result.hasResetToday).toBe(true);
      expect(result.hasLight).toBe(true);
      expect(result.hasDark).toBe(false);
      expect(result.isDualMode).toBe(false);
      expect(result.latestPost?.id).toBe('post-1');
    });

    it('identifies dual mode post submitted today (Light & Dark)', async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } }, error: null });
      mockPostsTable = [
        {
          id: 'post-dual',
          user_id: 'user-123',
          light_img_url: 'https://r2.cozy.dev/light-dual.webp',
          dark_img_url: 'https://r2.cozy.dev/dark-dual.webp',
          created_at: new Date().toISOString(),
        },
      ];

      const result = await checkDailyResetStatus();
      expect(result.success).toBe(true);
      expect(result.hasResetToday).toBe(true);
      expect(result.hasLight).toBe(true);
      expect(result.hasDark).toBe(true);
      expect(result.isDualMode).toBe(true);
      expect(result.latestPost?.id).toBe('post-dual');
    });
  });

  describe('submitDailySpaceReset', () => {
    it('returns error when caller is unauthenticated', async () => {
      mockGetUser.mockResolvedValue({ data: { user: null }, error: new Error('Auth error') });
      const result = await submitDailySpaceReset('post-1');
      expect(result.success).toBe(false);
      expect(result.error).toMatch(/Authentication required/i);
    });

    it('returns error when post is not found or owned by someone else', async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } }, error: null });
      mockPostsTable = []; // Not found

      const result = await submitDailySpaceReset('non-existent-post');
      expect(result.success).toBe(false);
      expect(result.error).toMatch(/Post not found or unauthorized/i);
    });

    it('rejects space posts created on previous days', async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } }, error: null });
      const yesterday = new Date(Date.now() - 86400000 * 2).toISOString();
      mockPostsTable = [
        {
          id: 'post-old',
          user_id: 'user-123',
          light_img_url: 'https://r2.cozy.dev/light-old.webp',
          dark_img_url: null,
          created_at: yesterday,
        },
      ];

      const result = await submitDailySpaceReset('post-old');
      expect(result.success).toBe(false);
      expect(result.error).toMatch(/Daily space reset requires a space uploaded today/i);
    });

    it('rejects duplicate redemption when daily reset already claimed today', async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } }, error: null });
      mockPostsTable = [
        {
          id: 'post-today',
          user_id: 'user-123',
          light_img_url: 'https://r2.cozy.dev/light.webp',
          dark_img_url: null,
          created_at: new Date().toISOString(),
        },
      ];
      // Seed existing transaction
      mockTransactionsTable = [{ id: 'tx-1', user_id: 'user-123', transaction_type: 'daily_space_reset' }];

      const result = await submitDailySpaceReset('post-today');
      expect(result.success).toBe(false);
      expect(result.error).toMatch(/Daily space reset already claimed for today/i);
    });

    it('awards +25 points for single mode upload and updates ledger', async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } }, error: null });
      mockPostsTable = [
        {
          id: 'post-single',
          user_id: 'user-123',
          light_img_url: 'https://r2.cozy.dev/light.webp',
          dark_img_url: null,
          created_at: new Date().toISOString(),
        },
      ];

      const result = await submitDailySpaceReset('post-single');
      expect(result.success).toBe(true);
      expect(result.pointsAwarded).toBe(25);
      expect(result.isDualMode).toBe(false);
      expect(result.newPersonalPoints).toBe(125);
      expect(mockRecordTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-123',
          amount: 25,
          transactionType: 'daily_space_reset',
        })
      );
      expect(mockScheduleHubBountyCompletion).not.toHaveBeenCalled();
    });

    it('awards +50 points for dual mode upload (Light & Dark) and updates balances', async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } }, error: null });
      mockPostsTable = [
        {
          id: 'post-dual',
          user_id: 'user-123',
          light_img_url: 'https://r2.cozy.dev/light.webp',
          dark_img_url: 'https://r2.cozy.dev/dark.webp',
          created_at: new Date().toISOString(),
        },
      ];

      const result = await submitDailySpaceReset('post-dual');
      expect(result.success).toBe(true);
      expect(result.pointsAwarded).toBe(50);
      expect(result.isDualMode).toBe(true);
      expect(result.newPersonalPoints).toBe(150);
      expect(mockRecordTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-123',
          amount: 50,
          transactionType: 'daily_space_reset',
        })
      );
      expect(mockScheduleHubBountyCompletion).toHaveBeenCalledTimes(1);
      expect(mockScheduleHubBountyCompletion).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-123',
          bountySlug: 'cozy-daily-dual-reset',
          proofRef: 'post-dual',
          idempotencyKey: expect.stringMatching(/^cozy-daily-dual-reset:user-123:\d{4}-\d{2}-\d{2}$/),
        })
      );
    });

    it('resolves active daily_task notifications for today to completed and is_read = true', async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } }, error: null });
      mockPostsTable = [
        {
          id: 'post-with-notif',
          user_id: 'user-123',
          light_img_url: 'https://cozy.dev/light.jpg',
          dark_img_url: null,
          created_at: new Date().toISOString(),
        },
      ];
      mockNotificationsTable = [
        {
          id: 'notif-active-today',
          user_id: 'user-123',
          type: 'daily_task',
          is_read: false,
          created_at: new Date().toISOString(),
          metadata: { action_url: '/camera' },
        },
      ];

      const res = await submitDailySpaceReset('post-with-notif');
      expect(res.success).toBe(true);
      expect(mockNotificationsTable[0].is_read).toBe(true);
      expect(mockNotificationsTable[0].metadata.status).toBe('completed');
    });

    it('resolves daily task for second post even when daily space reset reward was already claimed today', async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } }, error: null });
      // Simulate that morning upload already created a daily_space_reset transaction today
      mockTransactionsTable = [
        {
          id: 'tx-morning',
          user_id: 'user-123',
          transaction_type: 'daily_space_reset',
          created_at: new Date().toISOString(),
        },
      ];
      // Evening post (dark capture)
      mockPostsTable = [
        {
          id: 'post-evening-dark',
          user_id: 'user-123',
          light_img_url: null,
          dark_img_url: 'https://cozy.dev/dark.jpg',
          created_at: new Date().toISOString(),
        },
      ];
      mockNotificationsTable = [
        {
          id: 'notif-evening-dark',
          user_id: 'user-123',
          type: 'daily_task',
          is_read: false,
          created_at: new Date().toISOString(),
          metadata: { target_phase: 'dark', action_url: '/camera' },
        },
      ];

      const res = await submitDailySpaceReset('post-evening-dark');
      // Reward is rejected due to idempotency
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/already claimed/i);
      // But the evening task notification is still marked completed and read!
      expect(mockNotificationsTable[0].is_read).toBe(true);
      expect(mockNotificationsTable[0].metadata.status).toBe('completed');
    });

    it('reports expansionTokenError when award_expansion_token_idempotent fails without writing bogus pending ledger row', async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } }, error: null });
      mockServiceRpc.mockResolvedValue({ data: null, error: { message: 'rpc offline' } });
      mockPostsTable = [
        {
          id: 'post-dual-token-fail',
          user_id: 'user-123',
          light_img_url: 'https://r2.cozy.dev/light.webp',
          dark_img_url: 'https://r2.cozy.dev/dark.webp',
          created_at: new Date().toISOString(),
        },
      ];

      const res = await submitDailySpaceReset('post-dual-token-fail');
      expect(res.success).toBe(true);
      expect(res.expansionTokenAwarded).toBe(false);
      expect(res.expansionTokenError).toContain('rpc offline');
      expect(mockRecordTransaction).not.toHaveBeenCalledWith(
        expect.objectContaining({ transactionType: 'expansion_token_pending' })
      );
    });

    it('awards idempotent dual rewards even when a single-photo reset already claimed base points today', async () => {
      mockGetUser.mockResolvedValue({ data: { user: { id: 'user-123' } }, error: null });
      mockTransactionsTable = [
        {
          id: 'tx-morning-single',
          user_id: 'user-123',
          transaction_type: 'daily_space_reset',
          created_at: new Date().toISOString(),
        },
      ];
      mockPostsTable = [
        {
          id: 'post-evening-dual',
          user_id: 'user-123',
          light_img_url: 'https://r2.cozy.dev/light.webp',
          dark_img_url: 'https://r2.cozy.dev/dark.webp',
          created_at: new Date().toISOString(),
        },
      ];

      const res = await submitDailySpaceReset('post-evening-dual');
      expect(res.success).toBe(false);
      expect(res.isDualMode).toBe(true);
      expect(res.expansionTokenAwarded).toBe(true);
      expect(mockServiceRpc).toHaveBeenCalledWith(
        'award_expansion_token_idempotent',
        expect.objectContaining({
          p_user_id: 'user-123',
          p_idempotency_key: expect.stringMatching(/^daily_dual_reset:\d{4}-\d{2}-\d{2}$/),
          p_amount: 1,
        })
      );
      expect(mockScheduleHubBountyCompletion).toHaveBeenCalledTimes(1);
    });
  });
});
