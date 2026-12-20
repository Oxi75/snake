// Level-Editor (entspricht EdMain.pas / EDCTRL.PAS / BKBILD_U.PAS) – Malen statt Texteingabe.

import {
  COLS, ROWS, CELL, MAX_FOOD, MAX_HEARTS, MAX_NAME, WALL, START_CELLS,
  emptyLevel, cloneLevel, countItems, normalizeLevel, validateLevel,
  loadOriginalLevels, parseDelphiLevel, imageFileToDataURL, isFood, isHeart,
} from './level.js';
import { loadSprites, loadBackground, drawEditor, WIDTH } from './render.js';
import * as store from './storage.js';
import { alertBox, confirmBox, dialog } from './ui.js';
import { initUpdates } from './update.js';

const $ = (id) => document.getElementById(id);
const canvas = $('board');
const ctx = canvas.getContext('2d');
const TITLE = 'Snake Level-Editor';

let sprites;
let level = emptyLevel();
let background = null;   // geladenes Bild zum Hintergrund
let dirty = false;
let tool = WALL;
let hover = null;
let statusTimer = null;

// ---------------------------------------------------------------------------
// Werkzeugpalette

const TOOLS = [
  { code: 0, label: 'Radierer', key: 'e', wide: true },
  { code: WALL, label: 'Mauer', key: 'm', wide: true, sprite: 'mauer' },
  ...[0, 1, 2, 3, 4, 5].map((n) => ({ code: 60 + n, label: 'V' + n, sprite: 'apfel', title: `Futter (Apfel): +${n} Glieder` })),
  ...[0, 1, 2, 3, 4, 5].map((n) => ({ code: 70 + n, label: 'L' + n, sprite: 'herz', title: `Herz: +${n} Leben` })),
];

function buildPalette() {
  const box = $('tools');
  for (const t of TOOLS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'win-btn' + (t.wide ? ' wide' : '');
    btn.dataset.code = t.code;
    btn.title = t.title || t.label;
    if (t.sprite) {
      const img = document.createElement('img');
      img.src = `assets/sprites/${t.sprite}.png`;
      img.alt = '';
      btn.append(img);
    } else {
      const sw = document.createElement('span');
      sw.className = 'tool-erase';
      btn.append(sw);
    }
    btn.append(t.label);
    btn.addEventListener('click', () => selectTool(t.code));
    box.append(btn);
  }
  selectTool(WALL);
}

function selectTool(code) {
  tool = code;
  for (const b of $('tools').children) b.classList.toggle('pressed', Number(b.dataset.code) === code);
}

// ---------------------------------------------------------------------------
// Anzeige

function redraw() {
  if (!sprites) return;
  drawEditor(ctx, sprites, level, background, { grid: $('opt-grid').checked, hover });
}

function updateInfo() {
  const { food, hearts, walls } = countItems(level.grid);
  $('counts').innerHTML =
    `<span class="${food > MAX_FOOD ? 'over' : ''}">Futter: ${food} / ${MAX_FOOD}</span><br>` +
    `<span class="${hearts > MAX_HEARTS ? 'over' : ''}">Herzen: ${hearts} / ${MAX_HEARTS}</span><br>` +
    `Mauerfelder: ${walls}`;
  const t = `${TITLE} – ${level.name || 'NoName'}${dirty ? ' *' : ''}${level.id ? '' : ' (neu)'}`;
  $('title').textContent = t;
  document.title = t;
}

function status(text) {
  $('status').textContent = text;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { $('status').textContent = ''; }, 4000);
}

let draftTimer = null;
function markDirty() {
  dirty = true;
  updateInfo();
  redraw();
  // Arbeitsstand sichern, falls der Tab geschlossen wird (v.a. auf dem Handy)
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => store.kvSet('editor-draft', { level, dirty }), 400);
}

async function setLevel(newLevel, isDirty = false) {
  level = cloneLevel(newLevel);
  dirty = isDirty;
  background = await loadBackground(level.background);
  $('levelname').value = level.name;
  $('opt-walls').checked = level.drawWalls !== false;
  updateInfo();
  redraw();
  store.kvSet('editor-draft', { level, dirty });
}

// ---------------------------------------------------------------------------
// Malen

function cellFromEvent(e) {
  const r = canvas.getBoundingClientRect();
  const scale = WIDTH / r.width;
  const x = Math.floor(((e.clientX - r.left) * scale) / CELL);
  const y = Math.floor(((e.clientY - r.top) * scale) / CELL);
  return x >= 1 && x <= COLS && y >= 1 && y <= ROWS ? { x, y } : null;
}

function paint(cell, code) {
  if (!cell) return;
  const { x, y } = cell;
  const current = level.grid[y - 1][x - 1];
  if (current === code) return;
  if (code !== 0 && START_CELLS.some(([sx, sy]) => sx === x && sy === y)) {
    status('Start der Schlange – dieses Feld muss frei bleiben.');
    return;
  }
  const { food, hearts } = countItems(level.grid);
  if (isFood(code) && !isFood(current) && food >= MAX_FOOD) {
    status(`Höchstens ${MAX_FOOD} Futter pro Level.`);
    return;
  }
  if (isHeart(code) && !isHeart(current) && hearts >= MAX_HEARTS) {
    status(`Höchstens ${MAX_HEARTS} Herzen pro Level.`);
    return;
  }
  level.grid[y - 1][x - 1] = code;
  markDirty();
}

let painting = null;   // Code, mit dem gerade gemalt wird
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  canvas.setPointerCapture(e.pointerId);
  painting = e.button === 2 ? 0 : tool;
  paint(cellFromEvent(e), painting);
});
canvas.addEventListener('pointermove', (e) => {
  const cell = cellFromEvent(e);
  if (painting !== null) paint(cell, painting);
  if (cell?.x !== hover?.x || cell?.y !== hover?.y) {
    hover = cell;
    redraw();
  }
});
const stopPaint = () => { painting = null; };
canvas.addEventListener('pointerup', stopPaint);
canvas.addEventListener('pointercancel', stopPaint);
canvas.addEventListener('pointerleave', () => { hover = null; redraw(); });

// ---------------------------------------------------------------------------
// Menü

async function confirmDiscard() {
  return !dirty || confirmBox('Das aktuelle Level ist noch nicht gespeichert! Fortfahren?');
}

async function cmdNew() {
  if (!(await confirmDiscard())) return;
  await setLevel(emptyLevel());
}

async function cmdSave(asCopy = false) {
  level.name = $('levelname').value.trim().slice(0, MAX_NAME) || 'NoName';
  const problems = validateLevel(cloneLevel(level));
  if (problems.length && !(await confirmBox(
    'Das Level hat noch Fehler:\n' + problems.join('\n') + '\nTrotzdem speichern?', 'Speichern'))) return;
  const toSave = cloneLevel(level);
  if (asCopy) { delete toSave.id; delete toSave.order; }
  const saved = await store.saveLevel(toSave);
  level.id = saved.id;
  level.order = saved.order;
  dirty = false;
  updateInfo();
  store.kvSet('editor-draft', { level, dirty });
  status(asCopy ? 'Als neue Kopie gespeichert.' : 'Gespeichert.');
}

async function cmdOpen() {
  const own = await store.listLevels();
  const originals = await loadOriginalLevels();
  let chosen = null;

  const box = document.createElement('div');
  const render = () => {
    box.innerHTML = '';
    const h1 = document.createElement('h4');
    h1.textContent = 'Eigene Level (Reihenfolge im Spiel)';
    const ul = document.createElement('ul');
    ul.className = 'level-list';
    if (!own.length) {
      const li = document.createElement('li');
      li.textContent = 'Noch keine eigenen Level gespeichert.';
      ul.append(li);
    }
    own.forEach((l, i) => {
      const li = document.createElement('li');
      const nm = document.createElement('span');
      nm.className = 'nm';
      nm.textContent = `${i + 1}. ${l.name}`;
      li.append(nm,
        button('Öffnen', () => { chosen = l; close(); }),
        button('▲', () => move(i, -1), i === 0),
        button('▼', () => move(i, 1), i === own.length - 1),
        button('Löschen', () => remove(l)));
      ul.append(li);
    });
    const h2 = document.createElement('h4');
    h2.textContent = 'Standard-Level als Vorlage';
    const ul2 = document.createElement('ul');
    ul2.className = 'level-list';
    originals.forEach((l, i) => {
      const li = document.createElement('li');
      const nm = document.createElement('span');
      nm.className = 'nm';
      nm.textContent = `${i + 1}. ${l.name}`;
      const tpl = { ...l };
      delete tpl.id;
      li.append(nm, button('Als Vorlage', () => { chosen = { ...tpl, template: true }; close(); }));
      ul2.append(li);
    });
    box.append(h1, ul, h2, ul2);
  };
  const button = (label, fn, disabled = false) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'win-btn';
    b.textContent = label;
    b.disabled = disabled;
    b.addEventListener('click', fn);
    return b;
  };
  const close = () => box.closest('dialog')?.close();
  const move = async (i, d) => {
    [own[i], own[i + d]] = [own[i + d], own[i]];
    await store.reorderLevels(own.map((l) => l.id));
    render();
  };
  const remove = async (l) => {
    if (!(await confirmBox(`Level „${l.name}“ wirklich löschen?`, 'Löschen'))) return;
    await store.deleteLevel(l.id);
    own.splice(own.indexOf(l), 1);
    if (level.id === l.id) { delete level.id; dirty = true; updateInfo(); }
    render();
  };
  render();
  await dialog('Level öffnen', box, [{ label: 'Schließen', value: null, default: true }]);

  if (!chosen || !(await confirmDiscard())) return;
  const isTemplate = chosen.template;
  delete chosen.template;
  await setLevel(normalizeLevel(chosen), isTemplate);
  if (chosen.id) { level.id = chosen.id; level.order = chosen.order; }
  updateInfo();
  status(isTemplate ? 'Vorlage geladen – mit „Speichern“ als eigenes Level ablegen.' : 'Level geöffnet.');
}

async function cmdBackground(file) {
  try {
    level.background = await imageFileToDataURL(file);
    background = await loadBackground(level.background);
    markDirty();
    status('Hintergrund geladen.');
  } catch {
    await alertBox(`Kann Bild ${file.name} nicht öffnen! Möglicherweise liegt ein unbekanntes Format vor!`, 'Fehler');
  }
}

async function cmdCheck() {
  const problems = validateLevel(cloneLevel(level));
  if (!problems.length) {
    await alertBox('Keine Fehler gefunden – das Level ist spielbar.', 'Prüfen');
    return true;
  }
  const fix = await dialog('Prüfen', 'Gefundene Fehler:\n' + problems.join('\n'), [
    { label: 'Fehlerhafte Felder löschen', value: true, default: true },
    { label: 'Abbrechen', value: false },
  ]);
  if (fix) {
    validateLevel(level, true);
    markDirty();
    const rest = validateLevel(cloneLevel(level));
    if (rest.length) await alertBox(rest.join('\n'), 'Prüfen');
    else status('Alle Fehler beseitigt.');
    return !rest.length;
  }
  return false;
}

async function cmdTest() {
  level.name = $('levelname').value.trim() || 'NoName';
  if (validateLevel(cloneLevel(level)).length && !(await cmdCheck())) return;
  await store.kvSet('test-level', cloneLevel(level));
  const w = window.open('index.html?test=1', 'snake-test');
  if (!w) location.href = 'index.html?test=1';
}

async function cmdImport(files) {
  files = [...files];
  const images = new Map(files.filter((f) => /\.(bmp|png|jpe?g|gif|webp)$/i.test(f.name))
    .map((f) => [f.name.toLowerCase(), f]));
  const imported = [];
  const errors = [];
  for (const f of files) {
    try {
      if (/\.json$/i.test(f.name)) {
        const data = JSON.parse(await f.text());
        for (const raw of Array.isArray(data) ? data : [data]) {
          const l = normalizeLevel(raw);
          delete l.id;
          imported.push(await store.saveLevel(l));
        }
      } else if (f.size === 688) {
        const parsed = parseDelphiLevel(await f.arrayBuffer());
        const bmp = images.get(parsed.backgroundFile.toLowerCase());
        delete parsed.backgroundFile;
        if (bmp) {
          parsed.background = await imageFileToDataURL(bmp);
          parsed.drawWalls = false;   // im alten Format sind die Mauern ins Bild gemalt
        } else {
          errors.push(`${f.name}: Hintergrundbild nicht mit ausgewählt – Mauern werden gezeichnet.`);
        }
        imported.push(await store.saveLevel(parsed));
      }
    } catch (err) {
      errors.push(`${f.name}: ${err.message}`);
    }
  }
  if (!imported.length) {
    await alertBox(['Keine Level importiert.', ...errors].join('\n'), 'Importieren');
    return;
  }
  await alertBox([`${imported.length} Level importiert und gespeichert.`, ...errors].join('\n'), 'Importieren');
  if (await confirmDiscard()) await setLevel(imported[0]);
}

async function cmdExport() {
  const own = await store.listLevels();
  if (!own.length) {
    await alertBox('Es gibt noch keine gespeicherten eigenen Level.', 'Exportieren');
    return;
  }
  const data = own.map(({ name, grid, background, drawWalls }) => ({ name, grid, background, drawWalls }));
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'snake-level.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  status(`${own.length} Level exportiert.`);
}

// ---------------------------------------------------------------------------

function bind(id, fn) {
  $(id).addEventListener('click', (e) => { e.currentTarget.blur(); fn(); });
}

document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]') || e.target.closest('input, select, textarea')) return;
  if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); cmdSave(); return; }
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const digit = /^Digit([0-5])$/.exec(e.code);
  if (digit) selectTool((e.shiftKey ? 70 : 60) + Number(digit[1]));
  else if (e.key === 'm' || e.key === 'M') selectTool(WALL);
  else if (e.key === 'e' || e.key === 'E' || e.key === 'Delete') selectTool(0);
  else if (e.key === 'g' || e.key === 'G') { $('opt-grid').checked = !$('opt-grid').checked; redraw(); }
});

let updating = false;
window.addEventListener('beforeunload', (e) => { if (dirty && !updating) e.preventDefault(); });

async function init() {
  buildPalette();
  bind('m-new', cmdNew);
  bind('m-open', cmdOpen);
  bind('m-save', () => cmdSave(false));
  bind('m-copy', () => cmdSave(true));
  bind('m-bg', () => $('file-bg').click());
  bind('m-bg-clear', () => { level.background = null; background = null; markDirty(); });
  bind('m-check', cmdCheck);
  bind('m-test', cmdTest);
  bind('m-import', () => $('file-import').click());
  bind('m-export', cmdExport);
  bind('m-help', () => dialog('Hilfe zum Level-Editor', $('help-text').content.cloneNode(true)));
  $('file-bg').addEventListener('change', (e) => {
    if (e.target.files[0]) cmdBackground(e.target.files[0]);
    e.target.value = '';
  });
  $('file-import').addEventListener('change', (e) => {
    if (e.target.files.length) cmdImport(e.target.files);
    e.target.value = '';
  });
  $('opt-grid').addEventListener('change', redraw);
  $('opt-walls').addEventListener('change', (e) => { level.drawWalls = e.target.checked; markDirty(); });
  $('levelname').addEventListener('input', (e) => { level.name = e.target.value; markDirty(); });

  sprites = await loadSprites();
  const draft = await store.kvGet('editor-draft');
  if (draft?.level) {
    await setLevel(draft.level, draft.dirty);
    if (draft.level.id) { level.id = draft.level.id; level.order = draft.level.order; updateInfo(); }
  } else {
    await setLevel(emptyLevel());
  }
}

init();

// Der Arbeitsstand liegt als Entwurf in der IndexedDB und übersteht das Neuladen.
initUpdates({
  beforeReload: async () => {
    clearTimeout(draftTimer);
    await store.kvSet('editor-draft', { level, dirty });
    updating = true;
    return true;
  },
});
