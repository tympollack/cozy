'use client';

import React from 'react';
import Link from 'next/link';
import { ExternalLink, MousePointerClick, Sparkles, Tag, BellRing, ArrowLeft } from 'lucide-react';
import type { CreatorPinsDashboardData } from '@/lib/mock/pinFixtures';

export interface CreatorPinsDashboardProps {
  data: CreatorPinsDashboardData;
}

/**
 * Creator Shoppable Pin Analytics & Maker Network Demand Signal dashboard.
 * Displays real DB aggregates (or deterministic mock fixtures in mock mode)
 * and renders an inviting empty state when 0 pins exist.
 */
export function CreatorPinsDashboard({ data }: CreatorPinsDashboardProps) {
  return (
    <div className="space-y-5">
      {/* Back navigation */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/profile"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-stone-700 dark:text-stone-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 transition-colors"
        >
          <ArrowLeft size={14} />
          <span>Back to Shell</span>
        </Link>

        {data.isMockData && (
          <span
            data-testid="pins-mock-badge"
            className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-500/35"
          >
            Sandbox Preview
          </span>
        )}
      </div>

      {/* Glassmorphic Summary Header */}
      <section
        aria-label="Shoppable Pins summary metrics"
        className="cozy-glass rounded-3xl p-5 sm:p-6 shadow-md space-y-4"
      >
        <div>
          <h1 className="text-xl font-extrabold text-[var(--cozy-text-primary)] flex items-center gap-2">
            <Tag size={19} className="text-[var(--cozy-gold)]" />
            <span>Creator Shoppable Pins</span>
          </h1>
          <p className="text-xs text-[var(--cozy-text-muted)] mt-1">
            Track outbound taps and Maker Network restock signals across your pinned spaces.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div
            data-testid="metric-total-pins"
            className="rounded-2xl bg-stone-50/90 dark:bg-stone-900/80 border border-amber-900/10 dark:border-amber-500/20 p-4"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-600 dark:text-stone-300">
              <Tag size={13} className="text-[var(--cozy-gold)]" />
              <span>Active Shoppable Pins</span>
            </div>
            <p className="text-2xl font-extrabold tabular-nums text-stone-900 dark:text-stone-100 mt-1">
              {data.totalPins}
            </p>
          </div>

          <div
            data-testid="metric-total-clicks"
            className="rounded-2xl bg-stone-50/90 dark:bg-stone-900/80 border border-amber-900/10 dark:border-amber-500/20 p-4"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-600 dark:text-stone-300">
              <MousePointerClick size={13} className="text-[var(--cozy-amber)]" />
              <span>Outbound Link Taps</span>
            </div>
            <p className="text-2xl font-extrabold tabular-nums text-stone-900 dark:text-stone-100 mt-1">
              {data.totalClicks}
            </p>
          </div>

          <div
            data-testid="metric-total-signals"
            className="rounded-2xl bg-stone-50/90 dark:bg-stone-900/80 border border-amber-900/10 dark:border-amber-500/20 p-4"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-600 dark:text-stone-300">
              <BellRing size={13} className="text-[var(--cozy-rust)]" />
              <span>Signal Interest</span>
            </div>
            <p className="text-2xl font-extrabold tabular-nums text-stone-900 dark:text-stone-100 mt-1">
              {data.totalDemandSignals}
            </p>
          </div>
        </div>
      </section>

      {/* Pin List or Empty State */}
      {data.pins.length === 0 ? (
        <div
          data-testid="creator-pins-empty-state"
          className="cozy-glass rounded-3xl p-10 text-center space-y-3"
        >
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center mx-auto">
            <Sparkles size={22} className="text-[var(--cozy-gold)]" />
          </div>
          <h2 className="text-base font-extrabold text-[var(--cozy-text-primary)]">
            No Shoppable Pins Yet
          </h2>
          <p className="text-xs text-[var(--cozy-text-muted)] max-w-md mx-auto leading-relaxed">
            Drop glowing <span className="font-bold text-[var(--cozy-gold)]">--cozy-gold</span> pins on favorite books, art prints, mugs, or flow props inside your room photos to share links and collect restock interest.
          </p>
          <div className="pt-2">
            <Link
              href="/profile"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold text-xs shadow-sm transition-colors"
            >
              <Tag size={14} />
              <span>Tag an Item in Your Spaces</span>
            </Link>
          </div>
        </div>
      ) : (
        <div
          data-testid="creator-pins-list"
          className="grid grid-cols-1 md:grid-cols-2 gap-3.5"
        >
          {data.pins.map((pin) => (
            <article
              key={pin.id}
              data-testid={`creator-pin-card-${pin.id}`}
              className="cozy-glass rounded-2xl p-4 flex gap-3.5 items-start shadow-sm"
            >
              <div className="w-16 h-16 rounded-xl overflow-hidden bg-stone-200 dark:bg-stone-800 shrink-0 border border-amber-900/15 dark:border-amber-500/20">
                {pin.thumbnailUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={pin.thumbnailUrl}
                    alt={pin.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-amber-500">
                    <Tag size={18} />
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[var(--cozy-text-primary)] truncate">
                      {pin.title}
                    </h3>
                    <p className="text-[11px] font-medium text-[var(--cozy-text-muted)] capitalize">
                      {pin.nookLabel}
                    </p>
                  </div>
                  {pin.isMakerverse && (
                    <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-400 text-stone-950">
                      Maker Network
                    </span>
                  )}
                </div>

                <a
                  href={pin.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:underline max-w-full truncate"
                >
                  <span className="truncate">{pin.url}</span>
                  <ExternalLink size={11} className="shrink-0" />
                </a>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-200 tabular-nums">
                    <MousePointerClick size={11} />
                    {pin.clickCount} taps
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-900 dark:text-amber-200 border border-amber-500/30 tabular-nums">
                    <BellRing size={11} />
                    {pin.demandSignalCount} restock signals
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
