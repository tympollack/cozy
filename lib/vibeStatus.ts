import type { CSSProperties } from 'react';
import {
  PAIRED_TYPOGRAPHY,
  resolveContrastToken,
  type AnyContrastVariant,
  type ContrastThemeMode,
} from '@digitalcanopy/ui/tokens';
import type { VibeStatus } from '@/store/useCozyStore';

export interface VibeStatusMeta {
  emoji: string;
  label: string;
  variant: AnyContrastVariant;
  supportSubtitle: string;
}

export const CANONICAL_VIBE_STATUSES = [
  'sunshine',
  'breezy',
  'starlight',
  'neutral',
  'foggy',
  'raincloud',
] as const;

export type CanonicalVibeStatus = (typeof CANONICAL_VIBE_STATUSES)[number];

export const VALID_VIBE_STATUSES = [
  'sunshine',
  'sunny',
  'breezy',
  'breeze',
  'starlight',
  'neutral',
  'foggy',
  'raincloud',
  'storm',
] as const;

export function normalizeVibeStatus(raw?: string | null): VibeStatus {
  if (!raw) return 'neutral';
  const lower = raw.toLowerCase();
  if (lower === 'breeze') return 'breezy';
  if (lower === 'sunny') return 'sunshine';
  if (
    lower === 'sunshine' ||
    lower === 'breezy' ||
    lower === 'starlight' ||
    lower === 'neutral' ||
    lower === 'foggy' ||
    lower === 'raincloud' ||
    lower === 'storm'
  ) {
    return lower;
  }
  return 'neutral';
}

export const VIBE_STATUS_META: Record<VibeStatus, VibeStatusMeta> = {
  sunshine: {
    emoji: '☀️',
    label: 'Sunshine',
    variant: 'sunshine',
    supportSubtitle: 'Share positive energy & celebrate together',
  },
  breezy: {
    emoji: '🌬️',
    label: 'Breezy',
    variant: 'breezy',
    supportSubtitle: 'Send breezy encouragement and light thoughts',
  },
  breeze: {
    emoji: '🌬️',
    label: 'Breezy',
    variant: 'breezy',
    supportSubtitle: 'Send breezy encouragement and light thoughts',
  },
  starlight: {
    emoji: '✨',
    label: 'Starlight',
    variant: 'purple',
    supportSubtitle: 'Share tranquil, peaceful starlight warmth',
  },
  neutral: {
    emoji: '☕',
    label: 'Cozy',
    variant: 'cozy',
    supportSubtitle: 'Send warmth & peer cheer to stay connected',
  },
  foggy: {
    emoji: '🌫️',
    label: 'Foggy',
    variant: 'slate',
    supportSubtitle: 'Send a warm beacon to clear the fog',
  },
  raincloud: {
    emoji: '🌧️',
    label: 'Raincloud',
    variant: 'raincloud',
    supportSubtitle: 'Send warmth & peer cheer to brighten their day',
  },
  storm: {
    emoji: '⛈️',
    label: 'Storm',
    variant: 'purple',
    supportSubtitle: 'Send shelter and gentle comfort through the storm',
  },
};

export function getVibeStatusMeta(status?: string | null): VibeStatusMeta {
  return VIBE_STATUS_META[(status as VibeStatus) || 'neutral'] ?? VIBE_STATUS_META.neutral;
}

export function getVibeStatusToken(status?: string | null) {
  return resolveContrastToken(getVibeStatusMeta(status).variant);
}

export function getVibeStatusBadgeStyle(
  status?: string | null,
  theme: ContrastThemeMode = 'dark'
): CSSProperties {
  const token = getVibeStatusToken(status);
  const typography = PAIRED_TYPOGRAPHY[theme];
  return {
    backgroundColor:
      theme === 'light' ? token.effectiveLightSurfaceHex : token.effectiveSurfaceHex,
    borderColor: token.borderStrokeColor,
    color: typography.title.color,
  };
}
