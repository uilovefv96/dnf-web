import { createInitialBountyState, type BountyProgressState } from './bounty.ts';
import {
  createDefaultRunes,
  createDefaultRunesByClass,
  ensureDualClassInventory,
  type RpgInventoryState,
  type StatAllocation,
} from './rpg.ts';
import type { HeroClassId, SkillRuneLoadout } from './types';

export const SAVE_VERSION = 5;
export const SAVE_PRIMARY_KEY = 'anxizhen_arpg_save_v1';
export const SAVE_BACKUP_KEY = 'anxizhen_arpg_save_v1_bak';

export type DungeonDifficulty = 'normal' | 'abyss' | 'inferno';

export interface SaveSnapshotV1 {
  version: number;
  savedAt: number;
  chapter: number;
  heroLevel: number;
  heroExp: number;
  statPoints: number;
  alloc: StatAllocation;
  townGold: number;
  hpPotions: number;
  mpPotions: number;
  weaponPlus: number;
  wildsCleared: boolean;
  bossCleared: boolean;
  chestOpened: boolean;
  difficulty: DungeonDifficulty;
  heroClass?: HeroClassId;
  highestTowerFloor?: number;
  runesByClass?: Record<HeroClassId, SkillRuneLoadout>;
  inventory: RpgInventoryState;
  bounties?: BountyProgressState;
}

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LoadSaveResult {
  snapshot: SaveSnapshotV1 | null;
  restoredFromBackup: boolean;
  error?: string;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function validateAndMigrateSave(raw: unknown): {
  snapshot: SaveSnapshotV1 | null;
  error?: string;
} {
  if (!isPlainObject(raw)) {
    return { snapshot: null, error: '存档格式损坏（非 JSON 对象）' };
  }
  const v = typeof raw.version === 'number' ? Math.trunc(raw.version) : 1;
  if (v > SAVE_VERSION) {
    return { snapshot: null, error: `存档版本 v${v} 高于当前游戏版本 v${SAVE_VERSION}，已拒绝加载` };
  }

  // Defensive validation of essential numeric/inventory fields
  if (
    typeof raw.heroLevel !== 'number' ||
    typeof raw.townGold !== 'number' ||
    !isPlainObject(raw.inventory) ||
    !isPlainObject(raw.inventory.equipped) ||
    !Array.isArray(raw.inventory.backpack) ||
    !Array.isArray(raw.inventory.stash) ||
    !isPlainObject(raw.inventory.materials)
  ) {
    return { snapshot: null, error: '存档缺少必要字段，已跳过损坏数据' };
  }

  const rawAlloc = isPlainObject(raw.alloc) ? raw.alloc : {};
  const diffRaw = raw.difficulty;
  const difficulty: DungeonDifficulty =
    diffRaw === 'abyss' || diffRaw === 'inferno' ? diffRaw : 'normal';

  const rawBounties = isPlainObject(raw.bounties) ? raw.bounties : null;
  const bounties: BountyProgressState =
    rawBounties &&
    isPlainObject(rawBounties.progress) &&
    isPlainObject(rawBounties.claimed) &&
    isPlainObject(rawBounties.completedTimes)
      ? {
          progress: rawBounties.progress as Record<string, number>,
          claimed: rawBounties.claimed as Record<string, boolean>,
          completedTimes: rawBounties.completedTimes as Record<string, number>,
        }
      : createInitialBountyState();

  const heroClass: HeroClassId =
    raw.heroClass === 'mage' ? 'mage' : raw.heroClass === 'assassin' ? 'assassin' : 'knight';

  const rawRunes = isPlainObject(raw.runesByClass) ? raw.runesByClass : null;
  const parseRuneSet = (obj: unknown): SkillRuneLoadout => {
    if (!isPlainObject(obj)) return createDefaultRunes();
    return {
      s1: obj.s1 === 'B' ? 'B' : 'A',
      s2: obj.s2 === 'B' ? 'B' : 'A',
      s3: obj.s3 === 'B' ? 'B' : 'A',
      s4: obj.s4 === 'B' ? 'B' : 'A',
    };
  };
  const runesByClass: Record<HeroClassId, SkillRuneLoadout> = {
    knight: parseRuneSet(rawRunes?.knight),
    mage: parseRuneSet(rawRunes?.mage),
    assassin: parseRuneSet(rawRunes?.assassin),
  };

  const highestTowerFloor =
    typeof raw.highestTowerFloor === 'number' ? Math.max(0, Math.trunc(raw.highestTowerFloor)) : 0;

  const snapshot: SaveSnapshotV1 = {
    version: SAVE_VERSION,
    savedAt: typeof raw.savedAt === 'number' ? raw.savedAt : Date.now(),
    chapter: typeof raw.chapter === 'number' ? Math.max(0, Math.trunc(raw.chapter)) : 0,
    heroLevel: Math.max(1, Math.trunc(raw.heroLevel)),
    heroExp: typeof raw.heroExp === 'number' ? Math.max(0, Math.trunc(raw.heroExp)) : 0,
    statPoints: typeof raw.statPoints === 'number' ? Math.max(0, Math.trunc(raw.statPoints)) : 0,
    alloc: {
      str: typeof rawAlloc.str === 'number' ? Math.max(0, Math.trunc(rawAlloc.str)) : 0,
      vit: typeof rawAlloc.vit === 'number' ? Math.max(0, Math.trunc(rawAlloc.vit)) : 0,
      agi: typeof rawAlloc.agi === 'number' ? Math.max(0, Math.trunc(rawAlloc.agi)) : 0,
    },
    townGold: Math.max(0, Math.trunc(raw.townGold)),
    hpPotions: typeof raw.hpPotions === 'number' ? Math.max(0, Math.trunc(raw.hpPotions)) : 6,
    mpPotions: typeof raw.mpPotions === 'number' ? Math.max(0, Math.trunc(raw.mpPotions)) : 4,
    weaponPlus: typeof raw.weaponPlus === 'number' ? Math.max(0, Math.trunc(raw.weaponPlus)) : 0,
    wildsCleared: Boolean(raw.wildsCleared),
    bossCleared: Boolean(raw.bossCleared),
    chestOpened: Boolean(raw.chestOpened),
    difficulty,
    heroClass,
    highestTowerFloor,
    runesByClass: rawRunes ? runesByClass : createDefaultRunesByClass(),
    inventory: ensureDualClassInventory(raw.inventory as unknown as RpgInventoryState, heroClass),
    bounties,
  };

  return { snapshot };
}

/**
 * Atomic-style dual-slot save: preserve last good primary in backup key before updating primary.
 */
export function writeSaveAtomic(storage: StorageAdapter, snapshot: SaveSnapshotV1): boolean {
  try {
    const payload: SaveSnapshotV1 = {
      ...snapshot,
      version: SAVE_VERSION,
      savedAt: Date.now(),
    };
    const serialized = JSON.stringify(payload);
    const prev = storage.getItem(SAVE_PRIMARY_KEY);
    if (prev) {
      try {
        const parsedPrev = JSON.parse(prev);
        if (validateAndMigrateSave(parsedPrev).snapshot) {
          storage.setItem(SAVE_BACKUP_KEY, prev);
        }
      } catch {
        // Ignore corrupted previous primary; do not overwrite good backup
      }
    }
    storage.setItem(SAVE_PRIMARY_KEY, serialized);
    return true;
  } catch {
    return false;
  }
}

export function loadSaveDefensive(storage: StorageAdapter): LoadSaveResult {
  const tryParse = (key: string): { snapshot: SaveSnapshotV1 | null; error?: string } => {
    const text = storage.getItem(key);
    if (!text) return { snapshot: null };
    try {
      const parsed = JSON.parse(text);
      return validateAndMigrateSave(parsed);
    } catch {
      return { snapshot: null, error: 'JSON 解析失败' };
    }
  };

  const primary = tryParse(SAVE_PRIMARY_KEY);
  if (primary.snapshot) {
    return { snapshot: primary.snapshot, restoredFromBackup: false };
  }
  // If primary failed specifically because of a newer version, refuse without silent downgrade
  if (primary.error && primary.error.includes('高于当前游戏版本')) {
    return { snapshot: null, restoredFromBackup: false, error: primary.error };
  }

  const backup = tryParse(SAVE_BACKUP_KEY);
  if (backup.snapshot) {
    return { snapshot: backup.snapshot, restoredFromBackup: true, error: primary.error };
  }
  return { snapshot: null, restoredFromBackup: false, error: primary.error ?? backup.error };
}

export function clearSavedGame(storage: StorageAdapter): void {
  try {
    storage.removeItem(SAVE_PRIMARY_KEY);
    storage.removeItem(SAVE_BACKUP_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getBrowserStorage(): StorageAdapter | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}
