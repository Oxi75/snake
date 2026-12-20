// Level-Format und gemeinsame Hilfsfunktionen für Spiel und Editor.
//
// Feldcodes wie im Delphi-Original (SNCTRL.PAS):
//   0 leer · 50–59 Mauer · 60–69 Futter (Vn: Schlange wächst um n) · 70–79 Herz (Ln: +n Leben)
// Ein Level: { id?, name, grid: 20 Zeilen × 25 Spalten, background: URL|null, drawWalls: bool }

export const COLS = 25;
export const ROWS = 20;
export const CELL = 20;
export const MAX_FOOD = 10;
export const MAX_HEARTS = 5;
export const MAX_NAME = 60;
export const WALL = 50;
/** Startfelder der Schlange (x, y; 1-basiert wie im Original): Schwanz (1,1), Kopf (2,1). */
export const START_CELLS = [[1, 1], [2, 1]];

export const isWall = (c) => c >= 50 && c <= 59;
export const isFood = (c) => c >= 60 && c <= 69;
export const isHeart = (c) => c >= 70 && c <= 79;

export function emptyGrid() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

export function emptyLevel() {
  return { name: 'NoName', grid: emptyGrid(), background: null, drawWalls: true };
}

export function cloneLevel(level) {
  return { ...level, grid: level.grid.map((row) => row.slice()) };
}

export function countItems(grid) {
  let food = 0, hearts = 0, walls = 0;
  for (const row of grid) for (const c of row) {
    if (isFood(c)) food++;
    else if (isHeart(c)) hearts++;
    else if (isWall(c)) walls++;
  }
  return { food, hearts, walls };
}

/** Bringt ein (importiertes) Level in eine saubere Form. */
export function normalizeLevel(raw) {
  const grid = emptyGrid();
  if (Array.isArray(raw.grid)) {
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const c = Number(raw.grid[y]?.[x]) || 0;
      grid[y][x] = isWall(c) ? WALL : (isFood(c) || isHeart(c)) ? c : 0;
    }
  }
  return {
    ...(raw.id ? { id: raw.id } : {}),
    name: String(raw.name ?? 'NoName').slice(0, MAX_NAME),
    grid,
    background: typeof raw.background === 'string' && raw.background ? raw.background : null,
    drawWalls: raw.drawWalls !== false,
  };
}

/**
 * Prüft ein Level (entspricht „Debug“ im alten Editor).
 * Liefert eine Liste von Problemen; mit fix=true werden fehlerhafte Felder gelöscht.
 */
export function validateLevel(level, fix = false) {
  const problems = [];
  const g = level.grid;
  for (const [x, y] of START_CELLS) {
    if (g[y - 1][x - 1] !== 0) {
      problems.push(`Startfeld (${x}/${y}) der Schlange muss frei sein.`);
      if (fix) g[y - 1][x - 1] = 0;
    }
  }
  let food = 0, hearts = 0;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const c = g[y][x];
    if (isFood(c) && ++food > MAX_FOOD) {
      problems.push(`Zu viel Futter bei (${x + 1}/${y + 1}) – höchstens ${MAX_FOOD} erlaubt.`);
      if (fix) g[y][x] = 0;
    } else if (isHeart(c) && ++hearts > MAX_HEARTS) {
      problems.push(`Zu viele Herzen bei (${x + 1}/${y + 1}) – höchstens ${MAX_HEARTS} erlaubt.`);
      if (fix) g[y][x] = 0;
    }
  }
  if (food === 0) problems.push('Das Level braucht mindestens ein Futter, sonst kann man es nicht beenden.');
  return problems;
}

// ---------------------------------------------------------------------------
// Standard-Level: die 3 Level des Delphi-Originals + 15 neue (tools/make_levels.py)

const STANDARD_FILES = ['assets/levels/levels.json', 'assets/levels/neue-level.json'];
let standardCache = null;
export async function loadOriginalLevels() {
  if (!standardCache) {
    const lists = await Promise.all(STANDARD_FILES.map((f) => fetch(f).then((r) => (r.ok ? r.json() : []))));
    standardCache = lists.flat().map((l, i) => ({ ...normalizeLevel(l), id: `standard-${i + 1}` }));
  }
  return standardCache.map(cloneLevel);
}

// ---------------------------------------------------------------------------
// Import der alten Delphi-Leveldateien (SNAKE1.xxx, 688 Byte)
//   Feld: array[0..26, 0..21] of byte (spaltenweise, Index x*22+y)
//   BildName: string[32], LevelBez: string[60] (Pascal-ShortStrings, Windows-1252)

const FX = 27, FY = 22;

function shortString(bytes, offset, max) {
  const len = Math.min(bytes[offset], max);
  return new TextDecoder('windows-1252').decode(bytes.subarray(offset + 1, offset + 1 + len));
}

export function parseDelphiLevel(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes.length !== 688) throw new Error('Keine gültige Snake-V1-Leveldatei (erwartet 688 Byte).');
  const grid = emptyGrid();
  for (let y = 1; y <= ROWS; y++) for (let x = 1; x <= COLS; x++) grid[y - 1][x - 1] = bytes[x * FY + y];
  return {
    ...normalizeLevel({ grid }),
    name: shortString(bytes, FX * FY + 33, 60),
    backgroundFile: shortString(bytes, FX * FY, 32),
  };
}

// ---------------------------------------------------------------------------
// Bilder

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Bild konnte nicht geladen werden.'));
    img.src = src;
  });
}

/** Liest eine Bilddatei (PNG, JPG, BMP, …) und skaliert sie auf die Spielfeldgröße (500×400). */
export async function imageFileToDataURL(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const c = document.createElement('canvas');
    c.width = COLS * CELL;
    c.height = ROWS * CELL;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const lossless = /\.(bmp|png|gif)$/i.test(file.name);
    return lossless ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.9);
  } finally {
    URL.revokeObjectURL(url);
  }
}
