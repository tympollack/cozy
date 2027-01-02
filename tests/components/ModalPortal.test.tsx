import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ModalPortal } from '@/components/ModalPortal';

function TestHost() {
  const [firstOpen, setFirstOpen] = useState(false);
  const [secondOpen, setSecondOpen] = useState(false);

  return (
    <>
      <main data-app-scroll-container style={{ overflowY: 'auto' }}>
        <button type="button" onClick={() => setFirstOpen(true)}>
          Open First
        </button>
        <button type="button" onClick={() => setSecondOpen(true)}>
          Open Second
        </button>
      </main>

      <ModalPortal isOpen={firstOpen}>
        <div role="dialog" aria-modal="true" aria-label="First Dialog">
          <div data-testid="first-scroll" className="max-h-[85dvh] overflow-y-auto overscroll-contain">
            <button type="button" onClick={() => setFirstOpen(false)}>
              Close First
            </button>
            <button type="button" onClick={() => setSecondOpen(true)}>
              Stack Second
            </button>
          </div>
        </div>
      </ModalPortal>

      <ModalPortal isOpen={secondOpen}>
        <div role="dialog" aria-modal="true" aria-label="Second Dialog">
          <button type="button" onClick={() => setSecondOpen(false)}>
            Close Second
          </button>
        </div>
      </ModalPortal>
    </>
  );
}

describe('ModalPortal scroll lock and focus management', () => {
  beforeEach(() => {
    document.body.style.overflow = '';
  });

  it('locks both document.body and the app main scroll container with reference counting', () => {
    render(<TestHost />);
    const main = document.querySelector('main')!;
    const openFirst = screen.getByRole('button', { name: 'Open First' });

    expect(main.style.overflowY).toBe('auto');
    expect(document.body.style.overflow).toBe('');

    fireEvent.click(openFirst);
    expect(document.body.style.overflow).toBe('hidden');
    expect(main.style.overflowY).toBe('hidden');
    expect(screen.getByTestId('first-scroll').className).toContain('overflow-y-auto');

    // Open a stacked second dialog — closing one must keep background locked
    fireEvent.click(screen.getByRole('button', { name: 'Stack Second' }));
    expect(main.style.overflowY).toBe('hidden');

    fireEvent.click(screen.getByRole('button', { name: 'Close Second' }));
    expect(document.body.style.overflow).toBe('hidden');
    expect(main.style.overflowY).toBe('hidden');

    // Closing the final dialog restores both body and main overflow
    fireEvent.click(screen.getByRole('button', { name: 'Close First' }));
    expect(document.body.style.overflow).toBe('');
    expect(main.style.overflowY).toBe('auto');
  });

  it('moves focus inside the dialog on open and restores focus without scrolling on close', () => {
    render(<TestHost />);
    const openFirst = screen.getByRole('button', { name: 'Open First' });
    const focusSpy = vi.spyOn(openFirst, 'focus');

    openFirst.focus();
    fireEvent.click(openFirst);

    const closeFirst = screen.getByRole('button', { name: 'Close First' });
    expect(document.activeElement).toBe(closeFirst);

    fireEvent.click(closeFirst);
    expect(document.activeElement).toBe(openFirst);
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
  });
});
