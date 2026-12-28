'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { getPendingInviteToken, isValidInviteCode, normalizeInviteCode } from '@/lib/inviteCode';
import { sanitizeNextUrl } from '@/lib/env';

export function extractInviteCodeFromPath(pathname?: string | null): string | null {
  if (!pathname) return null;
  const match = pathname.match(/^\/join\/([^/?#]+)\/?$/i);
  if (!match) return null;
  const decoded = decodeURIComponent(match[1]);
  return isValidInviteCode(decoded) ? normalizeInviteCode(decoded) : null;
}

export function resolveNavbarLoginHref(
  inviteParam?: string | null,
  storedInvite?: string | null,
  pathname?: string | null
): string {
  const pathInvite = extractInviteCodeFromPath(pathname);
  const candidate = pathInvite
    ? pathInvite
    : isValidInviteCode(inviteParam)
    ? normalizeInviteCode(inviteParam)
    : isValidInviteCode(storedInvite)
    ? normalizeInviteCode(storedInvite)
    : null;
  const target = sanitizeNextUrl(candidate ? `/join/${candidate}` : '/feed', '/feed');
  return `/login?next=${encodeURIComponent(target)}`;
}

export function NavbarSignInLink() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const paramInvite =
    searchParams.get('invite') || searchParams.get('token') || searchParams.get('code');
  const [storedInvite, setStoredInvite] = useState<string | null>(null);

  useEffect(() => {
    setStoredInvite(getPendingInviteToken());
  }, [pathname, paramInvite]);

  const href = resolveNavbarLoginHref(paramInvite, storedInvite, pathname);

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
