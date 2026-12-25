import Phaser from 'phaser';

export interface AdditiveParticle {
  spr: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  startScale: number;
  endScale: number;
  startAlpha: number;
  rotSpeed: number;
  life: number;
  maxLife: number;
}

export interface SpriteBurst {
  spr: Phaser.GameObjects.Image;
  container?: Phaser.GameObjects.Container;
  startScaleX: number;
  startScaleY: number;
  endScaleX: number;
  endScaleY: number;
  startAlpha: number;
  rotSpeed: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  holdRatio?: number;
}

export interface ShellCasing {
  spr: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  groundY: number;
  rotSpeed: number;
  bounces: number;
  life: number;
  maxLife: number;
}

/**
 * DNF-grade Additive-Blended Texture VFX Engine.
 * Generates high-resolution soft-bloom, tapered crescent slash, ornate arcane rune circle,
 * ground shatter fissure, lens starburst, plasma beam, and authentic DNF Male Ranger gunfire
 * (muzzle starburst, headshot sniper reticle, piercing exit-wound cone, 6-chamber cylinder,
 * bouncing brass shell casings, hypersonic bullet comet, and Raven feathers) textures.
 */
export class DnfVfxEngine {
  private scene: Phaser.Scene;
  private particles: AdditiveParticle[] = [];
  private bursts: SpriteBurst[] = [];
  private shells: ShellCasing[] = [];
  private static texturesReady = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.ensureProceduralTextures();
  }

  private ensureProceduralTextures(): void {
    if (DnfVfxEngine.texturesReady && this.scene.textures.exists('vfx_judgement_hammer')) return;
    DnfVfxEngine.texturesReady = true;

    this.buildSoftGlowTexture();
    this.buildStarBurstTexture();
    this.buildSlashCrescentTexture();
    this.buildMagicCircleTexture();
    this.buildGroundCrackTexture();
    this.buildBeamStripTexture();
    this.buildMuzzleBurstTexture();
    this.buildExitBlastTexture();
    this.buildHeadshotReticleTexture();
    this.buildRevolverCylinderTexture();
    this.buildRavenFeatherTexture();
    this.buildBrassShellTexture();
    this.buildBulletCometTexture();
    // Legacy 4-Class AAA VFX & Second Awakening Procedural Textures
    this.buildSakuraPetalTexture();
    this.buildImperialSwordTexture();
    this.buildArcaneSingularityTexture();
    this.buildIceCrystalTexture();
    this.buildShadowMarkTexture();
    this.buildHolyWingTexture();
    this.buildJudgementHammerTexture();
  }

  private makeCanvasTex(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): void {
    if (this.scene.textures.exists(key)) return;
    const ct = this.scene.textures.createCanvas(key, w, h);
    if (!ct) return;
    const ctx = ct.getContext();
    ctx.clearRect(0, 0, w, h);
    draw(ctx);
    ct.refresh();
  }

  private buildSoftGlowTexture(): void {
    this.makeCanvasTex('vfx_soft_glow', 128, 128, (ctx) => {
      const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.22, 'rgba(255,255,255,0.82)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.28)');
      grad.addColorStop(0.78, 'rgba(255,255,255,0.06)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    });
  }

  private buildStarBurstTexture(): void {
    this.makeCanvasTex('vfx_star_burst', 128, 128, (ctx) => {
      // Soft halo center
      const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 46);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.3, 'rgba(255,255,255,0.65)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);

      // Razor 4-point anime lens flare spikes + subtle diagonal rays
      const drawSpike = (angle: number, len: number, width: number, alpha: number) => {
        ctx.save();
        ctx.translate(64, 64);
        ctx.rotate(angle);
        const lg = ctx.createLinearGradient(-len, 0, len, 0);
        lg.addColorStop(0, 'rgba(255,255,255,0)');
        lg.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
        lg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.quadraticCurveTo(0, -width, len, 0);
        ctx.quadraticCurveTo(0, width, -len, 0);
        ctx.fill();
        ctx.restore();
      };
      drawSpike(0, 62, 6.5, 1.0);
      drawSpike(Math.PI / 2, 58, 6, 0.96);
      drawSpike(Math.PI / 4, 34, 3.2, 0.6);
      drawSpike(-Math.PI / 4, 34, 3.2, 0.6);
    });
  }

  private buildSlashCrescentTexture(): void {
    // Real DNF-style tapered curved sword/blade crescent facing RIGHT!
    this.makeCanvasTex('vfx_slash_crescent', 256, 256, (ctx) => {
      ctx.save();
      // Outer soft glow crescent
      ctx.shadowColor = 'rgba(255,255,255,0.95)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = 'rgba(255,255,255,0.58)';
      ctx.beginPath();
      ctx.arc(106, 128, 108, -1.28, 1.28, false);
      ctx.arc(82, 128, 96, 1.15, -1.15, true);
      ctx.closePath();
      ctx.fill();

      // Razor-sharp inner white-hot crescent edge
      ctx.shadowBlur = 6;
      ctx.fillStyle = 'rgba(255,255,255,1)';
      ctx.beginPath();
      ctx.arc(110, 128, 104, -1.12, 1.12, false);
      ctx.arc(98, 128, 98, 1.05, -1.05, true);
      ctx.closePath();
      ctx.fill();

      // Secondary inner energy streak
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(94, 128, 86, -0.92, 0.92, false);
      ctx.stroke();
      ctx.restore();
    });
  }

  private buildMagicCircleTexture(): void {
    // Intricate DNF/Vanillaware double-ring arcane hexagram rune circle!
    this.makeCanvasTex('vfx_magic_circle', 256, 256, (ctx) => {
      const cx = 128;
      const cy = 128;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.shadowColor = 'rgba(255,255,255,0.9)';
      ctx.shadowBlur = 10;

      // Subtle inner radial fill
      const bg = ctx.createRadialGradient(cx, cy, 10, cx, cy, 118);
      bg.addColorStop(0, 'rgba(255,255,255,0.28)');
      bg.addColorStop(0.65, 'rgba(255,255,255,0.1)');
      bg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(cx, cy, 118, 0, Math.PI * 2);
      ctx.fill();

      // Outer ornate double rings
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, 112, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 96, 0, Math.PI * 2);
      ctx.stroke();

      // 24 radial rune ticks between outer & inner rings
      ctx.lineWidth = 2;
      for (let i = 0; i < 24; i++) {
        const a = (Math.PI * 2 * i) / 24;
        const r0 = i % 2 === 0 ? 96 : 100;
        const r1 = 112;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.stroke();
      }

      // Inscribed 6-point Star of Solomon (two overlapping triangles)
      ctx.lineWidth = 3;
      for (let tri = 0; tri < 2; tri++) {
        ctx.beginPath();
        for (let i = 0; i <= 3; i++) {
          const a = tri * (Math.PI / 3) + (i * Math.PI * 2) / 3;
          const px = cx + Math.cos(a) * 94;
          const py = cy + Math.sin(a) * 94;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      // 6 outer node medallions + inner core circle
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 52, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 94, cy + Math.sin(a) * 94, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  }

  private buildGroundCrackTexture(): void {
    // Radial shattered earth crater & glowing elemental fissures!
    this.makeCanvasTex('vfx_ground_crack', 256, 128, (ctx) => {
      const cx = 128;
      const cy = 64;
      ctx.save();
      const crater = ctx.createRadialGradient(cx, cy, 4, cx, cy, 108);
      crater.addColorStop(0, 'rgba(255,255,255,0.65)');
      crater.addColorStop(0.5, 'rgba(255,255,255,0.22)');
      crater.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = crater;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 114, 52, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.shadowColor = 'rgba(255,255,255,0.8)';
      ctx.shadowBlur = 6;
      const rays = 11;
      for (let i = 0; i < rays; i++) {
        const baseA = (Math.PI * 2 * i) / rays + (i % 2) * 0.14;
        ctx.lineWidth = i % 2 === 0 ? 3.2 : 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        let px = cx;
        let py = cy;
        for (let seg = 1; seg <= 4; seg++) {
          const frac = seg / 4;
          const jitter = Math.sin(i * 3.1 + seg * 2.4) * 0.22;
          px = cx + Math.cos(baseA + jitter) * (112 * frac);
          py = cy + Math.sin(baseA + jitter) * (50 * frac);
          ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  private buildBeamStripTexture(): void {
    // Horizontal feathered plasma beam strip (bright white core + soft vertical bloom)
    this.makeCanvasTex('vfx_beam_strip', 256, 64, (ctx) => {
      const vg = ctx.createLinearGradient(0, 0, 0, 64);
      vg.addColorStop(0, 'rgba(255,255,255,0)');
      vg.addColorStop(0.22, 'rgba(255,255,255,0.35)');
      vg.addColorStop(0.42, 'rgba(255,255,255,0.92)');
      vg.addColorStop(0.5, 'rgba(255,255,255,1)');
      vg.addColorStop(0.58, 'rgba(255,255,255,0.92)');
      vg.addColorStop(0.78, 'rgba(255,255,255,0.35)');
      vg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, 256, 64);
    });
  }

  private buildMuzzleBurstTexture(): void {
    // Authentic DNF Revolver Muzzle Detonation facing RIGHT (origin at left-center x=44, y=128)
    this.makeCanvasTex('vfx_muzzle_burst', 256, 256, (ctx) => {
      const ox = 46;
      const oy = 128;
      ctx.save();
      // Blazing radial orange-gold explosion cloud
      const cloud = ctx.createRadialGradient(ox + 26, oy, 4, ox + 36, oy, 108);
      cloud.addColorStop(0, 'rgba(255,255,255,1)');
      cloud.addColorStop(0.22, 'rgba(255,244,180,0.95)');
      cloud.addColorStop(0.5, 'rgba(255,175,60,0.58)');
      cloud.addColorStop(0.82, 'rgba(255,110,30,0.16)');
      cloud.addColorStop(1, 'rgba(255,80,0,0)');
      ctx.fillStyle = cloud;
      ctx.fillRect(0, 0, 256, 256);

      // Sharp anime multi-petal forward & angled flame spikes
      const spikes: [number, number, number, string][] = [
        [0, 198, 22, 'rgba(255,255,255,0.98)'],
        [-0.24, 152, 16, 'rgba(255,236,153,0.92)'],
        [0.24, 152, 16, 'rgba(255,236,153,0.92)'],
        [-0.58, 108, 12, 'rgba(255,190,85,0.82)'],
        [0.58, 108, 12, 'rgba(255,190,85,0.82)'],
        [-1.12, 74, 9, 'rgba(255,220,130,0.72)'],
        [1.12, 74, 9, 'rgba(255,220,130,0.72)'],
        [-1.65, 44, 7, 'rgba(255,170,70,0.55)'],
        [1.65, 44, 7, 'rgba(255,170,70,0.55)'],
      ];
      for (const [ang, len, wid, col] of spikes) {
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(ang);
        const lg = ctx.createLinearGradient(0, 0, len, 0);
        lg.addColorStop(0, col);
        lg.addColorStop(0.55, col);
        lg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(-8, 0);
        ctx.quadraticCurveTo(len * 0.28, -wid, len, 0);
        ctx.quadraticCurveTo(len * 0.28, wid, -8, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Supersonic translucent cyan-white shock cone ring
      ctx.strokeStyle = 'rgba(224,247,255,0.88)';
      ctx.lineWidth = 4.5;
      ctx.shadowColor = 'rgba(56,189,248,0.95)';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.ellipse(ox + 56, oy, 18, 62, 0, -Math.PI * 0.62, Math.PI * 0.62);
      ctx.stroke();

      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(ox + 96, oy, 12, 40, 0, -Math.PI * 0.55, Math.PI * 0.55);
      ctx.stroke();
      ctx.restore();
    });
  }

  private buildExitBlastTexture(): void {
    // Authentic DNF Headshot blazing fiery-crimson piercing exit-wound cone blasting RIGHT out of enemy's back!
    this.makeCanvasTex('vfx_exit_blast', 256, 160, (ctx) => {
      const ox = 24;
      const oy = 80;
      ctx.save();
      const grad = ctx.createRadialGradient(ox + 34, oy, 4, ox + 52, oy, 118);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.24, 'rgba(255,230,130,0.94)');
      grad.addColorStop(0.55, 'rgba(255,80,40,0.68)');
      grad.addColorStop(0.85, 'rgba(220,20,60,0.22)');
      grad.addColorStop(1, 'rgba(180,0,40,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 160);

      // Piercing jagged exit-blast shards spraying outward
      const rays: [number, number, number][] = [
        [0, 224, 24],
        [-0.22, 186, 14],
        [0.22, 186, 14],
        [-0.45, 138, 10],
        [0.45, 138, 10],
        [-0.72, 92, 7],
        [0.72, 92, 7],
      ];
      for (const [ang, len, wid] of rays) {
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(ang);
        const lg = ctx.createLinearGradient(0, 0, len, 0);
        lg.addColorStop(0, 'rgba(255,255,255,1)');
        lg.addColorStop(0.32, 'rgba(255,140,45,0.95)');
        lg.addColorStop(0.75, 'rgba(244,63,94,0.62)');
        lg.addColorStop(1, 'rgba(244,63,94,0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(0, -wid * 0.35);
        ctx.lineTo(len, 0);
        ctx.lineTo(0, wid * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    });
  }

  private buildHeadshotReticleTexture(): void {
    // Authentic DNF Male Ranger Multi-Headshot / Death-by-Revolver glowing crimson-gold tactical sniper reticle!
    this.makeCanvasTex('vfx_headshot_reticle', 256, 256, (ctx) => {
      const cx = 128;
      const cy = 128;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.98)';
      ctx.shadowColor = 'rgba(255,90,90,0.95)';
      ctx.shadowBlur = 12;

      // Subtle hot radial lock glow
      const bg = ctx.createRadialGradient(cx, cy, 2, cx, cy, 98);
      bg.addColorStop(0, 'rgba(255,255,255,0.55)');
      bg.addColorStop(0.28, 'rgba(255,140,80,0.22)');
      bg.addColorStop(1, 'rgba(255,40,40,0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(cx, cy, 98, 0, Math.PI * 2);
      ctx.fill();

      // Segmented outer target ring (4 quadrants)
      ctx.lineWidth = 6;
      for (let q = 0; q < 4; q++) {
        const a0 = q * (Math.PI / 2) + 0.16;
        const a1 = (q + 1) * (Math.PI / 2) - 0.16;
        ctx.beginPath();
        ctx.arc(cx, cy, 92, a0, a1);
        ctx.stroke();
      }

      // Inner precision circle
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 56, 0, Math.PI * 2);
      ctx.stroke();

      // Bold crosshair axes with precision sniper hash ticks
      ctx.lineWidth = 5;
      const axes: [number, number][] = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (const [dx, dy] of axes) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * 20, cy + dy * 20);
        ctx.lineTo(cx + dx * 116, cy + dy * 116);
        ctx.stroke();

        // Precision hash ticks along each axis
        ctx.lineWidth = 2.5;
        for (const dist of [42, 68, 86]) {
          ctx.beginPath();
          ctx.moveTo(cx + dx * dist - dy * 7, cy + dy * dist - dx * 7);
          ctx.lineTo(cx + dx * dist + dy * 7, cy + dy * dist + dx * 7);
          ctx.stroke();
        }
        ctx.lineWidth = 5;
      }

      // 4 diagonal corner lock-on brackets
      ctx.lineWidth = 4;
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + i * (Math.PI / 2);
        const rx = cx + Math.cos(a) * 104;
        const ry = cy + Math.sin(a) * 104;
        ctx.beginPath();
        ctx.moveTo(rx - Math.cos(a) * 16, ry - Math.sin(a) * 16);
        ctx.lineTo(rx, ry);
        ctx.stroke();
      }

      // Incandescent bullseye core
      ctx.fillStyle = 'rgba(255,255,255,1)';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  private buildRevolverCylinderTexture(): void {
    // Authentic DNF 6-Chamber Revolver Cylinder Emblem (Death by Revolver / Multi-Headshot / Scud Genocide)
    this.makeCanvasTex('vfx_revolver_cylinder', 256, 256, (ctx) => {
      const cx = 128;
      const cy = 128;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.96)';
      ctx.shadowColor = 'rgba(255,200,80,0.95)';
      ctx.shadowBlur = 14;

      // Outer radiant halo ring
      const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, 118);
      grad.addColorStop(0, 'rgba(255,255,255,0.35)');
      grad.addColorStop(0.6, 'rgba(255,220,120,0.22)');
      grad.addColorStop(1, 'rgba(255,150,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, 118, 0, Math.PI * 2);
      ctx.fill();

      // Outer scalloped drum rim
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy, 96, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 108, 0, Math.PI * 2);
      ctx.stroke();

      // 6 chambers arranged radially with inner bright bullet primers!
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 2;
        const hx = cx + Math.cos(a) * 56;
        const hy = cy + Math.sin(a) * 56;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(hx, hy, 22, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(hx, hy, 7.5, 0, Math.PI * 2);
        ctx.fill();

        // Flute notch between chambers
        const fa = a + Math.PI / 6;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(fa) * 96, cy + Math.sin(fa) * 96, 10, fa + Math.PI * 0.4, fa + Math.PI * 1.6);
        ctx.stroke();
      }

      // Center axle pin
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
  }

  private buildRavenFeatherTexture(): void {
    // Authentic DNF Seventh Flow / Raven glowing curved razor feather!
    this.makeCanvasTex('vfx_raven_feather', 128, 64, (ctx) => {
      ctx.save();
      ctx.shadowColor = 'rgba(255,255,255,0.95)';
      ctx.shadowBlur = 8;
      const lg = ctx.createLinearGradient(8, 32, 120, 32);
      lg.addColorStop(0, 'rgba(255,255,255,0.15)');
      lg.addColorStop(0.35, 'rgba(255,255,255,0.95)');
      lg.addColorStop(0.75, 'rgba(255,255,255,1)');
      lg.addColorStop(1, 'rgba(255,255,255,0.35)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(8, 36);
      ctx.quadraticCurveTo(44, 8, 120, 24);
      ctx.quadraticCurveTo(84, 52, 18, 42);
      ctx.closePath();
      ctx.fill();

      // Crisp feather central spine (rachis)
      ctx.strokeStyle = 'rgba(255,255,255,1)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(4, 38);
      ctx.quadraticCurveTo(58, 28, 118, 24);
      ctx.stroke();
      ctx.restore();
    });
  }

  private buildBrassShellTexture(): void {
    // Miniature gleaming brass bullet casing for floor bounce physics!
    this.makeCanvasTex('vfx_brass_shell', 24, 12, (ctx) => {
      ctx.save();
      ctx.fillStyle = '#d97706';
      ctx.fillRect(3, 2, 17, 8);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(4, 3, 15, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(6, 3, 11, 2);
      // Cartridge rim at base
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(1, 1, 3, 10);
      ctx.restore();
    });
  }

  private buildBulletCometTexture(): void {
    // Authentic DNF Hypersonic Revolver Magnum Bullet + Mach Shock Cone + Blazing Comet Tail pointing RIGHT!
    this.makeCanvasTex('vfx_bullet_comet', 256, 96, (ctx) => {
      const cy = 48;
      ctx.save();

      // Long fiery-cyan outer supersonic comet wake streaming left
      const wake = ctx.createLinearGradient(8, cy, 242, cy);
      wake.addColorStop(0, 'rgba(56,189,248,0)');
      wake.addColorStop(0.35, 'rgba(56,189,248,0.42)');
      wake.addColorStop(0.72, 'rgba(253,224,71,0.88)');
      wake.addColorStop(0.92, 'rgba(255,255,255,1)');
      wake.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = wake;
      ctx.beginPath();
      ctx.moveTo(8, cy);
      ctx.quadraticCurveTo(158, cy - 22, 242, cy);
      ctx.quadraticCurveTo(158, cy + 22, 8, cy);
      ctx.closePath();
      ctx.fill();

      // White-hot inner core streak
      const core = ctx.createLinearGradient(76, cy, 244, cy);
      core.addColorStop(0, 'rgba(255,255,255,0)');
      core.addColorStop(0.45, 'rgba(255,245,190,0.92)');
      core.addColorStop(0.88, 'rgba(255,255,255,1)');
      core.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.moveTo(76, cy);
      ctx.quadraticCurveTo(196, cy - 9, 244, cy);
      ctx.quadraticCurveTo(196, cy + 9, 76, cy);
      ctx.closePath();
      ctx.fill();

      // Two curved supersonic Mach shock-cone rings behind bullet nose!
      ctx.strokeStyle = 'rgba(224,242,254,0.92)';
      ctx.lineWidth = 3.2;
      ctx.shadowColor = 'rgba(56,189,248,0.95)';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.ellipse(212, cy, 10, 30, 0, -Math.PI * 0.65, Math.PI * 0.65);
      ctx.stroke();

      ctx.lineWidth = 2.2;
      ctx.strokeStyle = 'rgba(254,240,138,0.75)';
      ctx.beginPath();
      ctx.ellipse(174, cy, 8, 22, 0, -Math.PI * 0.58, Math.PI * 0.58);
      ctx.stroke();

      // Solid glowing silver-gold pointed bullet head on the tip
      ctx.shadowBlur = 12;
      ctx.shadowColor = 'rgba(253,224,71,1)';
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(212, cy - 6);
      ctx.lineTo(234, cy - 5);
      ctx.quadraticCurveTo(250, cy, 234, cy + 5);
      ctx.lineTo(212, cy + 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
  }

  private buildSakuraPetalTexture(): void {
    // Glowing hand-drawn sakura cherry blossom petal for Sword Empress (Blade)
    this.makeCanvasTex('vfx_sakura_petal', 64, 64, (ctx) => {
      ctx.save();
      ctx.translate(32, 32);
      ctx.shadowColor = 'rgba(255,180,220,0.95)';
      ctx.shadowBlur = 8;
      const g = ctx.createRadialGradient(0, -4, 2, 0, 0, 26);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.45, 'rgba(255,192,226,0.95)');
      g.addColorStop(1, 'rgba(244,114,182,0.55)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 22);
      ctx.bezierCurveTo(-20, 10, -22, -14, -4, -22);
      ctx.lineTo(0, -14); // classic sakura petal notch
      ctx.lineTo(4, -22);
      ctx.bezierCurveTo(22, -14, 20, 10, 0, 22);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
  }

  private buildImperialSwordTexture(): void {
    // Colossal vertical radiant silver-rose Imperial Greatsword pointing DOWN (for Blade 2nd Awakening)
    this.makeCanvasTex('vfx_imperial_sword', 128, 384, (ctx) => {
      const cx = 64;
      ctx.save();
      ctx.shadowColor = 'rgba(244,114,182,0.95)';
      ctx.shadowBlur = 18;
      // Soft crimson-rose energy aura around blade
      const aura = ctx.createLinearGradient(cx, 36, cx, 368);
      aura.addColorStop(0, 'rgba(255,255,255,0.2)');
      aura.addColorStop(0.5, 'rgba(244,114,182,0.58)');
      aura.addColorStop(1, 'rgba(255,255,255,0.95)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.moveTo(cx, 374);
      ctx.lineTo(cx - 26, 114);
      ctx.lineTo(cx + 26, 114);
      ctx.closePath();
      ctx.fill();
      // Razor-sharp white-hot greatsword blade
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(cx, 364);
      ctx.lineTo(cx - 14, 114);
      ctx.lineTo(cx + 14, 114);
      ctx.closePath();
      ctx.fill();
      // Ornate winged imperial crossguard + pommel
      ctx.fillStyle = 'rgba(254,240,138,0.98)';
      ctx.beginPath();
      ctx.moveTo(cx - 52, 104);
      ctx.quadraticCurveTo(cx, 128, cx + 52, 104);
      ctx.quadraticCurveTo(cx, 94, cx - 52, 104);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(cx - 5, 42, 10, 68);
      ctx.beginPath();
      ctx.arc(cx, 36, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  private buildArcaneSingularityTexture(): void {
    // Swirling cosmic black-hole nebula vortex for Mage 2nd Awakening
    this.makeCanvasTex('vfx_arcane_singularity', 256, 256, (ctx) => {
      const cx = 128;
      const cy = 128;
      ctx.save();
      const halo = ctx.createRadialGradient(cx, cy, 18, cx, cy, 122);
      halo.addColorStop(0, 'rgba(255,255,255,0.95)');
      halo.addColorStop(0.26, 'rgba(192,132,252,0.88)');
      halo.addColorStop(0.54, 'rgba(56,189,248,0.48)');
      halo.addColorStop(0.82, 'rgba(124,58,237,0.16)');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, 122, 0, Math.PI * 2);
      ctx.fill();
      // 6 spiral accretion arms
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.shadowColor = 'rgba(192,132,252,0.95)';
      ctx.shadowBlur = 10;
      for (let arm = 0; arm < 6; arm++) {
        ctx.lineWidth = arm % 2 === 0 ? 4 : 2.5;
        ctx.beginPath();
        const base = (arm * Math.PI * 2) / 6;
        for (let k = 0; k <= 24; k++) {
          const frac = k / 24;
          const r = 22 + frac * 92;
          const a = base + frac * 2.1;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      // Bright event-horizon ring
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(255,255,255,1)';
      ctx.beginPath();
      ctx.arc(cx, cy, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
  }

  private buildIceCrystalTexture(): void {
    // Sharp faceted diamond elemental crystal shard (ice / arcane / fire)
    this.makeCanvasTex('vfx_ice_crystal', 64, 96, (ctx) => {
      ctx.save();
      ctx.shadowColor = 'rgba(255,255,255,0.95)';
      ctx.shadowBlur = 10;
      const g = ctx.createLinearGradient(32, 6, 32, 90);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.5, 'rgba(224,242,254,0.95)');
      g.addColorStop(1, 'rgba(125,211,252,0.6)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(32, 6);
      ctx.lineTo(52, 42);
      ctx.lineTo(32, 90);
      ctx.lineTo(12, 42);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,1)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(32, 6);
      ctx.lineTo(32, 90);
      ctx.moveTo(12, 42);
      ctx.lineTo(52, 42);
      ctx.stroke();
      ctx.restore();
    });
  }

  private buildShadowMarkTexture(): void {
    // Crimson-emerald Assassin Death-Mark Execution Seal (locking onto enemies!)
    this.makeCanvasTex('vfx_shadow_mark', 192, 192, (ctx) => {
      const cx = 96;
      const cy = 96;
      ctx.save();
      ctx.shadowColor = 'rgba(244,63,94,0.95)';
      ctx.shadowBlur = 12;
      ctx.strokeStyle = 'rgba(255,255,255,0.96)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, 66, 0, Math.PI * 2);
      ctx.stroke();
      // Razor X execution cross extending outside the ring
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(cx - 82, cy - 82);
      ctx.lineTo(cx + 82, cy + 82);
      ctx.moveTo(cx + 82, cy - 82);
      ctx.lineTo(cx - 82, cy + 82);
      ctx.stroke();
      // 4 cardinal kunai fangs pointing inward
      ctx.fillStyle = 'rgba(255,255,255,1)';
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((i * Math.PI) / 2);
        ctx.beginPath();
        ctx.moveTo(0, -86);
        ctx.lineTo(9, -56);
        ctx.lineTo(0, -40);
        ctx.lineTo(-9, -56);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    });
  }

  private buildHolyWingTexture(): void {
    // Radiant 6-Wing Golden Seraph Aura (pair of luminous angel wings for Knight 2nd Awakening)
    this.makeCanvasTex('vfx_holy_wing', 384, 256, (ctx) => {
      const cx = 192;
      const cy = 148;
      ctx.save();
      ctx.shadowColor = 'rgba(253,224,71,0.95)';
      ctx.shadowBlur = 16;
      for (const side of [-1, 1]) {
        const tiers: Array<[number, number, number]> = [
          [-0.45, 168, 46],
          [-0.08, 152, 38],
          [0.32, 120, 30],
        ];
        for (const [ang, len, wid] of tiers) {
          ctx.save();
          ctx.translate(cx + side * 14, cy);
          ctx.scale(side, 1);
          ctx.rotate(ang);
          const lg = ctx.createLinearGradient(0, 0, len, 0);
          lg.addColorStop(0, 'rgba(255,255,255,0.95)');
          lg.addColorStop(0.5, 'rgba(254,240,138,0.88)');
          lg.addColorStop(1, 'rgba(251,191,36,0.12)');
          ctx.fillStyle = lg;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(len * 0.48, -wid, len, -wid * 0.25);
          ctx.quadraticCurveTo(len * 0.62, wid * 0.55, 0, wid * 0.22);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
      // Radiant holy halo crown above center
      ctx.strokeStyle = 'rgba(255,255,255,0.98)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(cx, 54, 46, 13, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
  }

  private buildJudgementHammerTexture(): void {
    // Colossal Radiant Golden Paladin Judgement Hammer / Sanctum War-Mace slamming DOWN!
    this.makeCanvasTex('vfx_judgement_hammer', 256, 384, (ctx) => {
      const cx = 128;
      ctx.save();
      ctx.shadowColor = 'rgba(251,191,36,0.98)';
      ctx.shadowBlur = 20;
      // Glowing shaft
      const shaft = ctx.createLinearGradient(cx - 10, 24, cx + 10, 24);
      shaft.addColorStop(0, 'rgba(251,191,36,0.75)');
      shaft.addColorStop(0.5, 'rgba(255,255,255,1)');
      shaft.addColorStop(1, 'rgba(251,191,36,0.75)');
      ctx.fillStyle = shaft;
      ctx.fillRect(cx - 10, 28, 20, 210);
      // Massive beveled golden warhammer head at bottom
      const head = ctx.createLinearGradient(cx - 104, 224, cx + 104, 344);
      head.addColorStop(0, 'rgba(253,224,71,0.95)');
      head.addColorStop(0.5, 'rgba(255,255,255,1)');
      head.addColorStop(1, 'rgba(245,158,11,0.95)');
      ctx.fillStyle = head;
      ctx.beginPath();
      ctx.moveTo(cx - 98, 226);
      ctx.lineTo(cx + 98, 226);
      ctx.lineTo(cx + 112, 276);
      ctx.lineTo(cx + 88, 336);
      ctx.lineTo(cx - 88, 336);
      ctx.lineTo(cx - 112, 276);
      ctx.closePath();
      ctx.fill();
      // Glowing radiant cross emblem embossed on hammer head
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 8, 242, 16, 76);
      ctx.fillRect(cx - 32, 268, 64, 16);
      ctx.restore();
    });
  }

  /** Spawn a dramatic tapered DNF crescent slash with additive bloom! */
  spawnSlashCrescent(opts: {
    x: number;
    y: number;
    facing: 1 | -1;
    color: number;
    scale?: number;
    angleDeg?: number;
    maxLife?: number;
    depth?: number;
  }): void {
    const scale = opts.scale ?? 0.9;
    const maxLife = opts.maxLife ?? 0.22;
    const depth = opts.depth ?? 915;

    // Colored bloom outer crescent
    const outer = this.scene.add
      .image(opts.x, opts.y, 'vfx_slash_crescent')
      .setFlipX(opts.facing < 0)
      .setAngle(opts.angleDeg ?? 0)
      .setTint(opts.color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(depth)
      .setAlpha(0.95)
      .setScale(scale * 0.72, scale * 0.72);
    this.bursts.push({
      spr: outer,
      startScaleX: scale * 0.72,
      startScaleY: scale * 0.72,
      endScaleX: scale * 1.28,
      endScaleY: scale * 1.15,
      startAlpha: 0.95,
      rotSpeed: opts.facing * 22,
      vx: opts.facing * 75,
      vy: 0,
      life: 0,
      maxLife,
    });

    // Pure white-hot inner edge
    const core = this.scene.add
      .image(opts.x + opts.facing * 6, opts.y, 'vfx_slash_crescent')
      .setFlipX(opts.facing < 0)
      .setAngle(opts.angleDeg ?? 0)
      .setTint(0xffffff)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(depth + 1)
      .setAlpha(0.92)
      .setScale(scale * 0.62, scale * 0.62);
    this.bursts.push({
      spr: core,
      startScaleX: scale * 0.62,
      startScaleY: scale * 0.62,
      endScaleX: scale * 1.08,
      endScaleY: scale * 0.98,
      startAlpha: 0.92,
      rotSpeed: opts.facing * 22,
      vx: opts.facing * 90,
      vy: 0,
      life: 0,
      maxLife: maxLife * 0.8,
    });
  }

  /** Spawn an ornate rotating arcane magic circle projected FLAT onto the 2.5D ground plane! */
  spawnGroundMagicCircle(opts: {
    x: number;
    y: number;
    color: number;
    scale?: number;
    maxLife?: number;
    rotSpeed?: number;
  }): void {
    const s = opts.scale ?? 1.4;
    // Perspective-squashed parent Container keeps the rotating inner circle 100% flat on the 2.5D floor!
    const container = this.scene.add.container(opts.x, opts.y).setScale(1, 0.36).setDepth(18);
    const spr = this.scene.add
      .image(0, 0, 'vfx_magic_circle')
      .setTint(opts.color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.92)
      .setScale(s * 0.45);
    container.add(spr);
    this.bursts.push({
      spr,
      container,
      startScaleX: s * 0.45,
      startScaleY: s * 0.45,
      endScaleX: s * 1.15,
      endScaleY: s * 1.15,
      startAlpha: 0.92,
      rotSpeed: opts.rotSpeed ?? 55,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: opts.maxLife ?? 0.95,
      holdRatio: 0.55,
    });
  }

  /** Spawn a lingering shattered ground fissure / elemental scorch crack decal! */
  spawnGroundCrack(x: number, y: number, color: number, scale = 1.0, maxLife = 1.6): void {
    const spr = this.scene.add
      .image(x, y, 'vfx_ground_crack')
      .setTint(color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(16)
      .setAlpha(0.88)
      .setScale(scale * 0.55, scale * 0.55);
    this.bursts.push({
      spr,
      startScaleX: scale * 0.65,
      startScaleY: scale * 0.65,
      endScaleX: scale * 1.12,
      endScaleY: scale * 1.12,
      startAlpha: 0.88,
      rotSpeed: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife,
      holdRatio: 0.5,
    });
  }

  /** Spawn a crisp anime 4-point starburst flash + additive bloom glow! */
  spawnImpactBurst(x: number, y: number, color: number, scale = 1.0, maxLife = 0.28): void {
    const glow = this.scene.add
      .image(x, y, 'vfx_soft_glow')
      .setTint(color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(920)
      .setAlpha(0.9)
      .setScale(scale * 0.55);
    this.bursts.push({
      spr: glow,
      startScaleX: scale * 0.55,
      startScaleY: scale * 0.55,
      endScaleX: scale * 1.75,
      endScaleY: scale * 1.75,
      startAlpha: 0.9,
      rotSpeed: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife,
    });

    const star = this.scene.add
      .image(x, y, 'vfx_star_burst')
      .setTint(0xffffff)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(922)
      .setAlpha(1)
      .setAngle(Math.random() * 45)
      .setScale(scale * 0.45);
    this.bursts.push({
      spr: star,
      startScaleX: scale * 0.45,
      startScaleY: scale * 0.45,
      endScaleX: scale * 1.35,
      endScaleY: scale * 1.35,
      startAlpha: 1,
      rotSpeed: 95,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: maxLife * 0.85,
    });
  }

  /** Spawn a massive additive plasma beam (used for Mage Solar Cannon / Sky Pillars / Assassin Execution Lines)! */
  spawnAdditiveBeam(opts: {
    x: number;
    y: number;
    angleDeg: number;
    length: number;
    thickness: number;
    color: number;
    maxLife?: number;
    originX?: number;
  }): void {
    const maxLife = opts.maxLife ?? 0.52;
    const scaleX = opts.length / 256;
    const scaleY = opts.thickness / 64;
    const originX = opts.originX ?? 0;

    const outer = this.scene.add
      .image(opts.x, opts.y, 'vfx_beam_strip')
      .setOrigin(originX, 0.5)
      .setAngle(opts.angleDeg)
      .setTint(opts.color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(916)
      .setAlpha(0.95)
      .setScale(scaleX, scaleY * 1.45);
    this.bursts.push({
      spr: outer,
      startScaleX: scaleX,
      startScaleY: scaleY * 1.5,
      endScaleX: scaleX * 1.04,
      endScaleY: scaleY * 0.25,
      startAlpha: 0.95,
      rotSpeed: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife,
      holdRatio: 0.35,
    });

    const core = this.scene.add
      .image(opts.x, opts.y, 'vfx_beam_strip')
      .setOrigin(originX, 0.5)
      .setAngle(opts.angleDeg)
      .setTint(0xffffff)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(918)
      .setAlpha(1)
      .setScale(scaleX, scaleY * 0.58);
    this.bursts.push({
      spr: core,
      startScaleX: scaleX,
      startScaleY: scaleY * 0.62,
      endScaleX: scaleX * 1.02,
      endScaleY: scaleY * 0.08,
      startAlpha: 1,
      rotSpeed: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: maxLife * 0.85,
      holdRatio: 0.3,
    });
  }

  /** Authentic DNF Revolver Muzzle Detonation Burst (multi-petal flame + supersonic shock cone)! */
  spawnMuzzleFlash(opts: {
    x: number;
    y: number;
    facing: 1 | -1;
    scale?: number;
    angleDeg?: number;
    color?: number;
    maxLife?: number;
  }): void {
    const s = opts.scale ?? 0.56;
    const maxLife = opts.maxLife ?? 0.14;
    const spr = this.scene.add
      .image(opts.x, opts.y, 'vfx_muzzle_burst')
      .setOrigin(0.18, 0.5)
      .setFlipX(opts.facing < 0)
      .setAngle(opts.angleDeg ?? 0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(924)
      .setAlpha(1)
      .setScale(s * 0.72, s * 0.85);
    if (opts.color) spr.setTint(opts.color);
    this.bursts.push({
      spr,
      startScaleX: s * 0.72,
      startScaleY: s * 0.85,
      endScaleX: s * 1.25,
      endScaleY: s * 1.05,
      startAlpha: 1,
      rotSpeed: 0,
      vx: opts.facing * 45,
      vy: 0,
      life: 0,
      maxLife,
      holdRatio: 0.2,
    });
  }

  /** Authentic DNF Headshot Crimson-Orange Piercing Exit-Wound Cone blasting out the back of a hit enemy! */
  spawnExitBlast(x: number, y: number, facing: 1 | -1, scale = 0.65, color = 0xff6b35): void {
    const spr = this.scene.add
      .image(x + facing * 12, y, 'vfx_exit_blast')
      .setOrigin(0.1, 0.5)
      .setFlipX(facing < 0)
      .setTint(color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(923)
      .setAlpha(0.98)
      .setScale(scale * 0.6, scale * 0.75);
    this.bursts.push({
      spr,
      startScaleX: scale * 0.6,
      startScaleY: scale * 0.75,
      endScaleX: scale * 1.38,
      endScaleY: scale * 1.12,
      startAlpha: 0.98,
      rotSpeed: 0,
      vx: facing * 130,
      vy: 0,
      life: 0,
      maxLife: 0.22,
      holdRatio: 0.18,
    });
  }

  /** Authentic DNF Multi-Headshot / Death-by-Revolver Tactical Sniper Crosshair Lock-On! */
  spawnHeadshotReticle(x: number, y: number, scale = 0.52, color = 0xf43f5e, maxLife = 0.42): void {
    const spr = this.scene.add
      .image(x, y, 'vfx_headshot_reticle')
      .setTint(color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(930)
      .setAlpha(0.98)
      .setAngle(-35)
      .setScale(scale * 1.65);
    this.bursts.push({
      spr,
      startScaleX: scale * 1.65,
      startScaleY: scale * 1.65,
      endScaleX: scale * 0.88,
      endScaleY: scale * 0.88,
      startAlpha: 0.98,
      rotSpeed: 120,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife,
      holdRatio: 0.55,
    });
  }

  /** Authentic DNF 6-Chamber Revolver Cylinder Emblem spinning behind Ranger! */
  spawnRevolverCylinder(x: number, y: number, scale = 0.85, color = 0xfbbf24, maxLife = 0.65): void {
    const spr = this.scene.add
      .image(x, y, 'vfx_revolver_cylinder')
      .setTint(color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(19)
      .setAlpha(0.9)
      .setScale(scale * 0.55);
    this.bursts.push({
      spr,
      startScaleX: scale * 0.55,
      startScaleY: scale * 0.55,
      endScaleX: scale * 1.2,
      endScaleY: scale * 1.2,
      startAlpha: 0.9,
      rotSpeed: 210,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife,
      holdRatio: 0.45,
    });
  }

  /** Spawn hypersonic bullet comet streak along any angle (for Wild Shot / Scud Genocide / Multi-Headshot)! */
  spawnBulletStreak(opts: {
    x: number;
    y: number;
    angleDeg: number;
    speed?: number;
    scaleX?: number;
    scaleY?: number;
    color?: number;
    maxLife?: number;
  }): void {
    const rad = (opts.angleDeg * Math.PI) / 180;
    const spd = opts.speed ?? 1250;
    const sx = opts.scaleX ?? 0.95;
    const sy = opts.scaleY ?? 0.65;
    const spr = this.scene.add
      .image(opts.x, opts.y, 'vfx_bullet_comet')
      .setOrigin(0.85, 0.5)
      .setAngle(opts.angleDeg)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(921)
      .setAlpha(0.98)
      .setScale(sx * 0.75, sy);
    if (opts.color) spr.setTint(opts.color);
    this.bursts.push({
      spr,
      startScaleX: sx * 0.75,
      startScaleY: sy,
      endScaleX: sx * 1.35,
      endScaleY: sy * 0.75,
      startAlpha: 0.98,
      rotSpeed: 0,
      vx: Math.cos(rad) * spd,
      vy: Math.sin(rad) * spd,
      life: 0,
      maxLife: opts.maxLife ?? 0.22,
      holdRatio: 0.45,
    });
  }

  /** Authentic DNF Physics-Bouncing Golden Brass Shell Casings clattering on the dungeon floor! */
  spawnShellCasings(x: number, y: number, groundY: number, facing: 1 | -1, count = 2): void {
    for (let i = 0; i < count; i++) {
      if (this.shells.length > 90) break;
      const spr = this.scene.add
        .image(x + (Math.random() - 0.5) * 10, y + (Math.random() - 0.5) * 8, 'vfx_brass_shell')
        .setDepth(910)
        .setScale(0.65 + Math.random() * 0.25)
        .setAngle(Math.random() * 360);
      this.shells.push({
        spr,
        vx: -facing * (65 + Math.random() * 115) + (Math.random() - 0.5) * 40,
        vy: -(165 + Math.random() * 125),
        groundY: groundY + (Math.random() - 0.5) * 14,
        rotSpeed: (Math.random() < 0.5 ? -1 : 1) * (420 + Math.random() * 360),
        bounces: 0,
        life: 0,
        maxLife: 1.05 + Math.random() * 0.5,
      });
    }
  }

  /** Authentic DNF Seventh Flow / Raven swirling glowing crow feathers! */
  emitRavenFeathers(opts: {
    x: number;
    y: number;
    count: number;
    colors: number[];
    spreadX?: number;
    spreadY?: number;
  }): void {
    for (let i = 0; i < opts.count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 240;
      const sc = 0.28 + Math.random() * 0.34;
      const spr = this.scene.add
        .image(
          opts.x + (Math.random() - 0.5) * (opts.spreadX ?? 80),
          opts.y + (Math.random() - 0.5) * (opts.spreadY ?? 60),
          'vfx_raven_feather',
        )
        .setTint(opts.colors[i % opts.colors.length])
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(927)
        .setAlpha(0.96)
        .setAngle(Math.random() * 360)
        .setScale(sc);
      this.particles.push({
        spr,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        gravity: 75,
        drag: 0.93,
        startScale: sc,
        endScale: sc * 0.55,
        startAlpha: 0.96,
        rotSpeed: (Math.random() - 0.5) * 280,
        life: 0,
        maxLife: 0.52 + Math.random() * 0.45,
      });
    }
  }

  /** Sword Empress (Blade): Swirling glowing sakura cherry-blossom petals! */
  emitSakuraPetals(opts: {
    x: number;
    y: number;
    count: number;
    colors?: number[];
    spreadX?: number;
    spreadY?: number;
  }): void {
    const palette = opts.colors ?? [0xf472b6, 0xfbcfe8, 0xf43f5e, 0xffffff];
    for (let i = 0; i < opts.count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 75 + Math.random() * 230;
      const sc = 0.28 + Math.random() * 0.34;
      const spr = this.scene.add
        .image(
          opts.x + (Math.random() - 0.5) * (opts.spreadX ?? 120),
          opts.y + (Math.random() - 0.5) * (opts.spreadY ?? 80),
          'vfx_sakura_petal',
        )
        .setTint(palette[i % palette.length])
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(928)
        .setAlpha(0.95)
        .setAngle(Math.random() * 360)
        .setScale(sc);
      this.particles.push({
        spr,
        vx: Math.cos(ang) * spd + 35,
        vy: Math.sin(ang) * spd - 65,
        gravity: 58,
        drag: 0.94,
        startScale: sc,
        endScale: sc * 0.45,
        startAlpha: 0.95,
        rotSpeed: (Math.random() - 0.5) * 320,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.55,
      });
    }
  }

  /** Sword Empress (Blade) 2nd Awakening: Colossal descending Imperial Greatsword dropping from sky! */
  spawnImperialSwordDrop(x: number, groundY: number, color = 0xf472b6, scale = 1.0, maxLife = 0.72): void {
    const spr = this.scene.add
      .image(x, groundY - 260, 'vfx_imperial_sword')
      .setOrigin(0.5, 0.95)
      .setTint(color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(924)
      .setAlpha(0.98)
      .setAngle((Math.random() - 0.5) * 14)
      .setScale(scale * 0.85, scale * 1.15);
    this.bursts.push({
      spr,
      startScaleX: scale * 0.85,
      startScaleY: scale * 1.15,
      endScaleX: scale * 1.08,
      endScaleY: scale * 0.96,
      startAlpha: 0.98,
      rotSpeed: 0,
      vx: 0,
      vy: 780,
      life: 0,
      maxLife: 0.24,
      holdRatio: 0.9,
    });
    // Planted glowing after-blade impaled into ground
    this.scene.time.delayedCall(210, () => {
      if (!this.scene.sys.isActive()) return;
      const planted = this.scene.add
        .image(x, groundY + 4, 'vfx_imperial_sword')
        .setOrigin(0.5, 0.96)
        .setTint(color)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(922)
        .setAlpha(0.96)
        .setScale(scale * 1.05);
      this.bursts.push({
        spr: planted,
        startScaleX: scale * 1.05,
        startScaleY: scale * 1.05,
        endScaleX: scale * 1.18,
        endScaleY: scale * 0.92,
        startAlpha: 0.96,
        rotSpeed: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife,
        holdRatio: 0.45,
      });
      this.spawnGroundCrack(x, groundY + 4, color, 0.95 * scale, 1.3);
      this.spawnImpactBurst(x, groundY - 12, 0xfbcfe8, 1.45 * scale, 0.28);
    });
  }

  /** Astral Mage 2nd Awakening: Collapsing cosmic nebula black-hole singularity! */
  spawnArcaneSingularity(x: number, y: number, scale = 1.6, color = 0xc084fc, maxLife = 1.45): void {
    const spr = this.scene.add
      .image(x, y, 'vfx_arcane_singularity')
      .setTint(color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(920)
      .setAlpha(0.96)
      .setScale(scale * 0.28);
    this.bursts.push({
      spr,
      startScaleX: scale * 0.28,
      startScaleY: scale * 0.28,
      endScaleX: scale * 1.38,
      endScaleY: scale * 1.38,
      startAlpha: 0.96,
      rotSpeed: 145,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife,
      holdRatio: 0.62,
    });
  }

  /** Astral Mage: Burst of sharp glowing elemental crystals (ice / arcane / fire / thunder)! */
  emitArcaneCrystals(opts: {
    x: number;
    y: number;
    count: number;
    colors?: number[];
    spreadX?: number;
    spreadY?: number;
  }): void {
    const palette = opts.colors ?? [0x38bdf8, 0xc084fc, 0xfde047, 0xf97316, 0xffffff];
    for (let i = 0; i < opts.count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 110 + Math.random() * 280;
      const sc = 0.24 + Math.random() * 0.3;
      const spr = this.scene.add
        .image(
          opts.x + (Math.random() - 0.5) * (opts.spreadX ?? 100),
          opts.y + (Math.random() - 0.5) * (opts.spreadY ?? 70),
          'vfx_ice_crystal',
        )
        .setTint(palette[i % palette.length])
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(926)
        .setAlpha(0.96)
        .setAngle(Math.random() * 360)
        .setScale(sc);
      this.particles.push({
        spr,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        gravity: 210,
        drag: 0.94,
        startScale: sc,
        endScale: sc * 0.2,
        startAlpha: 0.96,
        rotSpeed: (Math.random() - 0.5) * 340,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.4,
      });
    }
  }

  /** Shadow Assassin: Crimson-emerald Death-Mark Execution Seal snapping onto a marked target! */
  spawnShadowDeathMark(x: number, y: number, scale = 0.72, color = 0xf43f5e, maxLife = 0.62): void {
    const spr = this.scene.add
      .image(x, y, 'vfx_shadow_mark')
      .setTint(color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(931)
      .setAlpha(0.98)
      .setAngle(-40)
      .setScale(scale * 1.75);
    this.bursts.push({
      spr,
      startScaleX: scale * 1.75,
      startScaleY: scale * 1.75,
      endScaleX: scale * 0.9,
      endScaleY: scale * 0.9,
      startAlpha: 0.98,
      rotSpeed: 95,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife,
      holdRatio: 0.52,
    });
  }

  /** Silver Paladin (Knight) 2nd Awakening: Giant radiant 6-wing seraph aura unfurling behind hero! */
  spawnHolyWings(x: number, y: number, scale = 1.35, color = 0xfde047, maxLife = 1.4): void {
    const spr = this.scene.add
      .image(x, y, 'vfx_holy_wing')
      .setTint(color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(17)
      .setAlpha(0.96)
      .setScale(scale * 0.35, scale * 0.35);
    this.bursts.push({
      spr,
      startScaleX: scale * 0.35,
      startScaleY: scale * 0.35,
      endScaleX: scale * 1.28,
      endScaleY: scale * 1.18,
      startAlpha: 0.96,
      rotSpeed: 0,
      vx: 0,
      vy: -22,
      life: 0,
      maxLife,
      holdRatio: 0.58,
    });
  }

  /** Silver Paladin (Knight) 2nd Awakening: Colossal descending Golden Judgement Hammer slam! */
  spawnJudgementHammer(x: number, groundY: number, scale = 1.28, color = 0xfbbf24): void {
    const drop = this.scene.add
      .image(x, groundY - 360, 'vfx_judgement_hammer')
      .setOrigin(0.5, 0.9)
      .setTint(color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(928)
      .setAlpha(0.98)
      .setScale(scale * 0.9, scale * 1.15);
    this.bursts.push({
      spr: drop,
      startScaleX: scale * 0.9,
      startScaleY: scale * 1.15,
      endScaleX: scale * 1.15,
      endScaleY: scale * 1.0,
      startAlpha: 0.98,
      rotSpeed: 0,
      vx: 0,
      vy: 1320,
      life: 0,
      maxLife: 0.28,
      holdRatio: 0.92,
    });
    this.scene.time.delayedCall(260, () => {
      if (!this.scene.sys.isActive()) return;
      const slam = this.scene.add
        .image(x, groundY + 8, 'vfx_judgement_hammer')
        .setOrigin(0.5, 0.92)
        .setTint(0xfef08a)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(926)
        .setAlpha(1)
        .setScale(scale * 1.18);
      this.bursts.push({
        spr: slam,
        startScaleX: scale * 1.18,
        startScaleY: scale * 1.18,
        endScaleX: scale * 1.32,
        endScaleY: scale * 1.04,
        startAlpha: 1,
        rotSpeed: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 0.78,
        holdRatio: 0.45,
      });
      this.spawnGroundCrack(x, groundY + 6, 0xfbbf24, 2.35, 2.4);
      this.spawnImpactBurst(x, groundY - 24, 0xfef08a, 2.85, 0.46);
    });
  }

  /** Emit a rich fountain/burst of additive glowing particles (embers, frost shards, magic motes, sparks)! */
  emitParticles(opts: {
    x: number;
    y: number;
    count: number;
    colors: number[];
    speedMin?: number;
    speedMax?: number;
    spreadX?: number;
    spreadY?: number;
    gravity?: number;
    scaleMin?: number;
    scaleMax?: number;
    lifeMin?: number;
    lifeMax?: number;
    texture?: 'vfx_soft_glow' | 'vfx_star_burst';
    biasVy?: number;
  }): void {
    const tex = opts.texture ?? 'vfx_soft_glow';
    const spdMin = opts.speedMin ?? 80;
    const spdMax = opts.speedMax ?? 280;
    const scMin = opts.scaleMin ?? 0.14;
    const scMax = opts.scaleMax ?? 0.36;
    const lMin = opts.lifeMin ?? 0.32;
    const lMax = opts.lifeMax ?? 0.72;

    for (let i = 0; i < opts.count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = spdMin + Math.random() * (spdMax - spdMin);
      const px = opts.x + (Math.random() - 0.5) * (opts.spreadX ?? 24);
      const py = opts.y + (Math.random() - 0.5) * (opts.spreadY ?? 24);
      const col = opts.colors[i % opts.colors.length];
      const sc = scMin + Math.random() * (scMax - scMin);
      const spr = this.scene.add
        .image(px, py, tex)
        .setTint(col)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(925)
        .setAlpha(0.95)
        .setScale(sc);

      this.particles.push({
        spr,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd + (opts.biasVy ?? -60),
        gravity: opts.gravity ?? 260,
        drag: 0.94,
        startScale: sc,
        endScale: sc * 0.12,
        startAlpha: 0.95,
        rotSpeed: (Math.random() - 0.5) * 260,
        life: 0,
        maxLife: lMin + Math.random() * (lMax - lMin),
      });
    }
  }

  update(dt: number): void {
    const nextBursts: SpriteBurst[] = [];
    for (const b of this.bursts) {
      b.life += dt;
      if (b.life >= b.maxLife) {
        if (b.container) b.container.destroy(true);
        else b.spr.destroy();
        continue;
      }
      const t = b.life / b.maxLife;
      const easeOut = 1 - Math.pow(1 - t, 3);
      const hold = b.holdRatio ?? 0;
      const fadeT = t <= hold ? 0 : (t - hold) / Math.max(0.01, 1 - hold);
      if (b.container) {
        b.container.x += b.vx * dt;
        b.container.y += b.vy * dt;
      } else {
        b.spr.x += b.vx * dt;
        b.spr.y += b.vy * dt;
      }
      b.spr.angle += b.rotSpeed * dt;
      b.spr.setScale(
        b.startScaleX + (b.endScaleX - b.startScaleX) * easeOut,
        b.startScaleY + (b.endScaleY - b.startScaleY) * easeOut,
      );
      b.spr.setAlpha(b.startAlpha * (1 - fadeT * fadeT));
      nextBursts.push(b);
    }
    this.bursts = nextBursts;

    const nextParticles: AdditiveParticle[] = [];
    for (const p of this.particles) {
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.spr.destroy();
        continue;
      }
      const t = p.life / p.maxLife;
      p.vy += p.gravity * dt;
      const damp = Math.pow(p.drag, dt * 60);
      p.vx *= damp;
      p.vy *= damp;
      p.spr.x += p.vx * dt;
      p.spr.y += p.vy * dt;
      p.spr.angle += p.rotSpeed * dt;
      const sc = p.startScale + (p.endScale - p.startScale) * t;
      p.spr.setScale(sc);
      p.spr.setAlpha(p.startAlpha * (1 - t * t));
      nextParticles.push(p);
    }
    this.particles = nextParticles;

    // Physics-bouncing brass shell casings!
    const nextShells: ShellCasing[] = [];
    for (const sh of this.shells) {
      sh.life += dt;
      if (sh.life >= sh.maxLife) {
        sh.spr.destroy();
        continue;
      }
      sh.vy += 880 * dt;
      sh.spr.x += sh.vx * dt;
      sh.spr.y += sh.vy * dt;
      sh.spr.angle += sh.rotSpeed * dt;
      if (sh.spr.y >= sh.groundY && sh.vy > 0) {
        sh.spr.y = sh.groundY;
        if (sh.bounces < 2) {
          sh.vy = -sh.vy * 0.44;
          sh.vx *= 0.62;
          sh.rotSpeed *= 0.55;
          sh.bounces += 1;
        } else {
          sh.vy = 0;
          sh.vx *= 0.72;
          sh.rotSpeed = 0;
        }
      }
      const fadeStart = sh.maxLife * 0.65;
      if (sh.life > fadeStart) {
        sh.spr.setAlpha(Math.max(0, 1 - (sh.life - fadeStart) / (sh.maxLife - fadeStart)));
      }
      nextShells.push(sh);
    }
    this.shells = nextShells;
  }

  clear(): void {
    for (const b of this.bursts) {
      if (b.container) b.container.destroy(true);
      else b.spr.destroy();
    }
    for (const p of this.particles) p.spr.destroy();
    for (const sh of this.shells) sh.spr.destroy();
    this.bursts = [];
    this.particles = [];
    this.shells = [];
  }
}
