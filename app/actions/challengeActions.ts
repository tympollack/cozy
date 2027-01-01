'use server';

import { createServerClient, createServiceClient } from '@/lib/supabase';
import { revalidatePath, revalidateTag, unstable_cache } from 'next/cache';
import { cache } from 'react';
import {
  DEFAULT_CHALLENGES,
  type GroupChallenge,
  type GroupChallengesPage,
  type ChallengeActionResult,
} from '@/lib/challengeDefaults';
import { scheduleHubBountyCompletion } from '@/lib/services/hubBountyBridge';

const CHALLENGES_PAGE_SIZE = 20;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ChallengeRow {
  id: string;
  group_id: string;
  title: string;
  description: string;
  multiplier?: number | null;
  created_by?: string | null;
  created_at: string;
  completed_user_ids?: string[] | null;
  preset_key?: string | null;
}

interface CompleteChallengeRpcRow {
  success: boolean;
  already_completed: boolean;
  new_personal_points: number | null;
  new_group_points: number | null;
  multiplier: number | null;
  error_message: string | null;
}

function mapChallengeRow(row: ChallengeRow, fallbackMultiplier: number = 1.5): GroupChallenge {
  return {
    id: row.id,
    groupId: row.group_id,
    title: row.title,
    description: row.description,
    multiplier: row.multiplier ?? fallbackMultiplier,
    createdBy: row.created_by ?? '',
    createdAt: row.created_at,
    completedUserIds: Array.isArray(row.completed_user_ids) ? row.completed_user_ids : [],
    presetKey: row.preset_key ?? null,
  };
}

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
  const { data: membership, error: memberErr } = await service
    .schema('cozy')
    .from('group_members')
    .select('role')
    .eq('group_id', groupId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (memberErr) {
    console.error('[createGroupChallenge] Membership lookup error:', memberErr.message);
    return { success: false, error: 'Unable to verify group membership.' };
  }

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
      preset_key: null,
    })
    .select('*')
    .single();

  if (insertError || !inserted) {
    console.error('[createGroupChallenge] Insert error:', insertError?.message);
    return { success: false, error: 'Could not save challenge. Please try again.' };
  }

  const savedChallenge = mapChallengeRow(inserted as ChallengeRow, multiplier);

  try {
    revalidateTag('challenges', 'default');
    revalidateTag('groups', 'default');
  } catch {
    // cache tags are best-effort — revalidatePath below still runs
  }
  revalidatePath(`/groups/${groupId}`);
  return { success: true, challenge: savedChallenge };
}

/**
 * Completes a weekly positive challenge for the current user via an atomic DB RPC.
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

  // 1. Resolve target challenge UUID (persisting preset row by stable preset_key if needed)
  let targetChallengeId: string | null = null;

  if (UUID_REGEX.test(challengeId)) {
    targetChallengeId = challengeId;
  } else {
    const preset = DEFAULT_CHALLENGES.find((c) => c.id === challengeId);
    if (!preset) {
      return { success: false, error: 'Challenge not found for this group.' };
    }

    const { data: existingPreset, error: presetErr } = await service
      .schema('cozy')
      .from('group_challenges')
      .select('id')
      .eq('group_id', groupId)
      .eq('preset_key', preset.id)
      .maybeSingle();

    if (presetErr) {
      console.error('[completeGroupChallenge] Preset lookup error:', presetErr.message);
      return { success: false, error: 'Unable to load group challenge.' };
    }

    if (existingPreset?.id) {
      targetChallengeId = existingPreset.id;
    } else {
      const { data: createdPreset, error: createPresetErr } = await service
        .schema('cozy')
        .from('group_challenges')
        .insert({
          group_id: groupId,
          preset_key: preset.id,
          title: preset.title,
          description: preset.description,
          multiplier: preset.multiplier,
          created_by: user.id,
          completed_user_ids: [],
        })
        .select('id')
        .single();

      if (createPresetErr || !createdPreset?.id) {
        // Unique conflict race: another member created the preset row concurrently
        if (createPresetErr?.code === '23505') {
          const { data: retryPreset, error: retryErr } = await service
            .schema('cozy')
            .from('group_challenges')
            .select('id')
            .eq('group_id', groupId)
            .eq('preset_key', preset.id)
            .maybeSingle();

          if (retryErr || !retryPreset?.id) {
            console.error('[completeGroupChallenge] Preset retry error:', retryErr?.message);
            return { success: false, error: 'Unable to load group challenge.' };
          }
          targetChallengeId = retryPreset.id;
        } else {
          console.error('[completeGroupChallenge] Preset insert error:', createPresetErr?.message);
          return { success: false, error: 'Unable to initialize group challenge.' };
        }
      } else {
        targetChallengeId = createdPreset.id;
      }
    }
  }

  if (!targetChallengeId) {
    return { success: false, error: 'Challenge not found for this group.' };
  }

  // 2. Atomically record completion, award points, boost group bank, and write ledger row
  const { data: rpcData, error: rpcError } = await service
    .schema('cozy')
    .rpc('complete_group_challenge', {
      p_group_id: groupId,
      p_user_id: user.id,
      p_challenge_id: targetChallengeId,
    });

  if (rpcError) {
    console.error('[completeGroupChallenge] RPC error:', rpcError.message);
    return { success: false, error: 'Could not complete challenge. Please try again.' };
  }

  const rpcRow = (Array.isArray(rpcData) ? rpcData[0] : rpcData) as CompleteChallengeRpcRow | null;
  if (!rpcRow || !rpcRow.success || rpcRow.already_completed) {
    return {
      success: false,
      error: rpcRow?.error_message || 'Challenge already completed by user.',
    };
  }

  const multiplier = Number(rpcRow.multiplier ?? 1.5);
  const newPersonalPoints = Number(rpcRow.new_personal_points ?? 0);
  const newGroupPoints = Number(rpcRow.new_group_points ?? 0);

  // Schedule Hub bounty attestation only after atomic DB commit succeeded
  scheduleHubBountyCompletion({
    userId: user.id,
    bountySlug: 'cozy-weekly-group-challenge',
    idempotencyKey: `cozy-weekly-group-challenge:${user.id}:${groupId}:${targetChallengeId}`,
    proofRef: targetChallengeId,
    metadata: { groupId, multiplier },
  });

  try {
    revalidateTag('challenges', 'default');
    revalidateTag('groups', 'default');
  } catch {
    // cache tags are best-effort — revalidatePath below still runs
  }
  revalidatePath(`/groups/${groupId}`);

  return {
    success: true,
    newPersonalPoints,
    newGroupPoints,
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

    return mapChallengeRow(data as ChallengeRow);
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
 * Returns paginated custom challenges (preset_key IS NULL) for a group, newest first.
 * Requires the caller to be authenticated and a member of the group.
 */
export async function getGroupChallenges(
  groupId: string,
  offset: number = 0,
  limit: number = CHALLENGES_PAGE_SIZE
): Promise<GroupChallengesPage> {
  try {
    const supabase = await createServerClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) return { challenges: [], hasMore: false };

    const service = createServiceClient();
    const { data: membership, error: memberErr } = await service
      .schema('cozy')
      .from('group_members')
      .select('role')
      .eq('group_id', groupId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (memberErr || !membership) return { challenges: [], hasMore: false };

    const safeOffset = Math.max(0, Math.floor(offset));
    const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));

    // Fetch one extra row to determine whether older pages exist
    const { data, error } = await service
      .schema('cozy')
      .from('group_challenges')
      .select('*')
      .eq('group_id', groupId)
      .is('preset_key', null)
      .order('created_at', { ascending: false })
      .range(safeOffset, safeOffset + safeLimit);

    if (error || !data) return { challenges: [], hasMore: false };

    const hasMore = data.length > safeLimit;
    const rows = (hasMore ? data.slice(0, safeLimit) : data) as ChallengeRow[];

    return {
      challenges: rows.map((row) => mapChallengeRow(row)),
      hasMore,
    };
  } catch {
    return { challenges: [], hasMore: false };
  }
}
