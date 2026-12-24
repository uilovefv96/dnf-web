import type { FeedbackTier } from './types';

export interface AccessibilityOptions {
  shakeStrength: number; // 0..1
  reduceFlash: boolean;
  muted: boolean;
}

/**
 * Single owner of hit-stop, slow-motion KO and trauma-based camera shake.
 * Uses unscaled real time so overlapping hits never restore early and
 * shake always decays smoothly back to (0, 0) even during a freeze.
 */
export class GameFeelController {
  private hitstopRemaining = 0;
  private slowMoRemaining = 0;
  private slowMoScale = 1;
  private trauma = 0;
  private shakeClock = 0;
  private flashAlpha = 0;
  private flashCountWindow: number[] = [];
  private nowSec = 0;
  private lastShakeSec = -10;

  public offsetX = 0;
  public offsetY = 0;
  public zoomBoost = 0;
  public options: AccessibilityOptions = {
    shakeStrength: 0.85,
    reduceFlash: false,
    muted: false,
  };

  reset(): void {
    this.hitstopRemaining = 0;
    this.slowMoRemaining = 0;
    this.slowMoScale = 1;
    this.trauma = 0;
    this.shakeClock = 0;
    this.flashAlpha = 0;
    this.flashCountWindow = [];
    this.offsetX = 0;
    this.offsetY = 0;
    this.zoomBoost = 0;
  }

  /** Trigger a tiered feedback bundle (small / medium / large). */
  trigger(tier: FeedbackTier): void {
    const throttled = this.nowSec - this.lastShakeSec < 0.24;
    if (tier === 'small') {
      if (!throttled) {
        this.addTrauma(0.07);
        this.lastShakeSec = this.nowSec;
      }
      return;
    }
    if (tier === 'medium') {
      if (!throttled) {
        this.addTrauma(0.18);
        this.lastShakeSec = this.nowSec;
      }
      this.addHitStop(0.036);
      return;
    }
    // large
    this.addTrauma(throttled ? 0.2 : 0.42);
    this.lastShakeSec = this.nowSec;
    this.addHitStop(0.085);
    this.zoomBoost = Math.max(this.zoomBoost, 0.025);
    this.triggerFlash(0.18);
  }

  triggerBossKo(): void {
    this.addTrauma(1.0);
    this.addHitStop(0.13);
    this.slowMoRemaining = 1.15;
    this.slowMoScale = 0.24;
    this.zoomBoost = 0.1;
    this.triggerFlash(0.38);
  }

  /** Crisp Bayonetta/DNF-style bullet-time slow-mo on Perfect Dodge! */
  triggerPerfectDodge(): void {
    this.addTrauma(0.26);
    this.slowMoRemaining = Math.max(this.slowMoRemaining, 0.36);
    this.slowMoScale = Math.min(this.slowMoScale, 0.28);
    this.zoomBoost = Math.max(this.zoomBoost, 0.055);
    this.triggerFlash(0.24);
  }

  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + Math.max(0, amount));
  }

  /**
   * Overlapping hits extend the deadline rather than letting an earlier timer restore prematurely.
   */
  addHitStop(durationSec: number): void {
    if (durationSec <= 0) return;
    // Skip re-freezing inside an active freeze to avoid locking multi-hit attacks,
    // only extend if the new hit requests a longer stop.
    this.hitstopRemaining = Math.max(this.hitstopRemaining, Math.min(0.15, durationSec));
  }

  triggerFlash(alpha: number): void {
    if (this.options.reduceFlash) return;
    // WCAG 2.3.1 safety: cap bright flashes to <= 3 per second
    this.flashCountWindow = this.flashCountWindow.filter((t) => this.nowSec - t < 1.0);
    if (this.flashCountWindow.length >= 3) return;
    this.flashCountWindow.push(this.nowSec);
    this.flashAlpha = Math.max(this.flashAlpha, Math.min(0.42, alpha));
  }

  /**
   * Step real unscaled dt (seconds). Returns simulation dt (0 during hitstop, scaled during KO slow-mo).
   */
  step(unscaledDt: number): number {
    const dt = Math.min(0.05, Math.max(0, unscaledDt));
    this.nowSec += dt;

    // 1. Decay trauma in real time so shake never freezes off-center
    if (this.trauma > 0) {
      const decay = 2.4;
      this.trauma = Math.max(0, this.trauma - decay * dt);
      if (this.trauma === 0) {
        this.offsetX = 0;
        this.offsetY = 0;
      } else {
        this.shakeClock += dt * 34;
        const mag = this.trauma * this.trauma * this.options.shakeStrength;
        this.offsetX = Math.sin(this.shakeClock * 1.7) * 7 * mag;
        this.offsetY = Math.sin(this.shakeClock * 2.3) * 4.5 * mag;
      }
    } else {
      this.offsetX = 0;
      this.offsetY = 0;
    }

    // 2. Decay zoom & screen flash in real time
    this.zoomBoost = Math.max(0, this.zoomBoost - dt * 0.24);
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.4);

    // 3. Hit-stop & slow-mo time scale
    if (this.hitstopRemaining > 0) {
      this.hitstopRemaining = Math.max(0, this.hitstopRemaining - dt);
      return 0;
    }

    if (this.slowMoRemaining > 0) {
      this.slowMoRemaining = Math.max(0, this.slowMoRemaining - dt);
      if (this.slowMoRemaining === 0) {
        this.slowMoScale = 1;
      }
      return dt * this.slowMoScale;
    }

    return dt;
  }

  get timeScale(): number {
    if (this.hitstopRemaining > 0) return 0;
    if (this.slowMoRemaining > 0) return this.slowMoScale;
    return 1;
  }

  get currentTrauma(): number {
    return this.trauma;
  }

  get screenFlashAlpha(): number {
    return this.options.reduceFlash ? 0 : this.flashAlpha;
  }
}
