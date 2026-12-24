import {
  pickClearCard,
  type ClearCardReward,
  type ClearCardRow,
  type ClearCardSession,
} from '../core/clearCards';

export interface ClearCardsCallbacks {
  getGold: () => number;
  onCardPicked: (row: ClearCardRow, card: ClearCardReward, goldSpent: number) => void;
  onComplete: (session: ClearCardSession) => void;
}

class ClearCardsOverlayController {
  private overlay!: HTMLElement;
  private titleEl!: HTMLElement;
  private subEl!: HTMLElement;
  private goldEl!: HTMLElement;
  private freeRowEl!: HTMLElement;
  private bonusRowEl!: HTMLElement;
  private bonusLabelEl!: HTMLElement;
  private statusEl!: HTMLElement;
  private finishBtn!: HTMLButtonElement;

  private session: ClearCardSession | null = null;
  private cb: ClearCardsCallbacks | null = null;
  public isOpen = false;

  bind(cb: ClearCardsCallbacks): void {
    this.cb = cb;
    this.overlay = document.getElementById('clear-cards-overlay')!;
    this.titleEl = document.getElementById('cc-title')!;
    this.subEl = document.getElementById('cc-sub')!;
    this.goldEl = document.getElementById('cc-gold')!;
    this.freeRowEl = document.getElementById('cc-free-row')!;
    this.bonusRowEl = document.getElementById('cc-bonus-row')!;
    this.bonusLabelEl = document.getElementById('cc-bonus-label')!;
    this.statusEl = document.getElementById('cc-status')!;
    this.finishBtn = document.getElementById('btn-cc-finish') as HTMLButtonElement;

    this.finishBtn.addEventListener('click', () => this.finish());
  }

  open(session: ClearCardSession, dpsLine = ''): void {
    this.session = session;
    this.isOpen = true;
    this.titleEl.textContent = `✦ ${session.dungeonLabelZh} 通关翻牌 · 评价 【 ${session.grade} 】`;
    this.subEl.textContent =
      dpsLine || '点击任意 1 张上排免费翻牌，可花少量金币加翻下排【超级黄金牌】博毕业神话！';
    this.statusEl.textContent = '快捷键：按 1~4 翻上排免费牌 · 按 5~8 翻下排黄金牌 · Space 领奖凯旋';
    this.statusEl.style.color = '#cbd5e1';
    this.render();
    this.overlay.classList.remove('hidden');
  }

  close(): void {
    this.isOpen = false;
    this.session = null;
    this.overlay.classList.add('hidden');
  }

  pickByShortcut(row: ClearCardRow, index: number): void {
    if (!this.isOpen || !this.session) return;
    this.handlePick(row, index);
  }

  finish(): void {
    if (!this.isOpen || !this.session) return;
    const sess = this.session;
    this.close();
    this.cb?.onComplete(sess);
  }

  private handlePick(row: ClearCardRow, index: number): void {
    if (!this.session || !this.cb) return;
    const curGold = this.cb.getGold();
    const res = pickClearCard(this.session, row, index, curGold);
    if (!res.ok || !res.card) {
      this.statusEl.textContent = `⚠ ${res.error ?? '无法翻开该卡牌'}`;
      this.statusEl.style.color = '#fb7185';
      return;
    }
    this.cb.onCardPicked(row, res.card, res.goldSpent);
    const isJackpot = res.card.tier === 'mythic_gold' || res.card.tier === 'gold';
    this.statusEl.style.color = res.card.tier === 'mythic_gold' ? '#fde047' : isJackpot ? '#fbbf24' : '#67e8f9';
    this.statusEl.textContent =
      res.card.tier === 'mythic_gold'
        ? `👑 欧皇降临！！翻出【${res.card.titleZh}】！！`
        : `✦ 翻牌获得：【${res.card.titleZh}】！`;
    this.render();
  }

  private renderCard(card: ClearCardReward, keyHint: string, disabled: boolean): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    const tierCls = card.revealed ? ` tier-${card.tier}` : '';
    const stateCls = card.picked ? ' picked' : card.revealed ? ' unpicked-reveal' : '';
    const rowCls = card.row === 'bonus' ? ' bonus-card' : ' free-card';
    btn.className = `cc-card${rowCls}${tierCls}${stateCls}${disabled ? ' disabled' : ''}`;
    btn.disabled = disabled || card.revealed;

    if (!card.revealed) {
      btn.innerHTML = `
        <div class="cc-card-back">
          <span class="cc-key-badge">${keyHint}</span>
          <div class="cc-crest">${card.row === 'bonus' ? '♛' : '✦'}</div>
          <div class="cc-back-label">${card.row === 'bonus' ? '黄金加翻' : '免费翻牌'}</div>
          <div class="cc-back-sub">${card.row === 'bonus' ? '高概率闪超级金牌' : '点击翻开战利品'}</div>
        </div>
      `;
    } else {
      btn.innerHTML = `
        <div class="cc-card-front">
          <div class="cc-tier-badge">${card.badgeZh}${card.picked ? ' · 已选中' : ''}</div>
          <img class="cc-item-icon" src="${card.iconSrc}" alt="" />
          <div class="cc-item-title">${card.titleZh}</div>
          <div class="cc-item-sub">${card.subtitleZh}</div>
        </div>
      `;
    }

    if (!card.revealed && !disabled) {
      btn.addEventListener('click', () => this.handlePick(card.row, card.slotIndex));
    }
    return btn;
  }

  private render(): void {
    if (!this.session || !this.cb) return;
    const gold = this.cb.getGold();
    this.goldEl.textContent = `当前金币：${gold.toLocaleString()} G`;
    const canAffordBonus = gold >= this.session.bonusCostGold;
    this.bonusLabelEl.innerHTML =
      this.session.bonusPickedIndex !== null
        ? '♛ 下排 · 黄金加翻（已完成）'
        : `♛ 下排 · 黄金加翻（4选1 · 消耗 <strong>${this.session.bonusCostGold} G</strong>${canAffordBonus ? ' · 必含超级金牌神话/星辉！' : ' · ⚠ 金币不足'}）`;

    this.freeRowEl.innerHTML = '';
    this.session.freeCards.forEach((card, idx) => {
      this.freeRowEl.appendChild(this.renderCard(card, String(idx + 1), false));
    });

    this.bonusRowEl.innerHTML = '';
    this.session.bonusCards.forEach((card, idx) => {
      const disabled = this.session!.bonusPickedIndex === null && !canAffordBonus;
      this.bonusRowEl.appendChild(this.renderCard(card, String(idx + 5), disabled));
    });

    this.finishBtn.textContent =
      this.session.freePickedIndex === null
        ? '自动翻牌并凯旋（Space）'
        : this.session.bonusPickedIndex === null && canAffordBonus
          ? '不加翻 · 立即收下战利品凯旋（Space）'
          : '✦ 收下全部战利品凯旋！（Space）';
  }
}

export const clearCardsOverlay = new ClearCardsOverlayController();
