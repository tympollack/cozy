import { redirect } from 'next/navigation';
import { normalizeInviteCode, isValidInviteCode } from '@/lib/inviteCode';

interface RootPageProps {
  searchParams: Promise<{ token?: string; code?: string }>;
}

/**
 * Root entry route.
 * Routes authenticated users and guests directly into the calm /feed preview
 * (guests can swipe 10 Geohash-4 obfuscated spaces before the SSO login gate).
 */
export default async function RootPage({ searchParams }: RootPageProps) {
  const params = await searchParams;
  const rawToken = params?.token || params?.code;
  const normalized = normalizeInviteCode(rawToken);

  if (isValidInviteCode(normalized)) {
    redirect(`/feed?token=${encodeURIComponent(normalized)}`);
  }

  redirect('/feed');
}
