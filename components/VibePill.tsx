'use client';

import React, { useState, useEffect } from 'react';
import { useTheme } from 'next-themes';
import { useCozyStore } from '@/store/useCozyStore';
import { VibeCheckModal } from '@/components/VibeCheckModal';
import { getVibeStatusBadgeStyle, getVibeStatusMeta } from '@/lib/vibeStatus';

export function VibePill() {
  const { vibeStatus, lastVibeCheckDate, isVibeCheckDue } = useCozyStore();
  const { resolvedTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const checkInDue = mounted && isVibeCheckDue();
  const meta = getVibeStatusMeta(vibeStatus);

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className={`relative flex min-h-8 items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full border text-xs font-800 transition-all hover:scale-105 active:scale-95 shadow-sm cursor-pointer ${
          checkInDue ? 'ring-2 ring-amber-400/70 ring-offset-2 ring-offset-stone-950' : ''
        }`}
        style={getVibeStatusBadgeStyle(
          checkInDue ? 'sunshine' : vibeStatus,
          mounted && resolvedTheme === 'light' ? 'light' : 'dark'
        )}
        title={
          checkInDue
            ? 'Daily Vibe Check · Check in your space weather for today'
            : 'Daily Vibe Check · Update your space weather'
        }
      >
        {checkInDue ? (
          <>
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
            </span>
            <span>✨</span>
            <span className="hidden sm:inline">Daily Vibe</span>
          </>
        ) : (
          <>
            <span>{meta.emoji}</span>
            <span className="hidden sm:inline">{meta.label}</span>
          </>
        )}
      </button>

      <VibeCheckModal isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
}
