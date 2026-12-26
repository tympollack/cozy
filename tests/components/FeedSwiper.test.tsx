import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FeedSwiper } from '@/app/feed/FeedSwiper';
import { useCozyStore, type FeedPost } from '@/store/useCozyStore';
import {
  MOBILE_VIEWPORTS,
  simulateMobileViewport,
  resetSimulatedViewport,
  assertMobileViewportClean,
} from '@/tests/mocks/viewport';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: React.ComponentProps<'a'> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const mockGetFeed = vi.fn().mockResolvedValue({ posts: [], nextCursor: null });
vi.mock('@/app/actions/postActions', () => ({
  getFeed: (...args: unknown[]) => mockGetFeed(...args),
}));

const mockCheerPost = vi.fn().mockResolvedValue({ success: true, newPoints: 105 });
vi.mock('@/app/actions/cheerActions', () => ({
  cheerPost: (...args: unknown[]) => mockCheerPost(...args),
}));

vi.mock('@/app/actions/stickerActions', () => ({
  reupSticker: vi.fn().mockResolvedValue({ success: true }),
}));

vi.mock('@/app/actions/waterfallActions', () => ({
  sendPorchWarmth: vi.fn().mockResolvedValue({ success: true }),
}));

function makePost(index: number, overrides: Partial<FeedPost> = {}): FeedPost {
  return {
    id: `feed-post-${index}`,
    user_id: `user-${index}-abcdef`,
    light_img_url: `https://cdn.cozy.space/day-${index}.jpg`,
    dark_img_url: `https://cdn.cozy.space/night-${index}.jpg`,
    obfuscated_location_hash: '9q8yy',
    cheer_count: index + 2,
    has_cheered: false,
    is_toxic: false,
    stickers: [],
    item_pins: [],
    created_at: new Date().toISOString(),
    claimed_by_user_id: index % 2 === 0 ? `claim-${index}` : null,
    ...overrides,
  };
}

function renderViewportLockedFeed(
  posts: FeedPost[],
  options: { isAuthenticated?: boolean; cursor?: string | null; showProgressPill?: boolean } = {}
) {
  return render(
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden">
      <main className="flex-1 min-h-0 flex flex-col relative overflow-y-auto w-full pt-14">
        <div className="cozy-page-bg min-h-full flex-1 relative overflow-x-hidden w-full flex flex-col items-center px-4 pt-4 sm:pt-6 pb-4 sm:pb-6">
          <div className="w-full max-w-lg mb-4 text-center space-y-3">
            <div>
              <h1 className="text-2xl font-800 text-[--cozy-bark]">Your Feed</h1>
              <p className="text-sm text-[--cozy-muted] mt-1">
                Swipe through cozy spaces near and far ✨
              </p>
            </div>
            {options.showProgressPill && (
              <div data-testid="circadian-pill-slot" className="flex justify-center">
                <span>Morning light window</span>
              </div>
            )}
          </div>
          <FeedSwiper
            initialPosts={posts}
            initialCursor={options.cursor ?? null}
            isAuthenticated={options.isAuthenticated ?? true}
          />
        </div>
      </main>
    </div>
  );
}

describe('FeedSwiper Viewport Lock & Overflow Boundary Suite (TASK-COZY-RETROFIT-FEED-SWIPER)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    useCozyStore.setState({
      feed: [],
      feedCursor: null,
      points: 100,
    });
  });

  afterEach(() => {
    resetSimulatedViewport();
  });

  it.each([
    ['iphoneSECompact', MOBILE_VIEWPORTS.iphoneSECompact],
    ['androidCompact', MOBILE_VIEWPORTS.androidCompact],
    ['iphoneSE', MOBILE_VIEWPORTS.iphoneSE],
    ['iphone14', MOBILE_VIEWPORTS.iphone14],
    ['pixel7', MOBILE_VIEWPORTS.pixel7],
  ] as const)('maintains viewport lock and zero screen overflow on %s', (_key, preset) => {
    simulateMobileViewport(preset);
    const posts = [
      makePost(1, { obfuscated_location_hash: 'San Francisco Peninsula, CA' }),
      makePost(2),
      makePost(3),
    ];

    const { container } = renderViewportLockedFeed(posts);

    expect(screen.getByText(/3 homes left to explore/i)).toBeInTheDocument();
    expect(() => assertMobileViewportClean(container.firstElementChild!, preset)).not.toThrow();
  });

  it('clips horizontal swipe drag transforms inside overflow-x-hidden swiper container', () => {
    const preset = MOBILE_VIEWPORTS.iphoneSECompact;
    simulateMobileViewport(preset);
    const posts = [makePost(1), makePost(2)];

    const { container } = renderViewportLockedFeed(posts);
    const swiperContainer = screen.getByTestId('feed-swiper-container');
    expect(swiperContainer.className).toContain('overflow-x-hidden');
    expect(swiperContainer.className).toContain('min-h-0');

    const stack = document.getElementById('feed-card-stack')!;
    const topCard = stack.firstElementChild as HTMLElement;
    expect(topCard).toBeTruthy();

    fireEvent.pointerDown(topCard, { clientX: 100, clientY: 200, pointerId: 1 });
    fireEvent.pointerMove(stack, { clientX: 240, clientY: 205, pointerId: 1 });

    // Card is translated +140px horizontally, but clipped cleanly inside swiperContainer
    expect(topCard.style.transform).toContain('translateX(140px)');
    expect(() => assertMobileViewportClean(container.firstElementChild!, preset)).not.toThrow();

    // Releasing past SWIPE_THRESHOLD (80px) advances to next card
    fireEvent.pointerUp(stack);
    expect(screen.getByText(/1 homes left to explore/i)).toBeInTheDocument();
  });

  it('does not capture swipe pointer when tapping interactive PostCard controls', () => {
    simulateMobileViewport('iphone14');
    const setPointerCaptureSpy = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', {
      configurable: true,
      writable: true,
      value: setPointerCaptureSpy,
    });

    const posts = [makePost(1), makePost(2)];
    renderViewportLockedFeed(posts);

    const cheerButton = document.getElementById('cheer-btn-feed-post-1')!;
    fireEvent.pointerDown(cheerButton, { clientX: 50, clientY: 400, pointerId: 1 });

    expect(setPointerCaptureSpy).not.toHaveBeenCalled();
  });

  it('keeps auth gate and empty/skip states within mobile viewport boundaries', async () => {
    const preset = MOBILE_VIEWPORTS.iphoneSE;
    simulateMobileViewport(preset);
    const user = userEvent.setup();
    const posts = Array.from({ length: 11 }, (_, idx) => makePost(idx + 1));

    const { container } = renderViewportLockedFeed(posts, { isAuthenticated: false });

    const skipBtn = document.getElementById('feed-skip-btn')!;
    for (let i = 0; i < 10; i++) {
      await user.click(skipBtn);
    }

    expect(screen.getByText(/Sign in to see more/i)).toBeInTheDocument();
    expect(() => assertMobileViewportClean(container.firstElementChild!, preset)).not.toThrow();
  });

  it('preserves card stack min-height and allows outer main scroll on short landscape screens (800x500)', () => {
    const shortLandscape = {
      name: 'Short Landscape Window',
      width: 800,
      height: 500,
      deviceScaleFactor: 1,
      isMobile: false,
      hasTouch: false,
    };
    simulateMobileViewport(shortLandscape);
    const posts = [makePost(1), makePost(2)];

    const { container } = renderViewportLockedFeed(posts, { showProgressPill: true });
    const stack = document.getElementById('feed-card-stack')!;
    expect(stack.className).toContain('min-h-[320px]');
    expect(() => assertMobileViewportClean(container.firstElementChild!, shortLandscape)).not.toThrow();
  });

  it('keeps loading skeleton bounded within mobile viewport when feed is empty and loading', () => {
    const preset = MOBILE_VIEWPORTS.iphoneSECompact;
    simulateMobileViewport(preset);

    const { container } = renderViewportLockedFeed([]);
    const skeletonStack = container.querySelector('.card-stack');
    expect(skeletonStack).toBeInTheDocument();
    expect(skeletonStack?.className).toContain('min-h-[320px]');
    expect(() => assertMobileViewportClean(container.firstElementChild!, preset)).not.toThrow();
  });

  it('shows sign-in end state when a short guest preview (< 10 posts) finishes with no cursor', async () => {
    const user = userEvent.setup();
    const posts = Array.from({ length: 8 }, (_, idx) => makePost(idx + 1));

    renderViewportLockedFeed(posts, { isAuthenticated: false, cursor: null });

    const skipBtn = document.getElementById('feed-skip-btn')!;
    for (let i = 0; i < 8; i++) {
      await user.click(skipBtn);
    }

    expect(screen.getByTestId('guest-preview-complete')).toBeInTheDocument();
    expect(screen.getByTestId('guest-complete-login-link')).toBeInTheDocument();
  });

  it('reverts optimistic cheer state when guest taps Cheer and dismisses SSO modal', async () => {
    const user = userEvent.setup();
    const posts = [makePost(1, { cheer_count: 4, has_cheered: false })];

    renderViewportLockedFeed(posts, { isAuthenticated: false, cursor: null });

    const cheerBtn = document.getElementById('cheer-btn-feed-post-1')!;
    await user.click(cheerBtn);

    expect(screen.getByTestId('guest-sso-modal')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Close sign in dialog/i }));

    expect(screen.queryByTestId('guest-sso-modal')).not.toBeInTheDocument();
    expect(cheerBtn).not.toBeDisabled();
    expect(cheerBtn).toHaveTextContent('4');
  });
});
