import enemiesJson from '../data/enemies.json' with { type: 'json' };
import skillsJson from '../data/skills.json' with { type: 'json' };
import stagesJson from '../data/stages.json' with { type: 'json' };
import {
  ARENA_FAIR_HP,
  ARENA_OPPONENTS,
  shouldTriggerBlueProtection,
  type ArenaRankDef,
} from './arena.ts';
import type {
  DropState,
  EnemyDef,
  EnemyState,
  EnemyTypeId,
  HazardKind,
  HazardZone,
  HeroClassId,
  InputSnapshot,
  PlayerState,
  ProjectileState,
  RoomDef,
  SafeZoneMechanic,
  SimEvent,
  SkillDef,
  SkillId,
  StageConfig,
  TowerAffixId,
} from './types';

export const SKILLS = skillsJson as Record<SkillId, SkillDef>;
export const ENEMIES = enemiesJson as Record<EnemyTypeId, EnemyDef>;
export const STAGE = stagesJson as StageConfig;

const GRAVITY = 980;
const PLAYER_SPEED_X = 215;
const PLAYER_SPEED_Y = 148;
const PLAYER_JUMP_VZ = 370;
const BUFFER_WINDOW = 0.16;

export interface WorldRunState {
  phase: 'title' | 'playing' | 'victory' | 'defeat';
  roomIndex: number;
  waveIndex: number;
  portalOpen: boolean;
  /** Optional custom room override used by 3x3 DNF grid dungeons */
  customRoom?: RoomDef | null;
  /** When true, directional room transitions are driven by DungeonGridMap */
  gridManaged?: boolean;
  elapsedSec: number;
  damageTaken: number;
  kills: number;
  difficultyHpMult: number;
  difficultyAtkMult: number;
  towerFloor: number;
  towerAffix: TowerAffixId | null;
  player: PlayerState;
  enemies: EnemyState[];
  projectiles: ProjectileState[];
  hazards: HazardZone[];
  safeZones: SafeZoneMechanic[];
  drops: DropState[];
  nextUid: number;
  events: SimEvent[];
}

function emptyCooldowns(): Record<SkillId, number> {
  return {
    atk1: 0,
    atk2: 0,
    atk3: 0,
    air_slash: 0,
    upper: 0,
    dash_slash: 0,
    wave_sword: 0,
    draw_sword: 0,
    dark_tempest: 0,
    neo_awakening: 0,
  };
}

export function createRunState(startInPlaying = false): WorldRunState {
  const run: WorldRunState = {
    phase: startInPlaying ? 'playing' : 'title',
    roomIndex: 0,
    waveIndex: 0,
    portalOpen: false,
    elapsedSec: 0,
    damageTaken: 0,
    kills: 0,
    difficultyHpMult: 1.0,
    difficultyAtkMult: 1.0,
    towerFloor: 0,
    towerAffix: null,
    player: {
      heroClass: 'knight',
      runes: { s1: 'A', s2: 'A', s3: 'A', s4: 'A' },
      skillLevels: { s1: 1, s2: 1, s3: 1, s4: 1 },
      activePet: 'star_dragon',
      petCooldown: 0,
      petBuffTimer: 0,
      x: 140,
      y: 266,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: 1,
      state: 'idle',
      hp: 260,
      maxHp: 260,
      mp: 100,
      maxMp: 100,
      gold: 0,
      score: 0,
      level: 1,
      atkPower: 1.0,
      critRateBonus: 0,
      cooldownReduction: 0,
      lifestealPct: 0,
      frostSlowEnabled: false,
      starfallProcChance: 0,
      counterBonusMult: 0,
      fivePieceFormEnabled: false,
      muscleShiftBuff: false,
      activeSkill: null,
      skillTimer: 0,
      comboStep: 0,
      comboResetTimer: 0,
      hitTargets: {},
      projectileSpawned: false,
      cooldowns: emptyCooldowns(),
      dodgeTimer: 0,
      dodgeCooldown: 0,
      perfectDodgeWindow: 0,
      perfectDodgeBuffTimer: 0,
      invulnTimer: 0,
      hurtTimer: 0,
      flashTimer: 0,
      superArmor: false,
      hitCount: 0,
      maxCombo: 0,
      comboTimer: 0,
      bufferedAction: null,
      bufferTimer: 0,
    },
    enemies: [],
    projectiles: [],
    hazards: [],
    safeZones: [],
    drops: [],
    nextUid: 1,
    events: [],
  };

  if (startInPlaying) {
    enterRoom(run, 0);
  }
  return run;
}

export function getCurrentRoom(run: WorldRunState): RoomDef {
  if (run.customRoom) return run.customRoom;
  return STAGE.rooms[Math.min(run.roomIndex, STAGE.rooms.length - 1)];
}

export function computeGrade(run: WorldRunState): 'SSS' | 'SS' | 'S' | 'A' | 'B' {
  const pts =
    run.player.score +
    run.player.maxCombo * 60 -
    run.damageTaken * 4 -
    Math.floor(run.elapsedSec * 5);
  if (pts >= 3600) return 'SSS';
  if (pts >= 2800) return 'SS';
  if (pts >= 2000) return 'S';
  if (pts >= 1200) return 'A';
  return 'B';
}

export function enterRoom(run: WorldRunState, roomIndex: number): void {
  run.customRoom = null;
  run.roomIndex = roomIndex;
  run.waveIndex = 0;
  run.portalOpen = false;
  run.enemies = [];
  run.projectiles = [];
  run.hazards = [];
  run.safeZones = [];
  run.drops = [];
  run.player.x = 120;
  run.player.y = 266;
  run.player.z = 0;
  run.player.vx = 0;
  run.player.vy = 0;
  run.player.vz = 0;
  run.player.facing = 1;
  if (run.player.state === 'attack' || run.player.state === 'hurt') {
    run.player.state = 'idle';
    run.player.activeSkill = null;
  }

  const room = getCurrentRoom(run);
  spawnWave(run, room, 0);
  // Endless Tower Floor 2+: spawn a bonus Abyss Party Demonic Pillar in the arena!
  if (run.towerFloor >= 2 && !run.enemies.some((e) => e.type === 'abyss_pillar')) {
    const pDef = ENEMIES.abyss_pillar;
    run.enemies.push({
      uid: run.nextUid++,
      type: 'abyss_pillar',
      nameZh: pDef.nameZh,
      kind: 'pillar',
      x: 560,
      y: 266,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: -1,
      state: 'idle',
      hp: Math.round(pDef.maxHp * run.difficultyHpMult * 0.85),
      maxHp: Math.round(pDef.maxHp * run.difficultyHpMult * 0.85),
      hpBars: 2,
      armor: 0,
      maxArmor: 0,
      armorRegenTimer: 0,
      scale: pDef.scale,
      aiTimer: 99,
      attackCooldown: 99,
      windupTimer: 0,
      windupDuration: 99,
      attackPattern: 'melee',
      hasHitCurrentSwing: false,
      hurtTimer: 0,
      flashTimer: 0,
      slowTimer: 0,
      juggleHits: 0,
      downTimer: 0,
      bleedStacks: 0,
      bleedTimer: 0,
      bleedTickAcc: 0,
      shockStacks: 0,
      shockTimer: 0,
      burnStacks: 0,
      burnTimer: 0,
      burnTickAcc: 0,
      groggyTimer: 0,
      raidSafeZoneTriggers: 0,
      telegraph: null,
      superArmor: true,
      enraged: false,
    });
  }
  run.events.push({
    type: 'room_enter',
    roomIndex,
    roomNameZh: room.nameZh,
    isBossRoom: Boolean(room.isBossRoom),
  });
}

export function enterCustomRoom(
  run: WorldRunState,
  room: RoomDef,
  spawn: { x: number; y: number; facing: 1 | -1 },
  alreadyCleared = false,
): void {
  run.customRoom = room;
  run.gridManaged = true;
  run.waveIndex = 0;
  run.enemies = [];
  run.projectiles = [];
  run.hazards = [];
  run.safeZones = [];
  run.drops = [];
  run.player.x = spawn.x;
  run.player.y = clamp(spawn.y, STAGE.corridor.minY, STAGE.corridor.maxY);
  run.player.z = 0;
  run.player.vx = 0;
  run.player.vy = 0;
  run.player.vz = 0;
  run.player.facing = spawn.facing;
  if (run.player.state === 'attack' || run.player.state === 'hurt') {
    run.player.state = 'idle';
    run.player.activeSkill = null;
  }

  if (alreadyCleared || room.waves.length === 0) {
    run.portalOpen = true;
  } else {
    run.portalOpen = false;
    spawnWave(run, room, 0);
  }

  run.events.push({
    type: 'room_enter',
    roomIndex: run.roomIndex,
    roomNameZh: room.nameZh,
    isBossRoom: Boolean(room.isBossRoom),
  });
}

/**
 * Initialize a fair DNF PKC 1v1 Arena match with balanced PvP scaling,
 * opening high-tier skill cooldowns, and a 5-class AI Hero opponent.
 */
export function enterArenaMatch(
  run: WorldRunState,
  opponentClass: HeroClassId,
  rank: ArenaRankDef,
): void {
  const opp = ARENA_OPPONENTS[opponentClass];
  run.customRoom = {
    id: `arena_${opponentClass}`,
    nameZh: `⚔ PKC 决斗场 · ${opp.nameZh}`,
    theme: 'throne',
    isBossRoom: true,
    waves: [],
  };
  run.gridManaged = true;
  run.waveIndex = 0;
  run.portalOpen = false;
  run.enemies = [];
  run.projectiles = [];
  run.hazards = [];
  run.safeZones = [];
  run.drops = [];

  // Fair PvP Scaling (天平拉平)
  const p = run.player;
  p.x = 220;
  p.y = 266;
  p.z = 0;
  p.vx = 0;
  p.vy = 0;
  p.vz = 0;
  p.facing = 1;
  p.state = 'idle';
  p.activeSkill = null;
  p.maxHp = ARENA_FAIR_HP;
  p.hp = ARENA_FAIR_HP;
  p.maxMp = 300;
  p.mp = 300;
  p.atkPower = 1.65;
  p.cooldowns = {
    ...emptyCooldowns(),
    draw_sword: 8,
    dark_tempest: 15,
    neo_awakening: 22,
  };

  // Spawn 5-class AI Hero Mirror Opponent
  const oppHp = Math.round(ARENA_FAIR_HP * (0.95 + (rank.aiAtkMult - 0.9) * 0.45));
  run.difficultyAtkMult = rank.aiAtkMult * 0.72;
  run.enemies.push({
    uid: run.nextUid++,
    type: opp.ranged ? 'boss_wraith' : 'boss_malakor',
    nameZh: `${rank.badge} ${opp.nameZh} [${rank.nameZh}]`,
    kind: 'boss',
    x: 780,
    y: 266,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    facing: -1,
    state: 'idle',
    hp: oppHp,
    maxHp: oppHp,
    hpBars: 3,
    armor: opp.heroClass === 'knight' ? 140 : 75,
    maxArmor: opp.heroClass === 'knight' ? 140 : 75,
    armorRegenTimer: 0,
    scale: 1.0,
    aiTimer: 0.45,
    attackCooldown: 0.7 / rank.aiSpeedMult,
    windupTimer: 0,
    windupDuration: 0.52 / rank.aiSpeedMult,
    attackPattern: opp.ranged ? 'ranged' : 'melee',
    hasHitCurrentSwing: false,
    hurtTimer: 0,
    flashTimer: 0,
    slowTimer: 0,
    juggleHits: 0,
    downTimer: 0,
    bleedStacks: 0,
    bleedTimer: 0,
    bleedTickAcc: 0,
    shockStacks: 0,
    shockTimer: 0,
    burnStacks: 0,
    burnTimer: 0,
    burnTickAcc: 0,
    groggyTimer: 0,
    raidSafeZoneTriggers: 0,
    telegraph: null,
    superArmor: false,
    enraged: false,
    arenaHeroClass: opponentClass,
    arenaComboDmg: 0,
    arenaComboResetTimer: 0,
  });

  run.events.push({
    type: 'room_enter',
    roomIndex: run.roomIndex,
    roomNameZh: `⚔ PKC 决斗场 · ${opp.nameZh}`,
    isBossRoom: true,
  });
}

function spawnWave(run: WorldRunState, room: RoomDef, waveIdx: number): void {
  const wave = room.waves[waveIdx];
  if (!wave) return;
  for (const sp of wave) {
    const def = ENEMIES[sp.type];
    const clampedY = clamp(sp.y, STAGE.corridor.minY, STAGE.corridor.maxY);
    run.enemies.push({
      uid: run.nextUid++,
      type: def.id,
      nameZh: def.nameZh,
      kind: def.kind,
      x: sp.x,
      y: clampedY,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: -1,
      state: 'idle',
      hp: Math.round(def.maxHp * run.difficultyHpMult),
      maxHp: Math.round(def.maxHp * run.difficultyHpMult),
      hpBars: def.hpBars ?? 1,
      armor: Math.round(
        def.maxArmor * Math.pow(run.difficultyHpMult, 0.65) * (run.towerAffix === 'fortified' ? 1.4 : 1),
      ),
      maxArmor: Math.round(
        def.maxArmor * Math.pow(run.difficultyHpMult, 0.65) * (run.towerAffix === 'fortified' ? 1.4 : 1),
      ),
      armorRegenTimer: 0,
      scale: def.scale,
      aiTimer: 0.25 + (run.nextUid % 4) * 0.12,
      attackCooldown: 0.75 + (run.nextUid % 3) * 0.25,
      windupTimer: 0,
      windupDuration: def.attackWindup,
      attackPattern: def.kind === 'ranged' ? 'ranged' : 'melee',
      hasHitCurrentSwing: false,
      hurtTimer: 0,
      flashTimer: 0,
      slowTimer: 0,
      juggleHits: 0,
      downTimer: 0,
      bleedStacks: 0,
      bleedTimer: 0,
      bleedTickAcc: 0,
      shockStacks: 0,
      shockTimer: 0,
      burnStacks: 0,
      burnTimer: 0,
      burnTickAcc: 0,
      groggyTimer: 0,
      raidSafeZoneTriggers: 0,
      telegraph: null,
      superArmor: def.maxArmor > 0 || def.kind === 'pillar',
      enraged: false,
    });
  }
}

export function bufferInputs(run: WorldRunState, input: InputSnapshot): void {
  if (run.phase !== 'playing') return;
  const p = run.player;
  let desired: SkillId | 'jump' | 'dodge' | null = null;
  if (input.dodgePressed) desired = 'dodge';
  else if (input.neoPressed) desired = 'neo_awakening';
  else if (input.rPressed) desired = 'dark_tempest';
  else if (input.ePressed) desired = 'draw_sword';
  else if (input.wPressed) desired = 'wave_sword';
  else if (input.qPressed) desired = 'dash_slash';
  else if (input.upperPressed) desired = 'upper';
  else if (input.attackPressed) desired = p.z > 6 ? 'air_slash' : 'atk1';
  else if (input.jumpPressed) desired = 'jump';

  if (desired) {
    p.bufferedAction = desired;
    p.bufferTimer = BUFFER_WINDOW;
  }
}

export function stepSimulation(
  run: WorldRunState,
  input: InputSnapshot,
  dt: number,
  rng: () => number = Math.random
): SimEvent[] {
  run.events = [];
  if (run.phase !== 'playing' || dt <= 0) return run.events;

  run.elapsedSec += dt;
  bufferInputs(run, input);

  stepPlayer(run, input, dt, rng);
  stepProjectiles(run, dt, rng);
  stepEnemies(run, dt, rng);
  stepHazards(run, dt);
  stepSafeZones(run, dt);
  stepDrops(run, dt);
  checkRoomProgression(run);

  return run.events;
}

const SKILL_CANCEL_RANK: Record<SkillId, number> = {
  atk1: 0,
  atk2: 0,
  atk3: 0,
  air_slash: 0,
  upper: 1,
  dash_slash: 2,
  wave_sword: 3,
  draw_sword: 4,
  dark_tempest: 5,
  neo_awakening: 6,
};

function canExecuteAction(run: WorldRunState, p: PlayerState, action: SkillId | 'jump' | 'dodge'): boolean {
  if (p.state === 'dead' || p.state === 'hurt' || p.state === 'dodge') return false;
  if (action === 'dodge') {
    return p.dodgeCooldown <= 0;
  }
  if (action === 'jump') {
    return p.z <= 0 && (p.state === 'idle' || p.state === 'run');
  }
  const actualId: SkillId =
    action === 'atk1' ? resolveBasicComboSkill(p) : action;
  // Lv.20 Second Awakening gate (unlocked freely inside Room 6 Training Room for instant preview!)
  if (actualId === 'neo_awakening' && p.level < 20 && run.roomIndex !== 6) {
    return false;
  }
  const def = SKILLS[actualId];
  if (p.cooldowns[actualId] > 0) return false;
  if (p.mp < def.mpCost) return false;

  if (p.state === 'idle' || p.state === 'run') return true;
  if (p.state === 'jump') {
    return actualId === 'air_slash' || actualId === 'dash_slash';
  }
  if (p.state === 'attack' && p.activeSkill) {
    const cur = SKILLS[p.activeSkill];
    // DNF Muscle Shift (柔化取消): allow cancelling lower-tier skill into higher-tier skill right after activeStart!
    const isMuscleShift =
      SKILL_CANCEL_RANK[actualId] > SKILL_CANCEL_RANK[p.activeSkill] &&
      SKILL_CANCEL_RANK[p.activeSkill] >= 1 &&
      p.skillTimer >= cur.activeStart;
    const inCancelWindow = p.skillTimer >= cur.cancelStart;
    if (!inCancelWindow && !isMuscleShift) return false;
    if (actualId !== p.activeSkill) return true;
    return false;
  }
  return false;
}

function resolveBasicComboSkill(p: PlayerState): SkillId {
  if (p.z > 6) return 'air_slash';
  if (p.activeSkill === 'atk1') return 'atk2';
  if (p.activeSkill === 'atk2') return 'atk3';
  if (p.comboResetTimer > 0 && p.comboStep === 1) return 'atk2';
  if (p.comboResetTimer > 0 && p.comboStep === 2) return 'atk3';
  return 'atk1';
}

function startPlayerSkill(run: WorldRunState, requested: SkillId): void {
  const p = run.player;
  const prevSkill = p.state === 'attack' ? p.activeSkill : null;
  const skillId: SkillId = requested === 'atk1' ? resolveBasicComboSkill(p) : requested;
  const isMuscleShift =
    prevSkill !== null &&
    SKILL_CANCEL_RANK[skillId] > SKILL_CANCEL_RANK[prevSkill] &&
    SKILL_CANCEL_RANK[prevSkill] >= 1;
  const def = SKILLS[skillId];
  p.mp = Math.max(0, p.mp - def.mpCost);
  const cdr = Math.min(0.55, Math.max(0, p.cooldownReduction + (p.boons?.cdrBonus ?? 0)));
  p.cooldowns[skillId] = Number((def.cooldown * (1 - cdr)).toFixed(2));
  p.state = 'attack';
  p.activeSkill = skillId;
  p.skillTimer = 0;
  p.hitTargets = {};
  p.projectileSpawned = false;
  p.superArmor = def.superArmor;
  p.muscleShiftBuff = isMuscleShift;

  if (skillId === 'atk1') {
    p.comboStep = 1;
    p.comboResetTimer = 0.55;
  } else if (skillId === 'atk2') {
    p.comboStep = 2;
    p.comboResetTimer = 0.58;
  } else if (skillId === 'atk3') {
    p.comboStep = 0;
    p.comboResetTimer = 0;
  }

  run.events.push({
    type: 'skill_cast',
    skillId,
    x: p.x,
    y: p.y,
    z: p.z,
    facing: p.facing,
    vfx: def.vfx,
    muscleShift: isMuscleShift,
  });
}

function stepPlayer(
  run: WorldRunState,
  input: InputSnapshot,
  dt: number,
  rng: () => number
): void {
  const p = run.player;

  // Timers & passive MP regen
  p.mp = Math.min(p.maxMp, p.mp + 7.5 * dt);
  for (const key of Object.keys(p.cooldowns) as SkillId[]) {
    if (p.cooldowns[key] > 0) p.cooldowns[key] = Math.max(0, p.cooldowns[key] - dt);
  }
  if (p.dodgeCooldown > 0) p.dodgeCooldown = Math.max(0, p.dodgeCooldown - dt);
  if (p.petCooldown > 0) p.petCooldown = Math.max(0, p.petCooldown - dt);
  if (p.petBuffTimer > 0) p.petBuffTimer = Math.max(0, p.petBuffTimer - dt);
  if (p.perfectDodgeWindow > 0) p.perfectDodgeWindow = Math.max(0, p.perfectDodgeWindow - dt);

  // Tab Pet Active Skill (can be triggered anytime without interrupting player combos!)
  if (input.petSkillPressed && p.petCooldown <= 0 && p.state !== 'dead') {
    const cdr = Math.min(0.45, Math.max(0, p.cooldownReduction));
    p.petCooldown = Number((10.0 * (1 - cdr)).toFixed(2));
    const anchorX = clamp(p.x + p.facing * 78, 48, STAGE.corridor.roomWidth - 48);
    const anchorY = p.y;
    let pulledCount = 0;

    if (p.activePet === 'star_dragon') {
      p.petBuffTimer = 6.0;
    } else if (p.activePet === 'moon_cat') {
      p.mp = Math.min(p.maxMp, p.mp + 40);
    }

    const pullRadius = p.activePet === 'sakura_spirit' ? 460 : 320;
    for (const e of run.enemies) {
      if (e.state === 'dead') continue;
      const d = Math.hypot(e.x - p.x, (e.y - p.y) * 1.4);
      if (d <= pullRadius) {
        if (e.kind !== 'pillar' && e.kind !== 'dummy' && e.kind !== 'boss') {
          e.x = clamp(anchorX + ((e.uid % 3) - 1) * 18, 40, STAGE.corridor.roomWidth - 40);
          e.y = clamp(anchorY + ((e.uid % 5) - 2) * 5, STAGE.corridor.minY, STAGE.corridor.maxY);
          pulledCount += 1;
        }
        if (p.activePet === 'moon_cat' && e.kind !== 'pillar' && e.kind !== 'dummy') {
          e.slowTimer = Math.max(e.slowTimer, 3.6);
        }
        applyHitToEnemy(
          run,
          e,
          {
            damage: p.activePet === 'sakura_spirit' ? 76 : p.activePet === 'star_dragon' ? 58 : 48,
            critChance: 0.25,
            knockbackX: 25,
            launchVz: p.activePet === 'sakura_spirit' ? 140 : 0,
            hitstun: 0.45,
            armorBreak: p.activePet === 'moon_cat' ? 95 : 42,
            tier: 'medium',
            vfx: 'pet_burst',
            sourceSkill: 'pet',
          },
          rng,
        );
      }
    }
    run.events.push({
      type: 'pet_skill',
      petId: p.activePet,
      x: anchorX,
      y: anchorY,
      pulledCount,
    });
  }
  if (p.perfectDodgeBuffTimer > 0) p.perfectDodgeBuffTimer = Math.max(0, p.perfectDodgeBuffTimer - dt);
  if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  if (p.flashTimer > 0) p.flashTimer = Math.max(0, p.flashTimer - dt);
  if (p.comboResetTimer > 0) {
    p.comboResetTimer = Math.max(0, p.comboResetTimer - dt);
    if (p.comboResetTimer === 0) p.comboStep = 0;
  }
  if (p.comboTimer > 0) {
    p.comboTimer = Math.max(0, p.comboTimer - dt);
    if (p.comboTimer === 0) p.hitCount = 0;
  }
  if (p.bufferTimer > 0) {
    p.bufferTimer = Math.max(0, p.bufferTimer - dt);
    if (p.bufferTimer === 0) p.bufferedAction = null;
  }

  const moveX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const moveY = (input.down ? 1 : 0) - (input.up ? 1 : 0);

  // Consume buffered action when legal
  if (p.bufferedAction && canExecuteAction(run, p, p.bufferedAction)) {
    const act = p.bufferedAction;
    p.bufferedAction = null;
    p.bufferTimer = 0;
    if (act === 'dodge') {
      const cdr = Math.min(0.4, Math.max(0, p.cooldownReduction));
      p.state = 'dodge';
      p.activeSkill = null;
      p.superArmor = false;
      p.dodgeTimer = 0.25;
      p.invulnTimer = Math.max(p.invulnTimer, 0.26);
      p.perfectDodgeWindow = 0.22;
      if (p.boons && p.boons.dodgeShockwaveRatio > 0) {
        const burstDmg = Math.max(24, Math.round(42 * p.atkPower * p.boons.dodgeShockwaveRatio));
        for (const enemy of run.enemies) {
          if (enemy.state === 'dead') continue;
          if (Math.hypot(enemy.x - p.x, (enemy.y - p.y) * 1.4) <= 165) {
            enemy.hp = Math.max(0, enemy.hp - burstDmg);
            enemy.flashTimer = 0.12;
          }
        }
        run.events.push({ type: 'boon_burst', kind: 'thunder_dodge', x: p.x, y: p.y, damage: burstDmg });
      }
      p.dodgeCooldown = Number((1.15 * (1 - cdr)).toFixed(2));
      let dx = moveX;
      let dy = moveY;
      if (dx === 0 && dy === 0) dx = p.facing;
      const len = Math.hypot(dx, dy) || 1;
      const spd = p.heroClass === 'mage' ? 620 : 540;
      p.vx = (dx / len) * spd;
      p.vy = (dy / len) * (spd * 0.65);
      if (dx !== 0) p.facing = dx > 0 ? 1 : -1;
      run.events.push({ type: 'dodge', x: p.x, y: p.y, facing: p.facing, heroClass: p.heroClass });
    } else if (act === 'jump') {
      p.state = 'jump';
      p.vz = PLAYER_JUMP_VZ;
      run.events.push({ type: 'jump', x: p.x, y: p.y });
    } else {
      // Allow turning into held direction right before executing a skill
      if (input.left && !input.right) p.facing = -1;
      else if (input.right && !input.left) p.facing = 1;
      startPlayerSkill(run, act);
    }
  }

  if (p.state === 'dodge') {
    p.dodgeTimer -= dt;
    if (p.dodgeTimer <= 0) {
      p.vx *= 0.25;
      p.vy = 0;
      p.state = p.z > 0 ? 'jump' : 'idle';
    }
  } else if (p.state === 'hurt') {
    p.hurtTimer -= dt;
    p.vx *= Math.pow(0.08, dt);
    p.vy = 0;
    if (p.hurtTimer <= 0) {
      p.state = p.z > 0 ? 'jump' : 'idle';
    }
  } else if (p.state === 'attack' && p.activeSkill) {
    const def = SKILLS[p.activeSkill];
    const isMage = p.heroClass === 'mage';
    const isAssassin = p.heroClass === 'assassin';
    const isBlade = p.heroClass === 'blade';
    const isGunner = p.heroClass === 'gunner';
    const runes = p.runes ?? { s1: 'A', s2: 'A', s3: 'A', s4: 'A' };
    p.skillTimer += dt * (isBlade || isGunner ? 1.15 : 1.0);

    // Assassin H (瞬影背刺): Blink directly behind the nearest living enemy on startup!
    if (isAssassin && p.activeSkill === 'dash_slash' && !p.projectileSpawned && p.skillTimer >= def.activeStart) {
      let nearest: EnemyState | null = null;
      let bestDist = Infinity;
      for (const e of run.enemies) {
        if (e.state === 'dead') continue;
        const d = Math.hypot(e.x - p.x, (e.y - p.y) * 1.4);
        if (d < bestDist) {
          bestDist = d;
          nearest = e;
        }
      }
      if (nearest && bestDist <= 380) {
        const behindDir: 1 | -1 = nearest.x >= p.x ? 1 : -1;
        p.x = clamp(nearest.x + behindDir * 44, 34, STAGE.corridor.roomWidth - 34);
        p.y = clamp(nearest.y, STAGE.corridor.minY, STAGE.corridor.maxY);
        p.facing = nearest.x >= p.x ? 1 : -1;
      }
    }

    // Movement during active skill
    if (p.skillTimer >= def.activeStart * 0.5 && p.skillTimer <= def.activeEnd) {
      if (isMage && p.activeSkill === 'dash_slash') {
        p.vx = -p.facing * 170;
      } else if (isMage && (p.activeSkill === 'atk1' || p.activeSkill === 'atk2' || p.activeSkill === 'atk3')) {
        p.vx = p.facing * 15;
      } else if (isBlade && p.activeSkill === 'dash_slash') {
        p.vx = p.facing * def.moveSpeedX * 1.32;
      } else if (isAssassin && p.activeSkill === 'dash_slash') {
        p.vx = p.facing * 120;
      } else if (isAssassin) {
        p.vx = p.facing * def.moveSpeedX * 1.25;
      } else {
        p.vx = p.facing * def.moveSpeedX;
      }
    } else {
      p.vx *= Math.pow(0.02, dt);
    }
    p.vy = 0;

    // Ranged projectile skills (Class + Rune A/B variants!)
    const mageShoots =
      isMage &&
      (p.activeSkill === 'atk1' ||
        p.activeSkill === 'atk2' ||
        p.activeSkill === 'atk3' ||
        p.activeSkill === 'air_slash' ||
        p.activeSkill === 'wave_sword' ||
        p.activeSkill === 'draw_sword');
    const assassinShoots =
      isAssassin &&
      (p.activeSkill === 'wave_sword' ||
        p.activeSkill === 'atk3' ||
        (p.activeSkill === 'dash_slash' && runes.s1 === 'B'));
    const gunnerShoots =
      isGunner &&
      (p.activeSkill === 'atk1' ||
        p.activeSkill === 'atk2' ||
        p.activeSkill === 'atk3' ||
        p.activeSkill === 'upper' ||
        p.activeSkill === 'air_slash' ||
        p.activeSkill === 'dash_slash' ||
        p.activeSkill === 'wave_sword' ||
        p.activeSkill === 'draw_sword');
    const knightRuneS1Shoots =
      !isMage && !isAssassin && !isBlade && !isGunner && p.activeSkill === 'dash_slash' && runes.s1 === 'B';
    const fivePieceFormShoots =
      p.fivePieceFormEnabled && (p.activeSkill === 'dash_slash' || p.activeSkill === 'draw_sword');

    if (
      (def.spawnsProjectile || mageShoots || assassinShoots || gunnerShoots || knightRuneS1Shoots || fivePieceFormShoots) &&
      !p.projectileSpawned &&
      p.skillTimer >= def.activeStart
    ) {
      p.projectileSpawned = true;
      const lvBonus = getSkillLevelDamageMult(p, p.activeSkill);
      const spawnProj = (opts: {
        dy?: number;
        dirMult?: 1 | -1;
        speed: number;
        radX: number;
        radY: number;
        dmg: number;
        critBonus?: number;
        piercing: boolean;
        maxLife: number;
        style: ProjectileState['style'];
      }) => {
        const dir = (p.facing * (opts.dirMult ?? 1)) as 1 | -1;
        run.projectiles.push({
          uid: run.nextUid++,
          owner: 'player',
          x: p.x + dir * 28,
          y: clamp(p.y + (opts.dy ?? 0), STAGE.corridor.minY, STAGE.corridor.maxY),
          z: p.z + 18,
          vx: dir * opts.speed,
          damage: Math.max(1, Math.round(opts.dmg * lvBonus)),
          critChance: def.critChance + (opts.critBonus ?? 0),
          knockbackX: def.knockbackX,
          launchVz: def.launchVz,
          armorBreak: def.armorBreak,
          radiusX: opts.radX,
          radiusY: opts.radY,
          life: 0,
          maxLife: opts.maxLife,
          piercing: opts.piercing,
          hitIds: [],
          style: opts.style,
          sourceSkill: p.activeSkill ?? undefined,
        });
      };

      if (isGunner) {
        if (p.activeSkill === 'draw_sword') {
          // 移动乱射旋风: High-velocity 5-lane piercing barrage (+ 3-lane rear 360° salvo!)
          for (const dy of [-32, -16, 0, 16, 32]) {
            spawnProj({
              dy,
              speed: 860,
              radX: 32,
              radY: 26,
              dmg: def.damage * (runes.s3 === 'B' ? 0.56 : 0.48),
              critBonus: 0.18,
              piercing: true,
              maxLife: 0.78,
              style: 'silver_bullet',
            });
          }
          for (const dy of [-18, 0, 18]) {
            spawnProj({
              dy,
              dirMult: -1,
              speed: 820,
              radX: 28,
              radY: 24,
              dmg: def.damage * (runes.s3 === 'B' ? 0.48 : 0.36),
              critBonus: 0.16,
              piercing: true,
              maxLife: 0.7,
              style: 'silver_bullet',
            });
          }
        } else if (p.activeSkill === 'wave_sword') {
          for (const dy of [-28, -14, 0, 14, 28]) {
            spawnProj({
              dy,
              speed: 780,
              radX: 28,
              radY: 22,
              dmg: def.damage * (runes.s2 === 'B' ? 0.56 : 0.48),
              critBonus: 0.16,
              piercing: true,
              maxLife: 0.72,
              style: 'silver_bullet',
            });
          }
        } else if (p.activeSkill === 'dash_slash') {
          const count = runes.s1 === 'B' ? [-22, -11, 0, 11, 22] : [-14, 0, 14];
          for (const dy of count) {
            spawnProj({
              dy,
              speed: 820,
              radX: 26,
              radY: 20,
              dmg: def.damage * 0.62,
              critBonus: 0.14,
              piercing: true,
              maxLife: 0.74,
              style: 'silver_bullet',
            });
          }
        } else if (p.activeSkill === 'upper') {
          // 远程浮空爆破狙击弹 (launches distant enemies skyward!)
          spawnProj({
            speed: 860,
            radX: 34,
            radY: 28,
            dmg: def.damage * 1.05,
            critBonus: 0.16,
            piercing: true,
            maxLife: 0.74,
            style: 'silver_bullet',
          });
        } else if (p.activeSkill === 'atk3') {
          for (const dy of [-11, 0, 11]) {
            spawnProj({
              dy,
              speed: 880,
              radX: 26,
              radY: 20,
              dmg: def.damage * 0.54,
              critBonus: 0.14,
              piercing: true,
              maxLife: 0.72,
              style: 'silver_bullet',
            });
          }
        } else if (p.activeSkill === 'atk2') {
          // 双枪交替连射 (2 crisp offset high-speed bullets!)
          for (const dy of [-7, 7]) {
            spawnProj({
              dy,
              speed: 860,
              radX: 24,
              radY: 20,
              dmg: def.damage * 0.62,
              critBonus: 0.12,
              piercing: false,
              maxLife: 0.72,
              style: 'silver_bullet',
            });
          }
        } else {
          spawnProj({
            speed: 850,
            radX: 26,
            radY: 22,
            dmg: def.damage * 1.02,
            critBonus: 0.12,
            piercing: false,
            maxLife: 0.74,
            style: 'silver_bullet',
          });
        }
      } else if (isBlade) {
        for (const t of [
          { dy: -12, spd: 594, dmg: 0.65 },
          { dy: 12, spd: 526, dmg: 0.65 },
        ]) {
          spawnProj({
            dy: t.dy,
            speed: t.spd,
            radX: 46,
            radY: 44,
            dmg: def.damage * t.dmg,
            critBonus: 0.06,
            piercing: true,
            maxLife: 0.92,
            style: 'crimson_wave',
          });
        }
      } else if (isAssassin) {
        if (p.activeSkill === 'wave_sword' && runes.s2 === 'B') {
          // Assassin J Rune B: 5-way Venom Shuriken Fan!
          for (const dy of [-28, -14, 0, 14, 28]) {
            spawnProj({
              dy,
              speed: 620,
              radX: 28,
              radY: 22,
              dmg: def.damage * 0.56,
              critBonus: 0.12,
              piercing: true,
              maxLife: 0.78,
              style: 'venom_dart',
            });
          }
        } else if (p.activeSkill === 'wave_sword') {
          // Assassin J Rune A: Twin piercing Venom Darts!
          for (const dy of [-12, 12]) {
            spawnProj({
              dy,
              speed: 640,
              radX: 34,
              radY: 26,
              dmg: def.damage * 0.74,
              critBonus: 0.14,
              piercing: true,
              maxLife: 0.82,
              style: 'venom_dart',
            });
          }
        } else {
          // Assassin atk3 bonus dart OR H Rune B venom dart
          spawnProj({
            speed: 650,
            radX: 30,
            radY: 24,
            dmg: def.damage * 0.65,
            critBonus: 0.15,
            piercing: p.activeSkill === 'dash_slash',
            maxLife: 0.72,
            style: 'venom_dart',
          });
        }
      } else if (isMage) {
        if (p.activeSkill === 'atk3') {
          const offsets = [
            { dy: -16, spd: 508, dmg: 0.52 },
            { dy: 0, spd: 583, dmg: 0.64 },
            { dy: 16, spd: 508, dmg: 0.52 },
          ];
          for (const o of offsets) {
            spawnProj({
              dy: o.dy,
              speed: o.spd,
              radX: 28,
              radY: 28,
              dmg: def.damage * o.dmg,
              critBonus: 0.04,
              piercing: false,
              maxLife: 0.85,
              style: 'arcane_bolt',
            });
          }
        } else if (p.activeSkill === 'wave_sword' && runes.s2 === 'B') {
          // Mage J Rune B: Triple-Forked Lightning Lances!
          for (const dy of [-22, 0, 22]) {
            spawnProj({
              dy,
              speed: 590,
              radX: 46,
              radY: 32,
              dmg: def.damage * 0.68,
              piercing: true,
              maxLife: 0.92,
              style: 'lightning_chain',
            });
          }
        } else if (p.activeSkill === 'draw_sword' && runes.s3 === 'B') {
          // Mage K Rune B: Triple Parallel Solar Beams!
          for (const dy of [-24, 0, 24]) {
            spawnProj({
              dy,
              speed: 680,
              radX: 68,
              radY: 32,
              dmg: def.damage * 0.76,
              piercing: true,
              maxLife: 0.76,
              style: 'star_beam',
            });
          }
        } else {
          const style: ProjectileState['style'] =
            p.activeSkill === 'wave_sword'
              ? 'lightning_chain'
              : p.activeSkill === 'draw_sword'
                ? 'star_beam'
                : 'arcane_bolt';
          spawnProj({
            speed: style === 'star_beam' ? 680 : style === 'lightning_chain' ? 580 : 540,
            radX: style === 'star_beam' ? 78 : style === 'lightning_chain' ? 52 : 28,
            radY: style === 'star_beam' ? 52 : style === 'lightning_chain' ? 44 : 28,
            dmg: def.damage * (style === 'star_beam' ? 1.25 : 1.0),
            piercing: style !== 'arcane_bolt',
            maxLife: style === 'arcane_bolt' ? 0.82 : style === 'star_beam' ? 0.75 : 0.98,
            style,
          });
        }
      } else {
        // Knight projectiles (J Wave Sword Rune A/B, or H Rune B Crimson Solar Wave)
        if (p.activeSkill === 'wave_sword' && runes.s2 === 'B') {
          for (const dy of [-15, 15]) {
            spawnProj({
              dy,
              speed: 460,
              radX: 34,
              radY: 26,
              dmg: def.damage * 0.75,
              piercing: true,
              maxLife: 0.95,
              style: 'dark_wave',
            });
          }
        } else if (knightRuneS1Shoots) {
          spawnProj({
            speed: 520,
            radX: 38,
            radY: 28,
            dmg: def.damage * 0.95,
            piercing: true,
            maxLife: 0.85,
            style: 'crimson_wave',
          });
        } else {
          spawnProj({
            speed: 430,
            radX: 30,
            radY: 26,
            dmg: def.damage,
            piercing: true,
            maxLife: 0.98,
            style: 'dark_wave',
          });
        }
      }
    }

    // Active hitbox evaluation (Knight melee, Blade greatsword, Assassin slashes, Gunner K/L/O AoE, Mage AoE!)
    const isMeleeOrAoe =
      (!def.spawnsProjectile && !mageShoots && !gunnerShoots) ||
      p.activeSkill === 'neo_awakening' ||
      (isAssassin && (p.activeSkill === 'atk3' || p.activeSkill === 'dash_slash'));
    if (isMeleeOrAoe && p.skillTimer >= def.activeStart && p.skillTimer <= def.activeEnd) {
      let effOffsetX =
        isMage && p.activeSkill === 'upper'
          ? 135
          : isMage && p.activeSkill === 'dash_slash'
            ? 24
            : isBlade
              ? Math.round(def.offsetX * 1.12)
              : isGunner && (p.activeSkill === 'dark_tempest' || p.activeSkill === 'neo_awakening')
                ? 240
                : isAssassin && p.activeSkill === 'draw_sword'
                  ? 105
                  : def.offsetX;
      let effRangeX =
        isMage && p.activeSkill === 'dash_slash'
          ? runes.s1 === 'B'
            ? 324
            : 240
          : isBlade && p.activeSkill === 'dark_tempest'
            ? 320
            : isBlade && p.activeSkill === 'draw_sword'
              ? Math.round(def.rangeX * 1.28)
              : isBlade
                ? Math.round(def.rangeX * 1.18)
                : isAssassin && p.activeSkill === 'draw_sword'
                  ? 275
                  : isAssassin && p.activeSkill === 'dark_tempest'
                    ? 390
                    : isMage && p.activeSkill === 'dark_tempest'
                      ? runes.s4 === 'B'
                        ? 410
                        : 340
                      : isGunner && p.activeSkill === 'draw_sword'
                        ? runes.s3 === 'B'
                          ? 410
                          : 340
                        : isGunner && p.activeSkill === 'dark_tempest'
                          ? 420
                          : !isMage && !isAssassin && !isBlade && !isGunner && p.activeSkill === 'draw_sword' && runes.s3 === 'B'
                            ? Math.round(def.rangeX * 1.4)
                            : !isMage && !isAssassin && !isBlade && !isGunner && p.activeSkill === 'dark_tempest' && runes.s4 === 'B'
                              ? Math.round(def.rangeX * 1.25)
                              : def.rangeX;
      let effRangeY =
        (isMage || isAssassin || isBlade || isGunner) &&
        (p.activeSkill === 'dash_slash' || p.activeSkill === 'dark_tempest' || p.activeSkill === 'draw_sword')
          ? Math.max(def.rangeY, 76)
          : def.rangeY;
      if (isAssassin && p.activeSkill === 'dash_slash') {
        effOffsetX = 36;
        effRangeX = Math.max(effRangeX, 115);
      }

      // Compute rune + SP skill level adjusted effective skill stats
      const spDmgMult = getSkillLevelDamageMult(p, p.activeSkill);
      const spRangeMult = getSkillLevelRangeMult(p, p.activeSkill);
      effRangeX = Math.round(effRangeX * spRangeMult);
      let effDmg = Math.round(def.damage * spDmgMult);
      let effCrit = def.critChance;
      let effBreak = def.armorBreak;
      if (isGunner) {
        effCrit += 0.12;
        if (p.activeSkill === 'draw_sword' && runes.s3 === 'B') effDmg = Math.round(effDmg * 1.24);
        if (p.activeSkill === 'dark_tempest' && runes.s4 === 'B') {
          effCrit += 0.25;
          effDmg = Math.round(effDmg * 1.25);
        }
      } else if (isBlade) {
        effCrit += 0.06;
      } else if (isAssassin) {
        effCrit += 0.1;
        if (p.activeSkill === 'dash_slash') effCrit += 0.22;
        if (p.activeSkill === 'draw_sword' && runes.s3 === 'B') effBreak *= 2.0;
        if (p.activeSkill === 'dark_tempest' && runes.s4 === 'B') {
          effCrit = 1.0;
          effDmg = Math.round(effDmg * 1.3);
        }
      } else if (isMage) {
        if (p.activeSkill === 'dark_tempest' && runes.s4 === 'B') effDmg = Math.round(effDmg * 1.28);
      } else {
        if (p.activeSkill === 'draw_sword' && runes.s3 === 'B') effBreak *= 2.0;
        if (p.activeSkill === 'dark_tempest' && runes.s4 === 'B') effDmg = Math.round(effDmg * 1.28);
      }

      const effDef = {
        ...def,
        damage: effDmg,
        critChance: effCrit,
        armorBreak: effBreak,
        sourceSkill: p.activeSkill ?? undefined,
      };
      const boxCenterX = p.x + p.facing * effOffsetX;
      for (const enemy of run.enemies) {
        if (enemy.state === 'dead') continue;
        if (enemy.downTimer > 0 && def.launchVz <= 0) continue;
        const lastHitAt = p.hitTargets[enemy.uid];
        if (lastHitAt !== undefined) {
          if (!def.multiHitInterval || p.skillTimer - lastHitAt < def.multiHitInterval) {
            continue;
          }
        }
        const dx = Math.abs(enemy.x - boxCenterX);
        const dy = Math.abs(enemy.y - p.y);
        const dz = Math.abs(enemy.z - p.z);
        if (dx <= effRangeX * 0.5 + 16 * enemy.scale && dy <= effRangeY && dz <= 72) {
          p.hitTargets[enemy.uid] = p.skillTimer;
          applyHitToEnemy(run, enemy, effDef, rng);
          // Mage H Rune B: Absolute Zero frost slow!
          if (isMage && p.activeSkill === 'dash_slash' && runes.s1 === 'B') {
            enemy.slowTimer = Math.max(enemy.slowTimer, 3.2);
          }
          // Assassin K Rune B: Blood Blade Leech!
          if (isAssassin && p.activeSkill === 'draw_sword' && runes.s3 === 'B' && p.hp > 0 && p.hp < p.maxHp) {
            const heal = Math.max(24, Math.round(p.maxHp * 0.05));
            p.hp = Math.min(p.maxHp, p.hp + heal);
            run.events.push({ type: 'lifesteal', x: p.x, y: p.y, amount: heal });
          }
        }
      }
    }

    if (p.skillTimer >= def.duration) {
      p.activeSkill = null;
      p.superArmor = false;
      p.state = p.z > 0 ? 'jump' : 'idle';
    }
  } else if (p.state !== 'dead') {
    if (moveX !== 0) p.facing = moveX > 0 ? 1 : -1;
    let nx = moveX;
    let ny = moveY;
    if (nx !== 0 && ny !== 0) {
      nx *= 0.7071;
      ny *= 0.7071;
    }
    const speedMult = (p.heroClass === 'assassin' ? 1.15 : 1.0) * (1 + (p.boons?.moveSpeedBonus ?? 0));
    p.vx = nx * PLAYER_SPEED_X * speedMult;
    p.vy = ny * PLAYER_SPEED_Y * speedMult;
    if (p.z <= 0) {
      p.state = nx !== 0 || ny !== 0 ? 'run' : 'idle';
    }
  }

  // Integrate X / Y / Z
  p.x = clamp(p.x + p.vx * dt, 30, STAGE.corridor.roomWidth - 30);
  p.y = clamp(p.y + p.vy * dt, STAGE.corridor.minY, STAGE.corridor.maxY);

  if (p.z > 0 || p.vz > 0) {
    // Slightly gentler gravity during mid-air slash for crisp anime air hangtime
    const gScale = p.state === 'attack' && p.activeSkill === 'air_slash' ? 0.45 : 1.0;
    p.vz -= GRAVITY * gScale * dt;
    p.z += p.vz * dt;
    if (p.z <= 0) {
      p.z = 0;
      p.vz = 0;
      if (p.state === 'jump') p.state = 'idle';
      run.events.push({ type: 'land', x: p.x, y: p.y });
    }
  }
}

function getSkillLevelFor(p: PlayerState, skillId: SkillId | null): number {
  const lv = p.skillLevels ?? { s1: 1, s2: 1, s3: 1, s4: 1 };
  if (skillId === 'dash_slash') return lv.s1;
  if (skillId === 'wave_sword') return lv.s2;
  if (skillId === 'draw_sword') return lv.s3;
  if (skillId === 'dark_tempest') return lv.s4;
  return 1;
}

function getSkillLevelDamageMult(p: PlayerState, skillId: SkillId | null): number {
  const level = Math.max(1, getSkillLevelFor(p, skillId));
  const perLv = skillId === 'dark_tempest' ? 0.12 : 0.1;
  return 1 + (level - 1) * perLv;
}

function getSkillLevelRangeMult(p: PlayerState, skillId: SkillId | null): number {
  const level = Math.max(1, getSkillLevelFor(p, skillId));
  return 1 + (level - 1) * 0.03;
}

function applyHitToEnemy(
  run: WorldRunState,
  enemy: EnemyState,
  def: Pick<
    SkillDef,
    'damage' | 'critChance' | 'knockbackX' | 'launchVz' | 'hitstun' | 'armorBreak' | 'tier' | 'vfx'
  > & { sourceSkill?: SkillId | 'pet' | 'starfall' },
  rng: () => number
): void {
  const p = run.player;
  const hasPerfectCounter = p.perfectDodgeBuffTimer > 0;
  if (hasPerfectCounter) p.perfectDodgeBuffTimer = 0;
  const isCounterHit = enemy.kind !== 'pillar' && enemy.kind !== 'dummy' && enemy.state === 'attack';
  const isGroggy = enemy.groggyTimer > 0;
  const isAirborne = enemy.z > 6;
  const isOtg = enemy.state === 'down';
  const b = p.boons;
  const isSlowed = enemy.slowTimer > 0;
  const comboCrit = b && p.hitCount >= 20 ? b.combo20CritBonus : 0;
  const superCrit = b && b.superconductActive && isSlowed ? 0.25 : 0;
  const effCrit = Math.min(0.95, def.critChance + p.critRateBonus + (b?.critRateBonus ?? 0) + comboCrit + superCrit);
  const crit = hasPerfectCounter || rng() < effCrit;
  const variance = 0.92 + rng() * 0.16;
  const perfectMult = hasPerfectCounter ? 1.35 : 1.0;
  const counterMult = isCounterHit ? 1.25 + (p.counterBonusMult || 0) + (b?.counterDmgBonus ?? 0) : 1.0;
  const groggyMult = isGroggy ? 1.5 : 1.0;
  const shiftMult = p.muscleShiftBuff ? 1.12 : 1.0;
  const boonDmgMult =
    (b?.damageMult ?? 1.0) *
    (b && p.hitCount >= 10 ? 1 + b.combo10DmgBonus : 1.0) *
    (b && isSlowed ? 1 + b.vsSlowedDmgBonus : 1.0) *
    (b && b.executeThreshold > 0 && enemy.hp / Math.max(1, enemy.maxHp) <= b.executeThreshold
      ? 1 + b.executeDmgBonus
      : 1.0);
  const critMult = crit ? 1.55 + (b?.critDamageBonus ?? 0) : 1.0;
  const petBuffMult = p.petBuffTimer > 0 ? 1.18 : 1.0;
  const rawDamage =
    def.damage *
    p.atkPower *
    critMult *
    perfectMult *
    counterMult *
    groggyMult *
    shiftMult *
    petBuffMult *
    boonDmgMult *
    variance;
  const finalDamage = Math.max(1, Math.round(rawDamage));

  enemy.hp = Math.max(0, enemy.hp - finalDamage);
  if (enemy.kind === 'dummy' && enemy.hp < enemy.maxHp * 0.5) {
    enemy.hp = enemy.maxHp; // Training Sandbag never dies!
  }
  enemy.flashTimer = 0.1;
  if ((p.frostSlowEnabled || b?.frostSlowEnabled) && enemy.kind !== 'pillar' && enemy.kind !== 'dummy') {
    enemy.slowTimer = Math.max(enemy.slowTimer, b?.frostSlowEnabled ? 3.0 : 2.4);
  }
  if (isCounterHit && b && b.counterCdRefund > 0) {
    for (const sk of ['dash_slash', 'wave_sword', 'draw_sword', 'dark_tempest'] as SkillId[]) {
      p.cooldowns[sk] = Math.max(0, Number((p.cooldowns[sk] - b.counterCdRefund).toFixed(2)));
    }
  }
  p.hitCount += 1;
  p.maxCombo = Math.max(p.maxCombo, p.hitCount);
  p.comboTimer = 2.8;
  p.mp = Math.min(p.maxMp, p.mp + 2.5 + (crit && b ? b.critHealMp : 0));
  p.score += crit ? 28 : isCounterHit ? 24 : 12;

  // 2pc Set Bonus + Frost Siphon Boon: Lifesteal on critical hit
  if (crit && (p.lifestealPct > 0 || (b && b.critHealHpPct > 0)) && p.hp > 0 && p.hp < p.maxHp) {
    const setHeal = p.lifestealPct > 0 ? Math.min(Math.max(18, Math.round(p.maxHp * 0.04)), Math.max(12, Math.round(finalDamage * p.lifestealPct))) : 0;
    const boonHeal = b && b.critHealHpPct > 0 ? Math.max(14, Math.round(p.maxHp * b.critHealHpPct)) : 0;
    const heal = setHeal + boonHeal;
    if (heal > 0) {
      p.hp = Math.min(p.maxHp, p.hp + heal);
      run.events.push({ type: 'lifesteal', x: p.x, y: p.y, amount: heal });
    }
  }

  // 8pc Set Bonus + Thunder Strike / Superconduct Boon: Lightning proc on crit (or guaranteed vs slowed!)
  const superProc = Boolean(b && b.superconductActive && isSlowed);
  const lightningChance = superProc ? 1.0 : Math.max(p.starfallProcChance, b?.lightningProcChance ?? 0);
  if ((crit || superProc) && lightningChance > 0 && enemy.hp > 0 && rng() < lightningChance) {
    const ratio = Math.max(0.45, b?.lightningDmgRatio ?? 0.45);
    const bonusDmg = Math.max(12, Math.round(finalDamage * ratio));
    enemy.hp = Math.max(0, enemy.hp - bonusDmg);
    p.score += 35;
    run.events.push({ type: 'starfall_proc', x: enemy.x, y: enemy.y, damage: bonusDmg });
  }

  // DNF 110-Cap Status Ailments (Bleed / Shock / Burn)!
  if (enemy.hp > 0 && enemy.kind !== 'pillar') {
    if (enemy.shockTimer > 0 && enemy.shockStacks > 0) {
      const shockDmg = Math.max(8, Math.round(finalDamage * (0.08 + enemy.shockStacks * 0.03)));
      enemy.hp = Math.max(0, enemy.hp - shockDmg);
      if (enemy.kind === 'dummy' && enemy.hp < enemy.maxHp * 0.5) enemy.hp = enemy.maxHp;
      run.events.push({ type: 'ailment_tick', kind: 'shock', x: enemy.x, y: enemy.y, damage: shockDmg });
    }
    if (enemy.burnTimer > 0 && enemy.burnStacks > 0 && (def.tier === 'large' || p.frostSlowEnabled)) {
      const detDmg = Math.max(24, Math.round(p.atkPower * 36 * enemy.burnStacks * 1.8));
      enemy.hp = Math.max(0, enemy.hp - detDmg);
      if (enemy.kind === 'dummy' && enemy.hp < enemy.maxHp * 0.5) enemy.hp = enemy.maxHp;
      enemy.burnStacks = 0;
      enemy.burnTimer = 0;
      run.events.push({ type: 'ailment_tick', kind: 'burn_detonate', x: enemy.x, y: enemy.y, damage: detDmg });
    }
    if (p.heroClass === 'assassin' || p.heroClass === 'blade' || p.heroClass === 'gunner') {
      enemy.bleedStacks = Math.min(5, enemy.bleedStacks + 1);
      enemy.bleedTimer = 4.2;
      if (enemy.bleedStacks >= 5) {
        const burstDmg = Math.max(36, Math.round(p.atkPower * 110));
        enemy.hp = Math.max(0, enemy.hp - burstDmg);
        if (enemy.kind === 'dummy' && enemy.hp < enemy.maxHp * 0.5) enemy.hp = enemy.maxHp;
        enemy.bleedStacks = 1;
        run.events.push({ type: 'ailment_tick', kind: 'bleed_burst', x: enemy.x, y: enemy.y, damage: burstDmg });
      }
    }
    if (p.heroClass === 'mage' || p.heroClass === 'knight' || (p.heroClass === 'gunner' && crit)) {
      enemy.shockStacks = Math.min(3, enemy.shockStacks + 1);
      enemy.shockTimer = 3.8;
    }
    if (p.heroClass === 'mage' && (def.tier === 'large' || crit)) {
      enemy.burnStacks = Math.min(4, enemy.burnStacks + 1);
      enemy.burnTimer = 4.0;
    }
  }

  let armorBroken = false;
  if (enemy.armor > 0) {
    const effArmorBreak = def.armorBreak * (isCounterHit ? 1.45 : 1.0) * (b?.armorBreakMult ?? 1.0);
    enemy.armor = Math.max(0, enemy.armor - effArmorBreak);
    enemy.armorRegenTimer = 3.2;
    if (enemy.armor === 0) {
      armorBroken = true;
      enemy.superArmor = false;
    }
  }

  const pushDir = enemy.x >= p.x ? 1 : -1;
  const resistsFlinch = enemy.kind === 'pillar' || enemy.kind === 'dummy' || (enemy.superArmor && enemy.armor > 0);

  if (enemy.hp <= 0) {
    enemy.state = 'dead';
    enemy.telegraph = null;
    if (enemy.type === 'void_orb') {
      enemy.vx = 0;
      enemy.vz = 0;
      const remOrbs = run.enemies.filter((o) => o.type === 'void_orb' && o.state !== 'dead' && o.uid !== enemy.uid).length;
      if (remOrbs === 0) {
        p.petBuffTimer = Math.max(p.petBuffTimer, 15.0);
        p.mp = Math.min(p.maxMp, p.mp + 50);
      }
      run.events.push({ type: 'void_orb_break', x: enemy.x, y: enemy.y, remainingOrbs: remOrbs });
    } else if (enemy.kind === 'pillar') {
      enemy.vx = 0;
      enemy.vz = 0;
      run.events.push({ type: 'pillar_shatter', x: enemy.x, y: enemy.y });
    } else {
      enemy.vx = pushDir * 150;
      enemy.vz = Math.max(enemy.vz, 210);
    }
    run.kills += 1;
    if (b && b.killCdRefundPct > 0) {
      for (const sk of ['dash_slash', 'wave_sword', 'draw_sword', 'dark_tempest'] as SkillId[]) {
        p.cooldowns[sk] = Math.max(0, Number((p.cooldowns[sk] * (1 - b.killCdRefundPct)).toFixed(2)));
      }
    }
    if (b && b.killExplodeRatio > 0 && enemy.kind !== 'pillar') {
      const expDmg = Math.max(25, Math.round(finalDamage * b.killExplodeRatio));
      for (const other of run.enemies) {
        if (other.uid === enemy.uid || other.state === 'dead') continue;
        if (Math.hypot(other.x - enemy.x, (other.y - enemy.y) * 1.4) <= 170) {
          other.hp = Math.max(0, other.hp - expDmg);
          other.flashTimer = 0.14;
        }
      }
      run.events.push({ type: 'boon_burst', kind: 'flame_explode', x: enemy.x, y: enemy.y, damage: expDmg });
    }
    const edef = ENEMIES[enemy.type];
    p.score += edef.score;
    spawnEnemyDrops(run, enemy);
    run.events.push({
      type: 'enemy_die',
      x: enemy.x,
      y: enemy.y,
      isBoss: enemy.kind === 'boss',
      enemyKind: enemy.kind,
      enemyType: enemy.type,
      nameZh: enemy.nameZh,
    });
  } else if (!resistsFlinch) {
    if (isOtg) {
      // DNF OTG (扫地追击): keep downed mob popped slightly for juicy ground follow-ups!
      enemy.state = 'hurt';
      enemy.hurtTimer = Math.max(0.26, def.hitstun * 0.72);
      enemy.vx = pushDir * Math.min(95, def.knockbackX * 0.65);
      enemy.vz = Math.max(enemy.vz, 105);
      enemy.downTimer = 0;
    } else {
      enemy.state = 'hurt';
      enemy.telegraph = null;
      enemy.hurtTimer = Math.max(enemy.hurtTimer, def.hitstun);
      enemy.vx = pushDir * def.knockbackX;
      if (def.launchVz > 0) {
        enemy.juggleHits += 1;
        // Gravity scaling after repeated air juggles prevents infinite lock
        const juggleDecay = Math.max(0.45, 1 - (enemy.juggleHits - 1) * 0.13);
        enemy.vz = Math.max(enemy.vz, def.launchVz * juggleDecay);
      } else if (enemy.z > 4) {
        // Mid-air juggle extension pop!
        enemy.juggleHits += 1;
        const juggleDecay = Math.max(0.42, 1 - (enemy.juggleHits - 1) * 0.13);
        enemy.vz = Math.max(enemy.vz, 178 * juggleDecay);
      }

      // DNF PKC Blue Gravity Protection: prevent infinite stunlock in 1v1 Arena!
      if (enemy.arenaHeroClass) {
        enemy.arenaComboDmg = (enemy.arenaComboDmg ?? 0) + finalDamage;
        enemy.arenaComboResetTimer = 1.6;
        if (shouldTriggerBlueProtection(enemy.arenaComboDmg, enemy.maxHp, enemy.juggleHits)) {
          enemy.arenaComboDmg = 0;
          enemy.juggleHits = 0;
          enemy.hurtTimer = 0;
          enemy.downTimer = 1.2;
          enemy.z = 0;
          enemy.vz = 0;
          enemy.vx = pushDir * 240;
          enemy.superArmor = true;
          enemy.armor = enemy.maxArmor;
          run.events.push({ type: 'ground_bounce', x: enemy.x, y: enemy.y });
        }
      }
    }
  }

  run.events.push({
    type: 'hit',
    x: enemy.x,
    y: enemy.y,
    z: enemy.z + 24,
    damage: finalDamage,
    crit,
    tier: armorBroken || crit || isCounterHit || isGroggy ? 'large' : def.tier,
    vfx: def.vfx,
    target: 'enemy',
    armorBroken,
    counter: isCounterHit,
    airborne: isAirborne,
    otg: isOtg,
    groggy: isGroggy,
    sourceSkill: def.sourceSkill,
  });
}

function spawnEnemyDrops(run: WorldRunState, enemy: EnemyState): void {
  const edef = ENEMIES[enemy.type];
  const coins = enemy.kind === 'boss' ? 5 : enemy.kind === 'elite' ? 3 : 1;
  for (let i = 0; i < coins; i++) {
    run.drops.push({
      uid: run.nextUid++,
      kind: 'gold',
      x: enemy.x + (i - (coins - 1) / 2) * 14,
      y: clamp(enemy.y + (i % 2 === 0 ? -6 : 6), STAGE.corridor.minY, STAGE.corridor.maxY),
      z: 16,
      vz: 185 + i * 18,
      vx: (i - (coins - 1) / 2) * 48,
      value: Math.round(edef.goldDrop / coins),
      labelZh: `+${Math.round(edef.goldDrop / coins)}G`,
      life: 16,
    });
  }
  if (enemy.kind === 'elite' || enemy.kind === 'ranged') {
    run.drops.push({
      uid: run.nextUid++,
      kind: 'potion',
      x: enemy.x + 12,
      y: enemy.y,
      z: 18,
      vz: 210,
      vx: 36,
      value: 55,
      labelZh: '生命精华 +55HP',
      life: 18,
    });
  }
  if (enemy.kind === 'boss') {
    run.drops.push({
      uid: run.nextUid++,
      kind: 'epic_blade',
      x: enemy.x,
      y: enemy.y,
      z: 24,
      vz: 260,
      vx: 0,
      value: 1,
      labelZh: '【史诗】+12 暗月魔剑',
      life: 30,
    });
  }
}

function stepProjectiles(run: WorldRunState, dt: number, rng: () => number): void {
  const p = run.player;
  const alive: ProjectileState[] = [];

  for (const proj of run.projectiles) {
    proj.life += dt;
    proj.x += proj.vx * dt;
    if (
      proj.life >= proj.maxLife ||
      proj.x < -40 ||
      proj.x > STAGE.corridor.roomWidth + 40
    ) {
      continue;
    }

    let consumed = false;
    if (proj.owner === 'player') {
      for (const enemy of run.enemies) {
        if (enemy.state === 'dead' || proj.hitIds.includes(enemy.uid)) continue;
        if (
          Math.abs(enemy.x - proj.x) <= proj.radiusX + 14 * enemy.scale &&
          Math.abs(enemy.y - proj.y) <= proj.radiusY
        ) {
          proj.hitIds.push(enemy.uid);
          applyHitToEnemy(
            run,
            enemy,
            {
              damage: proj.damage,
              critChance: proj.critChance,
              knockbackX: proj.knockbackX,
              launchVz: proj.launchVz,
              hitstun: 0.42,
              armorBreak: proj.armorBreak,
              tier: 'medium',
              vfx: 'wave_hit',
              sourceSkill: proj.sourceSkill,
            },
            rng
          );
          if (!proj.piercing) {
            consumed = true;
            break;
          }
        }
      }
    } else {
      if (
        p.state !== 'dead' &&
        p.invulnTimer <= 0 &&
        Math.abs(p.x - proj.x) <= proj.radiusX + 12 &&
        Math.abs(p.y - proj.y) <= proj.radiusY &&
        p.z < 36
      ) {
        applyHitToPlayer(run, proj.damage, proj.vx >= 0 ? 1 : -1);
        consumed = true;
      }
    }

    if (!consumed) alive.push(proj);
  }
  run.projectiles = alive;
}

function applyHitToPlayer(run: WorldRunState, rawDamage: number, pushDir: 1 | -1): void {
  const p = run.player;
  if (p.state === 'dead') return;
  if (p.perfectDodgeWindow > 0) {
    // PERFECT DODGE!! Negate damage, restore MP, slash cooldowns, empower next counterattack!
    p.perfectDodgeWindow = 0;
    p.invulnTimer = Math.max(p.invulnTimer, 0.45);
    p.mp = Math.min(p.maxMp, p.mp + 25);
    p.perfectDodgeBuffTimer = 4.0;
    p.score += 150;
    for (const sk of ['dash_slash', 'wave_sword', 'draw_sword', 'dark_tempest'] as SkillId[]) {
      p.cooldowns[sk] = Math.max(0, Number((p.cooldowns[sk] - 1.5).toFixed(2)));
    }
    run.events.push({ type: 'perfect_dodge', x: p.x, y: p.y });
    return;
  }
  if (p.invulnTimer > 0) return;
  const reduction = 1 - Math.min(0.5, p.boons?.damageReduction ?? 0);
  const damage = Math.max(1, Math.round(rawDamage * run.difficultyAtkMult * reduction));
  p.hp = Math.max(0, p.hp - damage);
  run.damageTaken += damage;
  p.flashTimer = 0.14;
  p.invulnTimer = p.superArmor ? 0.3 : 0.65;
  p.hitCount = 0;

  if (p.hp <= 0) {
    p.state = 'dead';
    p.activeSkill = null;
    run.phase = 'defeat';
  } else if (!p.superArmor) {
    p.state = 'hurt';
    p.activeSkill = null;
    p.hurtTimer = 0.28;
    p.vx = pushDir * 110;
  }

  run.events.push({
    type: 'hit',
    x: p.x,
    y: p.y,
    z: p.z + 24,
    damage,
    crit: false,
    tier: 'medium',
    vfx: 'enemy_hit',
    target: 'player',
  });
}

function stepEnemies(run: WorldRunState, dt: number, rng: () => number): void {
  const p = run.player;
  const remaining: EnemyState[] = [];

  for (const e of run.enemies) {
    const def = ENEMIES[e.type];
    if (e.flashTimer > 0) e.flashTimer = Math.max(0, e.flashTimer - dt);
    if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);
    if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);

    // Step DNF Status Ailment DoT timers (Bleed & Burn ticks!)
    if (e.state !== 'dead' && e.kind !== 'pillar') {
      if (e.shockTimer > 0) {
        e.shockTimer = Math.max(0, e.shockTimer - dt);
        if (e.shockTimer === 0) e.shockStacks = 0;
      }
      if (e.bleedTimer > 0 && e.bleedStacks > 0) {
        e.bleedTimer = Math.max(0, e.bleedTimer - dt);
        e.bleedTickAcc += dt;
        if (e.bleedTickAcc >= 0.55) {
          e.bleedTickAcc = 0;
          const tickDmg = Math.max(6, Math.round(p.atkPower * 16 * e.bleedStacks));
          e.hp = Math.max(1, e.hp - tickDmg);
          if (e.kind === 'dummy' && e.hp < e.maxHp * 0.5) e.hp = e.maxHp;
          run.events.push({ type: 'ailment_tick', kind: 'bleed', x: e.x, y: e.y, damage: tickDmg });
        }
        if (e.bleedTimer === 0) e.bleedStacks = 0;
      }
      if (e.burnTimer > 0 && e.burnStacks > 0) {
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        e.burnTickAcc += dt;
        if (e.burnTickAcc >= 0.65) {
          e.burnTickAcc = 0;
          const tickDmg = Math.max(8, Math.round(p.atkPower * 20 * e.burnStacks));
          e.hp = Math.max(1, e.hp - tickDmg);
          if (e.kind === 'dummy' && e.hp < e.maxHp * 0.5) e.hp = e.maxHp;
          run.events.push({ type: 'ailment_tick', kind: 'burn', x: e.x, y: e.y, damage: tickDmg });
        }
        if (e.burnTimer === 0) e.burnStacks = 0;
      }
    }

    // Stationary Abyss Party Pillar & Training Sandbag never move or attack
    if (e.kind === 'pillar' || e.kind === 'dummy') {
      if (e.state === 'dead' && e.kind === 'pillar') {
        e.hurtTimer += dt;
        if (e.hurtTimer > 0.35) continue;
      }
      remaining.push(e);
      continue;
    }

    // Apostle Raid / Frost Queen / Fallen Seraphim: Safe-Zone Cataclysm Mechanic!
    if (
      (e.type === 'boss_apostle' || e.type === 'boss_frost_queen' || e.type === 'boss_seraphim') &&
      e.state !== 'dead' &&
      e.groggyTimer <= 0 &&
      run.safeZones.length === 0
    ) {
      const hpPct = e.hp / Math.max(1, e.maxHp);
      const shouldTrigger =
        e.type === 'boss_frost_queen'
          ? e.raidSafeZoneTriggers === 0 && hpPct <= 0.48
          : e.type === 'boss_seraphim'
            ? (e.raidSafeZoneTriggers === 0 && hpPct <= 0.62) || (e.raidSafeZoneTriggers === 1 && hpPct <= 0.3)
            : (e.raidSafeZoneTriggers === 0 && hpPct <= 0.72) || (e.raidSafeZoneTriggers === 1 && hpPct <= 0.36);
      if (shouldTrigger) {
        e.raidSafeZoneTriggers += 1;
        e.state = 'attack';
        e.attackPattern = 'boss_phase2_ult';
        e.windupTimer = 0;
        e.windupDuration = 3.0;
        e.hasHitCurrentSwing = true; // SafeZone resolves damage/groggy itself
        e.vx = 0;
        e.vy = 0;
        e.telegraph = null;
        // Place golden Safe Zone ~190px away from player so player dashes into it!
        const dir = p.x > STAGE.corridor.roomWidth * 0.5 ? -1 : 1;
        const szX = clamp(p.x + dir * 200, 140, STAGE.corridor.roomWidth - 140);
        const szY = clamp(266 + (e.raidSafeZoneTriggers === 1 ? -22 : 22), STAGE.corridor.minY + 14, STAGE.corridor.maxY - 14);
        run.safeZones.push({
          uid: run.nextUid++,
          casterUid: e.uid,
          x: szX,
          y: szY,
          radius: 92,
          delay: 3.0,
          elapsed: 0,
          damage: Math.round(p.maxHp * 0.38),
          resolved: false,
        });
        run.events.push({
          type: 'raid_safezone_start',
          x: szX,
          y: szY,
          radius: 92,
          delay: 3.0,
        });
      }
    }

    // Boss Groggy Stun Window (after player survives Safe-Zone Cataclysm: 5s +50% damage vulnerability!)
    if (e.groggyTimer > 0 && e.state !== 'dead') {
      e.groggyTimer = Math.max(0, e.groggyTimer - dt);
      e.vx *= Math.pow(0.06, dt);
      e.vy = 0;
      e.telegraph = null;
      e.superArmor = false;
      e.state = 'hurt';
      if (e.groggyTimer === 0) {
        e.state = 'idle';
        e.armor = e.maxArmor;
        e.superArmor = true;
      }
      remaining.push(e);
      continue;
    }

    // Boss enrage below 50% HP
    if (e.kind === 'boss' && !e.enraged && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
      e.enraged = true;
      e.armor = e.maxArmor;
      e.superArmor = true;
    }

    // Regenerate Elite/Boss armor after break cooldown
    if (e.maxArmor > 0 && e.armor === 0 && e.state !== 'dead') {
      e.armorRegenTimer -= dt;
      if (e.armorRegenTimer <= 0) {
        e.armor = e.maxArmor;
        e.superArmor = true;
      }
    }

    // Gravity & Z physics (with DNF Ground-Bounce on heavy juggled landings!)
    if (e.z > 0 || e.vz > 0) {
      e.vz -= GRAVITY * dt;
      e.z += e.vz * dt;
      if (e.z <= 0) {
        const impactVz = e.vz;
        e.z = 0;
        if (e.state === 'hurt' && e.juggleHits >= 1 && impactVz < -180 && e.downTimer <= 0) {
          // Crisp DNF Ground Bounce!
          e.vz = 118;
          e.downTimer = 0.01; // mark bounce used for this air chain
          run.events.push({ type: 'ground_bounce', x: e.x, y: e.y });
        } else {
          e.vz = 0;
          if (e.state === 'hurt' && (e.juggleHits >= 2 || e.downTimer > 0)) {
            e.state = 'down';
            e.downTimer = 0.65;
            e.juggleHits = 0;
          }
        }
      }
    }

    if (e.state === 'dead') {
      e.x = clamp(e.x + e.vx * dt, 24, STAGE.corridor.roomWidth - 24);
      e.vx *= Math.pow(0.06, dt);
      e.hurtTimer += dt;
      if (e.z <= 0 && e.hurtTimer > 0.55) {
        continue; // Despawn after fall
      }
      remaining.push(e);
      continue;
    }

    if (e.state === 'down') {
      e.downTimer -= dt;
      e.vx *= Math.pow(0.05, dt);
      e.vy = 0;
      if (e.downTimer <= 0) {
        e.state = 'idle';
      }
    } else if (e.state === 'hurt') {
      e.hurtTimer -= dt;
      e.vx *= Math.pow(0.08, dt);
      e.vy = 0;
      if (e.hurtTimer <= 0 && e.z <= 0) {
        e.state = 'idle';
        e.juggleHits = 0;
      }
    } else if (e.state === 'attack') {
      e.windupTimer += dt;
      if (e.telegraph) {
        e.telegraph.progress = Math.min(1, e.windupTimer / e.windupDuration);
      }

      const enrageDmgMult = e.enraged ? 1.25 : 1.0;

      if (e.attackPattern === 'boss_phase2_ult') {
        // Boss Phase-2 Signature Ultimate: channel then unleash multi-zone hazard barrage!
        e.vx = 0;
        e.vy = 0;
        if (!e.hasHitCurrentSwing && e.windupTimer >= e.windupDuration) {
          e.hasHitCurrentSwing = true;
          const kind: HazardKind =
            e.type === 'boss_frost_queen'
              ? 'frost_pillar'
              : e.type === 'boss_seraphim'
                ? 'seraph_spear'
                : e.type === 'boss_golem'
                  ? 'magma_eruption'
                  : e.type === 'boss_wraith'
                    ? 'phantom_flame'
                    : 'eclipse_pillar';
          const count = kind === 'magma_eruption' || kind === 'frost_pillar' || kind === 'seraph_spear' ? 5 : 4;
          const baseRadius = kind === 'magma_eruption' || kind === 'frost_pillar' ? 68 : 64;
          const dmgMult = kind === 'seraph_spear' ? 1.62 : kind === 'frost_pillar' ? 1.54 : kind === 'magma_eruption' ? 1.6 : 1.48;
          const hazardDmg = Math.round(def.damage * dmgMult * enrageDmgMult);

          for (let i = 0; i < count; i++) {
            // Zone 0 locks onto player's current spot; remaining zones form a tactical pattern with safe lanes!
            const angle = (Math.PI * 2 * i) / Math.max(1, count - 1) + (rng() - 0.5) * 0.4;
            const spreadX = i === 0 ? 0 : Math.cos(angle) * (125 + rng() * 55);
            const spreadY = i === 0 ? 0 : Math.sin(angle) * 34;
            run.hazards.push({
              uid: run.nextUid++,
              kind,
              x: clamp(p.x + spreadX, 60, STAGE.corridor.roomWidth - 60),
              y: clamp(p.y + spreadY, STAGE.corridor.minY + 6, STAGE.corridor.maxY - 6),
              radius: baseRadius,
              delay: (kind === 'magma_eruption' ? 0.72 : 0.82) + i * 0.08,
              elapsed: 0,
              damage: hazardDmg,
              detonated: false,
            });
          }
        }
        if (e.windupTimer >= e.windupDuration + 0.45) {
          e.state = 'idle';
          e.telegraph = null;
          e.attackCooldown = 1.65;
        }
      } else if (e.attackPattern === 'boss_charge') {
        if (e.windupTimer >= e.windupDuration && e.windupTimer <= e.windupDuration + 0.34) {
          e.vx = e.facing * 420;
          if (
            !e.hasHitCurrentSwing &&
            Math.abs(p.x - e.x) <= 58 &&
            Math.abs(p.y - e.y) <= 28 &&
            p.z < 36
          ) {
            e.hasHitCurrentSwing = true;
            applyHitToPlayer(run, Math.round(def.damage * 1.35 * enrageDmgMult), e.facing);
          }
        } else {
          e.vx *= Math.pow(0.05, dt);
        }
        if (e.windupTimer >= e.windupDuration + 0.45) {
          e.state = 'idle';
          e.telegraph = null;
          e.attackCooldown = e.enraged ? 0.95 : def.attackCooldown;
        }
      } else if (e.attackPattern === 'boss_nova') {
        e.vx = 0;
        e.vy = 0;
        if (!e.hasHitCurrentSwing && e.windupTimer >= e.windupDuration) {
          e.hasHitCurrentSwing = true;
          const dist = Math.hypot(p.x - e.x, (p.y - e.y) * 1.45);
          if (dist <= 112 && p.z < 46) {
            applyHitToPlayer(run, Math.round(def.damage * 1.55 * enrageDmgMult), p.x >= e.x ? 1 : -1);
          }
          // Signature Boss Ranged Barrages for Frostmoon Queen & Fallen Seraphim!
          if (e.type === 'boss_frost_queen') {
            for (const dy of [-22, 0, 22]) {
              run.projectiles.push({
                uid: run.nextUid++,
                owner: 'enemy',
                x: e.x + e.facing * 24,
                y: clamp(e.y + dy, STAGE.corridor.minY, STAGE.corridor.maxY),
                z: 22,
                vx: e.facing * 320,
                damage: Math.round(def.damage * 0.92 * enrageDmgMult),
                critChance: 0,
                knockbackX: 90,
                launchVz: 0,
                armorBreak: 0,
                radiusX: 20,
                radiusY: 16,
                life: 0,
                maxLife: 1.75,
                piercing: true,
                hitIds: [],
                style: 'frost_lance',
              });
            }
          } else if (e.type === 'boss_seraphim') {
            for (const dy of [-34, -17, 0, 17, 34]) {
              run.projectiles.push({
                uid: run.nextUid++,
                owner: 'enemy',
                x: e.x + e.facing * 26,
                y: clamp(e.y + dy, STAGE.corridor.minY, STAGE.corridor.maxY),
                z: 24,
                vx: e.facing * 355,
                damage: Math.round(def.damage * 0.88 * enrageDmgMult),
                critChance: 0,
                knockbackX: 85,
                launchVz: 0,
                armorBreak: 0,
                radiusX: 18,
                radiusY: 14,
                life: 0,
                maxLife: 1.65,
                piercing: false,
                hitIds: [],
                style: 'seraph_feather',
              });
            }
          }
        }
        if (e.windupTimer >= e.windupDuration + 0.3) {
          e.state = 'idle';
          e.telegraph = null;
          e.attackCooldown = e.enraged ? 1.05 : def.attackCooldown + 0.18;
        }
      } else if (e.attackPattern === 'ranged') {
        e.vx = 0;
        e.vy = 0;
        if (!e.hasHitCurrentSwing && e.windupTimer >= e.windupDuration) {
          e.hasHitCurrentSwing = true;
          run.projectiles.push({
            uid: run.nextUid++,
            owner: 'enemy',
            x: e.x + e.facing * 20,
            y: e.y,
            z: 20,
            vx: e.facing * 290,
            damage: Math.round(def.damage * enrageDmgMult),
            critChance: 0,
            knockbackX: 80,
            launchVz: 0,
            armorBreak: 0,
            radiusX: 16,
            radiusY: 16,
            life: 0,
            maxLife: 1.4,
            piercing: false,
            hitIds: [],
            style: 'shadow_arrow',
          });
        }
        if (e.windupTimer >= e.windupDuration + 0.25) {
          e.state = 'idle';
          e.telegraph = null;
          e.attackCooldown = def.attackCooldown;
        }
      } else {
        // Melee swing
        e.vx = 0;
        e.vy = 0;
        if (!e.hasHitCurrentSwing && e.windupTimer >= e.windupDuration) {
          e.hasHitCurrentSwing = true;
          const hitX = e.x + e.facing * (def.attackRangeX * 0.55);
          if (
            Math.abs(p.x - hitX) <= def.attackRangeX * 0.6 &&
            Math.abs(p.y - e.y) <= def.attackRangeY &&
            p.z < 42
          ) {
            applyHitToPlayer(run, Math.round(def.damage * enrageDmgMult), e.facing);
          }
        }
        if (e.windupTimer >= e.windupDuration + 0.24) {
          e.state = 'idle';
          e.telegraph = null;
          e.attackCooldown = e.enraged ? def.attackCooldown * 0.78 : def.attackCooldown;
        }
      }
    } else {
      // Approach / flanking AI (stagger preferred side using uid so mobs surround player naturally)
      const side = e.uid % 2 === 0 ? 1 : -1;
      const desiredDistX =
        e.kind === 'ranged' ? 185 : e.kind === 'boss' ? 74 : 42;
      const targetX = p.x + side * desiredDistX;
      const targetY = clamp(p.y + ((e.uid % 3) - 1) * 10, STAGE.corridor.minY, STAGE.corridor.maxY);

      const dxToPlayer = p.x - e.x;
      const dyToPlayer = p.y - e.y;
      e.facing = dxToPlayer >= 0 ? 1 : -1;

      const inRange =
        Math.abs(dxToPlayer) <= def.attackRangeX &&
        Math.abs(dyToPlayer) <= def.attackRangeY;

      if (e.attackCooldown <= 0 && (inRange || (e.kind === 'boss' && Math.abs(dxToPlayer) < 220))) {
        e.state = 'attack';
        e.windupTimer = 0;
        e.hasHitCurrentSwing = false;
        e.vx = 0;
        e.vy = 0;

        if (e.kind === 'boss') {
          const usePhase2Ult = e.enraged && run.hazards.length === 0 && rng() < 0.45;
          const useNova = Math.abs(dxToPlayer) < 105 && rng() < 0.55;
          if (usePhase2Ult) {
            e.attackPattern = 'boss_phase2_ult';
            e.windupDuration = 0.55;
            e.telegraph = {
              kind: 'circle',
              x: e.x,
              y: e.y,
              radius: 78,
              length: 0,
              facing: e.facing,
              progress: 0,
            };
          } else if (useNova) {
            e.attackPattern = 'boss_nova';
            e.windupDuration = e.enraged ? 0.68 : 0.85;
            e.telegraph = {
              kind: 'circle',
              x: e.x,
              y: e.y,
              radius: 108,
              length: 0,
              facing: e.facing,
              progress: 0,
            };
          } else {
            e.attackPattern = 'boss_charge';
            e.windupDuration = e.enraged ? 0.56 : 0.72;
            e.telegraph = {
              kind: 'line',
              x: e.x,
              y: e.y,
              radius: 26,
              length: 210,
              facing: e.facing,
              progress: 0,
            };
          }
        } else if (e.kind === 'ranged') {
          e.attackPattern = 'ranged';
          e.windupDuration = def.attackWindup;
          e.telegraph = {
            kind: 'line',
            x: e.x,
            y: e.y,
            radius: 8,
            length: 200,
            facing: e.facing,
            progress: 0,
          };
        } else {
          e.attackPattern = 'melee';
          e.windupDuration = def.attackWindup;
          e.telegraph =
            e.kind === 'elite'
              ? {
                  kind: 'line',
                  x: e.x,
                  y: e.y,
                  radius: 20,
                  length: 72,
                  facing: e.facing,
                  progress: 0,
                }
              : null;
        }
      } else {
        const dx = targetX - e.x;
        const dy = targetY - e.y;
        const dist = Math.hypot(dx, dy);
        const hasteMult = run.towerAffix === 'haste' ? 1.18 : 1.0;
        const spd = (e.enraged ? def.speed * 1.2 : def.speed) * hasteMult * (e.slowTimer > 0 ? 0.65 : 1.0);
        if (dist > 8) {
          e.vx = (dx / dist) * spd;
          e.vy = (dy / dist) * spd * 0.72;
          e.state = 'run';
        } else {
          e.vx = 0;
          e.vy = 0;
          e.state = 'idle';
        }
      }
    }

    e.x = clamp(e.x + e.vx * dt, 32, STAGE.corridor.roomWidth - 32);
    e.y = clamp(e.y + e.vy * dt, STAGE.corridor.minY, STAGE.corridor.maxY);
    remaining.push(e);
  }

  run.enemies = remaining;
}

function stepHazards(run: WorldRunState, dt: number): void {
  const p = run.player;
  const active: HazardZone[] = [];

  for (const h of run.hazards) {
    h.elapsed += dt;
    if (!h.detonated && h.elapsed >= h.delay) {
      h.detonated = true;
      run.events.push({
        type: 'hazard_detonate',
        kind: h.kind,
        x: h.x,
        y: h.y,
        radius: h.radius,
      });
      const dist = Math.hypot(p.x - h.x, (p.y - h.y) * 1.55);
      if (dist <= h.radius && p.z < 52) {
        applyHitToPlayer(run, h.damage, p.x >= h.x ? 1 : -1);
      }
      continue;
    }
    if (!h.detonated) {
      active.push(h);
    }
  }
  run.hazards = active;
}

function stepSafeZones(run: WorldRunState, dt: number): void {
  const p = run.player;
  const active: SafeZoneMechanic[] = [];

  for (const sz of run.safeZones) {
    sz.elapsed += dt;
    if (!sz.resolved && sz.elapsed >= sz.delay) {
      sz.resolved = true;
      const dist = Math.hypot(p.x - sz.x, (p.y - sz.y) * 1.45);
      const inside = dist <= sz.radius + 14;
      const boss = run.enemies.find((e) => e.uid === sz.casterUid && e.state !== 'dead');
      if (inside) {
        // Player dodged the Apostle's Cataclysm inside the Golden Safe Zone -> 5s Groggy Burst Window!
        if (boss) {
          boss.groggyTimer = 5.0;
          boss.armor = 0;
          boss.superArmor = false;
          boss.state = 'hurt';
          boss.telegraph = null;
        }
        p.score += 500;
        p.mp = Math.min(p.maxMp, p.mp + 40);
      } else {
        applyHitToPlayer(run, sz.damage, p.x >= sz.x ? 1 : -1);
      }
      run.events.push({
        type: 'raid_safezone_resolve',
        success: inside,
        x: sz.x,
        y: sz.y,
        bossUid: sz.casterUid,
      });
      continue;
    }
    if (!sz.resolved) active.push(sz);
  }
  run.safeZones = active;
}

function stepDrops(run: WorldRunState, dt: number): void {
  const p = run.player;
  const kept: DropState[] = [];

  for (const d of run.drops) {
    d.life -= dt;
    if (d.life <= 0) continue;
    if (d.z > 0 || d.vz > 0) {
      d.vz -= GRAVITY * 0.9 * dt;
      d.z += d.vz * dt;
      d.x = clamp(d.x + d.vx * dt, 30, STAGE.corridor.roomWidth - 30);
      if (d.z <= 0) {
        d.z = 0;
        d.vz = 0;
        d.vx = 0;
      }
    }

    // Magnet pickup when player walks close
    const dx = p.x - d.x;
    const dy = p.y - d.y;
    const dist = Math.hypot(dx, dy);
    if (d.z <= 4 && dist < 80) {
      d.x += (dx / Math.max(1, dist)) * 220 * dt;
      d.y += (dy / Math.max(1, dist)) * 160 * dt;
    }

    if (d.z <= 8 && dist < 24) {
      if (d.kind === 'gold') {
        p.gold += d.value;
        p.score += d.value;
      } else if (d.kind === 'potion') {
        p.hp = Math.min(p.maxHp, p.hp + d.value);
        p.mp = Math.min(p.maxMp, p.mp + 25);
      } else if (d.kind === 'epic_blade') {
        p.atkPower += 0.25;
        p.score += 1000;
      }
      run.events.push({
        type: 'pickup',
        kind: d.kind,
        x: d.x,
        y: d.y,
        labelZh: d.labelZh,
      });
      continue;
    }

    kept.push(d);
  }
  run.drops = kept;
}

function checkRoomProgression(run: WorldRunState): void {
  const living = run.enemies.some((e) => e.state !== 'dead');
  if (living) return;

  const room = getCurrentRoom(run);
  if (run.waveIndex + 1 < room.waves.length) {
    run.waveIndex += 1;
    spawnWave(run, room, run.waveIndex);
    return;
  }

  if (!run.portalOpen) {
    run.portalOpen = true;
    const isFinal = Boolean(room.isBossRoom) || (!run.gridManaged && run.roomIndex >= STAGE.rooms.length - 1);
    run.events.push({ type: 'room_clear', roomIndex: run.roomIndex, isFinal });
    if (isFinal) {
      run.phase = 'victory';
    }
    return;
  }

  // Player enters right-side glowing dungeon portal to proceed to next room (linear mode only)
  if (
    !run.gridManaged &&
    run.roomIndex < STAGE.rooms.length - 1 &&
    run.player.x >= STAGE.corridor.roomWidth - 62 &&
    Math.abs(run.player.y - 266) <= 44
  ) {
    enterRoom(run, run.roomIndex + 1);
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
