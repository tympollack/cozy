import crypto from 'node:crypto';
import { after } from 'next/server';
import { getHubBaseUrl } from '@/lib/env';

const DISPATCH_TIMEOUT_MS = 5000;

export interface HubBountyCompletionInput {
  userId: string;
  bountySlug: string;
  idempotencyKey: string;
  proofRef: string;
  metadata?: Record<string, unknown>;
}

export interface HubBountyDispatchResult {
  dispatched: boolean;
  skipped: boolean;
  status?: number;
  error?: string;
}

function assertServerOnly(): void {
  if (typeof window !== 'undefined') {
    throw new Error('hubBountyBridge is server-only and cannot run in the browser.');
  }
}

export function signHubBountyPayload(
  rawBody: string,
  timestamp: string,
  secret: string
): string {
  const digest = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');
  return `sha256=${digest}`;
}

export function resolveHubBountyEndpoint(): string {
  const explicitUrl = process.env.HUB_BOUNTY_WEBHOOK_URL?.trim();
  if (explicitUrl) {
    return explicitUrl;
  }
  const baseUrl = (process.env.HUB_API_URL?.trim() || getHubBaseUrl()).replace(/\/$/, '');
  return `${baseUrl}/api/bounties/attest`;
}

export async function emitHubBountyCompletion(
  input: HubBountyCompletionInput,
  fetchFn: typeof fetch = fetch
): Promise<HubBountyDispatchResult> {
  assertServerOnly();

  const apiKey =
    process.env.HUB_BOUNTY_API_KEY?.trim() ||
    process.env.SUNSHADE_INTERNAL_SERVICE_TOKEN?.trim() ||
    '';
  const hmacSecret = process.env.HUB_BOUNTY_HMAC_SECRET?.trim() || '';

  if (!apiKey || !hmacSecret) {
    return { dispatched: false, skipped: true };
  }

  const endpoint = resolveHubBountyEndpoint();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const payload = {
    sourceApp: 'cozy',
    userId: input.userId,
    bountySlug: input.bountySlug,
    idempotencyKey: input.idempotencyKey,
    proofRef: input.proofRef,
    metadata: input.metadata ?? {},
    occurredAt: new Date().toISOString(),
  };
  const rawBody = JSON.stringify(payload);
  const signature = signHubBountyPayload(rawBody, timestamp, hmacSecret);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), DISPATCH_TIMEOUT_MS);

  try {
    const response = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'X-SunShade-Timestamp': timestamp,
        'X-SunShade-Signature': signature,
        'X-Idempotency-Key': input.idempotencyKey,
      },
      body: rawBody,
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorMsg = `Hub attestation responded with HTTP ${response.status}`;
      console.error('[HubBountyBridge]', errorMsg, {
        bountySlug: input.bountySlug,
        idempotencyKey: input.idempotencyKey,
      });
      return { dispatched: false, skipped: false, status: response.status, error: errorMsg };
    }

    return { dispatched: true, skipped: false, status: response.status };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Unknown Hub dispatch error';
    console.error('[HubBountyBridge]', errorMsg, {
      bountySlug: input.bountySlug,
      idempotencyKey: input.idempotencyKey,
    });
    return { dispatched: false, skipped: false, error: errorMsg };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Schedules Hub bounty attestation dispatch inside Next.js `after()` so Vercel
 * keeps the serverless invocation alive after returning the Server Action response.
 * Falls back to fire-and-forget dispatch when invoked outside a Next.js request scope (e.g., unit tests).
 */
export function scheduleHubBountyCompletion(
  input: HubBountyCompletionInput,
  fetchFn?: typeof fetch
): void {
  try {
    after(async () => {
      await emitHubBountyCompletion(input, fetchFn);
    });
  } catch {
    void emitHubBountyCompletion(input, fetchFn);
  }
}
