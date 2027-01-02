'use client';

import { useState, useTransition } from 'react';
import { Shield, Sparkles, Check, ShieldAlert } from 'lucide-react';
import { ModalShell } from '@digitalcanopy/ui/web';
import { setRaincloudCascade } from '@/app/actions/waterfallActions';
import type { GroupPeer } from '@/app/actions/vibeActions';
import { useModalBackButton } from '@/hooks/useModalBackButton';

interface AnchorBuddyModalProps {
  peers: GroupPeer[];
  onClose: () => void;
  onSuccess?: (msg: string) => void;
}

export function AnchorBuddyModal({ peers, onClose, onSuccess }: AnchorBuddyModalProps) {
  const [selectedAnchorId, setSelectedAnchorId] = useState<string>(peers[0]?.userId || '');
  const [isPending, startTransition] = useTransition();

  useModalBackButton({ isOpen: true, onClose });

  const handleActivate = () => {
    startTransition(async () => {
      const res = await setRaincloudCascade(selectedAnchorId);
      if (res.success) {
        onSuccess?.(res.message || 'Serene Cascade activated.');
        onClose();
      }
    });
  };

  return (
    <ModalShell
      isOpen={true}
      onClose={onClose}
      title={<span className="text-stone-900 dark:text-stone-100">Raincloud Status</span>}
      subtitle={<span className="text-stone-600 dark:text-stone-400">Serene Cascade Waterfall Engine</span>}
      icon={<span className="text-2xl">🌧️</span>}
      className="w-full max-w-md rounded-3xl cozy-glass border border-amber-500/30 shadow-2xl overflow-hidden bg-stone-50 dark:bg-[#1a1410]"
      headerClassName="p-4 sm:p-5 border-b border-amber-900/10 dark:border-amber-500/20"
      bodyClassName="p-4 sm:p-5 space-y-4"
    >
      {/* Protection Explanation */}
      <div className="p-3.5 rounded-2xl bg-amber-500/10 dark:bg-amber-950/40 border border-amber-400/30 dark:border-amber-600/30 space-y-1.5 text-xs text-stone-900 dark:text-amber-100">
        <p className="font-800 flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
          <Shield size={14} /> Protecting Your Peace
        </p>
        <p className="text-[11px] text-stone-700 dark:text-amber-200/80 leading-relaxed font-500">
          Instead of broadcasting 15 instant notifications, Cozy sends a single quiet check-in to your Primary Anchor. Other campmate notes sit silently in your Porch Holding Pen without noise or vibration.
        </p>
      </div>

      {/* Anchor Buddy Selector */}
      {peers.length > 0 && (
        <div className="space-y-2">
          <label className="block text-xs font-800 text-stone-800 dark:text-amber-200">
            Select Your Primary Anchor Buddy (T=0 Check-in)
          </label>
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {peers.map((peer) => {
              const isSelected = peer.userId === selectedAnchorId;
              return (
                <button
                  key={peer.userId}
                  onClick={() => setSelectedAnchorId(peer.userId)}
                  className={`w-full flex items-center justify-between p-2.5 rounded-2xl text-xs font-800 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-amber-400 text-stone-950 shadow-md font-900'
                      : 'bg-white/60 dark:bg-[#201813] text-stone-800 dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-[#2b2019] border border-amber-900/10 dark:border-amber-500/20 shadow-xs'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-amber-400 text-stone-950 flex items-center justify-center text-[10px] font-900">
                      {peer.displayName.slice(0, 2).toUpperCase()}
                    </div>
                    <span>{peer.displayName}</span>
                  </div>
                  {isSelected && <Check size={14} />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Action Controls */}
      <div className="space-y-2 pt-2">
        <button
          onClick={handleActivate}
          disabled={isPending}
          className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-white font-900 text-xs shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <Sparkles size={15} />
          <span>{isPending ? 'Activating Serene Cascade...' : 'Activate Quiet Raincloud Status'}</span>
        </button>

        {/* Emergency Safety Valve */}
        <div className="pt-2 flex items-center justify-between text-[11px] text-stone-600 dark:text-amber-200/80 font-500">
          <span className="flex items-center gap-1">
            <ShieldAlert size={13} className="text-amber-600 dark:text-amber-400" /> Need immediate crisis support?
          </span>
          <a
            href="tel:988"
            className="font-900 text-amber-700 dark:text-amber-300 underline hover:text-amber-600"
          >
            Call 988
          </a>
        </div>
      </div>
    </ModalShell>
  );
}

