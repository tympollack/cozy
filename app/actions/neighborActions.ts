'use server';

import { revalidatePath } from 'next/cache';
import { createServerClient, createServiceClient } from '@/lib/supabase';
import { recordPointTransaction } from '@/app/actions/ledgerActions';

export const CALLING_CARD_COST = 5;

export interface NeighborActionResult {
  success: boolean;
  accepted?: boolean;
  newPoints?: number;
  error?: string;
}

/**
 * Anti-spam 1-to-1 Neighbor Calling Card sender.
 * Verifies sender balance >= 5 pts, atomically deducts/escrows 5 pts via
 * cozy.send_calling_card, and delivers a porch calling_card row to cozy.private_notes.
 */
export async function sendCallingCard(
  recipientId: string,
  message?: string,
  profilePath?: string
): Promise<NeighborActionResult> {
  const supabase = await createServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: 'Authentication required.' };
  }

  if (!recipientId || recipientId === user.id) {
    return { success: false, error: 'You cannot send a Calling Card to yourself.' };
  }

  // Application-level balance check before RPC call
  const { data: senderRow, error: senderErr } = await supabase
    .schema('cozy')
    .from('users')
    .select('points, display_name')
    .eq('id', user.id)
    .maybeSingle();

  if (senderErr) {
    console.error('[sendCallingCard] Sender lookup error:', senderErr.message);
    return { success: false, error: 'Could not verify your point balance.' };
  }

  if ((senderRow?.points ?? 0) < CALLING_CARD_COST) {
    return {
      success: false,
      error: `You need at least ${CALLING_CARD_COST} points to leave a Calling Card.`,
    };
  }

  const { data, error: rpcErr } = await supabase.schema('cozy').rpc('send_calling_card', {
    p_requester_id: user.id,
    p_recipient_id: recipientId,
  });

  if (rpcErr) {
    if (rpcErr.message.includes('Insufficient points')) {
      return { success: false, error: 'You need at least 5 points to leave a Calling Card.' };
    }
    if (rpcErr.message.includes('unique') || rpcErr.message.includes('uq_cozy_peers') || rpcErr.message.includes('already exists')) {
      return { success: false, error: 'You already have a Calling Card with this person.' };
    }
    if (rpcErr.message.includes('yourself')) {
      return { success: false, error: 'You cannot send a Calling Card to yourself.' };
    }
    console.error('[sendCallingCard] RPC error:', rpcErr.message);
    return { success: false, error: 'Something went wrong. Please try again.' };
  }

  const trimmedMessage =
    (message ?? '').trim().slice(0, 280) || 'Left a warm Calling Card at your porch.';

  // Deliver Calling Card metadata into cozy.private_notes for the recipient's porch inbox
  const service = createServiceClient();
  const { error: noteErr } = await service
    .schema('cozy')
    .from('private_notes')
    .insert({
      recipient_id: recipientId,
      sender_id: user.id,
      sender_name: senderRow?.display_name || 'A Cozy Neighbor',
      message: trimmedMessage,
      delivered_to_porch: true,
      note_type: 'calling_card',
      status: 'pending',
    });

  if (noteErr) {
    console.warn('[sendCallingCard] private_notes insert note:', noteErr.message);
  }

  await recordPointTransaction({
    userId: user.id,
    amount: -CALLING_CARD_COST,
    transactionType: 'calling_card_sent',
    description: "Left a Calling Card in neighbor's mailbox (-5 pts)",
  });

  revalidatePath('/profile');
  if (profilePath && profilePath !== '/profile') {
    revalidatePath(profilePath);
  }

  return { success: true, newPoints: typeof data === 'number' ? data : undefined };
}

/**
 * Responds to a pending Calling Card.
 * - Accept: links both users as bidirectional neighbors and credits 5 escrowed points to recipient.
 * - Decline: refunds 5 escrowed points to sender via cozy.respond_to_calling_card RPC.
 */
export async function respondCallingCard(
  cardId: string,
  accept: boolean,
  profilePath?: string
): Promise<NeighborActionResult> {
  const supabase = await createServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: 'Authentication required.' };
  }

  const action = accept ? 'accepted' : 'declined';
  const { data, error: rpcErr } = await supabase.schema('cozy').rpc('respond_to_calling_card', {
    p_peer_id: cardId,
    p_recipient_id: user.id,
    p_action: action,
  });

  if (rpcErr) {
    if (rpcErr.message.includes('not found') || rpcErr.message.includes('already responded')) {
      return { success: false, error: 'This Calling Card has already been responded to.' };
    }
    console.error('[respondCallingCard] RPC error:', rpcErr.message);
    return { success: false, error: 'Something went wrong. Please try again.' };
  }

  if (accept) {
    await recordPointTransaction({
      userId: user.id,
      amount: CALLING_CARD_COST,
      transactionType: 'calling_card_accepted',
      description: 'Accepted a Calling Card in your mailbox (+5 pts)',
    });
  }

  revalidatePath('/profile');
  if (profilePath && profilePath !== '/profile') {
    revalidatePath(profilePath);
  }

  return {
    success: true,
    accepted: accept,
    newPoints: accept && typeof data === 'number' ? data : undefined,
  };
}
