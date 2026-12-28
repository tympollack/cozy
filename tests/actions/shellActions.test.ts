import { describe, it, expect, vi, beforeEach } from 'vitest';
import { unlockShellSlot } from '@/app/actions/shellActions';
import { DatabaseContractHarness } from '@/lib/databaseContracts';

const mockGetUser = vi.fn();
const mockRpc = vi.fn();
const mockRevalidatePath = vi.fn();

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

vi.mock('@/lib/supabase', () => ({
  createServerClient: async () => ({
    auth: { getUser: mockGetUser },
    schema: () => ({ rpc: mockRpc }),
  }),
}));

describe('shellActions.unlockShellSlot', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthenticated callers without calling RPC', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: new Error('No session') });
    const res = await unlockShellSlot();
    expect(res.success).toBe(false);
    expect(res.error).toBe('Authentication required.');
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('atomically unlocks slot #2 when user has 1 Expansion Token', async () => {
    const harness = new DatabaseContractHarness();
    harness.seedUser({
      id: 'user-1',
      email: 'u1@example.com',
      points: 50,
      role: 'user',
      unlocked_slots: 1,
      expansion_tokens: 1,
    });
    const client = harness.createClient({ role: 'authenticated', userId: 'user-1' });
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    mockRpc.mockImplementation(async (name: string, params: Record<string, unknown>) => ({
      data: await client.rpc(name, params),
      error: null,
    }));

    const res = await unlockShellSlot('/profile');
    expect(res).toEqual({
      success: true,
      unlockedSlots: 2,
      expansionTokens: 0,
    });
    expect(harness.users.get('user-1')?.unlocked_slots).toBe(2);
    expect(harness.users.get('user-1')?.expansion_tokens).toBe(0);
    expect(mockRevalidatePath).toHaveBeenCalledWith('/profile');
  });

  it('returns typed validation error and leaves DB unchanged when user has 0 tokens', async () => {
    const harness = new DatabaseContractHarness();
    harness.seedUser({
      id: 'user-1',
      email: 'u1@example.com',
      points: 50,
      role: 'user',
      unlocked_slots: 1,
      expansion_tokens: 0,
    });
    const client = harness.createClient({ role: 'authenticated', userId: 'user-1' });
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    mockRpc.mockImplementation(async (name: string, params: Record<string, unknown>) => ({
      data: await client.rpc(name, params),
      error: null,
    }));

    const res = await unlockShellSlot();
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/Expansion Token/i);
    expect(harness.users.get('user-1')?.unlocked_slots).toBe(1);
    expect(harness.users.get('user-1')?.expansion_tokens).toBe(0);
  });

  it('enforces max 4 unlocked slots', async () => {
    const harness = new DatabaseContractHarness();
    harness.seedUser({
      id: 'user-1',
      email: 'u1@example.com',
      points: 50,
      role: 'user',
      unlocked_slots: 4,
      expansion_tokens: 3,
    });
    const client = harness.createClient({ role: 'authenticated', userId: 'user-1' });
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    mockRpc.mockImplementation(async (name: string, params: Record<string, unknown>) => ({
      data: await client.rpc(name, params),
      error: null,
    }));

    const res = await unlockShellSlot();
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/already unlocked/i);
    expect(harness.users.get('user-1')?.expansion_tokens).toBe(3);
  });

  it('unlocks room #3 at Cottage tier even when saved unlocked_slots is 1, and room #4 promotes to Estate', async () => {
    const harness = new DatabaseContractHarness();
    harness.seedUser({
      id: 'user-cottage',
      email: 'cottage@example.com',
      points: 100,
      role: 'user',
      expansion_tier: 2,
      unlocked_slots: 1,
      expansion_tokens: 2,
    });
    const client = harness.createClient({ role: 'authenticated', userId: 'user-cottage' });
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-cottage' } }, error: null });
    mockRpc.mockImplementation(async (name: string, params: Record<string, unknown>) => ({
      data: await client.rpc(name, params),
      error: null,
    }));

    const first = await unlockShellSlot('/profile');
    expect(first).toEqual({
      success: true,
      unlockedSlots: 3,
      expansionTokens: 1,
    });
    expect(harness.users.get('user-cottage')?.unlocked_slots).toBe(3);
    expect(harness.users.get('user-cottage')?.expansion_tier).toBe(2);
    expect(harness.users.get('user-cottage')?.expansion_tokens).toBe(1);

    const second = await unlockShellSlot('/profile');
    expect(second).toEqual({
      success: true,
      unlockedSlots: 4,
      expansionTokens: 0,
    });
    expect(harness.users.get('user-cottage')?.unlocked_slots).toBe(4);
    expect(harness.users.get('user-cottage')?.expansion_tier).toBe(3);
    expect(harness.users.get('user-cottage')?.expansion_tokens).toBe(0);

    // Existing Estate-tier users with tokens left are not charged
    harness.users.get('user-cottage')!.expansion_tokens = 1;
    const third = await unlockShellSlot('/profile');
    expect(third.success).toBe(false);
    expect(third.error).toMatch(/already unlocked/i);
    expect(harness.users.get('user-cottage')?.expansion_tokens).toBe(1);
  });
});
