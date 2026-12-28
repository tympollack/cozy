import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isValidInviteCode, normalizeInviteCode } from '@/lib/inviteCode';

interface JoinIndexPageProps {
  searchParams: Promise<{ token?: string; code?: string }>;
}

/**
 * Handles /join?token=<code> and /join?code=<code> deep links.
 * Validates the 6–8 character invite code and redirects to /join/[code].
 */
export default async function JoinIndexPage({ searchParams }: JoinIndexPageProps) {
  const params = await searchParams;
  const raw = params?.token || params?.code;
  const normalized = normalizeInviteCode(raw);

  if (isValidInviteCode(normalized)) {
    redirect(`/join/${encodeURIComponent(normalized)}`);
  }

  return (
    <div className="cozy-page-bg min-h-full flex items-center justify-center p-4">
      <div className="cozy-glass max-w-sm w-full rounded-3xl p-6 text-center space-y-4 shadow-xl border border-amber-500/30">
        <div className="text-3xl" aria-hidden="true">🏡</div>
        <h1 className="text-lg font-extrabold text-[var(--cozy-text-primary)]">
          Invalid Invite Link
        </h1>
        <p className="text-xs text-[var(--cozy-text-muted)]">
          Invite codes are 6 to 8 letters or numbers. Ask your neighbor to share a fresh link from their group page.
        </p>
        <Link
          href="/feed"
          className="inline-flex min-h-11 items-center justify-center rounded-2xl bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold text-sm px-6 py-2.5 transition-colors"
        >
          Explore Cozy Feed
        </Link>
      </div>
    </div>
  );
}
