import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import {
  CadenceOfframpWrapper,
  DEFAULT_COZY_SESSION_DURATION_MS,
  DEFAULT_COZY_SWIPE_LIMIT,
  useCozyCadence,
} from '@/components/CadenceOfframpWrapper';
import { useCozyStore } from '@/store/useCozyStore';

function TestConsumer() {
  const { recordSwipe, isEndCardOpen, dismissEndCard, resetSession, swipeCount, chapterNumber } =
    useCozyCadence();
  return (
    <div>
      <span data-testid="swipe-count">{swipeCount}</span>
      <span data-testid="chapter-number">{chapterNumber}</span>
      <span data-testid="endcard-open">{String(isEndCardOpen)}</span>
      <button type="button" onClick={recordSwipe}>
        Swipe
      </button>
      <button type="button" onClick={dismissEndCard}>
        Dismiss
      </button>
      <button type="button" onClick={resetSession}>
        Reset
      </button>
    </div>
  );
}

describe('CadenceOfframpWrapper', () => {
  const originalMockMode = process.env.NEXT_PUBLIC_COZY_MOCK_MODE;

  beforeEach(() => {
    localStorage.clear();
    useCozyStore.setState({ points: 125 });
    delete process.env.NEXT_PUBLIC_COZY_MOCK_MODE;
  });

  afterEach(() => {
    vi.useRealTimers();
    if (originalMockMode === undefined) {
      delete process.env.NEXT_PUBLIC_COZY_MOCK_MODE;
    } else {
      process.env.NEXT_PUBLIC_COZY_MOCK_MODE = originalMockMode;
    }
  });

  it('opens the Cozy-themed ChapterEndCard after 20 feed swipes and displays points', () => {
    render(
      <CadenceOfframpWrapper>
        <TestConsumer />
      </CadenceOfframpWrapper>
    );

    const swipeBtn = screen.getByRole('button', { name: 'Swipe' });
    for (let i = 0; i < DEFAULT_COZY_SWIPE_LIMIT - 1; i++) {
      fireEvent.click(swipeBtn);
    }

    expect(screen.queryByTestId('cozy-cadence-dialog')).not.toBeInTheDocument();

    fireEvent.click(swipeBtn);

    expect(screen.getByTestId('cozy-cadence-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('cadence-chapter-end-card')).toBeInTheDocument();
    expect(screen.getByText('Time for a cozy pause')).toBeInTheDocument();
    expect(screen.getByText('125 pts')).toBeInTheDocument();
    expect(screen.getByText('20 swipes')).toBeInTheDocument();
  });

  it('opens the EndCard when the 15-minute session timer elapses', () => {
    vi.useFakeTimers();

    render(
      <CadenceOfframpWrapper>
        <TestConsumer />
      </CadenceOfframpWrapper>
    );

    expect(screen.queryByTestId('cozy-cadence-dialog')).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(DEFAULT_COZY_SESSION_DURATION_MS - 1);
    });
    expect(screen.queryByTestId('cozy-cadence-dialog')).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });

    expect(screen.getByTestId('cozy-cadence-dialog')).toBeInTheDocument();
    expect(screen.getByText(/15 calm minutes/i)).toBeInTheDocument();
  });

  it('supports stepping away and loading the next chapter (resetting the timer)', () => {
    vi.useFakeTimers();

    render(
      <CadenceOfframpWrapper>
        <TestConsumer />
      </CadenceOfframpWrapper>
    );

    const swipeBtn = screen.getByRole('button', { name: 'Swipe' });
    for (let i = 0; i < DEFAULT_COZY_SWIPE_LIMIT; i++) {
      fireEvent.click(swipeBtn);
    }
    expect(screen.getByTestId('cozy-cadence-dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('cadence-load-next-chapter-link'));
    expect(screen.queryByTestId('cozy-cadence-dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('chapter-number')).toHaveTextContent('2');

    // Timer restarts and re-triggers after 15 minutes
    act(() => {
      vi.advanceTimersByTime(DEFAULT_COZY_SESSION_DURATION_MS);
    });
    expect(screen.getByTestId('cozy-cadence-dialog')).toBeInTheDocument();

    // Stepping away closes the dialog
    fireEvent.click(screen.getByTestId('cadence-step-away-button'));
    expect(screen.queryByTestId('cozy-cadence-dialog')).not.toBeInTheDocument();
  });

  it('degrades gracefully when NEXT_PUBLIC_COZY_MOCK_MODE=true without persisting to localStorage', () => {
    process.env.NEXT_PUBLIC_COZY_MOCK_MODE = 'true';

    render(
      <CadenceOfframpWrapper>
        <TestConsumer />
      </CadenceOfframpWrapper>
    );

    const swipeBtn = screen.getByRole('button', { name: 'Swipe' });
    fireEvent.click(swipeBtn);
    fireEvent.click(swipeBtn);

    expect(screen.getByTestId('swipe-count')).toHaveTextContent('2');
    const cadenceKeys = Object.keys(localStorage).filter((k) => k.startsWith('cozy-cadence'));
    expect(cadenceKeys).toHaveLength(0);
  });

  it('provides safe no-op defaults when used outside CadenceOfframpWrapper', () => {
    render(<TestConsumer />);
    fireEvent.click(screen.getByRole('button', { name: 'Swipe' }));
    expect(screen.getByTestId('swipe-count')).toHaveTextContent('0');
    expect(screen.getByTestId('endcard-open')).toHaveTextContent('false');
  });

  it('rearms the swipe prompt after dismissal via snoozeOfframp', () => {
    render(
      <CadenceOfframpWrapper>
        <TestConsumer />
      </CadenceOfframpWrapper>
    );

    const swipeBtn = screen.getByRole('button', { name: 'Swipe' });
    for (let i = 0; i < DEFAULT_COZY_SWIPE_LIMIT; i++) {
      fireEvent.click(swipeBtn);
    }
    expect(screen.getByTestId('cozy-cadence-dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('cadence-step-away-button'));
    expect(screen.queryByTestId('cozy-cadence-dialog')).not.toBeInTheDocument();

    for (let i = 0; i < DEFAULT_COZY_SWIPE_LIMIT - 1; i++) {
      fireEvent.click(swipeBtn);
    }
    expect(screen.queryByTestId('cozy-cadence-dialog')).not.toBeInTheDocument();

    fireEvent.click(swipeBtn);
    expect(screen.getByTestId('cozy-cadence-dialog')).toBeInTheDocument();
  });

  it('resets swipe count and increments chapter when loading next chapter after a timer pause', () => {
    vi.useFakeTimers();

    render(
      <CadenceOfframpWrapper>
        <TestConsumer />
      </CadenceOfframpWrapper>
    );

    const swipeBtn = screen.getByRole('button', { name: 'Swipe' });
    for (let i = 0; i < 12; i++) {
      fireEvent.click(swipeBtn);
    }
    expect(screen.getByTestId('swipe-count')).toHaveTextContent('12');

    act(() => {
      vi.advanceTimersByTime(DEFAULT_COZY_SESSION_DURATION_MS);
    });
    expect(screen.getByTestId('cozy-cadence-dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('cadence-load-next-chapter-link'));
    expect(screen.queryByTestId('cozy-cadence-dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('swipe-count')).toHaveTextContent('0');
    expect(screen.getByTestId('chapter-number')).toHaveTextContent('2');
  });

  it('moves focus inside dialog, marks background inert, and restores focus on close', () => {
    render(
      <CadenceOfframpWrapper>
        <TestConsumer />
      </CadenceOfframpWrapper>
    );

    const swipeBtn = screen.getByRole('button', { name: 'Swipe' });
    swipeBtn.focus();
    expect(document.activeElement).toBe(swipeBtn);

    for (let i = 0; i < DEFAULT_COZY_SWIPE_LIMIT; i++) {
      fireEvent.click(swipeBtn);
    }

    const dialog = screen.getByTestId('cozy-cadence-dialog');
    const closeBtn = screen.getByRole('button', { name: 'Close session pause dialog' });
    expect(document.activeElement).toBe(closeBtn);
    expect(swipeBtn.closest('[aria-hidden="true"]')).not.toBeNull();

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByTestId('cozy-cadence-dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(swipeBtn);
  });
});
