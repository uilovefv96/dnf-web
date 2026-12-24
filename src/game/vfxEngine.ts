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

/**
 * DNF-grade Additive-Blended Texture VFX Engine.
 * Generates high-resolution soft-bloom, tapered crescent slash, ornate arcane rune circle,
 * ground shatter fissure, lens starburst, and plasma beam textures procedurally onto Canvas2D
 * and composites them in Phaser.BlendModes.ADD so overlapping layers naturally bloom into
 * incandescent white-hot cores!
 */
export class DnfVfxEngine {
  private scene: Phaser.Scene;
  private particles: AdditiveParticle[] = [];
  private bursts: SpriteBurst[] = [];
  private static texturesReady = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.ensureProceduralTextures();
  }

  private ensureProceduralTextures(): void {
    if (DnfVfxEngine.texturesReady && this.scene.textures.exists('vfx_soft_glow')) return;
    DnfVfxEngine.texturesReady = true;

    this.buildSoftGlowTexture();
    this.buildStarBurstTexture();
    this.buildSlashCrescentTexture();
    this.buildMagicCircleTexture();
    this.buildGroundCrackTexture();
    this.buildBeamStripTexture();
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
  }

  clear(): void {
    for (const b of this.bursts) {
      if (b.container) b.container.destroy(true);
      else b.spr.destroy();
    }
    for (const p of this.particles) p.spr.destroy();
    this.bursts = [];
    this.particles = [];
  }
}
