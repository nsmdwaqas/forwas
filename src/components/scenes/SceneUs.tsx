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
  computeCurrentIST,
  mountKittenSanctuary,
  ISTTimeInfo,
  KittenActionMode,
  KittenTapEvent,
  KittenWorldController
} from '../../lib/kittenWorld3D';

interface SceneUsProps {
  onNext: () => void;
  onBack?: () => void;
}

interface WhisperBubble {
  id: number;
  speaker: string;
  text: string;
}

const WAQAS_HEAD_WHISPERS = [
  'Purring softly whenever your hand finds me...',
  'Every pat feels like you are right beside me.',
  'My favorite place in the world is right next to Shajer.',
  'Always watching over my sweetest girl.'
];

const WAQAS_BODY_WHISPERS = [
  'Hehe, tickles! Come closer, Shajer.',
  'My heart does that little jump every time you smile.',
  'Meow~ Save a warm hug for me too.'
];

const SHAJER_HEAD_WHISPERS = [
  'Shy purrs... you always know how to make me blush.',
  'Safe, warm, and happiest right here with you.',
  'Soft head pats are my favorite kind of peace.',
  'Every quiet hour feels sweeter with Waqas near.'
];

const SHAJER_BODY_WHISPERS = [
  'Meow~ Stop making me blush like that!',
  'A tiny happy hop just for you.',
  'Hold me close and never let go.'
];

const SLEEPY_WHISPERS = [
  'Shhh... dreaming of our forever together.',
  'Warm, curled up, and resting side by side...',
  'Soft sleepy purrs in the quiet room.'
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

function pickRandom(list: string[]): string {
  return list[Math.floor(Math.random() * list.length)];
}

export function SceneUs({ onNext, onBack }: SceneUsProps) {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<KittenWorldController | null>(null);
  const actionResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const whisperTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [activeMode, setActiveMode] = useState<KittenActionMode>('idle');
  const [istInfo, setIstInfo] = useState<ISTTimeInfo>(() => computeCurrentIST());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [whisper, setWhisper] = useState<WhisperBubble | null>(null);
  const [hasInteracted, setHasInteracted] = useState<boolean>(false);
  const [webglError, setWebglError] = useState<boolean>(false);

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
    if (whisperTimerRef.current) {
      clearTimeout(whisperTimerRef.current);
    }
    setWhisper({ id: Date.now() + Math.random(), speaker, text });
    whisperTimerRef.current = setTimeout(() => {
      setWhisper(null);
    }, durationMs);
  }, []);

  const handleKittenTap = useCallback(
    (event: KittenTapEvent) => {
      setHasInteracted(true);
      hapticTap(event.zone === 'head' ? 'heart' : 'light');

      const speaker = event.kitten === 'waqas' ? 'Waqas' : 'Shajer';

      if (event.isSleeping) {
        kittenAudio.playPurr(0.85);
        showWhisper(speaker, pickRandom(SLEEPY_WHISPERS), 2800);
        return;
      }

      if (event.zone === 'head') {
        kittenAudio.playPurr(1.15);
        showWhisper(
          speaker,
          pickRandom(event.kitten === 'waqas' ? WAQAS_HEAD_WHISPERS : SHAJER_HEAD_WHISPERS)
        );
      } else {
        kittenAudio.playMeow(event.kitten);
        showWhisper(
          speaker,
          pickRandom(event.kitten === 'waqas' ? WAQAS_BODY_WHISPERS : SHAJER_BODY_WHISPERS)
        );
      }
    },
    [hapticTap, showWhisper]
  );

  // Store callback in ref so WebGL scene mounts exactly once and never tears down on UI updates
  const onTapRef = useRef(handleKittenTap);
  onTapRef.current = handleKittenTap;

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const controller = mountKittenSanctuary(mountEl, {
      onTapKitten: (ev) => onTapRef.current(ev),
      onISTUpdate: (info) => setIstInfo(info),
      onWebGLError: () => setWebglError(true)
    });

    controllerRef.current = controller;

    return () => {
      if (actionResetTimerRef.current) clearTimeout(actionResetTimerRef.current);
      if (whisperTimerRef.current) clearTimeout(whisperTimerRef.current);
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  const triggerAction = (mode: 'kiss' | 'hug') => {
    setHasInteracted(true);
    hapticTap('heart');

    if (actionResetTimerRef.current) {
      clearTimeout(actionResetTimerRef.current);
    }

    setActiveMode(mode);
    controllerRef.current?.setActionMode(mode);

    if (mode === 'kiss') {
      kittenAudio.playKiss();
      showWhisper('Waqas & Shajer', pickRandom(KISS_WHISPERS), 3700);
    } else {
      kittenAudio.playHug();
      showWhisper('Waqas & Shajer', pickRandom(HUG_WHISPERS), 4100);
    }

    const duration = mode === 'kiss' ? 3800 : 4200;
    actionResetTimerRef.current = setTimeout(() => {
      setActiveMode('idle');
      controllerRef.current?.setActionMode('idle');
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
    const nextMode: KittenActionMode = nextSleeping ? 'sleep' : 'idle';
    setActiveMode(nextMode);
    controllerRef.current?.setActionMode(nextMode);
    kittenAudio.playSleepToggle(nextSleeping);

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

  const isSleeping = activeMode === 'sleep';

  return (
    <div className="w-full max-w-2xl mx-auto px-2 sm:px-4">
      <div className="glass-panel w-full p-3 sm:p-4 md:p-6 text-center relative flex flex-col h-[90vh] sm:h-[86vh] max-h-[92vh] overflow-hidden">
        {onBack && <BackButton onBack={onBack} />}

        {/* Compact Header with Clean Unboxed IST Metadata */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="shrink-0 pt-0.5 mb-2 sm:mb-2.5 relative z-10"
        >
          <h2 className="font-heading text-2xl sm:text-3xl text-white tracking-wide drop-shadow-[0_2px_10px_rgba(244,63,94,0.4)]">
            the US
          </h2>
          <div className="mt-0.5 flex items-center justify-center gap-2 text-[11px] sm:text-xs text-rose-100/85 font-medium tracking-wide">
            <span className="tabular-nums">{istInfo.formattedTime} IST</span>
            <span aria-hidden="true">·</span>
            <span>{istInfo.phaseLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="italic font-serif text-amber-100/90">Our Little Home</span>
          </div>
        </motion.div>

        {/* Unobstructed Central 3D Interactive Bedroom Viewport */}
        <div className="flex-1 min-h-0 relative rounded-2xl overflow-hidden border border-rose-300/30 bg-[#180c1a] shadow-[0_12px_36px_rgba(0,0,0,0.45)]">
          {/* Isolated WebGL Mount Container */}
          {!webglError ? (
            <div
              ref={canvasMountRef}
              className="w-full h-full cursor-grab active:cursor-grabbing select-none"
              aria-label="Interactive 3D cozy bedroom with Waqas and Shajer kittens"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-[#251126] to-[#140915]">
              <Heart className="w-10 h-10 text-rose-300 mb-3" />
              <p className="font-heading text-xl text-white mb-1">Waqas &amp; Shajer</p>
              <p className="text-xs sm:text-sm text-rose-100/85 max-w-xs">
                Your browser paused 3D WebGL graphics. Please refresh or enable hardware acceleration to visit our 3D room.
              </p>
            </div>
          )}

          {/* Transient Romantic Whisper Bubble (Solid dark rose-obsidian surface — zero backdrop-blur over WebGL) */}
          <AnimatePresence>
            {whisper && (
              <motion.div
                key={whisper.id}
                initial={{ opacity: 0, y: -10, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.96 }}
                transition={{ duration: 0.25 }}
                className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 w-[90%] max-w-sm px-4 py-2.5 rounded-2xl bg-[#1f0c1c]/92 border border-rose-300/40 shadow-[0_8px_24px_rgba(0,0,0,0.45)] text-center"
              >
                <p className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-amber-200 mb-0.5">
                  {whisper.speaker}
                </p>
                <p className="text-xs sm:text-sm text-white/95 font-serif italic leading-snug">
                  &ldquo;{whisper.text}&rdquo;
                </p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Subtle Bottom Interaction Hint inside Viewport (Solid semi-opaque scrim, fades after first touch) */}
          <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 px-3 py-1 rounded-full bg-[#160916]/82 border border-white/15 text-[10px] sm:text-[11px] text-rose-100/90 whitespace-nowrap">
            <span>
              {!hasInteracted
                ? 'Tap a kitten to pet · Drag to look around'
                : isSleeping
                ? 'Resting side by side in their cozy bed'
                : 'Waqas (left) · Shajer (right)'}
            </span>
          </div>
        </div>

        {/* Minimal Unified Action Dock: Kiss · Hug · Sleep · Sound */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.5 }}
          className="shrink-0 mt-2.5 sm:mt-3 flex items-center justify-center gap-2 sm:gap-2.5 flex-wrap relative z-10"
        >
          <button
            type="button"
            onClick={() => triggerAction('kiss')}
            className={`px-4 sm:px-5 py-2.5 rounded-full text-xs sm:text-sm font-medium transition-all inline-flex items-center gap-1.5 min-h-[44px] whitespace-nowrap cursor-pointer border ${
              activeMode === 'kiss'
                ? 'bg-rose-500/85 border-rose-200/80 text-white shadow-[0_0_20px_rgba(244,63,94,0.55)]'
                : 'bg-[#2a1226]/85 hover:bg-[#3c1936] border-rose-300/35 text-white'
            }`}
          >
            <Heart className="w-4 h-4 text-rose-200" fill={activeMode === 'kiss' ? 'currentColor' : 'none'} />
            <span>Kiss</span>
          </button>

          <button
            type="button"
            onClick={() => triggerAction('hug')}
            className={`px-4 sm:px-5 py-2.5 rounded-full text-xs sm:text-sm font-medium transition-all inline-flex items-center gap-1.5 min-h-[44px] whitespace-nowrap cursor-pointer border ${
              activeMode === 'hug'
                ? 'bg-pink-500/80 border-pink-200/80 text-white shadow-[0_0_20px_rgba(236,72,153,0.5)]'
                : 'bg-[#2a1226]/85 hover:bg-[#3c1936] border-rose-300/35 text-white'
            }`}
          >
            <HeartHandshake className="w-4 h-4 text-pink-200" />
            <span>Hug</span>
          </button>

          <button
            type="button"
            onClick={toggleSleep}
            className={`px-4 sm:px-5 py-2.5 rounded-full text-xs sm:text-sm font-medium transition-all inline-flex items-center gap-1.5 min-h-[44px] whitespace-nowrap cursor-pointer border ${
              isSleeping
                ? 'bg-indigo-500/75 border-amber-200/75 text-white shadow-[0_0_20px_rgba(129,140,248,0.45)]'
                : 'bg-[#2a1226]/85 hover:bg-[#3c1936] border-rose-300/35 text-white'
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
          </button>

          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundEnabled ? 'Mute kitten sounds' : 'Enable kitten sounds'}
            title={soundEnabled ? 'Sound On' : 'Sound Off'}
            className="w-11 h-11 rounded-full inline-flex items-center justify-center transition-all cursor-pointer border bg-[#2a1226]/85 hover:bg-[#3c1936] border-rose-300/35 text-rose-100 shrink-0"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-white/55" />}
          </button>
        </motion.div>

        {/* Consistent Bottom Navigation: Continue to Promise */}
        <motion.div
          className="shrink-0 mt-2.5 pt-2 border-t border-white/10 relative z-10"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.6 }}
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
