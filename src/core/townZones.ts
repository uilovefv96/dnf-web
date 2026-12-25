export type TownZoneId = 'inn' | 'plaza' | 'dojo' | 'harbor';

export type TownActorId =
  | 'bounty'
  | 'blacksmith'
  | 'chest'
  | 'alchemist'
  | 'teleport'
  | 'portal_trials'
  | 'merchant'
  | 'portal_wilds'
  | 'mirror_style'
  | 'codex_wall'
  | 'dojo_mentor'
  | 'portal_training'
  | 'portal_arena'
  | 'portal_tower'
  | 'harbor_rift'
  | 'harbor_raid'
  | 'harbor_crypt'
  | 'harbor_volcano'
  | 'gate_inn'
  | 'gate_plaza_from_inn'
  | 'gate_dojo'
  | 'gate_plaza_from_dojo'
  | 'gate_harbor'
  | 'gate_plaza_from_harbor';

export interface TownActorDef {
  id: TownActorId;
  zone: TownZoneId;
  label: string;
  sublabel: string;
  chatter?: string;
  bubbleBg?: string;
  x: number;
  y: number;
  spriteKey?: string;
  scale?: number;
  dotColor: string;
  ringColor: number;
  labelOffsetY: number;
  /** If set, walking into or clicking this gate seamlessly switches town zones! */
  targetZone?: TownZoneId;
  spawnX?: number;
  spawnY?: number;
}

export interface TownZoneDef {
  id: TownZoneId;
  nameZh: string;
  shortZh: string;
  subtitleZh: string;
  bgKey: string;
  bgUrl: string;
  defaultSpawnX: number;
  defaultSpawnY: number;
  accentColor: string;
  /** Optional edge auto-walk portal thresholds (x <= leftGateX or x >= rightGateX) */
  leftZone?: { target: TownZoneId; spawnX: number; spawnY: number };
  rightZone?: { target: TownZoneId; spawnX: number; spawnY: number };
}

export const TOWN_ZONES: Record<TownZoneId, TownZoneDef> = {
  inn: {
    id: 'inn',
    nameZh: '冒险家旅馆 · 安全屋',
    shortZh: '旅馆',
    subtitleZh: '共享仓库 · 外观试衣镜 · 史诗图鉴',
    bgKey: 'bg_town_inn',
    bgUrl: './assets/bg/town_inn_bg.webp',
    defaultSpawnX: 1180,
    defaultSpawnY: 770,
    accentColor: '#fbbf24',
    rightZone: { target: 'plaza', spawnX: 250, spawnY: 768 },
  },
  plaza: {
    id: 'plaza',
    nameZh: '安息镇 · 中央广场',
    shortZh: '广场',
    subtitleZh: '铁匠铺 · 炼金师 · 杂货铺 · 传送石',
    bgKey: 'bg_town',
    bgUrl: './assets/bg/town_bg.webp',
    defaultSpawnX: 950,
    defaultSpawnY: 768,
    accentColor: '#f59e0b',
    leftZone: { target: 'inn', spawnX: 1680, spawnY: 770 },
    rightZone: { target: 'harbor', spawnX: 250, spawnY: 775 },
  },
  dojo: {
    id: 'dojo',
    nameZh: '西区 · 英雄修炼道场',
    shortZh: '道场',
    subtitleZh: 'SP技能树 · 20秒修炼场 · 无尽深渊塔',
    bgKey: 'bg_town_dojo',
    bgUrl: './assets/bg/town_dojo_bg.webp',
    defaultSpawnX: 960,
    defaultSpawnY: 772,
    accentColor: '#38bdf8',
    rightZone: { target: 'plaza', spawnX: 700, spawnY: 690 },
  },
  harbor: {
    id: 'harbor',
    nameZh: '东区 · 暗月远征港口',
    shortZh: '港口',
    subtitleZh: '格子地下城 · 异界肉鸽 · 使徒团本飞空艇',
    bgKey: 'bg_town_harbor',
    bgUrl: './assets/bg/town_harbor_bg.webp',
    defaultSpawnX: 460,
    defaultSpawnY: 775,
    accentColor: '#c084fc',
    leftZone: { target: 'plaza', spawnX: 1680, spawnY: 768 },
  },
};

export const TOWN_ZONE_ORDER: TownZoneId[] = ['inn', 'plaza', 'dojo', 'harbor'];

export const TOWN_ZONE_ACTORS: TownActorDef[] = [
  // ======================== 1. 冒险家旅馆 (inn) ========================
  {
    id: 'chest',
    zone: 'inn',
    label: '◆ 账号共享储藏箱',
    sublabel: '64 格全角色互通仓库',
    chatter: '四职业角色共享此储藏箱，放心存神话装备！',
    bubbleBg: '#2b1d0eee',
    x: 520,
    y: 700,
    dotColor: '#fde047',
    ringColor: 0xfde047,
    labelOffsetY: -46,
  },
  {
    id: 'mirror_style',
    zone: 'inn',
    label: '◆ 天空套试衣镜',
    sublabel: '宠物 · 天空光翼 · 稀有称号',
    chatter: '照一照镜子，换上你的天空套光翼与萌宠！',
    bubbleBg: '#271738ee',
    x: 960,
    y: 668,
    dotColor: '#f472b6',
    ringColor: 0xf472b6,
    labelOffsetY: -64,
  },
  {
    id: 'codex_wall',
    zone: 'inn',
    label: '◆ 史诗图鉴墙',
    sublabel: '全账号收集永久加攻血',
    chatter: '每收集一件新星辉/神话装备，全账号战力飙升！',
    bubbleBg: '#1c2338ee',
    x: 1360,
    y: 682,
    dotColor: '#38bdf8',
    ringColor: 0x38bdf8,
    labelOffsetY: -56,
  },
  {
    id: 'gate_plaza_from_inn',
    zone: 'inn',
    label: '◆ 安息镇中央广场 →',
    sublabel: '推门走出旅馆',
    x: 1768,
    y: 775,
    dotColor: '#4ade80',
    ringColor: 0x4ade80,
    labelOffsetY: -40,
    targetZone: 'plaza',
    spawnX: 250,
    spawnY: 768,
  },

  // ======================== 2. 安息镇中央广场 (plaza) ========================
  {
    id: 'gate_inn',
    zone: 'plaza',
    label: '← ◆ 冒险家旅馆',
    sublabel: '共享仓库 · 天空套 · 图鉴',
    x: 205,
    y: 772,
    dotColor: '#fbbf24',
    ringColor: 0xfbbf24,
    labelOffsetY: -40,
    targetZone: 'inn',
    spawnX: 1660,
    spawnY: 770,
  },
  {
    id: 'bounty',
    zone: 'plaza',
    label: '◆ 悬赏委托板',
    sublabel: '领取赏金 · 每日目标',
    x: 345,
    y: 692,
    dotColor: '#fb7185',
    ringColor: 0xfb7185,
    labelOffsetY: -48,
  },
  {
    id: 'blacksmith',
    zone: 'plaza',
    label: '◆ 铁匠 · 铁砧',
    sublabel: '强化 · 附魔 · 无损继承',
    chatter: '这炉火，够劲！拿你的神兵来试试 +15！',
    bubbleBg: '#2b1912ee',
    x: 495,
    y: 716,
    spriteKey: 'npc_blacksmith',
    scale: 0.56,
    dotColor: '#f59e0b',
    ringColor: 0xf59e0b,
    labelOffsetY: -124,
  },
  {
    id: 'gate_dojo',
    zone: 'plaza',
    label: '↑ ◆ 英雄修炼道场',
    sublabel: 'SP技能树 · 20秒打桩 · 无尽塔',
    x: 720,
    y: 632,
    dotColor: '#38bdf8',
    ringColor: 0x38bdf8,
    labelOffsetY: -44,
    targetZone: 'dojo',
    spawnX: 960,
    spawnY: 785,
  },
  {
    id: 'alchemist',
    zone: 'plaza',
    label: '◆ 炼金师 · 澄月',
    sublabel: '星象与主线剧情',
    chatter: '嘘……听，你丢的那半条命，还在跳呢。',
    bubbleBg: '#2e163fee',
    x: 945,
    y: 636,
    spriteKey: 'npc_alchemist',
    scale: 0.56,
    dotColor: '#c084fc',
    ringColor: 0xc084fc,
    labelOffsetY: -116,
  },
  {
    id: 'teleport',
    zone: 'plaza',
    label: '◆ 传送石',
    sublabel: '回复状态 · 快捷传送',
    x: 1195,
    y: 646,
    dotColor: '#38bdf8',
    ringColor: 0x38bdf8,
    labelOffsetY: -98,
  },
  {
    id: 'merchant',
    zone: 'plaza',
    label: '◆ 杂货商 · 阿栗',
    sublabel: '红蓝药水补给',
    chatter: '又来赊账啊？哈哈，拿去，拿去吧。',
    bubbleBg: '#1c1816ee',
    x: 1470,
    y: 696,
    spriteKey: 'npc_merchant',
    scale: 0.56,
    dotColor: '#4ade80',
    ringColor: 0x4ade80,
    labelOffsetY: -116,
  },
  {
    id: 'gate_harbor',
    zone: 'plaza',
    label: '◆ 暗月远征港口 →',
    sublabel: '格子副本 · 肉鸽 · 使徒团本',
    x: 1756,
    y: 774,
    dotColor: '#c084fc',
    ringColor: 0xc084fc,
    labelOffsetY: -40,
    targetZone: 'harbor',
    spawnX: 250,
    spawnY: 775,
  },

  // ======================== 3. 西区 · 英雄修炼道场 (dojo) ========================
  {
    id: 'dojo_mentor',
    zone: 'dojo',
    label: '◆ 武道导师 · 苍刃',
    sublabel: 'SP 技能树 · 符文切换',
    chatter: '技能点满 Lv.5，连招柔化取消才能打出极限爆发！',
    bubbleBg: '#17253aee',
    x: 520,
    y: 694,
    spriteKey: 'npc_alchemist',
    scale: 0.56,
    dotColor: '#38bdf8',
    ringColor: 0x38bdf8,
    labelOffsetY: -116,
  },
  {
    id: 'portal_training',
    zone: 'dojo',
    label: '◆ 20 秒修炼场',
    sublabel: '泰坦打桩测秒伤 DPS',
    chatter: '测测你这套配装 20 秒能打多少秒伤！',
    bubbleBg: '#172830ee',
    x: 860,
    y: 656,
    dotColor: '#22d3ee',
    ringColor: 0x22d3ee,
    labelOffsetY: -56,
  },
  {
    id: 'portal_arena',
    zone: 'dojo',
    label: '⚔ AI 决斗场 · PKC 1v1',
    sublabel: '公平天平 · 蓝条保护 · 8阶排位冲武神',
    chatter: '敢不敢来 1v1 决斗场，和 5 职业 AI 拼走位与连招？',
    bubbleBg: '#3b111cee',
    x: 1170,
    y: 696,
    dotColor: '#f43f5e',
    ringColor: 0xf43f5e,
    labelOffsetY: -58,
  },
  {
    id: 'portal_tower',
    zone: 'dojo',
    label: '◆ 无尽深渊塔',
    sublabel: '逐层爬塔 · 神话装备爆率UP',
    chatter: '每爬一层强敌翻倍，但神话光柱唾手可得！',
    bubbleBg: '#2b153aee',
    x: 1460,
    y: 678,
    dotColor: '#a855f7',
    ringColor: 0xa855f7,
    labelOffsetY: -56,
  },
  {
    id: 'gate_plaza_from_dojo',
    zone: 'dojo',
    label: '◆ 返回中央广场 →',
    sublabel: '回到安息镇广场',
    x: 1760,
    y: 775,
    dotColor: '#fbbf24',
    ringColor: 0xfbbf24,
    labelOffsetY: -40,
    targetZone: 'plaza',
    spawnX: 720,
    spawnY: 690,
  },

  // ======================== 4. 东区 · 暗月远征港口 (harbor) ========================
  {
    id: 'gate_plaza_from_harbor',
    zone: 'harbor',
    label: '← ◆ 安息镇中央广场',
    sublabel: '返回安息镇商业区',
    x: 205,
    y: 775,
    dotColor: '#fbbf24',
    ringColor: 0xfbbf24,
    labelOffsetY: -40,
    targetZone: 'plaza',
    spawnX: 1660,
    spawnY: 768,
  },
  {
    id: 'portal_wilds',
    zone: 'harbor',
    label: '◆ 晨风原野（3×3 格子地下城）',
    sublabel: '多分支探索 · 宝箱/圣泉/隐藏深渊',
    chatter: '全新 3×3 DNF 格子地下城！清房开四向传送门！',
    bubbleBg: '#152d26ee',
    x: 560,
    y: 690,
    dotColor: '#4ade80',
    ringColor: 0x4ade80,
    labelOffsetY: -56,
  },
  {
    id: 'harbor_rift',
    zone: 'harbor',
    label: '◆ 异界肉鸽 · 星渊祭坛',
    sublabel: '5 关肉鸽 · 3 选 1 祝福与双流派共鸣',
    x: 920,
    y: 668,
    dotColor: '#f59e0b',
    ringColor: 0xf59e0b,
    labelOffsetY: -56,
  },
  {
    id: 'harbor_crypt',
    zone: 'harbor',
    label: '◆ 紫藤古墓 / 炽焰矿坑',
    sublabel: '亡灵圣骑 & 熔岩巨像秘境',
    x: 1270,
    y: 682,
    dotColor: '#ef4444',
    ringColor: 0xef4444,
    labelOffsetY: -56,
  },
  {
    id: 'harbor_raid',
    zone: 'harbor',
    label: '◆ 使徒团本飞空艇 · 试炼殿',
    sublabel: '虚空使徒 8 管血团本 / 暗月领主',
    x: 1630,
    y: 710,
    dotColor: '#c084fc',
    ringColor: 0xc084fc,
    labelOffsetY: -60,
  },
];

export function getTownActorsForZone(zone: TownZoneId): TownActorDef[] {
  return TOWN_ZONE_ACTORS.filter((a) => a.zone === zone);
}
