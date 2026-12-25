import { getArenaRank } from '../core/arena';
import type { DungeonUnlockState } from '../core/storyEngine';

export type AdventureTabId = 'dungeon' | 'endgame' | 'roguelike' | 'arena';

export interface AdventureHubSnapshot {
  combatPower: number;
  gold: number;
  apostleMarks: number;
  highestTowerFloor: number;
  highestRiftClear: number;
  pvpRating: number;
  pvpWins: number;
  pvpStreak: number;
  bestTraining20s: number;
  unlocks?: DungeonUnlockState;
  chapterTitle?: string;
}

export interface AdventureHubCallbacks {
  onSelectDungeon: (kind: 'wilds' | 'crypt' | 'volcano' | 'trials' | 'frost' | 'skycity') => void;
  onSelectRaid: () => void;
  onOpenRaidShop: () => void;
  onOpenTower: () => void;
  onOpenRift: () => void;
  onOpenArena: () => void;
  onEnterTraining: () => void;
}

interface HubCardDef {
  tab: AdventureTabId;
  unlockKey?: keyof DungeonUnlockState;
  bgSrc: string;
  badge: string;
  badgeColor: string;
  title: string;
  subtitle: string;
  rewardText: string;
  metaText: (s: AdventureHubSnapshot) => string;
  ctaText: string;
  accent: string;
  onClick: (cb: AdventureHubCallbacks) => void;
}

const HUB_TABS: Array<{ id: AdventureTabId; label: string }> = [
  { id: 'dungeon', label: '⚔ 常规地下城' },
  { id: 'endgame', label: '👑 团本与爬塔' },
  { id: 'roguelike', label: '🎲 异界肉鸽' },
  { id: 'arena', label: '🥊 竞技与修炼' },
];

const HUB_CARDS: HubCardDef[] = [
  // ---- ⚔ 常规地下城（6 张 3x3 格子图，按主线进度逐步解锁显示） ----
  {
    tab: 'dungeon',
    unlockKey: 'wilds',
    bgSrc: './assets/bg/wilds_bg.webp',
    badge: '入门 · 战力 160+',
    badgeColor: '#4ade80',
    title: '晨风原野',
    subtitle: '3×3 格子 · 黄金密室 · 翡翠圣泉 · 暗月先锋',
    rewardText: '星辉装备 / 晨曦石 / 翻牌',
    metaText: () => '普通 · 深渊 · 炼狱',
    ctaText: '进入',
    accent: '#22c55e',
    onClick: (cb) => cb.onSelectDungeon('wilds'),
  },
  {
    tab: 'dungeon',
    unlockKey: 'crypt',
    bgSrc: './assets/bg/crypt_bg.webp',
    badge: '进阶 · 战力 240+',
    badgeColor: '#c084fc',
    title: '紫藤古墓',
    subtitle: '领主：亡灵圣骑 · 瓦尔哈拉',
    rewardText: '传说防具 / 灵魂晶石 / 宝珠',
    metaText: () => '普通 · 深渊 · 炼狱',
    ctaText: '进入',
    accent: '#a855f7',
    onClick: (cb) => cb.onSelectDungeon('crypt'),
  },
  {
    tab: 'dungeon',
    unlockKey: 'volcano',
    bgSrc: './assets/bg/volcano_bg.webp',
    badge: '进阶 · 战力 300+',
    badgeColor: '#fb923c',
    title: '炽焰矿坑',
    subtitle: '领主：熔岩巨像 · 伊格尼斯',
    rewardText: '高阶武器 / 混沌核心 / 增幅',
    metaText: () => '普通 · 深渊 · 炼狱',
    ctaText: '进入',
    accent: '#f97316',
    onClick: (cb) => cb.onSelectDungeon('volcano'),
  },
  {
    tab: 'dungeon',
    unlockKey: 'trials',
    bgSrc: './assets/bg/sanctum_bg.webp',
    badge: '主线 · 战力 360+',
    badgeColor: '#f43f5e',
    title: '暗月试炼殿',
    subtitle: '领主：暗月领主 · 马拉科尔',
    rewardText: '星辉神装 / 符文石 / 金牌神话',
    metaText: () => '普通 · 深渊 · 炼狱',
    ctaText: '进入',
    accent: '#ef4444',
    onClick: (cb) => cb.onSelectDungeon('trials'),
  },
  {
    tab: 'dungeon',
    unlockKey: 'frost',
    bgSrc: './assets/bg/frost_bg.webp',
    badge: '高阶 · 战力 440+',
    badgeColor: '#38bdf8',
    title: '❄️ 霜月冰川',
    subtitle: '领主：霜月冰霜女皇（极寒领域）',
    rewardText: '冰霜神话套装 / 密宝库',
    metaText: () => '普通 · 深渊 · 炼狱',
    ctaText: '进入',
    accent: '#0ea5e9',
    onClick: (cb) => cb.onSelectDungeon('frost'),
  },
  {
    tab: 'dungeon',
    unlockKey: 'skycity',
    bgSrc: './assets/bg/skycity_bg.webp',
    badge: '巅峰 · 战力 520+',
    badgeColor: '#fde047',
    title: '☁️ 天界浮空城',
    subtitle: '领主：堕落炽天使（云端圣殿）',
    rewardText: '天界神话套装 / 君主称号',
    metaText: () => '全常规最高神话爆率',
    ctaText: '进入',
    accent: '#eab308',
    onClick: (cb) => cb.onSelectDungeon('skycity'),
  },

  // ---- 👑 团本与爬塔 ----
  {
    tab: 'endgame',
    unlockKey: 'raid',
    bgSrc: './assets/bg/raid_bg.webp',
    badge: '三阶段使徒攻坚',
    badgeColor: '#f43f5e',
    title: '♛ 虚空使徒圣殿',
    subtitle: '深渊柱 → 虚空能量球 → 8 管血安全区破防',
    rewardText: '使徒印记 / 使徒宝珠 / 专属称号',
    metaText: (s) => `持有使徒印记：${s.apostleMarks} 枚`,
    ctaText: '攻坚开团',
    accent: '#e11d48',
    onClick: (cb) => cb.onSelectRaid(),
  },
  {
    tab: 'endgame',
    unlockKey: 'raid',
    bgSrc: './assets/bg/treasury_bg.webp',
    badge: '保底毕业商店',
    badgeColor: '#facc15',
    title: '🛒 使徒团本商店',
    subtitle: '消耗使徒印记兑换本职业 +10 自选神话武器',
    rewardText: '零看脸保底毕业 · 印记永久通用',
    metaText: (s) => `印记 ${s.apostleMarks} 枚 · 金币 ${s.gold} G`,
    ctaText: '打开商店',
    accent: '#d97706',
    onClick: (cb) => cb.onOpenRaidShop(),
  },
  {
    tab: 'endgame',
    unlockKey: 'tower',
    bgSrc: './assets/bg/abyss_cathedral_bg.webp',
    badge: '5 大地图轮换爬塔',
    badgeColor: '#a855f7',
    title: '❖ 无尽深渊塔',
    subtitle: '逐层叠加词缀与深渊柱，冲击荣耀殿堂纪录',
    rewardText: '终极神话装备 / 混沌核心 / 征服称号',
    metaText: (s) => `历史最高：第 ${s.highestTowerFloor} 层`,
    ctaText: '开始爬塔',
    accent: '#9333ea',
    onClick: (cb) => cb.onOpenTower(),
  },

  // ---- 🎲 异界肉鸽 ----
  {
    tab: 'roguelike',
    unlockKey: 'rift',
    bgSrc: './assets/bg/abyss_cathedral_bg.webp',
    badge: '5 关构筑 · 双流派共鸣',
    badgeColor: '#f59e0b',
    title: '🎲 星渊轮回 · 异界肉鸽秘境',
    subtitle: '每关 3 选 1 异界祝福，集齐「雷霆 / 烈焰 / 寒冰 / 处决」激活超强双流派共鸣！',
    rewardText: '全通必爆双星辉/神话装 + 1280 G + 混沌核心×4 + 翻牌',
    metaText: (s) => `历史全通：${s.highestRiftClear} 次 · 支持 1 次免费重随`,
    ctaText: '开启星渊轮回',
    accent: '#f59e0b',
    onClick: (cb) => cb.onOpenRift(),
  },

  // ---- 🥊 竞技与修炼 ----
  {
    tab: 'arena',
    unlockKey: 'arena',
    bgSrc: './assets/bg/town_dojo_bg.webp',
    badge: '公平天平 · 8 阶排位',
    badgeColor: '#f43f5e',
    title: '⚔ AI 决斗场 · PKC 1v1',
    subtitle: '禁药水 · 蓝条保护 · 90 秒与 5 职业 AI 拼走位连招',
    rewardText: '排位晋升 / 金币 / 晨曦石 / 符文石',
    metaText: (s) => {
      const r = getArenaRank(s.pvpRating);
      return `${r.badge} ${r.nameZh} (${s.pvpRating}分) · ${s.pvpWins}胜 · ${s.pvpStreak}连胜`;
    },
    ctaText: '进入 PKC',
    accent: '#ef4444',
    onClick: (cb) => cb.onOpenArena(),
  },
  {
    tab: 'arena',
    bgSrc: './assets/bg/sanctum_bg.webp',
    badge: '免费试放二觉',
    badgeColor: '#22d3ee',
    title: '🎯 20 秒修炼场打桩',
    subtitle: '泰坦打桩沙袋永不死亡，实时统计秒伤 DPS 与技能占比',
    rewardText: '自动刷新荣耀殿堂 20 秒打桩最高纪录',
    metaText: (s) =>
      s.bestTraining20s > 0
        ? `账号最高 20s 总伤：${s.bestTraining20s.toLocaleString()}`
        : '尚未留下打桩纪录，快去测试配装！',
    ctaText: '开始打桩',
    accent: '#06b6d4',
    onClick: (cb) => cb.onEnterTraining(),
  },
];

export class AdventureHubOverlayController {
  public isOpen = false;
  private activeTab: AdventureTabId = 'dungeon';
  private cb: AdventureHubCallbacks | null = null;
  private snapshot: AdventureHubSnapshot | null = null;
  private bound = false;

  private backdrop = document.getElementById('adventure-hub-backdrop');
  private tabsWrap = document.getElementById('adventure-hub-tabs');
  private gridWrap = document.getElementById('adventure-hub-grid');
  private statusWrap = document.getElementById('adventure-hub-status');

  bind(cb: AdventureHubCallbacks): void {
    this.cb = cb;
    if (this.bound) return;
    this.bound = true;

    document.getElementById('btn-close-adventure-hub')?.addEventListener('click', () => this.close());
    this.backdrop?.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });
  }

  open(snapshot: AdventureHubSnapshot, initialTab?: AdventureTabId): void {
    this.snapshot = snapshot;
    if (initialTab) this.activeTab = initialTab;
    this.isOpen = true;
    this.backdrop?.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.isOpen = false;
    this.backdrop?.classList.add('hidden');
  }

  private render(): void {
    const snap = this.snapshot;
    if (!snap || !this.tabsWrap || !this.gridWrap) return;

    if (this.statusWrap) {
      this.statusWrap.innerHTML =
        `<span>当前战力 <strong>${snap.combatPower}</strong></span>` +
        `<span>金币 <strong>${snap.gold} G</strong></span>` +
        `<span>使徒印记 <strong>${snap.apostleMarks}</strong></span>`;
    }

    const isUnlocked = (c: HubCardDef) => !c.unlockKey || !snap.unlocks || Boolean(snap.unlocks[c.unlockKey]);
    const visibleAll = HUB_CARDS.filter(isUnlocked);
    const visibleTabs = HUB_TABS.filter((t) => visibleAll.some((c) => c.tab === t.id) || t.id === 'dungeon');
    if (!visibleTabs.some((t) => t.id === this.activeTab)) {
      this.activeTab = visibleTabs[0]?.id ?? 'arena';
    }

    this.tabsWrap.innerHTML = visibleTabs
      .map((t) => {
        const cnt = visibleAll.filter((c) => c.tab === t.id).length;
        return `<button type="button" class="hub-tab-btn${t.id === this.activeTab ? ' active' : ''}" data-hub-tab="${t.id}">${t.label} (${cnt})</button>`;
      })
      .join('');

    this.tabsWrap.querySelectorAll<HTMLButtonElement>('[data-hub-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.hubTab as AdventureTabId;
        if (next) {
          this.activeTab = next;
          this.render();
        }
      });
    });

    const cards = visibleAll.filter((c) => c.tab === this.activeTab);
    if (cards.length === 0) {
      this.gridWrap.className = 'adventure-hub-grid cols-1';
      this.gridWrap.innerHTML = `
        <div class="hub-card" style="--hub-accent:#fbbf24;cursor:default;">
          <div class="hub-card-body" style="padding:26px;text-align:center;gap:10px;">
            <div class="hub-card-title" style="position:static;font-size:18px;color:#fde68a;">✦ 当前尚未解锁野外秘境</div>
            <div class="hub-card-sub" style="font-size:13.5px;color:#e2e8f0;">请先在安息镇广场与【炼金师·澄月】及【铁匠·铁砧】对话推进主线剧情，后续秘境将随剧情推进逐章现身！</div>
            <div class="hub-card-reward">💡 可先切到「🥊 竞技与修炼」进修炼场试手，或在右上角「设置」勾选【测试模式：解锁全部副本】体验全部地图</div>
          </div>
        </div>`;
      return;
    }

    this.gridWrap.className = `adventure-hub-grid cols-${cards.length === 1 ? 1 : cards.length === 2 ? 2 : 3}`;
    this.gridWrap.innerHTML = cards
      .map(
        (c, idx) => `
        <div class="hub-card" data-hub-card="${idx}" style="--hub-accent:${c.accent}">
          <div class="hub-card-banner">
            <img src="${c.bgSrc}" alt="${c.title}" loading="lazy" />
            <div class="hub-card-banner-scrim"></div>
            <span class="hub-card-badge" style="color:${c.badgeColor};border-color:${c.badgeColor}88">${c.badge}</span>
            <div class="hub-card-title">${c.title}</div>
          </div>
          <div class="hub-card-body">
            <div class="hub-card-sub">${c.subtitle}</div>
            <div class="hub-card-reward">✦ ${c.rewardText}</div>
            <div class="hub-card-foot">
              <span class="hub-card-meta">${c.metaText(snap)}</span>
              <button type="button" class="hub-card-cta">${c.ctaText} →</button>
            </div>
          </div>
        </div>`,
      )
      .join('');

    this.gridWrap.querySelectorAll<HTMLElement>('[data-hub-card]').forEach((cardEl) => {
      cardEl.addEventListener('click', () => {
        const idx = Number(cardEl.dataset.hubCard);
        const card = cards[idx];
        if (!card || !this.cb) return;
        this.close();
        card.onClick(this.cb);
      });
    });
  }
}

export const adventureHubOverlay = new AdventureHubOverlayController();
