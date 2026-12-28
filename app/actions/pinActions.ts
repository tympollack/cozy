'use server';

import { createServerClient, createServiceClient } from '@/lib/supabase';
import {
  MOCK_CREATOR_PINS_DASHBOARD,
  type CreatorPinMetric,
  type CreatorPinsDashboardData,
} from '@/lib/mock/pinFixtures';

export interface PinMetricResult {
  success: boolean;
  count?: number;
  error?: string;
}

function isMakerverseHost(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.hostname === 'makerverse.com' ||
      parsed.hostname.endsWith('.makerverse.com')
    );
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface PinActionResult {
  success: boolean;
  pinId?: string;
  error?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Normalises a user-supplied URL string.
 * Prepends https:// when no scheme is present so links are always absolute.
 * Rejects obvious non-URLs (empty strings, javascript: schemes, etc).
 */
function sanitizeUrl(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: 'A link URL is required.' };

  // Block dangerous schemes
  if (/^javascript:/i.test(trimmed) || /^data:/i.test(trimmed)) {
    return { ok: false, error: 'That URL scheme is not allowed.' };
  }

  // Prepend https:// when no protocol present
  const withScheme =
    trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed
      : `https://${trimmed}`;

  try {
    new URL(withScheme); // throws on malformed URLs
    return { ok: true, url: withScheme };
  } catch {
    return { ok: false, error: 'Please enter a valid URL.' };
  }
}

// ---------------------------------------------------------------------------
// createItemPin
// ---------------------------------------------------------------------------

/**
 * Creates a shoppable pin on a post the authenticated user owns.
 *
 * Security model:
 *  - Auth check: user must be authenticated.
 *  - Ownership check: a server-side query confirms the post belongs to the
 *    caller before insertion. The RLS INSERT policy is a second line of defence.
 *  - URL sanitisation: dangerous schemes are rejected and https:// is prepended
 *    when missing.
 *  - Coordinate clamping: x/y are clamped to [0, 100] to match the DB column semantics.
 *
 * @param postId    - UUID of the post to pin to.
 * @param xPercent  - Horizontal position as % of the image width (0–100).
 * @param yPercent  - Vertical position as % of the image height (0–100).
 * @param title     - Display label shown in the popover.
 * @param url       - External affiliate/shop link.
 */
export async function createItemPin(
  postId: string,
  xPercent: number,
  yPercent: number,
  title: string,
  url: string
): Promise<PinActionResult> {
  const supabase = await createServerClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: 'Authentication required.' };
  }

  // Validate title
  const trimmedTitle = title.trim();
  if (!trimmedTitle) {
    return { success: false, error: 'A title is required.' };
  }
  if (trimmedTitle.length > 120) {
    return { success: false, error: 'Title must be 120 characters or fewer.' };
  }

  // Sanitize the URL
  const urlResult = sanitizeUrl(url);
  if (!urlResult.ok) {
    return { success: false, error: urlResult.error };
  }

  // Server-side ownership check — belt-and-suspenders on top of RLS.
  const { data: ownerRow, error: ownerError } = await supabase
    .schema('cozy')
    .from('posts')
    .select('id')
    .eq('id', postId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (ownerError) {
    console.error('[createItemPin] ownership check error:', ownerError.message);
    return { success: false, error: 'Could not verify post ownership.' };
  }
  if (!ownerRow) {
    return { success: false, error: 'You can only tag items on your own posts.' };
  }

  // Clamp coordinates to valid range
  const clamp = (v: number) => Math.min(100, Math.max(0, v));

  const { data, error } = await supabase
    .schema('cozy')
    .from('item_pins')
    .insert({
      post_id: postId,
      user_id: user.id,
      x_percent: clamp(xPercent),
      y_percent: clamp(yPercent),
      title: trimmedTitle,
      url: urlResult.url,
    })
    .select('id')
    .single();

  if (error) {
    console.error('[createItemPin] insert error:', error.message);
    return { success: false, error: 'Failed to create pin. Please try again.' };
  }

  return { success: true, pinId: data.id };
}

// ---------------------------------------------------------------------------
// deleteItemPin
// ---------------------------------------------------------------------------

/**
 * Deletes a shoppable pin.
 *
 * Security: the DELETE is scoped to both `id` and `user_id = auth.uid()` so
 * only the pin's creator can remove it. The DB RLS policy mirrors this.
 *
 * @param pinId - UUID of the pin to delete.
 */
export async function deleteItemPin(pinId: string): Promise<PinActionResult> {
  const supabase = await createServerClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: 'Authentication required.' };
  }

  const { error } = await supabase
    .schema('cozy')
    .from('item_pins')
    .delete()
    .eq('id', pinId)
    .eq('user_id', user.id); // RLS + application-level guard

  if (error) {
    console.error('[deleteItemPin] delete error:', error.message);
    return { success: false, error: 'Failed to remove pin. Please try again.' };
  }

  return { success: true };
}

// ---------------------------------------------------------------------------
// Creator Analytics & Demand Signals
// ---------------------------------------------------------------------------

/**
 * Fetches the authenticated creator's Shoppable Pins and aggregated metrics.
 * Returns zero-state counts when the user has 0 pins (never fake metrics).
 * Only returns mock fixtures when NEXT_PUBLIC_COZY_MOCK_MODE=true.
 */
export async function getCreatorPinsDashboard(): Promise<CreatorPinsDashboardData & { error?: string }> {
  if (process.env.NEXT_PUBLIC_COZY_MOCK_MODE === 'true') {
    return MOCK_CREATOR_PINS_DASHBOARD;
  }

  const supabase = await createServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      pins: [],
      totalPins: 0,
      totalClicks: 0,
      totalDemandSignals: 0,
      isMockData: false,
      error: 'Authentication required.',
    };
  }

  const { data: pinRows, error: pinsErr } = await supabase
    .schema('cozy')
    .from('item_pins')
    .select('id, post_id, title, url, click_count, demand_signal_count, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  let resolvedRows: Array<{
    id: string;
    post_id: string;
    title: string;
    url: string;
    click_count?: number | null;
    demand_signal_count?: number | null;
    created_at?: string;
  }> = [];

  if (pinsErr) {
    // Graceful fallback if click_count / demand_signal_count migration is pending
    const { data: legacyRows, error: legacyErr } = await supabase
      .schema('cozy')
      .from('item_pins')
      .select('id, post_id, title, url, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (legacyErr) {
      console.error('[getCreatorPinsDashboard] query error:', legacyErr.message);
      return {
        pins: [],
        totalPins: 0,
        totalClicks: 0,
        totalDemandSignals: 0,
        isMockData: false,
        error: 'Failed to load your shoppable pins.',
      };
    }
    resolvedRows = legacyRows ?? [];
  } else {
    resolvedRows = pinRows ?? [];
  }

  if (resolvedRows.length === 0) {
    return {
      pins: [],
      totalPins: 0,
      totalClicks: 0,
      totalDemandSignals: 0,
      isMockData: false,
    };
  }

  const postIds = Array.from(new Set(resolvedRows.map((p) => p.post_id).filter(Boolean)));
  const postMap = new Map<string, { light_img_url?: string | null; dark_img_url?: string | null; shell_slot?: string | null }>();

  if (postIds.length > 0) {
    const { data: posts, error: postsErr } = await supabase
      .schema('cozy')
      .from('posts')
      .select('id, light_img_url, dark_img_url, shell_slot')
      .in('id', postIds);

    if (!postsErr && posts) {
      for (const p of posts) {
        postMap.set(p.id, p);
      }
    }
  }

  const pins: CreatorPinMetric[] = resolvedRows.map((row) => {
    const post = postMap.get(row.post_id);
    return {
      id: row.id,
      postId: row.post_id,
      title: row.title,
      url: row.url,
      thumbnailUrl: post?.light_img_url || post?.dark_img_url || null,
      nookLabel: post?.shell_slot ? post.shell_slot.replace(/_/g, ' ') : 'Unsorted Space',
      clickCount: Number(row.click_count) || 0,
      demandSignalCount: Number(row.demand_signal_count) || 0,
      isMakerverse: isMakerverseHost(row.url),
      createdAt: row.created_at || new Date().toISOString(),
    };
  });

  return {
    pins,
    totalPins: pins.length,
    totalClicks: pins.reduce((sum, p) => sum + p.clickCount, 0),
    totalDemandSignals: pins.reduce((sum, p) => sum + p.demandSignalCount, 0),
    isMockData: false,
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Atomically increments outbound link click count for a visible shoppable pin.
 */
export async function trackPinOutboundClick(pinId: string): Promise<PinMetricResult> {
  if (!pinId) return { success: false, error: 'Pin ID is required.' };
  if (process.env.NEXT_PUBLIC_COZY_MOCK_MODE === 'true') {
    return { success: true };
  }
  if (!UUID_RE.test(pinId)) {
    return { success: false, error: 'Invalid pin ID.' };
  }

  const supabase = await createServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: 'Authentication required.' };
  }

  const service = createServiceClient();
  const { data: pin, error: pinErr } = await service
    .schema('cozy')
    .from('item_pins')
    .select('id, post_id, user_id')
    .eq('id', pinId)
    .maybeSingle();

  if (pinErr || !pin) {
    return { success: false, error: 'Pin not found.' };
  }

  if (pin.user_id !== user.id && pin.post_id) {
    const { data: post, error: postErr } = await service
      .schema('cozy')
      .from('posts')
      .select('id, is_toxic')
      .eq('id', pin.post_id)
      .maybeSingle();

    if (postErr || !post || post.is_toxic) {
      return { success: false, error: 'Pin is not accessible.' };
    }
  }

  const { data, error } = await service.schema('cozy').rpc('increment_pin_metric', {
    p_pin_id: pinId,
    p_metric: 'click',
  });

  if (error) {
    console.warn('[trackPinOutboundClick] RPC note:', error.message);
    return { success: false, error: 'Unable to track pin click.' };
  }

  return { success: true, count: typeof data === 'number' ? data : undefined };
}

/**
 * Atomically increments Maker Network 'Signal Interest' restock count for an eligible Makerverse pin.
 */
export async function signalPinRestockInterest(pinId: string): Promise<PinMetricResult> {
  if (!pinId) return { success: false, error: 'Pin ID is required.' };
  if (process.env.NEXT_PUBLIC_COZY_MOCK_MODE === 'true') {
    return { success: true };
  }
  if (!UUID_RE.test(pinId)) {
    return { success: false, error: 'Invalid pin ID.' };
  }

  const supabase = await createServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: 'Authentication required.' };
  }

  const service = createServiceClient();
  const { data: pin, error: pinErr } = await service
    .schema('cozy')
    .from('item_pins')
    .select('id, url')
    .eq('id', pinId)
    .maybeSingle();

  if (pinErr || !pin) {
    return { success: false, error: 'Pin not found.' };
  }

  if (!isMakerverseHost(pin.url)) {
    return {
      success: false,
      error: 'Restock signals are only available for Makerverse items.',
    };
  }

  const { data, error } = await service.schema('cozy').rpc('signal_pin_demand_once', {
    p_pin_id: pinId,
    p_user_id: user.id,
  });

  if (error) {
    console.warn('[signalPinRestockInterest] RPC note:', error.message);
    return { success: false, error: 'Unable to signal restock interest.' };
  }

  const row = Array.isArray(data) ? data[0] : data;
  const recorded = (row as { recorded?: boolean } | null)?.recorded;
  const count = (row as { demand_signal_count?: number } | null)?.demand_signal_count;

  if (recorded === false) {
    return {
      success: true,
      count: typeof count === 'number' ? count : undefined,
      error: 'already_signaled',
    };
  }

  return {
    success: true,
    count: typeof count === 'number' ? count : typeof data === 'number' ? data : undefined,
  };
}
