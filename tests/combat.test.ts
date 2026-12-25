import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getChapterMeta,
  getDungeonUnlocks,
  grantStorySceneReward,
  resolveStoryScene,
  STORY_CHAPTERS,
  STORY_SCENE_ORDER,
} from '../src/core/storyEngine.ts';
import {
  collectClearCardRewards,
  createClearCardSession,
  pickClearCard,
} from '../src/core/clearCards.ts';
import {
  ARENA_FAIR_HP,
  decideArenaWinnerOnTimeout,
  getArenaRank,
  rollArenaOpponent,
  settleArenaMatch,
  shouldTriggerBlueProtection,
} from '../src/core/arena.ts';
import {
  claimBountyReward,
  countClaimableBounties,
  createInitialBountyState,
  recordBountyKill,
} from '../src/core/bounty.ts';
import { GameFeelController } from '../src/core/feel.ts';
import {
  amplifyEquipment,
  buyRaidShopItem,
  canEquipForClass,
  collectCodexFromItems,
  computeCodexBonus,
  computeHeroStats,
  createStarterInventory,
  DIFFICULTY_META,
  enchantEquipment,
  enhanceEquipment,
  equipFromBackpack,
  generateDungeonLoot,
  getAvailableSp,
  getTowerFloorConfig,
  grantExperience,
  inheritEquipment,
  moveBackpackToStash,
  moveStashToBackpack,
  rollMonsterLootDrop,
  sellBackpackItems,
  syncActiveClassEquipment,
  toggleItemLock,
  unequipSlot,
  type EquipSlot,
} from '../src/core/rpg.ts';
import {
  computeBoonEffects,
  previewUnlockedDuos,
  RIFT_STAGES,
  rollBoonChoices,
} from '../src/core/roguelike.ts';
import {
  createCharacterSlot,
  createEmptyAccountSave,
  deleteCharacterFromAccount,
  exportAccountSaveCode,
  importAccountSaveCode,
  loadAccountSaveDefensive,
  loadSaveDefensive,
  SAVE_PRIMARY_KEY,
  SAVE_VERSION,
  validateAndMigrateAccountSave,
  validateAndMigrateSave,
  writeAccountSaveAtomic,
  writeSaveAtomic,
  type SaveSnapshotV1,
  type StorageAdapter,
} from '../src/core/save.ts';
import {
  buildGridRoomDef,
  detectGridPortalHit,
  generateDungeonGrid,
  getCurrentGridCell,
  getGridMinimapSnapshot,
  getGridThemeBgKey,
  getSpawnForEntryDirection,
  isBossReachable,
  markCurrentGridCellCleared,
  moveGridCell,
} from '../src/core/dungeonMap.ts';
import { getTownActorsForZone, TOWN_ZONE_ORDER, TOWN_ZONES } from '../src/core/townZones.ts';
import { createRunState, enterArenaMatch, enterCustomRoom, enterRoom, stepSimulation } from '../src/core/simulation.ts';
import type { InputSnapshot } from '../src/core/types.ts';

function idleInput(): InputSnapshot {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    jumpPressed: false,
    attackPressed: false,
    upperPressed: false,
    qPressed: false,
    wPressed: false,
    ePressed: false,
    rPressed: false,
  };
}

test('GameFeelController overlapping hit-stops restore cleanly and trauma decays to 0 during freeze', () => {
  const feel = new GameFeelController();
  feel.trigger('medium'); // 48ms stop + 0.36 trauma
  assert.equal(feel.timeScale, 0);

  // Advance 30ms, then fire a larger hit-stop (105ms)
  let simDt = feel.step(0.03);
  assert.equal(simDt, 0);
  feel.trigger('large');
  assert.equal(feel.timeScale, 0);

  // Step 120ms real time -> hit-stop must end and return to 1.0
  for (let i = 0; i < 6; i++) {
    simDt = feel.step(0.025);
  }
  assert.equal(feel.timeScale, 1);
  assert.ok(simDt > 0);

  // Step 1.0s real time -> trauma must reach 0 and camera shake offset must snap to (0, 0)
  for (let i = 0; i < 40; i++) {
    feel.step(0.025);
  }
  assert.equal(feel.currentTrauma, 0);
  assert.equal(feel.offsetX, 0);
  assert.equal(feel.offsetY, 0);
});

test('2.5D Y-plane depth gating blocks hits on distant lane and connects on same lane', () => {
  const run = createRunState(true);
  // Keep only 1 goblin positioned at same X, far Y
  run.enemies = [run.enemies[0]];
  run.enemies[0].x = run.player.x + 30;
  run.enemies[0].y = run.player.y + 60; // outside rangeY (24)
  const startHp = run.enemies[0].hp;

  stepSimulation(run, { ...idleInput(), attackPressed: true }, 0.016, () => 0.5);
  for (let i = 0; i < 12; i++) {
    stepSimulation(run, idleInput(), 0.016, () => 0.5);
  }
  assert.equal(run.enemies[0].hp, startHp, 'Enemy on distant Y lane must not be hit');

  // Now move enemy to same Y lane and execute Moon Uppercut (launcher!)
  run.enemies[0].x = run.player.x + 30;
  run.enemies[0].y = run.player.y + 4;
  stepSimulation(run, { ...idleInput(), upperPressed: true }, 0.016, () => 0.5);
  for (let i = 0; i < 12; i++) {
    stepSimulation(run, idleInput(), 0.016, () => 0.5);
  }
  assert.ok(run.enemies[0].hp < startHp, 'Enemy on same Y lane must take damage');
  assert.ok(run.enemies[0].z > 10, 'Uppercut must launch enemy into the air (Z > 0)');
});

test('Clearing all waves opens portal and walking into portal advances to Room 2', () => {
  const run = createRunState(true);
  assert.equal(run.roomIndex, 0);
  // Clear wave 1 & wave 2
  run.enemies = [];
  stepSimulation(run, idleInput(), 0.016);
  assert.equal(run.waveIndex, 1, 'Wave 2 should spawn after Wave 1 cleared');
  assert.ok(run.enemies.length > 0);

  run.enemies = [];
  stepSimulation(run, idleInput(), 0.016);
  assert.equal(run.portalOpen, true, 'Portal should open after all waves in Room 1 cleared');

  // Walk to portal
  run.player.x = 975;
  run.player.y = 266;
  stepSimulation(run, idleInput(), 0.016);
  assert.equal(run.roomIndex, 1, 'Entering portal must advance to Room 2');
});


test('RPG equipment system starts balanced, restores exact stats on unequip, and activates tier-2 aura on high-tier sets', () => {
  const inv = createStarterInventory();
  const starterStats = computeHeroStats(inv, 0);
  assert.ok(starterStats.combatPower >= 250 && starterStats.combatPower <= 700, `Starter power should be balanced for Normal (~300-650), got ${starterStats.combatPower}`);
  assert.equal(starterStats.auraTier, 0, 'Fresh starter gear should not immediately trigger endgame aura');

  // Equip all compatible knight backpack starter items, then unequip them and assert exact stat restoration!
  const beforeEquip = computeHeroStats(inv, 0, { str: 0, vit: 0, agi: 0 }, 'knight');
  const equippedSlots: EquipSlot[] = [];
  for (const item of [...inv.backpack]) {
    if (canEquipForClass(item, 'knight')) {
      assert.ok(equipFromBackpack(inv, item.uid, 'knight'));
      equippedSlots.push(item.slot);
    } else {
      // Strictly block cross-class equipping!
      assert.equal(equipFromBackpack(inv, item.uid, 'knight'), null, 'Knight must not equip Mage items');
    }
  }
  const afterEquip = computeHeroStats(inv, 0, { str: 0, vit: 0, agi: 0 }, 'knight');
  assert.ok(afterEquip.combatPower > beforeEquip.combatPower);
  for (const slot of equippedSlots) {
    assert.equal(unequipSlot(inv, slot, 'knight'), true);
  }
  const afterUnequip = computeHeroStats(inv, 0, { str: 0, vit: 0, agi: 0 }, 'knight');
  assert.equal(afterUnequip.maxHp, beforeEquip.maxHp, 'Unequipping must restore exact maxHp');
  assert.equal(afterUnequip.atkPower, beforeEquip.atkPower, 'Unequipping must restore exact atkPower');
  assert.equal(afterUnequip.combatPower, beforeEquip.combatPower, 'Unequipping must restore exact combatPower');

  // Verify Mage has its own separate loadout with Staff & Robe and cannot wear Knight gear!
  const mageEq = syncActiveClassEquipment(inv, 'mage');
  assert.equal(mageEq.weapon?.heroClass, 'mage');
  assert.equal(mageEq.weapon?.iconKey, 'equip_mage_weapon');
  assert.equal(mageEq.armor?.iconKey, 'equip_mage_armor');
  const knightItemInBag = inv.backpack.find((i) => i.heroClass === 'knight')!;
  assert.equal(equipFromBackpack(inv, knightItemInBag.uid, 'mage'), null, 'Mage must not equip Knight gear');
  syncActiveClassEquipment(inv, 'knight');

  // Equip a full 8-piece Inferno Starlight set -> must activate tier-2 radiant aura and 8pc set bonuses!
  const slots: EquipSlot[] = ['weapon', 'helmet', 'armor', 'gloves', 'boots', 'necklace', 'ring', 'cape'];
  for (const slot of slots) {
    const it = generateDungeonLoot(true, 'inferno', () => 0.05);
    it.slot = slot;
    inv.equipped[slot] = it;
  }
  const gearedStats = computeHeroStats(inv, 0);
  assert.ok(gearedStats.maxHp > 1300, `Expected maxHp > 1300 after equipping Inferno set, got ${gearedStats.maxHp}`);
  assert.equal(gearedStats.auraTier, 2, 'Equipping Starlight set must activate tier-2 double aura');
  assert.ok(gearedStats.combatPower >= 2200, `Expected endgame power >= 2200, got ${gearedStats.combatPower}`);

  // Enhance equipped weapon by +1
  const weapon = inv.equipped.weapon!;
  const beforeEnh = weapon.enhance;
  inv.materials.sunstone = 20;
  inv.materials.soulCrystal = 20;
  inv.materials.chaosCore = 10;
  const res = enhanceEquipment(inv, weapon, 2000);
  assert.equal(res.ok, true);
  assert.equal(weapon.enhance, beforeEnh + 1);

  // Stash round-trip
  const stashUid = inv.stash[0].uid;
  assert.equal(moveStashToBackpack(inv, stashUid), true);
  assert.equal(moveBackpackToStash(inv, stashUid), true);

  // One-click sell weak gear protects upgrades & pays out gold + sunstones!
  const weakJunk = generateDungeonLoot(false, 'normal', () => 0.95, 'knight');
  weakJunk.enhance = 0;
  inv.backpack.push(weakJunk);
  const sellRes = sellBackpackItems(inv, 'knight', 'weak');
  assert.ok(sellRes.soldCount >= 1);
  assert.ok(sellRes.goldEarned > 0);
  assert.ok(sellRes.sunstoneEarned >= 1);
});


test('Save system atomic round-trip, backup corruption fallback, and newer-version refusal', () => {
  const mem = new Map<string, string>();
  const storage: StorageAdapter = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => {
      mem.set(k, v);
    },
    removeItem: (k) => {
      mem.delete(k);
    },
  };

  const snap1: SaveSnapshotV1 = {
    version: SAVE_VERSION,
    savedAt: 1000,
    chapter: 2,
    heroLevel: 21,
    heroExp: 320,
    statPoints: 4,
    alloc: { str: 2, vit: 1, agi: 0 },
    townGold: 888,
    hpPotions: 6,
    mpPotions: 4,
    weaponPlus: 1,
    wildsCleared: true,
    bossCleared: false,
    chestOpened: true,
    difficulty: 'abyss',
    inventory: createStarterInventory(),
  };

  assert.equal(writeSaveAtomic(storage, snap1), true);
  const snap2: SaveSnapshotV1 = { ...snap1, townGold: 1500, heroLevel: 22 };
  assert.equal(writeSaveAtomic(storage, snap2), true);

  const loaded = loadSaveDefensive(storage);
  assert.equal(loaded.restoredFromBackup, false);
  assert.equal(loaded.snapshot?.townGold, 1500);
  assert.equal(loaded.snapshot?.heroLevel, 22);

  // Corrupt primary save -> must seamlessly restore snap1 from backup!
  storage.setItem(SAVE_PRIMARY_KEY, '{"version": 1, "townGold": ');
  const recovered = loadSaveDefensive(storage);
  assert.equal(recovered.restoredFromBackup, true);
  assert.equal(recovered.snapshot?.townGold, 888);

  // Newer version save -> must be refused cleanly without half-loading!
  storage.setItem(SAVE_PRIMARY_KEY, JSON.stringify({ ...snap2, version: SAVE_VERSION + 9 }));
  const refused = loadSaveDefensive(storage);
  assert.equal(refused.snapshot, null);
  assert.ok(refused.error?.includes('高于当前游戏版本'));
});

test('EXP leveling awards +3 stat points, stat allocation scales hero power, and Inferno boss drops 3 beams', () => {
  const lvRes = grantExperience(1, 0, 0, 600);
  assert.ok(lvRes.leveledUp >= 2);
  assert.equal(lvRes.statPoints, lvRes.leveledUp * 3);

  const inv = createStarterInventory();
  const base = computeHeroStats(inv, 0, { str: 0, vit: 0, agi: 0 });
  const allocated = computeHeroStats(inv, 0, { str: 3, vit: 2, agi: 2 });
  assert.equal(allocated.maxHp, base.maxHp + 76);
  assert.equal(allocated.maxMp, base.maxMp + 20);
  assert.ok(allocated.atkPower > base.atkPower);
  assert.ok(allocated.combatPower > base.combatPower);

  const infernoBossLoot = rollMonsterLootDrop('boss', 'inferno', () => 0.2);
  assert.equal(infernoBossLoot.equips.length, 3);
  assert.equal(infernoBossLoot.equips[0].rarity, 'starlight');
  assert.ok(infernoBossLoot.gold >= Math.round(420 * DIFFICULTY_META.inferno.rewardMult));
});


test('Bounty board tracks boss kills, claims rewards cleanly, migrates v1 saves, and new boss rooms spawn correctly', () => {
  const bState = createInitialBountyState();
  const ready1 = recordBountyKill(bState, 'boss_wraith', true, 'abyss');
  assert.ok(ready1.includes('净化紫藤古墓 · 亡灵圣骑'));
  assert.ok(ready1.includes('深渊 / 炼狱领主征服者'));
  assert.equal(countClaimableBounties(bState), 2);

  const reward = claimBountyReward(bState, 'bounty_crypt_boss', () => 0.15);
  assert.equal(reward.ok, true);
  assert.equal(reward.gold, 680);
  assert.ok(reward.equip && reward.equip.rarity === 'starlight');
  assert.equal(countClaimableBounties(bState), 1);

  // V1 -> V2 save migration seamlessly initializes bounties
  const migrated = validateAndMigrateSave({
    version: 1,
    heroLevel: 20,
    townGold: 500,
    inventory: createStarterInventory(),
  });
  assert.equal(migrated.snapshot?.version, SAVE_VERSION);
  assert.ok(migrated.snapshot?.bounties);

  // Room 3 (Wisteria Crypt) & Room 4 (Molten Cavern) spawn their respective waves & bosses
  const run = createRunState(true);
  enterRoom(run, 3);
  run.enemies = [];
  stepSimulation(run, idleInput(), 0.016);
  assert.ok(run.enemies.some((e) => e.type === 'boss_wraith'));

  enterRoom(run, 4);
  run.enemies = [];
  stepSimulation(run, idleInput(), 0.016);
  assert.ok(run.enemies.some((e) => e.type === 'boss_golem'));
});


test('8-piece Set Bonuses (lifesteal, CDR, frost slow, starfall proc) and Arcane Mage ranged skills work end-to-end', () => {
  const inv = createStarterInventory();
  const slots: EquipSlot[] = ['weapon', 'helmet', 'armor', 'gloves', 'boots', 'necklace', 'ring', 'cape'];
  for (const slot of slots) {
    const it = generateDungeonLoot(true, 'inferno', () => 0.05);
    it.slot = slot;
    inv.equipped[slot] = it;
  }
  const stats = computeHeroStats(inv, 0);
  assert.equal(stats.setBonus.pieceCount, 8);
  assert.equal(stats.setBonus.lifestealPct, 0.035);
  assert.equal(stats.setBonus.cooldownReduction, 0.18);
  assert.equal(stats.setBonus.frostSlowEnabled, true);
  assert.equal(stats.setBonus.starfallProcChance, 0.35);

  const run = createRunState(true);
  run.player.heroClass = 'mage';
  run.player.maxHp = 1800;
  run.player.hp = 1200;
  run.player.atkPower = 2.0;
  run.player.critRateBonus = 0.85;
  run.player.cooldownReduction = 0.18;
  run.player.lifestealPct = 0.035;
  run.player.frostSlowEnabled = true;
  run.player.starfallProcChance = 1.0;

  // Position enemy cleanly downrange on same lane
  run.enemies = [run.enemies[0]];
  run.enemies[0].hp = 9999;
  run.enemies[0].maxHp = 9999;
  run.enemies[0].x = run.player.x + 120;
  run.enemies[0].y = run.player.y;

  // Mage basic attack shoots ranged arcane_bolt and triggers 2pc lifesteal + 6pc frost slow + 8pc starfall!
  stepSimulation(run, { ...idleInput(), attackPressed: true }, 0.016, () => 0.1);
  let sawArcaneBolt = false;
  let sawStarfall = false;
  let sawLifesteal = false;
  for (let i = 0; i < 30; i++) {
    const evs = stepSimulation(run, idleInput(), 0.016, () => 0.1);
    if (run.projectiles.some((pr) => pr.style === 'arcane_bolt')) sawArcaneBolt = true;
    if (evs.some((e) => e.type === 'starfall_proc')) sawStarfall = true;
    if (evs.some((e) => e.type === 'lifesteal')) sawLifesteal = true;
  }
  assert.equal(sawArcaneBolt, true, 'Mage basic attack must launch ranged arcane_bolt');
  assert.equal(sawStarfall, true, '8pc Starlight set must proc starfall bonus strike on crit');
  assert.equal(sawLifesteal, true, '2pc Starlight set must trigger lifesteal heal on crit');
  assert.ok(run.enemies[0].slowTimer > 0, '6pc Starlight set must apply frost slow debuff');
  assert.ok(run.player.hp > 1200, 'Lifesteal must increase player HP');

  // Verify 4pc CDR reduces cooldown on skill cast
  stepSimulation(run, { ...idleInput(), wPressed: true }, 0.016, () => 0.1);
  assert.ok(run.player.cooldowns.wave_sword < 4.5, '4pc CDR must reduce skill cooldown');

  // Verify v2 -> v3 save migration defaults heroClass cleanly
  const mig = validateAndMigrateSave({
    version: 2,
    heroLevel: 26,
    townGold: 999,
    inventory: inv,
  });
  assert.equal(mig.snapshot?.version, SAVE_VERSION);
  assert.equal(mig.snapshot?.heroClass, 'knight');
});

test('Projectile damage scales linearly with atkPower (no atkPower^2 bug) and Inferno boss cannot be one-shotted', () => {
  const measureStarBeamDamage = (atkPower: number): number => {
    const run = createRunState(true);
    run.player.heroClass = 'mage';
    run.player.atkPower = atkPower;
    run.player.critRateBonus = -1; // disable crit for deterministic check
    run.enemies = [run.enemies[0]];
    run.enemies[0].hp = 50000;
    run.enemies[0].maxHp = 50000;
    run.enemies[0].x = run.player.x + 120;
    run.enemies[0].y = run.player.y;

    stepSimulation(run, { ...idleInput(), ePressed: true }, 0.016, () => 0.5);
    for (let i = 0; i < 40; i++) {
      stepSimulation(run, idleInput(), 0.016, () => 0.5);
    }
    return 50000 - run.enemies[0].hp;
  };

  const dmg1 = measureStarBeamDamage(1.0);
  const dmg4 = measureStarBeamDamage(4.0);
  const ratio = dmg4 / dmg1;
  assert.ok(
    ratio >= 3.8 && ratio <= 4.2,
    `Projectile damage must scale linearly (~4x) with atkPower, not quadratically (~16x)! Got ratio=${ratio.toFixed(2)} (dmg1=${dmg1}, dmg4=${dmg4})`,
  );

  // Even a maxed Inferno mage (atkPower=4.0) should deal < 5% of Inferno Golem HP (22,080) per K cast!
  const infernoGolemHp = Math.round(4600 * DIFFICULTY_META.inferno.hpMult);
  assert.ok(
    dmg4 < infernoGolemHp * 0.05,
    `Inferno boss must survive sustained combat (dmg4=${dmg4}, infernoGolemHp=${infernoGolemHp})`,
  );
});

test('Imperial Female Swordsman (blade) launches twin crimson_wave crescents and enforces 3-class gear isolation', () => {
  const inv = createStarterInventory('blade');
  const bladeEq = syncActiveClassEquipment(inv, 'blade');
  assert.equal(bladeEq.weapon?.heroClass, 'blade');
  assert.equal(bladeEq.weapon?.iconKey, 'equip_blade_weapon');
  assert.equal(bladeEq.armor?.iconKey, 'equip_blade_armor');

  // Blade must NOT equip Knight or Mage gear
  const knightItem = inv.backpack.find((i) => i.heroClass === 'knight')!;
  const mageItem = inv.backpack.find((i) => i.heroClass === 'mage')!;
  assert.equal(equipFromBackpack(inv, knightItem.uid, 'blade'), null, 'Blade must not equip Knight gear');
  assert.equal(equipFromBackpack(inv, mageItem.uid, 'blade'), null, 'Blade must not equip Mage gear');

  // Blade J (wave_sword) must launch twin crimson_wave piercing projectiles
  const run = createRunState(true);
  run.player.heroClass = 'blade';
  run.player.atkPower = 1.5;
  run.enemies = [run.enemies[0]];
  run.enemies[0].hp = 5000;
  run.enemies[0].maxHp = 5000;
  run.enemies[0].x = run.player.x + 110;
  run.enemies[0].y = run.player.y;

  let crimsonWavesSeen = 0;
  stepSimulation(run, { ...idleInput(), wPressed: true }, 0.016, () => 0.5);
  for (let i = 0; i < 30; i++) {
    stepSimulation(run, idleInput(), 0.016, () => 0.5);
    const count = run.projectiles.filter((p) => p.style === 'crimson_wave').length;
    if (count > crimsonWavesSeen) crimsonWavesSeen = count;
  }
  assert.equal(crimsonWavesSeen, 2, 'Blade J (绯月弧光斩) must launch 2 twin crimson_wave crescents');
  assert.ok(run.enemies[0].hp < 5000, 'Twin crimson_wave crescents must damage enemy');
});

test('Item lock protects backpack items from both weak-sell and sell-all', () => {
  const inv = createStarterInventory('blade');
  const target = inv.backpack[0];
  target.locked = true;
  const totalBefore = inv.backpack.length;
  assert.ok(totalBefore >= 2);

  const res = sellBackpackItems(inv, 'blade', 'all');
  assert.equal(res.soldCount, totalBefore - 1, 'Sell-all must skip locked item');
  assert.equal(inv.backpack.length, 1);
  assert.equal(inv.backpack[0].uid, target.uid, 'Locked item must remain in backpack');
});

test('v5 multi-character account save migrates v4 cleanly, shares 64-slot stash, and preserves stash on delete', () => {
  const legacyInv = createStarterInventory('knight');
  const legacyStashCount = legacyInv.stash.length;
  assert.ok(legacyStashCount >= 2);

  // 1) Legacy v4 save auto-migrates to v5 Slot 1 + sharedStash
  const mig = validateAndMigrateAccountSave({
    version: 4,
    heroLevel: 18,
    townGold: 880,
    heroClass: 'mage',
    inventory: legacyInv,
  });
  assert.equal(mig.migratedFromLegacy, true);
  assert.equal(mig.account?.version, SAVE_VERSION);
  assert.equal(mig.account?.characters.length, 1);
  assert.equal(mig.account?.characters[0].heroClass, 'mage');
  assert.equal(mig.account?.characters[0].heroLevel, 18);
  assert.equal(mig.account?.sharedStash.length, legacyStashCount);

  // 2) Multi-character round-trip & deletion preserving sharedStash
  const mem = new Map<string, string>();
  const storage: StorageAdapter = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, v),
    removeItem: (k) => mem.delete(k),
  };

  const acc = createEmptyAccountSave();
  const c1 = createCharacterSlot('圣银女皇', 'blade');
  const c2 = createCharacterSlot('银锋骑士', 'knight');
  acc.characters.push(c1, c2);
  acc.activeCharacterId = c1.id;
  const stashBefore = acc.sharedStash.length;
  assert.equal(writeAccountSaveAtomic(storage, acc), true);

  const loaded = loadAccountSaveDefensive(storage);
  assert.equal(loaded.account?.characters.length, 2);
  assert.equal(loaded.account?.characters[0].name, '圣银女皇');
  assert.equal(loaded.account?.characters[0].heroClass, 'blade');
  assert.equal(loaded.account?.sharedStash.length, stashBefore);

  assert.equal(deleteCharacterFromAccount(loaded.account!, c1.id), true);
  assert.equal(loaded.account?.characters.length, 1);
  assert.equal(loaded.account?.activeCharacterId, c2.id);
  assert.equal(loaded.account?.sharedStash.length, stashBefore, 'Deleting a character must preserve sharedStash');
});

test('Dodge i-frames trigger Perfect Dodge bullet-time counter & Enraged Bosses unleash Phase-2 hazard ultimates', () => {
  const feel = new GameFeelController();
  feel.triggerPerfectDodge();
  assert.ok(feel.timeScale > 0 && feel.timeScale < 0.5, 'Perfect dodge must enter crisp bullet-time slow-mo');

  const run = createRunState(true);
  enterRoom(run, 4); // Boss Golem room
  // Clear wave 1 so boss_golem spawns
  run.enemies = [];
  stepSimulation(run, idleInput(), 0.016);
  const boss = run.enemies.find((e) => e.type === 'boss_golem')!;
  assert.ok(boss, 'Magma Colossus boss must spawn in Room 4');

  // Drop boss below 50% HP to trigger Phase-2 enrage, then let it cast Phase-2 hazard ultimate!
  boss.hp = Math.round(boss.maxHp * 0.4);
  boss.attackCooldown = 0;
  boss.x = run.player.x + 120;
  boss.y = run.player.y;
  for (let i = 0; i < 60; i++) {
    stepSimulation(run, idleInput(), 0.016, () => 0.1);
    if (run.hazards.length > 0) break;
  }
  assert.ok(run.hazards.length >= 4, `Enraged boss must spawn Phase-2 hazard zones, got ${run.hazards.length}`);
  assert.equal(run.hazards[0].kind, 'magma_eruption');

  // Test Perfect Dodge: put player on hazard 0 right as it detonates while dodging!
  run.player.hp = 800;
  run.player.maxHp = 1000;
  run.player.mp = 40;
  run.player.maxMp = 200;
  run.player.cooldowns.draw_sword = 5.0;
  const h0 = run.hazards[0];
  run.player.x = h0.x;
  run.player.y = h0.y;
  h0.elapsed = h0.delay - 0.01;

  const evs = stepSimulation(run, { ...idleInput(), dodgePressed: true }, 0.02, () => 0.5);
  assert.ok(evs.some((e) => e.type === 'dodge'), 'Dodge input must emit dodge event');
  assert.ok(evs.some((e) => e.type === 'perfect_dodge'), 'Dodging into detonation must trigger Perfect Dodge!');
  assert.equal(run.player.hp, 800, 'Perfect Dodge must negate all incoming hazard damage');
  assert.ok(run.player.mp >= 65, 'Perfect Dodge must restore +25 MP');
  assert.ok(run.player.cooldowns.draw_sword <= 3.6, 'Perfect Dodge must reduce skill cooldowns by 1.5s');
  assert.ok(run.player.perfectDodgeBuffTimer > 0, 'Perfect Dodge must grant guaranteed crit counter buff');
});

test('3rd class Shadow Assassin, Item Lock anti-sell protection, Skill Rune B branches, and Endless Tower Mythic loot work end-to-end', () => {
  const inv = createStarterInventory('assassin');
  const aEq = syncActiveClassEquipment(inv, 'assassin');
  assert.equal(aEq.weapon?.heroClass, 'assassin');
  assert.equal(aEq.weapon?.iconKey, 'equip_assassin_weapon');

  // Assassin cannot wear Knight or Mage gear
  const mageBagItem = inv.backpack.find((i) => i.heroClass === 'mage')!;
  assert.equal(equipFromBackpack(inv, mageBagItem.uid, 'assassin'), null, 'Assassin must not equip Mage gear');

  // Lock a backpack item -> even bulk 'all' sell MUST protect it!
  const target = inv.backpack[0];
  toggleItemLock(inv, target.uid);
  assert.equal(target.locked, true);
  const sellAll = sellBackpackItems(inv, 'assassin', 'all');
  assert.ok(sellAll.soldCount >= 1);
  assert.ok(inv.backpack.some((i) => i.uid === target.uid), 'Locked item must survive sell-all!');

  // Endless Tower floor 5 scales up and rolls Mythic gear cleanly!
  const t5 = getTowerFloorConfig(5);
  assert.ok(t5.hpMult > 2.5 && t5.mythicChance > 0.25);
  const mythicItem = generateDungeonLoot(true, 'inferno', () => 0.01, 'assassin', 5);
  assert.equal(mythicItem.rarity, 'mythic');
  assert.equal(mythicItem.heroClass, 'assassin');

  // Skill Rune B: Assassin J 5-way Venom Shuriken Fan & Mage K Triple Solar Beams!
  const runA = createRunState(true);
  runA.player.heroClass = 'assassin';
  runA.player.runes = { s1: 'B', s2: 'B', s3: 'B', s4: 'B' };
  runA.player.mp = 200;
  stepSimulation(runA, { ...idleInput(), wPressed: true }, 0.016, () => 0.5);
  for (let i = 0; i < 12; i++) stepSimulation(runA, idleInput(), 0.016, () => 0.5);
  const venomDarts = runA.projectiles.filter((pr) => pr.style === 'venom_dart');
  assert.equal(venomDarts.length, 5, `Assassin J Rune B must fire 5 venom shurikens, got ${venomDarts.length}`);

  const runM = createRunState(true);
  runM.player.heroClass = 'mage';
  runM.player.runes = { s1: 'B', s2: 'B', s3: 'B', s4: 'B' };
  runM.player.mp = 200;
  stepSimulation(runM, { ...idleInput(), ePressed: true }, 0.016, () => 0.5);
  for (let i = 0; i < 16; i++) stepSimulation(runM, idleInput(), 0.016, () => 0.5);
  const beams = runM.projectiles.filter((pr) => pr.style === 'star_beam');
  assert.equal(beams.length, 3, `Mage K Rune B must fire 3 parallel solar beams, got ${beams.length}`);

  // v3 -> v5 save migration initializes assassin gear, tower progress & runes cleanly
  const mig = validateAndMigrateSave({
    version: 3,
    heroLevel: 25,
    townGold: 1200,
    heroClass: 'mage',
    inventory: createStarterInventory('knight'),
  });
  assert.equal(mig.snapshot?.version, SAVE_VERSION);
  assert.equal(mig.snapshot?.highestTowerFloor, 0);
  assert.ok(mig.snapshot?.inventory.equippedByClass?.assassin?.weapon);
  assert.equal(mig.snapshot?.runesByClass?.assassin.s2, 'A');
});

test('DNF Counter-Hit, Muscle-Shift Skill Cancel, Abyss Party Pillar Shatter, and Apostle Raid Safe-Zone Groggy work end-to-end', () => {
  // 1. Muscle Shift Skill Cancel (H dash_slash -> K draw_sword) + COUNTER! hit bonus
  const run = createRunState(true);
  run.player.mp = 200;
  const mob = run.enemies[0];
  mob.x = run.player.x + 52;
  mob.y = run.player.y;
  mob.hp = 9999;
  mob.state = 'attack'; // enemy mid-swing -> COUNTER!
  mob.windupTimer = 0.1;
  mob.windupDuration = 0.8;

  stepSimulation(run, { ...idleInput(), qPressed: true }, 0.016, () => 0.99);
  let sawCounter = false;
  let sawMuscleShift = false;
  for (let i = 0; i < 12; i++) {
    const evs = stepSimulation(
      run,
      i === 6 ? { ...idleInput(), ePressed: true } : idleInput(),
      0.016,
      () => 0.99,
    );
    if (evs.some((e) => e.type === 'hit' && e.target === 'enemy' && e.counter)) sawCounter = true;
    if (evs.some((e) => e.type === 'skill_cast' && e.muscleShift)) sawMuscleShift = true;
  }
  assert.ok(sawCounter, 'Hitting an attacking enemy must trigger DNF COUNTER! hit');
  assert.ok(sawMuscleShift, 'Cancelling H (dash_slash) into K (draw_sword) must trigger Muscle Shift cancel');

  // 2. Abyss Party Pillar shatter emits pillar_shatter & drops 2+ guaranteed high-tier beams
  const raidRun = createRunState(true);
  enterRoom(raidRun, 5); // Room 5: Apostle Raid (wave 1 has abyss_pillar!)
  const pillar = raidRun.enemies.find((e) => e.type === 'abyss_pillar')!;
  assert.ok(pillar, 'Room 5 wave 1 must spawn Abyss Party Demonic Pillar');
  pillar.hp = 10;
  raidRun.player.x = pillar.x - 40;
  raidRun.player.y = pillar.y;
  let shattered = false;
  stepSimulation(raidRun, { ...idleInput(), attackPressed: true }, 0.016, () => 0.5);
  for (let i = 0; i < 12; i++) {
    const evs = stepSimulation(raidRun, idleInput(), 0.016, () => 0.5);
    if (evs.some((e) => e.type === 'pillar_shatter')) shattered = true;
  }
  assert.ok(shattered, 'Destroying abyss_pillar must emit pillar_shatter event');
  const pillarLoot = rollMonsterLootDrop('pillar', 'normal', () => 0.2, 'blade', 0);
  assert.ok(pillarLoot.equips.length >= 2, 'Abyss Pillar must drop at least 2 high-tier loot items');

  // 3. Apostle Raid Boss Safe-Zone Cataclysm -> standing inside puts Apostle into 5s Groggy!
  raidRun.enemies = [];
  stepSimulation(raidRun, idleInput(), 0.016, () => 0.5); // spawns wave 2: Void Orbs
  raidRun.enemies = [];
  stepSimulation(raidRun, idleInput(), 0.016, () => 0.5); // spawns wave 3: boss_apostle
  const apostle = raidRun.enemies.find((e) => e.type === 'boss_apostle')!;
  assert.ok(apostle, 'Room 5 wave 3 must spawn Void Seraph Apostle boss');
  apostle.hp = Math.round(apostle.maxHp * 0.68);
  const startEvs = stepSimulation(raidRun, idleInput(), 0.016, () => 0.5);
  assert.ok(startEvs.some((e) => e.type === 'raid_safezone_start'), 'Apostle below 72% HP must trigger Safe-Zone mechanic');
  assert.equal(raidRun.safeZones.length, 1);

  // Move player inside the Golden Safe Zone & fast-forward countdown
  const sz = raidRun.safeZones[0];
  raidRun.player.x = sz.x;
  raidRun.player.y = sz.y;
  sz.elapsed = sz.delay - 0.01;
  const resEvs = stepSimulation(raidRun, idleInput(), 0.02, () => 0.5);
  assert.ok(
    resEvs.some((e) => e.type === 'raid_safezone_resolve' && e.success),
    'Standing inside Golden Safe Zone must resolve successfully',
  );
  assert.ok(apostle.groggyTimer >= 4.9, `Apostle must enter 5s groggy state, got ${apostle.groggyTimer}`);
});

test('Enchantment Orbs, Weapon +10/+12/+15 Glow Tiers, and Prestige Titles scale hero stats cleanly', () => {
  const inv = createStarterInventory('blade');
  const eq = syncActiveClassEquipment(inv, 'blade');
  const wpn = eq.weapon!;
  inv.materials.soulCrystal = 10;
  inv.materials.chaosCore = 5;

  const baseStats = computeHeroStats(inv, 0, { str: 0, vit: 0, agi: 0 }, 'blade', 'guardian');
  assert.equal(baseStats.weaponGlowTier, 0);

  // Enchant with Void Apostle Orb
  const enchRes = enchantEquipment(inv, wpn, 'apostle', 1000);
  assert.equal(enchRes.ok, true);
  assert.equal(wpn.enchant, 'apostle');

  // Verify weapon glow tiers at +10, +12, +15
  wpn.enhance = 10;
  assert.equal(computeHeroStats(inv, 0, { str: 0, vit: 0, agi: 0 }, 'blade', 'guardian').weaponGlowTier, 1);
  wpn.enhance = 12;
  assert.equal(computeHeroStats(inv, 0, { str: 0, vit: 0, agi: 0 }, 'blade', 'guardian').weaponGlowTier, 2);
  wpn.enhance = 15;
  const maxStats = computeHeroStats(inv, 0, { str: 0, vit: 0, agi: 0 }, 'blade', 'apostle_slayer');
  assert.equal(maxStats.weaponGlowTier, 3);
  assert.ok(maxStats.atkPower > baseStats.atkPower * 1.4, 'Apostle Orb + +15 + Apostle Title must scale ATK strongly');
  assert.ok(maxStats.counterBonusMult >= 0.12, 'Apostle Orb must grant +12% counter hit bonus');
});

test('Roguelike Rift boons deduplicate rolls, activate Duo Synergies, and trigger dodge shockwave + kill flame explosion', () => {
  // 1) Deduplicated 3-card roll never repeats picked boons
  const picked: ('thunder_dodge' | 'flame_explode' | 'frost_domain' | 'exec_refresh')[] = [
    'thunder_dodge',
    'flame_explode',
  ];
  const choices = rollBoonChoices(picked, 3, () => 0.25);
  assert.equal(choices.length, 3);
  for (const c of choices) {
    assert.ok(!picked.includes(c.id as typeof picked[number]), 'Rolled choices must exclude already-picked boons');
  }

  // 2) Duo Synergy detection & preview
  const fx = computeBoonEffects(['thunder_dodge', 'flame_explode', 'frost_domain', 'exec_refresh']);
  assert.ok(fx.activeDuos.includes('overload'), 'Thunder + Flame must activate Overload Duo');
  assert.ok(fx.activeDuos.includes('superconduct'), 'Thunder + Frost must activate Superconduct Duo');
  assert.ok(fx.activeDuos.includes('blood_execute'), 'Flame + Execute must activate Blood Execute Duo');
  assert.ok(fx.killExplodeRatio >= 1.6, 'Overload Duo must double kill flame explosion damage ratio');

  const preview = previewUnlockedDuos(['thunder_strike'], 'flame_cleave');
  assert.equal(preview.length, 1);
  assert.equal(preview[0].id, 'overload');

  // 3) Live simulation integration: dodge thunder shockwave + kill flame explosion + CD refund
  const run = createRunState(true);
  run.player.heroClass = 'blade';
  run.player.atkPower = 2.0;
  run.player.boons = fx;
  run.player.cooldowns.draw_sword = 8.0;

  // Position 2 goblins near player; 1st at low HP to trigger kill explosion onto 2nd
  run.enemies = run.enemies.slice(0, 2);
  run.enemies[0].x = run.player.x + 50;
  run.enemies[0].y = run.player.y;
  run.enemies[0].hp = 15;
  run.enemies[1].x = run.player.x + 95;
  run.enemies[1].y = run.player.y;
  run.enemies[1].hp = 500;
  run.enemies[1].maxHp = 500;

  // Trigger dodge -> must emit thunder_dodge boon_burst and damage nearby goblin!
  const dodgeEvs = stepSimulation(run, { ...idleInput(), dodgePressed: true }, 0.016, () => 0.5);
  assert.ok(
    dodgeEvs.some((e) => e.type === 'boon_burst' && e.kind === 'thunder_dodge'),
    'Thunder Dodge boon must trigger thunder_dodge shockwave on dodge',
  );
  assert.ok(run.enemies[1].hp < 500, 'Dodge thunder shockwave must damage nearby enemy');

  // Wait for dodge to end, then strike to kill 1st goblin -> must trigger flame_explode + 25% CD refund!
  for (let i = 0; i < 20; i++) stepSimulation(run, idleInput(), 0.02, () => 0.5);
  run.enemies[0].hp = 10;
  run.enemies[0].state = 'idle';
  run.enemies[0].x = run.player.x + 40;
  run.enemies[0].y = run.player.y;
  const hp2Before = run.enemies[1].hp;
  const cdBefore = run.player.cooldowns.draw_sword;
  let sawFlameExplode = false;
  stepSimulation(run, { ...idleInput(), attackPressed: true }, 0.016, () => 0.5);
  for (let i = 0; i < 15; i++) {
    const evs = stepSimulation(run, idleInput(), 0.016, () => 0.5);
    if (evs.some((e) => e.type === 'boon_burst' && e.kind === 'flame_explode')) {
      sawFlameExplode = true;
    }
  }
  assert.equal(sawFlameExplode, true, 'Flame Explode boon must trigger AoE flame explosion on kill');
  assert.ok(run.enemies[1].hp < hp2Before, 'Kill flame explosion must damage nearby enemy');
  assert.ok(run.player.cooldowns.draw_sword < cdBefore - 1.0, 'Execute Refresh boon must refund 25% skill cooldown on kill');
});

test('SP Skill Leveling, Training Room Sandbag, and Tab Pet Active Skill (pull + buff) work end-to-end', () => {
  // 1. SP point budget & Lv.1 vs Lv.5 skill damage scaling on Training Room Sandbag
  assert.equal(getAvailableSp(10, { s1: 1, s2: 1, s3: 1, s4: 1 }), 20);
  const run1 = createRunState(true);
  enterRoom(run1, 6); // Room 6: Training Room
  const dummy1 = run1.enemies.find((e) => e.type === 'training_dummy')!;
  assert.ok(dummy1, 'Room 6 must spawn Training Sandbag dummy');
  run1.player.x = dummy1.x - 50;
  run1.player.y = dummy1.y;
  run1.player.mp = 200;
  run1.player.skillLevels = { s1: 1, s2: 1, s3: 1, s4: 1 };
  let dmgLv1 = 0;
  stepSimulation(run1, { ...idleInput(), ePressed: true }, 0.016, () => 0.99);
  for (let i = 0; i < 16; i++) {
    const evs = stepSimulation(run1, idleInput(), 0.016, () => 0.99);
    for (const ev of evs) {
      if (ev.type === 'hit' && ev.target === 'enemy') {
        dmgLv1 += ev.damage;
        assert.equal(ev.sourceSkill, 'draw_sword');
      }
    }
  }

  const run5 = createRunState(true);
  enterRoom(run5, 6);
  const dummy5 = run5.enemies.find((e) => e.type === 'training_dummy')!;
  run5.player.x = dummy5.x - 50;
  run5.player.y = dummy5.y;
  run5.player.mp = 200;
  run5.player.skillLevels = { s1: 1, s2: 1, s3: 5, s4: 1 };
  let dmgLv5 = 0;
  stepSimulation(run5, { ...idleInput(), ePressed: true }, 0.016, () => 0.99);
  for (let i = 0; i < 16; i++) {
    const evs = stepSimulation(run5, idleInput(), 0.016, () => 0.99);
    for (const ev of evs) {
      if (ev.type === 'hit' && ev.target === 'enemy') dmgLv5 += ev.damage;
    }
  }
  assert.ok(dmgLv1 > 0 && dmgLv5 > dmgLv1 * 1.3, `Lv.5 skill (${dmgLv5}) must significantly exceed Lv.1 (${dmgLv1})`);

  // 2. Tab Pet Active Skill: Sakura Spirit pulls distant goblins & Star Dragon activates +18% ATK buff!
  const runPet = createRunState(true);
  runPet.player.activePet = 'sakura_spirit';
  runPet.enemies[0].x = runPet.player.x + 320;
  const petEvs = stepSimulation(runPet, { ...idleInput(), petSkillPressed: true }, 0.016, () => 0.5);
  assert.ok(petEvs.some((e) => e.type === 'pet_skill' && e.pulledCount >= 1), 'Sakura Spirit must pull enemies');
  assert.ok(Math.abs(runPet.enemies[0].x - (runPet.player.x + 78)) < 60, 'Pulled enemy must move in front of player');

  runPet.player.petCooldown = 0;
  runPet.player.activePet = 'star_dragon';
  stepSimulation(runPet, { ...idleInput(), petSkillPressed: true }, 0.016, () => 0.5);
  assert.ok(runPet.player.petBuffTimer >= 5.9, 'Star Dragon Tab skill must grant 6s +18% ATK buff');
});

test('Lossless Gear Inheritance, Account-Wide Epic Codex, and Pet/Sky-Wing cosmetics work cleanly', () => {
  const inv = createStarterInventory('blade');
  const eq = syncActiveClassEquipment(inv, 'blade');
  const oldWpn = eq.weapon!;
  oldWpn.enhance = 13;
  oldWpn.enchant = 'apostle';

  const newMythic = generateDungeonLoot(true, 'inferno', () => 0.01, 'blade', 5);
  newMythic.slot = 'weapon';
  newMythic.enhance = 6;
  newMythic.enchant = undefined;

  // Inherit +13 & Apostle Orb losslessly onto new Mythic weapon!
  const inh = inheritEquipment(oldWpn, newMythic, 500);
  assert.equal(inh.ok, true);
  assert.equal(inh.newGold, 350);
  assert.equal(newMythic.enhance, 13);
  assert.equal(newMythic.enchant, 'apostle');
  assert.equal(oldWpn.enhance, 0);
  assert.equal(oldWpn.enchant, undefined);

  // Reject cross-class inheritance
  const knightWpn = generateDungeonLoot(true, 'abyss', () => 0.2, 'knight', 0);
  knightWpn.slot = 'weapon';
  const badInh = inheritEquipment(newMythic, knightWpn, 500);
  assert.equal(badInh.ok, false);

  // Account-Wide Epic Codex deduplicates and boosts hero stats alongside Pet & Sky-Set Wings!
  const codex: string[] = [];
  const added1 = collectCodexFromItems(codex, [newMythic, newMythic, knightWpn]);
  assert.ok(added1.length >= 1);
  const bonus = computeCodexBonus(codex);
  assert.equal(bonus.count, codex.length);
  assert.ok(bonus.atkPct > 0 && bonus.hpBonus > 0);

  const base = computeHeroStats(inv, 0, { str: 0, vit: 0, agi: 0 }, 'blade', 'guardian');
  const styled = computeHeroStats(inv, 0, { str: 0, vit: 0, agi: 0 }, 'blade', 'guardian', {
    activePet: 'sakura_spirit',
    activeWing: 'seraph_gold',
    codexCount: 10,
  });
  assert.ok(styled.atkPower > base.atkPower * 1.2, 'Pet + Sky Wings + Codex must scale ATK');
  assert.ok(styled.maxHp > base.maxHp + 200, 'Sky Wings + Codex must scale Max HP');
});

test('4-Zone Town layout and 3x3 DNF Grid Dungeon (BFS reachability, portals, fountain & backtrack) work end-to-end', () => {
  // 1. All 4 town zones have distinct backgrounds and interactive actors
  assert.equal(TOWN_ZONE_ORDER.length, 4);
  for (const z of TOWN_ZONE_ORDER) {
    assert.ok(TOWN_ZONES[z].bgKey.length > 0);
    const actors = getTownActorsForZone(z);
    assert.ok(actors.length >= 3, `Town zone ${z} must have at least 3 interactive actors`);
    assert.ok(actors.some((a) => Boolean(a.targetZone)), `Town zone ${z} must have a gate back to another zone`);
  }

  // 2. 3x3 Grid Dungeon always connects start -> boss and spawns treasure, fountain, and hidden abyss rooms
  const map = generateDungeonGrid(() => 0.35);
  assert.equal(isBossReachable(map), true, 'Boss cell must always be reachable from start');
  const snap = getGridMinimapSnapshot(map);
  assert.ok(snap.some((c) => c.kind === 'treasure'), 'Grid must contain a Treasure room');
  assert.ok(snap.some((c) => c.kind === 'fountain'), 'Grid must contain a Fountain room');
  assert.ok(snap.some((c) => c.kind === 'abyss'), 'Grid must contain a Hidden Abyss room');
  assert.ok(snap.some((c) => c.kind === 'boss'), 'Grid must contain a Boss room');

  // 3. Directional portal hit detection & opposite-side spawning
  assert.equal(detectGridPortalHit(map, 970, 266), 'E');
  const eastSpawn = getSpawnForEntryDirection('E');
  assert.ok(eastSpawn.x < 200 && eastSpawn.facing === 1, 'Entering via East door spawns hero on West side');

  // 4. Simulation integration: Fountain opens portal immediately; cleared room backtrack spawns 0 enemies
  const run = createRunState(false);
  const startCell = getCurrentGridCell(map);
  enterCustomRoom(run, buildGridRoomDef(startCell), { x: 130, y: 266, facing: 1 }, false);
  assert.ok(run.enemies.length > 0 && !run.portalOpen);
  markCurrentGridCellCleared(map);

  const nextCell = moveGridCell(map, 'E')!;
  assert.equal(nextCell.col, 1);
  assert.equal(nextCell.row, 1);
  // Backtrack to cleared start cell -> 0 enemies & portal already open!
  const backCell = moveGridCell(map, 'W')!;
  enterCustomRoom(run, buildGridRoomDef(backCell), getSpawnForEntryDirection('W'), backCell.cleared);
  assert.equal(run.enemies.length, 0, 'Backtracking to cleared cell must not respawn enemies');
  assert.equal(run.portalOpen, true, 'Backtracking to cleared cell must keep portals open');
});

test('5th class Silver-Wing Gunner, Lv.20 Second Awakening (neo_awakening), Status Ailments (Bleed/Shock), and 3-Stage Raid Void Orbs work end-to-end', () => {
  // 1. Gunner J shotgun fan fires 5 silver_bullet projectiles + inflicts Bleed Burst & Shock!
  const runG = createRunState(true);
  runG.player.heroClass = 'gunner';
  runG.player.mp = 240;
  runG.player.level = 5;
  const target = runG.enemies[0];
  target.x = runG.player.x + 80;
  target.y = runG.player.y;
  target.hp = 9999;

  // Lv.5 outside Training Room cannot cast neo_awakening
  stepSimulation(runG, { ...idleInput(), neoPressed: true }, 0.016, () => 0.5);
  assert.notEqual(runG.player.activeSkill, 'neo_awakening', 'Lv.5 must not cast Lv.20 Neo Awakening outside Training Room');

  // Lv.20 unlocks neo_awakening immediately!
  runG.player.level = 20;
  const neoEvs = stepSimulation(runG, { ...idleInput(), neoPressed: true }, 0.016, () => 0.5);
  assert.equal(runG.player.activeSkill, 'neo_awakening', 'Lv.20 must unlock Neo Awakening');
  assert.ok(neoEvs.some((e) => e.type === 'skill_cast' && e.skillId === 'neo_awakening'));

  // Gunner J fan fires 5 silver bullets & hits trigger Bleed/Shock
  const runB = createRunState(true);
  runB.player.heroClass = 'gunner';
  runB.player.mp = 200;
  runB.enemies[0].hp = 9999;
  runB.enemies[0].bleedStacks = 4; // next hit pops 5-stack Bleed Burst!
  runB.enemies[0].x = runB.player.x + 70;
  runB.enemies[0].y = runB.player.y;
  stepSimulation(runB, { ...idleInput(), wPressed: true }, 0.016, () => 0.1);
  let sawBullets = 0;
  let sawBleedBurst = false;
  for (let i = 0; i < 16; i++) {
    const evs = stepSimulation(runB, idleInput(), 0.016, () => 0.1);
    sawBullets = Math.max(sawBullets, runB.projectiles.filter((p) => p.style === 'silver_bullet').length);
    if (evs.some((e) => e.type === 'ailment_tick' && e.kind === 'bleed_burst')) sawBleedBurst = true;
  }
  assert.equal(sawBullets, 5, `Gunner J must fire 5 silver bullets, got ${sawBullets}`);
  assert.ok(sawBleedBurst, 'Reaching 5 bleed stacks must trigger Bleed Burst detonation');

  // 2. 3-Stage Apostle Raid Wave 2 spawns 2 Void Orbs -> shattering both grants +18% ATK surge!
  const raid = createRunState(true);
  enterRoom(raid, 5);
  raid.enemies = [];
  stepSimulation(raid, idleInput(), 0.016, () => 0.5); // advance to Wave 2 (Void Orbs)
  const orbs = raid.enemies.filter((e) => e.type === 'void_orb');
  assert.equal(orbs.length, 2, 'Raid Stage 2 must spawn 2 Void Orbs');
  orbs[0].state = 'dead';
  orbs[1].hp = 10;
  raid.player.x = orbs[1].x - 40;
  raid.player.y = orbs[1].y;
  let sawOrbClear = false;
  stepSimulation(raid, { ...idleInput(), attackPressed: true }, 0.016, () => 0.5);
  for (let i = 0; i < 12; i++) {
    const evs = stepSimulation(raid, idleInput(), 0.016, () => 0.5);
    if (evs.some((e) => e.type === 'void_orb_break' && e.remainingOrbs === 0)) sawOrbClear = true;
  }
  assert.ok(sawOrbClear, 'Breaking final Void Orb must emit void_orb_break with remainingOrbs=0');
  assert.ok(raid.player.petBuffTimer >= 14.5, 'Breaking all Void Orbs must grant 15s surge buff');
});

test('Red Amplification, Raid Shop Mythic Pity Exchange, and Portable Save Export/Import work cleanly', () => {
  const inv = createStarterInventory('gunner');
  const eq = syncActiveClassEquipment(inv, 'gunner');
  const wpn = eq.weapon!;
  inv.materials.chaosCore = 5;
  assert.equal(amplifyEquipment(inv, wpn, 1000).ok, false, 'Cannot amplify below +10');
  wpn.enhance = 10;
  const ampRes = amplifyEquipment(inv, wpn, 1000);
  assert.equal(ampRes.ok, true);
  assert.equal(wpn.ampLevel, 1);

  // Raid Shop: spend 10 Apostle Marks -> guaranteed Gunner +10 Mythic Weapon!
  inv.apostleMarks = 10;
  const shopRes = buyRaidShopItem(inv, 'gunner', 'mythic_weapon_box');
  assert.equal(shopRes.ok, true);
  assert.equal(inv.apostleMarks, 0);
  assert.equal(shopRes.item?.rarity, 'mythic');
  assert.equal(shopRes.item?.heroClass, 'gunner');
  assert.equal(shopRes.item?.slot, 'weapon');

  // Portable Account Save Code export -> import round-trip & tamper rejection!
  const acc = createEmptyAccountSave();
  acc.characters.push(createCharacterSlot('银翼特工', 'gunner'));
  acc.activeCharacterId = acc.characters[0].id;
  acc.hallOfFame = {
    bestTowerFloor: 7,
    bestTowerHeroName: '🔫枪神 Lv.25',
    bestTraining20s: 128500,
    bestTrainingHeroName: '🔫枪神 Lv.25',
  };
  const code = exportAccountSaveCode(acc);
  assert.ok(code.startsWith('ANXIZHEN_V5:'));
  const imported = importAccountSaveCode(code);
  assert.ok(imported.account, `Valid save code must import cleanly: ${imported.error}`);
  assert.equal(imported.account!.characters[0].heroClass, 'gunner');
  assert.equal(imported.account!.hallOfFame?.bestTowerFloor, 7);
  assert.equal(imported.account!.hallOfFame?.bestTraining20s, 128500);
  assert.equal(importAccountSaveCode('BROKEN_CODE').account, null, 'Invalid save code must be rejected');
});

test('PKC 1v1 AI Arena (fair scaling, opening CDs, blue gravity protection, ranks & timeout) works end-to-end', () => {
  // 1. Rank progression & floor protection
  assert.equal(getArenaRank(1000).id, 'bronze');
  assert.equal(getArenaRank(1800).id, 'supreme');
  assert.equal(getArenaRank(2200).id, 'warlord');

  const winRes = settleArenaMatch(1120, 3, 2, true, true);
  assert.equal(winRes.promoted, true, 'Crossing 1150 must promote Bronze -> Silver');
  assert.equal(winRes.newRank.id, 'silver');
  assert.ok(winRes.ratingDelta >= 44, 'Win streak must grant bonus rating');

  const lossFloor = settleArenaMatch(1005, 0, 0, false, true);
  assert.equal(lossFloor.newRating, 1000, 'Bronze floor must prevent dropping below 1000');

  // 2. Timeout arbitration & blue gravity protection threshold
  assert.equal(decideArenaWinnerOnTimeout(0.65, 0.42), true);
  assert.equal(decideArenaWinnerOnTimeout(0.3, 0.55), false);
  assert.equal(shouldTriggerBlueProtection(700, 2400, 3), true, '>= 28% HP combo must trigger blue protection');
  assert.equal(shouldTriggerBlueProtection(100, 2400, 6), true, '>= 6 air juggle hits must trigger blue protection');

  // 3. enterArenaMatch fair PvP scaling + opening high-tier CDs + mirror opponent spawn
  const opp = rollArenaOpponent('blade', () => 0.4);
  assert.notEqual(opp.heroClass, 'blade', 'Ranked roll should prefer a different class');
  const run = createRunState(false);
  enterArenaMatch(run, opp.heroClass, getArenaRank(1300));
  assert.equal(run.player.maxHp, ARENA_FAIR_HP);
  assert.ok(run.player.cooldowns.dark_tempest >= 15, 'Awakening must start on opening CD in PKC');
  assert.equal(run.enemies.length, 1);
  assert.equal(run.enemies[0].arenaHeroClass, opp.heroClass);
});

test('All 4 themed 3x3 DNF Grid Dungeons and 4-pick-1 Golden Clear Card Flip work end-to-end', () => {
  // 1. All 4 themed 3x3 grid dungeons generate reachable Boss rooms with unique theme bosses
  const expectedBoss: Record<'wilds' | 'crypt' | 'volcano' | 'trials', string> = {
    wilds: 'boss_malakor',
    crypt: 'boss_wraith',
    volcano: 'boss_golem',
    trials: 'boss_malakor',
  };
  for (const theme of ['wilds', 'crypt', 'volcano', 'trials'] as const) {
    const grid = generateDungeonGrid(() => 0.42, theme);
    assert.equal(grid.theme, theme);
    assert.equal(isBossReachable(grid), true, `${theme} boss room must be BFS reachable`);
    const bossCell = grid.cells[grid.bossRow][grid.bossCol]!;
    const bossRoom = buildGridRoomDef(bossCell, theme);
    assert.equal(bossRoom.isBossRoom, true);
    assert.equal(bossRoom.waves[0][0].type, expectedBoss[theme], `${theme} should spawn ${expectedBoss[theme]}`);
  }

  // 2. Classic DNF 4-pick-1 Free & Golden Bonus Clear Cards
  const session = createClearCardSession({
    dungeonLabelZh: '紫藤古墓【炼狱】',
    difficulty: 'inferno',
    grade: 'SSS',
    heroClass: 'gunner',
    isRaid: true,
    rng: () => 0.15,
  });
  assert.equal(session.freeCards.length, 4);
  assert.equal(session.bonusCards.length, 4);
  assert.ok(
    session.bonusCards.some((c) => c.tier === 'mythic_gold'),
    'Bonus row must guarantee at least 1 Super-Gold Mythic/Starlight jackpot card',
  );

  // Free flip costs 0 gold and reveals all 4 top cards
  const freePick = pickClearCard(session, 'free', 1, 100);
  assert.equal(freePick.ok, true);
  assert.equal(freePick.goldSpent, 0);
  assert.equal(session.freeCards.every((c) => c.revealed), true);
  assert.equal(pickClearCard(session, 'free', 2, 100).ok, false, 'Cannot pick free row twice');

  // Bonus flip enforces gold cost
  const failBonus = pickClearCard(session, 'bonus', 0, session.bonusCostGold - 1);
  assert.equal(failBonus.ok, false, 'Bonus flip must reject insufficient gold');

  const okBonus = pickClearCard(session, 'bonus', 0, session.bonusCostGold + 500);
  assert.equal(okBonus.ok, true);
  assert.equal(okBonus.goldSpent, session.bonusCostGold);
  assert.equal(session.bonusCards.every((c) => c.revealed), true);

  // Collect rewards cleanly into inventory (idempotent on second call)
  const inv = createStarterInventory('gunner');
  const beforeBag = inv.backpack.length;
  const collected = collectClearCardRewards(session, inv);
  assert.ok(
    collected.totalGold > 0 || collected.totalMarks > 0 || collected.equipsAdded.length > 0 || collected.materialSummary.length > 0,
    'Picked clear cards must grant tangible loot',
  );
  assert.equal(inv.backpack.length, beforeBag + collected.equipsAdded.length);
  const secondCollect = collectClearCardRewards(session, inv);
  assert.equal(secondCollect.totalGold, 0, 'Duplicate collect must be a no-op');
});

test('8-Chapter Epic Story Engine resolves class-specific lore, branching epilogue, and idempotent chapter rewards', () => {
  assert.equal(STORY_CHAPTERS.length, 10);
  assert.equal(STORY_SCENE_ORDER.length, 15);

  // Class-specific weapon & lore interpolation (Gunner vs Mage)
  const gunnerCh1 = getChapterMeta(1, 'gunner');
  assert.ok(gunnerCh1.objective.includes('银翼双左轮'), 'Gunner Act I objective must mention revolvers, not sword');
  const mageCh1 = getChapterMeta(1, 'mage');
  assert.ok(mageCh1.objective.includes('星穹法杖'), 'Mage Act I objective must mention staff');

  const gunnerIntro = resolveStoryScene('ch0_intro', 'gunner', '银翼特工', {});
  assert.ok(gunnerIntro.lines.some((l) => l.text.includes('战术目镜') && l.leftPortrait?.includes('gunner_portrait')));

  // Branching choices tailor Epilogue dialogue cleanly
  const epTrust = resolveStoryScene('ch6_raid_clear', 'gunner', '银翼特工', {
    crypt_verdict: 'absolve',
    moon_trust: 'trust',
  });
  const epQuestion = resolveStoryScene('ch6_raid_clear', 'gunner', '银翼特工', {
    crypt_verdict: 'execute',
    moon_trust: 'question',
  });
  const alchTrust = epTrust.lines.find((l) => l.speakerId === 'alchemist')!.text;
  const alchQuestion = epQuestion.lines.find((l) => l.speakerId === 'alchemist')!.text;
  assert.notEqual(alchTrust, alchQuestion, 'Branch choices must visibly alter Epilogue dialogue');
  assert.ok(alchTrust.includes('星光安魂礼'));
  assert.ok(alchQuestion.includes('彻底清算'));

  // Idempotent chapter rewards (grants mythic gear + apostle marks once, no duplicate on replay)
  const seen: string[] = [];
  const inv = createStarterInventory('gunner');
  const r1 = grantStorySceneReward('ch6_raid_clear', seen, inv, 'gunner', () => 0.2);
  assert.equal(r1.granted, true);
  assert.equal(r1.gold, 2200);
  assert.equal(r1.apostleMarks, 5);
  assert.equal(r1.equip?.rarity, 'mythic');
  assert.equal(r1.equip?.heroClass, 'gunner');
  const r2 = grantStorySceneReward('ch6_raid_clear', seen, inv, 'gunner', () => 0.2);
  assert.equal(r2.granted, false, 'Replaying a seen story scene must not grant duplicate rewards');
});

test('Map Expansion: Frostmoon Glacier & Celestial Sky City 3x3 grids, per-room special backgrounds, and 5-stage Rift backdrop diversity', () => {
  // Frostmoon Glacier 3x3 grid
  const frostGrid = generateDungeonGrid(() => 0.35, 'frost');
  assert.equal(frostGrid.theme, 'frost');
  assert.equal(isBossReachable(frostGrid), true, 'Frostmoon Glacier boss must be reachable via BFS');
  const frostBossCell = frostGrid.cells[frostGrid.bossRow][frostGrid.bossCol]!;
  const frostBossRoom = buildGridRoomDef(frostBossCell, 'frost');
  assert.equal(frostBossRoom.theme, 'frost');
  assert.ok(frostBossRoom.waves[0].some((w) => w.type === 'boss_frost_queen'));

  // Celestial Sky City 3x3 grid
  const skyGrid = generateDungeonGrid(() => 0.65, 'skycity');
  assert.equal(skyGrid.theme, 'skycity');
  assert.equal(isBossReachable(skyGrid), true, 'Celestial Sky City boss must be reachable via BFS');
  const skyBossCell = skyGrid.cells[skyGrid.bossRow][skyGrid.bossCol]!;
  const skyBossRoom = buildGridRoomDef(skyBossCell, 'skycity');
  assert.equal(skyBossRoom.theme, 'skycity');
  assert.ok(skyBossRoom.waves[0].some((w) => w.type === 'boss_seraphim'));

  // Per-room special background switching across all 6 grid themes
  assert.equal(getGridThemeBgKey('frost', 'start'), 'bg_frost');
  assert.equal(getGridThemeBgKey('frost', 'boss'), 'bg_frost');
  assert.equal(getGridThemeBgKey('skycity', 'start'), 'bg_skycity');
  assert.equal(getGridThemeBgKey('skycity', 'combat'), 'bg_skycity');
  assert.equal(getGridThemeBgKey('wilds', 'treasure'), 'bg_treasury');
  assert.equal(getGridThemeBgKey('frost', 'fountain'), 'bg_treasury');
  assert.equal(getGridThemeBgKey('skycity', 'abyss'), 'bg_abyss_cathedral');
  assert.equal(getGridThemeBgKey('crypt', 'abyss'), 'bg_abyss_cathedral');

  // Roguelike Rift rotates 5 unique backgrounds across its 5 stages
  const riftBgSet = new Set(RIFT_STAGES.map((s) => s.bgKey));
  assert.equal(riftBgSet.size, 5, 'All 5 Roguelike Rift stages must have distinct backgrounds');
  assert.ok(riftBgSet.has('bg_frost'));
  assert.ok(riftBgSet.has('bg_skycity'));
  assert.ok(riftBgSet.has('bg_abyss_cathedral'));
});

test('Frostmoon Queen & Fallen Seraphim Boss AI, Ch9-10 True Ending, New Bounties, Themed Mythic Sets & Sky Sovereign Title', () => {
  // 1. Frostmoon Queen AI: boss_nova shoots 3 piercing frost_lance projectiles & triggers Safe Zone below 48% HP
  const runFrost = createRunState(true);
  const frostGrid = generateDungeonGrid(() => 0.3, 'frost');
  enterCustomRoom(runFrost, buildGridRoomDef(frostGrid.cells[1][2]!, 'frost'), { x: 180, y: 266, facing: 1 }, false);
  const queen = runFrost.enemies.find((e) => e.type === 'boss_frost_queen')!;
  assert.ok(queen, 'Frost boss room must spawn boss_frost_queen');
  queen.state = 'attack';
  queen.attackPattern = 'boss_nova';
  queen.windupDuration = 0.2;
  queen.windupTimer = 0.19;
  queen.hasHitCurrentSwing = false;
  stepSimulation(runFrost, idleInput(), 0.05);
  assert.equal(
    runFrost.projectiles.filter((pr) => pr.style === 'frost_lance').length,
    3,
    'Frostmoon Queen nova must unleash 3 frost_lance projectiles',
  );
  queen.hp = Math.round(queen.maxHp * 0.4);
  stepSimulation(runFrost, idleInput(), 0.05);
  assert.equal(runFrost.safeZones.length, 1, 'Frostmoon Queen below 48% HP must trigger frost safe-zone mechanic');

  // 2. Fallen Seraphim AI: boss_nova shoots 5 seraph_feather projectiles & triggers Safe Zone below 62% HP
  const runSky = createRunState(true);
  const skyGrid = generateDungeonGrid(() => 0.5, 'skycity');
  enterCustomRoom(runSky, buildGridRoomDef(skyGrid.cells[1][2]!, 'skycity'), { x: 180, y: 266, facing: 1 }, false);
  const seraph = runSky.enemies.find((e) => e.type === 'boss_seraphim')!;
  assert.ok(seraph, 'Sky City boss room must spawn boss_seraphim');
  seraph.state = 'attack';
  seraph.attackPattern = 'boss_nova';
  seraph.windupDuration = 0.2;
  seraph.windupTimer = 0.19;
  seraph.hasHitCurrentSwing = false;
  stepSimulation(runSky, idleInput(), 0.05);
  assert.equal(
    runSky.projectiles.filter((pr) => pr.style === 'seraph_feather').length,
    5,
    'Fallen Seraphim nova must unleash 5 seraph_feather projectiles',
  );
  seraph.hp = Math.round(seraph.maxHp * 0.55);
  stepSimulation(runSky, idleInput(), 0.05);
  assert.equal(runSky.safeZones.length, 1, 'Fallen Seraphim below 62% HP must trigger celestial safe-zone mechanic');

  // 3. Ch9 & Ch10 True Ending branching choices & themed Mythic rewards
  const trueAwaken = resolveStoryScene('ch10_skycity_clear', 'gunner', '银翼枪神', {
    crypt_verdict: 'absolve',
    moon_trust: 'trust',
    frost_oath: 'awaken',
  });
  const trueSeize = resolveStoryScene('ch10_skycity_clear', 'gunner', '银翼枪神', {
    crypt_verdict: 'execute',
    moon_trust: 'question',
    frost_oath: 'seize',
  });
  const t1 = trueAwaken.lines.find((l) => l.speakerId === 'alchemist')!.text;
  const t2 = trueSeize.lines.find((l) => l.speakerId === 'alchemist')!.text;
  assert.notEqual(t1, t2);
  assert.ok(t1.includes('弗蕾雅大魔导正用极光修复边境天幕'));
  assert.ok(t2.includes('绝对零度神核'));

  const seen: string[] = [];
  const inv = createStarterInventory('gunner');
  const ch9Rew = grantStorySceneReward('ch9_frost_clear', seen, inv, 'gunner', () => 0.1);
  assert.equal(ch9Rew.granted, true);
  assert.ok(ch9Rew.equip?.name.includes('霜月极光'));
  const ch10Rew = grantStorySceneReward('ch10_skycity_clear', seen, inv, 'gunner', () => 0.1);
  assert.equal(ch10Rew.granted, true);
  assert.equal(ch10Rew.apostleMarks, 6);
  assert.ok(ch10Rew.equip?.name.includes('天界圣裁'));

  // 4. New Bounties & Sky Sovereign Title
  const bState = createInitialBountyState();
  recordBountyKill(bState, 'boss_frost_queen', true, 'inferno');
  recordBountyKill(bState, 'boss_seraphim', true, 'inferno');
  const bf = claimBountyReward(bState, 'bounty_frost_queen', () => 0.05, 'gunner');
  const bs = claimBountyReward(bState, 'bounty_sky_seraphim', () => 0.05, 'gunner');
  assert.equal(bf.ok, true);
  assert.equal(bf.apostleMarks, 2);
  assert.ok(bf.equip?.name.includes('霜月极光'));
  assert.equal(bs.ok, true);
  assert.equal(bs.apostleMarks, 4);
  assert.ok(bs.equip?.name.includes('天界圣裁'));

  const baseStats = computeHeroStats(inv, 0, { str: 0, vit: 0, agi: 0 }, 'gunner', 'guardian');
  const skyStats = computeHeroStats(inv, 0, { str: 0, vit: 0, agi: 0 }, 'gunner', 'sky_sovereign');
  assert.ok(skyStats.maxHp >= baseStats.maxHp + 480);
  assert.ok(skyStats.combatPower > baseStats.combatPower);
});

test('Story-gated dungeon visibility hides unreached dungeons and respects Settings unlockAll test toggle', () => {
  // Fresh Ch.0 hero: no dungeons unlocked yet
  const u0 = getDungeonUnlocks({ chapter: 0, wildsCleared: false, bossCleared: false, apostleCleared: false });
  assert.equal(u0.wilds, false);
  assert.equal(u0.crypt, false);
  assert.equal(u0.frost, false);
  assert.equal(u0.skycity, false);

  // Ch.2 (after Blacksmith intro): only Wilds & Arena unlocked
  const u2 = getDungeonUnlocks({ chapter: 2, wildsCleared: false, bossCleared: false, apostleCleared: false });
  assert.equal(u2.wilds, true);
  assert.equal(u2.crypt, false);
  assert.equal(u2.volcano, false);
  assert.equal(u2.raid, false);

  // Ch.3 (after Wilds clear): Crypt unlocked, Volcano still hidden
  const u3 = getDungeonUnlocks({ chapter: 3, wildsCleared: true, bossCleared: false, apostleCleared: false });
  assert.equal(u3.crypt, true);
  assert.equal(u3.volcano, false);

  // Ch.6 (after Trials clear): Raid / Tower / Rift unlocked, Frost still hidden until Raid clear
  const u6 = getDungeonUnlocks({ chapter: 6, wildsCleared: true, bossCleared: true, apostleCleared: false });
  assert.equal(u6.trials, true);
  assert.equal(u6.raid, true);
  assert.equal(u6.tower, true);
  assert.equal(u6.rift, true);
  assert.equal(u6.frost, false);
  assert.equal(u6.skycity, false);

  // Ch.8 (after Raid clear): Frost unlocked, Sky City still hidden until Frost clear
  const u8 = getDungeonUnlocks({ chapter: 8, wildsCleared: true, bossCleared: true, apostleCleared: true });
  assert.equal(u8.frost, true);
  assert.equal(u8.skycity, false);

  // Ch.9 (after Frost clear): Sky City unlocked!
  const u9 = getDungeonUnlocks({ chapter: 9, wildsCleared: true, bossCleared: true, apostleCleared: true });
  assert.equal(u9.skycity, true);

  // Settings test toggle unlocks everything immediately even at Ch.0
  const uTest = getDungeonUnlocks({
    chapter: 0,
    wildsCleared: false,
    bossCleared: false,
    apostleCleared: false,
    unlockAll: true,
  });
  assert.equal(uTest.wilds, true);
  assert.equal(uTest.frost, true);
  assert.equal(uTest.skycity, true);
  assert.equal(uTest.raid, true);
});
