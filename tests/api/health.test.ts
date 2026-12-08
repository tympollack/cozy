import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { GET } from '@/app/api/health/route';

describe('GET /api/health (STORY-COZY-CANOPY-HEALTH)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    delete process.env.VERCEL_GIT_COMMIT_SHA;
    delete process.env.VERCEL_GIT_COMMIT_REF;
    delete process.env.VERCEL_ENV;
    delete process.env.INTERNAL_HEALTH_TOKEN;
    delete process.env.SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_BUILD_TIME;
  });

  it('returns standardized build metadata, @digitalcanopy/* deps, and omits metrics without token', async () => {
    process.env.VERCEL_GIT_COMMIT_SHA = 'abcdef1234567890';
    process.env.VERCEL_GIT_COMMIT_REF = 'staging';
    process.env.VERCEL_ENV = 'preview';
    process.env.INTERNAL_HEALTH_TOKEN = 'secret-cozy-token';
    delete process.env.SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;

    const req = new Request('https://cozy-stag.sunshade.icu/api/health', {
      headers: { host: 'cozy-stag.sunshade.icu' },
    });
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store, no-cache, must-revalidate');
    expect(body).toMatchObject({
      status: 'healthy',
      appId: 'cozy',
      displayName: 'Cozy Social',
      build: {
        commitSha: 'abcdef1234567890',
        shortSha: 'abcdef1',
        branch: 'staging',
        environment: 'staging',
      },
      checks: {
        ledger: { status: 'up' },
      },
    });
    expect(body.dependencies?.digitalCanopy?.['@digitalcanopy/health']).toBeDefined();
    expect(body.metrics).toBeUndefined();
  });

  it('includes system and active user metrics when authorized with x-health-token', async () => {
    process.env.INTERNAL_HEALTH_TOKEN = 'secret-cozy-token';
    delete process.env.SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;

    const req = new Request('https://cozy.sunshade.icu/api/health', {
      headers: {
        host: 'cozy.sunshade.icu',
        'x-health-token': 'secret-cozy-token',
      },
    });
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.metrics).toMatchObject({
      activeUsers: null,
      activeSockets: null,
      memoryUsageMB: expect.any(Number),
      cpuPercent: expect.any(Number),
    });
  });

  it('falls back to NEXT_PUBLIC_SUPABASE_URL when SUPABASE_URL is blank and reports degraded on failure', async () => {
    process.env.SUPABASE_URL = '';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://fallback-cozy.supabase.co';
    global.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 503 })) as unknown as typeof fetch;

    const req = new Request('https://cozy.sunshade.icu/api/health', {
      headers: { host: 'cozy.sunshade.icu' },
    });
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.status).toBe('degraded');
    expect(body.checks?.database?.status).toBe('down');
    expect(global.fetch).toHaveBeenCalledWith(
      'https://fallback-cozy.supabase.co/rest/v1/',
      expect.objectContaining({ method: 'HEAD' })
    );
  });

  it('forwards NEXT_PUBLIC_BUILD_TIME directly for Next.js build-time inlining', async () => {
    process.env.NEXT_PUBLIC_BUILD_TIME = '2026-12-07T20:00:00.000Z';
    delete process.env.SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;

    const req = new Request('https://cozy.sunshade.icu/api/health', {
      headers: { host: 'cozy.sunshade.icu' },
    });
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.build?.buildTime).toBe('2026-12-07T20:00:00.000Z');
    expect(body.deploymentTimestamp).toBe('2026-12-07T20:00:00.000Z');
  });
});
