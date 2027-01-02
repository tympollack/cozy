'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Coffee, Heart, Send, Sparkles, MessageSquareHeart } from 'lucide-react';
import { BottomSheet } from '@digitalcanopy/ui/web';
import { sendPeerSupport } from '@/app/actions/vibeActions';
import { useCozyStore } from '@/store/useCozyStore';
import { ParticleBurst } from '@/components/ParticleBurst';
import { VibeStatusBadge } from '@/components/VibeStatusBadge';
import { useModalBackButton } from '@/hooks/useModalBackButton';
import { getVibeStatusMeta } from '@/lib/vibeStatus';
import type { VibeStatus } from '@/store/useCozyStore';
import { playTeaPour, playWoodenClick, playPaperRustle, playCozyChime } from '@/lib/audio/soundscape';

interface PeerSupportDrawerProps {
  recipientId: string;
  recipientName: string;
  vibeStatus?: VibeStatus;
  isOpen: boolean;
  onClose: () => void;
}

const COMFORT_STICKERS = [
  { emoji: '🍵', name: 'Hot Hug Mug' },
  { emoji: '🧸', name: 'Warm Bear' },
  { emoji: '🌸', name: 'Cheer Bloom' },
  { emoji: '🕯️', name: 'Cozy Flame' },
  { emoji: '☕', name: 'Fresh Brew' },
  { emoji: '💛', name: 'Golden Spark' },
];

export function PeerSupportDrawer({
  recipientId,
  recipientName,
  vibeStatus = 'neutral',
  isOpen,
  onClose,
}: PeerSupportDrawerProps) {
  useModalBackButton({ isOpen, onClose });
  const [activeTab, setActiveTab] = useState<'brew' | 'sticker' | 'note'>('brew');
  const [noteText, setNoteText] = useState('');
  const [selectedSticker, setSelectedSticker] = useState('🍵');
  const [isSending, setIsSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showParticles, setShowParticles] = useState(false);

  const { addPoints } = useCozyStore();

  const currentVibe = vibeStatus || 'neutral';
  const vibeMeta = getVibeStatusMeta(currentVibe);

  async function handleSendBrew() {
    setIsSending(true);
    setFeedback(null);
    try {
      const res = await sendPeerSupport(recipientId, 'brew');
      if (res.success) {
        playTeaPour();
        addPoints(5);
        setShowParticles(true);
        setFeedback(`Sent Warm Brew to ${recipientName}! +5 pts awarded to both of you ☕💛`);
        setTimeout(() => {
          onClose();
          setFeedback(null);
          setShowParticles(false);
        }, 1800);
      } else {
        setFeedback(res.error || 'Could not send brew.');
      }
    } catch {
      setFeedback('Something went wrong.');
    } finally {
      setIsSending(false);
    }
  }

  async function handleSendSticker() {
    setIsSending(true);
    setFeedback(null);
    try {
      const res = await sendPeerSupport(recipientId, 'sticker', { stickerEmoji: selectedSticker });
      if (res.success) {
        playWoodenClick();
        playCozyChime();
        setShowParticles(true);
        setFeedback(`Comfort Sticker ${selectedSticker} sent to ${recipientName}! 🧸`);
        setTimeout(() => {
          onClose();
          setFeedback(null);
          setShowParticles(false);
        }, 1800);
      } else {
        setFeedback(res.error || 'Could not send sticker.');
      }
    } catch {
      setFeedback('Something went wrong.');
    } finally {
      setIsSending(false);
    }
  }

  async function handleSendNote() {
    if (!noteText.trim()) return;
    setIsSending(true);
    setFeedback(null);
    try {
      const res = await sendPeerSupport(recipientId, 'note', { noteText });
      if (res.success) {
        playPaperRustle();
        playCozyChime();
        setShowParticles(true);
        setFeedback(`Supportive Note delivered directly to ${recipientName}'s Mailbox! 💌`);
        setNoteText('');
        setTimeout(() => {
          onClose();
          setFeedback(null);
          setShowParticles(false);
        }, 1800);
      } else {
        setFeedback(res.error || 'Could not send note.');
      }
    } catch {
      setFeedback('Something went wrong.');
    } finally {
      setIsSending(false);
    }
  }

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={
        <span className="inline-flex items-center gap-2">
          <span>Support {recipientName}</span>
          <VibeStatusBadge status={currentVibe} />
        </span>
      }
      subtitle={vibeMeta.supportSubtitle}
      size="lg"
      snapPoints={['md', 'lg']}
      closeAriaLabel={`Close peer support for ${recipientName}`}
      testID="peer-support-drawer"
      className="border-amber-500/30 bg-stone-950/95 text-amber-50"
      backdropClassName="bg-black/40"
      headerClassName="border-amber-500/20 px-4 sm:px-6"
      bodyClassName="relative px-4 py-4 sm:px-5 text-amber-50 overscroll-contain scrollbar-thin"
    >
      {showParticles && <ParticleBurst />}

      {/* Navigation Tabs */}
      <div className="grid grid-cols-3 gap-2 p-1 rounded-2xl bg-stone-900/80 border border-amber-500/20">
        <button
          onClick={() => setActiveTab('brew')}
          className={`flex items-center justify-center gap-1.5 min-h-11 py-2.5 rounded-xl text-xs font-800 transition-all ${
            activeTab === 'brew'
              ? 'bg-amber-400 text-stone-950 shadow-sm border border-amber-300'
              : 'text-amber-100 hover:text-amber-200'
          }`}
        >
          <Coffee size={14} /> Warm Brew
        </button>
        <button
          onClick={() => setActiveTab('sticker')}
          className={`flex items-center justify-center gap-1.5 min-h-11 py-2.5 rounded-xl text-xs font-800 transition-all ${
            activeTab === 'sticker'
              ? 'bg-amber-400 text-stone-950 shadow-sm border border-amber-300'
              : 'text-amber-100 hover:text-amber-200'
          }`}
        >
          <Sparkles size={14} /> Comfort Sticker
        </button>
        <button
          onClick={() => setActiveTab('note')}
          className={`flex items-center justify-center gap-1.5 min-h-11 py-2.5 rounded-xl text-xs font-800 transition-all ${
            activeTab === 'note'
              ? 'bg-amber-400 text-stone-950 shadow-sm border border-amber-300'
              : 'text-amber-100 hover:text-amber-200'
          }`}
        >
          <MessageSquareHeart size={14} /> Private Note
        </button>
      </div>

      {/* Tab content */}
      <div className="my-3 min-h-[140px]">
        {activeTab === 'brew' && (
          <div className="space-y-3 text-center py-2">
            <div className="w-16 h-16 mx-auto rounded-3xl bg-amber-500/20 flex items-center justify-center text-4xl shadow-inner border border-amber-500/30">
              ☕
            </div>
            <div>
              <h4 className="text-sm font-800 text-amber-100">Send a Virtual Warm Brew</h4>
              <p className="text-xs font-500 text-stone-300 mt-1 max-w-xs mx-auto">
                Instantly sends micro-cheer. Awards <span className="font-800 text-amber-200">+5 pts to BOTH of you</span> and shifts their weather toward sunshine!
              </p>
            </div>
            <button
              onClick={handleSendBrew}
              disabled={isSending}
              className="w-full min-h-11 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 active:scale-95 text-stone-950 font-800 text-sm shadow-md transition-all flex items-center justify-center gap-2"
            >
              <Coffee size={16} /> Send Warm Brew (+5 Pts)
            </button>
          </div>
        )}

        {activeTab === 'sticker' && (
          <div className="space-y-3 py-1">
            <p className="text-xs font-600 text-stone-200 text-center">
              Select a high-tier Comfort Sticker to attach to {recipientName}&apos;s space:
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              {COMFORT_STICKERS.map((st) => (
                <button
                  key={st.emoji}
                  onClick={() => setSelectedSticker(st.emoji)}
                  className={`flex flex-col items-center gap-1 min-h-11 p-2.5 rounded-2xl border-2 transition-all ${
                    selectedSticker === st.emoji
                      ? 'bg-amber-500/20 border-amber-400 shadow-md scale-105'
                      : 'bg-stone-900/80 border-amber-500/20 hover:border-amber-400/50'
                  }`}
                >
                  <span className="text-2xl">{st.emoji}</span>
                  <span className="text-[10px] font-700 text-stone-100 truncate max-w-full">
                    {st.name}
                  </span>
                </button>
              ))}
            </div>
            <button
              onClick={handleSendSticker}
              disabled={isSending}
              className="w-full min-h-11 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 active:scale-95 text-stone-950 font-800 text-sm shadow-md transition-all flex items-center justify-center gap-2 mt-2"
            >
              <Sparkles size={16} /> Send Comfort Sticker
            </button>
          </div>
        )}

        {activeTab === 'note' && (
          <div className="space-y-3 py-1">
            <p className="text-xs font-600 text-stone-200">
              Write a private, positivity-only message going straight to {recipientName}&apos;s Mailbox:
            </p>
            <textarea
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="e.g. Thinking of you today! Take all the rest you need, you are doing great. 💛"
              className="w-full h-24 p-3 rounded-2xl bg-stone-900/90 border border-amber-500/30 text-xs font-500 text-amber-100 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50 resize-none"
            />
            <button
              onClick={handleSendNote}
              disabled={isSending || !noteText.trim()}
              className="w-full min-h-11 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 active:scale-95 disabled:opacity-50 text-stone-950 font-800 text-sm shadow-md transition-all flex items-center justify-center gap-2"
            >
              <Send size={16} /> Deliver Private Note
            </button>
          </div>
        )}
      </div>

      {/* Feedback banner */}
      <AnimatePresence>
        {feedback && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-2 p-2.5 rounded-xl bg-amber-500/20 border border-amber-400/30 text-amber-100 text-xs font-700 text-center"
          >
            {feedback}
          </motion.div>
        )}
      </AnimatePresence>
    </BottomSheet>
  );
}
