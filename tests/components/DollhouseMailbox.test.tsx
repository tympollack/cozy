import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DollhouseMailbox } from '@/components/DollhouseMailbox';

const mockAcceptCallingCard = vi.fn();
const mockDeclineCallingCard = vi.fn();
const mockSendCallingCard = vi.fn();
const mockGetPrivateNotes = vi.fn();

vi.mock('next/navigation', () => ({
  usePathname: () => '/profile/maya',
}));

vi.mock('@/app/actions/neighborActions', () => ({
  sendCallingCard: (...args: unknown[]) => mockSendCallingCard(...args),
  respondCallingCard: (peerId: string, accept: boolean, path?: string) =>
    accept ? mockAcceptCallingCard(peerId, path) : mockDeclineCallingCard(peerId, path),
}));

vi.mock('@/app/actions/peerActions', () => ({
  sendCallingCard: (...args: unknown[]) => mockSendCallingCard(...args),
  acceptCallingCard: (...args: unknown[]) => mockAcceptCallingCard(...args),
  declineCallingCard: (...args: unknown[]) => mockDeclineCallingCard(...args),
}));

vi.mock('@/app/actions/vibeActions', () => ({
  getPrivateNotes: (...args: unknown[]) => mockGetPrivateNotes(...args),
}));

describe('DollhouseMailbox Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetPrivateNotes.mockResolvedValue([
      {
        id: 'note-1',
        senderId: 'user-sender',
        senderName: 'Sam',
        recipientId: 'user-me',
        message: 'Hope you have a peaceful morning! ☕',
        sentAt: new Date().toISOString(),
      },
    ]);
  });

  it('renders mailbox button with pending cards count for owner', () => {
    const pendingCards = [
      {
        peerId: 'peer-1',
        requesterId: 'req-1',
        requesterName: 'Robin',
        sentAt: new Date().toISOString(),
      },
    ];

    render(
      <DollhouseMailbox
        isOwner={true}
        peerStatus="none"
        pendingCards={pendingCards}
        recipientId="user-me"
        currentUserId="user-me"
      />
    );

    expect(screen.getByText(/1 card/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open Mailbox/i })).toBeInTheDocument();
  });

  it('opens Mailbox modal and allows accepting or declining calling cards', async () => {
    const user = userEvent.setup();
    mockAcceptCallingCard.mockResolvedValue({ success: true, newPoints: 105 });
    mockDeclineCallingCard.mockResolvedValue({ success: true });

    const pendingCards = [
      {
        peerId: 'peer-card-42',
        requesterId: 'req-1',
        requesterName: 'Robin',
        sentAt: new Date().toISOString(),
      },
    ];

    render(
      <DollhouseMailbox
        isOwner={true}
        peerStatus="none"
        pendingCards={pendingCards}
        recipientId="user-me"
        currentUserId="user-me"
      />
    );

    const mailboxButton = screen.getByRole('button', { name: /Open Mailbox/i });
    await user.click(mailboxButton);

    expect(screen.getByText('Your Dollhouse Mailbox')).toBeInTheDocument();
    expect(screen.getByText('Robin')).toBeInTheDocument();

    // Decline card
    const declineButton = screen.getByTitle(/Decline/i);
    await user.click(declineButton);
    expect(mockDeclineCallingCard).toHaveBeenCalledWith('peer-card-42', '/profile/maya');
  });

  it('switches to Porch Support tab in mailbox modal and renders empty message when empty', async () => {
    const user = userEvent.setup();
    mockGetPrivateNotes.mockResolvedValueOnce([]);

    render(
      <DollhouseMailbox
        isOwner={true}
        peerStatus="none"
        pendingCards={[]}
        recipientId="user-me"
        currentUserId="user-me"
      />
    );

    const mailboxButton = screen.getByRole('button', { name: /Open Mailbox/i });
    await user.click(mailboxButton);

    const porchTab = screen.getByRole('button', { name: /Porch Support/i });
    await user.click(porchTab);

    expect(await screen.findByText(/No porch items yet/i)).toBeInTheDocument();
  });

  it('allows visitors to leave a Calling Card and handles send errors', async () => {
    const user = userEvent.setup();
    mockSendCallingCard.mockResolvedValue({ success: false, error: 'Insufficient points to leave a card.' });

    render(
      <DollhouseMailbox
        isOwner={false}
        peerStatus="none"
        pendingCards={[]}
        recipientId="user-host"
        currentUserId="user-visitor"
      />
    );

    const visitorButton = screen.getByRole('button', { name: /Leave Calling Card/i });
    await user.click(visitorButton);

    expect(mockSendCallingCard).toHaveBeenCalledWith('user-host', undefined, '/profile/maya');
    expect(await screen.findByText(/Insufficient points/i)).toBeInTheDocument();
  });

  it('renders sealed envelope for private notes and unseals with tactile unfold animation on click', async () => {
    const user = userEvent.setup();
    mockGetPrivateNotes.mockResolvedValue([
      {
        id: 'note-unseal-1',
        senderId: 'user-sender',
        senderName: 'Sam',
        recipientId: 'user-me',
        message: 'Hope you have a peaceful morning! ☕',
        sentAt: new Date().toISOString(),
      },
    ]);

    render(
      <DollhouseMailbox
        isOwner={true}
        peerStatus="none"
        pendingCards={[]}
        recipientId="user-me"
        currentUserId="user-me"
      />
    );

    const mailboxButton = screen.getByRole('button', { name: /Open Mailbox/i });
    await user.click(mailboxButton);

    const porchTab = screen.getByRole('button', { name: /Porch Support/i });
    await user.click(porchTab);

    // Sealed envelope shows sender and sealed prompt
    expect(await screen.findByText('From Sam')).toBeInTheDocument();
    expect(screen.getByText(/Sealed envelope · Tap to unseal/i)).toBeInTheDocument();
    expect(screen.getByText('Unseal')).toBeInTheDocument();

    // Click envelope to unseal and unfold parchment note
    const unsealButton = screen.getByRole('button', { name: /From Sam/i });
    await user.click(unsealButton);

    expect(await screen.findByText(/"Hope you have a peaceful morning! ☕"/i)).toBeInTheDocument();
    expect(screen.getByText(/Quiet Warmth & Support/i)).toBeInTheDocument();
    expect(screen.getByText('Fold')).toBeInTheDocument();
  });
});
