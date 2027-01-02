'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { PostCard } from '@/components/PostCard';
import { useCozyStore } from '@/store/useCozyStore';
import { getFeed } from '@/app/actions/postActions';
import { cheerPost } from '@/app/actions/cheerActions';
import { useCozyCadence } from '@/components/CadenceOfframpWrapper';
import type { FeedPost } from '@/store/useCozyStore';
import { Home, RefreshCw, Sparkles, X } from 'lucide-react';
import { getPendingInviteToken, isValidInviteCode, normalizeInviteCode, storePendingInviteToken } from '@/lib/inviteCode';
import { sanitizeNextUrl } from '@/lib/env';
import { ModalPortal } from '@/components/ModalPortal';

const GUEST_SWIPE_LIMIT = 10;
const GUEST_SWIPE_STORAGE_KEY = 'cozy_guest_swipe_count';

interface FeedSwiperProps {
  initialPosts: FeedPost[];
  initialCursor: string | null;
  isAuthenticated?: boolean;
  currentUserId?: string | null;
  inviteToken?: string | null;
}

const CARD_OFFSET = 12;  // px between stacked cards
const CARD_SCALE  = 0.04; // scale decrement per depth level

export function FeedSwiper({
  initialPosts,
  initialCursor,
  isAuthenticated = false,
  currentUserId = null,
  inviteToken = null,
}: FeedSwiperProps) {
  const { appendFeed, setFeedCursor, feed, feedCursor, removeFromFeed, setPoints, addPoints } =
    useCozyStore();
  const { recordSwipe } = useCozyCadence();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [guestSwipes, setGuestSwipes] = useState(0);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [activeInviteToken, setActiveInviteToken] = useState<string | null>(() =>
    isValidInviteCode(inviteToken) ? normalizeInviteCode(inviteToken) : null
  );
  const [isDragging, setIsDragging] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [dragY, setDragY] = useState(0);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isEmpty, setIsEmpty] = useState(false);
  const [hasHydrated, setHasHydrated] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const cardRef = useRef<HTMLDivElement>(null);

  // Hydrate store with server-fetched initial data and restore guest preview counter
  useEffect(() => {
    if (initialPosts.length > 0) {
      appendFeed(initialPosts);
      setFeedCursor(initialCursor);
    }
    setHasHydrated(true);
    if (isValidInviteCode(inviteToken)) {
      const normalized = normalizeInviteCode(inviteToken);
      storePendingInviteToken(normalized);
      setActiveInviteToken(normalized);
    } else if (typeof window !== 'undefined') {
      const stored = getPendingInviteToken();
      if (stored) setActiveInviteToken(stored);
    }
    if (!isAuthenticated && typeof window !== 'undefined') {
      try {
        const storedCount = Number(window.sessionStorage.getItem(GUEST_SWIPE_STORAGE_KEY) || '0');
        if (Number.isFinite(storedCount) && storedCount > 0) {
          setGuestSwipes(Math.min(GUEST_SWIPE_LIMIT, Math.floor(storedCount)));
        }
      } catch {
        // ignore storage errors
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visiblePosts = feed.slice(currentIndex, currentIndex + 3);

  // Fetch more when within 2 cards of the end
  useEffect(() => {
    if (feed.length - currentIndex <= 2 && feedCursor && !isLoadingMore) {
      setIsLoadingMore(true);
      getFeed(feedCursor).then(({ posts, nextCursor }) => {
        if (posts.length > 0) {
          appendFeed(posts);
          setFeedCursor(nextCursor);
        } else {
          setIsEmpty(true);
        }
        setIsLoadingMore(false);
      });
    }
  }, [currentIndex, feed.length, feedCursor, isLoadingMore, appendFeed, setFeedCursor]);

  // --- Swipe/drag logic ---
  const SWIPE_THRESHOLD = 80;

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    // If user tapped a button, link, input, pin, or interactive control, do not capture pointer for card swipe
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, [role="button"], .pointer-events-auto, [data-interactive="true"]')) {
      return;
    }

    dragStartRef.current = { x: e.clientX, y: e.clientY };
    setIsDragging(true);
    cardRef.current?.setPointerCapture?.(e.pointerId);
  }, []);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!isDragging) return;
    setDragX(e.clientX - dragStartRef.current.x);
    setDragY(e.clientY - dragStartRef.current.y);
  }, [isDragging]);

  const dismiss = useCallback(() => {
    if (!isAuthenticated) {
      const nextCount = Math.max(currentIndex + 1, guestSwipes + 1);
      if (nextCount > GUEST_SWIPE_LIMIT) {
        setShowAuthModal(true);
        setDragX(0);
        setDragY(0);
        setIsDragging(false);
        return;
      }
      setGuestSwipes(nextCount);
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.setItem(GUEST_SWIPE_STORAGE_KEY, String(nextCount));
        } catch {
          // ignore
        }
      }
    }
    setCurrentIndex((i) => i + 1);
    setDragX(0);
    setDragY(0);
    setIsDragging(false);
    recordSwipe();
  }, [isAuthenticated, currentIndex, guestSwipes, recordSwipe]);

  const onPointerUp = useCallback(() => {
    if (!isDragging) return;
    if (Math.abs(dragX) > SWIPE_THRESHOLD) {
      dismiss();
    } else {
      setDragX(0);
      setDragY(0);
    }
    setIsDragging(false);
  }, [isDragging, dragX, dismiss]);

  // --- Cheer handler ---
  const handleCheer = useCallback(async (postId: string): Promise<boolean> => {
    if (!isAuthenticated) {
      setShowAuthModal(true);
      return false;
    }
    const result = await cheerPost(postId);
    if (result.success && result.newPoints !== undefined) {
      setPoints(result.newPoints);
      return true;
    }
    return false;
  }, [isAuthenticated, setPoints]);

  const loginTarget = sanitizeNextUrl(
    activeInviteToken ? `/join/${activeInviteToken}` : '/feed',
    '/feed'
  );
  const loginHref = `/login?next=${encodeURIComponent(loginTarget)}`;

  // --- Empty state & Auth gating ---
  const hitAuthLimit = !isAuthenticated && (currentIndex >= GUEST_SWIPE_LIMIT || guestSwipes >= GUEST_SWIPE_LIMIT);

  if (hitAuthLimit) {
    return (
      <div
        data-testid="guest-swipe-gate"
        className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center w-full max-w-sm py-6 px-6 text-center"
      >
        <div className="cozy-glass rounded-3xl p-7 space-y-4 shadow-2xl border border-amber-500/30 w-full">
          <Home className="w-12 h-12 text-[--cozy-bark] mx-auto opacity-70" />
          <h2 className="text-xl font-extrabold text-[--cozy-bark]">Sign in to see more</h2>
          <p className="text-sm text-[--cozy-muted]">
            You explored all 10 guest preview spaces! Sign in with SunShade SSO to keep swiping, cheer neighbors, and share your own cozy nook.
          </p>
          <a
            href={loginHref}
            data-testid="guest-gate-login-link"
            className="inline-flex min-h-11 items-center justify-center bg-amber-500 hover:bg-amber-600 text-stone-950 px-8 py-3 rounded-full font-bold shadow-md transition-colors w-full"
          >
            Continue with SunShade SSO
          </a>
        </div>
      </div>
    );
  }

  // --- Empty / exhausted state (including short guest previews with < 10 posts) ---
  const isFeedExhausted =
    visiblePosts.length === 0 &&
    !isLoadingMore &&
    (isEmpty || (hasHydrated && !feedCursor && initialPosts.length > 0));

  if (isFeedExhausted) {
    if (!isAuthenticated) {
      return (
        <div
          data-testid="guest-preview-complete"
          className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center w-full max-w-sm py-6 px-6 text-center"
        >
          <div className="cozy-glass rounded-3xl p-7 space-y-4 shadow-2xl border border-amber-500/30 w-full">
            <Home className="w-12 h-12 text-[--cozy-bark] mx-auto opacity-70" />
            <h2 className="text-xl font-extrabold text-[--cozy-bark]">You explored all preview spaces</h2>
            <p className="text-sm text-[--cozy-muted]">
              Sign in with SunShade SSO to keep discovering cozy homes, cheer neighbors, and share your own nook.
            </p>
            <a
              href={loginHref}
              data-testid="guest-complete-login-link"
              className="inline-flex min-h-11 items-center justify-center bg-amber-500 hover:bg-amber-600 text-stone-950 px-8 py-3 rounded-full font-bold shadow-md transition-colors w-full"
            >
              Continue with SunShade SSO
            </a>
          </div>
        </div>
      );
    }

    return (
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-center gap-6 py-8 sm:py-16 px-4 text-center">
        <div className="text-6xl" role="img" aria-label="House">🏡</div>
        <div>
          <h2 className="text-xl font-700 text-[--cozy-bark] mb-2">You've seen it all!</h2>
          <p className="text-sm text-[--cozy-muted]">Check back later for new cozy spaces.</p>
        </div>
        <button
          id="feed-refresh-btn"
          onClick={() => {
            setCurrentIndex(0);
            setIsEmpty(false);
          }}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-600
            bg-[--cozy-rust] text-white hover:opacity-90 active:scale-95 transition-all cozy-shadow"
        >
          <RefreshCw size={14} aria-hidden="true" />
          Start over
        </button>
      </div>
    );
  }

  // --- Loading skeleton ---
  if (visiblePosts.length === 0) {
    return (
      <div className="card-stack w-full min-h-[320px] mx-auto">
        {[...Array(3)].map((_, i) => (
          <div
            key={i}
            className="swipe-card bg-[--cozy-warm] animate-pulse"
            style={{
              transform: `translateY(${i * CARD_OFFSET}px) scale(${1 - i * CARD_SCALE})`,
              zIndex: 3 - i,
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <div
      data-testid="feed-swiper-container"
      className="w-full max-w-lg mx-auto flex-1 min-h-0 flex flex-col items-center justify-center gap-3 sm:gap-5 overflow-x-hidden relative"
    >
      {/* Card stack */}
      <div
        id="feed-card-stack"
        className="card-stack w-full min-h-[320px]"
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
      >
        {visiblePosts.map((post, depth) => {
          const isTop = depth === 0;
          const rotate = isTop && isDragging ? dragX * 0.06 : 0;
          const translateX = isTop && isDragging ? dragX : 0;
          const translateY = isTop && isDragging ? dragY * 0.3 : depth * CARD_OFFSET;
          const scale = isTop ? 1 : 1 - depth * CARD_SCALE;

          return (
            <div
              key={post.id}
              ref={isTop ? cardRef : undefined}
              style={{
                transform: `translateX(${translateX}px) translateY(${translateY}px) rotate(${rotate}deg) scale(${scale})`,
                zIndex: 10 - depth,
                transition: isDragging && isTop ? 'none' : 'transform 0.35s cubic-bezier(0.34, 1.4, 0.64, 1)',
              }}
              onPointerDown={isTop ? onPointerDown : undefined}
              className={`swipe-card absolute inset-0 m-auto ${isTop ? 'card-enter' : ''}`}
              aria-hidden={!isTop}
            >
              <PostCard
                post={post}
                currentUserId={currentUserId}
                onAuthRequired={() => setShowAuthModal(true)}
                onCheer={() => handleCheer(post.id)}
              />
            </div>
          );
        })}
      </div>

      {/* Skip button */}
      {visiblePosts.length > 0 && (
        <button
          id="feed-skip-btn"
          onClick={dismiss}
          className="min-h-9 py-2 text-sm text-[--cozy-muted] hover:text-[--cozy-rust] transition-colors
            flex items-center gap-1.5 underline underline-offset-4"
          aria-label="Skip to next post"
        >
          Skip this one →
        </button>
      )}

      {/* Loading indicator */}
      {isLoadingMore && (
        <p className="text-xs text-[--cozy-muted]" aria-live="polite">
          Loading more spaces…
        </p>
      )}

      {/* Card counter */}
      <p className="text-xs text-[--cozy-muted]/60 tabular-nums" aria-live="polite">
        {Math.max(0, feed.length - currentIndex)} homes left to explore
      </p>

      {/* Frosted-glass SSO modal triggered on swipe #11 or guest write actions */}
      <ModalPortal isOpen={showAuthModal && !isAuthenticated}>
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sign in to Cozy"
          data-testid="guest-sso-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/70 backdrop-blur-md"
        >
          <div className="cozy-glass relative w-full max-w-sm rounded-3xl p-6 text-center space-y-4 shadow-2xl border border-amber-500/35">
            <button
              type="button"
              onClick={() => setShowAuthModal(false)}
              aria-label="Close sign in dialog"
              className="absolute top-3 right-3 w-9 h-9 rounded-full flex items-center justify-center text-stone-700 dark:text-stone-200 hover:bg-black/10 cursor-pointer"
            >
              <X size={16} />
            </button>
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center mx-auto">
              <Sparkles size={22} className="text-[var(--cozy-gold)]" />
            </div>
            <h2 className="text-lg font-extrabold text-[--cozy-bark]">
              Join Cozy via SunShade SSO
            </h2>
            <p className="text-xs text-[--cozy-muted] leading-relaxed">
              Sign in to keep exploring beyond the 10-space guest preview, cheer neighbors, and leave Calling Cards.
            </p>
            <a
              href={loginHref}
              data-testid="guest-sso-modal-login-link"
              className="inline-flex w-full min-h-11 items-center justify-center rounded-full bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold text-sm px-6 py-2.5 shadow-md transition-colors"
            >
              Sign in with .sunshade.icu
            </a>
          </div>
        </div>
      </ModalPortal>
    </div>
  );
}
