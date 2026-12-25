import Phaser from 'phaser';
import { recordBountyKill, type BountyProgressState } from '../../core/bounty';
import type { GameFeelController } from '../../core/feel';
import {
  collectCodexFromItems,
  grantExperience,
  NEO_AWAKENING_META,
  PET_META,
  rollMonsterLootDrop,
  type DungeonDifficulty,
  type EquipItem,
  type MaterialKey,
  type TitleId,
} from '../../core/rpg';

const WORLD_W = 1920;
import type { WorldRunState } from '../../core/simulation';
import type { HeroClassId, SimEvent } from '../../core/types';
import { arcadeSound } from '../audio';
import { hudOverlay } from '../hudOverlay';
import type { DnfVfxEngine } from '../vfxEngine';
import type { DpsTracker } from './DpsTracker';
import type { HitFlare, SlashEffect } from './DungeonVfxRenderer';

export interface DungeonEventHost {
  time: Phaser.Time.Clock;
  mode: 'title' | 'town' | 'dungeon' | 'victory' | 'defeat';
  heroClass: HeroClassId;
  difficulty: DungeonDifficulty;
  activeTowerFloor: number;
  townGold: number;
  heroExp: number;
  heroLevel: number;
  statPoints: number;
  abyssPillarsBroken: number;
  bounties: BountyProgressState;
  run: WorldRunState;
  feel: GameFeelController;
  vfxEngine: DnfVfxEngine;
  dpsTracker: DpsTracker;
  slashes: SlashEffect[];
  hitFlares: HitFlare[];
  getEpicCodex: () => string[];
  unlockTitle: (tid: TitleId) => void;
  syncPlayerStatsToRun: (fullRestore?: boolean) => void;
  persistProgress: () => void;
  spawnFloatText: (x: number, y: number, text: string, color: string, large: boolean) => void;
  spawnSparks: (x: number, y: number, color: number, count: number) => void;
  spawnFootstepDust: (x: number, y: number, facing: 1 | -1, stone: boolean) => void;
  spawnFloorEquipLoot: (x: number, y: number, item: EquipItem) => void;
  spawnFloorMaterialLoot: (x: number, y: number, key: MaterialKey, count: number) => void;
  simXToScreen: (sx: number) => number;
  simYToScreen: (sy: number) => number;
  simZToScreen: (sz: number) => number;
}

/**
 * Handles all combat simulation events (hits, crits, counters, muscle shift,
 * awakening cut-ins, ailments, boss phases, loot beams, level-ups).
 * Extracted from PlayScene to keep the main scene lean and modular.
 */
export function processDungeonEvents(host: DungeonEventHost, events: SimEvent[]): void {
  const { simXToScreen, simYToScreen, simZToScreen } = host;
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
        host.vfxEngine.spawnImpactBurst(dx, dy - 34, dCol, 0.85, 0.24);
        host.vfxEngine.emitParticles({ x: dx, y: dy - 34, count: 14, colors: [dCol, 0xffffff], speedMax: 220 });
        host.slashes.push({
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
        host.feel.triggerPerfectDodge();
        host.vfxEngine.spawnGroundMagicCircle({ x: dx, y: dy, color: 0xfde047, scale: 1.5, maxLife: 0.65 });
        host.vfxEngine.spawnImpactBurst(dx, dy - 46, 0xe879f9, 1.9, 0.42);
        host.vfxEngine.emitParticles({
          x: dx,
          y: dy - 46,
          count: 34,
          colors: [0xfef08a, 0xe879f9, 0x38bdf8, 0xffffff],
          speedMax: 340,
          texture: 'vfx_star_burst',
        });
        host.spawnFloatText(dx, dy - 102, '✦ 完美闪避!! 必爆反击 +25MP', '#fde047', true);
        host.slashes.push({
          x: dx,
          y: dy - 46,
          facing: host.run.player.facing,
          vfx: 'perfect_dodge_ring',
          life: 0,
          maxLife: 0.48,
        });
      } else if (ev.type === 'hazard_detonate') {
        const hx = simXToScreen(ev.x);
        const hy = simYToScreen(ev.y);
        host.feel.addTrauma(0.32);
        host.feel.triggerFlash(0.18);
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
        host.vfxEngine.spawnGroundCrack(hx, hy, spColor, 1.25, 1.8);
        host.vfxEngine.spawnAdditiveBeam({ x: hx, y: hy, angleDeg: -90, length: 460, thickness: 96, color: spColor, maxLife: 0.48 });
        host.vfxEngine.spawnImpactBurst(hx, hy - 22, spColor, 1.65, 0.36);
        if (ev.kind === 'frost_pillar') {
          host.vfxEngine.emitArcaneCrystals({ x: hx, y: hy - 28, count: 16, colors: [0x38bdf8, 0xbae6fd, 0xffffff] });
        } else if (ev.kind === 'seraph_spear') {
          host.vfxEngine.emitRavenFeathers({ x: hx, y: hy - 34, count: 14, colors: [0xfde047, 0xc084fc, 0xffffff] });
        } else {
          host.vfxEngine.emitParticles({ x: hx, y: hy - 24, count: 24, colors: [spColor, 0xfef08a, 0xffffff], biasVy: -180, speedMax: 320 });
        }
        host.slashes.push({
          x: hx,
          y: hy - 36,
          facing: 1,
          vfx: `hazard_${ev.kind}`,
          life: 0,
          maxLife: 0.56,
        });
      } else if (ev.type === 'skill_cast') {
        const isMage = host.heroClass === 'mage';
        const isAssassin = host.heroClass === 'assassin';
        const isBlade = host.heroClass === 'blade';
        const isGunner = host.heroClass === 'gunner';
        const px = simXToScreen(host.run.player.x);
        const py = simYToScreen(host.run.player.y);
        const facing = host.run.player.facing;
        const heavy =
          ev.skillId === 'atk3' ||
          ev.skillId === 'draw_sword' ||
          ev.skillId === 'dark_tempest' ||
          ev.skillId === 'neo_awakening';
        const runes = host.run.player.runes;
        if (ev.muscleShift) {
          host.vfxEngine.spawnImpactBurst(px, py - 52, 0x38bdf8, 1.15, 0.24);
          host.spawnFloatText(px, py - 118, '✦ 柔化连携 +12%!', '#67e8f9', true);
        }

        if (ev.skillId === 'neo_awakening') {
          // Lv.20 SECOND AWAKENING (二觉终焉真觉醒)
          arcadeSound.playEpicShine();
          arcadeSound.playSkill(true);
          host.feel.triggerFlash(0.6);
          host.feel.addTrauma(0.95);
          host.feel.zoomBoost = Math.max(host.feel.zoomBoost, 0.11);
          const neoMeta = NEO_AWAKENING_META[host.heroClass];
          hudOverlay.triggerAwakeningCutIn(host.heroClass, neoMeta.titleZh, neoMeta.subtitleZh, true);
          arcadeSound.speakAwakeningCallout(neoMeta.titleZh.replace(/^二觉\s*·\s*/, ''));
          const cx = px + facing * 130;
          if (isGunner) {
            // Center Seventh Flow right onto the enemy cluster in front of Gunner (true ranged lock-on!)
            const frontEnemies = host.run.enemies.filter((e) => e.state !== 'dead');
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
            host.vfxEngine.spawnRevolverCylinder(gcx, py - 58, 1.55, 0x38bdf8, 1.45);
            host.vfxEngine.spawnGroundMagicCircle({ x: gcx, y: py + 4, color: 0x38bdf8, scale: 3.3, maxLife: 1.85, rotSpeed: 105 });
            host.vfxEngine.emitRavenFeathers({ x: gcx, y: py - 68, count: 32, colors: [0x22d3ee, 0xe0f2fe, 0xf43f5e, 0xfde047], spreadX: 440, spreadY: 160 });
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
              host.time.delayedCall(65 + k * 105, () => {
                if (host.mode !== 'dungeon') return;
                const tx = gcx + ox;
                const ty = py + oy;
                const col = isFinal ? 0xfde047 : k % 2 === 0 ? 0x22d3ee : 0xf43f5e;
                host.feel.addTrauma(isFinal ? 0.42 : 0.2);
                host.vfxEngine.spawnAdditiveBeam({
                  x: tx,
                  y: ty,
                  angleDeg: ang,
                  length: isFinal ? 1050 : 780,
                  thickness: isFinal ? 76 : 36,
                  color: col,
                  maxLife: isFinal ? 0.52 : 0.3,
                  originX: 0.5,
                });
                host.vfxEngine.spawnHeadshotReticle(tx, ty, isFinal ? 1.15 : 0.62, isFinal ? 0xfde047 : 0xf43f5e, isFinal ? 0.58 : 0.38);
                host.vfxEngine.spawnMuzzleFlash({ x: tx - 28, y: ty, facing: k % 2 === 0 ? 1 : -1, scale: isFinal ? 1.25 : 0.72, angleDeg: ang * 0.2, color: col });
                host.vfxEngine.spawnExitBlast(tx, ty, k % 2 === 0 ? 1 : -1, isFinal ? 1.35 : 0.85, isFinal ? 0xfde047 : 0xf43f5e);
                host.vfxEngine.emitRavenFeathers({ x: tx, y: ty, count: isFinal ? 22 : 9, colors: [0x22d3ee, 0xf43f5e, 0xfde047, 0xffffff], spreadX: 140, spreadY: 80 });
                host.vfxEngine.spawnShellCasings(px, py - 62, py + 6, facing, isFinal ? 8 : 3);
                if (isFinal) {
                  host.feel.triggerFlash(0.42);
                  host.vfxEngine.spawnImpactBurst(gcx, py - 58, 0xfde047, 2.8, 0.5);
                  host.vfxEngine.spawnGroundCrack(gcx, py + 6, 0x38bdf8, 2.3, 2.4);
                }
              });
            }
            host.slashes.push({ x: gcx, y: py - 58, facing, vfx: 'gunner_seventh_flow', life: 0, maxLife: 1.55 });
          } else if (isBlade) {
            // Sword Empress 2nd Awakening — 帝国誓约·千樱极光斩 (Enemy-centered imperial greatsword rain + 64 sakura petals + colossal aurora X-slash!)
            const living = host.run.enemies.filter((e) => e.state !== 'dead');
            const bcx =
              living.length > 0
                ? Phaser.Math.Clamp(
                    living.reduce((acc, e) => acc + simXToScreen(e.x), 0) / living.length,
                    px - 360,
                    px + 360,
                  )
                : cx;
            host.vfxEngine.spawnGroundMagicCircle({ x: bcx, y: py + 4, color: 0xf472b6, scale: 3.4, maxLife: 2.0, rotSpeed: 76 });
            host.vfxEngine.spawnGroundMagicCircle({ x: bcx, y: py + 4, color: 0xe2e8f0, scale: 2.45, maxLife: 1.85, rotSpeed: -98 });
            host.vfxEngine.emitSakuraPetals({ x: bcx, y: py - 88, count: 44, spreadX: 460, spreadY: 180 });
            for (let k = 0; k < 8; k++) {
              const sx2 = bcx + (k - 3.5) * 68;
              const sy2 = py + (k % 2 === 0 ? -18 : 16);
              host.time.delayedCall(60 + k * 95, () => {
                if (host.mode !== 'dungeon') return;
                host.feel.addTrauma(0.24);
                host.vfxEngine.spawnImperialSwordDrop(sx2, sy2, k % 2 === 0 ? 0xf472b6 : 0xf43f5e, 0.92 + (k % 3) * 0.14, 0.85);
                host.vfxEngine.spawnSlashCrescent({
                  x: sx2,
                  y: sy2 - 64,
                  facing: (k % 2 === 0 ? facing : -facing) as 1 | -1,
                  color: k % 2 === 0 ? 0xf472b6 : 0xe2e8f0,
                  scale: 1.65,
                  angleDeg: k % 2 === 0 ? -34 : 34,
                  maxLife: 0.34,
                });
                host.vfxEngine.emitSakuraPetals({ x: sx2, y: sy2 - 58, count: 10, spreadX: 110, spreadY: 70 });
              });
            }
            // Final Colossal Aurora X-Cross Screen Cleave!
            host.time.delayedCall(860, () => {
              if (host.mode !== 'dungeon') return;
              host.feel.triggerFlash(0.45);
              host.feel.addTrauma(0.48);
              host.vfxEngine.spawnAdditiveBeam({ x: bcx, y: py - 68, angleDeg: -26, length: 1080, thickness: 86, color: 0xf472b6, maxLife: 0.56, originX: 0.5 });
              host.vfxEngine.spawnAdditiveBeam({ x: bcx, y: py - 68, angleDeg: 26, length: 1080, thickness: 86, color: 0xe2e8f0, maxLife: 0.56, originX: 0.5 });
              host.vfxEngine.spawnImpactBurst(bcx, py - 68, 0xfbcfe8, 3.0, 0.54);
              host.vfxEngine.spawnGroundCrack(bcx, py + 6, 0xf43f5e, 2.4, 2.4);
              host.vfxEngine.emitSakuraPetals({ x: bcx, y: py - 72, count: 36, spreadX: 420, spreadY: 160 });
            });
            host.slashes.push({ x: bcx, y: py - 62, facing, vfx: 'blade_neo_sakura', life: 0, maxLife: 1.6 });
          } else if (isMage) {
            // Astral Mage 2nd Awakening — 元素圣灵·终焉星河 (Cosmic black-hole singularity + 4-element nested rune circles + 9 meteor beams + supernova detonation!)
            const living = host.run.enemies.filter((e) => e.state !== 'dead');
            const mcx =
              living.length > 0
                ? Phaser.Math.Clamp(
                    living.reduce((acc, e) => acc + simXToScreen(e.x), 0) / living.length,
                    px - 420,
                    px + 420,
                  )
                : px + facing * 220;
            host.vfxEngine.spawnArcaneSingularity(mcx, py - 110, 1.75, 0xc084fc, 1.55);
            host.vfxEngine.spawnGroundMagicCircle({ x: mcx, y: py + 4, color: 0x38bdf8, scale: 3.55, maxLife: 2.05, rotSpeed: 52 });
            host.vfxEngine.spawnGroundMagicCircle({ x: mcx, y: py + 4, color: 0xf97316, scale: 2.75, maxLife: 1.95, rotSpeed: -74 });
            host.vfxEngine.spawnGroundMagicCircle({ x: mcx, y: py + 4, color: 0xc084fc, scale: 2.0, maxLife: 1.85, rotSpeed: 98 });
            host.vfxEngine.spawnGroundMagicCircle({ x: mcx, y: py + 4, color: 0xfde047, scale: 1.35, maxLife: 1.75, rotSpeed: -120 });
            host.vfxEngine.emitArcaneCrystals({ x: mcx, y: py - 95, count: 32, spreadX: 400, spreadY: 150 });
            const elemColors = [0x38bdf8, 0xf97316, 0xc084fc, 0xfde047];
            for (let m = 0; m < 9; m++) {
              const mx = mcx + (m - 4) * 72;
              const my = py + (m % 2 === 0 ? -24 : 24);
              const col = elemColors[m % elemColors.length];
              host.time.delayedCall(70 + m * 88, () => {
                if (host.mode !== 'dungeon') return;
                host.feel.addTrauma(0.24);
                host.vfxEngine.spawnAdditiveBeam({ x: mx, y: my, angleDeg: -90, length: 640, thickness: 82, color: col, maxLife: 0.48 });
                host.vfxEngine.spawnGroundCrack(mx, my + 4, col, 1.35, 1.9);
                host.vfxEngine.spawnImpactBurst(mx, my - 22, col, 1.85, 0.36);
                host.vfxEngine.emitArcaneCrystals({ x: mx, y: my - 24, count: 9, colors: [col, 0xffffff], spreadX: 90, spreadY: 60 });
              });
            }
            // Cosmic Supernova Detonation!
            host.time.delayedCall(920, () => {
              if (host.mode !== 'dungeon') return;
              host.feel.triggerFlash(0.48);
              host.feel.addTrauma(0.5);
              host.vfxEngine.spawnImpactBurst(mcx, py - 92, 0xfef08a, 3.4, 0.56);
              host.vfxEngine.spawnAdditiveBeam({ x: mcx, y: py - 92, angleDeg: 0, length: 1120, thickness: 92, color: 0xc084fc, maxLife: 0.48, originX: 0.5 });
              host.vfxEngine.emitArcaneCrystals({ x: mcx, y: py - 92, count: 40, spreadX: 420, spreadY: 180 });
            });
            host.slashes.push({ x: mcx, y: py - 68, facing, vfx: 'mage_neo_galaxy', life: 0, maxLife: 1.65 });
          } else if (isAssassin) {
            // Shadow Assassin 2nd Awakening — 暗月瞬狱·影杀终焉 (Crimson bloodmoon + death-mark seals on every enemy + 12 crisscrossing shadow-clone execution threads + eclipse shatter!)
            const living = host.run.enemies.filter((e) => e.state !== 'dead');
            const acx =
              living.length > 0
                ? Phaser.Math.Clamp(
                    living.reduce((acc, e) => acc + simXToScreen(e.x), 0) / living.length,
                    px - 380,
                    px + 380,
                  )
                : cx;
            host.vfxEngine.spawnGroundMagicCircle({ x: acx, y: py + 4, color: 0xf43f5e, scale: 3.35, maxLife: 1.9, rotSpeed: 105 });
            host.vfxEngine.spawnGroundMagicCircle({ x: acx, y: py + 4, color: 0x4ade80, scale: 2.35, maxLife: 1.8, rotSpeed: -130 });
            // Snap crimson-emerald death-mark seals onto every living enemy!
            for (const en of living) {
              host.vfxEngine.spawnShadowDeathMark(simXToScreen(en.x), simYToScreen(en.y) - 56, 0.85, 0xf43f5e, 1.05);
            }
            if (living.length === 0) {
              host.vfxEngine.spawnShadowDeathMark(acx, py - 58, 1.05, 0xf43f5e, 1.05);
            }
            for (let k = 0; k < 12; k++) {
              host.time.delayedCall(55 + k * 68, () => {
                if (host.mode !== 'dungeon') return;
                const tx = acx + (Math.random() - 0.5) * 380;
                const ty = py - 58 + (Math.random() - 0.5) * 130;
                const ang = -62 + ((k * 31) % 124);
                const col = k % 3 === 0 ? 0x4ade80 : 0xf43f5e;
                host.feel.addTrauma(0.2);
                host.vfxEngine.spawnAdditiveBeam({ x: tx, y: ty, angleDeg: ang, length: 820, thickness: 40, color: col, maxLife: 0.3, originX: 0.5 });
                host.vfxEngine.spawnImpactBurst(tx, ty, col, 1.5, 0.28);
                if (k % 3 === 0) {
                  host.vfxEngine.spawnShadowDeathMark(tx, ty, 0.68, col, 0.44);
                }
                host.vfxEngine.emitParticles({ x: tx, y: ty, count: 12, colors: [0xf43f5e, 0x4ade80, 0xffffff], speedMax: 340, texture: 'vfx_star_burst' });
              });
            }
            // Final Bloodmoon Eclipse Shatter!
            host.time.delayedCall(910, () => {
              if (host.mode !== 'dungeon') return;
              host.feel.triggerFlash(0.45);
              host.feel.addTrauma(0.48);
              host.vfxEngine.spawnShadowDeathMark(acx, py - 62, 1.65, 0xf43f5e, 0.65);
              host.vfxEngine.spawnImpactBurst(acx, py - 62, 0xf43f5e, 3.1, 0.5);
              host.vfxEngine.spawnGroundCrack(acx, py + 6, 0xf43f5e, 2.35, 2.4);
            });
            host.slashes.push({ x: acx, y: py - 60, facing, vfx: 'assassin_neo_eclipse', life: 0, maxLife: 1.6 });
          } else {
            // Silver Paladin (Knight) 2nd Awakening — 神罚天锤·圣裁降临 (Radiant 6-wing seraph aura + colossal descending golden judgement hammer + 3 shockwave rings + 8 heaven pillars!)
            const living = host.run.enemies.filter((e) => e.state !== 'dead');
            const kcx =
              living.length > 0
                ? Phaser.Math.Clamp(
                    living.reduce((acc, e) => acc + simXToScreen(e.x), 0) / living.length,
                    px - 340,
                    px + 340,
                  )
                : cx;
            host.vfxEngine.spawnHolyWings(px, py - 88, 1.55, 0xfde047, 1.65);
            host.vfxEngine.spawnGroundMagicCircle({ x: kcx, y: py + 4, color: 0xfde047, scale: 3.5, maxLife: 2.05, rotSpeed: 58 });
            host.vfxEngine.spawnGroundMagicCircle({ x: kcx, y: py + 4, color: 0x38bdf8, scale: 2.45, maxLife: 1.9, rotSpeed: -82 });
            // Drop the colossal golden Judgement Hammer right onto the enemy zone!
            host.vfxEngine.spawnJudgementHammer(kcx, py + 4, 1.45, 0xfbbf24);
            host.time.delayedCall(270, () => {
              if (host.mode !== 'dungeon') return;
              host.feel.triggerFlash(0.46);
              host.feel.addTrauma(0.55);
              host.vfxEngine.emitParticles({ x: kcx, y: py - 24, count: 44, spreadX: 280, colors: [0xfde047, 0xfbbf24, 0x38bdf8, 0xffffff], biasVy: -240, speedMax: 390, texture: 'vfx_star_burst' });
            });
            for (let k = 0; k < 8; k++) {
              const ang = (Math.PI * 2 * k) / 8;
              const bx = kcx + Math.cos(ang) * 210;
              const by = py + Math.sin(ang) * 62;
              host.time.delayedCall(320 + k * 75, () => {
                if (host.mode !== 'dungeon') return;
                const col = k % 2 === 0 ? 0xfde047 : 0x38bdf8;
                host.feel.addTrauma(0.22);
                host.vfxEngine.spawnAdditiveBeam({ x: bx, y: by, angleDeg: -90, length: 640, thickness: 86, color: col, maxLife: 0.48 });
                host.vfxEngine.spawnGroundCrack(bx, by + 4, col, 1.15, 1.6);
                host.vfxEngine.spawnImpactBurst(bx, by - 22, 0xfef08a, 1.85, 0.36);
              });
            }
            host.slashes.push({ x: kcx, y: py - 62, facing, vfx: 'knight_neo_judgement', life: 0, maxLife: 1.65 });
          }
        } else if (ev.skillId === 'dark_tempest') {
          arcadeSound.playSkill(true);
          host.feel.triggerFlash(0.42);
          host.feel.addTrauma(0.76);
          host.feel.zoomBoost = Math.max(host.feel.zoomBoost, 0.085);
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
          hudOverlay.triggerAwakeningCutIn(host.heroClass, cutInTitle, cutInSub);
          arcadeSound.speakAwakeningCallout(cutInTitle.replace(/^觉醒\s*·\s*/, ''));

          const cx = px + facing * 120;
          if (isGunner) {
            // Center Scud Genocide bullet rain directly over the enemy zone in front of Gunner!
            const frontEnemies = host.run.enemies.filter((e) => e.state !== 'dead');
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
            host.vfxEngine.spawnRevolverCylinder(gcx, py - 148, 1.45, 0xfbbf24, 1.45);
            host.vfxEngine.spawnGroundMagicCircle({ x: gcx, y: py + 4, color: 0xf97316, scale: 2.95, maxLife: 1.55, rotSpeed: 90 });
            host.vfxEngine.spawnGroundCrack(gcx, py + 6, 0xf97316, 1.95, 2.2);
            // Snap sniper reticles onto living enemies!
            for (const en of host.run.enemies) {
              if (en.state === 'dead') continue;
              host.vfxEngine.spawnHeadshotReticle(simXToScreen(en.x), simYToScreen(en.y) - 56, 0.72, 0xf43f5e, 0.75);
            }
            for (let k = 0; k < 18; k++) {
              host.time.delayedCall(45 + k * 56, () => {
                if (host.mode !== 'dungeon') return;
                const tx = gcx + (Math.random() - 0.5) * 420;
                const ty = py + (Math.random() - 0.5) * 70;
                const skyX = tx - facing * (120 + Math.random() * 90);
                const skyY = ty - 340;
                const ang = (Math.atan2(ty - skyY, tx - skyX) * 180) / Math.PI;
                const col = k % 3 === 0 ? 0x38bdf8 : k % 2 === 0 ? 0xf97316 : 0xfde047;
                host.feel.addTrauma(0.14);
                host.vfxEngine.spawnBulletStreak({ x: skyX, y: skyY, angleDeg: ang, speed: 1750, scaleX: 1.35, scaleY: 0.75, color: col, maxLife: 0.22 });
                host.vfxEngine.spawnMuzzleFlash({ x: skyX, y: skyY, facing, scale: 0.52, angleDeg: ang, color: col, maxLife: 0.12 });
                host.vfxEngine.spawnImpactBurst(tx, ty - 14, col, 1.35, 0.24);
                host.vfxEngine.spawnExitBlast(tx, ty - 18, facing, 0.78, 0xff6b35);
                if (k % 3 === 0) {
                  host.vfxEngine.spawnGroundCrack(tx, ty + 4, 0xf97316, 0.85, 1.4);
                  host.vfxEngine.spawnHeadshotReticle(tx, ty - 36, 0.54, 0xf43f5e, 0.36);
                }
                host.vfxEngine.spawnShellCasings(px, py - 68, py + 6, facing, 2);
                host.vfxEngine.emitParticles({ x: tx, y: ty - 12, count: 8, colors: [0xf97316, 0xfde047, 0x38bdf8, 0xffffff], biasVy: -180, speedMax: 300, texture: 'vfx_star_burst' });
              });
            }
            host.slashes.push({ x: gcx, y: py - 58, facing, vfx: 'gunner_scud_genocide', life: 0, maxLife: 1.35 });
          } else if (isMage) {
            host.vfxEngine.spawnGroundMagicCircle({ x: cx, y: py + 4, color: 0xe879f9, scale: 3.0, maxLife: 1.75, rotSpeed: 42 });
            host.vfxEngine.spawnGroundMagicCircle({ x: cx, y: py + 4, color: 0xfde047, scale: 2.2, maxLife: 1.65, rotSpeed: -65 });
            host.vfxEngine.emitArcaneCrystals({ x: cx, y: py - 64, count: 24, spreadX: 340, spreadY: 110 });
            for (let m = 0; m < 6; m++) {
              const mx = cx + (m - 2.5) * 98;
              const my = py + (m % 2 === 0 ? -24 : 26);
              host.time.delayedCall(120 + m * 135, () => {
                if (host.mode !== 'dungeon') return;
                host.feel.addTrauma(0.26);
                host.vfxEngine.spawnGroundCrack(mx, my, 0xf97316, 1.35, 2.0);
                host.vfxEngine.spawnAdditiveBeam({ x: mx, y: my, angleDeg: -90, length: 480, thickness: 98, color: m % 2 === 0 ? 0xf97316 : 0xe879f9, maxLife: 0.46 });
                host.vfxEngine.spawnImpactBurst(mx, my - 18, 0xfde047, 1.85, 0.36);
                host.vfxEngine.emitArcaneCrystals({ x: mx, y: my - 18, count: 7, colors: [0xf97316, 0xfde047, 0xe879f9] });
                host.vfxEngine.emitParticles({ x: mx, y: my - 12, count: 14, colors: [0xf97316, 0xfde047, 0xe879f9, 0xffffff], biasVy: -210, speedMax: 340 });
              });
            }
          } else if (isBlade) {
            // Sword Empress Awakening: Silver-Platinum & Sakura-Crimson Twin Floor Seals + 8 Choreographed Sakura Blade Strikes + Sakura Petal Storm!
            host.vfxEngine.spawnGroundMagicCircle({ x: cx, y: py + 4, color: 0xf472b6, scale: 3.0, maxLife: 1.55, rotSpeed: 62 });
            host.vfxEngine.spawnGroundMagicCircle({ x: cx, y: py + 4, color: 0xe2e8f0, scale: 2.15, maxLife: 1.45, rotSpeed: -84 });
            host.vfxEngine.spawnGroundCrack(cx, py + 6, 0xf43f5e, 1.85, 2.0);
            host.vfxEngine.emitSakuraPetals({ x: cx, y: py - 68, count: 32, spreadX: 380, spreadY: 130 });
            for (let k = 0; k < 8; k++) {
              host.time.delayedCall(65 + k * 90, () => {
                if (host.mode !== 'dungeon') return;
                const sx2 = cx + (k - 3.5) * 62;
                const sy2 = py - 50 + (k % 2 === 0 ? -24 : 22);
                const col = k % 2 === 0 ? 0xf472b6 : 0xe2e8f0;
                host.feel.addTrauma(0.21);
                host.vfxEngine.spawnSlashCrescent({
                  x: sx2,
                  y: sy2,
                  facing: (k % 2 === 0 ? facing : -facing) as 1 | -1,
                  color: col,
                  scale: 1.55,
                  angleDeg: k % 2 === 0 ? -28 : 28,
                  maxLife: 0.34,
                });
                host.vfxEngine.spawnAdditiveBeam({
                  x: sx2,
                  y: py + 4,
                  angleDeg: -90,
                  length: 450,
                  thickness: 54,
                  color: k % 2 === 0 ? 0xf43f5e : 0xfbcfe8,
                  maxLife: 0.36,
                });
                host.vfxEngine.spawnImpactBurst(sx2, sy2, col, 1.45, 0.28);
                host.vfxEngine.emitSakuraPetals({ x: sx2, y: sy2, count: 8, spreadX: 90, spreadY: 60 });
                host.vfxEngine.emitParticles({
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
            host.vfxEngine.spawnGroundMagicCircle({ x: cx, y: py + 4, color: 0xf43f5e, scale: 2.9, maxLife: 1.55, rotSpeed: 75 });
            host.vfxEngine.spawnGroundCrack(cx, py + 6, 0xf43f5e, 1.8, 2.0);
            for (const en of host.run.enemies) {
              if (en.state !== 'dead') {
                host.vfxEngine.spawnShadowDeathMark(simXToScreen(en.x), simYToScreen(en.y) - 54, 0.72, 0xf43f5e, 0.75);
              }
            }
            for (let k = 0; k < 10; k++) {
              host.time.delayedCall(60 + k * 78, () => {
                if (host.mode !== 'dungeon') return;
                const sx2 = cx + (Math.random() - 0.5) * 340;
                const sy2 = py - 56 + (Math.random() - 0.5) * 120;
                const ang = -55 + (k * 29) % 110;
                const col = k % 3 === 0 ? 0x4ade80 : 0xf43f5e;
                host.feel.addTrauma(0.18);
                host.vfxEngine.spawnAdditiveBeam({ x: sx2, y: sy2, angleDeg: ang, length: 520, thickness: 34, color: col, maxLife: 0.28, originX: 0.5 });
                host.vfxEngine.spawnImpactBurst(sx2, sy2, col, 1.35, 0.26);
                host.vfxEngine.emitParticles({ x: sx2, y: sy2, count: 10, colors: [0xf43f5e, 0x4ade80, 0xffffff], speedMax: 300, texture: 'vfx_star_burst' });
              });
            }
          } else {
            // Knight Awakening: Seraph Wings + Giant Holy-Dark Magic Circle + 6 Sky Sword Judgement Beams!
            host.vfxEngine.spawnHolyWings(px, py - 84, 1.15, 0xfde047, 1.15);
            host.vfxEngine.spawnGroundMagicCircle({ x: px, y: py + 4, color: 0xe879f9, scale: 2.8, maxLife: 1.35, rotSpeed: 55 });
            host.vfxEngine.spawnGroundMagicCircle({ x: px, y: py + 4, color: 0xfde047, scale: 2.0, maxLife: 1.25, rotSpeed: -75 });
            host.vfxEngine.spawnGroundCrack(px, py + 4, 0xfbbf24, 1.75, 2.0);
            for (let k = 0; k < 6; k++) {
              const ang = (Math.PI * 2 * k) / 6;
              const bx = px + Math.cos(ang) * 165;
              const by = py + Math.sin(ang) * 52;
              host.time.delayedCall(70 + k * 95, () => {
                if (host.mode !== 'dungeon') return;
                const col = k % 2 === 0 ? 0xfbbf24 : 0xe879f9;
                host.feel.addTrauma(0.22);
                host.vfxEngine.spawnAdditiveBeam({ x: bx, y: by, angleDeg: -90, length: 440, thickness: 72, color: col, maxLife: 0.42 });
                host.vfxEngine.spawnImpactBurst(bx, by - 16, col, 1.5, 0.3);
                host.vfxEngine.emitParticles({ x: bx, y: by - 16, count: 12, colors: [0xfde047, 0xe879f9, 0xffffff], biasVy: -180, speedMax: 290 });
              });
            }
          }

          if (!isGunner) {
            host.slashes.push({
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
          host.feel.addTrauma(0.45);
          host.feel.zoomBoost = Math.max(host.feel.zoomBoost, 0.055);
          host.feel.triggerFlash(0.24);
          if (isGunner) {
            // Authentic DNF WILD SHOT (乱射旋风 — modeled on Real DNF Wild Shot explosive white-gold-orange 360° gunfire storm!):
            host.vfxEngine.spawnRevolverCylinder(px, py - 56, 1.15, 0xfde047, 0.82);
            host.vfxEngine.spawnGroundMagicCircle({ x: px, y: py + 4, color: 0xf97316, scale: 2.25, maxLife: 0.85, rotSpeed: 160 });
            for (let b = 0; b < 16; b++) {
              host.time.delayedCall(b * 34, () => {
                if (host.mode !== 'dungeon') return;
                const side: 1 | -1 = b % 2 === 0 ? facing : (-facing as 1 | -1);
                const spread = ((b % 5) - 2) * 11;
                const ang = (side > 0 ? 0 : 180) + spread;
                const my = py - 56 + ((b % 3) - 1) * 16;
                const col = b % 3 === 0 ? 0x38bdf8 : b % 2 === 0 ? 0xfde047 : 0xff7a2f;
                host.vfxEngine.spawnMuzzleFlash({ x: px + side * 26, y: my, facing: side, scale: 0.72 + (b % 3) * 0.14, angleDeg: spread * 0.6, color: col, maxLife: 0.13 });
                host.vfxEngine.spawnBulletStreak({ x: px + side * 34, y: my, angleDeg: ang, speed: 1450, scaleX: 1.15, scaleY: 0.68, color: col, maxLife: 0.22 });
                host.vfxEngine.spawnImpactBurst(px + side * 38, my, 0xfef08a, 0.95, 0.16);
                host.vfxEngine.spawnShellCasings(px, py - 58, py + 6, side, 2);
              });
            }
            host.vfxEngine.emitParticles({ x: px, y: py - 54, count: 44, spreadX: 180, spreadY: 70, colors: [0xfde047, 0xff7a2f, 0x38bdf8, 0xffffff], speedMax: 360, texture: 'vfx_star_burst' });
            host.slashes.push({ x: px, y: py - 56, facing, vfx: 'gunner_wild_shot', life: 0, maxLife: 0.68 });
          } else if (isMage) {
            // Colossal Additive Solar Laser Beam(s) + Ground Scorch Cracks + 42 Blazing Embers!
            const beamOffsets = runes.s3 === 'B' ? [-44, 0, 44] : [0];
            for (const dy of beamOffsets) {
              host.vfxEngine.spawnAdditiveBeam({
                x: px + facing * 48,
                y: py - 56 + dy,
                angleDeg: facing > 0 ? 0 : 180,
                length: 920,
                thickness: runes.s3 === 'B' ? 74 : 118,
                color: 0xf97316,
                maxLife: 0.64,
              });
              host.vfxEngine.spawnAdditiveBeam({
                x: px + facing * 48,
                y: py - 56 + dy,
                angleDeg: facing > 0 ? 0 : 180,
                length: 900,
                thickness: runes.s3 === 'B' ? 44 : 68,
                color: 0xfde047,
                maxLife: 0.56,
              });
            }
            host.vfxEngine.spawnImpactBurst(px + facing * 52, py - 56, 0xfde047, 2.0, 0.42);
            host.vfxEngine.spawnGroundCrack(px + facing * 220, py + 4, 0xf97316, 1.3, 1.5);
            host.vfxEngine.spawnGroundCrack(px + facing * 460, py + 4, 0xf97316, 1.3, 1.5);
            host.vfxEngine.emitParticles({ x: px + facing * 240, y: py - 56, count: 44, spreadX: 380, spreadY: 56, colors: [0xf97316, 0xfde047, 0xe879f9, 0xffffff], speedMax: 290, texture: 'vfx_star_burst' });
          } else if (isBlade) {
            // Blade K 幻影十字闪: Giant Blazing Imperial Silver-Rose Cross Slash + Ground Fissure!
            const cx = px + facing * 150;
            host.vfxEngine.spawnAdditiveBeam({ x: px - facing * 15, y: py - 54, angleDeg: facing > 0 ? 0 : 180, length: 480, thickness: 72, color: 0xe2e8f0, maxLife: 0.36 });
            host.vfxEngine.spawnAdditiveBeam({ x: cx, y: py - 54, angleDeg: -90, length: 360, thickness: 68, color: 0xf43f5e, maxLife: 0.38, originX: 0.5 });
            host.vfxEngine.spawnSlashCrescent({ x: cx, y: py - 56, facing, color: 0xf472b6, scale: 1.9, angleDeg: -26, maxLife: 0.36 });
            host.vfxEngine.spawnSlashCrescent({ x: cx, y: py - 56, facing, color: 0xe2e8f0, scale: 1.75, angleDeg: 26, maxLife: 0.36 });
            host.vfxEngine.spawnImpactBurst(cx, py - 54, 0xfbcfe8, 2.0, 0.38);
            host.vfxEngine.spawnGroundCrack(cx, py + 4, 0xf43f5e, 1.55, 1.65);
            host.vfxEngine.emitParticles({ x: cx, y: py - 54, count: 32, spreadX: 240, colors: [0xf472b6, 0xf43f5e, 0xe2e8f0, 0xffffff], speedMax: 330, texture: 'vfx_star_burst' });
            host.vfxEngine.emitSakuraPetals({ x: cx, y: py - 54, count: 18, spreadX: 220, spreadY: 90 });
          } else if (isAssassin) {
            // 3 Staggered Shadow Clone Intersecting Additive Crescent Pairs + Death Marks + Blood Cracks!
            for (let c = 0; c < 3; c++) {
              const cx = px + facing * (85 + c * 82);
              const cy = py - 54 + (c === 1 ? -14 : 10);
              host.vfxEngine.spawnSlashCrescent({ x: cx, y: cy, facing, color: 0xf43f5e, scale: 1.15, angleDeg: -26, maxLife: 0.34 });
              host.vfxEngine.spawnSlashCrescent({ x: cx, y: cy, facing: (facing * -1) as 1 | -1, color: 0x4ade80, scale: 1.05, angleDeg: 26, maxLife: 0.34 });
              host.vfxEngine.spawnShadowDeathMark(cx, cy, 0.56, c === 1 ? 0x4ade80 : 0xf43f5e, 0.42);
              host.vfxEngine.spawnImpactBurst(cx, cy, c === 1 ? 0x4ade80 : 0xf43f5e, 1.3, 0.3);
              host.vfxEngine.spawnGroundCrack(cx, py + 4, 0xf43f5e, 0.9, 1.4);
            }
            host.vfxEngine.emitParticles({ x: px + facing * 165, y: py - 52, count: 36, spreadX: 240, colors: [0xf43f5e, 0x4ade80, 0xffffff], speedMax: 320, texture: 'vfx_star_burst' });
          } else {
            // Knight K 裂空圣光斩: Radiant Seraph Flash + Massive 1.85x Golden Crescent + Horizontal Light Beam + Ground Fissure!
            host.vfxEngine.spawnHolyWings(px, py - 82, 0.88, 0xfde047, 0.55);
            host.vfxEngine.spawnSlashCrescent({ x: px + facing * 96, y: py - 54, facing, color: 0xfbbf24, scale: 1.85, maxLife: 0.36 });
            host.vfxEngine.spawnAdditiveBeam({ x: px - facing * 20, y: py - 56, angleDeg: facing > 0 ? 0 : 180, length: 420, thickness: 64, color: 0xfde047, maxLife: 0.32 });
            host.vfxEngine.spawnImpactBurst(px + facing * 130, py - 56, 0xfef08a, 1.8, 0.34);
            host.vfxEngine.spawnGroundCrack(px + facing * 155, py + 4, 0xfbbf24, 1.45, 1.6);
            host.vfxEngine.emitParticles({ x: px + facing * 140, y: py - 56, count: 34, spreadX: 220, colors: [0xfde047, 0xf97316, 0xffffff], speedMax: 310, texture: 'vfx_star_burst' });
          }
          if (!isGunner) {
            host.slashes.push({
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
          host.feel.addTrauma(0.3);
          host.feel.triggerFlash(0.16);
          if (isGunner) {
            // Authentic DNF MULTI-HEADSHOT (多重爆头风暴):
            // Giant spinning 6-chamber golden cylinder behind Gunner + crimson sniper lock-on crosshairs snapping onto every living enemy + 5 high-caliber piercing headshot blasts + bouncing shells!
            const muzzleX = px + facing * 48;
            const muzzleY = py - 56;
            const baseAng = facing > 0 ? 0 : 180;
            host.vfxEngine.spawnRevolverCylinder(px, py - 58, 1.05, 0xf43f5e, 0.62);
            host.vfxEngine.spawnMuzzleFlash({ x: muzzleX, y: muzzleY, facing, scale: 1.05, color: 0xfde047, maxLife: 0.18 });
            host.vfxEngine.spawnShellCasings(px, py - 58, py + 6, facing, 8);
            // Snap crimson-gold tactical sniper reticles onto living enemies in front!
            let locked = 0;
            for (const en of host.run.enemies) {
              if (en.state === 'dead') continue;
              const ex = simXToScreen(en.x);
              const ey = simYToScreen(en.y) - 56;
              host.vfxEngine.spawnHeadshotReticle(ex, ey, 0.72, 0xf43f5e, 0.46);
              locked++;
              if (locked >= 6) break;
            }
            for (const spread of [-14, -7, 0, 7, 14]) {
              host.vfxEngine.spawnBulletStreak({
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
            host.vfxEngine.spawnImpactBurst(muzzleX, muzzleY, 0xfde047, 1.45, 0.22);
            host.vfxEngine.emitParticles({ x: muzzleX, y: muzzleY, count: 28, spreadX: 80, colors: [0xf43f5e, 0xfde047, 0x38bdf8, 0xffffff], speedMax: 330, texture: 'vfx_star_burst' });
          } else if (isMage) {
            host.vfxEngine.spawnGroundMagicCircle({ x: px, y: py + 4, color: 0x38bdf8, scale: 1.8, maxLife: 0.75, rotSpeed: 65 });
            for (const bx of [px - 88, px, px + 88]) {
              host.vfxEngine.spawnAdditiveBeam({ x: bx, y: py + 4, angleDeg: -90, length: 400, thickness: 48, color: 0x38bdf8, maxLife: 0.36 });
            }
            host.vfxEngine.spawnImpactBurst(px, py - 54, 0x67e8f9, 1.5, 0.34);
            host.vfxEngine.emitParticles({ x: px, y: py - 48, count: 28, spreadX: 140, colors: [0x38bdf8, 0xfef08a, 0xffffff], speedMax: 290, texture: 'vfx_star_burst' });
          } else if (isBlade) {
            // Blade J 绯月弧光斩: Crimson-Silver Twin Intersecting Moon Arcs + Ground Seal!
            host.vfxEngine.spawnGroundMagicCircle({ x: px, y: py + 4, color: 0xf472b6, scale: 1.85, maxLife: 0.72, rotSpeed: 72 });
            host.vfxEngine.spawnSlashCrescent({ x: px + facing * 64, y: py - 52, facing, color: 0xf43f5e, scale: 1.55, angleDeg: -16, maxLife: 0.32 });
            host.vfxEngine.spawnSlashCrescent({ x: px + facing * 74, y: py - 48, facing, color: 0xe2e8f0, scale: 1.45, angleDeg: 18, maxLife: 0.32 });
            host.vfxEngine.emitParticles({ x: px + facing * 60, y: py - 48, count: 30, spreadX: 140, colors: [0xf43f5e, 0xf472b6, 0xe2e8f0, 0xffffff], speedMax: 290, texture: 'vfx_star_burst' });
          } else if (isAssassin) {
            host.vfxEngine.spawnGroundMagicCircle({ x: px, y: py + 4, color: 0x22c55e, scale: 1.9, maxLife: 0.72, rotSpeed: 110 });
            host.vfxEngine.spawnSlashCrescent({ x: px + facing * 34, y: py - 46, facing, color: 0x22c55e, scale: 1.25, maxLife: 0.28 });
            host.vfxEngine.emitParticles({ x: px, y: py - 46, count: 32, spreadX: 120, colors: [0x22c55e, 0x86efac, 0xf43f5e], speedMax: 300 });
          } else {
            host.vfxEngine.spawnGroundMagicCircle({ x: px, y: py + 4, color: 0xfde047, scale: 1.65, maxLife: 0.68, rotSpeed: 55 });
            host.vfxEngine.spawnSlashCrescent({ x: px + facing * 46, y: py - 52, facing, color: 0x38bdf8, scale: 1.3, maxLife: 0.28 });
            host.vfxEngine.emitParticles({ x: px, y: py - 48, count: 22, colors: [0xfde047, 0x38bdf8, 0xffffff], biasVy: -150, speedMax: 240 });
          }
          if (!isGunner) {
            host.slashes.push({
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
          host.feel.addTrauma(0.28);
          host.feel.triggerFlash(0.16);
          if (isGunner) {
            // Authentic DNF Slide Rapid Shot (瞬步滑铲乱射): Slide friction sparks + staggered dual muzzle starbursts + cyan-gold bullet streaks + bouncing brass shells!
            const muzzleX = px + facing * 48;
            const muzzleY = py - 46;
            const baseAng = facing > 0 ? 0 : 180;
            host.vfxEngine.spawnMuzzleFlash({ x: muzzleX, y: muzzleY, facing, scale: 0.82, color: 0x38bdf8, maxLife: 0.16 });
            host.vfxEngine.spawnShellCasings(px, py - 48, py + 6, facing, 5);
            for (const spread of [-8, 0, 8]) {
              host.vfxEngine.spawnBulletStreak({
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
            host.vfxEngine.emitParticles({ x: px - facing * 18, y: py + 2, count: 16, spreadX: 48, spreadY: 10, colors: [0xfde047, 0xf97316, 0x38bdf8], biasVy: -90, speedMax: 220 });
            host.vfxEngine.spawnImpactBurst(muzzleX, muzzleY, 0x38bdf8, 1.25, 0.2);
          } else if (isMage) {
            host.vfxEngine.spawnGroundMagicCircle({ x: px, y: py + 4, color: 0x67e8f9, scale: 2.35, maxLife: 0.85, rotSpeed: 48 });
            host.vfxEngine.spawnGroundCrack(px, py + 4, 0x38bdf8, 1.55, 1.5);
            host.vfxEngine.spawnImpactBurst(px, py - 38, 0x67e8f9, 1.7, 0.36);
            host.vfxEngine.emitParticles({ x: px, y: py - 34, count: 32, spreadX: 200, colors: [0x38bdf8, 0xe0f2fe, 0xffffff], biasVy: -160, speedMax: 310, texture: 'vfx_star_burst' });
            host.vfxEngine.emitArcaneCrystals({ x: px, y: py - 38, count: 16, colors: [0x38bdf8, 0x67e8f9, 0xffffff], spreadX: 180, spreadY: 70 });
          } else if (isBlade) {
            // Blade H 瞬影疾风斩: Silver-White Gale Thrust + Sakura After-Crescent + Blossoms!
            host.vfxEngine.spawnSlashCrescent({ x: px + facing * 58, y: py - 48, facing, color: 0xe2e8f0, scale: 1.5, angleDeg: -10, maxLife: 0.28 });
            host.vfxEngine.spawnSlashCrescent({ x: px + facing * 34, y: py - 48, facing, color: 0xf472b6, scale: 1.25, angleDeg: 14, maxLife: 0.26 });
            host.vfxEngine.spawnImpactBurst(px + facing * 52, py - 48, 0xfbcfe8, 1.45, 0.28);
            host.vfxEngine.emitSakuraPetals({ x: px + facing * 46, y: py - 48, count: 12, spreadX: 120, spreadY: 60 });
            host.vfxEngine.emitParticles({ x: px + facing * 46, y: py - 48, count: 22, colors: [0xe2e8f0, 0xf472b6, 0xf43f5e, 0xffffff], speedMax: 320, texture: 'vfx_star_burst' });
          } else if (isAssassin) {
            host.vfxEngine.spawnSlashCrescent({ x: px + facing * 30, y: py - 48, facing, color: 0xf43f5e, scale: 1.35, angleDeg: -22, maxLife: 0.3 });
            host.vfxEngine.spawnSlashCrescent({ x: px + facing * 30, y: py - 48, facing: (facing * -1) as 1 | -1, color: 0x4ade80, scale: 1.2, angleDeg: 22, maxLife: 0.3 });
            host.vfxEngine.spawnImpactBurst(px + facing * 30, py - 48, 0xf43f5e, 1.65, 0.32);
            host.vfxEngine.emitParticles({ x: px + facing * 28, y: py - 48, count: 28, colors: [0xf43f5e, 0x4ade80, 0xffffff], speedMax: 320, texture: 'vfx_star_burst' });
          } else {
            host.vfxEngine.spawnSlashCrescent({ x: px + facing * 52, y: py - 48, facing, color: 0x22d3ee, scale: 1.35, maxLife: 0.26 });
            host.vfxEngine.emitParticles({ x: px + facing * 42, y: py - 48, count: 22, colors: [0x22d3ee, 0xfde047, 0xffffff], speedMax: 280 });
          }
          if (!isGunner) {
            host.slashes.push({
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
              host.feel.addTrauma(0.18);
              host.vfxEngine.spawnMuzzleFlash({ x: muzzleX, y: muzzleY, facing, scale: 0.92, angleDeg: -facing * 12, color: 0xfde047, maxLife: 0.16 });
              host.vfxEngine.spawnBulletStreak({ x: muzzleX, y: muzzleY, angleDeg: baseAng - facing * 10, speed: 1450, scaleX: 1.2, scaleY: 0.78, color: 0x38bdf8, maxLife: 0.22 });
              host.vfxEngine.spawnShellCasings(px, py - 58, py + 6, facing, 3);
              host.vfxEngine.emitParticles({ x: muzzleX, y: muzzleY, count: 14, colors: [0x38bdf8, 0xfde047, 0xffffff], biasVy: -150, speedMax: 260, texture: 'vfx_star_burst' });
            } else if (ev.skillId === 'atk3') {
              host.vfxEngine.spawnMuzzleFlash({ x: muzzleX, y: muzzleY, facing, scale: 0.96, color: 0xf43f5e, maxLife: 0.16 });
              for (const spread of [-7, 0, 7]) {
                host.vfxEngine.spawnBulletStreak({ x: muzzleX, y: muzzleY + spread * 0.5, angleDeg: baseAng + spread * 0.45, speed: 1500, scaleX: 1.05, scaleY: 0.62, color: spread === 0 ? 0xf43f5e : 0xfde047, maxLife: 0.18 });
              }
              host.vfxEngine.spawnShellCasings(px, py - 58, py + 6, facing, 3);
              host.vfxEngine.emitParticles({ x: muzzleX, y: muzzleY, count: 14, colors: [0xfde047, 0xf43f5e, 0x38bdf8, 0xffffff], speedMax: 240, texture: 'vfx_star_burst' });
            } else if (ev.skillId === 'atk2') {
              host.vfxEngine.spawnMuzzleFlash({ x: muzzleX, y: muzzleY - 8, facing, scale: 0.64, color: 0x38bdf8, maxLife: 0.12 });
              host.vfxEngine.spawnMuzzleFlash({ x: muzzleX - facing * 6, y: muzzleY + 6, facing, scale: 0.64, color: 0xfde047, maxLife: 0.12 });
              host.vfxEngine.spawnShellCasings(px, py - 58, py + 6, facing, 2);
              host.vfxEngine.emitParticles({ x: muzzleX, y: muzzleY, count: 9, colors: [0xfde047, 0x38bdf8, 0xffffff], speedMax: 210 });
            } else {
              host.vfxEngine.spawnMuzzleFlash({ x: muzzleX, y: muzzleY, facing, scale: 0.62, color: 0xfde047, maxLife: 0.12 });
              host.vfxEngine.spawnShellCasings(px, py - 58, py + 6, facing, 1);
              host.vfxEngine.emitParticles({ x: muzzleX, y: muzzleY, count: 7, colors: [0xfde047, 0x38bdf8, 0xffffff], speedMax: 190 });
            }
          } else if (isMage && ev.skillId === 'upper') {
            const tx = px + facing * 195;
            host.feel.addTrauma(0.24);
            host.vfxEngine.spawnGroundMagicCircle({ x: tx, y: py + 4, color: 0x38bdf8, scale: 1.45, maxLife: 0.65, rotSpeed: 80 });
            host.vfxEngine.spawnAdditiveBeam({ x: tx, y: py + 4, angleDeg: -90, length: 440, thickness: 72, color: 0x38bdf8, maxLife: 0.42 });
            host.vfxEngine.spawnGroundCrack(tx, py + 4, 0x67e8f9, 1.05, 1.3);
            host.vfxEngine.emitParticles({ x: tx, y: py - 32, count: 24, colors: [0x38bdf8, 0xfde047, 0xffffff], biasVy: -220, speedMax: 280, texture: 'vfx_star_burst' });
          } else if (isMage) {
            host.vfxEngine.spawnImpactBurst(px + facing * 44, py - 58, heavy ? 0xe879f9 : 0x38bdf8, heavy ? 1.15 : 0.78, 0.22);
            host.vfxEngine.emitParticles({ x: px + facing * 44, y: py - 58, count: heavy ? 14 : 7, colors: [0x38bdf8, 0xe879f9, 0xfde047], speedMax: 200 });
          } else if (isBlade) {
            const col = ev.skillId === 'upper' || heavy ? 0xf472b6 : 0xe2e8f0;
            host.vfxEngine.spawnSlashCrescent({
              x: px + facing * 50,
              y: py - 52,
              facing,
              color: col,
              scale: heavy ? 1.38 : 1.02,
              angleDeg: ev.skillId === 'upper' ? -44 : ev.skillId === 'atk2' ? 20 : -12,
              maxLife: heavy ? 0.27 : 0.2,
            });
            if (heavy) {
              host.vfxEngine.spawnSlashCrescent({ x: px + facing * 54, y: py - 52, facing, color: 0xf43f5e, scale: 1.22, angleDeg: 22, maxLife: 0.24 });
              host.vfxEngine.emitSakuraPetals({ x: px + facing * 54, y: py - 52, count: 7, spreadX: 90, spreadY: 50 });
            }
            host.vfxEngine.emitParticles({ x: px + facing * 54, y: py - 52, count: heavy ? 16 : 8, colors: [0xf472b6, 0xe2e8f0, 0xffffff], speedMax: 240 });
          } else if (isAssassin) {
            const col = ev.skillId === 'atk2' ? 0x4ade80 : 0xf43f5e;
            host.vfxEngine.spawnSlashCrescent({ x: px + facing * 44, y: py - 50, facing, color: col, scale: heavy ? 1.15 : 0.85, angleDeg: ev.skillId === 'atk2' ? 20 : -14, maxLife: 0.2 });
            if (heavy) {
              host.vfxEngine.spawnSlashCrescent({ x: px + facing * 48, y: py - 50, facing, color: 0x4ade80, scale: 1.1, angleDeg: 24, maxLife: 0.24 });
            }
            host.vfxEngine.emitParticles({ x: px + facing * 48, y: py - 50, count: heavy ? 14 : 7, colors: [0xf43f5e, 0x4ade80, 0xffffff], speedMax: 240 });
          } else {
            const col = heavy ? 0xfbbf24 : ev.skillId === 'upper' ? 0x67e8f9 : 0xf43f5e;
            host.vfxEngine.spawnSlashCrescent({
              x: px + facing * 46,
              y: py - 52,
              facing,
              color: col,
              scale: heavy ? 1.25 : 0.92,
              angleDeg: ev.skillId === 'upper' ? -42 : ev.skillId === 'atk2' ? 18 : -10,
              maxLife: heavy ? 0.25 : 0.19,
            });
            host.vfxEngine.emitParticles({ x: px + facing * 52, y: py - 52, count: heavy ? 14 : 6, colors: [col, 0xfef08a, 0xffffff], speedMax: 220 });
          }
          if (!isGunner) {
            host.slashes.push({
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
          host.feel.addTrauma(0.2);
          host.vfxEngine.spawnImpactBurst(sx, sy, 0xfb7185, 1.0, 0.22);
          host.hitFlares.push({ x: sx, y: sy, color: 0xfb7185, radius: 44, life: 0, maxLife: 0.18 });
          host.spawnFloatText(sx, sy, `-${ev.damage}`, '#fb7185', true);
          host.spawnSparks(sx, sy, 0xfb7185, 10);
        } else {
          const isMage = host.heroClass === 'mage';
          const isAssassin = host.heroClass === 'assassin';
          const isBlade = host.heroClass === 'blade';
          const isGunner = host.heroClass === 'gunner';
          host.dpsTracker.recordHit(ev.damage, ev.sourceSkill);
          arcadeSound.playHit(Boolean(ev.crit), Boolean(ev.crit || ev.armorBroken));
          if (ev.armorBroken || ev.tier === 'large') {
            host.feel.trigger(ev.tier);
          } else if (ev.crit) {
            host.feel.trigger('small');
          }
          if (isGunner) {
            // Authentic DNF Headshot fiery crimson-orange piercing exit-wound cone blasting out the back of hit enemy!
            const hitDir: 1 | -1 = ev.x >= host.run.player.x ? 1 : -1;
            host.vfxEngine.spawnExitBlast(sx, sy, hitDir, ev.crit ? 0.92 : 0.62, ev.crit ? 0xf43f5e : 0xff7a2f);
            if (ev.crit || ev.armorBroken || ev.sourceSkill === 'atk3' || ev.sourceSkill === 'wave_sword') {
              host.vfxEngine.spawnHeadshotReticle(sx, sy, ev.crit ? 0.56 : 0.44, ev.crit ? 0xf43f5e : 0xfde047, 0.28);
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
          host.vfxEngine.spawnImpactBurst(sx, sy, impactCol, ev.armorBroken ? 1.85 : ev.crit ? 1.35 : 0.85, ev.crit ? 0.28 : 0.18);
          host.vfxEngine.emitParticles({
            x: sx,
            y: sy,
            count: ev.armorBroken ? 22 : ev.crit ? 14 : 6,
            colors: [impactCol, 0xfef08a, 0xffffff],
            speedMax: ev.crit ? 280 : 190,
            texture: ev.crit ? 'vfx_star_burst' : 'vfx_soft_glow',
          });
          if (ev.armorBroken) {
            host.vfxEngine.spawnGroundCrack(sx, simYToScreen(ev.y), 0xfacc15, 1.2, 1.4);
          }
          host.hitFlares.push({
            x: sx,
            y: sy,
            color: impactCol,
            radius: ev.armorBroken ? 88 : ev.crit ? 72 : 44,
            life: 0,
            maxLife: ev.crit || ev.armorBroken ? 0.24 : 0.16,
          });
          if (ev.armorBroken) {
            arcadeSound.playArmorShatter();
            host.feel.triggerFlash(0.28);
            host.spawnFloatText(sx, sy - 28, '破盾!!', '#fde047', true);
          } else if (ev.counter) {
            arcadeSound.playCounterHit();
            host.vfxEngine.spawnImpactBurst(sx, sy, 0xfef08a, 1.55, 0.28);
            host.spawnFloatText(sx, sy - 28, 'COUNTER! 破招', '#fde047', true);
          } else if (ev.groggy) {
            host.spawnFloatText(sx, sy - 28, '破防爆发 +50%!', '#f472b6', true);
          } else if (ev.otg) {
            host.spawnFloatText(sx, sy - 24, '扫地追击!', '#fb923c', false);
          } else if (ev.airborne && ev.crit) {
            host.spawnFloatText(sx, sy - 24, '浮空连击!', '#67e8f9', false);
          }
          host.spawnFloatText(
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
        host.dpsTracker.recordHit(ev.damage, 'ailment');
        if (ev.kind === 'bleed_burst') {
          host.vfxEngine.spawnImpactBurst(sx, sy, 0xf43f5e, 1.45, 0.28);
          host.spawnFloatText(sx, sy - 20, `🩸 出血爆发 ${ev.damage}!!`, '#fb7185', true);
        } else if (ev.kind === 'burn_detonate') {
          host.vfxEngine.spawnImpactBurst(sx, sy, 0xf97316, 1.55, 0.3);
          host.spawnFloatText(sx, sy - 20, `🔥 灼烧引爆 ${ev.damage}!!`, '#fb923c', true);
        } else if (ev.kind === 'shock') {
          host.spawnFloatText(sx + 18, sy - 10, `⚡ 感电 +${ev.damage}`, '#fde047', false);
        } else if (ev.kind === 'bleed') {
          host.spawnFloatText(sx - 18, sy, `🩸 -${ev.damage}`, '#fda4af', false);
        } else {
          host.spawnFloatText(sx + 14, sy, `🔥 -${ev.damage}`, '#fdba74', false);
        }
      } else if (ev.type === 'void_orb_break') {
        const sx = simXToScreen(ev.x);
        const sy = simYToScreen(ev.y);
        arcadeSound.playEpicShine();
        host.feel.triggerFlash(0.4);
        host.feel.addTrauma(0.65);
        host.vfxEngine.spawnAdditiveBeam({ x: sx, y: sy + 4, angleDeg: -90, length: 560, thickness: 110, color: 0x38bdf8, maxLife: 0.56 });
        host.vfxEngine.emitParticles({ x: sx, y: sy - 42, count: 36, colors: [0x38bdf8, 0xe879f9, 0xfde047, 0xffffff], speedMax: 340, texture: 'vfx_star_burst' });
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
        host.feel.addTrauma(0.36);
        host.vfxEngine.spawnGroundMagicCircle({ x: sx, y: sy + 4, color: pMeta.glowHex, scale: 2.2, maxLife: 0.9, rotSpeed: 90 });
        host.vfxEngine.spawnImpactBurst(sx, sy - 42, pMeta.glowHex, 1.75, 0.36);
        host.vfxEngine.emitParticles({
          x: sx,
          y: sy - 40,
          count: 30,
          colors: [pMeta.glowHex, 0xfef08a, 0xffffff],
          speedMax: 320,
          texture: 'vfx_star_burst',
        });
        host.spawnFloatText(sx, sy - 108, `${pMeta.nameZh} · ${pMeta.skillNameZh}!`, pMeta.color, true);
      } else if (ev.type === 'ground_bounce') {
        const bx = simXToScreen(ev.x);
        const by = simYToScreen(ev.y);
        host.spawnFootstepDust(bx, by, 1, true);
        host.vfxEngine.spawnImpactBurst(bx, by - 4, 0xfde047, 0.72, 0.18);
      } else if (ev.type === 'pillar_shatter') {
        const sx = simXToScreen(ev.x);
        const sy = simYToScreen(ev.y);
        host.abyssPillarsBroken += 1;
        arcadeSound.playEpicShine();
        host.feel.triggerFlash(0.55);
        host.feel.addTrauma(0.85);
        host.feel.zoomBoost = Math.max(host.feel.zoomBoost, 0.09);
        host.vfxEngine.spawnGroundMagicCircle({ x: sx, y: sy + 6, color: 0xe879f9, scale: 3.2, maxLife: 1.8, rotSpeed: 70 });
        host.vfxEngine.spawnGroundCrack(sx, sy + 6, 0xfde047, 1.9, 2.2);
        host.vfxEngine.spawnAdditiveBeam({ x: sx, y: sy + 4, angleDeg: -90, length: 680, thickness: 145, color: 0xfde047, maxLife: 0.72 });
        host.vfxEngine.spawnAdditiveBeam({ x: sx, y: sy + 4, angleDeg: -90, length: 650, thickness: 95, color: 0xf43f5e, maxLife: 0.65 });
        host.vfxEngine.emitParticles({
          x: sx,
          y: sy - 42,
          count: 48,
          colors: [0xfde047, 0xf43f5e, 0xe879f9, 0xffffff],
          biasVy: -220,
          speedMax: 380,
          texture: 'vfx_star_burst',
        });
        hudOverlay.showBanner('🎉 深渊派对恶魔柱粉碎 · 史诗 / 神话闪光出货!!');
        host.unlockTitle('abyss_hunter');
      } else if (ev.type === 'raid_safezone_start') {
        const sx = simXToScreen(ev.x);
        const sy = simYToScreen(ev.y);
        arcadeSound.playRaidAlarm();
        host.feel.addTrauma(0.42);
        host.vfxEngine.spawnGroundMagicCircle({ x: sx, y: sy + 4, color: 0xfde047, scale: 2.3, maxLife: ev.delay, rotSpeed: 48 });
        hudOverlay.showBanner('⚠ 使徒释放【虚空湮灭】！3 秒内冲进金色圣光安全区！');
      } else if (ev.type === 'raid_safezone_resolve') {
        const sx = simXToScreen(ev.x);
        const sy = simYToScreen(ev.y);
        host.feel.triggerFlash(0.48);
        host.feel.addTrauma(0.78);
        host.vfxEngine.spawnAdditiveBeam({ x: sx, y: sy + 4, angleDeg: -90, length: 620, thickness: 130, color: ev.success ? 0xfde047 : 0xf43f5e, maxLife: 0.56 });
        if (ev.success) {
          arcadeSound.playEpicShine();
          host.spawnFloatText(sx, sy - 110, '✦ 机制规避成功 · 使徒 5 秒破防虚弱!!', '#fde047', true);
          hudOverlay.showBanner('✦ 机制完美规避！使徒进入 5 秒破防虚弱（+50% 易伤），全技能爆发输出！');
        } else {
          arcadeSound.playBossKo();
          host.spawnFloatText(sx, sy - 110, '⚠ 虚空湮灭重创!', '#fb7185', true);
          hudOverlay.showBanner('⚠ 未进入金色安全区，承受使徒【虚空湮灭】重创！');
        }
      } else if (ev.type === 'enemy_die') {
        const sx = simXToScreen(ev.x);
        const groundY = simYToScreen(ev.y);
        const sy = groundY - 48;
        host.spawnSparks(sx, sy, ev.isBoss ? 0xfacc15 : 0xc084fc, ev.isBoss ? 34 : 14);
        if (ev.isBoss) {
          arcadeSound.playBossKo();
          host.feel.triggerBossKo();
        }

        // Record Bounty Quest progress on every kill!
        const completedBounties = recordBountyKill(host.bounties, ev.enemyType, ev.isBoss, host.difficulty);
        if (completedBounties.length > 0) {
          hudOverlay.showBanner(`✦ 悬赏达成：【${completedBounties[0]}】可回城按 V 领奖！`);
          host.persistProgress();
        }

        if (ev.enemyKind === 'dummy') continue;
        // Real EXP + Gold + Glowing Sky-Beam Equipment & Material Drops (matched to active class & Tower floor!)
        const loot = rollMonsterLootDrop(ev.enemyKind, host.difficulty, Math.random, host.heroClass, host.activeTowerFloor);
        host.townGold += loot.gold;
        host.run.player.gold = host.townGold;
        host.spawnFloatText(sx, sy - 18, `+${loot.exp} EXP  +${loot.gold} G`, '#fef08a', false);

        const expRes = grantExperience(host.heroLevel, host.heroExp, host.statPoints, loot.exp);
        host.heroLevel = expRes.level;
        host.heroExp = expRes.exp;
        host.statPoints = expRes.statPoints;
        if (expRes.leveledUp > 0) {
          host.syncPlayerStatsToRun(true);
          arcadeSound.playPickup(true);
          host.feel.triggerFlash(0.24);
          hudOverlay.showBanner(`✦ 升级！Lv.${host.heroLevel} · 获得 +${expRes.leveledUp * 3} 点自由属性点（按 M/I 分配）`);
          host.persistProgress();
        }

        loot.equips.forEach((eq, idx) => {
          collectCodexFromItems(host.getEpicCodex(), [eq]);
          const offsetX = (idx - (loot.equips.length - 1) / 2) * 74 + (Math.random() - 0.5) * 24;
          host.spawnFloorEquipLoot(
            Phaser.Math.Clamp(sx + offsetX, 110, WORLD_W - 110),
            Phaser.Math.Clamp(groundY + (Math.random() - 0.5) * 24, 625, 910),
            eq,
          );
        });
        if (loot.material) {
          host.spawnFloorMaterialLoot(
            Phaser.Math.Clamp(sx + 46, 110, WORLD_W - 110),
            Phaser.Math.Clamp(groundY + 14, 625, 910),
            loot.material.key,
            loot.material.count,
          );
        }
      } else if (ev.type === 'pickup') {
        arcadeSound.playPickup(ev.kind === 'epic_blade');
        host.spawnFloatText(
          simXToScreen(host.run.player.x),
          simYToScreen(host.run.player.y) - 82,
          ev.labelZh,
          ev.kind === 'epic_blade' ? '#fde047' : ev.kind === 'potion' ? '#4ade80' : '#fcd34d',
          ev.kind === 'epic_blade',
        );
      } else if (ev.type === 'starfall_proc') {
        host.dpsTracker.recordHit(ev.damage, 'starfall');
        const sx = simXToScreen(ev.x);
        const sy = simYToScreen(ev.y) - 48;
        host.slashes.push({ x: sx, y: sy, facing: 1, vfx: 'starfall_bolt', life: 0, maxLife: 0.36 });
        host.spawnFloatText(sx, sy - 34, `✦ 星辉落雷 ${ev.damage}!`, '#67e8f9', true);
      } else if (ev.type === 'lifesteal') {
        const sx = simXToScreen(ev.x);
        const sy = simYToScreen(ev.y) - 94;
        host.spawnFloatText(sx, sy, `+${ev.amount} 吸血`, '#4ade80', false);
      } else if (ev.type === 'boon_burst') {
        const sx = simXToScreen(ev.x);
        const sy = simYToScreen(ev.y) - 36;
        const isFlame = ev.kind === 'flame_explode';
        arcadeSound.playSkill(false);
        host.feel.trigger('small');
        host.spawnSparks(sx, sy, isFlame ? 0xf97316 : 0x38bdf8, 16);
        host.spawnFloatText(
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
