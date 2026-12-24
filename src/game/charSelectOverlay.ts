import { CLASS_META, computeHeroStats } from '../core/rpg';
import { MAX_CHARACTER_SLOTS, type AccountSaveV5, type CharacterSaveSlot, type GameSettings } from '../core/save';
import type { HeroClassId } from '../core/types';

export interface CharSelectCallbacks {
  getAccount: () => AccountSaveV5;
  onEnterCharacter: (charId: string) => void;
  onCreateCharacter: (name: string, heroClass: HeroClassId) => void;
  onDeleteCharacter: (charId: string) => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
}

const ALL_CLASSES: HeroClassId[] = ['blade', 'assassin', 'knight', 'mage'];

const CLASS_DESC: Record<HeroClassId, string> = {
  blade:
    '银白皇冠帝国女剑士，挥舞超巨型圣银符文巨剑。攻速灵动、自带高暴击与双段绯月剑气，兼具华丽连舞与爆发清屏。',
  assassin:
    '暗影中的影刃刺客，瞬影背刺直切敌后，配毒镖扇射与暗影连斩，拥有极高暴击与爆发收割能力。',
  knight:
    '安息镇守护骑士，重剑与圣盾兼修。三段重斩配霸体破盾，生存扎实、手感沉稳，适合正面硬刚领主。',
  mage:
    '操纵星穹与元素之力的远程秘法师。冰霜新星控场、雷霆魔盾护体、烈焰星射线与陨星天降远程毁灭全场。',
};

export class CharSelectOverlayController {
  private cb: CharSelectCallbacks | null = null;
  private overlay = document.getElementById('char-select-overlay')!;
  private slotsWrap = document.getElementById('char-slots-grid')!;
  private createPanel = document.getElementById('char-create-panel')!;
  private hallPanel = document.getElementById('char-hall-panel')!;
  private nameInput = document.getElementById('char-name-input') as HTMLInputElement;
  private previewImg = document.getElementById('create-preview-sprite') as HTMLImageElement;
  private previewPortrait = document.getElementById('create-preview-portrait') as HTMLImageElement;
  private previewTitle = document.getElementById('create-preview-title')!;
  private previewSub = document.getElementById('create-preview-sub')!;
  private previewDesc = document.getElementById('create-preview-desc')!;
  private previewSkills = document.getElementById('create-preview-skills')!;
  private stashHint = document.getElementById('hall-stash-hint')!;

  private settingsBackdrop = document.getElementById('settings-modal-backdrop')!;
  private selectedClass: HeroClassId = 'blade';
  private pendingDeleteId: string | null = null;
  public isOpen = false;
  public settingsOpen = false;

  bind(cb: CharSelectCallbacks): void {
    this.cb = cb;

    document.getElementById('btn-open-create')?.addEventListener('click', () => {
      this.showCreateMode();
    });
    document.getElementById('btn-cancel-create')?.addEventListener('click', () => {
      this.showHallMode();
    });
    document.getElementById('btn-confirm-create')?.addEventListener('click', () => {
      if (!this.cb) return;
      const rawName = this.nameInput.value.trim();
      const name = rawName || CLASS_META[this.selectedClass].nameZh;
      this.cb.onCreateCharacter(name, this.selectedClass);
    });

    document.querySelectorAll<HTMLButtonElement>('[data-pick-class]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cls = btn.dataset.pickClass as HeroClassId;
        if (cls === 'knight' || cls === 'mage' || cls === 'assassin' || cls === 'blade') {
          this.selectedClass = cls;
          this.renderCreatePreview();
        }
      });
    });

    // Settings modal bindings
    document.getElementById('btn-close-settings')?.addEventListener('click', () => this.closeSettings());
    this.settingsBackdrop.addEventListener('click', (e) => {
      if (e.target === this.settingsBackdrop) this.closeSettings();
    });

    const bindCheck = (id: string, key: keyof GameSettings) => {
      document.getElementById(id)?.addEventListener('change', (e) => {
        const checked = (e.target as HTMLInputElement).checked;
        this.cb?.onUpdateSettings({ [key]: checked } as Partial<GameSettings>);
      });
    };
    const bindRange = (id: string, labelId: string, key: keyof GameSettings) => {
      document.getElementById(id)?.addEventListener('input', (e) => {
        const val = Number((e.target as HTMLInputElement).value) / 100;
        const lbl = document.getElementById(labelId);
        if (lbl) lbl.textContent = `${Math.round(val * 100)}%`;
        this.cb?.onUpdateSettings({ [key]: val } as Partial<GameSettings>);
      });
    };

    bindCheck('set-sfx-on', 'sfxEnabled');
    bindCheck('set-bgm-on', 'bgmEnabled');
    bindCheck('set-shake-on', 'shakeEnabled');
    bindCheck('set-low-vfx', 'lowVfx');
    bindRange('set-sfx-vol', 'set-sfx-vol-val', 'sfxVolume');
    bindRange('set-bgm-vol', 'set-bgm-vol-val', 'bgmVolume');
  }

  open(forceCreateIfEmpty = true): void {
    this.isOpen = true;
    this.pendingDeleteId = null;
    document.getElementById('full-overlay')?.classList.add('hidden');
    this.overlay.classList.remove('hidden');
    const acc = this.cb?.getAccount();
    if (forceCreateIfEmpty && (!acc || acc.characters.length === 0)) {
      this.showCreateMode();
    } else {
      this.showHallMode();
    }
  }

  close(): void {
    this.isOpen = false;
    this.pendingDeleteId = null;
    this.overlay.classList.add('hidden');
  }

  openSettings(): void {
    if (!this.cb) return;
    const s = this.cb.getAccount().settings;
    (document.getElementById('set-sfx-on') as HTMLInputElement).checked = s.sfxEnabled;
    (document.getElementById('set-bgm-on') as HTMLInputElement).checked = s.bgmEnabled;
    (document.getElementById('set-shake-on') as HTMLInputElement).checked = s.shakeEnabled;
    (document.getElementById('set-low-vfx') as HTMLInputElement).checked = s.lowVfx;
    (document.getElementById('set-sfx-vol') as HTMLInputElement).value = String(Math.round(s.sfxVolume * 100));
    (document.getElementById('set-bgm-vol') as HTMLInputElement).value = String(Math.round(s.bgmVolume * 100));
    document.getElementById('set-sfx-vol-val')!.textContent = `${Math.round(s.sfxVolume * 100)}%`;
    document.getElementById('set-bgm-vol-val')!.textContent = `${Math.round(s.bgmVolume * 100)}%`;
    this.settingsOpen = true;
    this.settingsBackdrop.classList.remove('hidden');
  }

  closeSettings(): void {
    this.settingsOpen = false;
    this.settingsBackdrop.classList.add('hidden');
  }

  private showHallMode(): void {
    this.hallPanel.classList.remove('hidden');
    this.createPanel.classList.add('hidden');
    this.renderHall();
  }

  private showCreateMode(): void {
    this.hallPanel.classList.add('hidden');
    this.createPanel.classList.remove('hidden');
    this.nameInput.value = '';
    const cancelBtn = document.getElementById('btn-cancel-create');
    const hasChars = (this.cb?.getAccount().characters.length ?? 0) > 0;
    cancelBtn?.classList.toggle('hidden', !hasChars);
    this.renderCreatePreview();
  }

  private renderHall(): void {
    if (!this.cb) return;
    const acc = this.cb.getAccount();
    this.stashHint.textContent = `账号共享储藏箱：${acc.sharedStash.length} / 64 件装备 · 角色槽位 ${acc.characters.length} / ${MAX_CHARACTER_SLOTS}`;

    const createBtn = document.getElementById('btn-open-create') as HTMLButtonElement | null;
    if (createBtn) {
      createBtn.disabled = acc.characters.length >= MAX_CHARACTER_SLOTS;
      createBtn.textContent =
        acc.characters.length >= MAX_CHARACTER_SLOTS
          ? `角色槽位已满 (${MAX_CHARACTER_SLOTS}/${MAX_CHARACTER_SLOTS})`
          : '＋ 创建新角色';
    }

    this.slotsWrap.innerHTML = '';
    for (let i = 0; i < MAX_CHARACTER_SLOTS; i++) {
      const ch: CharacterSaveSlot | undefined = acc.characters[i];
      const card = document.createElement('div');
      if (!ch) {
        card.className = 'char-slot-card empty';
        card.innerHTML = `
          <div class="char-empty-plus">＋</div>
          <div class="char-empty-label">空角色槽位 ${i + 1}</div>
          <div class="char-empty-sub">点击创建新职业角色</div>
        `;
        card.addEventListener('click', () => this.showCreateMode());
        this.slotsWrap.appendChild(card);
        continue;
      }

      const meta = CLASS_META[ch.heroClass];
      const st = computeHeroStats(ch.inventory, ch.weaponPlus, ch.alloc, ch.heroClass);
      const isConfirmingDel = this.pendingDeleteId === ch.id;
      card.className = `char-slot-card filled cls-${ch.heroClass}${acc.activeCharacterId === ch.id ? ' active' : ''}`;
      card.innerHTML = `
        <div class="char-card-top">
          <span class="char-cls-pill cls-${ch.heroClass}">${meta.shortZh} · ${meta.nameZh}</span>
          <span class="char-lv-pill">Lv.${ch.heroLevel}</span>
        </div>
        <div class="char-card-stage">
          <img class="char-card-sprite" src="${meta.idleSpriteSrc}" alt="${ch.name}" />
        </div>
        <div class="char-card-name">${ch.name}</div>
        <div class="char-card-meta">战力 <strong>${st.combatPower}</strong> · 金币 ${ch.townGold} G</div>
        <div class="char-card-actions">
          <button class="gold-cta char-enter-btn" data-enter-char="${ch.id}">进入安息镇</button>
          ${
            isConfirmingDel
              ? `<button class="mini-sell-btn danger char-del-confirm" data-confirm-del="${ch.id}">确认删除?</button>`
              : `<button class="mini-sell-btn char-del-btn" data-ask-del="${ch.id}">删除</button>`
          }
        </div>
      `;
      this.slotsWrap.appendChild(card);
    }

    this.slotsWrap.querySelectorAll<HTMLButtonElement>('[data-enter-char]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cb?.onEnterCharacter(btn.dataset.enterChar!);
      });
    });
    this.slotsWrap.querySelectorAll<HTMLButtonElement>('[data-ask-del]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.pendingDeleteId = btn.dataset.askDel!;
        this.renderHall();
      });
    });
    this.slotsWrap.querySelectorAll<HTMLButtonElement>('[data-confirm-del]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.confirmDel!;
        this.pendingDeleteId = null;
        this.cb?.onDeleteCharacter(id);
        this.renderHall();
      });
    });
  }

  private renderCreatePreview(): void {
    const meta = CLASS_META[this.selectedClass];
    ALL_CLASSES.forEach((cls) => {
      document
        .querySelector<HTMLButtonElement>(`[data-pick-class="${cls}"]`)
        ?.classList.toggle('active', cls === this.selectedClass);
    });
    this.previewImg.src = meta.idleSpriteSrc;
    this.previewPortrait.src = meta.portraitSrc;
    this.previewTitle.textContent = meta.nameZh;
    this.previewSub.textContent = meta.titleZh;
    this.previewDesc.textContent = CLASS_DESC[this.selectedClass];
    this.nameInput.placeholder = `输入角色昵称（默认：${meta.nameZh}）`;
    this.previewSkills.innerHTML = [meta.skills.s1, meta.skills.s2, meta.skills.s3, meta.skills.s4]
      .map(
        (label, idx) => `
        <div class="create-skill-pill">
          <img src="./assets/icons/${meta.skillIcons[idx]}.png" alt="" />
          <span>${label}</span>
        </div>`,
      )
      .join('');
  }
}

export const charSelectOverlay = new CharSelectOverlayController();
