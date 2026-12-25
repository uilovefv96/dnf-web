import {
  STORY_SCENES,
  STORY_SCENE_ORDER,
  type ResolvedStoryLine,
  type ResolvedStoryScene,
  type StoryChoiceOption,
  type StorySceneId,
} from '../core/storyEngine';

export interface StoryTheatreCallbacks {
  onChoiceSelected: (sceneId: StorySceneId, choiceKey: string, option: StoryChoiceOption) => void;
  onSceneFinished: (sceneId: StorySceneId, isReplay: boolean) => void;
  onReplayScene: (sceneId: StorySceneId) => void;
  getStoryState: () => { chapter: number; seen: string[]; choices: Record<string, string> };
}

class StoryTheatreOverlayController {
  private overlay!: HTMLElement;
  private actBadgeEl!: HTMLElement;
  private sceneTitleEl!: HTMLElement;
  private progressEl!: HTMLElement;
  private leftPortraitWrap!: HTMLElement;
  private leftPortraitImg!: HTMLImageElement;
  private leftNameEl!: HTMLElement;
  private rightPortraitWrap!: HTMLElement;
  private rightPortraitImg!: HTMLImageElement;
  private rightNameEl!: HTMLElement;
  private speakerNameEl!: HTMLElement;
  private speakerMoodEl!: HTMLElement;
  private textEl!: HTMLElement;
  private choicesWrap!: HTMLElement;
  private nextHintEl!: HTMLElement;
  private skipBtn!: HTMLButtonElement;
  private dialogueBox!: HTMLElement;

  // Chronicle modal
  private chronOverlay!: HTMLElement;
  private chronList!: HTMLElement;
  private chronMeta!: HTMLElement;

  private cb: StoryTheatreCallbacks | null = null;
  private scene: ResolvedStoryScene | null = null;
  private isReplay = false;
  private lineIndex = 0;
  private fullText = '';
  private typedLen = 0;
  private typeTimer: number | null = null;
  private awaitingChoice = false;
  private replyOverlayLine: { speakerName: string; portrait: string | null; text: string } | null = null;

  public isOpen = false;
  public chronicleOpen = false;

  bind(cb: StoryTheatreCallbacks): void {
    this.cb = cb;
    this.overlay = document.getElementById('story-theatre-overlay')!;
    this.actBadgeEl = document.getElementById('st-act-badge')!;
    this.sceneTitleEl = document.getElementById('st-scene-title')!;
    this.progressEl = document.getElementById('st-progress')!;
    this.leftPortraitWrap = document.getElementById('st-left-wrap')!;
    this.leftPortraitImg = document.getElementById('st-left-img') as HTMLImageElement;
    this.leftNameEl = document.getElementById('st-left-name')!;
    this.rightPortraitWrap = document.getElementById('st-right-wrap')!;
    this.rightPortraitImg = document.getElementById('st-right-img') as HTMLImageElement;
    this.rightNameEl = document.getElementById('st-right-name')!;
    this.speakerNameEl = document.getElementById('st-speaker-name')!;
    this.speakerMoodEl = document.getElementById('st-speaker-mood')!;
    this.textEl = document.getElementById('st-text')!;
    this.choicesWrap = document.getElementById('st-choices')!;
    this.nextHintEl = document.getElementById('st-next-hint')!;
    this.skipBtn = document.getElementById('btn-st-skip') as HTMLButtonElement;
    this.dialogueBox = document.getElementById('st-dialogue-box')!;

    this.chronOverlay = document.getElementById('story-chronicle-overlay')!;
    this.chronList = document.getElementById('chron-list')!;
    this.chronMeta = document.getElementById('chron-meta')!;

    this.skipBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.finishScene();
    });
    this.dialogueBox.addEventListener('click', () => {
      if (this.awaitingChoice) return;
      this.advance();
    });

    document.getElementById('btn-close-chronicle')?.addEventListener('click', () => this.closeChronicle());
    this.chronOverlay.addEventListener('click', (e) => {
      if (e.target === this.chronOverlay) this.closeChronicle();
    });
  }

  playScene(scene: ResolvedStoryScene, isReplay = false): void {
    this.closeChronicle();
    this.scene = scene;
    this.isReplay = isReplay;
    this.lineIndex = 0;
    this.awaitingChoice = false;
    this.replyOverlayLine = null;
    this.isOpen = true;

    this.actBadgeEl.textContent = scene.actCode;
    this.sceneTitleEl.textContent = `${scene.titleZh} · ${scene.subtitleZh}`;
    this.overlay.dataset.backdrop = scene.backdrop;
    this.overlay.classList.remove('hidden');
    this.renderCurrentLine();
  }

  advance(): void {
    if (!this.isOpen || !this.scene) return;
    if (this.awaitingChoice) return;

    // If still typing, finish typing instantly!
    if (this.typedLen < this.fullText.length) {
      this.stopTyping();
      this.typedLen = this.fullText.length;
      this.textEl.textContent = this.fullText;
      this.maybeRevealChoices();
      return;
    }

    // If viewing a choice reply beat, move past the choice line
    if (this.replyOverlayLine) {
      this.replyOverlayLine = null;
      this.lineIndex += 1;
      if (this.lineIndex >= this.scene.lines.length) {
        this.finishScene();
      } else {
        this.renderCurrentLine();
      }
      return;
    }

    this.lineIndex += 1;
    if (this.lineIndex >= this.scene.lines.length) {
      this.finishScene();
    } else {
      this.renderCurrentLine();
    }
  }

  pickChoiceByIndex(idx: number): void {
    if (!this.isOpen || !this.awaitingChoice) return;
    const btns = this.choicesWrap.querySelectorAll<HTMLButtonElement>('button.st-choice-btn');
    btns[idx]?.click();
  }

  finishScene(): void {
    if (!this.scene) return;
    this.stopTyping();
    const finishedId = this.scene.id;
    const replay = this.isReplay;
    this.scene = null;
    this.isOpen = false;
    this.awaitingChoice = false;
    this.replyOverlayLine = null;
    this.overlay.classList.add('hidden');
    this.cb?.onSceneFinished(finishedId, replay);
  }

  openChronicle(): void {
    if (!this.cb) return;
    const st = this.cb.getStoryState();
    const unlockedCount = STORY_SCENE_ORDER.filter(
      (sid) => st.seen.includes(sid) || STORY_SCENES[sid].chapter <= st.chapter,
    ).length;
    const choiceDesc: string[] = [];
    if (st.choices.crypt_verdict) {
      choiceDesc.push(
        `古墓抉择：${st.choices.crypt_verdict === 'absolve' ? '✦ 星光安魂超度' : '⚔ 誓言复仇战勋'}`,
      );
    }
    if (st.choices.moon_trust) {
      choiceDesc.push(
        `暗月抉择：${st.choices.moon_trust === 'trust' ? '✦ 信任澄月共担' : '⚡ 质问真相并肩'}`,
      );
    }
    if (st.choices.frost_oath) {
      choiceDesc.push(
        `霜月抉择：${st.choices.frost_oath === 'awaken' ? '❄️ 融冰唤醒神智' : '💎 夺取绝对零度神核'}`,
      );
    }
    this.chronMeta.textContent = `已解锁剧幕 ${unlockedCount} / ${STORY_SCENE_ORDER.length}${choiceDesc.length ? ` · ${choiceDesc.join(' · ')}` : ''}`;

    this.chronList.innerHTML = '';
    for (const sid of STORY_SCENE_ORDER) {
      const def = STORY_SCENES[sid];
      const unlocked = st.seen.includes(sid) || def.chapter <= st.chapter;
      const row = document.createElement('div');
      row.className = `chron-row${unlocked ? ' unlocked' : ' locked'}`;
      row.innerHTML = `
        <div class="chron-row-left">
          <div class="chron-act">${def.actCode}</div>
          <div>
            <div class="chron-title">${unlocked ? def.titleZh : '？？？ · 未解锁剧情'}</div>
            <div class="chron-summary">${unlocked ? def.summaryZh : '推进主线任务或击败对应秘境领主解锁本幕剧情'}</div>
          </div>
        </div>
        <button type="button" class="mini-gold-btn chron-play-btn" ${unlocked ? '' : 'disabled'}>
          ${unlocked ? '▶ 重温剧场' : '🔒 未解锁'}
        </button>
      `;
      if (unlocked) {
        row.querySelector('.chron-play-btn')?.addEventListener('click', () => {
          this.cb?.onReplayScene(sid);
        });
      }
      this.chronList.appendChild(row);
    }

    this.chronicleOpen = true;
    this.chronOverlay.classList.remove('hidden');
  }

  closeChronicle(): void {
    this.chronicleOpen = false;
    this.chronOverlay.classList.add('hidden');
  }

  private renderCurrentLine(): void {
    if (!this.scene) return;
    const line: ResolvedStoryLine = this.scene.lines[this.lineIndex];
    this.progressEl.textContent = `${this.lineIndex + 1} / ${this.scene.lines.length}`;
    this.choicesWrap.classList.add('hidden');
    this.choicesWrap.innerHTML = '';
    this.awaitingChoice = false;

    // Portraits
    const isNarrator = line.speakerId === 'narrator';
    if (!isNarrator && line.leftPortrait) {
      this.leftPortraitWrap.classList.remove('hidden');
      this.leftPortraitImg.src = line.leftPortrait;
      this.leftNameEl.textContent = line.leftName;
      this.leftPortraitWrap.classList.toggle('speaking', line.side === 'left');
      this.leftPortraitWrap.classList.toggle('dimmed', line.side !== 'left');
    } else {
      this.leftPortraitWrap.classList.add('hidden');
    }

    if (!isNarrator && line.rightPortrait) {
      this.rightPortraitWrap.classList.remove('hidden');
      this.rightPortraitImg.src = line.rightPortrait;
      this.rightNameEl.textContent = line.rightName;
      this.rightPortraitWrap.classList.toggle('speaking', line.side === 'right');
      this.rightPortraitWrap.classList.toggle('dimmed', line.side !== 'right');
    } else {
      this.rightPortraitWrap.classList.add('hidden');
    }

    this.speakerNameEl.textContent = isNarrator
      ? '✦ 编年史旁白'
      : line.speakerName === line.speakerTitle
        ? line.speakerName
        : `${line.speakerName}  ·  ${line.speakerTitle}`;
    this.speakerMoodEl.textContent = line.moodZh ?? '';
    this.speakerMoodEl.classList.toggle('hidden', !line.moodZh);
    this.dialogueBox.classList.toggle('narrator-mode', isNarrator);

    this.startTyping(line.text);
  }

  private startTyping(text: string): void {
    this.stopTyping();
    this.fullText = text;
    this.typedLen = 0;
    this.textEl.textContent = '';
    this.nextHintEl.textContent = '点击或按 Space 跳过打字…';
    this.typeTimer = window.setInterval(() => {
      this.typedLen = Math.min(this.fullText.length, this.typedLen + 2);
      this.textEl.textContent = this.fullText.slice(0, this.typedLen);
      if (this.typedLen >= this.fullText.length) {
        this.stopTyping();
        this.maybeRevealChoices();
      }
    }, 22);
  }

  private stopTyping(): void {
    if (this.typeTimer !== null) {
      window.clearInterval(this.typeTimer);
      this.typeTimer = null;
    }
  }

  private maybeRevealChoices(): void {
    if (!this.scene || this.replyOverlayLine) {
      this.nextHintEl.textContent = '点击或按 Space 继续 ▸';
      return;
    }
    const line = this.scene.lines[this.lineIndex];
    if (line.choiceKey && line.choices && line.choices.length > 0) {
      this.awaitingChoice = true;
      this.nextHintEl.textContent = '请选择剧情分支（或按数字键 1 / 2）';
      this.choicesWrap.innerHTML = '';
      line.choices.forEach((opt, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'st-choice-btn';
        btn.innerHTML = `
          <div class="st-choice-main"><span class="st-choice-num">${idx + 1}</span> ${opt.labelZh}</div>
          <div class="st-choice-hint">${opt.hintZh}</div>
        `;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!this.scene) return;
          this.awaitingChoice = false;
          this.choicesWrap.classList.add('hidden');
          if (!this.isReplay) {
            this.cb?.onChoiceSelected(this.scene.id, line.choiceKey!, opt);
          }
          // Show the actor's tailored reaction line right away!
          this.replyOverlayLine = {
            speakerName: opt.replySpeakerName,
            portrait: opt.replyPortrait,
            text: opt.replyText,
          };
          this.speakerNameEl.textContent = opt.replySpeakerName;
          this.speakerMoodEl.textContent = '分支回应';
          this.speakerMoodEl.classList.remove('hidden');
          this.leftPortraitWrap.classList.remove('speaking');
          this.leftPortraitWrap.classList.add('dimmed');
          if (opt.replyPortrait) {
            this.rightPortraitImg.src = opt.replyPortrait;
            this.rightPortraitWrap.classList.remove('hidden', 'dimmed');
            this.rightPortraitWrap.classList.add('speaking');
          }
          this.startTyping(opt.replyText);
        });
        this.choicesWrap.appendChild(btn);
      });
      this.choicesWrap.classList.remove('hidden');
    } else {
      this.nextHintEl.textContent =
        this.lineIndex + 1 >= this.scene.lines.length ? '点击或按 Space 完成本幕剧情 ✦' : '点击或按 Space 继续 ▸';
    }
  }
}

export const storyTheatreOverlay = new StoryTheatreOverlayController();
