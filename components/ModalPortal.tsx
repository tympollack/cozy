'use client';

import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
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

/**
 * Acquires a reference-counted `document.body` scroll lock while `isOpen` is true.
 * Coordinates safely with `@digitalcanopy/ui/web` Modal, ModalShell, and BottomSheet.
 */
export function useBodyScrollLock(isOpen: boolean): void {
  useEffect(() => {
    if (!isOpen) return;
    acquireScrollLock();
    return () => {
      releaseScrollLock();
    };
  }, [isOpen]);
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
 * or `transform` stacking contexts cannot trap them, and locks background scroll
 * while open.
 */
export function ModalPortal({ isOpen = true, children }: { isOpen?: boolean; children: ReactNode }) {
  const isClient = useIsClient();
  useBodyScrollLock(isClient && isOpen);
  if (!isClient || !isOpen) return null;
  return createPortal(children, document.body);
}
