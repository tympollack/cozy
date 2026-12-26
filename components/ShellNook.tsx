'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Unlink, Lock, Maximize2, Sun, Moon, Sparkles } from 'lucide-react';
import { getOptimizedImageUrl } from '@/lib/cloudflare';
import { calcStickerOpacity } from '@/lib/stickerMath';
import type { UserPost } from '@/store/useCozyStore';
import type { ShellSlot } from '@/config/shellDefinitions';
import { TIER_NAMES } from '@/config/shellDefinitions';
import { getDefaultTimeMode, type CaptureMode } from '@/lib/photoTimeUtils';

export interface ShellNookProps {
  slot: ShellSlot;
  post?: UserPost;
  isOwner: boolean;
  /** When true the slot is locked and shows a lock or token-unlock affordance. */
  isLocked?: boolean;
  /** Tailwind frame styling accent derived from the active shell definition. */
  frameClassName?: string;
  /** Optional callback to unlock the next progressive slot using an Expansion Token. */
  onUnlockSlot?: () => void;
  /** When true, highlights this locked slot with an interactive unlock button. */
  canUnlockWithToken?: boolean;
  isUnlocking?: boolean;
  onSelectEmptySlot: (slot: ShellSlot) => void;
  onUnassignPost: (postId: string) => void;
  onViewPost: (post: UserPost) => void;
}

export function ShellNook({
  slot,
  post,
  isOwner,
  isLocked = false,
  frameClassName = 'ring-white/95 border-amber-950/30',
  onUnlockSlot,
  canUnlockWithToken = false,
  isUnlocking = false,
  onSelectEmptySlot,
  onUnassignPost,
  onViewPost,
}: ShellNookProps) {
  const [imgErrors, setImgErrors] = useState<{ light: boolean; dark: boolean }>({ light: false, dark: false });

  useEffect(() => {
    setImgErrors({ light: false, dark: false });
    if (post) {
      setViewMode(getDefaultTimeMode(post));
    }
  }, [post?.id, post?.light_img_url, post?.dark_img_url]);

  const hasValidLight = Boolean(post?.light_img_url && !imgErrors.light);
  const hasValidDark = Boolean(post?.dark_img_url && !imgErrors.dark);
  const hasDualCaptures = hasValidLight && hasValidDark;
  const hasAnyValidImage = hasValidLight || hasValidDark;

  const [viewMode, setViewMode] = useState<CaptureMode>(() => getDefaultTimeMode(post));
  const effectiveMode: CaptureMode = hasDualCaptures
    ? viewMode
    : hasValidLight
    ? 'light'
    : 'dark';

  const activeUrl = post
    ? (effectiveMode === 'light' ? post.light_img_url : post.dark_img_url)
    : null;

  return (
    <div
      data-testid={`shell-nook-${slot.id}`}
      className="absolute z-10 -translate-x-1/2 -translate-y-1/2 pointer-events-auto transition-all duration-300"
      style={{
        left: `${slot.x}%`,
        top: `${slot.y}%`,
      }}
    >
      {isLocked ? (
        /* ── Locked Architectural Cutaway Slot ──────────────────────────── */
        isOwner && onUnlockSlot ? (
          <motion.button
            type="button"
            data-testid={`unlock-slot-btn-${slot.id}`}
            disabled={isUnlocking}
            onClick={onUnlockSlot}
            whileHover={{ scale: 1.05, y: -2 }}
            whileTap={{ scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 360, damping: 24 }}
            className={`flex flex-col items-center gap-1 px-3 py-2 rounded-2xl backdrop-blur-md border shadow-xl cursor-pointer select-none transition-colors ${
              canUnlockWithToken
                ? 'bg-amber-500/90 hover:bg-amber-400 border-amber-200 text-stone-950'
                : 'bg-black/65 hover:bg-black/75 border-white/25 text-stone-100'
            }`}
            title={
              canUnlockWithToken
                ? `Unlock ${slot.label} for 1 Expansion Token`
                : `Earn 1 Expansion Token to unlock ${slot.label}`
            }
          >
            <div className="flex items-center gap-1.5 text-xs font-bold">
              {canUnlockWithToken ? <Sparkles size={12} /> : <Lock size={12} className="text-amber-300" />}
              <span>{slot.label}</span>
            </div>
            <span className="text-[10px] font-semibold opacity-95">
              {isUnlocking ? 'Unlocking…' : 'Unlock Room (1 Token)'}
            </span>
          </motion.button>
        ) : (
          <div
            data-testid={`locked-nook-${slot.id}`}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/55 backdrop-blur-md border border-white/20 text-white/85 shadow-lg select-none"
            title={`Unlocks at ${TIER_NAMES[slot.tier]}`}
          >
            <Lock size={12} className="text-amber-300" />
            <span className="text-xs font-bold">{slot.label}</span>
            <span className="text-[10px] font-semibold text-amber-300/90">
              · {TIER_NAMES[slot.tier]}
            </span>
          </div>
        )
      ) : post ? (
        /* ── Occupied Cutaway Room Frame ────────────────────────────────── */
        <motion.div
          layoutId={`nook-frame-${post.id}`}
          data-testid={`occupied-nook-${slot.id}`}
          className={`relative w-28 sm:w-32 md:w-36 aspect-square rounded-2xl overflow-hidden
            shadow-inner backdrop-blur-md ring-2 border
            group cursor-pointer bg-stone-900 select-none ${frameClassName}`}
          whileHover={{ scale: 1.02, y: -2, zIndex: 30 }}
          whileTap={{ scale: 0.98 }}
          transition={{ type: 'spring', stiffness: 320, damping: 28, mass: 0.8 }}
          onClick={() => onViewPost(post)}
        >
          {/* Masked Room Photo */}
          {hasAnyValidImage ? (
            hasDualCaptures ? (
              <div
                key={`nook-dual-${post.id}-${post.light_img_url}-${post.dark_img_url}`}
                className="w-full h-full relative"
              >
                <motion.img
                  src={getOptimizedImageUrl(post.dark_img_url!, 500)}
                  alt={slot.label}
                  onError={() => setImgErrors((prev) => ({ ...prev, dark: true }))}
                  initial={false}
                  animate={{ opacity: effectiveMode === 'dark' ? 1 : 0 }}
                  transition={{ duration: 0.3, ease: 'easeInOut' }}
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                />
                <motion.img
                  src={getOptimizedImageUrl(post.light_img_url!, 500)}
                  alt={slot.label}
                  onError={() => setImgErrors((prev) => ({ ...prev, light: true }))}
                  initial={false}
                  animate={{ opacity: effectiveMode === 'light' ? 1 : 0 }}
                  transition={{ duration: 0.3, ease: 'easeInOut' }}
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                />
              </div>
            ) : (
              <motion.img
                key={`nook-single-${post.id}-${activeUrl}`}
                layoutId={`nook-img-${post.id}`}
                src={getOptimizedImageUrl(activeUrl!, 500)}
                alt={slot.label}
                onError={() => {
                  setImgErrors((prev) => ({ ...prev, [effectiveMode]: true }));
                }}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                loading="lazy"
              />
            )
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-2 bg-gradient-to-br from-[#3b2d26] to-[#1f1713] text-center">
              <span className="text-2xl mb-0.5 filter drop-shadow">{slot.icon}</span>
              <p className="text-[11px] font-bold text-amber-100 truncate max-w-full">
                {slot.label}
              </p>
            </div>
          )}

          {/* Inset architectural vignette */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/35 z-10 pointer-events-none" />

          {/* Active sticker overlays scaled by 20-day decay opacity */}
          {post.stickers && post.stickers.length > 0 && (
            <div className="absolute inset-0 pointer-events-none z-10">
              <AnimatePresence>
                {post.stickers.slice(0, 3).map((st) => {
                  const opacity = calcStickerOpacity(st.last_reup_at, st.decay_rate_per_day);
                  return (
                    <motion.img
                      key={st.id}
                      data-testid={`nook-sticker-${st.id}`}
                      data-opacity={opacity.toFixed(2)}
                      src={st.sticker_url}
                      alt="Sticker"
                      initial={{ opacity: 0 }}
                      animate={{ opacity }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.4 }}
                      className="absolute w-5 h-5 object-contain drop-shadow"
                      style={{
                        left: `${st.x_percent}%`,
                        top: `${st.y_percent}%`,
                        opacity,
                        transform: `translate(-50%, -50%) rotate(${st.rotation_degrees}deg)`,
                      }}
                    />
                  );
                })}
              </AnimatePresence>
            </div>
          )}

          {/* Top header badge: Room Name + Unassign button */}
          <div className="absolute top-1.5 left-1.5 right-1.5 flex items-center justify-between z-20 pointer-events-none">
            <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold text-white bg-black/65 backdrop-blur-md border border-white/20 truncate max-w-[82%] shadow-sm">
              <span className="leading-none">{slot.icon}</span>
              <span className="truncate">{slot.label}</span>
            </span>

            {isOwner && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onUnassignPost(post.id);
                }}
                className="w-5 h-5 rounded-full bg-black/75 hover:bg-red-600 text-white flex items-center justify-center backdrop-blur-md border border-white/30 transition-all opacity-0 group-hover:opacity-100 active:scale-90 pointer-events-auto cursor-pointer shadow-md"
                title="Unsnap space from nook"
                aria-label={`Unassign from ${slot.label}`}
              >
                <Unlink size={9} />
              </button>
            )}
          </div>

          {/* Bottom Footer: Floating --cozy-amber cheer badge + Expand indicator + Sun/Moon Toggle */}
          <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between z-20 pointer-events-none">
            <div className="flex items-center gap-1">
              <span
                data-testid={`nook-cheer-badge-${slot.id}`}
                className="px-2 py-0.5 rounded-full text-[9px] font-bold text-stone-950 bg-[var(--cozy-amber)] border border-amber-200/80 shadow-md"
              >
                ♥ {post.cheer_count}
              </span>
              {hasDualCaptures && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setViewMode((prev) => (prev === 'light' ? 'dark' : 'light'));
                  }}
                  className="pointer-events-auto px-1.5 py-0.5 rounded-full bg-black/70 hover:bg-black/90 border border-white/25 text-white flex items-center gap-1 shadow-md transition-transform active:scale-90 cursor-pointer"
                  title={`Switch to ${effectiveMode === 'light' ? 'night' : 'day'} view`}
                  aria-label={`Toggle light/dark view for ${slot.label}`}
                >
                  {effectiveMode === 'light' ? (
                    <Sun size={9} className="text-amber-400 fill-amber-400" />
                  ) : (
                    <Moon size={9} className="text-sky-300 fill-sky-300" />
                  )}
                </button>
              )}
            </div>
            <span className="text-[9px] font-semibold text-white/95 opacity-0 group-hover:opacity-100 transition-opacity bg-black/65 px-1.5 py-0.5 rounded-full flex items-center gap-0.5">
              <Maximize2 size={8} /> Expand
            </span>
          </div>
        </motion.div>
      ) : isOwner ? (
        /* ── Empty Isometric Plot Marker (Owner) ────────────────────────── */
        <motion.button
          type="button"
          data-testid={`empty-nook-${slot.id}`}
          onClick={() => onSelectEmptySlot(slot)}
          whileHover={{ scale: 1.04, y: -2 }}
          whileTap={{ scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 380, damping: 24 }}
          className="flex flex-col items-center gap-1 px-3.5 py-2 rounded-2xl
            bg-black/65 hover:bg-black/80 backdrop-blur-md
            border-2 border-dashed border-amber-300/80 hover:border-amber-200
            shadow-[0_0_18px_rgba(245,158,11,0.28)]
            text-white group cursor-pointer transition-all select-none"
          title={`Snap a space to ${slot.label}`}
        >
          <div className="flex items-center gap-1.5">
            <span className="text-sm leading-none">{slot.icon}</span>
            <span className="text-xs font-bold tracking-tight">{slot.label}</span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-amber-400 group-hover:bg-amber-300 text-stone-950 text-[10px] font-bold shadow-xs">
            + Assign Space
          </span>
        </motion.button>
      ) : (
        /* ── Empty Plot Marker (Visitor) ────────────────────────────────── */
        <div
          data-testid={`empty-nook-visitor-${slot.id}`}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-xs border border-dashed border-white/30 text-white/85 shadow-md select-none"
        >
          <span className="text-xs">{slot.icon}</span>
          <span className="text-[11px] font-semibold">{slot.label}</span>
        </div>
      )}
    </div>
  );
}
