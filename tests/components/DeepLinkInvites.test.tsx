import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isValidInviteCode, normalizeInviteCode, buildJoinPath } from '@/lib/inviteCode';
import { InviteCard } from '@/components/InviteCard';
import { InviteCodePill } from '@/components/InviteCodePill';
import { resolveNavbarLoginHref } from '@/components/NavbarSignInLink';
import { FeedSwiper } from '@/app/feed/FeedSwiper';
import { useCozyStore, type FeedPost } from '@/store/useCozyStore';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('@/app/actions/groupActions', () => ({
  joinGroup: vi.fn().mockResolvedValue({ success: true, groupId: 'grp-1' }),
}));

vi.mock('@/app/actions/postActions', () => ({
  getFeed: vi.fn().mockResolvedValue({ posts: [], nextCursor: null }),
}));

vi.mock('@/app/actions/cheerActions', () => ({
  cheerPost: vi.fn().mockResolvedValue({ success: true, newPoints: 10 }),
}));

function makeGuestPosts(count: number): FeedPost[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `guest-post-${i + 1}`,
    user_id: `owner-${i + 1}`,
    light_img_url: '/images/interiors/cottage.jpg',
    dark_img_url: '/images/interiors/cottage.jpg',
    obfuscated_location_hash: 'dr5r',
    cheer_count: i,
    has_cheered: false,
    is_toxic: false,
    stickers: [],
    item_pins: [],
    created_at: '2026-12-01T12:00:00.000Z',
  }));
}

describe('Deep-Link Invites & 10-Card Guest Swipe Preview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    useCozyStore.setState({ feed: [], feedCursor: null });
  });

  it('validates 6-character and legacy 8-character invite codes strictly', () => {
    expect(isValidInviteCode('ABC123')).toBe(true);
    expect(isValidInviteCode('a3f7b2c1')).toBe(true);
    expect(isValidInviteCode('12345')).toBe(false);
    expect(isValidInviteCode('../etc')).toBe(false);
    expect(normalizeInviteCode('  AbC123  ')).toBe('abc123');
    expect(buildJoinPath('ABC123')).toBe('/join/abc123');
    expect(buildJoinPath('bad!')).toBeNull();
  });

  it('routes unauthenticated InviteCard clicks to /login preserving /join/<code>', () => {
    render(
      <InviteCard
        group={{
          id: 'grp-1',
          name: 'Mossy Hearth',
          inviteCode: 'abc123',
          memberCount: 2,
          maxMembers: 8,
          members: [],
        }}
        isAuthenticated={false}
      />
    );

    const loginCta = screen.getByTestId('invite-login-cta');
    expect(loginCta).toHaveAttribute('href', '/login?next=%2Fjoin%2Fabc123');
  });

  it('copies the raw invite code on InviteCodePill tap (Share fallback copies URL)', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(<InviteCodePill code="ABC123" groupName="Mossy Hearth" />);
    await user.click(screen.getByTitle(/Tap to copy code/i));

    expect(writeText).toHaveBeenCalledWith('ABC123');
    expect(resolveNavbarLoginHref('ABC123', null)).toBe('/login?next=%2Fjoin%2Fabc123');
    expect(resolveNavbarLoginHref(null, 'XYZ789')).toBe('/login?next=%2Fjoin%2Fxyz789');
    expect(resolveNavbarLoginHref(null, 'XYZ789', '/join/abc123')).toBe('/login?next=%2Fjoin%2Fabc123');
    expect(resolveNavbarLoginHref('bad!', null)).toBe('/login?next=%2Ffeed');
  });

  it('lets guests swipe 10 cards and gates on card 11 while preserving invite token', async () => {
    const user = userEvent.setup();
    render(
      <FeedSwiper
        initialPosts={makeGuestPosts(12)}
        initialCursor={null}
        isAuthenticated={false}
        inviteToken="ABC123"
      />
    );

    for (let i = 0; i < 10; i++) {
      await user.click(screen.getByRole('button', { name: /Skip to next post/i }));
    }

    expect(screen.getByTestId('guest-swipe-gate')).toBeInTheDocument();
    expect(screen.getByTestId('guest-gate-login-link')).toHaveAttribute(
      'href',
      '/login?next=%2Fjoin%2Fabc123'
    );
  });
});
