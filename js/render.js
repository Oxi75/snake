// Zeichnen des Spielfelds mit den Original-Sprites (20×20 px).
// Die Zeichenfläche umfasst das ganze Feld 27×22 inkl. Mauerrahmen = 540×440 px.

import { COLS, ROWS, CELL, START_CELLS, isWall, isFood, isHeart, loadImage } from './level.js';

export const WIDTH = (COLS + 2) * CELL;
export const HEIGHT = (ROWS + 2) * CELL;
const BG_COLOR = '#ababab';

const SPRITES = [
  'body', 'apfel', 'herz', 'mauer',
  'kopf_r', 'kopf_d', 'kopf_l', 'kopf_u',
  'sende_r', 'sende_d', 'sende_l', 'sende_u',
];

export async function loadSprites() {
  const entries = await Promise.all(
    SPRITES.map(async (n) => [n, await loadImage(`assets/sprites/${n}.png`)]));
  return Object.fromEntries(entries);
}

const bgCache = new Map();
/** Hintergrundbild laden (mit Cache); null → einfarbig grau. */
export async function loadBackground(src) {
  if (!src) return null;
  if (!bgCache.has(src)) bgCache.set(src, loadImage(src).catch(() => null));
  return bgCache.get(src);
}

const px = (cellIndex) => cellIndex * CELL;   // x/y (1-basiert, Rahmen = 0) → Pixel

function drawCell(ctx, img, x, y) {
  ctx.drawImage(img, px(x), px(y), CELL, CELL);
}

/** Rahmen, Hintergrund und (optional) Mauern zeichnen. */
export function drawField(ctx, sprites, { background, grid, drawWalls }) {
  ctx.imageSmoothingEnabled = false;
  for (let x = 0; x < COLS + 2; x++) {
    drawCell(ctx, sprites.mauer, x, 0);
    drawCell(ctx, sprites.mauer, x, ROWS + 1);
  }
  for (let y = 1; y <= ROWS; y++) {
    drawCell(ctx, sprites.mauer, 0, y);
    drawCell(ctx, sprites.mauer, COLS + 1, y);
  }
  if (background) ctx.drawImage(background, CELL, CELL, COLS * CELL, ROWS * CELL);
  else {
    ctx.fillStyle = BG_COLOR;
    ctx.fillRect(CELL, CELL, COLS * CELL, ROWS * CELL);
  }
  if (drawWalls && grid) {
    for (let y = 1; y <= ROWS; y++) for (let x = 1; x <= COLS; x++) {
      if (isWall(grid[y - 1][x - 1])) drawCell(ctx, sprites.mauer, x, y);
    }
  }
}

const LETTER = { 1: 'r', 2: 'd', 3: 'l', 4: 'u' };

function dirBetween(from, to) {
  if (to.x > from.x) return 'r';
  if (to.y > from.y) return 'd';
  if (to.x < from.x) return 'l';
  return 'u';
}

/** Schlange zeichnen: Schwanz → Körper → Kopf. */
export function drawSnake(ctx, sprites, snake, headDir) {
  const tail = snake[0];
  drawCell(ctx, sprites['sende_' + dirBetween(tail, snake[1])], tail.x, tail.y);
  for (let i = 1; i < snake.length - 1; i++) drawCell(ctx, sprites.body, snake[i].x, snake[i].y);
  const head = snake[snake.length - 1];
  drawCell(ctx, sprites['kopf_' + LETTER[headDir]], head.x, head.y);
}

/** Komplettes Spielbild aus dem Zustand eines SnakeGame. */
export function drawGame(ctx, sprites, game, background, message) {
  drawField(ctx, sprites, { background, grid: game.level.grid, drawWalls: game.level.drawWalls });
  for (const f of game.foods) drawCell(ctx, sprites.apfel, f.x, f.y);
  for (const h of game.hearts) drawCell(ctx, sprites.herz, h.x, h.y);
  drawSnake(ctx, sprites, game.snake, game.headDir);
  if (message) drawBanner(ctx, message);
}

/** Hinweis-Band mittig über dem Spielfeld. */
export function drawBanner(ctx, lines) {
  lines = Array.isArray(lines) ? lines : [lines];
  const h = 26 + lines.length * 22;
  const y = (HEIGHT - h) / 2;
  ctx.fillStyle = 'rgba(0, 0, 128, 0.85)';
  ctx.fillRect(CELL * 2, y, WIDTH - CELL * 4, h);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.strokeRect(CELL * 2 + 3, y + 3, WIDTH - CELL * 4 - 6, h - 6);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => {
    ctx.font = i === 0 ? 'bold 18px "MS Sans Serif", Tahoma, sans-serif' : '14px "MS Sans Serif", Tahoma, sans-serif';
    ctx.fillText(line, WIDTH / 2, y + 24 + i * 22);
  });
}

/** Editor: Level mit Wertangaben, Startposition und optionalem Gitter. */
export function drawEditor(ctx, sprites, level, background, { grid = true, hover = null } = {}) {
  drawField(ctx, sprites, { background, grid: level.grid, drawWalls: true });
  ctx.font = 'bold 10px Tahoma, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  for (let y = 1; y <= ROWS; y++) for (let x = 1; x <= COLS; x++) {
    const c = level.grid[y - 1][x - 1];
    if (isFood(c) || isHeart(c)) {
      drawCell(ctx, isFood(c) ? sprites.apfel : sprites.herz, x, y);
      const label = (isFood(c) ? 'V' : 'L') + (c % 10);
      ctx.fillStyle = '#000';
      ctx.fillText(label, px(x) + CELL + 1, px(y) + CELL + 1);
      ctx.fillStyle = '#fff';
      ctx.fillText(label, px(x) + CELL, px(y) + CELL);
    }
  }
  // Startposition halbtransparent
  ctx.globalAlpha = 0.6;
  const [[tx, ty], [hx, hy]] = START_CELLS;
  drawCell(ctx, sprites.sende_r, tx, ty);
  drawCell(ctx, sprites.kopf_r, hx, hy);
  ctx.globalAlpha = 1;

  if (grid) {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 1; x <= COLS + 1; x++) { ctx.moveTo(px(x) + 0.5, CELL); ctx.lineTo(px(x) + 0.5, px(ROWS + 1)); }
    for (let y = 1; y <= ROWS + 1; y++) { ctx.moveTo(CELL, px(y) + 0.5); ctx.lineTo(px(COLS + 1), px(y) + 0.5); }
    ctx.stroke();
  }
  if (hover) {
    ctx.strokeStyle = '#ff0';
    ctx.lineWidth = 2;
    ctx.strokeRect(px(hover.x) + 1, px(hover.y) + 1, CELL - 2, CELL - 2);
  }
}
