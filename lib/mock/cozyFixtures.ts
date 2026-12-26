import type { FeedPost, VibeStatus } from '@/store/useCozyStore';

export interface MockUserFixture {
  id: string;
  display_name: string;
  points: number;
  vibe_status: VibeStatus;
  shell_type: string;
  expansion_tier: 1 | 2 | 3;
  unlocked_slots: number;
  expansion_tokens: number;
  avatar_url: string | null;
}

export interface MockGroupFixture {
  id: string;
  name: string;
  type: 'household' | 'village';
  invite_code: string;
  pooled_points: number;
  max_members: number;
  member_ids: string[];
}

export interface MockLedgerTransactionFixture {
  id: string;
  user_id: string;
  amount: number;
  transaction_type: string;
  description: string;
  created_at: string;
}

export interface CozyMockSnapshot {
  version: 1;
  mode: 'mock';
  generated_at: string;
  users: MockUserFixture[];
  groups: MockGroupFixture[];
  posts: FeedPost[];
  transactions: MockLedgerTransactionFixture[];
}

export function isCozyMockMode(): boolean {
  return process.env.NEXT_PUBLIC_COZY_MOCK_MODE === 'true';
}

export const MOCK_USERS: MockUserFixture[] = [
  {
    id: 'mock-user-sunshine',
    display_name: 'Sunny Fern',
    points: 185,
    vibe_status: 'sunshine',
    shell_type: 'default_dollhouse',
    expansion_tier: 2,
    unlocked_slots: 2,
    expansion_tokens: 1,
    avatar_url: null,
  },
  {
    id: 'mock-user-cozy',
    display_name: 'Hearth Moss',
    points: 120,
    vibe_status: 'neutral',
    shell_type: 'cozy_campsite',
    expansion_tier: 1,
    unlocked_slots: 1,
    expansion_tokens: 1,
    avatar_url: null,
  },
  {
    id: 'mock-user-raincloud',
    display_name: 'Misty Cedar',
    points: 65,
    vibe_status: 'raincloud',
    shell_type: 'stone_castle',
    expansion_tier: 1,
    unlocked_slots: 1,
    expansion_tokens: 0,
    avatar_url: null,
  },
];

export const MOCK_GROUPS: MockGroupFixture[] = [
  {
    id: 'mock-group-household',
    name: 'Cedar Porch Household',
    type: 'household',
    invite_code: 'CEDAR1',
    pooled_points: 420,
    max_members: 6,
    member_ids: ['mock-user-sunshine', 'mock-user-cozy'],
  },
  {
    id: 'mock-group-village',
    name: 'Mossy Hearth Village',
    type: 'village',
    invite_code: 'MOSSY2',
    pooled_points: 1680,
    max_members: 24,
    member_ids: ['mock-user-sunshine', 'mock-user-cozy', 'mock-user-raincloud'],
  },
];

const BASE_TIME = '2026-12-01T12:00:00.000Z';

export const MOCK_POSTS: FeedPost[] = [
  {
    id: 'mock-post-1',
    user_id: 'mock-user-sunshine',
    light_img_url: '/images/interiors/cottage.jpg',
    dark_img_url: '/images/interiors/cottage.jpg',
    obfuscated_location_hash: 'dr5r',
    cheer_count: 14,
    has_cheered: false,
    is_toxic: false,
    stickers: [
      {
        id: 'mock-stk-1',
        sticker_url: '/images/habitats/cottage.jpg',
        cost: 5,
        decay_rate_per_day: 0.04,
        placed_at: BASE_TIME,
        last_reup_at: BASE_TIME,
        placed_by_user_id: 'mock-user-cozy',
        x_percent: 32,
        y_percent: 64,
        rotation_degrees: -6,
      },
    ],
    item_pins: [],
    created_at: BASE_TIME,
  },
  {
    id: 'mock-post-2',
    user_id: 'mock-user-cozy',
    light_img_url: '/images/interiors/campsite.jpg',
    dark_img_url: '/images/interiors/campsite.jpg',
    obfuscated_location_hash: '9q8y',
    cheer_count: 9,
    has_cheered: true,
    is_toxic: false,
    stickers: [
      {
        id: 'mock-stk-2',
        sticker_url: '/images/habitats/campsite.jpg',
        cost: 5,
        decay_rate_per_day: 0.04,
        placed_at: '2026-11-26T12:00:00.000Z',
        last_reup_at: '2026-11-26T12:00:00.000Z',
        placed_by_user_id: 'mock-user-sunshine',
        x_percent: 68,
        y_percent: 42,
        rotation_degrees: 5,
      },
    ],
    item_pins: [],
    created_at: '2026-12-02T14:30:00.000Z',
  },
  {
    id: 'mock-post-3',
    user_id: 'mock-user-raincloud',
    light_img_url: '/images/interiors/castle.jpg',
    dark_img_url: '/images/interiors/castle.jpg',
    obfuscated_location_hash: 'c23n',
    cheer_count: 21,
    has_cheered: false,
    is_toxic: false,
    stickers: [
      {
        id: 'mock-stk-3',
        sticker_url: '/images/habitats/castle.jpg',
        cost: 5,
        decay_rate_per_day: 0.04,
        placed_at: '2026-11-21T12:00:00.000Z',
        last_reup_at: '2026-11-21T12:00:00.000Z',
        placed_by_user_id: 'mock-user-sunshine',
        x_percent: 50,
        y_percent: 28,
        rotation_degrees: 0,
      },
    ],
    item_pins: [],
    created_at: '2026-12-03T18:15:00.000Z',
  },
  {
    id: 'mock-post-4',
    user_id: 'mock-user-sunshine',
    light_img_url: '/images/neighborhood-village.jpg',
    dark_img_url: '/images/neighborhood-orbital.jpg',
    obfuscated_location_hash: 'dp3w',
    cheer_count: 6,
    has_cheered: false,
    is_toxic: false,
    stickers: [
      {
        id: 'mock-stk-4',
        sticker_url: '/images/habitats/orbital_pod.jpg',
        cost: 5,
        decay_rate_per_day: 0.04,
        placed_at: BASE_TIME,
        last_reup_at: BASE_TIME,
        placed_by_user_id: 'mock-user-raincloud',
        x_percent: 22,
        y_percent: 70,
        rotation_degrees: 12,
      },
    ],
    item_pins: [],
    created_at: '2026-12-04T09:45:00.000Z',
  },
];

export const MOCK_TRANSACTIONS: MockLedgerTransactionFixture[] = [
  {
    id: 'mock-tx-1',
    user_id: 'mock-user-sunshine',
    amount: 50,
    transaction_type: 'daily_space_reset',
    description: 'Dual Light/Dark desk nook reset',
    created_at: '2026-12-01T12:05:00.000Z',
  },
  {
    id: 'mock-tx-2',
    user_id: 'mock-user-cozy',
    amount: 5,
    transaction_type: 'warm_brew_sent',
    description: 'Sent a Warm Brew to Misty Cedar',
    created_at: '2026-12-02T15:00:00.000Z',
  },
  {
    id: 'mock-tx-3',
    user_id: 'mock-user-raincloud',
    amount: 5,
    transaction_type: 'warm_brew_received',
    description: 'Received a Warm Brew from Hearth Moss',
    created_at: '2026-12-02T15:00:00.000Z',
  },
  {
    id: 'mock-tx-4',
    user_id: 'mock-user-sunshine',
    amount: -5,
    transaction_type: 'calling_card_sent',
    description: 'Left a Calling Card at Hearth Moss porch',
    created_at: '2026-12-03T10:20:00.000Z',
  },
];

export const COZY_MOCK_SNAPSHOT: CozyMockSnapshot = {
  version: 1,
  mode: 'mock',
  generated_at: BASE_TIME,
  users: MOCK_USERS,
  groups: MOCK_GROUPS,
  posts: MOCK_POSTS,
  transactions: MOCK_TRANSACTIONS,
};

export function validateMockFixtures(snapshot: CozyMockSnapshot = COZY_MOCK_SNAPSHOT): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (snapshot.users.length < 3) {
    errors.push('Expected at least 3 mock users.');
  }

  const vibes = new Set(snapshot.users.map((u) => u.vibe_status));
  for (const requiredVibe of ['sunshine', 'neutral', 'raincloud'] as const) {
    if (!vibes.has(requiredVibe)) {
      errors.push(`Missing mock user with vibe_status="${requiredVibe}".`);
    }
  }

  const groupTypes = new Set(snapshot.groups.map((g) => g.type));
  if (!groupTypes.has('household')) errors.push('Missing household pool fixture.');
  if (!groupTypes.has('village')) errors.push('Missing village pool fixture.');

  if (snapshot.posts.length < 4) {
    errors.push('Expected at least 4 Light/Dark room posts.');
  }

  for (const post of snapshot.posts) {
    if (!post.light_img_url || !post.dark_img_url) {
      errors.push(`Post ${post.id} must include both light_img_url and dark_img_url.`);
    }
    if (!post.obfuscated_location_hash || post.obfuscated_location_hash.length !== 4) {
      errors.push(`Post ${post.id} must use a strict 4-character geohash.`);
    }
    if (post.stickers.length === 0) {
      errors.push(`Post ${post.id} must include at least one sticker fixture.`);
    }
    if ('exact_lat' in post || 'exact_lng' in post || 'postcard_pin' in post) {
      errors.push(`Post ${post.id} must never expose exact coordinates or postcard_pin.`);
    }
  }

  if (snapshot.transactions.length === 0) {
    errors.push('Expected at least one ledger transaction fixture.');
  }

  return { valid: errors.length === 0, errors };
}
