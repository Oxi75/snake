// Spiel-Oberfläche: verbindet SnakeGame mit Canvas, Knöpfen, Tastatur, Touch und Dialogen
// (entspricht SnMain.pas, HSLISTE.PAS und HS_N_IN.PAS).

import { SnakeGame, TICK_MS, RIGHT, DOWN, LEFT, UP } from './game.js';
import { loadSprites, loadBackground, drawGame } from './render.js';
import { loadOriginalLevels, normalizeLevel } from './level.js';
import * as store from './storage.js';
import { alertBox, confirmBox, promptBox, dialog } from './ui.js';
import { Sounds } from './sound.js';

const $ = (id) => document.getElementById(id);
const canvas = $('board');
const ctx = canvas.getContext('2d');
const TITLE = 'Snake V1.2';

const params = new URLSearchParams(location.search);
const testMode = params.has('test');

let settings = store.getSettings();
const sounds = new Sounds(settings.sound);
let sprites, game, levelSet, backgrounds = [];
let timer = null;
let message = null;          // Text im Hinweisband, solange pausiert
let busy = false;            // Dialog offen → Eingaben ignorieren

// ---------------------------------------------------------------------------
// Level laden

async function loadLevels(set) {
  if (testMode) {
    const lvl = await store.kvGet('test-level');
    if (lvl) return [normalizeLevel(lvl)];
    await alertBox('Kein Test-Level gefunden. Es werden die Original-Level geladen.');
  } else if (set === 'eigene') {
    const own = (await store.listLevels()).map(normalizeLevel);
    if (own.length) return own;
    await alertBox('Es gibt noch keine eigenen Level. Erstelle welche im Level-Editor!\nEs werden die Original-Level geladen.');
    levelSet = 'original';
    $('levelset').value = 'original';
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
      updateUI();
      break;
    case 'crash':
      sounds.play('crash');
      if (!sounds.enabled) navigator.vibrate?.(200);
      message = data.lives > 0
        ? ['Autsch!', `Noch ${data.lives} Leben – weiter mit Enter`]
        : ['Game Over'];
      break;
    case 'levelDone':
      sounds.play('nextleve');
      message = [`Level ${data.level} geschafft!`, `+${data.bonus} Bonuspunkte`, 'Weiter mit Enter'];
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
  const set = levelSet === 'eigene' ? 'Eigene Level' : 'Original-Level';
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
  if (game.state === 'paused') return ['Pause', 'Weiter mit Enter oder Start'];
  return [game.level.name || `Level ${game.levelIndex + 1}`,
    `Level ${game.levelIndex + 1} von ${game.levels.length}`, 'Start mit Enter, Start-Knopf oder Tippen'];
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
}

async function changeLevelSet(e) {
  const wanted = e.target.value;
  if (game.active) {
    game.pause();
    busy = true;
    const yes = await confirmBox('Dabei wird das laufende Spiel abgebrochen. Fortfahren?');
    busy = false;
    if (!yes) { e.target.value = levelSet; return; }
  }
  levelSet = wanted;
  settings = store.setSettings({ levelSet });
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

// Wischen auf dem Spielfeld; Tippen startet/setzt fort
let swipe = null;
canvas.addEventListener('pointerdown', (e) => {
  swipe = { x: e.clientX, y: e.clientY, moved: false };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!swipe) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  game.input(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? RIGHT : LEFT) : (dy > 0 ? DOWN : UP));
  swipe = { x: e.clientX, y: e.clientY, moved: true };
});
canvas.addEventListener('pointerup', () => {
  if (swipe && !swipe.moved && game.state !== 'running') startPause();
  swipe = null;
});
canvas.addEventListener('pointercancel', () => { swipe = null; });

// Pfeilknöpfe: schon beim Drücken reagieren
for (const btn of document.querySelectorAll('.dpad [data-dir]')) {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    game?.input(Number(btn.dataset.dir));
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
  updateSoundButton();
  $('levelset').addEventListener('change', changeLevelSet);
  window.addEventListener('beforeunload', (e) => { if (game?.active && !testMode) e.preventDefault(); });

  levelSet = settings.levelSet === 'eigene' ? 'eigene' : 'original';
  $('levelset').value = levelSet;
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

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
