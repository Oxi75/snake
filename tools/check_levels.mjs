// Prüft, ob Level schaffbar sind: Ein Autopilot spielt jedes Level mit der echten Spiellogik.
//
// Aufruf:  node tools/check_levels.mjs [datei.json ...]
//          (ohne Angabe: assets/levels/levels.json und assets/levels/neue-level.json)
//
// Strategie des Autopiloten: kürzester Weg zum nächsten erreichbaren Apfel/Herz – aber nur,
// wenn die Schlange danach noch ihren Schwanz erreichen kann (sie sperrt sich nicht selbst ein).
// Sonst folgt sie ihrem Schwanz, bis sich wieder ein sicherer Weg ergibt.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { SnakeGame, DELTA } = await import(pathToFileURL(path.join(root, 'js/game.js')));
const { normalizeLevel, validateLevel, countItems } = await import(pathToFileURL(path.join(root, 'js/level.js')));

const key = (p) => p.x * 100 + p.y;
const DIRS = [1, 2, 3, 4];

/** Breitensuche über freie Felder; blocked = Set belegter Felder. */
function bfs(game, start, blocked, isGoal) {
  const prev = new Map([[key(start), null]]);
  const queue = [start];
  while (queue.length) {
    const c = queue.shift();
    if (c !== start && isGoal(c)) {
      const pathOut = [c];
      let k = key(c);
      while (prev.get(k) && key(prev.get(k)) !== key(start)) { const p = prev.get(k); pathOut.unshift(p); k = key(p); }
      return pathOut;
    }
    for (const d of DIRS) {
      const n = { x: c.x + DELTA[d][0], y: c.y + DELTA[d][1] };
      const k = key(n);
      if (prev.has(k) || game.field[n.x][n.y] !== 0 || blocked.has(k)) continue;
      prev.set(k, c);
      queue.push(n);
    }
  }
  return null;
}

/** Anzahl der vom Kopf aus erreichbaren freien Felder. */
function freeArea(game, snake) {
  let n = 0;
  bfs(game, snake[snake.length - 1], new Set(snake.slice(1).map(key)), () => { n++; return false; });
  return n;
}

const dirTo = (a, b) => DIRS.find((d) => a.x + DELTA[d][0] === b.x && a.y + DELTA[d][1] === b.y);

/** Kann die (virtuelle) Schlange ihren Schwanz erreichen? */
function tailReachable(game, snake) {
  if (snake.length < 3) return true;
  const tail = snake[0];
  const blocked = new Set(snake.slice(1, -1).map(key));
  return !!bfs(game, snake[snake.length - 1], blocked, (c) => c.x === tail.x && c.y === tail.y);
}

/** Schlange einen Weg entlang bewegen (mit Wachstum) und das Ergebnis liefern. */
function simulate(snake, growth, pathCells, items) {
  const s = snake.slice();
  let g = growth;
  for (const c of pathCells) {
    s.push(c);
    const item = items.find((f) => f.x === c.x && f.y === c.y && f.food);
    if (item) g += item.value;
    if (g > 0 && s.length - 2 <= 38) g--; else { g = 0; s.shift(); }
  }
  return s;
}

function chooseDir(game) {
  const snake = game.snake;
  const head = snake[snake.length - 1];
  const items = [...game.foods.map((f) => ({ ...f, food: true })), ...game.hearts];
  const body = new Set(snake.map(key));   // wie im Original: auch das Schwanzfeld zählt als Hindernis

  // 1. sicherer Weg zu irgendeinem Apfel/Herz (nächstes zuerst)
  const tried = new Set();
  for (let i = 0; i < items.length; i++) {
    const route = bfs(game, head, body, (c) => items.some((f) => f.x === c.x && f.y === c.y && !tried.has(key(c))));
    if (!route) break;
    const target = route[route.length - 1];
    tried.add(key(target));
    const after = simulate(snake, game.growth, route, items);
    if (tailReachable(game, after)) return dirTo(head, route[0]);
  }
  // 2. sonst: Zug, nach dem der Schwanz erreichbar bleibt (möglichst weit weg vom Schwanz → Platz schaffen);
  //    gibt es keinen, dann der Zug mit dem meisten freien Platz
  let best = null, bestScore = -1;
  for (const d of DIRS) {
    const n = { x: head.x + DELTA[d][0], y: head.y + DELTA[d][1] };
    if (game.field[n.x][n.y] !== 0 || body.has(key(n))) continue;
    const after = simulate(snake, game.growth, [n], items);
    const ok = tailReachable(game, after);
    const tail = after[0];
    const score = ok ? 1e6 + Math.abs(n.x - tail.x) + Math.abs(n.y - tail.y) : freeArea(game, after);
    if (score > bestScore) { bestScore = score; best = d; }
  }
  return best ?? game.direction.last;
}

function playLevel(level, maxTicks = 30000) {
  let crashes = 0;
  const game = new SnakeGame([level], (type) => { if (type === 'crash') crashes++; });
  game.lives = 99;
  game.toggle();
  let done = false;
  game.emit = (type) => {
    if (type === 'crash') { crashes++; if (process.env.DEBUG) console.log('  crash bei', JSON.stringify(game.head), 'Richtung', game.direction.last, 'Länge', game.snake.length, 'Takt', game.ticks); }
    if (type === 'allDone') done = true;
  };
  for (let t = 0; t < maxTicks && !done; t++) {
    if (game.state === 'paused') game.toggle();
    game.direction.clear();
    game.direction.last = game.headDir;
    game.input(chooseDir(game));
    game.tick();
  }
  return { done, crashes, ticks: game.ticks, length: game.snake.length };
}

function reachableItems(level) {
  const game = new SnakeGame([level]);
  const all = [...game.foods, ...game.hearts];
  const seen = new Set();
  bfs(game, game.head, new Set(), (c) => { seen.add(key(c)); return false; });
  return all.filter((f) => !seen.has(key(f)));
}

const files = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['assets/levels/levels.json', 'assets/levels/neue-level.json'].map((f) => path.join(root, f));

let failed = 0, nr = 0;
for (const file of files) {
  if (!fs.existsSync(file)) continue;
  for (const raw of JSON.parse(fs.readFileSync(file, 'utf8'))) {
    nr++;
    const level = normalizeLevel(raw);
    const problems = validateLevel(structuredClone(level));
    const unreachable = reachableItems(level);
    const { food, hearts, walls } = countItems(level.grid);
    const r = playLevel(level);
    // Anlauf: rechts vom Start mindestens 4 freie Felder, sonst bleibt nach dem Start kaum Zeit zum Lenken
    const runUp = level.grid[0].slice(2, 6).every((c) => c === 0);
    if (!runUp) problems.push('Rechts vom Start fehlen 4 freie Felder Anlauf.');
    const ok = !problems.length && !unreachable.length && r.done && r.crashes === 0;
    if (!ok) failed++;
    console.log(`${ok ? 'OK  ' : 'FEHL'} ${String(nr).padStart(2)}. ${level.name.padEnd(18)} ` +
      `Äpfel ${String(food).padStart(2)}  Herzen ${hearts}  Mauern ${String(walls).padStart(3)}  ` +
      `Länge am Ende ${String(r.length).padStart(2)}  Takte ${String(r.ticks).padStart(4)}` +
      (r.crashes ? `  Crashes ${r.crashes}` : '') + (r.done ? '' : '  NICHT GESCHAFFT') +
      (unreachable.length ? `  unerreichbar: ${unreachable.map((f) => `(${f.x}/${f.y})`).join(' ')}` : '') +
      (problems.length ? `  ${problems.join(' ')}` : ''));
  }
}
process.exit(failed ? 1 : 0);
