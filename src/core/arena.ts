import type { HeroClassId } from './types';

export interface ArenaRankDef {
  id: string;
  nameZh: string;
  minRating: number;
  color: string;
  badge: string;
  aiSpeedMult: number;
  aiAtkMult: number;
}

export const ARENA_RANKS: ArenaRankDef[] = [
  { id: 'bronze', nameZh: '青铜斗士', minRating: 1000, color: '#cd7f32', badge: '🥉', aiSpeedMult: 0.92, aiAtkMult: 0.9 },
  { id: 'silver', nameZh: '白银剑士', minRating: 1150, color: '#cbd5e1', badge: '🥈', aiSpeedMult: 0.98, aiAtkMult: 0.98 },
  { id: 'gold', nameZh: '黄金角斗士', minRating: 1300, color: '#facc15', badge: '🥇', aiSpeedMult: 1.05, aiAtkMult: 1.06 },
  { id: 'platinum', nameZh: '铂金战将', minRating: 1450, color: '#38bdf8', badge: '💠', aiSpeedMult: 1.12, aiAtkMult: 1.14 },
  { id: 'diamond', nameZh: '钻石尊者', minRating: 1600, color: '#a855f7', badge: '💎', aiSpeedMult: 1.18, aiAtkMult: 1.22 },
  { id: 'supreme', nameZh: '至尊 10', minRating: 1800, color: '#f43f5e', badge: '👑', aiSpeedMult: 1.25, aiAtkMult: 1.32 },
  { id: 'battlegod', nameZh: '斗神', minRating: 2000, color: '#fb923c', badge: '🔥', aiSpeedMult: 1.32, aiAtkMult: 1.42 },
  { id: 'warlord', nameZh: '武神 · 传奇', minRating: 2200, color: '#fef08a', badge: '⚡', aiSpeedMult: 1.4, aiAtkMult: 1.52 },
];

export interface ArenaOpponentDef {
  heroClass: HeroClassId;
  nameZh: string;
  titleZh: string;
  styleZh: string;
  preferredRange: number;
  ranged: boolean;
  projectileStyle: 'dark_wave' | 'arcane_bolt' | 'crimson_wave' | 'venom_dart' | 'silver_bullet';
  colorHex: number;
}

export const ARENA_OPPONENTS: Record<HeroClassId, ArenaOpponentDef> = {
  knight: {
    heroClass: 'knight',
    nameZh: 'PKC · 银锋圣骑',
    titleZh: '霸体压制 · 圣光连斩',
    styleZh: '近身压制，高护甲霸体拼招',
    preferredRange: 96,
    ranged: false,
    projectileStyle: 'dark_wave',
    colorHex: 0x38bdf8,
  },
  mage: {
    heroClass: 'mage',
    nameZh: 'PKC · 星穹元素师',
    titleZh: '冰环风筝 · 奥术弹幕',
    styleZh: '中远距离拉扯，高频奥术连射',
    preferredRange: 270,
    ranged: true,
    projectileStyle: 'arcane_bolt',
    colorHex: 0xc084fc,
  },
  blade: {
    heroClass: 'blade',
    nameZh: 'PKC · 圣银女剑士',
    titleZh: '高速突进 · 猩红剑气',
    styleZh: '极速贴脸浮空连舞，剑气斩击',
    preferredRange: 118,
    ranged: false,
    projectileStyle: 'crimson_wave',
    colorHex: 0xfb7185,
  },
  assassin: {
    heroClass: 'assassin',
    nameZh: 'PKC · 影刃刺客',
    titleZh: '瞬影背刺 · 翠毒飞镖',
    styleZh: '灵动绕后，快节奏破招突袭',
    preferredRange: 110,
    ranged: false,
    projectileStyle: 'venom_dart',
    colorHex: 0x34d399,
  },
  gunner: {
    heroClass: 'gunner',
    nameZh: 'PKC · 银翼枪神',
    titleZh: '双枪拉扯 · 移动射击',
    styleZh: '远距离高速银弹压制与风筝',
    preferredRange: 300,
    ranged: true,
    projectileStyle: 'silver_bullet',
    colorHex: 0x60a5fa,
  },
};

export const ARENA_ALL_CLASSES: HeroClassId[] = ['knight', 'mage', 'blade', 'assassin', 'gunner'];

export const ARENA_MATCH_DURATION_SEC = 90;
export const ARENA_FAIR_HP = 2400;
export const ARENA_BLUE_PROTECT_DAMAGE_RATIO = 0.28;
export const ARENA_BLUE_PROTECT_JUGGLE_HITS = 6;

export interface ArenaMatchState {
  ranked: boolean;
  opponentClass: HeroClassId;
  opponentNameZh: string;
  rank: ArenaRankDef;
  remainingSec: number;
  /** Tracks continuous combo damage dealt to opponent before blue gravity protection triggers */
  opponentComboDmg: number;
  opponentComboResetTimer: number;
  /** Tracks continuous combo damage dealt to player */
  playerComboDmg: number;
  playerComboResetTimer: number;
  blueProtectionCount: number;
  finished: boolean;
}

export interface ArenaSettlementResult {
  won: boolean;
  ranked: boolean;
  oldRating: number;
  newRating: number;
  ratingDelta: number;
  newWins: number;
  newStreak: number;
  oldRank: ArenaRankDef;
  newRank: ArenaRankDef;
  promoted: boolean;
  rewardGold: number;
  rewardSunstone: number;
  rewardRuneStone: number;
}

export function getArenaRank(rating: number): ArenaRankDef {
  let matched = ARENA_RANKS[0];
  for (const r of ARENA_RANKS) {
    if (rating >= r.minRating) matched = r;
  }
  return matched;
}

export function rollArenaOpponent(
  playerClass: HeroClassId,
  rng: () => number = Math.random,
): ArenaOpponentDef {
  const others = ARENA_ALL_CLASSES.filter((c) => c !== playerClass);
  const pool = others.length > 0 ? others : ARENA_ALL_CLASSES;
  const idx = Math.floor(rng() * pool.length) % pool.length;
  return ARENA_OPPONENTS[pool[idx]];
}

export function createArenaMatchState(
  opponentClass: HeroClassId,
  playerRating: number,
  ranked: boolean,
): ArenaMatchState {
  const rank = getArenaRank(playerRating);
  const opp = ARENA_OPPONENTS[opponentClass];
  return {
    ranked,
    opponentClass,
    opponentNameZh: `${rank.badge} ${opp.nameZh} [${rank.nameZh}]`,
    rank,
    remainingSec: ARENA_MATCH_DURATION_SEC,
    opponentComboDmg: 0,
    opponentComboResetTimer: 0,
    playerComboDmg: 0,
    playerComboResetTimer: 0,
    blueProtectionCount: 0,
    finished: false,
  };
}

/**
 * DNF PKC Blue Gravity Protection check:
 * Triggers when continuous combo damage reaches >= 28% maxHp OR juggle hits >= 6.
 */
export function shouldTriggerBlueProtection(
  comboDamage: number,
  maxHp: number,
  juggleHits: number,
): boolean {
  if (juggleHits >= ARENA_BLUE_PROTECT_JUGGLE_HITS) return true;
  return comboDamage >= Math.max(1, maxHp) * ARENA_BLUE_PROTECT_DAMAGE_RATIO;
}

export function decideArenaWinnerOnTimeout(playerHpPct: number, opponentHpPct: number): boolean {
  return playerHpPct >= opponentHpPct;
}

export function settleArenaMatch(
  currentRating: number,
  currentWins: number,
  currentStreak: number,
  won: boolean,
  ranked: boolean,
): ArenaSettlementResult {
  const oldRating = Math.max(1000, Math.round(currentRating || 1000));
  const oldRank = getArenaRank(oldRating);
  const newStreak = won ? currentStreak + 1 : 0;
  const newWins = won ? currentWins + 1 : currentWins;

  let ratingDelta = 0;
  if (ranked) {
    if (won) {
      const streakBonus = Math.min(20, Math.max(0, newStreak - 1) * 6);
      ratingDelta = 38 + streakBonus;
    } else {
      ratingDelta = -18;
    }
  }
  const newRating = Math.max(1000, oldRating + ratingDelta);
  const actualDelta = newRating - oldRating;
  const newRank = getArenaRank(newRating);
  const promoted = newRank.minRating > oldRank.minRating;

  const rewardGold = won ? (ranked ? 360 + Math.min(180, newStreak * 30) : 180) : 90;
  const rewardSunstone = won ? (ranked ? 4 : 2) : 1;
  const rewardRuneStone = won && ranked ? 2 : 0;

  return {
    won,
    ranked,
    oldRating,
    newRating,
    ratingDelta: actualDelta,
    newWins,
    newStreak,
    oldRank,
    newRank,
    promoted,
    rewardGold,
    rewardSunstone,
    rewardRuneStone,
  };
}
