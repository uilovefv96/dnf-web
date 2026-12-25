import type { RoguelikeBoonEffects } from './roguelike';

export type FeedbackTier = 'small' | 'medium' | 'large';
export type HeroClassId = 'knight' | 'mage' | 'assassin' | 'blade' | 'gunner';
export type RuneChoice = 'A' | 'B';
export type TowerAffixId = 'fury' | 'fortified' | 'haste' | 'treasure';
export type PetId = 'star_dragon' | 'moon_cat' | 'sakura_spirit';
export type WingId = 'none' | 'seraph_gold' | 'abyss_crimson' | 'starlight_ice';

export interface SkillRuneLoadout {
  s1: RuneChoice;
  s2: RuneChoice;
  s3: RuneChoice;
  s4: RuneChoice;
}

export interface SkillLevelLoadout {
  s1: number;
  s2: number;
  s3: number;
  s4: number;
}

export type SkillId =
  | 'atk1'
  | 'atk2'
  | 'atk3'
  | 'air_slash'
  | 'upper'
  | 'dash_slash'
  | 'wave_sword'
  | 'draw_sword'
  | 'dark_tempest'
  | 'neo_awakening';

export interface SkillDef {
  id: SkillId;
  nameZh: string;
  key: string;
  mpCost: number;
  cooldown: number;
  duration: number;
  activeStart: number;
  activeEnd: number;
  cancelStart: number;
  damage: number;
  critChance: number;
  rangeX: number;
  rangeY: number;
  offsetX: number;
  knockbackX: number;
  launchVz: number;
  hitstun: number;
  superArmor: boolean;
  armorBreak: number;
  tier: FeedbackTier;
  vfx: string;
  moveSpeedX: number;
  multiHitInterval?: number;
  spawnsProjectile?: boolean;
}

export type EnemyTypeId =
  | 'goblin'
  | 'skeleton_archer'
  | 'elite_knight'
  | 'abyss_pillar'
  | 'void_orb'
  | 'training_dummy'
  | 'boss_malakor'
  | 'boss_wraith'
  | 'boss_golem'
  | 'boss_apostle'
  | 'boss_frost_queen'
  | 'boss_seraphim';

export interface EnemyDef {
  id: EnemyTypeId;
  nameZh: string;
  kind: 'minion' | 'ranged' | 'elite' | 'boss' | 'pillar' | 'dummy';
  maxHp: number;
  hpBars?: number;
  maxArmor: number;
  speed: number;
  damage: number;
  attackRangeX: number;
  attackRangeY: number;
  attackWindup: number;
  attackCooldown: number;
  goldDrop: number;
  score: number;
  scale: number;
}

export interface RoomWaveSpawn {
  type: EnemyTypeId;
  x: number;
  y: number;
}

export interface RoomDef {
  id: string;
  nameZh: string;
  theme: 'ruins' | 'altar' | 'throne' | 'crypt' | 'volcano' | 'frost' | 'skycity' | 'raid' | 'training';
  isBossRoom?: boolean;
  waves: RoomWaveSpawn[][];
}

export interface StageConfig {
  corridor: {
    minY: number;
    maxY: number;
    roomWidth: number;
  };
  rooms: RoomDef[];
}

export type ActorState = 'idle' | 'run' | 'jump' | 'dodge' | 'attack' | 'hurt' | 'down' | 'dead';

export interface PlayerState {
  heroClass: HeroClassId;
  runes: SkillRuneLoadout;
  skillLevels: SkillLevelLoadout;
  activePet: PetId;
  petCooldown: number;
  petBuffTimer: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: 1 | -1;
  state: ActorState;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  gold: number;
  score: number;
  level: number;
  atkPower: number;
  critRateBonus: number;
  cooldownReduction: number;
  lifestealPct: number;
  frostSlowEnabled: boolean;
  starfallProcChance: number;
  counterBonusMult: number;
  fivePieceFormEnabled: boolean;
  muscleShiftBuff: boolean;
  activeSkill: SkillId | null;
  skillTimer: number;
  comboStep: 0 | 1 | 2;
  comboResetTimer: number;
  hitTargets: Record<number, number>;
  projectileSpawned: boolean;
  cooldowns: Record<SkillId, number>;
  dodgeTimer: number;
  dodgeCooldown: number;
  perfectDodgeWindow: number;
  perfectDodgeBuffTimer: number;
  invulnTimer: number;
  hurtTimer: number;
  flashTimer: number;
  superArmor: boolean;
  hitCount: number;
  maxCombo: number;
  comboTimer: number;
  bufferedAction: SkillId | 'jump' | 'dodge' | null;
  bufferTimer: number;
  boons?: RoguelikeBoonEffects;
}

export interface EnemyTelegraph {
  kind: 'circle' | 'line';
  x: number;
  y: number;
  radius: number;
  length: number;
  facing: 1 | -1;
  progress: number; // 0..1
}

export interface EnemyState {
  uid: number;
  type: EnemyTypeId;
  nameZh: string;
  kind: EnemyDef['kind'];
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: 1 | -1;
  state: ActorState;
  hp: number;
  maxHp: number;
  hpBars: number;
  armor: number;
  maxArmor: number;
  armorRegenTimer: number;
  scale: number;
  aiTimer: number;
  attackCooldown: number;
  windupTimer: number;
  windupDuration: number;
  attackPattern: 'melee' | 'ranged' | 'boss_charge' | 'boss_nova' | 'boss_phase2_ult';
  hasHitCurrentSwing: boolean;
  hurtTimer: number;
  flashTimer: number;
  slowTimer: number;
  juggleHits: number;
  downTimer: number;
  bleedStacks: number;
  bleedTimer: number;
  bleedTickAcc: number;
  shockStacks: number;
  shockTimer: number;
  burnStacks: number;
  burnTimer: number;
  burnTickAcc: number;
  groggyTimer: number;
  raidSafeZoneTriggers: number;
  telegraph: EnemyTelegraph | null;
  superArmor: boolean;
  enraged: boolean;
  /** Present when this enemy is a PKC 1v1 AI Hero opponent */
  arenaHeroClass?: HeroClassId;
  arenaComboDmg?: number;
  arenaComboResetTimer?: number;
}

export interface SafeZoneMechanic {
  uid: number;
  casterUid: number;
  x: number;
  y: number;
  radius: number;
  delay: number;
  elapsed: number;
  damage: number;
  resolved: boolean;
}

export interface ProjectileState {
  uid: number;
  owner: 'player' | 'enemy';
  x: number;
  y: number;
  z: number;
  vx: number;
  damage: number;
  critChance: number;
  knockbackX: number;
  launchVz: number;
  armorBreak: number;
  radiusX: number;
  radiusY: number;
  life: number;
  maxLife: number;
  piercing: boolean;
  hitIds: number[];
  style:
    | 'dark_wave'
    | 'shadow_arrow'
    | 'arcane_bolt'
    | 'lightning_chain'
    | 'star_beam'
    | 'venom_dart'
    | 'crimson_wave'
    | 'silver_bullet'
    | 'frost_lance'
    | 'seraph_feather';
  sourceSkill?: SkillId;
}

export type HazardKind = 'eclipse_pillar' | 'phantom_flame' | 'magma_eruption' | 'frost_pillar' | 'seraph_spear';

export interface HazardZone {
  uid: number;
  kind: HazardKind;
  x: number;
  y: number;
  radius: number;
  delay: number;
  elapsed: number;
  damage: number;
  detonated: boolean;
}

export interface DropState {
  uid: number;
  kind: 'gold' | 'potion' | 'epic_blade';
  x: number;
  y: number;
  z: number;
  vz: number;
  vx: number;
  value: number;
  labelZh: string;
  life: number;
}

export type SimEvent =
  | {
      type: 'hit';
      x: number;
      y: number;
      z: number;
      damage: number;
      crit: boolean;
      tier: FeedbackTier;
      vfx: string;
      target: 'enemy' | 'player';
      armorBroken?: boolean;
      counter?: boolean;
      airborne?: boolean;
      otg?: boolean;
      groggy?: boolean;
      sourceSkill?: SkillId | 'pet' | 'starfall';
    }
  | {
      type: 'skill_cast';
      skillId: SkillId;
      x: number;
      y: number;
      z: number;
      facing: 1 | -1;
      vfx: string;
      muscleShift?: boolean;
    }
  | {
      type: 'enemy_die';
      x: number;
      y: number;
      isBoss: boolean;
      enemyKind: EnemyDef['kind'];
      enemyType: EnemyTypeId;
      nameZh: string;
    }
  | {
      type: 'pickup';
      kind: DropState['kind'];
      x: number;
      y: number;
      labelZh: string;
    }
  | {
      type: 'room_clear';
      roomIndex: number;
      isFinal: boolean;
    }
  | {
      type: 'room_enter';
      roomIndex: number;
      roomNameZh: string;
      isBossRoom: boolean;
    }
  | {
      type: 'starfall_proc';
      x: number;
      y: number;
      damage: number;
    }
  | {
      type: 'lifesteal';
      x: number;
      y: number;
      amount: number;
    }
  | {
      type: 'dodge';
      x: number;
      y: number;
      facing: 1 | -1;
      heroClass: HeroClassId;
    }
  | {
      type: 'perfect_dodge';
      x: number;
      y: number;
    }
  | {
      type: 'hazard_detonate';
      kind: HazardKind;
      x: number;
      y: number;
      radius: number;
    }
  | {
      type: 'pillar_shatter';
      x: number;
      y: number;
    }
  | {
      type: 'raid_safezone_start';
      x: number;
      y: number;
      radius: number;
      delay: number;
    }
  | {
      type: 'raid_safezone_resolve';
      success: boolean;
      x: number;
      y: number;
      bossUid: number;
    }
  | {
      type: 'ground_bounce';
      x: number;
      y: number;
    }
  | {
      type: 'boon_burst';
      kind: 'flame_explode' | 'thunder_dodge';
      x: number;
      y: number;
      damage: number;
    }
  | {
      type: 'pet_skill';
      petId: PetId;
      x: number;
      y: number;
      pulledCount: number;
    }
  | {
      type: 'ailment_tick';
      kind: 'bleed' | 'bleed_burst' | 'shock' | 'burn' | 'burn_detonate';
      x: number;
      y: number;
      damage: number;
    }
  | {
      type: 'void_orb_break';
      x: number;
      y: number;
      remainingOrbs: number;
    }
  | {
      type: 'jump' | 'land';
      x: number;
      y: number;
    };

export interface InputSnapshot {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpPressed: boolean;
  dodgePressed?: boolean;
  petSkillPressed?: boolean;
  attackPressed: boolean;
  upperPressed: boolean;
  qPressed: boolean;
  wPressed: boolean;
  ePressed: boolean;
  rPressed: boolean;
  neoPressed?: boolean;
}
