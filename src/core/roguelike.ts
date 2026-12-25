export type BoonSchool = 'thunder' | 'flame' | 'frost' | 'execute';

export type BoonId =
  | 'thunder_strike'
  | 'thunder_haste'
  | 'thunder_dodge'
  | 'flame_cleave'
  | 'flame_combo'
  | 'flame_explode'
  | 'frost_domain'
  | 'frost_aegis'
  | 'frost_siphon'
  | 'exec_insight'
  | 'exec_counter'
  | 'exec_refresh';

export type DuoId = 'overload' | 'superconduct' | 'blood_execute';

export interface BoonDef {
  id: BoonId;
  school: BoonSchool;
  nameZh: string;
  rarity: 'rare' | 'epic' | 'legendary';
  icon: string;
  descZh: string;
}

export interface DuoDef {
  id: DuoId;
  schools: [BoonSchool, BoonSchool];
  nameZh: string;
  icon: string;
  color: string;
  descZh: string;
}

export const SCHOOL_META: Record<BoonSchool, { labelZh: string; icon: string; color: string }> = {
  thunder: { labelZh: '雷霆流', icon: '⚡', color: '#38bdf8' },
  flame: { labelZh: '烈焰流', icon: '🔥', color: '#fb923c' },
  frost: { labelZh: '冰霜流', icon: '❄', color: '#67e8f9' },
  execute: { labelZh: '处决流', icon: '🗡', color: '#fb7185' },
};

export const BOON_LIST: BoonDef[] = [
  // ⚡ Thunder
  {
    id: 'thunder_strike',
    school: 'thunder',
    nameZh: '天雷引',
    rarity: 'epic',
    icon: '⚡',
    descZh: '暴击时 40% 概率召唤落雷追伤 +40%',
  },
  {
    id: 'thunder_haste',
    school: 'thunder',
    nameZh: '疾电迅步',
    rarity: 'rare',
    icon: '💨',
    descZh: '全技能冷却缩减 -18%，移速 +14%',
  },
  {
    id: 'thunder_dodge',
    school: 'thunder',
    nameZh: '雷光余震',
    rarity: 'epic',
    icon: '🌩',
    descZh: '瞬步/闪避后在原地释放雷电冲击波震伤周围敌人',
  },
  // 🔥 Flame
  {
    id: 'flame_cleave',
    school: 'flame',
    nameZh: '炽焰斩击',
    rarity: 'rare',
    icon: '🔥',
    descZh: '全攻击伤害 +22%，破盾效率 +35%',
  },
  {
    id: 'flame_combo',
    school: 'flame',
    nameZh: '连击狂燃',
    rarity: 'epic',
    icon: '💥',
    descZh: '连击 ≥10 时伤害 +25%；连击 ≥20 时暴击率 +20%',
  },
  {
    id: 'flame_explode',
    school: 'flame',
    nameZh: '爆裂终结',
    rarity: 'legendary',
    icon: '☄',
    descZh: '击杀敌人触发烈焰爆炸，对周围造成范围灼烧伤害',
  },
  // ❄ Frost
  {
    id: 'frost_domain',
    school: 'frost',
    nameZh: '极寒领域',
    rarity: 'epic',
    icon: '❄',
    descZh: '命中 100% 附带冰霜减速，对减速目标伤害 +20%',
  },
  {
    id: 'frost_aegis',
    school: 'frost',
    nameZh: '霜甲护心',
    rarity: 'rare',
    icon: '🛡',
    descZh: '本局最大生命 +25%，受到的伤害降低 18%',
  },
  {
    id: 'frost_siphon',
    school: 'frost',
    nameZh: '冰晶回流',
    rarity: 'epic',
    icon: '💎',
    descZh: '暴击回复 4% 最大生命与 12 点魔力',
  },
  // 🗡 Execute
  {
    id: 'exec_insight',
    school: 'execute',
    nameZh: '弱点洞察',
    rarity: 'epic',
    icon: '🎯',
    descZh: '暴击率 +18%，暴击伤害倍率额外 +35%',
  },
  {
    id: 'exec_counter',
    school: 'execute',
    nameZh: '破招大师',
    rarity: 'legendary',
    icon: '⚔',
    descZh: '破招 COUNTER 增伤再 +35%，并立即缩减全技能 1.5s 冷却',
  },
  {
    id: 'exec_refresh',
    school: 'execute',
    nameZh: '连斩刷新',
    rarity: 'epic',
    icon: '🌀',
    descZh: '每击杀一名敌人，立即缩减所有技能 25% 当前冷却',
  },
];

export const BOON_MAP: Record<BoonId, BoonDef> = Object.fromEntries(
  BOON_LIST.map((b) => [b.id, b]),
) as Record<BoonId, BoonDef>;

export const DUO_LIST: DuoDef[] = [
  {
    id: 'overload',
    schools: ['thunder', 'flame'],
    nameZh: '超载等离子',
    icon: '⚡🔥',
    color: '#facc15',
    descZh: '⚡+🔥 双流派共鸣：落雷追伤与击杀火焰爆炸威力翻倍！',
  },
  {
    id: 'superconduct',
    schools: ['thunder', 'frost'],
    nameZh: '超导感电',
    icon: '⚡❄',
    color: '#38bdf8',
    descZh: '⚡+❄ 双流派共鸣：攻击冰霜减速敌人暴击率 +25% 且必触落雷！',
  },
  {
    id: 'blood_execute',
    schools: ['flame', 'execute'],
    nameZh: '血焰处决',
    icon: '🔥🗡',
    color: '#fb7185',
    descZh: '🔥+🗡 双流派共鸣：对生命低于 35% 的敌人造成 +45% 斩杀伤害！',
  },
];

export interface RoguelikeBoonEffects {
  damageMult: number;
  critRateBonus: number;
  critDamageBonus: number;
  cdrBonus: number;
  moveSpeedBonus: number;
  maxHpMult: number;
  damageReduction: number;
  armorBreakMult: number;
  combo10DmgBonus: number;
  combo20CritBonus: number;
  counterDmgBonus: number;
  counterCdRefund: number;
  killCdRefundPct: number;
  killExplodeRatio: number;
  frostSlowEnabled: boolean;
  vsSlowedDmgBonus: number;
  critHealHpPct: number;
  critHealMp: number;
  lightningProcChance: number;
  lightningDmgRatio: number;
  dodgeShockwaveRatio: number;
  executeThreshold: number;
  executeDmgBonus: number;
  superconductActive: boolean;
  activeDuos: DuoId[];
}

export function computeBoonEffects(pickedIds: BoonId[]): RoguelikeBoonEffects {
  const has = new Set<BoonId>(pickedIds);
  const schools = new Set<BoonSchool>();
  for (const id of pickedIds) {
    const def = BOON_MAP[id];
    if (def) schools.add(def.school);
  }

  const activeDuos: DuoId[] = [];
  for (const duo of DUO_LIST) {
    if (schools.has(duo.schools[0]) && schools.has(duo.schools[1])) {
      activeDuos.push(duo.id);
    }
  }
  const hasOverload = activeDuos.includes('overload');
  const hasSuperconduct = activeDuos.includes('superconduct');
  const hasBloodExecute = activeDuos.includes('blood_execute');

  const baseLightningRatio = has.has('thunder_strike') ? 0.4 : hasSuperconduct ? 0.35 : 0;
  const baseExplodeRatio = has.has('flame_explode') ? 0.85 : 0;

  return {
    damageMult: has.has('flame_cleave') ? 1.22 : 1.0,
    critRateBonus: has.has('exec_insight') ? 0.18 : 0,
    critDamageBonus: has.has('exec_insight') ? 0.35 : 0,
    cdrBonus: has.has('thunder_haste') ? 0.18 : 0,
    moveSpeedBonus: has.has('thunder_haste') ? 0.14 : 0,
    maxHpMult: has.has('frost_aegis') ? 1.25 : 1.0,
    damageReduction: has.has('frost_aegis') ? 0.18 : 0,
    armorBreakMult: has.has('flame_cleave') ? 1.35 : 1.0,
    combo10DmgBonus: has.has('flame_combo') ? 0.25 : 0,
    combo20CritBonus: has.has('flame_combo') ? 0.2 : 0,
    counterDmgBonus: has.has('exec_counter') ? 0.35 : 0,
    counterCdRefund: has.has('exec_counter') ? 1.5 : 0,
    killCdRefundPct: has.has('exec_refresh') ? 0.25 : 0,
    killExplodeRatio: hasOverload ? baseExplodeRatio * 2.0 : baseExplodeRatio,
    frostSlowEnabled: has.has('frost_domain'),
    vsSlowedDmgBonus: has.has('frost_domain') ? 0.2 : 0,
    critHealHpPct: has.has('frost_siphon') ? 0.04 : 0,
    critHealMp: has.has('frost_siphon') ? 12 : 0,
    lightningProcChance: has.has('thunder_strike') ? 0.4 : 0,
    lightningDmgRatio: hasOverload ? baseLightningRatio * 2.0 : baseLightningRatio,
    dodgeShockwaveRatio: has.has('thunder_dodge') ? (hasOverload ? 1.8 : 1.0) : 0,
    executeThreshold: hasBloodExecute ? 0.35 : 0,
    executeDmgBonus: hasBloodExecute ? 0.45 : 0,
    superconductActive: hasSuperconduct,
    activeDuos,
  };
}

/**
 * Predict which new Duo Synergies would be unlocked if the player picks `candidateId`.
 */
export function previewUnlockedDuos(pickedIds: BoonId[], candidateId: BoonId): DuoDef[] {
  const before = new Set(computeBoonEffects(pickedIds).activeDuos);
  const after = computeBoonEffects([...pickedIds, candidateId]).activeDuos;
  return DUO_LIST.filter((d) => after.includes(d.id) && !before.has(d.id));
}

export function rollBoonChoices(
  pickedIds: BoonId[],
  count = 3,
  rng: () => number = Math.random,
): BoonDef[] {
  const picked = new Set<BoonId>(pickedIds);
  const pool = BOON_LIST.filter((b) => !picked.has(b.id));
  const copy = [...pool];
  const result: BoonDef[] = [];
  while (result.length < count && copy.length > 0) {
    const idx = Math.floor(rng() * copy.length);
    result.push(copy.splice(idx, 1)[0]);
  }
  return result;
}

export interface RiftStageConfig {
  stage: number; // 1..5
  titleZh: string;
  assetKind: 'wilds' | 'crypt' | 'volcano' | 'trials' | 'frost' | 'skycity';
  bgKey: string;
  roomIndex: number;
  hpMult: number;
  atkMult: number;
  isBoss: boolean;
  healAfterPct: number;
}

export const RIFT_STAGES: RiftStageConfig[] = [
  {
    stage: 1,
    titleZh: '星渊轮回 · 第 1 关（晨风异界）',
    assetKind: 'wilds',
    bgKey: 'bg_wilds',
    roomIndex: 0,
    hpMult: 1.15,
    atkMult: 1.05,
    isBoss: false,
    healAfterPct: 0.15,
  },
  {
    stage: 2,
    titleZh: '星渊轮回 · 第 2 关（霜月冰川 · 极寒突袭）',
    assetKind: 'frost',
    bgKey: 'bg_frost',
    roomIndex: 1,
    hpMult: 1.55,
    atkMult: 1.25,
    isBoss: false,
    healAfterPct: 0.2,
  },
  {
    stage: 3,
    titleZh: '星渊轮回 · 第 3 关（深渊血月大教堂 · 亡灵圣骑）',
    assetKind: 'crypt',
    bgKey: 'bg_abyss_cathedral',
    roomIndex: 3,
    hpMult: 2.05,
    atkMult: 1.45,
    isBoss: true,
    healAfterPct: 0.4,
  },
  {
    stage: 4,
    titleZh: '星渊轮回 · 第 4 关（炽焰矿坑 · 熔岩试炼）',
    assetKind: 'volcano',
    bgKey: 'bg_volcano',
    roomIndex: 4,
    hpMult: 2.6,
    atkMult: 1.7,
    isBoss: true,
    healAfterPct: 0.35,
  },
  {
    stage: 5,
    titleZh: '星渊轮回 · 终幕（天界浮空城 · 终极审判）',
    assetKind: 'skycity',
    bgKey: 'bg_skycity',
    roomIndex: 2,
    hpMult: 3.3,
    atkMult: 2.0,
    isBoss: true,
    healAfterPct: 1.0,
  },
];

export interface RoguelikeRunState {
  active: boolean;
  stage: number; // 1..5
  pickedIds: BoonId[];
  rerollsLeft: number;
}

export function createRoguelikeRunState(): RoguelikeRunState {
  return {
    active: true,
    stage: 1,
    pickedIds: [],
    rerollsLeft: 1,
  };
}
