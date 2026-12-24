import {
  BOON_MAP,
  computeBoonEffects,
  DUO_LIST,
  previewUnlockedDuos,
  SCHOOL_META,
  type BoonDef,
  type BoonId,
} from '../core/roguelike';

export interface RiftPickerCallbacks {
  onPick: (id: BoonId) => void;
  onReroll: () => void;
}

export class RoguelikeOverlayController {
  public pickerOpen = false;
  private overlay = document.getElementById('rift-boon-overlay')!;
  private titleEl = document.getElementById('rift-picker-title')!;
  private subEl = document.getElementById('rift-picker-sub')!;
  private cardsEl = document.getElementById('rift-boon-cards')!;
  private rerollBtn = document.getElementById('btn-rift-reroll') as HTMLButtonElement;
  private hudStrip = document.getElementById('hud-rift-bar')!;

  private currentChoices: BoonDef[] = [];
  private cb: RiftPickerCallbacks | null = null;

  constructor() {
    this.rerollBtn?.addEventListener('click', () => {
      if (!this.pickerOpen || !this.cb) return;
      this.cb.onReroll();
    });
  }

  openPicker(
    completedStage: number,
    choices: BoonDef[],
    pickedIds: BoonId[],
    rerollsLeft: number,
    cb: RiftPickerCallbacks,
  ): void {
    this.pickerOpen = true;
    this.currentChoices = choices;
    this.cb = cb;

    this.titleEl.textContent = `✦ 星渊轮回 · 第 ${completedStage} 关突破！选择 1 项异界祝福`;
    this.subEl.textContent = `已构筑 ${pickedIds.length} 项祝福 · 集齐两流派可自动激活【双重流派共鸣】 · 支持按键 1 / 2 / 3 速选`;
    this.rerollBtn.disabled = rerollsLeft <= 0;
    this.rerollBtn.textContent = rerollsLeft > 0 ? `🎲 重随祝福（剩余 ${rerollsLeft} 次）` : '🎲 本局重随已用完';

    this.cardsEl.innerHTML = '';
    choices.forEach((boon, idx) => {
      const sMeta = SCHOOL_META[boon.school];
      const unlockedDuos = previewUnlockedDuos(pickedIds, boon.id);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `rift-boon-card school-${boon.school} rarity-${boon.rarity}`;
      card.innerHTML = `
        <div class="boon-card-key">按键 ${idx + 1}</div>
        <div class="boon-school-tag" style="color:${sMeta.color}">${sMeta.icon} ${sMeta.labelZh}</div>
        <div class="boon-icon-orb">${boon.icon}</div>
        <div class="boon-name">${boon.nameZh}</div>
        <div class="boon-desc">${boon.descZh}</div>
        ${
          unlockedDuos.length > 0
            ? unlockedDuos
                .map(
                  (d) =>
                    `<div class="boon-duo-preview">✦ 激活共鸣【${d.icon} ${d.nameZh}】：${d.descZh}</div>`,
                )
                .join('')
            : ''
        }
        <div class="boon-pick-cta">选择此祝福 →</div>
      `;
      card.addEventListener('click', () => this.pickIndex(idx));
      this.cardsEl.appendChild(card);
    });

    this.overlay.classList.remove('hidden');
  }

  pickIndex(idx: number): boolean {
    if (!this.pickerOpen || !this.cb) return false;
    const target = this.currentChoices[idx];
    if (!target) return false;
    this.closePicker();
    this.cb.onPick(target.id);
    return true;
  }

  closePicker(): void {
    this.pickerOpen = false;
    this.overlay.classList.add('hidden');
  }

  renderHudStrip(visible: boolean, stage: number, pickedIds: BoonId[]): void {
    this.hudStrip.classList.toggle('hidden', !visible);
    if (!visible) return;
    const eff = computeBoonEffects(pickedIds);
    const boonChips = pickedIds
      .map((id) => {
        const b = BOON_MAP[id];
        if (!b) return '';
        const sm = SCHOOL_META[b.school];
        return `<span class="rift-chip" style="border-color:${sm.color}" title="${b.nameZh}：${b.descZh}">${b.icon} ${b.nameZh}</span>`;
      })
      .join('');
    const duoChips = eff.activeDuos
      .map((did) => {
        const d = DUO_LIST.find((x) => x.id === did);
        if (!d) return '';
        return `<span class="rift-chip duo" style="border-color:${d.color};color:${d.color}" title="${d.descZh}">${d.icon} ${d.nameZh}</span>`;
      })
      .join('');
    this.hudStrip.innerHTML = `
      <span class="rift-stage-badge">🎲 星渊轮回 ${stage}/5 关</span>
      ${boonChips || '<span class="rift-empty-tip">清完本关选择首项流派祝福</span>'}
      ${duoChips}
    `;
  }
}

export const roguelikeOverlay = new RoguelikeOverlayController();
