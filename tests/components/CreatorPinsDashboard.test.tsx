import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CreatorPinsDashboard } from '@/components/CreatorPinsDashboard';
import { MOCK_CREATOR_PINS_DASHBOARD } from '@/lib/mock/pinFixtures';

describe('CreatorPinsDashboard', () => {
  it('renders summary metrics and pinned item cards accurately with mock fixture data', () => {
    render(<CreatorPinsDashboard data={MOCK_CREATOR_PINS_DASHBOARD} />);

    expect(screen.getByTestId('metric-total-pins')).toHaveTextContent('3');
    expect(screen.getByTestId('metric-total-clicks')).toHaveTextContent('42');
    expect(screen.getByTestId('metric-total-signals')).toHaveTextContent('11');
    expect(screen.getByTestId('pins-mock-badge')).toBeInTheDocument();
    expect(screen.getByText('Hand-Thrown Tea Mug')).toBeInTheDocument();
    expect(screen.getByText('24 taps')).toBeInTheDocument();
    expect(screen.getByText('7 restock signals')).toBeInTheDocument();
    expect(screen.getAllByText('Maker Network')).toHaveLength(2);
  });

  it('renders inviting empty state with zero counts when 0 pins exist', () => {
    render(
      <CreatorPinsDashboard
        data={{
          pins: [],
          totalPins: 0,
          totalClicks: 0,
          totalDemandSignals: 0,
          isMockData: false,
        }}
      />
    );

    expect(screen.getByTestId('metric-total-pins')).toHaveTextContent('0');
    expect(screen.getByTestId('metric-total-clicks')).toHaveTextContent('0');
    expect(screen.getByTestId('metric-total-signals')).toHaveTextContent('0');
    expect(screen.getByTestId('creator-pins-empty-state')).toBeInTheDocument();
    expect(screen.getByText(/No Shoppable Pins Yet/i)).toBeInTheDocument();
    expect(screen.getByText(/--cozy-gold/i)).toBeInTheDocument();
  });
});
