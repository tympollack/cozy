import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PostCard } from '@/components/PostCard';
import type { FeedPost } from '@/store/useCozyStore';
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

vi.mock('@/app/actions/stickerActions', () => ({
  reupSticker: vi.fn().mockResolvedValue({ success: true }),
}));

vi.mock('@/app/actions/waterfallActions', () => ({
  sendPorchWarmth: vi.fn().mockResolvedValue({ success: true }),
}));

const stressPost: FeedPost = {
  id: 'overflow-stress-post',
  user_id: 'user-stress-998877',
  light_img_url: 'https://cdn.cozy.space/stress-day.jpg',
  dark_img_url: 'https://cdn.cozy.space/stress-night.jpg',
  obfuscated_location_hash: 'San Francisco Bay Peninsula, California',
  cheer_count: 999,
  has_cheered: false,
  is_toxic: false,
  claimed_by_user_id: 'owner-1',
  created_at: new Date().toISOString(),
  stickers: [
    {
      id: 'sticker-decayed-1',
      sticker_url: 'https://cdn.cozy.space/sticker.png',
      cost: 20,
      decay_rate_per_day: 0.25,
      placed_at: '2026-01-01T00:00:00.000Z',
      last_reup_at: '2026-01-01T00:00:00.000Z',
      placed_by_user_id: 'user-2',
      x_percent: 50,
      y_percent: 45,
      rotation_degrees: 12,
    },
  ],
  item_pins: [
    {
      id: 'pin-left',
      user_id: 'user-1',
      title: 'Handwoven Wool Throw',
      url: 'https://makerverse.com/item/wool-throw',
      x_percent: 20,
      y_percent: 40,
    },
    {
      id: 'pin-right-edge',
      user_id: 'user-1',
      title: 'Ceramic Pour-Over Kettle',
      url: 'https://makerverse.com/item/kettle',
      x_percent: 88,
      y_percent: 40,
    },
  ],
};

describe('PostCard Mobile Screen Overflow & Containment Suite (TASK-COZY-RETROFIT-FEED-SWIPER)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
  ] as const)('prevents horizontal overflow and preserves tap targets on %s', (_key, preset) => {
    simulateMobileViewport(preset);
    const { container } = render(<PostCard post={stressPost} onCheer={async () => {}} />);

    expect(() => assertMobileViewportClean(container.firstElementChild!, preset)).not.toThrow();

    // Header text truncates cleanly instead of squeezing Vibe Check badge
    const headerLabel = screen.getByText(/San Francisco Bay Peninsula, California/i);
    expect(headerLabel.className).toContain('truncate');
  });

  it('positions dual-capture Sun/Moon pill above the action bar instead of overlapping bottom controls', () => {
    simulateMobileViewport('iphoneSECompact');
    render(<PostCard post={stressPost} onCheer={async () => {}} />);

    const toggleBtn = screen.getByRole('button', { name: /Switch to (evening|daytime) view/i });
    expect(toggleBtn).toBeInTheDocument();
    // Should no longer be hardcoded at absolute bottom-28
    expect(toggleBtn.parentElement?.className).not.toContain('bottom-28');
    expect(toggleBtn.className).toContain('min-h-9');
  });

  it('flips right-edge shoppable pin popovers inward to prevent card clipping', () => {
    simulateMobileViewport('iphoneSECompact');
    render(<PostCard post={stressPost} onCheer={async () => {}} />);

    const leftPinPopover = screen.getByText('Handwoven Wool Throw').parentElement!;
    const rightPinPopover = screen.getByText('Ceramic Pour-Over Kettle').parentElement!;

    expect(leftPinPopover.className).toContain('left-6');
    expect(rightPinPopover.className).toContain('right-6');
    expect(rightPinPopover.className).toContain('max-w-[calc(100vw-4rem)]');
  });

  it('contains Send Porch Warmth modal within mobile viewport height and touch target rules', async () => {
    const preset = MOBILE_VIEWPORTS.iphoneSECompact;
    simulateMobileViewport(preset);
    const user = userEvent.setup();

    const { container } = render(<PostCard post={stressPost} onCheer={async () => {}} />);
    await user.click(screen.getByRole('button', { name: /Warmth/i }));

    const heading = screen.getByText('Send Porch Warmth');
    expect(heading).toBeInTheDocument();

    const modalFrame = heading.closest('div.max-w-sm')!;
    expect(modalFrame.className).toContain('max-h-[85dvh]');
    expect(modalFrame.className).toContain('overflow-y-auto');

    expect(() => assertMobileViewportClean(container.firstElementChild!, preset)).not.toThrow();
  });
});
