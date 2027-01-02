'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Settings, Sparkles, Camera, Sliders, ExternalLink } from 'lucide-react';
import { AvatarChip } from '@digitalcanopy/ui/web';
import { useModalBackButton } from '@/hooks/useModalBackButton';

const PROFILE_AVATAR_HOOK_OPTIONS = { revalidateOnFocus: true } as const;

interface ProfileHeaderProps {
  postsCount: number;
  assignedCount: number;
  avatarStudioUrl: string | null;
  userId?: string | null;
  displayName?: string | null;
  fallbackUrl?: string | null;
}

export function ProfileHeader({
  postsCount,
  assignedCount,
  avatarStudioUrl,
  userId,
  displayName,
  fallbackUrl,
}: ProfileHeaderProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  useModalBackButton({
    isOpen: isMenuOpen,
    onClose: () => setIsMenuOpen(false),
  });

  return (
    <div className="flex items-center justify-between gap-2 py-1">
      <div className="flex items-center gap-3 min-w-0">
        <AvatarChip
          userId={userId}
          fallbackUrl={fallbackUrl}
          displayName={displayName ?? 'My Cozy Shell'}
          size="lg"
          shape="rounded"
          hookOptions={PROFILE_AVATAR_HOOK_OPTIONS}
          testID="cozy-profile-avatar"
        />
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-900 text-stone-900 dark:text-stone-100 flex items-center gap-2 leading-tight">
            <span className="truncate">My Cozy Shell & Spaces</span>
          </h1>
          <p className="text-xs font-700 text-stone-600 dark:text-stone-400 mt-0.5">
            {postsCount === 0
              ? "You haven't shared any spaces yet."
              : `${postsCount} space${postsCount !== 1 ? 's' : ''} total • ${assignedCount} assigned to nooks`}
          </p>
        </div>
      </div>

      {/* Edit Avatar CTA & Spaces Options Menu */}
      <div className="relative flex items-center gap-2 flex-shrink-0 ml-2">
        {avatarStudioUrl && (
          <a
            href={avatarStudioUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-800 bg-amber-500/15 hover:bg-amber-500/25 text-amber-900 dark:text-amber-200 border border-amber-500/35 shadow-xs transition-all active:scale-95"
          >
            <Sparkles size={13} className="text-amber-600 dark:text-amber-400" />
            <span>Edit Avatar</span>
          </a>
        )}
        <button
          onClick={() => setIsMenuOpen((prev) => !prev)}
          className="p-2 rounded-full bg-white dark:bg-[#281e19] text-stone-800 dark:text-amber-200 border border-amber-900/15 dark:border-amber-500/30 shadow-xs hover:bg-amber-50 dark:hover:bg-[#342821] hover:scale-105 active:scale-95 transition-all cursor-pointer"
          title="Spaces & Shell Options"
          aria-label="Spaces & Shell Options"
          aria-expanded={isMenuOpen}
        >
          <Settings size={16} className="text-amber-800 dark:text-amber-400" />
        </button>

        <AnimatePresence>
          {isMenuOpen && (
            <>
              {/* Backdrop */}
              <div
                className="fixed inset-0 z-40"
                onClick={() => setIsMenuOpen(false)}
              />

              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.95 }}
                transition={{ duration: 0.15 }}
                className="absolute right-0 top-full mt-2 w-56 rounded-2xl p-2 bg-[#faf7f2] dark:bg-[#1f1713] text-stone-900 dark:text-stone-100 border border-amber-900/20 dark:border-amber-500/30 shadow-xl z-50 space-y-1 text-xs font-700"
              >
                <div className="px-2.5 py-1.5 border-b border-amber-900/10 dark:border-amber-500/20 text-[10px] uppercase font-900 tracking-wider text-amber-800 dark:text-amber-400">
                  Spaces & Shell Options
                </div>

                {avatarStudioUrl && (
                  <a
                    href={avatarStudioUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setIsMenuOpen(false)}
                    className="flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-amber-100/70 dark:hover:bg-[#2d211b] transition-colors text-stone-800 dark:text-amber-100"
                  >
                    <div className="flex items-center gap-2">
                      <Sparkles size={14} className="text-amber-600 dark:text-amber-400" />
                      <span>Edit Avatar</span>
                    </div>
                    <ExternalLink size={11} className="opacity-50" />
                  </a>
                )}

                <Link
                  href="/profile/pins"
                  onClick={() => setIsMenuOpen(false)}
                  className="flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-amber-100/70 dark:hover:bg-[#2d211b] transition-colors text-stone-800 dark:text-amber-100"
                >
                  <div className="flex items-center gap-2">
                    <Sparkles size={14} className="text-amber-600 dark:text-amber-400" />
                    <span>Shoppable Pins</span>
                  </div>
                </Link>

                <Link
                  href="/camera"
                  onClick={() => setIsMenuOpen(false)}
                  className="flex items-center gap-2 px-2.5 py-2 rounded-xl hover:bg-amber-100/70 dark:hover:bg-[#2d211b] transition-colors text-stone-800 dark:text-amber-100"
                >
                  <Camera size={14} className="text-amber-600 dark:text-amber-400" />
                  <span>Snap New Space</span>
                </Link>

                <Link
                  href="/settings"
                  onClick={() => setIsMenuOpen(false)}
                  className="flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-amber-100/70 dark:hover:bg-[#2d211b] transition-colors text-stone-800 dark:text-amber-100"
                >
                  <div className="flex items-center gap-2">
                    <Sliders size={14} className="text-amber-600 dark:text-amber-400" />
                    <span>Account & Hub Settings</span>
                  </div>
                  <ExternalLink size={11} className="opacity-50" />
                </Link>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
