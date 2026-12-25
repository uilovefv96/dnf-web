import type {
  EnemyTypeId,
  HeroClassId,
  PetId,
  RuneChoice,
  SkillLevelLoadout,
  SkillRuneLoadout,
  TowerAffixId,
  WingId,
} from './types';

export type EquipSlot =
  | 'weapon'
  | 'helmet'
  | 'armor'
  | 'gloves'
  | 'boots'
  | 'necklace'
  | 'ring'
  | 'cape';

export type ItemRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'starlight' | 'mythic';

export type MaterialKey = 'sunstone' | 'soulCrystal' | 'chaosCore' | 'runeStone';

export type EnchantId = 'fire' | 'frost' | 'light' | 'shadow' | 'apostle';

export type TitleId = 'guardian' | 'abyss_hunter' | 'tower_conqueror' | 'apostle_slayer' | 'sky_sovereign';

export interface EnchantDef {
  id: EnchantId;
  nameZh: string;
  shortZh: string;
  color: string;
  atkBonus: number;
  hpBonus: number;
  critBonus: number; // percentage points
  counterBonus: number; // e.g. 0.08 = +8% counter dmg
  lifestealBonus: number;
  goldCost: number;
  soulCost: number;
  chaosCost: number;
  descZh: string;
}

export const ENCHANT_META: Record<EnchantId, EnchantDef> = {
  fire: {
    id: 'fire',
    nameZh: '灼魂火强宝珠',
    shortZh: '火强',
    color: '#fb923c',
    atkBonus: 24,
    hpBonus: 40,
    critBonus: 3,
    counterBonus: 0,
    lifestealBonus: 0,
    goldCost: 260,
    soulCost: 2,
    chaosCost: 0,
    descZh: '攻击 +24 · 生命 +40 · 暴击 +3%',
  },
  frost: {
    id: 'frost',
    nameZh: '凛冬冰强宝珠',
    shortZh: '冰强',
    color: '#38bdf8',
    atkBonus: 18,
    hpBonus: 85,
    critBonus: 4,
    counterBonus: 0,
    lifestealBonus: 0,
    goldCost: 260,
    soulCost: 2,
    chaosCost: 0,
    descZh: '攻击 +18 · 生命 +85 · 暴击 +4%',
  },
  light: {
    id: 'light',
    nameZh: '破晓光强宝珠',
    shortZh: '光强',
    color: '#fde047',
    atkBonus: 20,
    hpBonus: 45,
    critBonus: 6,
    counterBonus: 0.08,
    lifestealBonus: 0,
    goldCost: 340,
    soulCost: 3,
    chaosCost: 0,
    descZh: '攻击 +20 · 暴击 +6% · 破招增伤 +8%',
  },
  shadow: {
    id: 'shadow',
    nameZh: '噬夜暗强宝珠',
    shortZh: '暗强',
    color: '#c084fc',
    atkBonus: 28,
    hpBonus: 30,
    critBonus: 5,
    counterBonus: 0,
    lifestealBonus: 0.015,
    goldCost: 380,
    soulCost: 3,
    chaosCost: 1,
    descZh: '攻击 +28 · 暴击 +5% · 暴击吸血 +1.5%',
  },
  apostle: {
    id: 'apostle',
    nameZh: '❖ 虚空使徒宝珠',
    shortZh: '使徒',
    color: '#fb7185',
    atkBonus: 46,
    hpBonus: 160,
    critBonus: 8,
    counterBonus: 0.12,
    lifestealBonus: 0.02,
    goldCost: 680,
    soulCost: 4,
    chaosCost: 2,
    descZh: '终局宝珠：攻击 +46 · 生命 +160 · 暴击 +8% · 破招 +12%',
  },
};

export interface TitleDef {
  id: TitleId;
  nameZh: string;
  color: string;
  glowHex: number;
  atkPct: number;
  critPct: number;
  hpBonus: number;
  unlockHintZh: string;
}

export const MAX_SKILL_LEVEL = 10;

export function createDefaultSkillLevels(): SkillLevelLoadout {
  return { s1: 1, s2: 1, s3: 1, s4: 1 };
}

export function getSpentSp(levels: SkillLevelLoadout): number {
  return (
    Math.max(0, levels.s1 - 1) +
    Math.max(0, levels.s2 - 1) +
    Math.max(0, levels.s3 - 1) +
    Math.max(0, levels.s4 - 1)
  );
}

export function getAvailableSp(heroLevel: number, levels: SkillLevelLoadout): number {
  const totalEarned = Math.max(2, (heroLevel - 1) * 2 + 2);
  return Math.max(0, totalEarned - getSpentSp(levels));
}

export interface PetDef {
  id: PetId;
  nameZh: string;
  color: string;
  glowHex: number;
  atkPct: number;
  critPct: number;
  cdrBonus: number;
  counterBonus: number;
  skillNameZh: string;
  skillDescZh: string;
}

export const PET_META: Record<PetId, PetDef> = {
  star_dragon: {
    id: 'star_dragon',
    nameZh: '🐉 星辉龙崽',
    color: '#fbbf24',
    glowHex: 0xf59e0b,
    atkPct: 0.06,
    critPct: 0.04,
    cdrBonus: 0,
    counterBonus: 0,
    skillNameZh: '星焰聚灵吐息',
    skillDescZh: 'Tab 释放：聚拢周围魔物并获得 6 秒 +18% 龙炎攻击增伤',
  },
  moon_cat: {
    id: 'moon_cat',
    nameZh: '🐱 暗月灵猫',
    color: '#38bdf8',
    glowHex: 0x38bdf8,
    atkPct: 0.03,
    critPct: 0.07,
    cdrBonus: 0.06,
    counterBonus: 0,
    skillNameZh: '暗月魅影震慑',
    skillDescZh: 'Tab 释放：破盾冲击 + 减速周围敌人，并立刻恢复 +40 MP',
  },
  sakura_spirit: {
    id: 'sakura_spirit',
    nameZh: '🌸 绯樱剑灵',
    color: '#f472b6',
    glowHex: 0xf43f5e,
    atkPct: 0.08,
    critPct: 0.03,
    cdrBonus: 0,
    counterBonus: 0.1,
    skillNameZh: '千樱聚刃斩',
    skillDescZh: 'Tab 释放：全屏吸附敌人至身前并触发高额绯樱剑气连斩',
  },
};

export interface WingDef {
  id: WingId;
  nameZh: string;
  color: string;
  primaryHex: number;
  secondaryHex: number;
  atkPct: number;
  hpBonus: number;
}

export const WING_META: Record<WingId, WingDef> = {
  none: {
    id: 'none',
    nameZh: '隐藏光翼',
    color: '#94a3b8',
    primaryHex: 0x94a3b8,
    secondaryHex: 0x64748b,
    atkPct: 0,
    hpBonus: 0,
  },
  seraph_gold: {
    id: 'seraph_gold',
    nameZh: '✦ 苍穹炽天使光翼',
    color: '#fde047',
    primaryHex: 0xfbbf24,
    secondaryHex: 0xfef08a,
    atkPct: 0.04,
    hpBonus: 100,
  },
  abyss_crimson: {
    id: 'abyss_crimson',
    nameZh: '❖ 深渊绯红魔翼',
    color: '#fb7185',
    primaryHex: 0xf43f5e,
    secondaryHex: 0xc084fc,
    atkPct: 0.05,
    hpBonus: 80,
  },
  starlight_ice: {
    id: 'starlight_ice',
    nameZh: '❄ 星辉极光蝶翼',
    color: '#67e8f9',
    primaryHex: 0x38bdf8,
    secondaryHex: 0xe879f9,
    atkPct: 0.04,
    hpBonus: 120,
  },
};

export function getCodexKey(item: EquipItem): string | null {
  if (item.rarity !== 'legendary' && item.rarity !== 'starlight' && item.rarity !== 'mythic') {
    return null;
  }
  return `${item.heroClass ?? 'knight'}:${item.slot}:${item.rarity}`;
}

export function collectCodexFromItems(
  codex: string[],
  items: Array<EquipItem | null | undefined>,
): string[] {
  const seen = new Set(codex);
  const newlyAdded: string[] = [];
  for (const it of items) {
    if (!it) continue;
    const key = getCodexKey(it);
    if (key && !seen.has(key)) {
      seen.add(key);
      codex.push(key);
      newlyAdded.push(key);
    }
  }
  return newlyAdded;
}

export function computeCodexBonus(codex: string[]): {
  count: number;
  totalSlots: number;
  atkPct: number;
  hpBonus: number;
  critPct: number;
} {
  const count = Math.min(96, codex.length);
  return {
    count,
    totalSlots: 96, // 4 classes × 8 slots × 3 endgame rarities
    atkPct: Number(Math.min(0.45, count * 0.012).toFixed(3)),
    hpBonus: count * 12,
    critPct: Number(Math.min(0.12, count * 0.003).toFixed(4)),
  };
}

export const NEO_AWAKENING_META: Record<HeroClassId, { titleZh: string; subtitleZh: string }> = {
  knight: { titleZh: '二觉 · 创世圣光裁决', subtitleZh: 'NEO PALADIN · 二次真觉醒奥义' },
  mage: { titleZh: '二觉 · 苍穹星河湮灭', subtitleZh: 'NEO ARCHMAGE · 二次真觉醒奥义' },
  assassin: { titleZh: '二觉 · 猩红影界终焉', subtitleZh: 'NEO SHADOW · 二次真觉醒奥义' },
  blade: { titleZh: '二觉 · 圣银万刃归宗', subtitleZh: 'NEO EMPRESS · 二次真觉醒奥义' },
  gunner: { titleZh: '二觉 · 第七翼动银翼天罚', subtitleZh: 'NEO RANGER · 二次真觉醒奥义' },
};

export type RaidShopItemId = 'mythic_weapon_box' | 'apostle_orb_pack' | 'starlight_armor_box';

export interface RaidShopOffer {
  id: RaidShopItemId;
  nameZh: string;
  costMarks: number;
  descZh: string;
}

export const RAID_SHOP_OFFERS: RaidShopOffer[] = [
  {
    id: 'mythic_weapon_box',
    nameZh: '❖ 自选职业神话武器礼盒',
    costMarks: 10,
    descZh: '保底开启当前职业【❖ 神话 +10 毕业武器】直接入包！',
  },
  {
    id: 'starlight_armor_box',
    nameZh: '✦ 团本星辉/神话防具礼盒',
    costMarks: 8,
    descZh: '开启当前职业【+9 星辉或神话防具/饰品】',
  },
  {
    id: 'apostle_orb_pack',
    nameZh: '● 使徒宝珠与增幅材料包',
    costMarks: 6,
    descZh: '立刻获得 混元核 ×3 + 魂晶 ×6 + 律石 ×3',
  },
];

export function amplifyEquipment(
  inv: RpgInventoryState,
  item: EquipItem,
  currentGold: number,
): { ok: boolean; newGold: number; reason?: string } {
  if (item.enhance < 10) return { ok: false, newGold: currentGold, reason: '需先将装备强化至 +10 才可开启红字增幅' };
  const curAmp = item.ampLevel ?? 0;
  if (curAmp >= 12) return { ok: false, newGold: currentGold, reason: '红字增幅已达上限 +红12' };
  const goldCost = 220 + (curAmp + 1) * 140;
  const chaosCost = 1 + Math.floor(curAmp / 3);
  if (currentGold < goldCost) return { ok: false, newGold: currentGold, reason: `金币不足（需 ${goldCost} G）` };
  if (inv.materials.chaosCore < chaosCost)
    return { ok: false, newGold: currentGold, reason: `混元核不足（需 ${chaosCost}）` };
  inv.materials.chaosCore -= chaosCost;
  item.ampLevel = curAmp + 1;
  return { ok: true, newGold: currentGold - goldCost };
}

export function buyRaidShopItem(
  inv: RpgInventoryState,
  heroClass: HeroClassId,
  offerId: RaidShopItemId,
  rng: () => number = Math.random,
): { ok: boolean; reason?: string; item?: EquipItem; summaryZh?: string } {
  const offer = RAID_SHOP_OFFERS.find((o) => o.id === offerId);
  if (!offer) return { ok: false, reason: '商品不存在' };
  const marks = inv.apostleMarks ?? 0;
  if (marks < offer.costMarks) {
    return { ok: false, reason: `使徒印记不足（持有 ${marks} / 需要 ${offer.costMarks}）` };
  }
  if (offerId !== 'apostle_orb_pack' && inv.backpack.length >= 24 && inv.stash.length >= 64) {
    return { ok: false, reason: '背包与储藏箱均已满，请先清理空间' };
  }
  inv.apostleMarks = marks - offer.costMarks;

  if (offerId === 'apostle_orb_pack') {
    inv.materials.chaosCore += 3;
    inv.materials.soulCrystal += 6;
    inv.materials.runeStone += 3;
    return { ok: true, summaryZh: '兑换成功！获得 混元核×3、魂晶×6、律石×3' };
  }
  if (offerId === 'mythic_weapon_box') {
    const item = generateDungeonLoot(true, 'inferno', () => 0.01, heroClass, 5);
    item.slot = 'weapon';
    const meta = getClassSlotMeta('weapon', heroClass);
    item.iconKey = meta.iconKey;
    item.rarity = 'mythic';
    item.enhance = 10;
    item.name = `神话 · 使徒团本${meta.label}`;
    item.baseAtk = Math.round(item.baseAtk * 1.15);
    if (inv.backpack.length < 24) inv.backpack.push(item);
    else inv.stash.push(item);
    return { ok: true, item, summaryZh: `团本保底出货！获得【${item.name} +${item.enhance}】` };
  }
  const armorItem = generateDungeonLoot(true, 'inferno', rng, heroClass, 4);
  if (armorItem.rarity !== 'mythic') armorItem.rarity = 'starlight';
  armorItem.enhance = Math.max(9, armorItem.enhance);
  if (inv.backpack.length < 24) inv.backpack.push(armorItem);
  else inv.stash.push(armorItem);
  return { ok: true, item: armorItem, summaryZh: `兑换成功！获得【${armorItem.name} +${armorItem.enhance}】` };
}

export function inheritEquipment(
  source: EquipItem,
  target: EquipItem,
  currentGold: number,
): { ok: boolean; newGold: number; reason?: string } {
  const FEE = 150;
  if (source.uid === target.uid) return { ok: false, newGold: currentGold, reason: '不能继承到同一件装备' };
  if (source.slot !== target.slot) return { ok: false, newGold: currentGold, reason: '仅支持同部位装备互相继承' };
  if ((source.heroClass ?? 'knight') !== (target.heroClass ?? 'knight')) {
    return { ok: false, newGold: currentGold, reason: '仅支持同职业装备互相继承' };
  }
  if (source.enhance <= 0 && !source.enchant && !(source.ampLevel && source.ampLevel > 0)) {
    return { ok: false, newGold: currentGold, reason: '源装备没有可继承的强化、红字增幅或附魔宝珠' };
  }
  if (currentGold < FEE) return { ok: false, newGold: currentGold, reason: `金币不足（继承需 ${FEE} G）` };

  if (source.enhance > target.enhance) {
    target.enhance = source.enhance;
  }
  if ((source.ampLevel ?? 0) > (target.ampLevel ?? 0)) {
    target.ampLevel = source.ampLevel;
  }
  if (source.enchant) {
    target.enchant = source.enchant;
  }
  source.enhance = 0;
  source.ampLevel = 0;
  source.enchant = undefined;
  return { ok: true, newGold: currentGold - FEE };
}

export interface HeroBuildExtras {
  activePet?: PetId;
  activeWing?: WingId;
  codexCount?: number;
}

export const TITLE_META: Record<TitleId, TitleDef> = {
  guardian: {
    id: 'guardian',
    nameZh: '安息镇守护者',
    color: '#e2e8f0',
    glowHex: 0x94a3b8,
    atkPct: 0,
    critPct: 0,
    hpBonus: 0,
    unlockHintZh: '初始默认称号',
  },
  abyss_hunter: {
    id: 'abyss_hunter',
    nameZh: '✦ 深渊闪光猎手',
    color: '#e879f9',
    glowHex: 0xd946ef,
    atkPct: 0.06,
    critPct: 0.04,
    hpBonus: 90,
    unlockHintZh: '击碎 1 座【深渊派对恶魔柱】解锁',
  },
  tower_conqueror: {
    id: 'tower_conqueror',
    nameZh: '❖ 无尽塔征服者',
    color: '#fbbf24',
    glowHex: 0xf59e0b,
    atkPct: 0.1,
    critPct: 0.06,
    hpBonus: 180,
    unlockHintZh: '通关无尽深渊塔第 3 层解锁',
  },
  apostle_slayer: {
    id: 'apostle_slayer',
    nameZh: '♛ 使徒讨伐者',
    color: '#fb7185',
    glowHex: 0xf43f5e,
    atkPct: 0.15,
    critPct: 0.1,
    hpBonus: 320,
    unlockHintZh: '讨伐团本领主【使徒·虚空炽天使】解锁',
  },
  sky_sovereign: {
    id: 'sky_sovereign',
    nameZh: '☁️ 苍穹裁决者',
    color: '#38bdf8',
    glowHex: 0x38bdf8,
    atkPct: 0.18,
    critPct: 0.12,
    hpBonus: 480,
    unlockHintZh: '通关第十章【天界浮空城】击败六翼堕天使解锁',
  },
};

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
  enchant?: EnchantId;
  ampLevel?: number; // Red Amplification +0..+12 (unlocks at enhance >= +10!)
  locked?: boolean;
}

export type EquippedSlots = Record<EquipSlot, EquipItem | null>;

export interface RpgInventoryState {
  equipped: EquippedSlots;
  equippedByClass?: Record<HeroClassId, EquippedSlots>;
  backpack: EquipItem[]; // max 24
  stash: EquipItem[]; // max 64
  materials: Record<MaterialKey, number>;
  apostleMarks?: number; // Earned from 3-Stage Apostle Raid -> spend in Raid Shop!
}

export interface SetBonusSummary {
  pieceCount: number;
  lifestealPct: number;
  cooldownReduction: number;
  frostSlowEnabled: boolean;
  fivePieceFormEnabled: boolean;
  counterBonusMult: number;
  damageBonusMult: number;
  starfallProcChance: number;
  tiers: {
    need: 2 | 4 | 5 | 6 | 8;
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
  weaponGlowTier: 0 | 1 | 2 | 3; // 0=<+10, 1=+10..11, 2=+12..14, 3=+15!
  counterBonusMult: number;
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
      s1: 'A 疾风剑气',
      s2: 'S 圣盾霸体',
      s3: 'D 裂空圣光斩',
      s4: 'F 觉醒·暗月剑阵',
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
      s1: 'A 冰霜新星',
      s2: 'S 雷霆魔盾',
      s3: 'D 烈焰星射线',
      s4: 'F 觉醒·陨星天降',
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
      s1: 'A 瞬影疾风斩',
      s2: 'S 绯月弧光斩',
      s3: 'D 幻影十字闪',
      s4: 'F 觉醒·绯樱千刃舞',
      basic: '圣银巨剑连斩',
      upper: '绯樱升龙斩',
    },
  },
  assassin: {
    id: 'assassin',
    nameZh: '影刃刺客',
    shortZh: '🗡刺客',
    titleZh: '猩红瞬杀 · 毒刃影袭',
    portraitSrc: './assets/portraits/assassin_portrait.png',
    idleSpriteSrc: './assets/sprites/assassin_idle.png',
    skillIcons: ['icon_assassin_1', 'icon_assassin_2', 'icon_assassin_3', 'icon_assassin_4'],
    skills: {
      s1: 'A 瞬影背刺',
      s2: 'S 翠毒旋风刃',
      s3: 'D 暗影分身斩',
      s4: 'F 觉醒·千影绝杀',
      basic: '双刃快斩',
      upper: '影跃挑刃',
    },
  },
  gunner: {
    id: 'gunner',
    nameZh: '银翼枪神',
    shortZh: '🔫枪神',
    titleZh: '双枪乱射 · 全屏弹幕',
    portraitSrc: './assets/portraits/gunner_portrait.png',
    idleSpriteSrc: './assets/sprites/gunner_idle.png',
    skillIcons: ['icon_gunner_1', 'icon_gunner_2', 'icon_gunner_3', 'icon_gunner_4'],
    skills: {
      s1: 'H 瞬步滑铲乱射',
      s2: 'J 爆头散弹风暴',
      s3: 'K 移动乱射旋风',
      s4: 'L 觉醒·疯狂屠戮',
      basic: '双枪极速连射',
      upper: '踏射回旋踢',
    },
  },
};

export interface SkillRuneOption {
  id: RuneChoice;
  nameZh: string;
  effectZh: string;
}

export interface ClassSkillRunesDef {
  s1: [SkillRuneOption, SkillRuneOption];
  s2: [SkillRuneOption, SkillRuneOption];
  s3: [SkillRuneOption, SkillRuneOption];
  s4: [SkillRuneOption, SkillRuneOption];
}

export const SKILL_RUNE_DEFS: Record<HeroClassId, ClassSkillRunesDef> = {
  knight: {
    s1: [
      { id: 'A', nameZh: '疾风三连突', effectZh: '高速穿透突进，多段连斩追击' },
      { id: 'B', nameZh: '烈阳剑气波', effectZh: '突进同时射出远程炽金剑气波' },
    ],
    s2: [
      { id: 'A', nameZh: '圣盾波动斩', effectZh: '霸体护盾并释放单道高伤波动剑' },
      { id: 'B', nameZh: '双重圣光波', effectZh: '同时斩出双道平行穿透圣光剑气' },
    ],
    s3: [
      { id: 'A', nameZh: '裂空圣光斩', effectZh: '高暴击瞬影拔刀爆发斩击' },
      { id: 'B', nameZh: '破甲巨刃斩', effectZh: '拔刀范围 +40%，破盾效率翻倍' },
    ],
    s4: [
      { id: 'A', nameZh: '暗月剑阵', effectZh: '召唤八剑齐鸣的持续斩击领域' },
      { id: 'B', nameZh: '终焉圣裁', effectZh: '剑阵范围扩大且最终伤害 +28%' },
    ],
  },
  mage: {
    s1: [
      { id: 'A', nameZh: '冰霜新星', effectZh: '周身爆发冰刺并向后轻盈位移' },
      { id: 'B', nameZh: '绝对零度', effectZh: '冰环范围 +35%，附加长效冰霜减速' },
    ],
    s2: [
      { id: 'A', nameZh: '雷霆魔盾', effectZh: '星雷护盾 + 穿透天雷长矛' },
      { id: 'B', nameZh: '三叉雷电链', effectZh: '扇形齐射 3 道天雷长矛横扫全场' },
    ],
    s3: [
      { id: 'A', nameZh: '烈焰星射线', effectZh: '超宽全屏烈焰激光炮单线融毁' },
      { id: 'B', nameZh: '三重星穹射线', effectZh: '上中下 3 道烈焰星光束并行齐射' },
    ],
    s4: [
      { id: 'A', nameZh: '陨星天降', effectZh: '十颗烈焰陨星持续轰炸全场' },
      { id: 'B', nameZh: '灭世星河', effectZh: '陨星领域扩大，觉醒伤害 +28%' },
    ],
  },
  assassin: {
    s1: [
      { id: 'A', nameZh: '瞬影背刺', effectZh: '闪现至最近目标身后高暴击背刺' },
      { id: 'B', nameZh: '毒雾影步', effectZh: '背刺瞬间追加穿透翠毒飞镖追击' },
    ],
    s2: [
      { id: 'A', nameZh: '翠毒旋风刃', effectZh: '周身毒刃风暴并掷出双发毒镖' },
      { id: 'B', nameZh: '五向毒手里剑', effectZh: '扇形齐射 5 枚剧毒手里剑覆盖全场' },
    ],
    s3: [
      { id: 'A', nameZh: '暗影分身斩', effectZh: '三道血影分身释放猩红十字交叉斩' },
      { id: 'B', nameZh: '猩红血刃破', effectZh: '分身斩破盾翻倍，命中额外吸血' },
    ],
    s4: [
      { id: 'A', nameZh: '千影绝杀', effectZh: '血月之下 16 道猩红翠毒剑线绞杀' },
      { id: 'B', nameZh: '血月终焉', effectZh: '必爆处决，觉醒伤害 +30%' },
    ],
  },
  blade: {
    s1: [
      { id: 'A', nameZh: '瞬影疾风斩', effectZh: '超高速圣银巨剑突刺穿袭' },
      { id: 'B', nameZh: '圣银破阵冲', effectZh: '突进距离延伸，暴击率大幅提升' },
    ],
    s2: [
      { id: 'A', nameZh: '绯月弧光斩', effectZh: '释放双道交错绯红金月牙穿透剑气' },
      { id: 'B', nameZh: '双月破盾斩', effectZh: '绯月剑气破盾效率与范围强化' },
    ],
    s3: [
      { id: 'A', nameZh: '幻影十字闪', effectZh: '霸体全屏前向帝国十字重斩' },
      { id: 'B', nameZh: '女皇圣裁闪', effectZh: '十字闪破盾翻倍，高额暴击收割' },
    ],
    s4: [
      { id: 'A', nameZh: '绯樱千刃舞', effectZh: '圣银剑阵与绯樱花瓣多段高频连舞' },
      { id: 'B', nameZh: '帝国剑皇降临', effectZh: '剑阵范围扩大，终焉爆发伤害提升' },
    ],
  },
  gunner: {
    s1: [
      { id: 'A', nameZh: '瞬步滑铲乱射', effectZh: '高速滑铲突进并倾泻 3 连穿透银弹' },
      { id: 'B', nameZh: '爆裂左轮齐射', effectZh: '滑铲追加 5 向穿甲爆裂银弹覆盖全场' },
    ],
    s2: [
      { id: 'A', nameZh: '爆头散弹风暴', effectZh: '近中程 5 发扇形高暴击左轮爆头散射' },
      { id: 'B', nameZh: '感电穿甲弹幕', effectZh: '散弹威力与暴击提升，高频触发感电追伤' },
    ],
    s3: [
      { id: 'A', nameZh: '移动乱射旋风', effectZh: '360 度双枪高速旋风扫射全屏敌人' },
      { id: 'B', nameZh: '猩红爆头处决', effectZh: '乱射破盾翻倍，叠加满层出血爆发' },
    ],
    s4: [
      { id: 'A', nameZh: '疯狂屠戮', effectZh: '银翼交叉弹幕与天降星光轨道炮轰炸' },
      { id: 'B', nameZh: '绝对零度枪舞', effectZh: '全屏弹幕扩大，觉醒爆发伤害 +30%' },
    ],
  },
};

export function createDefaultRunes(): SkillRuneLoadout {
  return { s1: 'A', s2: 'A', s3: 'A', s4: 'A' };
}

export function createDefaultRunesByClass(): Record<HeroClassId, SkillRuneLoadout> {
  return {
    knight: createDefaultRunes(),
    mage: createDefaultRunes(),
    assassin: createDefaultRunes(),
    blade: createDefaultRunes(),
    gunner: createDefaultRunes(),
  };
}

export interface TowerAffixDef {
  id: TowerAffixId;
  labelZh: string;
  descZh: string;
  color: string;
}

export const TOWER_AFFIX_META: Record<TowerAffixId, TowerAffixDef> = {
  fury: { id: 'fury', labelZh: '狂怒之潮', descZh: '怪物攻击 +22%，更考验闪避', color: '#fb7185' },
  fortified: { id: 'fortified', labelZh: '钢铁霸体', descZh: '精英与领主护盾 +40%', color: '#fbbf24' },
  haste: { id: 'haste', labelZh: '迅捷猎手', descZh: '怪物移速与出招加快 18%', color: '#38bdf8' },
  treasure: { id: 'treasure', labelZh: '星辉宝库', descZh: '装备掉率与神话爆率大幅提升！', color: '#c084fc' },
};

export interface TowerFloorConfig {
  floor: number;
  affix: TowerAffixDef;
  hpMult: number;
  atkMult: number;
  rewardMult: number;
  recommendedPower: number;
  mythicChance: number;
  bossType: EnemyTypeId;
  roomIndex: number;
}

export function getTowerFloorConfig(floor: number): TowerFloorConfig {
  const f = Math.max(1, Math.trunc(floor));
  const affixes: TowerAffixId[] = ['fury', 'fortified', 'haste', 'treasure'];
  const affix = TOWER_AFFIX_META[affixes[(f - 1) % affixes.length]];
  const bosses: { type: EnemyTypeId; room: number }[] = [
    { type: 'boss_malakor', room: 2 },
    { type: 'boss_wraith', room: 3 },
    { type: 'boss_golem', room: 4 },
  ];
  const pick = bosses[(f - 1) % bosses.length];
  const hpMult = Number((1.35 * Math.pow(1.26, f - 1)).toFixed(2));
  const atkMult = Number((1.15 * Math.pow(1.13, f - 1) * (affix.id === 'fury' ? 1.22 : 1)).toFixed(2));
  const rewardMult = Number((1.4 + f * 0.45).toFixed(2));
  const recommendedPower = Math.round(900 + (f - 1) * 650);
  const mythicChance = Math.min(0.75, f >= 3 ? 0.14 + (f - 3) * 0.08 + (affix.id === 'treasure' ? 0.15 : 0) : 0);

  return {
    floor: f,
    affix,
    hpMult,
    atkMult,
    rewardMult,
    recommendedPower,
    mythicChance,
    bossType: pick.type,
    roomIndex: pick.room,
  };
}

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
      gloves: { label: '法环', iconKey: 'equip_mage_gloves' },
      boots: { label: '法靴', iconKey: 'equip_mage_boots' },
      necklace: { label: '秘坠', iconKey: 'equip_mage_necklace' },
      ring: { label: '魔戒', iconKey: 'equip_mage_ring' },
      cape: { label: '星披', iconKey: 'equip_mage_cape' },
    };
    return mageMap[slot];
  }
  if (heroClass === 'gunner') {
    const gunnerMap: Record<EquipSlot, { label: string; iconKey: string }> = {
      weapon: { label: '银翼双左轮', iconKey: 'equip_gunner_weapon' },
      helmet: { label: '战术瞄准镜', iconKey: 'equip_gunner_helmet' },
      armor: { label: '苍蓝游侠风衣', iconKey: 'equip_gunner_armor' },
      gloves: { label: '快枪手护腕', iconKey: 'equip_gunner_gloves' },
      boots: { label: '疾风滑铲靴', iconKey: 'equip_gunner_boots' },
      necklace: { label: '银弹吊坠', iconKey: 'equip_gunner_necklace' },
      ring: { label: '爆头瞄准戒', iconKey: 'equip_gunner_ring' },
      cape: { label: '银翼战披', iconKey: 'equip_gunner_cape' },
    };
    return gunnerMap[slot];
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
  if (heroClass === 'assassin') {
    const assassinMap: Record<EquipSlot, { label: string; iconKey: string }> = {
      weapon: { label: '双刃', iconKey: 'equip_assassin_weapon' },
      helmet: { label: '影兜', iconKey: 'equip_assassin_helmet' },
      armor: { label: '影甲', iconKey: 'equip_assassin_armor' },
      gloves: { label: '暗腕', iconKey: 'equip_assassin_gloves' },
      boots: { label: '影靴', iconKey: 'equip_assassin_boots' },
      necklace: { label: '血坠', iconKey: 'equip_assassin_necklace' },
      ring: { label: '毒戒', iconKey: 'equip_assassin_ring' },
      cape: { label: '血披', iconKey: 'equip_assassin_cape' },
    };
    return assassinMap[slot];
  }
  return EQUIP_SLOT_META[slot];
}

export const RARITY_META: Record<ItemRarity, { label: string; color: string; mult: number }> = {
  mythic: { label: '❖ 神话', color: '#fb7185', mult: 1.7 },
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

const ASSASSIN_AFFIX_POOL = [
  '背刺暴击 +8% · 瞬影突袭增伤 +18%',
  '翠毒渗透 +14% · 暴击伤害 +24%',
  '暗影分身威力 +16% · 冷却缩减 -6%',
  '血月处决 +20% · 闪避移速 +10%',
  '千影绝杀增伤 +22% · 对领主伤害 +16%',
  '双刃锋锐 +12% · 破盾效率 +15%',
];

let uidSeq = 100;

export function itemScore(item: EquipItem): number {
  const enhFactor = 1 + item.enhance * 0.085 + (item.ampLevel ?? 0) * 0.12;
  const rMult = RARITY_META[item.rarity].mult;
  const ench = item.enchant ? ENCHANT_META[item.enchant] : null;
  const enchScore = ench ? ench.atkBonus * 2.2 + ench.hpBonus * 0.45 + ench.critBonus * 5 : 0;
  return Math.round(
    (item.baseAtk * 2.2 + item.baseHp * 0.45 + item.baseMp * 0.35 + item.critBonus * 5) *
      enhFactor *
      rMult +
      enchScore,
  );
}

export function itemEffectiveStats(item: EquipItem): {
  atk: number;
  hp: number;
  mp: number;
  crit: number;
} {
  const amp = item.ampLevel ?? 0;
  const enhFactor = 1 + item.enhance * 0.085 + amp * 0.12;
  const rMult = RARITY_META[item.rarity].mult;
  const ench = item.enchant ? ENCHANT_META[item.enchant] : null;
  return {
    atk: Math.round(item.baseAtk * enhFactor * rMult) + (ench?.atkBonus ?? 0) + amp * 8,
    hp: Math.round(item.baseHp * enhFactor * rMult) + (ench?.hpBonus ?? 0) + amp * 22,
    mp: Math.round(item.baseMp * enhFactor * rMult),
    crit: Math.round(item.critBonus * (1 + item.enhance * 0.03)) + (ench?.critBonus ?? 0) + Math.floor(amp * 0.5),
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

export function createStarterAssassinEquipped(): EquippedSlots {
  return {
    ...createEmptySlots(),
    weapon: {
      uid: `eq_${++uidSeq}`,
      slot: 'weapon',
      heroClass: 'assassin',
      name: '精良 · 猩红影牙双刃',
      rarity: 'rare',
      enhance: 2,
      iconKey: 'equip_assassin_weapon',
      baseAtk: 22,
      baseHp: 14,
      baseMp: 10,
      critBonus: 6,
      affixText: '背刺暴击 +6% · 毒刃轻盈连斩',
    },
    armor: {
      uid: `eq_${++uidSeq}`,
      slot: 'armor',
      heroClass: 'assassin',
      name: '精良 · 暗影夜行皮甲',
      rarity: 'rare',
      enhance: 2,
      iconKey: 'equip_assassin_armor',
      baseAtk: 7,
      baseHp: 38,
      baseMp: 10,
      critBonus: 4,
      affixText: '影步轻甲 · 适合高速闪避开荒',
    },
  };
}

export function createStarterGunnerEquipped(): EquippedSlots {
  return {
    ...createEmptySlots(),
    weapon: {
      uid: `eq_${++uidSeq}`,
      slot: 'weapon',
      heroClass: 'gunner',
      name: '精良 · 银翼制式双左轮',
      rarity: 'rare',
      enhance: 2,
      iconKey: 'equip_gunner_weapon',
      baseAtk: 22,
      baseHp: 14,
      baseMp: 14,
      critBonus: 6,
      affixText: '双枪射速 +12% · 暴击触发感电与出血',
    },
    armor: {
      uid: `eq_${++uidSeq}`,
      slot: 'armor',
      heroClass: 'gunner',
      name: '精良 · 苍蓝游侠风衣',
      rarity: 'rare',
      enhance: 2,
      iconKey: 'equip_gunner_armor',
      baseAtk: 6,
      baseHp: 38,
      baseMp: 12,
      critBonus: 4,
      affixText: '轻盈滑铲 · 远程机动走位利器',
    },
  };
}

export function ensureDualClassInventory(
  inv: RpgInventoryState,
  activeClass: HeroClassId = 'knight',
): RpgInventoryState {
  const isValidClass = (c: unknown): c is HeroClassId =>
    c === 'knight' || c === 'mage' || c === 'assassin' || c === 'blade' || c === 'gunner';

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
      assassin: createStarterAssassinEquipped(),
      blade: createStarterBladeEquipped(),
      gunner: createStarterGunnerEquipped(),
    };
  } else {
    const defaults: Record<HeroClassId, () => EquippedSlots> = {
      knight: createEmptySlots,
      mage: createStarterMageEquipped,
      assassin: createStarterAssassinEquipped,
      blade: createStarterBladeEquipped,
      gunner: createStarterGunnerEquipped,
    };
    for (const cls of ['knight', 'mage', 'assassin', 'blade', 'gunner'] as HeroClassId[]) {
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
  activeTitle: TitleId = 'guardian',
  extras?: HeroBuildExtras,
): ComputedHeroStats {
  let bonusHp = 0;
  let bonusMp = 0;
  let bonusAtk = 0;
  let bonusCrit = 0;
  let enchantCounterBonus = 0;
  let enchantLifestealBonus = 0;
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
    if (it.enchant) {
      const ed = ENCHANT_META[it.enchant];
      enchantCounterBonus += ed.counterBonus;
      enchantLifestealBonus += ed.lifestealBonus;
    }
    if (it.rarity === 'mythic' || it.rarity === 'starlight' || it.rarity === 'legendary') {
      highTierCount += 1;
    }
  }

  const titleDef = TITLE_META[activeTitle] ?? TITLE_META.guardian;
  const petDef = extras?.activePet ? PET_META[extras.activePet] : null;
  const wingDef = extras?.activeWing ? WING_META[extras.activeWing] : null;
  const codexBonus = computeCodexBonus(
    extras?.codexCount ? Array.from({ length: extras.codexCount }, (_, i) => String(i)) : [],
  );
  const weaponEnh = activeEquipped.weapon?.enhance ?? 0;
  const weaponGlowTier: 0 | 1 | 2 | 3 =
    weaponEnh >= 15 ? 3 : weaponEnh >= 12 ? 2 : weaponEnh >= 10 ? 1 : 0;

  const has2 = highTierCount >= 2;
  const has4 = highTierCount >= 4;
  const has5 = highTierCount >= 5;
  const has6 = highTierCount >= 6;
  const has8 = highTierCount >= 8;

  const counterBonusMult = (has5 ? 0.15 : 0) + enchantCounterBonus + (petDef?.counterBonus ?? 0);

  const setBonus: SetBonusSummary = {
    pieceCount: highTierCount,
    lifestealPct: (has2 ? 0.035 : 0) + enchantLifestealBonus,
    cooldownReduction: (has4 ? 0.18 : 0) + (petDef?.cdrBonus ?? 0),
    frostSlowEnabled: has6,
    fivePieceFormEnabled: has5,
    counterBonusMult,
    damageBonusMult: has6 ? 1.15 : 1.0,
    starfallProcChance: has8 ? 0.35 : 0,
    tiers: [
      { need: 2, active: has2, nameZh: '2件·星辉护心', descZh: '暴击率 +5%，暴击触发 3.5% 生命汲取' },
      { need: 4, active: has4, nameZh: '4件·疾风迅捷', descZh: '全技能冷却缩减 -18%，激活圣盾双光环' },
      { need: 5, active: has5, nameZh: '5件·形态觉醒', descZh: 'H/K 技能额外追加穿透星刃，破招伤害 +15%' },
      { need: 6, active: has6, nameZh: '6件·霜月震慑', descZh: '命中冰霜减速 30%，最终伤害 +15%' },
      { need: 8, active: has8, nameZh: '8件·陨星天罚', descZh: '暴击 35% 召唤星辉落雷追伤 +45%' },
    ],
  };

  const extraAtkPct = titleDef.atkPct + (petDef?.atkPct ?? 0) + (wingDef?.atkPct ?? 0) + codexBonus.atkPct;
  const extraCritPct = titleDef.critPct + (petDef?.critPct ?? 0) + codexBonus.critPct;
  const extraHp = titleDef.hpBonus + (wingDef?.hpBonus ?? 0) + codexBonus.hpBonus;

  const maxHp = 720 + bonusHp + weaponPlusBonus * 40 + alloc.vit * 38 + extraHp;
  const maxMp = 240 + bonusMp + alloc.agi * 10;
  const atkPower =
    (1.0 + bonusAtk / 240 + weaponPlusBonus * 0.12 + alloc.str * 0.025) *
    setBonus.damageBonusMult *
    (1 + extraAtkPct);
  const critRate = Math.min(
    0.82,
    0.1 + bonusCrit * 0.008 + alloc.agi * 0.01 + (has2 ? 0.05 : 0) + extraCritPct,
  );
  const allocPower = alloc.str * 24 + alloc.vit * 18 + alloc.agi * 20;
  const setPower = (has2 ? 60 : 0) + (has4 ? 120 : 0) + (has5 ? 140 : 0) + (has6 ? 180 : 0) + (has8 ? 260 : 0);
  const prestigePower = Math.round(extraAtkPct * 900 + extraCritPct * 600 + extraHp * 0.45);

  let auraTier: 0 | 1 | 2 = 0;
  if (highTierCount >= 4 || totalEnhance >= 36 || activeTitle === 'apostle_slayer' || activeTitle === 'sky_sovereign') {
    auraTier = 2;
  } else if (highTierCount >= 2 || totalEnhance >= 12 || activeTitle !== 'guardian') {
    auraTier = 1;
  }

  return {
    maxHp,
    maxMp,
    atkPower,
    critRate,
    combatPower: Math.round(totalPower + weaponPlusBonus * 32 + allocPower + setPower + prestigePower),
    auraTier,
    weaponGlowTier,
    counterBonusMult,
    setBonus,
  };
}

export function enchantEquipment(
  inv: RpgInventoryState,
  item: EquipItem,
  enchantId: EnchantId,
  currentGold: number,
): { ok: boolean; newGold: number; reason?: string } {
  const def = ENCHANT_META[enchantId];
  if (currentGold < def.goldCost) return { ok: false, newGold: currentGold, reason: `金币不足（需 ${def.goldCost} G）` };
  if (inv.materials.soulCrystal < def.soulCost)
    return { ok: false, newGold: currentGold, reason: `魂晶不足（需 ${def.soulCost}）` };
  if (inv.materials.chaosCore < def.chaosCost)
    return { ok: false, newGold: currentGold, reason: `混元核不足（需 ${def.chaosCost}）` };
  inv.materials.soulCrystal -= def.soulCost;
  inv.materials.chaosCore -= def.chaosCost;
  item.enchant = enchantId;
  return { ok: true, newGold: currentGold - def.goldCost };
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
  const assassinEquipped = createStarterAssassinEquipped();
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
      iconKey: 'equip_mage_ring',
      baseAtk: 12,
      baseHp: 20,
      baseMp: 18,
      critBonus: 5,
      affixText: '冰霜与雷霆增伤 +10% · 法师开荒利器',
    },
    {
      uid: `eq_${++uidSeq}`,
      slot: 'helmet',
      heroClass: 'assassin',
      name: '精良 · 影袭面罩',
      rarity: 'rare',
      enhance: 1,
      iconKey: 'equip_assassin_helmet',
      baseAtk: 8,
      baseHp: 16,
      baseMp: 8,
      critBonus: 5,
      affixText: '背刺暴击 +5% · 隐匿身形',
    },
    {
      uid: `eq_${++uidSeq}`,
      slot: 'ring',
      heroClass: 'assassin',
      name: '卓越 · 毒牙影戒',
      rarity: 'epic',
      enhance: 3,
      iconKey: 'equip_assassin_ring',
      baseAtk: 13,
      baseHp: 18,
      baseMp: 10,
      critBonus: 6,
      affixText: '翠毒渗透 +12% · 刺客开荒利器',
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
    {
      uid: `eq_${++uidSeq}`,
      slot: 'weapon',
      heroClass: 'assassin',
      name: '卓越 · 血月双毒刃',
      rarity: 'epic',
      enhance: 4,
      iconKey: 'equip_assassin_weapon',
      baseAtk: 31,
      baseHp: 20,
      baseMp: 14,
      critBonus: 8,
      affixText: '暗影分身威力 +14% · 铁匠铺强化后可战深渊',
    },
  ];

  const equippedByClass: Record<HeroClassId, EquippedSlots> = {
    knight: knightEquipped,
    mage: mageEquipped,
    assassin: assassinEquipped,
    blade: bladeEquipped,
    gunner: createStarterGunnerEquipped(),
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
    apostleMarks: 0,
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

export function toggleItemLock(inv: RpgInventoryState, uid: string): EquipItem | null {
  for (const it of inv.backpack) {
    if (it.uid === uid) {
      it.locked = !it.locked;
      return it;
    }
  }
  for (const it of inv.stash) {
    if (it.uid === uid) {
      it.locked = !it.locked;
      return it;
    }
  }
  if (inv.equippedByClass) {
    for (const cls of ['knight', 'mage', 'assassin', 'blade', 'gunner'] as HeroClassId[]) {
      const eq = inv.equippedByClass[cls];
      if (!eq) continue;
      for (const s of Object.keys(eq) as EquipSlot[]) {
        if (eq[s]?.uid === uid) {
          eq[s]!.locked = !eq[s]!.locked;
          return eq[s]!;
        }
      }
    }
  }
  return null;
}

export function getItemSellValue(item: EquipItem): { gold: number; sunstone: number } {
  const rarityBonus =
    item.rarity === 'mythic'
      ? 240
      : item.rarity === 'starlight'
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
    sunstone: Math.max(
      1,
      Math.floor(item.enhance / 3) + (item.rarity === 'mythic' ? 3 : item.rarity === 'starlight' ? 2 : 1),
    ),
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
    // Locked items are NEVER sold, even in 'all' mode!
    if (item.locked) {
      kept.push(item);
      continue;
    }
    let shouldSell = mode === 'all';
    if (!shouldSell) {
      if (canEquipForClass(item, heroClass)) {
        const cur = activeEq[item.slot];
        shouldSell = Boolean(cur && itemScore(item) <= itemScore(cur));
      } else {
        shouldSell = item.rarity !== 'mythic' && item.rarity !== 'starlight' && item.rarity !== 'legendary';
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
      : item.heroClass === 'assassin'
        ? ASSASSIN_AFFIX_POOL
        : item.heroClass === 'blade'
          ? BLADE_AFFIX_POOL
          : KNIGHT_AFFIX_POOL;
  const candidates = pool.filter((a) => a !== item.affixText);
  item.affixText = candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0];
  item.critBonus = Math.min(16, item.critBonus + 1);
  return { ok: true };
}

export function generateDungeonLoot(
  isBoss: boolean,
  difficulty: DungeonDifficulty = 'normal',
  rng: () => number = Math.random,
  heroClass: HeroClassId = 'knight',
  towerFloor = 0,
  themeSet?: 'frost' | 'skycity',
): EquipItem {
  const slots: EquipSlot[] = ['weapon', 'helmet', 'armor', 'gloves', 'boots', 'necklace', 'ring', 'cape'];
  const slot = slots[Math.floor(rng() * slots.length)];
  const diff = DIFFICULTY_META[difficulty];
  const roll = rng();
  const tCfg = towerFloor > 0 ? getTowerFloorConfig(towerFloor) : null;
  const mythicChance = tCfg ? (isBoss ? tCfg.mythicChance : tCfg.mythicChance * 0.35) : 0;
  const starChance = mythicChance + (isBoss ? 0.24 : 0.04) + diff.starlightBonus + (tCfg ? 0.18 : 0);
  const legChance = starChance + (isBoss ? 0.36 : 0.22);
  const epicChance = legChance + 0.36;
  const rarity: ItemRarity =
    roll < mythicChance
      ? 'mythic'
      : roll < starChance
        ? 'starlight'
        : roll < legChance
          ? 'legendary'
          : roll < epicChance || difficulty !== 'normal' || towerFloor > 0
            ? 'epic'
            : 'rare';
  const prefix =
    themeSet === 'frost'
      ? '霜月极光·'
      : themeSet === 'skycity'
        ? '天界圣裁·'
        : towerFloor > 0
          ? `无尽${towerFloor}层·`
      : heroClass === 'assassin'
        ? difficulty === 'inferno'
          ? isBoss
            ? '炼狱血月'
            : '炼狱暗影'
          : difficulty === 'abyss'
            ? isBoss
              ? '深渊血月'
              : '深渊暗影'
            : isBoss
              ? '暗影讨伐'
              : '夜行秘境'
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
          : heroClass === 'mage'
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
    towerFloor > 0
      ? Math.min(14, (isBoss ? 8 : 6) + Math.floor(towerFloor * 0.7))
      : difficulty === 'inferno'
        ? isBoss
          ? 12
          : 10
        : difficulty === 'abyss'
          ? isBoss
            ? 9
            : 6
          : isBoss
            ? 5
            : 2;
  const statBoost =
    towerFloor > 0
      ? 1.12 + Math.min(0.45, towerFloor * 0.045)
      : difficulty === 'inferno'
        ? 1.24
        : difficulty === 'abyss'
          ? 1.12
          : 1.0;
  const pool =
    heroClass === 'mage'
      ? MAGE_AFFIX_POOL
      : heroClass === 'assassin'
        ? ASSASSIN_AFFIX_POOL
        : heroClass === 'blade'
          ? BLADE_AFFIX_POOL
          : KNIGHT_AFFIX_POOL;

  return {
    uid: `eq_${++uidSeq}_${Math.floor(rng() * 9999)}`,
    slot,
    heroClass,
    name: `${RARITY_META[rarity].label.replace(/^[✦❖]\s*/, '')} · ${prefix}${meta.label}`,
    rarity,
    enhance: enhanceBase,
    iconKey: meta.iconKey,
    baseAtk: Math.round(
      (slot === 'weapon' ? (heroClass === 'assassin' || heroClass === 'blade' ? 44 : heroClass === 'mage' ? 42 : 40) : 14 + Math.floor(rng() * 10)) *
        statBoost,
    ),
    baseHp: Math.round(
      (slot === 'armor' ? (heroClass === 'assassin' ? 68 : heroClass === 'mage' ? 72 : heroClass === 'blade' ? 76 : 80) : 34 + Math.floor(rng() * 24)) *
        statBoost,
    ),
    baseMp: Math.round(((heroClass === 'mage' ? 16 : 10) + Math.floor(rng() * 14)) * statBoost),
    critBonus: (heroClass === 'assassin' ? 7 : heroClass === 'blade' ? 6 : heroClass === 'mage' ? 5 : 4) + Math.floor(rng() * 6),
    affixText:
      themeSet === 'frost'
        ? '❄️ 霜月极光套装 · 极寒增伤 +18%，减速目标必暴击'
        : themeSet === 'skycity'
          ? '☁️ 天界圣裁套装 · 圣光裁决 +22%，二觉冷却 -15%'
          : pool[Math.floor(rng() * pool.length)],
  };
}

export interface MonsterLootRoll {
  exp: number;
  gold: number;
  equips: EquipItem[];
  material?: { key: MaterialKey; count: number };
}

export function rollMonsterLootDrop(
  enemyKind: 'minion' | 'grunt' | 'ranged' | 'elite' | 'boss' | 'pillar',
  difficulty: DungeonDifficulty,
  rng: () => number = Math.random,
  heroClass: HeroClassId = 'knight',
  towerFloor = 0,
): MonsterLootRoll {
  const diff = DIFFICULTY_META[difficulty];
  const tCfg = towerFloor > 0 ? getTowerFloorConfig(towerFloor) : null;
  const mult = tCfg ? tCfg.rewardMult : diff.rewardMult;
  const baseExp = enemyKind === 'boss' ? 480 : enemyKind === 'pillar' ? 280 : enemyKind === 'elite' ? 125 : 50;
  const baseGold = enemyKind === 'boss' ? 420 : enemyKind === 'pillar' ? 320 : enemyKind === 'elite' ? 110 : 38;
  const exp = Math.round(baseExp * mult);
  const gold = Math.round(baseGold * mult);

  const equips: EquipItem[] = [];
  if (enemyKind === 'pillar') {
    // DNF Abyss Party Pillar Explosion: guaranteed 2–3 high-tier beams (Abyss/Inferno boosted)!
    const count = difficulty === 'inferno' || towerFloor >= 3 ? 3 : 2;
    const pillarDiff: DungeonDifficulty = difficulty === 'normal' ? 'abyss' : 'inferno';
    for (let i = 0; i < count; i++) {
      equips.push(generateDungeonLoot(true, pillarDiff, rng, heroClass, Math.max(towerFloor, 3)));
    }
  } else if (enemyKind === 'boss') {
    const count =
      tCfg
        ? Math.min(4, 2 + (tCfg.affix.id === 'treasure' ? 1 : 0) + (towerFloor >= 5 ? 1 : 0))
        : difficulty === 'inferno'
          ? 3
          : difficulty === 'abyss'
            ? 2
            : 1;
    for (let i = 0; i < count; i++) {
      equips.push(generateDungeonLoot(true, difficulty, rng, heroClass, towerFloor));
    }
  } else {
    const baseDrop = tCfg ? (tCfg.affix.id === 'treasure' ? 0.92 : 0.72) : diff.dropRate;
    const chance = enemyKind === 'elite' ? Math.min(0.95, baseDrop + 0.25) : baseDrop * 0.55;
    if (rng() < chance) {
      equips.push(generateDungeonLoot(false, difficulty, rng, heroClass, towerFloor));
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
