import { CLASS_META } from '../core/rpg';
import type { GridMinimapCellView } from '../core/dungeonMap';
import type { TownZoneId } from '../core/townZones';
import type { HeroClassId } from '../core/types';
import type { DpsSummary } from './systems/DpsTracker';

export interface DialogueChoice {
  label: string;
  primary?: boolean;
  onSelect: () => void;
}

export interface DialoguePayload {
  speaker: string;
  portraitSrc: string;
  text: string;
  choices: DialogueChoice[];
}

export interface MinimapDot {
  nx: number; // 0..1
  ny: number; // 0..1
  color: string;
  radius: number;
}

export interface HudViewModel {
  screen: 'title' | 'town' | 'dungeon' | 'victory' | 'defeat';
  heroClass: HeroClassId;
  locationZh: string;
  chapterTitle: string;
  chapterObj: string;
  chapterHint: string;
  level: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  hpPotions: number;
  mpPotions: number;
  gold: number;
  weaponPlus: number;
  combatPower: number;
  bagCount: number;
  statPoints: number;
  claimableBounties: number;
  expPct: number;
  hasSave: boolean;
  saveSummary: string;
  hitCount: number;
  maxCombo: number;
  score: number;
  kills: number;
  elapsedSec: number;
  grade: string;
  cooldowns: { s1: number; s2: number; s3: number; s4: number; s5?: number };
  neoUnlocked?: boolean;
  shakeOn: boolean;
  muted: boolean;
  gamepadConnected?: boolean;
  dpsSummary?: DpsSummary | null;
  showLiveDps?: boolean;
  minimapDots: MinimapDot[];
  townZone?: TownZoneId;
  gridCells?: GridMinimapCellView[] | null;
  boss: {
    nameZh: string;
    hp: number;
    maxHp: number;
    hpBars: number;
    armor: number;
    maxArmor: number;
    enraged: boolean;
  } | null;
}

export interface HudCallbacks {
  onStartOrContinue: () => void;
  onResetSave: () => void;
  onReturnTown: () => void;
  onOpenCharHall: () => void;
  onOpenSettings: () => void;
  onToggleShake: () => void;
  onToggleMute: () => void;
  onToggleControlScheme?: () => void;
  onBasicAttack: () => void;
  onTriggerSkill: (slot: 1 | 2 | 3 | 4 | 5) => void;
  onUsePotion: (kind: 'hp' | 'mp') => void;
  onOpenPanel: (panel: 'inventory' | 'blacksmith' | 'bounty') => void;
  onOpenTower: () => void;
  onOpenRift: () => void;
  onOpenAdventureHub?: () => void;
  onOpenChronicle?: () => void;
  onResetTrainingDps?: () => void;
  onTravelTownZone?: (zone: TownZoneId) => void;
  onSelectClass: (cls: HeroClassId) => void;
}

const BOSS_BAR_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#a855f7'];

export class HudOverlayController {
  private questBox = document.getElementById('hud-quest')!;
  private questTitle = document.getElementById('quest-title')!;
  private questObj = document.getElementById('quest-obj')!;
  private questHint = document.getElementById('quest-hint')!;

  private bossBox = document.getElementById('hud-boss')!;
  private bossName = document.getElementById('boss-name')!;
  private bossBarsCount = document.getElementById('boss-bars-count')!;
  private bossHpUnder = document.getElementById('boss-hp-under')!;
  private bossHpTop = document.getElementById('boss-hp-top')!;
  private bossArmorFill = document.getElementById('boss-armor-fill')!;

  private minimapWrap = document.getElementById('hud-minimap-wrap')!;
  private minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
  private minimapCtx = this.minimapCanvas.getContext('2d')!;
  private locationPlate = document.getElementById('location-plate')!;
  private townZoneBar = document.getElementById('town-zone-bar');
  private btnTown = document.getElementById('btn-town')!;
  private btnCharHall = document.getElementById('btn-char-hall')!;
  private btnSettings = document.getElementById('btn-settings')!;
  private btnAdventure = document.getElementById('btn-adventure');
  private btnRift = document.getElementById('btn-rift');
  private btnTower = document.getElementById('btn-tower');
  private btnBounty = document.getElementById('btn-bounty')!;
  private bountyMiniDot = document.getElementById('bounty-mini-dot')!;
  private btnMute = document.getElementById('btn-mute');
  private btnShake = document.getElementById('btn-shake');
  private btnScheme = document.getElementById('btn-scheme');
  private gamepadPill = document.getElementById('gamepad-pill')!;
  private dpsPanel = document.getElementById('hud-dps-panel')!;
  private dpsHeadTitle = document.getElementById('dps-head-title')!;
  private dpsResetBtn = document.getElementById('dps-reset-btn')!;
  private dpsMetrics = document.getElementById('dps-metrics')!;
  private dpsBarsList = document.getElementById('dps-bars-list')!;

  private comboBox = document.getElementById('hud-combo')!;
  private comboNum = document.getElementById('combo-num')!;
  private comboRank = document.getElementById('combo-rank')!;

  private bannerEl = document.getElementById('stage-banner')!;
  private bannerTimeout: number | null = null;

  private cutinEl = document.getElementById('awakening-cutin')!;
  private cutinPortraitImg = document.getElementById('cutin-portrait-img') as HTMLImageElement;
  private cutinKicker = document.getElementById('cutin-kicker')!;
  private cutinTitle = document.getElementById('cutin-title')!;
  private cutinTimeout: number | null = null;

  private bottomBar = document.getElementById('hud-bottom')!;
  private heroPortraitImg = document.getElementById('hero-portrait-img') as HTMLImageElement;
  private heroLevelBadge = document.getElementById('hero-level-badge')!;
  private hpFill = document.getElementById('hp-fill')!;
  private hpLabel = document.getElementById('hp-label')!;
  private mpFill = document.getElementById('mp-fill')!;
  private mpLabel = document.getElementById('mp-label')!;
  private hpPotionCount = document.getElementById('hp-potion-count')!;
  private mpPotionCount = document.getElementById('mp-potion-count')!;
  private statWeapon = document.getElementById('stat-weapon')!;
  private bagBadgeCount = document.getElementById('bag-badge-count')!;
  private statPtsBadge = document.getElementById('stat-pts-badge')!;
  private statGold = document.getElementById('stat-gold')!;
  private statExp = document.getElementById('stat-exp')!;
  private cdEls = [
    document.getElementById('cd-1')!,
    document.getElementById('cd-2')!,
    document.getElementById('cd-3')!,
    document.getElementById('cd-4')!,
    document.getElementById('cd-5')!,
  ];
  private neoBtn = document.getElementById('btn-skill-neo')!;

  private dlgModal = document.getElementById('dialogue-modal')!;
  private dlgPortrait = document.getElementById('dlg-portrait') as HTMLImageElement;
  private dlgSpeaker = document.getElementById('dlg-speaker')!;
  private dlgText = document.getElementById('dlg-text')!;
  private dlgActions = document.getElementById('dlg-actions')!;

  private fullOverlay = document.getElementById('full-overlay')!;
  private overlayTitle = document.getElementById('overlay-title')!;
  private overlayDesc = document.getElementById('overlay-desc')!;
  private overlayCta = document.getElementById('overlay-cta')!;
  private overlayReset = document.getElementById('overlay-reset')!;
  private stageFrame = document.getElementById('stage-frame')!;
  private hudLayer = document.getElementById('hud-layer')!;

  public dialogueOpen = false;
  private bound = false;

  private syncHudScale(): void {
    const w = this.stageFrame.clientWidth;
    if (w > 0) {
      this.hudLayer.style.transform = `scale(${w / 1280})`;
    }
  }

  bind(cb: HudCallbacks): void {
    if (this.bound) return;
    this.bound = true;
    this.syncHudScale();
    const ro = new ResizeObserver(() => this.syncHudScale());
    ro.observe(this.stageFrame);
    window.addEventListener('resize', () => this.syncHudScale());
    this.overlayCta.addEventListener('click', () => cb.onStartOrContinue());
    this.overlayReset.addEventListener('click', () => cb.onResetSave());
    this.btnTown.addEventListener('click', () => cb.onReturnTown());
    this.btnCharHall.addEventListener('click', () => cb.onOpenCharHall());
    this.btnSettings.addEventListener('click', () => cb.onOpenSettings());
    this.btnAdventure?.addEventListener('click', () => cb.onOpenAdventureHub?.());
    this.btnRift?.addEventListener('click', () => cb.onOpenRift());
    this.btnTower?.addEventListener('click', () => cb.onOpenTower());
    document.getElementById('btn-story-chronicle')?.addEventListener('click', () => cb.onOpenChronicle?.());
    this.btnBounty.addEventListener('click', () => cb.onOpenPanel('bounty'));
    this.btnMute?.addEventListener('click', () => cb.onToggleMute());
    this.btnShake?.addEventListener('click', () => cb.onToggleShake());
    this.btnScheme?.addEventListener('click', () => cb.onToggleControlScheme?.());
    this.dpsResetBtn?.addEventListener('click', () => cb.onResetTrainingDps?.());

    document.getElementById('btn-basic-atk')?.addEventListener('click', () => cb.onBasicAttack());
    document.querySelectorAll<HTMLButtonElement>('[data-skill]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = Number(btn.dataset.skill) as 1 | 2 | 3 | 4 | 5;
        cb.onTriggerSkill(slot);
      });
    });
    document.querySelectorAll<HTMLButtonElement>('[data-potion]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.potion as 'hp' | 'mp';
        cb.onUsePotion(kind);
      });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-town-zone]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const z = btn.dataset.townZone as TownZoneId;
        if (z) cb.onTravelTownZone?.(z);
      });
    });

    document.getElementById('btn-open-char')?.addEventListener('click', () => cb.onOpenPanel('inventory'));
    document.getElementById('btn-open-bag')?.addEventListener('click', () => cb.onOpenPanel('inventory'));
    document.getElementById('btn-open-smith')?.addEventListener('click', () => cb.onOpenPanel('blacksmith'));
  }

  showBanner(text: string): void {
    this.bannerEl.textContent = text;
    this.bannerEl.classList.remove('hidden');
    if (this.bannerTimeout !== null) {
      window.clearTimeout(this.bannerTimeout);
    }
    this.bannerTimeout = window.setTimeout(() => {
      this.bannerEl.classList.add('hidden');
      this.bannerTimeout = null;
    }, 2600);
  }

  triggerAwakeningCutIn(heroClass: HeroClassId, titleZh: string, subtitleZh: string, isNeo = false): void {
    const meta = CLASS_META[heroClass];
    this.cutinPortraitImg.src = meta.portraitSrc;
    this.cutinKicker.textContent = subtitleZh;
    this.cutinTitle.textContent = titleZh;
    this.cutinEl.classList.remove('hidden', 'theme-knight', 'theme-mage', 'theme-assassin', 'theme-blade', 'theme-gunner', 'theme-neo');
    // Force reflow so rapid re-casts replay the sweep animation cleanly
    void this.cutinEl.offsetWidth;
    this.cutinEl.classList.add(isNeo ? 'theme-neo' : `theme-${heroClass}`);
    if (this.cutinTimeout !== null) {
      window.clearTimeout(this.cutinTimeout);
    }
    this.cutinTimeout = window.setTimeout(() => {
      this.cutinEl.classList.add('hidden');
      this.cutinTimeout = null;
    }, 930);
  }

  openDialogue(payload: DialoguePayload): void {
    this.dialogueOpen = true;
    this.dlgPortrait.src = payload.portraitSrc;
    this.dlgSpeaker.textContent = payload.speaker;
    this.dlgText.textContent = payload.text;
    this.dlgActions.innerHTML = '';
    for (const ch of payload.choices) {
      const btn = document.createElement('button');
      btn.className = ch.primary ? 'dlg-btn primary' : 'dlg-btn';
      btn.textContent = ch.label;
      btn.addEventListener('click', () => ch.onSelect());
      this.dlgActions.appendChild(btn);
    }
    this.dlgModal.classList.remove('hidden');
  }

  applyControlScheme(scheme: 'wasd' | 'dnf'): void {
    const isDnf = scheme === 'dnf';
    const atkKey = document.querySelector('#btn-basic-atk .slot-key');
    if (atkKey) atkKey.textContent = isDnf ? 'X' : 'J';
    const atkBtn = document.getElementById('btn-basic-atk');
    if (atkBtn) {
      atkBtn.title = isDnf
        ? 'X / 鼠标左键 平A三连（按住连砍） · Z 上挑'
        : 'J / 鼠标左键 平A三连（按住连砍） · K 上挑';
    }
    const skillLabels = isDnf ? ['A', 'S', 'D', 'F', 'G'] : ['U', 'I', 'O', 'L', 'P'];
    document.querySelectorAll<HTMLButtonElement>('[data-skill]').forEach((btn, idx) => {
      const keyEl = btn.querySelector('.slot-key');
      if (keyEl && skillLabels[idx]) keyEl.textContent = skillLabels[idx];
    });
    const hpKey = document.querySelector('[data-potion="hp"] .slot-key');
    const mpKey = document.querySelector('[data-potion="mp"] .slot-key');
    if (hpKey) hpKey.textContent = isDnf ? '1' : 'Q';
    if (mpKey) mpKey.textContent = isDnf ? '2' : 'E';
    if (this.btnScheme) {
      this.btnScheme.textContent = isDnf ? '键位:DNF' : '键位:WASD';
      this.btnScheme.title = isDnf
        ? '当前：经典 DNF（↑↓←→移动 · Z上挑 · X平A · C跳 · A/S/D/F/G技能），点击切换 WASD'
        : '当前：街机 WASD（WASD移动 · J平A · K上挑 · U/I/O/L/P技能），点击切换 DNF';
    }
  }

  closeDialogue(): void {
    this.dialogueOpen = false;
    this.dlgModal.classList.add('hidden');
  }

  render(vm: HudViewModel): void {
    const inWorld = vm.screen === 'town' || vm.screen === 'dungeon';
    this.questBox.classList.toggle('hidden', !inWorld);
    this.minimapWrap.classList.toggle('hidden', !inWorld);
    this.bottomBar.classList.toggle('hidden', !inWorld);
    this.btnTown.classList.toggle('hidden', vm.screen !== 'dungeon');
    this.btnCharHall.classList.toggle('hidden', vm.screen !== 'town');
    this.btnAdventure?.classList.toggle('hidden', vm.screen !== 'town');
    this.btnRift?.classList.toggle('hidden', vm.screen !== 'town');
    this.btnTower?.classList.toggle('hidden', vm.screen !== 'town');
    if (this.townZoneBar) {
      this.townZoneBar.classList.toggle('hidden', vm.screen !== 'town');
      if (vm.screen === 'town' && vm.townZone) {
        this.townZoneBar.querySelectorAll<HTMLButtonElement>('[data-town-zone]').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.townZone === vm.townZone);
        });
      }
    }

    const cMeta = CLASS_META[vm.heroClass];
    if (!this.heroPortraitImg.src.endsWith(cMeta.portraitSrc.replace('./', ''))) {
      this.heroPortraitImg.src = cMeta.portraitSrc;
    }
    const skillBtns = document.querySelectorAll<HTMLButtonElement>('[data-skill]');
    const skillTitles = [cMeta.skills.s1, cMeta.skills.s2, cMeta.skills.s3, cMeta.skills.s4];
    skillBtns.forEach((btn, i) => {
      if (skillTitles[i]) btn.title = skillTitles[i];
      const img = btn.querySelector('img');
      const iconKey = cMeta.skillIcons[i];
      if (img && iconKey) {
        const target = `./assets/icons/${iconKey}.png`;
        if (!img.src.endsWith(`assets/icons/${iconKey}.png`)) {
          img.src = target;
          img.alt = skillTitles[i] ?? '';
        }
      }
    });

    // Also swap C / I / B bottom shortcut icons for all 3 classes (Knight / Mage / Assassin!)
    const menuIconMap: [string, string][] =
      vm.heroClass === 'mage'
        ? [
            ['btn-basic-atk', 'equip_mage_weapon'],
            ['btn-open-char', 'equip_mage_helmet'],
            ['btn-open-bag', 'equip_mage_armor'],
            ['btn-open-smith', 'equip_mage_weapon'],
          ]
        : vm.heroClass === 'gunner'
          ? [
              ['btn-basic-atk', 'equip_gunner_weapon'],
              ['btn-open-char', 'equip_gunner_helmet'],
              ['btn-open-bag', 'equip_gunner_armor'],
              ['btn-open-smith', 'equip_gunner_weapon'],
            ]
        : vm.heroClass === 'blade'
          ? [
              ['btn-basic-atk', 'equip_blade_weapon'],
              ['btn-open-char', 'equip_blade_helmet'],
              ['btn-open-bag', 'equip_blade_armor'],
              ['btn-open-smith', 'equip_blade_weapon'],
            ]
          : vm.heroClass === 'assassin'
            ? [
                ['btn-basic-atk', 'equip_assassin_weapon'],
                ['btn-open-char', 'equip_assassin_helmet'],
                ['btn-open-bag', 'equip_assassin_armor'],
                ['btn-open-smith', 'equip_assassin_weapon'],
              ]
          : [
              ['btn-basic-atk', 'equip_weapon'],
              ['btn-open-char', 'equip_helmet'],
              ['btn-open-bag', 'equip_armor'],
              ['btn-open-smith', 'equip_weapon'],
            ];
    for (const [btnId, iconKey] of menuIconMap) {
      const img = document.querySelector<HTMLImageElement>(`#${btnId} img`);
      if (img && !img.src.endsWith(`assets/icons/${iconKey}.png`)) {
        img.src = `./assets/icons/${iconKey}.png`;
      }
    }

    this.questTitle.textContent = vm.chapterTitle;
    this.questObj.textContent = vm.chapterObj;
    this.questHint.textContent = vm.chapterHint;
    this.locationPlate.textContent = vm.locationZh;
    if (this.btnMute) this.btnMute.textContent = vm.muted ? '音效:关' : '音效:开';
    if (this.btnShake) this.btnShake.textContent = vm.shakeOn ? '震动:开' : '震动:关';
    this.gamepadPill?.classList.toggle('hidden', !vm.gamepadConnected);

    // Live DPS & Skill Breakdown Panel (Training Room or active combat)
    if (vm.screen === 'dungeon' && vm.showLiveDps && vm.dpsSummary) {
      const ds = vm.dpsSummary;
      this.dpsPanel.classList.remove('hidden');
      this.dpsHeadTitle.textContent = ds.trainingFinished
        ? '🏆 20秒打桩结算'
        : ds.trainingActive
          ? `🎯 20秒打桩 · ${ds.trainingRemainingSec.toFixed(1)}s`
          : '🎯 20秒打桩 · 攻击开测';
      this.dpsMetrics.textContent = `总伤 ${ds.totalDamage.toLocaleString()} · 秒伤 ${ds.dps.toLocaleString()}/s`;
      this.dpsBarsList.innerHTML = ds.rows
        .slice(0, 5)
        .map(
          (r) => `<div class="dps-row">
            <div class="dps-row-top"><span>${r.labelZh}</span><span>${r.pct}% (${r.damage.toLocaleString()})</span></div>
            <div class="dps-bar-track"><div class="dps-bar-fill" style="width:${Math.max(4, r.pct)}%"></div></div>
          </div>`,
        )
        .join('');
    } else {
      this.dpsPanel.classList.add('hidden');
    }

    this.heroLevelBadge.textContent = `${vm.level} 级`;
    this.hpFill.style.width = `${Math.max(0, Math.min(100, (vm.hp / Math.max(1, vm.maxHp)) * 100))}%`;
    this.hpLabel.textContent = `${vm.hp} / ${vm.maxHp}`;
    this.mpFill.style.width = `${Math.max(0, Math.min(100, (vm.mp / Math.max(1, vm.maxMp)) * 100))}%`;
    this.mpLabel.textContent = `${vm.mp} / ${vm.maxMp}`;
    this.hpPotionCount.textContent = String(vm.hpPotions);
    this.mpPotionCount.textContent = String(vm.mpPotions);
    this.statWeapon.textContent = String(vm.combatPower);
    this.bagBadgeCount.textContent = String(vm.bagCount);
    this.statPtsBadge.textContent = `+${vm.statPoints}`;
    this.statPtsBadge.classList.toggle('hidden', vm.statPoints <= 0);
    this.bountyMiniDot.textContent = String(vm.claimableBounties);
    this.bountyMiniDot.classList.toggle('hidden', vm.claimableBounties <= 0);
    this.statGold.textContent = `${vm.gold} G`;
    this.statExp.textContent = `${vm.expPct}%`;

    const cds = [vm.cooldowns.s1, vm.cooldowns.s2, vm.cooldowns.s3, vm.cooldowns.s4, vm.cooldowns.s5 ?? 0];
    cds.forEach((v, i) => {
      if (this.cdEls[i]) this.cdEls[i].textContent = v > 0.05 ? v.toFixed(1) : '';
    });
    if (this.neoBtn) {
      const unlocked = Boolean(vm.neoUnlocked);
      this.neoBtn.classList.toggle('neo-locked', !unlocked);
      this.neoBtn.title = unlocked
        ? 'O 二觉·终焉真觉醒（已解锁！消耗 50 MP）'
        : 'O 二觉·终焉真觉醒（达到 Lv.20 或进入修炼场立即解锁）';
    }

    // Boss Multi-Bar
    if (vm.boss && vm.screen === 'dungeon') {
      const b = vm.boss;
      const perBar = b.maxHp / b.hpBars;
      const remBars = Math.max(1, Math.ceil(b.hp / perBar));
      const curPct = (((b.hp - 0.0001) % perBar) / perBar) * 100;
      this.bossBox.classList.remove('hidden');
      this.bossName.textContent = b.enraged ? `🔥 ${b.nameZh} [狂暴]` : b.nameZh;
      this.bossBarsCount.textContent = `×${remBars}`;
      this.bossHpUnder.style.background =
        remBars > 1 ? BOSS_BAR_COLORS[(remBars - 2) % BOSS_BAR_COLORS.length] : '#230b14';
      this.bossHpTop.style.background = BOSS_BAR_COLORS[(remBars - 1) % BOSS_BAR_COLORS.length];
      this.bossHpTop.style.width = `${Math.max(0, Math.min(100, curPct))}%`;
      this.bossArmorFill.style.width = `${Math.max(0, Math.min(100, (b.armor / Math.max(1, b.maxArmor)) * 100))}%`;
    } else {
      this.bossBox.classList.add('hidden');
    }

    // Combo
    if (vm.screen === 'dungeon' && vm.hitCount >= 2) {
      this.comboBox.classList.remove('hidden');
      this.comboNum.textContent = String(vm.hitCount);
      this.comboRank.textContent =
        vm.hitCount >= 18 ? 'SSS COMBO!' : vm.hitCount >= 10 ? 'GREAT HIT!' : 'HIT COMBO!';
    } else {
      this.comboBox.classList.add('hidden');
    }

    // Compass Minimap (switches to DNF 3x3 grid minimap inside branching dungeons!)
    if (vm.screen === 'town' || vm.screen === 'dungeon') {
      if (vm.screen === 'dungeon' && vm.gridCells && vm.gridCells.length > 0) {
        this.drawGridMinimap(vm.gridCells);
      } else {
        this.drawMinimap(vm.screen, vm.minimapDots);
      }
    }

    // Full-screen overlay (Title / Victory / Defeat) — stay hidden while Character Select Hall is open!
    const charHallOpen = !document.getElementById('char-select-overlay')?.classList.contains('hidden');
    if (charHallOpen) {
      this.fullOverlay.classList.add('hidden');
    } else if (vm.screen === 'title') {
      this.fullOverlay.classList.remove('hidden');
      this.overlayTitle.textContent = '安息镇物语 · 裂空圣剑';
      this.overlayCta.textContent = vm.hasSave ? `继续冒险（${vm.saveSummary}）` : '踏入安息镇';
      this.overlayReset.classList.toggle('hidden', !vm.hasSave);
    } else if (vm.screen === 'victory') {
      this.fullOverlay.classList.remove('hidden');
      this.overlayReset.classList.add('hidden');
      this.overlayTitle.textContent = `讨伐凯旋 · 评价 【 ${vm.grade} 】`;
      const dpsRowsHtml =
        vm.dpsSummary && vm.dpsSummary.rows.length > 0
          ? `<br/><div style="margin-top:8px;font-size:12px;color:#cbd5e1"><strong>⚔ 本局技能伤害占比（秒伤 ${vm.dpsSummary.dps.toLocaleString()}/s）：</strong><br/>` +
            vm.dpsSummary.rows
              .slice(0, 4)
              .map((r) => `${r.labelZh}：<strong>${r.pct}%</strong> (${r.damage.toLocaleString()})`)
              .join('　|　') +
            `</div>`
          : '';
      this.overlayDesc.innerHTML =
        `裂隙领主已被彻底净化，安息镇重迎黎明！<br/><br/>` +
        `总积分：<strong>${vm.score}</strong>　　最高连击：<strong>${vm.maxCombo} HIT</strong><br/>` +
        `持有金币：<strong>${vm.gold} G</strong>　　当前战力：<strong>${vm.combatPower}</strong>` +
        dpsRowsHtml;
      this.overlayCta.textContent = '凯旋返回安息镇';
    } else if (vm.screen === 'defeat') {
      this.fullOverlay.classList.remove('hidden');
      this.overlayReset.classList.add('hidden');
      this.overlayTitle.textContent = '重伤撤退至安息镇…';
      this.overlayDesc.innerHTML =
        `你在与裂隙魔物的激战中力竭倒下，澄月用传送石将你救回了安息镇。<br/><br/>` +
        `提示：按 <strong>1/2</strong>（或 Q/W）喝红蓝药水，按 <strong>S</strong> 开启护盾/霸体，找铁匠·铁砧强化武器后再战！`;
      this.overlayCta.textContent = '返回安息镇休整';
    } else {
      this.fullOverlay.classList.add('hidden');
    }
  }

  private drawMinimap(mode: 'town' | 'dungeon', dots: MinimapDot[]): void {
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Warm parchment/stone map base
    ctx.fillStyle = mode === 'town' ? '#4a3a2d' : '#2a2234';
    ctx.fillRect(0, 0, w, h);

    // Subtle roads / compass crosshairs
    ctx.fillStyle = mode === 'town' ? '#6d5845' : '#433654';
    ctx.fillRect(0, h * 0.48, w, h * 0.34);
    ctx.strokeStyle = 'rgba(235, 195, 115, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    for (const d of dots) {
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(d.nx * w, d.ny * h, d.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#120a08';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  private drawGridMinimap(cells: GridMinimapCellView[]): void {
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Deep slate DNF minimap backdrop
    ctx.fillStyle = '#14111d';
    ctx.fillRect(0, 0, w, h);

    const pad = 16;
    const step = (w - pad * 2) / 3;
    const box = step - 7;

    const cellCenter = (c: number, r: number) => ({
      cx: pad + c * step + step / 2,
      cy: pad + r * step + step / 2,
    });

    // 1. Draw connecting corridors between discovered cells
    ctx.strokeStyle = 'rgba(226, 198, 134, 0.55)';
    ctx.lineWidth = 3;
    for (const cell of cells) {
      if (!cell.discovered) continue;
      const { cx, cy } = cellCenter(cell.col, cell.row);
      if (cell.exits.E) {
        const nb = cells.find((x) => x.col === cell.col + 1 && x.row === cell.row);
        if (nb && nb.discovered) {
          const { cx: nx, cy: ny } = cellCenter(nb.col, nb.row);
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(nx, ny);
          ctx.stroke();
        }
      }
      if (cell.exits.S) {
        const nb = cells.find((x) => x.col === cell.col && x.row === cell.row + 1);
        if (nb && nb.discovered) {
          const { cx: nx, cy: ny } = cellCenter(nb.col, nb.row);
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(nx, ny);
          ctx.stroke();
        }
      }
    }

    // 2. Draw each 3x3 room cell
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 11px sans-serif';
    for (const cell of cells) {
      const { cx, cy } = cellCenter(cell.col, cell.row);
      const x = cx - box / 2;
      const y = cy - box / 2;

      if (!cell.discovered) {
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fillRect(x, y, box, box);
        continue;
      }

      if (cell.isCurrent) {
        ctx.fillStyle = '#22c55e';
      } else if (cell.cleared) {
        ctx.fillStyle = '#475569';
      } else if (cell.kind === 'boss') {
        ctx.fillStyle = '#7f1d1d';
      } else if (cell.kind === 'treasure') {
        ctx.fillStyle = '#713f12';
      } else if (cell.kind === 'fountain') {
        ctx.fillStyle = '#14532d';
      } else if (cell.kind === 'abyss') {
        ctx.fillStyle = '#4c1d95';
      } else {
        ctx.fillStyle = '#1e293b';
      }
      ctx.fillRect(x, y, box, box);

      ctx.strokeStyle = cell.isCurrent ? '#fef08a' : cell.cleared ? '#94a3b8' : '#d9b56c';
      ctx.lineWidth = cell.isCurrent ? 2 : 1;
      ctx.strokeRect(x, y, box, box);

      // Room emblem
      let icon = '';
      if (cell.kind === 'boss') icon = '👑';
      else if (cell.kind === 'treasure') icon = cell.cleared ? '✓' : '★';
      else if (cell.kind === 'fountain') icon = '✚';
      else if (cell.kind === 'abyss') icon = cell.cleared ? '✓' : '◆';
      else if (cell.isCurrent) icon = '●';

      if (icon) {
        ctx.fillStyle = cell.isCurrent ? '#0f172a' : '#fef3c7';
        ctx.fillText(icon, cx, cy + 0.5);
      }
    }
  }
}

export const hudOverlay = new HudOverlayController();
