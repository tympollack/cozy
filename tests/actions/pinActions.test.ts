import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getCreatorPinsDashboard,
  trackPinOutboundClick,
  signalPinRestockInterest,
} from '@/app/actions/pinActions';

const mockGetUser = vi.fn();
const mockRpc = vi.fn();
let mockPinRow: { id: string; post_id: string; user_id: string; url: string } | null = null;
let mockPostRow: { id: string; is_toxic: boolean } | null = null;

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
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            maybeSingle: vi.fn().mockImplementation(async () => {
              if (table === 'item_pins') return { data: mockPinRow, error: null };
              if (table === 'posts') return { data: mockPostRow, error: null };
              return { data: null, error: null };
            }),
          }),
        }),
      }),
      rpc: mockRpc,
    }),
  }),
}));

const PIN_UUID = '11111111-1111-1111-1111-111111111111';

describe('pinActions analytics and demand signals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.NEXT_PUBLIC_COZY_MOCK_MODE;
    mockGetUser.mockResolvedValue({ data: { user: { id: 'viewer-1' } }, error: null });
    mockPinRow = {
      id: PIN_UUID,
      post_id: 'post-1',
      user_id: 'creator-1',
      url: 'https://makerverse.com/items/lamp',
    };
    mockPostRow = { id: 'post-1', is_toxic: false };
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

  it('requires authentication and visible pin to increment click count', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: new Error('No user') });
    const unauth = await trackPinOutboundClick(PIN_UUID);
    expect(unauth.success).toBe(false);
    expect(mockRpc).not.toHaveBeenCalled();

    mockRpc.mockResolvedValue({ data: 15, error: null });
    const res = await trackPinOutboundClick(PIN_UUID);
    expect(res).toEqual({ success: true, count: 15 });
    expect(mockRpc).toHaveBeenCalledWith('increment_pin_metric', {
      p_pin_id: PIN_UUID,
      p_metric: 'click',
    });
  });

  it('requires authentication and Makerverse eligibility to signal restock interest', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: new Error('No user') });
    const unauth = await signalPinRestockInterest(PIN_UUID);
    expect(unauth.success).toBe(false);
    expect(mockRpc).not.toHaveBeenCalled();

    mockPinRow = {
      id: PIN_UUID,
      post_id: 'post-1',
      user_id: 'creator-1',
      url: 'https://example.com/non-makerverse-book',
    };
    const ineligible = await signalPinRestockInterest(PIN_UUID);
    expect(ineligible.success).toBe(false);
    expect(ineligible.error).toMatch(/Makerverse/i);
    expect(mockRpc).not.toHaveBeenCalled();

    mockPinRow = {
      id: PIN_UUID,
      post_id: 'post-1',
      user_id: 'creator-1',
      url: 'https://makerverse.com/items/lamp',
    };
    mockRpc.mockResolvedValue({ data: [{ recorded: true, demand_signal_count: 4 }], error: null });
    const valid = await signalPinRestockInterest(PIN_UUID);
    expect(valid).toEqual({ success: true, count: 4 });
    expect(mockRpc).toHaveBeenCalledWith('signal_pin_demand_once', {
      p_pin_id: PIN_UUID,
      p_user_id: 'viewer-1',
    });

    mockRpc.mockResolvedValue({ data: [{ recorded: false, demand_signal_count: 4 }], error: null });
    const duplicate = await signalPinRestockInterest(PIN_UUID);
    expect(duplicate).toEqual({ success: true, count: 4, error: 'already_signaled' });
  });
});
