import Phaser from 'phaser';

interface ActiveAfterimage {
  img: Phaser.GameObjects.Image;
  life: number;
  maxLife: number;
}

interface ActiveFloatText {
  text: Phaser.GameObjects.Text;
  vy: number;
  life: number;
  maxLife: number;
}

/**
 * Lightweight array object pools for high-frequency combat afterimages and floating numbers.
 * Prevents per-hit Phaser GameObject allocation & GC spikes during dense combo bursts.
 */
export class CombatVfxPools {
  private scene: Phaser.Scene;
  private activeAfterimages: ActiveAfterimage[] = [];
  private freeAfterimages: Phaser.GameObjects.Image[] = [];

  private activeFloatTexts: ActiveFloatText[] = [];
  private freeFloatTexts: Phaser.GameObjects.Text[] = [];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  spawnAfterimage(
    textureKey: string,
    x: number,
    y: number,
    scaleX: number,
    scaleY: number,
    flipX: boolean,
    tint: number,
    depth: number,
    maxLife = 0.24,
  ): void {
    if (this.activeAfterimages.length >= 28) return;
    let img = this.freeAfterimages.pop();
    if (!img) {
      img = this.scene.add.image(x, y, textureKey);
    } else {
      img.setTexture(textureKey).setPosition(x, y).setVisible(true).setActive(true);
    }
    img
      .setOrigin(0.5, 0.92)
      .setScale(scaleX, scaleY)
      .setFlipX(flipX)
      .setTint(tint)
      .setAlpha(0.55)
      .setDepth(depth);
    this.activeAfterimages.push({ img, life: maxLife, maxLife });
  }

  spawnFloatText(
    x: number,
    y: number,
    content: string,
    color: string,
    fontSize: number,
    depth = 9200,
    maxLife = 0.78,
  ): void {
    if (this.activeFloatTexts.length >= 42) {
      const oldest = this.activeFloatTexts.shift()!;
      oldest.text.setVisible(false).setActive(false);
      this.freeFloatTexts.push(oldest.text);
    }
    let text = this.freeFloatTexts.pop();
    if (!text) {
      text = this.scene.add
        .text(x, y, content, {
          fontFamily: '"Segoe UI", "Microsoft YaHei", sans-serif',
          fontSize: `${fontSize}px`,
          fontStyle: 'bold',
          color,
          stroke: '#09090b',
          strokeThickness: 4,
        })
        .setOrigin(0.5);
    } else {
      text
        .setPosition(x, y)
        .setText(content)
        .setFontSize(fontSize)
        .setColor(color)
        .setAlpha(1)
        .setScale(1)
        .setVisible(true)
        .setActive(true);
    }
    text.setDepth(depth);
    this.activeFloatTexts.push({ text, vy: -54, life: maxLife, maxLife });
  }

  update(dt: number): void {
    for (let i = this.activeAfterimages.length - 1; i >= 0; i--) {
      const a = this.activeAfterimages[i];
      a.life -= dt;
      if (a.life <= 0) {
        a.img.setVisible(false).setActive(false);
        this.freeAfterimages.push(a.img);
        this.activeAfterimages.splice(i, 1);
      } else {
        a.img.setAlpha((a.life / a.maxLife) * 0.52);
      }
    }

    for (let i = this.activeFloatTexts.length - 1; i >= 0; i--) {
      const ft = this.activeFloatTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.text.setVisible(false).setActive(false);
        this.freeFloatTexts.push(ft.text);
        this.activeFloatTexts.splice(i, 1);
      } else {
        ft.text.y += ft.vy * dt;
        ft.vy *= Math.pow(0.28, dt);
        const t = ft.life / ft.maxLife;
        ft.text.setAlpha(t < 0.35 ? t / 0.35 : 1);
      }
    }
  }

  clearActive(): void {
    for (const a of this.activeAfterimages) {
      a.img.setVisible(false).setActive(false);
      this.freeAfterimages.push(a.img);
    }
    this.activeAfterimages = [];

    for (const ft of this.activeFloatTexts) {
      ft.text.setVisible(false).setActive(false);
      this.freeFloatTexts.push(ft.text);
    }
    this.activeFloatTexts = [];
  }
}
