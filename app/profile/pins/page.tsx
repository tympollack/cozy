import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createServerClient } from '@/lib/supabase';
import { getCreatorPinsDashboard } from '@/app/actions/pinActions';
import { CreatorPinsDashboard } from '@/components/CreatorPinsDashboard';

export const metadata: Metadata = {
  title: 'Creator Shoppable Pins — Cozy',
  description: 'Review outbound taps and Maker Network restock signals for your pinned room items.',
};

export default async function CreatorPinsPage() {
  if (process.env.NEXT_PUBLIC_COZY_MOCK_MODE !== 'true') {
    const supabase = await createServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      redirect('/login?next=/profile/pins');
    }
  }

  const data = await getCreatorPinsDashboard();

  return (
    <div className="cozy-page-bg min-h-full px-4 py-5 pb-16">
      <div className="max-w-3xl mx-auto">
        <CreatorPinsDashboard data={data} />
      </div>
    </div>
  );
}
