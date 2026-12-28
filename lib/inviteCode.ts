const INVITE_CODE_RE = /^[a-z0-9]{6,8}$/;
export const PENDING_INVITE_STORAGE_KEY = 'cozy_pending_invite_token';

/**
 * Normalizes a user-supplied group invite code to trimmed lowercase.
 */
export function normalizeInviteCode(raw?: string | null): string {
  return (raw ?? '').trim().toLowerCase();
}

/**
 * Validates 6-character (and legacy 8-character) alphanumeric invite codes.
 */
export function isValidInviteCode(raw?: string | null): boolean {
  const normalized = normalizeInviteCode(raw);
  return INVITE_CODE_RE.test(normalized);
}

/**
 * Builds the canonical in-app deep link path for an invite code.
 */
export function buildJoinPath(raw?: string | null): string | null {
  const normalized = normalizeInviteCode(raw);
  if (!isValidInviteCode(normalized)) return null;
  return `/join/${normalized}`;
}

/**
 * Stores a valid pending invite code in sessionStorage so login flows preserve it.
 */
export function storePendingInviteToken(raw?: string | null): void {
  if (typeof window === 'undefined') return;
  const normalized = normalizeInviteCode(raw);
  if (!isValidInviteCode(normalized)) return;
  try {
    window.sessionStorage.setItem(PENDING_INVITE_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

/**
 * Reads the active pending invite code from sessionStorage if valid.
 */
export function getPendingInviteToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_INVITE_STORAGE_KEY);
    return isValidInviteCode(raw) ? normalizeInviteCode(raw) : null;
  } catch {
    return null;
  }
}
