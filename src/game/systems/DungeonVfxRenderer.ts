import Phaser from 'phaser';
import type { WorldRunState } from '../../core/simulation';
import type { DnfVfxEngine } from '../vfxEngine';

const WORLD_W = 1920;
const WORLD_H = 1080;

export interface SlashEffect {
  x: number;
  y: number;
  facing: 1 | -1;
  vfx: string;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  obj: Phaser.GameObjects.Text;
  vy: number;
  life: number;
  maxLife: number;
}

export interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
  size: number;
  life: number;
  maxLife: number;
}

export interface HitFlare {
  x: number;
  y: number;
  color: number;
  radius: number;
  life: number;
  maxLife: number;
}

export interface DungeonVfxContext {
  add: Phaser.GameObjects.GameObjectFactory;
  vfxEngine?: DnfVfxEngine;
  vfxLayer: Phaser.GameObjects.Graphics;
  animClock: number;
  run: WorldRunState;
  bulletSprites: Map<number, Phaser.GameObjects.Image>;
  slashes: SlashEffect[];
  hitFlares: HitFlare[];
  sparks: Spark[];
  floatTexts: FloatingText[];
  renderDustPuffs: (dt: number, g: Phaser.GameObjects.Graphics) => void;
  simXToScreen: (sx: number) => number;
  simYToScreen: (sy: number) => number;
  simZToScreen: (sz: number) => number;
}

/**
 * Renders all combat VFX (5-class slash arcs, AAA 2nd Awakening effects, projectiles, gunfire, sparks, flares, floating text).
 * Extracted from PlayScene to keep the main scene lean and modular.
 */
export function renderDungeonVfxFrame(ctx: DungeonVfxContext, dt: number): void {
  const { simXToScreen, simYToScreen, simZToScreen } = ctx;
    ctx.vfxEngine?.update(dt);
    const v = ctx.vfxLayer;
    v.clear();
    ctx.renderDustPuffs(dt, v);

    for (const pr of ctx.run.projectiles) {
      const x = simXToScreen(pr.x);
      const y = simYToScreen(pr.y) - simZToScreen(pr.z);
      const dir = pr.vx >= 0 ? 1 : -1;
      if (pr.style === 'crimson_wave') {
        // Imperial Female Swordsman J: Radiant Rose-Crimson & Imperial Gold Crescent Wave!
        v.fillStyle(0xf43f5e, 0.28);
        v.fillEllipse(x - dir * 16, y, 88, 96);
        v.lineStyle(10, 0xfb7185, 0.92);
        v.beginPath();
        v.arc(x - dir * 18, y, 48, dir > 0 ? -1.2 : Math.PI - 1.2, dir > 0 ? 1.2 : Math.PI + 1.2, false);
        v.strokePath();
        v.lineStyle(4.5, 0xfef08a, 0.98);
        v.beginPath();
        v.arc(x - dir * 14, y, 44, dir > 0 ? -1.05 : Math.PI - 1.05, dir > 0 ? 1.05 : Math.PI + 1.05, false);
        v.strokePath();
      } else if (pr.style === 'dark_wave') {
        v.fillStyle(0x38bdf8, 0.3);
        v.fillEllipse(x - dir * 14, y, 76, 86);
        v.lineStyle(8, 0x67e8f9, 0.95);
        v.beginPath();
        v.arc(x - dir * 16, y, 42, dir > 0 ? -1.15 : Math.PI - 1.15, dir > 0 ? 1.15 : Math.PI + 1.15, false);
        v.strokePath();
        v.lineStyle(3, 0xffffff, 1);
        v.beginPath();
        v.arc(x - dir * 12, y, 38, dir > 0 ? -0.9 : Math.PI - 0.9, dir > 0 ? 0.9 : Math.PI + 0.9, false);
        v.strokePath();
      } else if (pr.style === 'arcane_bolt') {
        // Radiant spinning Starlight Comet + multi-layer cyan/violet plasma tail + orbiting magic motes!
        const spin = ctx.animClock * 16 + pr.uid;
        // Layered comet wake
        v.fillStyle(0x6366f1, 0.24);
        v.fillEllipse(x - dir * 42, y, 108, 34);
        v.fillStyle(0x38bdf8, 0.45);
        v.fillEllipse(x - dir * 28, y, 76, 22);
        v.fillStyle(0xe879f9, 0.72);
        v.fillEllipse(x - dir * 16, y, 48, 12);
        // Outer halo ring
        v.lineStyle(2.5, 0x67e8f9, 0.9);
        v.strokeCircle(x, y, 22 + Math.sin(spin) * 3);
        // Spinning 4-point arcane star core
        const rOut = 24;
        v.lineStyle(4, 0xfef08a, 0.95);
        v.beginPath();
        for (let k = 0; k < 4; k++) {
          const ang = spin + (k * Math.PI) / 2;
          v.moveTo(x, y);
          v.lineTo(x + Math.cos(ang) * rOut, y + Math.sin(ang) * rOut);
        }
        v.strokePath();
        // Blinding core + orbiting crystals
        v.fillStyle(0xffffff, 1);
        v.fillCircle(x, y, 10);
        for (let k = 0; k < 3; k++) {
          const ang = -spin * 1.3 + (k * Math.PI * 2) / 3;
          v.fillStyle(k === 0 ? 0xfde047 : 0x67e8f9, 0.92);
          v.fillCircle(x - dir * 10 + Math.cos(ang) * 24, y + Math.sin(ang) * 18, 3.5);
        }
      } else if (pr.style === 'lightning_chain') {
        // Sleek Celestial Thunder Lance & Plasma Comet (replaces chunky polyline!)
        const pulse = Math.sin(ctx.animClock * 36 + pr.uid) * 4;
        // Soft sapphire-violet plasma wake
        v.fillStyle(0x2563eb, 0.24);
        v.fillEllipse(x - dir * 56, y, 170, 36 + pulse);
        v.fillStyle(0x38bdf8, 0.48);
        v.fillEllipse(x - dir * 36, y, 126, 20);
        // Tapered radiant lance core
        v.fillStyle(0xffffff, 0.98);
        v.beginPath();
        v.moveTo(x + dir * 34, y);
        v.lineTo(x - dir * 18, y - 9);
        v.lineTo(x - dir * 110, y);
        v.lineTo(x - dir * 18, y + 9);
        v.closePath();
        v.fillPath();
        // Delicate twin high-voltage crackling plasma tendrils coiling around the spear
        for (const sign of [-1, 1]) {
          v.lineStyle(2.2, sign > 0 ? 0xe0f2fe : 0xc084fc, 0.92);
          v.beginPath();
          for (let k = 0; k <= 8; k++) {
            const frac = k / 8;
            const lx = x + dir * 24 - dir * frac * 128;
            const ly =
              y +
              sign *
                (Math.sin(frac * Math.PI * 3 - ctx.animClock * 28 + pr.uid) * (12 * (1 - frac * 0.4)) +
                  Math.cos(k * 2.7 + ctx.animClock * 40) * 4);
            if (k === 0) v.moveTo(lx, ly);
            else v.lineTo(lx, ly);
          }
          v.strokePath();
        }
        // Crisp starlight shock halo at the spear tip
        v.lineStyle(2.5, 0x67e8f9, 0.9);
        v.strokeEllipse(x + dir * 6, y, 14, 38 + pulse);
        v.fillStyle(0xfef08a, 0.95);
        v.fillCircle(x + dir * 16, y, 6);
      } else if (pr.style === 'star_beam') {
        // Colossal Fiery Solar Plasma Wave riding the Star Cannon!
        const pulse = Math.sin(ctx.animClock * 28) * 6;
        v.fillStyle(0xe11d48, 0.28);
        v.fillEllipse(x - dir * 70, y, 270, 94 + pulse);
        v.fillStyle(0xf97316, 0.48);
        v.fillEllipse(x - dir * 56, y, 230, 62 + pulse * 0.6);
        v.fillStyle(0xfde047, 0.85);
        v.fillEllipse(x - dir * 42, y, 195, 34);
        v.fillStyle(0xffffff, 1);
        v.fillEllipse(x - dir * 30, y, 165, 16);
        // Energy shock rings around the plasma head
        v.lineStyle(4, 0xfef08a, 0.9);
        v.strokeEllipse(x + dir * 12, y, 26, 78 + pulse);
        v.lineStyle(3, 0xe879f9, 0.8);
        v.strokeEllipse(x - dir * 38, y, 20, 62);
      } else if (pr.style === 'silver_bullet') {
        // Rendered with crisp WebGL additive vfx_bullet_comet sprite below!
      } else if (pr.style === 'venom_dart') {
        // Spinning Assassin Emerald Venom Shuriken / Dagger with toxic green trail!
        const spin = ctx.animClock * 24 + pr.uid;
        v.fillStyle(0x16a34a, 0.34);
        v.fillEllipse(x - dir * 34, y, 88, 20);
        v.fillStyle(0x4ade80, 0.72);
        v.fillEllipse(x - dir * 18, y, 54, 10);
        v.lineStyle(4, 0x22c55e, 1);
        v.beginPath();
        for (let k = 0; k < 4; k++) {
          const ang = spin + (k * Math.PI) / 2;
          v.moveTo(x, y);
          v.lineTo(x + Math.cos(ang) * 20, y + Math.sin(ang) * 20);
        }
        v.strokePath();
        v.fillStyle(0xf0fdf4, 1);
        v.fillCircle(x, y, 6);
      } else if (pr.style === 'frost_lance') {
        // Frostmoon Queen Freya: Piercing Sapphire-Cyan Crystalline Ice Lance!
        v.fillStyle(0x0284c7, 0.34);
        v.fillEllipse(x - dir * 32, y, 118, 26);
        v.fillStyle(0x67e8f9, 0.85);
        v.beginPath();
        v.moveTo(x + dir * 38, y);
        v.lineTo(x - dir * 24, y - 11);
        v.lineTo(x - dir * 56, y);
        v.lineTo(x - dir * 24, y + 11);
        v.closePath();
        v.fillPath();
        v.fillStyle(0xffffff, 1);
        v.fillEllipse(x + dir * 6, y, 42, 7);
      } else if (pr.style === 'seraph_feather') {
        // Fallen Seraphim: Golden-Violet Radiant Razor Wing Feather!
        v.fillStyle(0x9333ea, 0.32);
        v.fillEllipse(x - dir * 28, y, 96, 22);
        v.fillStyle(0xfde047, 0.92);
        v.beginPath();
        v.moveTo(x + dir * 32, y);
        v.lineTo(x - dir * 14, y - 9);
        v.lineTo(x - dir * 44, y);
        v.lineTo(x - dir * 14, y + 9);
        v.closePath();
        v.fillPath();
        v.lineStyle(2, 0xc084fc, 0.95);
        v.strokeEllipse(x - dir * 6, y, 44, 12);
      } else {
        v.lineStyle(4, 0xd946ef, 0.95);
        v.beginPath();
        v.moveTo(x - dir * 24, y);
        v.lineTo(x + dir * 18, y);
        v.strokePath();
      }
    }

    // Sync real WebGL additive vfx_bullet_comet sprites for every live silver_bullet projectile!
    const liveBulletIds = new Set<number>();
    for (const pr of ctx.run.projectiles) {
      if (pr.style !== 'silver_bullet') continue;
      liveBulletIds.add(pr.uid);
      const bx = simXToScreen(pr.x);
      const by = simYToScreen(pr.y) - simZToScreen(pr.z) - 44;
      const bdir = pr.vx >= 0 ? 1 : -1;
      let spr = ctx.bulletSprites.get(pr.uid);
      if (!spr) {
        spr = ctx.add
          .image(bx, by, 'vfx_bullet_comet')
          .setOrigin(0.84, 0.5)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(922);
        ctx.bulletSprites.set(pr.uid, spr);
      }
      spr.setPosition(bx, by);
      spr.setFlipX(bdir < 0);
      const isHeavyShot = pr.piercing || pr.launchVz > 0;
      spr.setScale(isHeavyShot ? 0.86 : 0.68, isHeavyShot ? 0.62 : 0.46);
    }
    for (const [uid, spr] of ctx.bulletSprites.entries()) {
      if (!liveBulletIds.has(uid)) {
        spr.destroy();
        ctx.bulletSprites.delete(uid);
      }
    }

    const nextSlashes: SlashEffect[] = [];
    for (const s of ctx.slashes) {
      s.life += dt;
      if (s.life >= s.maxLife) continue;
      const t = s.life / s.maxLife;
      const a = 1 - t;
      const dir = s.facing;

      if (s.vfx === 'gunner_wild_shot') {
        // Authentic DNF Wild Shot (乱射): Blazing 360° white-gold-orange explosive gunfire dome + translucent cyan shockwave wind cones!
        const pulse = Math.sin(t * Math.PI);
        v.fillStyle(0xf97316, pulse * 0.24);
        v.fillCircle(s.x, s.y, 130 + t * 55);
        v.fillStyle(0xfef08a, pulse * 0.32);
        v.fillCircle(s.x, s.y, 78 + t * 28);
        v.lineStyle(5, 0x38bdf8, pulse * 0.82);
        v.strokeEllipse(s.x, s.y, 260 + t * 110, 96 + t * 34);
        v.lineStyle(3.5, 0xfef08a, pulse * 0.9);
        v.strokeEllipse(s.x, s.y, 190 + t * 80, 145 + t * 44);
        // Rapid flashing gunfire radial star spikes
        for (let i = 0; i < 10; i++) {
          const ang = (i * Math.PI * 2) / 10 + t * 14;
          const r1 = 36 + ((i * 23) % 30);
          const r2 = 148 + ((i * 37) % 60) * pulse;
          v.lineStyle(3.5, i % 2 === 0 ? 0xffffff : 0xfde047, pulse * 0.85);
          v.beginPath();
          v.moveTo(s.x + Math.cos(ang) * r1, s.y + Math.sin(ang) * r1 * 0.55);
          v.lineTo(s.x + Math.cos(ang) * r2, s.y + Math.sin(ang) * r2 * 0.55);
          v.strokePath();
        }
      } else if (s.vfx === 'gunner_scud_genocide') {
        // Authentic DNF Scud Genocide (疯狂屠戮): Dark crimson-indigo sky spotlight + fiery bullet-rain shockwaves!
        const skyA = Math.sin(Math.min(1, t) * Math.PI) * 0.44;
        v.fillStyle(0x1b070e, skyA);
        v.fillRect(0, 0, WORLD_W, WORLD_H);
        v.lineStyle(4, 0xf97316, a * 0.85);
        v.strokeEllipse(s.x, s.y + 58, 440 + t * 120, 148 + t * 32);
        v.lineStyle(3, 0xfde047, a * 0.9);
        v.strokeEllipse(s.x, s.y + 58, 300 + t * 90, 98 + t * 24);
      } else if (s.vfx === 'gunner_seventh_flow') {
        // Authentic DNF Seventh Flow (第七翼动 · 掠天之翼): Dark teal flash-freeze + 7 electric cyan-teal & white speed-ribbons tearing the screen!
        const skyA = Math.sin(Math.min(1, t) * Math.PI) * 0.52;
        v.fillStyle(0x04121f, skyA);
        v.fillRect(0, 0, WORLD_W, WORLD_H);
        for (let i = 0; i < 7; i++) {
          const delay = i * 0.08;
          const lt = Math.min(1, Math.max(0, (t - delay) / 0.28));
          if (lt <= 0) continue;
          const la = (1 - lt * 0.62) * a;
          const y0 = s.y - 120 + i * 34;
          const x0 = s.x - 420;
          const x1 = s.x + 420;
          const slope = (i % 2 === 0 ? 1 : -1) * (65 + (i % 3) * 28);
          v.lineStyle(18 * (1 - lt * 0.45), i === 6 ? 0xfde047 : i % 2 === 0 ? 0x06b6d4 : 0xf43f5e, la * 0.42);
          v.beginPath();
          v.moveTo(x0, y0 - slope);
          v.lineTo(x1, y0 + slope);
          v.strokePath();
          v.lineStyle(5, 0xffffff, la * 0.96);
          v.beginPath();
          v.moveTo(x0, y0 - slope);
          v.lineTo(x1, y0 + slope);
          v.strokePath();
        }
      } else if (s.vfx === 'blade_neo_sakura') {
        // Sword Empress 2nd Awakening Overlay: Deep Sakura-Violet Night Sky + Radiant Aurora X-Ribbon + Twin Pink Ground Rings!
        const skyA = Math.sin(Math.min(1, t) * Math.PI) * 0.5;
        v.fillStyle(0x1f071c, skyA);
        v.fillRect(0, 0, WORLD_W, WORLD_H);
        v.lineStyle(5, 0xf472b6, a * 0.88);
        v.strokeEllipse(s.x, s.y + 66, 480 + t * 140, 165 + t * 36);
        v.lineStyle(3, 0xe2e8f0, a * 0.92);
        v.strokeEllipse(s.x, s.y + 66, 340 + t * 90, 114 + t * 24);
        if (t > 0.45) {
          const ft = Math.min(1, (t - 0.45) / 0.35);
          const fa = (1 - ft * 0.55) * a;
          v.lineStyle(22 * (1 - ft * 0.4), 0xf472b6, fa * 0.45);
          v.beginPath();
          v.moveTo(s.x - 460, s.y - 210);
          v.lineTo(s.x + 460, s.y + 180);
          v.moveTo(s.x + 460, s.y - 210);
          v.lineTo(s.x - 460, s.y + 180);
          v.strokePath();
          v.lineStyle(5, 0xffffff, fa * 0.96);
          v.beginPath();
          v.moveTo(s.x - 440, s.y - 200);
          v.lineTo(s.x + 440, s.y + 170);
          v.moveTo(s.x + 440, s.y - 200);
          v.lineTo(s.x - 440, s.y + 170);
          v.strokePath();
        }
      } else if (s.vfx === 'mage_neo_galaxy') {
        // Astral Mage 2nd Awakening Overlay: Deep Cosmic Nebula Sky + Orbiting Starlight Rings + Gravitational Pull Lines!
        const skyA = Math.sin(Math.min(1, t) * Math.PI) * 0.54;
        v.fillStyle(0x09051f, skyA);
        v.fillRect(0, 0, WORLD_W, WORLD_H);
        const coreY = s.y - 42;
        v.fillStyle(0x7c3aed, a * 0.25);
        v.fillCircle(s.x, coreY, 175 + t * 48);
        v.lineStyle(4.5, 0x38bdf8, a * 0.85);
        v.strokeEllipse(s.x, coreY, 440 + t * 95, 160 + t * 34);
        v.lineStyle(3.5, 0xfde047, a * 0.88);
        v.strokeEllipse(s.x, coreY, 320 + t * 70, 250 + t * 42);
        for (let i = 0; i < 12; i++) {
          const ang = ctx.animClock * 3.5 + (i * Math.PI * 2) / 12;
          const r1 = 68;
          const r2 = 240 + Math.sin(t * 9 + i) * 32;
          v.lineStyle(2.5, i % 2 === 0 ? 0xc084fc : 0x38bdf8, a * 0.72);
          v.beginPath();
          v.moveTo(s.x + Math.cos(ang) * r1, coreY + Math.sin(ang) * r1 * 0.6);
          v.lineTo(s.x + Math.cos(ang) * r2, coreY + Math.sin(ang) * r2 * 0.6);
          v.strokePath();
        }
      } else if (s.vfx === 'assassin_neo_eclipse') {
        // Shadow Assassin 2nd Awakening Overlay: Crimson Total Bloodmoon Eclipse + 12 Shadow-Execution Threads!
        const skyA = Math.sin(Math.min(1, t) * Math.PI) * 0.54;
        v.fillStyle(0x1a030a, skyA);
        v.fillRect(0, 0, WORLD_W, WORLD_H);
        const moonY = s.y - 102;
        const moonR = 128 + t * 26;
        v.fillStyle(0xe11d48, a * 0.56);
        v.fillCircle(s.x, moonY, moonR);
        // Dark eclipse core inside the bloodmoon
        v.fillStyle(0x090206, a * 0.85);
        v.fillCircle(s.x + 10, moonY - 4, moonR * 0.78);
        v.lineStyle(5, 0xfda4af, a * 0.92);
        v.strokeCircle(s.x, moonY, moonR);
        v.lineStyle(4, 0x4ade80, a * 0.85);
        v.strokeEllipse(s.x, s.y + 64, 460 + t * 110, 154 + t * 30);
      } else if (s.vfx === 'knight_neo_judgement') {
        // Silver Paladin 2nd Awakening Overlay: Radiant Golden Heaven-Rays + 3 Expanding Sacred Shockwave Rings!
        const skyA = Math.sin(Math.min(1, t) * Math.PI) * 0.44;
        v.fillStyle(0x1c1404, skyA);
        v.fillRect(0, 0, WORLD_W, WORLD_H);
        // Descending heaven light pillar shaft
        v.fillStyle(0xfef08a, a * 0.2);
        v.fillRect(s.x - 140, 0, 280, WORLD_H);
        v.fillStyle(0xffffff, a * 0.14);
        v.fillRect(s.x - 58, 0, 116, WORLD_H);
        // 3 Staggered Expanding Golden Shockwave Rings on ground!
        for (let rIdx = 0; rIdx < 3; rIdx++) {
          const rt = Math.min(1, Math.max(0, (t - 0.12 - rIdx * 0.14) / 0.55));
          if (rt <= 0) continue;
          const ra = (1 - rt) * a;
          v.lineStyle(8 - rIdx * 1.5, rIdx === 1 ? 0x38bdf8 : 0xfde047, ra * 0.92);
          v.strokeEllipse(s.x, s.y + 66, 180 + rt * 580, 62 + rt * 195);
        }
      } else if (s.vfx === 'assassin_thousand_blades') {
        // Assassin L 觉醒·千影绝杀: Blood-Moon Crimson Sky + 16 Full-Screen Crisscrossing Crimson & Venom Execution Lines!
        const cx = s.x + dir * 120;
        const cy = s.y - 10;
        const skyA = Math.sin(Math.min(1, t) * Math.PI) * 0.48;
        v.fillStyle(0x1f040b, skyA);
        v.fillRect(0, 0, WORLD_W, WORLD_H);
        // Giant glowing Blood Moon silhouette behind the execution zone
        const moonR = 118 + t * 24;
        v.fillStyle(0x9f1239, a * 0.34);
        v.fillCircle(cx, cy - 88, moonR * 1.25);
        v.fillStyle(0xe11d48, a * 0.52);
        v.fillCircle(cx, cy - 88, moonR);
        v.lineStyle(4, 0xfda4af, a * 0.85);
        v.strokeCircle(cx, cy - 88, moonR);
        // Ground crimson shadow seal
        v.lineStyle(5, 0xf43f5e, a * 0.92);
        v.strokeEllipse(cx, s.y + 56, 460 + t * 80, 160 + t * 26);
        v.lineStyle(3, 0x4ade80, a * 0.88);
        v.strokeEllipse(cx, s.y + 56, 360 + t * 50, 122 + t * 18);
        // 16 razor-sharp crisscrossing crimson & emerald-venom assassination blade lines!
        for (let i = 0; i < 16; i++) {
          const delay = i * 0.032;
          const lt = Math.min(1, Math.max(0, (t - delay) / 0.36));
          if (lt <= 0) continue;
          const la = (1 - lt * 0.65) * a;
          const ang = ((i * 37) % 180) * (Math.PI / 180) - Math.PI / 2;
          const ox = cx + Math.cos(i * 1.9) * 165;
          const oy = cy + Math.sin(i * 2.3) * 65;
          const halfLen = 210 * Math.min(1, lt * 3.5);
          const col = i % 3 === 0 ? 0x4ade80 : 0xf43f5e;
          v.lineStyle(i % 4 === 0 ? 11 : 7, col, la * 0.72);
          v.beginPath();
          v.moveTo(ox - Math.cos(ang) * halfLen, oy - Math.sin(ang) * halfLen);
          v.lineTo(ox + Math.cos(ang) * halfLen, oy + Math.sin(ang) * halfLen);
          v.strokePath();
          v.lineStyle(2.5, 0xffffff, la);
          v.beginPath();
          v.moveTo(ox - Math.cos(ang) * halfLen * 0.9, oy - Math.sin(ang) * halfLen * 0.9);
          v.lineTo(ox + Math.cos(ang) * halfLen * 0.9, oy + Math.sin(ang) * halfLen * 0.9);
          v.strokePath();
        }
      } else if (s.vfx === 'assassin_shadow_clones') {
        // Assassin K 暗影分身斩: 3 Phantom Crimson-Gold Intersecting X-Slashes across 280px!
        for (let c = 0; c < 3; c++) {
          const cx = s.x + dir * (78 + c * 74);
          const cy = s.y + (c === 1 ? -14 : 10);
          const r = 74 + t * 28;
          v.fillStyle(0x18181b, a * 0.35);
          v.fillEllipse(cx, cy, 44, 110);
          v.lineStyle(9, c === 1 ? 0x4ade80 : 0xf43f5e, a * 0.92);
          v.beginPath();
          v.moveTo(cx - r, cy - r * 0.72);
          v.lineTo(cx + r, cy + r * 0.72);
          v.moveTo(cx + r, cy - r * 0.72);
          v.lineTo(cx - r, cy + r * 0.72);
          v.strokePath();
          v.lineStyle(3, 0xffffff, a);
          v.beginPath();
          v.moveTo(cx - r * 0.85, cy - r * 0.6);
          v.lineTo(cx + r * 0.85, cy + r * 0.6);
          v.moveTo(cx + r * 0.85, cy - r * 0.6);
          v.lineTo(cx - r * 0.85, cy + r * 0.6);
          v.strokePath();
        }
      } else if (s.vfx === 'assassin_venom_storm') {
        // Assassin J 翠毒旋风刃: Swirling Emerald Poison Cyclone + 6 Orbiting Venom Shurikens!
        const gy = s.y + 42;
        const r = 82 + t * 145;
        v.fillStyle(0x15803d, a * 0.25);
        v.fillEllipse(s.x, gy, r * 2.1, r * 0.78);
        v.lineStyle(7, 0x22c55e, a * 0.95);
        v.strokeEllipse(s.x, gy, r * 2.05, r * 0.76);
        v.lineStyle(3.5, 0x86efac, a);
        v.strokeEllipse(s.x, gy, r * 1.45, r * 0.54);
        for (let i = 0; i < 6; i++) {
          const ang = ctx.animClock * 16 + (i * Math.PI * 2) / 6;
          const bx = s.x + Math.cos(ang) * r * 0.85;
          const by = s.y + Math.sin(ang) * r * 0.34;
          v.lineStyle(4, 0x4ade80, a);
          v.beginPath();
          v.moveTo(bx - 16, by);
          v.lineTo(bx + 16, by);
          v.moveTo(bx, by - 16);
          v.lineTo(bx, by + 16);
          v.strokePath();
        }
      } else if (s.vfx === 'assassin_backstab' || s.vfx === 'assassin_cross_slash') {
        // Assassin H 瞬影背刺 / Heavy Dual-Blade Cross Slash: Razor Scarlet & Venom X-Cut!
        const isBack = s.vfx === 'assassin_backstab';
        const cx = s.x + dir * (isBack ? 28 : 42);
        const cy = s.y;
        const r = (isBack ? 98 : 72) * (0.75 + t * 0.38);
        if (isBack) {
          v.fillStyle(0x881337, a * 0.32);
          v.fillCircle(cx, cy, r * 0.85);
        }
        v.lineStyle(10, 0xf43f5e, a);
        v.beginPath();
        v.moveTo(cx - r, cy - r * 0.65);
        v.lineTo(cx + r, cy + r * 0.65);
        v.strokePath();
        v.lineStyle(8, 0x4ade80, a * 0.92);
        v.beginPath();
        v.moveTo(cx + r, cy - r * 0.65);
        v.lineTo(cx - r, cy + r * 0.65);
        v.strokePath();
        v.lineStyle(3, 0xffffff, a);
        v.beginPath();
        v.moveTo(cx - r * 0.85, cy - r * 0.55);
        v.lineTo(cx + r * 0.85, cy + r * 0.55);
        v.moveTo(cx + r * 0.85, cy - r * 0.55);
        v.lineTo(cx - r * 0.85, cy + r * 0.55);
        v.strokePath();
      } else if (s.vfx === 'tempest_domain') {
        // Dramatic Awakening Dark-Moon Sword Storm: 8 orbiting blades + sky pillars!
        v.lineStyle(6, 0xe879f9, a * 0.95);
        v.strokeEllipse(s.x, s.y + 62, 400 + t * 90, 156 + t * 24);
        v.lineStyle(3, 0xfde047, a * 0.9);
        v.strokeEllipse(s.x, s.y + 62, 320 + t * 50, 120 + t * 14);
        v.fillStyle(0x581c87, a * 0.28);
        v.fillEllipse(s.x, s.y + 62, 380, 148);
        for (let i = 0; i < 8; i++) {
          const ang = ctx.animClock * 13 + (Math.PI * 2 * i) / 8;
          const bx = s.x + Math.cos(ang) * (155 + Math.sin(t * 10 + i) * 18);
          const by = s.y + 42 + Math.sin(ang) * 56;
          // Sky sword beam
          v.fillStyle(i % 2 === 0 ? 0xfde047 : 0xe879f9, a * 0.25);
          v.fillRect(bx - 6, by - 160, 12, 175);
          // Flashing blade cross
          v.lineStyle(6, i % 2 === 0 ? 0xfbbf24 : 0xf43f5e, a);
          v.beginPath();
          v.moveTo(bx - 30, by - 40);
          v.lineTo(bx + 30, by + 40);
          v.strokePath();
          v.lineStyle(2.5, 0xffffff, a);
          v.beginPath();
          v.moveTo(bx - 22, by - 30);
          v.lineTo(bx + 22, by + 30);
          v.strokePath();
        }
      } else if (s.vfx === 'mage_cast_circle' || s.vfx === 'mage_cast_heavy') {
        // Mage U / Left-Click Arcane Casting Sigil: Rotating starlight magic circle in front of staff!
        const isHeavy = s.vfx === 'mage_cast_heavy';
        const cx = s.x + dir * 44;
        const cy = s.y - 6;
        const r = (isHeavy ? 46 : 32) * (0.65 + t * 0.55);
        const rot = ctx.animClock * 9;
        v.fillStyle(isHeavy ? 0xc084fc : 0x38bdf8, a * 0.25);
        v.fillEllipse(cx, cy, r * 0.65, r * 2.1);
        v.lineStyle(isHeavy ? 4.5 : 3, isHeavy ? 0xe879f9 : 0x67e8f9, a);
        v.strokeEllipse(cx, cy, r * 0.62, r * 2.0);
        v.lineStyle(2, 0xfef08a, a * 0.95);
        v.strokeEllipse(cx, cy, r * 0.38, r * 1.35);
        // 4-point burst flash at center of casting ring
        const fl = (isHeavy ? 34 : 22) * (1 - t * 0.4);
        v.lineStyle(3, 0xffffff, a);
        v.beginPath();
        v.moveTo(cx - fl * 0.5, cy);
        v.lineTo(cx + fl * 1.2 * dir, cy);
        v.moveTo(cx, cy - fl);
        v.lineTo(cx, cy + fl);
        v.strokePath();
        // Orbiting rune nodes
        for (let i = 0; i < (isHeavy ? 6 : 4); i++) {
          const ang = rot + (i * Math.PI * 2) / (isHeavy ? 6 : 4);
          v.fillStyle(0xfde047, a);
          v.fillCircle(cx + Math.cos(ang) * r * 0.32, cy + Math.sin(ang) * r, isHeavy ? 3.8 : 2.8);
        }
      } else if (s.vfx === 'mage_star_pillar') {
        // Mage I 升空星爆: Rotating Sapphire-Gold Ground Mandala + Twin-Helix Sky Starlight Vortex Pillar!
        const gy = s.y + 42;
        const ringR = 115 + t * 48;
        const beamW = (1 - t * 0.35) * 66;
        // Ground rune mandala
        v.fillStyle(0x1d4ed8, a * 0.34);
        v.fillEllipse(s.x, gy, ringR * 2, ringR * 0.72);
        v.lineStyle(5, 0x38bdf8, a);
        v.strokeEllipse(s.x, gy, ringR * 2, ringR * 0.72);
        v.lineStyle(3, 0xfde047, a * 0.95);
        v.strokeEllipse(s.x, gy, ringR * 1.45, ringR * 0.52);
        // 6-point star on ground
        v.lineStyle(2.5, 0xe0f2fe, a * 0.85);
        for (let i = 0; i < 6; i++) {
          const a1 = ctx.animClock * 4 + (i * Math.PI) / 3;
          const a2 = a1 + (Math.PI * 2) / 3;
          v.beginPath();
          v.moveTo(s.x + Math.cos(a1) * ringR * 0.92, gy + Math.sin(a1) * ringR * 0.33);
          v.lineTo(s.x + Math.cos(a2) * ringR * 0.92, gy + Math.sin(a2) * ringR * 0.33);
          v.strokePath();
        }
        // Sky-piercing layered vortex beam
        v.fillStyle(0x38bdf8, a * 0.35);
        v.fillRect(s.x - beamW, gy - 440, beamW * 2, 446);
        v.fillStyle(0xc084fc, a * 0.45);
        v.fillRect(s.x - beamW * 0.58, gy - 440, beamW * 1.16, 446);
        v.fillStyle(0xffffff, a * 0.96);
        v.fillRect(s.x - beamW * 0.22, gy - 440, beamW * 0.44, 444);
        // Twin-helix energy ribbons spiraling skyward!
        for (const phase of [0, Math.PI]) {
          v.lineStyle(5, phase === 0 ? 0xfde047 : 0x67e8f9, a);
          v.beginPath();
          for (let step = 0; step <= 14; step++) {
            const frac = step / 14;
            const hx = s.x + Math.sin(frac * Math.PI * 4 - ctx.animClock * 18 + phase) * (beamW * 0.95);
            const hy = gy - frac * 420;
            if (step === 0) v.moveTo(hx, hy);
            else v.lineTo(hx, hy);
          }
          v.strokePath();
        }
      } else if (s.vfx === 'frost_nova') {
        // Mage H 冰霜新星: Huge 6-Point Crystalline Snowflake Mandala + 12 Jagged Sapphire Ice Spires + Blizzard Burst!
        const gy = s.y + 44;
        const r = 95 + t * 235;
        // Frosted icy floor mist
        v.fillStyle(0x0284c7, a * 0.28);
        v.fillEllipse(s.x, gy, r * 2.15, r * 0.84);
        v.fillStyle(0x67e8f9, a * 0.22);
        v.fillEllipse(s.x, gy, r * 1.55, r * 0.6);
        // Double expanding frost shock rings
        v.lineStyle(8, 0x38bdf8, a * 0.95);
        v.strokeEllipse(s.x, gy, r * 2.1, r * 0.82);
        v.lineStyle(3.5, 0xffffff, a);
        v.strokeEllipse(s.x, gy, r * 1.85, r * 0.72);
        // 6-point snowflake geometric mandala inscribed on the ground
        v.lineStyle(4, 0xe0f2fe, a * 0.9);
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI * i) / 3 + t * 0.4;
          const x2 = s.x + Math.cos(ang) * r * 0.95;
          const y2 = gy + Math.sin(ang) * r * 0.37;
          v.beginPath();
          v.moveTo(s.x, gy);
          v.lineTo(x2, y2);
          v.strokePath();
          // Snowflake barbs
          const mx = s.x + Math.cos(ang) * r * 0.62;
          const my = gy + Math.sin(ang) * r * 0.24;
          v.beginPath();
          v.moveTo(mx, my);
          v.lineTo(mx + Math.cos(ang + 0.6) * 28, my + Math.sin(ang + 0.6) * 14);
          v.moveTo(mx, my);
          v.lineTo(mx + Math.cos(ang - 0.6) * 28, my + Math.sin(ang - 0.6) * 14);
          v.strokePath();
        }
        // 12 tall jagged sapphire-white ice crystal spires erupting skyward!
        for (let i = 0; i < 12; i++) {
          const ang = (Math.PI * 2 * i) / 12 + 0.15;
          const dist = r * (i % 2 === 0 ? 0.88 : 0.56);
          const ix = s.x + Math.cos(ang) * dist;
          const iy = gy + Math.sin(ang) * dist * 0.38;
          const spireH = (i % 2 === 0 ? 96 : 64) * Math.min(1, t * 4.5);
          const spireW = i % 2 === 0 ? 15 : 10;
          // Translucent crystal body triangle
          v.fillStyle(i % 2 === 0 ? 0x38bdf8 : 0xbae6fd, a * 0.72);
          v.beginPath();
          v.moveTo(ix - spireW, iy + 4);
          v.lineTo(ix, iy - spireH);
          v.lineTo(ix + spireW, iy + 4);
          v.closePath();
          v.fillPath();
          // Crisp white crystal ridge highlight
          v.lineStyle(2.5, 0xffffff, a);
          v.beginPath();
          v.moveTo(ix - spireW * 0.6, iy + 2);
          v.lineTo(ix, iy - spireH);
          v.lineTo(ix + spireW * 0.4, iy + 2);
          v.strokePath();
        }
      } else if (s.vfx === 'thunder_barrier') {
        // Mage J 雷霆魔盾 (Redesigned!): Translucent Starlight Aegis Sphere + Ground Thunder Mandala + 3 Sky-Striking Judgement Bolts!
        const gy = s.y + 44;
        const r = 74 + Math.sin(Math.min(1, t) * Math.PI * 0.65) * 32;
        const cy = s.y - 6;

        // 1) Rotating sapphire-gold thunder rune ring on the ground
        v.fillStyle(0x1d4ed8, a * 0.22);
        v.fillEllipse(s.x, gy, r * 2.5, r * 0.85);
        v.lineStyle(4, 0x38bdf8, a * 0.92);
        v.strokeEllipse(s.x, gy, r * 2.45, r * 0.84);
        v.lineStyle(2, 0xfef08a, a * 0.85);
        v.strokeEllipse(s.x, gy, r * 1.75, r * 0.6);

        // 2) Luminous crystalline mana dome (soft inner gradient + crisp rim + glass specular crescent!)
        v.fillStyle(0x38bdf8, a * 0.14);
        v.fillCircle(s.x, cy, r);
        v.fillStyle(0xc084fc, a * 0.12);
        v.fillCircle(s.x, cy, r * 0.78);
        v.lineStyle(5, 0x38bdf8, a * 0.45);
        v.strokeCircle(s.x, cy, r + 3);
        v.lineStyle(2.5, 0xe0f2fe, a * 0.96);
        v.strokeCircle(s.x, cy, r);
        // Glassy specular arc highlight on top-left of sphere
        v.lineStyle(4, 0xffffff, a * 0.85);
        v.beginPath();
        v.arc(s.x, cy, r * 0.84, -2.55, -1.65, false);
        v.strokePath();
        // Diagonal orbiting starlight energy rings around the dome
        v.lineStyle(2.5, 0xfde047, a * 0.85);
        v.strokeEllipse(s.x, cy, r * 2.15, r * 0.56);
        v.lineStyle(2, 0x67e8f9, a * 0.78);
        v.strokeEllipse(s.x, cy, r * 0.62, r * 2.05);

        // 3) 3 sleek vertical sky-to-ground judgement lightning strikes around the Mage!
        const offsets = [-86, 0, 86];
        for (let b = 0; b < 3; b++) {
          const bx = s.x + offsets[b] * (0.7 + t * 0.5);
          const by = gy + (b === 1 ? -8 : 10);
          const boltAlpha = a * (b === 1 ? 1.0 : 0.82);
          // Soft luminous vertical lightning sheath
          v.fillStyle(0x38bdf8, boltAlpha * 0.22);
          v.fillRect(bx - 12, by - 360, 24, 360);
          // Crisp delicate jagged sky-bolt path
          v.lineStyle(4, 0x67e8f9, boltAlpha * 0.85);
          v.beginPath();
          v.moveTo(bx + Math.sin(b * 4 + ctx.animClock * 20) * 14, by - 350);
          for (let seg = 1; seg <= 6; seg++) {
            const frac = seg / 6;
            const jitterX = seg === 6 ? 0 : Math.sin(seg * 3.7 + b * 2.1 + ctx.animClock * 32) * 18;
            v.lineTo(bx + jitterX, by - 350 * (1 - frac));
          }
          v.strokePath();
          v.lineStyle(1.8, 0xffffff, boltAlpha);
          v.beginPath();
          v.moveTo(bx + Math.sin(b * 4 + ctx.animClock * 20) * 14, by - 350);
          for (let seg = 1; seg <= 6; seg++) {
            const frac = seg / 6;
            const jitterX = seg === 6 ? 0 : Math.sin(seg * 3.7 + b * 2.1 + ctx.animClock * 32) * 18;
            v.lineTo(bx + jitterX, by - 350 * (1 - frac));
          }
          v.strokePath();
          // Ground impact electric ring
          v.lineStyle(2.5, 0xfef08a, boltAlpha * 0.9);
          v.strokeEllipse(bx, by, 44 * (0.6 + t * 0.7), 16 * (0.6 + t * 0.7));
        }
      } else if (s.vfx === 'solar_cannon_beam') {
        // Mage K 烈焰星射线: Giant Vertical Magic Summoning Array + 880px Full-Screen Solar Laser Cannon + Dual Energy Helices!
        const originX = s.x + dir * 52;
        const originY = s.y - 6;
        const beamLen = 880 * Math.min(1, t * 6.5);
        const endX = originX + dir * beamLen;
        const thickness = (1 - Math.pow(t, 2.2)) * 1.15;
        const pulse = 1 + Math.sin(ctx.animClock * 45) * 0.12;

        // 1) Rotating golden-magenta vertical summoning array at cannon muzzle
        const mR = 54 * (0.85 + Math.sin(t * Math.PI) * 0.35);
        v.fillStyle(0xf97316, a * 0.35);
        v.fillEllipse(originX, originY, mR * 0.7, mR * 2.4);
        v.lineStyle(5, 0xfde047, a);
        v.strokeEllipse(originX, originY, mR * 0.65, mR * 2.25);
        v.lineStyle(3, 0xe879f9, a * 0.95);
        v.strokeEllipse(originX + dir * 22, originY, mR * 0.45, mR * 1.65);
        v.lineStyle(2.5, 0xffffff, a);
        v.strokeEllipse(originX + dir * 48, originY, mR * 0.35, mR * 1.25);

        // 2) Multi-layer colossal full-screen horizontal laser beam
        const bxMin = Math.min(originX, endX);
        const bW = Math.abs(endX - originX);
        const hOuter = 96 * thickness * pulse;
        const hMid = 56 * thickness * pulse;
        const hCore = 22 * thickness;
        v.fillStyle(0xe11d48, a * 0.32);
        v.fillRect(bxMin, originY - hOuter * 0.5, bW, hOuter);
        v.fillStyle(0xf97316, a * 0.58);
        v.fillRect(bxMin, originY - hMid * 0.5, bW, hMid);
        v.fillStyle(0xfde047, a * 0.9);
        v.fillRect(bxMin, originY - hMid * 0.3, bW, hMid * 0.6);
        v.fillStyle(0xffffff, a);
        v.fillRect(bxMin, originY - hCore * 0.5, bW, hCore);

        // 3) Dual sinusoidal swirling starlight energy helices coiling down the laser!
        for (const phase of [0, Math.PI]) {
          v.lineStyle(5.5, phase === 0 ? 0xfef08a : 0xe879f9, a * 0.95);
          v.beginPath();
          for (let step = 0; step <= 20; step++) {
            const frac = step / 20;
            const hx = originX + dir * beamLen * frac;
            const hy = originY + Math.sin(frac * Math.PI * 5 - ctx.animClock * 26 + phase) * (hMid * 0.62);
            if (step === 0) v.moveTo(hx, hy);
            else v.lineTo(hx, hy);
          }
          v.strokePath();
        }

        // 4) Blinding starburst muzzle flare + periodic compression rings along the barrel
        v.fillStyle(0xffffff, a);
        v.fillCircle(originX, originY, 30 * thickness);
        for (let k = 1; k <= 4; k++) {
          const rx = originX + dir * (k * 195);
          if (Math.abs(rx - originX) < beamLen) {
            v.lineStyle(3.5, k % 2 === 0 ? 0xe879f9 : 0xfde047, a * 0.85);
            v.strokeEllipse(rx, originY, 22, hOuter * 0.95);
          }
        }
      } else if (s.vfx === 'meteor_starfall') {
        // Mage L 觉醒·陨星天降: Twilight Darkened Sky + Colossal Celestial Hexagram + 10 Blazing Apocalypse Meteors!
        const cx = s.x + dir * 130;
        const gy = s.y + 56;
        const skyAlpha = Math.sin(Math.min(1, t) * Math.PI) * 0.44;
        // 1) Dramatic twilight indigo-violet sky darkening across the arena so fire & starlight POP!
        v.fillStyle(0x16072b, skyAlpha);
        v.fillRect(0, 0, WORLD_W, WORLD_H);

        // 2) Colossal rotating double-ring celestial hexagram summoning circle on the ground!
        const cr = 270 + t * 50;
        v.fillStyle(0x4c1d95, a * 0.36);
        v.fillEllipse(cx, gy, cr * 2.1, cr * 0.78);
        v.lineStyle(6, 0xe879f9, a * 0.95);
        v.strokeEllipse(cx, gy, cr * 2.05, cr * 0.76);
        v.lineStyle(4, 0xfde047, a);
        v.strokeEllipse(cx, gy, cr * 1.68, cr * 0.62);
        v.lineStyle(2.5, 0x38bdf8, a * 0.9);
        v.strokeEllipse(cx, gy, cr * 1.12, cr * 0.42);
        // Rotating hexagram star inscribed in the celestial circle
        const starRot = ctx.animClock * 1.8;
        v.lineStyle(3.5, 0xfef08a, a * 0.88);
        for (let tri = 0; tri < 2; tri++) {
          v.beginPath();
          for (let i = 0; i <= 3; i++) {
            const ang = starRot + tri * (Math.PI / 3) + (i * Math.PI * 2) / 3;
            const sx2 = cx + Math.cos(ang) * cr * 0.94;
            const sy2 = gy + Math.sin(ang) * cr * 0.35;
            if (i === 0) v.moveTo(sx2, sy2);
            else v.lineTo(sx2, sy2);
          }
          v.strokePath();
        }

        // 3) 10 colossal blazing meteors streaking diagonally down in waves with fire trails & crater explosions!
        for (let i = 0; i < 10; i++) {
          const delay = i * 0.055;
          const localT = (t - delay) / 0.48;
          if (localT < 0) continue;
          const tx = cx + ((i % 5) - 2) * 112 + (i >= 5 ? 48 : -24);
          const ty = gy + (i % 3 === 0 ? -38 : i % 3 === 1 ? 8 : 42);
          const isBig = i === 4 || i === 9;

          if (localT < 1) {
            // Descending meteor with multi-layered crimson/orange/violet flame tail!
            const ease = localT * localT;
            const mx = tx - dir * 240 * (1 - ease);
            const my = ty - 460 * (1 - ease);
            const tailDx = -dir * (isBig ? 120 : 84);
            const tailDy = -(isBig ? 230 : 165);
            v.lineStyle(isBig ? 34 : 22, 0xe11d48, a * 0.42);
            v.beginPath();
            v.moveTo(mx + tailDx, my + tailDy);
            v.lineTo(mx, my);
            v.strokePath();
            v.lineStyle(isBig ? 20 : 13, 0xf97316, a * 0.85);
            v.beginPath();
            v.moveTo(mx + tailDx * 0.78, my + tailDy * 0.78);
            v.lineTo(mx, my);
            v.strokePath();
            v.lineStyle(isBig ? 9 : 6, 0xfef08a, a);
            v.beginPath();
            v.moveTo(mx + tailDx * 0.45, my + tailDy * 0.45);
            v.lineTo(mx, my);
            v.strokePath();
            // Blazing molten meteor sphere + violet starlight corona
            v.fillStyle(0xe879f9, a * 0.45);
            v.fillCircle(mx, my, isBig ? 42 : 28);
            v.fillStyle(0xf97316, a * 0.92);
            v.fillCircle(mx, my, isBig ? 28 : 19);
            v.fillStyle(0xffffff, a);
            v.fillCircle(mx, my, isBig ? 15 : 10);
          } else {
            // Impact explosion shockwave + sky-high fiery starlight eruption plume!
            const imp = Math.min(1, (localT - 1) / 0.85);
            const ia = (1 - imp) * a;
            if (ia > 0.02) {
              const exR = (isBig ? 160 : 112) * (0.45 + imp * 0.95);
              // Fiery crater burst
              v.fillStyle(0xf97316, ia * 0.42);
              v.fillEllipse(tx, ty, exR * 2, exR * 0.72);
              v.lineStyle(isBig ? 9 : 6, 0xfde047, ia);
              v.strokeEllipse(tx, ty, exR * 2, exR * 0.72);
              v.lineStyle(4, 0xe879f9, ia * 0.95);
              v.strokeEllipse(tx, ty, exR * 1.45, exR * 0.52);
              // Skyward flame & starlight eruption column
              const colW = (isBig ? 56 : 36) * (1 - imp * 0.5);
              const colH = (isBig ? 340 : 235) * (0.5 + imp * 0.5);
              v.fillStyle(0xf97316, ia * 0.36);
              v.fillRect(tx - colW, ty - colH, colW * 2, colH);
              v.fillStyle(0xfef08a, ia * 0.65);
              v.fillRect(tx - colW * 0.45, ty - colH * 0.9, colW * 0.9, colH * 0.9);
              v.fillStyle(0xffffff, ia * 0.9);
              v.fillRect(tx - colW * 0.18, ty - colH * 0.8, colW * 0.36, colH * 0.8);
            }
          }
        }
      } else if (s.vfx === 'perfect_dodge_ring') {
        // Bullet-time Perfect Dodge prismatic shockwave!
        const r = 64 + t * 185;
        v.fillStyle(0xe879f9, a * 0.16);
        v.fillCircle(s.x, s.y, r);
        v.lineStyle(6, 0xfde047, a);
        v.strokeCircle(s.x, s.y, r);
        v.lineStyle(3, 0x38bdf8, a * 0.95);
        v.strokeCircle(s.x, s.y, r * 0.72);
        v.lineStyle(2.5, 0xffffff, a);
        v.strokeCircle(s.x, s.y, r * 1.15);
      } else if (s.vfx === 'mage_blink_ring' || s.vfx === 'knight_dodge_ring') {
        const isBlink = s.vfx === 'mage_blink_ring';
        const r = 34 + t * 76;
        v.lineStyle(4, isBlink ? 0x38bdf8 : 0xfde047, a * 0.95);
        v.strokeEllipse(s.x, s.y + 24, r * 2.1, r * 0.72);
        v.lineStyle(2.5, 0xffffff, a);
        v.strokeCircle(s.x, s.y, r * 0.65);
      } else if (
        s.vfx === 'hazard_eclipse_pillar' ||
        s.vfx === 'hazard_phantom_flame' ||
        s.vfx === 'hazard_magma_eruption'
      ) {
        // Boss Phase-2 Signature Ultimate Detonation Columns!
        const gy = s.y + 36;
        const isMagma = s.vfx === 'hazard_magma_eruption';
        const isPhantom = s.vfx === 'hazard_phantom_flame';
        const cOuter = isMagma ? 0xef4444 : isPhantom ? 0x0284c7 : 0x9333ea;
        const cMid = isMagma ? 0xf97316 : isPhantom ? 0x38bdf8 : 0xe879f9;
        const cCore = isMagma ? 0xfef08a : 0xffffff;
        const colW = (isMagma ? 54 : 44) * (1 - t * 0.42);
        const colH = 380 * (0.6 + Math.min(1, t * 3) * 0.4);
        const ringR = 96 + t * 88;
        v.fillStyle(cOuter, a * 0.34);
        v.fillRect(s.x - colW, gy - colH, colW * 2, colH);
        v.fillStyle(cMid, a * 0.62);
        v.fillRect(s.x - colW * 0.56, gy - colH, colW * 1.12, colH);
        v.fillStyle(cCore, a * 0.96);
        v.fillRect(s.x - colW * 0.22, gy - colH, colW * 0.44, colH);
        v.fillStyle(cMid, a * 0.32);
        v.fillEllipse(s.x, gy, ringR * 2, ringR * 0.72);
        v.lineStyle(6, cMid, a);
        v.strokeEllipse(s.x, gy, ringR * 2, ringR * 0.72);
        v.lineStyle(3, cCore, a);
        v.strokeEllipse(s.x, gy, ringR * 1.35, ringR * 0.48);
      } else if (s.vfx === 'starfall_bolt') {
        // 8pc Starlight Set Bonus Proc: sky-piercing sapphire-gold starlight blade!
        v.fillStyle(0x38bdf8, a * 0.42);
        v.fillRect(s.x - 18, s.y - 280, 36, 310);
        v.fillStyle(0xffffff, a * 0.95);
        v.fillRect(s.x - 6, s.y - 280, 12, 306);
        v.lineStyle(4, 0xfde047, a);
        v.strokeEllipse(s.x, s.y + 28, 96 * (0.6 + t * 0.7), 34 * (0.6 + t * 0.7));
      } else if (s.vfx === 'shield_dome') {
        // Knight J 圣盾霸体: Sacred Golden-Sapphire Paladin Aegis + Glowing Cross Sigil + Expanding Shock Ring!
        const r = 68 + t * 76;
        const gy = s.y + 42;
        v.fillStyle(0x38bdf8, a * 0.15);
        v.fillCircle(s.x, s.y - 4, r);
        v.lineStyle(5, 0xfde047, a * 0.92);
        v.strokeCircle(s.x, s.y - 4, r);
        v.lineStyle(2.5, 0xe0f2fe, a);
        v.strokeCircle(s.x, s.y - 4, r * 0.84);
        // Specular crescent & sacred paladin cross emblem inside shield
        v.lineStyle(4, 0xffffff, a * 0.85);
        v.beginPath();
        v.arc(s.x, s.y - 4, r * 0.76, -2.5, -1.5, false);
        v.strokePath();
        const cr = 34 * (1 - t * 0.25);
        v.lineStyle(4, 0xfef08a, a * 0.9);
        v.beginPath();
        v.moveTo(s.x, s.y - 4 - cr);
        v.lineTo(s.x, s.y - 4 + cr);
        v.moveTo(s.x - cr * 0.72, s.y - 10);
        v.lineTo(s.x + cr * 0.72, s.y - 10);
        v.strokePath();
        // Sacred floor halo
        v.lineStyle(3.5, 0xfbbf24, a * 0.85);
        v.strokeEllipse(s.x, gy, r * 2.1, r * 0.72);
      } else if (s.vfx === 'boss_nova_burst') {
        // Malakor Dark-Moon Nova explosion: crimson-violet twin shockwaves + 6 lightning pillars!
        const r = 110 + t * 240;
        v.fillStyle(0x7e22ce, a * 0.28);
        v.fillEllipse(s.x, s.y + 48, r * 2, r * 0.85);
        v.lineStyle(9, 0xd946ef, a);
        v.strokeEllipse(s.x, s.y + 48, r * 2, r * 0.85);
        v.lineStyle(5, 0xf43f5e, a);
        v.strokeEllipse(s.x, s.y + 48, r * 1.55, r * 0.65);
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI * 2 * i) / 6 + t * 1.4;
          const px2 = s.x + Math.cos(ang) * (r * 0.72);
          const py2 = s.y + 48 + Math.sin(ang) * (r * 0.3);
          v.fillStyle(0xe879f9, a * 0.45);
          v.fillRect(px2 - 9, py2 - 220, 18, 224);
          v.fillStyle(0xffffff, a * 0.85);
          v.fillRect(px2 - 3, py2 - 220, 6, 220);
        }
      } else if (s.vfx === 'boss_cleave_arc') {
        // Malakor colossal dark-moon crescent cleave!
        v.lineStyle(16, 0xa855f7, a * 0.9);
        v.beginPath();
        v.arc(s.x + dir * 24, s.y, 136, dir > 0 ? -1.35 : Math.PI - 1.35, dir > 0 ? 1.25 : Math.PI + 1.25, false);
        v.strokePath();
        v.lineStyle(6, 0xf43f5e, a);
        v.beginPath();
        v.arc(s.x + dir * 28, s.y, 126, dir > 0 ? -1.15 : Math.PI - 1.15, dir > 0 ? 1.05 : Math.PI + 1.05, false);
        v.strokePath();
        v.lineStyle(3, 0xffffff, a);
        v.beginPath();
        v.arc(s.x + dir * 32, s.y, 118, dir > 0 ? -0.9 : Math.PI - 0.9, dir > 0 ? 0.9 : Math.PI + 0.9, false);
        v.strokePath();
      } else if (s.vfx === 'draw_flash') {
        v.fillStyle(0xfef08a, a * 0.35);
        v.fillEllipse(s.x + dir * 88, s.y, 280 * (0.7 + t * 0.4), 52);
        v.lineStyle(10, 0xfbbf24, a);
        v.beginPath();
        v.moveTo(s.x - dir * 26, s.y);
        v.lineTo(s.x + dir * 240, s.y - 6);
        v.strokePath();
        v.lineStyle(3, 0xffffff, a);
        v.beginPath();
        v.moveTo(s.x - dir * 16, s.y);
        v.lineTo(s.x + dir * 235, s.y - 6);
        v.strokePath();
      } else if (s.vfx === 'upper_arc') {
        v.lineStyle(9, 0x67e8f9, a);
        v.beginPath();
        v.arc(s.x + dir * 32, s.y + 12, 64, dir > 0 ? -1.4 : Math.PI - 0.1, dir > 0 ? 0.5 : Math.PI + 1.4, false);
        v.strokePath();
      } else {
        const col = s.vfx === 'slash_heavy' ? 0xfbbf24 : s.vfx === 'dash_streak' ? 0x22d3ee : 0xf43f5e;
        v.lineStyle(s.vfx === 'slash_heavy' ? 10 : 7, col, a);
        v.beginPath();
        v.arc(s.x + dir * 24, s.y + 4, s.vfx === 'slash_heavy' ? 78 : 62, dir > 0 ? -1.1 : Math.PI - 1.1, dir > 0 ? 1.05 : Math.PI + 1.05, false);
        v.strokePath();
        v.lineStyle(3, 0xffffff, a);
        v.beginPath();
        v.arc(s.x + dir * 28, s.y + 4, s.vfx === 'slash_heavy' ? 72 : 56, dir > 0 ? -0.9 : Math.PI - 0.9, dir > 0 ? 0.9 : Math.PI + 0.9, false);
        v.strokePath();
      }
      nextSlashes.push(s);
    }
    ctx.slashes = nextSlashes;

    // Crisp 4-point Hit-Impact Cross Flares + Shock Rings
    const nextFlares: HitFlare[] = [];
    for (const fl of ctx.hitFlares) {
      fl.life += dt;
      if (fl.life >= fl.maxLife) continue;
      const t = fl.life / fl.maxLife;
      const a = 1 - t;
      const r = fl.radius * (0.45 + t * 0.85);
      v.lineStyle(3.5, fl.color, a * 0.95);
      v.strokeCircle(fl.x, fl.y, r * 0.65);
      v.lineStyle(5 * a + 1.5, 0xffffff, a);
      v.beginPath();
      v.moveTo(fl.x - r, fl.y);
      v.lineTo(fl.x + r, fl.y);
      v.moveTo(fl.x, fl.y - r * 0.72);
      v.lineTo(fl.x, fl.y + r * 0.72);
      v.strokePath();
      nextFlares.push(fl);
    }
    ctx.hitFlares = nextFlares;

    const nextSparks: Spark[] = [];
    for (const sp of ctx.sparks) {
      sp.life += dt;
      if (sp.life >= sp.maxLife) continue;
      sp.vy += 460 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      v.fillStyle(sp.color, 1 - sp.life / sp.maxLife);
      v.fillCircle(sp.x, sp.y, sp.size);
      nextSparks.push(sp);
    }
    ctx.sparks = nextSparks;

    const nextTexts: FloatingText[] = [];
    for (const ft of ctx.floatTexts) {
      ft.life += dt;
      if (ft.life >= ft.maxLife) {
        ft.obj.destroy();
        continue;
      }
      ft.obj.y += ft.vy * dt;
      ft.vy *= Math.pow(0.18, dt);
      ft.obj.setAlpha(1 - Math.pow(ft.life / ft.maxLife, 2));
      nextTexts.push(ft);
    }
    ctx.floatTexts = nextTexts;
}
