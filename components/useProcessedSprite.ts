import { useState, useEffect } from 'react';

// ---------------------------------------------------------------------------
// Canvas-based white-background removal
//
// Uses a BFS flood fill seeded from all four image edges. Only pixels
// connected to the border that exceed the brightness threshold are made
// transparent — interior light-colored pixels (cream walls, etc.) are
// protected by the dark illustration outline that surrounds them.
//
// Results are cached in a module-level Map so each sprite is only
// processed once per page lifecycle.
// ---------------------------------------------------------------------------

const spriteCache = new Map<string, string>();

const FLOOD_THRESHOLD = 238; // pixels with all channels ≥ this from edges are background

function stripWhiteBackground(img: HTMLImageElement): string {
  const w = img.naturalWidth;
  const h = img.naturalHeight;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);

  const imageData = ctx.getImageData(0, 0, w, h);
  const px = imageData.data;

  const visited = new Uint8Array(w * h);
  const queue: number[] = [];

  function isBackground(pi: number) {
    return px[pi] >= FLOOD_THRESHOLD && px[pi + 1] >= FLOOD_THRESHOLD && px[pi + 2] >= FLOOD_THRESHOLD;
  }

  function tryEnqueue(x: number, y: number) {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const idx = y * w + x;
    if (visited[idx]) return;
    const pi = idx * 4;
    if (!isBackground(pi)) return;
    visited[idx] = 1;
    queue.push(idx);
  }

  for (let x = 0; x < w; x++) { tryEnqueue(x, 0); tryEnqueue(x, h - 1); }
  for (let y = 0; y < h; y++) { tryEnqueue(0, y); tryEnqueue(w - 1, y); }

  let qi = 0;
  while (qi < queue.length) {
    const idx = queue[qi++];
    const x = idx % w;
    const y = (idx - x) / w;
    tryEnqueue(x - 1, y);
    tryEnqueue(x + 1, y);
    tryEnqueue(x, y - 1);
    tryEnqueue(x, y + 1);
  }

  for (let i = 0; i < w * h; i++) {
    if (!visited[i]) continue;
    const pi = i * 4;
    const maxCh = Math.max(px[pi], px[pi + 1], px[pi + 2]);
    const alpha = Math.round(Math.max(0, Math.min(255,
      255 * (255 - maxCh) / (255 - FLOOD_THRESHOLD)
    )));
    px[pi + 3] = alpha;
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}

// Preload / Prewarm known habitat sprites in the browser
const ALL_KNOWN_HABITAT_SPRITES = [
  '/images/habitats/cottage.jpg',
  '/images/habitats/campsite.jpg',
  '/images/habitats/castle.jpg',
  '/images/habitats/orbital_pod.jpg',
];

if (typeof window !== 'undefined') {
  ALL_KNOWN_HABITAT_SPRITES.forEach((src) => {
    if (!spriteCache.has(src)) {
      const img = new window.Image();
      img.onload = () => {
        try {
          const dataUrl = stripWhiteBackground(img);
          spriteCache.set(src, dataUrl);
        } catch (e) {
          console.warn('[HabitatSprite] preload error for', src, e);
        }
      };
      img.src = src;
    }
  });
}

export function isProcessedSpriteCachedForTest(src: string): boolean {
  return spriteCache.has(src);
}

/** Returns a processed (white-removed) data URL and a boolean indicating if it is ready. */
export function useProcessedSprite(src: string, fallbackSrc?: string): { dataUrl: string | null; isReady: boolean } {
  const cachedPrimary = spriteCache.get(src);
  const cachedFallback = fallbackSrc ? spriteCache.get(fallbackSrc) : undefined;
  const [state, setState] = useState(() => ({
    src,
    dataUrl: cachedPrimary ?? cachedFallback ?? null,
  }));

  useEffect(() => {
    const existingPrimary = spriteCache.get(src);
    if (existingPrimary) {
      setState({ src, dataUrl: existingPrimary });
      return;
    }

    const existingFallback = fallbackSrc ? spriteCache.get(fallbackSrc) : undefined;
    setState({ src, dataUrl: existingFallback ?? null });

    let active = true;

    const showCachedFallback = (): boolean => {
      if (!fallbackSrc) return false;
      const cached = spriteCache.get(fallbackSrc);
      if (!cached) return false;
      if (active) {
        setState({ src, dataUrl: cached });
      }
      return true;
    };

    const loadAndProcess = (targetSrc: string, allowFallback: boolean) => {
      const img = new window.Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const processed = stripWhiteBackground(img);
          spriteCache.set(targetSrc, processed);
          if (active) {
            setState({ src, dataUrl: processed });
          }
        } catch (err) {
          console.error('[useProcessedSprite] error processing sprite:', err);
          if (allowFallback && fallbackSrc && fallbackSrc !== targetSrc && !showCachedFallback()) {
            loadAndProcess(fallbackSrc, false);
          }
        }
      };
      img.onerror = () => {
        if (allowFallback && fallbackSrc && fallbackSrc !== targetSrc && !showCachedFallback()) {
          loadAndProcess(fallbackSrc, false);
        }
      };
      img.src = targetSrc;
    };

    loadAndProcess(src, Boolean(fallbackSrc));

    return () => {
      active = false;
    };
  }, [src, fallbackSrc]);

  const stateDataUrl = state.src === src ? state.dataUrl : null;
  const activeDataUrl = cachedPrimary ?? stateDataUrl ?? cachedFallback ?? null;
  return {
    dataUrl: activeDataUrl,
    isReady: Boolean(activeDataUrl),
  };
}
