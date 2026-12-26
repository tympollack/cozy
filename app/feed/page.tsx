import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createServerClient } from '@/lib/supabase';
import { getFeed } from '@/app/actions/postActions';
import { FeedSwiper } from './FeedSwiper';
import { CircadianProgressPill } from '@/components/CircadianProgressPill';

export const metadata: Metadata = {
  title: 'Feed — Cozy',
  description: 'Swipe through a curated, privacy-safe feed of cozy homes.',
};

interface FeedPageProps {
  searchParams: Promise<{ token?: string; code?: string }>;
}

export default async function FeedPage({ searchParams }: FeedPageProps) {
  const params = await searchParams;
  const inviteToken = params?.token || params?.code || null;

  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  // We no longer redirect to login here; anonymous browsing is allowed.

  // Fetch first page server-side for instant paint
  const { posts, nextCursor } = await getFeed();

  return (
    <div className="cozy-page-bg min-h-full flex-1 relative overflow-x-hidden w-full flex flex-col items-center px-4 pt-4 sm:pt-6 pb-4 sm:pb-6">
      {/* Heading */}
      <div className="w-full max-w-lg mb-4 text-center space-y-3">
        <div>
          <h1 className="text-2xl font-800 text-[--cozy-bark]">Your Feed</h1>
          <p className="text-sm text-[--cozy-muted] mt-1">
            Swipe through cozy spaces near and far ✨
          </p>
        </div>

        {/* Ambient Circadian Progress HUD */}
        {user && (
          <div className="flex justify-center">
            <CircadianProgressPill />
          </div>
        )}
      </div>

      <FeedSwiper
        initialPosts={posts}
        initialCursor={nextCursor}
        isAuthenticated={!!user}
        currentUserId={user?.id ?? null}
        inviteToken={inviteToken}
      />
    </div>
  );
}

