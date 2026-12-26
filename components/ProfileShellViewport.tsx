'use client';

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { ShellDefinition, ShellSlot } from '@/config/shellDefinitions';
import type { UserPost } from '@/store/useCozyStore';
import type { PeerStatus, PendingCard } from '@/app/actions/peerActions';
import type { PorchItem } from '@/app/actions/waterfallActions';
import type { VibeStatus } from '@/types/vibe';
import { DollhouseStage } from '@/src/components/dollhouse';
import { ShellNook } from './ShellNook';
import { DollhouseMailbox } from './DollhouseMailbox';
import { ITEM_EMOJIS } from './PorchHoldingPen';

export interface PorchCheerParticle {
  id: number;
  char: string;
  x: number;
  y: number;
}

export interface ProfileShellViewportProps {
  currentShell: ShellDefinition;
  shellType: string;
  viewMode: 'nooks' | 'dollhouse';
  activeSlots: ShellSlot[];
  lockedSlots: ShellSlot[];
  slottedPostMap: Map<string, UserPost>;
  isOwner: boolean;
  peerStatus: PeerStatus;
  pendingCards: PendingCard[];
  recipientId: string;
  currentUserId: string | null;
  porchItems: PorchItem[];
  porchCheerParticles: PorchCheerParticle[];
  vibeStatus?: VibeStatus;
  expansionTokens?: number;
  isUnlockingSlot?: boolean;
  onUnlockSlot?: () => void;
  onPorchGiftClick: (gift: PorchItem) => void;
  onSelectEmptySlot: (slot: ShellSlot) => void;
  onUnassignPost: (postId: string) => void;
  onViewPost: (post: UserPost, slot: ShellSlot) => void;
}

/**
 * Layered 2.5D cutaway architectural shell viewport extracted from ProfileShell.
 * Renders distinct wall borders, ambient lighting, and floor gradients per shell theme
 * without double-boxing the interactive DollhouseStage SVG view.
 */
export function ProfileShellViewport({
  currentShell,
  shellType,
  viewMode,
  activeSlots,
  lockedSlots,
  slottedPostMap,
  isOwner,
  peerStatus,
  pendingCards,
  recipientId,
  currentUserId,
  porchItems,
  porchCheerParticles,
  vibeStatus,
  expansionTokens = 0,
  isUnlockingSlot = false,
  onUnlockSlot,
  onPorchGiftClick,
  onSelectEmptySlot,
  onUnassignPost,
  onViewPost,
}: ProfileShellViewportProps) {
  if (viewMode === 'dollhouse') {
    return (
      <div
        data-testid="shell-viewport-dollhouse"
        data-shell-theme={currentShell.id}
        className="w-full rounded-3xl overflow-hidden shadow-2xl select-none"
        style={{
          background: currentShell.bgGradient,
          border: currentShell.wallBorderStyle,
        }}
      >
        <DollhouseStage theme={shellType} vibeStatus={vibeStatus} />
      </div>
    );
  }

  return (
    <div
      data-testid="shell-viewport-nooks"
      data-shell-theme={currentShell.id}
      className="relative w-full aspect-square md:aspect-[4/3] rounded-3xl overflow-hidden shadow-2xl select-none"
      style={{
        background: currentShell.bgGradient,
        border: currentShell.wallBorderStyle,
      }}
    >
      {/* Layer 1: Architectural Interior Background */}
      {currentShell.interiorImage ? (
        <div className="absolute inset-0 z-0 pointer-events-none">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={currentShell.interiorImage}
            alt={currentShell.name}
            className="w-full h-full object-cover"
            draggable={false}
          />
          <div className="absolute inset-0 bg-black/15" />
        </div>
      ) : (
        <div
          className="absolute top-0 left-0 right-0 h-12 z-0 flex items-center justify-center"
          style={{ background: currentShell.roofGradient }}
        >
          <span className="text-xs opacity-50 select-none" aria-hidden>
            {currentShell.badge.split(' ')[0]}
          </span>
        </div>
      )}

      {/* Layer 2: Cutaway wall texture, ambient room light, and floor depth gradient */}
      <div
        className="absolute inset-0 z-0 pointer-events-none"
        style={{ background: currentShell.wallTexture }}
      />
      <div
        className="absolute inset-0 z-0 pointer-events-none"
        style={{ background: currentShell.ambientLightStyle }}
      />
      <div
        className="absolute inset-0 z-0 pointer-events-none"
        style={{ background: currentShell.floorGradientStyle }}
      />

      {/* Per-slot ambient glow spots */}
      {activeSlots.map((slot) => (
        <div
          key={`glow-${slot.id}`}
          className="nook-ambient-glow absolute z-0 pointer-events-none rounded-full"
          style={{
            left: `${slot.x}%`,
            top: `${slot.y}%`,
            width: `${slot.w * 0.85}%`,
            height: `${slot.h * 0.85}%`,
            transform: 'translate(-50%, -50%)',
            background: `radial-gradient(ellipse, ${currentShell.accentColor}26 0%, transparent 70%)`,
          }}
        />
      ))}

      {/* Dollhouse Mailbox & Porch Deck (bottom) */}
      <div className="absolute bottom-2 left-3 right-3 z-20 flex items-end justify-between pointer-events-none">
        <div
          className="pointer-events-auto"
          style={{ filter: 'drop-shadow(0 4px 8px rgba(122,79,58,0.25))' }}
        >
          {recipientId ? (
            <DollhouseMailbox
              isOwner={isOwner}
              peerStatus={peerStatus}
              pendingCards={pendingCards}
              recipientId={recipientId}
              currentUserId={currentUserId}
            />
          ) : null}
        </div>

        {porchItems && porchItems.length > 0 && (
          <div
            data-testid="dollhouse-porch-deck"
            className="pointer-events-auto flex items-center gap-1.5 px-3 py-1.5 rounded-2xl border border-amber-500/30 backdrop-blur-md relative shadow-lg"
            style={{
              background:
                'linear-gradient(180deg, rgba(84, 50, 32, 0.82) 0%, rgba(54, 30, 18, 0.96) 100%)',
              boxShadow: '0 4px 12px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.15)',
            }}
          >
            <AnimatePresence>
              {porchCheerParticles.map((p) => (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 1, scale: 0.5, x: 0, y: 0 }}
                  animate={{ opacity: 0, scale: 1.25, x: p.x, y: p.y }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.9, ease: 'easeOut' }}
                  className="absolute pointer-events-none text-xs font-bold text-amber-300 drop-shadow-md select-none z-30"
                  style={{ left: '50%', top: '20%' }}
                >
                  {p.char}
                </motion.div>
              ))}
            </AnimatePresence>

            <span className="text-[10px] font-bold text-amber-200 flex items-center gap-1 mr-0.5 select-none">
              <span>🏡</span>
              <span className="hidden sm:inline">Porch:</span>
            </span>

            <div className="flex items-center gap-1">
              {porchItems.slice(0, 4).map((gift) => (
                <motion.button
                  key={gift.id}
                  type="button"
                  whileHover={{ scale: 1.18, y: -2 }}
                  whileTap={{ scale: 0.92 }}
                  onClick={() => onPorchGiftClick(gift)}
                  className="w-7 h-7 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 flex items-center justify-center text-sm shadow-xs cursor-pointer transition-colors"
                  title={`Resting gift from ${gift.senderName}: "${gift.message}"`}
                >
                  {ITEM_EMOJIS[gift.itemType] || '☕'}
                </motion.button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Active Cutaway Room Nooks */}
      {activeSlots.map((slot) => (
        <ShellNook
          key={slot.id}
          slot={slot}
          post={slottedPostMap.get(slot.id)}
          isOwner={isOwner}
          isLocked={false}
          frameClassName={currentShell.nookFrameClass}
          onSelectEmptySlot={onSelectEmptySlot}
          onUnassignPost={onUnassignPost}
          onViewPost={(p) => onViewPost(p, slot)}
        />
      ))}

      {/* Locked Room Nooks */}
      {lockedSlots.map((slot, index) => (
        <ShellNook
          key={slot.id}
          slot={slot}
          isOwner={isOwner}
          isLocked
          frameClassName={currentShell.nookFrameClass}
          onUnlockSlot={index === 0 ? onUnlockSlot : undefined}
          canUnlockWithToken={index === 0 && expansionTokens > 0}
          isUnlocking={isUnlockingSlot && index === 0}
          onSelectEmptySlot={() => {}}
          onUnassignPost={() => {}}
          onViewPost={() => {}}
        />
      ))}
    </div>
  );
}
