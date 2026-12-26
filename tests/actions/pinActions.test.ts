import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getCreatorPinsDashboard,
  trackPinOutboundClick,
  signalPinRestockInterest,
} from '@/app/actions/pinActions';

const mockGetUser = vi.fn();
const mockRpc = vi.fn();

vi.mock('@/lib/supabase', () => ({
  createServerClient: async () => ({
    auth: { getUser: mockGetUser },
    schema: () => ({
      from: () => ({
        select: () => ({
          eq: () => ({
            order: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        }),
      }),
    }),
  }),
  createServiceClient: () => ({
    schema: () => ({
      rpc: mockRpc,
    }),
  }),
}));

describe('pinActions analytics and demand signals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.NEXT_PUBLIC_COZY_MOCK_MODE;
    mockGetUser.mockResolvedValue({ data: { user: { id: 'creator-1' } }, error: null });
  });

  it('returns mock fixtures when NEXT_PUBLIC_COZY_MOCK_MODE=true', async () => {
    process.env.NEXT_PUBLIC_COZY_MOCK_MODE = 'true';
    const data = await getCreatorPinsDashboard();
    expect(data.isMockData).toBe(true);
    expect(data.totalPins).toBe(3);
  });

  it('returns empty zero-state when user has 0 pins in DB', async () => {
    const data = await getCreatorPinsDashboard();
    expect(data.totalPins).toBe(0);
    expect(data.totalClicks).toBe(0);
    expect(data.totalDemandSignals).toBe(0);
    expect(data.pins).toEqual([]);
  });

  it('increments click count atomically via RPC', async () => {
    mockRpc.mockResolvedValue({ data: 15, error: null });
    const res = await trackPinOutboundClick('pin-1');
    expect(res).toEqual({ success: true, count: 15 });
    expect(mockRpc).toHaveBeenCalledWith('increment_pin_metric', {
      p_pin_id: 'pin-1',
      p_metric: 'click',
    });
  });

  it('requires authentication to signal restock interest', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: new Error('No user') });
    const res = await signalPinRestockInterest('pin-1');
    expect(res.success).toBe(false);
    expect(mockRpc).not.toHaveBeenCalled();
  });
});
