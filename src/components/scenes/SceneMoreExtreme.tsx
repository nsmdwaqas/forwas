import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  Flame,
  Heart,
  Sparkles,
  PhoneCall,
  Moon,
  Clock,
  CheckCircle2,
  MessageCircleHeart
} from 'lucide-react';
import { BackButton } from '../BackButton';

interface SceneMoreExtremeProps {
  onNext: () => void;
  onBack?: () => void;
}

type OptionId = 'A' | 'B' | 'C';

interface OptionDetail {
  id: OptionId;
  label: string;
  title: string;
  tagline: string;
  userFeedbackTitle: string;
  userFeedbackBody: string;
  priorityTone: 'gentle' | 'warm' | 'match';
}

const CHOICE_OPTIONS: OptionDetail[] = [
  {
    id: 'A',
    label: 'Option A',
    title: 'No Extreme',
    tagline: 'Modest restraint — keeping every boundary quietly drawn',
    userFeedbackTitle: 'Their love is far too deep to stay this small',
    userFeedbackBody:
      'Playing it safe keeps walls standing where both hearts already want to surrender. A bond burning like theirs could never fit inside "No Extreme" — what lives between Waqas and Shajer asks for every guard to melt away.',
    priorityTone: 'gentle'
  },
  {
    id: 'B',
    label: 'Option B',
    title: 'Extreme',
    tagline: 'Stepping closer — yet still leaving half a step undone',
    userFeedbackTitle: 'Close... yet their hearts reach even further',
    userFeedbackBody:
      'Extreme touches the edge of what they feel, but true devotion does not stop halfway. When two souls crave to belong completely, even "Extreme" feels too modest for the depth of love waiting between them.',
    priorityTone: 'warm'
  },
  {
    id: 'C',
    label: 'Option C',
    title: 'More Extreme',
    tagline: 'No rules, no limits — giving every breath, touch & soul completely',
    userFeedbackTitle: 'You are right — they love each other to that extent',
    userFeedbackBody:
      'When two souls are truly made for each other, limits fade and rules disappear. They love each other beyond hesitation — completely, intensely, and without holding back a single beat.',
    priorityTone: 'match'
  }
];

export function SceneMoreExtreme({ onNext, onBack }: SceneMoreExtremeProps) {
  const [selectedOption, setSelectedOption] = useState<OptionId | null>(null);
  const [felt, setFelt] = useState(false);
  const [floatingParticles, setFloatingParticles] = useState<
    { id: number; x: number; y: number; text: string }[]
  >([]);

  const hapticTap = (type: 'light' | 'heart' = 'light') => {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      if (type === 'heart') {
        navigator.vibrate([25, 45, 30, 60]);
      } else {
        navigator.vibrate([15, 30, 15]);
      }
    }
  };

  const handleSelectOption = (optionId: OptionId, e: React.MouseEvent) => {
    hapticTap(optionId === 'C' ? 'heart' : 'light');
    setSelectedOption(optionId);

    if (optionId === 'C') {
      const rect = e.currentTarget.getBoundingClientRect();
      const parentRect = e.currentTarget.closest('.glass-panel')?.getBoundingClientRect();
      const x = parentRect ? rect.left - parentRect.left + rect.width / 2 : 160;
      const y = parentRect ? rect.top - parentRect.top + 12 : 260;
      const symbols = ['🔥', '❤️', '🙈', '💞', '✨'];
      const newItems = symbols.map((text, idx) => ({
        id: Date.now() + idx,
        x: x + (Math.random() * 72 - 36),
        y: y + (Math.random() * 20 - 10),
        text
      }));
      setFloatingParticles((prev) => [...prev, ...newItems]);
      setTimeout(() => {
        setFloatingParticles((prev) =>
          prev.filter((item) => !newItems.some((n) => n.id === item.id))
        );
      }, 1500);
    }
  };

  const triggerReaction = (e: React.MouseEvent) => {
    hapticTap('heart');
    const rect = e.currentTarget.getBoundingClientRect();
    const parentRect = e.currentTarget.closest('.glass-panel')?.getBoundingClientRect();
    const x = parentRect ? e.clientX - parentRect.left : rect.left;
    const y = parentRect ? e.clientY - parentRect.top : rect.top;

    const symbols = ['❤️', '🔥', '🙈', '💞', '✨'];
    const newItems = symbols.map((text, idx) => ({
      id: Date.now() + idx,
      x: x + (Math.random() * 64 - 32),
      y: y + (Math.random() * 26 - 13),
      text
    }));

    setFloatingParticles((prev) => [...prev, ...newItems]);
    setFelt((prev) => !prev);

    setTimeout(() => {
      setFloatingParticles((prev) =>
        prev.filter((item) => !newItems.some((n) => n.id === item.id))
      );
    }, 1500);
  };

  const activeChoice = CHOICE_OPTIONS.find((opt) => opt.id === selectedOption) || null;

  return (
    <div className="flex flex-col items-center justify-start md:justify-center w-full max-w-3xl mx-auto text-center px-2 sm:px-4 md:px-8 py-2 sm:py-3 md:py-4 h-full my-auto">
      <div className="glass-panel w-full p-3.5 sm:p-5 md:p-8 relative flex flex-col h-[90vh] sm:h-[86vh] max-h-[92vh] overflow-hidden">
        {onBack && <BackButton onBack={onBack} />}

        {/* Subtle Watermark */}
        <div className="absolute inset-0 flex items-center justify-center opacity-5 pointer-events-none">
          <Flame className="w-80 h-80 text-rose-400" />
        </div>

        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          className="flex flex-col items-center shrink-0 mb-2 sm:mb-3 relative z-10"
        >
          <div className="relative inline-flex items-center justify-center mb-1">
            <Flame className="w-7 h-7 sm:w-9 sm:h-9 text-rose-300 drop-shadow-[0_0_12px_rgba(244,63,94,0.85)]" />
            <motion.div
              className="absolute -top-1 -right-1"
              animate={{ scale: [1, 1.25, 1], rotate: [0, 15, -15, 0] }}
              transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }}
            >
              <Sparkles className="w-3.5 h-3.5 text-white drop-shadow-[0_0_6px_rgba(255,255,255,0.9)]" />
            </motion.div>
          </div>

          <h1 className="text-xl sm:text-2xl md:text-3xl font-heading text-white text-shadow-elegant shimmer-text tracking-[0.2em] uppercase">
            THE MORE EXTREME
          </h1>
          <p className="font-heading italic text-white/95 text-xs sm:text-sm mt-0.5 tracking-wide drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]">
            08 Dec 2026 • 1:00 AM • When Shyness Surrendered to Love
          </p>
        </motion.div>

        {/* Scrollable Content */}
        <div
          className="flex-1 min-h-0 overflow-y-auto px-1 sm:px-3 custom-scrollbar scroll-smooth flex flex-col gap-3.5 sm:gap-4 py-1 touch-pan-y overscroll-contain text-left relative z-10"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {/* Context Badges Bar */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.6 }}
            className="flex items-center justify-between border-b border-white/15 pb-2.5 flex-wrap gap-2 shrink-0"
          >
            <div className="inline-flex items-center gap-2 bg-rose-500/25 px-3 py-1.5 rounded-full border border-rose-400/50 shadow-sm">
              <PhoneCall className="w-4 h-4 text-rose-200 shrink-0" />
              <span className="text-xs sm:text-sm font-semibold text-white tracking-wide drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
                Late Night Call • 08 Dec 2026
              </span>
            </div>

            <div className="bg-black/55 px-3 py-1.5 rounded-full border border-white/20 text-xs text-white/95 font-mono drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] inline-flex items-center gap-1.5">
              <Moon className="w-3.5 h-3.5 text-purple-300" />
              <span>1:00 AM • Raw &amp; Unfiltered</span>
            </div>
          </motion.div>

          {/* Narrative Card: How the Question Began */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.7 }}
            className="shrink-0 w-full rounded-2xl bg-gradient-to-br from-rose-950/55 via-black/65 to-purple-950/50 border border-rose-400/35 p-4 sm:p-6 backdrop-blur-md shadow-xl flex flex-col gap-3.5"
          >
            <div className="flex items-center gap-2 border-b border-white/15 pb-2.5">
              <Clock className="w-4 h-4 text-rose-300 shrink-0" />
              <span className="text-xs sm:text-sm text-rose-200 font-bold tracking-wide drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
                No Limits Where Two Souls Truly Love
              </span>
            </div>

            <p className="text-xs sm:text-sm md:text-[15px] text-white/95 leading-relaxed font-sans drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
              On <span className="text-rose-200 font-semibold">08 December 2026 at 1:00 AM</span>, while the quiet night wrapped around us on a phone call, I teased my shyest, most modest girl with a playful reel of two cats wrapped together in love.
            </p>

            <div className="p-3 sm:p-3.5 rounded-xl bg-black/50 border border-white/15 text-xs sm:text-sm text-rose-100 font-serif italic leading-relaxed">
              She gasped softly: &ldquo;That&apos;s so extreme... only animals can do something like this. Humans never would.&rdquo;
            </div>

            <p className="text-xs sm:text-sm md:text-[15px] text-white/95 leading-relaxed font-sans drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
              I smiled into the darkness and told her gently: when two hearts truly love each other, there are no boundaries left to measure — whether humans or animals, real love refuses to live in cages. I want to be happy with her in every extent, holding nothing back.
            </p>

            <p className="text-xs sm:text-sm md:text-[15px] text-white/95 leading-relaxed font-sans drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
              Because her heart and her choice matter more to me than anything else, I asked her softly what <span className="text-amber-200 font-semibold">she</span> truly wanted between us — and placed three choices before her:
            </p>
          </motion.div>

          {/* Interactive Question: Pick One of the 3 Options */}
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.7 }}
            className="shrink-0 w-full rounded-2xl bg-gradient-to-br from-black/70 via-rose-950/45 to-black/70 border border-amber-300/35 p-4 sm:p-5 backdrop-blur-md shadow-xl flex flex-col gap-3"
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="text-xs sm:text-sm font-bold text-white tracking-wide">
                  What do you think she whispered at 1:00 AM?
                </span>
              </div>
              <span className="text-[11px] font-sans text-rose-200/85">
                Tap an option to see
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {CHOICE_OPTIONS.map((option) => {
                const isSelected = selectedOption === option.id;
                const isHerRealPick = activeChoice !== null && option.id === 'C';
                return (
                  <motion.button
                    key={option.id}
                    type="button"
                    onClick={(e) => handleSelectOption(option.id, e)}
                    whileHover={{ scale: 1.015 }}
                    whileTap={{ scale: 0.985 }}
                    className={`w-full text-left p-3.5 sm:p-4 rounded-xl border transition-all cursor-pointer min-h-[44px] flex items-center justify-between gap-3 ${
                      isSelected && option.id === 'C'
                        ? 'bg-gradient-to-r from-rose-500/40 via-pink-500/30 to-amber-500/25 border-rose-300 shadow-[0_0_24px_rgba(244,63,94,0.42)]'
                        : isSelected
                        ? 'bg-white/15 border-amber-300/70 shadow-[0_0_18px_rgba(251,191,36,0.22)]'
                        : isHerRealPick
                        ? 'bg-rose-500/20 border-rose-400/55'
                        : 'bg-black/45 border-white/20 hover:bg-white/10 hover:border-white/35'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/15 text-amber-200 font-semibold">
                          {option.label}
                        </span>
                        <span className="text-sm sm:text-base font-heading font-semibold text-white">
                          {option.title}
                        </span>
                        {isHerRealPick && (
                          <span className="text-[10px] sm:text-[11px] font-semibold text-rose-200 bg-rose-500/35 border border-rose-300/50 px-2 py-0.5 rounded-full">
                            Her Answer
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-white/80 font-sans mt-1 leading-snug">
                        {option.tagline}
                      </p>
                    </div>

                    <div className="shrink-0">
                      {isSelected ? (
                        <CheckCircle2
                          className={`w-5 h-5 ${
                            option.id === 'C' ? 'text-rose-200' : 'text-amber-200'
                          }`}
                        />
                      ) : (
                        <div className="w-5 h-5 rounded-full border border-white/35 bg-white/5" />
                      )}
                    </div>
                  </motion.button>
                );
              })}
            </div>

            {/* Priority-Aware Dynamic Response + Reveal of Her Actual Answer */}
            <AnimatePresence mode="wait">
              {activeChoice && (
                <motion.div
                  key={activeChoice.id}
                  initial={{ opacity: 0, y: 10, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.35 }}
                  className="mt-1 flex flex-col gap-3"
                >
                  {/* Feedback on the user's chosen option */}
                  <div
                    className={`p-3.5 sm:p-4 rounded-xl border ${
                      activeChoice.priorityTone === 'match'
                        ? 'bg-gradient-to-br from-rose-500/30 to-amber-500/20 border-rose-300/60'
                        : activeChoice.priorityTone === 'warm'
                        ? 'bg-amber-500/15 border-amber-300/45'
                        : 'bg-purple-500/15 border-purple-300/40'
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-bold text-amber-200 mb-1">
                      {activeChoice.userFeedbackTitle}
                    </p>
                    <p className="text-xs sm:text-sm text-white/95 leading-relaxed font-sans">
                      {activeChoice.userFeedbackBody}
                    </p>
                  </div>

                  {/* Revealed Truth & Timestamp Card */}
                  <div className="p-4 sm:p-5 rounded-xl bg-gradient-to-br from-rose-950/80 via-black/75 to-purple-950/75 border border-rose-300/50 shadow-[0_0_28px_rgba(244,63,94,0.28)]">
                    <div className="flex items-center justify-between flex-wrap gap-2 border-b border-white/15 pb-2.5 mb-3">
                      <span className="text-xs sm:text-sm font-semibold text-rose-200 flex items-center gap-1.5">
                        <Heart className="w-4 h-4 text-rose-400 fill-rose-400" />
                        <span>What Shajer Actually Chose</span>
                      </span>
                      <span className="text-[11px] font-mono text-amber-200 bg-black/55 px-2.5 py-1 rounded-full border border-amber-300/35">
                        08 Dec 2026 • 1:00 AM
                      </span>
                    </div>

                    <p className="text-sm sm:text-base font-serif italic text-white leading-relaxed text-center mb-3">
                      Blushing deeply, in the softest, shyest whisper on the line, she said:
                      <span className="block text-rose-200 font-semibold text-base sm:text-lg mt-1.5 not-italic">
                        &ldquo;I love you... so I pick More Extreme. I will pick Option C.&rdquo;
                      </span>
                    </p>

                    <p className="text-xs sm:text-sm text-white/90 leading-relaxed font-sans">
                      For a modest girl who hesitates before even speaking what fills her heart, imagining how much courage it took to whisper those words is unforgettable. Yet she chose to say them anyway — just for me. In that raw, intoxicating midnight silence, every rule between us dissolved: only two souls burning to touch, feel, taste, and completely devour each other in love with zero limits left.
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>

          {/* Poetic Closing & Interactive Heartbeat Card */}
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.45, duration: 0.7 }}
            className="shrink-0 w-full bg-gradient-to-br from-purple-950/55 via-black/60 to-rose-950/55 border border-purple-300/35 rounded-2xl p-4 sm:p-5 backdrop-blur-md shadow-lg text-center"
          >
            <div className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-rose-500/30 border border-rose-300/40 text-rose-200 mb-2">
              <MessageCircleHeart className="w-4 h-4" />
            </div>
            <h3 className="font-heading text-white text-base sm:text-lg mb-1 tracking-wide drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
              No Rules Between Two Souls
            </h3>
            <p className="text-xs sm:text-sm text-purple-100/95 leading-relaxed max-w-lg mx-auto italic font-serif drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
              &ldquo;Her shy voice chose Option C, and in those trembling syllables I saw the whole depth of her heart — a love so fierce, unguarded, and completely mine that no boundary in this world could ever stand between us.&rdquo;
            </p>

            {/* Interactive Affection Button */}
            <div className="mt-3.5 pt-3 border-t border-white/15 flex items-center justify-center">
              <button
                type="button"
                onClick={triggerReaction}
                className={`px-4 py-2 rounded-full text-xs sm:text-sm transition-all flex items-center gap-2 cursor-pointer min-h-[44px] ${
                  felt
                    ? 'bg-rose-500/45 text-white border border-rose-300/70 shadow-[0_0_18px_rgba(244,63,94,0.45)] font-semibold'
                    : 'bg-white/15 hover:bg-white/25 text-white border border-white/25 font-medium'
                }`}
              >
                <Heart
                  className="w-3.5 h-3.5 text-rose-200"
                  fill={felt ? 'currentColor' : 'none'}
                />
                <span>
                  {felt
                    ? 'Option C sealed in our hearts ❤️🔥'
                    : 'Tap if you remember her 1:00 AM whisper 🙈'}
                </span>
              </button>
            </div>
          </motion.div>
        </div>

        {/* Floating Particles Effect */}
        {floatingParticles.map((item) => (
          <motion.div
            key={item.id}
            initial={{ opacity: 1, scale: 0.5, y: 0 }}
            animate={{ opacity: 0, scale: 1.8, y: -70 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.2, ease: 'easeOut' }}
            className="absolute pointer-events-none z-50 text-2xl select-none"
            style={{ left: item.x, top: item.y }}
          >
            {item.text}
          </motion.div>
        ))}

        {/* Bottom Navigation: Continue to Promise */}
        <motion.div
          className="shrink-0 mt-2 sm:mt-3 pt-1.5 border-t border-white/10 relative z-10"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5, duration: 0.8 }}
        >
          <motion.button
            onClick={() => {
              hapticTap();
              onNext();
            }}
            className="px-6 py-2.5 sm:px-8 sm:py-3.5 glass-button text-white rounded-full font-medium text-sm sm:text-base md:text-lg transition-all inline-flex items-center gap-2 min-h-[44px] cursor-pointer drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]"
            whileHover={{ scale: 1.05, boxShadow: '0 0 25px rgba(255,255,255,0.4)' }}
            whileTap={{ scale: 0.98, boxShadow: '0 0 40px rgba(255,255,255,0.8)' }}
          >
            Continue to Promise <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5" />
          </motion.button>
        </motion.div>
      </div>
    </div>
  );
}
