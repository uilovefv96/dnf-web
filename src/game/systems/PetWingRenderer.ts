import Phaser from 'phaser';
import { PET_META, TITLE_META, WING_META, type TitleId } from '../../core/rpg';
import type { PetId, WingId } from '../../core/types';

export interface HeroVisualState {
  cx: number;
  cy: number;
  facing: 1 | -1;
  time: number;
  visible: boolean;
  auraTier: 0 | 1 | 2;
  weaponGlowTier: 0 | 1 | 2 | 3;
  activeTitle: TitleId;
  activePet: PetId;
  activeWing: WingId;
  petBuffActive: boolean;
}

/**
 * Modular Renderer for DNF Visual Prestige:
 * - Animated Sky-Set Radiant Wings (天空套光翼) behind the hero
 * - Following Animated Combat Pet (星辉龙崽 / 暗月灵猫 / 绯樱剑灵) smoothly tracking hero shoulder
 * - Weapon +10 / +12 / +15 Enhancement Glow Halos
 * - Prestige Title Foot Aura & Tier-2 Starlight Double Halo
 */
export class PetWingRenderer {
  private backLayer: Phaser.GameObjects.Graphics;
  private frontLayer: Phaser.GameObjects.Graphics;
  private titleText: Phaser.GameObjects.Text;
  private petText: Phaser.GameObjects.Text;
  private petX = 0;
  private petY = 0;
  private petInit = false;

  constructor(scene: Phaser.Scene) {
    // Behind hero sprite (depth 15..900 is Y-sorted; we dynamically sync backLayer depth each frame!)
    this.backLayer = scene.add.graphics().setDepth(500);
    this.frontLayer = scene.add.graphics().setDepth(905);
    this.titleText = scene.add
      .text(0, 0, '', {
        fontFamily: 'system-ui, "Microsoft YaHei", sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#fde047',
        stroke: '#12081a',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 1)
      .setDepth(960);
    this.petText = scene.add
      .text(0, 0, '', {
        fontFamily: 'system-ui, "Microsoft YaHei", sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#fef08a',
        stroke: '#12081a',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1)
      .setDepth(955);
  }

  render(st: HeroVisualState, dt: number): void {
    const b = this.backLayer;
    const f = this.frontLayer;
    b.clear();
    f.clear();

    if (!st.visible) {
      this.titleText.setVisible(false);
      this.petText.setVisible(false);
      return;
    }

    const t = st.time;
    const { cx, cy, facing } = st;
    b.setDepth(Math.max(20, Math.round(cy) - 4));

    // 1. Floating Overhead Prestige Title
    const tMeta = TITLE_META[st.activeTitle] ?? TITLE_META.guardian;
    this.titleText
      .setVisible(true)
      .setText(tMeta.nameZh)
      .setColor(tMeta.color)
      .setPosition(Math.round(cx), Math.round(cy - 148 + Math.sin(t * 2.8) * 2.5));

    // 2. Animated Sky-Set Radiant Wings behind hero shoulders!
    if (st.activeWing !== 'none') {
      this.drawSkyWings(b, cx, cy - 72, t, st.activeWing);
    }

    // 3. Following Combat Pet smoothly trailing behind hero's back shoulder!
    const targetPetX = cx - facing * 56;
    const targetPetY = cy - 92 + Math.sin(t * 4.2) * 8;
    if (!this.petInit || Math.hypot(targetPetX - this.petX, targetPetY - this.petY) > 420) {
      this.petX = targetPetX;
      this.petY = targetPetY;
      this.petInit = true;
    } else {
      const lerp = 1 - Math.exp(-6.5 * dt);
      this.petX += (targetPetX - this.petX) * lerp;
      this.petY += (targetPetY - this.petY) * lerp;
    }
    this.drawFollowingPet(f, this.petX, this.petY, t, st.activePet, st.petBuffActive);

    // 4. Weapon +10 / +12 / +15 Enhancement Glow Aura
    if (st.weaponGlowTier >= 1) {
      const wx = cx + facing * 34;
      const wy = cy - 62;
      if (st.weaponGlowTier === 1) {
        f.fillStyle(0x38bdf8, 0.22 + Math.sin(t * 6) * 0.08);
        f.fillCircle(wx, wy, 20 + Math.sin(t * 5) * 3);
        f.lineStyle(2, 0xc084fc, 0.72);
        f.strokeCircle(wx, wy, 24);
      } else if (st.weaponGlowTier === 2) {
        f.fillStyle(0xfbbf24, 0.28 + Math.sin(t * 7) * 0.09);
        f.fillCircle(wx, wy, 26 + Math.sin(t * 6) * 4);
        f.lineStyle(3, 0xfde047, 0.9);
        f.beginPath();
        f.arc(wx, wy, 30, t * 4.2, t * 4.2 + Math.PI * 1.4, false);
        f.strokePath();
      } else {
        f.fillStyle(0xf43f5e, 0.32 + Math.sin(t * 9) * 0.1);
        f.fillCircle(wx, wy, 34 + Math.sin(t * 8) * 5);
        f.lineStyle(3.5, 0xfde047, 0.95);
        f.beginPath();
        f.arc(wx, wy, 38, t * 5.2, t * 5.2 + Math.PI * 1.5, false);
        f.strokePath();
        f.lineStyle(2.5, 0xfb7185, 0.9);
        f.beginPath();
        f.arc(wx, wy, 32, -t * 4.4, -t * 4.4 + Math.PI * 1.2, false);
        f.strokePath();
      }
    }

    // 5. Prestige Title Foot Halo
    if (st.activeTitle !== 'guardian') {
      f.lineStyle(2.5, tMeta.glowHex, 0.75 + Math.sin(t * 4) * 0.18);
      f.strokeEllipse(cx, cy + 4, 92 + Math.sin(t * 3.5) * 6, 28 + Math.sin(t * 3.5) * 2);
    }

    // 6. Equipment Tier Aura (Golden / Radiant Frost+Gold Double Halo)
    if (st.auraTier === 0) return;
    const centerY = cy - 58;
    if (st.auraTier === 1) {
      f.lineStyle(2.5, 0xfacc15, 0.5 + Math.sin(t * 4) * 0.15);
      f.strokeCircle(cx, centerY, 56 + Math.sin(t * 3) * 3);
      return;
    }

    const pulse = Math.sin(t * 4.5) * 3;
    f.fillStyle(0xfbbf24, 0.14);
    f.fillCircle(cx, centerY, 54 + pulse);
    f.lineStyle(3.5, 0x67e8f9, 0.88);
    f.strokeCircle(cx, centerY, 62 + pulse);
    f.lineStyle(1.5, 0xe0f2fe, 0.95);
    f.strokeCircle(cx, centerY, 58 + pulse);
    f.lineStyle(3, 0xfbbf24, 0.9);
    f.beginPath();
    f.arc(cx, centerY, 50, t * 2.2, t * 2.2 + Math.PI * 1.35, false);
    f.strokePath();
    f.lineStyle(2.5, 0xfef08a, 0.85);
    f.beginPath();
    f.arc(cx, centerY, 44, -t * 2.8, -t * 2.8 + Math.PI * 1.15, false);
    f.strokePath();
    for (let i = 0; i < 6; i++) {
      const ang = t * 2.4 + (Math.PI * 2 * i) / 6;
      const sx = cx + Math.cos(ang) * (60 + pulse);
      const sy = centerY + Math.sin(ang) * (54 + pulse);
      f.fillStyle(i % 2 === 0 ? 0xa5f3fc : 0xfef08a, 0.95);
      f.fillCircle(sx, sy, i % 2 === 0 ? 3.2 : 2.6);
    }
  }

  private drawSkyWings(g: Phaser.GameObjects.Graphics, cx: number, cy: number, t: number, wingId: WingId): void {
    const wDef = WING_META[wingId];
    const flap = Math.sin(t * 3.6) * 0.14;
    for (const side of [-1, 1] as const) {
      // 4 glowing feathered sky-set wing plumes per side
      for (let i = 0; i < 4; i++) {
        const baseAng = -0.65 + i * 0.28 + flap * (1 - i * 0.12);
        const len = 82 - i * 11;
        const x0 = cx + side * 12;
        const y0 = cy - 8 + i * 7;
        const xt = x0 + side * Math.cos(baseAng) * len;
        const yt = y0 + Math.sin(baseAng) * len;
        const xm1 = x0 + side * Math.cos(baseAng - 0.18) * (len * 0.52);
        const ym1 = y0 + Math.sin(baseAng - 0.18) * (len * 0.52);
        const xm2 = x0 + side * Math.cos(baseAng + 0.14) * (len * 0.45);
        const ym2 = y0 + Math.sin(baseAng + 0.14) * (len * 0.45);

        g.fillStyle(i % 2 === 0 ? wDef.primaryHex : wDef.secondaryHex, 0.48);
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(xm1, ym1);
        g.lineTo(xt, yt);
        g.lineTo(xm2, ym2);
        g.closePath();
        g.fillPath();

        g.lineStyle(2, 0xffffff, 0.72);
        g.lineBetween(x0, y0, xt, yt);
      }
    }
  }

  private drawFollowingPet(
    g: Phaser.GameObjects.Graphics,
    px: number,
    py: number,
    t: number,
    petId: PetId,
    buffActive: boolean,
  ): void {
    const pDef = PET_META[petId];
    const wingFlap = Math.sin(t * 11) * 7;

    // Soft glowing pet halo
    g.fillStyle(pDef.glowHex, buffActive ? 0.45 : 0.24);
    g.fillCircle(px, py, buffActive ? 24 : 18);

    // Mini animated wings on left & right of pet body
    g.fillStyle(0xffffff, 0.85);
    g.fillTriangle(px - 6, py, px - 20, py - 10 + wingFlap, px - 15, py + 6);
    g.fillTriangle(px + 6, py, px + 20, py - 10 + wingFlap, px + 15, py + 6);

    // Core spirit orb body
    g.fillStyle(pDef.glowHex, 0.95);
    g.fillCircle(px, py, 10);
    g.fillStyle(0xffffff, 0.95);
    g.fillCircle(px - 2, py - 2, 4.5);

    // Orbiting mini sparkle
    const sx = px + Math.cos(t * 5) * 16;
    const sy = py + Math.sin(t * 5) * 10;
    g.fillStyle(0xfef08a, 0.95);
    g.fillCircle(sx, sy, 2.5);

    this.petText
      .setVisible(true)
      .setText(buffActive ? `${pDef.nameZh} 🔥` : pDef.nameZh)
      .setColor(pDef.color)
      .setPosition(Math.round(px), Math.round(py - 16));
  }
}
