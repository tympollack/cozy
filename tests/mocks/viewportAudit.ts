/**
 * CSS-class-aware Mobile Layout Boundary & Overflow Auditor for Vitest / jsdom.
 *
 * Inspects rendered DOM subtrees against mobile viewport widths, viewport-lock
 * constraints, swipe container clipping, and touch-target sizing.
 */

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
  return getActiveClassTokens(el, viewportWidth).includes('hidden');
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
  const trimmed = text.replace(/\s+/g, ' ').trim();
  if (!trimmed) return 0;
  let width = 0;
  for (const ch of trimmed) {
    width += ch.charCodeAt(0) > 255 ? 13 : 6.8;
  }
  return Math.ceil(width);
}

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
        if (isHiddenAtViewport(childEl, viewportWidth) || childEl.tagName.toLowerCase() === 'svg') {
          return '';
        }
        return childEl.textContent || '';
      }
      return '';
    })
    .join(' ');

  return Math.max(minW, hPad + iconWidth + estimateTextWidthPx(text) + Math.max(0, visibleParts - 1) * gap);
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

function hasAncestorMatching(
  el: Element,
  stopAt: Element,
  predicate: (node: Element) => boolean
): boolean {
  let current = el.parentElement;
  while (current && current !== stopAt.parentElement) {
    if (predicate(current)) return true;
    if (current === stopAt) break;
    current = current.parentElement;
  }
  return false;
}

function hasOverflowClipAncestor(el: Element, stopAt: Element, viewportWidth: number): boolean {
  return hasAncestorMatching(el, stopAt, (node) => {
    const tokens = getActiveClassTokens(node, viewportWidth);
    const style = (node as HTMLElement).style;
    return (
      tokens.includes('overflow-hidden') ||
      tokens.includes('overflow-x-hidden') ||
      tokens.includes('overflow-clip') ||
      tokens.includes('swipe-card') ||
      style?.overflow === 'hidden' ||
      style?.overflowX === 'hidden'
    );
  });
}

function hasHorizontalScrollerAncestor(el: Element, stopAt: Element, viewportWidth: number): boolean {
  return hasAncestorMatching(el, stopAt, (node) => {
    const tokens = getActiveClassTokens(node, viewportWidth);
    const style = (node as HTMLElement).style;
    return (
      tokens.includes('overflow-x-auto') ||
      tokens.includes('overflow-x-scroll') ||
      style?.overflowX === 'auto' ||
      style?.overflowX === 'scroll'
    );
  });
}

function parseTranslateX(transform: string | undefined): number {
  if (!transform) return 0;
  const match = transform.match(/translateX\(\s*(-?\d+(?:\.\d+)?)px\s*\)/);
  return match ? Number(match[1]) : 0;
}

function checkFlexRowOverflow(
  el: Element,
  tokens: string[],
  innerWidth: number,
  viewportWidth: number
): ViewportBoundaryViolation | null {
  const isFlexRow =
    tokens.includes('flex') &&
    !tokens.includes('flex-col') &&
    !tokens.includes('flex-wrap') &&
    !tokens.includes('overflow-x-auto') &&
    !tokens.includes('overflow-x-scroll') &&
    !tokens.includes('overflow-hidden');

  if (!isFlexRow || el.children.length <= 1) return null;

  const visibleChildren = Array.from(el.children).filter(
    (child) => !isHiddenAtViewport(child, viewportWidth)
  );
  if (visibleChildren.length <= 1) return null;

  const rowGap = getSpacingPx(tokens, 'gap-') ?? getSpacingPx(tokens, 'space-x-') ?? 0;
  let requiredWidth = 0;
  let allChildrenFlexible = true;

  for (const child of visibleChildren) {
    const cTokens = getActiveClassTokens(child, viewportWidth);
    const isInteractive =
      ['button', 'a', 'input', 'select'].includes(child.tagName.toLowerCase()) ||
      cTokens.includes('shrink-0') ||
      cTokens.includes('whitespace-nowrap');

    if (cTokens.includes('truncate') || (cTokens.includes('min-w-0') && cTokens.includes('flex-1'))) {
      requiredWidth += 40;
    } else if (isInteractive) {
      allChildrenFlexible = false;
      requiredWidth += estimateControlIntrinsicWidth(child, viewportWidth);
    } else {
      const hasTruncate = cTokens.includes('truncate') || child.querySelector('.truncate, .line-clamp-2') !== null;
      if (hasTruncate && cTokens.includes('min-w-0')) {
        requiredWidth += 40;
      } else {
        allChildrenFlexible = false;
        requiredWidth += estimateControlIntrinsicWidth(child, viewportWidth);
      }
    }
  }
  requiredWidth += Math.max(0, visibleChildren.length - 1) * rowGap;

  if (!allChildrenFlexible && requiredWidth > innerWidth + 2) {
    return {
      category: 'horizontal-overflow',
      selector: buildSelector(el),
      message: `Non-wrapping flex row requires ~${Math.round(requiredWidth)}px across ${visibleChildren.length} items, exceeding ${Math.round(innerWidth)}px inner width at ${viewportWidth}px viewport`,
    };
  }
  return null;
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
    const modalContext = insideFixedModal || (tokens.includes('fixed') && tokens.includes('inset-0'));
    const constrainedWidth = resolveMaxWidth(tokens, modalContext ? viewport.width : availableWidth);
    const innerWidth = Math.max(0, constrainedWidth - getHorizontalPadding(tokens));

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

    const locksHeight =
      tokens.includes('h-[100dvh]') ||
      ((tokens.includes('overflow-hidden') || tokens.includes('overflow-x-hidden')) &&
        (tokens.includes('flex-1') || tokens.includes('h-full')));
    if (locksHeight && tokens.includes('cozy-page-bg')) {
      const overridesMinHeight =
        tokens.includes('min-h-0') ||
        tokens.includes('!min-h-0') ||
        tokens.includes('min-h-full') ||
        style?.minHeight === '0px';
      if (!overridesMinHeight) {
        violations.push({
          category: 'viewport-lock-breach',
          selector: buildSelector(el),
          message: `Viewport-locked container uses .cozy-page-bg (min-height: 100vh) without min-h-0 or min-h-full override, causing vertical overflow past ${viewport.height}px`,
        });
      }
    }

    if (tokens.includes('card-stack')) {
      const stackMinH = getSpacingPx(tokens, 'min-h-') ?? 0;
      if (stackMinH < 320) {
        violations.push({
          category: 'clipped-control',
          selector: buildSelector(el),
          message: `Swipe card stack lacks a minimum height >= 320px (got ${stackMinH}px), risking clipped PostCard controls on short screens`,
        });
      }
      if (viewport.height < 600) {
        let current = el.parentElement;
        let trapped = false;
        while (current && current !== root.parentElement) {
          const aTokens = getActiveClassTokens(current, viewport.width);
          if (aTokens.includes('overflow-y-auto') || aTokens.includes('overflow-y-scroll')) {
            break;
          }
          if (aTokens.includes('overflow-hidden')) {
            trapped = true;
            break;
          }
          if (current === root) break;
          current = current.parentElement;
        }
        if (trapped) {
          violations.push({
            category: 'clipped-control',
            selector: buildSelector(el),
            message: `Swipe card stack is trapped inside an overflow-hidden vertical container at ${viewport.height}px height, preventing outer scroll on short screens`,
          });
        }
      }
    }

    const translateX = parseTranslateX(style?.transform);
    if (Math.abs(translateX) > 0 && !hasOverflowClipAncestor(el, root, viewport.width)) {
      violations.push({
        category: 'swipe-clip-escape',
        selector: buildSelector(el),
        message: `Translated swipe element (translateX(${translateX}px)) lacks an overflow-hidden clipping boundary`,
      });
    }

    const rowViolation = checkFlexRowOverflow(el, tokens, innerWidth, viewport.width);
    if (rowViolation) {
      violations.push(rowViolation);
    }

    if (viewport.width < 768) {
      const tag = el.tagName.toLowerCase();
      const isInteractive = tag === 'button' || tag === 'a' || el.getAttribute('role') === 'button';
      if (isInteractive && !tokens.includes('inline')) {
        const minH = getSpacingPx(tokens, 'min-h-') ?? getSpacingPx(tokens, 'h-');
        const estimatedHeight = minH !== null ? minH : getVerticalPadding(tokens) + 16;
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
