import Phaser from 'phaser';
import {
  claimBountyReward,
  countClaimableBounties,
  createInitialBountyState,
  recordBountyKill,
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
  grantExperience,
  MATERIAL_META,
  MAX_SKILL_LEVEL,
  NEO_AWAKENING_META,
  PET_META,
  RAID_SHOP_OFFERS,
  RARITY_META,
  rollMonsterLootDrop,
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
  getNeighborCell,
  getSpawnForEntryDirection,
  markCurrentGridCellCleared,
  moveGridCell,
  type DungeonGridMap,
  type GridCell,
  type GridDir,
  type GridThemeId,
} from '../../core/dungeonMap';
import {
  collectClearCardRewards,
  createClearCardSession,
  type ClearCardSession,
} from '../../core/clearCards';
import {
  getChapterMeta,
  grantStorySceneReward,
  resolveStoryScene,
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
import { charSelectOverlay } from '../charSelectOverlay';
import { hudOverlay, type MinimapDot } from '../hudOverlay';
import { roguelikeOverlay } from '../roguelikeOverlay';
import { rpgPanels } from '../rpgPanels';
import { DnfVfxEngine } from '../vfxEngine';
import { ensureDungeonAssetsLoaded, ensureTownZoneLoaded } from '../systems/AssetLoader';
import { DpsTracker } from '../systems/DpsTracker';
import { GamepadInputManager } from '../systems/GamepadInput';
import { PetWingRenderer } from '../systems/PetWingRenderer';
import { AccountSaveManager } from '../systems/SaveManager';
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

interface FloorLoot {
  uid: number;
  kind: 'equip' | 'material';
  x: number;
  y: number;
  equip?: EquipItem;
  material?: { key: MaterialKey; count: number };
  colorHex: number;
  beamHeight: number;
  labelObj: Phaser.GameObjects.Text;
  age: number;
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
  private loadingDungeon = false;

  public inventory!: RpgInventoryState;
  public bounties!: BountyProgressState;
  public run!: WorldRunState;
  public feel!: GameFeelController;
  private vfxEngine!: DnfVfxEngine;
  public dungeonKind: 'wilds' | 'crypt' | 'volcano' | 'trials' | 'frost' | 'skycity' | 'raid' | 'training' = 'wilds';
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
  private floorLoots: FloorLoot[] = [];
  private floorLootSeq = 1;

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
    this.floorLoots = [];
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
      roguelikeOverlay.pickerOpen ||
      clearCardsOverlay.isOpen ||
      storyTheatreOverlay.isOpen ||
      storyTheatreOverlay.chronicleOpen ||
      this.loadingDungeon
    );
  }

  private applyGameSettings(s: GameSettings): void {
    this.lowVfx = s.lowVfx;
    this.controlScheme = s.controlScheme ?? 'wasd';
    this.feel.options.shakeStrength = s.shakeEnabled ? 0.85 : 0;
    this.feel.options.muted = !s.sfxEnabled;
    arcadeSound.applySettings(s);
    hudOverlay.applyControlScheme(this.controlScheme);
    this.pushHud();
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
      // Allow holding X (or U in WASD mode) in dungeon for smooth auto-combo basic attacks!
      if (ev.repeat) {
        if (this.mode === 'dungeon' && !this.isModalBlocking() && (c === 'KeyX' || (isWasd && c === 'KeyU'))) {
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
        if (rpgPanels.activeModal !== 'none') {
          rpgPanels.close();
          return;
        }
        if (hudOverlay.dialogueOpen) {
          hudOverlay.closeDialogue();
          return;
        }
      }

      // RPG Panels shortcuts (DNF-style: I 背包/装备, M 角色, B 铁匠铺, V 悬赏; C reserved for Jump!)
      if (this.mode === 'town' || this.mode === 'dungeon') {
        if (!hudOverlay.dialogueOpen) {
          if (c === 'KeyI' || c === 'KeyM') {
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
        if (c === 'Space' || c === 'Enter' || c === 'KeyX' || (isWasd && c === 'KeyF')) {
          this.pending.interact = true;
        }
        return;
      }
      if (this.mode === 'dungeon') {
        if (c === 'Tab') {
          ev.preventDefault();
          this.pending.petSkill = true;
        } else if (c === 'Space' || (!isWasd && c === 'KeyC')) this.pending.jump = true;
        else if (c === 'ShiftLeft' || c === 'ShiftRight') this.pending.dodge = true;
        else if (c === 'KeyX' || (isWasd && c === 'KeyU')) this.pending.attack = true;
        else if (c === 'KeyZ') this.pending.upper = true;
        else if (isWasd) {
          if (c === 'KeyH' || c === 'Digit1') this.pending.s1 = true;
          else if (c === 'KeyJ' || c === 'Digit2') this.pending.s2 = true;
          else if (c === 'KeyK' || c === 'Digit3') this.pending.s3 = true;
          else if (c === 'KeyL' || c === 'Digit4') this.pending.s4 = true;
          else if (c === 'KeyO' || c === 'Digit5') this.pending.neo = true;
          else if (c === 'KeyQ') this.usePotion('hp');
          else if (c === 'KeyE') this.usePotion('mp');
        } else {
          if (c === 'KeyA') this.pending.s1 = true;
          else if (c === 'KeyS') this.pending.s2 = true;
          else if (c === 'KeyD') this.pending.s3 = true;
          else if (c === 'KeyF') this.pending.s4 = true;
          else if (c === 'KeyG' || c === 'KeyO' || c === 'Digit5') this.pending.neo = true;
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
        this.time.delayedCall(340, () => {
          if (this.mode === 'town' && this.chapter === 0 && !this.isModalBlocking()) {
            this.playStoryScene('ch0_intro');
          }
        });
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
              ch6_raid_clear: 7,
            };
            const targetCh = chapterAdvance[sceneId];
            if (targetCh !== undefined && this.chapter < targetCh) {
              this.chapter = targetCh;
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

    for (const actor of getTownActorsForZone(this.townZone)) {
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
    roguelikeOverlay.closePicker();
    roguelikeOverlay.renderHudStrip(false, 0, []);
    this.riftRun = null;
    this.gridMap = null;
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
    const actorDef = getTownActorsForZone(this.townZone).find((a) => a.id === id);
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
    } else if (id === 'portal_tower') {
      this.openTowerModal();
    } else if (id === 'harbor_rift') {
      this.openRiftModal();
    } else if (id === 'harbor_crypt') {
      hudOverlay.openDialogue({
        speaker: '远征港口 · 秘境传送门',
        portraitSrc: './assets/portraits/alchemist_portrait.png',
        text: '请选择要讨伐的 3×3 格子秘境（宝箱房/圣泉房/深渊房全独立场景）：',
        choices: [
          { label: '❄️ 新秘境 · 霜月冰川（极寒巨像 · 3×3 冰川遗迹）', primary: true, onSelect: () => this.openDifficultyModal('frost') },
          { label: '☁️ 新秘境 · 天界浮空城（天界炽天使 · 3×3 云端圣殿）', primary: true, onSelect: () => this.openDifficultyModal('skycity') },
          { label: '✦ 紫藤古墓（亡灵圣骑 · 瓦尔哈拉）', onSelect: () => this.openDifficultyModal('crypt') },
          { label: '✦ 炽焰矿坑（熔岩巨像 · 伊格尼斯）', onSelect: () => this.openDifficultyModal('volcano') },
          { label: '取消', onSelect: () => hudOverlay.closeDialogue() },
        ],
      });
    } else if (id === 'harbor_raid') {
      hudOverlay.openDialogue({
        speaker: '远征港口 · 使徒飞空艇',
        portraitSrc: CLASS_META[this.heroClass].portraitSrc,
        text: '飞空艇已就绪！直飞虚空使徒圣殿、天界浮空城或暗月试炼殿：',
        choices: [
          { label: '♛ 使徒团本 · 虚空使徒圣殿（8管血·安全区机制）', primary: true, onSelect: () => this.openDifficultyModal('raid') },
          { label: '☁️ 天界浮空城（3×3 云端圣殿 · 掉使徒印记！）', primary: true, onSelect: () => this.openDifficultyModal('skycity') },
          { label: '暗月试炼殿（暗月领主 · 马拉科尔）', onSelect: () => this.openDifficultyModal('trials') },
          { label: '取消', onSelect: () => hudOverlay.closeDialogue() },
        ],
      });
    } else if (id === 'teleport') {
      this.syncPlayerStatsToRun(true);
      arcadeSound.playSkill(false);
      hudOverlay.openDialogue({
        speaker: '安息镇 · 世界传送石',
        portraitSrc: CLASS_META[this.heroClass].portraitSrc,
        text: '湛蓝晶石洒下柔和的星辉，你的生命与魔力已完全恢复！请选择要前往的冒险秘境（全部支持 普通/深渊/炼狱）：',
        choices: [
          { label: '❄️ 全新 3×3 秘境 · 霜月冰川（极寒遗迹 · 黄金密宝库/血月深渊）', primary: true, onSelect: () => this.openDifficultyModal('frost') },
          { label: '☁️ 全新 3×3 秘境 · 天界浮空城（云端圣殿 · 天界炽天使）', primary: true, onSelect: () => this.openDifficultyModal('skycity') },
          { label: '🎲 异界肉鸽秘境 · 星渊轮回（5张独立主题地图 + 流派祝福！）', primary: true, onSelect: () => this.openRiftModal() },
          { label: '♛ 使徒团本 · 三阶段虚空攻坚战（破防能量球+安全区·掉使徒印记！）', onSelect: () => this.openDifficultyModal('raid') },
          { label: `🛒 团本商店（当前持有使徒印记：${this.inventory.apostleMarks ?? 0} · 换自选神话武器！）`, onSelect: () => this.openRaidShopModal() },
          { label: '❖ 无尽深渊爬塔（5大地图轮换 · 刷终极神话装！）', onSelect: () => this.openTowerModal() },
          { label: '🎯 修炼场 · 20 秒打桩测秒伤（免费试放二觉 + 实时 DPS）', onSelect: () => this.enterDungeon('training', 'normal') },
          { label: '晨风原野（3×3 格子 · 野外清剿）', onSelect: () => this.openDifficultyModal('wilds') },
          { label: '紫藤古墓（3×3 格子 · 亡灵圣骑）', onSelect: () => this.openDifficultyModal('crypt') },
          { label: '炽焰矿坑（3×3 格子 · 熔岩巨像）', onSelect: () => this.openDifficultyModal('volcano') },
          { label: '暗月试炼殿（3×3 格子 · 暗月领主）', onSelect: () => this.openDifficultyModal('trials') },
          { label: '留在安息镇', onSelect: () => hudOverlay.closeDialogue() },
        ],
      });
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
      this.renderAmbientPetals(dt);
      return;
    }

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
    const useWasd = this.controlScheme !== 'dnf';
    const mx =
      (this.keys.right.isDown || (useWasd && this.keys.d.isDown) ? 1 : 0) -
      (this.keys.left.isDown || (useWasd && this.keys.a.isDown) ? 1 : 0);
    const my =
      (this.keys.down.isDown || (useWasd && this.keys.s.isDown) ? 1 : 0) -
      (this.keys.up.isDown || (useWasd && this.keys.w.isDown) ? 1 : 0);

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

    const activeActors = getTownActorsForZone(this.townZone);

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
    this.lastGamepadConnected = gp.connected;
    const useWasd = this.controlScheme !== 'dnf';
    const input: InputSnapshot = {
      left: this.keys.left.isDown || (useWasd && this.keys.a.isDown) || Boolean(gp.snapshot.left),
      right: this.keys.right.isDown || (useWasd && this.keys.d.isDown) || Boolean(gp.snapshot.right),
      up: this.keys.up.isDown || (useWasd && this.keys.w.isDown) || Boolean(gp.snapshot.up),
      down: this.keys.down.isDown || (useWasd && this.keys.s.isDown) || Boolean(gp.snapshot.down),
      jumpPressed: this.pending.jump || Boolean(gp.snapshot.jumpPressed),
      dodgePressed: this.pending.dodge || Boolean(gp.snapshot.dodgePressed),
      petSkillPressed: this.pending.petSkill || Boolean(gp.snapshot.petSkillPressed),
      attackPressed: this.pending.attack || Boolean(gp.snapshot.attackPressed),
      upperPressed: this.pending.upper || Boolean(gp.snapshot.upperPressed),
      qPressed: this.pending.s1 || Boolean(gp.snapshot.qPressed),
      wPressed: this.pending.s2 || Boolean(gp.snapshot.wPressed),
      ePressed: this.pending.s3 || Boolean(gp.snapshot.ePressed),
      rPressed: this.pending.s4 || Boolean(gp.snapshot.rPressed),
      neoPressed: this.pending.neo,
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
          } else if (theme === 'frost') {
            this.bossCleared = true;
            if (this.chapter < 9) this.chapter = 9;
          } else if (theme === 'skycity') {
            this.bossCleared = true;
            this.chapter = 9;
            this.unlockTitle('sky_sovereign');
          } else {
            this.bossCleared = true;
            if (this.chapter < 5) this.chapter = 5;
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
    const colorHex =
      item.rarity === 'mythic'
        ? 0xfb7185
        : item.rarity === 'starlight'
          ? 0x38bdf8
          : item.rarity === 'legendary'
            ? 0xf59e0b
            : 0xc084fc;
    const beamHeight =
      item.rarity === 'mythic' ? 370 : item.rarity === 'starlight' ? 320 : item.rarity === 'legendary' ? 275 : 220;
    const rar = RARITY_META[item.rarity];
    const labelObj = this.add
      .text(Math.round(x), Math.round(y - 34), `${item.name} +${item.enhance}`, {
        fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: rar.color,
        backgroundColor: '#110d1ce6',
        padding: { x: 8, y: 3 },
      })
      .setOrigin(0.5)
      .setDepth(955);

    this.floorLoots.push({
      uid: this.floorLootSeq++,
      kind: 'equip',
      x,
      y,
      equip: item,
      colorHex,
      beamHeight,
      labelObj,
      age: 0,
    });
  }

  private spawnFloorMaterialLoot(x: number, y: number, key: MaterialKey, count: number): void {
    const meta = MATERIAL_META[key];
    const colorHex =
      key === 'sunstone' ? 0xfb923c : key === 'soulCrystal' ? 0xc084fc : key === 'chaosCore' ? 0xf472b6 : 0x34d399;
    const labelObj = this.add
      .text(Math.round(x), Math.round(y - 26), `${meta.label} ×${count}`, {
        fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: meta.color,
        backgroundColor: '#110d1cd8',
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(950);

    this.floorLoots.push({
      uid: this.floorLootSeq++,
      kind: 'material',
      x,
      y,
      material: { key, count },
      colorHex,
      beamHeight: 135,
      labelObj,
      age: 0,
    });
  }

  private collectFloorLoot(fl: FloorLoot): void {
    fl.labelObj.destroy();
    if (fl.kind === 'equip' && fl.equip) {
      const it = fl.equip;
      if (this.inventory.backpack.length < 24) {
        this.inventory.backpack.push(it);
      } else if (this.inventory.stash.length < 64) {
        this.inventory.stash.push(it);
      }
      arcadeSound.playPickup(true);
      this.spawnFloatText(
        fl.x,
        fl.y - 52,
        `拾取【${it.name} +${it.enhance}】`,
        RARITY_META[it.rarity].color,
        true,
      );
    } else if (fl.kind === 'material' && fl.material) {
      const m = fl.material;
      this.inventory.materials[m.key] += m.count;
      arcadeSound.playPickup(false);
      this.spawnFloatText(
        fl.x,
        fl.y - 44,
        `+${MATERIAL_META[m.key].label} ×${m.count}`,
        MATERIAL_META[m.key].color,
        false,
      );
    }
    this.persistProgress();
  }

  private vacuumFloorLoots(): void {
    for (const fl of this.floorLoots) {
      this.collectFloorLoot(fl);
    }
    this.floorLoots = [];
  }

  private clearFloorLoots(): void {
    for (const fl of this.floorLoots) fl.labelObj.destroy();
    this.floorLoots = [];
  }

  private updateAndRenderFloorLoots(dt: number, px: number, py: number, g: Phaser.GameObjects.Graphics): void {
    const remaining: FloorLoot[] = [];
    for (const fl of this.floorLoots) {
      fl.age += dt;
      const dist = Math.hypot(px - fl.x, py - fl.y);
      // Wait 0.45s so the player sees the dramatic sky pillar burst before auto-magnet scoop!
      if (fl.age > 0.45 && dist < 115) {
        this.collectFloorLoot(fl);
        continue;
      }
      const pulse = 0.72 + Math.sin(this.animClock * 7 + fl.uid) * 0.25;
      // Glowing ground rune pool
      g.fillStyle(fl.colorHex, 0.26 * pulse);
      g.fillEllipse(fl.x, fl.y, fl.kind === 'equip' ? 68 : 42, fl.kind === 'equip' ? 22 : 14);
      g.lineStyle(2.5, fl.colorHex, 0.9 * pulse);
      g.strokeEllipse(fl.x, fl.y, fl.kind === 'equip' ? 68 : 42, fl.kind === 'equip' ? 22 : 14);
      // Tall DNF/Diablo sky light pillar!
      const bw = fl.kind === 'equip' ? 26 : 14;
      g.fillStyle(fl.colorHex, 0.24 * pulse);
      g.fillRect(fl.x - bw / 2, fl.y - fl.beamHeight, bw, fl.beamHeight);
      g.fillStyle(0xffffff, 0.72 * pulse);
      g.fillRect(fl.x - (fl.kind === 'equip' ? 4 : 2), fl.y - fl.beamHeight, fl.kind === 'equip' ? 8 : 4, fl.beamHeight);
      // Floating crystal/chest orb at base
      g.fillStyle(fl.colorHex, 1);
      g.fillCircle(fl.x, fl.y - 10 + Math.sin(this.animClock * 5 + fl.uid) * 3, fl.kind === 'equip' ? 9 : 6);
      remaining.push(fl);
    }
    this.floorLoots = remaining;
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
    for (const ev of events) {
      if (ev.type === 'dodge') {
        const dx = simXToScreen(ev.x);
        const dy = simYToScreen(ev.y);
        arcadeSound.playSlash(false);
        const dCol =
          ev.heroClass === 'assassin'
            ? 0xf43f5e
            : ev.heroClass === 'blade'
              ? 0xf472b6
              : ev.heroClass === 'mage'
                ? 0x38bdf8
                : 0xfde047;
        this.vfxEngine.spawnImpactBurst(dx, dy - 34, dCol, 0.85, 0.24);
        this.vfxEngine.emitParticles({ x: dx, y: dy - 34, count: 14, colors: [dCol, 0xffffff], speedMax: 220 });
        this.slashes.push({
          x: dx,
          y: dy - 38,
          facing: ev.facing,
          vfx: ev.heroClass === 'mage' ? 'mage_blink_ring' : 'knight_dodge_ring',
          life: 0,
          maxLife: 0.28,
        });
      } else if (ev.type === 'perfect_dodge') {
        const dx = simXToScreen(ev.x);
        const dy = simYToScreen(ev.y);
        arcadeSound.playSkill(true);
        this.feel.triggerPerfectDodge();
        this.vfxEngine.spawnGroundMagicCircle({ x: dx, y: dy, color: 0xfde047, scale: 1.5, maxLife: 0.65 });
        this.vfxEngine.spawnImpactBurst(dx, dy - 46, 0xe879f9, 1.9, 0.42);
        this.vfxEngine.emitParticles({
          x: dx,
          y: dy - 46,
          count: 34,
          colors: [0xfef08a, 0xe879f9, 0x38bdf8, 0xffffff],
          speedMax: 340,
          texture: 'vfx_star_burst',
        });
        this.spawnFloatText(dx, dy - 102, '✦ 完美闪避!! 必爆反击 +25MP', '#fde047', true);
        this.slashes.push({
          x: dx,
          y: dy - 46,
          facing: this.run.player.facing,
          vfx: 'perfect_dodge_ring',
          life: 0,
          maxLife: 0.48,
        });
      } else if (ev.type === 'hazard_detonate') {
        const hx = simXToScreen(ev.x);
        const hy = simYToScreen(ev.y);
        this.feel.addTrauma(0.32);
        this.feel.triggerFlash(0.18);
        const spColor =
          ev.kind === 'frost_pillar'
            ? 0x38bdf8
            : ev.kind === 'seraph_spear'
              ? 0xfde047
              : ev.kind === 'magma_eruption'
                ? 0xf97316
                : ev.kind === 'phantom_flame'
                  ? 0x38bdf8
                  : 0xd946ef;
        this.vfxEngine.spawnGroundCrack(hx, hy, spColor, 1.25, 1.8);
        this.vfxEngine.spawnAdditiveBeam({ x: hx, y: hy, angleDeg: -90, length: 460, thickness: 96, color: spColor, maxLife: 0.48 });
        this.vfxEngine.spawnImpactBurst(hx, hy - 22, spColor, 1.65, 0.36);
        if (ev.kind === 'frost_pillar') {
          this.vfxEngine.emitArcaneCrystals({ x: hx, y: hy - 28, count: 16, colors: [0x38bdf8, 0xbae6fd, 0xffffff] });
        } else if (ev.kind === 'seraph_spear') {
          this.vfxEngine.emitRavenFeathers({ x: hx, y: hy - 34, count: 14, colors: [0xfde047, 0xc084fc, 0xffffff] });
        } else {
          this.vfxEngine.emitParticles({ x: hx, y: hy - 24, count: 24, colors: [spColor, 0xfef08a, 0xffffff], biasVy: -180, speedMax: 320 });
        }
        this.slashes.push({
          x: hx,
          y: hy - 36,
          facing: 1,
          vfx: `hazard_${ev.kind}`,
          life: 0,
          maxLife: 0.56,
        });
      } else if (ev.type === 'skill_cast') {
        const isMage = this.heroClass === 'mage';
        const isAssassin = this.heroClass === 'assassin';
        const isBlade = this.heroClass === 'blade';
        const isGunner = this.heroClass === 'gunner';
        const px = simXToScreen(this.run.player.x);
        const py = simYToScreen(this.run.player.y);
        const facing = this.run.player.facing;
        const heavy =
          ev.skillId === 'atk3' ||
          ev.skillId === 'draw_sword' ||
          ev.skillId === 'dark_tempest' ||
          ev.skillId === 'neo_awakening';
        const runes = this.run.player.runes;
        if (ev.muscleShift) {
          this.vfxEngine.spawnImpactBurst(px, py - 52, 0x38bdf8, 1.15, 0.24);
          this.spawnFloatText(px, py - 118, '✦ 柔化连携 +12%!', '#67e8f9', true);
        }

        if (ev.skillId === 'neo_awakening') {
          // Lv.20 SECOND AWAKENING (二觉终焉真觉醒)
          arcadeSound.playEpicShine();
          arcadeSound.playSkill(true);
          this.feel.triggerFlash(0.6);
          this.feel.addTrauma(0.95);
          this.feel.zoomBoost = Math.max(this.feel.zoomBoost, 0.11);
          const neoMeta = NEO_AWAKENING_META[this.heroClass];
          hudOverlay.triggerAwakeningCutIn(this.heroClass, neoMeta.titleZh, neoMeta.subtitleZh, true);
          arcadeSound.speakAwakeningCallout(neoMeta.titleZh.replace(/^二觉\s*·\s*/, ''));
          const cx = px + facing * 130;
          if (isGunner) {
            // Center Seventh Flow right onto the enemy cluster in front of Gunner (true ranged lock-on!)
            const frontEnemies = this.run.enemies.filter((e) => e.state !== 'dead');
            const gcx =
              frontEnemies.length > 0
                ? Phaser.Math.Clamp(
                    frontEnemies.reduce((acc, e) => acc + simXToScreen(e.x), 0) / frontEnemies.length,
                    px - 420,
                    px + 420,
                  )
                : px + facing * 240;
            // Authentic DNF Male Ranger 2nd Awakening — SEVENTH FLOW (第七翼动 · 掠天之翼):
            // 7 ultra-fast screen-tearing cyan-teal & crimson-gold Z-dash slash trails + Raven feathers + sniper headshot lock-ons + brass shell rain!
            this.vfxEngine.spawnRevolverCylinder(gcx, py - 58, 1.55, 0x38bdf8, 1.45);
            this.vfxEngine.spawnGroundMagicCircle({ x: gcx, y: py + 4, color: 0x38bdf8, scale: 3.3, maxLife: 1.85, rotSpeed: 105 });
            this.vfxEngine.emitRavenFeathers({ x: gcx, y: py - 68, count: 32, colors: [0x22d3ee, 0xe0f2fe, 0xf43f5e, 0xfde047], spreadX: 440, spreadY: 160 });
            const zPoints: [number, number, number][] = [
              [-240, -90, 14],
              [230, -45, 166],
              [-210, -25, 12],
              [240, -105, -162],
              [-190, -70, -16],
              [210, -20, 172],
              [0, -64, 0],
            ];
            for (let k = 0; k < zPoints.length; k++) {
              const [ox, oy, ang] = zPoints[k];
              const isFinal = k === zPoints.length - 1;
              this.time.delayedCall(65 + k * 105, () => {
                if (this.mode !== 'dungeon') return;
                const tx = gcx + ox;
                const ty = py + oy;
                const col = isFinal ? 0xfde047 : k % 2 === 0 ? 0x22d3ee : 0xf43f5e;
                this.feel.addTrauma(isFinal ? 0.42 : 0.2);
                this.vfxEngine.spawnAdditiveBeam({
                  x: tx,
                  y: ty,
                  angleDeg: ang,
                  length: isFinal ? 1050 : 780,
                  thickness: isFinal ? 76 : 36,
                  color: col,
                  maxLife: isFinal ? 0.52 : 0.3,
                  originX: 0.5,
                });
                this.vfxEngine.spawnHeadshotReticle(tx, ty, isFinal ? 1.15 : 0.62, isFinal ? 0xfde047 : 0xf43f5e, isFinal ? 0.58 : 0.38);
                this.vfxEngine.spawnMuzzleFlash({ x: tx - 28, y: ty, facing: k % 2 === 0 ? 1 : -1, scale: isFinal ? 1.25 : 0.72, angleDeg: ang * 0.2, color: col });
                this.vfxEngine.spawnExitBlast(tx, ty, k % 2 === 0 ? 1 : -1, isFinal ? 1.35 : 0.85, isFinal ? 0xfde047 : 0xf43f5e);
                this.vfxEngine.emitRavenFeathers({ x: tx, y: ty, count: isFinal ? 22 : 9, colors: [0x22d3ee, 0xf43f5e, 0xfde047, 0xffffff], spreadX: 140, spreadY: 80 });
                this.vfxEngine.spawnShellCasings(px, py - 62, py + 6, facing, isFinal ? 8 : 3);
                if (isFinal) {
                  this.feel.triggerFlash(0.42);
                  this.vfxEngine.spawnImpactBurst(gcx, py - 58, 0xfde047, 2.8, 0.5);
                  this.vfxEngine.spawnGroundCrack(gcx, py + 6, 0x38bdf8, 2.3, 2.4);
                }
              });
            }
            this.slashes.push({ x: gcx, y: py - 58, facing, vfx: 'gunner_seventh_flow', life: 0, maxLife: 1.55 });
          } else if (isBlade) {
            // Sword Empress 2nd Awakening — 帝国誓约·千樱极光斩 (Enemy-centered imperial greatsword rain + 64 sakura petals + colossal aurora X-slash!)
            const living = this.run.enemies.filter((e) => e.state !== 'dead');
            const bcx =
              living.length > 0
                ? Phaser.Math.Clamp(
                    living.reduce((acc, e) => acc + simXToScreen(e.x), 0) / living.length,
                    px - 360,
                    px + 360,
                  )
                : cx;
            this.vfxEngine.spawnGroundMagicCircle({ x: bcx, y: py + 4, color: 0xf472b6, scale: 3.4, maxLife: 2.0, rotSpeed: 76 });
            this.vfxEngine.spawnGroundMagicCircle({ x: bcx, y: py + 4, color: 0xe2e8f0, scale: 2.45, maxLife: 1.85, rotSpeed: -98 });
            this.vfxEngine.emitSakuraPetals({ x: bcx, y: py - 88, count: 44, spreadX: 460, spreadY: 180 });
            for (let k = 0; k < 8; k++) {
              const sx2 = bcx + (k - 3.5) * 68;
              const sy2 = py + (k % 2 === 0 ? -18 : 16);
              this.time.delayedCall(60 + k * 95, () => {
                if (this.mode !== 'dungeon') return;
                this.feel.addTrauma(0.24);
                this.vfxEngine.spawnImperialSwordDrop(sx2, sy2, k % 2 === 0 ? 0xf472b6 : 0xf43f5e, 0.92 + (k % 3) * 0.14, 0.85);
                this.vfxEngine.spawnSlashCrescent({
                  x: sx2,
                  y: sy2 - 64,
                  facing: (k % 2 === 0 ? facing : -facing) as 1 | -1,
                  color: k % 2 === 0 ? 0xf472b6 : 0xe2e8f0,
                  scale: 1.65,
                  angleDeg: k % 2 === 0 ? -34 : 34,
                  maxLife: 0.34,
                });
                this.vfxEngine.emitSakuraPetals({ x: sx2, y: sy2 - 58, count: 10, spreadX: 110, spreadY: 70 });
              });
            }
            // Final Colossal Aurora X-Cross Screen Cleave!
            this.time.delayedCall(860, () => {
              if (this.mode !== 'dungeon') return;
              this.feel.triggerFlash(0.45);
              this.feel.addTrauma(0.48);
              this.vfxEngine.spawnAdditiveBeam({ x: bcx, y: py - 68, angleDeg: -26, length: 1080, thickness: 86, color: 0xf472b6, maxLife: 0.56, originX: 0.5 });
              this.vfxEngine.spawnAdditiveBeam({ x: bcx, y: py - 68, angleDeg: 26, length: 1080, thickness: 86, color: 0xe2e8f0, maxLife: 0.56, originX: 0.5 });
              this.vfxEngine.spawnImpactBurst(bcx, py - 68, 0xfbcfe8, 3.0, 0.54);
              this.vfxEngine.spawnGroundCrack(bcx, py + 6, 0xf43f5e, 2.4, 2.4);
              this.vfxEngine.emitSakuraPetals({ x: bcx, y: py - 72, count: 36, spreadX: 420, spreadY: 160 });
            });
            this.slashes.push({ x: bcx, y: py - 62, facing, vfx: 'blade_neo_sakura', life: 0, maxLife: 1.6 });
          } else if (isMage) {
            // Astral Mage 2nd Awakening — 元素圣灵·终焉星河 (Cosmic black-hole singularity + 4-element nested rune circles + 9 meteor beams + supernova detonation!)
            const living = this.run.enemies.filter((e) => e.state !== 'dead');
            const mcx =
              living.length > 0
                ? Phaser.Math.Clamp(
                    living.reduce((acc, e) => acc + simXToScreen(e.x), 0) / living.length,
                    px - 420,
                    px + 420,
                  )
                : px + facing * 220;
            this.vfxEngine.spawnArcaneSingularity(mcx, py - 110, 1.75, 0xc084fc, 1.55);
            this.vfxEngine.spawnGroundMagicCircle({ x: mcx, y: py + 4, color: 0x38bdf8, scale: 3.55, maxLife: 2.05, rotSpeed: 52 });
            this.vfxEngine.spawnGroundMagicCircle({ x: mcx, y: py + 4, color: 0xf97316, scale: 2.75, maxLife: 1.95, rotSpeed: -74 });
            this.vfxEngine.spawnGroundMagicCircle({ x: mcx, y: py + 4, color: 0xc084fc, scale: 2.0, maxLife: 1.85, rotSpeed: 98 });
            this.vfxEngine.spawnGroundMagicCircle({ x: mcx, y: py + 4, color: 0xfde047, scale: 1.35, maxLife: 1.75, rotSpeed: -120 });
            this.vfxEngine.emitArcaneCrystals({ x: mcx, y: py - 95, count: 32, spreadX: 400, spreadY: 150 });
            const elemColors = [0x38bdf8, 0xf97316, 0xc084fc, 0xfde047];
            for (let m = 0; m < 9; m++) {
              const mx = mcx + (m - 4) * 72;
              const my = py + (m % 2 === 0 ? -24 : 24);
              const col = elemColors[m % elemColors.length];
              this.time.delayedCall(70 + m * 88, () => {
                if (this.mode !== 'dungeon') return;
                this.feel.addTrauma(0.24);
                this.vfxEngine.spawnAdditiveBeam({ x: mx, y: my, angleDeg: -90, length: 640, thickness: 82, color: col, maxLife: 0.48 });
                this.vfxEngine.spawnGroundCrack(mx, my + 4, col, 1.35, 1.9);
                this.vfxEngine.spawnImpactBurst(mx, my - 22, col, 1.85, 0.36);
                this.vfxEngine.emitArcaneCrystals({ x: mx, y: my - 24, count: 9, colors: [col, 0xffffff], spreadX: 90, spreadY: 60 });
              });
            }
            // Cosmic Supernova Detonation!
            this.time.delayedCall(920, () => {
              if (this.mode !== 'dungeon') return;
              this.feel.triggerFlash(0.48);
              this.feel.addTrauma(0.5);
              this.vfxEngine.spawnImpactBurst(mcx, py - 92, 0xfef08a, 3.4, 0.56);
              this.vfxEngine.spawnAdditiveBeam({ x: mcx, y: py - 92, angleDeg: 0, length: 1120, thickness: 92, color: 0xc084fc, maxLife: 0.48, originX: 0.5 });
              this.vfxEngine.emitArcaneCrystals({ x: mcx, y: py - 92, count: 40, spreadX: 420, spreadY: 180 });
            });
            this.slashes.push({ x: mcx, y: py - 68, facing, vfx: 'mage_neo_galaxy', life: 0, maxLife: 1.65 });
          } else if (isAssassin) {
            // Shadow Assassin 2nd Awakening — 暗月瞬狱·影杀终焉 (Crimson bloodmoon + death-mark seals on every enemy + 12 crisscrossing shadow-clone execution threads + eclipse shatter!)
            const living = this.run.enemies.filter((e) => e.state !== 'dead');
            const acx =
              living.length > 0
                ? Phaser.Math.Clamp(
                    living.reduce((acc, e) => acc + simXToScreen(e.x), 0) / living.length,
                    px - 380,
                    px + 380,
                  )
                : cx;
            this.vfxEngine.spawnGroundMagicCircle({ x: acx, y: py + 4, color: 0xf43f5e, scale: 3.35, maxLife: 1.9, rotSpeed: 105 });
            this.vfxEngine.spawnGroundMagicCircle({ x: acx, y: py + 4, color: 0x4ade80, scale: 2.35, maxLife: 1.8, rotSpeed: -130 });
            // Snap crimson-emerald death-mark seals onto every living enemy!
            for (const en of living) {
              this.vfxEngine.spawnShadowDeathMark(simXToScreen(en.x), simYToScreen(en.y) - 56, 0.85, 0xf43f5e, 1.05);
            }
            if (living.length === 0) {
              this.vfxEngine.spawnShadowDeathMark(acx, py - 58, 1.05, 0xf43f5e, 1.05);
            }
            for (let k = 0; k < 12; k++) {
              this.time.delayedCall(55 + k * 68, () => {
                if (this.mode !== 'dungeon') return;
                const tx = acx + (Math.random() - 0.5) * 380;
                const ty = py - 58 + (Math.random() - 0.5) * 130;
                const ang = -62 + ((k * 31) % 124);
                const col = k % 3 === 0 ? 0x4ade80 : 0xf43f5e;
                this.feel.addTrauma(0.2);
                this.vfxEngine.spawnAdditiveBeam({ x: tx, y: ty, angleDeg: ang, length: 820, thickness: 40, color: col, maxLife: 0.3, originX: 0.5 });
                this.vfxEngine.spawnImpactBurst(tx, ty, col, 1.5, 0.28);
                if (k % 3 === 0) {
                  this.vfxEngine.spawnShadowDeathMark(tx, ty, 0.68, col, 0.44);
                }
                this.vfxEngine.emitParticles({ x: tx, y: ty, count: 12, colors: [0xf43f5e, 0x4ade80, 0xffffff], speedMax: 340, texture: 'vfx_star_burst' });
              });
            }
            // Final Bloodmoon Eclipse Shatter!
            this.time.delayedCall(910, () => {
              if (this.mode !== 'dungeon') return;
              this.feel.triggerFlash(0.45);
              this.feel.addTrauma(0.48);
              this.vfxEngine.spawnShadowDeathMark(acx, py - 62, 1.65, 0xf43f5e, 0.65);
              this.vfxEngine.spawnImpactBurst(acx, py - 62, 0xf43f5e, 3.1, 0.5);
              this.vfxEngine.spawnGroundCrack(acx, py + 6, 0xf43f5e, 2.35, 2.4);
            });
            this.slashes.push({ x: acx, y: py - 60, facing, vfx: 'assassin_neo_eclipse', life: 0, maxLife: 1.6 });
          } else {
            // Silver Paladin (Knight) 2nd Awakening — 神罚天锤·圣裁降临 (Radiant 6-wing seraph aura + colossal descending golden judgement hammer + 3 shockwave rings + 8 heaven pillars!)
            const living = this.run.enemies.filter((e) => e.state !== 'dead');
            const kcx =
              living.length > 0
                ? Phaser.Math.Clamp(
                    living.reduce((acc, e) => acc + simXToScreen(e.x), 0) / living.length,
                    px - 340,
                    px + 340,
                  )
                : cx;
            this.vfxEngine.spawnHolyWings(px, py - 88, 1.55, 0xfde047, 1.65);
            this.vfxEngine.spawnGroundMagicCircle({ x: kcx, y: py + 4, color: 0xfde047, scale: 3.5, maxLife: 2.05, rotSpeed: 58 });
            this.vfxEngine.spawnGroundMagicCircle({ x: kcx, y: py + 4, color: 0x38bdf8, scale: 2.45, maxLife: 1.9, rotSpeed: -82 });
            // Drop the colossal golden Judgement Hammer right onto the enemy zone!
            this.vfxEngine.spawnJudgementHammer(kcx, py + 4, 1.45, 0xfbbf24);
            this.time.delayedCall(270, () => {
              if (this.mode !== 'dungeon') return;
              this.feel.triggerFlash(0.46);
              this.feel.addTrauma(0.55);
              this.vfxEngine.emitParticles({ x: kcx, y: py - 24, count: 44, spreadX: 280, colors: [0xfde047, 0xfbbf24, 0x38bdf8, 0xffffff], biasVy: -240, speedMax: 390, texture: 'vfx_star_burst' });
            });
            for (let k = 0; k < 8; k++) {
              const ang = (Math.PI * 2 * k) / 8;
              const bx = kcx + Math.cos(ang) * 210;
              const by = py + Math.sin(ang) * 62;
              this.time.delayedCall(320 + k * 75, () => {
                if (this.mode !== 'dungeon') return;
                const col = k % 2 === 0 ? 0xfde047 : 0x38bdf8;
                this.feel.addTrauma(0.22);
                this.vfxEngine.spawnAdditiveBeam({ x: bx, y: by, angleDeg: -90, length: 640, thickness: 86, color: col, maxLife: 0.48 });
                this.vfxEngine.spawnGroundCrack(bx, by + 4, col, 1.15, 1.6);
                this.vfxEngine.spawnImpactBurst(bx, by - 22, 0xfef08a, 1.85, 0.36);
              });
            }
            this.slashes.push({ x: kcx, y: py - 62, facing, vfx: 'knight_neo_judgement', life: 0, maxLife: 1.65 });
          }
        } else if (ev.skillId === 'dark_tempest') {
          arcadeSound.playSkill(true);
          this.feel.triggerFlash(0.42);
          this.feel.addTrauma(0.76);
          this.feel.zoomBoost = Math.max(this.feel.zoomBoost, 0.085);
          // DNF Full-Screen Awakening Character Portrait Cut-In!!
          const cutInTitle = isGunner
            ? runes.s4 === 'B'
              ? '觉醒 · 绝对零度枪舞'
              : '觉醒 · 疯狂屠戮'
            : isAssassin
              ? runes.s4 === 'B'
                ? '觉醒 · 血月终焉'
                : '觉醒 · 千影绝杀'
              : isBlade
                ? runes.s4 === 'B'
                  ? '觉醒 · 帝国剑皇降临'
                  : '觉醒 · 绯樱千刃舞'
                : isMage
                  ? runes.s4 === 'B'
                    ? '觉醒 · 灭世星河'
                    : '觉醒 · 陨星天降'
                  : runes.s4 === 'B'
                    ? '觉醒 · 终焉圣裁'
                    : '觉醒 · 暗月圣剑阵';
          const cutInSub = isGunner
            ? 'RANGER AWAKENING · 银翼枪神真觉醒'
            : isAssassin
              ? 'SHADOW AWAKENING · 暗影真觉醒'
              : isBlade
                ? 'SWORD EMPRESS · 圣银剑皇真觉醒'
                : isMage
                  ? 'ASTRAL AWAKENING · 星穹真觉醒'
                  : 'PALADIN AWAKENING · 圣光真觉醒';
          hudOverlay.triggerAwakeningCutIn(this.heroClass, cutInTitle, cutInSub);
          arcadeSound.speakAwakeningCallout(cutInTitle.replace(/^觉醒\s*·\s*/, ''));

          const cx = px + facing * 120;
          if (isGunner) {
            // Center Scud Genocide bullet rain directly over the enemy zone in front of Gunner!
            const frontEnemies = this.run.enemies.filter((e) => e.state !== 'dead');
            const gcx =
              frontEnemies.length > 0
                ? Phaser.Math.Clamp(
                    frontEnemies.reduce((acc, e) => acc + simXToScreen(e.x), 0) / frontEnemies.length,
                    px - 420,
                    px + 420,
                  )
                : px + facing * 240;
            // Authentic DNF 1st Awakening — SCUD GENOCIDE (疯狂屠戮):
            // Spinning giant golden 6-chamber cylinder overhead + sniper lock-on crosshairs + 18 blazing downward diagonal bullet-rain streaks + fiery ground craters + brass shell shower!
            this.vfxEngine.spawnRevolverCylinder(gcx, py - 148, 1.45, 0xfbbf24, 1.45);
            this.vfxEngine.spawnGroundMagicCircle({ x: gcx, y: py + 4, color: 0xf97316, scale: 2.95, maxLife: 1.55, rotSpeed: 90 });
            this.vfxEngine.spawnGroundCrack(gcx, py + 6, 0xf97316, 1.95, 2.2);
            // Snap sniper reticles onto living enemies!
            for (const en of this.run.enemies) {
              if (en.state === 'dead') continue;
              this.vfxEngine.spawnHeadshotReticle(simXToScreen(en.x), simYToScreen(en.y) - 56, 0.72, 0xf43f5e, 0.75);
            }
            for (let k = 0; k < 18; k++) {
              this.time.delayedCall(45 + k * 56, () => {
                if (this.mode !== 'dungeon') return;
                const tx = gcx + (Math.random() - 0.5) * 420;
                const ty = py + (Math.random() - 0.5) * 70;
                const skyX = tx - facing * (120 + Math.random() * 90);
                const skyY = ty - 340;
                const ang = (Math.atan2(ty - skyY, tx - skyX) * 180) / Math.PI;
                const col = k % 3 === 0 ? 0x38bdf8 : k % 2 === 0 ? 0xf97316 : 0xfde047;
                this.feel.addTrauma(0.14);
                this.vfxEngine.spawnBulletStreak({ x: skyX, y: skyY, angleDeg: ang, speed: 1750, scaleX: 1.35, scaleY: 0.75, color: col, maxLife: 0.22 });
                this.vfxEngine.spawnMuzzleFlash({ x: skyX, y: skyY, facing, scale: 0.52, angleDeg: ang, color: col, maxLife: 0.12 });
                this.vfxEngine.spawnImpactBurst(tx, ty - 14, col, 1.35, 0.24);
                this.vfxEngine.spawnExitBlast(tx, ty - 18, facing, 0.78, 0xff6b35);
                if (k % 3 === 0) {
                  this.vfxEngine.spawnGroundCrack(tx, ty + 4, 0xf97316, 0.85, 1.4);
                  this.vfxEngine.spawnHeadshotReticle(tx, ty - 36, 0.54, 0xf43f5e, 0.36);
                }
                this.vfxEngine.spawnShellCasings(px, py - 68, py + 6, facing, 2);
                this.vfxEngine.emitParticles({ x: tx, y: ty - 12, count: 8, colors: [0xf97316, 0xfde047, 0x38bdf8, 0xffffff], biasVy: -180, speedMax: 300, texture: 'vfx_star_burst' });
              });
            }
            this.slashes.push({ x: gcx, y: py - 58, facing, vfx: 'gunner_scud_genocide', life: 0, maxLife: 1.35 });
          } else if (isMage) {
            this.vfxEngine.spawnGroundMagicCircle({ x: cx, y: py + 4, color: 0xe879f9, scale: 3.0, maxLife: 1.75, rotSpeed: 42 });
            this.vfxEngine.spawnGroundMagicCircle({ x: cx, y: py + 4, color: 0xfde047, scale: 2.2, maxLife: 1.65, rotSpeed: -65 });
            this.vfxEngine.emitArcaneCrystals({ x: cx, y: py - 64, count: 24, spreadX: 340, spreadY: 110 });
            for (let m = 0; m < 6; m++) {
              const mx = cx + (m - 2.5) * 98;
              const my = py + (m % 2 === 0 ? -24 : 26);
              this.time.delayedCall(120 + m * 135, () => {
                if (this.mode !== 'dungeon') return;
                this.feel.addTrauma(0.26);
                this.vfxEngine.spawnGroundCrack(mx, my, 0xf97316, 1.35, 2.0);
                this.vfxEngine.spawnAdditiveBeam({ x: mx, y: my, angleDeg: -90, length: 480, thickness: 98, color: m % 2 === 0 ? 0xf97316 : 0xe879f9, maxLife: 0.46 });
                this.vfxEngine.spawnImpactBurst(mx, my - 18, 0xfde047, 1.85, 0.36);
                this.vfxEngine.emitArcaneCrystals({ x: mx, y: my - 18, count: 7, colors: [0xf97316, 0xfde047, 0xe879f9] });
                this.vfxEngine.emitParticles({ x: mx, y: my - 12, count: 14, colors: [0xf97316, 0xfde047, 0xe879f9, 0xffffff], biasVy: -210, speedMax: 340 });
              });
            }
          } else if (isBlade) {
            // Sword Empress Awakening: Silver-Platinum & Sakura-Crimson Twin Floor Seals + 8 Choreographed Sakura Blade Strikes + Sakura Petal Storm!
            this.vfxEngine.spawnGroundMagicCircle({ x: cx, y: py + 4, color: 0xf472b6, scale: 3.0, maxLife: 1.55, rotSpeed: 62 });
            this.vfxEngine.spawnGroundMagicCircle({ x: cx, y: py + 4, color: 0xe2e8f0, scale: 2.15, maxLife: 1.45, rotSpeed: -84 });
            this.vfxEngine.spawnGroundCrack(cx, py + 6, 0xf43f5e, 1.85, 2.0);
            this.vfxEngine.emitSakuraPetals({ x: cx, y: py - 68, count: 32, spreadX: 380, spreadY: 130 });
            for (let k = 0; k < 8; k++) {
              this.time.delayedCall(65 + k * 90, () => {
                if (this.mode !== 'dungeon') return;
                const sx2 = cx + (k - 3.5) * 62;
                const sy2 = py - 50 + (k % 2 === 0 ? -24 : 22);
                const col = k % 2 === 0 ? 0xf472b6 : 0xe2e8f0;
                this.feel.addTrauma(0.21);
                this.vfxEngine.spawnSlashCrescent({
                  x: sx2,
                  y: sy2,
                  facing: (k % 2 === 0 ? facing : -facing) as 1 | -1,
                  color: col,
                  scale: 1.55,
                  angleDeg: k % 2 === 0 ? -28 : 28,
                  maxLife: 0.34,
                });
                this.vfxEngine.spawnAdditiveBeam({
                  x: sx2,
                  y: py + 4,
                  angleDeg: -90,
                  length: 450,
                  thickness: 54,
                  color: k % 2 === 0 ? 0xf43f5e : 0xfbcfe8,
                  maxLife: 0.36,
                });
                this.vfxEngine.spawnImpactBurst(sx2, sy2, col, 1.45, 0.28);
                this.vfxEngine.emitSakuraPetals({ x: sx2, y: sy2, count: 8, spreadX: 90, spreadY: 60 });
                this.vfxEngine.emitParticles({
                  x: sx2,
                  y: sy2,
                  count: 10,
                  colors: [0xf472b6, 0xf43f5e, 0xe2e8f0, 0xffffff],
                  biasVy: -150,
                  speedMax: 310,
                  texture: 'vfx_star_burst',
                });
              });
            }
          } else if (isAssassin) {
            this.vfxEngine.spawnGroundMagicCircle({ x: cx, y: py + 4, color: 0xf43f5e, scale: 2.9, maxLife: 1.55, rotSpeed: 75 });
            this.vfxEngine.spawnGroundCrack(cx, py + 6, 0xf43f5e, 1.8, 2.0);
            for (const en of this.run.enemies) {
              if (en.state !== 'dead') {
                this.vfxEngine.spawnShadowDeathMark(simXToScreen(en.x), simYToScreen(en.y) - 54, 0.72, 0xf43f5e, 0.75);
              }
            }
            for (let k = 0; k < 10; k++) {
              this.time.delayedCall(60 + k * 78, () => {
                if (this.mode !== 'dungeon') return;
                const sx2 = cx + (Math.random() - 0.5) * 340;
                const sy2 = py - 56 + (Math.random() - 0.5) * 120;
                const ang = -55 + (k * 29) % 110;
                const col = k % 3 === 0 ? 0x4ade80 : 0xf43f5e;
                this.feel.addTrauma(0.18);
                this.vfxEngine.spawnAdditiveBeam({ x: sx2, y: sy2, angleDeg: ang, length: 520, thickness: 34, color: col, maxLife: 0.28, originX: 0.5 });
                this.vfxEngine.spawnImpactBurst(sx2, sy2, col, 1.35, 0.26);
                this.vfxEngine.emitParticles({ x: sx2, y: sy2, count: 10, colors: [0xf43f5e, 0x4ade80, 0xffffff], speedMax: 300, texture: 'vfx_star_burst' });
              });
            }
          } else {
            // Knight Awakening: Seraph Wings + Giant Holy-Dark Magic Circle + 6 Sky Sword Judgement Beams!
            this.vfxEngine.spawnHolyWings(px, py - 84, 1.15, 0xfde047, 1.15);
            this.vfxEngine.spawnGroundMagicCircle({ x: px, y: py + 4, color: 0xe879f9, scale: 2.8, maxLife: 1.35, rotSpeed: 55 });
            this.vfxEngine.spawnGroundMagicCircle({ x: px, y: py + 4, color: 0xfde047, scale: 2.0, maxLife: 1.25, rotSpeed: -75 });
            this.vfxEngine.spawnGroundCrack(px, py + 4, 0xfbbf24, 1.75, 2.0);
            for (let k = 0; k < 6; k++) {
              const ang = (Math.PI * 2 * k) / 6;
              const bx = px + Math.cos(ang) * 165;
              const by = py + Math.sin(ang) * 52;
              this.time.delayedCall(70 + k * 95, () => {
                if (this.mode !== 'dungeon') return;
                const col = k % 2 === 0 ? 0xfbbf24 : 0xe879f9;
                this.feel.addTrauma(0.22);
                this.vfxEngine.spawnAdditiveBeam({ x: bx, y: by, angleDeg: -90, length: 440, thickness: 72, color: col, maxLife: 0.42 });
                this.vfxEngine.spawnImpactBurst(bx, by - 16, col, 1.5, 0.3);
                this.vfxEngine.emitParticles({ x: bx, y: by - 16, count: 12, colors: [0xfde047, 0xe879f9, 0xffffff], biasVy: -180, speedMax: 290 });
              });
            }
          }

          if (!isGunner) {
            this.slashes.push({
              x: px,
              y: py - 62,
              facing,
              vfx: isAssassin ? 'assassin_thousand_blades' : isMage ? 'meteor_starfall' : 'tempest_domain',
              life: 0,
              maxLife: isAssassin ? 1.45 : isMage ? 1.65 : isBlade ? 1.35 : 1.05,
            });
          }
        } else if (ev.skillId === 'draw_sword') {
          if (isGunner) arcadeSound.playGunshot(true);
          else if (isBlade) arcadeSound.playBladeDraw();
          else if (isMage) arcadeSound.playArcaneCast(true);
          else if (isAssassin) arcadeSound.playShadowSlash();
          else arcadeSound.playHolyChime();
          arcadeSound.playSkill(true);
          this.feel.addTrauma(0.45);
          this.feel.zoomBoost = Math.max(this.feel.zoomBoost, 0.055);
          this.feel.triggerFlash(0.24);
          if (isGunner) {
            // Authentic DNF WILD SHOT (乱射旋风 — modeled on Real DNF Wild Shot explosive white-gold-orange 360° gunfire storm!):
            this.vfxEngine.spawnRevolverCylinder(px, py - 56, 1.15, 0xfde047, 0.82);
            this.vfxEngine.spawnGroundMagicCircle({ x: px, y: py + 4, color: 0xf97316, scale: 2.25, maxLife: 0.85, rotSpeed: 160 });
            for (let b = 0; b < 16; b++) {
              this.time.delayedCall(b * 34, () => {
                if (this.mode !== 'dungeon') return;
                const side: 1 | -1 = b % 2 === 0 ? facing : (-facing as 1 | -1);
                const spread = ((b % 5) - 2) * 11;
                const ang = (side > 0 ? 0 : 180) + spread;
                const my = py - 56 + ((b % 3) - 1) * 16;
                const col = b % 3 === 0 ? 0x38bdf8 : b % 2 === 0 ? 0xfde047 : 0xff7a2f;
                this.vfxEngine.spawnMuzzleFlash({ x: px + side * 26, y: my, facing: side, scale: 0.72 + (b % 3) * 0.14, angleDeg: spread * 0.6, color: col, maxLife: 0.13 });
                this.vfxEngine.spawnBulletStreak({ x: px + side * 34, y: my, angleDeg: ang, speed: 1450, scaleX: 1.15, scaleY: 0.68, color: col, maxLife: 0.22 });
                this.vfxEngine.spawnImpactBurst(px + side * 38, my, 0xfef08a, 0.95, 0.16);
                this.vfxEngine.spawnShellCasings(px, py - 58, py + 6, side, 2);
              });
            }
            this.vfxEngine.emitParticles({ x: px, y: py - 54, count: 44, spreadX: 180, spreadY: 70, colors: [0xfde047, 0xff7a2f, 0x38bdf8, 0xffffff], speedMax: 360, texture: 'vfx_star_burst' });
            this.slashes.push({ x: px, y: py - 56, facing, vfx: 'gunner_wild_shot', life: 0, maxLife: 0.68 });
          } else if (isMage) {
            // Colossal Additive Solar Laser Beam(s) + Ground Scorch Cracks + 42 Blazing Embers!
            const beamOffsets = runes.s3 === 'B' ? [-44, 0, 44] : [0];
            for (const dy of beamOffsets) {
              this.vfxEngine.spawnAdditiveBeam({
                x: px + facing * 48,
                y: py - 56 + dy,
                angleDeg: facing > 0 ? 0 : 180,
                length: 920,
                thickness: runes.s3 === 'B' ? 74 : 118,
                color: 0xf97316,
                maxLife: 0.64,
              });
              this.vfxEngine.spawnAdditiveBeam({
                x: px + facing * 48,
                y: py - 56 + dy,
                angleDeg: facing > 0 ? 0 : 180,
                length: 900,
                thickness: runes.s3 === 'B' ? 44 : 68,
                color: 0xfde047,
                maxLife: 0.56,
              });
            }
            this.vfxEngine.spawnImpactBurst(px + facing * 52, py - 56, 0xfde047, 2.0, 0.42);
            this.vfxEngine.spawnGroundCrack(px + facing * 220, py + 4, 0xf97316, 1.3, 1.5);
            this.vfxEngine.spawnGroundCrack(px + facing * 460, py + 4, 0xf97316, 1.3, 1.5);
            this.vfxEngine.emitParticles({ x: px + facing * 240, y: py - 56, count: 44, spreadX: 380, spreadY: 56, colors: [0xf97316, 0xfde047, 0xe879f9, 0xffffff], speedMax: 290, texture: 'vfx_star_burst' });
          } else if (isBlade) {
            // Blade K 幻影十字闪: Giant Blazing Imperial Silver-Rose Cross Slash + Ground Fissure!
            const cx = px + facing * 150;
            this.vfxEngine.spawnAdditiveBeam({ x: px - facing * 15, y: py - 54, angleDeg: facing > 0 ? 0 : 180, length: 480, thickness: 72, color: 0xe2e8f0, maxLife: 0.36 });
            this.vfxEngine.spawnAdditiveBeam({ x: cx, y: py - 54, angleDeg: -90, length: 360, thickness: 68, color: 0xf43f5e, maxLife: 0.38, originX: 0.5 });
            this.vfxEngine.spawnSlashCrescent({ x: cx, y: py - 56, facing, color: 0xf472b6, scale: 1.9, angleDeg: -26, maxLife: 0.36 });
            this.vfxEngine.spawnSlashCrescent({ x: cx, y: py - 56, facing, color: 0xe2e8f0, scale: 1.75, angleDeg: 26, maxLife: 0.36 });
            this.vfxEngine.spawnImpactBurst(cx, py - 54, 0xfbcfe8, 2.0, 0.38);
            this.vfxEngine.spawnGroundCrack(cx, py + 4, 0xf43f5e, 1.55, 1.65);
            this.vfxEngine.emitParticles({ x: cx, y: py - 54, count: 32, spreadX: 240, colors: [0xf472b6, 0xf43f5e, 0xe2e8f0, 0xffffff], speedMax: 330, texture: 'vfx_star_burst' });
            this.vfxEngine.emitSakuraPetals({ x: cx, y: py - 54, count: 18, spreadX: 220, spreadY: 90 });
          } else if (isAssassin) {
            // 3 Staggered Shadow Clone Intersecting Additive Crescent Pairs + Death Marks + Blood Cracks!
            for (let c = 0; c < 3; c++) {
              const cx = px + facing * (85 + c * 82);
              const cy = py - 54 + (c === 1 ? -14 : 10);
              this.vfxEngine.spawnSlashCrescent({ x: cx, y: cy, facing, color: 0xf43f5e, scale: 1.15, angleDeg: -26, maxLife: 0.34 });
              this.vfxEngine.spawnSlashCrescent({ x: cx, y: cy, facing: (facing * -1) as 1 | -1, color: 0x4ade80, scale: 1.05, angleDeg: 26, maxLife: 0.34 });
              this.vfxEngine.spawnShadowDeathMark(cx, cy, 0.56, c === 1 ? 0x4ade80 : 0xf43f5e, 0.42);
              this.vfxEngine.spawnImpactBurst(cx, cy, c === 1 ? 0x4ade80 : 0xf43f5e, 1.3, 0.3);
              this.vfxEngine.spawnGroundCrack(cx, py + 4, 0xf43f5e, 0.9, 1.4);
            }
            this.vfxEngine.emitParticles({ x: px + facing * 165, y: py - 52, count: 36, spreadX: 240, colors: [0xf43f5e, 0x4ade80, 0xffffff], speedMax: 320, texture: 'vfx_star_burst' });
          } else {
            // Knight K 裂空圣光斩: Radiant Seraph Flash + Massive 1.85x Golden Crescent + Horizontal Light Beam + Ground Fissure!
            this.vfxEngine.spawnHolyWings(px, py - 82, 0.88, 0xfde047, 0.55);
            this.vfxEngine.spawnSlashCrescent({ x: px + facing * 96, y: py - 54, facing, color: 0xfbbf24, scale: 1.85, maxLife: 0.36 });
            this.vfxEngine.spawnAdditiveBeam({ x: px - facing * 20, y: py - 56, angleDeg: facing > 0 ? 0 : 180, length: 420, thickness: 64, color: 0xfde047, maxLife: 0.32 });
            this.vfxEngine.spawnImpactBurst(px + facing * 130, py - 56, 0xfef08a, 1.8, 0.34);
            this.vfxEngine.spawnGroundCrack(px + facing * 155, py + 4, 0xfbbf24, 1.45, 1.6);
            this.vfxEngine.emitParticles({ x: px + facing * 140, y: py - 56, count: 34, spreadX: 220, colors: [0xfde047, 0xf97316, 0xffffff], speedMax: 310, texture: 'vfx_star_burst' });
          }
          if (!isGunner) {
            this.slashes.push({
              x: px,
              y: py - 54,
              facing,
              vfx: isAssassin ? 'assassin_shadow_clones' : isMage ? 'solar_cannon_beam' : 'draw_flash',
              life: 0,
              maxLife: isAssassin ? 0.56 : isMage ? 0.72 : 0.32,
            });
          }
        } else if (ev.skillId === 'wave_sword') {
          if (isGunner) arcadeSound.playGunshot(true);
          else if (isBlade) arcadeSound.playBladeDraw();
          else if (isMage) arcadeSound.playArcaneCast(false);
          else if (isAssassin) arcadeSound.playShadowSlash();
          else arcadeSound.playHolyChime();
          arcadeSound.playSkill(false);
          this.feel.addTrauma(0.3);
          this.feel.triggerFlash(0.16);
          if (isGunner) {
            // Authentic DNF MULTI-HEADSHOT (多重爆头风暴):
            // Giant spinning 6-chamber golden cylinder behind Gunner + crimson sniper lock-on crosshairs snapping onto every living enemy + 5 high-caliber piercing headshot blasts + bouncing shells!
            const muzzleX = px + facing * 48;
            const muzzleY = py - 56;
            const baseAng = facing > 0 ? 0 : 180;
            this.vfxEngine.spawnRevolverCylinder(px, py - 58, 1.05, 0xf43f5e, 0.62);
            this.vfxEngine.spawnMuzzleFlash({ x: muzzleX, y: muzzleY, facing, scale: 1.05, color: 0xfde047, maxLife: 0.18 });
            this.vfxEngine.spawnShellCasings(px, py - 58, py + 6, facing, 8);
            // Snap crimson-gold tactical sniper reticles onto living enemies in front!
            let locked = 0;
            for (const en of this.run.enemies) {
              if (en.state === 'dead') continue;
              const ex = simXToScreen(en.x);
              const ey = simYToScreen(en.y) - 56;
              this.vfxEngine.spawnHeadshotReticle(ex, ey, 0.72, 0xf43f5e, 0.46);
              locked++;
              if (locked >= 6) break;
            }
            for (const spread of [-14, -7, 0, 7, 14]) {
              this.vfxEngine.spawnBulletStreak({
                x: muzzleX,
                y: muzzleY + spread * 0.5,
                angleDeg: baseAng + spread,
                speed: 1550,
                scaleX: spread === 0 ? 1.35 : 1.05,
                scaleY: spread === 0 ? 0.85 : 0.62,
                color: spread === 0 ? 0xf43f5e : 0xfde047,
                maxLife: 0.24,
              });
            }
            this.vfxEngine.spawnImpactBurst(muzzleX, muzzleY, 0xfde047, 1.45, 0.22);
            this.vfxEngine.emitParticles({ x: muzzleX, y: muzzleY, count: 28, spreadX: 80, colors: [0xf43f5e, 0xfde047, 0x38bdf8, 0xffffff], speedMax: 330, texture: 'vfx_star_burst' });
          } else if (isMage) {
            this.vfxEngine.spawnGroundMagicCircle({ x: px, y: py + 4, color: 0x38bdf8, scale: 1.8, maxLife: 0.75, rotSpeed: 65 });
            for (const bx of [px - 88, px, px + 88]) {
              this.vfxEngine.spawnAdditiveBeam({ x: bx, y: py + 4, angleDeg: -90, length: 400, thickness: 48, color: 0x38bdf8, maxLife: 0.36 });
            }
            this.vfxEngine.spawnImpactBurst(px, py - 54, 0x67e8f9, 1.5, 0.34);
            this.vfxEngine.emitParticles({ x: px, y: py - 48, count: 28, spreadX: 140, colors: [0x38bdf8, 0xfef08a, 0xffffff], speedMax: 290, texture: 'vfx_star_burst' });
          } else if (isBlade) {
            // Blade J 绯月弧光斩: Crimson-Silver Twin Intersecting Moon Arcs + Ground Seal!
            this.vfxEngine.spawnGroundMagicCircle({ x: px, y: py + 4, color: 0xf472b6, scale: 1.85, maxLife: 0.72, rotSpeed: 72 });
            this.vfxEngine.spawnSlashCrescent({ x: px + facing * 64, y: py - 52, facing, color: 0xf43f5e, scale: 1.55, angleDeg: -16, maxLife: 0.32 });
            this.vfxEngine.spawnSlashCrescent({ x: px + facing * 74, y: py - 48, facing, color: 0xe2e8f0, scale: 1.45, angleDeg: 18, maxLife: 0.32 });
            this.vfxEngine.emitParticles({ x: px + facing * 60, y: py - 48, count: 30, spreadX: 140, colors: [0xf43f5e, 0xf472b6, 0xe2e8f0, 0xffffff], speedMax: 290, texture: 'vfx_star_burst' });
          } else if (isAssassin) {
            this.vfxEngine.spawnGroundMagicCircle({ x: px, y: py + 4, color: 0x22c55e, scale: 1.9, maxLife: 0.72, rotSpeed: 110 });
            this.vfxEngine.spawnSlashCrescent({ x: px + facing * 34, y: py - 46, facing, color: 0x22c55e, scale: 1.25, maxLife: 0.28 });
            this.vfxEngine.emitParticles({ x: px, y: py - 46, count: 32, spreadX: 120, colors: [0x22c55e, 0x86efac, 0xf43f5e], speedMax: 300 });
          } else {
            this.vfxEngine.spawnGroundMagicCircle({ x: px, y: py + 4, color: 0xfde047, scale: 1.65, maxLife: 0.68, rotSpeed: 55 });
            this.vfxEngine.spawnSlashCrescent({ x: px + facing * 46, y: py - 52, facing, color: 0x38bdf8, scale: 1.3, maxLife: 0.28 });
            this.vfxEngine.emitParticles({ x: px, y: py - 48, count: 22, colors: [0xfde047, 0x38bdf8, 0xffffff], biasVy: -150, speedMax: 240 });
          }
          if (!isGunner) {
            this.slashes.push({
              x: px,
              y: py - 50,
              facing,
              vfx: isAssassin ? 'assassin_venom_storm' : isMage ? 'thunder_barrier' : 'shield_dome',
              life: 0,
              maxLife: isAssassin ? 0.52 : isMage ? 0.58 : 0.36,
            });
          }
        } else if (ev.skillId === 'dash_slash') {
          if (isGunner) arcadeSound.playGunshot(false);
          else if (isAssassin) arcadeSound.playShadowSlash();
          else if (isMage) arcadeSound.playArcaneCast(false);
          else arcadeSound.playSkill(false);
          this.feel.addTrauma(0.28);
          this.feel.triggerFlash(0.16);
          if (isGunner) {
            // Authentic DNF Slide Rapid Shot (瞬步滑铲乱射): Slide friction sparks + staggered dual muzzle starbursts + cyan-gold bullet streaks + bouncing brass shells!
            const muzzleX = px + facing * 48;
            const muzzleY = py - 46;
            const baseAng = facing > 0 ? 0 : 180;
            this.vfxEngine.spawnMuzzleFlash({ x: muzzleX, y: muzzleY, facing, scale: 0.82, color: 0x38bdf8, maxLife: 0.16 });
            this.vfxEngine.spawnShellCasings(px, py - 48, py + 6, facing, 5);
            for (const spread of [-8, 0, 8]) {
              this.vfxEngine.spawnBulletStreak({
                x: muzzleX,
                y: muzzleY + spread * 0.7,
                angleDeg: baseAng + spread * 0.5,
                speed: 1450,
                scaleX: 1.05,
                scaleY: 0.62,
                color: spread === 0 ? 0xfde047 : 0x38bdf8,
                maxLife: 0.2,
              });
            }
            // Slide boot friction sparks on floor!
            this.vfxEngine.emitParticles({ x: px - facing * 18, y: py + 2, count: 16, spreadX: 48, spreadY: 10, colors: [0xfde047, 0xf97316, 0x38bdf8], biasVy: -90, speedMax: 220 });
            this.vfxEngine.spawnImpactBurst(muzzleX, muzzleY, 0x38bdf8, 1.25, 0.2);
          } else if (isMage) {
            this.vfxEngine.spawnGroundMagicCircle({ x: px, y: py + 4, color: 0x67e8f9, scale: 2.35, maxLife: 0.85, rotSpeed: 48 });
            this.vfxEngine.spawnGroundCrack(px, py + 4, 0x38bdf8, 1.55, 1.5);
            this.vfxEngine.spawnImpactBurst(px, py - 38, 0x67e8f9, 1.7, 0.36);
            this.vfxEngine.emitParticles({ x: px, y: py - 34, count: 32, spreadX: 200, colors: [0x38bdf8, 0xe0f2fe, 0xffffff], biasVy: -160, speedMax: 310, texture: 'vfx_star_burst' });
            this.vfxEngine.emitArcaneCrystals({ x: px, y: py - 38, count: 16, colors: [0x38bdf8, 0x67e8f9, 0xffffff], spreadX: 180, spreadY: 70 });
          } else if (isBlade) {
            // Blade H 瞬影疾风斩: Silver-White Gale Thrust + Sakura After-Crescent + Blossoms!
            this.vfxEngine.spawnSlashCrescent({ x: px + facing * 58, y: py - 48, facing, color: 0xe2e8f0, scale: 1.5, angleDeg: -10, maxLife: 0.28 });
            this.vfxEngine.spawnSlashCrescent({ x: px + facing * 34, y: py - 48, facing, color: 0xf472b6, scale: 1.25, angleDeg: 14, maxLife: 0.26 });
            this.vfxEngine.spawnImpactBurst(px + facing * 52, py - 48, 0xfbcfe8, 1.45, 0.28);
            this.vfxEngine.emitSakuraPetals({ x: px + facing * 46, y: py - 48, count: 12, spreadX: 120, spreadY: 60 });
            this.vfxEngine.emitParticles({ x: px + facing * 46, y: py - 48, count: 22, colors: [0xe2e8f0, 0xf472b6, 0xf43f5e, 0xffffff], speedMax: 320, texture: 'vfx_star_burst' });
          } else if (isAssassin) {
            this.vfxEngine.spawnSlashCrescent({ x: px + facing * 30, y: py - 48, facing, color: 0xf43f5e, scale: 1.35, angleDeg: -22, maxLife: 0.3 });
            this.vfxEngine.spawnSlashCrescent({ x: px + facing * 30, y: py - 48, facing: (facing * -1) as 1 | -1, color: 0x4ade80, scale: 1.2, angleDeg: 22, maxLife: 0.3 });
            this.vfxEngine.spawnImpactBurst(px + facing * 30, py - 48, 0xf43f5e, 1.65, 0.32);
            this.vfxEngine.emitParticles({ x: px + facing * 28, y: py - 48, count: 28, colors: [0xf43f5e, 0x4ade80, 0xffffff], speedMax: 320, texture: 'vfx_star_burst' });
          } else {
            this.vfxEngine.spawnSlashCrescent({ x: px + facing * 52, y: py - 48, facing, color: 0x22d3ee, scale: 1.35, maxLife: 0.26 });
            this.vfxEngine.emitParticles({ x: px + facing * 42, y: py - 48, count: 22, colors: [0x22d3ee, 0xfde047, 0xffffff], speedMax: 280 });
          }
          if (!isGunner) {
            this.slashes.push({
              x: px,
              y: py - 46,
              facing,
              vfx: isAssassin ? 'assassin_backstab' : isMage ? 'frost_nova' : 'dash_streak',
              life: 0,
              maxLife: isAssassin ? 0.42 : isMage ? 0.68 : 0.24,
            });
          }
        } else {
          if (isGunner) arcadeSound.playGunshot(heavy || ev.skillId === 'upper');
          else if (isMage) arcadeSound.playArcaneCast(heavy || ev.skillId === 'upper');
          else if (isAssassin) arcadeSound.playShadowSlash();
          else if (isBlade && heavy) arcadeSound.playBladeDraw();
          else arcadeSound.playSlash(heavy);
          if (isGunner) {
            // Authentic DNF Revolver Basic Attacks (atk1/atk2/atk3/air_slash) & Upper (Z):
            // Multi-petal blazing starburst muzzle flash + bouncing golden brass shell casings + sniper headshot reticle on atk3/upper! (ZERO SWORD ARCS!)
            const muzzleX = px + facing * 48;
            const muzzleY = py - 58;
            const baseAng = facing > 0 ? 0 : 180;
            if (ev.skillId === 'upper') {
              this.feel.addTrauma(0.18);
              this.vfxEngine.spawnMuzzleFlash({ x: muzzleX, y: muzzleY, facing, scale: 0.92, angleDeg: -facing * 12, color: 0xfde047, maxLife: 0.16 });
              this.vfxEngine.spawnBulletStreak({ x: muzzleX, y: muzzleY, angleDeg: baseAng - facing * 10, speed: 1450, scaleX: 1.2, scaleY: 0.78, color: 0x38bdf8, maxLife: 0.22 });
              this.vfxEngine.spawnShellCasings(px, py - 58, py + 6, facing, 3);
              this.vfxEngine.emitParticles({ x: muzzleX, y: muzzleY, count: 14, colors: [0x38bdf8, 0xfde047, 0xffffff], biasVy: -150, speedMax: 260, texture: 'vfx_star_burst' });
            } else if (ev.skillId === 'atk3') {
              this.vfxEngine.spawnMuzzleFlash({ x: muzzleX, y: muzzleY, facing, scale: 0.96, color: 0xf43f5e, maxLife: 0.16 });
              for (const spread of [-7, 0, 7]) {
                this.vfxEngine.spawnBulletStreak({ x: muzzleX, y: muzzleY + spread * 0.5, angleDeg: baseAng + spread * 0.45, speed: 1500, scaleX: 1.05, scaleY: 0.62, color: spread === 0 ? 0xf43f5e : 0xfde047, maxLife: 0.18 });
              }
              this.vfxEngine.spawnShellCasings(px, py - 58, py + 6, facing, 3);
              this.vfxEngine.emitParticles({ x: muzzleX, y: muzzleY, count: 14, colors: [0xfde047, 0xf43f5e, 0x38bdf8, 0xffffff], speedMax: 240, texture: 'vfx_star_burst' });
            } else if (ev.skillId === 'atk2') {
              this.vfxEngine.spawnMuzzleFlash({ x: muzzleX, y: muzzleY - 8, facing, scale: 0.64, color: 0x38bdf8, maxLife: 0.12 });
              this.vfxEngine.spawnMuzzleFlash({ x: muzzleX - facing * 6, y: muzzleY + 6, facing, scale: 0.64, color: 0xfde047, maxLife: 0.12 });
              this.vfxEngine.spawnShellCasings(px, py - 58, py + 6, facing, 2);
              this.vfxEngine.emitParticles({ x: muzzleX, y: muzzleY, count: 9, colors: [0xfde047, 0x38bdf8, 0xffffff], speedMax: 210 });
            } else {
              this.vfxEngine.spawnMuzzleFlash({ x: muzzleX, y: muzzleY, facing, scale: 0.62, color: 0xfde047, maxLife: 0.12 });
              this.vfxEngine.spawnShellCasings(px, py - 58, py + 6, facing, 1);
              this.vfxEngine.emitParticles({ x: muzzleX, y: muzzleY, count: 7, colors: [0xfde047, 0x38bdf8, 0xffffff], speedMax: 190 });
            }
          } else if (isMage && ev.skillId === 'upper') {
            const tx = px + facing * 195;
            this.feel.addTrauma(0.24);
            this.vfxEngine.spawnGroundMagicCircle({ x: tx, y: py + 4, color: 0x38bdf8, scale: 1.45, maxLife: 0.65, rotSpeed: 80 });
            this.vfxEngine.spawnAdditiveBeam({ x: tx, y: py + 4, angleDeg: -90, length: 440, thickness: 72, color: 0x38bdf8, maxLife: 0.42 });
            this.vfxEngine.spawnGroundCrack(tx, py + 4, 0x67e8f9, 1.05, 1.3);
            this.vfxEngine.emitParticles({ x: tx, y: py - 32, count: 24, colors: [0x38bdf8, 0xfde047, 0xffffff], biasVy: -220, speedMax: 280, texture: 'vfx_star_burst' });
          } else if (isMage) {
            this.vfxEngine.spawnImpactBurst(px + facing * 44, py - 58, heavy ? 0xe879f9 : 0x38bdf8, heavy ? 1.15 : 0.78, 0.22);
            this.vfxEngine.emitParticles({ x: px + facing * 44, y: py - 58, count: heavy ? 14 : 7, colors: [0x38bdf8, 0xe879f9, 0xfde047], speedMax: 200 });
          } else if (isBlade) {
            const col = ev.skillId === 'upper' || heavy ? 0xf472b6 : 0xe2e8f0;
            this.vfxEngine.spawnSlashCrescent({
              x: px + facing * 50,
              y: py - 52,
              facing,
              color: col,
              scale: heavy ? 1.38 : 1.02,
              angleDeg: ev.skillId === 'upper' ? -44 : ev.skillId === 'atk2' ? 20 : -12,
              maxLife: heavy ? 0.27 : 0.2,
            });
            if (heavy) {
              this.vfxEngine.spawnSlashCrescent({ x: px + facing * 54, y: py - 52, facing, color: 0xf43f5e, scale: 1.22, angleDeg: 22, maxLife: 0.24 });
              this.vfxEngine.emitSakuraPetals({ x: px + facing * 54, y: py - 52, count: 7, spreadX: 90, spreadY: 50 });
            }
            this.vfxEngine.emitParticles({ x: px + facing * 54, y: py - 52, count: heavy ? 16 : 8, colors: [0xf472b6, 0xe2e8f0, 0xffffff], speedMax: 240 });
          } else if (isAssassin) {
            const col = ev.skillId === 'atk2' ? 0x4ade80 : 0xf43f5e;
            this.vfxEngine.spawnSlashCrescent({ x: px + facing * 44, y: py - 50, facing, color: col, scale: heavy ? 1.15 : 0.85, angleDeg: ev.skillId === 'atk2' ? 20 : -14, maxLife: 0.2 });
            if (heavy) {
              this.vfxEngine.spawnSlashCrescent({ x: px + facing * 48, y: py - 50, facing, color: 0x4ade80, scale: 1.1, angleDeg: 24, maxLife: 0.24 });
            }
            this.vfxEngine.emitParticles({ x: px + facing * 48, y: py - 50, count: heavy ? 14 : 7, colors: [0xf43f5e, 0x4ade80, 0xffffff], speedMax: 240 });
          } else {
            const col = heavy ? 0xfbbf24 : ev.skillId === 'upper' ? 0x67e8f9 : 0xf43f5e;
            this.vfxEngine.spawnSlashCrescent({
              x: px + facing * 46,
              y: py - 52,
              facing,
              color: col,
              scale: heavy ? 1.25 : 0.92,
              angleDeg: ev.skillId === 'upper' ? -42 : ev.skillId === 'atk2' ? 18 : -10,
              maxLife: heavy ? 0.25 : 0.19,
            });
            this.vfxEngine.emitParticles({ x: px + facing * 52, y: py - 52, count: heavy ? 14 : 6, colors: [col, 0xfef08a, 0xffffff], speedMax: 220 });
          }
          if (!isGunner) {
            this.slashes.push({
              x: px + (isMage && ev.skillId === 'upper' ? facing * 195 : 0),
              y: py - 54,
              facing,
              vfx:
                isMage && ev.skillId === 'upper'
                  ? 'mage_star_pillar'
                  : isMage
                    ? heavy
                      ? 'mage_cast_heavy'
                      : 'mage_cast_circle'
                    : isAssassin
                      ? heavy
                        ? 'assassin_cross_slash'
                        : 'slash_light'
                      : ev.skillId === 'upper'
                        ? 'upper_arc'
                        : heavy
                          ? 'slash_heavy'
                          : 'slash_light',
              life: 0,
              maxLife: isMage && ev.skillId === 'upper' ? 0.48 : isMage ? (heavy ? 0.32 : 0.22) : heavy ? 0.24 : 0.18,
            });
          }
        }
      } else if (ev.type === 'hit') {
        const sx = simXToScreen(ev.x);
        const sy = simYToScreen(ev.y) - simZToScreen(ev.z) - 56;
        if (ev.target === 'player') {
          arcadeSound.playHit(false, true);
          this.feel.addTrauma(0.2);
          this.vfxEngine.spawnImpactBurst(sx, sy, 0xfb7185, 1.0, 0.22);
          this.hitFlares.push({ x: sx, y: sy, color: 0xfb7185, radius: 44, life: 0, maxLife: 0.18 });
          this.spawnFloatText(sx, sy, `-${ev.damage}`, '#fb7185', true);
          this.spawnSparks(sx, sy, 0xfb7185, 10);
        } else {
          const isMage = this.heroClass === 'mage';
          const isAssassin = this.heroClass === 'assassin';
          const isBlade = this.heroClass === 'blade';
          const isGunner = this.heroClass === 'gunner';
          this.dpsTracker.recordHit(ev.damage, ev.sourceSkill);
          arcadeSound.playHit(Boolean(ev.crit), Boolean(ev.crit || ev.armorBroken));
          if (ev.armorBroken || ev.tier === 'large') {
            this.feel.trigger(ev.tier);
          } else if (ev.crit) {
            this.feel.trigger('small');
          }
          if (isGunner) {
            // Authentic DNF Headshot fiery crimson-orange piercing exit-wound cone blasting out the back of hit enemy!
            const hitDir: 1 | -1 = ev.x >= this.run.player.x ? 1 : -1;
            this.vfxEngine.spawnExitBlast(sx, sy, hitDir, ev.crit ? 0.92 : 0.62, ev.crit ? 0xf43f5e : 0xff7a2f);
            if (ev.crit || ev.armorBroken || ev.sourceSkill === 'atk3' || ev.sourceSkill === 'wave_sword') {
              this.vfxEngine.spawnHeadshotReticle(sx, sy, ev.crit ? 0.56 : 0.44, ev.crit ? 0xf43f5e : 0xfde047, 0.28);
            }
          }
          const impactCol = ev.armorBroken
            ? 0xfacc15
            : isBlade
              ? ev.crit
                ? 0xf472b6
                : 0xe2e8f0
              : isAssassin
                ? ev.crit
                  ? 0x4ade80
                  : 0xf43f5e
                : isMage
                  ? ev.crit
                    ? 0xe879f9
                    : 0x38bdf8
                  : ev.crit
                    ? 0xfde047
                    : 0xf43f5e;
          this.vfxEngine.spawnImpactBurst(sx, sy, impactCol, ev.armorBroken ? 1.85 : ev.crit ? 1.35 : 0.85, ev.crit ? 0.28 : 0.18);
          this.vfxEngine.emitParticles({
            x: sx,
            y: sy,
            count: ev.armorBroken ? 22 : ev.crit ? 14 : 6,
            colors: [impactCol, 0xfef08a, 0xffffff],
            speedMax: ev.crit ? 280 : 190,
            texture: ev.crit ? 'vfx_star_burst' : 'vfx_soft_glow',
          });
          if (ev.armorBroken) {
            this.vfxEngine.spawnGroundCrack(sx, simYToScreen(ev.y), 0xfacc15, 1.2, 1.4);
          }
          this.hitFlares.push({
            x: sx,
            y: sy,
            color: impactCol,
            radius: ev.armorBroken ? 88 : ev.crit ? 72 : 44,
            life: 0,
            maxLife: ev.crit || ev.armorBroken ? 0.24 : 0.16,
          });
          if (ev.armorBroken) {
            arcadeSound.playArmorShatter();
            this.feel.triggerFlash(0.28);
            this.spawnFloatText(sx, sy - 28, '破盾!!', '#fde047', true);
          } else if (ev.counter) {
            arcadeSound.playCounterHit();
            this.vfxEngine.spawnImpactBurst(sx, sy, 0xfef08a, 1.55, 0.28);
            this.spawnFloatText(sx, sy - 28, 'COUNTER! 破招', '#fde047', true);
          } else if (ev.groggy) {
            this.spawnFloatText(sx, sy - 28, '破防爆发 +50%!', '#f472b6', true);
          } else if (ev.otg) {
            this.spawnFloatText(sx, sy - 24, '扫地追击!', '#fb923c', false);
          } else if (ev.airborne && ev.crit) {
            this.spawnFloatText(sx, sy - 24, '浮空连击!', '#67e8f9', false);
          }
          this.spawnFloatText(
            sx + (Math.random() - 0.5) * 24,
            sy,
            ev.crit ? `暴击 ${ev.damage}!` : `${ev.damage}`,
            ev.crit ? '#fde047' : isMage ? '#e0f2fe' : isAssassin ? '#fda4af' : '#ffffff',
            Boolean(ev.crit),
          );
        }
      } else if (ev.type === 'ailment_tick') {
        const sx = simXToScreen(ev.x);
        const sy = simYToScreen(ev.y) - 64;
        this.dpsTracker.recordHit(ev.damage, 'ailment');
        if (ev.kind === 'bleed_burst') {
          this.vfxEngine.spawnImpactBurst(sx, sy, 0xf43f5e, 1.45, 0.28);
          this.spawnFloatText(sx, sy - 20, `🩸 出血爆发 ${ev.damage}!!`, '#fb7185', true);
        } else if (ev.kind === 'burn_detonate') {
          this.vfxEngine.spawnImpactBurst(sx, sy, 0xf97316, 1.55, 0.3);
          this.spawnFloatText(sx, sy - 20, `🔥 灼烧引爆 ${ev.damage}!!`, '#fb923c', true);
        } else if (ev.kind === 'shock') {
          this.spawnFloatText(sx + 18, sy - 10, `⚡ 感电 +${ev.damage}`, '#fde047', false);
        } else if (ev.kind === 'bleed') {
          this.spawnFloatText(sx - 18, sy, `🩸 -${ev.damage}`, '#fda4af', false);
        } else {
          this.spawnFloatText(sx + 14, sy, `🔥 -${ev.damage}`, '#fdba74', false);
        }
      } else if (ev.type === 'void_orb_break') {
        const sx = simXToScreen(ev.x);
        const sy = simYToScreen(ev.y);
        arcadeSound.playEpicShine();
        this.feel.triggerFlash(0.4);
        this.feel.addTrauma(0.65);
        this.vfxEngine.spawnAdditiveBeam({ x: sx, y: sy + 4, angleDeg: -90, length: 560, thickness: 110, color: 0x38bdf8, maxLife: 0.56 });
        this.vfxEngine.emitParticles({ x: sx, y: sy - 42, count: 36, colors: [0x38bdf8, 0xe879f9, 0xfde047, 0xffffff], speedMax: 340, texture: 'vfx_star_burst' });
        if (ev.remainingOrbs === 0) {
          hudOverlay.showBanner('✦ 全部虚空能量核粉碎！使徒护盾瓦解 · 获得 15 秒 +18% 破防爆发增伤！');
        } else {
          hudOverlay.showBanner(`✦ 击碎虚空能量核！剩余 ${ev.remainingOrbs} 颗能量核待粉碎！`);
        }
      } else if (ev.type === 'pet_skill') {
        const sx = simXToScreen(ev.x);
        const sy = simYToScreen(ev.y);
        const pMeta = PET_META[ev.petId];
        arcadeSound.playSkill(true);
        this.feel.addTrauma(0.36);
        this.vfxEngine.spawnGroundMagicCircle({ x: sx, y: sy + 4, color: pMeta.glowHex, scale: 2.2, maxLife: 0.9, rotSpeed: 90 });
        this.vfxEngine.spawnImpactBurst(sx, sy - 42, pMeta.glowHex, 1.75, 0.36);
        this.vfxEngine.emitParticles({
          x: sx,
          y: sy - 40,
          count: 30,
          colors: [pMeta.glowHex, 0xfef08a, 0xffffff],
          speedMax: 320,
          texture: 'vfx_star_burst',
        });
        this.spawnFloatText(sx, sy - 108, `${pMeta.nameZh} · ${pMeta.skillNameZh}!`, pMeta.color, true);
      } else if (ev.type === 'ground_bounce') {
        const bx = simXToScreen(ev.x);
        const by = simYToScreen(ev.y);
        this.spawnFootstepDust(bx, by, 1, true);
        this.vfxEngine.spawnImpactBurst(bx, by - 4, 0xfde047, 0.72, 0.18);
      } else if (ev.type === 'pillar_shatter') {
        const sx = simXToScreen(ev.x);
        const sy = simYToScreen(ev.y);
        this.abyssPillarsBroken += 1;
        arcadeSound.playEpicShine();
        this.feel.triggerFlash(0.55);
        this.feel.addTrauma(0.85);
        this.feel.zoomBoost = Math.max(this.feel.zoomBoost, 0.09);
        this.vfxEngine.spawnGroundMagicCircle({ x: sx, y: sy + 6, color: 0xe879f9, scale: 3.2, maxLife: 1.8, rotSpeed: 70 });
        this.vfxEngine.spawnGroundCrack(sx, sy + 6, 0xfde047, 1.9, 2.2);
        this.vfxEngine.spawnAdditiveBeam({ x: sx, y: sy + 4, angleDeg: -90, length: 680, thickness: 145, color: 0xfde047, maxLife: 0.72 });
        this.vfxEngine.spawnAdditiveBeam({ x: sx, y: sy + 4, angleDeg: -90, length: 650, thickness: 95, color: 0xf43f5e, maxLife: 0.65 });
        this.vfxEngine.emitParticles({
          x: sx,
          y: sy - 42,
          count: 48,
          colors: [0xfde047, 0xf43f5e, 0xe879f9, 0xffffff],
          biasVy: -220,
          speedMax: 380,
          texture: 'vfx_star_burst',
        });
        hudOverlay.showBanner('🎉 深渊派对恶魔柱粉碎 · 史诗 / 神话闪光出货!!');
        this.unlockTitle('abyss_hunter');
      } else if (ev.type === 'raid_safezone_start') {
        const sx = simXToScreen(ev.x);
        const sy = simYToScreen(ev.y);
        arcadeSound.playRaidAlarm();
        this.feel.addTrauma(0.42);
        this.vfxEngine.spawnGroundMagicCircle({ x: sx, y: sy + 4, color: 0xfde047, scale: 2.3, maxLife: ev.delay, rotSpeed: 48 });
        hudOverlay.showBanner('⚠ 使徒释放【虚空湮灭】！3 秒内冲进金色圣光安全区！');
      } else if (ev.type === 'raid_safezone_resolve') {
        const sx = simXToScreen(ev.x);
        const sy = simYToScreen(ev.y);
        this.feel.triggerFlash(0.48);
        this.feel.addTrauma(0.78);
        this.vfxEngine.spawnAdditiveBeam({ x: sx, y: sy + 4, angleDeg: -90, length: 620, thickness: 130, color: ev.success ? 0xfde047 : 0xf43f5e, maxLife: 0.56 });
        if (ev.success) {
          arcadeSound.playEpicShine();
          this.spawnFloatText(sx, sy - 110, '✦ 机制规避成功 · 使徒 5 秒破防虚弱!!', '#fde047', true);
          hudOverlay.showBanner('✦ 机制完美规避！使徒进入 5 秒破防虚弱（+50% 易伤），全技能爆发输出！');
        } else {
          arcadeSound.playBossKo();
          this.spawnFloatText(sx, sy - 110, '⚠ 虚空湮灭重创!', '#fb7185', true);
          hudOverlay.showBanner('⚠ 未进入金色安全区，承受使徒【虚空湮灭】重创！');
        }
      } else if (ev.type === 'enemy_die') {
        const sx = simXToScreen(ev.x);
        const groundY = simYToScreen(ev.y);
        const sy = groundY - 48;
        this.spawnSparks(sx, sy, ev.isBoss ? 0xfacc15 : 0xc084fc, ev.isBoss ? 34 : 14);
        if (ev.isBoss) {
          arcadeSound.playBossKo();
          this.feel.triggerBossKo();
        }

        // Record Bounty Quest progress on every kill!
        const completedBounties = recordBountyKill(this.bounties, ev.enemyType, ev.isBoss, this.difficulty);
        if (completedBounties.length > 0) {
          hudOverlay.showBanner(`✦ 悬赏达成：【${completedBounties[0]}】可回城按 V 领奖！`);
          this.persistProgress();
        }

        if (ev.enemyKind === 'dummy') continue;
        // Real EXP + Gold + Glowing Sky-Beam Equipment & Material Drops (matched to active class & Tower floor!)
        const loot = rollMonsterLootDrop(ev.enemyKind, this.difficulty, Math.random, this.heroClass, this.activeTowerFloor);
        this.townGold += loot.gold;
        this.run.player.gold = this.townGold;
        this.spawnFloatText(sx, sy - 18, `+${loot.exp} EXP  +${loot.gold} G`, '#fef08a', false);

        const expRes = grantExperience(this.heroLevel, this.heroExp, this.statPoints, loot.exp);
        this.heroLevel = expRes.level;
        this.heroExp = expRes.exp;
        this.statPoints = expRes.statPoints;
        if (expRes.leveledUp > 0) {
          this.syncPlayerStatsToRun(true);
          arcadeSound.playPickup(true);
          this.feel.triggerFlash(0.24);
          hudOverlay.showBanner(`✦ 升级！Lv.${this.heroLevel} · 获得 +${expRes.leveledUp * 3} 点自由属性点（按 M/I 分配）`);
          this.persistProgress();
        }

        loot.equips.forEach((eq, idx) => {
          collectCodexFromItems(this.getEpicCodex(), [eq]);
          const offsetX = (idx - (loot.equips.length - 1) / 2) * 74 + (Math.random() - 0.5) * 24;
          this.spawnFloorEquipLoot(
            Phaser.Math.Clamp(sx + offsetX, 110, WORLD_W - 110),
            Phaser.Math.Clamp(groundY + (Math.random() - 0.5) * 24, 625, 910),
            eq,
          );
        });
        if (loot.material) {
          this.spawnFloorMaterialLoot(
            Phaser.Math.Clamp(sx + 46, 110, WORLD_W - 110),
            Phaser.Math.Clamp(groundY + 14, 625, 910),
            loot.material.key,
            loot.material.count,
          );
        }
      } else if (ev.type === 'pickup') {
        arcadeSound.playPickup(ev.kind === 'epic_blade');
        this.spawnFloatText(
          simXToScreen(this.run.player.x),
          simYToScreen(this.run.player.y) - 82,
          ev.labelZh,
          ev.kind === 'epic_blade' ? '#fde047' : ev.kind === 'potion' ? '#4ade80' : '#fcd34d',
          ev.kind === 'epic_blade',
        );
      } else if (ev.type === 'starfall_proc') {
        this.dpsTracker.recordHit(ev.damage, 'starfall');
        const sx = simXToScreen(ev.x);
        const sy = simYToScreen(ev.y) - 48;
        this.slashes.push({ x: sx, y: sy, facing: 1, vfx: 'starfall_bolt', life: 0, maxLife: 0.36 });
        this.spawnFloatText(sx, sy - 34, `✦ 星辉落雷 ${ev.damage}!`, '#67e8f9', true);
      } else if (ev.type === 'lifesteal') {
        const sx = simXToScreen(ev.x);
        const sy = simYToScreen(ev.y) - 94;
        this.spawnFloatText(sx, sy, `+${ev.amount} 吸血`, '#4ade80', false);
      } else if (ev.type === 'boon_burst') {
        const sx = simXToScreen(ev.x);
        const sy = simYToScreen(ev.y) - 36;
        const isFlame = ev.kind === 'flame_explode';
        arcadeSound.playSkill(false);
        this.feel.trigger('small');
        this.spawnSparks(sx, sy, isFlame ? 0xf97316 : 0x38bdf8, 16);
        this.spawnFloatText(
          sx,
          sy - 28,
          isFlame ? `🔥 烈焰爆破 ${ev.damage}!` : `⚡ 雷光余震 ${ev.damage}!`,
          isFlame ? '#fb923c' : '#38bdf8',
          true,
        );
      } else if (ev.type === 'jump') {
        arcadeSound.playJump();
      }
    }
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

    // DNF 3x3 Grid Dungeon 4-way glowing doorways (open once current cell is cleared!)
    if (this.gridMap && this.run.portalOpen) {
      const curCell = getCurrentGridCell(this.gridMap);
      const pulse = 1 + Math.sin(this.animClock * 7) * 0.1;
      const doorPos: Record<GridDir, { sx: number; sy: number; rx: number; ry: number }> = {
        E: { sx: simXToScreen(975), sy: simYToScreen(266), rx: 44, ry: 88 },
        W: { sx: simXToScreen(45), sy: simYToScreen(266), rx: 44, ry: 88 },
        N: { sx: simXToScreen(510), sy: simYToScreen(208), rx: 92, ry: 30 },
        S: { sx: simXToScreen(510), sy: simYToScreen(322), rx: 92, ry: 30 },
      };
      for (const dir of ['N', 'S', 'W', 'E'] as GridDir[]) {
        if (!curCell.exits[dir]) continue;
        const nb = getNeighborCell(this.gridMap, curCell.col, curCell.row, dir);
        const col =
          nb?.kind === 'boss'
            ? 0xef4444
            : nb?.kind === 'treasure'
              ? 0xfacc15
              : nb?.kind === 'fountain'
                ? 0x22c55e
                : nb?.kind === 'abyss'
                  ? 0xa855f7
                  : 0x38bdf8;
        const dp = doorPos[dir];
        g.fillStyle(col, 0.24);
        g.fillEllipse(dp.sx, dp.sy, dp.rx * 2 * pulse, dp.ry * 2 * pulse);
        g.lineStyle(4, col, 0.95);
        g.strokeEllipse(dp.sx, dp.sy, dp.rx * 2 * pulse, dp.ry * 2 * pulse);
        g.lineStyle(2, 0xffffff, 0.78);
        g.strokeEllipse(dp.sx, dp.sy, dp.rx * 1.25 * pulse, dp.ry * 1.25 * pulse);
      }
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

      const baseScale =
        e.type === 'boss_apostle' || e.type === 'boss_frost_queen' || e.type === 'boss_seraphim'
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
        this.spawnAfterimage(
          ex,
          ey - ez,
          chargeTex,
          e.facing > 0,
          baseScale,
          baseScale,
          chargeTint,
          Math.round(ey) - 3,
          0.45,
          0.22,
        );
      }

      const hoverOffset = e.kind === 'boss' && e.state !== 'attack' && e.state !== 'dead' ? Math.sin(this.animClock * 3.5) * 6 : 0;
      const eBreath = e.state === 'run' || e.state === 'attack' ? 1 : 1 + Math.sin(this.animClock * 2.6 + e.uid) * 0.012;
      const hurtLean = e.state === 'hurt' ? (e.facing > 0 ? -9 : 9) : 0;

      spr
        .setPosition(Math.round(ex), Math.round(ey - ez - hoverOffset))
        .setFlipX(e.facing > 0)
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
    this.vfxEngine?.update(dt);
    const v = this.vfxLayer;
    v.clear();
    this.renderDustPuffs(dt, v);

    for (const pr of this.run.projectiles) {
      const x = simXToScreen(pr.x);
      const y = simYToScreen(pr.y) - simZToScreen(pr.z);
      const dir = pr.vx >= 0 ? 1 : -1;
      if (pr.style === 'crimson_wave') {
        // Imperial Female Swordsman J: Radiant Rose-Crimson & Imperial Gold Crescent Wave!
        v.fillStyle(0xf43f5e, 0.28);
        v.fillEllipse(x - dir * 16, y, 88, 96);
        v.lineStyle(10, 0xfb7185, 0.92);
        v.beginPath();
        v.arc(x - dir * 18, y, 48, dir > 0 ? -1.2 : Math.PI - 1.2, dir > 0 ? 1.2 : Math.PI + 1.2, false);
        v.strokePath();
        v.lineStyle(4.5, 0xfef08a, 0.98);
        v.beginPath();
        v.arc(x - dir * 14, y, 44, dir > 0 ? -1.05 : Math.PI - 1.05, dir > 0 ? 1.05 : Math.PI + 1.05, false);
        v.strokePath();
      } else if (pr.style === 'dark_wave') {
        v.fillStyle(0x38bdf8, 0.3);
        v.fillEllipse(x - dir * 14, y, 76, 86);
        v.lineStyle(8, 0x67e8f9, 0.95);
        v.beginPath();
        v.arc(x - dir * 16, y, 42, dir > 0 ? -1.15 : Math.PI - 1.15, dir > 0 ? 1.15 : Math.PI + 1.15, false);
        v.strokePath();
        v.lineStyle(3, 0xffffff, 1);
        v.beginPath();
        v.arc(x - dir * 12, y, 38, dir > 0 ? -0.9 : Math.PI - 0.9, dir > 0 ? 0.9 : Math.PI + 0.9, false);
        v.strokePath();
      } else if (pr.style === 'arcane_bolt') {
        // Radiant spinning Starlight Comet + multi-layer cyan/violet plasma tail + orbiting magic motes!
        const spin = this.animClock * 16 + pr.uid;
        // Layered comet wake
        v.fillStyle(0x6366f1, 0.24);
        v.fillEllipse(x - dir * 42, y, 108, 34);
        v.fillStyle(0x38bdf8, 0.45);
        v.fillEllipse(x - dir * 28, y, 76, 22);
        v.fillStyle(0xe879f9, 0.72);
        v.fillEllipse(x - dir * 16, y, 48, 12);
        // Outer halo ring
        v.lineStyle(2.5, 0x67e8f9, 0.9);
        v.strokeCircle(x, y, 22 + Math.sin(spin) * 3);
        // Spinning 4-point arcane star core
        const rOut = 24;
        v.lineStyle(4, 0xfef08a, 0.95);
        v.beginPath();
        for (let k = 0; k < 4; k++) {
          const ang = spin + (k * Math.PI) / 2;
          v.moveTo(x, y);
          v.lineTo(x + Math.cos(ang) * rOut, y + Math.sin(ang) * rOut);
        }
        v.strokePath();
        // Blinding core + orbiting crystals
        v.fillStyle(0xffffff, 1);
        v.fillCircle(x, y, 10);
        for (let k = 0; k < 3; k++) {
          const ang = -spin * 1.3 + (k * Math.PI * 2) / 3;
          v.fillStyle(k === 0 ? 0xfde047 : 0x67e8f9, 0.92);
          v.fillCircle(x - dir * 10 + Math.cos(ang) * 24, y + Math.sin(ang) * 18, 3.5);
        }
      } else if (pr.style === 'lightning_chain') {
        // Sleek Celestial Thunder Lance & Plasma Comet (replaces chunky polyline!)
        const pulse = Math.sin(this.animClock * 36 + pr.uid) * 4;
        // Soft sapphire-violet plasma wake
        v.fillStyle(0x2563eb, 0.24);
        v.fillEllipse(x - dir * 56, y, 170, 36 + pulse);
        v.fillStyle(0x38bdf8, 0.48);
        v.fillEllipse(x - dir * 36, y, 126, 20);
        // Tapered radiant lance core
        v.fillStyle(0xffffff, 0.98);
        v.beginPath();
        v.moveTo(x + dir * 34, y);
        v.lineTo(x - dir * 18, y - 9);
        v.lineTo(x - dir * 110, y);
        v.lineTo(x - dir * 18, y + 9);
        v.closePath();
        v.fillPath();
        // Delicate twin high-voltage crackling plasma tendrils coiling around the spear
        for (const sign of [-1, 1]) {
          v.lineStyle(2.2, sign > 0 ? 0xe0f2fe : 0xc084fc, 0.92);
          v.beginPath();
          for (let k = 0; k <= 8; k++) {
            const frac = k / 8;
            const lx = x + dir * 24 - dir * frac * 128;
            const ly =
              y +
              sign *
                (Math.sin(frac * Math.PI * 3 - this.animClock * 28 + pr.uid) * (12 * (1 - frac * 0.4)) +
                  Math.cos(k * 2.7 + this.animClock * 40) * 4);
            if (k === 0) v.moveTo(lx, ly);
            else v.lineTo(lx, ly);
          }
          v.strokePath();
        }
        // Crisp starlight shock halo at the spear tip
        v.lineStyle(2.5, 0x67e8f9, 0.9);
        v.strokeEllipse(x + dir * 6, y, 14, 38 + pulse);
        v.fillStyle(0xfef08a, 0.95);
        v.fillCircle(x + dir * 16, y, 6);
      } else if (pr.style === 'star_beam') {
        // Colossal Fiery Solar Plasma Wave riding the Star Cannon!
        const pulse = Math.sin(this.animClock * 28) * 6;
        v.fillStyle(0xe11d48, 0.28);
        v.fillEllipse(x - dir * 70, y, 270, 94 + pulse);
        v.fillStyle(0xf97316, 0.48);
        v.fillEllipse(x - dir * 56, y, 230, 62 + pulse * 0.6);
        v.fillStyle(0xfde047, 0.85);
        v.fillEllipse(x - dir * 42, y, 195, 34);
        v.fillStyle(0xffffff, 1);
        v.fillEllipse(x - dir * 30, y, 165, 16);
        // Energy shock rings around the plasma head
        v.lineStyle(4, 0xfef08a, 0.9);
        v.strokeEllipse(x + dir * 12, y, 26, 78 + pulse);
        v.lineStyle(3, 0xe879f9, 0.8);
        v.strokeEllipse(x - dir * 38, y, 20, 62);
      } else if (pr.style === 'silver_bullet') {
        // Rendered with crisp WebGL additive vfx_bullet_comet sprite below!
      } else if (pr.style === 'venom_dart') {
        // Spinning Assassin Emerald Venom Shuriken / Dagger with toxic green trail!
        const spin = this.animClock * 24 + pr.uid;
        v.fillStyle(0x16a34a, 0.34);
        v.fillEllipse(x - dir * 34, y, 88, 20);
        v.fillStyle(0x4ade80, 0.72);
        v.fillEllipse(x - dir * 18, y, 54, 10);
        v.lineStyle(4, 0x22c55e, 1);
        v.beginPath();
        for (let k = 0; k < 4; k++) {
          const ang = spin + (k * Math.PI) / 2;
          v.moveTo(x, y);
          v.lineTo(x + Math.cos(ang) * 20, y + Math.sin(ang) * 20);
        }
        v.strokePath();
        v.fillStyle(0xf0fdf4, 1);
        v.fillCircle(x, y, 6);
      } else if (pr.style === 'frost_lance') {
        // Frostmoon Queen Freya: Piercing Sapphire-Cyan Crystalline Ice Lance!
        v.fillStyle(0x0284c7, 0.34);
        v.fillEllipse(x - dir * 32, y, 118, 26);
        v.fillStyle(0x67e8f9, 0.85);
        v.beginPath();
        v.moveTo(x + dir * 38, y);
        v.lineTo(x - dir * 24, y - 11);
        v.lineTo(x - dir * 56, y);
        v.lineTo(x - dir * 24, y + 11);
        v.closePath();
        v.fillPath();
        v.fillStyle(0xffffff, 1);
        v.fillEllipse(x + dir * 6, y, 42, 7);
      } else if (pr.style === 'seraph_feather') {
        // Fallen Seraphim: Golden-Violet Radiant Razor Wing Feather!
        v.fillStyle(0x9333ea, 0.32);
        v.fillEllipse(x - dir * 28, y, 96, 22);
        v.fillStyle(0xfde047, 0.92);
        v.beginPath();
        v.moveTo(x + dir * 32, y);
        v.lineTo(x - dir * 14, y - 9);
        v.lineTo(x - dir * 44, y);
        v.lineTo(x - dir * 14, y + 9);
        v.closePath();
        v.fillPath();
        v.lineStyle(2, 0xc084fc, 0.95);
        v.strokeEllipse(x - dir * 6, y, 44, 12);
      } else {
        v.lineStyle(4, 0xd946ef, 0.95);
        v.beginPath();
        v.moveTo(x - dir * 24, y);
        v.lineTo(x + dir * 18, y);
        v.strokePath();
      }
    }

    // Sync real WebGL additive vfx_bullet_comet sprites for every live silver_bullet projectile!
    const liveBulletIds = new Set<number>();
    for (const pr of this.run.projectiles) {
      if (pr.style !== 'silver_bullet') continue;
      liveBulletIds.add(pr.uid);
      const bx = simXToScreen(pr.x);
      const by = simYToScreen(pr.y) - simZToScreen(pr.z) - 44;
      const bdir = pr.vx >= 0 ? 1 : -1;
      let spr = this.bulletSprites.get(pr.uid);
      if (!spr) {
        spr = this.add
          .image(bx, by, 'vfx_bullet_comet')
          .setOrigin(0.84, 0.5)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(922);
        this.bulletSprites.set(pr.uid, spr);
      }
      spr.setPosition(bx, by);
      spr.setFlipX(bdir < 0);
      const isHeavyShot = pr.piercing || pr.launchVz > 0;
      spr.setScale(isHeavyShot ? 0.86 : 0.68, isHeavyShot ? 0.62 : 0.46);
    }
    for (const [uid, spr] of this.bulletSprites.entries()) {
      if (!liveBulletIds.has(uid)) {
        spr.destroy();
        this.bulletSprites.delete(uid);
      }
    }

    const nextSlashes: SlashEffect[] = [];
    for (const s of this.slashes) {
      s.life += dt;
      if (s.life >= s.maxLife) continue;
      const t = s.life / s.maxLife;
      const a = 1 - t;
      const dir = s.facing;

      if (s.vfx === 'gunner_wild_shot') {
        // Authentic DNF Wild Shot (乱射): Blazing 360° white-gold-orange explosive gunfire dome + translucent cyan shockwave wind cones!
        const pulse = Math.sin(t * Math.PI);
        v.fillStyle(0xf97316, pulse * 0.24);
        v.fillCircle(s.x, s.y, 130 + t * 55);
        v.fillStyle(0xfef08a, pulse * 0.32);
        v.fillCircle(s.x, s.y, 78 + t * 28);
        v.lineStyle(5, 0x38bdf8, pulse * 0.82);
        v.strokeEllipse(s.x, s.y, 260 + t * 110, 96 + t * 34);
        v.lineStyle(3.5, 0xfef08a, pulse * 0.9);
        v.strokeEllipse(s.x, s.y, 190 + t * 80, 145 + t * 44);
        // Rapid flashing gunfire radial star spikes
        for (let i = 0; i < 10; i++) {
          const ang = (i * Math.PI * 2) / 10 + t * 14;
          const r1 = 36 + ((i * 23) % 30);
          const r2 = 148 + ((i * 37) % 60) * pulse;
          v.lineStyle(3.5, i % 2 === 0 ? 0xffffff : 0xfde047, pulse * 0.85);
          v.beginPath();
          v.moveTo(s.x + Math.cos(ang) * r1, s.y + Math.sin(ang) * r1 * 0.55);
          v.lineTo(s.x + Math.cos(ang) * r2, s.y + Math.sin(ang) * r2 * 0.55);
          v.strokePath();
        }
      } else if (s.vfx === 'gunner_scud_genocide') {
        // Authentic DNF Scud Genocide (疯狂屠戮): Dark crimson-indigo sky spotlight + fiery bullet-rain shockwaves!
        const skyA = Math.sin(Math.min(1, t) * Math.PI) * 0.44;
        v.fillStyle(0x1b070e, skyA);
        v.fillRect(0, 0, WORLD_W, WORLD_H);
        v.lineStyle(4, 0xf97316, a * 0.85);
        v.strokeEllipse(s.x, s.y + 58, 440 + t * 120, 148 + t * 32);
        v.lineStyle(3, 0xfde047, a * 0.9);
        v.strokeEllipse(s.x, s.y + 58, 300 + t * 90, 98 + t * 24);
      } else if (s.vfx === 'gunner_seventh_flow') {
        // Authentic DNF Seventh Flow (第七翼动 · 掠天之翼): Dark teal flash-freeze + 7 electric cyan-teal & white speed-ribbons tearing the screen!
        const skyA = Math.sin(Math.min(1, t) * Math.PI) * 0.52;
        v.fillStyle(0x04121f, skyA);
        v.fillRect(0, 0, WORLD_W, WORLD_H);
        for (let i = 0; i < 7; i++) {
          const delay = i * 0.08;
          const lt = Math.min(1, Math.max(0, (t - delay) / 0.28));
          if (lt <= 0) continue;
          const la = (1 - lt * 0.62) * a;
          const y0 = s.y - 120 + i * 34;
          const x0 = s.x - 420;
          const x1 = s.x + 420;
          const slope = (i % 2 === 0 ? 1 : -1) * (65 + (i % 3) * 28);
          v.lineStyle(18 * (1 - lt * 0.45), i === 6 ? 0xfde047 : i % 2 === 0 ? 0x06b6d4 : 0xf43f5e, la * 0.42);
          v.beginPath();
          v.moveTo(x0, y0 - slope);
          v.lineTo(x1, y0 + slope);
          v.strokePath();
          v.lineStyle(5, 0xffffff, la * 0.96);
          v.beginPath();
          v.moveTo(x0, y0 - slope);
          v.lineTo(x1, y0 + slope);
          v.strokePath();
        }
      } else if (s.vfx === 'blade_neo_sakura') {
        // Sword Empress 2nd Awakening Overlay: Deep Sakura-Violet Night Sky + Radiant Aurora X-Ribbon + Twin Pink Ground Rings!
        const skyA = Math.sin(Math.min(1, t) * Math.PI) * 0.5;
        v.fillStyle(0x1f071c, skyA);
        v.fillRect(0, 0, WORLD_W, WORLD_H);
        v.lineStyle(5, 0xf472b6, a * 0.88);
        v.strokeEllipse(s.x, s.y + 66, 480 + t * 140, 165 + t * 36);
        v.lineStyle(3, 0xe2e8f0, a * 0.92);
        v.strokeEllipse(s.x, s.y + 66, 340 + t * 90, 114 + t * 24);
        if (t > 0.45) {
          const ft = Math.min(1, (t - 0.45) / 0.35);
          const fa = (1 - ft * 0.55) * a;
          v.lineStyle(22 * (1 - ft * 0.4), 0xf472b6, fa * 0.45);
          v.beginPath();
          v.moveTo(s.x - 460, s.y - 210);
          v.lineTo(s.x + 460, s.y + 180);
          v.moveTo(s.x + 460, s.y - 210);
          v.lineTo(s.x - 460, s.y + 180);
          v.strokePath();
          v.lineStyle(5, 0xffffff, fa * 0.96);
          v.beginPath();
          v.moveTo(s.x - 440, s.y - 200);
          v.lineTo(s.x + 440, s.y + 170);
          v.moveTo(s.x + 440, s.y - 200);
          v.lineTo(s.x - 440, s.y + 170);
          v.strokePath();
        }
      } else if (s.vfx === 'mage_neo_galaxy') {
        // Astral Mage 2nd Awakening Overlay: Deep Cosmic Nebula Sky + Orbiting Starlight Rings + Gravitational Pull Lines!
        const skyA = Math.sin(Math.min(1, t) * Math.PI) * 0.54;
        v.fillStyle(0x09051f, skyA);
        v.fillRect(0, 0, WORLD_W, WORLD_H);
        const coreY = s.y - 42;
        v.fillStyle(0x7c3aed, a * 0.25);
        v.fillCircle(s.x, coreY, 175 + t * 48);
        v.lineStyle(4.5, 0x38bdf8, a * 0.85);
        v.strokeEllipse(s.x, coreY, 440 + t * 95, 160 + t * 34);
        v.lineStyle(3.5, 0xfde047, a * 0.88);
        v.strokeEllipse(s.x, coreY, 320 + t * 70, 250 + t * 42);
        for (let i = 0; i < 12; i++) {
          const ang = this.animClock * 3.5 + (i * Math.PI * 2) / 12;
          const r1 = 68;
          const r2 = 240 + Math.sin(t * 9 + i) * 32;
          v.lineStyle(2.5, i % 2 === 0 ? 0xc084fc : 0x38bdf8, a * 0.72);
          v.beginPath();
          v.moveTo(s.x + Math.cos(ang) * r1, coreY + Math.sin(ang) * r1 * 0.6);
          v.lineTo(s.x + Math.cos(ang) * r2, coreY + Math.sin(ang) * r2 * 0.6);
          v.strokePath();
        }
      } else if (s.vfx === 'assassin_neo_eclipse') {
        // Shadow Assassin 2nd Awakening Overlay: Crimson Total Bloodmoon Eclipse + 12 Shadow-Execution Threads!
        const skyA = Math.sin(Math.min(1, t) * Math.PI) * 0.54;
        v.fillStyle(0x1a030a, skyA);
        v.fillRect(0, 0, WORLD_W, WORLD_H);
        const moonY = s.y - 102;
        const moonR = 128 + t * 26;
        v.fillStyle(0xe11d48, a * 0.56);
        v.fillCircle(s.x, moonY, moonR);
        // Dark eclipse core inside the bloodmoon
        v.fillStyle(0x090206, a * 0.85);
        v.fillCircle(s.x + 10, moonY - 4, moonR * 0.78);
        v.lineStyle(5, 0xfda4af, a * 0.92);
        v.strokeCircle(s.x, moonY, moonR);
        v.lineStyle(4, 0x4ade80, a * 0.85);
        v.strokeEllipse(s.x, s.y + 64, 460 + t * 110, 154 + t * 30);
      } else if (s.vfx === 'knight_neo_judgement') {
        // Silver Paladin 2nd Awakening Overlay: Radiant Golden Heaven-Rays + 3 Expanding Sacred Shockwave Rings!
        const skyA = Math.sin(Math.min(1, t) * Math.PI) * 0.44;
        v.fillStyle(0x1c1404, skyA);
        v.fillRect(0, 0, WORLD_W, WORLD_H);
        // Descending heaven light pillar shaft
        v.fillStyle(0xfef08a, a * 0.2);
        v.fillRect(s.x - 140, 0, 280, WORLD_H);
        v.fillStyle(0xffffff, a * 0.14);
        v.fillRect(s.x - 58, 0, 116, WORLD_H);
        // 3 Staggered Expanding Golden Shockwave Rings on ground!
        for (let rIdx = 0; rIdx < 3; rIdx++) {
          const rt = Math.min(1, Math.max(0, (t - 0.12 - rIdx * 0.14) / 0.55));
          if (rt <= 0) continue;
          const ra = (1 - rt) * a;
          v.lineStyle(8 - rIdx * 1.5, rIdx === 1 ? 0x38bdf8 : 0xfde047, ra * 0.92);
          v.strokeEllipse(s.x, s.y + 66, 180 + rt * 580, 62 + rt * 195);
        }
      } else if (s.vfx === 'assassin_thousand_blades') {
        // Assassin L 觉醒·千影绝杀: Blood-Moon Crimson Sky + 16 Full-Screen Crisscrossing Crimson & Venom Execution Lines!
        const cx = s.x + dir * 120;
        const cy = s.y - 10;
        const skyA = Math.sin(Math.min(1, t) * Math.PI) * 0.48;
        v.fillStyle(0x1f040b, skyA);
        v.fillRect(0, 0, WORLD_W, WORLD_H);
        // Giant glowing Blood Moon silhouette behind the execution zone
        const moonR = 118 + t * 24;
        v.fillStyle(0x9f1239, a * 0.34);
        v.fillCircle(cx, cy - 88, moonR * 1.25);
        v.fillStyle(0xe11d48, a * 0.52);
        v.fillCircle(cx, cy - 88, moonR);
        v.lineStyle(4, 0xfda4af, a * 0.85);
        v.strokeCircle(cx, cy - 88, moonR);
        // Ground crimson shadow seal
        v.lineStyle(5, 0xf43f5e, a * 0.92);
        v.strokeEllipse(cx, s.y + 56, 460 + t * 80, 160 + t * 26);
        v.lineStyle(3, 0x4ade80, a * 0.88);
        v.strokeEllipse(cx, s.y + 56, 360 + t * 50, 122 + t * 18);
        // 16 razor-sharp crisscrossing crimson & emerald-venom assassination blade lines!
        for (let i = 0; i < 16; i++) {
          const delay = i * 0.032;
          const lt = Math.min(1, Math.max(0, (t - delay) / 0.36));
          if (lt <= 0) continue;
          const la = (1 - lt * 0.65) * a;
          const ang = ((i * 37) % 180) * (Math.PI / 180) - Math.PI / 2;
          const ox = cx + Math.cos(i * 1.9) * 165;
          const oy = cy + Math.sin(i * 2.3) * 65;
          const halfLen = 210 * Math.min(1, lt * 3.5);
          const col = i % 3 === 0 ? 0x4ade80 : 0xf43f5e;
          v.lineStyle(i % 4 === 0 ? 11 : 7, col, la * 0.72);
          v.beginPath();
          v.moveTo(ox - Math.cos(ang) * halfLen, oy - Math.sin(ang) * halfLen);
          v.lineTo(ox + Math.cos(ang) * halfLen, oy + Math.sin(ang) * halfLen);
          v.strokePath();
          v.lineStyle(2.5, 0xffffff, la);
          v.beginPath();
          v.moveTo(ox - Math.cos(ang) * halfLen * 0.9, oy - Math.sin(ang) * halfLen * 0.9);
          v.lineTo(ox + Math.cos(ang) * halfLen * 0.9, oy + Math.sin(ang) * halfLen * 0.9);
          v.strokePath();
        }
      } else if (s.vfx === 'assassin_shadow_clones') {
        // Assassin K 暗影分身斩: 3 Phantom Crimson-Gold Intersecting X-Slashes across 280px!
        for (let c = 0; c < 3; c++) {
          const cx = s.x + dir * (78 + c * 74);
          const cy = s.y + (c === 1 ? -14 : 10);
          const r = 74 + t * 28;
          v.fillStyle(0x18181b, a * 0.35);
          v.fillEllipse(cx, cy, 44, 110);
          v.lineStyle(9, c === 1 ? 0x4ade80 : 0xf43f5e, a * 0.92);
          v.beginPath();
          v.moveTo(cx - r, cy - r * 0.72);
          v.lineTo(cx + r, cy + r * 0.72);
          v.moveTo(cx + r, cy - r * 0.72);
          v.lineTo(cx - r, cy + r * 0.72);
          v.strokePath();
          v.lineStyle(3, 0xffffff, a);
          v.beginPath();
          v.moveTo(cx - r * 0.85, cy - r * 0.6);
          v.lineTo(cx + r * 0.85, cy + r * 0.6);
          v.moveTo(cx + r * 0.85, cy - r * 0.6);
          v.lineTo(cx - r * 0.85, cy + r * 0.6);
          v.strokePath();
        }
      } else if (s.vfx === 'assassin_venom_storm') {
        // Assassin J 翠毒旋风刃: Swirling Emerald Poison Cyclone + 6 Orbiting Venom Shurikens!
        const gy = s.y + 42;
        const r = 82 + t * 145;
        v.fillStyle(0x15803d, a * 0.25);
        v.fillEllipse(s.x, gy, r * 2.1, r * 0.78);
        v.lineStyle(7, 0x22c55e, a * 0.95);
        v.strokeEllipse(s.x, gy, r * 2.05, r * 0.76);
        v.lineStyle(3.5, 0x86efac, a);
        v.strokeEllipse(s.x, gy, r * 1.45, r * 0.54);
        for (let i = 0; i < 6; i++) {
          const ang = this.animClock * 16 + (i * Math.PI * 2) / 6;
          const bx = s.x + Math.cos(ang) * r * 0.85;
          const by = s.y + Math.sin(ang) * r * 0.34;
          v.lineStyle(4, 0x4ade80, a);
          v.beginPath();
          v.moveTo(bx - 16, by);
          v.lineTo(bx + 16, by);
          v.moveTo(bx, by - 16);
          v.lineTo(bx, by + 16);
          v.strokePath();
        }
      } else if (s.vfx === 'assassin_backstab' || s.vfx === 'assassin_cross_slash') {
        // Assassin H 瞬影背刺 / Heavy Dual-Blade Cross Slash: Razor Scarlet & Venom X-Cut!
        const isBack = s.vfx === 'assassin_backstab';
        const cx = s.x + dir * (isBack ? 28 : 42);
        const cy = s.y;
        const r = (isBack ? 98 : 72) * (0.75 + t * 0.38);
        if (isBack) {
          v.fillStyle(0x881337, a * 0.32);
          v.fillCircle(cx, cy, r * 0.85);
        }
        v.lineStyle(10, 0xf43f5e, a);
        v.beginPath();
        v.moveTo(cx - r, cy - r * 0.65);
        v.lineTo(cx + r, cy + r * 0.65);
        v.strokePath();
        v.lineStyle(8, 0x4ade80, a * 0.92);
        v.beginPath();
        v.moveTo(cx + r, cy - r * 0.65);
        v.lineTo(cx - r, cy + r * 0.65);
        v.strokePath();
        v.lineStyle(3, 0xffffff, a);
        v.beginPath();
        v.moveTo(cx - r * 0.85, cy - r * 0.55);
        v.lineTo(cx + r * 0.85, cy + r * 0.55);
        v.moveTo(cx + r * 0.85, cy - r * 0.55);
        v.lineTo(cx - r * 0.85, cy + r * 0.55);
        v.strokePath();
      } else if (s.vfx === 'tempest_domain') {
        // Dramatic Awakening Dark-Moon Sword Storm: 8 orbiting blades + sky pillars!
        v.lineStyle(6, 0xe879f9, a * 0.95);
        v.strokeEllipse(s.x, s.y + 62, 400 + t * 90, 156 + t * 24);
        v.lineStyle(3, 0xfde047, a * 0.9);
        v.strokeEllipse(s.x, s.y + 62, 320 + t * 50, 120 + t * 14);
        v.fillStyle(0x581c87, a * 0.28);
        v.fillEllipse(s.x, s.y + 62, 380, 148);
        for (let i = 0; i < 8; i++) {
          const ang = this.animClock * 13 + (Math.PI * 2 * i) / 8;
          const bx = s.x + Math.cos(ang) * (155 + Math.sin(t * 10 + i) * 18);
          const by = s.y + 42 + Math.sin(ang) * 56;
          // Sky sword beam
          v.fillStyle(i % 2 === 0 ? 0xfde047 : 0xe879f9, a * 0.25);
          v.fillRect(bx - 6, by - 160, 12, 175);
          // Flashing blade cross
          v.lineStyle(6, i % 2 === 0 ? 0xfbbf24 : 0xf43f5e, a);
          v.beginPath();
          v.moveTo(bx - 30, by - 40);
          v.lineTo(bx + 30, by + 40);
          v.strokePath();
          v.lineStyle(2.5, 0xffffff, a);
          v.beginPath();
          v.moveTo(bx - 22, by - 30);
          v.lineTo(bx + 22, by + 30);
          v.strokePath();
        }
      } else if (s.vfx === 'mage_cast_circle' || s.vfx === 'mage_cast_heavy') {
        // Mage U / Left-Click Arcane Casting Sigil: Rotating starlight magic circle in front of staff!
        const isHeavy = s.vfx === 'mage_cast_heavy';
        const cx = s.x + dir * 44;
        const cy = s.y - 6;
        const r = (isHeavy ? 46 : 32) * (0.65 + t * 0.55);
        const rot = this.animClock * 9;
        v.fillStyle(isHeavy ? 0xc084fc : 0x38bdf8, a * 0.25);
        v.fillEllipse(cx, cy, r * 0.65, r * 2.1);
        v.lineStyle(isHeavy ? 4.5 : 3, isHeavy ? 0xe879f9 : 0x67e8f9, a);
        v.strokeEllipse(cx, cy, r * 0.62, r * 2.0);
        v.lineStyle(2, 0xfef08a, a * 0.95);
        v.strokeEllipse(cx, cy, r * 0.38, r * 1.35);
        // 4-point burst flash at center of casting ring
        const fl = (isHeavy ? 34 : 22) * (1 - t * 0.4);
        v.lineStyle(3, 0xffffff, a);
        v.beginPath();
        v.moveTo(cx - fl * 0.5, cy);
        v.lineTo(cx + fl * 1.2 * dir, cy);
        v.moveTo(cx, cy - fl);
        v.lineTo(cx, cy + fl);
        v.strokePath();
        // Orbiting rune nodes
        for (let i = 0; i < (isHeavy ? 6 : 4); i++) {
          const ang = rot + (i * Math.PI * 2) / (isHeavy ? 6 : 4);
          v.fillStyle(0xfde047, a);
          v.fillCircle(cx + Math.cos(ang) * r * 0.32, cy + Math.sin(ang) * r, isHeavy ? 3.8 : 2.8);
        }
      } else if (s.vfx === 'mage_star_pillar') {
        // Mage I 升空星爆: Rotating Sapphire-Gold Ground Mandala + Twin-Helix Sky Starlight Vortex Pillar!
        const gy = s.y + 42;
        const ringR = 115 + t * 48;
        const beamW = (1 - t * 0.35) * 66;
        // Ground rune mandala
        v.fillStyle(0x1d4ed8, a * 0.34);
        v.fillEllipse(s.x, gy, ringR * 2, ringR * 0.72);
        v.lineStyle(5, 0x38bdf8, a);
        v.strokeEllipse(s.x, gy, ringR * 2, ringR * 0.72);
        v.lineStyle(3, 0xfde047, a * 0.95);
        v.strokeEllipse(s.x, gy, ringR * 1.45, ringR * 0.52);
        // 6-point star on ground
        v.lineStyle(2.5, 0xe0f2fe, a * 0.85);
        for (let i = 0; i < 6; i++) {
          const a1 = this.animClock * 4 + (i * Math.PI) / 3;
          const a2 = a1 + (Math.PI * 2) / 3;
          v.beginPath();
          v.moveTo(s.x + Math.cos(a1) * ringR * 0.92, gy + Math.sin(a1) * ringR * 0.33);
          v.lineTo(s.x + Math.cos(a2) * ringR * 0.92, gy + Math.sin(a2) * ringR * 0.33);
          v.strokePath();
        }
        // Sky-piercing layered vortex beam
        v.fillStyle(0x38bdf8, a * 0.35);
        v.fillRect(s.x - beamW, gy - 440, beamW * 2, 446);
        v.fillStyle(0xc084fc, a * 0.45);
        v.fillRect(s.x - beamW * 0.58, gy - 440, beamW * 1.16, 446);
        v.fillStyle(0xffffff, a * 0.96);
        v.fillRect(s.x - beamW * 0.22, gy - 440, beamW * 0.44, 444);
        // Twin-helix energy ribbons spiraling skyward!
        for (const phase of [0, Math.PI]) {
          v.lineStyle(5, phase === 0 ? 0xfde047 : 0x67e8f9, a);
          v.beginPath();
          for (let step = 0; step <= 14; step++) {
            const frac = step / 14;
            const hx = s.x + Math.sin(frac * Math.PI * 4 - this.animClock * 18 + phase) * (beamW * 0.95);
            const hy = gy - frac * 420;
            if (step === 0) v.moveTo(hx, hy);
            else v.lineTo(hx, hy);
          }
          v.strokePath();
        }
      } else if (s.vfx === 'frost_nova') {
        // Mage H 冰霜新星: Huge 6-Point Crystalline Snowflake Mandala + 12 Jagged Sapphire Ice Spires + Blizzard Burst!
        const gy = s.y + 44;
        const r = 95 + t * 235;
        // Frosted icy floor mist
        v.fillStyle(0x0284c7, a * 0.28);
        v.fillEllipse(s.x, gy, r * 2.15, r * 0.84);
        v.fillStyle(0x67e8f9, a * 0.22);
        v.fillEllipse(s.x, gy, r * 1.55, r * 0.6);
        // Double expanding frost shock rings
        v.lineStyle(8, 0x38bdf8, a * 0.95);
        v.strokeEllipse(s.x, gy, r * 2.1, r * 0.82);
        v.lineStyle(3.5, 0xffffff, a);
        v.strokeEllipse(s.x, gy, r * 1.85, r * 0.72);
        // 6-point snowflake geometric mandala inscribed on the ground
        v.lineStyle(4, 0xe0f2fe, a * 0.9);
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI * i) / 3 + t * 0.4;
          const x2 = s.x + Math.cos(ang) * r * 0.95;
          const y2 = gy + Math.sin(ang) * r * 0.37;
          v.beginPath();
          v.moveTo(s.x, gy);
          v.lineTo(x2, y2);
          v.strokePath();
          // Snowflake barbs
          const mx = s.x + Math.cos(ang) * r * 0.62;
          const my = gy + Math.sin(ang) * r * 0.24;
          v.beginPath();
          v.moveTo(mx, my);
          v.lineTo(mx + Math.cos(ang + 0.6) * 28, my + Math.sin(ang + 0.6) * 14);
          v.moveTo(mx, my);
          v.lineTo(mx + Math.cos(ang - 0.6) * 28, my + Math.sin(ang - 0.6) * 14);
          v.strokePath();
        }
        // 12 tall jagged sapphire-white ice crystal spires erupting skyward!
        for (let i = 0; i < 12; i++) {
          const ang = (Math.PI * 2 * i) / 12 + 0.15;
          const dist = r * (i % 2 === 0 ? 0.88 : 0.56);
          const ix = s.x + Math.cos(ang) * dist;
          const iy = gy + Math.sin(ang) * dist * 0.38;
          const spireH = (i % 2 === 0 ? 96 : 64) * Math.min(1, t * 4.5);
          const spireW = i % 2 === 0 ? 15 : 10;
          // Translucent crystal body triangle
          v.fillStyle(i % 2 === 0 ? 0x38bdf8 : 0xbae6fd, a * 0.72);
          v.beginPath();
          v.moveTo(ix - spireW, iy + 4);
          v.lineTo(ix, iy - spireH);
          v.lineTo(ix + spireW, iy + 4);
          v.closePath();
          v.fillPath();
          // Crisp white crystal ridge highlight
          v.lineStyle(2.5, 0xffffff, a);
          v.beginPath();
          v.moveTo(ix - spireW * 0.6, iy + 2);
          v.lineTo(ix, iy - spireH);
          v.lineTo(ix + spireW * 0.4, iy + 2);
          v.strokePath();
        }
      } else if (s.vfx === 'thunder_barrier') {
        // Mage J 雷霆魔盾 (Redesigned!): Translucent Starlight Aegis Sphere + Ground Thunder Mandala + 3 Sky-Striking Judgement Bolts!
        const gy = s.y + 44;
        const r = 74 + Math.sin(Math.min(1, t) * Math.PI * 0.65) * 32;
        const cy = s.y - 6;

        // 1) Rotating sapphire-gold thunder rune ring on the ground
        v.fillStyle(0x1d4ed8, a * 0.22);
        v.fillEllipse(s.x, gy, r * 2.5, r * 0.85);
        v.lineStyle(4, 0x38bdf8, a * 0.92);
        v.strokeEllipse(s.x, gy, r * 2.45, r * 0.84);
        v.lineStyle(2, 0xfef08a, a * 0.85);
        v.strokeEllipse(s.x, gy, r * 1.75, r * 0.6);

        // 2) Luminous crystalline mana dome (soft inner gradient + crisp rim + glass specular crescent!)
        v.fillStyle(0x38bdf8, a * 0.14);
        v.fillCircle(s.x, cy, r);
        v.fillStyle(0xc084fc, a * 0.12);
        v.fillCircle(s.x, cy, r * 0.78);
        v.lineStyle(5, 0x38bdf8, a * 0.45);
        v.strokeCircle(s.x, cy, r + 3);
        v.lineStyle(2.5, 0xe0f2fe, a * 0.96);
        v.strokeCircle(s.x, cy, r);
        // Glassy specular arc highlight on top-left of sphere
        v.lineStyle(4, 0xffffff, a * 0.85);
        v.beginPath();
        v.arc(s.x, cy, r * 0.84, -2.55, -1.65, false);
        v.strokePath();
        // Diagonal orbiting starlight energy rings around the dome
        v.lineStyle(2.5, 0xfde047, a * 0.85);
        v.strokeEllipse(s.x, cy, r * 2.15, r * 0.56);
        v.lineStyle(2, 0x67e8f9, a * 0.78);
        v.strokeEllipse(s.x, cy, r * 0.62, r * 2.05);

        // 3) 3 sleek vertical sky-to-ground judgement lightning strikes around the Mage!
        const offsets = [-86, 0, 86];
        for (let b = 0; b < 3; b++) {
          const bx = s.x + offsets[b] * (0.7 + t * 0.5);
          const by = gy + (b === 1 ? -8 : 10);
          const boltAlpha = a * (b === 1 ? 1.0 : 0.82);
          // Soft luminous vertical lightning sheath
          v.fillStyle(0x38bdf8, boltAlpha * 0.22);
          v.fillRect(bx - 12, by - 360, 24, 360);
          // Crisp delicate jagged sky-bolt path
          v.lineStyle(4, 0x67e8f9, boltAlpha * 0.85);
          v.beginPath();
          v.moveTo(bx + Math.sin(b * 4 + this.animClock * 20) * 14, by - 350);
          for (let seg = 1; seg <= 6; seg++) {
            const frac = seg / 6;
            const jitterX = seg === 6 ? 0 : Math.sin(seg * 3.7 + b * 2.1 + this.animClock * 32) * 18;
            v.lineTo(bx + jitterX, by - 350 * (1 - frac));
          }
          v.strokePath();
          v.lineStyle(1.8, 0xffffff, boltAlpha);
          v.beginPath();
          v.moveTo(bx + Math.sin(b * 4 + this.animClock * 20) * 14, by - 350);
          for (let seg = 1; seg <= 6; seg++) {
            const frac = seg / 6;
            const jitterX = seg === 6 ? 0 : Math.sin(seg * 3.7 + b * 2.1 + this.animClock * 32) * 18;
            v.lineTo(bx + jitterX, by - 350 * (1 - frac));
          }
          v.strokePath();
          // Ground impact electric ring
          v.lineStyle(2.5, 0xfef08a, boltAlpha * 0.9);
          v.strokeEllipse(bx, by, 44 * (0.6 + t * 0.7), 16 * (0.6 + t * 0.7));
        }
      } else if (s.vfx === 'solar_cannon_beam') {
        // Mage K 烈焰星射线: Giant Vertical Magic Summoning Array + 880px Full-Screen Solar Laser Cannon + Dual Energy Helices!
        const originX = s.x + dir * 52;
        const originY = s.y - 6;
        const beamLen = 880 * Math.min(1, t * 6.5);
        const endX = originX + dir * beamLen;
        const thickness = (1 - Math.pow(t, 2.2)) * 1.15;
        const pulse = 1 + Math.sin(this.animClock * 45) * 0.12;

        // 1) Rotating golden-magenta vertical summoning array at cannon muzzle
        const mR = 54 * (0.85 + Math.sin(t * Math.PI) * 0.35);
        v.fillStyle(0xf97316, a * 0.35);
        v.fillEllipse(originX, originY, mR * 0.7, mR * 2.4);
        v.lineStyle(5, 0xfde047, a);
        v.strokeEllipse(originX, originY, mR * 0.65, mR * 2.25);
        v.lineStyle(3, 0xe879f9, a * 0.95);
        v.strokeEllipse(originX + dir * 22, originY, mR * 0.45, mR * 1.65);
        v.lineStyle(2.5, 0xffffff, a);
        v.strokeEllipse(originX + dir * 48, originY, mR * 0.35, mR * 1.25);

        // 2) Multi-layer colossal full-screen horizontal laser beam
        const bxMin = Math.min(originX, endX);
        const bW = Math.abs(endX - originX);
        const hOuter = 96 * thickness * pulse;
        const hMid = 56 * thickness * pulse;
        const hCore = 22 * thickness;
        v.fillStyle(0xe11d48, a * 0.32);
        v.fillRect(bxMin, originY - hOuter * 0.5, bW, hOuter);
        v.fillStyle(0xf97316, a * 0.58);
        v.fillRect(bxMin, originY - hMid * 0.5, bW, hMid);
        v.fillStyle(0xfde047, a * 0.9);
        v.fillRect(bxMin, originY - hMid * 0.3, bW, hMid * 0.6);
        v.fillStyle(0xffffff, a);
        v.fillRect(bxMin, originY - hCore * 0.5, bW, hCore);

        // 3) Dual sinusoidal swirling starlight energy helices coiling down the laser!
        for (const phase of [0, Math.PI]) {
          v.lineStyle(5.5, phase === 0 ? 0xfef08a : 0xe879f9, a * 0.95);
          v.beginPath();
          for (let step = 0; step <= 20; step++) {
            const frac = step / 20;
            const hx = originX + dir * beamLen * frac;
            const hy = originY + Math.sin(frac * Math.PI * 5 - this.animClock * 26 + phase) * (hMid * 0.62);
            if (step === 0) v.moveTo(hx, hy);
            else v.lineTo(hx, hy);
          }
          v.strokePath();
        }

        // 4) Blinding starburst muzzle flare + periodic compression rings along the barrel
        v.fillStyle(0xffffff, a);
        v.fillCircle(originX, originY, 30 * thickness);
        for (let k = 1; k <= 4; k++) {
          const rx = originX + dir * (k * 195);
          if (Math.abs(rx - originX) < beamLen) {
            v.lineStyle(3.5, k % 2 === 0 ? 0xe879f9 : 0xfde047, a * 0.85);
            v.strokeEllipse(rx, originY, 22, hOuter * 0.95);
          }
        }
      } else if (s.vfx === 'meteor_starfall') {
        // Mage L 觉醒·陨星天降: Twilight Darkened Sky + Colossal Celestial Hexagram + 10 Blazing Apocalypse Meteors!
        const cx = s.x + dir * 130;
        const gy = s.y + 56;
        const skyAlpha = Math.sin(Math.min(1, t) * Math.PI) * 0.44;
        // 1) Dramatic twilight indigo-violet sky darkening across the arena so fire & starlight POP!
        v.fillStyle(0x16072b, skyAlpha);
        v.fillRect(0, 0, WORLD_W, WORLD_H);

        // 2) Colossal rotating double-ring celestial hexagram summoning circle on the ground!
        const cr = 270 + t * 50;
        v.fillStyle(0x4c1d95, a * 0.36);
        v.fillEllipse(cx, gy, cr * 2.1, cr * 0.78);
        v.lineStyle(6, 0xe879f9, a * 0.95);
        v.strokeEllipse(cx, gy, cr * 2.05, cr * 0.76);
        v.lineStyle(4, 0xfde047, a);
        v.strokeEllipse(cx, gy, cr * 1.68, cr * 0.62);
        v.lineStyle(2.5, 0x38bdf8, a * 0.9);
        v.strokeEllipse(cx, gy, cr * 1.12, cr * 0.42);
        // Rotating hexagram star inscribed in the celestial circle
        const starRot = this.animClock * 1.8;
        v.lineStyle(3.5, 0xfef08a, a * 0.88);
        for (let tri = 0; tri < 2; tri++) {
          v.beginPath();
          for (let i = 0; i <= 3; i++) {
            const ang = starRot + tri * (Math.PI / 3) + (i * Math.PI * 2) / 3;
            const sx2 = cx + Math.cos(ang) * cr * 0.94;
            const sy2 = gy + Math.sin(ang) * cr * 0.35;
            if (i === 0) v.moveTo(sx2, sy2);
            else v.lineTo(sx2, sy2);
          }
          v.strokePath();
        }

        // 3) 10 colossal blazing meteors streaking diagonally down in waves with fire trails & crater explosions!
        for (let i = 0; i < 10; i++) {
          const delay = i * 0.055;
          const localT = (t - delay) / 0.48;
          if (localT < 0) continue;
          const tx = cx + ((i % 5) - 2) * 112 + (i >= 5 ? 48 : -24);
          const ty = gy + (i % 3 === 0 ? -38 : i % 3 === 1 ? 8 : 42);
          const isBig = i === 4 || i === 9;

          if (localT < 1) {
            // Descending meteor with multi-layered crimson/orange/violet flame tail!
            const ease = localT * localT;
            const mx = tx - dir * 240 * (1 - ease);
            const my = ty - 460 * (1 - ease);
            const tailDx = -dir * (isBig ? 120 : 84);
            const tailDy = -(isBig ? 230 : 165);
            v.lineStyle(isBig ? 34 : 22, 0xe11d48, a * 0.42);
            v.beginPath();
            v.moveTo(mx + tailDx, my + tailDy);
            v.lineTo(mx, my);
            v.strokePath();
            v.lineStyle(isBig ? 20 : 13, 0xf97316, a * 0.85);
            v.beginPath();
            v.moveTo(mx + tailDx * 0.78, my + tailDy * 0.78);
            v.lineTo(mx, my);
            v.strokePath();
            v.lineStyle(isBig ? 9 : 6, 0xfef08a, a);
            v.beginPath();
            v.moveTo(mx + tailDx * 0.45, my + tailDy * 0.45);
            v.lineTo(mx, my);
            v.strokePath();
            // Blazing molten meteor sphere + violet starlight corona
            v.fillStyle(0xe879f9, a * 0.45);
            v.fillCircle(mx, my, isBig ? 42 : 28);
            v.fillStyle(0xf97316, a * 0.92);
            v.fillCircle(mx, my, isBig ? 28 : 19);
            v.fillStyle(0xffffff, a);
            v.fillCircle(mx, my, isBig ? 15 : 10);
          } else {
            // Impact explosion shockwave + sky-high fiery starlight eruption plume!
            const imp = Math.min(1, (localT - 1) / 0.85);
            const ia = (1 - imp) * a;
            if (ia > 0.02) {
              const exR = (isBig ? 160 : 112) * (0.45 + imp * 0.95);
              // Fiery crater burst
              v.fillStyle(0xf97316, ia * 0.42);
              v.fillEllipse(tx, ty, exR * 2, exR * 0.72);
              v.lineStyle(isBig ? 9 : 6, 0xfde047, ia);
              v.strokeEllipse(tx, ty, exR * 2, exR * 0.72);
              v.lineStyle(4, 0xe879f9, ia * 0.95);
              v.strokeEllipse(tx, ty, exR * 1.45, exR * 0.52);
              // Skyward flame & starlight eruption column
              const colW = (isBig ? 56 : 36) * (1 - imp * 0.5);
              const colH = (isBig ? 340 : 235) * (0.5 + imp * 0.5);
              v.fillStyle(0xf97316, ia * 0.36);
              v.fillRect(tx - colW, ty - colH, colW * 2, colH);
              v.fillStyle(0xfef08a, ia * 0.65);
              v.fillRect(tx - colW * 0.45, ty - colH * 0.9, colW * 0.9, colH * 0.9);
              v.fillStyle(0xffffff, ia * 0.9);
              v.fillRect(tx - colW * 0.18, ty - colH * 0.8, colW * 0.36, colH * 0.8);
            }
          }
        }
      } else if (s.vfx === 'perfect_dodge_ring') {
        // Bullet-time Perfect Dodge prismatic shockwave!
        const r = 64 + t * 185;
        v.fillStyle(0xe879f9, a * 0.16);
        v.fillCircle(s.x, s.y, r);
        v.lineStyle(6, 0xfde047, a);
        v.strokeCircle(s.x, s.y, r);
        v.lineStyle(3, 0x38bdf8, a * 0.95);
        v.strokeCircle(s.x, s.y, r * 0.72);
        v.lineStyle(2.5, 0xffffff, a);
        v.strokeCircle(s.x, s.y, r * 1.15);
      } else if (s.vfx === 'mage_blink_ring' || s.vfx === 'knight_dodge_ring') {
        const isBlink = s.vfx === 'mage_blink_ring';
        const r = 34 + t * 76;
        v.lineStyle(4, isBlink ? 0x38bdf8 : 0xfde047, a * 0.95);
        v.strokeEllipse(s.x, s.y + 24, r * 2.1, r * 0.72);
        v.lineStyle(2.5, 0xffffff, a);
        v.strokeCircle(s.x, s.y, r * 0.65);
      } else if (
        s.vfx === 'hazard_eclipse_pillar' ||
        s.vfx === 'hazard_phantom_flame' ||
        s.vfx === 'hazard_magma_eruption'
      ) {
        // Boss Phase-2 Signature Ultimate Detonation Columns!
        const gy = s.y + 36;
        const isMagma = s.vfx === 'hazard_magma_eruption';
        const isPhantom = s.vfx === 'hazard_phantom_flame';
        const cOuter = isMagma ? 0xef4444 : isPhantom ? 0x0284c7 : 0x9333ea;
        const cMid = isMagma ? 0xf97316 : isPhantom ? 0x38bdf8 : 0xe879f9;
        const cCore = isMagma ? 0xfef08a : 0xffffff;
        const colW = (isMagma ? 54 : 44) * (1 - t * 0.42);
        const colH = 380 * (0.6 + Math.min(1, t * 3) * 0.4);
        const ringR = 96 + t * 88;
        v.fillStyle(cOuter, a * 0.34);
        v.fillRect(s.x - colW, gy - colH, colW * 2, colH);
        v.fillStyle(cMid, a * 0.62);
        v.fillRect(s.x - colW * 0.56, gy - colH, colW * 1.12, colH);
        v.fillStyle(cCore, a * 0.96);
        v.fillRect(s.x - colW * 0.22, gy - colH, colW * 0.44, colH);
        v.fillStyle(cMid, a * 0.32);
        v.fillEllipse(s.x, gy, ringR * 2, ringR * 0.72);
        v.lineStyle(6, cMid, a);
        v.strokeEllipse(s.x, gy, ringR * 2, ringR * 0.72);
        v.lineStyle(3, cCore, a);
        v.strokeEllipse(s.x, gy, ringR * 1.35, ringR * 0.48);
      } else if (s.vfx === 'starfall_bolt') {
        // 8pc Starlight Set Bonus Proc: sky-piercing sapphire-gold starlight blade!
        v.fillStyle(0x38bdf8, a * 0.42);
        v.fillRect(s.x - 18, s.y - 280, 36, 310);
        v.fillStyle(0xffffff, a * 0.95);
        v.fillRect(s.x - 6, s.y - 280, 12, 306);
        v.lineStyle(4, 0xfde047, a);
        v.strokeEllipse(s.x, s.y + 28, 96 * (0.6 + t * 0.7), 34 * (0.6 + t * 0.7));
      } else if (s.vfx === 'shield_dome') {
        // Knight J 圣盾霸体: Sacred Golden-Sapphire Paladin Aegis + Glowing Cross Sigil + Expanding Shock Ring!
        const r = 68 + t * 76;
        const gy = s.y + 42;
        v.fillStyle(0x38bdf8, a * 0.15);
        v.fillCircle(s.x, s.y - 4, r);
        v.lineStyle(5, 0xfde047, a * 0.92);
        v.strokeCircle(s.x, s.y - 4, r);
        v.lineStyle(2.5, 0xe0f2fe, a);
        v.strokeCircle(s.x, s.y - 4, r * 0.84);
        // Specular crescent & sacred paladin cross emblem inside shield
        v.lineStyle(4, 0xffffff, a * 0.85);
        v.beginPath();
        v.arc(s.x, s.y - 4, r * 0.76, -2.5, -1.5, false);
        v.strokePath();
        const cr = 34 * (1 - t * 0.25);
        v.lineStyle(4, 0xfef08a, a * 0.9);
        v.beginPath();
        v.moveTo(s.x, s.y - 4 - cr);
        v.lineTo(s.x, s.y - 4 + cr);
        v.moveTo(s.x - cr * 0.72, s.y - 10);
        v.lineTo(s.x + cr * 0.72, s.y - 10);
        v.strokePath();
        // Sacred floor halo
        v.lineStyle(3.5, 0xfbbf24, a * 0.85);
        v.strokeEllipse(s.x, gy, r * 2.1, r * 0.72);
      } else if (s.vfx === 'boss_nova_burst') {
        // Malakor Dark-Moon Nova explosion: crimson-violet twin shockwaves + 6 lightning pillars!
        const r = 110 + t * 240;
        v.fillStyle(0x7e22ce, a * 0.28);
        v.fillEllipse(s.x, s.y + 48, r * 2, r * 0.85);
        v.lineStyle(9, 0xd946ef, a);
        v.strokeEllipse(s.x, s.y + 48, r * 2, r * 0.85);
        v.lineStyle(5, 0xf43f5e, a);
        v.strokeEllipse(s.x, s.y + 48, r * 1.55, r * 0.65);
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI * 2 * i) / 6 + t * 1.4;
          const px2 = s.x + Math.cos(ang) * (r * 0.72);
          const py2 = s.y + 48 + Math.sin(ang) * (r * 0.3);
          v.fillStyle(0xe879f9, a * 0.45);
          v.fillRect(px2 - 9, py2 - 220, 18, 224);
          v.fillStyle(0xffffff, a * 0.85);
          v.fillRect(px2 - 3, py2 - 220, 6, 220);
        }
      } else if (s.vfx === 'boss_cleave_arc') {
        // Malakor colossal dark-moon crescent cleave!
        v.lineStyle(16, 0xa855f7, a * 0.9);
        v.beginPath();
        v.arc(s.x + dir * 24, s.y, 136, dir > 0 ? -1.35 : Math.PI - 1.35, dir > 0 ? 1.25 : Math.PI + 1.25, false);
        v.strokePath();
        v.lineStyle(6, 0xf43f5e, a);
        v.beginPath();
        v.arc(s.x + dir * 28, s.y, 126, dir > 0 ? -1.15 : Math.PI - 1.15, dir > 0 ? 1.05 : Math.PI + 1.05, false);
        v.strokePath();
        v.lineStyle(3, 0xffffff, a);
        v.beginPath();
        v.arc(s.x + dir * 32, s.y, 118, dir > 0 ? -0.9 : Math.PI - 0.9, dir > 0 ? 0.9 : Math.PI + 0.9, false);
        v.strokePath();
      } else if (s.vfx === 'draw_flash') {
        v.fillStyle(0xfef08a, a * 0.35);
        v.fillEllipse(s.x + dir * 88, s.y, 280 * (0.7 + t * 0.4), 52);
        v.lineStyle(10, 0xfbbf24, a);
        v.beginPath();
        v.moveTo(s.x - dir * 26, s.y);
        v.lineTo(s.x + dir * 240, s.y - 6);
        v.strokePath();
        v.lineStyle(3, 0xffffff, a);
        v.beginPath();
        v.moveTo(s.x - dir * 16, s.y);
        v.lineTo(s.x + dir * 235, s.y - 6);
        v.strokePath();
      } else if (s.vfx === 'upper_arc') {
        v.lineStyle(9, 0x67e8f9, a);
        v.beginPath();
        v.arc(s.x + dir * 32, s.y + 12, 64, dir > 0 ? -1.4 : Math.PI - 0.1, dir > 0 ? 0.5 : Math.PI + 1.4, false);
        v.strokePath();
      } else {
        const col = s.vfx === 'slash_heavy' ? 0xfbbf24 : s.vfx === 'dash_streak' ? 0x22d3ee : 0xf43f5e;
        v.lineStyle(s.vfx === 'slash_heavy' ? 10 : 7, col, a);
        v.beginPath();
        v.arc(s.x + dir * 24, s.y + 4, s.vfx === 'slash_heavy' ? 78 : 62, dir > 0 ? -1.1 : Math.PI - 1.1, dir > 0 ? 1.05 : Math.PI + 1.05, false);
        v.strokePath();
        v.lineStyle(3, 0xffffff, a);
        v.beginPath();
        v.arc(s.x + dir * 28, s.y + 4, s.vfx === 'slash_heavy' ? 72 : 56, dir > 0 ? -0.9 : Math.PI - 0.9, dir > 0 ? 0.9 : Math.PI + 0.9, false);
        v.strokePath();
      }
      nextSlashes.push(s);
    }
    this.slashes = nextSlashes;

    // Crisp 4-point Hit-Impact Cross Flares + Shock Rings
    const nextFlares: HitFlare[] = [];
    for (const fl of this.hitFlares) {
      fl.life += dt;
      if (fl.life >= fl.maxLife) continue;
      const t = fl.life / fl.maxLife;
      const a = 1 - t;
      const r = fl.radius * (0.45 + t * 0.85);
      v.lineStyle(3.5, fl.color, a * 0.95);
      v.strokeCircle(fl.x, fl.y, r * 0.65);
      v.lineStyle(5 * a + 1.5, 0xffffff, a);
      v.beginPath();
      v.moveTo(fl.x - r, fl.y);
      v.lineTo(fl.x + r, fl.y);
      v.moveTo(fl.x, fl.y - r * 0.72);
      v.lineTo(fl.x, fl.y + r * 0.72);
      v.strokePath();
      nextFlares.push(fl);
    }
    this.hitFlares = nextFlares;

    const nextSparks: Spark[] = [];
    for (const sp of this.sparks) {
      sp.life += dt;
      if (sp.life >= sp.maxLife) continue;
      sp.vy += 460 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      v.fillStyle(sp.color, 1 - sp.life / sp.maxLife);
      v.fillCircle(sp.x, sp.y, sp.size);
      nextSparks.push(sp);
    }
    this.sparks = nextSparks;

    const nextTexts: FloatingText[] = [];
    for (const ft of this.floatTexts) {
      ft.life += dt;
      if (ft.life >= ft.maxLife) {
        ft.obj.destroy();
        continue;
      }
      ft.obj.y += ft.vy * dt;
      ft.vy *= Math.pow(0.18, dt);
      ft.obj.setAlpha(1 - Math.pow(ft.life / ft.maxLife, 2));
      nextTexts.push(ft);
    }
    this.floatTexts = nextTexts;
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
      for (const a of getTownActorsForZone(this.townZone)) {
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
