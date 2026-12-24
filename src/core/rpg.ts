import type { HeroClassId } from './types';

export type EquipSlot =
  | 'weapon'
  | 'helmet'
  | 'armor'
  | 'gloves'
  | 'boots'
  | 'necklace'
  | 'ring'
  | 'cape';

export type ItemRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'starlight';

export type MaterialKey = 'sunstone' | 'soulCrystal' | 'chaosCore' | 'runeStone';

export type DungeonDifficulty = 'normal' | 'abyss' | 'inferno';

export interface StatAllocation {
  str: number; // +4% ATK per point
  vit: number; // +38 Max HP per point
  agi: number; // +1.5% Crit & +10 Max MP per point
}

export interface DifficultyConfig {
  id: DungeonDifficulty;
  labelZh: string;
  color: string;
  hpMult: number;
  atkMult: number;
  rewardMult: number;
  dropRate: number;
  starlightBonus: number;
  recommendedPower: number;
  descZh: string;
}

export const DIFFICULTY_META: Record<DungeonDifficulty, DifficultyConfig> = {
  normal: {
    id: 'normal',
    labelZh: '普通',
    color: '#4ade80',
    hpMult: 1.0,
    atkMult: 1.0,
    rewardMult: 1.0,
    dropRate: 0.42,
    starlightBonus: 0.04,
    recommendedPower: 500,
    descZh: '开荒标准 · 领主战力 930~1320 · 掉落精良/卓越装与晨曦石',
  },
  abyss: {
    id: 'abyss',
    labelZh: '深渊',
    color: '#c084fc',
    hpMult: 2.8,
    atkMult: 1.85,
    rewardMult: 2.1,
    dropRate: 0.68,
    starlightBonus: 0.24,
    recommendedPower: 2200,
    descZh: '怪血 2.8× · 攻 1.85× · 领主战力 2400~3400 · 高概率爆传说/星辉光柱！',
  },
  inferno: {
    id: 'inferno',
    labelZh: '炼狱',
    color: '#fb7185',
    hpMult: 6.2,
    atkMult: 2.75,
    rewardMult: 3.6,
    dropRate: 0.9,
    starlightBonus: 0.52,
    recommendedPower: 4200,
    descZh: '怪血 6.2× · 攻 2.75× · 领主战力 4200~5800 · 狂暴高压 + 满地星辉！',
  },
};

export function computeEnemyCombatPower(
  maxHp: number,
  effectiveAtk: number,
  maxArmor: number,
): number {
  return Math.round(maxHp * 0.095 + effectiveAtk * 2.4 + maxArmor * 0.6);
}

export function expForNextLevel(level: number): number {
  return 120 + level * 55 + level * level * 4;
}

export function grantExperience(
  level: number,
  exp: number,
  statPoints: number,
  gain: number,
): { level: number; exp: number; statPoints: number; leveledUp: number } {
  let curLv = level;
  let curExp = exp + Math.max(0, Math.round(gain));
  let curPts = statPoints;
  let leveledUp = 0;

  while (curExp >= expForNextLevel(curLv) && curLv < 99) {
    curExp -= expForNextLevel(curLv);
    curLv += 1;
    curPts += 3;
    leveledUp += 1;
  }

  return { level: curLv, exp: curExp, statPoints: curPts, leveledUp };
}

export interface EquipItem {
  uid: string;
  slot: EquipSlot;
  heroClass: HeroClassId;
  name: string;
  rarity: ItemRarity;
  enhance: number;
  iconKey: string;
  baseAtk: number;
  baseHp: number;
  baseMp: number;
  critBonus: number; // percentage points, e.g. 6 = +6%
  affixText: string;
  locked?: boolean;
}

export type EquippedSlots = Record<EquipSlot, EquipItem | null>;

export interface RpgInventoryState {
  equipped: EquippedSlots;
  equippedByClass?: Record<HeroClassId, EquippedSlots>;
  backpack: EquipItem[]; // max 24
  stash: EquipItem[]; // max 64
  materials: Record<MaterialKey, number>;
}

export interface SetBonusSummary {
  pieceCount: number;
  lifestealPct: number;
  cooldownReduction: number;
  frostSlowEnabled: boolean;
  damageBonusMult: number;
  starfallProcChance: number;
  tiers: {
    need: 2 | 4 | 6 | 8;
    active: boolean;
    nameZh: string;
    descZh: string;
  }[];
}

export interface ComputedHeroStats {
  maxHp: number;
  maxMp: number;
  atkPower: number; // multiplier for simulation (1.0 base)
  critRate: number;
  combatPower: number;
  auraTier: 0 | 1 | 2; // 0=none, 1=golden, 2=radiant frost+gold double halo!
  setBonus: SetBonusSummary;
}

export interface ClassMeta {
  id: HeroClassId;
  nameZh: string;
  shortZh: string;
  titleZh: string;
  portraitSrc: string;
  idleSpriteSrc: string;
  skillIcons: [string, string, string, string];
  skills: {
    s1: string;
    s2: string;
    s3: string;
    s4: string;
    basic: string;
    upper: string;
  };
}

export const CLASS_META: Record<HeroClassId, ClassMeta> = {
  knight: {
    id: 'knight',
    nameZh: '银锋圣骑',
    shortZh: '⚔圣骑',
    titleZh: '近战连斩 · 霸体破盾',
    portraitSrc: './assets/portraits/hero_portrait.png',
    idleSpriteSrc: './assets/sprites/hero_idle.png',
    skillIcons: ['icon_skill_1', 'icon_skill_2', 'icon_skill_3', 'icon_skill_4'],
    skills: {
      s1: 'H 疾风剑气',
      s2: 'J 圣盾霸体',
      s3: 'K 裂空圣光斩',
      s4: 'L 觉醒·暗月剑阵',
      basic: '三段连斩',
      upper: '上挑浮空',
    },
  },
  mage: {
    id: 'mage',
    nameZh: '星穹元素法师',
    shortZh: '✦法师',
    titleZh: '远程爆发 · 冰雷陨星',
    portraitSrc: './assets/portraits/mage_portrait.png',
    idleSpriteSrc: './assets/sprites/mage_idle.png',
    skillIcons: ['icon_mage_1', 'icon_mage_2', 'icon_mage_3', 'icon_mage_4'],
    skills: {
      s1: 'H 冰霜新星',
      s2: 'J 雷霆魔盾',
      s3: 'K 烈焰星射线',
      s4: 'L 觉醒·陨星天降',
      basic: '奥术飞弹',
      upper: '升空星爆',
    },
  },
  blade: {
    id: 'blade',
    nameZh: '圣银女剑士',
    shortZh: '❖剑皇',
    titleZh: '巨剑御姐 · 暴击连舞',
    portraitSrc: './assets/portraits/blade_portrait.png',
    idleSpriteSrc: './assets/sprites/blade_idle.png',
    skillIcons: ['icon_blade_1', 'icon_blade_2', 'icon_blade_3', 'icon_blade_4'],
    skills: {
      s1: 'H 瞬影疾风斩',
      s2: 'J 绯月弧光斩',
      s3: 'K 幻影十字闪',
      s4: 'L 觉醒·绯樱千刃舞',
      basic: '圣银巨剑连斩',
      upper: '绯樱升龙斩',
    },
  },
};

export const EQUIP_SLOT_META: Record<EquipSlot, { label: string; iconKey: string }> = {
  helmet: { label: '头盔', iconKey: 'equip_helmet' },
  armor: { label: '铠甲', iconKey: 'equip_armor' },
  gloves: { label: '护手', iconKey: 'equip_gloves' },
  boots: { label: '靴子', iconKey: 'equip_boots' },
  weapon: { label: '武器', iconKey: 'equip_weapon' },
  necklace: { label: '项链', iconKey: 'equip_necklace' },
  ring: { label: '戒指', iconKey: 'equip_ring' },
  cape: { label: '背饰', iconKey: 'equip_cape' },
};

export function getClassSlotMeta(
  slot: EquipSlot,
  heroClass: HeroClassId,
): { label: string; iconKey: string } {
  if (heroClass === 'mage') {
    const mageMap: Record<EquipSlot, { label: string; iconKey: string }> = {
      weapon: { label: '法杖', iconKey: 'equip_mage_weapon' },
      helmet: { label: '法冠', iconKey: 'equip_mage_helmet' },
      armor: { label: '法袍', iconKey: 'equip_mage_armor' },
      gloves: { label: '法环', iconKey: 'equip_gloves' },
      boots: { label: '法靴', iconKey: 'equip_boots' },
      necklace: { label: '秘坠', iconKey: 'equip_necklace' },
      ring: { label: '魔戒', iconKey: 'equip_ring' },
      cape: { label: '星披', iconKey: 'equip_mage_cape' },
    };
    return mageMap[slot];
  }
  if (heroClass === 'blade') {
    const bladeMap: Record<EquipSlot, { label: string; iconKey: string }> = {
      weapon: { label: '圣银巨剑', iconKey: 'equip_blade_weapon' },
      helmet: { label: '帝国皇冠', iconKey: 'equip_blade_helmet' },
      armor: { label: '白金战铠', iconKey: 'equip_blade_armor' },
      gloves: { label: '剑皇护手', iconKey: 'equip_gloves' },
      boots: { label: '圣银战靴', iconKey: 'equip_boots' },
      necklace: { label: '绯晶项链', iconKey: 'equip_necklace' },
      ring: { label: '圣辉剑戒', iconKey: 'equip_ring' },
      cape: { label: '帝国礼披', iconKey: 'equip_blade_cape' },
    };
    return bladeMap[slot];
  }
  return EQUIP_SLOT_META[slot];
}

export const RARITY_META: Record<ItemRarity, { label: string; color: string; mult: number }> = {
  starlight: { label: '✦ 星辉', color: '#38bdf8', mult: 1.45 },
  legendary: { label: '传说', color: '#f59e0b', mult: 1.25 },
  epic: { label: '卓越', color: '#c084fc', mult: 1.1 },
  rare: { label: '精良', color: '#60a5fa', mult: 1.0 },
  common: { label: '普通', color: '#cbd5e1', mult: 0.85 },
};

export const MATERIAL_META: Record<MaterialKey, { label: string; iconKey: string; color: string }> = {
  sunstone: { label: '晨曦石', iconKey: 'mat_sunstone', color: '#fb923c' },
  soulCrystal: { label: '魂晶', iconKey: 'mat_soul', color: '#c084fc' },
  chaosCore: { label: '混元核', iconKey: 'mat_chaos', color: '#f472b6' },
  runeStone: { label: '律石', iconKey: 'mat_rune', color: '#34d399' },
};

const KNIGHT_AFFIX_POOL = [
  '剑气暴击 +6% · 破盾效率 +12%',
  '连击增伤 +10% · 技力回复 +15%',
  '圣盾霸体减伤 +14% · 移速 +6%',
  '暗月抗性 +18% · 暴击伤害 +20%',
  '击杀回血 +24 · 技能冷却 -6%',
  '对领主伤害 +15% · 命中锋锐 +8%',
];

const MAGE_AFFIX_POOL = [
  '奥术暴击 +6% · 烈焰星射线增伤 +18%',
  '冰霜新星范围 +12% · 魔力回复 +18%',
  '雷霆魔盾减伤 +14% · 施法冷却 -6%',
  '星穹共鸣 +18% · 元素暴击伤害 +22%',
  '陨星天降增伤 +20% · 对领主伤害 +15%',
  '星光穿透 +12% · 破盾效率 +14%',
];

const BLADE_AFFIX_POOL = [
  '巨剑暴击 +8% · 幻影十字闪增伤 +18%',
  '绯月弧光斩穿透 +16% · 攻速手感 +10%',
  '瞬影疾风斩冷却 -8% · 暴击伤害 +22%',
  '圣银皇威 +18% · 破盾效率 +15%',
  '绯樱千刃舞增伤 +22% · 对领主伤害 +16%',
  '击杀回血 +28 · 暴击回魔 +10%',
];

let uidSeq = 100;

export function itemScore(item: EquipItem): number {
  const enhFactor = 1 + item.enhance * 0.085;
  const rMult = RARITY_META[item.rarity].mult;
  return Math.round(
    (item.baseAtk * 2.2 + item.baseHp * 0.45 + item.baseMp * 0.35 + item.critBonus * 5) *
      enhFactor *
      rMult,
  );
}

export function itemEffectiveStats(item: EquipItem): {
  atk: number;
  hp: number;
  mp: number;
  crit: number;
} {
  const enhFactor = 1 + item.enhance * 0.085;
  const rMult = RARITY_META[item.rarity].mult;
  return {
    atk: Math.round(item.baseAtk * enhFactor * rMult),
    hp: Math.round(item.baseHp * enhFactor * rMult),
    mp: Math.round(item.baseMp * enhFactor * rMult),
    crit: Math.round(item.critBonus * (1 + item.enhance * 0.03)),
  };
}

export function createEmptySlots(): EquippedSlots {
  return {
    weapon: null,
    helmet: null,
    armor: null,
    gloves: null,
    boots: null,
    necklace: null,
    ring: null,
    cape: null,
  };
}

export function createStarterMageEquipped(): EquippedSlots {
  return {
    ...createEmptySlots(),
    weapon: {
      uid: `eq_${++uidSeq}`,
      slot: 'weapon',
      heroClass: 'mage',
      name: '精良 · 星穹秘法杖',
      rarity: 'rare',
      enhance: 2,
      iconKey: 'equip_mage_weapon',
      baseAtk: 21,
      baseHp: 14,
      baseMp: 18,
      critBonus: 4,
      affixText: '奥术飞弹增伤 +8% · 魔力回复 +10%',
    },
    armor: {
      uid: `eq_${++uidSeq}`,
      slot: 'armor',
      heroClass: 'mage',
      name: '精良 · 星月秘法袍',
      rarity: 'rare',
      enhance: 2,
      iconKey: 'equip_mage_armor',
      baseAtk: 5,
      baseHp: 40,
      baseMp: 18,
      critBonus: 3,
      affixText: '星穹护体 · 适合晨风原野元素开荒',
    },
  };
}

export function createStarterBladeEquipped(): EquippedSlots {
  return {
    ...createEmptySlots(),
    weapon: {
      uid: `eq_${++uidSeq}`,
      slot: 'weapon',
      heroClass: 'blade',
      name: '精良 · 圣银帝国巨剑',
      rarity: 'rare',
      enhance: 2,
      iconKey: 'equip_blade_weapon',
      baseAtk: 23,
      baseHp: 16,
      baseMp: 12,
      critBonus: 6,
      affixText: '巨剑暴击 +6% · 绯月弧光斩增伤 +10%',
    },
    armor: {
      uid: `eq_${++uidSeq}`,
      slot: 'armor',
      heroClass: 'blade',
      name: '精良 · 珍珠白金战铠',
      rarity: 'rare',
      enhance: 2,
      iconKey: 'equip_blade_armor',
      baseAtk: 6,
      baseHp: 42,
      baseMp: 10,
      critBonus: 4,
      affixText: '帝国女皇轻甲 · 暴击与机动并重',
    },
  };
}

export function ensureDualClassInventory(
  inv: RpgInventoryState,
  activeClass: HeroClassId = 'knight',
): RpgInventoryState {
  const isValidClass = (c: unknown): c is HeroClassId =>
    c === 'knight' || c === 'mage' || c === 'blade';

  const tagItem = (it: EquipItem | null, fallbackCls: HeroClassId): EquipItem | null => {
    if (!it) return null;
    if (!isValidClass(it.heroClass)) {
      it.heroClass = fallbackCls;
    }
    return it;
  };

  if (!inv.equippedByClass) {
    const knightEq: EquippedSlots = { ...createEmptySlots(), ...inv.equipped };
    for (const s of Object.keys(knightEq) as EquipSlot[]) {
      knightEq[s] = tagItem(knightEq[s], 'knight');
    }
    inv.equippedByClass = {
      knight: knightEq,
      mage: createStarterMageEquipped(),
      blade: createStarterBladeEquipped(),
    };
  } else {
    const defaults: Record<HeroClassId, () => EquippedSlots> = {
      knight: createEmptySlots,
      mage: createStarterMageEquipped,
      blade: createStarterBladeEquipped,
    };
    for (const cls of ['knight', 'mage', 'blade'] as HeroClassId[]) {
      const slots = inv.equippedByClass[cls] ?? defaults[cls]();
      for (const s of Object.keys(slots) as EquipSlot[]) {
        slots[s] = tagItem(slots[s], cls);
      }
      inv.equippedByClass[cls] = slots;
    }
  }

  for (const it of inv.backpack) tagItem(it, 'knight');
  for (const it of inv.stash) tagItem(it, 'knight');

  inv.equipped = inv.equippedByClass[activeClass];
  return inv;
}

export function syncActiveClassEquipment(
  inv: RpgInventoryState,
  heroClass: HeroClassId,
): EquippedSlots {
  ensureDualClassInventory(inv, heroClass);
  inv.equipped = inv.equippedByClass![heroClass];
  return inv.equipped;
}

export function getEquippedForClass(
  inv: RpgInventoryState,
  heroClass?: HeroClassId,
): EquippedSlots {
  if (heroClass && inv.equippedByClass?.[heroClass]) {
    return inv.equippedByClass[heroClass];
  }
  return inv.equipped;
}

export function canEquipForClass(item: EquipItem, heroClass: HeroClassId): boolean {
  return (item.heroClass ?? 'knight') === heroClass;
}

export function computeHeroStats(
  inv: RpgInventoryState,
  weaponPlusBonus = 0,
  alloc: StatAllocation = { str: 0, vit: 0, agi: 0 },
  heroClass?: HeroClassId,
): ComputedHeroStats {
  let bonusHp = 0;
  let bonusMp = 0;
  let bonusAtk = 0;
  let bonusCrit = 0;
  let totalPower = 160;
  let highTierCount = 0;
  let totalEnhance = 0;
  const activeEquipped = getEquippedForClass(inv, heroClass);

  for (const slot of Object.keys(activeEquipped) as EquipSlot[]) {
    const it = activeEquipped[slot];
    if (!it) continue;
    const st = itemEffectiveStats(it);
    bonusHp += st.hp;
    bonusMp += st.mp;
    bonusAtk += st.atk;
    bonusCrit += st.crit;
    totalPower += itemScore(it);
    totalEnhance += it.enhance;
    if (it.rarity === 'starlight' || it.rarity === 'legendary') {
      highTierCount += 1;
    }
  }

  const has2 = highTierCount >= 2;
  const has4 = highTierCount >= 4;
  const has6 = highTierCount >= 6;
  const has8 = highTierCount >= 8;

  const setBonus: SetBonusSummary = {
    pieceCount: highTierCount,
    lifestealPct: has2 ? 0.035 : 0,
    cooldownReduction: has4 ? 0.18 : 0,
    frostSlowEnabled: has6,
    damageBonusMult: has6 ? 1.15 : 1.0,
    starfallProcChance: has8 ? 0.35 : 0,
    tiers: [
      { need: 2, active: has2, nameZh: '2件·星辉护心', descZh: '暴击率 +5%，暴击触发 3.5% 生命汲取' },
      { need: 4, active: has4, nameZh: '4件·疾风迅捷', descZh: '全技能冷却缩减 -18%，激活圣盾双光环' },
      { need: 6, active: has6, nameZh: '6件·霜月震慑', descZh: '命中冰霜减速 30%，最终伤害 +15%' },
      { need: 8, active: has8, nameZh: '8件·陨星天罚', descZh: '暴击 35% 召唤星辉落雷追伤 +45%' },
    ],
  };

  const maxHp = 720 + bonusHp + weaponPlusBonus * 40 + alloc.vit * 38;
  const maxMp = 240 + bonusMp + alloc.agi * 10;
  const atkPower =
    (1.0 + bonusAtk / 240 + weaponPlusBonus * 0.12 + alloc.str * 0.025) * setBonus.damageBonusMult;
  const critRate = Math.min(0.68, 0.1 + bonusCrit * 0.008 + alloc.agi * 0.01 + (has2 ? 0.05 : 0));
  const allocPower = alloc.str * 24 + alloc.vit * 18 + alloc.agi * 20;
  const setPower = (has2 ? 60 : 0) + (has4 ? 120 : 0) + (has6 ? 180 : 0) + (has8 ? 260 : 0);

  let auraTier: 0 | 1 | 2 = 0;
  if (highTierCount >= 4 || totalEnhance >= 36) {
    auraTier = 2;
  } else if (highTierCount >= 2 || totalEnhance >= 12) {
    auraTier = 1;
  }

  return {
    maxHp,
    maxMp,
    atkPower,
    critRate,
    combatPower: Math.round(totalPower + weaponPlusBonus * 32 + allocPower + setPower),
    auraTier,
    setBonus,
  };
}

export function createStarterInventory(activeClass: HeroClassId = 'knight'): RpgInventoryState {
  // Two completely separate class starter loadouts (Knight & Mage cannot share gear!):
  const knightEquipped: EquippedSlots = {
    ...createEmptySlots(),
    weapon: {
      uid: `eq_${++uidSeq}`,
      slot: 'weapon',
      heroClass: 'knight',
      name: '精良 · 银锋铁剑',
      rarity: 'rare',
      enhance: 2,
      iconKey: 'equip_weapon',
      baseAtk: 20,
      baseHp: 18,
      baseMp: 8,
      critBonus: 3,
      affixText: '新手铁卫制式剑 · 稳定输出',
    },
    armor: {
      uid: `eq_${++uidSeq}`,
      slot: 'armor',
      heroClass: 'knight',
      name: '精良 · 安息卫士甲',
      rarity: 'rare',
      enhance: 2,
      iconKey: 'equip_armor',
      baseAtk: 4,
      baseHp: 46,
      baseMp: 6,
      critBonus: 2,
      affixText: '基础板甲防护 · 适合晨风原野开荒',
    },
  };

  const mageEquipped = createStarterMageEquipped();
  const bladeEquipped = createStarterBladeEquipped();

  const backpack: EquipItem[] = [
    {
      uid: `eq_${++uidSeq}`,
      slot: 'gloves',
      heroClass: 'knight',
      name: '精良 · 铁卫护手',
      rarity: 'rare',
      enhance: 1,
      iconKey: 'equip_gloves',
      baseAtk: 8,
      baseHp: 18,
      baseMp: 4,
      critBonus: 3,
      affixText: '破盾效率 +8% · 轻便顺手',
    },
    {
      uid: `eq_${++uidSeq}`,
      slot: 'boots',
      heroClass: 'knight',
      name: '精良 · 疾风皮靴',
      rarity: 'rare',
      enhance: 1,
      iconKey: 'equip_boots',
      baseAtk: 5,
      baseHp: 24,
      baseMp: 6,
      critBonus: 2,
      affixText: '移速 +6% · 适合走位拉扯',
    },
    {
      uid: `eq_${++uidSeq}`,
      slot: 'necklace',
      heroClass: 'knight',
      name: '卓越 · 苍穹护符',
      rarity: 'epic',
      enhance: 3,
      iconKey: 'equip_necklace',
      baseAtk: 10,
      baseHp: 28,
      baseMp: 16,
      critBonus: 4,
      affixText: '技力回复 +12% · 适合圣骑开荒过渡',
    },
    {
      uid: `eq_${++uidSeq}`,
      slot: 'helmet',
      heroClass: 'mage',
      name: '精良 · 星穹学徒帽',
      rarity: 'rare',
      enhance: 1,
      iconKey: 'equip_mage_helmet',
      baseAtk: 7,
      baseHp: 18,
      baseMp: 14,
      critBonus: 3,
      affixText: '奥术暴击 +4% · 星穹学徒制式法冠',
    },
    {
      uid: `eq_${++uidSeq}`,
      slot: 'ring',
      heroClass: 'mage',
      name: '卓越 · 星穹魔戒',
      rarity: 'epic',
      enhance: 3,
      iconKey: 'equip_ring',
      baseAtk: 12,
      baseHp: 20,
      baseMp: 18,
      critBonus: 5,
      affixText: '冰霜与雷霆增伤 +10% · 法师开荒利器',
    },
  ];

  const stash: EquipItem[] = [
    {
      uid: `eq_${++uidSeq}`,
      slot: 'weapon',
      heroClass: 'knight',
      name: '卓越 · 晨曦圣剑',
      rarity: 'epic',
      enhance: 4,
      iconKey: 'equip_weapon',
      baseAtk: 28,
      baseHp: 28,
      baseMp: 10,
      critBonus: 5,
      affixText: '连击增伤 +10% · 铁匠铺强化后可战深渊',
    },
    {
      uid: `eq_${++uidSeq}`,
      slot: 'weapon',
      heroClass: 'mage',
      name: '卓越 · 晨曦星穹杖',
      rarity: 'epic',
      enhance: 4,
      iconKey: 'equip_mage_weapon',
      baseAtk: 29,
      baseHp: 22,
      baseMp: 24,
      critBonus: 6,
      affixText: '烈焰星射线增伤 +14% · 铁匠铺强化后可战深渊',
    },
  ];

  const equippedByClass: Record<HeroClassId, EquippedSlots> = {
    knight: knightEquipped,
    mage: mageEquipped,
    blade: bladeEquipped,
  };

  return {
    equipped: equippedByClass[activeClass],
    equippedByClass,
    backpack,
    stash,
    materials: {
      sunstone: 8,
      soulCrystal: 3,
      chaosCore: 1,
      runeStone: 2,
    },
  };
}

export function equipFromBackpack(
  inv: RpgInventoryState,
  uid: string,
  heroClass?: HeroClassId,
): EquipItem | null {
  const idx = inv.backpack.findIndex((i) => i.uid === uid);
  if (idx < 0) return null;
  const item = inv.backpack[idx];
  const targetCls: HeroClassId = heroClass ?? item.heroClass ?? 'knight';
  if ((item.heroClass ?? 'knight') !== targetCls) {
    return null; // Strictly block cross-class equipping!
  }
  const activeEq = syncActiveClassEquipment(inv, targetCls);
  const prev = activeEq[item.slot];
  activeEq[item.slot] = item;
  if (prev) {
    inv.backpack[idx] = prev;
  } else {
    inv.backpack.splice(idx, 1);
  }
  return item;
}

export function unequipSlot(
  inv: RpgInventoryState,
  slot: EquipSlot,
  heroClass?: HeroClassId,
): boolean {
  const activeEq = heroClass ? syncActiveClassEquipment(inv, heroClass) : inv.equipped;
  const cur = activeEq[slot];
  if (!cur || inv.backpack.length >= 24) return false;
  activeEq[slot] = null;
  inv.backpack.push(cur);
  return true;
}

export function getItemSellValue(item: EquipItem): { gold: number; sunstone: number } {
  const rarityBonus =
    item.rarity === 'starlight'
      ? 140
      : item.rarity === 'legendary'
        ? 95
        : item.rarity === 'epic'
          ? 60
          : item.rarity === 'rare'
            ? 35
            : 20;
  return {
    gold: Math.round(rarityBonus + item.enhance * 26 + itemScore(item) * 0.28),
    sunstone: Math.max(1, Math.floor(item.enhance / 3) + (item.rarity === 'starlight' ? 2 : 1)),
  };
}

export function sellBackpackItems(
  inv: RpgInventoryState,
  heroClass: HeroClassId,
  mode: 'weak' | 'all' = 'weak',
): { soldCount: number; goldEarned: number; sunstoneEarned: number; keptCount: number } {
  const activeEq = getEquippedForClass(inv, heroClass);
  const kept: EquipItem[] = [];
  let soldCount = 0;
  let goldEarned = 0;
  let sunstoneEarned = 0;

  for (const item of inv.backpack) {
    if (item.locked) {
      kept.push(item);
      continue;
    }
    let shouldSell = mode === 'all';
    if (!shouldSell) {
      if (canEquipForClass(item, heroClass)) {
        const cur = activeEq[item.slot];
        // Protect upgrades (higher score than currently equipped, or empty slot)
        shouldSell = Boolean(cur && itemScore(item) <= itemScore(cur));
      } else {
        // Other class's low/mid gear (non-starlight/legendary) can be auto-sold; keep high-tier starlight/legendary for the alt class!
        shouldSell = item.rarity !== 'starlight' && item.rarity !== 'legendary';
      }
    }

    if (shouldSell) {
      const val = getItemSellValue(item);
      soldCount += 1;
      goldEarned += val.gold;
      sunstoneEarned += val.sunstone;
    } else {
      kept.push(item);
    }
  }

  inv.backpack = kept;
  inv.materials.sunstone += sunstoneEarned;
  return { soldCount, goldEarned, sunstoneEarned, keptCount: kept.length };
}

export function moveBackpackToStash(inv: RpgInventoryState, uid: string): boolean {
  if (inv.stash.length >= 64) return false;
  const idx = inv.backpack.findIndex((i) => i.uid === uid);
  if (idx < 0) return false;
  const [it] = inv.backpack.splice(idx, 1);
  inv.stash.push(it);
  return true;
}

export function moveStashToBackpack(inv: RpgInventoryState, uid: string): boolean {
  if (inv.backpack.length >= 24) return false;
  const idx = inv.stash.findIndex((i) => i.uid === uid);
  if (idx < 0) return false;
  const [it] = inv.stash.splice(idx, 1);
  inv.backpack.push(it);
  return true;
}

export function getEnhanceCost(item: EquipItem): {
  gold: number;
  sunstone: number;
  soulCrystal: number;
  chaosCore: number;
} {
  const nextLv = item.enhance + 1;
  return {
    gold: 60 + nextLv * 35,
    sunstone: Math.max(1, Math.ceil(nextLv / 3)),
    soulCrystal: nextLv >= 6 ? Math.ceil((nextLv - 4) / 3) : 0,
    chaosCore: nextLv >= 11 ? 1 : 0,
  };
}

export function enhanceEquipment(
  inv: RpgInventoryState,
  item: EquipItem,
  gold: number,
): { ok: boolean; newGold: number; reason?: string } {
  if (item.enhance >= 15) {
    return { ok: false, newGold: gold, reason: '已达最高强化等级 +15！' };
  }
  const cost = getEnhanceCost(item);
  if (gold < cost.gold) return { ok: false, newGold: gold, reason: `金币不足（需要 ${cost.gold} G）` };
  if (inv.materials.sunstone < cost.sunstone)
    return { ok: false, newGold: gold, reason: `晨曦石不足（需要 ${cost.sunstone}）` };
  if (inv.materials.soulCrystal < cost.soulCrystal)
    return { ok: false, newGold: gold, reason: `魂晶不足（需要 ${cost.soulCrystal}）` };
  if (inv.materials.chaosCore < cost.chaosCore)
    return { ok: false, newGold: gold, reason: `混元核不足（需要 ${cost.chaosCore}）` };

  inv.materials.sunstone -= cost.sunstone;
  inv.materials.soulCrystal -= cost.soulCrystal;
  inv.materials.chaosCore -= cost.chaosCore;
  item.enhance += 1;
  return { ok: true, newGold: gold - cost.gold };
}

export function rerollEquipmentAffix(
  inv: RpgInventoryState,
  item: EquipItem,
): { ok: boolean; reason?: string } {
  if (inv.materials.runeStone < 1) {
    return { ok: false, reason: '律石不足（需要 1 颗律石）' };
  }
  inv.materials.runeStone -= 1;
  const pool =
    item.heroClass === 'mage'
      ? MAGE_AFFIX_POOL
      : item.heroClass === 'blade'
        ? BLADE_AFFIX_POOL
        : KNIGHT_AFFIX_POOL;
  const candidates = pool.filter((a) => a !== item.affixText);
  item.affixText = candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0];
  item.critBonus = Math.min(14, item.critBonus + 1);
  return { ok: true };
}

export function generateDungeonLoot(
  isBoss: boolean,
  difficulty: DungeonDifficulty = 'normal',
  rng: () => number = Math.random,
  heroClass: HeroClassId = 'knight',
): EquipItem {
  const slots: EquipSlot[] = ['weapon', 'helmet', 'armor', 'gloves', 'boots', 'necklace', 'ring', 'cape'];
  const slot = slots[Math.floor(rng() * slots.length)];
  const diff = DIFFICULTY_META[difficulty];
  const roll = rng();
  const starChance = (isBoss ? 0.24 : 0.04) + diff.starlightBonus;
  const legChance = starChance + (isBoss ? 0.36 : 0.22);
  const epicChance = legChance + 0.36;
  const rarity: ItemRarity =
    roll < starChance
      ? 'starlight'
      : roll < legChance
        ? 'legendary'
        : roll < epicChance || difficulty !== 'normal'
          ? 'epic'
          : 'rare';
  const prefix =
    heroClass === 'mage'
      ? difficulty === 'inferno'
        ? isBoss
          ? '炼狱星穹'
          : '炼狱秘法'
        : difficulty === 'abyss'
          ? isBoss
            ? '深渊星穹'
            : '深渊秘法'
          : isBoss
            ? '星穹讨伐'
            : '星月秘境'
      : heroClass === 'blade'
        ? difficulty === 'inferno'
          ? isBoss
            ? '炼狱剑皇'
            : '炼狱绯刃'
          : difficulty === 'abyss'
            ? isBoss
              ? '深渊剑皇'
              : '深渊圣银'
            : isBoss
              ? '圣银讨伐'
              : '绯樱秘境'
        : difficulty === 'inferno'
          ? isBoss
            ? '炼狱暗月'
            : '炼狱深渊'
          : difficulty === 'abyss'
            ? isBoss
              ? '深渊暗月'
              : '深渊秘境'
            : isBoss
              ? '暗月讨伐'
              : '晨风秘境';
  const meta = getClassSlotMeta(slot, heroClass);
  const enhanceBase =
    difficulty === 'inferno' ? (isBoss ? 12 : 10) : difficulty === 'abyss' ? (isBoss ? 9 : 6) : isBoss ? 5 : 2;
  const statBoost = difficulty === 'inferno' ? 1.24 : difficulty === 'abyss' ? 1.12 : 1.0;
  const pool =
    heroClass === 'mage'
      ? MAGE_AFFIX_POOL
      : heroClass === 'blade'
        ? BLADE_AFFIX_POOL
        : KNIGHT_AFFIX_POOL;

  return {
    uid: `eq_${++uidSeq}_${Math.floor(rng() * 9999)}`,
    slot,
    heroClass,
    name: `${RARITY_META[rarity].label.replace('✦ ', '')} · ${prefix}${meta.label}`,
    rarity,
    enhance: enhanceBase,
    iconKey: meta.iconKey,
    baseAtk: Math.round((slot === 'weapon' ? (heroClass === 'blade' ? 44 : heroClass === 'mage' ? 42 : 40) : 14 + Math.floor(rng() * 10)) * statBoost),
    baseHp: Math.round((slot === 'armor' ? (heroClass === 'mage' ? 72 : heroClass === 'blade' ? 76 : 80) : 34 + Math.floor(rng() * 24)) * statBoost),
    baseMp: Math.round(((heroClass === 'mage' ? 16 : 10) + Math.floor(rng() * 14)) * statBoost),
    critBonus: (heroClass === 'blade' ? 6 : heroClass === 'mage' ? 5 : 4) + Math.floor(rng() * 6),
    affixText: pool[Math.floor(rng() * pool.length)],
  };
}

export interface MonsterLootRoll {
  exp: number;
  gold: number;
  equips: EquipItem[];
  material?: { key: MaterialKey; count: number };
}

export function rollMonsterLootDrop(
  enemyKind: 'minion' | 'grunt' | 'ranged' | 'elite' | 'boss',
  difficulty: DungeonDifficulty,
  rng: () => number = Math.random,
  heroClass: HeroClassId = 'knight',
): MonsterLootRoll {
  const diff = DIFFICULTY_META[difficulty];
  const baseExp = enemyKind === 'boss' ? 480 : enemyKind === 'elite' ? 125 : 50;
  const baseGold = enemyKind === 'boss' ? 420 : enemyKind === 'elite' ? 110 : 38;
  const exp = Math.round(baseExp * diff.rewardMult);
  const gold = Math.round(baseGold * diff.rewardMult);

  const equips: EquipItem[] = [];
  if (enemyKind === 'boss') {
    const count = difficulty === 'inferno' ? 3 : difficulty === 'abyss' ? 2 : 1;
    for (let i = 0; i < count; i++) {
      equips.push(generateDungeonLoot(true, difficulty, rng, heroClass));
    }
  } else {
    const chance = enemyKind === 'elite' ? Math.min(0.95, diff.dropRate + 0.25) : diff.dropRate * 0.55;
    if (rng() < chance) {
      equips.push(generateDungeonLoot(false, difficulty, rng, heroClass));
    }
  }

  let material: { key: MaterialKey; count: number } | undefined;
  const matRoll = rng();
  if (enemyKind === 'boss') {
    material = {
      key: difficulty === 'inferno' ? 'chaosCore' : 'runeStone',
      count: difficulty === 'inferno' ? 3 : 2,
    };
  } else if (enemyKind === 'elite' || matRoll < 0.55) {
    const matKey: MaterialKey =
      difficulty === 'inferno' && matRoll < 0.35
        ? 'chaosCore'
        : matRoll < 0.28
          ? 'runeStone'
          : matRoll < 0.62
            ? 'soulCrystal'
            : 'sunstone';
    material = {
      key: matKey,
      count: difficulty === 'inferno' ? 3 : difficulty === 'abyss' ? 2 : 1,
    };
  }

  return { exp, gold, equips, material };
}
