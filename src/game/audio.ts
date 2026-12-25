import type { GameSettings } from '../core/save';

export type BgmMode = 'none' | 'town' | 'dungeon' | 'boss' | 'frost' | 'skycity';

const BGM_PATTERNS: Record<Exclude<BgmMode, 'none'>, { tempoMs: number; notes: number[]; wave: OscillatorType; bass: number[] }> = {
  town: {
    tempoMs: 420,
    wave: 'triangle',
    notes: [261.6, 329.6, 392.0, 493.9, 440.0, 392.0, 329.6, 293.7],
    bass: [130.8, 130.8, 164.8, 164.8, 174.6, 174.6, 146.8, 196.0],
  },
  dungeon: {
    tempoMs: 260,
    wave: 'sawtooth',
    notes: [220.0, 261.6, 246.9, 196.0, 220.0, 293.7, 261.6, 246.9],
    bass: [110.0, 110.0, 98.0, 98.0, 87.3, 87.3, 82.4, 98.0],
  },
  boss: {
    tempoMs: 195,
    wave: 'sawtooth',
    notes: [293.7, 311.1, 349.2, 440.0, 392.0, 349.2, 311.1, 293.7],
    bass: [73.4, 73.4, 87.3, 73.4, 98.0, 87.3, 82.4, 73.4],
  },
  frost: {
    // Ethereal crystalline Nordic pentatonic arpeggio
    tempoMs: 310,
    wave: 'sine',
    notes: [523.25, 622.25, 783.99, 932.33, 783.99, 698.46, 622.25, 466.16],
    bass: [130.81, 130.81, 155.56, 155.56, 174.61, 174.61, 116.54, 130.81],
  },
  skycity: {
    // Soaring celestial cathedral major-7th progression
    tempoMs: 280,
    wave: 'triangle',
    notes: [392.0, 493.88, 587.33, 739.99, 783.99, 659.25, 587.33, 493.88],
    bass: [196.0, 196.0, 164.81, 164.81, 146.83, 146.83, 130.81, 146.83],
  },
};

class ArcadeSoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;
  public bgmEnabled = true;
  public sfxVolume = 0.75;
  public bgmVolume = 0.45;

  private bgmMode: BgmMode = 'none';
  private bgmStep = 0;
  private bgmTimer: number | null = null;

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.bgmMode !== 'none' && this.bgmEnabled && this.bgmTimer === null) {
      this.startBgmLoop();
    }
  }

  applySettings(s: GameSettings): void {
    this.muted = !s.sfxEnabled;
    this.bgmEnabled = s.bgmEnabled;
    this.sfxVolume = s.sfxVolume;
    this.bgmVolume = s.bgmVolume;
    if (!this.bgmEnabled || this.bgmVolume <= 0.01) {
      this.stopBgmLoop();
    } else if (this.bgmMode !== 'none') {
      this.startBgmLoop();
    }
  }

  setBgmMode(mode: BgmMode): void {
    if (this.bgmMode === mode) return;
    this.bgmMode = mode;
    this.bgmStep = 0;
    this.stopBgmLoop();
    if (mode !== 'none' && this.bgmEnabled && this.bgmVolume > 0.01) {
      this.startBgmLoop();
    }
  }

  private stopBgmLoop(): void {
    if (this.bgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private startBgmLoop(): void {
    this.stopBgmLoop();
    if (typeof window === 'undefined' || this.bgmMode === 'none') return;
    const pat = BGM_PATTERNS[this.bgmMode];
    this.bgmTimer = window.setInterval(() => {
      if (!this.bgmEnabled || this.bgmVolume <= 0.01 || !this.ctx || this.ctx.state !== 'running') {
        return;
      }
      const now = this.ctx.currentTime;
      const idx = this.bgmStep % pat.notes.length;
      const freq = pat.notes[idx];
      const bassFreq = pat.bass[idx];
      this.bgmStep++;

      const vol = this.bgmVolume * (this.bgmMode === 'town' ? 0.055 : 0.045);
      const dur = pat.tempoMs / 1000;

      // Melody voice with soft lowpass filter
      const osc = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = pat.wave;
      osc.frequency.setValueAtTime(freq, now);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(this.bgmMode === 'town' ? 1200 : 950, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vol, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.92);
      osc.connect(flt).connect(g).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur);

      // Subtle bass root on even steps
      if (idx % 2 === 0) {
        const bOsc = this.ctx.createOscillator();
        const bg = this.ctx.createGain();
        bOsc.type = 'sine';
        bOsc.frequency.setValueAtTime(bassFreq, now);
        bg.gain.setValueAtTime(vol * 1.15, now);
        bg.gain.exponentialRampToValueAtTime(0.001, now + dur * 1.7);
        bOsc.connect(bg).connect(this.ctx.destination);
        bOsc.start(now);
        bOsc.stop(now + dur * 1.75);
      }
    }, pat.tempoMs);
  }

  private getCtx(): AudioContext | null {
    if (this.muted || this.sfxVolume <= 0.01) return null;
    if (!this.ctx) this.unlock();
    return this.ctx;
  }

  playSlash(heavy = false): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = heavy ? 0.16 : 0.095;
    const bufSize = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(heavy ? 950 : 1800, now);
    filter.frequency.exponentialRampToValueAtTime(heavy ? 240 : 480, now + dur);
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime((heavy ? 0.2 : 0.12) * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
  }

  playHit(crit: boolean, heavy: boolean): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = crit ? 'sawtooth' : 'triangle';
    const startFreq = crit ? 240 : heavy ? 175 : 140;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + (crit ? 0.16 : 0.1));

    gain.gain.setValueAtTime((crit ? 0.24 : 0.16) * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (crit ? 0.17 : 0.11));

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (crit ? 0.18 : 0.12));

    if (crit) {
      const ring = ctx.createOscillator();
      const rg = ctx.createGain();
      ring.type = 'square';
      ring.frequency.setValueAtTime(880, now);
      ring.frequency.exponentialRampToValueAtTime(1320, now + 0.08);
      rg.gain.setValueAtTime(0.08 * this.sfxVolume, now);
      rg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      ring.connect(rg).connect(ctx.destination);
      ring.start(now);
      ring.stop(now + 0.13);
    }
  }

  playSkill(ultimate = false): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = ultimate ? [220, 330, 440, 660, 880] : [300, 520, 740];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = ultimate ? 'sawtooth' : 'triangle';
      const t = now + idx * 0.035;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.15, t + 0.14);
      g.gain.setValueAtTime((ultimate ? 0.1 : 0.08) * this.sfxVolume, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  playJump(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(200, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.09);
    g.gain.setValueAtTime(0.08 * this.sfxVolume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playPickup(epic = false): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const seq = epic ? [523, 659, 784, 1046, 1318] : [784, 1046];
    seq.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = epic ? 'triangle' : 'sine';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime((epic ? 0.13 : 0.08) * this.sfxVolume, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  playFootstep(stone = true): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.045;
    const bufSize = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufSize, 2.2);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const jitter = 0.88 + Math.random() * 0.24;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime((stone ? 820 : 480) * jitter, now);
    filter.Q.value = stone ? 2.4 : 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime((0.045 + Math.random() * 0.015) * this.sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
  }

  playBossKo(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.65);
    g.gain.setValueAtTime(0.28 * this.sfxVolume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.75);
  }

  /** Iconic DNF Abyss Party Epic/Mythic Shine Chime (深渊闪光出货音效!) */
  playEpicShine(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i >= 3 ? 'sine' : 'triangle';
      const t0 = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.16 * this.sfxVolume, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.45);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.48);
    });
  }

  /** Crisp Metallic DNF COUNTER! Hit Chime */
  playCounterHit(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const [f0, f1, delay] of [
      [1180, 1760, 0],
      [1480, 2240, 0.04],
    ] as const) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f0, now + delay);
      osc.frequency.exponentialRampToValueAtTime(f1, now + delay + 0.08);
      g.gain.setValueAtTime(0.14 * this.sfxVolume, now + delay);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.13);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + 0.14);
    }
  }

  /** Apostle Raid Safe-Zone Warning Bell */
  playRaidAlarm(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const t0 = now + i * 0.22;
      osc.frequency.setValueAtTime(310, t0);
      osc.frequency.exponentialRampToValueAtTime(160, t0 + 0.18);
      g.gain.setValueAtTime(0.18 * this.sfxVolume, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.21);
    }
  }

  /** Gunner: Punchy DNF Revolver Crack + Low Recoil Thump + Delayed Brass Shell Clink! */
  playGunshot(heavy = false): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = heavy ? 0.17 : 0.1;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 1.8);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(heavy ? 1450 : 2200, now);
    hp.Q.value = 0.9;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime((heavy ? 0.26 : 0.17) * this.sfxVolume, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(hp).connect(ng).connect(ctx.destination);
    noise.start(now);

    // Sub-bass chamber punch
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 185 : 230, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.09);
    og.gain.setValueAtTime((heavy ? 0.24 : 0.15) * this.sfxVolume, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(og).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);

    // Delayed brass shell clatter
    if (typeof window !== 'undefined') {
      window.setTimeout(() => this.playShellClink(), heavy ? 190 : 230);
    }
  }

  /** Metallic Brass Shell Casing Ping on dungeon stone */
  playShellClink(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const base = 3400 + Math.random() * 900;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.85, now + 0.045);
    g.gain.setValueAtTime(0.032 * this.sfxVolume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /** Sword Empress (Blade): Resonant Katana Unsheath Steel Ring + Wind Slice */
  playBladeDraw(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playSlash(true);
    for (const [f0, f1] of [
      [1680, 2640],
      [2520, 3960],
    ] as const) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, now + 0.18);
      g.gain.setValueAtTime(0.08 * this.sfxVolume, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    }
  }

  /** Astral Mage: Crystalline Arcane Shimmer Chord */
  playArcaneCast(heavy = false): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = heavy ? [440, 659.25, 880, 1318.5] : [587.33, 880, 1174.66];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.024;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.12, t + 0.16);
      g.gain.setValueAtTime((heavy ? 0.085 : 0.065) * this.sfxVolume, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  /** Shadow Assassin: Twin High-Speed Razor Dagger Tear */
  playShadowSlash(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const offset of [0, 0.055]) {
      const dur = 0.07;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3100, now + offset);
      bp.frequency.exponentialRampToValueAtTime(900, now + offset + dur);
      bp.Q.value = 2.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14 * this.sfxVolume, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
      src.connect(bp).connect(g).connect(ctx.destination);
      src.start(now + offset);
    }
  }

  /** Silver Paladin (Knight): Radiant Cathedral Bell Fifth Chime */
  playHolyChime(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const freq of [523.25, 783.99, 1046.5]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.09 * this.sfxVolume, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    }
  }

  /** Crisp Crystalline Super-Armor Guard Break Shatter */
  playArmorShatter(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [1480, 1980, 2640, 3120].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      const t = now + idx * 0.022;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.45, t + 0.14);
      g.gain.setValueAtTime(0.09 * this.sfxVolume, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  /** Deep Boss Entrance / Phase-2 Roar */
  playBossRoar(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.46);
    g.gain.setValueAtTime(0.22 * this.sfxVolume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  /** Optional low-latency Chinese Awakening Voice Callout via Web Speech API (safe no-op if unavailable/muted) */
  speakAwakeningCallout(phrase: string): void {
    if (this.muted || this.sfxVolume <= 0.05 || typeof window === 'undefined') return;
    try {
      const synth = window.speechSynthesis;
      if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
      synth.cancel();
      const utt = new SpeechSynthesisUtterance(phrase);
      utt.lang = 'zh-CN';
      utt.rate = 1.25;
      utt.pitch = 1.08;
      utt.volume = Math.min(0.85, this.sfxVolume * 0.9);
      synth.speak(utt);
    } catch {
      // Silently ignore in headless/restricted browsers
    }
  }
}

export const arcadeSound = new ArcadeSoundEngine();
