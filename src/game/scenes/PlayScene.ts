import Phaser from 'phaser';
import {
  ARENA_OPPONENTS,
  createArenaMatchState,
  decideArenaWinnerOnTimeout,
  getArenaRank,
  rollArenaOpponent,
  settleArenaMatch,
  type ArenaMatchState,
} from '../../core/arena';
import {
  claimBountyReward,
  countClaimableBounties,
  createInitialBountyState,
  type BountyProgressState,
} from '../../core/bounty';
import { GameFeelController } from '../../core/feel';
import {
  buyRaidShopItem,
  CLASS_META,
  collectCodexFromItems,
  computeEnemyCombatPower,
  computeHeroStats,
  createDefaultRunesByClass,
  createDefaultSkillLevels,
  createStarterInventory,
  DIFFICULTY_META,
  expForNextLevel,
  generateDungeonLoot,
  getAvailableSp,
  getTowerFloorConfig,
  MAX_SKILL_LEVEL,
  PET_META,
  RAID_SHOP_OFFERS,
  sellBackpackItems,
  SKILL_RUNE_DEFS,
  syncActiveClassEquipment,
  TITLE_META,
  WING_META,
  type DungeonDifficulty,
  type EquipItem,
  type MaterialKey,
  type RpgInventoryState,
  type StatAllocation,
  type TitleId,
} from '../../core/rpg';
import {
  BOON_MAP,
  computeBoonEffects,
  createRoguelikeRunState,
  RIFT_STAGES,
  rollBoonChoices,
  type BoonId,
  type RoguelikeRunState,
} from '../../core/roguelike';
import {
  type CharacterSaveSlot,
  type GameSettings,
} from '../../core/save';
import {
  computeGrade,
  createRunState,
  enterArenaMatch,
  enterCustomRoom,
  enterRoom,
  STAGE,
  stepSimulation,
  type WorldRunState,
} from '../../core/simulation';
import {
  buildGridRoomDef,
  detectGridPortalHit,
  generateDungeonGrid,
  getCurrentGridCell,
  getGridMinimapSnapshot,
  getGridThemeBgKey,
  getSpawnForEntryDirection,
  markCurrentGridCellCleared,
  moveGridCell,
  type DungeonGridMap,
  type GridCell,
  type GridThemeId,
} from '../../core/dungeonMap';
import {
  collectClearCardRewards,
  createClearCardSession,
  type ClearCardSession,
} from '../../core/clearCards';
import {
  getChapterMeta,
  getDungeonUnlocks,
  grantStorySceneReward,
  resolveStoryScene,
  type DungeonUnlockState,
  type StorySceneId,
} from '../../core/storyEngine';
import { clearCardsOverlay } from '../clearCardsOverlay';
import { storyTheatreOverlay } from '../storyTheatreOverlay';
import {
  getTownActorsForZone,
  TOWN_ZONES,
  type TownActorDef,
  type TownActorId,
  type TownZoneId,
} from '../../core/townZones';
import type {
  EnemyState,
  HeroClassId,
  InputSnapshot,
  PetId,
  RuneChoice,
  SimEvent,
  SkillLevelLoadout,
  SkillRuneLoadout,
  WingId,
} from '../../core/types';
import { arcadeSound } from '../audio';
import { adventureHubOverlay, type AdventureTabId } from '../adventureHubOverlay';
import { charSelectOverlay } from '../charSelectOverlay';
import { hudOverlay, type MinimapDot } from '../hudOverlay';
import { roguelikeOverlay } from '../roguelikeOverlay';
import { rpgPanels } from '../rpgPanels';
import { DnfVfxEngine } from '../vfxEngine';
import { ensureDungeonAssetsLoaded, ensureTownZoneLoaded } from '../systems/AssetLoader';
import { GridPortalRenderer } from '../systems/GridPortalRenderer';
import { DpsTracker } from '../systems/DpsTracker';
import { processDungeonEvents } from '../systems/DungeonEventHandler';
import { renderDungeonVfxFrame } from '../systems/DungeonVfxRenderer';
import { FloorLootSystem } from '../systems/FloorLootSystem';
import { GamepadInputManager } from '../systems/GamepadInput';
import { PetWingRenderer } from '../systems/PetWingRenderer';
import { AccountSaveManager } from '../systems/SaveManager';
import { touchControls } from '../systems/TouchControls';
import { CombatVfxPools } from '../systems/VfxPools';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 1920;
export const WORLD_H = 1080;

const HERO_TOWN_SCALE = 0.62;
const HERO_DUNGEON_SCALE = 0.66;

type TownActor = TownActorDef;

interface SlashEffect {
  x: number;
  y: number;
  facing: 1 | -1;
  vfx: string;
  life: number;
  maxLife: number;
}

interface FloatingText {
  obj: Phaser.GameObjects.Text;
  vy: number;
  life: number;
  maxLife: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
  size: number;
  life: number;
  maxLife: number;
}

interface Petal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  color: number;
}

interface DustPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  color: number;
}

interface Dove {
  x: number;
  y: number;
  vx: number;
  vy: number;
  wingPhase: number;
  alt: number;
}

interface HitFlare {
  x: number;
  y: number;
  color: number;
  radius: number;
  life: number;
  maxLife: number;
}

const WALK_FRAMES = ['hero_walk_0', 'hero_walk_1', 'hero_walk_2', 'hero_walk_3'] as const;
const MAGE_WALK_FRAMES = ['mage_walk_0', 'mage_walk_1', 'mage_walk_2', 'mage_walk_3'] as const;
const ASSASSIN_WALK_FRAMES = ['assassin_walk_0', 'assassin_walk_1', 'assassin_walk_2', 'assassin_walk_3'] as const;
const BLADE_WALK_FRAMES = ['blade_walk_0', 'blade_walk_1', 'blade_walk_2', 'blade_walk_3'] as const;
const GUNNER_WALK_FRAMES = ['gunner_walk_0', 'gunner_walk_1', 'gunner_walk_2', 'gunner_walk_3'] as const;

// Map simulation logical coords onto expansive 1920x1080 world space!
function simXToScreen(sx: number): number {
  return 80 + (sx / STAGE.corridor.roomWidth) * (WORLD_W - 160);
}

function simYToScreen(sy: number): number {
  const t = (sy - STAGE.corridor.minY) / (STAGE.corridor.maxY - STAGE.corridor.minY);
  return 620 + t * 285;
}

function simZToScreen(sz: number): number {
  return sz * 1.45;
}

export default class PlayScene extends Phaser.Scene {
  public mode: 'title' | 'town' | 'dungeon' | 'victory' | 'defeat' = 'title';
  public chapter = 0;
  public weaponPlus = 0;
  public hpPotions = 6;
  public mpPotions = 4;
  public heroLevel = 20;
  public heroExp = 180;
  public statPoints = 3;
  public alloc: StatAllocation = { str: 0, vit: 0, agi: 0 };
  public difficulty: DungeonDifficulty = 'normal';
  public heroClass: HeroClassId = 'knight';
  public highestTowerFloor = 0;
  public activeTowerFloor = 0;
  public highestRiftClear = 0;
  public riftRun: RoguelikeRunState | null = null;
  public runesByClass: Record<HeroClassId, SkillRuneLoadout> = createDefaultRunesByClass();
  public hasSave = false;
  private restoredFromBackup = false;
  public townGold = 320;
  public wildsCleared = false;
  public bossCleared = false;
  public chestOpened = false;

  private saveManager!: AccountSaveManager;
  private vfxPools!: CombatVfxPools;
  private activeCharacterId: string | null = null;
  private lowVfx = false;
  private unlockAllDungeons = false;
  private loadingDungeon = false;
  private gridPortalRenderer!: GridPortalRenderer;

  public inventory!: RpgInventoryState;
  public bounties!: BountyProgressState;
  public run!: WorldRunState;
  public feel!: GameFeelController;
  private vfxEngine!: DnfVfxEngine;
  public dungeonKind: 'wilds' | 'crypt' | 'volcano' | 'trials' | 'frost' | 'skycity' | 'raid' | 'training' | 'arena' = 'wilds';
  private pvpRating = 1000;
  private pvpWins = 0;
  private pvpStreak = 0;
  private arenaMatch: ArenaMatchState | null = null;
  private activeTitle: TitleId = 'guardian';
  private unlockedTitles: TitleId[] = ['guardian'];
  private abyssPillarsBroken = 0;
  private apostleCleared = false;
  private skillLevels: SkillLevelLoadout = createDefaultSkillLevels();
  private activePet: PetId = 'star_dragon';
  private activeWing: WingId = 'seraph_gold';
  private gamepad = new GamepadInputManager();
  private dpsTracker = new DpsTracker();
  private petWingRenderer!: PetWingRenderer;
  private safeZoneText!: Phaser.GameObjects.Text;
  private lastGamepadConnected = false;
  private floorLootSystem!: FloorLootSystem;

  // Town player coords in expansive 1920x1080 panoramic world!
  private townZone: TownZoneId = 'plaza';
  private loadingTownZone = false;
  private gridMap: DungeonGridMap | null = null;
  private gridPortalLockSec = 0;
  private pendingVictoryAfterCards: (() => void) | null = null;
  private storySeen: string[] = [];
  private storyChoices: Record<string, string> = {};
  private pendingAfterStory: (() => void) | null = null;
  private townX = 950;
  private townY = 768;
  private townVx = 0;
  private townVy = 0;
  private townFacing: 1 | -1 = 1;
  private townMoveTarget: { x: number; y: number } | null = null;
  private townClickAction: TownActorId | null = null;
  private hoveredActorId: TownActorId | null = null;
  private walkCyclePhase = 0;
  private lastFootstepIdx = -1;
  private dustPuffs: DustPuff[] = [];
  private doves: Dove[] = [];
  private hitFlares: HitFlare[] = [];
  private afterimageAcc = 0;
  private enemyWasSwinging = new Map<number, boolean>();

  private bgImage!: Phaser.GameObjects.Image;
  private groundFx!: Phaser.GameObjects.Graphics;
  private auraLayer!: Phaser.GameObjects.Graphics;
  private vfxLayer!: Phaser.GameObjects.Graphics;
  private petalLayer!: Phaser.GameObjects.Graphics;
  private enemyBars!: Phaser.GameObjects.Graphics;
  private flashRect!: Phaser.GameObjects.Rectangle;

  private heroSprite!: Phaser.GameObjects.Image;
  private townNpcObjects: Phaser.GameObjects.GameObject[] = [];
  private actorPlates = new Map<TownActor['id'], Phaser.GameObjects.Text>();
  private actorBubbles = new Map<TownActor['id'], Phaser.GameObjects.Text>();
  private enemySprites = new Map<number, Phaser.GameObjects.Image>();
  private bulletSprites = new Map<number, Phaser.GameObjects.Image>();

  private slashes: SlashEffect[] = [];
  private floatTexts: FloatingText[] = [];
  private sparks: Spark[] = [];
  private petals: Petal[] = [];

  private animClock = 0;
  private hudSyncAcc = 0;
  private bossIntroShown = false;

  private keys!: {
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    w: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    shift: Phaser.Input.Keyboard.Key;
  };
  private controlScheme: 'wasd' | 'dnf' = 'wasd';

  private pending = {
    jump: false,
    dodge: false,
    petSkill: false,
    attack: false,
    upper: false,
    s1: false,
    s2: false,
    s3: false,
    s4: false,
    neo: false,
    interact: false,
    start: false,
  };

  constructor() {
    super('play');
  }

  init(): void {
    this.mode = 'title';
    this.applyFreshProgressState();

    // Load v5 multi-character account save (auto-migrating v1..v4 saves into Slot 1 + sharedStash!)
    this.saveManager = new AccountSaveManager();
    this.restoredFromBackup = this.saveManager.restoredFromBackup;
    const activeChar = this.saveManager.getActiveCharacter();
    if (activeChar) {
      this.applyCharacterSlot(activeChar);
      this.hasSave = true;
    }
    const settings = this.saveManager.account.settings;
    this.lowVfx = settings.lowVfx;
    arcadeSound.applySettings(settings);

    this.townX = 950;
    this.townY = 768;
    this.townVx = 0;
    this.townVy = 0;
    this.townFacing = 1;
    this.townMoveTarget = null;
    this.townClickAction = null;
    this.hoveredActorId = null;
    this.walkCyclePhase = 0;
    this.lastFootstepIdx = -1;
    this.dustPuffs = [];
    this.floorLootSystem?.clearAll();
    this.doves = [
      { x: 680, y: 690, vx: 36, vy: -8, wingPhase: 0, alt: 46 },
      { x: 1120, y: 740, vx: -28, vy: 6, wingPhase: 2.1, alt: 62 },
      { x: 1420, y: 660, vx: -34, vy: -10, wingPhase: 4.0, alt: 54 },
    ];

    this.run = createRunState(false);
    this.syncPlayerStatsToRun(true);
    this.feel = new GameFeelController();
    this.enemySprites.clear();
    this.townNpcObjects = [];
    this.actorPlates.clear();
    this.actorBubbles.clear();
    this.slashes = [];
    this.floatTexts = [];
    this.sparks = [];
    this.animClock = 0;
    this.hudSyncAcc = 0;
    this.bossIntroShown = false;
  }

  private applyFreshProgressState(): void {
    this.chapter = 0;
    this.weaponPlus = 0;
    this.hpPotions = 6;
    this.mpPotions = 4;
    this.heroLevel = 1;
    this.heroExp = 0;
    this.statPoints = 3;
    this.alloc = { str: 0, vit: 0, agi: 0 };
    this.difficulty = 'normal';
    this.heroClass = 'knight';
    this.highestTowerFloor = 0;
    this.activeTowerFloor = 0;
    this.runesByClass = createDefaultRunesByClass();
    this.townGold = 320;
    this.wildsCleared = false;
    this.bossCleared = false;
    this.chestOpened = false;
    this.storySeen = [];
    this.storyChoices = {};
    this.inventory = createStarterInventory();
    this.bounties = createInitialBountyState();
    this.hasSave = false;
    this.restoredFromBackup = false;
  }

  private applyCharacterSlot(slot: CharacterSaveSlot): void {
    this.activeCharacterId = slot.id;
    this.chapter = slot.chapter;
    this.heroLevel = slot.heroLevel;
    this.heroExp = slot.heroExp;
    this.statPoints = slot.statPoints;
    this.alloc = { ...slot.alloc };
    this.townGold = slot.townGold;
    this.hpPotions = slot.hpPotions;
    this.mpPotions = slot.mpPotions;
    this.weaponPlus = slot.weaponPlus;
    this.wildsCleared = slot.wildsCleared;
    this.bossCleared = slot.bossCleared;
    this.chestOpened = slot.chestOpened;
    this.difficulty = slot.difficulty;
    this.heroClass = slot.heroClass;
    this.highestTowerFloor = slot.highestTowerFloor ?? 0;
    this.highestRiftClear = slot.highestRiftClear ?? 0;
    this.pvpRating = slot.pvpRating ?? 1000;
    this.pvpWins = slot.pvpWins ?? 0;
    this.pvpStreak = slot.pvpStreak ?? 0;
    this.runesByClass = slot.runesByClass ?? createDefaultRunesByClass();
    this.skillLevels = slot.skillLevels ? { ...slot.skillLevels } : createDefaultSkillLevels();
    this.activePet = slot.activePet ?? 'star_dragon';
    this.activeWing = slot.activeWing ?? 'seraph_gold';
    this.activeTitle = slot.activeTitle ?? 'guardian';
    this.unlockedTitles =
      slot.unlockedTitles && slot.unlockedTitles.length > 0 ? [...slot.unlockedTitles] : ['guardian'];
    this.abyssPillarsBroken = slot.abyssPillarsBroken ?? 0;
    this.apostleCleared = Boolean(slot.apostleCleared);
    this.storySeen = Array.isArray(slot.storySeen) ? [...slot.storySeen] : [];
    this.storyChoices = slot.storyChoices ? { ...slot.storyChoices } : {};
    // Share the 64-slot account stash across all characters!
    slot.inventory.stash = this.saveManager.account.sharedStash;
    this.inventory = slot.inventory;
    syncActiveClassEquipment(this.inventory, this.heroClass);
    this.bounties = slot.bounties ?? createInitialBountyState();
    this.syncCodexFromInventory(false);
  }

  private getEpicCodex(): string[] {
    if (!this.saveManager) return [];
    if (!this.saveManager.account.epicCodex) {
      this.saveManager.account.epicCodex = [];
    }
    return this.saveManager.account.epicCodex;
  }

  private syncCodexFromInventory(announce = true): void {
    const codex = this.getEpicCodex();
    const allItems: Array<EquipItem | null | undefined> = [
      ...Object.values(this.inventory.equipped),
      ...this.inventory.backpack,
      ...this.inventory.stash,
    ];
    if (this.inventory.equippedByClass) {
      for (const eq of Object.values(this.inventory.equippedByClass)) {
        if (eq) allItems.push(...Object.values(eq));
      }
    }
    const newly = collectCodexFromItems(codex, allItems);
    if (announce && newly.length > 0) {
      hudOverlay.showBanner(`📖 账号史诗图鉴新点亮 +${newly.length}（已收集 ${codex.length}/96，全角色永久加属性！）`);
    }
  }

  private getHeroBuildExtras() {
    return {
      activePet: this.activePet,
      activeWing: this.activeWing,
      codexCount: this.getEpicCodex().length,
    };
  }

  public persistProgress(): void {
    if (!this.saveManager) return;
    if (this.activeCharacterId) {
      const slot = this.saveManager.account.characters.find((c) => c.id === this.activeCharacterId);
      if (slot) {
        slot.lastPlayedAt = Date.now();
        slot.chapter = this.chapter;
        slot.heroLevel = this.heroLevel;
        slot.heroExp = this.heroExp;
        slot.statPoints = this.statPoints;
        slot.alloc = { ...this.alloc };
        slot.townGold = this.townGold;
        slot.hpPotions = this.hpPotions;
        slot.mpPotions = this.mpPotions;
        slot.weaponPlus = this.weaponPlus;
        slot.wildsCleared = this.wildsCleared;
        slot.bossCleared = this.bossCleared;
        slot.chestOpened = this.chestOpened;
        slot.difficulty = this.difficulty;
        slot.heroClass = this.heroClass;
        slot.highestTowerFloor = this.highestTowerFloor;
        slot.highestRiftClear = this.highestRiftClear;
        slot.pvpRating = this.pvpRating;
        slot.pvpWins = this.pvpWins;
        slot.pvpStreak = this.pvpStreak;
        slot.runesByClass = this.runesByClass;
        slot.skillLevels = { ...this.skillLevels };
        slot.activePet = this.activePet;
        slot.activeWing = this.activeWing;
        slot.activeTitle = this.activeTitle;
        slot.unlockedTitles = [...this.unlockedTitles];
        slot.abyssPillarsBroken = this.abyssPillarsBroken;
        slot.apostleCleared = this.apostleCleared;
        slot.storySeen = [...this.storySeen];
        slot.storyChoices = { ...this.storyChoices };
        this.saveManager.account.sharedStash = this.inventory.stash;
        slot.inventory = { ...this.inventory, stash: [] };
        slot.bounties = this.bounties;
      }
    }
    if (this.saveManager.persist()) {
      this.hasSave = this.saveManager.account.characters.length > 0;
    }
  }

  public resetSavedProgress(): void {
    this.saveManager.resetAll();
    this.activeCharacterId = null;
    this.applyFreshProgressState();
    this.syncPlayerStatsToRun(true);
    arcadeSound.setBgmMode('none');
    charSelectOverlay.open(true);
    hudOverlay.showBanner('已清除旧存档，请创建新角色开启冒险！');
  }

  public setHeroClass(cls: HeroClassId): void {
    const changed = this.heroClass !== cls;
    this.heroClass = cls;
    syncActiveClassEquipment(this.inventory, cls);
    this.syncPlayerStatsToRun(true);
    if (this.heroSprite) {
      this.heroSprite.setTexture(
        cls === 'mage'
          ? 'mage_idle'
          : cls === 'assassin'
            ? 'assassin_idle'
            : cls === 'blade'
              ? 'blade_idle'
              : cls === 'gunner'
                ? 'gunner_idle'
                : 'hero_idle',
      );
    }
    this.persistProgress();
    const meta = CLASS_META[cls];
    if (changed) {
      arcadeSound.playSkill(false);
      const st = computeHeroStats(this.inventory, this.weaponPlus, this.alloc, cls, this.activeTitle);
      hudOverlay.showBanner(`✦ 已切换【${meta.nameZh}】独立装备栏（当前战力 ${st.combatPower}）`);
    }
    this.pushHud();
  }

  private unlockTitle(tid: TitleId): void {
    if (this.unlockedTitles.includes(tid)) return;
    this.unlockedTitles.push(tid);
    this.activeTitle = tid;
    this.syncPlayerStatsToRun(false);
    this.persistProgress();
    arcadeSound.playEpicShine();
    hudOverlay.showBanner(`👑 解锁稀有称号【${TITLE_META[tid].nameZh}】！已自动佩戴（按 M/I 可切换）`);
  }

  private syncPlayerStatsToRun(fullRestore = false): void {
    const p = this.run.player;
    const stats = computeHeroStats(
      this.inventory,
      this.weaponPlus,
      this.alloc,
      this.heroClass,
      this.activeTitle,
      this.getHeroBuildExtras(),
    );
    const prevMaxHp = p.maxHp;
    const prevMaxMp = p.maxMp;
    p.heroClass = this.heroClass;
    p.runes = { ...(this.runesByClass[this.heroClass] ?? { s1: 'A', s2: 'A', s3: 'A', s4: 'A' }) };
    p.skillLevels = { ...this.skillLevels };
    p.activePet = this.activePet;
    const boonFx = this.riftRun ? computeBoonEffects(this.riftRun.pickedIds) : undefined;
    p.boons = boonFx;
    p.maxHp = Math.round(stats.maxHp * (boonFx?.maxHpMult ?? 1.0));
    p.maxMp = stats.maxMp;
    if (fullRestore) {
      p.hp = p.maxHp;
      p.mp = p.maxMp;
    } else {
      if (p.maxHp > prevMaxHp) p.hp += p.maxHp - prevMaxHp;
      if (p.maxMp > prevMaxMp) p.mp += p.maxMp - prevMaxMp;
      p.hp = Math.min(p.maxHp, Math.max(1, p.hp));
      p.mp = Math.min(p.maxMp, Math.max(0, p.mp));
    }
    p.atkPower = stats.atkPower;
    p.critRateBonus = Math.max(0, stats.critRate - 0.15);
    p.cooldownReduction = stats.setBonus.cooldownReduction;
    p.lifestealPct = stats.setBonus.lifestealPct;
    p.frostSlowEnabled = stats.setBonus.frostSlowEnabled;
    p.starfallProcChance = stats.setBonus.starfallProcChance;
    p.counterBonusMult = stats.counterBonusMult;
    p.fivePieceFormEnabled = stats.setBonus.fivePieceFormEnabled;
    p.gold = this.townGold;
    p.level = this.heroLevel;
  }

  private isModalBlocking(): boolean {
    return (
      hudOverlay.dialogueOpen ||
      rpgPanels.activeModal !== 'none' ||
      charSelectOverlay.isOpen ||
      charSelectOverlay.settingsOpen ||
      charSelectOverlay.keybindOnboardOpen ||
      adventureHubOverlay.isOpen ||
      roguelikeOverlay.pickerOpen ||
      clearCardsOverlay.isOpen ||
      storyTheatreOverlay.isOpen ||
      storyTheatreOverlay.chronicleOpen ||
      this.loadingDungeon
    );
  }

  private applyGameSettings(s: GameSettings): void {
    this.lowVfx = s.lowVfx;
    this.unlockAllDungeons = Boolean(s.unlockAllDungeons);
    this.controlScheme = s.controlScheme ?? 'wasd';
    touchControls.setMode(s.touchControlsMode ?? 'auto');
    this.feel.options.shakeStrength = s.shakeEnabled ? 0.85 : 0;
    this.feel.options.muted = !s.sfxEnabled;
    arcadeSound.applySettings(s);
    hudOverlay.applyControlScheme(this.controlScheme);
    if (this.mode === 'town' && this.bgImage) {
      this.buildTownProps();
    }
    this.pushHud();
  }

  public getDungeonUnlocks(): DungeonUnlockState {
    return getDungeonUnlocks({
      chapter: this.chapter,
      wildsCleared: this.wildsCleared,
      bossCleared: this.bossCleared,
      apostleCleared: this.apostleCleared,
      storySeen: this.storySeen,
      unlockAll: this.unlockAllDungeons || true,
    });
  }

  private getVisibleTownActorsForZone(zone: TownZoneId): TownActorDef[] {
    const u = this.getDungeonUnlocks();
    return getTownActorsForZone(zone).filter((a) => {
      if (a.id === 'portal_wilds') return u.wilds;
      if (a.id === 'portal_arena') return u.arena;
      if (a.id === 'portal_tower') return u.tower;
      if (a.id === 'harbor_rift') return u.rift;
      if (a.id === 'harbor_crypt') return u.crypt || u.volcano || u.frost;
      if (a.id === 'harbor_raid') return u.trials || u.raid || u.skycity;
      if (a.id === 'portal_trials') return u.trials;
      return true;
    });
  }

  public openCharacterHall(): void {
    this.persistProgress();
    hudOverlay.closeDialogue();
    rpgPanels.close();
    arcadeSound.setBgmMode('none');
    charSelectOverlay.open(true);
  }

  create(): void {
    this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
    this.vfxPools = new CombatVfxPools(this);
    touchControls.bind();
    touchControls.setMode(this.saveManager.account.settings.touchControlsMode ?? 'auto');
    this.gridPortalRenderer = new GridPortalRenderer(this);
    this.floorLootSystem = new FloorLootSystem(this, {
      getInventory: () => this.inventory,
      spawnFloatText: (x, y, text, color, large) => this.spawnFloatText(x, y, text, color, large),
      persistProgress: () => this.persistProgress(),
    });
    this.feel.options.shakeStrength = this.saveManager.account.settings.shakeEnabled ? 0.85 : 0;
    this.feel.options.muted = !this.saveManager.account.settings.sfxEnabled;

    this.bgImage = this.add.image(WORLD_W / 2, WORLD_H / 2, 'bg_town').setDepth(-100);
    this.groundFx = this.add.graphics().setDepth(-10);
    this.auraLayer = this.add.graphics().setDepth(905);
    this.vfxLayer = this.add.graphics().setDepth(915);
    this.petalLayer = this.add.graphics().setDepth(925);
    this.enemyBars = this.add.graphics().setDepth(935);

    this.heroSprite = this.add
      .image(this.townX, this.townY, 'hero_idle')
      .setOrigin(0.5, 0.94)
      .setScale(HERO_TOWN_SCALE)
      .setDepth(this.townY);

    this.flashRect = this.add
      .rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 0xffffff, 0)
      .setScrollFactor(0)
      .setDepth(1000);

    this.vfxEngine = new DnfVfxEngine(this);
    this.petWingRenderer = new PetWingRenderer(this);
    this.safeZoneText = this.add
      .text(0, 0, '', {
        fontFamily: 'system-ui, "Microsoft YaHei", sans-serif',
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#fef08a',
        stroke: '#2a0814',
        strokeThickness: 5,
      })
      .setOrigin(0.5, 0.5)
      .setDepth(970)
      .setVisible(false);

    // Ambient floating blossoms / embers across the 1920x1080 world
    this.petals = Array.from({ length: 34 }, () => ({
      x: Math.random() * WORLD_W,
      y: Math.random() * WORLD_H,
      vx: -14 - Math.random() * 24,
      vy: 14 + Math.random() * 22,
      size: 2.5 + Math.random() * 3.5,
      phase: Math.random() * Math.PI * 2,
      color: Math.random() < 0.5 ? 0xf5d0fe : 0xfef08a,
    }));

    this.buildTownProps();

    // Start camera centered nicely on the golden compass plaza
    this.cameras.main.scrollX = Phaser.Math.Clamp(this.townX - VIEW_W / 2, 0, WORLD_W - VIEW_W);
    this.cameras.main.scrollY = Phaser.Math.Clamp(this.townY - VIEW_H * 0.62, 0, WORLD_H - VIEW_H);

    const kb = this.input.keyboard!;
    this.keys = {
      left: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
      right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
      up: kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      down: kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
      w: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      a: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      s: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      d: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      shift: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;

      const c = ev.code;
      const isWasd = this.controlScheme !== 'dnf';
      // Allow holding basic attack key in dungeon for smooth auto-combo!
      // DNF mode: X | WASD mode: J
      if (ev.repeat) {
        if (
          this.mode === 'dungeon' &&
          !this.isModalBlocking() &&
          ((!isWasd && c === 'KeyX') || (isWasd && c === 'KeyJ'))
        ) {
          this.pending.attack = true;
        }
        return;
      }
      arcadeSound.unlock();

      if (storyTheatreOverlay.isOpen) {
        if (c === 'Space' || c === 'Enter') storyTheatreOverlay.advance();
        else if (c === 'Digit1') storyTheatreOverlay.pickChoiceByIndex(0);
        else if (c === 'Digit2') storyTheatreOverlay.pickChoiceByIndex(1);
        else if (c === 'Escape') storyTheatreOverlay.finishScene();
        return;
      }

      if (storyTheatreOverlay.chronicleOpen) {
        if (c === 'Escape') storyTheatreOverlay.closeChronicle();
        return;
      }

      if (clearCardsOverlay.isOpen) {
        if (c === 'Digit1') clearCardsOverlay.pickByShortcut('free', 0);
        else if (c === 'Digit2') clearCardsOverlay.pickByShortcut('free', 1);
        else if (c === 'Digit3') clearCardsOverlay.pickByShortcut('free', 2);
        else if (c === 'Digit4') clearCardsOverlay.pickByShortcut('free', 3);
        else if (c === 'Digit5') clearCardsOverlay.pickByShortcut('bonus', 0);
        else if (c === 'Digit6') clearCardsOverlay.pickByShortcut('bonus', 1);
        else if (c === 'Digit7') clearCardsOverlay.pickByShortcut('bonus', 2);
        else if (c === 'Digit8') clearCardsOverlay.pickByShortcut('bonus', 3);
        else if (c === 'Space' || c === 'Enter') clearCardsOverlay.finish();
        return;
      }

      if (roguelikeOverlay.pickerOpen) {
        if (c === 'Digit1') {
          roguelikeOverlay.pickIndex(0);
          return;
        }
        if (c === 'Digit2') {
          roguelikeOverlay.pickIndex(1);
          return;
        }
        if (c === 'Digit3') {
          roguelikeOverlay.pickIndex(2);
          return;
        }
        return;
      }

      if (c === 'Escape') {
        if (adventureHubOverlay.isOpen) {
          adventureHubOverlay.close();
          return;
        }
        if (rpgPanels.activeModal !== 'none') {
          rpgPanels.close();
          return;
        }
        if (hudOverlay.dialogueOpen) {
          hudOverlay.closeDialogue();
          return;
        }
      }

      // RPG Panels shortcuts (M 角色/背包, B 铁匠铺, V 悬赏; I opens bag in town or DNF mode; in WASD dungeon I is Skill 2!)
      if (this.mode === 'town' || this.mode === 'dungeon') {
        if (!hudOverlay.dialogueOpen) {
          if (c === 'KeyM' || (c === 'KeyI' && (!isWasd || this.mode === 'town'))) {
            rpgPanels.toggle('inventory');
            return;
          }
          if (c === 'KeyB') {
            rpgPanels.toggle('blacksmith');
            return;
          }
          if (c === 'KeyV') {
            rpgPanels.toggle('bounty');
            return;
          }
        }
      }

      if (this.isModalBlocking()) return;

      if (c === 'Enter' || c === 'Space') {
        this.pending.start = true;
      }
      if (this.mode === 'town') {
        if (c === 'Space' || c === 'Enter' || c === 'KeyX' || (isWasd && (c === 'KeyF' || c === 'KeyJ'))) {
          this.pending.interact = true;
        }
        return;
      }
      if (this.mode === 'dungeon') {
        if (c === 'Tab') {
          ev.preventDefault();
          this.pending.petSkill = true;
        } else if (c === 'Space' || (!isWasd && c === 'KeyC')) {
          this.pending.jump = true;
        } else if (c === 'ShiftLeft' || c === 'ShiftRight') {
          this.pending.dodge = true;
        } else if (isWasd) {
          // Ergonomic WASD Arcade Layout: Left = WASD/Shift/Space/Q/E, Right = J(Atk)/K(Upper)/U,I,O,L,P(Skills)
          if (c === 'KeyJ') this.pending.attack = true;
          else if (c === 'KeyK') this.pending.upper = true;
          else if (c === 'KeyU' || c === 'Digit1') this.pending.s1 = true;
          else if (c === 'KeyI' || c === 'Digit2') this.pending.s2 = true;
          else if (c === 'KeyO' || c === 'Digit3') this.pending.s3 = true;
          else if (c === 'KeyL' || c === 'Digit4') this.pending.s4 = true;
          else if (c === 'KeyP' || c === 'Digit5') this.pending.neo = true;
          else if (c === 'KeyQ') this.usePotion('hp');
          else if (c === 'KeyE') this.usePotion('mp');
        } else {
          // Classic DNF Layout: Right = Arrows, Left = X(Atk)/Z(Upper)/C(Jump)/A,S,D,F,G(Skills)/1,2(Potions)
          if (c === 'KeyX') this.pending.attack = true;
          else if (c === 'KeyZ') this.pending.upper = true;
          else if (c === 'KeyA') this.pending.s1 = true;
          else if (c === 'KeyS') this.pending.s2 = true;
          else if (c === 'KeyD') this.pending.s3 = true;
          else if (c === 'KeyF') this.pending.s4 = true;
          else if (c === 'KeyG' || c === 'Digit5') this.pending.neo = true;
          else if (c === 'Digit1' || c === 'KeyQ') this.usePotion('hp');
          else if (c === 'Digit2' || c === 'KeyW') this.usePotion('mp');
        }
      }
    };
    kb.on('keydown', onKeyDown);

    // Prevent browser context menu on canvas so Right-Click performs instant Dodge/Blink in Dungeon!
    this.input.mouse?.disableContextMenu();

    // Mouse click-to-move in Town (world coordinates!) OR left-click slash / right-click dodge in Dungeon!
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      arcadeSound.unlock();
      if (this.isModalBlocking() || this.mode === 'title' || this.mode === 'victory' || this.mode === 'defeat') {
        return;
      }
      if (pointer.y > VIEW_H - 96) return;

      if (this.mode === 'town') {
        const tx = Phaser.Math.Clamp(pointer.worldX, 175, WORLD_W - 110);
        const ty = Phaser.Math.Clamp(pointer.worldY, 615, 920);
        this.townMoveTarget = { x: tx, y: ty };
        this.townClickAction = null;
      } else if (this.mode === 'dungeon') {
        if (pointer.rightButtonDown()) {
          this.pending.dodge = true;
        } else {
          this.pending.attack = true;
        }
      }
    });

    hudOverlay.bind({
      onStartOrContinue: () => this.handlePrimaryOverlayAction(),
      onResetSave: () => this.resetSavedProgress(),
      onReturnTown: () => this.enterTown(true),
      onOpenCharHall: () => this.openCharacterHall(),
      onOpenSettings: () => charSelectOverlay.openSettings(),
      onToggleShake: () => {
        const next = this.feel.options.shakeStrength <= 0;
        const updated = this.saveManager.updateSettings({ shakeEnabled: next });
        this.applyGameSettings(updated);
      },
      onToggleMute: () => {
        const nextSfx = arcadeSound.muted;
        const updated = this.saveManager.updateSettings({ sfxEnabled: nextSfx });
        this.applyGameSettings(updated);
      },
      onToggleControlScheme: () => {
        const next = this.controlScheme === 'dnf' ? 'wasd' : 'dnf';
        const updated = this.saveManager.updateSettings({ controlScheme: next, controlSchemeChosen: true });
        this.applyGameSettings(updated);
        hudOverlay.showBanner(
          next === 'dnf'
            ? '⌨ 已切换【经典 DNF 键位】：↑↓←→移动 · Z上挑 · X平A · C跳 · A/S/D/F/G技能'
            : '⌨ 已切换【街机 WASD 键位】：WASD移动 · J平A · K上挑 · U/I/O/L/P技能',
        );
      },
      onBasicAttack: () => {
        if (this.mode !== 'dungeon' || this.isModalBlocking()) return;
        this.pending.attack = true;
      },
      onTriggerSkill: (slot) => {
        if (this.mode !== 'dungeon' || this.isModalBlocking()) return;
        if (slot === 1) this.pending.s1 = true;
        else if (slot === 2) this.pending.s2 = true;
        else if (slot === 3) this.pending.s3 = true;
        else if (slot === 4) this.pending.s4 = true;
        else if (slot === 5) this.pending.neo = true;
      },
      onUsePotion: (kind) => this.usePotion(kind),
      onOpenPanel: (panel) => {
        if (this.mode !== 'town' && this.mode !== 'dungeon') return;
        hudOverlay.closeDialogue();
        rpgPanels.toggle(panel);
      },
      onOpenTower: () => {
        if (this.mode !== 'town') return;
        rpgPanels.close();
        this.openTowerModal();
      },
      onOpenRift: () => {
        if (this.mode !== 'town') return;
        rpgPanels.close();
        this.openRiftModal();
      },
      onOpenAdventureHub: () => {
        if (this.mode !== 'town') return;
        rpgPanels.close();
        hudOverlay.closeDialogue();
        this.openAdventureHub();
      },
      onOpenChronicle: () => {
        rpgPanels.close();
        storyTheatreOverlay.openChronicle();
      },
      onResetTrainingDps: () => {
        this.dpsTracker.reset(this.dungeonKind === 'training');
        arcadeSound.playPickup(false);
        hudOverlay.showBanner('🎯 已重置 20 秒打桩 DPS 计时器，开始攻击即可重测！');
        this.pushHud();
      },
      onTravelTownZone: (zone) => {
        if (this.mode !== 'town' || this.isModalBlocking()) return;
        this.travelToTownZone(zone);
      },
      onSelectClass: (cls) => this.setHeroClass(cls),
    });

    adventureHubOverlay.bind({
      onSelectDungeon: (kind) => this.openDifficultyModal(kind),
      onSelectRaid: () => this.openDifficultyModal('raid'),
      onOpenRaidShop: () => this.openRaidShopModal(),
      onOpenTower: () => this.openTowerModal(),
      onOpenRift: () => this.openRiftModal(),
      onOpenArena: () => this.openArenaModal(),
      onEnterTraining: () => this.enterDungeon('training', 'normal'),
    });

    charSelectOverlay.bind({
      getAccount: () => this.saveManager.account,
      onEnterCharacter: (charId) => {
        arcadeSound.unlock();
        const slot = this.saveManager.selectCharacter(charId);
        if (!slot) return;
        this.applyCharacterSlot(slot);
        charSelectOverlay.close();
        this.enterTown(true);
        hudOverlay.showBanner(
          `欢迎回到安息镇，【${slot.name}】（${CLASS_META[slot.heroClass].nameZh} Lv.${slot.heroLevel}）！`,
        );
        if (!this.saveManager.account.settings.controlSchemeChosen) {
          charSelectOverlay.openKeybindOnboarding();
        }
      },
      onCreateCharacter: (name, heroClass) => {
        arcadeSound.unlock();
        const res = this.saveManager.createCharacter(name, heroClass);
        if (!res.ok || !res.character) {
          hudOverlay.showBanner(res.error ?? '创建角色失败');
          return;
        }
        this.applyCharacterSlot(res.character);
        charSelectOverlay.close();
        this.enterTown(true);
        hudOverlay.showBanner(`✦ 角色【${res.character.name}】创建成功！踏入安息镇开启冒险！`);
        if (!this.saveManager.account.settings.controlSchemeChosen) {
          charSelectOverlay.openKeybindOnboarding();
        } else {
          this.time.delayedCall(340, () => {
            if (this.mode === 'town' && this.chapter === 0 && !this.isModalBlocking()) {
              this.playStoryScene('ch0_intro');
            }
          });
        }
      },
      onDeleteCharacter: (charId) => {
        this.saveManager.deleteCharacter(charId);
        if (this.activeCharacterId === charId) {
          this.activeCharacterId = null;
        }
        hudOverlay.showBanner('已删除角色（账号共享储藏箱已安全保留）');
      },
      onUpdateSettings: (patch) => {
        const updated = this.saveManager.updateSettings(patch);
        this.applyGameSettings(updated);
      },
      onImportAccount: (acc) => {
        this.saveManager.importAccount(acc);
        const active = this.saveManager.getActiveCharacter();
        charSelectOverlay.closeSettings();
        if (active) {
          this.applyCharacterSlot(active);
          charSelectOverlay.close();
          this.enterTown(true);
          hudOverlay.showBanner(`📦 存档导入成功！已加载【${active.name}】（Lv.${active.heroLevel}）`);
        } else {
          charSelectOverlay.open(true);
        }
      },
    });

    this.applyGameSettings(this.saveManager.account.settings);

    storyTheatreOverlay.bind({
      getStoryState: () => ({
        chapter: this.chapter,
        seen: this.storySeen,
        choices: this.storyChoices,
      }),
      onReplayScene: (sceneId) => {
        this.playStoryScene(sceneId, { replay: true });
      },
      onChoiceSelected: (_sceneId, choiceKey, opt) => {
        this.storyChoices[choiceKey] = opt.value;
        const extras: string[] = [];
        if (opt.bonusGold) {
          this.townGold += opt.bonusGold;
          this.run.player.gold = this.townGold;
          extras.push(`+${opt.bonusGold} G`);
        }
        if (opt.bonusSunstone) {
          this.inventory.materials.sunstone += opt.bonusSunstone;
          extras.push(`晨曦石×${opt.bonusSunstone}`);
        }
        if (opt.bonusSoulCrystal) {
          this.inventory.materials.soulCrystal += opt.bonusSoulCrystal;
          extras.push(`魂晶×${opt.bonusSoulCrystal}`);
        }
        if (opt.bonusChaosCore) {
          this.inventory.materials.chaosCore += opt.bonusChaosCore;
          extras.push(`混元核×${opt.bonusChaosCore}`);
        }
        arcadeSound.playPickup(true);
        if (extras.length > 0) {
          hudOverlay.showBanner(`✦ 剧情抉择奖励：${extras.join(' · ')}`);
        }
        this.persistProgress();
        this.pushHud();
      },
      onSceneFinished: (sceneId, isReplay) => {
        if (!isReplay) {
          const rewardRes = grantStorySceneReward(sceneId, this.storySeen, this.inventory, this.heroClass);
          if (rewardRes.granted) {
            if (rewardRes.gold > 0) {
              this.townGold += rewardRes.gold;
              this.run.player.gold = this.townGold;
            }
            if (rewardRes.statPoints > 0) {
              this.statPoints += rewardRes.statPoints;
            }
            if (rewardRes.equip) {
              collectCodexFromItems(this.getEpicCodex(), [rewardRes.equip]);
            }
            const chapterAdvance: Partial<Record<StorySceneId, number>> = {
              ch0_intro: 1,
              ch1_blacksmith: 2,
              ch2_wilds_clear: 3,
              ch3_crypt_clear: 4,
              ch4_volcano_clear: 5,
              ch5_trials_clear: 6,
              ch6_raid_clear: 8,
              ch9_frost_clear: 9,
              ch10_skycity_clear: 10,
            };
            const targetCh = chapterAdvance[sceneId];
            if (targetCh !== undefined && this.chapter < targetCh) {
              this.chapter = targetCh;
              if (this.mode === 'town' && this.bgImage) {
                this.buildTownProps();
              }
            }
            if (rewardRes.summaryParts.length > 0) {
              arcadeSound.playEpicShine();
              hudOverlay.showBanner(`📖 主线章节大礼已发放：${rewardRes.summaryParts.join(' · ')}`);
            }
          }
          this.persistProgress();
          this.pushHud();
        }
        const cbAfter = this.pendingAfterStory;
        this.pendingAfterStory = null;
        if (cbAfter) cbAfter();
      },
    });

    clearCardsOverlay.bind({
      getGold: () => this.townGold,
      onCardPicked: (_row, card, goldSpent) => {
        if (goldSpent > 0) {
          this.townGold = Math.max(0, this.townGold - goldSpent);
          this.run.player.gold = this.townGold;
        }
        if (card.tier === 'mythic_gold') {
          arcadeSound.playEpicShine();
          this.feel.triggerFlash(0.45);
          this.feel.addTrauma(0.42);
        } else if (card.tier === 'gold') {
          arcadeSound.playEpicShine();
          this.feel.triggerFlash(0.24);
        } else {
          arcadeSound.playPickup(true);
        }
        this.persistProgress();
        this.pushHud();
      },
      onComplete: (session: ClearCardSession) => {
        const res = collectClearCardRewards(session, this.inventory);
        if (res.totalGold > 0) {
          this.townGold += res.totalGold;
          this.run.player.gold = this.townGold;
        }
        for (const eq of res.equipsAdded) {
          collectCodexFromItems(this.getEpicCodex(), [eq]);
        }
        this.persistProgress();
        const parts: string[] = [];
        if (res.totalGold > 0) parts.push(`+${res.totalGold} G`);
        if (res.totalMarks > 0) parts.push(`使徒印记×${res.totalMarks}`);
        if (res.materialSummary.length > 0) parts.push(res.materialSummary.join(' · '));
        if (res.equipsAdded.length > 0) parts.push(res.equipsAdded.map((e) => `【${e.name}】`).join(' '));
        if (parts.length > 0) {
          hudOverlay.showBanner(`👑 通关翻牌战利品已入包：${parts.join(' · ')}`);
        }
        const nextFn = this.pendingVictoryAfterCards;
        this.pendingVictoryAfterCards = null;
        if (nextFn) {
          nextFn();
        } else {
          this.mode = 'victory';
          this.pushHud();
        }
      },
    });

    rpgPanels.bind({
      getInventory: () => this.inventory,
      getBounties: () => this.bounties,
      getHeroClass: () => this.heroClass,
      onSelectClass: (cls) => this.setHeroClass(cls),
      getSkillRunes: () => this.runesByClass[this.heroClass],
      onSetSkillRune: (slot: keyof SkillRuneLoadout, choice: RuneChoice) => {
        this.runesByClass[this.heroClass][slot] = choice;
        this.syncPlayerStatsToRun(false);
        this.persistProgress();
        arcadeSound.playPickup(false);
        const opt = SKILL_RUNE_DEFS[this.heroClass][slot][choice === 'B' ? 1 : 0];
        hudOverlay.showBanner(`✦ 符文切换：【${opt.nameZh}】(${opt.effectZh})`);
      },
      getHeroLevel: () => this.heroLevel,
      getSkillLevels: () => this.skillLevels,
      onUpgradeSkill: (slot: keyof SkillLevelLoadout) => {
        const avail = getAvailableSp(this.heroLevel, this.skillLevels);
        if (avail <= 0 || this.skillLevels[slot] >= MAX_SKILL_LEVEL) return;
        this.skillLevels[slot] += 1;
        this.syncPlayerStatsToRun(false);
        this.persistProgress();
        arcadeSound.playPickup(true);
        hudOverlay.showBanner(`✦ 技能升级成功！${slot.toUpperCase()} 升至 Lv.${this.skillLevels[slot]}（伤害与范围提升！）`);
      },
      onResetSkills: () => {
        this.skillLevels = createDefaultSkillLevels();
        this.syncPlayerStatsToRun(false);
        this.persistProgress();
        hudOverlay.showBanner('✦ 已免费重置全部 SP 技能点！');
      },
      getActivePet: () => this.activePet,
      onSelectPet: (pet: PetId) => {
        this.activePet = pet;
        this.syncPlayerStatsToRun(false);
        this.persistProgress();
        this.pushHud();
        hudOverlay.showBanner(`🐉 已切换战斗宠物【${PET_META[pet].nameZh}】· 副本中按 Tab 释放宠物技！`);
      },
      getActiveWing: () => this.activeWing,
      onSelectWing: (wing: WingId) => {
        this.activeWing = wing;
        this.syncPlayerStatsToRun(false);
        this.persistProgress();
        this.pushHud();
        hudOverlay.showBanner(`✦ 已佩戴天空光翼【${WING_META[wing].nameZh}】！`);
      },
      getEpicCodex: () => this.getEpicCodex(),
      getGold: () => this.townGold,
      setGold: (g) => {
        this.townGold = g;
        this.run.player.gold = g;
      },
      getPotions: () => ({ hp: this.hpPotions, mp: this.mpPotions }),
      getWeaponPlus: () => this.weaponPlus,
      getStatAlloc: () => this.alloc,
      getStatPoints: () => this.statPoints,
      onAllocateStat: (stat) => {
        if (this.statPoints <= 0) return;
        this.statPoints -= 1;
        this.alloc[stat] += 1;
        arcadeSound.playPickup(false);
        this.syncPlayerStatsToRun(false);
        this.persistProgress();
        this.pushHud();
      },
      onResetStats: () => {
        const refunded = this.alloc.str + this.alloc.vit + this.alloc.agi;
        if (refunded <= 0) return;
        this.alloc = { str: 0, vit: 0, agi: 0 };
        this.statPoints += refunded;
        arcadeSound.playPickup(false);
        this.syncPlayerStatsToRun(false);
        this.persistProgress();
        this.pushHud();
        hudOverlay.showBanner(`已返还全部 ${refunded} 点自由属性点！`);
      },
      getActiveTitle: () => this.activeTitle,
      getUnlockedTitles: () => this.unlockedTitles,
      onSelectTitle: (tid) => {
        this.activeTitle = tid;
        this.syncPlayerStatsToRun(false);
        this.persistProgress();
        this.pushHud();
        hudOverlay.showBanner(`👑 已佩戴称号【${TITLE_META[tid].nameZh}】`);
      },
      onClaimBounty: (bountyId) => {
        const res = claimBountyReward(this.bounties, bountyId, Math.random, this.heroClass);
        if (!res.ok) return;
        this.townGold += res.gold;
        this.run.player.gold = this.townGold;
        for (const [k, v] of Object.entries(res.materials) as [MaterialKey, number][]) {
          this.inventory.materials[k] += v;
        }
        if (res.apostleMarks > 0) {
          this.inventory.apostleMarks = (this.inventory.apostleMarks ?? 0) + res.apostleMarks;
        }
        if (res.equip) {
          if (this.inventory.backpack.length < 24) this.inventory.backpack.push(res.equip);
          else if (this.inventory.stash.length < 64) this.inventory.stash.push(res.equip);
        }
        arcadeSound.playPickup(true);
        this.persistProgress();
        this.pushHud();
        const markStr = res.apostleMarks > 0 ? ` + 使徒印记×${res.apostleMarks}` : '';
        hudOverlay.showBanner(
          res.equip
            ? `悬赏达成！+${res.gold} G${markStr} 与【${res.equip.name} +${res.equip.enhance}】`
            : `悬赏达成！获得 +${res.gold} G${markStr} 与强化材料！`,
        );
      },
      onQuickTravel: (dest) => this.openDifficultyModal(dest),
      getDungeonUnlocks: () => this.getDungeonUnlocks(),
      onStatsChanged: (msg) => {
        this.syncPlayerStatsToRun(false);
        this.persistProgress();
        this.pushHud();
        if (msg) hudOverlay.showBanner(msg);
      },
      playClickSound: (epic = false) => arcadeSound.playPickup(epic),
    });

    this.events.once('shutdown', () => {
      kb.off('keydown', onKeyDown);
    });

    this.pushHud();
  }

  private buildTownProps(): void {
    this.clearTownProps();

    for (const actor of this.getVisibleTownActorsForZone(this.townZone)) {
      const bindHover = (obj: Phaser.GameObjects.GameObject) => {
        obj.on('pointerover', () => {
          this.hoveredActorId = actor.id;
          const plate = this.actorPlates.get(actor.id);
          if (plate) plate.setText(`${actor.label}\n${actor.sublabel}`);
        });
        obj.on('pointerout', () => {
          if (this.hoveredActorId === actor.id) this.hoveredActorId = null;
          const plate = this.actorPlates.get(actor.id);
          if (plate) plate.setText(actor.label);
        });
      };

      if (actor.spriteKey) {
        const spr = this.add
          .image(actor.x, actor.y, actor.spriteKey)
          .setOrigin(0.5, 0.94)
          .setScale(actor.scale ?? 0.56)
          .setDepth(actor.y)
          .setInteractive({ useHandCursor: true });
        spr.on('pointerdown', (p: Phaser.Input.Pointer) => {
          p.event.stopPropagation();
          this.walkToAndInteract(actor);
        });
        bindHover(spr);
        this.townNpcObjects.push(spr);
      }

      // Dark beveled gold-accented floating nameplate (expands sublabel on hover!)
      const plate = this.add
        .text(actor.x, actor.y + actor.labelOffsetY, actor.label, {
          fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif',
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#fef3d1',
          align: 'center',
          backgroundColor: '#1a110ee8',
          padding: { x: 10, y: 4 },
        })
        .setOrigin(0.5)
        .setDepth(860)
        .setInteractive({ useHandCursor: true });
      plate.on('pointerdown', (p: Phaser.Input.Pointer) => {
        p.event.stopPropagation();
        this.walkToAndInteract(actor);
      });
      bindHover(plate);
      this.actorPlates.set(actor.id, plate);
      this.townNpcObjects.push(plate);

      // Ambient NPC speech bubble (auto-reveals when hero walks nearby!)
      if (actor.chatter) {
        const bubble = this.add
          .text(actor.x, actor.y + actor.labelOffsetY - 34, actor.chatter, {
            fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif',
            fontSize: '12px',
            color: '#fff6e5',
            backgroundColor: actor.bubbleBg ?? '#1d1522ee',
            padding: { x: 10, y: 5 },
          })
          .setOrigin(0.5)
          .setDepth(870)
          .setAlpha(0);
        this.actorBubbles.set(actor.id, bubble);
        this.townNpcObjects.push(bubble);
      }
    }
  }

  private clearTownProps(): void {
    for (const obj of this.townNpcObjects) obj.destroy();
    this.townNpcObjects = [];
    this.actorPlates.clear();
    this.actorBubbles.clear();
  }

  private walkToAndInteract(actor: TownActor): void {
    if (this.mode !== 'town' || this.isModalBlocking()) return;
    const targetY = Phaser.Math.Clamp(actor.y + 42, 620, 915);
    const dist = Math.hypot(this.townX - actor.x, this.townY - targetY);
    if (dist < 115) {
      this.interactWithTownActor(actor.id);
    } else {
      this.townMoveTarget = {
        x: Phaser.Math.Clamp(actor.x, 175, WORLD_W - 110),
        y: targetY,
      };
      this.townClickAction = actor.id;
    }
  }

  public handlePrimaryOverlayAction(): void {
    arcadeSound.unlock();
    if (this.mode === 'title') {
      // Open DNF-style Character Selection & Creation Hall!
      charSelectOverlay.open(true);
      if (this.saveManager.migratedFromLegacy) {
        hudOverlay.showBanner('✦ 已将旧版存档自动迁移为 1 号角色，原有储藏箱已升级为账号共享！');
      } else if (this.restoredFromBackup) {
        hudOverlay.showBanner('主存档异常，已自动从安全备份恢复冒险进度！');
      }
      return;
    }
    if (this.mode === 'victory' || this.mode === 'defeat') {
      this.enterTown(true);
    }
  }

  public travelToTownZone(zone: TownZoneId, spawnX?: number, spawnY?: number): void {
    if (this.loadingTownZone || (this.mode === 'town' && this.townZone === zone && spawnX === undefined)) {
      return;
    }
    this.loadingTownZone = true;
    void ensureTownZoneLoaded(this, zone).then((res) => {
      this.loadingTownZone = false;
      if (!res.ok) {
        hudOverlay.showBanner(`⚠ ${res.error ?? '区域加载失败'}`);
        return;
      }
      const def = TOWN_ZONES[zone];
      this.townZone = zone;
      this.bgImage.setTexture(def.bgKey).setDisplaySize(WORLD_W, WORLD_H);
      this.buildTownProps();
      this.townMoveTarget = null;
      this.townClickAction = null;
      this.hoveredActorId = null;
      this.townX = spawnX ?? def.defaultSpawnX;
      this.townY = spawnY ?? def.defaultSpawnY;
      this.townVx = 0;
      this.townVy = 0;
      this.cameras.main.scrollX = Phaser.Math.Clamp(this.townX - VIEW_W / 2, 0, WORLD_W - VIEW_W);
      this.cameras.main.scrollY = Phaser.Math.Clamp(this.townY - VIEW_H * 0.62, 0, WORLD_H - VIEW_H);
      arcadeSound.playPickup(false);
      hudOverlay.showBanner(`✦ ${def.nameZh} · ${def.subtitleZh}`);
      this.pushHud();
    });
  }

  public enterTown(healFull: boolean): void {
    hudOverlay.closeDialogue();
    rpgPanels.close();
    adventureHubOverlay.close();
    roguelikeOverlay.closePicker();
    roguelikeOverlay.renderHudStrip(false, 0, []);
    this.riftRun = null;
    this.arenaMatch = null;
    this.gridMap = null;
    this.gridPortalRenderer?.clear();
    this.vacuumFloorLoots();
    this.clearFloorLoots();
    this.mode = 'town';
    arcadeSound.setBgmMode('town');
    const zoneDef = TOWN_ZONES[this.townZone];
    const texKey = this.textures.exists(zoneDef.bgKey) ? zoneDef.bgKey : 'bg_town';
    if (texKey === 'bg_town') this.townZone = 'plaza';
    this.bgImage.setTexture(texKey).setDisplaySize(WORLD_W, WORLD_H);
    this.clearEnemySprites();
    this.buildTownProps();
    this.slashes = [];
    this.sparks = [];
    this.dustPuffs = [];
    this.hitFlares = [];
    this.clearFloatTexts();
    this.clearAfterimages();
    this.vfxEngine?.clear();
    this.safeZoneText?.setVisible(false);
    this.enemyWasSwinging.clear();
    this.townMoveTarget = null;
    this.townClickAction = null;
    this.hoveredActorId = null;
    this.townX = TOWN_ZONES[this.townZone].defaultSpawnX;
    this.townY = TOWN_ZONES[this.townZone].defaultSpawnY;
    this.townVx = 0;
    this.townVy = 0;
    this.townFacing = 1;
    this.feel.reset();
    this.cameras.main.setZoom(1);
    this.cameras.main.scrollX = Phaser.Math.Clamp(this.townX - VIEW_W / 2, 0, WORLD_W - VIEW_W);
    this.cameras.main.scrollY = Phaser.Math.Clamp(this.townY - VIEW_H * 0.62, 0, WORLD_H - VIEW_H);
    this.syncPlayerStatsToRun(healFull);
    this.persistProgress();
    this.pushHud();
  }

  public enterDungeon(
    kind: 'wilds' | 'crypt' | 'volcano' | 'trials' | 'frost' | 'skycity' | 'raid' | 'training',
    diff: DungeonDifficulty = this.difficulty,
  ): void {
    if (this.loadingDungeon) return;
    hudOverlay.closeDialogue();
    rpgPanels.close();
    this.loadingDungeon = true;
    void ensureDungeonAssetsLoaded(this, kind).then((res) => {
      this.loadingDungeon = false;
      if (!res.ok) {
        hudOverlay.showBanner(`⚠ ${res.error ?? '秘境资源加载失败'}，已返回安息镇`);
        this.enterTown(false);
        return;
      }
      this.startDungeonAfterLoad(kind, diff);
    });
  }

  private startDungeonAfterLoad(
    kind: 'wilds' | 'crypt' | 'volcano' | 'trials' | 'frost' | 'skycity' | 'raid' | 'training',
    diff: DungeonDifficulty,
  ): void {
    this.dpsTracker.reset(kind === 'training');
    this.clearFloorLoots();
    this.activeTowerFloor = 0;
    this.dungeonKind = kind;
    this.difficulty = diff;
    this.mode = 'dungeon';
    arcadeSound.setBgmMode(
      kind === 'frost' ? 'frost' : kind === 'skycity' ? 'skycity' : kind === 'wilds' ? 'dungeon' : 'boss',
    );
    this.clearTownProps();
    this.clearEnemySprites();
    this.slashes = [];
    this.sparks = [];
    this.dustPuffs = [];
    this.hitFlares = [];
    this.clearFloatTexts();
    this.clearAfterimages();
    this.vfxEngine?.clear();
    this.safeZoneText?.setVisible(false);
    this.enemyWasSwinging.clear();
    this.feel.reset();

    const dMeta = DIFFICULTY_META[diff];
    this.run = createRunState(false);
    this.run.phase = 'playing';
    this.run.difficultyHpMult = dMeta.hpMult;
    this.run.difficultyAtkMult = dMeta.atkMult;
    this.run.player.gold = this.townGold;
    this.syncPlayerStatsToRun(true);

    if (
      kind === 'wilds' ||
      kind === 'crypt' ||
      kind === 'volcano' ||
      kind === 'trials' ||
      kind === 'frost' ||
      kind === 'skycity'
    ) {
      this.gridMap = generateDungeonGrid(Math.random, kind);
      const startCell = getCurrentGridCell(this.gridMap);
      this.launchGridCell(startCell, { x: 130, y: 266, facing: 1 });
      const themeNames: Record<GridThemeId, string> = {
        wilds: '晨风原野',
        crypt: '紫藤古墓',
        volcano: '炽焰矿坑',
        trials: '暗月试炼殿',
        frost: '❄️ 霜月冰川',
        skycity: '☁️ 天界浮空城',
      };
      hudOverlay.showBanner(`${themeNames[kind]}【${dMeta.labelZh}】 · 3×3 DNF 格子地下城！清房开启四向传送门`);
      if (kind === 'frost' && !this.storySeen.includes('ch9_frost_prelude')) {
        this.time.delayedCall(260, () => {
          if (this.mode === 'dungeon' && !this.isModalBlocking()) {
            this.playStoryScene('ch9_frost_prelude');
          }
        });
      } else if (kind === 'skycity' && !this.storySeen.includes('ch10_skycity_prelude')) {
        this.time.delayedCall(260, () => {
          if (this.mode === 'dungeon' && !this.isModalBlocking()) {
            this.playStoryScene('ch10_skycity_prelude');
          }
        });
      }
    } else if (kind === 'training') {
      this.gridMap = null;
      enterRoom(this.run, 6);
      this.bgImage.setTexture('bg_sanctum').setDisplaySize(WORLD_W, WORLD_H);
      arcadeSound.setBgmMode('dungeon');
      hudOverlay.showBanner('🎯 修炼场已就绪！攻击泰坦打桩沙袋开始 20 秒秒伤（DPS）爆发测试（按 Tab 可放宠物技）');
    } else {
      this.gridMap = null;
      enterRoom(this.run, 5);
      this.bgImage.setTexture('bg_raid').setDisplaySize(WORLD_W, WORLD_H);
      arcadeSound.setBgmMode('boss');
      hudOverlay.showBanner(`♛ 使徒团本【${dMeta.labelZh}】 · 先击碎深渊恶魔柱，迎战虚空炽天使！`);
      if (!this.storySeen.includes('ch6_raid_prelude')) {
        this.time.delayedCall(260, () => {
          if (this.mode === 'dungeon' && !this.isModalBlocking()) {
            this.playStoryScene('ch6_raid_prelude');
          }
        });
      }
    }

    const px = simXToScreen(this.run.player.x);
    const py = simYToScreen(this.run.player.y);
    this.cameras.main.scrollX = Phaser.Math.Clamp(px - VIEW_W / 2, 0, WORLD_W - VIEW_W);
    this.cameras.main.scrollY = Phaser.Math.Clamp(py - VIEW_H * 0.62, 0, WORLD_H - VIEW_H);
    this.persistProgress();
    this.pushHud();
  }

  private openDifficultyModal(kind: 'wilds' | 'crypt' | 'volcano' | 'trials' | 'frost' | 'skycity' | 'raid'): void {
    const titles: Record<typeof kind, string> = {
      wilds: '晨风原野（含深渊恶魔柱）· 选择难度',
      crypt: '紫藤古墓（亡灵圣骑 · 3×3 格子秘境）· 选择难度',
      volcano: '炽焰矿坑（熔岩巨像 · 3×3 格子秘境）· 选择难度',
      trials: '暗月试炼殿（暗月领主 · 3×3 格子秘境）· 选择难度',
      frost: '❄️ 霜月冰川（极寒遗迹 · 3×3 全新秘境）· 选择难度',
      skycity: '☁️ 天界浮空城（云端圣殿 · 3×3 全新秘境）· 选择难度',
      raid: '♛ 使徒团本 · 虚空使徒圣殿（8管血·安全区破防机制）',
    };
    const portrait =
      kind === 'wilds' ? CLASS_META[this.heroClass].portraitSrc : './assets/portraits/alchemist_portrait.png';
    const curPow = computeHeroStats(this.inventory, this.weaponPlus, this.alloc, this.heroClass, this.activeTitle).combatPower;
    hudOverlay.openDialogue({
      speaker: titles[kind],
      portraitSrc: portrait,
      text: `当前战力：${curPow}。更高难度怪物更强，但经验、金币与地上【星辉/传说装备光柱】爆率大幅飙升！`,
      choices: [
        {
          label: `普通（${DIFFICULTY_META.normal.hpMult.toFixed(1)}× · 推荐战力 ${DIFFICULTY_META.normal.recommendedPower}）`,
          primary: curPow < DIFFICULTY_META.abyss.recommendedPower,
          onSelect: () => this.enterDungeon(kind, 'normal'),
        },
        {
          label: `深渊（${DIFFICULTY_META.abyss.hpMult.toFixed(1)}× · 推荐战力 ${DIFFICULTY_META.abyss.recommendedPower}${curPow < DIFFICULTY_META.abyss.recommendedPower * 0.8 ? ' ⚠高压' : ''}）`,
          primary:
            curPow >= DIFFICULTY_META.abyss.recommendedPower &&
            curPow < DIFFICULTY_META.inferno.recommendedPower,
          onSelect: () => this.enterDungeon(kind, 'abyss'),
        },
        {
          label: `炼狱（${DIFFICULTY_META.inferno.hpMult.toFixed(1)}× · 推荐战力 ${DIFFICULTY_META.inferno.recommendedPower}${curPow < DIFFICULTY_META.inferno.recommendedPower * 0.85 ? ' ⚠极危' : ''}）`,
          primary: curPow >= DIFFICULTY_META.inferno.recommendedPower,
          onSelect: () => this.enterDungeon(kind, 'inferno'),
        },
        { label: '取消', onSelect: () => hudOverlay.closeDialogue() },
      ],
    });
  }

  public openAdventureHub(initialTab?: AdventureTabId): void {
    const stats = computeHeroStats(
      this.inventory,
      this.weaponPlus,
      this.alloc,
      this.heroClass,
      this.activeTitle,
      this.getHeroBuildExtras(),
    );
    adventureHubOverlay.open(
      {
        combatPower: stats.combatPower,
        gold: this.townGold,
        apostleMarks: this.inventory.apostleMarks ?? 0,
        highestTowerFloor: this.highestTowerFloor,
        highestRiftClear: this.highestRiftClear,
        unlocks: this.getDungeonUnlocks(),
        chapterTitle: getChapterMeta(this.chapter, this.heroClass).title,
        pvpRating: this.pvpRating,
        pvpWins: this.pvpWins,
        pvpStreak: this.pvpStreak,
        bestTraining20s: this.saveManager?.account.hallOfFame?.bestTraining20s ?? 0,
      },
      initialTab,
    );
  }

  public openArenaModal(): void {
    const rank = getArenaRank(this.pvpRating);
    hudOverlay.openDialogue({
      speaker: `⚔ AI 决斗场 · PKC 1v1 竞技场`,
      portraitSrc: CLASS_META[this.heroClass].portraitSrc,
      text:
        `当前段位：${rank.badge} 【${rank.nameZh}】（${this.pvpRating} 分 · 累计 ${this.pvpWins} 胜 · 当前 ${this.pvpStreak} 连胜）\n` +
        `规则：公平天平拉平属性 · 禁用药水 · 单轮连招≥28%血触发蓝条倒地保护 · 90 秒决胜负！`,
      choices: [
        {
          label: `⚔ 排位匹配（随机 5 职业 AI · 冲刺下一段位！）`,
          primary: true,
          onSelect: () => {
            const opp = rollArenaOpponent(this.heroClass);
            this.startArenaMatch(opp.heroClass, true);
          },
        },
        {
          label: `切磋 · ${ARENA_OPPONENTS.blade.nameZh}（巨剑突进）`,
          onSelect: () => this.startArenaMatch('blade', false),
        },
        {
          label: `切磋 · ${ARENA_OPPONENTS.gunner.nameZh}（双枪拉扯）`,
          onSelect: () => this.startArenaMatch('gunner', false),
        },
        {
          label: `切磋 · ${ARENA_OPPONENTS.assassin.nameZh}（瞬影背刺）`,
          onSelect: () => this.startArenaMatch('assassin', false),
        },
        {
          label: `切磋 · ${ARENA_OPPONENTS.mage.nameZh} / 圣骑`,
          onSelect: () => this.startArenaMatch(this.heroClass === 'mage' ? 'knight' : 'mage', false),
        },
        { label: '暂不决斗', onSelect: () => hudOverlay.closeDialogue() },
      ],
    });
  }

  public startArenaMatch(opponentClass: HeroClassId, ranked: boolean): void {
    if (this.loadingDungeon) return;
    hudOverlay.closeDialogue();
    rpgPanels.close();
    this.loadingDungeon = true;
    void ensureDungeonAssetsLoaded(this, 'arena').then((res) => {
      this.loadingDungeon = false;
      if (!res.ok) {
        hudOverlay.showBanner(`⚠ ${res.error ?? '决斗场加载失败'}`);
        return;
      }
      this.dpsTracker.reset(false);
      this.clearFloorLoots();
      this.activeTowerFloor = 0;
      this.riftRun = null;
      this.gridMap = null;
      this.dungeonKind = 'arena';
      this.mode = 'dungeon';
      this.clearTownProps();
      this.clearEnemySprites();
      this.slashes = [];
      this.sparks = [];
      this.dustPuffs = [];
      this.hitFlares = [];
      this.clearFloatTexts();
      this.clearAfterimages();
      this.vfxEngine?.clear();
      this.safeZoneText?.setVisible(false);
      this.enemyWasSwinging.clear();
      this.feel.reset();

      this.arenaMatch = createArenaMatchState(opponentClass, this.pvpRating, ranked);
      this.run = createRunState(false);
      this.run.phase = 'playing';
      this.syncPlayerStatsToRun(true);
      enterArenaMatch(this.run, opponentClass, this.arenaMatch.rank);

      this.bgImage.setTexture('bg_town_dojo').setDisplaySize(WORLD_W, WORLD_H);
      arcadeSound.setBgmMode('boss');
      const oppDef = ARENA_OPPONENTS[opponentClass];
      hudOverlay.showBanner(
        `⚔ PKC ${ranked ? '排位赛' : '自由切磋'} · 对手 ${oppDef.nameZh}（${oppDef.titleZh}）· 90 秒开战！`,
      );
      const px = simXToScreen(this.run.player.x);
      const py = simYToScreen(this.run.player.y);
      this.cameras.main.scrollX = Phaser.Math.Clamp(px - VIEW_W / 2, 0, WORLD_W - VIEW_W);
      this.cameras.main.scrollY = Phaser.Math.Clamp(py - VIEW_H * 0.62, 0, WORLD_H - VIEW_H);
      this.pushHud();
    });
  }

  private finishArenaMatch(won: boolean, reasonZh: string): void {
    const match = this.arenaMatch;
    if (!match || match.finished) return;
    match.finished = true;
    const res = settleArenaMatch(this.pvpRating, this.pvpWins, this.pvpStreak, won, match.ranked);
    this.pvpRating = res.newRating;
    this.pvpWins = res.newWins;
    this.pvpStreak = res.newStreak;
    this.townGold += res.rewardGold;
    this.inventory.materials.sunstone += res.rewardSunstone;
    this.inventory.materials.runeStone += res.rewardRuneStone;
    this.arenaMatch = null;
    this.persistProgress();
    arcadeSound.playPickup(won);
    this.enterTown(true);

    const deltaStr = res.ranked ? `（积分 ${res.ratingDelta >= 0 ? '+' : ''}${res.ratingDelta} → ${res.newRating}）` : '（切磋不计分）';
    const promoStr = res.promoted ? `\n🎉 恭喜晋升至 ${res.newRank.badge} 【${res.newRank.nameZh}】！` : '';
    hudOverlay.showBanner(
      `${won ? '🏆 PKC 胜利！' : '💀 PKC 惜败'} ${reasonZh} ${deltaStr} · +${res.rewardGold} G`,
    );
    hudOverlay.openDialogue({
      speaker: won ? `🏆 PKC 1v1 凯旋 · ${res.newRank.badge} ${res.newRank.nameZh}` : `⚔ PKC 1v1 结算 · ${res.newRank.badge} ${res.newRank.nameZh}`,
      portraitSrc: CLASS_META[this.heroClass].portraitSrc,
      text:
        `${reasonZh}${deltaStr}${promoStr}\n` +
        `本场奖励：+${res.rewardGold} G · 晨曦石 ×${res.rewardSunstone}${res.rewardRuneStone > 0 ? ` · 符文石 ×${res.rewardRuneStone}` : ''}\n` +
        `当前战绩：${res.newWins} 胜 · ${res.newStreak} 连胜`,
      choices: [
        {
          label: '⚔ 再来一局排位！',
          primary: true,
          onSelect: () => {
            const nextOpp = rollArenaOpponent(this.heroClass);
            this.startArenaMatch(nextOpp.heroClass, true);
          },
        },
        { label: '返回修炼道场', onSelect: () => hudOverlay.closeDialogue() },
      ],
    });
  }

  public openRiftModal(): void {
    const curPow = computeHeroStats(
      this.inventory,
      this.weaponPlus,
      this.alloc,
      this.heroClass,
      this.activeTitle,
    ).combatPower;
    hudOverlay.openDialogue({
      speaker: '🎲 异界肉鸽秘境 · 星渊轮回（5 关流派构筑）',
      portraitSrc: CLASS_META[this.heroClass].portraitSrc,
      text: `当前战力：${curPow} · 已通关轮回：${this.highestRiftClear} 次。\n连闯 5 关，每过 1 关可从 3 张随机流派祝福（⚡雷霆 / 🔥烈焰 / ❄冰霜 / 🗡处决）中任选 1 项，集齐双流派激活【双重共鸣】！通关保底爆星辉/神话装备与大量混元核。`,
      choices: [
        {
          label: '🎲 开启星渊轮回（第 1/5 关）',
          primary: true,
          onSelect: () => this.startRiftRun(),
        },
        { label: '暂不进入', onSelect: () => hudOverlay.closeDialogue() },
      ],
    });
  }

  public startRiftRun(): void {
    hudOverlay.closeDialogue();
    rpgPanels.close();
    this.activeTowerFloor = 0;
    this.riftRun = createRoguelikeRunState();
    this.launchRiftStage(1, true);
  }

  private launchRiftStage(stageNum: number, fullRestore = false): void {
    if (!this.riftRun || this.loadingDungeon) return;
    const cfg = RIFT_STAGES[Math.min(stageNum - 1, RIFT_STAGES.length - 1)];
    this.riftRun.stage = cfg.stage;
    this.loadingDungeon = true;
    void ensureDungeonAssetsLoaded(this, cfg.assetKind).then((res) => {
      this.loadingDungeon = false;
      if (!res.ok) {
        hudOverlay.showBanner(`⚠ ${res.error ?? '异界秘境加载失败'}，已返回安息镇`);
        this.enterTown(false);
        return;
      }
      const prevHpRatio =
        !fullRestore && this.run?.player?.maxHp > 0
          ? Math.max(0.15, Math.min(1, this.run.player.hp / this.run.player.maxHp))
          : 1;
      const prevMpRatio =
        !fullRestore && this.run?.player?.maxMp > 0
          ? Math.max(0.25, Math.min(1, this.run.player.mp / this.run.player.maxMp))
          : 1;

      this.clearFloorLoots();
      this.dungeonKind = cfg.assetKind;
      this.difficulty = cfg.stage >= 4 ? 'abyss' : 'normal';
      this.mode = 'dungeon';
      arcadeSound.setBgmMode(cfg.isBoss ? 'boss' : 'dungeon');
      this.clearTownProps();
      this.clearEnemySprites();
      this.slashes = [];
      this.sparks = [];
      this.dustPuffs = [];
      this.hitFlares = [];
      this.clearFloatTexts();
      this.clearAfterimages();
      this.enemyWasSwinging.clear();
      this.feel.reset();

      this.run = createRunState(false);
      this.run.phase = 'playing';
      this.run.difficultyHpMult = cfg.hpMult;
      this.run.difficultyAtkMult = cfg.atkMult;
      this.run.player.gold = this.townGold;
      this.syncPlayerStatsToRun(true);

      if (!fullRestore) {
        const prevCfg = RIFT_STAGES[Math.max(0, cfg.stage - 2)];
        const healBoost = prevCfg?.healAfterPct ?? 0.2;
        this.run.player.hp = Math.min(
          this.run.player.maxHp,
          Math.round(this.run.player.maxHp * Math.min(1, prevHpRatio + healBoost)),
        );
        this.run.player.mp = Math.min(
          this.run.player.maxMp,
          Math.round(this.run.player.maxMp * Math.min(1, prevMpRatio + 0.5)),
        );
      }

      enterRoom(this.run, cfg.roomIndex);
      this.bgImage.setTexture(cfg.bgKey);
      roguelikeOverlay.renderHudStrip(true, cfg.stage, this.riftRun!.pickedIds);
      hudOverlay.showBanner(cfg.titleZh);

      const px = simXToScreen(this.run.player.x);
      const py = simYToScreen(this.run.player.y);
      this.cameras.main.scrollX = Phaser.Math.Clamp(px - VIEW_W / 2, 0, WORLD_W - VIEW_W);
      this.cameras.main.scrollY = Phaser.Math.Clamp(py - VIEW_H * 0.62, 0, WORLD_H - VIEW_H);
      this.pushHud();
    });
  }

  private openRiftBoonPicker(): void {
    if (!this.riftRun) return;
    const rift = this.riftRun;
    const showChoices = () => {
      const choices = rollBoonChoices(rift.pickedIds, 3);
      roguelikeOverlay.openPicker(rift.stage, choices, rift.pickedIds, rift.rerollsLeft, {
        onPick: (id: BoonId) => {
          rift.pickedIds.push(id);
          arcadeSound.playPickup(true);
          const def = BOON_MAP[id];
          hudOverlay.showBanner(`✦ 已获得祝福【${def.icon} ${def.nameZh}】！进入第 ${rift.stage + 1}/5 关`);
          this.launchRiftStage(rift.stage + 1, false);
        },
        onReroll: () => {
          if (rift.rerollsLeft <= 0) return;
          rift.rerollsLeft -= 1;
          arcadeSound.playSkill(false);
          showChoices();
        },
      });
    };
    showChoices();
  }

  public openTowerModal(): void {
    const curPow = computeHeroStats(this.inventory, this.weaponPlus, this.alloc, this.heroClass, this.activeTitle).combatPower;
    const nextFloor = this.highestTowerFloor + 1;
    const cfgNext = getTowerFloorConfig(nextFloor);
    const replayFloor = Math.max(1, this.highestTowerFloor);
    const cfgReplay = getTowerFloorConfig(replayFloor);
    const choices: { label: string; primary?: boolean; onSelect: () => void }[] = [
      {
        label: `❖ 挑战第 ${nextFloor} 层 [${cfgNext.affix.labelZh}] (推荐战力 ${cfgNext.recommendedPower}${cfgNext.mythicChance > 0 ? ` · 神话爆率 ${Math.round(cfgNext.mythicChance * 100)}%` : ''})`,
        primary: true,
        onSelect: () => this.enterTower(nextFloor),
      },
    ];
    if (this.highestTowerFloor >= 1) {
      choices.push({
        label: `重刷第 ${replayFloor} 层 [${cfgReplay.affix.labelZh}] (推荐战力 ${cfgReplay.recommendedPower})`,
        onSelect: () => this.enterTower(replayFloor),
      });
    }
    if (this.highestTowerFloor >= 3) {
      choices.push({
        label: `速刷第 1 层热身 (推荐战力 900)`,
        onSelect: () => this.enterTower(1),
      });
    }
    choices.push({ label: '暂不进入', onSelect: () => hudOverlay.closeDialogue() });

    hudOverlay.openDialogue({
      speaker: `❖ 无尽深渊高塔 · 历史最高第 ${this.highestTowerFloor} 层`,
      portraitSrc: './assets/portraits/alchemist_portrait.png',
      text: `当前战力：${curPow}。无尽塔每层怪物战力递增并轮换词缀（${cfgNext.affix.labelZh}：${cfgNext.affix.descZh}），第 3 层起高概率爆出终极【❖ 神话】光柱装备！`,
      choices,
    });
  }

  public enterTower(floor: number): void {
    if (this.loadingDungeon) return;
    const cfg = getTowerFloorConfig(floor);
    const rot = floor % 5;
    const targetKind: 'volcano' | 'crypt' | 'trials' | 'frost' | 'skycity' =
      cfg.roomIndex === 4
        ? rot === 2
          ? 'frost'
          : 'volcano'
        : cfg.roomIndex === 3
          ? 'crypt'
          : rot === 0
            ? 'skycity'
            : 'trials';
    hudOverlay.closeDialogue();
    rpgPanels.close();
    this.loadingDungeon = true;
    void ensureDungeonAssetsLoaded(this, targetKind).then((res) => {
      this.loadingDungeon = false;
      if (!res.ok) {
        hudOverlay.showBanner(`⚠ ${res.error ?? '无尽塔资源加载失败'}，已返回安息镇`);
        this.enterTown(false);
        return;
      }
      this.startTowerAfterLoad(cfg, targetKind);
    });
  }

  private startTowerAfterLoad(
    cfg: ReturnType<typeof getTowerFloorConfig>,
    targetKind: 'volcano' | 'crypt' | 'trials' | 'frost' | 'skycity',
  ): void {
    this.dpsTracker.reset(false);
    this.clearFloorLoots();
    this.activeTowerFloor = cfg.floor;
    this.difficulty = cfg.floor >= 5 ? 'inferno' : cfg.floor >= 2 ? 'abyss' : 'normal';
    this.dungeonKind = targetKind;
    this.mode = 'dungeon';
    this.clearTownProps();
    this.clearEnemySprites();
    this.slashes = [];
    this.sparks = [];
    this.dustPuffs = [];
    this.hitFlares = [];
    this.clearFloatTexts();
    this.clearAfterimages();
    this.vfxEngine?.clear();
    this.safeZoneText?.setVisible(false);
    this.enemyWasSwinging.clear();
    this.feel.reset();

    this.run = createRunState(false);
    this.run.phase = 'playing';
    this.run.difficultyHpMult = cfg.hpMult;
    this.run.difficultyAtkMult = cfg.atkMult;
    this.run.towerFloor = cfg.floor;
    this.run.towerAffix = cfg.affix.id;
    this.run.player.gold = this.townGold;
    this.syncPlayerStatsToRun(true);

    enterRoom(this.run, cfg.roomIndex);
    const towerBg =
      targetKind === 'frost'
        ? 'bg_frost'
        : targetKind === 'skycity'
          ? 'bg_skycity'
          : targetKind === 'volcano'
            ? 'bg_volcano'
            : targetKind === 'crypt'
              ? cfg.floor % 2 === 0
                ? 'bg_abyss_cathedral'
                : 'bg_crypt'
              : 'bg_sanctum';
    this.bgImage.setTexture(towerBg).setDisplaySize(WORLD_W, WORLD_H);
    hudOverlay.showBanner(
      `❖ 无尽深渊塔 第 ${cfg.floor} 层 · 词缀【${cfg.affix.labelZh}】${cfg.mythicChance > 0 ? ' · 可爆神话光柱！' : ''}`,
    );

    const px = simXToScreen(this.run.player.x);
    const py = simYToScreen(this.run.player.y);
    this.cameras.main.scrollX = Phaser.Math.Clamp(px - VIEW_W / 2, 0, WORLD_W - VIEW_W);
    this.cameras.main.scrollY = Phaser.Math.Clamp(py - VIEW_H * 0.62, 0, WORLD_H - VIEW_H);
    this.persistProgress();
    this.pushHud();
  }

  private clearEnemySprites(): void {
    for (const spr of this.enemySprites.values()) spr.destroy();
    this.enemySprites.clear();
    for (const spr of this.bulletSprites.values()) spr.destroy();
    this.bulletSprites.clear();
  }

  private usePotion(kind: 'hp' | 'mp'): void {
    if (this.mode !== 'dungeon') return;
    if (this.arenaMatch) {
      hudOverlay.showBanner('⚔ PKC 决斗场禁用药水！靠走位与极限闪避反打！');
      return;
    }
    const p = this.run.player;
    if (kind === 'hp' && this.hpPotions > 0 && p.hp < p.maxHp) {
      this.hpPotions -= 1;
      const heal = Math.max(320, Math.round(p.maxHp * 0.35));
      p.hp = Math.min(p.maxHp, p.hp + heal);
      arcadeSound.playPickup(false);
      this.spawnFloatText(simXToScreen(p.x), simYToScreen(p.y) - 96, `+${heal} HP`, '#4ade80', true);
      this.pushHud();
    } else if (kind === 'mp' && this.mpPotions > 0 && p.mp < p.maxMp) {
      this.mpPotions -= 1;
      const mana = Math.max(120, Math.round(p.maxMp * 0.4));
      p.mp = Math.min(p.maxMp, p.mp + mana);
      arcadeSound.playPickup(false);
      this.spawnFloatText(simXToScreen(p.x), simYToScreen(p.y) - 96, `+${mana} MP`, '#60a5fa', true);
      this.pushHud();
    }
  }

  private launchGridCell(cell: GridCell, spawn: { x: number; y: number; facing: 1 | -1 }): void {
    this.clearEnemySprites();
    this.clearFloorLoots();
    this.slashes = [];
    this.sparks = [];
    this.hitFlares = [];
    this.enemyWasSwinging.clear();
    this.gridPortalLockSec = 0.55;

    const theme: GridThemeId = this.gridMap?.theme ?? 'wilds';
    const roomDef = buildGridRoomDef(cell, theme);
    enterCustomRoom(this.run, roomDef, spawn, cell.cleared);
    const desiredBg = getGridThemeBgKey(theme, cell.kind);
    const finalBg = this.textures.exists(desiredBg)
      ? desiredBg
      : this.textures.exists('bg_sanctum')
        ? 'bg_sanctum'
        : 'bg_wilds';
    this.bgImage.setTexture(finalBg).setDisplaySize(WORLD_W, WORLD_H);
    arcadeSound.setBgmMode(
      cell.kind === 'boss'
        ? 'boss'
        : theme === 'frost'
          ? 'frost'
          : theme === 'skycity'
            ? 'skycity'
            : 'dungeon',
    );
    if (cell.kind === 'boss' && !cell.cleared) {
      arcadeSound.playBossRoar();
    }

    // Peaceful Fountain room automatically heals hero & grants a short ATK buff on first visit!
    if (cell.kind === 'fountain') {
      cell.cleared = true;
      if (!cell.rewardClaimed) {
        cell.rewardClaimed = true;
        this.run.player.hp = this.run.player.maxHp;
        this.run.player.mp = this.run.player.maxMp;
        this.run.player.petBuffTimer = Math.max(this.run.player.petBuffTimer, 10);
        arcadeSound.playPickup(true);
        hudOverlay.showBanner(`${cell.nameZh} · 生命与魔力全满，获得 10 秒 +18% 攻击加持！`);
      } else {
        hudOverlay.showBanner(`${cell.nameZh}（已祈福） · 可沿光门继续探索`);
      }
    } else if (cell.cleared) {
      hudOverlay.showBanner(`✓ ${cell.nameZh}（已清空） · 可沿四向光门自由前往其他房间`);
    } else if (cell.kind === 'treasure') {
      hudOverlay.showBanner(`${cell.nameZh} · 击碎宝箱柱必爆星辉/传说光柱与大量金币！`);
    } else if (cell.kind === 'abyss') {
      hudOverlay.showBanner(`${cell.nameZh} · 击败深渊守卫与恶魔柱，神话装备爆率飙升！`);
    } else if (cell.kind === 'boss') {
      hudOverlay.showBanner(`${cell.nameZh} · 终极领主降临，击败后开启 DNF 通关黄金翻牌！`);
      const bossSceneMap: Partial<Record<GridThemeId, StorySceneId>> = {
        crypt: 'ch3_crypt_boss',
        volcano: 'ch4_volcano_boss',
        trials: 'ch5_trials_boss',
      };
      const bossScene = bossSceneMap[theme];
      if (bossScene && !this.storySeen.includes(bossScene)) {
        this.time.delayedCall(240, () => {
          if (this.mode === 'dungeon' && !this.isModalBlocking()) {
            this.playStoryScene(bossScene);
          }
        });
      } else if (theme === 'trials' && !this.bossIntroShown) {
        this.bossIntroShown = true;
      }
    }

    const px = simXToScreen(this.run.player.x);
    const py = simYToScreen(this.run.player.y);
    this.cameras.main.scrollX = Phaser.Math.Clamp(px - VIEW_W / 2, 0, WORLD_W - VIEW_W);
    this.cameras.main.scrollY = Phaser.Math.Clamp(py - VIEW_H * 0.62, 0, WORLD_H - VIEW_H);
    this.pushHud();
  }

  private interactWithTownActor(id: TownActorId): void {
    arcadeSound.unlock();
    const actorDef = this.getVisibleTownActorsForZone(this.townZone).find((a) => a.id === id);
    if (actorDef?.targetZone) {
      this.travelToTownZone(actorDef.targetZone, actorDef.spawnX, actorDef.spawnY);
      return;
    }
    if (id === 'bounty') {
      rpgPanels.open('bounty');
    } else if (id === 'alchemist') {
      this.openAlchemistDialogue();
    } else if (id === 'blacksmith') {
      if (!this.storySeen.includes('ch1_blacksmith') && this.chapter <= 1) {
        this.playStoryScene('ch1_blacksmith', {
          onAfter: () => rpgPanels.open('blacksmith'),
        });
      } else {
        if (this.chapter < 2) {
          this.chapter = 2;
          this.pushHud();
        }
        rpgPanels.open('blacksmith');
      }
    } else if (id === 'merchant') {
      this.openMerchantDialogue();
    } else if (id === 'chest') {
      if (!this.chestOpened) {
        this.chestOpened = true;
        this.townGold += 150;
        this.inventory.materials.sunstone += 4;
        arcadeSound.playPickup(true);
        hudOverlay.showBanner('首次开启储藏箱！额外获赠 150 G + 晨曦石 ×4');
        this.pushHud();
      }
      rpgPanels.open('stash');
    } else if (id === 'codex_wall') {
      storyTheatreOverlay.openChronicle();
    } else if (id === 'mirror_style' || id === 'dojo_mentor') {
      rpgPanels.open('inventory');
    } else if (id === 'portal_training') {
      this.enterDungeon('training', 'normal');
    } else if (id === 'portal_arena') {
      this.openArenaModal();
    } else if (id === 'portal_tower') {
      this.openTowerModal();
    } else if (id === 'harbor_rift') {
      this.openRiftModal();
    } else if (id === 'harbor_crypt') {
      const u = this.getDungeonUnlocks();
      const choices: { label: string; primary?: boolean; onSelect: () => void }[] = [];
      if (u.frost) {
        choices.push({ label: '❄️ 新秘境 · 霜月冰川（冰霜女皇 · 3×3 冰川遗迹）', primary: true, onSelect: () => this.openDifficultyModal('frost') });
      }
      if (u.skycity) {
        choices.push({ label: '☁️ 新秘境 · 天界浮空城（六翼堕天使 · 3×3 云端圣殿）', primary: true, onSelect: () => this.openDifficultyModal('skycity') });
      }
      if (u.crypt) {
        choices.push({ label: '✦ 紫藤古墓（亡灵圣骑 · 瓦尔哈拉）', primary: !u.frost, onSelect: () => this.openDifficultyModal('crypt') });
      }
      if (u.volcano) {
        choices.push({ label: '✦ 炽焰矿坑（熔岩巨像 · 伊格尼斯）', primary: !u.frost, onSelect: () => this.openDifficultyModal('volcano') });
      }
      choices.push({ label: '取消', onSelect: () => hudOverlay.closeDialogue() });
      hudOverlay.openDialogue({
        speaker: '远征港口 · 秘境传送门',
        portraitSrc: './assets/portraits/alchemist_portrait.png',
        text: '请选择已解锁的 3×3 格子秘境（未到达主线剧情的秘境将在通关前置章节后现身）：',
        choices,
      });
    } else if (id === 'harbor_raid') {
      const u = this.getDungeonUnlocks();
      const choices: { label: string; primary?: boolean; onSelect: () => void }[] = [];
      if (u.raid) {
        choices.push({ label: '♛ 使徒团本 · 虚空使徒圣殿（8管血·安全区机制）', primary: true, onSelect: () => this.openDifficultyModal('raid') });
      }
      if (u.skycity) {
        choices.push({ label: '☁️ 天界浮空城（3×3 云端圣殿 · 掉使徒印记！）', primary: true, onSelect: () => this.openDifficultyModal('skycity') });
      }
      if (u.trials) {
        choices.push({ label: '暗月试炼殿（暗月领主 · 马拉科尔）', primary: !u.raid, onSelect: () => this.openDifficultyModal('trials') });
      }
      choices.push({ label: '取消', onSelect: () => hudOverlay.closeDialogue() });
      hudOverlay.openDialogue({
        speaker: '远征港口 · 使徒飞空艇',
        portraitSrc: CLASS_META[this.heroClass].portraitSrc,
        text: '飞空艇已就绪！请选择已解锁的高阶讨伐航线：',
        choices,
      });
    } else if (id === 'teleport') {
      this.syncPlayerStatsToRun(true);
      arcadeSound.playSkill(false);
      hudOverlay.showBanner('✦ 星辉传送石已为你恢复满状态！请选择已解锁的冒险秘境');
      this.openAdventureHub();
    } else if (id === 'portal_wilds') {
      this.openDifficultyModal('wilds');
    } else if (id === 'portal_trials') {
      this.openDifficultyModal('trials');
    }
  }

  private openRaidShopModal(): void {
    const marks = this.inventory.apostleMarks ?? 0;
    const choices = RAID_SHOP_OFFERS.map((offer) => ({
      label: `${offer.nameZh}（消耗 ${offer.costMarks} 印记）`,
      primary: marks >= offer.costMarks,
      onSelect: () => {
        const res = buyRaidShopItem(this.inventory, this.heroClass, offer.id);
        if (!res.ok) {
          hudOverlay.showBanner(`⚠ ${res.reason ?? '兑换失败'}`);
          this.openRaidShopModal();
          return;
        }
        arcadeSound.playEpicShine();
        this.syncCodexFromInventory(true);
        this.persistProgress();
        this.pushHud();
        hudOverlay.showBanner(`🎉 ${res.summaryZh ?? '团本商店兑换成功！'}`);
        this.openRaidShopModal();
      },
    }));
    choices.push({ label: '关闭团本商店', primary: false, onSelect: () => hudOverlay.closeDialogue() });
    hudOverlay.openDialogue({
      speaker: `🛒 使徒团本保底商店 · 使徒印记：${marks}`,
      portraitSrc: './assets/portraits/alchemist_portrait.png',
      text: `通关「使徒团本 · 三阶段虚空攻坚战」可稳定获取【使徒印记】（普通+4 / 深渊+6 / 炼狱+9），攒够印记可直接保底兑换当前职业（${CLASS_META[this.heroClass].nameZh}）毕业神话武器！`,
      choices,
    });
  }

  private recordHallOfFame(kind: 'tower' | 'training', value: number): void {
    if (!this.saveManager) return;
    if (!this.saveManager.account.hallOfFame) {
      this.saveManager.account.hallOfFame = {
        bestTowerFloor: 0,
        bestTowerHeroName: '',
        bestTraining20s: 0,
        bestTrainingHeroName: '',
      };
    }
    const hof = this.saveManager.account.hallOfFame;
    const heroName = `${CLASS_META[this.heroClass].shortZh} Lv.${this.heroLevel}`;
    if (kind === 'tower' && value > hof.bestTowerFloor) {
      hof.bestTowerFloor = value;
      hof.bestTowerHeroName = heroName;
      this.persistProgress();
    } else if (kind === 'training' && value > hof.bestTraining20s) {
      hof.bestTraining20s = value;
      hof.bestTrainingHeroName = heroName;
      this.persistProgress();
    }
  }

  public playStoryScene(
    sceneId: StorySceneId,
    opts?: { replay?: boolean; onAfter?: () => void },
  ): void {
    const activeSlot = this.saveManager.getActiveCharacter();
    const heroName = activeSlot?.name || CLASS_META[this.heroClass].nameZh;
    const resolved = resolveStoryScene(sceneId, this.heroClass, heroName, this.storyChoices);
    this.pendingAfterStory = opts?.onAfter ?? null;
    storyTheatreOverlay.playScene(resolved, Boolean(opts?.replay));
  }

  private openAlchemistDialogue(): void {
    if (!this.storySeen.includes('ch0_intro') && this.chapter === 0) {
      this.playStoryScene('ch0_intro');
      return;
    }
    if (this.chapter === 0) {
      this.chapter = 1;
      this.pushHud();
      hudOverlay.openDialogue({
        speaker: '炼金师 · 澄月',
        portraitSrc: './assets/portraits/alchemist_portrait.png',
        text: '「你终于醒了，安息镇的冒险者。昨夜东边的晨风原野撕开了一道暗月裂隙……按 I 可查看双职业独立装备栏，先去晨风原野【普通】刷齐蓝紫装备、找铁匠·铁砧强化，再逐步挑战深渊与炼狱！」',
        choices: [
          {
            label: '立即打开装备与背包（I）',
            primary: true,
            onSelect: () => {
              hudOverlay.closeDialogue();
              rpgPanels.open('inventory');
            },
          },
          { label: '先在镇上逛逛', onSelect: () => hudOverlay.closeDialogue() },
        ],
      });
    } else if (this.wildsCleared && this.chapter < 4) {
      this.chapter = 4;
      this.hpPotions = Math.max(this.hpPotions, 6);
      this.mpPotions = Math.max(this.mpPotions, 4);
      this.syncPlayerStatsToRun(true);
      this.pushHud();
      hudOverlay.openDialogue({
        speaker: '炼金师 · 澄月',
        portraitSrc: './assets/portraits/alchemist_portrait.png',
        text: '「晨风原野的先锋已被你击溃！但星象显示，真正撕裂天空的是堕落为暗月领主的马拉科尔。我已为你解开广场右侧紫色【试炼回廊】的封印并补满药水，请务必平安归来！」',
        choices: [
          { label: '直闯暗月试炼殿！', primary: true, onSelect: () => this.enterDungeon('trials') },
          { label: '先去铁匠铺强化', onSelect: () => { hudOverlay.closeDialogue(); rpgPanels.open('blacksmith'); } },
        ],
      });
    } else if (this.bossCleared) {
      hudOverlay.openDialogue({
        speaker: '炼金师 · 澄月',
        portraitSrc: './assets/portraits/alchemist_portrait.png',
        text: '「暗月裂隙正在慢慢合拢，紫藤花重新在安息镇盛开了。谢谢你，银锋骑士。随时可以通过传送门重温试炼，刷取更极品的星辉词条！」',
        choices: [
          { label: '再次挑战试炼回廊', primary: true, onSelect: () => this.enterDungeon('trials') },
          { label: '留在安息镇', onSelect: () => hudOverlay.closeDialogue() },
        ],
      });
    } else {
      hudOverlay.openDialogue({
        speaker: '炼金师 · 澄月',
        portraitSrc: './assets/portraits/alchemist_portrait.png',
        text: '「右侧大道尽头直通【晨风原野】，按 I 穿齐星辉装备后战斗中记得用 A/S/D/F 放技能、X 平A、Z 上挑、C 跳跃、1/2 喝药水！」',
        choices: [
          { label: '打开装备与背包（I）', primary: true, onSelect: () => { hudOverlay.closeDialogue(); rpgPanels.open('inventory'); } },
          { label: '知道了', onSelect: () => hudOverlay.closeDialogue() },
        ],
      });
    }
  }

  private openMerchantDialogue(): void {
    hudOverlay.openDialogue({
      speaker: '杂货商 · 阿栗',
      portraitSrc: './assets/portraits/blacksmith_portrait.png',
      text: `「欢迎光临安息镇杂货铺！冒险者你现在有 ${this.townGold} G，红蓝药水 50 G 两瓶，锻造材料晨曦石 80 G 五颗！」`,
      choices: [
        {
          label: '生命药水 ×2（50 G）',
          primary: true,
          onSelect: () => {
            if (this.townGold < 50) return hudOverlay.showBanner('金币不足 50 G！');
            this.townGold -= 50;
            this.hpPotions += 2;
            arcadeSound.playPickup(false);
            this.pushHud();
            hudOverlay.showBanner('购入生命药水 ×2');
          },
        },
        {
          label: '魔力药水 ×2（50 G）',
          onSelect: () => {
            if (this.townGold < 50) return hudOverlay.showBanner('金币不足 50 G！');
            this.townGold -= 50;
            this.mpPotions += 2;
            arcadeSound.playPickup(false);
            this.pushHud();
            hudOverlay.showBanner('购入魔力药水 ×2');
          },
        },
        {
          label: '晨曦石 ×5（80 G）',
          onSelect: () => {
            if (this.townGold < 80) return hudOverlay.showBanner('金币不足 80 G！');
            this.townGold -= 80;
            this.inventory.materials.sunstone += 5;
            arcadeSound.playPickup(true);
            this.pushHud();
            hudOverlay.showBanner('购入锻造材料：晨曦石 ×5');
          },
        },
        {
          label: '🪙 一键售卖背包弱装',
          onSelect: () => {
            const res = sellBackpackItems(this.inventory, this.heroClass, 'weak');
            if (res.soldCount === 0) {
              hudOverlay.showBanner('背包里暂无可售卖的弱装（升级装已自动保留）');
              return;
            }
            this.townGold += res.goldEarned;
            this.run.player.gold = this.townGold;
            arcadeSound.playPickup(true);
            this.persistProgress();
            this.pushHud();
            hudOverlay.showBanner(
              `杂货商收购了 ${res.soldCount} 件闲置装备：+${res.goldEarned} G、晨曦石 ×${res.sunstoneEarned}`,
            );
            this.openMerchantDialogue();
          },
        },
        { label: '离开', onSelect: () => hudOverlay.closeDialogue() },
      ],
    });
  }

  update(_time: number, deltaMs: number): void {
    const dt = Math.min(0.05, deltaMs / 1000);
    this.animClock += dt;

    const startPressed = this.pending.start;
    this.pending.start = false;

    if (this.mode === 'title' || this.mode === 'victory' || this.mode === 'defeat') {
      if (startPressed) this.handlePrimaryOverlayAction();
      this.renderAmbientPetals(dt);
      return;
    }

    if (this.isModalBlocking()) {
      touchControls.syncVisibility(this.mode, true);
      this.renderAmbientPetals(dt);
      return;
    }
    touchControls.syncVisibility(this.mode, false);

    if (this.mode === 'town') {
      this.updateTown(dt);
      this.renderAmbientPetals(dt);
    } else if (this.mode === 'dungeon') {
      this.updateDungeon(dt);
      this.renderAmbientPetals(dt);
    }

    this.hudSyncAcc += dt;
    if (this.hudSyncAcc >= 0.05) {
      this.hudSyncAcc = 0;
      this.pushHud();
    }
  }

  private spawnFootstepDust(x: number, y: number, facing: 1 | -1, stone: boolean): void {
    const color = stone ? 0xe7d6bd : 0xc6b48e;
    for (let i = 0; i < 3; i++) {
      this.dustPuffs.push({
        x: x - facing * (10 + Math.random() * 12),
        y: y - 2 + (Math.random() - 0.5) * 5,
        vx: -facing * (24 + Math.random() * 28) + (Math.random() - 0.5) * 12,
        vy: -10 - Math.random() * 14,
        r: 3 + Math.random() * 3.5,
        life: 0,
        maxLife: 0.26 + Math.random() * 0.14,
        color,
      });
    }
    arcadeSound.playFootstep(stone);
  }

  private renderDustPuffs(dt: number, g: Phaser.GameObjects.Graphics): void {
    const next: DustPuff[] = [];
    for (const d of this.dustPuffs) {
      d.life += dt;
      if (d.life >= d.maxLife) continue;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= 0.92;
      const t = d.life / d.maxLife;
      g.fillStyle(d.color, (1 - t) * 0.45);
      g.fillCircle(d.x, d.y, d.r * (0.85 + t * 0.8));
      next.push(d);
    }
    this.dustPuffs = next;
  }

  private renderHeroAura(cx: number, cy: number, dt = 0.016): void {
    this.auraLayer.clear();
    const stats = computeHeroStats(
      this.inventory,
      this.weaponPlus,
      this.alloc,
      this.heroClass,
      this.activeTitle,
      this.getHeroBuildExtras(),
    );
    const facing: 1 | -1 =
      this.mode === 'dungeon' ? this.run.player.facing : this.heroSprite.flipX ? -1 : 1;
    this.petWingRenderer?.render(
      {
        cx,
        cy,
        facing,
        time: this.animClock,
        visible: this.mode === 'town' || this.mode === 'dungeon',
        auraTier: stats.auraTier,
        weaponGlowTier: stats.weaponGlowTier,
        activeTitle: this.activeTitle,
        activePet: this.activePet,
        activeWing: this.activeWing,
        petBuffActive: this.mode === 'dungeon' && this.run.player.petBuffTimer > 0,
      },
      dt,
    );
  }

  private renderDoves(dt: number, g: Phaser.GameObjects.Graphics): void {
    for (const dv of this.doves) {
      dv.x += dv.vx * dt;
      dv.y += dv.vy * dt;
      dv.wingPhase += dt * 11;
      if (dv.x < 120) dv.vx = Math.abs(dv.vx);
      if (dv.x > WORLD_W - 120) dv.vx = -Math.abs(dv.vx);
      if (dv.y < 520) dv.vy = Math.abs(dv.vy);
      if (dv.y > 880) dv.vy = -Math.abs(dv.vy);

      const flap = Math.sin(dv.wingPhase) * 6;
      // Soft shadow on cobblestones
      g.fillStyle(0x000000, 0.22);
      g.fillEllipse(dv.x, dv.y, 14, 5);
      // Crisp white dove silhouette
      const dy = dv.y - dv.alt - Math.sin(dv.wingPhase * 0.5) * 4;
      g.fillStyle(0xfffbeb, 0.95);
      g.fillEllipse(dv.x, dy, 10, 5);
      g.lineStyle(2.2, 0xffffff, 0.95);
      g.beginPath();
      g.moveTo(dv.x - 9, dy - flap);
      g.lineTo(dv.x, dy);
      g.lineTo(dv.x + 9, dy - flap);
      g.strokePath();
    }
  }

  private updateTown(dt: number): void {
    const tc = touchControls.poll(dt);
    const useWasd = this.controlScheme !== 'dnf';
    const mx =
      (this.keys.right.isDown || (useWasd && this.keys.d.isDown) || tc.right ? 1 : 0) -
      (this.keys.left.isDown || (useWasd && this.keys.a.isDown) || tc.left ? 1 : 0);
    const my =
      (this.keys.down.isDown || (useWasd && this.keys.s.isDown) || tc.down ? 1 : 0) -
      (this.keys.up.isDown || (useWasd && this.keys.w.isDown) || tc.up ? 1 : 0);
    if (tc.interactPressed) this.pending.interact = true;

    const sprint = this.keys.shift.isDown ? 1.35 : 1.0;
    let targetVx = 0;
    let targetVy = 0;

    if (mx !== 0 || my !== 0) {
      this.townMoveTarget = null;
      this.townClickAction = null;
      const len = Math.hypot(mx, my);
      targetVx = (mx / len) * 290 * sprint;
      targetVy = (my / len) * 200 * sprint;
      if (mx !== 0) this.townFacing = mx > 0 ? 1 : -1;
    } else if (this.townMoveTarget) {
      const dx = this.townMoveTarget.x - this.townX;
      const dy = this.townMoveTarget.y - this.townY;
      const dist = Math.hypot(dx, dy);
      if (dist > 12) {
        const approach = Math.min(1, dist / 60);
        const spd = (190 + 125 * approach) * sprint;
        targetVx = (dx / dist) * spd;
        targetVy = (dy / dist) * (spd * 0.72);
        if (Math.abs(dx) > 4) this.townFacing = dx > 0 ? 1 : -1;
      } else {
        this.townMoveTarget = null;
        if (this.townClickAction) {
          const act = this.townClickAction;
          this.townClickAction = null;
          this.interactWithTownActor(act);
        }
      }
    }

    const accel = targetVx !== 0 || targetVy !== 0 ? 14 : 18;
    const blend = Math.min(1, accel * dt);
    this.townVx += (targetVx - this.townVx) * blend;
    this.townVy += (targetVy - this.townVy) * blend;

    const prevX = this.townX;
    const prevY = this.townY;
    this.townX = Phaser.Math.Clamp(this.townX + this.townVx * dt, 175, WORLD_W - 110);
    this.townY = Phaser.Math.Clamp(this.townY + this.townVy * dt, 615, 920);
    const actualSpeed = Math.hypot(this.townX - prevX, this.townY - prevY) / Math.max(0.001, dt);
    const moving = actualSpeed > 24;

    // Seamless edge walk-through between connected town zones!
    const curZoneDef = TOWN_ZONES[this.townZone];
    if (!this.loadingTownZone) {
      if (curZoneDef.leftZone && this.townX <= 184 && this.townVx < -40) {
        this.travelToTownZone(curZoneDef.leftZone.target, curZoneDef.leftZone.spawnX, curZoneDef.leftZone.spawnY);
        return;
      }
      if (curZoneDef.rightZone && this.townX >= WORLD_W - 118 && this.townVx > 40) {
        this.travelToTownZone(curZoneDef.rightZone.target, curZoneDef.rightZone.spawnX, curZoneDef.rightZone.spawnY);
        return;
      }
    }

    const activeActors = this.getVisibleTownActorsForZone(this.townZone);

    if (this.pending.interact) {
      this.pending.interact = false;
      let nearest: TownActor | null = null;
      let best = 145;
      for (const a of activeActors) {
        const d = Math.hypot(this.townX - a.x, this.townY - Math.min(915, a.y + 38));
        if (d < best) {
          best = d;
          nearest = a;
        }
      }
      if (nearest) this.interactWithTownActor(nearest.id);
    }

    // Smooth camera follow across the 1920x1080 panoramic town!
    const cam = this.cameras.main;
    const wantScrollX = Phaser.Math.Clamp(this.townX - VIEW_W / 2, 0, WORLD_W - VIEW_W);
    const wantScrollY = Phaser.Math.Clamp(this.townY - VIEW_H * 0.62, 0, WORLD_H - VIEW_H);
    const camLerp = Math.min(1, dt * 6.5);
    cam.scrollX += (wantScrollX - cam.scrollX) * camLerp;
    cam.scrollY += (wantScrollY - cam.scrollY) * camLerp;

    // Ground shadows, hover target rings & move waypoint ring
    const g = this.groundFx;
    g.clear();
    for (const a of activeActors) {
      if (a.spriteKey) {
        g.fillStyle(0x000000, 0.36);
        g.fillEllipse(a.x, a.y + 2, 54, 16);
      }
      // Highlight colored ground ellipse when hovering or targeting this NPC/portal!
      if (this.hoveredActorId === a.id || this.townClickAction === a.id) {
        const pulse = 1 + Math.sin(this.animClock * 6) * 0.05;
        g.fillStyle(a.ringColor, 0.16);
        g.fillEllipse(a.x, a.y + 4, 88 * pulse, 28 * pulse);
        g.lineStyle(2.5, a.ringColor, 0.92);
        g.strokeEllipse(a.x, a.y + 4, 88 * pulse, 28 * pulse);
      }

      // Auto-fade ambient NPC speech bubble when hero walks close!
      const bubble = this.actorBubbles.get(a.id);
      if (bubble) {
        const near = Math.hypot(this.townX - a.x, this.townY - a.y) < 215;
        const targetAlpha = near ? 1 : 0;
        bubble.setAlpha(bubble.alpha + (targetAlpha - bubble.alpha) * Math.min(1, dt * 8));
      }
    }

    // Click-to-move ground destination indicator
    if (this.townMoveTarget && !this.townClickAction) {
      const rp = 1 + Math.sin(this.animClock * 9) * 0.14;
      g.lineStyle(2, 0xfef08a, 0.78);
      g.strokeEllipse(this.townMoveTarget.x, this.townMoveTarget.y, 44 * rp, 15 * rp);
    }

    const walkFrames =
      this.heroClass === 'mage'
        ? MAGE_WALK_FRAMES
        : this.heroClass === 'assassin'
          ? ASSASSIN_WALK_FRAMES
          : this.heroClass === 'blade'
            ? BLADE_WALK_FRAMES
            : this.heroClass === 'gunner'
              ? GUNNER_WALK_FRAMES
              : WALK_FRAMES;
    let texKey =
      this.heroClass === 'mage'
        ? 'mage_idle'
        : this.heroClass === 'assassin'
          ? 'assassin_idle'
          : this.heroClass === 'blade'
            ? 'blade_idle'
            : this.heroClass === 'gunner'
              ? 'gunner_idle'
              : 'hero_idle';
    let strideTilt = 0;
    let shadowPulse = 1;
    let breathScaleY = 1 + Math.sin(this.animClock * 2.8) * 0.012;

    if (moving) {
      this.walkCyclePhase += (actualSpeed / 36) * dt;
      const frameIdx = Math.floor(this.walkCyclePhase) % walkFrames.length;
      texKey = walkFrames[frameIdx];
      strideTilt = this.townFacing * Math.min(3.0, actualSpeed / 100);
      shadowPulse = frameIdx === 0 || frameIdx === 2 ? 1.06 : 0.94;
      breathScaleY = 1;

      const stepStep = Math.floor(this.walkCyclePhase);
      if (stepStep !== this.lastFootstepIdx) {
        this.lastFootstepIdx = stepStep;
        if (frameIdx === 0 || frameIdx === 2) {
          this.spawnFootstepDust(this.townX, this.townY, this.townFacing, true);
        }
      }
    } else {
      this.walkCyclePhase = 0;
      this.lastFootstepIdx = -1;
    }

    // Player golden ground aura ring
    g.fillStyle(0x000000, 0.42);
    g.fillEllipse(this.townX, this.townY + 3, 56 * shadowPulse, 17);
    g.lineStyle(2.2, 0xfde08d, 0.92);
    g.strokeEllipse(this.townX, this.townY + 2, 66, 22);

    this.heroSprite
      .setTexture(texKey)
      .setPosition(Math.round(this.townX), Math.round(this.townY))
      .setFlipX(this.townFacing < 0)
      .setAngle(strideTilt)
      .setScale(HERO_TOWN_SCALE, HERO_TOWN_SCALE * breathScaleY)
      .setDepth(Math.round(this.townY))
      .clearTint();

    // Subtle golden sprint afterimage when holding Shift in Town!
    if (moving && this.keys.shift.isDown) {
      this.afterimageAcc += dt;
      if (this.afterimageAcc >= 0.055) {
        this.afterimageAcc = 0;
        this.spawnAfterimage(
          this.townX,
          this.townY,
          texKey,
          this.townFacing < 0,
          HERO_TOWN_SCALE,
          HERO_TOWN_SCALE,
          0xfde68a,
          Math.round(this.townY) - 2,
          0.32,
          0.18,
        );
      }
    }
    this.updateAfterimages(dt);

    this.renderHeroAura(this.townX, this.townY, dt);
    this.vfxLayer.clear();
    this.renderDustPuffs(dt, this.vfxLayer);
    this.renderDoves(dt, this.vfxLayer);
    this.enemyBars.clear();
  }

  private updateDungeon(unscaledDt: number): void {
    const gp = this.gamepad.poll();
    const tc = touchControls.poll(unscaledDt);
    if (tc.hpPotion) this.usePotion('hp');
    if (tc.mpPotion) this.usePotion('mp');
    this.lastGamepadConnected = gp.connected;
    const useWasd = this.controlScheme !== 'dnf';
    const input: InputSnapshot = {
      left: this.keys.left.isDown || (useWasd && this.keys.a.isDown) || Boolean(gp.snapshot.left) || tc.left,
      right: this.keys.right.isDown || (useWasd && this.keys.d.isDown) || Boolean(gp.snapshot.right) || tc.right,
      up: this.keys.up.isDown || (useWasd && this.keys.w.isDown) || Boolean(gp.snapshot.up) || tc.up,
      down: this.keys.down.isDown || (useWasd && this.keys.s.isDown) || Boolean(gp.snapshot.down) || tc.down,
      jumpPressed: this.pending.jump || Boolean(gp.snapshot.jumpPressed) || tc.jumpPressed,
      dodgePressed: this.pending.dodge || Boolean(gp.snapshot.dodgePressed) || tc.dodgePressed,
      petSkillPressed: this.pending.petSkill || Boolean(gp.snapshot.petSkillPressed) || tc.petSkillPressed,
      attackPressed: this.pending.attack || Boolean(gp.snapshot.attackPressed) || tc.attackPressed,
      upperPressed: this.pending.upper || Boolean(gp.snapshot.upperPressed) || tc.upperPressed,
      qPressed: this.pending.s1 || Boolean(gp.snapshot.qPressed) || tc.s1,
      wPressed: this.pending.s2 || Boolean(gp.snapshot.wPressed) || tc.s2,
      ePressed: this.pending.s3 || Boolean(gp.snapshot.ePressed) || tc.s3,
      rPressed: this.pending.s4 || Boolean(gp.snapshot.rPressed) || tc.s4,
      neoPressed: this.pending.neo || tc.neo,
    };
    this.pending.jump = false;
    this.pending.dodge = false;
    this.pending.petSkill = false;
    this.pending.attack = false;
    this.pending.upper = false;
    this.pending.s1 = false;
    this.pending.s2 = false;
    this.pending.s3 = false;
    this.pending.s4 = false;
    this.pending.neo = false;

    const simDt = this.feel.step(unscaledDt);
    if (simDt > 0) {
      const wasFin = this.dpsTracker.getSummary(this.heroClass).trainingFinished;
      this.dpsTracker.tick(simDt);
      const afterSum = this.dpsTracker.getSummary(this.heroClass);
      if (!wasFin && afterSum.trainingFinished) {
        this.recordHallOfFame('training', afterSum.totalDamage);
        arcadeSound.playEpicShine();
        hudOverlay.showBanner(
          `🏆 20秒打桩结算！总伤害 ${afterSum.totalDamage.toLocaleString()} · 秒伤 ${afterSum.dps.toLocaleString()}/s`,
        );
      }
      const events = stepSimulation(this.run, input, simDt);
      this.handleDungeonEvents(events);
    }

    this.townGold = this.run.player.gold;

    // PKC 1v1 Arena match timer & victory/defeat arbitration
    if (this.arenaMatch && !this.arenaMatch.finished) {
      this.arenaMatch.remainingSec = Math.max(0, this.arenaMatch.remainingSec - unscaledDt);
      const opp = this.run.enemies[0];
      if (this.run.phase === 'defeat' || this.run.player.hp <= 0) {
        this.finishArenaMatch(false, '你被对手击倒');
        return;
      }
      if (!opp || opp.state === 'dead' || opp.hp <= 0 || this.run.phase === 'victory') {
        this.finishArenaMatch(true, 'K.O. 击倒对手！');
        return;
      }
      if (this.arenaMatch.remainingSec <= 0) {
        const pPct = this.run.player.hp / Math.max(1, this.run.player.maxHp);
        const oPct = opp.hp / Math.max(1, opp.maxHp);
        const won = decideArenaWinnerOnTimeout(pPct, oPct);
        this.finishArenaMatch(
          won,
          `时间到！血量裁决 ${Math.round(pPct * 100)}% vs ${Math.round(oPct * 100)}%`,
        );
        return;
      }
    }

    if (this.run.phase === 'defeat') {
      if (this.riftRun) {
        const cleared = Math.max(0, this.riftRun.stage - 1);
        if (cleared > 0) {
          const consGold = cleared * 160;
          this.townGold += consGold;
          this.inventory.materials.sunstone += cleared * 3;
          this.persistProgress();
          hudOverlay.showBanner(`星渊轮回止步第 ${this.riftRun.stage} 关 · 带回保底 +${consGold} G 与晨曦石×${cleared * 3}`);
        }
        this.riftRun = null;
        roguelikeOverlay.renderHudStrip(false, 0, []);
      }
      this.mode = 'defeat';
      this.pushHud();
      return;
    }

    if (this.riftRun && (this.run.portalOpen || this.run.phase === 'victory')) {
      this.vacuumFloorLoots();
      if (this.riftRun.stage < RIFT_STAGES.length) {
        // Freeze current stage progression and open Hades-style 3-card blessing picker!
        this.run.portalOpen = false;
        this.run.phase = 'playing';
        arcadeSound.playPickup(true);
        this.openRiftBoonPicker();
        return;
      } else {
        // Cleared all 5 Roguelike stages!
        this.highestRiftClear += 1;
        const rewardGold = 1280;
        this.townGold += rewardGold;
        this.inventory.materials.chaosCore += 4;
        this.inventory.materials.runeStone += 4;
        const drop1 = generateDungeonLoot(true, 'inferno', Math.random, this.heroClass, 4);
        const drop2 = generateDungeonLoot(true, 'abyss', Math.random, this.heroClass, 2);
        for (const d of [drop1, drop2]) {
          if (this.inventory.backpack.length < 24) this.inventory.backpack.push(d);
          else if (this.inventory.stash.length < 64) this.inventory.stash.push(d);
        }
        this.riftRun = null;
        roguelikeOverlay.renderHudStrip(false, 0, []);
        arcadeSound.playPickup(true);
        this.persistProgress();
        hudOverlay.showBanner(`✦ 星渊轮回 5 关全通！+${rewardGold} G · 爆【${drop1.name}】与【${drop2.name}】！`);
        this.openClearCardsModal('星渊轮回 · 异界肉鸽 5 关全通', { isRift: true });
        return;
      }
    }

    if (this.gridPortalLockSec > 0) {
      this.gridPortalLockSec = Math.max(0, this.gridPortalLockSec - unscaledDt);
    }

    if (this.gridMap) {
      const curCell = getCurrentGridCell(this.gridMap);
      if (this.run.portalOpen && !curCell.cleared) {
        markCurrentGridCellCleared(this.gridMap);
        if (curCell.kind === 'treasure' && !curCell.rewardClaimed) {
          curCell.rewardClaimed = true;
          const bonusGold = Math.round(180 * DIFFICULTY_META[this.difficulty].rewardMult);
          this.townGold += bonusGold;
          const chestDrop = generateDungeonLoot(true, this.difficulty, Math.random, this.heroClass, 1);
          if (this.inventory.backpack.length < 24) this.inventory.backpack.push(chestDrop);
          else if (this.inventory.stash.length < 64) this.inventory.stash.push(chestDrop);
          collectCodexFromItems(this.getEpicCodex(), [chestDrop]);
          arcadeSound.playPickup(true);
          hudOverlay.showBanner(`🪙 ${curCell.nameZh}开启！+${bonusGold} G · 获得【${chestDrop.name}】！四向光门已开启`);
        } else if (curCell.kind === 'abyss' && !curCell.rewardClaimed) {
          curCell.rewardClaimed = true;
          const abyssDrop = generateDungeonLoot(true, 'abyss', Math.random, this.heroClass, 2);
          if (this.inventory.backpack.length < 24) this.inventory.backpack.push(abyssDrop);
          else if (this.inventory.stash.length < 64) this.inventory.stash.push(abyssDrop);
          collectCodexFromItems(this.getEpicCodex(), [abyssDrop]);
          arcadeSound.playPickup(true);
          hudOverlay.showBanner(`🟣 ${curCell.nameZh}净化！爆出【${abyssDrop.name}】！四向光门已开启`);
        } else if (curCell.kind === 'boss') {
          this.vacuumFloorLoots();
          const theme = this.gridMap.theme;
          const dMeta = DIFFICULTY_META[this.difficulty];
          if (theme === 'wilds') {
            this.wildsCleared = true;
            if (this.chapter < 3) this.chapter = 3;
          } else if (theme === 'crypt') {
            if (this.chapter < 4) this.chapter = 4;
          } else if (theme === 'volcano') {
            if (this.chapter < 5) this.chapter = 5;
          } else if (theme === 'trials') {
            this.bossCleared = true;
            if (this.chapter < 6) this.chapter = 6;
          } else if (theme === 'frost') {
            this.bossCleared = true;
            if (this.chapter < 9) this.chapter = 9;
          } else if (theme === 'skycity') {
            this.bossCleared = true;
            this.chapter = 9;
            this.unlockTitle('sky_sovereign');
          }
          const baseReward =
            theme === 'skycity'
              ? 980
              : theme === 'frost'
                ? 840
                : theme === 'volcano'
                  ? 760
                  : theme === 'crypt'
                    ? 620
                    : theme === 'trials'
                      ? 580
                      : 380;
          const rewardGold = Math.round(baseReward * dMeta.rewardMult);
          this.townGold += rewardGold;
          this.inventory.materials.sunstone += Math.round(6 * dMeta.rewardMult);
          this.inventory.materials.soulCrystal += Math.round(4 * dMeta.rewardMult);
          this.inventory.materials.chaosCore += Math.round((theme === 'wilds' ? 2 : 3) * dMeta.rewardMult);
          this.inventory.materials.runeStone += Math.round((theme === 'wilds' ? 2 : 3) * dMeta.rewardMult);
          if (theme === 'frost' || theme === 'skycity') {
            const themedDrop = generateDungeonLoot(
              true,
              this.difficulty,
              Math.random,
              this.heroClass,
              theme === 'skycity' ? 7 : 5,
              theme,
            );
            if (this.inventory.backpack.length < 24) this.inventory.backpack.push(themedDrop);
            else if (this.inventory.stash.length < 64) this.inventory.stash.push(themedDrop);
            collectCodexFromItems(this.getEpicCodex(), [themedDrop]);
          }
          if (theme === 'skycity') {
            this.inventory.apostleMarks = (this.inventory.apostleMarks ?? 0) + (this.difficulty === 'inferno' ? 3 : 1);
          }
          const themeNames: Record<GridThemeId, string> = {
            wilds: '晨风原野',
            crypt: '紫藤古墓',
            volcano: '炽焰矿坑',
            trials: '暗月试炼殿',
            frost: '❄️ 霜月冰川',
            skycity: '☁️ 天界浮空城',
          };
          const clearSceneByTheme: Partial<Record<GridThemeId, StorySceneId>> = {
            wilds: 'ch2_wilds_clear',
            crypt: 'ch3_crypt_clear',
            volcano: 'ch4_volcano_clear',
            trials: 'ch5_trials_clear',
            frost: 'ch9_frost_clear',
            skycity: 'ch10_skycity_clear',
          };
          const storyToPlay = clearSceneByTheme[theme];
          this.gridMap = null;
          this.persistProgress();
          this.openClearCardsModal(`${themeNames[theme]}【${dMeta.labelZh}】`, {
            onAfter: () => {
              if (storyToPlay && !this.storySeen.includes(storyToPlay)) {
                this.playStoryScene(storyToPlay, {
                  onAfter: () => {
                    this.mode = 'victory';
                    this.pushHud();
                  },
                });
              } else {
                this.mode = 'victory';
                this.pushHud();
              }
            },
          });
          return;
        } else {
          hudOverlay.showBanner(`✓ ${curCell.nameZh}已清空！走入发光传送门前往下一格`);
        }
        this.pushHud();
      }

      if (this.run.portalOpen && this.gridPortalLockSec <= 0) {
        const hitDir = detectGridPortalHit(this.gridMap, this.run.player.x, this.run.player.y);
        if (hitDir) {
          this.vacuumFloorLoots();
          const nextCell = moveGridCell(this.gridMap, hitDir);
          if (nextCell) {
            arcadeSound.playPickup(false);
            this.launchGridCell(nextCell, getSpawnForEntryDirection(hitDir));
            return;
          }
        }
      }
    } else if (
      (this.dungeonKind === 'trials' ||
        this.dungeonKind === 'crypt' ||
        this.dungeonKind === 'volcano' ||
        this.dungeonKind === 'frost' ||
        this.dungeonKind === 'skycity' ||
        this.dungeonKind === 'raid') &&
      this.run.phase === 'victory'
    ) {
      this.vacuumFloorLoots();
      if (this.activeTowerFloor > 0) {
        const clearedFloor = this.activeTowerFloor;
        this.highestTowerFloor = Math.max(this.highestTowerFloor, clearedFloor);
        this.recordHallOfFame('tower', clearedFloor);
        if (clearedFloor >= 3) this.unlockTitle('tower_conqueror');
        const cfg = getTowerFloorConfig(clearedFloor);
        const rewardGold = Math.round(680 * cfg.rewardMult);
        this.townGold += rewardGold;
        this.inventory.materials.chaosCore += Math.max(2, Math.floor(clearedFloor * 0.8) + 2);
        this.inventory.materials.runeStone += Math.max(2, Math.floor(clearedFloor * 0.6) + 2);
        const towerDrop = generateDungeonLoot(true, this.difficulty, Math.random, this.heroClass, clearedFloor);
        if (this.inventory.backpack.length < 24) this.inventory.backpack.push(towerDrop);
        else if (this.inventory.stash.length < 64) this.inventory.stash.push(towerDrop);
        this.persistProgress();
        const nextFloor = clearedFloor + 1;
        hudOverlay.showBanner(`❖ 无尽塔 第 ${clearedFloor} 层通关！获得【${towerDrop.name} +${towerDrop.enhance}】`);
        this.pushHud();
        hudOverlay.openDialogue({
          speaker: `❖ 无尽深渊塔 · 第 ${clearedFloor} 层凯旋！`,
          portraitSrc: CLASS_META[this.heroClass].portraitSrc,
          text: `恭喜征服第 ${clearedFloor} 层（历史新高：第 ${this.highestTowerFloor} 层）！获得 +${rewardGold} G 与【${towerDrop.name} +${towerDrop.enhance}】。是否乘胜追击下一层？`,
          choices: [
            {
              label: `🔥 继续挑战第 ${nextFloor} 层！`,
              primary: true,
              onSelect: () => this.enterTower(nextFloor),
            },
            {
              label: '凯旋返回安息镇整理装备',
              onSelect: () => this.enterTown(true),
            },
          ],
        });
        return;
      }

      this.bossCleared = true;
      this.chapter = 5;
      const dMeta = DIFFICULTY_META[this.difficulty];
      const baseReward =
        this.dungeonKind === 'raid'
          ? 1480
          : this.dungeonKind === 'volcano'
            ? 760
            : this.dungeonKind === 'crypt'
              ? 620
              : 550;
      const rewardGold = Math.round(baseReward * dMeta.rewardMult);
      this.townGold += rewardGold;
      this.inventory.materials.chaosCore += Math.round((this.dungeonKind === 'raid' ? 5 : 3) * dMeta.rewardMult);
      this.inventory.materials.runeStone += Math.round((this.dungeonKind === 'raid' ? 5 : 3) * dMeta.rewardMult);
      const bossDrop = generateDungeonLoot(
        true,
        this.difficulty,
        Math.random,
        this.heroClass,
        this.dungeonKind === 'raid' ? 5 : 0,
      );
      if (this.inventory.backpack.length < 24) this.inventory.backpack.push(bossDrop);
      else if (this.inventory.stash.length < 64) this.inventory.stash.push(bossDrop);
      if (this.dungeonKind === 'raid') {
        const marks = this.difficulty === 'inferno' ? 9 : this.difficulty === 'abyss' ? 6 : 4;
        this.inventory.apostleMarks = (this.inventory.apostleMarks ?? 0) + marks;
        this.apostleCleared = true;
        if (this.chapter < 8) this.chapter = 8;
        this.unlockTitle('apostle_slayer');
        hudOverlay.showBanner(`♛ 使徒团本凯旋！获得【使徒印记 ×${marks}】（可去团本商店保底换神话武器！）`);
      }
      this.persistProgress();
      this.openClearCardsModal(
        this.dungeonKind === 'raid' ? `使徒团本【${dMeta.labelZh}】` : `讨伐副本【${dMeta.labelZh}】`,
        {
          isRaid: this.dungeonKind === 'raid',
          onAfter: () => {
            if (this.dungeonKind === 'raid' && !this.storySeen.includes('ch6_raid_clear')) {
              this.playStoryScene('ch6_raid_clear', {
                onAfter: () => {
                  this.mode = 'victory';
                  this.pushHud();
                },
              });
            } else {
              this.mode = 'victory';
              this.pushHud();
            }
          },
        },
      );
      return;
    }

    this.renderDungeonWorld(unscaledDt);
  }

  public openClearCardsModal(dungeonLabelZh: string, opts?: { isRaid?: boolean; isRift?: boolean; onAfter?: () => void }): void {
    const grade = computeGrade(this.run);
    const dps = this.dpsTracker.getSummary(this.heroClass);
    const dpsLine =
      dps.totalDamage > 0
        ? `本局总伤 ${dps.totalDamage.toLocaleString()} · 秒伤 ${dps.dps.toLocaleString()}/s · 最高连击 ${this.run.player.maxCombo} HIT`
        : '';
    const session = createClearCardSession({
      dungeonLabelZh,
      difficulty: this.difficulty,
      grade,
      heroClass: this.heroClass,
      isRaid: opts?.isRaid,
      isRift: opts?.isRift,
    });
    this.pendingVictoryAfterCards = opts?.onAfter ?? (() => {
      this.mode = 'victory';
      this.pushHud();
    });
    arcadeSound.playEpicShine();
    clearCardsOverlay.open(session, dpsLine);
  }

  private spawnFloorEquipLoot(x: number, y: number, item: EquipItem): void {
    this.floorLootSystem?.spawnEquip(x, y, item);
  }

  private spawnFloorMaterialLoot(x: number, y: number, key: MaterialKey, count: number): void {
    this.floorLootSystem?.spawnMaterial(x, y, key, count);
  }

  private vacuumFloorLoots(): void {
    this.floorLootSystem?.vacuumAll();
  }

  private clearFloorLoots(): void {
    this.floorLootSystem?.clearAll();
  }

  private updateAndRenderFloorLoots(dt: number, px: number, py: number, g: Phaser.GameObjects.Graphics): void {
    this.floorLootSystem?.updateAndRender(dt, this.animClock, px, py, g);
  }

  private spawnAfterimage(
    x: number,
    y: number,
    tex: string,
    flipX: boolean,
    scaleX: number,
    scaleY: number,
    tint: number,
    depth: number,
    _startAlpha = 0.52,
    maxLife = 0.22,
  ): void {
    if (this.lowVfx) return;
    this.vfxPools?.spawnAfterimage(tex, Math.round(x), Math.round(y), scaleX, scaleY, flipX, tint, depth, maxLife);
  }

  private updateAfterimages(dt: number): void {
    this.vfxPools?.update(dt);
  }

  private clearAfterimages(): void {
    this.vfxPools?.clearActive();
  }

  private clearFloatTexts(): void {
    this.vfxPools?.clearActive();
  }

  private handleDungeonEvents(events: SimEvent[]): void {
    const host = {
      time: this.time,
      mode: this.mode,
      heroClass: this.heroClass,
      difficulty: this.difficulty,
      activeTowerFloor: this.activeTowerFloor,
      townGold: this.townGold,
      heroExp: this.heroExp,
      heroLevel: this.heroLevel,
      statPoints: this.statPoints,
      abyssPillarsBroken: this.abyssPillarsBroken,
      bounties: this.bounties,
      run: this.run,
      feel: this.feel,
      vfxEngine: this.vfxEngine,
      dpsTracker: this.dpsTracker,
      slashes: this.slashes,
      hitFlares: this.hitFlares,
      getEpicCodex: () => this.getEpicCodex(),
      unlockTitle: (tid: TitleId) => this.unlockTitle(tid),
      syncPlayerStatsToRun: (fullRestore = false) => this.syncPlayerStatsToRun(fullRestore),
      persistProgress: () => this.persistProgress(),
      spawnFloatText: (x: number, y: number, text: string, color: string, large: boolean) =>
        this.spawnFloatText(x, y, text, color, large),
      spawnSparks: (x: number, y: number, color: number, count: number) => this.spawnSparks(x, y, color, count),
      spawnFootstepDust: (x: number, y: number, facing: 1 | -1, stone: boolean) =>
        this.spawnFootstepDust(x, y, facing, stone),
      spawnFloorEquipLoot: (x: number, y: number, item: EquipItem) => this.spawnFloorEquipLoot(x, y, item),
      spawnFloorMaterialLoot: (x: number, y: number, key: MaterialKey, count: number) =>
        this.spawnFloorMaterialLoot(x, y, key, count),
      simXToScreen,
      simYToScreen,
      simZToScreen,
    };
    processDungeonEvents(host, events);
    this.townGold = host.townGold;
    this.heroExp = host.heroExp;
    this.heroLevel = host.heroLevel;
    this.statPoints = host.statPoints;
    this.abyssPillarsBroken = host.abyssPillarsBroken;
  }

  private renderDungeonWorld(dt: number): void {
    const p = this.run.player;
    const px = simXToScreen(p.x);
    const py = simYToScreen(p.y);
    const pz = simZToScreen(p.z);

    // Smooth camera follow + trauma shake + subtle impact zoom punch!
    const cam = this.cameras.main;
    const wantX = Phaser.Math.Clamp(px - VIEW_W / 2, 0, WORLD_W - VIEW_W);
    const wantY = Phaser.Math.Clamp(py - VIEW_H * 0.62, 0, WORLD_H - VIEW_H);
    cam.scrollX = cam.scrollX + (wantX - cam.scrollX) * Math.min(1, dt * 7) + this.feel.offsetX;
    cam.scrollY = cam.scrollY + (wantY - cam.scrollY) * Math.min(1, dt * 7) + this.feel.offsetY;
    cam.setZoom(1 + this.feel.zoomBoost);
    this.flashRect.setAlpha(this.feel.screenFlashAlpha);

    const g = this.groundFx;
    g.clear();

    // Enemy red telegraph warnings + Boss summoning dark-moon rune circles!
    for (const e of this.run.enemies) {
      const tel = e.telegraph;
      if (!tel || e.state === 'dead') continue;
      const tx = simXToScreen(tel.x);
      const ty = simYToScreen(tel.y);
      const prog = Math.min(1, tel.progress);
      const rx = Math.max(48, tel.radius * 1.65);
      const ry = Math.max(18, tel.radius * 0.62);
      const isBossNova = e.kind === 'boss' && e.attackPattern === 'boss_nova';
      g.fillStyle(isBossNova ? 0x9333ea : 0xf43f5e, 0.16 + prog * 0.28);
      g.fillEllipse(tx, ty, rx * 2, ry * 2);
      g.lineStyle(isBossNova ? 4 : 3, isBossNova ? 0xe879f9 : 0xfb7185, 0.92);
      g.strokeEllipse(tx, ty, rx * 2, ry * 2);
      g.fillStyle(isBossNova ? 0xd946ef : 0xf43f5e, 0.34);
      g.fillEllipse(tx, ty, rx * 2 * prog, ry * 2 * prog);
      if (isBossNova) {
        // Rotating dark-moon summoning sigil ring under Malakor's feet!
        g.lineStyle(2.5, 0xf43f5e, 0.9);
        g.strokeEllipse(tx, ty, rx * 1.45, ry * 1.45);
      }
    }

    // Boss Phase-2 Signature Ultimate Hazard Warning Zones (Eclipse / Phantom / Magma)!
    for (const h of this.run.hazards) {
      const hx = simXToScreen(h.x);
      const hy = simYToScreen(h.y);
      const prog = Math.min(1, h.elapsed / Math.max(0.05, h.delay));
      const rx = Math.max(54, h.radius * 1.55);
      const ry = Math.max(22, h.radius * 0.58);
      const outerCol =
        h.kind === 'frost_pillar'
          ? 0x38bdf8
          : h.kind === 'seraph_spear'
            ? 0xfde047
            : h.kind === 'magma_eruption'
              ? 0xf97316
              : h.kind === 'phantom_flame'
                ? 0x38bdf8
                : 0xd946ef;
      const innerCol =
        h.kind === 'frost_pillar'
          ? 0xbae6fd
          : h.kind === 'seraph_spear'
            ? 0xc084fc
            : h.kind === 'magma_eruption'
              ? 0xef4444
              : h.kind === 'phantom_flame'
                ? 0x67e8f9
                : 0xf43f5e;
      g.fillStyle(outerCol, 0.16 + prog * 0.28);
      g.fillEllipse(hx, hy, rx * 2, ry * 2);
      g.lineStyle(3.5, outerCol, 0.95);
      g.strokeEllipse(hx, hy, rx * 2, ry * 2);
      // Expanding detonation progress fill (when inner reaches outer rim, BOOM!)
      g.fillStyle(innerCol, 0.36);
      g.fillEllipse(hx, hy, rx * 2 * prog, ry * 2 * prog);
      g.lineStyle(2, 0xffffff, 0.8);
      g.strokeEllipse(hx, hy, rx * 2 * prog, ry * 2 * prog);
    }

    // DNF 3x3 Grid Dungeon Hand-Painted Runic Stone Archway Portals (sealed chains -> glowing nebula curtain + directional plaque)
    if (this.gridMap) {
      this.gridPortalRenderer?.render(
        this.gridMap,
        this.run.portalOpen,
        this.animClock,
        g,
        simXToScreen,
        simYToScreen,
      );
    } else {
      this.gridPortalRenderer?.clear();
    }

    // Player shadow & super-armor ring
    const shScale = Math.max(0.45, 1 - p.z / 280);
    g.fillStyle(0x000000, 0.48);
    g.fillEllipse(px, py + 4, 64 * shScale, 18 * shScale);
    if (p.superArmor) {
      g.lineStyle(3, 0x60a5fa, 0.95);
      g.strokeEllipse(px, py + 3, 82, 26);
    }

    // Drops (Coins, Potions, Boss Epic Golden Beam)
    for (const d of this.run.drops) {
      const dx = simXToScreen(d.x);
      const dy = simYToScreen(d.y);
      const dz = simZToScreen(d.z);
      g.fillStyle(0x000000, 0.4);
      g.fillEllipse(dx, dy + 2, 24, 8);
      if (d.kind === 'epic_blade') {
        g.fillStyle(0xfacc15, 0.24 + Math.sin(this.animClock * 9) * 0.1);
        g.fillRect(dx - 18, dy - dz - 280, 36, 286);
        g.fillStyle(0xfef9c3, 0.85);
        g.fillRect(dx - 5, dy - dz - 280, 10, 284);
        g.fillStyle(0xf59e0b, 1);
        g.fillCircle(dx, dy - dz - 8, 10);
      } else if (d.kind === 'potion') {
        g.fillStyle(0x22c55e, 1);
        g.fillCircle(dx, dy - dz - 8, 8);
      } else {
        g.fillStyle(0xfbbf24, 1);
        g.fillCircle(dx, dy - dz - 6, 6);
      }
    }

    // Render & auto-magnet pickup real glowing sky-beam Equipment & Material drops!
    this.updateAndRenderFloorLoots(dt, px, py, g);

    // Hero HD Hand-Painted Sprite with real 4-Class support (Knight / Mage / Assassin / Imperial Blade)!
    const dodging = p.state === 'dodge';
    const attacking = p.state === 'attack';
    const running = p.state === 'run' && p.z <= 1;
    const isMage = this.heroClass === 'mage';
    const isAssassin = this.heroClass === 'assassin';
    const isBlade = this.heroClass === 'blade';
    const isGunner = this.heroClass === 'gunner';
    const walkFrames = isMage
      ? MAGE_WALK_FRAMES
      : isAssassin
        ? ASSASSIN_WALK_FRAMES
        : isBlade
          ? BLADE_WALK_FRAMES
          : isGunner
            ? GUNNER_WALK_FRAMES
            : WALK_FRAMES;
    let heroTex = isMage
      ? 'mage_idle'
      : isAssassin
        ? 'assassin_idle'
        : isBlade
          ? 'blade_idle'
          : isGunner
            ? 'gunner_idle'
            : 'hero_idle';
    let heroTilt = 0;
    let heroScaleX = HERO_DUNGEON_SCALE;
    let heroScaleY = HERO_DUNGEON_SCALE;

    if (dodging) {
      heroTex = isMage
        ? 'mage_cast'
        : isAssassin
          ? 'assassin_walk_0'
          : isBlade
            ? 'blade_walk_2'
            : 'hero_guard';
      heroTilt = p.facing * 14;
      heroScaleX = HERO_DUNGEON_SCALE * 1.08;
      heroScaleY = HERO_DUNGEON_SCALE * 0.92;
      this.afterimageAcc += dt;
      if (this.afterimageAcc >= 0.025) {
        this.afterimageAcc = 0;
        this.spawnAfterimage(
          px,
          py - pz,
          heroTex,
          p.facing < 0,
          heroScaleX,
          heroScaleY,
          isAssassin ? 0xf43f5e : isMage ? 0x38bdf8 : 0xfde047,
          Math.round(py) - 2,
          0.62,
          0.26,
        );
      }
    } else if (attacking) {
      const sk = p.activeSkill;
      const actPulse = Math.sin(this.animClock * 26);
      if (isMage) {
        heroTex = 'mage_cast';
        heroScaleX = HERO_DUNGEON_SCALE * (sk === 'neo_awakening' || sk === 'dark_tempest' ? 1.12 : 1.05);
        heroScaleY = HERO_DUNGEON_SCALE * (1.03 + actPulse * 0.03);
        heroTilt = p.facing * (sk === 'draw_sword' ? -9 : sk === 'neo_awakening' ? -6 : 4);
      } else if (isGunner) {
        heroTex = 'gunner_attack';
        if (sk === 'draw_sword') {
          // Wild Shot rapid 360° recoil whirlwind tilt!
          heroTilt = actPulse * 14;
          heroScaleX = HERO_DUNGEON_SCALE * 1.1;
          heroScaleY = HERO_DUNGEON_SCALE * 0.94;
        } else if (sk === 'dash_slash') {
          // Low stylish slide kick recoil!
          heroTilt = p.facing * -16;
          heroScaleX = HERO_DUNGEON_SCALE * 1.14;
          heroScaleY = HERO_DUNGEON_SCALE * 0.86;
        } else {
          // Crisp revolver recoil kickback!
          heroTilt = p.facing * (sk === 'atk3' || sk === 'wave_sword' ? -9 : -5);
          heroScaleX = HERO_DUNGEON_SCALE * 1.07;
        }
      } else if (isBlade) {
        if (sk === 'dark_tempest' || sk === 'neo_awakening') {
          const flurry = ['blade_attack', 'blade_atk_2', 'blade_atk_3'] as const;
          heroTex = flurry[Math.floor(this.animClock * 18) % flurry.length];
          heroScaleX = HERO_DUNGEON_SCALE * 1.12;
          heroTilt = p.facing * (10 + actPulse * 6);
        } else if (sk === 'atk2' || sk === 'upper' || sk === 'air_slash') {
          heroTex = 'blade_atk_2';
          heroScaleX = HERO_DUNGEON_SCALE * 1.06;
          heroTilt = p.facing * -8;
        } else if (sk === 'atk3' || sk === 'draw_sword') {
          heroTex = 'blade_atk_3';
          heroScaleX = HERO_DUNGEON_SCALE * 1.12;
          heroScaleY = HERO_DUNGEON_SCALE * 0.94;
          heroTilt = p.facing * 12;
        } else {
          heroTex = 'blade_attack';
          heroScaleX = HERO_DUNGEON_SCALE * 1.06;
          heroTilt = p.facing * 7;
        }
      } else if (isAssassin) {
        heroTex = 'assassin_atk';
        heroScaleX = HERO_DUNGEON_SCALE * (sk === 'dash_slash' || sk === 'draw_sword' ? 1.16 : 1.08);
        heroScaleY = HERO_DUNGEON_SCALE * 0.92;
        heroTilt = p.facing * (sk === 'wave_sword' ? actPulse * 18 : 14);
      } else if (sk === 'wave_sword') {
        heroTex = 'hero_guard';
        heroScaleX = HERO_DUNGEON_SCALE * 1.05;
        heroTilt = p.facing * -4;
      } else if (sk === 'atk2' || sk === 'upper' || sk === 'air_slash') {
        heroTex = 'hero_atk_2';
        heroTilt = p.facing * -7;
      } else if (sk === 'atk3' || sk === 'draw_sword') {
        heroTex = 'hero_atk_3';
        heroScaleX = HERO_DUNGEON_SCALE * 1.1;
        heroScaleY = HERO_DUNGEON_SCALE * 0.95;
        heroTilt = p.facing * 11;
      } else if (sk === 'dark_tempest' || sk === 'neo_awakening') {
        const flurry = ['hero_atk_2', 'hero_atk_3', 'hero_atk_1'] as const;
        heroTex = flurry[Math.floor(this.animClock * 18) % flurry.length];
        heroScaleX = HERO_DUNGEON_SCALE * 1.1;
        heroTilt = p.facing * (8 + actPulse * 5);
      } else {
        heroTex = 'hero_atk_1';
        heroTilt = p.facing * 6;
      }

      if (
        sk === 'dash_slash' ||
        sk === 'draw_sword' ||
        sk === 'dark_tempest' ||
        sk === 'neo_awakening' ||
        sk === 'upper'
      ) {
        this.afterimageAcc += dt;
        if (this.afterimageAcc >= 0.032) {
          this.afterimageAcc = 0;
          const afTint =
            sk === 'neo_awakening'
              ? isBlade
                ? 0xf472b6
                : isMage
                  ? 0xc084fc
                  : isAssassin
                    ? 0xf43f5e
                    : isGunner
                      ? 0x22d3ee
                      : 0xfde047
              : sk === 'dark_tempest'
                ? 0xe879f9
                : sk === 'draw_sword'
                  ? 0xfde047
                  : 0x38bdf8;
          this.spawnAfterimage(
            px,
            py - pz,
            heroTex,
            p.facing < 0,
            heroScaleX,
            heroScaleY,
            afTint,
            Math.round(py) - 2,
            0.62,
            0.26,
          );
        }
      }
    } else if (running) {
      const spd = Math.max(190, Math.hypot(p.vx, p.vy) * 1.25);
      this.walkCyclePhase += (spd / 32) * dt;
      const fIdx = Math.floor(this.walkCyclePhase) % walkFrames.length;
      heroTex = walkFrames[fIdx];
      heroTilt = p.facing * 3.0;
      const stepStep = Math.floor(this.walkCyclePhase);
      if (stepStep !== this.lastFootstepIdx) {
        this.lastFootstepIdx = stepStep;
        if (fIdx === 0 || fIdx === 2) {
          this.spawnFootstepDust(px, py, p.facing, this.dungeonKind === 'trials');
        }
      }
    } else if (p.z > 1) {
      heroTex = walkFrames[0];
      heroTilt = p.facing * -4;
    } else {
      heroScaleY = HERO_DUNGEON_SCALE * (1 + Math.sin(this.animClock * 2.8) * 0.012);
    }

    this.heroSprite
      .setTexture(heroTex)
      .setPosition(Math.round(px), Math.round(py - pz))
      .setFlipX(p.facing < 0)
      .setAngle(heroTilt)
      .setScale(heroScaleX, heroScaleY)
      .setDepth(Math.round(py));
    if (p.flashTimer > 0) {
      this.heroSprite.setTint(0xff4d6d).setTintMode(Phaser.TintModes.FILL);
    } else if (p.perfectDodgeBuffTimer > 0) {
      this.heroSprite.setTint(0xfef08a);
    } else if (p.superArmor) {
      this.heroSprite.setTint(0xdbeafe);
    } else {
      this.heroSprite.clearTint();
    }

    this.updateAfterimages(dt);
    this.renderHeroAura(px, py - pz, dt);

    // Enemy HD Animated Sprites (walk cycle + telegraph windup + strike + Boss Nova/Charge VFX!)
    const bars = this.enemyBars;
    bars.clear();
    const aliveUids = new Set<number>();
    for (const e of this.run.enemies) {
      aliveUids.add(e.uid);
      const ex = simXToScreen(e.x);
      const ey = simYToScreen(e.y);
      const ez = simZToScreen(e.z);
      const eShadow = Math.max(0.45, 1 - e.z / 280) * e.scale;
      g.fillStyle(0x000000, 0.44);
      g.fillEllipse(ex, ey + 4, 58 * eShadow, 17 * eShadow);
      if (e.superArmor && e.armor > 0 && e.state !== 'dead') {
        // Pulsing DNF Super-Armor Golden Outline Aura!
        const saPulse = 0.72 + Math.sin(this.animClock * 9) * 0.25;
        g.lineStyle(4, 0xfacc15, saPulse);
        g.strokeEllipse(ex, ey + 3, 82 * e.scale, 26 * e.scale);
        g.lineStyle(2, 0xfef08a, saPulse * 0.85);
        g.strokeEllipse(ex, ey - 58 * e.scale, 96 * e.scale, 132 * e.scale);
      } else if (e.groggyTimer > 0 && e.state !== 'dead') {
        // Boss Groggy Vulnerability Ring (+50% Damage Burst Window!)
        g.lineStyle(4, 0x38bdf8, 0.9);
        g.strokeEllipse(ex, ey + 3, 98 * e.scale, 32 * e.scale);
      } else if (e.kind === 'pillar' && e.state !== 'dead') {
        // Pulsing Abyss Party Pillar Floor Magic Seal
        g.lineStyle(3.5, 0xe879f9, 0.85);
        g.strokeEllipse(ex, ey + 5, 118 + Math.sin(this.animClock * 6) * 8, 36);
        g.lineStyle(2, 0xfde047, 0.8);
        g.strokeEllipse(ex, ey + 5, 86, 26);
      } else if (e.kind === 'dummy' && e.state !== 'dead') {
        // Golden Training Room Sandbag Target Ring
        g.lineStyle(3.5, 0x38bdf8, 0.9);
        g.strokeEllipse(ex, ey + 5, 126 + Math.sin(this.animClock * 4) * 5, 38);
        g.lineStyle(2, 0xfde047, 0.85);
        g.strokeEllipse(ex, ey + 5, 92, 28);
      }

      const tex = this.resolveEnemySpriteKey(e);
      let spr = this.enemySprites.get(e.uid);
      if (!spr) {
        spr = this.add.image(ex, ey, tex).setOrigin(0.5, 0.94);
        this.enemySprites.set(e.uid, spr);
      } else {
        spr.setTexture(tex);
      }

      const baseScale = e.arenaHeroClass
        ? HERO_DUNGEON_SCALE
        : e.type === 'boss_apostle' || e.type === 'boss_frost_queen' || e.type === 'boss_seraphim'
          ? 0.9
          : e.kind === 'boss'
            ? 0.84
            : e.kind === 'pillar' || e.kind === 'dummy'
              ? 0.82
              : e.kind === 'elite'
                ? 0.72
                : 0.64;
      const isSwinging = e.state === 'attack' && e.windupTimer >= e.windupDuration;
      const wasSwinging = this.enemyWasSwinging.get(e.uid) ?? false;
      this.enemyWasSwinging.set(e.uid, isSwinging);

      // Trigger Boss / Elite impact VFX right at the moment windup transitions into strike!
      if (isSwinging && !wasSwinging) {
        if (e.kind === 'boss' && e.attackPattern === 'boss_nova') {
          this.feel.addTrauma(0.55);
          this.feel.triggerFlash(0.28);
          this.slashes.push({
            x: ex,
            y: ey - 54,
            facing: e.facing,
            vfx: 'boss_nova_burst',
            life: 0,
            maxLife: 0.62,
          });
        } else if (e.kind === 'boss') {
          this.feel.addTrauma(0.32);
          this.slashes.push({
            x: ex,
            y: ey - 62,
            facing: e.facing,
            vfx: 'boss_cleave_arc',
            life: 0,
            maxLife: 0.34,
          });
        } else if (e.kind === 'elite') {
          this.slashes.push({
            x: ex,
            y: ey - 52,
            facing: e.facing,
            vfx: 'slash_heavy',
            life: 0,
            maxLife: 0.24,
          });
        }
      }

      // Boss Dark/Spectral/Magma Charge leaves elemental afterimages!
      if (e.kind === 'boss' && e.state === 'attack' && e.attackPattern === 'boss_charge' && Math.random() < 0.38) {
        const chargeTex =
          e.type === 'boss_apostle'
            ? 'boss_apostle_cast'
            : e.type === 'boss_wraith'
              ? 'wraith_charge'
              : e.type === 'boss_golem'
                ? 'golem_charge'
                : 'boss_charge';
        const chargeTint =
          e.type === 'boss_apostle'
            ? 0xf43f5e
            : e.type === 'boss_wraith'
              ? 0x38bdf8
              : e.type === 'boss_golem'
                ? 0xf97316
                : 0xc084fc;
        const flipEnemy = e.arenaHeroClass ? e.facing < 0 : e.facing > 0;
        this.spawnAfterimage(
          ex,
          ey - ez,
          chargeTex,
          flipEnemy,
          baseScale,
          baseScale,
          chargeTint,
          Math.round(ey) - 3,
          0.45,
          0.22,
        );
      }

      const flipEnemy = e.arenaHeroClass ? e.facing < 0 : e.facing > 0;
      const hoverOffset =
        e.kind === 'boss' && !e.arenaHeroClass && e.state !== 'attack' && e.state !== 'dead'
          ? Math.sin(this.animClock * 3.5) * 6
          : 0;
      const eBreath = e.state === 'run' || e.state === 'attack' ? 1 : 1 + Math.sin(this.animClock * 2.6 + e.uid) * 0.012;
      const hurtLean = e.state === 'hurt' ? (e.facing > 0 ? -9 : 9) : 0;

      spr
        .setPosition(Math.round(ex), Math.round(ey - ez - hoverOffset))
        .setFlipX(flipEnemy)
        .setScale(baseScale, baseScale * eBreath)
        .setDepth(Math.round(ey))
        .setAlpha(e.state === 'dead' ? Math.max(0.15, 1 - e.hurtTimer * 1.6) : 1)
        .setAngle(e.state === 'down' || e.state === 'dead' ? (e.facing > 0 ? -70 : 70) : hurtLean);

      if (e.flashTimer > 0) {
        spr.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      } else if (e.groggyTimer > 0) {
        spr.setTint(0x67e8f9);
      } else if (e.slowTimer > 0) {
        spr.setTint(0x7dd3fc);
      } else if (e.enraged) {
        spr.setTint(0xff99aa);
      } else if (e.kind === 'dummy') {
        spr.setTint(0xfde68a);
      } else {
        spr.clearTint();
      }

      if (e.state !== 'dead' && e.kind !== 'boss') {
        const bw = e.kind === 'pillar' ? 110 : e.kind === 'elite' ? 78 : 58;
        const bx = Math.round(ex - bw / 2);
        const by = Math.round(ey - ez - (e.kind === 'pillar' ? 235 : e.kind === 'elite' ? 154 : 112));
        bars.fillStyle(0x120a0d, 0.88);
        bars.fillRect(bx - 2, by - 2, bw + 4, e.maxArmor > 0 ? 12 : 8);
        bars.fillStyle(e.kind === 'pillar' ? 0xe879f9 : e.kind === 'elite' ? 0xf97316 : 0xe11d48, 1);
        bars.fillRect(bx, by, Math.round(bw * (e.hp / e.maxHp)), 5);
        if (e.maxArmor > 0) {
          bars.fillStyle(0xfacc15, 1);
          bars.fillRect(bx, by + 6, Math.round(bw * (e.armor / e.maxArmor)), 3);
        }
      }
    }

    // Render Apostle Raid Golden Safe-Zone Mechanic Countdown Circle!
    if (this.run.safeZones.length > 0) {
      const sz = this.run.safeZones[0];
      const sx = simXToScreen(sz.x);
      const sy = simYToScreen(sz.y);
      const rx = (sz.radius / STAGE.corridor.roomWidth) * WORLD_W;
      const ry = rx * 0.34;
      const frac = Math.min(1, sz.elapsed / Math.max(0.1, sz.delay));
      const rem = Math.max(0, sz.delay - sz.elapsed);

      g.fillStyle(0xfde047, 0.24 + Math.sin(this.animClock * 12) * 0.08);
      g.fillEllipse(sx, sy + 4, rx * 2, ry * 2);
      g.lineStyle(5, 0xfef08a, 0.98);
      g.strokeEllipse(sx, sy + 4, rx * 2, ry * 2);
      // Shrinking crimson warning outer ring approaching the safe-zone rim
      const outerMult = 1 + (1 - frac) * 1.45;
      g.lineStyle(4, 0xf43f5e, 0.9);
      g.strokeEllipse(sx, sy + 4, rx * 2 * outerMult, ry * 2 * outerMult);

      this.safeZoneText
        .setVisible(true)
        .setText(`★ 圣光安全区 · ${rem.toFixed(1)}s ★`)
        .setPosition(Math.round(sx), Math.round(sy - 44));
    } else {
      this.safeZoneText?.setVisible(false);
    }
    for (const [uid, spr] of this.enemySprites.entries()) {
      if (!aliveUids.has(uid)) {
        spr.destroy();
        this.enemySprites.delete(uid);
        this.enemyWasSwinging.delete(uid);
      }
    }

    this.renderDungeonVfx(dt);
  }

  private resolveEnemySpriteKey(e: EnemyState): string {
    if (e.type === 'void_orb') return 'void_orb';
    if (e.kind === 'pillar' || e.kind === 'dummy') return 'abyss_pillar';
    const walkFrame = Math.floor(this.animClock * (e.kind === 'elite' ? 5.2 : 7.5) + e.uid) % 2;
    if (e.arenaHeroClass) {
      const cls = e.arenaHeroClass;
      const walk4 = Math.floor(this.animClock * 9 + e.uid) % 4;
      const prefix = cls === 'knight' ? 'hero' : cls;
      let key = `${prefix}_idle`;
      if (e.state === 'attack') {
        if (cls === 'blade') key = e.windupTimer < e.windupDuration * 0.6 ? 'blade_attack' : 'blade_atk_3';
        else if (cls === 'mage') key = 'mage_cast';
        else if (cls === 'assassin') key = 'assassin_atk';
        else if (cls === 'gunner') key = 'gunner_attack';
        else key = e.windupTimer < e.windupDuration * 0.6 ? 'hero_attack' : 'hero_atk_2';
      } else if (e.state === 'run') {
        key = `${prefix}_walk_${walk4}`;
      }
      return this.textures.exists(key) ? key : `${prefix}_idle`;
    }
    if (e.type === 'boss_apostle') {
      return e.state === 'attack' ? 'boss_apostle_cast' : 'boss_apostle_hover';
    }
    if (e.type === 'boss_frost_queen') {
      return e.state === 'attack' ? 'boss_frost_queen_cast' : 'boss_frost_queen_hover';
    }
    if (e.type === 'boss_seraphim') {
      return e.state === 'attack' ? 'boss_seraphim_cast' : 'boss_seraphim_hover';
    }
    if (e.kind === 'boss') {
      const prefix =
        e.type === 'boss_wraith' ? 'wraith' : e.type === 'boss_golem' ? 'golem' : 'boss';
      if (e.state === 'attack') {
        if (e.attackPattern === 'boss_charge') return `${prefix}_charge`;
        if (e.attackPattern === 'boss_nova' && e.windupTimer < e.windupDuration) return `${prefix}_cast`;
        return e.windupTimer < e.windupDuration * 0.75 ? `${prefix}_cast` : `${prefix}_cleave`;
      }
      return `${prefix}_hover`;
    }
    if (e.kind === 'elite') {
      if (e.state === 'attack') {
        return e.windupTimer < e.windupDuration ? 'knight_windup' : 'knight_attack';
      }
      if (e.state === 'run') return walkFrame === 0 ? 'knight_walk_0' : 'knight_walk_1';
      return 'enemy_knight';
    }
    // Goblin
    if (e.state === 'attack') {
      return e.windupTimer < e.windupDuration ? 'goblin_windup' : 'goblin_attack';
    }
    if (e.state === 'run') return walkFrame === 0 ? 'goblin_walk_0' : 'goblin_walk_1';
    return 'enemy_goblin';
  }

  private renderDungeonVfx(dt: number): void {
    const ctx = {
      add: this.add,
      vfxEngine: this.vfxEngine,
      vfxLayer: this.vfxLayer,
      animClock: this.animClock,
      run: this.run,
      bulletSprites: this.bulletSprites,
      slashes: this.slashes,
      hitFlares: this.hitFlares,
      sparks: this.sparks,
      floatTexts: this.floatTexts,
      renderDustPuffs: (d: number, g: Phaser.GameObjects.Graphics) => this.renderDustPuffs(d, g),
      simXToScreen,
      simYToScreen,
      simZToScreen,
    };
    renderDungeonVfxFrame(ctx, dt);
    this.slashes = ctx.slashes;
    this.hitFlares = ctx.hitFlares;
    this.sparks = ctx.sparks;
    this.floatTexts = ctx.floatTexts;
  }

  private renderAmbientPetals(dt: number): void {
    const g = this.petalLayer;
    g.clear();
    if (this.lowVfx) return;
    const isFiery = this.mode === 'dungeon' && (this.dungeonKind === 'trials' || this.dungeonKind === 'volcano');
    const isCrypt = this.mode === 'dungeon' && this.dungeonKind === 'crypt';
    const isFrost = this.mode === 'dungeon' && this.dungeonKind === 'frost';
    const isSky = this.mode === 'dungeon' && this.dungeonKind === 'skycity';
    for (const pt of this.petals) {
      pt.x += (pt.vx + Math.sin(this.animClock * 2 + pt.phase) * (isFrost ? 24 : 12)) * dt;
      pt.y += (isFiery || isCrypt ? -pt.vy * 0.7 : isFrost ? pt.vy * 1.15 : pt.vy) * dt;
      if (pt.x < -10) pt.x = WORLD_W + 10;
      if (pt.y > WORLD_H + 10) pt.y = -10;
      if (pt.y < -10) pt.y = WORLD_H + 10;
      const col = isFiery ? 0xf97316 : isFrost ? 0xbae6fd : isSky ? 0xfef08a : isCrypt ? 0x67e8f9 : pt.color;
      g.fillStyle(col, isFiery || isCrypt || isFrost || isSky ? 0.68 : 0.65);
      g.fillEllipse(pt.x, pt.y, pt.size * (isFrost ? 1.1 : 1.5), pt.size);
    }
  }

  private spawnFloatText(x: number, y: number, text: string, color: string, large: boolean): void {
    this.vfxPools?.spawnFloatText(Math.round(x), Math.round(y), text, color, large ? 22 : 17, 960, large ? 0.9 : 0.62);
  }

  private spawnSparks(x: number, y: number, color: number, count: number): void {
    const actualCount = this.lowVfx ? Math.max(2, Math.floor(count / 3)) : count;
    for (let i = 0; i < actualCount; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spd = 90 + Math.random() * 210;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 50,
        color,
        size: 2.5 + Math.random() * 3.5,
        life: 0,
        maxLife: 0.24 + Math.random() * 0.24,
      });
    }
  }

  private pushHud(): void {
    const ch = getChapterMeta(this.chapter, this.heroClass);
    const p = this.run.player;
    const stats = computeHeroStats(
      this.inventory,
      this.weaponPlus,
      this.alloc,
      this.heroClass,
      this.activeTitle,
      this.getHeroBuildExtras(),
    );
    const expNeed = expForNextLevel(this.heroLevel);
    const expPct = Math.min(99, Math.floor((this.heroExp / Math.max(1, expNeed)) * 100));
    const dMeta = DIFFICULTY_META[this.difficulty];
    const boss =
      this.mode === 'dungeon'
        ? this.run.enemies.find((e) => e.kind === 'boss' && e.state !== 'dead') ?? null
        : null;

    const minimapDots: MinimapDot[] = [];
    if (this.mode === 'town') {
      for (const a of this.getVisibleTownActorsForZone(this.townZone)) {
        minimapDots.push({ nx: a.x / WORLD_W, ny: a.y / WORLD_H, color: a.dotColor, radius: 4 });
      }
      minimapDots.push({ nx: this.townX / WORLD_W, ny: this.townY / WORLD_H, color: '#ffffff', radius: 5 });
    } else if (this.mode === 'dungeon') {
      for (const e of this.run.enemies) {
        if (e.state === 'dead') continue;
        minimapDots.push({
          nx: e.x / STAGE.corridor.roomWidth,
          ny: simYToScreen(e.y) / WORLD_H,
          color: e.kind === 'boss' ? '#f43f5e' : '#fb923c',
          radius: e.kind === 'boss' ? 5.5 : 3.5,
        });
      }
      minimapDots.push({
        nx: p.x / STAGE.corridor.roomWidth,
        ny: simYToScreen(p.y) / WORLD_H,
        color: '#ffffff',
        radius: 4.5,
      });
    }

    hudOverlay.render({
      screen: this.mode,
      heroClass: this.heroClass,
      locationZh:
        this.mode === 'town'
          ? TOWN_ZONES[this.townZone].nameZh
          : this.activeTowerFloor > 0
            ? `无尽塔·第${this.activeTowerFloor}层`
            : this.dungeonKind === 'arena'
              ? `⚔ PKC 决斗场 · 剩余 ${Math.ceil(this.arenaMatch?.remainingSec ?? 0)}s`
            : this.dungeonKind === 'training'
              ? '修炼场·20秒打桩'
              : this.dungeonKind === 'raid'
                ? '虚空使徒圣殿'
                : this.gridMap
                  ? `${getCurrentGridCell(this.gridMap).nameZh}·${dMeta.labelZh}`
                  : this.dungeonKind === 'frost'
                    ? `霜月冰川·${dMeta.labelZh}`
                    : this.dungeonKind === 'skycity'
                      ? `天界浮空城·${dMeta.labelZh}`
                      : this.dungeonKind === 'trials'
                        ? `暗月试炼殿·${dMeta.labelZh}`
                        : this.dungeonKind === 'crypt'
                          ? `紫藤古墓·${dMeta.labelZh}`
                          : this.dungeonKind === 'volcano'
                            ? `炽焰矿坑·${dMeta.labelZh}`
                            : `晨风原野·${dMeta.labelZh}`,
      chapterTitle: ch.title,
      chapterObj: ch.objective,
      chapterHint: ch.hint,
      level: this.heroLevel,
      hp: Math.ceil(p.hp),
      maxHp: p.maxHp,
      mp: Math.floor(p.mp),
      maxMp: p.maxMp,
      hpPotions: this.hpPotions,
      mpPotions: this.mpPotions,
      gold: this.townGold,
      weaponPlus: this.weaponPlus,
      combatPower: stats.combatPower,
      bagCount: this.inventory.backpack.length,
      statPoints: this.statPoints,
      claimableBounties: countClaimableBounties(this.bounties),
      expPct,
      hasSave: this.hasSave,
      saveSummary: `Lv.${this.heroLevel} · 战力 ${stats.combatPower}`,
      hitCount: p.hitCount,
      maxCombo: p.maxCombo,
      score: p.score,
      kills: this.run.kills,
      elapsedSec: Math.floor(this.run.elapsedSec),
      grade: computeGrade(this.run),
      cooldowns: {
        s1: p.cooldowns.dash_slash,
        s2: p.cooldowns.wave_sword,
        s3: p.cooldowns.draw_sword,
        s4: p.cooldowns.dark_tempest,
        s5: p.cooldowns.neo_awakening,
      },
      neoUnlocked: this.heroLevel >= 20 || this.dungeonKind === 'training',
      shakeOn: this.feel.options.shakeStrength > 0,
      muted: arcadeSound.muted,
      gamepadConnected: this.lastGamepadConnected,
      dpsSummary: this.dpsTracker.getSummary(this.heroClass),
      showLiveDps: this.dungeonKind === 'training',
      minimapDots,
      townZone: this.townZone,
      gridCells: this.mode === 'dungeon' && this.gridMap ? getGridMinimapSnapshot(this.gridMap) : null,
      boss: boss
        ? {
            nameZh: `${boss.nameZh}  [战力 ${computeEnemyCombatPower(
              boss.maxHp,
              Math.round(
                (boss.type === 'boss_golem' ? 198 : boss.type === 'boss_wraith' ? 168 : 150) *
                  this.run.difficultyAtkMult *
                  (boss.enraged ? 1.25 : 1),
              ),
              boss.maxArmor,
            )}]${boss.enraged ? ' 🔥狂暴' : ''}`,
            hp: Math.ceil(boss.hp),
            maxHp: boss.maxHp,
            hpBars: boss.hpBars,
            armor: Math.ceil(boss.armor),
            maxArmor: boss.maxArmor,
            enraged: boss.enraged,
          }
        : null,
    });
  }
}
