import fs from 'node:fs';
import path from 'node:path';
import type { FeedPost, UserPost } from '@/store/useCozyStore';
import type { GroupWithMembers, MyGroupEntry } from '@/app/actions/groupActions';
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

export function getMockPostById(postId: string): UserPost | null {
  const post = readCozyMockSnapshot().posts.find((p) => p.id === postId);
  if (!post) return null;
  const { has_cheered: _hc, is_toxic: _it, ...rest } = post;
  return rest;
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

export function getMockGroupWithMembers(groupId: string): GroupWithMembers | null {
  const snapshot = readCozyMockSnapshot();
  const groupFixture = snapshot.groups.find((g) => g.id === groupId);
  if (!groupFixture) return null;

  const userMap = new Map(snapshot.users.map((u) => [u.id, u]));
  const members = groupFixture.member_ids.map((uid, idx) => {
    const u = userMap.get(uid);
    return {
      user_id: uid,
      role: (idx === 0 ? 'admin' : 'member') as 'admin' | 'member',
      joined_at: snapshot.generated_at,
      display_name: u?.display_name ?? 'Neighbor',
      avatar_url: u?.avatar_url ?? null,
      points: u?.points ?? 0,
      shell_type: u?.shell_type ?? 'default_dollhouse',
      vibe_status: u?.vibe_status ?? 'neutral',
    };
  });

  return {
    group: {
      id: groupFixture.id,
      name: groupFixture.name,
      type: groupFixture.type,
      min_members: groupFixture.type === 'household' ? 2 : 5,
      max_members: groupFixture.max_members,
      pooled_points: groupFixture.pooled_points,
      theme_id: groupFixture.type === 'household' ? 'cozy_cottage' : 'mossy_village',
      invite_code: groupFixture.invite_code,
      created_at: snapshot.generated_at,
    },
    members,
    currentUserRole: 'admin',
    memberCount: members.length,
  };
}
