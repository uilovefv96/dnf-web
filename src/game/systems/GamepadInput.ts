import type { InputSnapshot } from '../../core/types';

/**
 * Standard Gamepad API controller (Xbox / PS5 DualSense / Switch Pro)
 * Follows radial deadzone + edge-vs-held detection so analog sticks never drift
 * and discrete actions fire cleanly once per press!
 */
export class GamepadInputManager {
  private prevButtons: boolean[] = [];
  public connectedName: string | null = null;

  poll(): {
    connected: boolean;
    moveX: number;
    moveY: number;
    snapshot: Partial<InputSnapshot>;
  } {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return { connected: false, moveX: 0, moveY: 0, snapshot: {} };
    }
    const pads = navigator.getGamepads();
    let pad: Gamepad | null = null;
    for (const p of pads) {
      if (p && p.connected) {
        pad = p;
        break;
      }
    }
    if (!pad) {
      this.connectedName = null;
      this.prevButtons = [];
      return { connected: false, moveX: 0, moveY: 0, snapshot: {} };
    }
    this.connectedName = pad.id;

    // Radial deadzone on Left Stick (axes 0, 1)
    const rawX = pad.axes[0] ?? 0;
    const rawY = pad.axes[1] ?? 0;
    const mag = Math.hypot(rawX, rawY);
    const dead = 0.22;
    let moveX = 0;
    let moveY = 0;
    if (mag > dead) {
      const scaled = Math.min(1, (mag - dead) / (1 - dead));
      moveX = (rawX / mag) * scaled;
      moveY = (rawY / mag) * scaled;
    }

    // D-Pad digital fallback (buttons 12..15)
    const isDown = (idx: number) => Boolean(pad!.buttons[idx]?.pressed);
    if (isDown(14)) moveX = -1;
    if (isDown(15)) moveX = 1;
    if (isDown(12)) moveY = -1;
    if (isDown(13)) moveY = 1;

    const justPressed = (idx: number) => isDown(idx) && !this.prevButtons[idx];

    // Standard Xbox / PS5 Mapping:
    // A/Cross (0): Jump | B/Circle (1): Dodge | X/Square (2): Basic Combo | Y/Triangle (3): Upper
    // LB (4): H (s1) | RB (5): J (s2) | LT (6): K (s3) | RT (7): L Awakening (s4) | Select/Back (8): Tab Pet Skill
    const snapshot: Partial<InputSnapshot> = {
      left: moveX < -0.25,
      right: moveX > 0.25,
      up: moveY < -0.25,
      down: moveY > 0.25,
      jumpPressed: justPressed(0),
      dodgePressed: justPressed(1),
      attackPressed: justPressed(2),
      upperPressed: justPressed(3),
      qPressed: justPressed(4),
      wPressed: justPressed(5),
      ePressed: justPressed(6),
      rPressed: justPressed(7),
      petSkillPressed: justPressed(8),
    };

    this.prevButtons = pad.buttons.map((b) => Boolean(b.pressed));
    return { connected: true, moveX, moveY, snapshot };
  }
}
