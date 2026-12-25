import { createInitialBountyState, type BountyProgressState } from './bounty.ts';
import {
  CLASS_META,
  createDefaultRunes,
  createDefaultRunesByClass,
  createDefaultSkillLevels,
  createStarterInventory,
  ensureDualClassInventory,
  type EquipItem,
  type RpgInventoryState,
  type StatAllocation,
  type TitleId,
} from './rpg.ts';
import type { HeroClassId, PetId, SkillLevelLoadout, SkillRuneLoadout, WingId } from './types';

export const SAVE_VERSION = 5;
export const SAVE_PRIMARY_KEY = 'anxizhen_arpg_save_v1';
export const SAVE_BACKUP_KEY = 'anxizhen_arpg_save_v1_bak';
export const MAX_CHARACTER_SLOTS = 4;

export type DungeonDifficulty = 'normal' | 'abyss' | 'inferno';

export type ControlScheme = 'wasd' | 'dnf';
export type TouchControlsMode = 'auto' | 'on' | 'off';

export interface GameSettings {
  sfxEnabled: boolean;
  bgmEnabled: boolean;
  sfxVolume: number; // 0..1
  bgmVolume: number; // 0..1
  shakeEnabled: boolean;
  lowVfx: boolean;
  controlScheme: ControlScheme;
  controlSchemeChosen?: boolean;
  touchControlsMode?: TouchControlsMode;
  unlockAllDungeons: boolean;
}

export function createDefaultSettings(): GameSettings {
  return {
    sfxEnabled: true,
    bgmEnabled: true,
    sfxVolume: 0.75,
    bgmVolume: 0.45,
    shakeEnabled: true,
    lowVfx: false,
    controlScheme: 'wasd',
    controlSchemeChosen: false,
    touchControlsMode: 'auto',
    unlockAllDungeons: false,
  };
}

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

export interface CharacterSaveSlot {
  id: string;
  name: string;
  heroClass: HeroClassId;
  createdAt: number;
  lastPlayedAt: number;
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
  highestTowerFloor?: number;
  highestRiftClear?: number;
  pvpRating?: number;
  pvpWins?: number;
  pvpStreak?: number;
  runesByClass?: Record<HeroClassId, SkillRuneLoadout>;
  skillLevels?: SkillLevelLoadout;
  activePet?: PetId;
  activeWing?: WingId;
  activeTitle?: TitleId;
  unlockedTitles?: TitleId[];
  abyssPillarsBroken?: number;
  apostleCleared?: boolean;
  storySeen?: string[];
  storyChoices?: Record<string, string>;
  inventory: RpgInventoryState;
  bounties: BountyProgressState;
}

export interface HallOfFameRecord {
  bestTowerFloor: number;
  bestTowerHeroName: string;
  bestTraining20s: number;
  bestTrainingHeroName: string;
}

export interface AccountSaveV5 {
  version: number;
  savedAt: number;
  activeCharacterId: string | null;
  sharedStash: EquipItem[];
  epicCodex?: string[];
  hallOfFame?: HallOfFameRecord;
  settings: GameSettings;
  characters: CharacterSaveSlot[];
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

export interface LoadAccountSaveResult {
  account: AccountSaveV5 | null;
  restoredFromBackup: boolean;
  migratedFromLegacy: boolean;
  error?: string;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function parseHeroClass(raw: unknown): HeroClassId {
  if (raw === 'mage' || raw === 'blade' || raw === 'assassin' || raw === 'gunner' || raw === 'knight') return raw;
  return 'knight';
}

function parseSettings(raw: unknown): GameSettings {
  const def = createDefaultSettings();
  if (!isPlainObject(raw)) return def;
  const clamp01 = (val: unknown, fb: number) =>
    typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.min(1, val)) : fb;
  return {
    sfxEnabled: typeof raw.sfxEnabled === 'boolean' ? raw.sfxEnabled : def.sfxEnabled,
    bgmEnabled: typeof raw.bgmEnabled === 'boolean' ? raw.bgmEnabled : def.bgmEnabled,
    sfxVolume: clamp01(raw.sfxVolume, def.sfxVolume),
    bgmVolume: clamp01(raw.bgmVolume, def.bgmVolume),
    shakeEnabled: typeof raw.shakeEnabled === 'boolean' ? raw.shakeEnabled : def.shakeEnabled,
    lowVfx: typeof raw.lowVfx === 'boolean' ? raw.lowVfx : def.lowVfx,
    controlScheme: raw.controlScheme === 'dnf' ? 'dnf' : 'wasd',
    controlSchemeChosen: typeof raw.controlSchemeChosen === 'boolean' ? raw.controlSchemeChosen : false,
    touchControlsMode:
      raw.touchControlsMode === 'on' || raw.touchControlsMode === 'off' ? raw.touchControlsMode : 'auto',
    unlockAllDungeons: typeof raw.unlockAllDungeons === 'boolean' ? raw.unlockAllDungeons : false,
  };
}

export function createCharacterSlot(
  name: string,
  heroClass: HeroClassId,
  now: number = Date.now(),
): CharacterSaveSlot {
  const cleanName = name.trim().slice(0, 12) || CLASS_META[heroClass].nameZh;
  const inv = createStarterInventory(heroClass);
  // Stash is shared at account level; keep per-character stash empty (synced on load)
  inv.stash = [];
  return {
    id: `char_${now}_${Math.floor(Math.random() * 10000)}`,
    name: cleanName,
    heroClass,
    createdAt: now,
    lastPlayedAt: now,
    chapter: 0,
    heroLevel: 1,
    heroExp: 0,
    statPoints: 0,
    alloc: { str: 0, vit: 0, agi: 0 },
    townGold: 120,
    hpPotions: 6,
    mpPotions: 4,
    weaponPlus: 0,
    wildsCleared: false,
    bossCleared: false,
    chestOpened: false,
    difficulty: 'normal',
    highestTowerFloor: 0,
    highestRiftClear: 0,
    runesByClass: createDefaultRunesByClass(),
    inventory: inv,
    bounties: createInitialBountyState(),
  };
}

export function createEmptyAccountSave(now: number = Date.now()): AccountSaveV5 {
  const starterInv = createStarterInventory('knight');
  return {
    version: SAVE_VERSION,
    savedAt: now,
    activeCharacterId: null,
    sharedStash: starterInv.stash,
    settings: createDefaultSettings(),
    characters: [],
  };
}

function parseSingleCharacterFields(raw: Record<string, unknown>): SaveSnapshotV1 | null {
  if (
    typeof raw.heroLevel !== 'number' ||
    typeof raw.townGold !== 'number' ||
    !isPlainObject(raw.inventory) ||
    !isPlainObject(raw.inventory.equipped) ||
    !Array.isArray(raw.inventory.backpack) ||
    !Array.isArray(raw.inventory.stash) ||
    !isPlainObject(raw.inventory.materials)
  ) {
    return null;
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

  const heroClass = parseHeroClass(raw.heroClass);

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
    blade: parseRuneSet(rawRunes?.blade),
    gunner: parseRuneSet(rawRunes?.gunner),
  };

  const highestTowerFloor =
    typeof raw.highestTowerFloor === 'number' ? Math.max(0, Math.trunc(raw.highestTowerFloor)) : 0;

  return {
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
  const parsed = parseSingleCharacterFields(raw);
  if (!parsed) {
    return { snapshot: null, error: '存档缺少必要字段，已跳过损坏数据' };
  }
  return { snapshot: parsed };
}

export function validateAndMigrateAccountSave(raw: unknown): {
  account: AccountSaveV5 | null;
  migratedFromLegacy: boolean;
  error?: string;
} {
  if (!isPlainObject(raw)) {
    return { account: null, migratedFromLegacy: false, error: '存档格式损坏（非 JSON 对象）' };
  }
  const v = typeof raw.version === 'number' ? Math.trunc(raw.version) : 1;
  if (v > SAVE_VERSION) {
    return {
      account: null,
      migratedFromLegacy: false,
      error: `存档版本 v${v} 高于当前游戏版本 v${SAVE_VERSION}，已拒绝加载`,
    };
  }

  // v5 multi-character account save
  if (Array.isArray(raw.characters)) {
    const characters: CharacterSaveSlot[] = [];
    for (const entry of raw.characters.slice(0, MAX_CHARACTER_SLOTS)) {
      if (!isPlainObject(entry)) continue;
      const fields = parseSingleCharacterFields(entry);
      if (!fields) continue;
      const cls = fields.heroClass ?? 'knight';
      const now = Date.now();
      characters.push({
        id: typeof entry.id === 'string' && entry.id.trim() ? entry.id : `char_${now}_${characters.length}`,
        name:
          typeof entry.name === 'string' && entry.name.trim()
            ? entry.name.trim().slice(0, 12)
            : CLASS_META[cls].nameZh,
        heroClass: cls,
        createdAt: typeof entry.createdAt === 'number' ? entry.createdAt : fields.savedAt,
        lastPlayedAt: typeof entry.lastPlayedAt === 'number' ? entry.lastPlayedAt : fields.savedAt,
        chapter: fields.chapter,
        heroLevel: fields.heroLevel,
        heroExp: fields.heroExp,
        statPoints: fields.statPoints,
        alloc: fields.alloc,
        townGold: fields.townGold,
        hpPotions: fields.hpPotions,
        mpPotions: fields.mpPotions,
        weaponPlus: fields.weaponPlus,
        wildsCleared: fields.wildsCleared,
        bossCleared: fields.bossCleared,
        chestOpened: fields.chestOpened,
        difficulty: fields.difficulty,
        highestTowerFloor: fields.highestTowerFloor ?? 0,
        runesByClass: fields.runesByClass ?? createDefaultRunesByClass(),
        skillLevels: isPlainObject(entry.skillLevels)
          ? {
              s1: Math.max(1, Math.min(10, Math.trunc(Number(entry.skillLevels.s1) || 1))),
              s2: Math.max(1, Math.min(10, Math.trunc(Number(entry.skillLevels.s2) || 1))),
              s3: Math.max(1, Math.min(10, Math.trunc(Number(entry.skillLevels.s3) || 1))),
              s4: Math.max(1, Math.min(10, Math.trunc(Number(entry.skillLevels.s4) || 1))),
            }
          : createDefaultSkillLevels(),
        activePet:
          entry.activePet === 'moon_cat' || entry.activePet === 'sakura_spirit'
            ? entry.activePet
            : 'star_dragon',
        activeWing:
          entry.activeWing === 'seraph_gold' ||
          entry.activeWing === 'abyss_crimson' ||
          entry.activeWing === 'starlight_ice'
            ? entry.activeWing
            : 'none',
        activeTitle:
          entry.activeTitle === 'abyss_hunter' ||
          entry.activeTitle === 'tower_conqueror' ||
          entry.activeTitle === 'apostle_slayer' ||
          entry.activeTitle === 'sky_sovereign'
            ? entry.activeTitle
            : 'guardian',
        unlockedTitles: Array.isArray(entry.unlockedTitles)
          ? (entry.unlockedTitles.filter(
              (t): t is TitleId =>
                t === 'guardian' ||
                t === 'abyss_hunter' ||
                t === 'tower_conqueror' ||
                t === 'apostle_slayer' ||
                t === 'sky_sovereign',
            ))
          : ['guardian'],
        abyssPillarsBroken:
          typeof entry.abyssPillarsBroken === 'number' ? Math.max(0, Math.trunc(entry.abyssPillarsBroken)) : 0,
        apostleCleared: Boolean(entry.apostleCleared),
        storySeen: Array.isArray(entry.storySeen)
          ? entry.storySeen.filter((s): s is string => typeof s === 'string')
          : [],
        storyChoices:
          isPlainObject(entry.storyChoices)
            ? Object.fromEntries(
                Object.entries(entry.storyChoices).filter(
                  (kv): kv is [string, string] => typeof kv[0] === 'string' && typeof kv[1] === 'string',
                ),
              )
            : {},
        inventory: fields.inventory,
        bounties: fields.bounties ?? createInitialBountyState(),
      });
    }

    const sharedStash: EquipItem[] = Array.isArray(raw.sharedStash)
      ? (raw.sharedStash as EquipItem[]).slice(0, 64)
      : [];
    for (const it of sharedStash) {
      if (
        it &&
        it.heroClass !== 'knight' &&
        it.heroClass !== 'mage' &&
        it.heroClass !== 'assassin' &&
        it.heroClass !== 'blade' &&
        it.heroClass !== 'gunner'
      ) {
        it.heroClass = 'knight';
      }
    }

    const activeId =
      typeof raw.activeCharacterId === 'string' && characters.some((c) => c.id === raw.activeCharacterId)
        ? raw.activeCharacterId
        : (characters[0]?.id ?? null);

    const epicCodex: string[] = Array.isArray(raw.epicCodex)
      ? Array.from(new Set(raw.epicCodex.filter((k): k is string => typeof k === 'string')))
      : [];
    const rawHof = isPlainObject(raw.hallOfFame) ? raw.hallOfFame : null;
    const hallOfFame: HallOfFameRecord = {
      bestTowerFloor: typeof rawHof?.bestTowerFloor === 'number' ? Math.max(0, Math.trunc(rawHof.bestTowerFloor)) : 0,
      bestTowerHeroName: typeof rawHof?.bestTowerHeroName === 'string' ? rawHof.bestTowerHeroName : '',
      bestTraining20s: typeof rawHof?.bestTraining20s === 'number' ? Math.max(0, Math.trunc(rawHof.bestTraining20s)) : 0,
      bestTrainingHeroName: typeof rawHof?.bestTrainingHeroName === 'string' ? rawHof.bestTrainingHeroName : '',
    };

    return {
      account: {
        version: SAVE_VERSION,
        savedAt: typeof raw.savedAt === 'number' ? raw.savedAt : Date.now(),
        activeCharacterId: activeId,
        sharedStash,
        epicCodex,
        hallOfFame,
        settings: parseSettings(raw.settings),
        characters,
      },
      migratedFromLegacy: false,
    };
  }

  // Legacy v1..v4 single-character snapshot -> migrate cleanly into Slot 1 + sharedStash!
  const legacy = parseSingleCharacterFields(raw);
  if (!legacy) {
    return { account: null, migratedFromLegacy: false, error: '存档缺少必要字段，已跳过损坏数据' };
  }
  const cls = legacy.heroClass ?? 'knight';
  const sharedStash = [...legacy.inventory.stash].slice(0, 64);
  legacy.inventory.stash = [];

  const migratedChar: CharacterSaveSlot = {
    id: 'char_migrated_1',
    name: CLASS_META[cls].nameZh,
    heroClass: cls,
    createdAt: legacy.savedAt,
    lastPlayedAt: legacy.savedAt,
    chapter: legacy.chapter,
    heroLevel: legacy.heroLevel,
    heroExp: legacy.heroExp,
    statPoints: legacy.statPoints,
    alloc: legacy.alloc,
    townGold: legacy.townGold,
    hpPotions: legacy.hpPotions,
    mpPotions: legacy.mpPotions,
    weaponPlus: legacy.weaponPlus,
    wildsCleared: legacy.wildsCleared,
    bossCleared: legacy.bossCleared,
    chestOpened: legacy.chestOpened,
    difficulty: legacy.difficulty,
    highestTowerFloor: legacy.highestTowerFloor ?? 0,
    runesByClass: legacy.runesByClass ?? createDefaultRunesByClass(),
    inventory: legacy.inventory,
    bounties: legacy.bounties ?? createInitialBountyState(),
  };

  return {
    account: {
      version: SAVE_VERSION,
      savedAt: legacy.savedAt,
      activeCharacterId: migratedChar.id,
      sharedStash,
      settings: createDefaultSettings(),
      characters: [migratedChar],
    },
    migratedFromLegacy: true,
  };
}

export function deleteCharacterFromAccount(account: AccountSaveV5, characterId: string): boolean {
  const idx = account.characters.findIndex((c) => c.id === characterId);
  if (idx < 0) return false;
  account.characters.splice(idx, 1);
  if (account.activeCharacterId === characterId) {
    account.activeCharacterId = account.characters[0]?.id ?? null;
  }
  // sharedStash is intentionally preserved so other/future characters inherit stored gear!
  return true;
}

/**
 * Atomic-style dual-slot save for legacy SaveSnapshotV1 (kept for backward compatibility).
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
        if (validateAndMigrateSave(parsedPrev).snapshot || validateAndMigrateAccountSave(parsedPrev).account) {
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

export function writeAccountSaveAtomic(storage: StorageAdapter, account: AccountSaveV5): boolean {
  try {
    const payload: AccountSaveV5 = {
      ...account,
      version: SAVE_VERSION,
      savedAt: Date.now(),
    };
    const serialized = JSON.stringify(payload);
    const prev = storage.getItem(SAVE_PRIMARY_KEY);
    if (prev) {
      try {
        const parsedPrev = JSON.parse(prev);
        if (validateAndMigrateAccountSave(parsedPrev).account) {
          storage.setItem(SAVE_BACKUP_KEY, prev);
        }
      } catch {
        // Preserve known-good backup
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
  if (primary.error && primary.error.includes('高于当前游戏版本')) {
    return { snapshot: null, restoredFromBackup: false, error: primary.error };
  }

  const backup = tryParse(SAVE_BACKUP_KEY);
  if (backup.snapshot) {
    return { snapshot: backup.snapshot, restoredFromBackup: true, error: primary.error };
  }
  return { snapshot: null, restoredFromBackup: false, error: primary.error ?? backup.error };
}

export function loadAccountSaveDefensive(storage: StorageAdapter): LoadAccountSaveResult {
  const tryParse = (
    key: string,
  ): { account: AccountSaveV5 | null; migratedFromLegacy: boolean; error?: string } => {
    const text = storage.getItem(key);
    if (!text) return { account: null, migratedFromLegacy: false };
    try {
      const parsed = JSON.parse(text);
      return validateAndMigrateAccountSave(parsed);
    } catch {
      return { account: null, migratedFromLegacy: false, error: 'JSON 解析失败' };
    }
  };

  const primary = tryParse(SAVE_PRIMARY_KEY);
  if (primary.account) {
    return {
      account: primary.account,
      restoredFromBackup: false,
      migratedFromLegacy: primary.migratedFromLegacy,
    };
  }
  if (primary.error && primary.error.includes('高于当前游戏版本')) {
    return {
      account: null,
      restoredFromBackup: false,
      migratedFromLegacy: false,
      error: primary.error,
    };
  }

  const backup = tryParse(SAVE_BACKUP_KEY);
  if (backup.account) {
    return {
      account: backup.account,
      restoredFromBackup: true,
      migratedFromLegacy: backup.migratedFromLegacy,
      error: primary.error,
    };
  }
  return {
    account: null,
    restoredFromBackup: false,
    migratedFromLegacy: false,
    error: primary.error ?? backup.error,
  };
}

export function clearSavedGame(storage: StorageAdapter): void {
  try {
    storage.removeItem(SAVE_PRIMARY_KEY);
    storage.removeItem(SAVE_BACKUP_KEY);
  } catch {
    // ignore
  }
}

export function getBrowserStorage(): StorageAdapter | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore
  }
  return null;
}

const SAVE_CODE_PREFIX = 'ANXIZHEN_V5:';

/** Export full multi-character AccountSaveV5 into a portable UTF-8-safe Base64 backup code. */
export function exportAccountSaveCode(account: AccountSaveV5): string {
  const json = JSON.stringify({ ...account, version: SAVE_VERSION, savedAt: Date.now() });
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return SAVE_CODE_PREFIX + btoa(bin);
}

/** Validate & import a portable account save code cleanly without risking corrupt state. */
export function importAccountSaveCode(code: string): { account: AccountSaveV5 | null; error?: string } {
  const trimmed = code.trim();
  if (!trimmed.startsWith(SAVE_CODE_PREFIX)) {
    return { account: null, error: '存档码格式无效（必须以 ANXIZHEN_V5: 开头）' };
  }
  try {
    const b64 = trimmed.slice(SAVE_CODE_PREFIX.length);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as unknown;
    const res = validateAndMigrateAccountSave(parsed);
    if (!res.account) return { account: null, error: res.error ?? '存档码解析失败' };
    return { account: res.account };
  } catch {
    return { account: null, error: '存档码已损坏或被截断，请检查复制完整性' };
  }
}
