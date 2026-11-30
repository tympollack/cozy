'use client';

import React, { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { getVibeStatusBadgeStyle, getVibeStatusMeta } from '@/lib/vibeStatus';

interface VibeStatusBadgeProps {
  status?: string | null;
  size?: 'sm' | 'md';
  className?: string;
  testID?: string;
}

export function VibeStatusBadge({
  status,
  size = 'sm',
  className = '',
  testID,
}: VibeStatusBadgeProps) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const meta = getVibeStatusMeta(status);

  useEffect(() => {
    setMounted(true);
  }, []);

  const contrastTheme = mounted && resolvedTheme === 'light' ? 'light' : 'dark';
  const sizeClasses =
    size === 'md'
      ? 'px-2.5 py-1 text-[11px] leading-4'
      : 'px-2 py-0.5 text-[10px] leading-4';

  return (
    <span
      data-testid={testID ?? `vibe-status-badge-${status ?? 'neutral'}`}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border font-bold whitespace-nowrap ${sizeClasses} ${className}`}
      style={getVibeStatusBadgeStyle(status, contrastTheme)}
    >
      <span aria-hidden="true">{meta.emoji}</span>
      <span>{meta.label}</span>
    </span>
  );
}

export default VibeStatusBadge;
