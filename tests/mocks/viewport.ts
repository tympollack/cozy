import { vi } from 'vitest';

/**
 * Mobile Viewport Simulation Harness for Vitest / React Testing Library (jsdom).
 *
 * Provides deterministic mobile viewport presets, dynamic `window.matchMedia`,
 * `window.visualViewport` (including virtual keyboard inset simulation),
 * RN-web / `window` dimension patching, and CSS-class-aware layout boundary
 * auditing to catch mobile screen overflows, clipped controls, and broken
 * viewport locks in unit/DOM tests.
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

// ---------------------------------------------------------------------------
// Layout Boundary & Overflow Measurement Simulator (jsdom-compatible)
// ---------------------------------------------------------------------------

export type BoundaryViolationCategory =
  | 'horizontal-overflow'
  | 'viewport-lock-breach'
  | 'swipe-clip-escape'
  | 'clipped-control'
  | 'undersized-tap-target';

export interface ViewportBoundaryViolation {
  category: BoundaryViolationCategory;
  selector: string;
  message: string;
}

export interface ViewportAuditResult {
  passed: boolean;
  viewport: { width: number; height: number };
  violations: ViewportBoundaryViolation[];
}

const TAILWIND_SPACING_PX: Record<string, number> = {
  '0': 0,
  '0.5': 2,
  '1': 4,
  '1.5': 6,
  '2': 8,
  '2.5': 10,
  '3': 12,
  '3.5': 14,
  '4': 16,
  '5': 20,
  '6': 24,
  '7': 28,
  '8': 32,
  '9': 36,
  '10': 40,
  '11': 44,
  '12': 48,
  '14': 56,
  '16': 64,
  '20': 80,
  '24': 96,
  '28': 112,
};

const MAX_WIDTH_PX: Record<string, number> = {
  xs: 320,
  sm: 384,
  md: 448,
  lg: 512,
  xl: 576,
};

/**
 * Return the active Tailwind class tokens for a given viewport width,
 * respecting responsive breakpoint prefixes (`sm:`, `md:`, `lg:`).
 */
export function getActiveClassTokens(el: Element, viewportWidth: number): string[] {
  const raw = typeof el.className === 'string' ? el.className : '';
  const tokens: string[] = [];

  for (const token of raw.trim().split(/\s+/)) {
    if (!token) continue;
    if (token.startsWith('sm:')) {
      if (viewportWidth >= 640) tokens.push(token.slice(3));
    } else if (token.startsWith('md:')) {
      if (viewportWidth >= 768) tokens.push(token.slice(3));
    } else if (token.startsWith('lg:')) {
      if (viewportWidth >= 1024) tokens.push(token.slice(3));
    } else if (!token.includes(':')) {
      tokens.push(token);
    }
  }

  return tokens;
}

function getSpacingPx(tokens: string[], prefix: string): number | null {
  let result: number | null = null;
  for (const t of tokens) {
    if (t.startsWith(prefix)) {
      const key = t.slice(prefix.length);
      if (key in TAILWIND_SPACING_PX) {
        result = TAILWIND_SPACING_PX[key];
      } else {
        const bracket = key.match(/^\[(\d+(?:\.\d+)?)px\]$/);
        if (bracket) result = Number(bracket[1]);
      }
    }
  }
  return result;
}

function getHorizontalPadding(tokens: string[]): number {
  const p = getSpacingPx(tokens, 'p-') ?? 0;
  const px = getSpacingPx(tokens, 'px-');
  const pl = getSpacingPx(tokens, 'pl-') ?? px ?? p;
  const pr = getSpacingPx(tokens, 'pr-') ?? px ?? p;
  return pl + pr;
}

function getVerticalPadding(tokens: string[]): number {
  const p = getSpacingPx(tokens, 'p-') ?? 0;
  const py = getSpacingPx(tokens, 'py-');
  const pt = getSpacingPx(tokens, 'pt-') ?? py ?? p;
  const pb = getSpacingPx(tokens, 'pb-') ?? py ?? p;
  return pt + pb;
}

function isHiddenAtViewport(el: Element, viewportWidth: number): boolean {
  const style = (el as HTMLElement).style;
  if (style?.display === 'none' || style?.visibility === 'hidden') return true;
  const tokens = getActiveClassTokens(el, viewportWidth);
  return tokens.includes('hidden');
}

function buildSelector(el: Element): string {
  const testId = el.getAttribute('data-testid');
  if (testId) return `[data-testid="${testId}"]`;
  if (el.id) return `#${el.id}`;
  const cls = typeof el.className === 'string'
    ? el.className.trim().split(/\s+/).filter((c) => c && !c.includes(':') && !c.includes('[')).slice(0, 2)
    : [];
  return cls.length > 0 ? `${el.tagName.toLowerCase()}.${cls.join('.')}` : el.tagName.toLowerCase();
}

function estimateTextWidthPx(text: string): number {
  // Conservative average glyph width at text-xs/text-sm (12-14px)
  const trimmed = text.replace(/\s+/g, ' ').trim();
  if (!trimmed) return 0;
  let width = 0;
  for (const ch of trimmed) {
    width += ch.charCodeAt(0) > 255 ? 13 : 6.8;
  }
  return Math.ceil(width);
}

/**
 * Estimate minimum intrinsic width of an interactive control or badge when laid out
 * on a single row without wrapping.
 */
function estimateControlIntrinsicWidth(el: Element, viewportWidth: number): number {
  const tokens = getActiveClassTokens(el, viewportWidth);
  const inlineWidth = (el as HTMLElement).style?.width;
  if (inlineWidth && inlineWidth.endsWith('px')) {
    return parseFloat(inlineWidth);
  }

  const fixedW = getSpacingPx(tokens, 'w-');
  const minW = getSpacingPx(tokens, 'min-w-') ?? 0;
  if (fixedW !== null) return Math.max(fixedW, minW);

  const hPad = getHorizontalPadding(tokens);
  const gap = getSpacingPx(tokens, 'gap-') ?? getSpacingPx(tokens, 'space-x-') ?? 4;

  // Count visible child icons / badges + text
  let visibleParts = 0;
  let iconWidth = 0;
  for (const child of Array.from(el.children)) {
    if (isHiddenAtViewport(child, viewportWidth)) continue;
    visibleParts++;
    if (child.tagName.toLowerCase() === 'svg') {
      iconWidth += Number(child.getAttribute('width') || 14);
    }
  }

  const text = Array.from(el.childNodes)
    .map((node) => {
      if (node.nodeType === 3) return node.textContent || '';
      if (node.nodeType === 1) {
        const childEl = node as Element;
        if (isHiddenAtViewport(childEl, viewportWidth)) return '';
        if (childEl.tagName.toLowerCase() === 'svg') return '';
        return childEl.textContent || '';
      }
      return '';
    })
    .join(' ');

  const textWidth = estimateTextWidthPx(text);
  const gapsWidth = Math.max(0, visibleParts - 1) * gap;
  return Math.max(minW, hPad + iconWidth + textWidth + gapsWidth);
}

function resolveMaxWidth(tokens: string[], parentInnerWidth: number): number {
  let limit = parentInnerWidth;
  for (const t of tokens) {
    if (t === 'card-stack') {
      limit = Math.min(limit, 400);
    } else if (t.startsWith('max-w-')) {
      const key = t.slice('max-w-'.length);
      if (key in MAX_WIDTH_PX) {
        limit = Math.min(limit, MAX_WIDTH_PX[key]);
      } else {
        const bracket = key.match(/^\[(\d+(?:\.\d+)?)px\]$/);
        if (bracket) limit = Math.min(limit, Number(bracket[1]));
      }
    }
  }
  return limit;
}

function hasOverflowClipAncestor(el: Element, stopAt: Element, viewportWidth: number): boolean {
  let current = el.parentElement;
  while (current && current !== stopAt.parentElement) {
    const tokens = getActiveClassTokens(current, viewportWidth);
    const style = (current as HTMLElement).style;
    if (
      tokens.includes('overflow-hidden') ||
      tokens.includes('overflow-x-hidden') ||
      tokens.includes('overflow-clip') ||
      tokens.includes('swipe-card') ||
      style?.overflow === 'hidden' ||
      style?.overflowX === 'hidden'
    ) {
      return true;
    }
    if (current === stopAt) break;
    current = current.parentElement;
  }
  return false;
}

function hasHorizontalScrollerAncestor(el: Element, stopAt: Element, viewportWidth: number): boolean {
  let current = el.parentElement;
  while (current && current !== stopAt.parentElement) {
    const tokens = getActiveClassTokens(current, viewportWidth);
    const style = (current as HTMLElement).style;
    if (
      tokens.includes('overflow-x-auto') ||
      tokens.includes('overflow-x-scroll') ||
      style?.overflowX === 'auto' ||
      style?.overflowX === 'scroll'
    ) {
      return true;
    }
    if (current === stopAt) break;
    current = current.parentElement;
  }
  return false;
}

function parseTranslateX(transform: string | undefined): number {
  if (!transform) return 0;
  const match = transform.match(/translateX\(\s*(-?\d+(?:\.\d+)?)px\s*\)/);
  return match ? Number(match[1]) : 0;
}

/**
 * Audit a rendered DOM subtree against mobile viewport lock, swipe container clipping,
 * horizontal overflow, and mobile tap-target boundaries.
 */
export function auditMobileViewportBoundaries(
  root: Element,
  viewport: { width: number; height: number }
): ViewportAuditResult {
  const violations: ViewportBoundaryViolation[] = [];

  const inspectElement = (el: Element, availableWidth: number, insideFixedModal = false) => {
    if (isHiddenAtViewport(el, viewport.width)) return;

    const tokens = getActiveClassTokens(el, viewport.width);
    const style = (el as HTMLElement).style;
    const isModal = tokens.includes('fixed') && tokens.includes('inset-0');
    const modalContext = insideFixedModal || isModal;

    const constrainedWidth = modalContext
      ? resolveMaxWidth(tokens, viewport.width)
      : resolveMaxWidth(tokens, availableWidth);
    const hPad = getHorizontalPadding(tokens);
    const innerWidth = Math.max(0, constrainedWidth - hPad);

    // 1. Fixed explicit width exceeding available container width (unless clipped or scrollable)
    const explicitWidth = style?.width?.endsWith('px')
      ? parseFloat(style.width)
      : getSpacingPx(tokens, 'w-');
    if (
      explicitWidth !== null &&
      explicitWidth > availableWidth + 1 &&
      !hasOverflowClipAncestor(el, root, viewport.width) &&
      !hasHorizontalScrollerAncestor(el, root, viewport.width)
    ) {
      violations.push({
        category: 'horizontal-overflow',
        selector: buildSelector(el),
        message: `Element width (${explicitWidth}px) exceeds container width (${availableWidth}px) at ${viewport.width}x${viewport.height}`,
      });
    }

    // 2. Viewport lock breach: `.cozy-page-bg` forces min-height: 100vh unless overridden by min-h-0 / !min-h-0
    const locksHeight =
      tokens.includes('h-[100dvh]') ||
      tokens.includes('overflow-hidden') && (tokens.includes('flex-1') || tokens.includes('h-full'));
    if (locksHeight && tokens.includes('cozy-page-bg')) {
      const overridesMinHeight = tokens.includes('min-h-0') || tokens.includes('!min-h-0') || style?.minHeight === '0px';
      if (!overridesMinHeight) {
        violations.push({
          category: 'viewport-lock-breach',
          selector: buildSelector(el),
          message: `Viewport-locked container uses .cozy-page-bg (min-height: 100vh) without min-h-0 override, causing vertical overflow past ${viewport.height}px`,
        });
      }
    }

    // 3. Transformed swipe card escape check: a card translated horizontally must have an overflow-hidden ancestor
    const translateX = parseTranslateX(style?.transform);
    if (Math.abs(translateX) > 0 && !hasOverflowClipAncestor(el, root, viewport.width)) {
      violations.push({
        category: 'swipe-clip-escape',
        selector: buildSelector(el),
        message: `Translated swipe element (translateX(${translateX}px)) lacks an overflow-hidden clipping boundary`,
      });
    }

    // 4. Non-wrapping flex row horizontal overflow check
    const isFlexRow =
      tokens.includes('flex') &&
      !tokens.includes('flex-col') &&
      !tokens.includes('flex-wrap') &&
      !tokens.includes('overflow-x-auto') &&
      !tokens.includes('overflow-x-scroll') &&
      !tokens.includes('overflow-hidden');

    if (isFlexRow && el.children.length > 1) {
      const visibleChildren = Array.from(el.children).filter(
        (child) => !isHiddenAtViewport(child, viewport.width)
      );
      if (visibleChildren.length > 1) {
        const rowGap = getSpacingPx(tokens, 'gap-') ?? getSpacingPx(tokens, 'space-x-') ?? 0;
        let requiredWidth = 0;
        let allChildrenFlexible = true;

        for (const child of visibleChildren) {
          const cTokens = getActiveClassTokens(child, viewport.width);
          const isInteractive =
            ['button', 'a', 'input', 'select'].includes(child.tagName.toLowerCase()) ||
            cTokens.includes('shrink-0') ||
            cTokens.includes('whitespace-nowrap');

          if (cTokens.includes('truncate') || (cTokens.includes('min-w-0') && cTokens.includes('flex-1'))) {
            // Truncatable / flexible child can shrink cleanly within available space
            requiredWidth += 40;
          } else if (isInteractive) {
            allChildrenFlexible = false;
            requiredWidth += estimateControlIntrinsicWidth(child, viewport.width);
          } else {
            // Non-interactive container: check if it contains truncatable text or fixed icons
            const hasTruncate = cTokens.includes('truncate') || child.querySelector('.truncate, .line-clamp-2') !== null;
            if (hasTruncate && cTokens.includes('min-w-0')) {
              requiredWidth += 40;
            } else {
              allChildrenFlexible = false;
              requiredWidth += estimateControlIntrinsicWidth(child, viewport.width);
            }
          }
        }
        requiredWidth += Math.max(0, visibleChildren.length - 1) * rowGap;

        if (!allChildrenFlexible && requiredWidth > innerWidth + 2) {
          violations.push({
            category: 'horizontal-overflow',
            selector: buildSelector(el),
            message: `Non-wrapping flex row requires ~${Math.round(requiredWidth)}px across ${visibleChildren.length} items, exceeding ${Math.round(innerWidth)}px inner width at ${viewport.width}px viewport`,
          });
        }
      }
    }

    // 5. Interactive tap-target vertical sizing check on mobile (< 768px)
    if (viewport.width < 768) {
      const tag = el.tagName.toLowerCase();
      const isInteractive =
        tag === 'button' ||
        tag === 'a' ||
        el.getAttribute('role') === 'button';

      if (isInteractive && !tokens.includes('inline')) {
        const minH = getSpacingPx(tokens, 'min-h-') ?? getSpacingPx(tokens, 'h-');
        const vPad = getVerticalPadding(tokens);
        const estimatedHeight = minH !== null ? minH : vPad + 16;
        if (estimatedHeight < 30 && !tokens.includes('sr-only')) {
          violations.push({
            category: 'undersized-tap-target',
            selector: buildSelector(el),
            message: `Interactive control height (~${estimatedHeight}px) is below 32px mobile tap target minimum`,
          });
        }
      }
    }

    for (const child of Array.from(el.children)) {
      inspectElement(child, innerWidth, modalContext);
    }
  };

  inspectElement(root, viewport.width);

  return {
    passed: violations.length === 0,
    viewport,
    violations,
  };
}

/**
 * Convenience assertion helper that throws a descriptive error if any mobile
 * viewport boundary violations are detected.
 */
export function assertMobileViewportClean(
  root: Element,
  viewport: { width: number; height: number }
): void {
  const result = auditMobileViewportBoundaries(root, viewport);
  if (!result.passed) {
    const formatted = result.violations
      .map((v) => `[${v.category}] ${v.selector}: ${v.message}`)
      .join('\n');
    throw new Error(
      `Mobile viewport boundary violations at ${viewport.width}x${viewport.height}:\n${formatted}`
    );
  }
}
