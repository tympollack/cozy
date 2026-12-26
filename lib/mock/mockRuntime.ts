import fs from 'node:fs';
import path from 'node:path';
import type { FeedPost } from '@/store/useCozyStore';
import type { MyGroupEntry } from '@/app/actions/groupActions';
import {
  COZY_MOCK_SNAPSHOT,
  validateMockFixtures,
  type CozyMockSnapshot,
} from '@/lib/mock/cozyFixtures';

export function readCozyMockSnapshot(): CozyMockSnapshot {
  try {
    const snapshotPath = path.resolve(process.cwd(), '.cozy-mock-state.json');
    if (fs.existsSync(snapshotPath)) {
      const raw = fs.readFileSync(snapshotPath, 'utf-8');
      const parsed = JSON.parse(raw) as CozyMockSnapshot;
      if (validateMockFixtures(parsed).valid) {
        return parsed;
      }
    }
  } catch {
    // Fall back to deterministic in-memory snapshot
  }
  return COZY_MOCK_SNAPSHOT;
}

export function getMockFeedPosts(): FeedPost[] {
  return readCozyMockSnapshot().posts;
}

export function getMockGroups(): MyGroupEntry[] {
  const snapshot = readCozyMockSnapshot();
  return snapshot.groups.map((g, idx) => ({
    group: {
      id: g.id,
      name: g.name,
      type: g.type,
      min_members: g.type === 'household' ? 2 : 5,
      max_members: g.max_members,
      pooled_points: g.pooled_points,
      theme_id: g.type === 'household' ? 'cozy_cottage' : 'mossy_village',
      invite_code: g.invite_code,
      created_at: snapshot.generated_at,
    },
    role: idx === 0 ? 'admin' : 'member',
    memberCount: g.member_ids.length,
  }));
}
