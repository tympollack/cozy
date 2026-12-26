import { describe, it, expect, vi, beforeEach } from 'vitest';
import { sendCallingCard, respondCallingCard } from '@/app/actions/neighborActions';

const mockGetUser = vi.fn();
const mockRpc = vi.fn();
const mockMaybeSingle = vi.fn();
const mockInsertNote = vi.fn();
const mockRecordTx = vi.fn();

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

vi.mock('@/app/actions/ledgerActions', () => ({
  recordPointTransaction: (...args: unknown[]) => mockRecordTx(...args),
}));

vi.mock('@/lib/supabase', () => ({
  createServerClient: async () => ({
    auth: { getUser: mockGetUser },
    schema: () => ({
      rpc: mockRpc,
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: mockMaybeSingle,
          }),
        }),
      }),
    }),
  }),
  createServiceClient: () => ({
    schema: () => ({
      from: () => ({
        insert: mockInsertNote,
      }),
    }),
  }),
}));

describe('neighborActions (5-point Calling Cards)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: 'sender-1' } }, error: null });
    mockInsertNote.mockResolvedValue({ error: null });
    mockRecordTx.mockResolvedValue(undefined);
  });

  it('prevents users with fewer than 5 points from sending Calling Cards', async () => {
    mockMaybeSingle.mockResolvedValue({ data: { points: 4, display_name: 'Fern' }, error: null });

    const res = await sendCallingCard('recipient-2', 'Hello neighbor!');
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/at least 5 points/i);
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockInsertNote).not.toHaveBeenCalled();
  });

  it('deducts 5 points, inserts private_notes calling_card, and returns new balance on send', async () => {
    mockMaybeSingle.mockResolvedValue({ data: { points: 25, display_name: 'Fern' }, error: null });
    mockRpc.mockResolvedValue({ data: 20, error: null });

    const res = await sendCallingCard('recipient-2', 'Love your tea station!', '/profile/recipient-2');
    expect(res).toEqual({ success: true, newPoints: 20 });
    expect(mockRpc).toHaveBeenCalledWith('send_calling_card', {
      p_requester_id: 'sender-1',
      p_recipient_id: 'recipient-2',
    });
    expect(mockInsertNote).toHaveBeenCalledWith(
      expect.objectContaining({
        recipient_id: 'recipient-2',
        sender_id: 'sender-1',
        delivered_to_porch: true,
        note_type: 'calling_card',
        message: 'Love your tea station!',
      })
    );
    expect(mockRecordTx).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'sender-1', amount: -5, transactionType: 'calling_card_sent' })
    );
  });

  it('credits 5 escrowed points and links neighbors on accept', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'recipient-2' } }, error: null });
    mockRpc.mockResolvedValue({ data: 55, error: null });

    const res = await respondCallingCard('peer-123', true, '/profile');
    expect(res).toEqual({ success: true, accepted: true, newPoints: 55 });
    expect(mockRpc).toHaveBeenCalledWith('respond_to_calling_card', {
      p_peer_id: 'peer-123',
      p_recipient_id: 'recipient-2',
      p_action: 'accepted',
    });
    expect(mockRecordTx).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'recipient-2', amount: 5, transactionType: 'calling_card_accepted' })
    );
  });

  it('calls declined action to refund 5 points to sender without crediting recipient', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'recipient-2' } }, error: null });
    mockRpc.mockResolvedValue({ data: -1, error: null });

    const res = await respondCallingCard('peer-123', false, '/profile');
    expect(res).toEqual({ success: true, accepted: false, newPoints: undefined });
    expect(mockRpc).toHaveBeenCalledWith('respond_to_calling_card', {
      p_peer_id: 'peer-123',
      p_recipient_id: 'recipient-2',
      p_action: 'declined',
    });
    expect(mockRecordTx).not.toHaveBeenCalled();
  });
});
