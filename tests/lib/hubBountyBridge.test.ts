import crypto from 'node:crypto';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  emitHubBountyCompletion,
  resolveHubBountyEndpoint,
  signHubBountyPayload,
} from '@/lib/services/hubBountyBridge';

describe('hubBountyBridge', () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...savedEnv };
    delete process.env.HUB_BOUNTY_WEBHOOK_URL;
    delete process.env.HUB_API_URL;
    delete process.env.HUB_BOUNTY_API_KEY;
    delete process.env.SUNSHADE_INTERNAL_SERVICE_TOKEN;
    delete process.env.HUB_BOUNTY_HMAC_SECRET;
  });

  afterEach(() => {
    process.env = savedEnv;
    vi.restoreAllMocks();
  });

  it('produces deterministic sha256 HMAC signatures', () => {
    const rawBody = JSON.stringify({ userId: 'u-1', bountySlug: 'cozy-daily-dual-reset' });
    const timestamp = '1766760000';
    const secret = 'test-hmac-secret';

    const sig = signHubBountyPayload(rawBody, timestamp, secret);
    const expected =
      'sha256=' +
      crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');

    expect(sig).toBe(expected);
    expect(sig).toMatch(/^sha256=[0-9a-f]{64}$/);
  });

  it('skips dispatch gracefully when server credentials are absent', async () => {
    const fetchSpy = vi.fn();
    const result = await emitHubBountyCompletion(
      {
        userId: 'user-1',
        bountySlug: 'cozy-daily-dual-reset',
        idempotencyKey: 'cozy-daily-dual-reset:user-1:2026-12-26',
        proofRef: 'post-1',
      },
      fetchSpy
    );

    expect(result).toEqual({ dispatched: false, skipped: true });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('dispatches a signed POST request with idempotency and auth headers', async () => {
    process.env.HUB_BOUNTY_WEBHOOK_URL = 'https://hub-stag.sunshade.icu/api/bounties/attest';
    process.env.HUB_BOUNTY_API_KEY = 'hub-secret-api-key';
    process.env.HUB_BOUNTY_HMAC_SECRET = 'hub-hmac-secret';

    const fetchSpy = vi.fn().mockResolvedValue({ ok: true, status: 202 });

    const result = await emitHubBountyCompletion(
      {
        userId: 'user-42',
        bountySlug: 'cozy-daily-dual-reset',
        idempotencyKey: 'cozy-daily-dual-reset:user-42:2026-12-26',
        proofRef: 'post-99',
        metadata: { pointsAwarded: 50 },
      },
      fetchSpy
    );

    expect(result).toEqual({ dispatched: true, skipped: false, status: 202 });
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://hub-stag.sunshade.icu/api/bounties/attest');
    expect(init.method).toBe('POST');
    expect(init.headers['Authorization']).toBe('Bearer hub-secret-api-key');
    expect(init.headers['X-Idempotency-Key']).toBe('cozy-daily-dual-reset:user-42:2026-12-26');
    expect(init.headers['X-SunShade-Signature']).toBe(
      signHubBountyPayload(init.body, init.headers['X-SunShade-Timestamp'], 'hub-hmac-secret')
    );

    const parsedBody = JSON.parse(init.body);
    expect(parsedBody).toMatchObject({
      sourceApp: 'cozy',
      userId: 'user-42',
      bountySlug: 'cozy-daily-dual-reset',
      idempotencyKey: 'cozy-daily-dual-reset:user-42:2026-12-26',
      proofRef: 'post-99',
      metadata: { pointsAwarded: 50 },
    });
  });

  it('logs and returns failure without throwing on HTTP errors or network outages', async () => {
    process.env.HUB_API_URL = 'https://hub-stag.sunshade.icu';
    process.env.SUNSHADE_INTERNAL_SERVICE_TOKEN = 'internal-token';
    process.env.HUB_BOUNTY_HMAC_SECRET = 'hub-hmac-secret';

    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const httpFailFetch = vi.fn().mockResolvedValue({ ok: false, status: 503 });
    const httpRes = await emitHubBountyCompletion(
      {
        userId: 'u-1',
        bountySlug: 'cozy-weekly-group-challenge',
        idempotencyKey: 'key-http',
        proofRef: 'chal-1',
      },
      httpFailFetch
    );
    expect(httpRes.dispatched).toBe(false);
    expect(httpRes.skipped).toBe(false);
    expect(httpRes.status).toBe(503);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);

    const netFailFetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    const netRes = await emitHubBountyCompletion(
      {
        userId: 'u-1',
        bountySlug: 'cozy-weekly-group-challenge',
        idempotencyKey: 'key-net',
        proofRef: 'chal-1',
      },
      netFailFetch
    );
    expect(netRes.dispatched).toBe(false);
    expect(netRes.skipped).toBe(false);
    expect(netRes.error).toContain('ECONNREFUSED');
    expect(consoleErrorSpy).toHaveBeenCalledTimes(2);
  });

  it('resolves endpoint from HUB_BOUNTY_WEBHOOK_URL, HUB_API_URL, or getHubBaseUrl fallback', () => {
    process.env.HUB_API_URL = 'https://hub-stag.sunshade.icu/';
    expect(resolveHubBountyEndpoint()).toBe('https://hub-stag.sunshade.icu/api/bounties/attest');

    process.env.HUB_BOUNTY_WEBHOOK_URL = 'https://custom.sunshade.icu/attest';
    expect(resolveHubBountyEndpoint()).toBe('https://custom.sunshade.icu/attest');
  });

  it('throws if accidentally invoked in a browser environment', async () => {
    const origWindow = (globalThis as Record<string, unknown>).window;
    (globalThis as Record<string, unknown>).window = {};
    try {
      await expect(
        emitHubBountyCompletion({
          userId: 'u-1',
          bountySlug: 'cozy-daily-dual-reset',
          idempotencyKey: 'key-browser',
          proofRef: 'post-1',
        })
      ).rejects.toThrow(/server-only/i);
    } finally {
      if (origWindow === undefined) {
        delete (globalThis as Record<string, unknown>).window;
      } else {
        (globalThis as Record<string, unknown>).window = origWindow;
      }
    }
  });
});
