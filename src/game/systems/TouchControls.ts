export type TouchControlsMode = 'auto' | 'on' | 'off';

export interface TouchInputSnapshot {
  active: boolean;
  ax: number; // -1..1 continuous analog X
  ay: number; // -1..1 continuous analog Y
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  attackPressed: boolean;
  upperPressed: boolean;
  jumpPressed: boolean;
  dodgePressed: boolean;
  petSkillPressed: boolean;
  interactPressed: boolean;
  s1: boolean;
  s2: boolean;
  s3: boolean;
  s4: boolean;
  neo: boolean;
  hpPotion: boolean;
  mpPotion: boolean;
}

/**
 * Multi-touch virtual joystick + ARPG arc action buttons for mobile / tablet screens.
 * Supports independent pointerId tracking so left-hand movement and right-hand skills
 * work concurrently without interfering with the underlying Phaser canvas.
 */
export class TouchControlsManager {
  private root: HTMLElement | null = null;
  private joyZone: HTMLElement | null = null;
  private joyKnob: HTMLElement | null = null;
  private combatCluster: HTMLElement | null = null;
  private townCluster: HTMLElement | null = null;
  private mode: TouchControlsMode = 'auto';
  private bound = false;

  // Joystick state
  private joyPointerId: number | null = null;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private ax = 0;
  private ay = 0;

  // Hold-to-combo basic attack state
  private attackHeld = false;
  private attackRepeatAcc = 0;

  // One-shot pending triggers drained each frame
  private pending = {
    attack: false,
    upper: false,
    jump: false,
    dodge: false,
    petSkill: false,
    interact: false,
    s1: false,
    s2: false,
    s3: false,
    s4: false,
    neo: false,
    hpPotion: false,
    mpPotion: false,
  };

  static isTouchDevice(): boolean {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(pointer: coarse)').matches ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)
    );
  }

  bind(): void {
    if (this.bound) return;
    this.bound = true;
    this.root = document.getElementById('touch-controls-layer');
    this.joyZone = document.getElementById('touch-joy-zone');
    this.joyKnob = document.getElementById('touch-joy-knob');
    this.combatCluster = document.getElementById('touch-combat-cluster');
    this.townCluster = document.getElementById('touch-town-cluster');

    // Dismissible portrait rotation hint
    document.getElementById('btn-dismiss-rotate')?.addEventListener('click', () => {
      document.getElementById('mobile-rotate-hint')?.classList.add('dismissed');
    });

    if (this.joyZone) {
      const maxRadius = 46;
      const updateKnob = (clientX: number, clientY: number) => {
        const dx = clientX - this.joyOriginX;
        const dy = clientY - this.joyOriginY;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(maxRadius, dist);
        const angle = Math.atan2(dy, dx);
        const kx = dist > 2 ? Math.cos(angle) * clamped : 0;
        const ky = dist > 2 ? Math.sin(angle) * clamped : 0;
        this.ax = kx / maxRadius;
        this.ay = ky / maxRadius;
        if (this.joyKnob) {
          this.joyKnob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
        }
      };

      const resetJoy = () => {
        this.joyPointerId = null;
        this.ax = 0;
        this.ay = 0;
        if (this.joyKnob) {
          this.joyKnob.style.transform = 'translate(0px, 0px)';
        }
        this.joyZone?.classList.remove('active');
      };

      this.joyZone.addEventListener('pointerdown', (e: PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.joyPointerId !== null) return;
        this.joyPointerId = e.pointerId;
        this.joyZone?.setPointerCapture(e.pointerId);
        const rect = this.joyZone!.getBoundingClientRect();
        this.joyOriginX = rect.left + rect.width / 2;
        this.joyOriginY = rect.top + rect.height / 2;
        this.joyZone?.classList.add('active');
        updateKnob(e.clientX, e.clientY);
      });

      this.joyZone.addEventListener('pointermove', (e: PointerEvent) => {
        if (e.pointerId !== this.joyPointerId) return;
        e.preventDefault();
        e.stopPropagation();
        updateKnob(e.clientX, e.clientY);
      });

      this.joyZone.addEventListener('pointerup', (e: PointerEvent) => {
        if (e.pointerId !== this.joyPointerId) return;
        e.preventDefault();
        e.stopPropagation();
        resetJoy();
      });

      this.joyZone.addEventListener('pointercancel', (e: PointerEvent) => {
        if (e.pointerId !== this.joyPointerId) return;
        resetJoy();
      });
    }

    // Hold-to-combo Basic Attack button
    const atkBtn = document.getElementById('touch-btn-atk');
    if (atkBtn) {
      atkBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.attackHeld = true;
        this.attackRepeatAcc = 0;
        this.pending.attack = true;
        atkBtn.classList.add('pressed');
      });
      const releaseAtk = (e: PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        this.attackHeld = false;
        atkBtn.classList.remove('pressed');
      };
      atkBtn.addEventListener('pointerup', releaseAtk);
      atkBtn.addEventListener('pointercancel', releaseAtk);
      atkBtn.addEventListener('pointerleave', releaseAtk);
    }

    const bindTap = (id: string, onTrigger: () => void) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        el.classList.add('pressed');
        onTrigger();
      });
      const rel = (e: PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        el.classList.remove('pressed');
      };
      el.addEventListener('pointerup', rel);
      el.addEventListener('pointercancel', rel);
      el.addEventListener('pointerleave', rel);
    };

    bindTap('touch-btn-upper', () => (this.pending.upper = true));
    bindTap('touch-btn-jump', () => (this.pending.jump = true));
    bindTap('touch-btn-dodge', () => (this.pending.dodge = true));
    bindTap('touch-btn-pet', () => (this.pending.petSkill = true));
    bindTap('touch-btn-interact', () => (this.pending.interact = true));
    bindTap('touch-btn-s1', () => (this.pending.s1 = true));
    bindTap('touch-btn-s2', () => (this.pending.s2 = true));
    bindTap('touch-btn-s3', () => (this.pending.s3 = true));
    bindTap('touch-btn-s4', () => (this.pending.s4 = true));
    bindTap('touch-btn-s5', () => (this.pending.neo = true));
    bindTap('touch-btn-hp', () => (this.pending.hpPotion = true));
    bindTap('touch-btn-mp', () => (this.pending.mpPotion = true));
  }

  setMode(mode: TouchControlsMode): void {
    this.mode = mode;
  }

  isEnabled(): boolean {
    if (this.mode === 'on') return true;
    if (this.mode === 'off') return false;
    return TouchControlsManager.isTouchDevice();
  }

  syncVisibility(screen: 'title' | 'town' | 'dungeon' | 'victory' | 'defeat', modalBlocking: boolean): void {
    if (!this.root) return;
    const show = this.isEnabled() && (screen === 'town' || screen === 'dungeon') && !modalBlocking;
    this.root.classList.toggle('hidden', !show);
    if (!show) {
      this.attackHeld = false;
      this.ax = 0;
      this.ay = 0;
      return;
    }
    this.combatCluster?.classList.toggle('hidden', screen !== 'dungeon');
    this.townCluster?.classList.toggle('hidden', screen !== 'town');
  }

  poll(dt: number): TouchInputSnapshot {
    if (this.attackHeld) {
      this.attackRepeatAcc += dt;
      if (this.attackRepeatAcc >= 0.14) {
        this.attackRepeatAcc = 0;
        this.pending.attack = true;
      }
    }

    const dead = 0.22;
    const snap: TouchInputSnapshot = {
      active: this.joyPointerId !== null || this.attackHeld,
      ax: Math.abs(this.ax) >= dead ? this.ax : 0,
      ay: Math.abs(this.ay) >= dead ? this.ay : 0,
      left: this.ax <= -dead,
      right: this.ax >= dead,
      up: this.ay <= -dead,
      down: this.ay >= dead,
      attackPressed: this.pending.attack,
      upperPressed: this.pending.upper,
      jumpPressed: this.pending.jump,
      dodgePressed: this.pending.dodge,
      petSkillPressed: this.pending.petSkill,
      interactPressed: this.pending.interact,
      s1: this.pending.s1,
      s2: this.pending.s2,
      s3: this.pending.s3,
      s4: this.pending.s4,
      neo: this.pending.neo,
      hpPotion: this.pending.hpPotion,
      mpPotion: this.pending.mpPotion,
    };

    this.pending.attack = false;
    this.pending.upper = false;
    this.pending.jump = false;
    this.pending.dodge = false;
    this.pending.petSkill = false;
    this.pending.interact = false;
    this.pending.s1 = false;
    this.pending.s2 = false;
    this.pending.s3 = false;
    this.pending.s4 = false;
    this.pending.neo = false;
    this.pending.hpPotion = false;
    this.pending.mpPotion = false;
    return snap;
  }
}

export const touchControls = new TouchControlsManager();
