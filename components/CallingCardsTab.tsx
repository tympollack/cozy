'use client';

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mail, Clock, Check, XCircle } from 'lucide-react';
import type { PendingCard } from '@/app/actions/peerActions';

function formatCardTimeAgo(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export interface CallingCardsTabProps {
  cards: PendingCard[];
  isPending: boolean;
  onAccept: (peerId: string) => void;
  onDecline: (peerId: string) => void;
}

/**
 * Calling Cards tab extracted from DollhouseMailbox to keep module sizes well
 * below the lint-filesize guard ceiling.
 */
export function CallingCardsTab({
  cards,
  isPending,
  onAccept,
  onDecline,
}: CallingCardsTabProps) {
  return (
    <AnimatePresence mode="popLayout">
      {cards.length === 0 ? (
        <motion.div
          key="empty"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-center py-8 space-y-2"
        >
          <Mail size={28} className="mx-auto text-[--cozy-muted] opacity-40" />
          <p className="text-sm font-semibold text-[--cozy-muted]">All caught up!</p>
          <p className="text-xs text-[--cozy-muted] opacity-70">
            New Calling Cards will appear here.
          </p>
        </motion.div>
      ) : (
        cards.map((card) => (
          <motion.div
            key={card.peerId}
            layout
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 16, height: 0, marginBottom: 0, padding: 0 }}
            transition={{ duration: 0.22 }}
            className="flex items-center gap-3 p-3 rounded-2xl border border-[--cozy-amber]/20 bg-white/50"
          >
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 text-base font-bold"
              style={{
                background: 'linear-gradient(135deg, var(--cozy-amber), var(--cozy-rust))',
                color: 'white',
              }}
            >
              {card.requesterName.charAt(0).toUpperCase()}
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-[--cozy-bark] truncate">{card.requesterName}</p>
              <p className="text-[10px] text-[--cozy-muted] flex items-center gap-1 mt-0.5">
                <Clock size={10} />
                {formatCardTimeAgo(new Date(card.sentAt))}
              </p>
            </div>

            <div className="flex items-center gap-1.5 flex-shrink-0">
              <button
                type="button"
                id={`accept-card-${card.peerId}`}
                onClick={() => onAccept(card.peerId)}
                disabled={isPending}
                title="Accept Calling Card (+5 pts)"
                className="w-9 h-9 rounded-full flex items-center justify-center
                  bg-[--cozy-gold] text-stone-950
                  hover:scale-110 active:scale-95 transition-transform
                  disabled:opacity-50 shadow-sm cursor-pointer"
              >
                <Check size={16} strokeWidth={2.5} />
              </button>
              <button
                type="button"
                id={`decline-card-${card.peerId}`}
                onClick={() => onDecline(card.peerId)}
                disabled={isPending}
                title="Decline (refunds 5 pts to sender)"
                className="w-9 h-9 rounded-full flex items-center justify-center
                  bg-white text-stone-700 border border-[--cozy-amber]/30
                  hover:scale-110 active:scale-95 transition-transform
                  disabled:opacity-50 shadow-sm cursor-pointer"
              >
                <XCircle size={16} />
              </button>
            </div>
          </motion.div>
        ))
      )}
    </AnimatePresence>
  );
}
