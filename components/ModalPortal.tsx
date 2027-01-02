'use client';

import { useEffect, useRef, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { acquireScrollLock, releaseScrollLock } from '@digitalcanopy/ui/modal-manager';

const emptySubscribe = () => () => {};

function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

let appScrollLockCount = 0;
let lockedScrollEl: HTMLElement | null = null;
let originalOverflowY = '';

function getAppScrollContainer(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  return document.querySelector<HTMLElement>('[data-app-scroll-container], main');
}

function acquireAppScrollLock(): void {
  const el = getAppScrollContainer();
  if (lockedScrollEl === null && el) {
    lockedScrollEl = el;
    originalOverflowY = el.style.overflowY;
    el.style.overflowY = 'hidden';
  }
  appScrollLockCount++;
}

function releaseAppScrollLock(): void {
  appScrollLockCount = Math.max(0, appScrollLockCount - 1);
  if (appScrollLockCount === 0 && lockedScrollEl) {
    lockedScrollEl.style.overflowY = originalOverflowY;
    lockedScrollEl = null;
    originalOverflowY = '';
  }
}

/**
 * Acquires a reference-counted scroll lock on both `document.body` and the
 * app's primary scroll container (`[data-app-scroll-container]` / `<main>`)
 * while `isOpen` is true. Coordinates safely with `@digitalcanopy/ui/web`
 * Modal, ModalShell, and BottomSheet.
 */
export function useBodyScrollLock(isOpen: boolean): void {
  useEffect(() => {
    if (!isOpen) return;
    acquireScrollLock();
    acquireAppScrollLock();
    return () => {
      releaseAppScrollLock();
      releaseScrollLock();
    };
  }, [isOpen]);
}

/**
 * Moves keyboard focus inside `containerRef` when `isOpen` becomes true so
 * keys like Page Down/Space cannot scroll background panes, and restores focus
 * to the opener without scrolling on close.
 */
export function useDialogFocus(isOpen: boolean, containerRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const container = containerRef.current;
    if (!container) return;

    const previousFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    if (!container.contains(document.activeElement)) {
      const firstFocusable = container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      if (firstFocusable) {
        firstFocusable.focus({ preventScroll: true });
      } else {
        const dialogTarget = container.querySelector<HTMLElement>('[role="dialog"]') ?? container;
        if (!dialogTarget.hasAttribute('tabindex')) {
          dialogTarget.setAttribute('tabindex', '-1');
        }
        dialogTarget.focus({ preventScroll: true });
      }
    }

    return () => {
      if (previousFocused && previousFocused.isConnected && typeof previousFocused.focus === 'function') {
        try {
          previousFocused.focus({ preventScroll: true });
        } catch {
          // Opener may no longer be focusable or visible.
        }
      }
    };
  }, [isOpen, containerRef]);
}

/**
 * Portals children to `document.body` on the client without unmounting during
 * Framer Motion `AnimatePresence` exit transitions.
 */
export function ClientPortal({ children }: { children: ReactNode }) {
  const isClient = useIsClient();
  if (!isClient) return null;
  return createPortal(children, document.body);
}

/**
 * Portals fixed modal overlays to `document.body` so ancestor `backdrop-filter`
 * or `transform` stacking contexts cannot trap them, locks background scroll
 * (both `document.body` and the `<main>` scroll pane), and moves focus inside
 * the dialog on open (restoring it without scrolling on close).
 */
export function ModalPortal({ isOpen = true, children }: { isOpen?: boolean; children: ReactNode }) {
  const isClient = useIsClient();
  const containerRef = useRef<HTMLDivElement>(null);
  const active = isClient && isOpen;

  useBodyScrollLock(active);
  useDialogFocus(active, containerRef);

  if (!active) return null;
  return createPortal(
    <div ref={containerRef} className="contents">
      {children}
    </div>,
    document.body
  );
}
