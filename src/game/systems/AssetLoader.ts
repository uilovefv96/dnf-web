import Phaser from 'phaser';
import { TOWN_ZONES, type TownZoneId } from '../../core/townZones';

export type DungeonAssetKind = 'wilds' | 'crypt' | 'volcano' | 'trials' | 'frost' | 'skycity' | 'raid' | 'training' | 'arena';

const GRID_SPECIAL_BGS: Array<[string, string]> = [
  ['bg_treasury', './assets/bg/treasury_bg.webp'],
  ['bg_abyss_cathedral', './assets/bg/abyss_cathedral_bg.webp'],
];

const DUNGEON_BUNDLES: Record<DungeonAssetKind, Array<[string, string]>> = {
  arena: [
    ['bg_town_dojo', './assets/bg/town_dojo_bg.webp'],
  ],
  training: [
    ['bg_sanctum', './assets/bg/sanctum_bg.webp'],
    ['abyss_pillar', './assets/sprites/abyss_pillar.png'],
  ],
  wilds: [
    ['bg_wilds', './assets/bg/wilds_bg.webp'],
    ['bg_sanctum', './assets/bg/sanctum_bg.webp'],
    ...GRID_SPECIAL_BGS,
    ['abyss_pillar', './assets/sprites/abyss_pillar.png'],
    ['boss_malakor', './assets/sprites/boss_malakor.png'],
    ['boss_hover', './assets/sprites/boss_hover.png'],
    ['boss_charge', './assets/sprites/boss_charge.png'],
    ['boss_cast', './assets/sprites/boss_cast.png'],
    ['boss_cleave', './assets/sprites/boss_cleave.png'],
  ],
  crypt: [
    ['bg_crypt', './assets/bg/crypt_bg.webp'],
    ...GRID_SPECIAL_BGS,
    ['abyss_pillar', './assets/sprites/abyss_pillar.png'],
    ['wraith_hover', './assets/sprites/wraith_hover.png'],
    ['wraith_charge', './assets/sprites/wraith_charge.png'],
    ['wraith_cast', './assets/sprites/wraith_cast.png'],
    ['wraith_cleave', './assets/sprites/wraith_cleave.png'],
  ],
  volcano: [
    ['bg_volcano', './assets/bg/volcano_bg.webp'],
    ...GRID_SPECIAL_BGS,
    ['abyss_pillar', './assets/sprites/abyss_pillar.png'],
    ['golem_hover', './assets/sprites/golem_hover.png'],
    ['golem_charge', './assets/sprites/golem_charge.png'],
    ['golem_cast', './assets/sprites/golem_cast.png'],
    ['golem_cleave', './assets/sprites/golem_cleave.png'],
  ],
  trials: [
    ['bg_sanctum', './assets/bg/sanctum_bg.webp'],
    ...GRID_SPECIAL_BGS,
    ['abyss_pillar', './assets/sprites/abyss_pillar.png'],
    ['boss_malakor', './assets/sprites/boss_malakor.png'],
    ['boss_hover', './assets/sprites/boss_hover.png'],
    ['boss_charge', './assets/sprites/boss_charge.png'],
    ['boss_cast', './assets/sprites/boss_cast.png'],
    ['boss_cleave', './assets/sprites/boss_cleave.png'],
  ],
  frost: [
    ['bg_frost', './assets/bg/frost_bg.webp'],
    ...GRID_SPECIAL_BGS,
    ['abyss_pillar', './assets/sprites/abyss_pillar.png'],
    ['boss_frost_queen_hover', './assets/sprites/boss_frost_queen_hover.png'],
    ['boss_frost_queen_cast', './assets/sprites/boss_frost_queen_cast.png'],
    ['golem_hover', './assets/sprites/golem_hover.png'],
    ['golem_charge', './assets/sprites/golem_charge.png'],
    ['golem_cast', './assets/sprites/golem_cast.png'],
    ['golem_cleave', './assets/sprites/golem_cleave.png'],
  ],
  skycity: [
    ['bg_skycity', './assets/bg/skycity_bg.webp'],
    ...GRID_SPECIAL_BGS,
    ['abyss_pillar', './assets/sprites/abyss_pillar.png'],
    ['boss_seraphim_hover', './assets/sprites/boss_seraphim_hover.png'],
    ['boss_seraphim_cast', './assets/sprites/boss_seraphim_cast.png'],
    ['void_orb', './assets/sprites/void_orb.png'],
    ['boss_apostle_hover', './assets/sprites/boss_apostle_hover.png'],
    ['boss_apostle_cast', './assets/sprites/boss_apostle_cast.png'],
    ['boss_malakor', './assets/sprites/boss_malakor.png'],
    ['boss_hover', './assets/sprites/boss_hover.png'],
    ['boss_charge', './assets/sprites/boss_charge.png'],
    ['boss_cast', './assets/sprites/boss_cast.png'],
    ['boss_cleave', './assets/sprites/boss_cleave.png'],
  ],
  raid: [
    ['bg_raid', './assets/bg/raid_bg.webp'],
    ...GRID_SPECIAL_BGS,
    ['abyss_pillar', './assets/sprites/abyss_pillar.png'],
    ['void_orb', './assets/sprites/void_orb.png'],
    ['boss_apostle_hover', './assets/sprites/boss_apostle_hover.png'],
    ['boss_apostle_cast', './assets/sprites/boss_apostle_cast.png'],
  ],
};

/**
 * Lazy-load dungeon background and boss textures on demand.
 * Uses Phaser's own TextureManager (`textures.exists`) to avoid redundant fetches.
 */
export function ensureDungeonAssetsLoaded(
  scene: Phaser.Scene,
  kind: DungeonAssetKind,
): Promise<{ ok: boolean; error?: string }> {
  const entries = DUNGEON_BUNDLES[kind];
  const missing = entries.filter(([key]) => !scene.textures.exists(key));
  if (missing.length === 0) {
    return Promise.resolve({ ok: true });
  }

  return new Promise((resolve) => {
    let failedKey: string | null = null;
    const onError = (file: Phaser.Loader.File) => {
      failedKey = file.key;
    };
    const onComplete = () => {
      scene.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
      if (failedKey) {
        resolve({ ok: false, error: `资源加载失败: ${failedKey}` });
      } else {
        resolve({ ok: true });
      }
    };

    scene.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
    scene.load.once(Phaser.Loader.Events.COMPLETE, onComplete);

    for (const [key, url] of missing) {
      scene.load.image(key, url);
    }
    scene.load.start();
  });
}

/**
 * Lazy-load a town zone background texture on demand (inn / dojo / harbor).
 */
export function ensureTownZoneLoaded(
  scene: Phaser.Scene,
  zone: TownZoneId,
): Promise<{ ok: boolean; error?: string }> {
  const def = TOWN_ZONES[zone];
  if (scene.textures.exists(def.bgKey)) {
    return Promise.resolve({ ok: true });
  }
  return new Promise((resolve) => {
    let failed = false;
    const onError = (file: Phaser.Loader.File) => {
      if (file.key === def.bgKey) failed = true;
    };
    const onComplete = () => {
      scene.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
      resolve(failed ? { ok: false, error: `城镇场景加载失败: ${def.nameZh}` } : { ok: true });
    };
    scene.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
    scene.load.once(Phaser.Loader.Events.COMPLETE, onComplete);
    scene.load.image(def.bgKey, def.bgUrl);
    scene.load.start();
  });
}
