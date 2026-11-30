import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  BellRing,
  Check,
  Heart,
  Infinity as InfinityIcon,
  Send,
  Sparkles
} from 'lucide-react';
import { BackButton } from '../BackButton';
import { supabase } from '../../lib/supabase';
import {
  syncDistanceScheduleState,
  triggerDistanceAllDevicesNotification,
  usePWAInstallAndPush
} from '../../lib/pwaAndPush';

interface SceneDistanceProps {
  onNext: () => void;
  onBack?: () => void;
}

interface DistanceRow {
  id?: string | number;
  Flag?: boolean | null;
  [key: string]: unknown;
}

const STAR_POINTS = [
  { x: 28, y: 24, r: 1.3, delay: 0.1 },
  { x: 74, y: 18, r: 1.0, delay: 0.7 },
  { x: 132, y: 28, r: 1.4, delay: 1.2 },
  { x: 180, y: 16, r: 1.2, delay: 0.4 },
  { x: 234, y: 26, r: 1.5, delay: 1.5 },
  { x: 296, y: 20, r: 1.1, delay: 0.9 },
  { x: 334, y: 34, r: 1.3, delay: 1.8 },
  { x: 46, y: 148, r: 1.1, delay: 1.1 },
  { x: 118, y: 156, r: 1.3, delay: 0.5 },
  { x: 246, y: 152, r: 1.2, delay: 1.4 },
  { x: 318, y: 146, r: 1.0, delay: 0.3 }
];

export function SceneDistance({ onNext, onBack }: SceneDistanceProps) {
  // Flag: true = Together, false = Apart
  const [isTogether, setIsTogether] = useState<boolean>(false);
  const [isLoadingFlag, setIsLoadingFlag] = useState<boolean>(true);
  const [isSavingToggle, setIsSavingToggle] = useState<boolean>(false);
  const [isSendingPush, setIsSendingPush] = useState<boolean>(false);
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [floatingParticles, setFloatingParticles] = useState<
    { id: number; x: number; y: number; text: string }[]
  >([]);

  const distanceRowRef = useRef<DistanceRow | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const detectedSoul: 'Shajer' | 'Waqas' =
    typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)
      ? 'Shajer'
      : 'Waqas';

  const {
    notifPermission,
    isPushSubscribed,
    isSubscribing,
    statusMessage,
    enableNotifications
  } = usePWAInstallAndPush(detectedSoul);

  const hapticTap = (type: 'light' | 'heart' = 'light') => {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      if (type === 'heart') {
        navigator.vibrate([25, 45, 30, 60]);
      } else {
        navigator.vibrate([15, 30, 15]);
      }
    }
  };

  const spawnParticles = (originX: number, originY: number, symbols = ['💞', '✨', '❤️', '🌙']) => {
    const newItems = symbols.map((text, idx) => ({
      id: Date.now() + idx + Math.random(),
      x: originX + (Math.random() * 72 - 36),
      y: originY + (Math.random() * 24 - 12),
      text
    }));

    setFloatingParticles((prev) => [...prev, ...newItems]);
    setTimeout(() => {
      setFloatingParticles((prev) =>
        prev.filter((item) => !newItems.some((n) => n.id === item.id))
      );
    }, 1500);
  };

  const showTempFeedback = (message: string, durationMs = 4200) => {
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
    }
    setPushFeedback(message);
    feedbackTimerRef.current = setTimeout(() => {
      setPushFeedback(null);
    }, durationMs);
  };

  const loadDistanceFlag = useCallback(async (silent = false) => {
    try {
      const { data, error } = await supabase
        .from('Distance')
        .select('*')
        .limit(1);

      if (error) {
        console.warn('[Distance] Could not fetch Distance table:', error);
        if (!silent) setIsLoadingFlag(false);
        return;
      }

      if (data && data.length > 0) {
        const row = data[0] as DistanceRow;
        distanceRowRef.current = row;
        const flagVal = row.Flag === true;
        setIsTogether(flagVal);
      } else {
        distanceRowRef.current = null;
        setIsTogether(false);
      }
      setSyncError(null);
    } catch (err) {
      console.warn('[Distance] Fetch error:', err);
    } finally {
      if (!silent) setIsLoadingFlag(false);
    }
  }, []);

  useEffect(() => {
    loadDistanceFlag();

    // Real-time Supabase subscription so toggling on one phone immediately moves the hearts on the other
    const channel = supabase
      .channel('distance-flag-live-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'Distance' },
        (payload) => {
          const nextRow = (payload.new || null) as DistanceRow | null;
          if (nextRow && typeof nextRow.Flag === 'boolean') {
            distanceRowRef.current = nextRow;
            setIsTogether(nextRow.Flag);
          }
        }
      )
      .subscribe();

    // Gentle fallback refresh in case mobile browser suspends realtime socket
    const poll = setInterval(() => {
      loadDistanceFlag(true);
    }, 12000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(poll);
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, [loadDistanceFlag]);

  const persistDistanceFlagToSupabase = async (
    nextFlag: boolean,
    previousFlag: boolean
  ): Promise<boolean> => {
    try {
      const existing = distanceRowRef.current;

      if (existing && existing.id !== undefined && existing.id !== null) {
        const { data, error } = await supabase
          .from('Distance')
          .update({ Flag: nextFlag })
          .eq('id', existing.id)
          .select('*')
          .maybeSingle();

        if (!error) {
          if (data) distanceRowRef.current = data as DistanceRow;
          else distanceRowRef.current = { ...existing, Flag: nextFlag };
          return true;
        }
      }

      if (existing) {
        // Update by matching current boolean value if the table has no `id` column
        const { data, error } = await supabase
          .from('Distance')
          .update({ Flag: nextFlag })
          .eq('Flag', previousFlag)
          .select('*');

        if (!error) {
          if (data && data.length > 0) {
            distanceRowRef.current = data[0] as DistanceRow;
          } else {
            distanceRowRef.current = { ...existing, Flag: nextFlag };
          }
          return true;
        }
      }

      // If table has no row yet, insert the initial row
      const { data: inserted, error: insertError } = await supabase
        .from('Distance')
        .insert([{ Flag: nextFlag }])
        .select('*')
        .maybeSingle();

      if (!insertError) {
        distanceRowRef.current = (inserted as DistanceRow) || { Flag: nextFlag };
        return true;
      }

      console.warn('[Distance] Supabase update/insert error:', insertError);
      return false;
    } catch (err) {
      console.warn('[Distance] Persist exception:', err);
      return false;
    }
  };

  const handleSetState = async (
    nextTogether: boolean,
    e?: React.MouseEvent<HTMLButtonElement>
  ) => {
    if (isSavingToggle || nextTogether === isTogether) return;

    hapticTap('heart');
    const previousFlag = isTogether;
    setIsTogether(nextTogether);
    setIsSavingToggle(true);
    setSyncError(null);

    if (e) {
      const panel = e.currentTarget.closest('.glass-panel');
      if (panel) {
        const panelRect = panel.getBoundingClientRect();
        spawnParticles(
          e.clientX - panelRect.left,
          e.clientY - panelRect.top,
          nextTogether ? ['💞', '🤍', '✨', '❤️'] : ['🧵', '💞', '✨', '🌙']
        );
      }
    }

    const saved = await persistDistanceFlagToSupabase(nextTogether, previousFlag);
    if (!saved) {
      setSyncError('Could not sync right now — please check connection and try again.');
    }

    if (!nextTogether) {
      // Switched to Apart (Flag = false): push immediately to ALL devices + arm hourly random reminders
      try {
        await triggerDistanceAllDevicesNotification({ resetSchedule: true });
        showTempFeedback("Soul pulse sent to all devices — hourly reminders are active 💞");
      } catch {
        showTempFeedback("Marked Apart — souls remain connected 💞");
      }
    } else {
      // Switched to Together (Flag = true): pause hourly reminders
      await syncDistanceScheduleState(true);
      showTempFeedback("Together at last — hourly reminders paused 🤍✨");
    }

    setIsSavingToggle(false);
  };

  const handleManualPush = async (e: React.MouseEvent<HTMLButtonElement>) => {
    if (isSendingPush || isTogether) return;
    hapticTap('heart');
    setIsSendingPush(true);

    const panel = e.currentTarget.closest('.glass-panel');
    if (panel) {
      const panelRect = panel.getBoundingClientRect();
      spawnParticles(
        e.clientX - panelRect.left,
        e.clientY - panelRect.top,
        ['💞', '❤️', '✨', '💌', '🌙']
      );
    }

    try {
      await triggerDistanceAllDevicesNotification({ resetSchedule: false });
      showTempFeedback("Waqas Shajer aren't apart 💞 — sent & stacked on all devices ✨");
    } catch {
      showTempFeedback("Soul pulse sent across the thread 💞");
    } finally {
      setIsSendingPush(false);
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto px-2 sm:px-4">
      <div className="glass-panel w-full p-3.5 sm:p-5 md:p-8 text-center relative flex flex-col h-[90vh] sm:h-[86vh] max-h-[92vh] overflow-hidden">
        {onBack && <BackButton onBack={onBack} />}

        {/* Ambient Soft Glows */}
        <div className="absolute -top-24 -left-16 w-60 h-60 bg-rose-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-16 w-64 h-64 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />

        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="shrink-0 mb-2.5 sm:mb-3 pt-1 relative z-10"
        >
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-950/60 border border-rose-300/35 text-rose-100 text-[10px] sm:text-xs tracking-[0.2em] uppercase mb-1.5 backdrop-blur-md shadow-sm">
            <InfinityIcon className="w-3.5 h-3.5 text-rose-300" />
            <span>THE DISTANCE</span>
          </div>
          <h2 className="font-heading text-2xl sm:text-3xl md:text-4xl text-white drop-shadow-[0_2px_10px_rgba(244,63,94,0.45)] tracking-wide">
            {isTogether ? 'Two Hearts, Side by Side' : 'Tethered Across the Miles'}
          </h2>
          <p className="text-[11px] sm:text-xs text-rose-100/90 mt-1 italic font-serif drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
            {isTogether
              ? 'No space left between us — beating in the same breath'
              : 'Separated by distance, connected by an unbroken thread'}
          </p>
        </motion.div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-0.5 sm:px-2 pb-3 flex flex-col items-center gap-3 sm:gap-4 relative z-10">
          {/* Interactive Animated Two Hearts & Thread Stage */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.75 }}
            className="shrink-0 w-full relative rounded-2xl overflow-hidden border border-rose-300/35 bg-gradient-to-b from-[#160814]/90 via-[#1b0a1a]/90 to-[#110714]/95 shadow-[0_10px_35px_rgba(0,0,0,0.45)] p-3 sm:p-4"
          >
            {/* Subtle top status ribbon */}
            <div className="flex items-center justify-between text-[10px] sm:text-[11px] uppercase tracking-[0.16em] text-rose-200/90 mb-1 px-1">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isTogether
                      ? 'bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)]'
                      : 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.9)] animate-pulse'
                  }`}
                />
                {isLoadingFlag ? 'Syncing hearts...' : isTogether ? 'Together' : 'Apart · Connected'}
              </span>
              <span className="text-white/75 font-serif italic normal-case tracking-normal text-[11px]">
                {isTogether ? 'One rhythm 💞' : 'Invisible silk thread ✨'}
              </span>
            </div>

            {/* SVG Stage: 2 Hearts + Silk Connecting Thread */}
            <div className="w-full flex items-center justify-center">
              <svg
                viewBox="0 0 360 176"
                className="w-full max-w-[440px] h-auto select-none overflow-visible"
                role="img"
                aria-label={
                  isTogether
                    ? 'Two glowing hearts beating close together for Waqas and Shajer'
                    : 'Two glowing hearts separated by distance and connected by a luminous silk thread'
                }
              >
                <defs>
                  {/* Ambient Stage Aura */}
                  <radialGradient id="togetherAura" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#fb7185" stopOpacity="0.48" />
                    <stop offset="45%" stopColor="#f59e0b" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#fb7185" stopOpacity="0" />
                  </radialGradient>

                  {/* Waqas Heart Gradient */}
                  <linearGradient id="waqasHeartGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#fda4af" />
                    <stop offset="45%" stopColor="#f43f5e" />
                    <stop offset="100%" stopColor="#9f1239" />
                  </linearGradient>

                  {/* Shajer Heart Gradient */}
                  <linearGradient id="shajerHeartGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#fde68a" />
                    <stop offset="42%" stopColor="#fb7185" />
                    <stop offset="100%" stopColor="#be185d" />
                  </linearGradient>

                  {/* Silk Thread Gradient */}
                  <linearGradient id="silkThreadGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#fb7185" stopOpacity="0.95" />
                    <stop offset="35%" stopColor="#fbcfe8" stopOpacity="1" />
                    <stop offset="50%" stopColor="#fde68a" stopOpacity="1" />
                    <stop offset="65%" stopColor="#fbcfe8" stopOpacity="1" />
                    <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.95" />
                  </linearGradient>

                  {/* Soft Glow Filter */}
                  <filter id="softHeartGlow" x="-45%" y="-45%" width="190%" height="190%">
                    <feGaussianBlur stdDeviation="4.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>

                  <filter id="threadGlow" x="-30%" y="-80%" width="160%" height="260%">
                    <feGaussianBlur stdDeviation="3.2" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* Subtle Starfield */}
                {STAR_POINTS.map((star, idx) => (
                  <motion.circle
                    key={idx}
                    cx={star.x}
                    cy={star.y}
                    r={star.r}
                    fill="#fde68a"
                    initial={{ opacity: 0.25 }}
                    animate={{ opacity: [0.2, 0.85, 0.2] }}
                    transition={{
                      duration: 2.8 + (idx % 3) * 0.7,
                      repeat: Infinity,
                      delay: star.delay,
                      ease: 'easeInOut'
                    }}
                  />
                ))}

                {/* Unified Golden-Rose Aura when Together */}
                <motion.circle
                  cx="180"
                  cy="86"
                  r="74"
                  fill="url(#togetherAura)"
                  animate={{
                    opacity: isTogether ? [0.65, 1, 0.65] : 0.14,
                    scale: isTogether ? [0.95, 1.08, 0.95] : 0.7
                  }}
                  transition={{
                    duration: 2.2,
                    repeat: Infinity,
                    ease: 'easeInOut'
                  }}
                  style={{ transformOrigin: '180px 86px' }}
                />

                {/* Luminous Connecting Silk Thread (prominent when Apart, gently contracts when Together) */}
                <motion.g
                  animate={{
                    opacity: isTogether ? 0 : 1,
                    scaleX: isTogether ? 0.25 : 1
                  }}
                  transition={{ duration: 0.75, ease: 'easeInOut' }}
                  style={{ transformOrigin: '180px 92px' }}
                >
                  {/* Soft ambient glow thread */}
                  <path
                    id="distance-thread-path"
                    d="M 78 86 Q 180 124 282 86"
                    fill="none"
                    stroke="url(#silkThreadGrad)"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                    opacity="0.32"
                    filter="url(#threadGlow)"
                  />

                  {/* Primary silk filament */}
                  <motion.path
                    d="M 78 86 Q 180 124 282 86"
                    fill="none"
                    stroke="url(#silkThreadGrad)"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    animate={{ opacity: [0.75, 1, 0.75] }}
                    transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                  />

                  {/* Secondary delicate harmonic wave thread */}
                  <motion.path
                    d="M 78 86 Q 180 62 282 86"
                    fill="none"
                    stroke="#fbcfe8"
                    strokeWidth="0.9"
                    strokeDasharray="3 5"
                    strokeLinecap="round"
                    opacity="0.42"
                    animate={{ strokeDashoffset: [0, -32] }}
                    transition={{ duration: 3.6, repeat: Infinity, ease: 'linear' }}
                  />

                  {/* Traveling Soul Sparks along the lower silk curve (Waqas -> Shajer) */}
                  {!isTogether && (
                    <>
                      <circle r="3.4" fill="#fde68a" filter="url(#softHeartGlow)">
                        <animateMotion
                          dur="2.8s"
                          repeatCount="indefinite"
                          path="M 78 86 Q 180 124 282 86"
                        />
                      </circle>
                      <circle r="2.2" fill="#ffffff" opacity="0.95">
                        <animateMotion
                          dur="2.8s"
                          repeatCount="indefinite"
                          path="M 78 86 Q 180 124 282 86"
                        />
                      </circle>

                      {/* Traveling Soul Spark returning (Shajer -> Waqas) */}
                      <circle r="3.1" fill="#fda4af" filter="url(#softHeartGlow)">
                        <animateMotion
                          dur="3.1s"
                          begin="1.1s"
                          repeatCount="indefinite"
                          path="M 282 86 Q 180 124 78 86"
                        />
                      </circle>
                      <circle r="1.9" fill="#fff1f2" opacity="0.95">
                        <animateMotion
                          dur="3.1s"
                          begin="1.1s"
                          repeatCount="indefinite"
                          path="M 282 86 Q 180 124 78 86"
                        />
                      </circle>

                      {/* Midpoint subtle knot/star glow */}
                      <motion.circle
                        cx="180"
                        cy="105"
                        r="3.2"
                        fill="#fde68a"
                        opacity="0.85"
                        animate={{ scale: [0.8, 1.35, 0.8], opacity: [0.45, 0.95, 0.45] }}
                        transition={{ duration: 2.1, repeat: Infinity, ease: 'easeInOut' }}
                        style={{ transformOrigin: '180px 105px' }}
                      />
                    </>
                  )}
                </motion.g>

                {/* LEFT HEART — WAQAS */}
                <motion.g
                  animate={{
                    x: isTogether ? 156 : 78,
                    y: 86
                  }}
                  transition={{
                    type: 'spring',
                    stiffness: 68,
                    damping: 14,
                    mass: 0.95
                  }}
                >
                  {/* Expanding Heartbeat Pulse Ring */}
                  <motion.circle
                    cx="0"
                    cy="0"
                    r="24"
                    fill="none"
                    stroke="#fb7185"
                    strokeWidth="1.4"
                    animate={{
                      scale: [0.85, 1.85],
                      opacity: [0.65, 0]
                    }}
                    transition={{
                      duration: 1.85,
                      repeat: Infinity,
                      ease: 'easeOut'
                    }}
                  />

                  {/* Beating Heart Body */}
                  <motion.g
                    animate={{
                      scale: [1, 1.13, 1.02, 1.17, 1],
                      rotate: isTogether ? -9 : 0
                    }}
                    transition={{
                      scale: {
                        duration: 1.55,
                        repeat: Infinity,
                        times: [0, 0.16, 0.3, 0.46, 1],
                        ease: 'easeInOut'
                      },
                      rotate: { duration: 0.7 }
                    }}
                    filter="url(#softHeartGlow)"
                  >
                    <path
                      d="M 0 21 C -4 17 -26 4 -26 -10 C -26 -20 -18 -26 -9 -26 C -4 -26 -1 -23 0 -19 C 1 -23 4 -26 9 -26 C 18 -26 26 -20 26 -10 C 26 4 4 17 0 21 Z"
                      fill="url(#waqasHeartGrad)"
                      stroke="#fecdd3"
                      strokeWidth="1.2"
                    />
                    {/* Glossy Highlight */}
                    <path
                      d="M -16 -14 C -15 -19 -10 -21 -6 -20"
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      opacity="0.55"
                    />
                  </motion.g>
                </motion.g>

                {/* RIGHT HEART — SHAJER */}
                <motion.g
                  animate={{
                    x: isTogether ? 204 : 282,
                    y: 86
                  }}
                  transition={{
                    type: 'spring',
                    stiffness: 68,
                    damping: 14,
                    mass: 0.95
                  }}
                >
                  {/* Expanding Heartbeat Pulse Ring */}
                  <motion.circle
                    cx="0"
                    cy="0"
                    r="24"
                    fill="none"
                    stroke="#fde68a"
                    strokeWidth="1.4"
                    animate={{
                      scale: [0.85, 1.85],
                      opacity: [0.65, 0]
                    }}
                    transition={{
                      duration: 1.85,
                      delay: isTogether ? 0 : 0.25,
                      repeat: Infinity,
                      ease: 'easeOut'
                    }}
                  />

                  {/* Beating Heart Body */}
                  <motion.g
                    animate={{
                      scale: [1, 1.13, 1.02, 1.17, 1],
                      rotate: isTogether ? 9 : 0
                    }}
                    transition={{
                      scale: {
                        duration: 1.55,
                        delay: isTogether ? 0 : 0.22,
                        repeat: Infinity,
                        times: [0, 0.16, 0.3, 0.46, 1],
                        ease: 'easeInOut'
                      },
                      rotate: { duration: 0.7 }
                    }}
                    filter="url(#softHeartGlow)"
                  >
                    <path
                      d="M 0 21 C -4 17 -26 4 -26 -10 C -26 -20 -18 -26 -9 -26 C -4 -26 -1 -23 0 -19 C 1 -23 4 -26 9 -26 C 18 -26 26 -20 26 -10 C 26 4 4 17 0 21 Z"
                      fill="url(#shajerHeartGrad)"
                      stroke="#fef3c7"
                      strokeWidth="1.2"
                    />
                    {/* Glossy Highlight */}
                    <path
                      d="M -16 -14 C -15 -19 -10 -21 -6 -20"
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      opacity="0.55"
                    />
                  </motion.g>
                </motion.g>

                {/* Subtle Sparkles around united hearts when Together */}
                {isTogether && (
                  <motion.g
                    initial={{ opacity: 0, scale: 0.6 }}
                    animate={{ opacity: [0.5, 1, 0.5], scale: [0.92, 1.1, 0.92] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                    style={{ transformOrigin: '180px 86px' }}
                  >
                    <circle cx="180" cy="44" r="2.2" fill="#fde68a" />
                    <circle cx="180" cy="126" r="2.2" fill="#fda4af" />
                    <circle cx="122" cy="86" r="1.9" fill="#fbcfe8" />
                    <circle cx="238" cy="86" r="1.9" fill="#fde68a" />
                  </motion.g>
                )}

                {/* Crisp Name Labels beneath Hearts */}
                <motion.text
                  animate={{ x: isTogether ? 148 : 78 }}
                  transition={{ type: 'spring', stiffness: 68, damping: 14 }}
                  y="140"
                  textAnchor="middle"
                  fill="#ffe4e6"
                  fontSize="12"
                  fontWeight="600"
                  letterSpacing="0.08em"
                >
                  Waqas
                </motion.text>
                <motion.text
                  animate={{ x: isTogether ? 212 : 282 }}
                  transition={{ type: 'spring', stiffness: 68, damping: 14 }}
                  y="140"
                  textAnchor="middle"
                  fill="#fef3c7"
                  fontSize="12"
                  fontWeight="600"
                  letterSpacing="0.08em"
                >
                  Shajer
                </motion.text>

                {/* Center whisper label */}
                <text
                  x="180"
                  y="162"
                  textAnchor="middle"
                  fill="rgba(255, 228, 230, 0.78)"
                  fontSize="10.5"
                  fontStyle="italic"
                >
                  {isTogether
                    ? 'Beating together as one 💞'
                    : 'Every beat travels across the thread ✨'}
                </text>
              </svg>
            </div>
          </motion.div>

          {/* Supabase-Linked Toggle Card (Together / Apart) */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15, duration: 0.6 }}
            className="shrink-0 w-full rounded-2xl bg-gradient-to-br from-rose-950/60 via-black/70 to-purple-950/55 border border-rose-300/35 p-3.5 sm:p-4 backdrop-blur-md shadow-lg"
          >
            <div className="flex flex-col items-center gap-2.5">
              <p className="text-[11px] sm:text-xs uppercase tracking-[0.18em] text-rose-200/90 font-medium drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
                Where Are Our Hearts Right Now?
              </p>

              {/* Segmented Pill Toggle Switch */}
              <div
                role="group"
                aria-label="Together or Apart switch"
                className="relative grid grid-cols-2 w-full max-w-[310px] p-1 rounded-full bg-black/55 border border-white/20 shadow-inner"
              >
                <motion.div
                  layout
                  transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                  className={`absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-full pointer-events-none ${
                    isTogether
                      ? 'left-[calc(50%+2px)] bg-gradient-to-r from-amber-400/55 via-rose-500/65 to-pink-500/65 border border-amber-200/60 shadow-[0_0_20px_rgba(251,191,36,0.35)]'
                      : 'left-1 bg-gradient-to-r from-rose-500/70 via-pink-500/65 to-purple-500/65 border border-rose-200/60 shadow-[0_0_20px_rgba(244,63,94,0.45)]'
                  }`}
                />

                <button
                  type="button"
                  disabled={isSavingToggle}
                  onClick={(e) => handleSetState(false, e)}
                  className={`relative z-10 py-2.5 px-3 rounded-full text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer min-h-[42px] ${
                    !isTogether ? 'text-white' : 'text-white/65 hover:text-white/90'
                  }`}
                >
                  <span>Apart</span>
                  <span className="text-sm">🧵</span>
                </button>

                <button
                  type="button"
                  disabled={isSavingToggle}
                  onClick={(e) => handleSetState(true, e)}
                  className={`relative z-10 py-2.5 px-3 rounded-full text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer min-h-[42px] ${
                    isTogether ? 'text-white' : 'text-white/65 hover:text-white/90'
                  }`}
                >
                  <span>Together</span>
                  <span className="text-sm">💞</span>
                </button>
              </div>

              {/* Dedicated Manual Push Button — Shown when Apart */}
              <AnimatePresence mode="wait">
                {!isTogether ? (
                  <motion.div
                    key="apart-actions"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.35 }}
                    className="w-full flex flex-col items-center gap-2 pt-1.5 border-t border-white/10"
                  >
                    <motion.button
                      type="button"
                      disabled={isSendingPush}
                      onClick={handleManualPush}
                      whileHover={{ scale: 1.03, boxShadow: '0 0 26px rgba(244,63,94,0.55)' }}
                      whileTap={{ scale: 0.97 }}
                      className="w-full max-w-[310px] px-5 py-3 rounded-full bg-gradient-to-r from-rose-500/75 via-pink-500/70 to-rose-400/75 hover:from-rose-500/90 hover:to-rose-400/90 border border-rose-200/60 text-white font-semibold text-xs sm:text-sm shadow-[0_6px_24px_rgba(244,63,94,0.38)] flex items-center justify-center gap-2 cursor-pointer min-h-[44px] disabled:opacity-65"
                    >
                      <Send className={`w-4 h-4 ${isSendingPush ? 'animate-pulse' : ''}`} />
                      <span>
                        {isSendingPush ? 'Sending across the thread...' : 'Send Soul Reminder 💞'}
                      </span>
                    </motion.button>

                    <p className="text-[11px] sm:text-xs text-rose-100/85 leading-snug max-w-sm">
                      While apart, a gentle stacked reminder arrives once every hour at a random moment on both our phones.
                    </p>
                  </motion.div>
                ) : (
                  <motion.div
                    key="together-note"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.35 }}
                    className="w-full pt-1.5 border-t border-white/10"
                  >
                    <p className="text-[11px] sm:text-xs text-amber-100/90 leading-snug max-w-sm mx-auto">
                      You&apos;re in each other&apos;s presence — hourly distance reminders rest quietly until we&apos;re apart again. 🤍
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Temporary Confirmation / Sync Feedback */}
              <AnimatePresence>
                {(pushFeedback || syncError || statusMessage) && (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className={`text-[11px] sm:text-xs px-3 py-1.5 rounded-xl border ${
                      syncError
                        ? 'bg-red-950/60 border-red-400/40 text-red-200'
                        : 'bg-rose-500/20 border-rose-300/35 text-rose-100'
                    }`}
                  >
                    {syncError || pushFeedback || statusMessage}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Subtle One-Tap Alert Activation if Notifications aren't enabled yet on this phone */}
              {(!isPushSubscribed || notifPermission !== 'granted') && (
                <button
                  type="button"
                  disabled={isSubscribing}
                  onClick={() => {
                    hapticTap();
                    enableNotifications();
                  }}
                  className="mt-0.5 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-[11px] sm:text-xs text-rose-100 transition-colors cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5 text-amber-200" />
                  <span>
                    {isSubscribing
                      ? 'Enabling alerts...'
                      : 'Enable Distance Alerts on This Phone'}
                  </span>
                </button>
              )}

              {isPushSubscribed && notifPermission === 'granted' && (
                <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] text-emerald-200/85">
                  <Check className="w-3 h-3" />
                  <span>Alerts ready on this phone</span>
                </span>
              )}
            </div>
          </motion.div>

          {/* Romantic Poetic Story Card */}
          <motion.div
            key={isTogether ? 'poem-together' : 'poem-apart'}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="shrink-0 w-full bg-gradient-to-br from-purple-950/60 via-black/70 to-rose-950/60 border border-purple-300/35 rounded-2xl p-4 sm:p-5 backdrop-blur-md shadow-lg text-center"
          >
            <div className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-rose-500/30 border border-rose-300/45 text-rose-200 mb-2">
              {isTogether ? (
                <Heart className="w-4 h-4 fill-rose-300 text-rose-200" />
              ) : (
                <Sparkles className="w-4 h-4 text-amber-200" />
              )}
            </div>

            <h3 className="font-heading text-white text-lg sm:text-xl mb-2 tracking-wide drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
              {isTogether
                ? 'No Miles Left, Only One Heartbeat'
                : 'Miles Between Us, Never Between Our Souls'}
            </h3>

            {isTogether ? (
              <div className="space-y-2.5 text-xs sm:text-sm text-white/95 leading-relaxed max-w-lg mx-auto drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                <p>
                  Every patient prayer, every late-night call, and every quiet mile between us was only leading to this stillness — your warmth right beside mine.
                </p>
                <p className="italic font-serif text-amber-100/95">
                  &ldquo;When you are close, the thread no longer needs to stretch across cities — it rests softly around us, holding two hearts that finally found home.&rdquo;
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 text-xs sm:text-sm text-white/95 leading-relaxed max-w-lg mx-auto drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                <p>
                  Distance can measure the roads between where you stand and where I wait, but it has never once touched what lives between us. An invisible thread ties my heartbeat to yours — quiet, unbreakable, and glowing even through the busiest days.
                </p>
                <p className="italic font-serif text-rose-100/95">
                  &ldquo;Waqas &amp; Shajer are never truly apart — our souls are connected, beating for each other across every mile until our hands meet again.&rdquo;
                </p>
              </div>
            )}
          </motion.div>
        </div>

        {/* Floating Celebration Particles */}
        {floatingParticles.map((item) => (
          <motion.div
            key={item.id}
            initial={{ opacity: 1, scale: 0.5, y: 0 }}
            animate={{ opacity: 0, scale: 1.75, y: -72 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.25, ease: 'easeOut' }}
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
          transition={{ delay: 0.45, duration: 0.7 }}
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
