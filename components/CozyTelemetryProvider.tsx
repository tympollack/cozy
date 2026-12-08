'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AnalyticsProvider, useAnalytics } from '@digitalcanopy/analytics/react';
import { getHubBaseUrl, isLocalDevelopment } from '@/lib/env';

export function sanitizeCozyTelemetryPath(pathname: string | null | undefined): string {
  const clean = (pathname || '/').split(/[?#]/, 1)[0].trim() || '/';
  if (/^\/join(\/|$)/i.test(clean)) {
    return '/join/[redacted]';
  }
  return clean;
}

export function resolveCozyTelemetryConfig(): { endpoint: string; enabled: boolean } {
  const configured = process.env.NEXT_PUBLIC_HUB_API_URL?.trim();
  if (configured) {
    return {
      endpoint: `${configured.replace(/\/$/, '')}/api/telemetry`,
      enabled: true,
    };
  }

  if (isLocalDevelopment()) {
    return {
      endpoint: 'https://hub-stag.sunshade.icu/api/telemetry',
      enabled: false,
    };
  }

  return {
    endpoint: `${getHubBaseUrl()}/api/telemetry`,
    enabled: true,
  };
}

function CozyRoutePageviewTracker() {
  const pathname = usePathname() || '/';
  const analytics = useAnalytics();

  useEffect(() => {
    analytics.pageview(sanitizeCozyTelemetryPath(pathname));
  }, [analytics, pathname]);

  return null;
}

export function CozyTelemetryProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<{ endpoint: string; enabled: boolean }>(() =>
    resolveCozyTelemetryConfig()
  );

  useEffect(() => {
    setConfig(resolveCozyTelemetryConfig());
  }, []);

  return (
    <AnalyticsProvider
      appId="cozy"
      endpoint={config.endpoint}
      enabled={config.enabled}
      batchSize={5}
      flushIntervalMs={2500}
    >
      <CozyRoutePageviewTracker />
      {children}
    </AnalyticsProvider>
  );
}
