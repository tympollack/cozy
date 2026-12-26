'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { getPendingInviteToken, isValidInviteCode, normalizeInviteCode } from '@/lib/inviteCode';
import { sanitizeNextUrl } from '@/lib/env';

export function resolveNavbarLoginHref(
  inviteParam?: string | null,
  storedInvite?: string | null
): string {
  const candidate = isValidInviteCode(inviteParam)
    ? normalizeInviteCode(inviteParam)
    : isValidInviteCode(storedInvite)
    ? normalizeInviteCode(storedInvite)
    : null;
  const target = sanitizeNextUrl(candidate ? `/join/${candidate}` : '/feed', '/feed');
  return `/login?next=${encodeURIComponent(target)}`;
}

export function NavbarSignInLink() {
  const searchParams = useSearchParams();
  const paramInvite = searchParams.get('invite') || searchParams.get('token');
  const [storedInvite, setStoredInvite] = useState<string | null>(null);

  useEffect(() => {
    setStoredInvite(getPendingInviteToken());
  }, [paramInvite]);

  const href = resolveNavbarLoginHref(paramInvite, storedInvite);

  return (
    <Link
      href={href}
      data-testid="navbar-sign-in-link"
      className="ml-2 text-xs font-800 bg-[var(--cozy-rust)] text-white px-4 py-2 rounded-full hover:scale-105 transition-transform shadow-xs"
    >
      Sign In
    </Link>
  );
}
