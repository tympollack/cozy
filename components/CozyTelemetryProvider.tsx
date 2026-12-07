'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AnalyticsProvider, useAnalytics } from '@digitalcanopy/analytics/react';
import { getHubBaseUrl } from '@/lib/env';

function CozyRoutePageviewTracker() {
  const pathname = usePathname() || '/';
  const analytics = useAnalytics();

  useEffect(() => {
    analytics.pageview(pathname);
  }, [analytics, pathname]);

  return null;
}

function resolveCozyTelemetryEndpoint(): string {
  const configured = process.env.NEXT_PUBLIC_HUB_API_URL?.trim();
  const base = configured ? configured.replace(/\/$/, '') : getHubBaseUrl();
  return `${base}/api/telemetry`;
}

export function CozyTelemetryProvider({ children }: { children: React.ReactNode }) {
  const [endpoint, setEndpoint] = useState<string>(() => resolveCozyTelemetryEndpoint());

  useEffect(() => {
    setEndpoint(resolveCozyTelemetryEndpoint());
  }, []);

  return (
    <AnalyticsProvider
      appId="cozy"
      endpoint={endpoint}
      batchSize={5}
      flushIntervalMs={2500}
    >
      <CozyRoutePageviewTracker />
      {children}
    </AnalyticsProvider>
  );
}
