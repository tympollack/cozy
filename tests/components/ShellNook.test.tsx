import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ShellNook } from '@/components/ShellNook';
import { ProfileShellViewport } from '@/components/ProfileShellViewport';
import { SHELL_DEFINITIONS } from '@/config/shellDefinitions';
import type { UserPost } from '@/store/useCozyStore';

function buildPost(overrides: Partial<UserPost> = {}): UserPost {
  return {
    id: 'post-1',
    user_id: 'user-1',
    light_img_url: '/images/interiors/cottage.jpg',
    dark_img_url: '/images/interiors/cottage.jpg',
    obfuscated_location_hash: 'dr5r',
    cheer_count: 12,
    stickers: [
      {
        id: 'stk-fresh',
        sticker_url: '/images/habitats/cottage.jpg',
        cost: 5,
        decay_rate_per_day: 0.05,
        placed_at: new Date().toISOString(),
        last_reup_at: new Date().toISOString(),
        placed_by_user_id: 'user-2',
        x_percent: 40,
        y_percent: 50,
        rotation_degrees: 0,
      },
      {
        id: 'stk-decayed',
        sticker_url: '/images/habitats/campsite.jpg',
        cost: 5,
        decay_rate_per_day: 0.05,
        placed_at: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000).toISOString(),
        last_reup_at: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000).toISOString(),
        placed_by_user_id: 'user-3',
        x_percent: 60,
        y_percent: 40,
        rotation_degrees: 10,
      },
    ],
    item_pins: [],
    created_at: new Date().toISOString(),
    ...overrides,
  };
}

describe('ShellNook 2.5D Cutaway Rooms', () => {
  it('defines distinct architectural cutaway styles for all three shell themes', () => {
    const cottage = SHELL_DEFINITIONS.default_dollhouse;
    const campsite = SHELL_DEFINITIONS.cozy_campsite;
    const castle = SHELL_DEFINITIONS.stone_castle;

    expect(cottage.wallBorderStyle).not.toBe(campsite.wallBorderStyle);
    expect(campsite.wallBorderStyle).not.toBe(castle.wallBorderStyle);
    expect(cottage.ambientLightStyle).not.toBe(castle.ambientLightStyle);
    expect(cottage.floorGradientStyle).not.toBe(campsite.floorGradientStyle);
  });

  it('renders populated nook with cheer badge, inset frame, and 20-day decayed sticker opacity', () => {
    const slot = SHELL_DEFINITIONS.default_dollhouse.slots[0];
    const post = buildPost();
    const onViewPost = vi.fn();

    render(
      <ShellNook
        slot={slot}
        post={post}
        isOwner={true}
        frameClassName={SHELL_DEFINITIONS.default_dollhouse.nookFrameClass}
        onSelectEmptySlot={vi.fn()}
        onUnassignPost={vi.fn()}
        onViewPost={onViewPost}
      />
    );

    expect(screen.getByTestId(`occupied-nook-${slot.id}`)).toBeInTheDocument();
    expect(screen.getByTestId(`nook-cheer-badge-${slot.id}`)).toHaveTextContent('♥ 12');

    const freshSticker = screen.getByTestId('nook-sticker-stk-fresh');
    const decayedSticker = screen.getByTestId('nook-sticker-stk-decayed');
    expect(Number(freshSticker.getAttribute('data-opacity'))).toBeGreaterThan(0.95);
    expect(Number(decayedSticker.getAttribute('data-opacity'))).toBeCloseTo(0.2, 2);
  });

  it('renders empty owner nook with "+ Assign Space" CTA', async () => {
    const user = userEvent.setup();
    const slot = SHELL_DEFINITIONS.cozy_campsite.slots[0];
    const onSelectEmptySlot = vi.fn();

    render(
      <ShellNook
        slot={slot}
        isOwner={true}
        onSelectEmptySlot={onSelectEmptySlot}
        onUnassignPost={vi.fn()}
        onViewPost={vi.fn()}
      />
    );

    const assignBtn = screen.getByTestId(`empty-nook-${slot.id}`);
    expect(assignBtn).toHaveTextContent('+ Assign Space');
    await user.click(assignBtn);
    expect(onSelectEmptySlot).toHaveBeenCalledWith(slot);
  });

  it('renders locked slot with interactive "Unlock Room (1 Token)" button for owner', async () => {
    const user = userEvent.setup();
    const slot = SHELL_DEFINITIONS.stone_castle.slots[1];
    const onUnlockSlot = vi.fn();

    render(
      <ShellNook
        slot={slot}
        isOwner={true}
        isLocked={true}
        canUnlockWithToken={true}
        onUnlockSlot={onUnlockSlot}
        onSelectEmptySlot={vi.fn()}
        onUnassignPost={vi.fn()}
        onViewPost={vi.fn()}
      />
    );

    const unlockBtn = screen.getByTestId(`unlock-slot-btn-${slot.id}`);
    expect(unlockBtn).toHaveTextContent('Unlock Room (1 Token)');
    await user.click(unlockBtn);
    expect(onUnlockSlot).toHaveBeenCalledTimes(1);
  });

  it('keeps DollhouseMailbox and porch deck rendered in dollhouse view mode', () => {
    render(
      <ProfileShellViewport
        currentShell={SHELL_DEFINITIONS.default_dollhouse}
        shellType="default_dollhouse"
        viewMode="dollhouse"
        activeSlots={SHELL_DEFINITIONS.default_dollhouse.slots.slice(0, 1)}
        lockedSlots={SHELL_DEFINITIONS.default_dollhouse.slots.slice(1)}
        slottedPostMap={new Map()}
        isOwner={true}
        peerStatus="none"
        pendingCards={[]}
        recipientId="owner-1"
        currentUserId="owner-1"
        porchItems={[
          {
            id: 'gift-1',
            senderId: 'friend-1',
            senderName: 'Sunny',
            itemType: 'tea',
            message: 'Stay cozy!',
            createdAt: new Date().toISOString(),
          },
        ]}
        porchCheerParticles={[]}
        onPorchGiftClick={vi.fn()}
        onSelectEmptySlot={vi.fn()}
        onUnassignPost={vi.fn()}
        onViewPost={vi.fn()}
      />
    );

    expect(screen.getByTestId('shell-viewport-dollhouse')).toBeInTheDocument();
    expect(screen.getByTestId('dollhouse-porch-deck')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /mailbox/i })).toBeInTheDocument();
  });
});
