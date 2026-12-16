import { vi } from 'vitest';

export {
  type BoundaryViolationCategory,
  type ViewportBoundaryViolation,
  type ViewportAuditResult,
  getActiveClassTokens,
  auditMobileViewportBoundaries,
  assertMobileViewportClean,
} from './viewportAudit';

/**
 * Mobile Viewport Simulation Harness for Vitest / React Testing Library (jsdom).
 *
 * Provides deterministic mobile viewport presets, dynamic `window.matchMedia`,
 * `window.visualViewport` (including virtual keyboard inset simulation),
 * and window / documentElement dimension patching.
 */

export interface ViewportPreset {
  name: string;
  width: number;
  height: number;
  deviceScaleFactor: number;
  isMobile: boolean;
  hasTouch: boolean;
}

export const MOBILE_VIEWPORTS = {
  iphoneSECompact: {
    name: 'iPhone SE (1st Gen Compact)',
    width: 320,
    height: 568,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
  androidCompact: {
    name: 'Android Compact',
    width: 360,
    height: 640,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
  iphoneSE: {
    name: 'iPhone SE (375x667)',
    width: 375,
    height: 667,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
  iphoneMini: {
    name: 'iPhone 13 Mini',
    width: 375,
    height: 812,
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  },
  iphone14: {
    name: 'iPhone 14 / 15',
    width: 390,
    height: 844,
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  },
  pixel7: {
    name: 'Pixel 7',
    width: 412,
    height: 915,
    deviceScaleFactor: 2.625,
    isMobile: true,
    hasTouch: true,
  },
  desktop: {
    name: 'Desktop Standard',
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    isMobile: false,
    hasTouch: false,
  },
} as const satisfies Record<string, ViewportPreset>;

export type ViewportPresetName = keyof typeof MOBILE_VIEWPORTS;

export type ViewportInput =
  | ViewportPresetName
  | ViewportPreset
  | { width: number; height: number; name?: string; isMobile?: boolean; hasTouch?: boolean; deviceScaleFactor?: number };

export interface SimulatedViewportState {
  name: string;
  width: number;
  height: number;
  visualHeight: number;
  keyboardInset: number;
  deviceScaleFactor: number;
  isMobile: boolean;
  hasTouch: boolean;
}

export interface MobileViewportController {
  readonly current: SimulatedViewportState;
  resizeTo: (width: number, height: number) => void;
  setKeyboardInset: (heightPx: number) => void;
  restore: () => void;
}

type SavedDescriptor = {
  target: object;
  key: PropertyKey;
  descriptor: PropertyDescriptor | undefined;
};

let activeController: MobileViewportController | null = null;

function resolveViewport(input: ViewportInput): ViewportPreset {
  if (typeof input === 'string') {
    return MOBILE_VIEWPORTS[input];
  }
  const isMobile = input.isMobile ?? input.width < 768;
  return {
    name: input.name ?? `${input.width}x${input.height}`,
    width: input.width,
    height: input.height,
    deviceScaleFactor: input.deviceScaleFactor ?? (isMobile ? 2 : 1),
    isMobile,
    hasTouch: input.hasTouch ?? isMobile,
  };
}

/**
 * Evaluate a CSS media query against the simulated viewport dimensions & pointer traits.
 */
export function evaluateMediaQuery(query: string, state: SimulatedViewportState): boolean {
  const normalized = query.trim().toLowerCase();
  const clauses = normalized.split(/\s+and\s+/);

  for (const clause of clauses) {
    const clean = clause.replace(/[()]/g, '').trim();
    if (!clean || clean === 'all' || clean === 'screen') continue;

    const minW = clean.match(/^min-width:\s*(\d+(?:\.\d+)?)px$/);
    if (minW) {
      if (state.width < Number(minW[1])) return false;
      continue;
    }

    const maxW = clean.match(/^max-width:\s*(\d+(?:\.\d+)?)px$/);
    if (maxW) {
      if (state.width > Number(maxW[1])) return false;
      continue;
    }

    const minH = clean.match(/^min-height:\s*(\d+(?:\.\d+)?)px$/);
    if (minH) {
      if (state.height < Number(minH[1])) return false;
      continue;
    }

    const maxH = clean.match(/^max-height:\s*(\d+(?:\.\d+)?)px$/);
    if (maxH) {
      if (state.height > Number(maxH[1])) return false;
      continue;
    }

    if (clean === 'orientation: portrait') {
      if (state.height < state.width) return false;
      continue;
    }

    if (clean === 'orientation: landscape') {
      if (state.width <= state.height) return false;
      continue;
    }

    if (clean === 'pointer: coarse') {
      if (!state.hasTouch) return false;
      continue;
    }

    if (clean === 'pointer: fine') {
      if (state.hasTouch) return false;
      continue;
    }

    if (clean === 'hover: none') {
      if (!state.isMobile) return false;
      continue;
    }

    if (clean === 'hover: hover') {
      if (state.isMobile) return false;
      continue;
    }
  }

  return true;
}

/**
 * Simulate a mobile (or desktop) viewport in Vitest / jsdom tests.
 * Automatically cleans up any previously active viewport simulation.
 */
export function simulateMobileViewport(input: ViewportInput = 'iphone14'): MobileViewportController {
  if (activeController) {
    activeController.restore();
  }

  const preset = resolveViewport(input);
  const state: SimulatedViewportState = {
    name: preset.name,
    width: preset.width,
    height: preset.height,
    visualHeight: preset.height,
    keyboardInset: 0,
    deviceScaleFactor: preset.deviceScaleFactor,
    isMobile: preset.isMobile,
    hasTouch: preset.hasTouch,
  };

  const saved: SavedDescriptor[] = [];
  const saveAndDefine = (target: object, key: PropertyKey, descriptor: PropertyDescriptor) => {
    saved.push({
      target,
      key,
      descriptor: Object.getOwnPropertyDescriptor(target, key),
    });
    Object.defineProperty(target, key, {
      configurable: true,
      ...descriptor,
    });
  };

  const visualViewportListeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  const visualViewportStub = {
    get width() {
      return state.width;
    },
    get height() {
      return state.visualHeight;
    },
    offsetLeft: 0,
    offsetTop: 0,
    pageLeft: 0,
    pageTop: 0,
    scale: 1,
    addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
      if (!visualViewportListeners.has(type)) {
        visualViewportListeners.set(type, new Set());
      }
      visualViewportListeners.get(type)!.add(listener);
    },
    removeEventListener(type: string, listener: EventListenerOrEventListenerObject) {
      visualViewportListeners.get(type)?.delete(listener);
    },
    dispatchEvent(event: Event) {
      for (const listener of visualViewportListeners.get(event.type) ?? []) {
        if (typeof listener === 'function') listener.call(visualViewportStub, event);
        else listener.handleEvent(event);
      }
      return true;
    },
  };

  if (typeof window !== 'undefined') {
    saveAndDefine(window, 'innerWidth', { writable: true, value: state.width });
    saveAndDefine(window, 'innerHeight', { writable: true, value: state.height });
    saveAndDefine(window, 'outerWidth', { writable: true, value: state.width });
    saveAndDefine(window, 'outerHeight', { writable: true, value: state.height });
    saveAndDefine(window, 'devicePixelRatio', { writable: true, value: state.deviceScaleFactor });
    saveAndDefine(window, 'visualViewport', { writable: true, value: visualViewportStub });

    saveAndDefine(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: evaluateMediaQuery(query, state),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    if (typeof document !== 'undefined' && document.documentElement) {
      saveAndDefine(document.documentElement, 'clientWidth', {
        get: () => state.width,
      });
      saveAndDefine(document.documentElement, 'clientHeight', {
        get: () => state.height,
      });
    }
  }

  const emitResize = () => {
    if (typeof window === 'undefined') return;
    window.innerWidth = state.width;
    window.innerHeight = state.height;
    window.outerWidth = state.width;
    window.outerHeight = state.height;
    window.dispatchEvent(new Event('resize'));
    visualViewportStub.dispatchEvent(new Event('resize'));
  };

  const controller: MobileViewportController = {
    get current() {
      return { ...state };
    },
    resizeTo(width: number, height: number) {
      state.width = width;
      state.height = height;
      state.visualHeight = Math.max(0, height - state.keyboardInset);
      state.isMobile = width < 768;
      state.hasTouch = state.isMobile;
      emitResize();
    },
    setKeyboardInset(heightPx: number) {
      state.keyboardInset = Math.max(0, heightPx);
      state.visualHeight = Math.max(0, state.height - state.keyboardInset);
      emitResize();
    },
    restore() {
      for (let i = saved.length - 1; i >= 0; i--) {
        const entry = saved[i];
        if (entry.descriptor) {
          Object.defineProperty(entry.target, entry.key, entry.descriptor);
        } else {
          delete (entry.target as Record<PropertyKey, unknown>)[entry.key];
        }
      }
      if (activeController === controller) {
        activeController = null;
      }
    },
  };

  activeController = controller;
  return controller;
}

export function resetSimulatedViewport(): void {
  if (activeController) {
    activeController.restore();
  }
}
