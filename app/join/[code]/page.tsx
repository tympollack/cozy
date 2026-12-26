import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createServerClient, createServiceClient } from '@/lib/supabase';
import { InviteCard, type InviteGroupInfo } from '@/components/InviteCard';
import { GROUP_TYPE_META } from '@/config/groupDefinitions';
import { isValidInviteCode, normalizeInviteCode } from '@/lib/inviteCode';

interface JoinPageProps {
  params: Promise<{ code: string }>;
}

export async function generateMetadata({ params }: JoinPageProps): Promise<Metadata> {
  const { code } = await params;
  const normalized = normalizeInviteCode(code);

  if (!isValidInviteCode(normalized)) {
    return {
      title: 'Invalid Invite — Cozy',
      description: 'This Cozy invite link is not valid.',
    };
  }

  const service = createServiceClient();
  const { data: group } = await service
    .schema('cozy')
    .from('groups')
    .select('name, type')
    .eq('invite_code', normalized)
    .maybeSingle();

  const meta = GROUP_TYPE_META[group?.type || 'household'] ?? GROUP_TYPE_META.household;
  const groupName = group?.name || 'Cozy Group';
  const title = `Join ${groupName} on Cozy`;
  const description = `You have been invited to join ${groupName} on Cozy.`;
  const ogImageUrl = `/api/og?title=${encodeURIComponent(`Join ${groupName}`)}&subtitle=${encodeURIComponent('Looking out for each other. Building our cozy sanctuary.')}&emoji=${encodeURIComponent(meta.emoji)}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      siteName: 'Cozy App',
      type: 'website',
      images: [{ url: ogImageUrl, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function JoinCampPage({ params }: JoinPageProps) {
  const { code } = await params;
  const normalized = normalizeInviteCode(code);

  if (!isValidInviteCode(normalized)) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-stone-950">
        <div className="w-80 p-6 rounded-3xl bg-stone-900 border border-amber-500/30 text-center space-y-4">
          <div className="text-3xl" aria-hidden="true">🔑</div>
          <h1 className="text-lg font-extrabold text-stone-100">Invalid Invite Code</h1>
          <p className="text-xs text-stone-300">
            Please double-check your 6–8 character invite link and try again.
          </p>
          <Link
            href="/feed"
            className="inline-flex min-h-11 items-center justify-center w-full rounded-2xl bg-amber-500 text-stone-950 font-bold text-sm"
          >
            Back to Feed
          </Link>
        </div>
      </div>
    );
  }

  const service = createServiceClient();
  const { data: group, error: groupErr } = await service
    .schema('cozy')
    .from('groups')
    .select('id, name, type, max_members, invite_code')
    .eq('invite_code', normalized)
    .maybeSingle();

  if (groupErr || !group) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-stone-950">
        <div className="w-80 p-6 rounded-3xl bg-stone-900 border border-amber-500/30 text-center space-y-4">
          <div className="text-3xl" aria-hidden="true">🏡</div>
          <h1 className="text-lg font-extrabold text-stone-100">Invite Not Found</h1>
          <p className="text-xs text-stone-300">
            This invite link may have expired or been reset by the group admin.
          </p>
          <Link
            href="/feed"
            className="inline-flex min-h-11 items-center justify-center w-full rounded-2xl bg-amber-500 text-stone-950 font-bold text-sm"
          >
            Explore Cozy Feed
          </Link>
        </div>
      </div>
    );
  }

  const { count } = await service
    .schema('cozy')
    .from('group_members')
    .select('*', { count: 'exact', head: true })
    .eq('group_id', group.id);

  const memberCount = count ?? 0;
  const maxMembers = group.max_members || 10;

  const supabase = await createServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  const isAuthenticated = !authError && Boolean(user);
  let isAlreadyMember = false;

  if (isAuthenticated && user) {
    const { data: existingMembership } = await service
      .schema('cozy')
      .from('group_members')
      .select('user_id')
      .eq('group_id', group.id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (existingMembership) {
      isAlreadyMember = true;
    } else if (memberCount < maxMembers) {
      const { error: enrollErr } = await service
        .schema('cozy')
        .from('group_members')
        .upsert(
          { group_id: group.id, user_id: user.id, role: 'member' },
          { onConflict: 'group_id,user_id', ignoreDuplicates: true }
        );
      if (!enrollErr) {
        redirect(`/groups/${group.id}`);
      }
    }
  }

  const meta = GROUP_TYPE_META[group.type] ?? GROUP_TYPE_META.household;
  const groupInfo: InviteGroupInfo = {
    id: group.id,
    name: group.name,
    motto: 'Looking out for each other. Building our cozy sanctuary.',
    inviteCode: normalized,
    memberCount,
    maxMembers,
    members: [],
    emoji: meta.emoji,
    typeLabel: meta.label,
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-stone-950">
      <InviteCard
        group={groupInfo}
        isAuthenticated={isAuthenticated}
        isAlreadyMember={isAlreadyMember}
        isFull={memberCount >= maxMembers}
      />
    </div>
  );
}
