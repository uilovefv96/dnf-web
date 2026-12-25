import {
  generateDungeonLoot,
  type DungeonDifficulty,
  type EquipItem,
  type MaterialKey,
} from './rpg.ts';
import type { EnemyTypeId, HeroClassId } from './types';

export interface BountyDef {
  id: string;
  tagZh: string;
  titleZh: string;
  descZh: string;
  targetCount: number;
  repeatable?: boolean;
  rewardGold: number;
  rewardMaterials: Partial<Record<MaterialKey, number>>;
  rewardMarks?: number;
  rewardEquip?: { isBoss: boolean; difficulty: DungeonDifficulty; themeSet?: 'frost' | 'skycity' };
}

export interface BountyProgressState {
  progress: Record<string, number>;
  claimed: Record<string, boolean>;
  completedTimes: Record<string, number>;
}

export const BOUNTY_LIST: BountyDef[] = [
  {
    id: 'bounty_wilds_kills',
    tagZh: '清剿委托',
    titleZh: '晨风原野先锋清剿',
    descZh: '在任意副本中累计击败 6 只裂隙魔物',
    targetCount: 6,
    rewardGold: 380,
    rewardMaterials: { sunstone: 6, soulCrystal: 3 },
  },
  {
    id: 'bounty_crypt_boss',
    tagZh: '秘境讨伐',
    titleZh: '净化紫藤古墓 · 亡灵圣骑',
    descZh: '进入新秘境【紫藤古墓】并击败亡灵圣骑 · 瓦尔哈拉',
    targetCount: 1,
    rewardGold: 680,
    rewardMaterials: { soulCrystal: 8, runeStone: 3 },
    rewardEquip: { isBoss: true, difficulty: 'abyss' },
  },
  {
    id: 'bounty_volcano_boss',
    tagZh: '秘境讨伐',
    titleZh: '镇压炽焰矿坑 · 熔岩巨像',
    descZh: '进入新秘境【炽焰矿坑】并击败熔岩巨像 · 伊格尼斯',
    targetCount: 1,
    rewardGold: 920,
    rewardMaterials: { chaosCore: 5, runeStone: 4 },
    rewardEquip: { isBoss: true, difficulty: 'inferno' },
  },
  {
    id: 'bounty_frost_queen',
    tagZh: '冰川讨伐',
    titleZh: '破冰霜月冰川 · 冰霜女皇',
    descZh: '进入全新 3×3 秘境【霜月冰川】并击败冰霜女皇 · 弗蕾雅',
    targetCount: 1,
    rewardGold: 1180,
    rewardMaterials: { chaosCore: 6, runeStone: 5 },
    rewardMarks: 2,
    rewardEquip: { isBoss: true, difficulty: 'inferno', themeSet: 'frost' },
  },
  {
    id: 'bounty_sky_seraphim',
    tagZh: '天界讨伐',
    titleZh: '裁决天界浮空城 · 六翼堕天使',
    descZh: '进入全新 3×3 秘境【天界浮空城】并击败六翼堕天使 · 塞拉菲姆',
    targetCount: 1,
    rewardGold: 1550,
    rewardMaterials: { chaosCore: 8, runeStone: 8 },
    rewardMarks: 4,
    rewardEquip: { isBoss: true, difficulty: 'inferno', themeSet: 'skycity' },
  },
  {
    id: 'bounty_abyss_slayer',
    tagZh: '深渊悬赏',
    titleZh: '深渊 / 炼狱领主征服者',
    descZh: '在【深渊】或【炼狱】难度下击败任意 1 位大领主 BOSS',
    targetCount: 1,
    rewardGold: 1200,
    rewardMaterials: { chaosCore: 6, runeStone: 6 },
    rewardEquip: { isBoss: true, difficulty: 'inferno' },
  },
  {
    id: 'bounty_hunter_loop',
    tagZh: '循环悬赏',
    titleZh: '安息镇铁卫猎魔赏金（可重复）',
    descZh: '累计击杀 12 只任意魔物，可无限次领取金币与强化石',
    targetCount: 12,
    repeatable: true,
    rewardGold: 520,
    rewardMaterials: { sunstone: 8, soulCrystal: 4 },
  },
];

export function createInitialBountyState(): BountyProgressState {
  return {
    progress: {},
    claimed: {},
    completedTimes: {},
  };
}

export function recordBountyKill(
  state: BountyProgressState,
  enemyType: EnemyTypeId,
  isBoss: boolean,
  difficulty: DungeonDifficulty,
): string[] {
  const newlyReady: string[] = [];

  const bump = (id: string, amount = 1) => {
    const def = BOUNTY_LIST.find((b) => b.id === id);
    if (!def) return;
    if (!def.repeatable && state.claimed[id]) return;
    const prev = state.progress[id] ?? 0;
    const next = Math.min(def.targetCount, prev + amount);
    state.progress[id] = next;
    if (prev < def.targetCount && next >= def.targetCount) {
      newlyReady.push(def.titleZh);
    }
  };

  bump('bounty_wilds_kills', 1);
  bump('bounty_hunter_loop', 1);

  if (enemyType === 'boss_wraith') {
    bump('bounty_crypt_boss', 1);
  }
  if (enemyType === 'boss_golem') {
    bump('bounty_volcano_boss', 1);
  }
  if (enemyType === 'boss_frost_queen') {
    bump('bounty_frost_queen', 1);
  }
  if (enemyType === 'boss_seraphim') {
    bump('bounty_sky_seraphim', 1);
  }
  if (isBoss && (difficulty === 'abyss' || difficulty === 'inferno')) {
    bump('bounty_abyss_slayer', 1);
  }

  return newlyReady;
}

export function countClaimableBounties(state: BountyProgressState): number {
  let cnt = 0;
  for (const def of BOUNTY_LIST) {
    const prog = state.progress[def.id] ?? 0;
    const isClaimed = !def.repeatable && Boolean(state.claimed[def.id]);
    if (!isClaimed && prog >= def.targetCount) cnt += 1;
  }
  return cnt;
}

export function claimBountyReward(
  state: BountyProgressState,
  bountyId: string,
  rng: () => number = Math.random,
  heroClass: HeroClassId = 'knight',
): {
  ok: boolean;
  gold: number;
  materials: Partial<Record<MaterialKey, number>>;
  apostleMarks: number;
  equip?: EquipItem;
  titleZh?: string;
} {
  const def = BOUNTY_LIST.find((b) => b.id === bountyId);
  if (!def) return { ok: false, gold: 0, materials: {}, apostleMarks: 0 };
  const prog = state.progress[def.id] ?? 0;
  if (prog < def.targetCount) return { ok: false, gold: 0, materials: {}, apostleMarks: 0 };
  if (!def.repeatable && state.claimed[def.id]) return { ok: false, gold: 0, materials: {}, apostleMarks: 0 };

  if (def.repeatable) {
    state.progress[def.id] = 0;
  } else {
    state.claimed[def.id] = true;
  }
  state.completedTimes[def.id] = (state.completedTimes[def.id] ?? 0) + 1;

  const equip = def.rewardEquip
    ? generateDungeonLoot(
        def.rewardEquip.isBoss,
        def.rewardEquip.difficulty,
        rng,
        heroClass,
        def.rewardEquip.themeSet === 'skycity' ? 6 : def.rewardEquip.themeSet === 'frost' ? 4 : 0,
        def.rewardEquip.themeSet,
      )
    : undefined;

  return {
    ok: true,
    gold: def.rewardGold,
    materials: def.rewardMaterials,
    apostleMarks: def.rewardMarks ?? 0,
    equip,
    titleZh: def.titleZh,
  };
}
