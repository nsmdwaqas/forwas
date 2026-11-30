import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  Heart,
  HeartHandshake,
  Moon,
  Sun,
  Volume2,
  VolumeX
} from 'lucide-react';
import { BackButton } from '../BackButton';
import { kittenAudio } from '../../lib/kittenAudio';
import {
  mountKittenSpatial3D,
  type ISTSkyPhase,
  type KittenInteractionEvent,
  type KittenSceneMode,
  type KittenSpatial3DController
} from '../../lib/kittenSpatial3D';

import kittensDayImg from '../../assets/images/us_kittens_day_1796067770282.jpg';
import kittensNightImg from '../../assets/images/us_kittens_night_1796067774759.jpg';
import kittensKissImg from '../../assets/images/us_kittens_kiss_1796067776751.jpg';
import kittensHugImg from '../../assets/images/us_kittens_hug_1796067778372.jpg';
import kittensSleepImg from '../../assets/images/us_kittens_sleep_1796067780245.jpg';

interface SceneUsProps {
  onNext: () => void;
  onBack?: () => void;
}

interface ISTTimeInfo {
  formattedTime: string;
  phase: ISTSkyPhase;
  phaseLabel: string;
}

interface WhisperBubble {
  id: number;
  speaker: string;
  text: string;
}

const WAQAS_HEAD_WHISPERS = [
  'Purring softly whenever your hand finds me...',
  'Every gentle pat feels like you are right beside me.',
  'My favorite place in the world is right next to Shajer.',
  'Always watching over my sweetest girl.'
];

const WAQAS_BODY_WHISPERS = [
  'Hehe, tickles! Come closer, Shajer.',
  'My heart does that little jump every time you smile.',
  'Meow~ Save a warm hug for me too.'
];

const WAQAS_RUB_WHISPERS = [
  'Mmm... keep petting me like that, I never want to move.',
  'Closing my eyes just to feel your warmth...',
  'Softest purrs only for my Shajer.'
];

const SHAJER_HEAD_WHISPERS = [
  'Shy purrs... you always know how to make me blush.',
  'Safe, warm, and happiest right here with you.',
  'Soft head pats are my favorite kind of peace.',
  'Every quiet hour feels sweeter with Waqas near.'
];

const SHAJER_BODY_WHISPERS = [
  'Meow~ Stop making me blush like that!',
  'A tiny happy bounce just for you.',
  'Hold me close and never let go.'
];

const SHAJER_RUB_WHISPERS = [
  'Hehe... my cheeks are turning pink already.',
  'Purring right into your hand, Waqas...',
  'This feels like home.'
];

const SLEEPY_WHISPERS = [
  'Shhh... dreaming of our forever together.',
  'Warm, curled up, and resting cheek to cheek...',
  'Soft sleepy purrs in the moonlit room.'
];

const KISS_WHISPERS = [
  'A gentle kiss that makes the whole room glow.',
  'Two shy hearts leaning in, closer than ever.',
  'Soft as a whisper, sweet as forever.'
];

const HUG_WHISPERS = [
  'Wrapped close together — right where we belong.',
  'No miles, no hurry, just warmth in each other’s paws.',
  'Holding onto you like home.'
];

function computeCurrentIST(): ISTTimeInfo {
  const now = new Date();
  let hour = 12;
  let minute = 0;
  let formattedTime = '12:00 PM';

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: false
    }).formatToParts(now);

    const hPart = parts.find((p) => p.type === 'hour')?.value;
    const mPart = parts.find((p) => p.type === 'minute')?.value;
    hour = hPart ? parseInt(hPart, 10) % 24 : now.getHours();
    minute = mPart ? parseInt(mPart, 10) : now.getMinutes();

    formattedTime = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    }).format(now);
  } catch {
    const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
    const istDate = new Date(utcMs + 5.5 * 3600000);
    hour = istDate.getHours();
    minute = istDate.getMinutes();
    const h12 = hour % 12 === 0 ? 12 : hour % 12;
    const ampm = hour >= 12 ? 'PM' : 'AM';
    formattedTime = `${h12}:${String(minute).padStart(2, '0')} ${ampm}`;
  }

  const decimalHour = hour + minute / 60;
  let phase: ISTSkyPhase = 'day';
  let phaseLabel = 'Sunlit Day';

  if (decimalHour >= 5.5 && decimalHour < 8.5) {
    phase = 'morning';
    phaseLabel = 'Morning Sun';
  } else if (decimalHour >= 8.5 && decimalHour < 16.75) {
    phase = 'day';
    phaseLabel = 'Sunlit Day';
  } else if (decimalHour >= 16.75 && decimalHour < 19.0) {
    phase = 'sunset';
    phaseLabel = 'Golden Sunset';
  } else {
    phase = 'night';
    phaseLabel = 'Starry Night';
  }

  return { formattedTime, phase, phaseLabel };
}

function pickRandom(list: string[]): string {
  return list[Math.floor(Math.random() * list.length)];
}

export function SceneUs({ onNext, onBack }: SceneUsProps) {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<KittenSpatial3DController | null>(null);
  const actionResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const whisperTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [activeMode, setActiveMode] = useState<KittenSceneMode>('idle');
  const [istInfo, setIstInfo] = useState<ISTTimeInfo>(() => computeCurrentIST());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [whisper, setWhisper] = useState<WhisperBubble | null>(null);
  const [hasInteracted, setHasInteracted] = useState<boolean>(false);
  const [webglReady, setWebglReady] = useState<boolean>(false);
  const [webglFallback, setWebglFallback] = useState<boolean>(false);

  const hapticTap = useCallback((type: 'light' | 'heart' = 'light') => {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      if (type === 'heart') {
        navigator.vibrate([22, 42, 28, 55]);
      } else {
        navigator.vibrate([14, 28, 14]);
      }
    }
  }, []);

  const showWhisper = useCallback((speaker: string, text: string, durationMs = 3400) => {
    if (whisperTimerRef.current) clearTimeout(whisperTimerRef.current);
    setWhisper({ id: Date.now() + Math.random(), speaker, text });
    whisperTimerRef.current = setTimeout(() => {
      setWhisper(null);
    }, durationMs);
  }, []);

  const handle3DInteract = useCallback(
    (event: KittenInteractionEvent) => {
      setHasInteracted(true);
      const isWaqas = event.kitten === 'waqas';
      const speaker = isWaqas ? 'Waqas' : 'Shajer';

      if (event.mode === 'sleep') {
        hapticTap('light');
        kittenAudio.playPurr(0.9);
        showWhisper(speaker, pickRandom(SLEEPY_WHISPERS), 2900);
        return;
      }

      if (event.mode === 'kiss') {
        hapticTap('heart');
        kittenAudio.playPurr(1.0);
        showWhisper('Waqas & Shajer', pickRandom(KISS_WHISPERS), 3100);
        return;
      }

      if (event.mode === 'hug') {
        hapticTap('heart');
        kittenAudio.playPurr(1.05);
        showWhisper('Waqas & Shajer', pickRandom(HUG_WHISPERS), 3100);
        return;
      }

      if (event.type === 'rub') {
        hapticTap('light');
        kittenAudio.playPurr(1.35);
        showWhisper(
          speaker,
          pickRandom(isWaqas ? WAQAS_RUB_WHISPERS : SHAJER_RUB_WHISPERS),
          3200
        );
        return;
      }

      if (event.zone === 'head') {
        hapticTap('heart');
        kittenAudio.playPurr(1.15);
        showWhisper(speaker, pickRandom(isWaqas ? WAQAS_HEAD_WHISPERS : SHAJER_HEAD_WHISPERS));
      } else {
        hapticTap('light');
        kittenAudio.playMeow(event.kitten);
        showWhisper(speaker, pickRandom(isWaqas ? WAQAS_BODY_WHISPERS : SHAJER_BODY_WHISPERS));
      }
    },
    [hapticTap, showWhisper]
  );

  // Mount Three.js WebGL 3D Spatial Sanctuary Engine once
  const handleInteractRef = useRef(handle3DInteract);
  handleInteractRef.current = handle3DInteract;

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const initialIst = computeCurrentIST();
    const ctrl = mountKittenSpatial3D({
      container: mountEl,
      textures: {
        day: kittensDayImg,
        night: kittensNightImg,
        kiss: kittensKissImg,
        hug: kittensHugImg,
        sleep: kittensSleepImg
      },
      initialMode: 'idle',
      initialSkyPhase: initialIst.phase,
      onInteract: (evt) => handleInteractRef.current(evt),
      onReady: () => setWebglReady(true)
    });

    if (!ctrl) {
      setWebglFallback(true);
    } else {
      controllerRef.current = ctrl;
    }

    const istTimer = window.setInterval(() => {
      setIstInfo(computeCurrentIST());
    }, 30000);

    return () => {
      window.clearInterval(istTimer);
      if (actionResetTimerRef.current) clearTimeout(actionResetTimerRef.current);
      if (whisperTimerRef.current) clearTimeout(whisperTimerRef.current);
      if (controllerRef.current) {
        controllerRef.current.dispose();
        controllerRef.current = null;
      }
    };
  }, []);

  // Sync real-time IST sky lighting phase to WebGL shader
  useEffect(() => {
    controllerRef.current?.setSkyPhase(istInfo.phase);
  }, [istInfo.phase]);

  // Sync active mode (idle / kiss / hug / sleep) to WebGL shader
  useEffect(() => {
    controllerRef.current?.setMode(activeMode);
  }, [activeMode]);

  const triggerAction = (mode: 'kiss' | 'hug') => {
    setHasInteracted(true);
    hapticTap('heart');

    if (actionResetTimerRef.current) {
      clearTimeout(actionResetTimerRef.current);
    }

    setActiveMode(mode);
    controllerRef.current?.triggerCelebration(mode);

    if (mode === 'kiss') {
      kittenAudio.playKiss();
      showWhisper('Waqas & Shajer', pickRandom(KISS_WHISPERS), 4100);
    } else {
      kittenAudio.playHug();
      showWhisper('Waqas & Shajer', pickRandom(HUG_WHISPERS), 4400);
    }

    const duration = mode === 'kiss' ? 4300 : 4700;
    actionResetTimerRef.current = setTimeout(() => {
      setActiveMode('idle');
    }, duration);
  };

  const toggleSleep = () => {
    setHasInteracted(true);
    hapticTap('light');

    if (actionResetTimerRef.current) {
      clearTimeout(actionResetTimerRef.current);
      actionResetTimerRef.current = null;
    }

    const nextSleeping = activeMode !== 'sleep';
    setActiveMode(nextSleeping ? 'sleep' : 'idle');
    kittenAudio.playSleepToggle(nextSleeping);
    controllerRef.current?.triggerCelebration(nextSleeping ? 'sleep' : 'wake');

    if (nextSleeping) {
      showWhisper('Waqas & Shajer', 'Curled up close together for a peaceful nap...', 3400);
    } else {
      showWhisper('Waqas & Shajer', 'Awake and happy to see you again.', 2800);
    }
  };

  const toggleSound = () => {
    hapticTap('light');
    setSoundEnabled((prev) => {
      const next = !prev;
      kittenAudio.setMuted(!next);
      return next;
    });
  };

  const isNightIST = istInfo.phase === 'night';
  const isSleeping = activeMode === 'sleep';

  const fallbackImgSrc =
    activeMode === 'kiss'
      ? kittensKissImg
      : activeMode === 'hug'
      ? kittensHugImg
      : activeMode === 'sleep'
      ? kittensSleepImg
      : isNightIST
      ? kittensNightImg
      : kittensDayImg;

  return (
    <div className="w-full max-w-xl mx-auto px-2 sm:px-4">
      <div className="glass-panel w-full p-2.5 sm:p-4 md:p-5 text-center relative flex flex-col h-[92vh] sm:h-[88vh] max-h-[94vh] overflow-hidden">
        {onBack && <BackButton onBack={onBack} />}

        {/* Crisp Header with Unboxed Real-Time IST Sky Metadata */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="shrink-0 pt-0.5 mb-2 relative z-10"
        >
          <h2 className="font-heading text-2xl sm:text-3xl text-white tracking-wide drop-shadow-[0_2px_10px_rgba(244,63,94,0.4)]">
            the US
          </h2>
          <div className="mt-0.5 flex items-center justify-center gap-2 text-[11px] sm:text-xs text-white/90 font-medium tracking-wide">
            <span className="tabular-nums">{istInfo.formattedTime} IST</span>
            <span aria-hidden="true" className="text-rose-200/70">·</span>
            <span className="text-rose-100">{istInfo.phaseLabel}</span>
            <span aria-hidden="true" className="text-rose-200/70">·</span>
            <span className="italic font-serif text-amber-200">Waqas &amp; Shajer</span>
          </div>
        </motion.div>

        {/* True Three.js WebGL 3D Spatial Depth-Sculpted & Live-Animated Sanctuary */}
        <div className="flex-1 min-h-0 w-full flex items-center justify-center">
          <div
            className="relative w-full h-full max-w-[460px] rounded-[24px] overflow-hidden border border-white/30 bg-[#190c1a] shadow-[0_18px_48px_rgba(0,0,0,0.52)] select-none cursor-grab active:cursor-grabbing"
            aria-label="Interactive 3D romantic bedroom with animated kittens Waqas and Shajer"
          >
            {/* Dedicated Isolated WebGL Mount Target */}
            {!webglFallback && (
              <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />
            )}

            {/* Instant First-Paint Poster / Graceful Fallback when WebGL Unavailable */}
            {(!webglReady || webglFallback) && (
              <img
                src={fallbackImgSrc}
                alt="Waqas and Shajer kittens in their romantic Parisian bedroom"
                draggable={false}
                referrerPolicy="no-referrer"
                onClick={
                  webglFallback
                    ? () =>
                        handle3DInteract({
                          type: 'tap',
                          kitten: Math.random() > 0.5 ? 'waqas' : 'shajer',
                          zone: 'head',
                          mode: activeMode
                        })
                    : undefined
                }
                className={`absolute inset-0 w-full h-full object-cover object-center ${
                  webglFallback ? 'cursor-pointer' : 'pointer-events-none'
                }`}
              />
            )}

            {/* Subtle Bottom Gradient Scrim for Caption Legibility */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/65 via-black/20 to-transparent"
            />

            {/* Transient Romantic Whisper Bubble (Crisp Solid Surface Over WebGL, Zero Blur) */}
            <AnimatePresence>
              {whisper && (
                <motion.div
                  key={whisper.id}
                  initial={{ opacity: 0, y: -10, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.96 }}
                  transition={{ duration: 0.24 }}
                  className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 w-[88%] max-w-xs px-4 py-2.5 rounded-2xl bg-[#190c1a]/94 border border-white/25 shadow-[0_10px_28px_rgba(0,0,0,0.52)] text-center"
                >
                  <p className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-amber-200 mb-0.5">
                    {whisper.speaker}
                  </p>
                  <p className="text-xs sm:text-sm text-white font-serif italic leading-snug">
                    &ldquo;{whisper.text}&rdquo;
                  </p>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Clean Bottom Interactive Cue */}
            <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 px-3.5 py-1 rounded-full bg-[#190c1a]/88 border border-white/20 text-[10px] sm:text-[11px] text-white/95 font-medium whitespace-nowrap">
              {!hasInteracted
                ? 'Tap or rub Waqas & Shajer · Drag room for 3D view'
                : activeMode === 'kiss'
                ? 'A tender kiss just for us'
                : activeMode === 'hug'
                ? 'Warmest hug together'
                : isSleeping
                ? 'Fast asleep cheek to cheek'
                : 'Waqas (left) · Shajer (right)'}
            </div>
          </div>
        </div>

        {/* Crisp Tactile Action Bar: Kiss · Hug · Sleep · Sound */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.45 }}
          className="shrink-0 mt-2.5 flex items-center justify-center gap-2 sm:gap-3 flex-wrap relative z-10"
        >
          <motion.button
            type="button"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => triggerAction('kiss')}
            className={`px-4 sm:px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-all inline-flex items-center gap-1.5 min-h-[44px] whitespace-nowrap cursor-pointer border shadow-md ${
              activeMode === 'kiss'
                ? 'bg-gradient-to-b from-rose-400 to-rose-600 border-rose-200 text-white shadow-[0_6px_20px_rgba(244,63,94,0.52)]'
                : 'bg-gradient-to-b from-[#3d1c37] to-[#261023] hover:from-[#4c2345] hover:to-[#31152d] border-white/25 text-white'
            }`}
          >
            <Heart
              className="w-4 h-4 text-rose-200"
              fill={activeMode === 'kiss' ? 'currentColor' : 'none'}
            />
            <span>Kiss</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => triggerAction('hug')}
            className={`px-4 sm:px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-all inline-flex items-center gap-1.5 min-h-[44px] whitespace-nowrap cursor-pointer border shadow-md ${
              activeMode === 'hug'
                ? 'bg-gradient-to-b from-pink-400 to-pink-600 border-pink-200 text-white shadow-[0_6px_20px_rgba(236,72,153,0.5)]'
                : 'bg-gradient-to-b from-[#3d1c37] to-[#261023] hover:from-[#4c2345] hover:to-[#31152d] border-white/25 text-white'
            }`}
          >
            <HeartHandshake className="w-4 h-4 text-pink-200" />
            <span>Hug</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.95 }}
            onClick={toggleSleep}
            className={`px-4 sm:px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-all inline-flex items-center gap-1.5 min-h-[44px] whitespace-nowrap cursor-pointer border shadow-md ${
              isSleeping
                ? 'bg-gradient-to-b from-indigo-400 to-indigo-600 border-amber-200 text-white shadow-[0_6px_20px_rgba(99,102,241,0.48)]'
                : 'bg-gradient-to-b from-[#3d1c37] to-[#261023] hover:from-[#4c2345] hover:to-[#31152d] border-white/25 text-white'
            }`}
          >
            {isSleeping ? (
              <>
                <Sun className="w-4 h-4 text-amber-200" />
                <span>Wake Up</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-amber-200" />
                <span>Sleep</span>
              </>
            )}
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.94 }}
            onClick={toggleSound}
            aria-label={soundEnabled ? 'Mute kitten sounds' : 'Enable kitten sounds'}
            title={soundEnabled ? 'Sound On' : 'Sound Off'}
            className="w-11 h-11 rounded-full inline-flex items-center justify-center transition-all cursor-pointer border border-white/25 bg-gradient-to-b from-[#3d1c37] to-[#261023] hover:from-[#4c2345] hover:to-[#31152d] text-white shadow-md shrink-0"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-amber-200" />
            ) : (
              <VolumeX className="w-4 h-4 text-white/50" />
            )}
          </motion.button>
        </motion.div>

        {/* Consistent Bottom Navigation: Continue to Promise */}
        <motion.div
          className="shrink-0 mt-2.5 pt-2 border-t border-white/10 relative z-10"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25, duration: 0.5 }}
        >
          <motion.button
            onClick={() => {
              hapticTap();
              onNext();
            }}
            className="px-6 py-2.5 sm:px-8 sm:py-3 glass-button text-white rounded-full font-medium text-sm sm:text-base transition-all inline-flex items-center gap-2 min-h-[44px] cursor-pointer drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]"
            whileHover={{ scale: 1.04, boxShadow: '0 0 25px rgba(255,255,255,0.4)' }}
            whileTap={{ scale: 0.98, boxShadow: '0 0 40px rgba(255,255,255,0.8)' }}
          >
            Continue to Promise <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5" />
          </motion.button>
        </motion.div>
      </div>
    </div>
  );
}
