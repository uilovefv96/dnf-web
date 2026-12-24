import { CLASS_META } from '../../core/rpg';
import type { HeroClassId, SkillId } from '../../core/types';

export type DamageBucketKey = 'neo' | 's4' | 's3' | 's2' | 's1' | 'basic' | 'upper' | 'pet' | 'starfall' | 'ailment';

export interface DpsBreakdownRow {
  key: DamageBucketKey;
  labelZh: string;
  damage: number;
  hits: number;
  pct: number;
}

export interface DpsSummary {
  totalDamage: number;
  elapsedSec: number;
  dps: number;
  peakBurst20s: number;
  trainingRemainingSec: number;
  trainingActive: boolean;
  trainingFinished: boolean;
  rows: DpsBreakdownRow[];
}

const BUCKET_ORDER: DamageBucketKey[] = ['neo', 's4', 's3', 's2', 's1', 'basic', 'upper', 'pet', 'starfall', 'ailment'];

function mapSourceToBucket(src?: SkillId | 'pet' | 'starfall' | 'ailment'): DamageBucketKey {
  if (src === 'neo_awakening') return 'neo';
  if (src === 'dash_slash') return 's1';
  if (src === 'wave_sword') return 's2';
  if (src === 'draw_sword') return 's3';
  if (src === 'dark_tempest') return 's4';
  if (src === 'upper') return 'upper';
  if (src === 'pet') return 'pet';
  if (src === 'starfall') return 'starfall';
  if (src === 'ailment') return 'ailment';
  return 'basic';
}

/**
 * Clean per-run / 20s Training Room DPS & Skill Damage Breakdown Tracker.
 */
export class DpsTracker {
  private totals: Record<DamageBucketKey, { dmg: number; hits: number }> = this.emptyBuckets();
  private totalDamage = 0;
  private elapsedSec = 0;
  private started = false;
  private trainingMode = false;
  private trainingDuration = 20;
  private trainingFinished = false;
  public bestTraining20s = 0;

  private emptyBuckets(): Record<DamageBucketKey, { dmg: number; hits: number }> {
    return {
      neo: { dmg: 0, hits: 0 },
      basic: { dmg: 0, hits: 0 },
      upper: { dmg: 0, hits: 0 },
      s1: { dmg: 0, hits: 0 },
      s2: { dmg: 0, hits: 0 },
      s3: { dmg: 0, hits: 0 },
      s4: { dmg: 0, hits: 0 },
      pet: { dmg: 0, hits: 0 },
      starfall: { dmg: 0, hits: 0 },
      ailment: { dmg: 0, hits: 0 },
    };
  }

  reset(trainingMode = false): void {
    this.totals = this.emptyBuckets();
    this.totalDamage = 0;
    this.elapsedSec = 0;
    this.started = false;
    this.trainingMode = trainingMode;
    this.trainingFinished = false;
  }

  tick(dt: number): void {
    if (!this.started || this.trainingFinished) return;
    this.elapsedSec += dt;
    if (this.trainingMode && this.elapsedSec >= this.trainingDuration) {
      this.elapsedSec = this.trainingDuration;
      this.trainingFinished = true;
      this.bestTraining20s = Math.max(this.bestTraining20s, this.totalDamage);
    }
  }

  recordHit(damage: number, sourceSkill?: SkillId | 'pet' | 'starfall' | 'ailment'): void {
    if (this.trainingMode && this.trainingFinished) return;
    if (!this.started) {
      this.started = true;
      this.elapsedSec = 0.05;
    }
    const key = mapSourceToBucket(sourceSkill);
    this.totals[key].dmg += damage;
    this.totals[key].hits += 1;
    this.totalDamage += damage;
  }

  getSummary(heroClass: HeroClassId): DpsSummary {
    const meta = CLASS_META[heroClass];
    const labelMap: Record<DamageBucketKey, string> = {
      neo: 'O 二觉终焉奥义',
      s4: meta.skills.s4,
      s3: meta.skills.s3,
      s2: meta.skills.s2,
      s1: meta.skills.s1,
      basic: meta.skills.basic,
      upper: meta.skills.upper,
      pet: '宠物主动技',
      starfall: '8件·星辉落雷',
      ailment: '异常(出血/感电/灼烧)',
    };
    const denom = Math.max(1, this.totalDamage);
    const rows: DpsBreakdownRow[] = BUCKET_ORDER.map((key) => ({
      key,
      labelZh: labelMap[key],
      damage: this.totals[key].dmg,
      hits: this.totals[key].hits,
      pct: Math.round((this.totals[key].dmg / denom) * 100),
    }))
      .filter((r) => r.damage > 0)
      .sort((a, b) => b.damage - a.damage);

    const effTime = Math.max(0.5, this.elapsedSec);
    return {
      totalDamage: this.totalDamage,
      elapsedSec: this.elapsedSec,
      dps: this.started ? Math.round(this.totalDamage / effTime) : 0,
      peakBurst20s: Math.max(this.bestTraining20s, this.trainingMode ? this.totalDamage : 0),
      trainingRemainingSec: this.trainingMode ? Math.max(0, this.trainingDuration - this.elapsedSec) : 0,
      trainingActive: this.trainingMode && this.started && !this.trainingFinished,
      trainingFinished: this.trainingMode && this.trainingFinished,
      rows,
    };
  }
}
