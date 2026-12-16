import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import {
  MOBILE_VIEWPORTS,
  simulateMobileViewport,
  resetSimulatedViewport,
  evaluateMediaQuery,
  auditMobileViewportBoundaries,
  assertMobileViewportClean,
} from '@/tests/mocks/viewport';

describe('Mobile Viewport Simulation Harness (TASK-COZY-VIEWPORT-HARNESS)', () => {
  afterEach(() => {
    resetSimulatedViewport();
  });

  it('patches window, documentElement, visualViewport, and matchMedia for mobile presets', () => {
    const originalWidth = window.innerWidth;
    const ctrl = simulateMobileViewport('iphoneSECompact');

    expect(window.innerWidth).toBe(MOBILE_VIEWPORTS.iphoneSECompact.width);
    expect(window.innerHeight).toBe(MOBILE_VIEWPORTS.iphoneSECompact.height);
    expect(document.documentElement.clientWidth).toBe(320);
    expect(document.documentElement.clientHeight).toBe(568);
    expect(window.devicePixelRatio).toBe(2);
    expect(window.visualViewport?.width).toBe(320);
    expect(window.visualViewport?.height).toBe(568);

    expect(window.matchMedia('(max-width: 639px)').matches).toBe(true);
    expect(window.matchMedia('(min-width: 640px)').matches).toBe(false);
    expect(window.matchMedia('(pointer: coarse)').matches).toBe(true);
    expect(window.matchMedia('(orientation: portrait)').matches).toBe(true);

    ctrl.restore();
    expect(window.innerWidth).toBe(originalWidth);
  });

  it('supports dynamic resize and virtual keyboard inset updates via visualViewport', () => {
    const ctrl = simulateMobileViewport('iphone14');
    let resizeEvents = 0;
    let vvEvents = 0;
    const onResize = () => {
      resizeEvents++;
    };
    const onVVResize = () => {
      vvEvents++;
    };
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onVVResize);

    ctrl.setKeyboardInset(280);
    expect(window.visualViewport?.height).toBe(844 - 280);
    expect(resizeEvents).toBe(1);
    expect(vvEvents).toBe(1);

    ctrl.resizeTo(844, 390);
    expect(window.innerWidth).toBe(844);
    expect(window.innerHeight).toBe(390);
    expect(evaluateMediaQuery('(orientation: landscape)', ctrl.current)).toBe(true);

    window.removeEventListener('resize', onResize);
    window.visualViewport?.removeEventListener('resize', onVVResize);
  });

  it('detects non-wrapping flex-row horizontal overflow on compact mobile screens', () => {
    const { container } = render(
      <div className="w-full p-4">
        <div className="flex items-center justify-between">
          <button className="px-4 py-2">Cheer Button One</button>
          <button className="px-4 py-2">Decorate Space</button>
          <button className="px-4 py-2">Warmth Gift</button>
        </div>
      </div>
    );

    const audit = auditMobileViewportBoundaries(container.firstElementChild!, MOBILE_VIEWPORTS.iphoneSECompact);
    expect(audit.passed).toBe(false);
    expect(audit.violations.some((v) => v.category === 'horizontal-overflow')).toBe(true);
  });

  it('passes when flex-wrap allows controls to reflow cleanly on compact mobile screens', () => {
    const { container } = render(
      <div className="w-full p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button className="px-3 py-2 min-h-9">Cheer</button>
          <button className="px-3 py-2 min-h-9">Decorate</button>
          <button className="px-3 py-2 min-h-9">Warmth</button>
        </div>
      </div>
    );

    expect(() =>
      assertMobileViewportClean(container.firstElementChild!, MOBILE_VIEWPORTS.iphoneSECompact)
    ).not.toThrow();
  });

  it('detects viewport-lock breach when cozy-page-bg lacks min-h-0 inside overflow-hidden', () => {
    const { container } = render(
      <div className="cozy-page-bg flex-1 overflow-hidden flex flex-col">
        <div>Content</div>
      </div>
    );

    const audit = auditMobileViewportBoundaries(container.firstElementChild!, MOBILE_VIEWPORTS.iphoneSE);
    expect(audit.passed).toBe(false);
    expect(audit.violations.some((v) => v.category === 'viewport-lock-breach')).toBe(true);
  });

  it('detects unclipped horizontal swipe translation and undersized mobile tap targets', () => {
    const { container } = render(
      <div className="w-full">
        <div className="swipe-card" style={{ transform: 'translateX(140px)' }}>
          <button className="p-0.5">×</button>
        </div>
      </div>
    );

    const audit = auditMobileViewportBoundaries(container.firstElementChild!, MOBILE_VIEWPORTS.iphone14);
    expect(audit.passed).toBe(false);
    expect(audit.violations.some((v) => v.category === 'swipe-clip-escape')).toBe(true);
    expect(audit.violations.some((v) => v.category === 'undersized-tap-target')).toBe(true);
  });

  it('detects card-stack clipping inside overflow-hidden containers on short landscape viewports', () => {
    const { container } = render(
      <div className="overflow-hidden flex flex-col">
        <div className="card-stack min-h-0" />
      </div>
    );

    const audit = auditMobileViewportBoundaries(container.firstElementChild!, { width: 800, height: 500 });
    expect(audit.passed).toBe(false);
    expect(audit.violations.some((v) => v.category === 'clipped-control')).toBe(true);
  });
});
