// Spiellogik – Portierung von SNCTRL.PAS / SnMain.pas (ohne DOM).
//
// Koordinaten sind wie im Original 1-basiert: x 1..25, y 1..20; Zeile/Spalte 0 und 26/21 sind der Rahmen.
// Die Schlange ist eine Liste von Feldern vom Schwanz (Index 0) bis zum Kopf (letzter Index).

import { COLS, ROWS, MAX_FOOD, MAX_HEARTS, isWall, isFood, isHeart } from './level.js';

/** Richtungen wie im Original: 1 rechts, 2 runter, 3 links, 4 hoch. */
export const RIGHT = 1, DOWN = 2, LEFT = 3, UP = 4;
export const DELTA = { 1: [1, 0], 2: [0, 1], 3: [-1, 0], 4: [0, -1] };
export const OPPOSITE = { 1: 3, 2: 4, 3: 1, 4: 2 };
export const DIR_LETTER = { 1: 'r', 2: 'd', 3: 'l', 4: 'u' };

export const START_LIVES = 3;
export const MAX_BODY = 38;          // Körperglieder zwischen Kopf und Schwanz (Body_02..Body_39)
export const TICK_MS = 250;          // Timer.Interval im Original

/** Richtungspuffer (RichtungsObjekt): merkt sich bis zu 4 Tastendrücke. */
class DirectionQueue {
  constructor() { this.clear(); }
  clear() { this.queue = []; this.last = RIGHT; }
  push(dir) {
    if (this.queue.length < 4) this.queue.push(dir);
    else this.queue[3] = dir;
  }
  next() {
    if (this.queue.length) this.last = this.queue.shift();
    return this.last;
  }
  /** Richtung, in die die Schlange nach den gepufferten Eingaben läuft. */
  get planned() { return this.queue.length ? this.queue[this.queue.length - 1] : this.last; }
}

export class SnakeGame {
  /**
   * @param {Array} levels  Levelliste (siehe level.js)
   * @param {(type: string, data?: object) => void} onEvent
   *   Ereignisse: eat, heart, crash, levelDone, allDone, gameOver, state
   */
  constructor(levels, onEvent = () => {}) {
    this.levels = levels;
    this.emit = onEvent;
    this.direction = new DirectionQueue();
    this.newGame();
  }

  /** Neues Spiel ab Level 1 (FormCreate im Original). */
  newGame() {
    this.lives = START_LIVES;
    this.score = 0;
    this.setState('idle');
    this.loadLevel(0);
  }

  /** 'idle' = kein Spiel aktiv, 'running' = läuft, 'paused' = unterbrochen. */
  setState(state) {
    this.state = state;
    this.emit('state', { state });
  }

  /** Start/Pause-Knopf (StartBtnClick). */
  toggle() {
    this.setState(this.state === 'running' ? 'paused' : 'running');
  }

  pause() {
    if (this.state === 'running') this.setState('paused');
  }

  get active() { return this.state !== 'idle'; }

  loadLevel(index) {
    this.levelIndex = index;
    this.level = this.levels[index];
    // Feld 27×22 inkl. Rahmen aus Mauern
    this.field = Array.from({ length: COLS + 2 }, (_, x) =>
      Array.from({ length: ROWS + 2 }, (_, y) =>
        (x === 0 || y === 0 || x === COLS + 1 || y === ROWS + 1) ? 50 : 0));
    this.foods = [];
    this.hearts = [];
    for (let y = 1; y <= ROWS; y++) for (let x = 1; x <= COLS; x++) {
      const c = this.level.grid[y - 1][x - 1];
      if (isWall(c)) this.field[x][y] = c;
      else if (isFood(c) && this.foods.length < MAX_FOOD) this.foods.push({ x, y, value: c - 60 });
      else if (isHeart(c) && this.hearts.length < MAX_HEARTS) this.hearts.push({ x, y, value: c - 70 });
    }
    this.ticks = 0;          // Zeitabzug
    this.growth = 0;         // Verlaengerung
    this.resetSnake();
  }

  resetSnake() {
    this.snake = [{ x: 1, y: 1 }, { x: 2, y: 1 }];
    this.headDir = RIGHT;
    this.direction.clear();
  }

  input(dir) {
    if (this.state === 'running') this.direction.push(dir);
  }

  get head() { return this.snake[this.snake.length - 1]; }
  get bodyLength() { return this.snake.length - 2; }

  /** Ein Zeittakt (TimerTimer + Kriechen). */
  tick() {
    if (this.state !== 'running') return;
    this.ticks++;
    const dir = this.direction.next();
    const [dx, dy] = DELTA[dir];
    const x = this.head.x + dx, y = this.head.y + dy;

    // Vorkommnisse: Futter, Herz oder Hindernis?
    const fi = this.foods.findIndex((f) => f.x === x && f.y === y);
    const hi = fi < 0 ? this.hearts.findIndex((h) => h.x === x && h.y === y) : -1;
    if (fi >= 0) {
      const food = this.foods.splice(fi, 1)[0];
      this.growth += food.value;
      this.score += 10;
      this.emit('eat', food);
    } else if (hi >= 0) {
      const heart = this.hearts.splice(hi, 1)[0];
      this.lives += heart.value;
      this.emit('heart', heart);
    } else if (this.field[x][y] !== 0 || this.snake.some((s) => s.x === x && s.y === y)) {
      this.crash();
      return;
    }

    this.snake.push({ x, y });
    this.headDir = dir;
    if (this.growth > 0 && this.bodyLength <= MAX_BODY) {
      this.growth--;                       // Schwanz bleibt liegen → Schlange wächst
    } else {
      this.growth = 0;
      this.snake.shift();                  // Schwanz rückt nach
    }

    if (this.foods.length === 0) this.levelComplete();
  }

  crash() {
    this.lives--;
    this.emit('crash', { lives: this.lives });
    if (this.lives > 0) {
      // Schlange zurück an den Start; die verlorene Länge wächst wieder nach
      this.growth += this.bodyLength;
      this.resetSnake();
      this.setState('paused');
    } else {
      this.setState('idle');
      this.emit('gameOver', { score: this.score, won: false });
    }
  }

  levelComplete() {
    // 200 Punkte Bonus, abzüglich 1 Punkt je 6 Takte (höchstens 100 Punkte Abzug)
    const bonus = 200 - Math.floor(Math.min(this.ticks, 600) / 6);
    this.score += bonus;
    this.setState('paused');
    const finished = this.levelIndex + 1;
    if (finished < this.levels.length) {
      this.emit('levelDone', { level: finished, bonus });
      this.loadLevel(finished);
    } else {
      const lifeBonus = this.lives * 20;
      this.score += lifeBonus;
      this.setState('idle');
      this.emit('allDone', { bonus, lifeBonus, score: this.score });
      this.emit('gameOver', { score: this.score, won: true });
    }
  }
}
