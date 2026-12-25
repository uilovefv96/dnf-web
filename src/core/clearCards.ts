import {
  DIFFICULTY_META,
  generateDungeonLoot,
  type EquipItem,
  type RpgInventoryState,
} from './rpg.ts';

type MaterialBag = RpgInventoryState['materials'];
import type { DungeonDifficulty } from './save.ts';
import type { HeroClassId } from './types.ts';

export type ClearCardRow = 'free' | 'bonus';

export type ClearCardTier = 'bronze' | 'silver' | 'gold' | 'mythic_gold';

export interface ClearCardReward {
  id: string;
  row: ClearCardRow;
  slotIndex: number; // 0..3
  tier: ClearCardTier;
  badgeZh: string;
  titleZh: string;
  subtitleZh: string;
  iconSrc: string;
  gold: number;
  materials?: Partial<MaterialBag>;
  apostleMarks?: number;
  equip?: EquipItem;
  revealed: boolean;
  picked: boolean;
}

export interface ClearCardSession {
  dungeonLabelZh: string;
  difficulty: DungeonDifficulty;
  grade: string;
  bonusCostGold: number;
  freePickedIndex: number | null;
  bonusPickedIndex: number | null;
  freeCards: ClearCardReward[];
  bonusCards: ClearCardReward[];
  claimed: boolean;
}

export interface CreateClearCardOptions {
  dungeonLabelZh: string;
  difficulty: DungeonDifficulty;
  grade: string;
  heroClass: HeroClassId;
  isRaid?: boolean;
  isRift?: boolean;
  rng?: () => number;
}

export interface PickCardResult {
  ok: boolean;
  error?: string;
  card?: ClearCardReward;
  goldSpent: number;
}

export interface CollectCardsResult {
  totalGold: number;
  totalMarks: number;
  equipsAdded: EquipItem[];
  materialSummary: string[];
}

function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function getBonusFlipCost(difficulty: DungeonDifficulty, isRaid = false): number {
  if (isRaid) return difficulty === 'inferno' ? 520 : difficulty === 'abyss' ? 380 : 260;
  return difficulty === 'inferno' ? 420 : difficulty === 'abyss' ? 280 : 180;
}

/**
 * Generate a classic DNF 2-row × 4-card clear flip board:
 * - Top Row (free): 4-pick-1 free reward (1 Gold Epic/Starlight, 1 Silver Equip, 1 Material Bundle, 1 Gold Pouch).
 * - Bottom Row (bonus): 4-pick-1 paid Golden Flip with guaranteed Super-Gold Mythic/Starlight & Apostle Marks!
 */
export function createClearCardSession(opts: CreateClearCardOptions): ClearCardSession {
  const rng = opts.rng ?? Math.random;
  const dMeta = DIFFICULTY_META[opts.difficulty];
  const gradeBonus = opts.grade === 'SSS' ? 2 : opts.grade === 'SS' ? 1 : 0;
  const raidBoost = opts.isRaid ? 4 : opts.isRift ? 3 : 0;
  const bonusCostGold = getBonusFlipCost(opts.difficulty, Boolean(opts.isRaid));

  // --- Top Row: 4 Free Cards ---
  const freeGoldItem = generateDungeonLoot(true, opts.difficulty, rng, opts.heroClass, 2 + gradeBonus + raidBoost);
  const freeSilverItem = generateDungeonLoot(false, opts.difficulty, rng, opts.heroClass, 1 + gradeBonus);
  const freeGoldAmt = Math.round((260 + Math.floor(rng() * 140)) * dMeta.rewardMult);
  const freeSun = Math.round((5 + gradeBonus) * dMeta.rewardMult);
  const freeSoul = Math.round((3 + gradeBonus) * dMeta.rewardMult);
  const freeCore = Math.max(1, Math.round(1.5 * dMeta.rewardMult));

  const freeRaw: Omit<ClearCardReward, 'id' | 'row' | 'slotIndex' | 'revealed' | 'picked'>[] = [
    {
      tier: freeGoldItem.rarity === 'mythic' ? 'mythic_gold' : 'gold',
      badgeZh: freeGoldItem.rarity === 'mythic' ? '👑 超级金牌' : '✦ 闪耀金牌',
      titleZh: `${freeGoldItem.name} +${freeGoldItem.enhance}`,
      subtitleZh: `职业专属 · ${freeGoldItem.affixText}`,
      iconSrc: `./assets/icons/${freeGoldItem.iconKey}.png`,
      gold: Math.round(120 * dMeta.rewardMult),
      equip: freeGoldItem,
      apostleMarks: opts.isRaid ? 2 : 0,
    },
    {
      tier: 'silver',
      badgeZh: '❖ 银牌战利品',
      titleZh: `${freeSilverItem.name} +${freeSilverItem.enhance}`,
      subtitleZh: `可穿戴 / 继承 / 铁匠铺强化`,
      iconSrc: `./assets/icons/${freeSilverItem.iconKey}.png`,
      gold: Math.round(80 * dMeta.rewardMult),
      equip: freeSilverItem,
    },
    {
      tier: 'silver',
      badgeZh: '❖ 锻造材料包',
      titleZh: `晨曦石×${freeSun} · 混元核×${freeCore}`,
      subtitleZh: `附赠魂晶×${freeSoul} · 铁匠铺强化增幅必备`,
      iconSrc: './assets/icons/mat_chaos.png',
      gold: 0,
      materials: { sunstone: freeSun, soulCrystal: freeSoul, chaosCore: freeCore },
    },
    {
      tier: 'bronze',
      badgeZh: '🪙 金币礼袋',
      titleZh: `赏金 +${freeGoldAmt} G`,
      subtitleZh: `含律石 ×${Math.max(1, Math.round(dMeta.rewardMult))}`,
      iconSrc: './assets/icons/mat_sunstone.png',
      gold: freeGoldAmt,
      materials: { runeStone: Math.max(1, Math.round(dMeta.rewardMult)) },
    },
  ];
  shuffleInPlace(freeRaw, rng);

  // --- Bottom Row: 4 Golden Bonus Flip Cards ---
  // Guarantee at least 1 Super-Gold Mythic/High-Starlight Jackpot card + 2 Gold cards!
  const jackpotItem = generateDungeonLoot(true, 'inferno', rng, opts.heroClass, 6 + gradeBonus + raidBoost);
  // Upgrade to Mythic jackpot on high rolls or SSS/Inferno/Raid for exhilarating DNF Gold Flip dopamine!
  const mythicChance =
    (opts.difficulty === 'inferno' ? 0.52 : opts.difficulty === 'abyss' ? 0.36 : 0.24) +
    (opts.grade === 'SSS' ? 0.14 : 0) +
    (opts.isRaid ? 0.2 : 0);
  if (rng() < mythicChance && jackpotItem.rarity !== 'mythic') {
    jackpotItem.rarity = 'mythic';
    jackpotItem.name = jackpotItem.name.replace(/^[^·]+·/, '神话 ·');
    jackpotItem.enhance = Math.max(jackpotItem.enhance, 10);
    jackpotItem.baseAtk = Math.round(jackpotItem.baseAtk * 1.24);
    jackpotItem.baseHp = Math.round(jackpotItem.baseHp * 1.22);
  }
  const bonusEquip2 = generateDungeonLoot(true, opts.difficulty, rng, opts.heroClass, 3 + gradeBonus + raidBoost);
  const bonusMarks = opts.isRaid ? 4 : opts.difficulty === 'inferno' ? 3 : 2;
  const bonusCore = Math.round((3 + gradeBonus) * dMeta.rewardMult);
  const bonusRune = Math.round((3 + gradeBonus) * dMeta.rewardMult);
  const bonusBigGold = Math.round(580 * dMeta.rewardMult);

  const bonusRaw: Omit<ClearCardReward, 'id' | 'row' | 'slotIndex' | 'revealed' | 'picked'>[] = [
    {
      tier: 'mythic_gold',
      badgeZh: jackpotItem.rarity === 'mythic' ? '👑 超级金牌 · 神话' : '👑 超级金牌 · 毕业星辉',
      titleZh: `${jackpotItem.name} +${jackpotItem.enhance}`,
      subtitleZh: `附赠使徒印记 ×${bonusMarks} · 欧皇闪金！`,
      iconSrc: `./assets/icons/${jackpotItem.iconKey}.png`,
      gold: Math.round(180 * dMeta.rewardMult),
      apostleMarks: bonusMarks,
      equip: jackpotItem,
    },
    {
      tier: 'gold',
      badgeZh: '✦ 黄金装备牌',
      titleZh: `${bonusEquip2.name} +${bonusEquip2.enhance}`,
      subtitleZh: `高强星辉/传说装 · 附混元核 ×${Math.max(2, bonusCore - 1)}`,
      iconSrc: `./assets/icons/${bonusEquip2.iconKey}.png`,
      gold: 0,
      materials: { chaosCore: Math.max(2, bonusCore - 1) },
      equip: bonusEquip2,
    },
    {
      tier: 'gold',
      badgeZh: '✦ 使徒秘宝牌',
      titleZh: `使徒印记 ×${bonusMarks} · 混元核 ×${bonusCore}`,
      subtitleZh: `附律石 ×${bonusRune} · 团本商店保底加速`,
      iconSrc: './assets/icons/mat_rune.png',
      gold: 0,
      apostleMarks: bonusMarks,
      materials: { chaosCore: bonusCore, runeStone: bonusRune },
    },
    {
      tier: 'silver',
      badgeZh: '🪙 黄金财宝袋',
      titleZh: `巨额金币 +${bonusBigGold} G`,
      subtitleZh: `附晨曦石 ×${Math.round(8 * dMeta.rewardMult)} · 净赚翻倍`,
      iconSrc: './assets/icons/mat_soul.png',
      gold: bonusBigGold,
      materials: { sunstone: Math.round(8 * dMeta.rewardMult) },
    },
  ];
  shuffleInPlace(bonusRaw, rng);

  const freeCards: ClearCardReward[] = freeRaw.map((c, idx) => ({
    ...c,
    id: `free_${idx}`,
    row: 'free',
    slotIndex: idx,
    revealed: false,
    picked: false,
  }));
  const bonusCards: ClearCardReward[] = bonusRaw.map((c, idx) => ({
    ...c,
    id: `bonus_${idx}`,
    row: 'bonus',
    slotIndex: idx,
    revealed: false,
    picked: false,
  }));

  return {
    dungeonLabelZh: opts.dungeonLabelZh,
    difficulty: opts.difficulty,
    grade: opts.grade,
    bonusCostGold,
    freePickedIndex: null,
    bonusPickedIndex: null,
    freeCards,
    bonusCards,
    claimed: false,
  };
}

export function pickClearCard(
  session: ClearCardSession,
  row: ClearCardRow,
  index: number,
  currentGold: number,
): PickCardResult {
  if (index < 0 || index > 3) {
    return { ok: false, error: '无效的卡牌位置', goldSpent: 0 };
  }
  if (row === 'free') {
    if (session.freePickedIndex !== null) {
      return { ok: false, error: '免费牌已翻过啦！', goldSpent: 0 };
    }
    session.freePickedIndex = index;
    for (let i = 0; i < session.freeCards.length; i++) {
      session.freeCards[i].revealed = true;
      session.freeCards[i].picked = i === index;
    }
    return { ok: true, card: session.freeCards[index], goldSpent: 0 };
  }

  if (session.bonusPickedIndex !== null) {
    return { ok: false, error: '黄金加翻牌已翻过啦！', goldSpent: 0 };
  }
  if (currentGold < session.bonusCostGold) {
    return { ok: false, error: `金币不足（需要 ${session.bonusCostGold} G）`, goldSpent: 0 };
  }
  session.bonusPickedIndex = index;
  for (let i = 0; i < session.bonusCards.length; i++) {
    session.bonusCards[i].revealed = true;
    session.bonusCards[i].picked = i === index;
  }
  return { ok: true, card: session.bonusCards[index], goldSpent: session.bonusCostGold };
}

/**
 * Reveal any unpicked cards (e.g., if user skips bonus flip) and commit all picked rewards into InventoryState!
 */
export function collectClearCardRewards(
  session: ClearCardSession,
  inv: RpgInventoryState,
): CollectCardsResult {
  if (session.claimed) {
    return { totalGold: 0, totalMarks: 0, equipsAdded: [], materialSummary: [] };
  }
  session.claimed = true;

  // Auto-pick slot 0 of free row if player clicked finish before picking free card
  if (session.freePickedIndex === null) {
    pickClearCard(session, 'free', 0, 999999);
  }
  // Reveal all remaining cards for closure
  for (const c of session.bonusCards) c.revealed = true;

  const pickedCards: ClearCardReward[] = [];
  if (session.freePickedIndex !== null) pickedCards.push(session.freeCards[session.freePickedIndex]);
  if (session.bonusPickedIndex !== null) pickedCards.push(session.bonusCards[session.bonusPickedIndex]);

  let totalGold = 0;
  let totalMarks = 0;
  const equipsAdded: EquipItem[] = [];
  const matTotals: MaterialBag = { sunstone: 0, soulCrystal: 0, chaosCore: 0, runeStone: 0 };

  for (const card of pickedCards) {
    totalGold += card.gold;
    if (card.apostleMarks && card.apostleMarks > 0) {
      totalMarks += card.apostleMarks;
      inv.apostleMarks = (inv.apostleMarks ?? 0) + card.apostleMarks;
    }
    if (card.materials) {
      if (card.materials.sunstone) {
        inv.materials.sunstone += card.materials.sunstone;
        matTotals.sunstone += card.materials.sunstone;
      }
      if (card.materials.soulCrystal) {
        inv.materials.soulCrystal += card.materials.soulCrystal;
        matTotals.soulCrystal += card.materials.soulCrystal;
      }
      if (card.materials.chaosCore) {
        inv.materials.chaosCore += card.materials.chaosCore;
        matTotals.chaosCore += card.materials.chaosCore;
      }
      if (card.materials.runeStone) {
        inv.materials.runeStone += card.materials.runeStone;
        matTotals.runeStone += card.materials.runeStone;
      }
    }
    if (card.equip) {
      equipsAdded.push(card.equip);
      if (inv.backpack.length < 24) inv.backpack.push(card.equip);
      else if (inv.stash.length < 64) inv.stash.push(card.equip);
    }
  }

  const materialSummary: string[] = [];
  if (matTotals.sunstone > 0) materialSummary.push(`晨曦石×${matTotals.sunstone}`);
  if (matTotals.soulCrystal > 0) materialSummary.push(`魂晶×${matTotals.soulCrystal}`);
  if (matTotals.chaosCore > 0) materialSummary.push(`混元核×${matTotals.chaosCore}`);
  if (matTotals.runeStone > 0) materialSummary.push(`律石×${matTotals.runeStone}`);

  return { totalGold, totalMarks, equipsAdded, materialSummary };
}
