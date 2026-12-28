import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { VibeCheckModal } from '@/components/VibeCheckModal';
import { useCozyStore } from '@/store/useCozyStore';

const mockUpdateVibeStatus = vi.fn();
vi.mock('@/app/actions/vibeActions', () => ({
  updateVibeStatus: (...args: unknown[]) => mockUpdateVibeStatus(...args),
}));

const mockGetUser = vi.fn().mockResolvedValue({ data: { user: { id: 'u-1' } } });
const mockSend = vi.fn().mockResolvedValue({});
const mockSubscribe = vi.fn((cb: (status: string) => void) => cb('SUBSCRIBED'));
const mockChannel = vi.fn(() => ({
  subscribe: mockSubscribe,
  send: mockSend,
}));
const mockCreateBrowserClient = vi.fn(() => ({
  auth: {
    getUser: mockGetUser,
  },
  channel: mockChannel,
  removeChannel: vi.fn(),
}));

vi.mock('@/lib/supabase-browser', () => ({
  createBrowserClient: () => mockCreateBrowserClient(),
}));

describe('VibeCheckModal Contrast & Accessibility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useCozyStore.setState({
      vibeStatus: 'neutral',
      lastVibeCheckDate: null,
    });
    mockUpdateVibeStatus.mockResolvedValue({ success: true });
  });

  it('renders modal header, subheader, and accessible dismiss button', () => {
    render(<VibeCheckModal isOpen={true} onClose={vi.fn()} />);

    expect(screen.getByText('Daily Vibe Check')).toBeInTheDocument();
    
    // Subheader text with accessible classes
    const subheader = screen.getByText('Atmospheric Layer · How is your space today?');
    expect(subheader).toBeInTheDocument();
    expect(subheader.className).toContain('text-stone-400');

    // Canopy Modal primitive dismiss button
    const closeBtn = screen.getByRole('button', { name: /Close Vibe Check modal/i });
    expect(closeBtn).toBeInTheDocument();
    expect(closeBtn.className).toContain('p-1.5');
  });

  it('renders warm ambient explainer banner with harmonious palette and high-contrast typography', () => {
    render(<VibeCheckModal isOpen={true} onClose={vi.fn()} />);

    // Explainer headline
    const headline = screen.getByText(/"How's the weather in your space today\?"/i);
    expect(headline).toBeInTheDocument();
    expect(headline.className).toContain('text-stone-100');
    expect(headline.className).toContain('font-semibold');

    // Explainer subtext
    const subtext = screen.getByText(/Your status floating aura lets peers visually support you on the Village map/i);
    expect(subtext).toBeInTheDocument();
    expect(subtext.className).toContain('text-stone-300');

    // Explainer container surface
    const banner = headline.closest('div');
    expect(banner).not.toBeNull();
    expect(banner?.className).toContain('bg-amber-500/10');
    expect(banner?.className).toContain('border-amber-500/30');
  });

  it('renders accessible category divider headers with opacity icons', () => {
    render(<VibeCheckModal isOpen={true} onClose={vi.fn()} />);

    expect(screen.getByText('FEELING GOOD')).toBeInTheDocument();
    expect(screen.getByText('STEADY COZY')).toBeInTheDocument();
    expect(screen.getByText('NEED SOME WARMTH')).toBeInTheDocument();

    const goodHeader = screen.getByText('FEELING GOOD').closest('div');
    expect(goodHeader?.className).toContain('text-stone-300');
    expect(goodHeader?.className).toContain('tracking-wider');
    expect(goodHeader?.className).toContain('uppercase');
  });

  it('renders the bounded high-contrast Canopy Modal card container', () => {
    render(<VibeCheckModal isOpen={true} onClose={vi.fn()} />);

    const modalCard = screen.getByTestId('vibe-check-modal');
    expect(modalCard).toBeInTheDocument();
    expect(modalCard.className).toContain('bg-stone-900/95');
    expect(modalCard.className).toContain('text-stone-100');
    expect(modalCard.className).toContain('border-amber-500/30');
    expect(modalCard.className).toContain('rounded-2xl');

    // Inline style should only contain transition, not background
    expect(modalCard.style.background).toBe('');
  });

  it('allows selecting an option and updating status, exercising Supabase realtime broadcast', async () => {
    const user = userEvent.setup();
    render(<VibeCheckModal isOpen={true} onClose={vi.fn()} />);

    const sunshineCard = screen.getByRole('button', { name: /Sunshine/i });
    await user.click(sunshineCard);

    expect(mockUpdateVibeStatus).toHaveBeenCalledWith('sunshine', undefined, expect.any(Number), false);
    expect(mockCreateBrowserClient).toHaveBeenCalled();
    expect(mockGetUser).toHaveBeenCalled();
    expect(mockChannel).toHaveBeenCalledWith('cozy-global-broadcast');
    expect(mockSend).toHaveBeenCalledWith({
      type: 'broadcast',
      event: 'vibe_updated',
      payload: { userId: 'u-1', vibe_status: 'sunshine' },
    });
  });

  it('renders all 6 vibe statuses across the three tier groups with high-contrast typography', () => {
    render(<VibeCheckModal isOpen={true} onClose={vi.fn()} />);

    // Verify all 6 titles exist
    const statuses = [
      { title: 'Sunshine', desc: 'Energized, clean, thriving space' },
      { title: 'Breezy', desc: 'Light, refreshed, moving through the day' },
      { title: 'Starlight', desc: 'Calm, reflective night energy' },
      { title: 'Cozy / Neutral', desc: 'Steady, peaceful & relaxing day' },
      { title: 'Foggy', desc: 'A little unclear, low energy today' },
      { title: 'Raincloud', desc: 'Overwhelmed, messy, or needing a lift' },
    ];

    for (const { title, desc } of statuses) {
      const titleEl = screen.getByText(title);
      expect(titleEl).toBeInTheDocument();
      expect(titleEl.className).toContain('text-stone-100');

      const descEl = screen.getByText(desc);
      expect(descEl).toBeInTheDocument();
      expect(descEl.className).toContain('text-stone-400');
    }

    // Both Foggy and Raincloud are present and rendered within the scrollable containment body
    expect(screen.getByText('Foggy')).toBeInTheDocument();
    expect(screen.getByText('Raincloud')).toBeInTheDocument();
  });

  it('guarantees viewport containment and internal scrollability in the Modal frame', () => {
    render(<VibeCheckModal isOpen={true} onClose={vi.fn()} />);

    const modalFrame = screen.getByTestId('vibe-check-modal');
    expect(modalFrame.className).toContain('max-h-[85dvh]');
    expect(modalFrame.className).toContain('flex-col');
    expect(modalFrame.className).toContain('overflow-hidden');

    const scrollContainer = screen.getByTestId('vibe-check-modal-body');
    expect(scrollContainer.className).toContain('overflow-y-auto');
    expect(scrollContainer.className).toContain('min-h-0');
    expect(scrollContainer.className).toContain('overscroll-contain');
  });

  it('preserves Quiet Mode when switching from foggy to raincloud', async () => {
    const user = userEvent.setup();
    useCozyStore.setState({ vibeStatus: 'foggy', lastVibeCheckDate: null });
    render(<VibeCheckModal isOpen={true} onClose={vi.fn()} />);

    const raincloudCard = screen.getByRole('button', { name: /Raincloud/i });
    await user.click(raincloudCard);

    expect(mockUpdateVibeStatus).toHaveBeenCalledWith(
      'raincloud',
      undefined,
      expect.any(Number),
      true
    );
  });
});

