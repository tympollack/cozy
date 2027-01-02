import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { invalidateUserAvatarCache, primeUserAvatarCache } from '@digitalcanopy/ui/web';
import { FeedPostCard } from '@/components/FeedPostCard';
import { ProfileHeader } from '@/app/profile/ProfileHeader';
import { getAvatarStudioUrl } from '@/lib/env';
import type { FeedPost } from '@/store/useCozyStore';
import {
  MOBILE_VIEWPORTS,
  simulateMobileViewport,
  resetSimulatedViewport,
  assertMobileViewportClean,
} from '@/tests/mocks/viewport';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('@/hooks/useModalBackButton', () => ({
  useModalBackButton: () => {},
}));

vi.mock('@/app/actions/stickerActions', () => ({
  reupSticker: vi.fn(async () => ({ success: true })),
}));

vi.mock('@/app/actions/waterfallActions', () => ({
  sendPorchWarmth: vi.fn(async () => ({ success: true })),
}));

const samplePost: FeedPost = {
  id: 'post-101',
  user_id: 'user-abc-123',
  light_img_url: 'https://cdn.sunshade.icu/cozy/sample-day.webp',
  dark_img_url: '',
  is_toxic: false,
  cheer_count: 4,
  has_cheered: false,
  obfuscated_location_hash: '9q8yy',
  claimed_by_user_id: null,
  stickers: [],
  item_pins: [],
  created_at: '2026-12-04T00:00:00Z',
};

describe('Cozy AvatarChip Integration (TASK-AVATAR-COZY-HUB-WIRED)', () => {
  beforeEach(() => {
    invalidateUserAvatarCache();
  });

  afterEach(() => {
    resetSimulatedViewport();
  });

  it('renders pre-rendered AvatarChip on FeedPostCard with zero canvas nodes and no mobile overflow', () => {
    simulateMobileViewport('iphoneSECompact');
    primeUserAvatarCache('user-abc-123', {
      chip: 'https://assets.sunshade.icu/renders/user-abc-123/12/chip.webp',
      profile: 'https://assets.sunshade.icu/renders/user-abc-123/12/profile.webp',
      landscape: null,
    });

    const { container } = render(
      <FeedPostCard post={samplePost} onCheer={async () => {}} currentUserId="viewer-1" />
    );

    expect(container.querySelectorAll('canvas').length).toBe(0);
    const img = screen.getByTestId('feed-post-avatar-post-101-img') as HTMLImageElement;
    expect(img.src).toBe('https://assets.sunshade.icu/renders/user-abc-123/12/chip.webp');
    fireEvent.load(img);
    expect(img.className).toContain('opacity-100');
    expect(() =>
      assertMobileViewportClean(container.firstElementChild!, MOBILE_VIEWPORTS.iphoneSECompact)
    ).not.toThrow();
  });

  it('renders AvatarChip and environment-aware Edit Avatar CTA in ProfileHeader', () => {
    primeUserAvatarCache('owner-42', {
      chip: 'https://assets.sunshade.icu/renders/owner-42/99/chip.webp',
      profile: 'https://assets.sunshade.icu/renders/owner-42/99/profile.webp',
      landscape: null,
    });

    const { container } = render(
      <ProfileHeader
        postsCount={3}
        assignedCount={2}
        avatarStudioUrl="https://avatar.sunshade.icu"
        userId="owner-42"
        displayName="Cozy Creator"
      />
    );

    expect(container.querySelectorAll('canvas').length).toBe(0);
    const img = screen.getByTestId('cozy-profile-avatar-img') as HTMLImageElement;
    expect(img.src).toBe('https://assets.sunshade.icu/renders/owner-42/99/chip.webp');

    const editLink = screen.getByRole('link', { name: /Edit Avatar/i });
    expect(editLink.getAttribute('href')).toBe('https://avatar.sunshade.icu');
    expect(getAvatarStudioUrl('cozy-stag.sunshade.icu')).toBeNull();
    expect(getAvatarStudioUrl('cozy.sunshade.icu')).toBe('https://avatar.sunshade.icu');
  });

  it('normalizes and validates configured studio URLs', () => {
    vi.stubEnv('NEXT_PUBLIC_AVATAR_STUDIO_URL', 'https:/avatar-stag.sunshade.icu/');
    expect(getAvatarStudioUrl('cozy-stag.sunshade.icu')).toBe('https://avatar-stag.sunshade.icu');
    vi.stubEnv('NEXT_PUBLIC_AVATAR_STUDIO_URL', 'https://avatar-stag.sunshade.icu/studio/');
    expect(getAvatarStudioUrl('cozy-stag.sunshade.icu')).toBe('https://avatar-stag.sunshade.icu/studio');
    vi.stubEnv('NEXT_PUBLIC_AVATAR_STUDIO_URL', 'http://avatar-stag.sunshade.icu');
    expect(getAvatarStudioUrl('cozy-stag.sunshade.icu')).toBeNull();
    vi.unstubAllEnvs();
  });

  it('hides the Edit Avatar CTA when no valid studio URL is available', () => {
    render(
      <ProfileHeader
        postsCount={3}
        assignedCount={2}
        avatarStudioUrl={null}
        userId="owner-42"
        displayName="Cozy Creator"
      />
    );

    expect(screen.queryByRole('link', { name: /Edit Avatar/i })).not.toBeInTheDocument();
  });
});
