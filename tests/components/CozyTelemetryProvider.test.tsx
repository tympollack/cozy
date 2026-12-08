import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

let mockPathname = '/feed';

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
}));

import {
  CozyTelemetryProvider,
  resolveCozyTelemetryConfig,
  sanitizeCozyTelemetryPath,
} from '@/components/CozyTelemetryProvider';

describe('CozyTelemetryProvider', () => {
  const originalEnv = { ...process.env };
  const originalLocation = window.location;

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
    mockPathname = '/feed';
  });

  it('redacts group invite codes from /join/* paths', () => {
    expect(sanitizeCozyTelemetryPath('/join/ABC123SECRET')).toBe('/join/[redacted]');
    expect(sanitizeCozyTelemetryPath('/join/secret/extra?foo=bar')).toBe('/join/[redacted]');
    expect(sanitizeCozyTelemetryPath('/groups/123?tab=chat')).toBe('/groups/123');
  });

  it('targets staging and disables default telemetry on private LAN hostnames during local development', () => {
    delete process.env.NEXT_PUBLIC_HUB_API_URL;
    delete process.env.NEXT_PUBLIC_ENVIRONMENT;
    delete process.env.NEXT_PUBLIC_VERCEL_ENV;
    delete process.env.VERCEL_ENV;
    (process.env as Record<string, string | undefined>).NODE_ENV = 'test';

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { hostname: '192.168.1.20', host: '192.168.1.20:3000' },
    });

    expect(resolveCozyTelemetryConfig()).toEqual({
      endpoint: 'https://hub-stag.sunshade.icu/api/telemetry',
      enabled: false,
    });
  });

  it('renders children and posts redacted cookieless pageviews to Hub /api/telemetry', async () => {
    process.env.NEXT_PUBLIC_HUB_API_URL = 'https://hub-stag.sunshade.icu';
    mockPathname = '/join/secret-invite-code';
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 202 });
    global.fetch = fetchMock as unknown as typeof fetch;

    const view = render(
      <CozyTelemetryProvider>
        <div>Cozy Shell</div>
      </CozyTelemetryProvider>
    );

    expect(screen.getByText('Cozy Shell')).toBeInTheDocument();
    view.unmount();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://hub-stag.sunshade.icu/api/telemetry');
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body.events[0]).toMatchObject({
      name: 'pageview',
      appId: 'cozy',
      path: '/join/[redacted]',
    });
  });
});
