'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ChapterEndCard, useCadenceSession } from '@digitalcanopy/cadence';
import { Coffee, Sparkles, X } from 'lucide-react';
import { useCozyStore } from '@/store/useCozyStore';
import { ModalPortal } from '@/components/ModalPortal';

export const DEFAULT_COZY_SWIPE_LIMIT = 20;
export const DEFAULT_COZY_SESSION_DURATION_MS = 15 * 60 * 1000;

export interface CozyCadenceContextValue {
  recordSwipe: () => void;
  isEndCardOpen: boolean;
  dismissEndCard: () => void;
  resetSession: () => void;
  swipeCount: number;
  chapterNumber: number;
}

const NOOP_CADENCE_CONTEXT: CozyCadenceContextValue = {
  recordSwipe: () => {},
  isEndCardOpen: false,
  dismissEndCard: () => {},
  resetSession: () => {},
  swipeCount: 0,
  chapterNumber: 1,
};

export const CadenceContext =
  createContext<CozyCadenceContextValue>(NOOP_CADENCE_CONTEXT);

export function useCozyCadence(): CozyCadenceContextValue {
  return useContext(CadenceContext);
}

export interface CadenceOfframpWrapperProps {
  children: React.ReactNode;
  swipeLimit?: number;
  durationMs?: number;
  enabled?: boolean;
}

export function CadenceOfframpWrapper({
  children,
  swipeLimit = DEFAULT_COZY_SWIPE_LIMIT,
  durationMs = DEFAULT_COZY_SESSION_DURATION_MS,
  enabled = true,
}: CadenceOfframpWrapperProps) {
  const isMockMode = process.env.NEXT_PUBLIC_COZY_MOCK_MODE === 'true';
  const points = useCozyStore((s) => s.points);

  const session = useCadenceSession({
    unitLimit: swipeLimit,
    mode: 'soft_prompt',
    cooldownMinutes: 0,
    storageKeyPrefix: 'cozy-cadence',
    persist: !isMockMode,
  });

  const [isTimeBoundReached, setIsTimeBoundReached] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const [timerCycle, setTimerCycle] = useState(0);
  const [timerChaptersOffset, setTimerChaptersOffset] = useState(0);

  const prevChapterCompleteRef = useRef(session.isChapterComplete);
  const contentRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  // Re-open dialog if a new chapter completion threshold is crossed
  useEffect(() => {
    if (session.isChapterComplete && !prevChapterCompleteRef.current) {
      setIsDismissed(false);
    }
    prevChapterCompleteRef.current = session.isChapterComplete;
  }, [session.isChapterComplete]);

  // Calm session wall-clock timer (default: 15 minutes)
  useEffect(() => {
    if (!enabled || !Number.isFinite(durationMs) || durationMs <= 0) {
      return;
    }

    const timerId = setTimeout(() => {
      setIsTimeBoundReached(true);
      setIsDismissed(false);
    }, durationMs);

    return () => {
      clearTimeout(timerId);
    };
  }, [enabled, durationMs, timerCycle]);

  const isBoundReached = session.isChapterComplete || isTimeBoundReached;
  const isEndCardOpen = enabled && isBoundReached && !isDismissed;

  // Keep background inert and manage focus entry/restoration for modal dialog
  useEffect(() => {
    const contentEl = contentRef.current;
    if (contentEl) {
      contentEl.inert = isEndCardOpen;
    }

    if (isEndCardOpen && !wasOpenRef.current) {
      previouslyFocusedRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      closeBtnRef.current?.focus();
    } else if (!isEndCardOpen && wasOpenRef.current) {
      previouslyFocusedRef.current?.focus();
      previouslyFocusedRef.current = null;
    }
    wasOpenRef.current = isEndCardOpen;
  }, [isEndCardOpen]);

  const recordSwipe = useCallback(() => {
    if (!enabled) return;
    session.registerAction(1);
  }, [enabled, session]);

  const dismissEndCard = useCallback(() => {
    setIsDismissed(true);
    // Rearm swipe limit via snooze so future swipes continue surfacing gentle pauses
    if (session.isChapterComplete) {
      session.snoozeOfframp(swipeLimit);
    }
    // Rearm calm timer if the pause was time-triggered
    if (isTimeBoundReached) {
      setIsTimeBoundReached(false);
      setTimerCycle((c) => c + 1);
    }
  }, [session, swipeLimit, isTimeBoundReached]);

  const handleLoadNextChapter = useCallback(() => {
    if (session.isChapterComplete) {
      session.advanceChapter();
    } else {
      // Timer-triggered boundary: reset swipe count and advance visible chapter number
      session.resetSession();
      setTimerChaptersOffset((n) => n + 1);
    }
    setIsTimeBoundReached(false);
    setIsDismissed(false);
    setTimerCycle((c) => c + 1);
  }, [session]);

  const resetSession = useCallback(() => {
    session.resetSession();
    setTimerChaptersOffset(0);
    setIsTimeBoundReached(false);
    setIsDismissed(false);
    setTimerCycle((c) => c + 1);
  }, [session]);

  const chapterNumber = session.chapterIndex + timerChaptersOffset + 1;

  const contextValue = useMemo<CozyCadenceContextValue>(
    () => ({
      recordSwipe,
      isEndCardOpen,
      dismissEndCard,
      resetSession,
      swipeCount: session.currentCount,
      chapterNumber,
    }),
    [
      recordSwipe,
      isEndCardOpen,
      dismissEndCard,
      resetSession,
      session.currentCount,
      chapterNumber,
    ]
  );

  const unitsReviewed =
    session.currentCount > 0 ? session.currentCount : swipeLimit;
  const durationMinutes = Math.max(1, Math.round(durationMs / 60000));
  const subtext = session.isChapterComplete
    ? `You have explored ${unitsReviewed} cozy spaces in this chapter. Feel free to close the app and enjoy your real-world space.`
    : `You have spent ${durationMinutes} calm minutes here. Take a gentle breather or close the app whenever you are ready.`;

  return (
    <CadenceContext.Provider value={contextValue}>
      <div
        ref={contentRef}
        aria-hidden={isEndCardOpen || undefined}
        className="flex-1 min-h-0 flex flex-col w-full"
      >
        {children}
      </div>

      <ModalPortal isOpen={isEndCardOpen}>
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cozy session pause"
          data-testid="cozy-cadence-dialog"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              dismissEndCard();
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-sm"
        >
          <div className="relative w-full max-w-lg rounded-3xl border border-amber-300/40 bg-[var(--cozy-cream,#fdf6ec)] p-3 shadow-2xl dark:border-amber-500/30 dark:bg-stone-900">
            <button
              ref={closeBtnRef}
              type="button"
              onClick={dismissEndCard}
              aria-label="Close session pause dialog"
              className="absolute right-4 top-4 z-10 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-amber-500/15 text-stone-800 transition-colors hover:bg-amber-500/25 dark:bg-stone-800 dark:text-stone-100 dark:hover:bg-stone-700"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>

            <ChapterEndCard
              chapterNumber={chapterNumber}
              unitsReviewed={unitsReviewed}
              headline="Time for a cozy pause"
              subtext={subtext}
              onStepAway={dismissEndCard}
              onLoadNextChapter={handleLoadNextChapter}
              className="!border-amber-200/70 !bg-[#fffaf2] !text-stone-900 !shadow-none dark:!border-stone-700 dark:!bg-stone-950 dark:!text-stone-100"
            >
              <div
                data-testid="cozy-cadence-summary"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/50 bg-amber-500/10 px-4 py-3.5 text-stone-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-stone-100"
              >
                <div className="flex items-center gap-2.5">
                  <Coffee
                    className="h-5 w-5 text-amber-700 dark:text-amber-300"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-stone-700 dark:text-stone-300">
                      Points in your cozy jar
                    </p>
                    <p className="text-lg font-bold tabular-nums text-stone-900 dark:text-amber-200">
                      {points} pts
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-semibold text-stone-900 dark:text-amber-200">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  {session.currentCount} swipes
                </span>
              </div>
            </ChapterEndCard>
          </div>
        </div>
      </ModalPortal>
    </CadenceContext.Provider>
  );
}
