// Spiel-Oberfläche: verbindet SnakeGame mit Canvas, Knöpfen, Tastatur, Touch und Dialogen
// (entspricht SnMain.pas, HSLISTE.PAS und HS_N_IN.PAS).

import { SnakeGame, TICK_MS, RIGHT, DOWN, LEFT, UP, OPPOSITE } from './game.js';
import { loadSprites, loadBackground, drawGame } from './render.js';
import { loadOriginalLevels, normalizeLevel } from './level.js';
import * as store from './storage.js';
import { alertBox, confirmBox, promptBox, dialog } from './ui.js';
import { Sounds } from './sound.js';
import { initUpdates } from './update.js';

const $ = (id) => document.getElementById(id);
const canvas = $('board');
const ctx = canvas.getContext('2d');
const TITLE = 'Snake V2.0.2';

const params = new URLSearchParams(location.search);
const testMode = params.has('test');

let settings = store.getSettings();
const sounds = new Sounds(settings.sound);
let sprites, game, levelSet, backgrounds = [];
let timer = null;
let updating = false;        // Update läuft → Verlassen nicht blockieren
let message = null;          // Text im Hinweisband, solange pausiert
let busy = false;            // Dialog offen → Eingaben ignorieren

// Moderne Ansicht (Klasse „m“ an <html>, gesetzt per Inline-Skript in index.html)
const mobileQuery = matchMedia(window.MOBILE_QUERY || '(max-width: 760px)');
const isMobile = () => document.documentElement.classList.contains('m');
mobileQuery.addEventListener('change', (e) => document.documentElement.classList.toggle('m', e.matches));
const touch = matchMedia('(pointer: coarse)').matches;
const go = () => (touch ? 'tippen' : 'Enter');   // Wort für „weiter“ im Hinweisband

function vibrate(ms) {
  if (settings.vibrate) navigator.vibrate?.(ms);
}

// ---------------------------------------------------------------------------
// Level laden

async function loadLevels(set) {
  if (testMode) {
    const lvl = await store.kvGet('test-level');
    if (lvl) return [normalizeLevel(lvl)];
    await alertBox('Kein Test-Level gefunden. Es werden die Standard-Level geladen.');
  } else if (set === 'eigene') {
    const own = (await store.listLevels()).map(normalizeLevel);
    if (own.length) return own;
    await alertBox('Es gibt noch keine eigenen Level. Erstelle welche im Level-Editor!\nEs werden die Standard-Level geladen.');
    levelSet = 'original';
    $('levelset').value = 'original';
    updateMenu();
  }
  return loadOriginalLevels();
}

async function startWithLevels() {
  const levels = await loadLevels(levelSet);
  backgrounds = await Promise.all(levels.map((l) => loadBackground(l.background)));
  stopTimer();
  game = new SnakeGame(levels, onGameEvent);
  message = null;
  updateUI();
}

// ---------------------------------------------------------------------------
// Ereignisse aus der Spiellogik

function onGameEvent(type, data) {
  switch (type) {
    case 'state':
      if (data.state === 'running') { message = null; startTimer(); } else stopTimer();
      updateUI();
      break;
    case 'eat':
    case 'heart':
      sounds.play('fressen');
      vibrate(25);
      updateUI();
      break;
    case 'crash':
      sounds.play('crash');
      vibrate([80, 60, 160]);
      message = data.lives > 0
        ? ['Autsch!', `Noch ${data.lives} Leben – weiter: ${go()}`]
        : ['Game Over'];
      break;
    case 'levelDone':
      sounds.play('nextleve');
      message = [`Level ${data.level} geschafft!`, `+${data.bonus} Bonuspunkte`, `Weiter: ${go()}`];
      break;
    case 'allDone':
      sounds.play('beifall');
      message = ['Alle Level geschafft!', `+${data.bonus} Levelbonus, +${data.lifeBonus} für übrige Leben`];
      break;
    case 'gameOver':
      // nach dem Zeichnen des letzten Bildes auswerten
      setTimeout(() => gameOver(data), 50);
      break;
  }
}

async function gameOver({ score, won }) {
  busy = true;
  if (testMode) {
    await alertBox(won ? `Level geschafft! Punkte: ${score}` : `Test beendet. Punkte: ${score}`, 'Test');
  } else {
    if (won) await alertBox(`Herzlichen Glückwunsch, Sie haben alle Level bestanden!\nPunkte: ${score}`);
    else await alertBox(`Game Over!\nPunkte: ${score}`);
    await evaluateScore(score);
  }
  game.newGame();
  message = null;
  busy = false;
  updateUI();
}

/** PunkteAuswerten: Name abfragen und in die Bestenliste eintragen. */
async function evaluateScore(score) {
  if (testMode || !store.qualifiesForHighscore(levelSet, score)) return;
  const name = await promptBox('Glückwunsch, Sie sind in der Highscore-Liste!\nBitte geben Sie Ihren Namen ein:',
    settings.lastName, { title: 'Highscore', maxLength: 25 });
  if (name === null) return;
  settings = store.setSettings({ lastName: name });
  const place = store.addHighscore(levelSet, name.trim() || 'Anonym', score);
  await showScores(place);
}

async function showScores(highlight = 0) {
  sounds.play('beifall');
  const table = document.createElement('table');
  table.className = 'scores';
  store.getHighscores(levelSet).forEach((e, i) => {
    const tr = table.insertRow();
    if (i + 1 === highlight) tr.className = 'new';
    tr.insertCell().textContent = `${i + 1}.`;
    const p = tr.insertCell();
    p.className = 'p';
    p.textContent = String(e.points).padStart(5, '0');
    tr.insertCell().textContent = e.name;
  });
  const set = levelSet === 'eigene' ? 'Eigene Level' : 'Standard-Level';
  await dialog(`Highscore – ${set}`, table);
}

// ---------------------------------------------------------------------------
// Takt und Zeichnen

function startTimer() {
  if (!timer) timer = setInterval(() => game.tick(), TICK_MS);
}

function stopTimer() {
  clearInterval(timer);
  timer = null;
}

function bannerText() {
  if (game.state === 'running') return null;
  if (message) return message;
  if (game.state === 'paused') return ['Pause', touch ? 'Zum Fortsetzen tippen' : 'Weiter mit Enter oder Start'];
  return [game.level.name || `Level ${game.levelIndex + 1}`,
    `Level ${game.levelIndex + 1} von ${game.levels.length}`,
    touch ? (dpadVisible() ? 'Zum Starten tippen' : 'Zum Starten tippen · Wischen lenkt') : 'Start mit Enter, Start-Knopf oder Tippen'];
}

function frame() {
  if (game && sprites) drawGame(ctx, sprites, game, backgrounds[game.levelIndex], bannerText());
  requestAnimationFrame(frame);
}

function updateUI() {
  if (!game) return;
  $('score').textContent = game.score;
  $('lives').textContent = game.lives;
  $('heart2').classList.toggle('off', game.lives < 2);
  $('heart3').classList.toggle('off', game.lives < 3);
  $('start-label').innerHTML = game.state === 'running' ? 'Pau<u>s</u>e' : '<u>S</u>tart';
  $('start-icon').setAttribute('href', game.state === 'running' ? '#i-pause' : '#i-play');
  $('btn-abort').disabled = !game.active;
  $('levelset').disabled = testMode;
  $('levelname').textContent = game.level.name;
  // moderne Ansicht
  const running = game.state === 'running';
  $('m-score').textContent = game.score;
  $('m-lives').textContent = game.lives;
  $('m-level').textContent = `${game.levelIndex + 1}/${game.levels.length}`;
  $('m-start-icon').setAttribute('href', running ? '#i-pause' : '#i-play');
  $('mi-start-icon').setAttribute('href', running ? '#i-pause' : '#i-play');
  $('mi-start-label').textContent = running ? 'Pause' : game.active ? 'Weiterspielen' : 'Spiel starten';
  $('mi-abort').disabled = !game.active;
  $('m-levelname').textContent = `Level ${game.levelIndex + 1}: ${game.level.name}`;
  const t = `${testMode ? 'Test – ' : ''}${TITLE}  Level ${game.levelIndex + 1}`;
  $('title').textContent = t;
  document.title = t;
}

// ---------------------------------------------------------------------------
// Bedienung

function startPause() {
  if (busy) return;
  game.toggle();
}

async function abort() {
  if (busy || !game.active) return;
  game.pause();
  busy = true;
  const yes = await confirmBox('Wollen Sie das Spiel wirklich abbrechen?');
  if (yes) {
    await evaluateScore(game.score);
    game.newGame();
    message = null;
  }
  busy = false;
  updateUI();
}

async function scores() {
  if (busy) return;
  game.pause();
  busy = true;
  await showScores();
  busy = false;
}

async function help() {
  if (busy) return;
  game.pause();
  busy = true;
  await dialog('Hilfe', $('help-text').content.cloneNode(true));
  busy = false;
}

function toggleSound() {
  sounds.enabled = !sounds.enabled;
  settings = store.setSettings({ sound: sounds.enabled });
  updateSoundButton();
}

function updateSoundButton() {
  $('sound-label').textContent = sounds.enabled ? 'Sound an' : 'Sound aus';
  $('sound-icon').setAttribute('href', sounds.enabled ? '#i-sound-on' : '#i-sound-off');
  updateMenu();
}

// ---------------------------------------------------------------------------
// Menü der modernen Ansicht

const drawer = $('m-drawer');

function openMenu() {
  if (busy) return;
  game?.pause();
  updateMenu();
  drawer.showModal();
}

function updateMenu() {
  $('mi-sound').setAttribute('aria-pressed', sounds.enabled);
  $('mi-sound').querySelector('use').setAttribute('href', sounds.enabled ? '#i-sound-on' : '#i-sound-off');
  $('mi-dpad').setAttribute('aria-pressed', settings.dpad);
  $('mi-vibrate').setAttribute('aria-pressed', settings.vibrate);
  for (const b of $('mi-levelset').querySelectorAll('[data-set]')) {
    b.setAttribute('aria-pressed', b.dataset.set === levelSet);
    b.disabled = testMode;
  }
  document.documentElement.classList.toggle('no-dpad', !settings.dpad);
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}

function initMenu() {
  $('m-menu').addEventListener('click', openMenu);
  $('m-start').addEventListener('click', () => { $('m-start').blur(); startPause(); });
  // Klick auf den abgedunkelten Hintergrund schließt das Menü
  drawer.addEventListener('click', (e) => { if (e.target === drawer || e.target.closest('[data-close]')) drawer.close(); });
  const item = (id, fn, keepOpen = false) => $(id).addEventListener('click', () => {
    if (!keepOpen) drawer.close();
    fn();
  });
  item('mi-start', startPause);
  item('mi-abort', abort);
  item('mi-scores', scores);
  item('mi-help', help);
  item('mi-fullscreen', toggleFullscreen);
  item('mi-sound', toggleSound, true);
  item('mi-dpad', () => { settings = store.setSettings({ dpad: !settings.dpad }); updateMenu(); }, true);
  item('mi-vibrate', () => { settings = store.setSettings({ vibrate: !settings.vibrate }); updateMenu(); vibrate(40); }, true);
  for (const b of $('mi-levelset').querySelectorAll('[data-set]')) {
    b.addEventListener('click', () => {
      if (b.dataset.set === levelSet) return;
      drawer.close();
      changeLevelSet(b.dataset.set);
    });
  }
  if (!('vibrate' in navigator)) $('mi-vibrate').hidden = true;
  const standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
  if (!document.fullscreenEnabled || standalone) $('mi-fullscreen').hidden = true;
  if (testMode) {
    $('mi-editor').querySelector('span').textContent = 'Zurück zum Editor';
    $('mi-editor').addEventListener('click', (e) => { if (window.opener) { e.preventDefault(); window.close(); } });
  }
  updateMenu();
}

async function changeLevelSet(wanted) {
  if (game.active) {
    game.pause();
    busy = true;
    const yes = await confirmBox('Dabei wird das laufende Spiel abgebrochen. Fortfahren?');
    busy = false;
    if (!yes) { $('levelset').value = levelSet; return; }
  }
  levelSet = wanted;
  $('levelset').value = levelSet;
  settings = store.setSettings({ levelSet });
  updateMenu();
  await startWithLevels();
}

const KEY_DIR = {
  ArrowRight: RIGHT, ArrowDown: DOWN, ArrowLeft: LEFT, ArrowUp: UP,
  d: RIGHT, s: DOWN, a: LEFT, w: UP, D: RIGHT, S: DOWN, A: LEFT, W: UP,
};

document.addEventListener('keydown', (e) => {
  if (busy || document.querySelector('dialog[open]') || !game) return;
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target.closest?.('select, input')) return;
  const dir = KEY_DIR[e.key];
  if (dir) {
    e.preventDefault();
    if (game.state === 'running') game.input(dir);
    return;
  }
  if (e.key === 'Enter' || e.key === ' ' || e.key === 'p' || e.key === 'P') {
    e.preventDefault();
    startPause();
  } else if (e.key === 'Escape') {
    e.preventDefault();
    abort();
  }
});

// Wischen: auf dem Spielfeld, in der modernen Ansicht überall außer auf Knöpfen –
// aber nur, solange das Steuerkreuz ausgeblendet ist. Ein Wisch gegen die Laufrichtung
// wird ignoriert. Tippen aufs Spielfeld startet bzw. setzt fort.
const dpadVisible = () => document.querySelector('.dpad')?.getClientRects().length > 0;
const swipeArea = document.querySelector('.game-window');
let swipe = null;
swipeArea.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button, a, select, input, .m-hud')) return;
  if (!isMobile() && e.target !== canvas) return;
  swipe = { x: e.clientX, y: e.clientY, moved: false, onBoard: !!e.target.closest('.board-wrap') };
  swipeArea.setPointerCapture(e.pointerId);
});
swipeArea.addEventListener('pointermove', (e) => {
  if (!swipe || !game) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  swipe = { ...swipe, x: e.clientX, y: e.clientY, moved: true };
  if (dpadVisible()) return;
  const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? RIGHT : LEFT) : (dy > 0 ? DOWN : UP);
  if (dir !== OPPOSITE[game.direction.planned]) game.input(dir);
});
swipeArea.addEventListener('pointerup', () => {
  if (swipe && !swipe.moved && swipe.onBoard && game.state !== 'running') startPause();
  swipe = null;
});
swipeArea.addEventListener('pointercancel', () => { swipe = null; });

// Pfeilknöpfe: schon beim Drücken reagieren
for (const btn of document.querySelectorAll('.dpad [data-dir]')) {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    game?.input(Number(btn.dataset.dir));
    vibrate(10);
  });
}

function bindButton(id, fn, key) {
  const btn = $(id);
  btn.addEventListener('click', () => { btn.blur(); fn(); });
  if (key) btn.accessKey = key;
}

// Automatisch pausieren, wenn der Tab/die App verlassen wird
document.addEventListener('visibilitychange', () => { if (document.hidden) game?.pause(); });
window.addEventListener('blur', () => game?.pause());

// ---------------------------------------------------------------------------

async function init() {
  bindButton('btn-start', startPause, 's');
  bindButton('btn-abort', abort, 'a');
  bindButton('btn-scores', scores, 'p');
  bindButton('btn-help', help, 'h');
  bindButton('btn-sound', toggleSound);
  $('btn-editor').accessKey = 'e';
  initMenu();
  updateSoundButton();
  $('levelset').addEventListener('change', (e) => changeLevelSet(e.target.value));
  window.addEventListener('beforeunload', (e) => { if (game?.active && !testMode && !updating) e.preventDefault(); });

  levelSet = settings.levelSet === 'eigene' ? 'eigene' : 'original';
  $('levelset').value = levelSet;
  updateMenu();
  if (testMode) {
    $('btn-editor').textContent = 'Zurück zum Editor';
    $('btn-editor').addEventListener('click', (e) => {
      if (window.opener) { e.preventDefault(); window.close(); }
    });
  }

  sprites = await loadSprites();
  await startWithLevels();
  requestAnimationFrame(frame);
}

init();

initUpdates({
  beforeReload: async () => {
    if (game?.active && !testMode) {
      game.pause();
      if (!(await confirmBox('Für das Update wird das laufende Spiel abgebrochen. Fortfahren?'))) return false;
    }
    updating = true;
    return true;
  },
});
