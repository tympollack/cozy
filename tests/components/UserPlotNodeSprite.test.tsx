import { beforeAll, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

class MockImage {
  static instances: MockImage[] = [];

  crossOrigin = '';
  naturalWidth = 2;
  naturalHeight = 2;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  private currentSrc = '';

  constructor() {
    MockImage.instances.push(this);
  }

  get src() {
    return this.currentSrc;
  }

  set src(value: string) {
    this.currentSrc = value;
    queueMicrotask(() => this.onload?.());
  }
}

function createMockCanvas() {
  const canvas: {
    width: number;
    height: number;
    image?: MockImage;
    getContext: () => unknown;
    toDataURL: () => string;
  } = {
    width: 0,
    height: 0,
    getContext: () => ({
      drawImage: (img: MockImage) => {
        canvas.image = img;
      },
      getImageData: (_x: number, _y: number, width: number, height: number) => ({
        data: new Uint8ClampedArray(width * height * 4),
        width,
        height,
      }),
      putImageData: () => {},
    }),
    toDataURL: () => `processed:${canvas.image?.src ?? 'unknown'}`,
  };
  return canvas;
}

describe('useProcessedSprite', () => {
  let useProcessedSprite: typeof import('@/components/useProcessedSprite').useProcessedSprite;
  let isProcessedSpriteCachedForTest: typeof import('@/components/useProcessedSprite').isProcessedSpriteCachedForTest;

  beforeAll(async () => {
    Object.defineProperty(window, 'Image', {
      configurable: true,
      writable: true,
      value: MockImage,
    });

    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string, options?: ElementCreationOptions) => {
      if (tagName.toLowerCase() === 'canvas') {
        return createMockCanvas() as unknown as HTMLCanvasElement;
      }
      return originalCreateElement(tagName, options);
    });

    const spriteModule = await import('@/components/useProcessedSprite');
    useProcessedSprite = spriteModule.useProcessedSprite;
    isProcessedSpriteCachedForTest = spriteModule.isProcessedSpriteCachedForTest;

    await waitFor(() => {
      expect(isProcessedSpriteCachedForTest('/images/habitats/cottage.jpg')).toBe(true);
    });
  });

  it('keeps a cached fallback visible while requesting the uncached CDN sprite', async () => {
    const cdnSrc = 'https://cdn.example.test/habitats/cottage.png';
    const fallbackSrc = '/images/habitats/cottage.jpg';

    const { result } = renderHook(() => useProcessedSprite(cdnSrc, fallbackSrc));

    expect(result.current.dataUrl).toBe(`processed:${fallbackSrc}`);
    expect(MockImage.instances.some((img) => img.src === cdnSrc)).toBe(true);

    await waitFor(() => {
      expect(result.current.dataUrl).toBe(`processed:${cdnSrc}`);
    });
    expect(result.current.isReady).toBe(true);
  });
});
