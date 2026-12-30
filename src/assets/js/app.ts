import confetti from 'canvas-confetti';
import Slot from '@js/Slot';
import SoundEffects from '@js/SoundEffects';
import {
  MAX_TICKETS, Member, buildPool, createMember, loadState, parseNames, saveState
} from '@js/members';
import {
  CardsPresenter, DrawMode, Presenter, RoulettePresenter, ShufflePresenter, isDrawMode
} from '@js/presenters';
import {
  BalloonPresenter, LadderPresenter, LottoPresenter, RacePresenter, SpotlightPresenter
} from '@js/gamePresenters';
import { GiftPresenter, MarblePresenter, SurvivalPresenter } from '@js/extraPresenters';

// Initialize slot machine
(() => {
  const drawButton = document.getElementById('draw-button') as HTMLButtonElement | null;
  const fullscreenButton = document.getElementById('fullscreen-button') as HTMLButtonElement | null;
  const settingsButton = document.getElementById('settings-button') as HTMLButtonElement | null;
  const settingsWrapper = document.getElementById('settings') as HTMLDivElement | null;
  const settingsContent = document.getElementById('settings-panel') as HTMLDivElement | null;
  const settingsSaveButton = document.getElementById('settings-save') as HTMLButtonElement | null;
  const sunburstSvg = document.getElementById('sunburst') as HTMLImageElement | null;
  const confettiCanvas = document.getElementById('confetti-canvas') as HTMLCanvasElement | null;
  const memberSummary = document.getElementById('member-summary') as HTMLParagraphElement | null;
  const memberListEl = document.getElementById('member-list') as HTMLUListElement | null;
  const openedGroup = document.getElementById('opened-group') as HTMLDetailsElement | null;
  const openedSummary = document.getElementById('opened-summary') as HTMLElement | null;
  const openedListEl = document.getElementById('opened-list') as HTMLUListElement | null;
  const memberAddInput = document.getElementById('member-add-input') as HTMLTextAreaElement | null;
  const memberAddButton = document.getElementById('member-add-button') as HTMLButtonElement | null;
  const memberMessage = document.getElementById('member-message') as HTMLParagraphElement | null;
  const memberResetTodayButton = document.getElementById('member-reset-today') as HTMLButtonElement | null;
  const memberResetWonButton = document.getElementById('member-reset-won') as HTMLButtonElement | null;
  const memberSelectAllButton = document.getElementById('member-select-all') as HTMLButtonElement | null;
  const memberSelectNoneButton = document.getElementById('member-select-none') as HTMLButtonElement | null;
  const removeNameFromListCheckbox = document.getElementById('remove-from-list') as HTMLInputElement | null;
  const enableSoundCheckbox = document.getElementById('enable-sound') as HTMLInputElement | null;

  // Graceful exit if necessary elements are not found
  if (!(
    drawButton
    && fullscreenButton
    && settingsButton
    && settingsWrapper
    && settingsContent
    && settingsSaveButton
    && openedGroup
    && openedSummary
    && openedListEl
    && sunburstSvg
    && confettiCanvas
    && memberSummary
    && memberListEl
    && memberAddInput
    && memberAddButton
    && memberMessage
    && memberResetTodayButton
    && memberResetWonButton
    && memberSelectAllButton
    && memberSelectNoneButton
    && removeNameFromListCheckbox
    && enableSoundCheckbox
  )) {
    console.error('One or more Element ID is invalid. This is possibly a bug.');
    return;
  }

  if (!(confettiCanvas instanceof HTMLCanvasElement)) {
    console.error('Confetti canvas is not an instance of Canvas. This is possibly a bug.');
    return;
  }

  const soundEffects = new SoundEffects();
  const MAX_REEL_ITEMS = 40;
  const CONFETTI_COLORS = ['#26ccff', '#a25afd', '#ff5e7e', '#88ff5a', '#fcff42', '#ffa62d', '#ff36ff'];
  let confettiAnimationId;

  /** Confeetti animation instance */
  const customConfetti = confetti.create(confettiCanvas, {
    resize: true,
    useWorker: true
  });

  /** Triggers cconfeetti animation until animation is canceled */
  const confettiAnimation = () => {
    const windowWidth = window.innerWidth || document.documentElement.clientWidth || document.getElementsByTagName('body')[0].clientWidth;
    const confettiScale = Math.max(0.5, Math.min(1, windowWidth / 1100));

    customConfetti({
      particleCount: 1,
      gravity: 0.8,
      spread: 90,
      origin: { y: 0.6 },
      colors: [CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)]],
      scalar: confettiScale
    });

    confettiAnimationId = window.requestAnimationFrame(confettiAnimation);
  };

  /** Function to stop the winning animation */
  const stopWinningAnimation = () => {
    if (confettiAnimationId) {
      window.cancelAnimationFrame(confettiAnimationId);
    }
    sunburstSvg.style.display = 'none';
  };

  const modeTabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.mode-tab'));
  const setModeTabsDisabled = (disabled: boolean) => {
    modeTabs.forEach((tab) => {
      // eslint-disable-next-line no-param-reassign
      tab.disabled = disabled;
    });
  };

  /**  Function to be trigger before spinning */
  const onSpinStart = () => {
    stopWinningAnimation();
    drawButton.disabled = true;
    settingsButton.disabled = true;
    setModeTabsDisabled(true);
    soundEffects.spin((MAX_REEL_ITEMS - 1) / 10);
  };

  /** 저장된 명단과 오늘 설정 */
  const state = loadState();

  /**  Functions to be trigger after spinning */
  const onSpinEnd = async (winner: string) => {
    if (state.removeWinner) {
      const member = state.members.find((m) => m.name === winner);
      if (member) {
        member.won = true;
        saveState(state);
      }
    }

    confettiAnimation();
    sunburstSvg.style.display = 'block';
    await soundEffects.win();
    drawButton.disabled = false;
    settingsButton.disabled = false;
    setModeTabsDisabled(false);
  };

  /** 슬롯 외 추첨 방식의 연출 담당 (슬롯은 Slot이 직접 연출) */
  type StageMode = Exclude<DrawMode, 'slot'>;
  const stageElement = (mode: StageMode) => document.getElementById(`${mode}-stage`) as HTMLElement;
  const stageElements: Record<StageMode, HTMLElement> = {
    roulette: stageElement('roulette'),
    cards: stageElement('cards'),
    shuffle: stageElement('shuffle'),
    race: stageElement('race'),
    ladder: stageElement('ladder'),
    balloon: stageElement('balloon'),
    spotlight: stageElement('spotlight'),
    lotto: stageElement('lotto'),
    survival: stageElement('survival'),
    marble: stageElement('marble'),
    gift: stageElement('gift')
  };
  const cardsPresenter = new CardsPresenter(stageElements.cards);
  const giftPresenter = new GiftPresenter(stageElements.gift);
  const presenters: Record<StageMode, Presenter> = {
    roulette: new RoulettePresenter(stageElements.roulette),
    cards: cardsPresenter,
    shuffle: new ShufflePresenter(stageElements.shuffle),
    race: new RacePresenter(stageElements.race),
    ladder: new LadderPresenter(stageElements.ladder),
    balloon: new BalloonPresenter(stageElements.balloon),
    spotlight: new SpotlightPresenter(stageElements.spotlight),
    lotto: new LottoPresenter(stageElements.lotto),
    survival: new SurvivalPresenter(stageElements.survival),
    marble: new MarblePresenter(stageElements.marble),
    gift: giftPresenter
  };
  const slotStage = document.getElementById('slot-stage') as HTMLElement;
  const luckyDraw = document.getElementById('lucky-draw') as HTMLElement;
  const WIDE_MODES: DrawMode[] = ['race', 'ladder', 'balloon', 'spotlight', 'lotto', 'survival', 'marble', 'gift'];
  let currentMode: DrawMode = state.mode;

  /** Slot instance */
  const slot: Slot = new Slot({
    reelContainerSelector: '#reel',
    maxReelItems: MAX_REEL_ITEMS,
    onSpinStart,
    onSpinEnd,
    onNameListChanged: () => {
      stopWinningAnimation();
      // 명단이 바뀌면 현재 방식의 대기 화면(룰렛 칸, 카드 등)도 새 명단으로 다시 그림
      if (currentMode !== 'slot') {
        presenters[currentMode].preview(slot.names);
      }
    }
  });

  slot.shouldRemoveWinnerFromNameList = state.removeWinner;
  soundEffects.mute = !state.sound;
  slot.names = buildPool(state.members, state.removeWinner);

  /** 추첨 방식 전환: 해당 무대만 보여주고 탭 선택 상태를 맞춘다 */
  const applyMode = (mode: DrawMode) => {
    currentMode = mode;
    stopWinningAnimation();
    slotStage.style.display = mode === 'slot' ? '' : 'none';
    // 무대가 큰 방식은 제목과 버튼 여백을 줄인다
    luckyDraw.classList.toggle('lucky-draw--wide', WIDE_MODES.includes(mode));
    (Object.keys(stageElements) as StageMode[]).forEach((key) => {
      stageElements[key].hidden = key !== mode;
    });
    modeTabs.forEach((tab) => {
      tab.setAttribute('aria-selected', String(tab.dataset.mode === mode));
    });
    if (mode !== 'slot') {
      presenters[mode].preview(slot.names);
    }
  };

  /** 현재 방식으로 추첨 시작. pickedIndex는 카드·선물상자 방식에서 직접 고른 번호 */
  const startDraw = (pickedIndex?: number) => {
    if (drawButton.disabled) {
      return;
    }

    if (!slot.names.length) {
      // eslint-disable-next-line no-use-before-define
      onSettingsOpen();
      return;
    }

    if (currentMode === 'slot') {
      slot.spin();
      return;
    }

    const presenter = presenters[currentMode];
    slot.drawWith((winner, pool) => presenter.play(winner, pool, pickedIndex));
  };

  modeTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const { mode } = tab.dataset;
      if (!isDrawMode(mode) || drawButton.disabled) {
        return;
      }
      applyMode(mode);
      state.mode = mode;
      saveState(state);
    });
  });

  cardsPresenter.onPick = (index) => startDraw(index);
  giftPresenter.onPick = (index) => startDraw(index);
  applyMode(currentMode);

  const showMessage = (text: string) => {
    memberMessage.textContent = text;
  };

  /** 설정을 바꾸는 즉시 이 기기에 저장하고 화면을 갱신한다 */
  const commit = (message = '') => {
    const saved = saveState(state);
    showMessage(saved ? message : '이 브라우저에서는 저장할 수 없습니다. 창을 닫으면 변경 내용이 사라집니다.');
    // eslint-disable-next-line no-use-before-define
    renderMembers();
  };

  const setMembers = (members: Member[], message: string) => {
    state.members = members;
    commit(message);
  };

  const createTextButton = (label: string, ariaLabel: string, onClick: () => void) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'member__action';
    button.textContent = label;
    button.setAttribute('aria-label', ariaLabel);
    button.addEventListener('click', onClick);
    return button;
  };

  /** 개방된 멤버 목록 (없으면 숨김) */
  const renderOpened = () => {
    openedGroup.hidden = !state.opened.length;
    openedSummary.textContent = `개방된 멤버 ${state.opened.length}명`;
    openedListEl.textContent = '';

    state.opened.forEach((name) => {
      const row = document.createElement('li');
      row.className = 'member';
      const label = document.createElement('span');
      label.className = 'member__name member__name--opened';
      label.textContent = name;
      row.appendChild(label);

      const withoutName = () => state.opened.filter((n) => n !== name);
      row.appendChild(createTextButton('복귀', `${name} 명단에 복귀`, () => {
        state.opened = withoutName();
        setMembers([...state.members, createMember(name, true)], `${name} 님을 명단에 복귀시켰습니다.`);
      }));
      row.appendChild(createTextButton('완전 삭제', `${name} 완전 삭제`, () => {
        if (!window.confirm(`${name} 님의 이름을 완전히 삭제할까요?`)) return;
        state.opened = withoutName();
        commit(`${name} 님을 완전히 삭제했습니다.`);
      }));
      openedListEl.appendChild(row);
    });
  };

  const renderMembers = () => {
    renderOpened();
    const { members } = state;
    const active = members.filter((m) => m.active);
    const tickets = active.reduce((sum, m) => sum + m.tickets, 0);
    memberSummary.textContent = `전체 ${members.length}명 · 오늘 추첨 대상 ${active.length}명 · 추첨권 ${tickets}장`;

    memberListEl.textContent = '';

    if (!members.length) {
      const empty = document.createElement('li');
      empty.className = 'member-empty';
      empty.textContent = '등록된 멤버가 없습니다. 아래에서 이름을 추가하세요.';
      memberListEl.appendChild(empty);
      return;
    }

    members.forEach((member, index) => {
      const row = document.createElement('li');
      row.className = `member${member.active ? '' : ' member--inactive'}`;

      // 오늘 추첨 대상 선택/해제
      const check = document.createElement('label');
      check.className = 'member__check';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = member.active;
      checkbox.addEventListener('change', () => {
        members[index].active = checkbox.checked;
        commit();
      });
      const name = document.createElement('span');
      name.className = 'member__name';
      name.textContent = member.name;
      check.appendChild(checkbox);
      check.appendChild(name);
      row.appendChild(check);

      if (member.won && removeNameFromListCheckbox.checked) {
        const badge = document.createElement('span');
        badge.className = 'member__badge';
        badge.textContent = '당첨';
        row.appendChild(badge);
      }

      // 추첨권 수 (선택된 멤버만 조절 가능)
      const stepper = document.createElement('span');
      stepper.className = 'member__tickets';

      const addStepButton = (label: string, delta: number, ariaLabel: string) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'member__step';
        button.textContent = label;
        button.setAttribute('aria-label', `${member.name} ${ariaLabel}`);
        button.disabled = !member.active
          || (delta < 0 ? member.tickets <= 1 : member.tickets >= MAX_TICKETS);
        button.addEventListener('click', () => {
          members[index].tickets = Math.min(MAX_TICKETS, Math.max(1, member.tickets + delta));
          commit();
        });
        return button;
      };

      const count = document.createElement('span');
      count.className = 'member__count';
      count.textContent = `${member.tickets}장`;

      stepper.appendChild(addStepButton('−', -1, '추첨권 줄이기'));
      stepper.appendChild(count);
      stepper.appendChild(addStepButton('+', 1, '추첨권 늘리기'));
      row.appendChild(stepper);

      const open = createTextButton('개방', `${member.name} 개방 처리`, () => {
        if (!window.confirm(`${member.name} 님을 개방 처리할까요?\n명단과 추첨에서 빠지며, 나중에 복귀시킬 수 있습니다.`)) {
          return;
        }
        state.opened.push(member.name);
        setMembers(state.members.filter((m) => m !== member), `${member.name} 님을 개방 처리했습니다.`);
      });
      row.appendChild(open);

      memberListEl.appendChild(row);
    });
  };

  /** To open the setting page */
  const onSettingsOpen = () => {
    removeNameFromListCheckbox.checked = state.removeWinner;
    enableSoundCheckbox.checked = !soundEffects.mute;
    memberAddInput.value = '';
    showMessage('');
    renderMembers();
    settingsWrapper.style.display = 'block';
  };

  /** To close the setting page */
  const onSettingsClose = () => {
    slot.shouldRemoveWinnerFromNameList = state.removeWinner;
    slot.names = buildPool(state.members, state.removeWinner);
    settingsContent.scrollTop = 0;
    settingsWrapper.style.display = 'none';
  };

  // Click handler for "Draw" button
  drawButton.addEventListener('click', () => startDraw());

  // Hide fullscreen button when it is not supported
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore - for older browsers support
  if (!(document.documentElement.requestFullscreen && document.exitFullscreen)) {
    fullscreenButton.remove();
  }

  // Click handler for "Fullscreen" button
  fullscreenButton.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
      return;
    }

    if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  });

  // Click handler for "Settings" button
  settingsButton.addEventListener('click', onSettingsOpen);

  /** 입력칸에 적힌 이름을 명단에 추가하고 바로 저장. 개방된 멤버를 다시 적으면 복귀 처리 */
  const addTypedMembers = () => {
    const existing = new Set(state.members.map((m) => m.name));
    const added: string[] = [];
    const duplicated: string[] = [];

    parseNames(memberAddInput.value).forEach((name) => {
      if (existing.has(name)) {
        duplicated.push(name);
        return;
      }
      existing.add(name);
      added.push(name);
    });

    memberAddInput.value = '';
    const parts: string[] = [];
    if (added.length) parts.push(`${added.length}명을 명단에 저장했습니다.`);
    if (duplicated.length) parts.push(`이미 있는 이름 건너뜀: ${duplicated.join(', ')}`);

    state.opened = state.opened.filter((name) => !existing.has(name));
    // 새로 추가한 멤버는 바로 오늘 추첨에 참여하도록 선택된 상태로 추가
    setMembers(
      [...state.members, ...added.map((name) => createMember(name, true))],
      parts.join(' ')
    );
  };

  memberAddButton.addEventListener('click', addTypedMembers);

  memberSelectAllButton.addEventListener('click', () => {
    setMembers(state.members.map((m) => ({ ...m, active: true })), '전체 멤버를 오늘 추첨 대상에 추가했습니다.');
  });

  memberSelectNoneButton.addEventListener('click', () => {
    setMembers(state.members.map((m) => ({ ...m, active: false })), '오늘 추첨 대상을 모두 해제했습니다.');
  });

  memberResetTodayButton.addEventListener('click', () => {
    if (!window.confirm('오늘 선택, 추첨권, 당첨 기록을 모두 초기화할까요?')) return;
    setMembers(state.members.map((m) => createMember(m.name)), '오늘 설정을 초기화했습니다.');
  });

  memberResetWonButton.addEventListener('click', () => {
    if (!window.confirm('당첨 기록을 초기화할까요?')) return;
    setMembers(state.members.map((m) => ({ ...m, won: false })), '당첨 기록을 초기화했습니다.');
  });

  removeNameFromListCheckbox.addEventListener('change', () => {
    state.removeWinner = removeNameFromListCheckbox.checked;
    commit();
  });

  enableSoundCheckbox.addEventListener('change', () => {
    state.sound = enableSoundCheckbox.checked;
    soundEffects.mute = !state.sound;
    commit();
  });

  // "완료" 버튼: 추가 버튼을 누르지 않고 적어만 둔 이름도 저장한 뒤 닫는다
  settingsSaveButton.addEventListener('click', () => {
    if (memberAddInput.value.trim()) {
      addTypedMembers();
    }
    onSettingsClose();
  });
})();
