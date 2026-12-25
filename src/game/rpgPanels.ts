import {
  BOUNTY_LIST,
  countClaimableBounties,
  type BountyProgressState,
} from '../core/bounty';
import type { DungeonUnlockState } from '../core/storyEngine';
import {
  amplifyEquipment,
  canEquipForClass,
  CLASS_META,
  computeCodexBonus,
  computeHeroStats,
  ENCHANT_META,
  enchantEquipment,
  enhanceEquipment,
  EQUIP_SLOT_META,
  equipFromBackpack,
  getAvailableSp,
  getClassSlotMeta,
  getEnhanceCost,
  getEquippedForClass,
  inheritEquipment,
  itemEffectiveStats,
  itemScore,
  MATERIAL_META,
  MAX_SKILL_LEVEL,
  moveBackpackToStash,
  moveStashToBackpack,
  PET_META,
  RARITY_META,
  rerollEquipmentAffix,
  sellBackpackItems,
  SKILL_RUNE_DEFS,
  TITLE_META,
  toggleItemLock,
  unequipSlot,
  WING_META,
  type EnchantId,
  type EquipItem,
  type EquipSlot,
  type MaterialKey,
  type RpgInventoryState,
  type StatAllocation,
  type TitleId,
} from '../core/rpg';
import type { HeroClassId, PetId, RuneChoice, SkillLevelLoadout, SkillRuneLoadout, WingId } from '../core/types';

export type RpgModalKind = 'none' | 'inventory' | 'stash' | 'blacksmith' | 'bounty';

export interface RpgPanelHost {
  getInventory: () => RpgInventoryState;
  getBounties: () => BountyProgressState;
  getHeroClass: () => HeroClassId;
  onSelectClass: (cls: HeroClassId) => void;
  getSkillRunes: () => SkillRuneLoadout;
  onSetSkillRune: (slot: keyof SkillRuneLoadout, choice: RuneChoice) => void;
  getHeroLevel: () => number;
  getSkillLevels: () => SkillLevelLoadout;
  onUpgradeSkill: (slot: keyof SkillLevelLoadout) => void;
  onResetSkills: () => void;
  getActivePet: () => PetId;
  onSelectPet: (pet: PetId) => void;
  getActiveWing: () => WingId;
  onSelectWing: (wing: WingId) => void;
  getEpicCodex: () => string[];
  getGold: () => number;
  setGold: (gold: number) => void;
  getPotions: () => { hp: number; mp: number };
  getWeaponPlus: () => number;
  getStatAlloc: () => StatAllocation;
  getStatPoints: () => number;
  onAllocateStat: (stat: keyof StatAllocation) => void;
  onResetStats: () => void;
  getActiveTitle: () => TitleId;
  getUnlockedTitles: () => TitleId[];
  onSelectTitle: (title: TitleId) => void;
  onClaimBounty: (bountyId: string) => void;
  onQuickTravel: (dest: 'wilds' | 'crypt' | 'volcano' | 'trials' | 'frost' | 'skycity' | 'raid') => void;
  getDungeonUnlocks?: () => DungeonUnlockState;
  onStatsChanged: (bannerMsg?: string) => void;
  playClickSound: (epic?: boolean) => void;
}

const LEFT_SLOTS: EquipSlot[] = ['helmet', 'armor', 'gloves', 'boots'];
const RIGHT_SLOTS: EquipSlot[] = ['weapon', 'necklace', 'ring', 'cape'];
const ALL_SLOTS: EquipSlot[] = ['weapon', 'helmet', 'armor', 'gloves', 'boots', 'necklace', 'ring', 'cape'];
const MATERIALS: MaterialKey[] = ['sunstone', 'soulCrystal', 'chaosCore', 'runeStone'];

export class RpgPanelsController {
  public activeModal: RpgModalKind = 'none';
  private host: RpgPanelHost | null = null;
  private smithTab: 'enhance' | 'reroll' | 'enchant' | 'inherit' = 'enhance';
  private selectedUid: string | null = null;
  private smithFeedback: { text: string; isError: boolean } | null = null;
  private forgeFlashArmed = false;

  private backdrop = document.getElementById('rpg-modal-backdrop')!;
  private invModal = document.getElementById('modal-inventory')!;
  private stashModal = document.getElementById('modal-stash')!;
  private smithModal = document.getElementById('modal-blacksmith')!;
  private bountyModal = document.getElementById('modal-bounty')!;
  private tooltip = document.getElementById('item-tooltip')!;

  bind(host: RpgPanelHost): void {
    this.host = host;

    document.querySelectorAll<HTMLElement>('[data-close-rpg]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });

    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });

    document.getElementById('btn-equip-all')?.addEventListener('click', () => {
      if (!this.host) return;
      const inv = this.host.getInventory();
      const curCls = this.host.getHeroClass();
      const activeEq = getEquippedForClass(inv, curCls);
      let changed = 0;
      const candidates = [...inv.backpack];
      for (const item of candidates) {
        if (!canEquipForClass(item, curCls)) continue;
        const cur = activeEq[item.slot];
        if (!cur || itemScore(item) > itemScore(cur)) {
          if (equipFromBackpack(inv, item.uid, curCls)) changed++;
        }
      }
      if (changed > 0) {
        this.host.playClickSound(true);
        const st = computeHeroStats(inv, this.host.getWeaponPlus(), this.host.getStatAlloc(), curCls);
        this.host.onStatsChanged(
          st.auraTier === 2
            ? `【${CLASS_META[curCls].nameZh}】星辉套装已穿戴！战力 ${st.combatPower}，圣盾双光环激活！`
            : `已为【${CLASS_META[curCls].nameZh}】一键换上 ${changed} 件专属装备！战力 ${st.combatPower}`,
        );
        this.render();
      } else {
        this.host.onStatsChanged(`背包内暂无更强的【${CLASS_META[curCls].nameZh}】专属装备`);
      }
    });

    const handleBulkSell = (mode: 'weak' | 'all') => {
      if (!this.host) return;
      const inv = this.host.getInventory();
      const curCls = this.host.getHeroClass();
      const res = sellBackpackItems(inv, curCls, mode);
      if (res.soldCount === 0) {
        this.host.playClickSound(false);
        this.host.onStatsChanged(
          mode === 'weak'
            ? '背包里没有可售卖的弱装（升级装与另一职业高阶装已自动保护）'
            : '背包已经是空的啦！',
        );
        return;
      }
      this.host.setGold(this.host.getGold() + res.goldEarned);
      this.host.playClickSound(true);
      this.host.onStatsChanged(
        `已一键售出 ${res.soldCount} 件装备！获得 +${res.goldEarned} G、晨曦石 ×${res.sunstoneEarned}`,
      );
      this.render();
    };
    document.getElementById('btn-sell-weak')?.addEventListener('click', () => handleBulkSell('weak'));
    document.getElementById('btn-sell-all')?.addEventListener('click', () => handleBulkSell('all'));

    document.getElementById('btn-inv-cls-knight')?.addEventListener('click', () => {
      if (!this.host) return;
      this.host.onSelectClass('knight');
      this.render();
    });
    document.getElementById('btn-inv-cls-mage')?.addEventListener('click', () => {
      if (!this.host) return;
      this.host.onSelectClass('mage');
      this.render();
    });
    document.getElementById('btn-inv-cls-assassin')?.addEventListener('click', () => {
      if (!this.host) return;
      this.host.onSelectClass('assassin');
      this.render();
    });

    document.getElementById('smith-tab-enhance')?.addEventListener('click', () => {
      this.smithTab = 'enhance';
      this.smithFeedback = null;
      this.renderBlacksmith();
    });
    document.getElementById('smith-tab-reroll')?.addEventListener('click', () => {
      this.smithTab = 'reroll';
      this.smithFeedback = null;
      this.renderBlacksmith();
    });
    document.getElementById('smith-tab-enchant')?.addEventListener('click', () => {
      this.smithTab = 'enchant';
      this.smithFeedback = null;
      this.renderBlacksmith();
    });
    document.getElementById('smith-tab-inherit')?.addEventListener('click', () => {
      this.smithTab = 'inherit';
      this.smithFeedback = null;
      this.renderBlacksmith();
    });
  }

  open(kind: RpgModalKind): void {
    if (kind === 'none') {
      this.close();
      return;
    }
    this.activeModal = kind;
    this.backdrop.classList.remove('hidden');
    this.invModal.classList.toggle('hidden', kind !== 'inventory');
    this.stashModal.classList.toggle('hidden', kind !== 'stash');
    this.smithModal.classList.toggle('hidden', kind !== 'blacksmith');
    this.bountyModal.classList.toggle('hidden', kind !== 'bounty');
    this.hideTooltip();
    this.render();
  }

  toggle(kind: RpgModalKind): void {
    if (this.activeModal === kind) {
      this.close();
    } else {
      this.open(kind);
    }
  }

  close(): void {
    this.activeModal = 'none';
    this.smithFeedback = null;
    this.backdrop.classList.add('hidden');
    this.invModal.classList.add('hidden');
    this.stashModal.classList.add('hidden');
    this.smithModal.classList.add('hidden');
    this.bountyModal.classList.add('hidden');
    this.hideTooltip();
  }

  render(): void {
    if (!this.host || this.activeModal === 'none') return;
    if (this.activeModal === 'inventory') this.renderInventory();
    else if (this.activeModal === 'stash') this.renderStash();
    else if (this.activeModal === 'blacksmith') this.renderBlacksmith();
    else if (this.activeModal === 'bounty') this.renderBounties();
  }

  private renderItemCard(
    item: EquipItem,
    opts: {
      compareWith?: EquipItem | null;
      selected?: boolean;
      locked?: boolean;
      allowToggleLock?: boolean;
      onClick: () => void;
    },
  ): HTMLElement {
    const el = document.createElement('button');
    el.type = 'button';
    const itemCls: HeroClassId =
      item.heroClass === 'mage' ||
      item.heroClass === 'assassin' ||
      item.heroClass === 'blade' ||
      item.heroClass === 'gunner'
        ? item.heroClass
        : 'knight';
    el.className = `rpg-item-cell rarity-${item.rarity}${opts.selected ? ' selected' : ''}${opts.locked ? ' class-locked' : ''}${item.locked ? ' item-locked' : ''}`;

    const img = document.createElement('img');
    img.src = `./assets/icons/${item.iconKey}.png`;
    img.alt = item.name;
    el.appendChild(img);

    // Clear class emblem badge on top-right so all 5 classes' items are unmistakable!
    const clsBadge = document.createElement('span');
    clsBadge.className = `item-cls-tag cls-${itemCls}`;
    clsBadge.textContent =
      itemCls === 'mage'
        ? '✦'
        : itemCls === 'assassin'
          ? '🗡'
          : itemCls === 'blade'
            ? '❖'
            : itemCls === 'gunner'
              ? '🔫'
              : '⚔';
    clsBadge.title = `${CLASS_META[itemCls].nameZh}专属`;
    el.appendChild(clsBadge);

    if ((item.ampLevel ?? 0) > 0) {
      const amp = document.createElement('span');
      amp.className = 'item-amp-badge';
      amp.textContent = `红${item.ampLevel}`;
      amp.title = `红字增幅 +${item.ampLevel}`;
      el.appendChild(amp);
    }

    if (item.locked) {
      const lk = document.createElement('span');
      lk.className = 'item-lock-badge';
      lk.textContent = '🔒';
      lk.title = '已加锁保护（右键解锁）';
      el.appendChild(lk);
    }

    if (item.enhance > 0) {
      const enh = document.createElement('span');
      enh.className = 'item-enh';
      enh.textContent = `+${item.enhance}`;
      el.appendChild(enh);
    }

    if (opts.compareWith !== undefined && !opts.locked) {
      const diff = itemScore(item) - (opts.compareWith ? itemScore(opts.compareWith) : 0);
      if (diff !== 0) {
        const tri = document.createElement('span');
        tri.className = diff > 0 ? 'item-cmp up' : 'item-cmp down';
        tri.textContent = diff > 0 ? '▲' : '▼';
        el.appendChild(tri);
      }
    }

    el.addEventListener('click', opts.onClick);
    el.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      if (!this.host) return;
      const toggled = toggleItemLock(this.host.getInventory(), item.uid);
      if (toggled) {
        this.host.playClickSound(false);
        this.host.onStatsChanged(
          toggled.locked ? `🔒 已锁定【${toggled.name}】（防误卖保护生效）` : `🔓 已解锁【${toggled.name}】`,
        );
        this.render();
      }
    });
    el.addEventListener('mouseenter', (ev) =>
      this.showTooltip(item, ev.clientX, ev.clientY, opts.locked ? null : (opts.compareWith ?? null)),
    );
    el.addEventListener('mousemove', (ev) => this.moveTooltip(ev.clientX, ev.clientY));
    el.addEventListener('mouseleave', () => this.hideTooltip());
    return el;
  }

  private renderInventory(): void {
    if (!this.host) return;
    const inv = this.host.getInventory();
    const curCls = this.host.getHeroClass();
    const activeEq = getEquippedForClass(inv, curCls);
    const alloc = this.host.getStatAlloc();
    const freePts = this.host.getStatPoints();
    const codex = this.host.getEpicCodex();
    const stats = computeHeroStats(
      inv,
      this.host.getWeaponPlus(),
      alloc,
      curCls,
      this.host.getActiveTitle(),
      {
        activePet: this.host.getActivePet(),
        activeWing: this.host.getActiveWing(),
        codexCount: codex.length,
      },
    );
    const potions = this.host.getPotions();

    const leftCol = document.getElementById('inv-left-slots')!;
    const rightCol = document.getElementById('inv-right-slots')!;
    leftCol.innerHTML = '';
    rightCol.innerHTML = '';

    const buildSlotBox = (slot: EquipSlot): HTMLElement => {
      const wrap = document.createElement('div');
      wrap.className = 'equip-slot-wrap';
      const cur = activeEq[slot];
      if (cur) {
        wrap.appendChild(
          this.renderItemCard(cur, {
            onClick: () => {
              if (unequipSlot(inv, slot, curCls)) {
                this.host!.playClickSound(false);
                this.host!.onStatsChanged(`卸下【${cur.name}】`);
                this.render();
              }
            },
          }),
        );
      } else {
        const empty = document.createElement('div');
        empty.className = 'rpg-item-cell empty';
        empty.innerHTML = `<span class="empty-slot-label">${getClassSlotMeta(slot, curCls).label}</span>`;
        wrap.appendChild(empty);
      }
      return wrap;
    };

    LEFT_SLOTS.forEach((s) => leftCol.appendChild(buildSlotBox(s)));
    RIGHT_SLOTS.forEach((s) => rightCol.appendChild(buildSlotBox(s)));

    // Showcase hero class sprite, aura, combat power & 2/4/6/8 Set Bonus strip!
    const cMeta = CLASS_META[curCls];
    const heroImg = document.getElementById('inv-hero-sprite') as HTMLImageElement | null;
    if (heroImg) heroImg.src = cMeta.idleSpriteSrc;
    const clsName = document.getElementById('inv-class-name');
    if (clsName) clsName.textContent = `${cMeta.nameZh} · 独立装备栏`;
    const banner = document.getElementById('inv-char-banner');
    if (banner) banner.textContent = `${cMeta.shortZh} ${cMeta.nameZh} · 专属装备`;

    const previewWrap = document.getElementById('inv-hero-preview')!;
    previewWrap.classList.toggle('aura-tier-1', stats.auraTier === 1);
    previewWrap.classList.toggle('aura-tier-2', stats.auraTier === 2);
    document.getElementById('inv-power-val')!.textContent = String(stats.combatPower);
    document.getElementById('inv-bag-count')!.textContent = `背包 ${inv.backpack.length} / 24（四职业独立装备 · 右键加锁）`;

    const setEl = document.getElementById('inv-set-bonus');
    if (setEl) {
      setEl.innerHTML = stats.setBonus.tiers
        .map(
          (t) => `
          <div class="set-tier-pill${t.active ? ' active' : ''}">
            <div class="set-tier-name">${t.active ? '✦ ' : ''}${t.nameZh}</div>
            <div>${t.descZh}</div>
          </div>`,
        )
        .join('');
    }

    // Skill Rune A/B Loadout + SP Skill Level Tree for active class!
    const runeEl = document.getElementById('inv-rune-bar');
    if (runeEl) {
      const curRunes = this.host.getSkillRunes();
      const curLvs = this.host.getSkillLevels();
      const availSp = getAvailableSp(this.host.getHeroLevel(), curLvs);
      const defs = SKILL_RUNE_DEFS[curCls];
      const keys: { slot: keyof SkillRuneLoadout; key: string }[] = [
        { slot: 's1', key: 'A' },
        { slot: 's2', key: 'S' },
        { slot: 's3', key: 'D' },
        { slot: 's4', key: 'F' },
      ];
      runeEl.innerHTML = keys
        .map(({ slot, key }) => {
          const activeId = curRunes[slot];
          const lv = curLvs[slot] ?? 1;
          const optA = defs[slot][0];
          const optB = defs[slot][1];
          const curOpt = activeId === 'B' ? optB : optA;
          const bonusPct = (lv - 1) * (slot === 's4' ? 12 : 10);
          return `
            <div class="rune-card" title="${curOpt.effectZh}（当前技能等级加成 +${bonusPct}% 伤害）">
              <div class="rune-card-head">
                <span class="rune-key">${key}</span>
                <div class="rune-toggle">
                  <button type="button" class="rune-btn${activeId === 'A' ? ' active' : ''}" data-rune-slot="${slot}" data-rune-val="A">A</button>
                  <button type="button" class="rune-btn${activeId === 'B' ? ' active' : ''}" data-rune-slot="${slot}" data-rune-val="B">B</button>
                </div>
              </div>
              <div class="rune-name">${curOpt.nameZh}</div>
              <div class="sp-lv-row">
                <span>Lv.${lv}${bonusPct > 0 ? ` (+${bonusPct}%)` : ''}</span>
                <button type="button" class="sp-plus-btn" data-sp-slot="${slot}" ${availSp <= 0 || lv >= MAX_SKILL_LEVEL ? 'disabled' : ''}>+SP(${availSp})</button>
              </div>
            </div>`;
        })
        .join('');
      runeEl.querySelectorAll<HTMLButtonElement>('[data-rune-slot]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const slot = btn.dataset.runeSlot as keyof SkillRuneLoadout;
          const val = btn.dataset.runeVal as RuneChoice;
          this.host!.onSetSkillRune(slot, val);
          this.renderInventory();
        });
      });
      runeEl.querySelectorAll<HTMLButtonElement>('[data-sp-slot]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const slot = btn.dataset.spSlot as keyof SkillLevelLoadout;
          this.host!.onUpgradeSkill(slot);
          this.renderInventory();
        });
      });
    }

    // 24-slot backpack grid (class-locked items cannot be equipped by the other class!)
    const bagGrid = document.getElementById('inv-bag-grid')!;
    bagGrid.innerHTML = '';
    for (let i = 0; i < 24; i++) {
      const it = inv.backpack[i];
      if (it) {
        const compatible = canEquipForClass(it, curCls);
        bagGrid.appendChild(
          this.renderItemCard(it, {
            compareWith: compatible ? activeEq[it.slot] : undefined,
            locked: !compatible,
            allowToggleLock: true,
            onClick: () => {
              if (!compatible) {
                const ownerCls: HeroClassId =
                  it.heroClass === 'mage' || it.heroClass === 'assassin' || it.heroClass === 'blade'
                    ? it.heroClass
                    : 'knight';
                const ownerName = CLASS_META[ownerCls].nameZh;
                this.host!.playClickSound(false);
                this.host!.onStatsChanged(`【${it.name}】为 ${ownerName} 专属装备，无法跨职业穿戴！`);
                return;
              }
              const equipped = equipFromBackpack(inv, it.uid, curCls);
              if (equipped) {
                this.host!.playClickSound(true);
                const ns = computeHeroStats(inv, this.host!.getWeaponPlus(), this.host!.getStatAlloc(), curCls);
                this.host!.onStatsChanged(
                  ns.auraTier === 2
                    ? `穿戴【${equipped.name}】！圣盾双光环已激活（战力 ${ns.combatPower}）`
                    : `穿戴【${equipped.name}】（战力 ${ns.combatPower}）`,
                );
                this.render();
              }
            },
          }),
        );
      } else {
        const empty = document.createElement('div');
        empty.className = 'rpg-item-cell empty';
        bagGrid.appendChild(empty);
      }
    }

    // Right supplies & free stat point allocation column
    const matList = document.getElementById('inv-supplies-list')!;
    const hasAllocated = alloc.str + alloc.vit + alloc.agi > 0;
    matList.innerHTML = `
      <div class="stat-alloc-box">
        <div class="stat-alloc-head">
          <span>✦ 属性点：${freePts}</span>
          ${hasAllocated ? `<button id="btn-reset-stats" class="stat-reset-btn">免费重置</button>` : ''}
        </div>
        <div class="stat-alloc-row">
          <span>力量 STR <em style="color:#a89ab5">(+4%攻)</em></span>
          <span class="stat-alloc-ctrl"><strong>${alloc.str}</strong><button class="stat-plus-btn" data-stat="str" ${freePts <= 0 ? 'disabled' : ''}>+</button></span>
        </div>
        <div class="stat-alloc-row">
          <span>体魄 VIT <em style="color:#a89ab5">(+38血)</em></span>
          <span class="stat-alloc-ctrl"><strong>${alloc.vit}</strong><button class="stat-plus-btn" data-stat="vit" ${freePts <= 0 ? 'disabled' : ''}>+</button></span>
        </div>
        <div class="stat-alloc-row">
          <span>灵巧 AGI <em style="color:#a89ab5">(+1.5暴)</em></span>
          <span class="stat-alloc-ctrl"><strong>${alloc.agi}</strong><button class="stat-plus-btn" data-stat="agi" ${freePts <= 0 ? 'disabled' : ''}>+</button></span>
        </div>
      </div>
      <div class="supply-row"><span>🪙 金币</span><strong>${this.host.getGold()} G</strong></div>
      <div class="supply-row"><span>✦ 战力评分</span><strong class="gold">${stats.combatPower}</strong></div>
      <div class="supply-row"><span>❤ 最大生命</span><strong>${stats.maxHp}</strong></div>
      <div class="supply-row"><span>💧 最大魔力</span><strong>${stats.maxMp}</strong></div>
      <div class="supply-row"><span>⚔ 攻击倍率</span><strong>${Math.round(stats.atkPower * 100)}%</strong></div>
      <div class="supply-row"><span>💥 暴击率</span><strong>${Math.round(stats.critRate * 100)}%</strong></div>
      <div class="supply-sep"></div>
      ${MATERIALS.map(
        (m) => `
        <div class="supply-row">
          <span class="supply-name"><img src="./assets/icons/${MATERIAL_META[m].iconKey}.png" alt="" />${MATERIAL_META[m].label}</span>
          <strong>${inv.materials[m]}</strong>
        </div>`,
      ).join('')}
      <div class="supply-sep"></div>
      <div class="supply-row"><span class="supply-name"><img src="./assets/icons/icon_hp_potion.png" alt="" />生命药水</span><strong>${potions.hp}</strong></div>
      <div class="supply-row"><span class="supply-name"><img src="./assets/icons/icon_mp_potion.png" alt="" />魔力药水</span><strong>${potions.mp}</strong></div>
      <div class="supply-sep"></div>
      <div class="title-picker-box">
        <div class="title-picker-head">📖 账号史诗图鉴</div>
        <div class="codex-card">
          已点亮 <strong>${computeCodexBonus(codex).count} / ${computeCodexBonus(codex).totalSlots}</strong> 件高阶图鉴<br/>
          全角色永久：攻+${Math.round(computeCodexBonus(codex).atkPct * 100)}% · 血+${computeCodexBonus(codex).hpBonus} · 暴+${(computeCodexBonus(codex).critPct * 100).toFixed(1)}%
        </div>
        <div class="title-picker-head" style="margin-top:4px">🐉 随身战斗宠物（Tab 放技）</div>
        <div class="cosmetic-grid">
          ${(['star_dragon', 'moon_cat', 'sakura_spirit'] as PetId[])
            .map((pid) => {
              const pm = PET_META[pid];
              const act = this.host!.getActivePet() === pid;
              return `<button type="button" class="title-chip${act ? ' active' : ''}" data-pet-id="${pid}" title="${pm.skillNameZh}：${pm.skillDescZh}">
                <span style="color:${pm.color}">${pm.nameZh}</span>
              </button>`;
            })
            .join('')}
        </div>
        <div class="title-picker-head" style="margin-top:4px">✦ 天空套光翼</div>
        <div class="cosmetic-grid">
          ${(['none', 'seraph_gold', 'abyss_crimson', 'starlight_ice'] as WingId[])
            .map((wid) => {
              const wm = WING_META[wid];
              const act = this.host!.getActiveWing() === wid;
              return `<button type="button" class="title-chip${act ? ' active' : ''}" data-wing-id="${wid}" title="攻+${Math.round(wm.atkPct * 100)}% · 血+${wm.hpBonus}">
                <span style="color:${wm.color}">${wm.nameZh}</span>
              </button>`;
            })
            .join('')}
        </div>
        <div class="title-picker-head" style="margin-top:4px">👑 称号与光环</div>
        ${(['guardian', 'abyss_hunter', 'tower_conqueror', 'apostle_slayer'] as TitleId[])
          .map((tid) => {
            const tm = TITLE_META[tid];
            const unlocked = this.host!.getUnlockedTitles().includes(tid);
            const active = this.host!.getActiveTitle() === tid;
            return `<button type="button" class="title-chip${active ? ' active' : ''}${unlocked ? '' : ' locked'}" data-title-id="${tid}" title="${unlocked ? `攻+${Math.round(tm.atkPct * 100)}% 暴+${Math.round(tm.critPct * 100)}% 血+${tm.hpBonus}` : tm.unlockHintZh}">
              <span style="color:${unlocked ? tm.color : '#64748b'}">${unlocked ? tm.nameZh : `🔒 ${tm.nameZh}`}</span>
            </button>`;
          })
          .join('')}
      </div>
    `;
    matList.querySelectorAll<HTMLButtonElement>('[data-pet-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.petId as PetId;
        this.host!.onSelectPet(pid);
        this.host!.playClickSound(true);
        this.renderInventory();
      });
    });
    matList.querySelectorAll<HTMLButtonElement>('[data-wing-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wid = btn.dataset.wingId as WingId;
        this.host!.onSelectWing(wid);
        this.host!.playClickSound(true);
        this.renderInventory();
      });
    });
    matList.querySelectorAll<HTMLButtonElement>('[data-title-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.titleId as TitleId;
        if (!this.host!.getUnlockedTitles().includes(tid)) {
          this.host!.onStatsChanged(`尚未解锁：${TITLE_META[tid].unlockHintZh}`);
          return;
        }
        this.host!.onSelectTitle(tid);
        this.host!.playClickSound(true);
        this.renderInventory();
      });
    });
    matList.querySelectorAll<HTMLButtonElement>('[data-stat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stat = btn.dataset.stat as keyof StatAllocation;
        this.host!.onAllocateStat(stat);
        this.renderInventory();
      });
    });
    document.getElementById('btn-reset-stats')?.addEventListener('click', () => {
      this.host!.onResetStats();
      this.renderInventory();
    });
  }

  private renderStash(): void {
    if (!this.host) return;
    const inv = this.host.getInventory();
    const curCls = this.host.getHeroClass();
    const activeEq = getEquippedForClass(inv, curCls);
    const stats = computeHeroStats(inv, this.host.getWeaponPlus(), this.host.getStatAlloc(), curCls);
    document.getElementById('stash-bag-title')!.textContent = `背包 ${inv.backpack.length} / 24`;
    document.getElementById('stash-box-title')!.textContent = `储藏箱 ${inv.stash.length} / 64`;
    document.getElementById('stash-power-val')!.textContent = `${CLASS_META[curCls].shortZh} 战力 ${stats.combatPower}`;

    const bagGrid = document.getElementById('stash-bag-grid')!;
    bagGrid.innerHTML = '';
    for (let i = 0; i < 24; i++) {
      const it = inv.backpack[i];
      if (it) {
        const compatible = canEquipForClass(it, curCls);
        bagGrid.appendChild(
          this.renderItemCard(it, {
            compareWith: compatible ? activeEq[it.slot] : undefined,
            locked: !compatible,
            onClick: () => {
              if (moveBackpackToStash(inv, it.uid)) {
                this.host!.playClickSound(false);
                this.render();
              }
            },
          }),
        );
      } else {
        const empty = document.createElement('div');
        empty.className = 'rpg-item-cell empty';
        bagGrid.appendChild(empty);
      }
    }

    const boxGrid = document.getElementById('stash-box-grid')!;
    boxGrid.innerHTML = '';
    for (let i = 0; i < 64; i++) {
      const it = inv.stash[i];
      if (it) {
        const compatible = canEquipForClass(it, curCls);
        boxGrid.appendChild(
          this.renderItemCard(it, {
            compareWith: compatible ? activeEq[it.slot] : undefined,
            locked: !compatible,
            onClick: () => {
              if (moveStashToBackpack(inv, it.uid)) {
                this.host!.playClickSound(false);
                this.render();
              }
            },
          }),
        );
      } else {
        const empty = document.createElement('div');
        empty.className = 'rpg-item-cell empty';
        boxGrid.appendChild(empty);
      }
    }
  }

  private findItemByUid(inv: RpgInventoryState, uid: string | null, cls: HeroClassId): EquipItem | null {
    if (!uid) return null;
    const eq = getEquippedForClass(inv, cls);
    for (const s of ALL_SLOTS) {
      if (eq[s]?.uid === uid) return eq[s];
    }
    return inv.backpack.find((i) => i.uid === uid) ?? null;
  }

  private renderBlacksmith(): void {
    if (!this.host) return;
    const inv = this.host.getInventory();
    const curCls = this.host.getHeroClass();
    const activeEq = getEquippedForClass(inv, curCls);
    document.getElementById('smith-gold-val')!.textContent = `金币 ${this.host.getGold()} G`;
    document.getElementById('smith-bag-title')!.textContent = `背包 ${inv.backpack.length} / 24`;

    const tabEnh = document.getElementById('smith-tab-enhance')!;
    const tabRer = document.getElementById('smith-tab-reroll')!;
    const tabEnc = document.getElementById('smith-tab-enchant')!;
    const tabInh = document.getElementById('smith-tab-inherit')!;
    tabEnh.classList.toggle('active', this.smithTab === 'enhance');
    tabRer.classList.toggle('active', this.smithTab === 'reroll');
    tabEnc.classList.toggle('active', this.smithTab === 'enchant');
    tabInh.classList.toggle('active', this.smithTab === 'inherit');

    let selected = this.findItemByUid(inv, this.selectedUid, curCls);
    if (!selected) {
      for (const s of ALL_SLOTS) {
        if (activeEq[s]) {
          selected = activeEq[s];
          break;
        }
      }
      if (!selected && inv.backpack.length > 0) selected = inv.backpack[0];
      this.selectedUid = selected?.uid ?? null;
    }

    const eqRow = document.getElementById('smith-equipped-row')!;
    eqRow.innerHTML = '';
    for (const s of ALL_SLOTS) {
      const it = activeEq[s];
      if (it) {
        eqRow.appendChild(
          this.renderItemCard(it, {
            selected: it.uid === this.selectedUid,
            onClick: () => {
              this.selectedUid = it.uid;
              this.smithFeedback = null;
              this.renderBlacksmith();
            },
          }),
        );
      } else {
        const empty = document.createElement('div');
        empty.className = 'rpg-item-cell empty';
        empty.innerHTML = `<span class="empty-slot-label">${getClassSlotMeta(s, curCls).label}</span>`;
        eqRow.appendChild(empty);
      }
    }

    const bagGrid = document.getElementById('smith-bag-grid')!;
    bagGrid.innerHTML = '';
    for (let i = 0; i < 24; i++) {
      const it = inv.backpack[i];
      if (it) {
        bagGrid.appendChild(
          this.renderItemCard(it, {
            selected: it.uid === this.selectedUid,
            onClick: () => {
              this.selectedUid = it.uid;
              this.smithFeedback = null;
              this.renderBlacksmith();
            },
          }),
        );
      } else {
        const empty = document.createElement('div');
        empty.className = 'rpg-item-cell empty';
        bagGrid.appendChild(empty);
      }
    }

    // Bottom material strip
    const matBar = document.getElementById('smith-mat-bar')!;
    matBar.innerHTML = MATERIALS.map(
      (m) => `
      <div class="smith-mat-item">
        <img src="./assets/icons/${MATERIAL_META[m].iconKey}.png" alt="" />
        <div>
          <div class="smith-mat-name">${MATERIAL_META[m].label}</div>
          <div class="smith-mat-cnt">${inv.materials[m]}</div>
        </div>
      </div>`,
    ).join('');

    // Right inspector & action area
    const detail = document.getElementById('smith-detail')!;
    if (!selected) {
      detail.innerHTML = `<div class="smith-empty">从左侧选择一件装备<br/><span>可直接强化身上装备或背包装备</span></div>`;
      return;
    }

    const curItem = selected;
    const eff = itemEffectiveStats(curItem);
    const rar = RARITY_META[curItem.rarity];
    const inBackpack = inv.backpack.some((b) => b.uid === curItem.uid);
    const salvageGold = 120 + curItem.enhance * 20;
    const salvageStones = 2 + Math.floor(curItem.enhance / 3);
    const fbHtml = this.smithFeedback
      ? `<div class="smith-feedback ${this.smithFeedback.isError ? 'err' : 'ok'}">${this.smithFeedback.text}</div>`
      : `<div class="smith-feedback"></div>`;

    if (this.smithTab === 'enhance') {
      const cost = getEnhanceCost(curItem);
      const curGold = this.host.getGold();
      const canMax = curItem.enhance >= 15;
      const lackGold = curGold < cost.gold;
      const lackSun = inv.materials.sunstone < cost.sunstone;
      const lackSoul = inv.materials.soulCrystal < cost.soulCrystal;
      const lackChaos = inv.materials.chaosCore < cost.chaosCore;
      const canAfford = !lackGold && !lackSun && !lackSoul && !lackChaos;
      const lackLabel = lackGold
        ? '金币不足'
        : lackSun
          ? '晨曦石不足'
          : lackSoul
            ? '魂晶不足'
            : lackChaos
              ? '混元核不足'
              : '';

      const ampLv = curItem.ampLevel ?? 0;
      const ampGold = 220 + (ampLv + 1) * 140;
      const ampChaos = 1 + Math.floor(ampLv / 3);
      const canAmp = curItem.enhance >= 10 && ampLv < 12;
      const affordAmp = curGold >= ampGold && inv.materials.chaosCore >= ampChaos;
      const flashCls = this.forgeFlashArmed ? ' forge-flash' : '';
      this.forgeFlashArmed = false;

      detail.innerHTML = `
        <div class="smith-focus-icon rarity-${curItem.rarity}${flashCls}">
          <img src="./assets/icons/${curItem.iconKey}.png" alt="" />
          <span class="item-enh">+${curItem.enhance}${ampLv > 0 ? ` 红${ampLv}` : ''}</span>
        </div>
        <div class="smith-item-name" style="color:${rar.color}">${curItem.name}</div>
        <div class="smith-item-sub">${rar.label} · ${EQUIP_SLOT_META[curItem.slot].label} · 评分 ${itemScore(curItem)}</div>
        <div class="smith-stat-box">
          <div>攻击 +${eff.atk}　生命 +${eff.hp}</div>
          <div>魔力 +${eff.mp}　暴击 +${eff.crit}%${ampLv > 0 ? `　<strong style="color:#fb7185">红字 +${ampLv}</strong>` : ''}</div>
          <div class="smith-affix">${curItem.affixText}</div>
        </div>
        ${
          canMax
            ? `<div class="smith-cost-line">已达最高强化等级 +15</div>`
            : `<div class="smith-cost-line">
                消耗：<span class="${lackGold ? 'cost-lack' : ''}">金币 ${curGold}/${cost.gold} G</span>
                · <span class="${lackSun ? 'cost-lack' : ''}">晨曦石 ${inv.materials.sunstone}/${cost.sunstone}</span>
                ${cost.soulCrystal > 0 ? ` · <span class="${lackSoul ? 'cost-lack' : ''}">魂晶 ${inv.materials.soulCrystal}/${cost.soulCrystal}</span>` : ''}
                ${cost.chaosCore > 0 ? ` · <span class="${lackChaos ? 'cost-lack' : ''}">混元核 ${inv.materials.chaosCore}/${cost.chaosCore}</span>` : ''}
              </div>
              <button id="btn-do-enhance" class="gold-cta smith-act-btn${canAfford ? '' : ' lack'}">
                ${canAfford ? `🔨 强化至 +${curItem.enhance + 1}` : `强化至 +${curItem.enhance + 1}（${lackLabel}）`}
              </button>`
        }
        ${
          canAmp
            ? `<button id="btn-do-amp" class="smith-amp-btn${affordAmp ? '' : ' lack'}">
                🩸 红字增幅至 +红${ampLv + 1}（${ampGold} G · 混元核 ${inv.materials.chaosCore}/${ampChaos}）
              </button>`
            : curItem.enhance >= 10
              ? `<div class="smith-cost-line" style="color:#fb7185">🩸 红字增幅已满级 +红12！</div>`
              : ''
        }
        ${
          inBackpack
            ? `<button id="btn-do-salvage" class="smith-salvage-btn">分解背包装备（+${salvageGold} G · +${salvageStones} 晨曦石）</button>`
            : ''
        }
        ${fbHtml}
      `;
      document.getElementById('btn-do-enhance')?.addEventListener('click', () => {
        const res = enhanceEquipment(inv, curItem, this.host!.getGold());
        if (!res.ok) {
          this.smithFeedback = {
            text: `${res.reason}（可刷副本或分解闲置背包装备获取）`,
            isError: true,
          };
          this.host!.onStatsChanged(res.reason);
          this.renderBlacksmith();
          return;
        }
        this.host!.setGold(res.newGold);
        this.host!.playClickSound(true);
        this.forgeFlashArmed = true;
        this.smithFeedback = {
          text: `🔨 锻造大成功！【${curItem.name}】已强化至 +${curItem.enhance}`,
          isError: false,
        };
        this.host!.onStatsChanged(`锻造成功！【${curItem.name}】强化至 +${curItem.enhance}`);
        this.renderBlacksmith();
      });
      document.getElementById('btn-do-amp')?.addEventListener('click', () => {
        const res = amplifyEquipment(inv, curItem, this.host!.getGold());
        if (!res.ok) {
          this.smithFeedback = { text: res.reason ?? '增幅材料不足', isError: true };
          this.host!.onStatsChanged(res.reason);
          this.renderBlacksmith();
          return;
        }
        this.host!.setGold(res.newGold);
        this.host!.playClickSound(true);
        this.forgeFlashArmed = true;
        this.smithFeedback = {
          text: `🩸 红字增幅大成功！【${curItem.name}】升至 +红${curItem.ampLevel}！`,
          isError: false,
        };
        this.host!.onStatsChanged(`红字增幅成功！【${curItem.name}】+红${curItem.ampLevel}`);
        this.renderBlacksmith();
      });
      document.getElementById('btn-do-salvage')?.addEventListener('click', () => {
        const idx = inv.backpack.findIndex((b) => b.uid === curItem.uid);
        if (idx < 0) return;
        inv.backpack.splice(idx, 1);
        this.host!.setGold(this.host!.getGold() + salvageGold);
        inv.materials.sunstone += salvageStones;
        this.selectedUid = null;
        this.host!.playClickSound(true);
        this.smithFeedback = {
          text: `分解成功！获得 +${salvageGold} G 与 晨曦石 ×${salvageStones}`,
          isError: false,
        };
        this.host!.onStatsChanged(`分解【${curItem.name}】获得 +${salvageGold} G、晨曦石 ×${salvageStones}`);
        this.renderBlacksmith();
      });
    } else if (this.smithTab === 'reroll') {
      const lackRune = inv.materials.runeStone < 1;
      detail.innerHTML = `
        <div class="smith-focus-icon rarity-${curItem.rarity}">
          <img src="./assets/icons/${curItem.iconKey}.png" alt="" />
          <span class="item-enh">+${curItem.enhance}</span>
        </div>
        <div class="smith-item-name" style="color:${rar.color}">${curItem.name}</div>
        <div class="smith-stat-box">
          <div style="color:#94a3b8;font-size:11px;margin-bottom:4px">当前附加词条：</div>
          <div class="smith-affix">${curItem.affixText}</div>
        </div>
        <div class="smith-cost-line">消耗：<span class="${lackRune ? 'cost-lack' : ''}">律石 ${inv.materials.runeStone} / 1</span>（必得新词条并提升暴击 +1%）</div>
        <button id="btn-do-reroll" class="gold-cta smith-act-btn${lackRune ? ' lack' : ''}">
          ${lackRune ? '律石重随词条（律石不足）' : '律石重随词条'}
        </button>
        ${fbHtml}
      `;
      document.getElementById('btn-do-reroll')?.addEventListener('click', () => {
        const res = rerollEquipmentAffix(inv, curItem);
        if (!res.ok) {
          this.smithFeedback = { text: res.reason ?? '律石不足', isError: true };
          this.host!.onStatsChanged(res.reason);
          this.renderBlacksmith();
          return;
        }
        this.host!.playClickSound(true);
        this.smithFeedback = { text: `✦ 重随成功：${curItem.affixText}`, isError: false };
        this.host!.onStatsChanged(`律石重随成功！新词条：${curItem.affixText}`);
        this.renderBlacksmith();
      });
    } else if (this.smithTab === 'enchant') {
      const curEnch = curItem.enchant ? ENCHANT_META[curItem.enchant] : null;
      const curGold = this.host.getGold();
      detail.innerHTML = `
        <div class="smith-item-name" style="color:${rar.color}">${curItem.name} +${curItem.enhance}</div>
        <div class="smith-item-sub">当前附魔：${curEnch ? `<strong style="color:${curEnch.color}">【${curEnch.nameZh}】</strong>` : '无附魔（选择下方宝珠注入属性）'}</div>
        <div class="enchant-orb-list">
          ${(['fire', 'frost', 'light', 'shadow', 'apostle'] as EnchantId[])
            .map((eid) => {
              const ed = ENCHANT_META[eid];
              const ok =
                curGold >= ed.goldCost &&
                inv.materials.soulCrystal >= ed.soulCost &&
                inv.materials.chaosCore >= ed.chaosCost;
              const isCur = curItem.enchant === eid;
              return `<button type="button" class="enchant-orb-btn${isCur ? ' active' : ''}${ok ? '' : ' lack'}" data-enchant-id="${eid}">
                <div class="enchant-orb-top">
                  <strong style="color:${ed.color}">● ${ed.nameZh}</strong>
                  <span>${ed.goldCost}G · 魂${ed.soulCost}${ed.chaosCost > 0 ? ` · 核${ed.chaosCost}` : ''}</span>
                </div>
                <div class="enchant-orb-desc">${ed.descZh}</div>
              </button>`;
            })
            .join('')}
        </div>
        ${fbHtml}
      `;
      detail.querySelectorAll<HTMLButtonElement>('[data-enchant-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const eid = btn.dataset.enchantId as EnchantId;
          const res = enchantEquipment(inv, curItem, eid, this.host!.getGold());
          if (!res.ok) {
            this.smithFeedback = { text: res.reason ?? '材料不足', isError: true };
            this.host!.onStatsChanged(res.reason);
            this.renderBlacksmith();
            return;
          }
          this.host!.setGold(res.newGold);
          this.host!.playClickSound(true);
          this.smithFeedback = {
            text: `✦ 附魔成功！【${curItem.name}】已注入【${ENCHANT_META[eid].nameZh}】`,
            isError: false,
          };
          this.host!.onStatsChanged(`附魔成功！注入【${ENCHANT_META[eid].nameZh}】`);
          this.renderBlacksmith();
        });
      });
    } else {
      // Tab 4: Lossless Equipment Inheritance (无损继承强化等级 + 附魔宝珠 -> 150 G!)
      const candidates: EquipItem[] = [];
      const eqSlot = activeEq[curItem.slot];
      if (eqSlot && eqSlot.uid !== curItem.uid && (eqSlot.heroClass ?? 'knight') === (curItem.heroClass ?? 'knight')) {
        candidates.push(eqSlot);
      }
      for (const b of inv.backpack) {
        if (b.uid !== curItem.uid && b.slot === curItem.slot && (b.heroClass ?? 'knight') === (curItem.heroClass ?? 'knight')) {
          candidates.push(b);
        }
      }
      const hasLegacy = curItem.enhance > 0 || Boolean(curItem.enchant);
      detail.innerHTML = `
        <div class="smith-item-name" style="color:${rar.color}">源装备：${curItem.name} +${curItem.enhance}</div>
        <div class="smith-item-sub">将此装备的【+${curItem.enhance}${curItem.enchant ? ` · ${ENCHANT_META[curItem.enchant].shortZh}宝珠` : ''}】无损继承给同职业同部位新装（150 G）</div>
        <div class="inherit-list">
          ${
            !hasLegacy
              ? `<div class="smith-cost-line">该装备暂无强化等级或附魔，请在左侧点选高强化旧装备作为源装备。</div>`
              : candidates.length === 0
                ? `<div class="smith-cost-line">背包或身上暂无其他同职业【${EQUIP_SLOT_META[curItem.slot].label}】可接收继承。</div>`
                : candidates
                    .map((t) => {
                      const tr = RARITY_META[t.rarity];
                      return `<button type="button" class="inherit-target-btn" data-inherit-uid="${t.uid}">
                        <span style="color:${tr.color}"><strong>${t.name}</strong> +${t.enhance}</span>
                        <span style="color:#fde047">✦ 继承给它</span>
                      </button>`;
                    })
                    .join('')
          }
        </div>
        ${fbHtml}
      `;
      detail.querySelectorAll<HTMLButtonElement>('[data-inherit-uid]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = candidates.find((c) => c.uid === btn.dataset.inheritUid);
          if (!target) return;
          const res = inheritEquipment(curItem, target, this.host!.getGold());
          if (!res.ok) {
            this.smithFeedback = { text: res.reason ?? '继承失败', isError: true };
            this.host!.onStatsChanged(res.reason);
            this.renderBlacksmith();
            return;
          }
          this.host!.setGold(res.newGold);
          this.selectedUid = target.uid;
          this.host!.playClickSound(true);
          this.smithFeedback = {
            text: `✦ 无损继承成功！【${target.name}】已变为 +${target.enhance}${target.enchant ? `（含${ENCHANT_META[target.enchant].shortZh}宝珠）` : ''}！`,
            isError: false,
          };
          this.host!.onStatsChanged(`无损继承成功！【${target.name}】已升至 +${target.enhance}`);
          this.renderBlacksmith();
        });
      });
    }
  }

  private renderBounties(): void {
    if (!this.host) return;
    const st = this.host.getBounties();
    const claimable = countClaimableBounties(st);
    document.getElementById('bounty-summary-top')!.textContent = `可领取 ${claimable} 项`;
    const list = document.getElementById('bounty-list')!;
    list.innerHTML = '';

    const unlocks = this.host.getDungeonUnlocks?.();
    const visibleBounties = BOUNTY_LIST.filter((def) => {
      if (!unlocks) return true;
      if (def.id === 'bounty_wilds_kills' || def.id === 'bounty_hunter_loop') return unlocks.wilds;
      if (def.id === 'bounty_crypt_boss') return unlocks.crypt;
      if (def.id === 'bounty_volcano_boss') return unlocks.volcano;
      if (def.id === 'bounty_abyss_slayer') return unlocks.trials;
      if (def.id === 'bounty_frost_queen') return unlocks.frost;
      if (def.id === 'bounty_sky_seraphim') return unlocks.skycity;
      return true;
    });

    if (visibleBounties.length === 0) {
      list.innerHTML = `<div class="bounty-card"><div class="bounty-desc" style="color:#fde68a;">✦ 当前尚未解锁野外讨伐悬赏：请先与中央广场的【炼金师·澄月】和【铁匠·铁砧】对话推进主线剧情！</div></div>`;
      return;
    }

    for (const def of visibleBounties) {
      const prog = Math.min(def.targetCount, st.progress[def.id] ?? 0);
      const isClaimed = !def.repeatable && Boolean(st.claimed[def.id]);
      const isReady = !isClaimed && prog >= def.targetCount;
      const pct = Math.round((prog / Math.max(1, def.targetCount)) * 100);

      const matParts = (Object.entries(def.rewardMaterials) as [MaterialKey, number][]).map(
        ([k, v]) => `${MATERIAL_META[k].label}×${v}`,
      );
      const rewardStr = [
        `+${def.rewardGold} G`,
        ...matParts,
        def.rewardMarks ? `♛ 使徒印记×${def.rewardMarks}` : '',
        def.rewardEquip ? '✦ 高阶星辉/神话装备×1' : '',
      ]
        .filter(Boolean)
        .join(' · ');

      const card = document.createElement('div');
      card.className = `bounty-card${isReady ? ' ready' : isClaimed ? ' claimed' : ''}`;
      card.innerHTML = `
        <div>
          <div class="bounty-head">
            <span class="bounty-tag">${def.tagZh}</span>
            <span class="bounty-title">${def.titleZh}</span>
          </div>
          <div class="bounty-desc">${def.descZh}</div>
          <div class="bounty-rewards">赏金：${rewardStr}</div>
          <div class="bounty-prog-wrap">
            <div class="bounty-prog-track"><div class="bounty-prog-fill" style="width:${pct}%"></div></div>
            <span class="bounty-prog-text">${prog} / ${def.targetCount}</span>
          </div>
        </div>
        <div>
          ${
            isClaimed
              ? `<button class="bounty-btn done" disabled>已完成领取</button>`
              : isReady
                ? `<button class="bounty-btn claim" data-claim-bounty="${def.id}">✦ 领取赏金</button>`
                : `<button class="bounty-btn go" data-go-bounty="${def.id}">前往讨伐 →</button>`
          }
        </div>
      `;
      list.appendChild(card);
    }

    list.querySelectorAll<HTMLButtonElement>('[data-claim-bounty]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.claimBounty!;
        this.host!.onClaimBounty(id);
        this.renderBounties();
      });
    });
    list.querySelectorAll<HTMLButtonElement>('[data-go-bounty]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.goBounty!;
        const dest =
          id === 'bounty_frost_queen'
            ? 'frost'
            : id === 'bounty_sky_seraphim'
              ? 'skycity'
              : id === 'bounty_crypt_boss'
                ? 'crypt'
                : id === 'bounty_volcano_boss'
                  ? 'volcano'
                  : id === 'bounty_abyss_slayer'
                    ? 'trials'
                    : 'wilds';
        this.close();
        this.host!.onQuickTravel(dest);
      });
    });
  }

  private buildTooltipColumn(item: EquipItem, badgeText?: string, isNew = false): string {
    const eff = itemEffectiveStats(item);
    const rar = RARITY_META[item.rarity];
    const itemCls: HeroClassId =
      item.heroClass === 'mage' ||
      item.heroClass === 'assassin' ||
      item.heroClass === 'blade' ||
      item.heroClass === 'gunner'
        ? item.heroClass
        : 'knight';
    const curCls = this.host?.getHeroClass() ?? 'knight';
    const mismatch = itemCls !== curCls;
    const slotMeta = getClassSlotMeta(item.slot, itemCls);
    const ench = item.enchant ? ENCHANT_META[item.enchant] : null;
    const amp = item.ampLevel ?? 0;
    return `
      ${badgeText ? `<div class="tt-badge${isNew ? ' new' : ''}">${badgeText}</div>` : ''}
      <div class="tt-title" style="color:${rar.color}">${item.locked ? '🔒 ' : ''}${item.name} <span>+${item.enhance}${amp > 0 ? ` 红${amp}` : ''}</span></div>
      <div class="tt-cls${mismatch ? ' mismatch' : ''}">${CLASS_META[itemCls].shortZh} · ${CLASS_META[itemCls].nameZh}专属${mismatch ? '（当前职业不可穿戴）' : ''}</div>
      <div class="tt-meta">${rar.label} · ${slotMeta.label} · 评分 ${itemScore(item)}${item.locked ? ' · 已防误卖锁定' : ''}</div>
      <div class="tt-stats">攻击 +${eff.atk}　生命 +${eff.hp}<br/>魔力 +${eff.mp}　暴击 +${eff.crit}%</div>
      ${ench ? `<div class="tt-enchant" style="color:${ench.color}">● 附魔：${ench.nameZh}（${ench.descZh}）</div>` : ''}
      <div class="tt-affix">✦ ${item.affixText}</div>
    `;
  }

  private showTooltip(item: EquipItem, x: number, y: number, compareWith: EquipItem | null = null): void {
    const showDual = Boolean(compareWith && compareWith.uid !== item.uid);
    this.tooltip.classList.toggle('dual', showDual);

    if (showDual && compareWith) {
      const a = itemEffectiveStats(compareWith);
      const b = itemEffectiveStats(item);
      const fmtDelta = (label: string, diff: number) => {
        if (diff === 0) return '';
        const cls = diff > 0 ? 'pos' : 'neg';
        return `<span class="tt-delta ${cls}">${label} ${diff > 0 ? '+' : ''}${diff}</span>`;
      };
      const scoreDiff = itemScore(item) - itemScore(compareWith);
      const deltas = [
        fmtDelta('评分', scoreDiff),
        fmtDelta('攻', b.atk - a.atk),
        fmtDelta('血', b.hp - a.hp),
        fmtDelta('蓝', b.mp - a.mp),
        fmtDelta('暴', b.crit - a.crit),
      ]
        .filter(Boolean)
        .join('');

      this.tooltip.innerHTML = `
        <div class="tt-dual-grid">
          <div class="tt-col equipped-col">${this.buildTooltipColumn(compareWith, '当前穿戴', false)}</div>
          <div class="tt-col">
            ${this.buildTooltipColumn(item, '选中对比', true)}
            ${deltas ? `<div class="tt-delta-row">${deltas}</div>` : ''}
          </div>
        </div>
      `;
    } else {
      this.tooltip.innerHTML = this.buildTooltipColumn(item);
    }

    this.tooltip.classList.remove('hidden');
    this.moveTooltip(x, y);
  }

  private moveTooltip(clientX: number, clientY: number): void {
    const pad = 16;
    const isDual = this.tooltip.classList.contains('dual');
    const tw = isDual ? 476 : 244;
    const th = isDual ? 168 : 124;
    const left = Math.min(window.innerWidth - tw - pad, clientX + 16);
    const top = Math.min(window.innerHeight - th - pad, clientY + 14);
    this.tooltip.style.left = `${Math.max(8, left)}px`;
    this.tooltip.style.top = `${Math.max(8, top)}px`;
  }

  private hideTooltip(): void {
    this.tooltip.classList.add('hidden');
  }
}

export const rpgPanels = new RpgPanelsController();
