import Phaser from 'phaser';

export default class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload(): void {
    const { width, height } = this.scale;
    const cx = width * 0.5;
    const cy = height * 0.5;

    // Dark-fantasy boot loading bar
    const bg = this.add.rectangle(cx, cy, width, height, 0x0b0a14, 1);
    const title = this.add
      .text(cx, cy - 58, '安息镇物语 · 裂空圣剑', {
        fontFamily: 'system-ui, "Microsoft YaHei", sans-serif',
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#fef3c7',
      })
      .setOrigin(0.5);

    const barW = 420;
    const barH = 14;
    const frame = this.add.rectangle(cx, cy, barW + 6, barH + 6, 0x1e1b2e, 0.95).setStrokeStyle(2, 0xd4af37, 0.8);
    const fill = this.add.rectangle(cx - barW * 0.5, cy, 4, barH, 0xf59e0b, 1).setOrigin(0, 0.5);
    const pctText = this.add
      .text(cx, cy + 28, '正在唤醒安息镇 · 0%', {
        fontFamily: 'system-ui, "Microsoft YaHei", sans-serif',
        fontSize: '14px',
        color: '#cbd5e1',
      })
      .setOrigin(0.5);

    this.load.on('progress', (val: number) => {
      fill.width = Math.max(4, Math.round(barW * val));
      pctText.setText(`正在唤醒安息镇 · ${Math.round(val * 100)}%`);
    });

    this.load.once('complete', () => {
      bg.destroy();
      title.destroy();
      frame.destroy();
      fill.destroy();
      pctText.destroy();
    });

    // Core Town background (WebP, ~393 KB) — Dungeon backgrounds & bosses are lazy-loaded on demand!
    this.load.image('bg_town', './assets/bg/town_bg.webp');

    // Knight sprites
    this.load.image('hero_idle', './assets/sprites/hero_idle.png');
    this.load.image('hero_attack', './assets/sprites/hero_attack.png');
    this.load.image('hero_walk_0', './assets/sprites/hero_walk_0.png');
    this.load.image('hero_walk_1', './assets/sprites/hero_walk_1.png');
    this.load.image('hero_walk_2', './assets/sprites/hero_walk_2.png');
    this.load.image('hero_walk_3', './assets/sprites/hero_walk_3.png');
    this.load.image('hero_atk_1', './assets/sprites/hero_atk_1.png');
    this.load.image('hero_atk_2', './assets/sprites/hero_atk_2.png');
    this.load.image('hero_atk_3', './assets/sprites/hero_atk_3.png');
    this.load.image('hero_guard', './assets/sprites/hero_guard.png');

    // Mage sprites
    this.load.image('mage_idle', './assets/sprites/mage_idle.png');
    this.load.image('mage_walk_0', './assets/sprites/mage_walk_0.png');
    this.load.image('mage_walk_1', './assets/sprites/mage_walk_1.png');
    this.load.image('mage_walk_2', './assets/sprites/mage_walk_2.png');
    this.load.image('mage_walk_3', './assets/sprites/mage_walk_3.png');
    this.load.image('mage_cast', './assets/sprites/mage_cast.png');

    // Blade (Imperial Female Swordsman) sprites — full 4-frame walk + 2-stage slash!
    this.load.image('blade_idle', './assets/sprites/blade_idle.png');
    this.load.image('blade_walk_0', './assets/sprites/blade_walk_0.png');
    this.load.image('blade_walk_1', './assets/sprites/blade_walk_1.png');
    this.load.image('blade_walk_2', './assets/sprites/blade_walk_2.png');
    this.load.image('blade_walk_3', './assets/sprites/blade_walk_3.png');
    this.load.image('blade_attack', './assets/sprites/blade_attack.png');
    this.load.image('blade_atk_2', './assets/sprites/blade_atk_2.png');
    this.load.image('blade_atk_3', './assets/sprites/blade_atk_3.png');

    // Abyss Party Demonic Monolith Pillar & DNF 3x3 Runic Stone Archway Portals
    this.load.image('abyss_pillar', './assets/sprites/abyss_pillar.png');
    this.load.image('portal_gate_rune', './assets/sprites/portal_gate_rune.png');
    this.load.image('portal_gate_boss', './assets/sprites/portal_gate_boss.png');

    // Assassin sprites
    this.load.image('assassin_idle', './assets/sprites/assassin_idle.png');
    this.load.image('assassin_walk_0', './assets/sprites/assassin_walk_0.png');
    this.load.image('assassin_walk_1', './assets/sprites/assassin_walk_1.png');
    this.load.image('assassin_walk_2', './assets/sprites/assassin_walk_2.png');
    this.load.image('assassin_walk_3', './assets/sprites/assassin_walk_3.png');
    this.load.image('assassin_atk', './assets/sprites/assassin_atk.png');

    // Gunner (Silver-Wing Ranger) sprites
    this.load.image('gunner_idle', './assets/sprites/gunner_idle.png');
    this.load.image('gunner_walk_0', './assets/sprites/gunner_walk_0.png');
    this.load.image('gunner_walk_1', './assets/sprites/gunner_walk_1.png');
    this.load.image('gunner_walk_2', './assets/sprites/gunner_walk_2.png');
    this.load.image('gunner_walk_3', './assets/sprites/gunner_walk_3.png');
    this.load.image('gunner_attack', './assets/sprites/gunner_attack.png');

    // Raid Void Energy Orb
    this.load.image('void_orb', './assets/sprites/void_orb.png');

    // Town NPCs
    this.load.image('npc_alchemist', './assets/sprites/npc_alchemist.png');
    this.load.image('npc_blacksmith', './assets/sprites/npc_blacksmith.png');
    this.load.image('npc_merchant', './assets/sprites/npc_merchant.png');

    // Common dungeon minions
    this.load.image('enemy_goblin', './assets/sprites/enemy_goblin.png');
    this.load.image('goblin_walk_0', './assets/sprites/goblin_walk_0.png');
    this.load.image('goblin_walk_1', './assets/sprites/goblin_walk_1.png');
    this.load.image('goblin_windup', './assets/sprites/goblin_windup.png');
    this.load.image('goblin_attack', './assets/sprites/goblin_attack.png');

    this.load.image('enemy_knight', './assets/sprites/enemy_knight.png');
    this.load.image('knight_walk_0', './assets/sprites/knight_walk_0.png');
    this.load.image('knight_walk_1', './assets/sprites/knight_walk_1.png');
    this.load.image('knight_windup', './assets/sprites/knight_windup.png');
    this.load.image('knight_attack', './assets/sprites/knight_attack.png');
  }

  create(): void {
    this.scene.start('play');
  }
}
