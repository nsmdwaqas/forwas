/**
 * Procedural Web Audio synthesizer for soft kitten purrs, gentle meows,
 * tender kiss pops, and cozy chimes — zero external audio file dependencies.
 */

class KittenAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /** Soft warm rhythmic kitten purr */
  public playPurr(durationSec = 1.25): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const masterGain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(52, now);
      osc.frequency.linearRampToValueAtTime(48, now + durationSec);

      // Gentle 26 Hz purr flutter modulation
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(25, now);
      lfoGain.gain.setValueAtTime(0.032, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(190, now);
      filter.Q.setValueAtTime(1.4, now);

      masterGain.gain.setValueAtTime(0.001, now);
      masterGain.gain.linearRampToValueAtTime(0.055, now + 0.18);
      masterGain.gain.setValueAtTime(0.052, now + Math.max(0.25, durationSec - 0.3));
      masterGain.gain.exponentialRampToValueAtTime(0.0008, now + durationSec);

      lfo.connect(lfoGain);
      lfoGain.connect(masterGain.gain);

      osc.connect(filter);
      filter.connect(masterGain);
      masterGain.connect(ctx.destination);

      osc.start(now);
      lfo.start(now);
      osc.stop(now + durationSec + 0.05);
      lfo.stop(now + durationSec + 0.05);
    } catch {
      // ignore Web Audio errors on locked contexts
    }
  }

  /** Sweet melodic kitten meow (higher/softer for Shajer, warmer for Waqas) */
  public playMeow(voice: 'waqas' | 'shajer' = 'shajer'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const isFemale = voice === 'shajer';
      const startFreq = isFemale ? 640 : 510;
      const peakFreq = isFemale ? 920 : 720;
      const endFreq = isFemale ? 560 : 440;
      const duration = isFemale ? 0.42 : 0.48;

      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      const overtoneGain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(peakFreq, now + duration * 0.38);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);

      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(startFreq * 2, now);
      overtone.frequency.exponentialRampToValueAtTime(peakFreq * 1.95, now + duration * 0.38);
      overtone.frequency.exponentialRampToValueAtTime(endFreq * 1.85, now + duration);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(isFemale ? 1350 : 1050, now);
      filter.Q.setValueAtTime(1.6, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.085, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.055, now + duration * 0.65);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

      overtoneGain.gain.setValueAtTime(0.22, now);

      osc.connect(filter);
      overtone.connect(overtoneGain);
      overtoneGain.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      overtone.start(now);
      osc.stop(now + duration + 0.04);
      overtone.stop(now + duration + 0.04);
    } catch {
      // ignore audio error
    }
  }

  /** Tender soft kiss pop + warm romantic chime */
  public playKiss(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;

      // 1. Soft upward "mwah" pop
      const popOsc = ctx.createOscillator();
      const popGain = ctx.createGain();
      popOsc.type = 'sine';
      popOsc.frequency.setValueAtTime(290, now);
      popOsc.frequency.exponentialRampToValueAtTime(860, now + 0.075);
      popOsc.frequency.exponentialRampToValueAtTime(420, now + 0.14);

      popGain.gain.setValueAtTime(0.001, now);
      popGain.gain.linearRampToValueAtTime(0.11, now + 0.025);
      popGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.15);

      popOsc.connect(popGain);
      popGain.connect(ctx.destination);
      popOsc.start(now);
      popOsc.stop(now + 0.17);

      // 2. Delicate two-note warm bell sparkle
      const notes = [659.25, 880]; // E5 -> A5
      notes.forEach((freq, idx) => {
        const start = now + 0.12 + idx * 0.11;
        const chime = ctx.createOscillator();
        const chimeGain = ctx.createGain();
        chime.type = 'sine';
        chime.frequency.setValueAtTime(freq, start);

        chimeGain.gain.setValueAtTime(0.001, start);
        chimeGain.gain.linearRampToValueAtTime(0.042, start + 0.03);
        chimeGain.gain.exponentialRampToValueAtTime(0.0006, start + 0.65);

        chime.connect(chimeGain);
        chimeGain.connect(ctx.destination);
        chime.start(start);
        chime.stop(start + 0.7);
      });

      // 3. Follow with a soft affectionate purr
      setTimeout(() => {
        if (!this.muted) this.playPurr(0.95);
      }, 240);
    } catch {
      // ignore audio error
    }
  }

  /** Cozy hug warmth chord + gentle purr */
  public playHug(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const chord = [392.0, 493.88, 587.33]; // G4 - B4 - D5 warm major triad
      chord.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.06;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.032, start + 0.12);
        gain.gain.exponentialRampToValueAtTime(0.0006, start + 0.95);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 1.0);
      });

      this.playPurr(1.4);
    } catch {
      // ignore
    }
  }

  /** Soft descending lullaby hush for Sleep toggle */
  public playSleepToggle(sleeping: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const notes = sleeping ? [587.33, 493.88, 392.0] : [392.0, 523.25, 659.25];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.12;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.036, start + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0006, start + 0.55);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.6);
      });
    } catch {
      // ignore
    }
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const kittenAudio = new KittenAudioEngine();
