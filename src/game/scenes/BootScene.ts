import Phaser from 'phaser';

export default class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload(): void {
    this.load.image('bg_town', './assets/bg/town_bg.png');
    this.load.image('bg_wilds', './assets/bg/wilds_bg.png');
    this.load.image('bg_sanctum', './assets/bg/sanctum_bg.png');
    this.load.image('bg_crypt', './assets/bg/crypt_bg.png');
    this.load.image('bg_volcano', './assets/bg/volcano_bg.png');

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

    this.load.image('mage_idle', './assets/sprites/mage_idle.png');
    this.load.image('mage_walk_0', './assets/sprites/mage_walk_0.png');
    this.load.image('mage_walk_1', './assets/sprites/mage_walk_1.png');
    this.load.image('mage_walk_2', './assets/sprites/mage_walk_2.png');
    this.load.image('mage_walk_3', './assets/sprites/mage_walk_3.png');
    this.load.image('mage_cast', './assets/sprites/mage_cast.png');

    this.load.image('assassin_idle', './assets/sprites/assassin_idle.png');
    this.load.image('assassin_walk_0', './assets/sprites/assassin_walk_0.png');
    this.load.image('assassin_walk_1', './assets/sprites/assassin_walk_1.png');
    this.load.image('assassin_walk_2', './assets/sprites/assassin_walk_2.png');
    this.load.image('assassin_walk_3', './assets/sprites/assassin_walk_3.png');
    this.load.image('assassin_atk', './assets/sprites/assassin_atk.png');

    this.load.image('npc_alchemist', './assets/sprites/npc_alchemist.png');
    this.load.image('npc_blacksmith', './assets/sprites/npc_blacksmith.png');
    this.load.image('npc_merchant', './assets/sprites/npc_merchant.png');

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

    this.load.image('boss_malakor', './assets/sprites/boss_malakor.png');
    this.load.image('boss_hover', './assets/sprites/boss_hover.png');
    this.load.image('boss_charge', './assets/sprites/boss_charge.png');
    this.load.image('boss_cast', './assets/sprites/boss_cast.png');
    this.load.image('boss_cleave', './assets/sprites/boss_cleave.png');

    this.load.image('wraith_hover', './assets/sprites/wraith_hover.png');
    this.load.image('wraith_charge', './assets/sprites/wraith_charge.png');
    this.load.image('wraith_cast', './assets/sprites/wraith_cast.png');
    this.load.image('wraith_cleave', './assets/sprites/wraith_cleave.png');

    this.load.image('golem_hover', './assets/sprites/golem_hover.png');
    this.load.image('golem_charge', './assets/sprites/golem_charge.png');
    this.load.image('golem_cast', './assets/sprites/golem_cast.png');
    this.load.image('golem_cleave', './assets/sprites/golem_cleave.png');
  }

  create(): void {
    this.scene.start('play');
  }
}
