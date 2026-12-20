// Speicherung im Browser:
//  - eigene Level und der Test-Entwurf des Editors in IndexedDB (Hintergrundbilder können groß sein)
//  - Einstellungen und Highscores in localStorage

const DB_NAME = 'snake-pwa';
const DB_VERSION = 1;
let dbPromise = null;

function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('levels')) db.createObjectStore('levels', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function tx(store, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const result = fn(t.objectStore(store));
    t.oncomplete = () => resolve(result && 'result' in result ? result.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

// ---- eigene Level ---------------------------------------------------------

export async function listLevels() {
  const all = await tx('levels', 'readonly', (s) => s.getAll());
  return all.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export async function getLevel(id) {
  return tx('levels', 'readonly', (s) => s.get(id));
}

export async function saveLevel(level) {
  const lvl = { ...level, updated: Date.now() };
  if (!lvl.id) {
    lvl.id = 'lvl-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
    const all = await listLevels();
    lvl.order = all.length ? Math.max(...all.map((l) => l.order ?? 0)) + 1 : 1;
  }
  await tx('levels', 'readwrite', (s) => s.put(lvl));
  return lvl;
}

export async function deleteLevel(id) {
  await tx('levels', 'readwrite', (s) => s.delete(id));
}

/** Speichert eine neue Reihenfolge (Array von IDs). */
export async function reorderLevels(ids) {
  const all = await listLevels();
  const byId = new Map(all.map((l) => [l.id, l]));
  await tx('levels', 'readwrite', (s) => {
    ids.forEach((id, i) => {
      const l = byId.get(id);
      if (l) s.put({ ...l, order: i + 1 });
    });
  });
}

// ---- Schlüssel/Wert (Test-Entwurf) ----------------------------------------

export async function kvGet(key) {
  return tx('kv', 'readonly', (s) => s.get(key));
}

export async function kvSet(key, value) {
  await tx('kv', 'readwrite', (s) => s.put(value, key));
}

// ---- Einstellungen & Highscore --------------------------------------------

const SETTINGS_KEY = 'snake.settings';
const DEFAULT_SETTINGS = { sound: true, levelSet: 'original', lastName: '', dpad: true, vibrate: true };

export function getSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY)) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function setSettings(patch) {
  const s = { ...getSettings(), ...patch };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  return s;
}

/** Highscore-Liste (10 Einträge) – getrennt nach Levelsatz („original“ / „eigene“). */
export function getHighscores(set) {
  let list = [];
  try { list = JSON.parse(localStorage.getItem('snake.highscore.' + set)) || []; } catch { /* leer */ }
  while (list.length < 10) list.push({ name: '', points: 0 });
  return list.slice(0, 10);
}

export function qualifiesForHighscore(set, points) {
  return points > getHighscores(set)[9].points;
}

/** Trägt einen Eintrag ein und gibt den Platz (1–10) zurück. */
export function addHighscore(set, name, points) {
  const list = getHighscores(set);
  let place = list.findIndex((e) => points > e.points);
  if (place < 0) return 0;
  list.splice(place, 0, { name: name.slice(0, 25), points });
  localStorage.setItem('snake.highscore.' + set, JSON.stringify(list.slice(0, 10)));
  return place + 1;
}
