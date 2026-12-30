/* eslint-disable max-classes-per-file */
/**
 * 추가 추첨 방식: 서바이벌, 구슬 레이스, 선물상자.
 * 당첨자는 Slot이 먼저 정하고, 여기서는 그 결과를 보여주는 연출만 한다.
 */
import {
  Presenter, createWinnerLabel, randomInt, showWinner, shuffled, sleep
} from '@js/presenters';
import {
  COLORS, EMPTY_TEXT, FONT, MAX_ON_STAGE, animate, createEmpty, pickCast
} from '@js/gamePresenters';

/* -------------------------------------------------------------------------- */
/* 서바이벌: 라운드마다 절반씩 탈락하고, 마지막 3명에서 1명이 남는다           */
/* -------------------------------------------------------------------------- */

const FINALISTS = 3;

export class SurvivalPresenter implements Presenter {
  private status: HTMLParagraphElement;

  private board: HTMLDivElement;

  private winnerLabel: HTMLDivElement;

  private tiles = new Map<string, HTMLDivElement>();

  constructor(container: HTMLElement) {
    this.status = document.createElement('p');
    this.status.className = 'survival__status';
    this.board = document.createElement('div');
    this.board.className = 'survival';
    this.winnerLabel = createWinnerLabel();
    container.appendChild(this.status);
    container.appendChild(this.board);
    container.appendChild(this.winnerLabel);
  }

  /** 남은 사람만 다시 그린다. 인원이 줄수록 이름이 커진다 */
  private render(names: string[], status: string) {
    this.status.textContent = status;
    this.board.textContent = '';
    this.tiles.clear();
    if (!names.length) {
      this.board.appendChild(createEmpty(EMPTY_TEXT));
      return;
    }
    const columns = names.length <= FINALISTS
      ? names.length
      : Math.min(10, Math.ceil(Math.sqrt(names.length * 1.3)));
    this.board.style.setProperty('--columns', String(columns));
    this.board.style.setProperty('--rows', String(Math.ceil(names.length / columns)));
    names.forEach((name) => {
      const tile = document.createElement('div');
      tile.className = 'survival__tile';
      tile.textContent = name;
      this.board.appendChild(tile);
      this.tiles.set(name, tile);
    });
  }

  private mark(names: string[], modifier: string) {
    names.forEach((name) => this.tiles.get(name)?.classList.add(`survival__tile--${modifier}`));
  }

  preview(pool: string[]) {
    showWinner(this.winnerLabel, null);
    const names = pickCast(pool, MAX_ON_STAGE);
    this.render(names, names.length ? `참가자 ${names.length}명` : '');
  }

  /* eslint-disable no-await-in-loop */
  async play(winner: string, pool: string[]) {
    showWinner(this.winnerLabel, null);
    let alive = pickCast(pool, MAX_ON_STAGE, winner);

    for (let round = 1; alive.length > FINALISTS; round += 1) {
      const keep = Math.max(FINALISTS, Math.ceil(alive.length / 2));
      this.render(alive, `${round}라운드 · ${alive.length}명 중 ${keep}명 생존`);
      this.board.classList.add('survival--tense');
      await sleep(900);
      this.board.classList.remove('survival--tense');

      const out = shuffled(alive.filter((name) => name !== winner)).slice(0, alive.length - keep);
      this.mark(out, 'out');
      await sleep(850);
      alive = alive.filter((name) => !out.includes(name));
    }

    if (alive.length > 1) {
      this.render(alive, `최종 ${alive.length}인`);
      await sleep(900);
      const losers = shuffled(alive.filter((name) => name !== winner));
      while (losers.length) {
        this.board.classList.add('survival--tense');
        await sleep(1100);
        this.board.classList.remove('survival--tense');
        this.mark([losers.pop() as string], 'out');
        await sleep(500);
      }
    } else {
      this.render(alive, '');
    }

    this.status.textContent = '최후의 1인';
    this.mark([winner], 'win');
    await sleep(700);
    showWinner(this.winnerLabel, winner);
  }
  /* eslint-enable no-await-in-loop */
}

/* -------------------------------------------------------------------------- */
/* 구슬 레이스: 핀 사이로 굴러 내려가 결승선에 가장 먼저 닿는 구슬이 당첨      */
/* -------------------------------------------------------------------------- */

const MARBLE_MS = 7500;
const MARBLE_SCALE = 2;
const MARBLE_MAX_STEPS = 6000;
const GRAVITY = 0.015;

interface Marble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 구슬마다 조금씩 다른 무게감. 출발 순서와 상관없이 순위가 뒤바뀌게 한다 */
  pull: number;
}

interface Pin {
  x: number;
  y: number;
}

interface MarbleTrack {
  width: number;
  height: number;
  radius: number;
  pinRadius: number;
  finish: number;
  pins: Pin[];
  start: Marble[];
}

export class MarblePresenter implements Presenter {
  private canvas: HTMLCanvasElement;

  private winnerLabel: HTMLDivElement;

  constructor(container: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'marble';
    this.winnerLabel = createWinnerLabel();
    container.appendChild(this.canvas);
    container.appendChild(this.winnerLabel);
  }

  /** 화면 크기와 인원에 맞춰 구슬 크기, 출발 위치, 핀 배치를 정한다 */
  private buildTrack(count: number): MarbleTrack {
    const width = this.canvas.clientWidth || 900;
    const height = this.canvas.clientHeight || 460;
    this.canvas.width = width * MARBLE_SCALE;
    this.canvas.height = height * MARBLE_SCALE;

    const radius = Math.max(8, Math.min(
      22,
      Math.sqrt((width * height * 0.1) / (Math.PI * Math.max(1, count)))
    ));
    const pinRadius = Math.max(3, radius * 0.28);
    const finish = height - Math.max(30, radius * 2);

    const cell = radius * 2.3;
    // 어느 쪽도 유리해 보이지 않도록 모든 줄을 같은 간격으로 화면 폭 전체에 고르게 세운다
    const rows = Math.max(1, Math.ceil(count / Math.max(1, Math.floor((width - radius) / cell))));
    const perRow = Math.max(1, Math.ceil(count / rows));
    const start = Array.from({ length: count }, (_, i) => ({
      x: (width / perRow) * ((i % perRow) + 0.5) + (Math.random() - 0.5) * 2,
      y: radius + 4 + Math.floor(i / perRow) * cell,
      vx: 0,
      vy: 0,
      pull: 0.75 + Math.random() * 0.5
    }));

    // 핀 사이(와 벽 사이)는 구슬이 끼지 않고 지나갈 만큼 띄운다.
    // 한 줄 걸러 벽에도 핀을 붙여, 벽을 타고 곧장 떨어지는 지름길이 없게 한다
    const columns = Math.max(1, Math.floor(width / (radius * 4.4 + pinRadius * 2)));
    const gapX = width / columns;
    const gapY = radius * 2.8;
    const pins: Pin[] = [];
    const pinTop = radius * 2 + 4 + rows * cell;
    for (let row = 0, y = pinTop; y < finish - radius * 2; row += 1, y += gapY) {
      for (let x = row % 2 ? gapX / 2 : 0; x <= width + 1; x += gapX) {
        pins.push({ x, y });
      }
    }
    return {
      width, height, radius, pinRadius, finish, pins, start
    };
  }

  /**
   * 경주를 미리 끝까지 계산해 매 순간의 위치를 기록한다.
   * 가장 먼저 들어온 구슬 번호를 알 수 있으므로, 그 구슬에 당첨자 이름을 붙이면 된다.
   */
  private static simulate(track: MarbleTrack): { frames: Float32Array[]; first: number } {
    const {
      width, radius, pinRadius, finish, pins
    } = track;
    const marbles = track.start.map((m) => ({ ...m }));
    const frames: Float32Array[] = [];
    const reach = radius + pinRadius;
    let first = -1;

    /* eslint-disable no-param-reassign */
    for (let step = 0; step < MARBLE_MAX_STEPS && first < 0; step += 1) {
      marbles.forEach((m) => {
        m.vy += GRAVITY * m.pull;
        m.vx += (Math.random() - 0.5) * 0.06;
        m.vx *= 0.995;
        m.vy *= 0.995;
        m.x += m.vx;
        m.y += m.vy;

        pins.forEach((pin) => {
          const dx = m.x - pin.x;
          const dy = m.y - pin.y;
          if (Math.abs(dx) >= reach || Math.abs(dy) >= reach) return;
          const distance = Math.hypot(dx, dy) || 0.01;
          if (distance >= reach) return;
          const nx = dx / distance;
          const ny = dy / distance;
          m.x = pin.x + nx * reach;
          m.y = pin.y + ny * reach;
          const speed = m.vx * nx + m.vy * ny;
          if (speed < 0) {
            m.vx -= 1.55 * speed * nx;
            m.vy -= 1.55 * speed * ny;
          }
          // 핀 꼭대기에 멈춰 서지 않도록 옆으로 살짝 민다
          m.vx += (Math.random() - 0.5) * 0.25;
        });
      });

      // 구슬끼리 부딪힘
      for (let i = 0; i < marbles.length; i += 1) {
        for (let j = i + 1; j < marbles.length; j += 1) {
          const a = marbles[i];
          const b = marbles[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distance = Math.hypot(dx, dy) || 0.01;
          if (distance < radius * 2) {
            const nx = dx / distance;
            const ny = dy / distance;
            const overlap = (radius * 2 - distance) / 2;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;
            const speed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
            if (speed < 0) {
              a.vx += speed * 0.8 * nx;
              a.vy += speed * 0.8 * ny;
              b.vx -= speed * 0.8 * nx;
              b.vy -= speed * 0.8 * ny;
            }
          }
        }
      }

      const frame = new Float32Array(marbles.length * 2);
      let lead = 0;
      marbles.forEach((m, i) => {
        if (m.x < radius || m.x > width - radius) {
          m.x = Math.max(radius, Math.min(width - radius, m.x));
          m.vx *= -0.6;
        }
        frame[i * 2] = m.x;
        frame[i * 2 + 1] = m.y;
        if (m.y > marbles[lead].y) lead = i;
      });
      frames.push(frame);
      if (marbles[lead].y + radius >= finish || step === MARBLE_MAX_STEPS - 1) {
        first = lead;
      }
    }
    /* eslint-enable no-param-reassign */
    return { frames, first };
  }

  private paint(names: string[], track: MarbleTrack, at: (i: number) => Pin, win = -1, grow = 0) {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    const { width, height, radius } = track;
    ctx.setTransform(MARBLE_SCALE, 0, 0, MARBLE_SCALE, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (!names.length) {
      ctx.fillStyle = '#999999';
      ctx.font = `700 20px ${FONT}`;
      ctx.fillText(EMPTY_TEXT, width / 2, height / 2, width - 24);
      return;
    }

    // 결승선 (체크무늬)
    const check = 10;
    for (let x = 0; x < width; x += check) {
      for (let row = 0; row < 2; row += 1) {
        ctx.fillStyle = (x / check + row) % 2 ? '#ffffff' : '#1b1b1b';
        ctx.fillRect(x, track.finish + row * check, check, check);
      }
    }

    ctx.fillStyle = '#c9b88f';
    track.pins.forEach((pin) => {
      ctx.beginPath();
      ctx.arc(pin.x, pin.y, track.pinRadius, 0, Math.PI * 2);
      ctx.fill();
    });

    const drawMarble = (i: number) => {
      const isWinner = i === win;
      const r = isWinner ? radius + grow * (Math.min(width, height) * 0.2 - radius) : radius;
      const point = at(i);
      // 당첨 구슬이 커질 때 화면 밖으로 잘리지 않게 한다
      const x = isWinner ? Math.max(r + 4, Math.min(width - r - 4, point.x)) : point.x;
      const y = isWinner ? Math.min(height - r - 4, point.y) : point.y;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = COLORS[i % COLORS.length];
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x - r * 0.35, y - r * 0.45, r * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fill();

      // 구슬이 작아도 이름이 읽히도록 테두리를 두른 글자를 쓴다
      ctx.font = `900 ${Math.max(11, r * (isWinner ? 0.55 : 0.72))}px ${FONT}`;
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.strokeText(names[i], x, y);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(names[i], x, y);
    };

    ctx.globalAlpha = grow ? 1 - grow * 0.7 : 1;
    names.forEach((_, i) => { if (i !== win) drawMarble(i); });
    ctx.globalAlpha = 1;
    if (win >= 0) drawMarble(win);
  }

  preview(pool: string[]) {
    showWinner(this.winnerLabel, null);
    const names = pickCast(pool, MAX_ON_STAGE);
    const track = this.buildTrack(names.length);
    this.paint(names, track, (i) => track.start[i]);
  }

  async play(winner: string, pool: string[]) {
    showWinner(this.winnerLabel, null);
    const names = pickCast(pool, MAX_ON_STAGE, winner);
    const track = this.buildTrack(names.length);
    const { frames, first } = MarblePresenter.simulate(track);

    // 1등으로 들어올 구슬에 당첨자 이름을 붙인다
    const winnerIndex = names.indexOf(winner);
    [names[winnerIndex], names[first]] = [names[first], names[winnerIndex]];

    const show = (position: number, win = -1, grow = 0) => {
      // 기록된 두 순간 사이를 이어서 움직임이 끊겨 보이지 않게 한다
      const exact = position * (frames.length - 1);
      const from = frames[Math.floor(exact)];
      const to = frames[Math.min(frames.length - 1, Math.floor(exact) + 1)];
      const ratio = exact % 1;
      const between = (k: number) => from[k] + (to[k] - from[k]) * ratio;
      this.paint(names, track, (i) => ({ x: between(i * 2), y: between(i * 2 + 1) }), win, grow);
    };

    // 결승선 직전에는 느린 화면으로 보여 준다
    await animate(MARBLE_MS, (elapsed) => {
      const t = elapsed / MARBLE_MS;
      show(t < 0.75 ? t * 1.2 : 0.9 + (t - 0.75) * 0.4);
    });
    await animate(700, (elapsed) => show(1, first, elapsed / 700));
    showWinner(this.winnerLabel, winner);
  }
}

/* -------------------------------------------------------------------------- */
/* 선물상자: 상자 하나를 골라 열면 당첨자 이름이 나온다                        */
/* -------------------------------------------------------------------------- */

const GIFT_COUNT = 8;

export class GiftPresenter implements Presenter {
  private grid: HTMLDivElement;

  private winnerLabel: HTMLDivElement;

  private boxes: HTMLButtonElement[] = [];

  /** 상자를 직접 눌렀을 때 호출 (상자 번호, 0부터) */
  public onPick?: (index: number) => void;

  constructor(container: HTMLElement) {
    this.grid = document.createElement('div');
    this.grid.className = 'gifts';
    this.winnerLabel = createWinnerLabel();
    container.appendChild(this.grid);
    container.appendChild(this.winnerLabel);
  }

  private render(hasPeople: boolean) {
    this.grid.textContent = '';
    this.grid.classList.remove('gifts--opened');
    if (!hasPeople) {
      this.boxes = [];
      this.grid.appendChild(createEmpty(EMPTY_TEXT));
      return;
    }
    this.boxes = Array.from({ length: GIFT_COUNT }, (_, index) => {
      const box = document.createElement('button');
      box.type = 'button';
      box.className = 'gift';
      box.style.setProperty('--gift-color', COLORS[index % COLORS.length]);
      box.setAttribute('aria-label', `${index + 1}번 선물상자 열기`);
      ['name', 'lid', 'body'].forEach((part) => {
        const el = document.createElement('span');
        el.className = `gift__${part}`;
        if (part === 'body') el.textContent = String(index + 1);
        box.appendChild(el);
      });
      box.addEventListener('click', () => {
        if (this.onPick) this.onPick(index);
      });
      this.grid.appendChild(box);
      return box;
    });
  }

  preview(pool: string[]) {
    showWinner(this.winnerLabel, null);
    this.render(pool.length > 0);
  }

  async play(winner: string, pool: string[], pickedIndex?: number) {
    showWinner(this.winnerLabel, null);
    this.render(pool.length > 0);

    // 직접 고르지 않았으면 모든 상자가 흔들리다가 하나가 정해진다
    if (pickedIndex === undefined) {
      /* eslint-disable no-param-reassign */
      this.boxes.forEach((box) => {
        box.style.animationDelay = `${-randomInt(400)}ms`;
        box.classList.add('gift--shake');
      });
      await sleep(1500);
      this.boxes.forEach((box) => {
        box.style.animationDelay = '';
        box.classList.remove('gift--shake');
      });
      /* eslint-enable no-param-reassign */
    }

    const target = this.boxes[pickedIndex ?? randomInt(this.boxes.length)];
    this.grid.classList.add('gifts--opened');
    target.classList.add('gift--picked', 'gift--shake');
    await sleep(1600);
    target.classList.remove('gift--shake');
    (target.querySelector('.gift__name') as HTMLElement).textContent = winner;
    target.classList.add('gift--open');
    await sleep(900);
    showWinner(this.winnerLabel, winner);
  }
}
