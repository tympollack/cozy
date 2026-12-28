'use server';

import { createServerClient, createServiceClient } from '@/lib/supabase';
import { revalidatePath, revalidateTag, unstable_cache } from 'next/cache';
import { cache } from 'react';
import {
  DEFAULT_CHALLENGES,
  type GroupChallenge,
  type ChallengeActionResult,
} from '@/lib/challengeDefaults';
import { recordPointTransaction } from '@/app/actions/ledgerActions';
import { scheduleHubBountyCompletion } from '@/lib/services/hubBountyBridge';

/**
 * Creates and pins a new weekly positive challenge for a group. Only admins can create.
 */
export async function createGroupChallenge(
  groupId: string,
  title: string,
  description: string,
  multiplier: number = 1.5
): Promise<ChallengeActionResult> {
  const supabase = await createServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: 'Authentication required.' };
  }

  const service = createServiceClient();

  // Verify caller is admin
  const { data: membership } = await service
    .schema('cozy')
    .from('group_members')
    .select('role')
    .eq('group_id', groupId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (membership?.role !== 'admin') {
    return { success: false, error: 'Only group admins can pin weekly challenges.' };
  }

  const { data: inserted, error: insertError } = await service
    .schema('cozy')
    .from('group_challenges')
    .insert({
      group_id: groupId,
      title: title.trim(),
      description: description.trim(),
      multiplier,
      created_by: user.id,
      completed_user_ids: [],
    })
    .select('*')
    .single();

  if (insertError || !inserted) {
    console.error('[createGroupChallenge] Insert error:', insertError?.message);
    return { success: false, error: 'Could not save challenge. Please try again.' };
  }

  const savedChallenge: GroupChallenge = {
    id: inserted.id,
    groupId: inserted.group_id,
    title: inserted.title,
    description: inserted.description,
    multiplier: inserted.multiplier ?? multiplier,
    createdBy: inserted.created_by,
    createdAt: inserted.created_at,
    completedUserIds: Array.isArray(inserted.completed_user_ids)
      ? inserted.completed_user_ids
      : [],
  };

  try {
    revalidateTag('challenges', 'default');
    revalidateTag('groups', 'default');
  } catch {}
  revalidatePath(`/groups/${groupId}`);
  return { success: true, challenge: savedChallenge };
}

/**
 * Completes a weekly positive challenge for the current user.
 * Grants +15 personal points, records the user's completion in DB,
 * and adds the dynamic multiplier boost to the group bank.
 */
export async function completeGroupChallenge(
  groupId: string,
  challengeId: string
): Promise<ChallengeActionResult> {
  const supabase = await createServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: 'Authentication required.' };
  }

  const service = createServiceClient();

  // 0. Verify caller belongs to the target group before mutating state or attesting to Hub
  const { data: membership, error: memberErr } = await service
    .schema('cozy')
    .from('group_members')
    .select('role')
    .eq('group_id', groupId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (memberErr) {
    console.error('[completeGroupChallenge] Membership lookup error:', memberErr.message);
    return { success: false, error: 'Unable to verify group membership.' };
  }

  if (!membership) {
    return {
      success: false,
      error: 'You must be a member of this group to complete its challenge.',
    };
  }

  // 1. Fetch the target challenge scoped to this group (by ID or stable group preset title)
  let challengeRow: { id: string; multiplier?: number; completed_user_ids?: string[] } | null = null;

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(challengeId);
  if (isUuid) {
    const { data, error: fetchErr } = await service
      .schema('cozy')
      .from('group_challenges')
      .select('*')
      .eq('id', challengeId)
      .eq('group_id', groupId)
      .maybeSingle();
    if (fetchErr) {
      console.error('[completeGroupChallenge] Challenge lookup error:', fetchErr.message);
      return { success: false, error: 'Unable to load group challenge.' };
    }
    challengeRow = data;
  }

  const preset = DEFAULT_CHALLENGES.find((c) => c.id === challengeId);
  if (!challengeRow && preset) {
    const { data, error: presetErr } = await service
      .schema('cozy')
      .from('group_challenges')
      .select('*')
      .eq('group_id', groupId)
      .eq('title', preset.title)
      .maybeSingle();
    if (presetErr) {
      console.error('[completeGroupChallenge] Preset lookup error:', presetErr.message);
      return { success: false, error: 'Unable to load group challenge.' };
    }
    challengeRow = data;
  }

  if (!challengeRow && !preset) {
    return { success: false, error: 'Challenge not found for this group.' };
  }

  let multiplier = 1.5;

  if (challengeRow) {
    multiplier = challengeRow.multiplier ?? 1.5;
    const completedList: string[] = Array.isArray(challengeRow.completed_user_ids)
      ? challengeRow.completed_user_ids
      : [];

    if (completedList.includes(user.id)) {
      return { success: false, error: 'Challenge already completed by user.' };
    }

    const updatedCompleted = [...completedList, user.id];
    await service
      .schema('cozy')
      .from('group_challenges')
      .update({ completed_user_ids: updatedCompleted })
      .eq('id', challengeRow.id);
  } else if (preset) {
    multiplier = preset.multiplier ?? 1.5;
    try {
      await service.schema('cozy').from('group_challenges').insert({
        group_id: groupId,
        title: preset.title,
        description: preset.description,
        multiplier: preset.multiplier,
        created_by: user.id,
        completed_user_ids: [user.id],
      });
    } catch (err: unknown) {
      console.info('[completeGroupChallenge] Fallback insert note:', err);
    }
  }

  // 2. Award +15 personal points
  const { data: userData } = await service
    .schema('cozy')
    .from('users')
    .select('points')
    .eq('id', user.id)
    .single();

  const newPersonal = (userData?.points ?? 0) + 15;
  await service.schema('cozy').from('users').update({ points: newPersonal }).eq('id', user.id);

  await recordPointTransaction({
    userId: user.id,
    amount: 15,
    transactionType: 'challenge_complete',
    description: `Completed group daily challenge (+15 pts)`,
  });

  // 3. Multiplier boost to group pooled_points (+25 * multiplier)
  const { data: groupData } = await service
    .schema('cozy')
    .from('groups')
    .select('pooled_points')
    .eq('id', groupId)
    .single();

  const currentGroupPts = groupData?.pooled_points ?? 0;
  const bonus = Math.round(25 * multiplier);
  const newGroupPts = currentGroupPts + bonus;

  await service
    .schema('cozy')
    .from('groups')
    .update({ pooled_points: newGroupPts })
    .eq('id', groupId);

  // Schedule Hub bounty attestation inside Next.js after() for weekly group challenge completion
  const resolvedChallengeId = challengeRow?.id ?? challengeId;
  scheduleHubBountyCompletion({
    userId: user.id,
    bountySlug: 'cozy-weekly-group-challenge',
    idempotencyKey: `cozy-weekly-group-challenge:${user.id}:${groupId}:${resolvedChallengeId}`,
    proofRef: resolvedChallengeId,
    metadata: { groupId, multiplier },
  });

  try {
    revalidateTag('challenges', 'default');
    revalidateTag('groups', 'default');
  } catch {}
  revalidatePath(`/groups/${groupId}`);

  return {
    success: true,
    newPersonalPoints: newPersonal,
    newGroupPoints: newGroupPts,
  };
}

const getCachedChallenge = unstable_cache(
  async (groupId: string) => {
    const service = createServiceClient();
    const { data, error } = await service
      .schema('cozy')
      .from('group_challenges')
      .select('*')
      .eq('group_id', groupId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return {
      id: data.id,
      groupId: data.group_id,
      title: data.title,
      description: data.description,
      multiplier: data.multiplier ?? 1.5,
      createdBy: data.created_by,
      createdAt: data.created_at,
      completedUserIds: Array.isArray(data.completed_user_ids)
        ? data.completed_user_ids
        : [],
    };
  },
  ['active-group-challenge'],
  {
    tags: ['challenges', 'groups'],
    revalidate: 60,
  }
);

/**
 * Returns the most recent pinned challenge for a group from the DB,
 * or null if no challenge has been pinned.
 * Uses request memoization and cross-request cache.
 */
export const getActiveGroupChallenge = cache(async (
  groupId: string
): Promise<GroupChallenge | null> => {
  try {
    return await getCachedChallenge(groupId);
  } catch {
    return null;
  }
});

/**
 * Returns all persisted challenges for a group (newest first), or an empty array.
 * Requires the caller to be authenticated and a member of the group.
 */
export async function getGroupChallenges(groupId: string): Promise<GroupChallenge[]> {
  try {
    const supabase = await createServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) return [];

    const service = createServiceClient();
    const { data: membership, error: memberErr } = await service
      .schema('cozy')
      .from('group_members')
      .select('role')
      .eq('group_id', groupId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (memberErr || !membership) return [];

    const { data, error } = await service
      .schema('cozy')
      .from('group_challenges')
      .select('*')
      .eq('group_id', groupId)
      .order('created_at', { ascending: false })
      .limit(20);

    if (error || !data) return [];

    return data.map((row) => ({
      id: row.id,
      groupId: row.group_id,
      title: row.title,
      description: row.description,
      multiplier: row.multiplier ?? 1.5,
      createdBy: row.created_by,
      createdAt: row.created_at,
      completedUserIds: Array.isArray(row.completed_user_ids)
        ? row.completed_user_ids
        : [],
    }));
  } catch {
    return [];
  }
}

