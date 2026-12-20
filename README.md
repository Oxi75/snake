# Snake V1.2 – PWA

Neuauflage meines Delphi-Snake-Spiels (2004/2015) samt Level-Editor als Progressive Web App.
Reines HTML/CSS/JavaScript, ohne Build-Schritt und ohne Abhängigkeiten.

## Online spielen

**https://oxi75.github.io/snake/**: Spiel · **https://oxi75.github.io/snake/editor.html**: Level-Editor

Installieren: in Chrome/Edge über das Installieren-Symbol in der Adressleiste, auf Android im Menü ⋮ über
„App installieren“, auf dem iPhone in Safari über *Teilen → Zum Home-Bildschirm*. Danach läuft das Spiel auch offline.

Lokal entwickeln: `python -m http.server 8000` und dann <http://localhost:8000> öffnen.

## Aufbau

| Datei | Inhalt | Delphi-Vorbild |
|---|---|---|
| `js/game.js` | Spiellogik (ohne DOM) | `SNCTRL.PAS` |
| `js/main.js` | Spieloberfläche, Tastatur, Touch, Highscore | `SnMain.pas`, `HSLISTE.PAS`, `HS_N_IN.PAS` |
| `js/editor.js` | Level-Editor | `EdMain.pas`, `EDCTRL.PAS`, `BKBILD_U.PAS` |
| `js/level.js` | Levelformat, Prüfen, Import alter `SNAKE1.xxx`-Dateien | `LevelTyp` |
| `js/render.js` | Zeichnen auf dem Canvas | – |
| `js/sound.js` | synthetische Geräusche (Web Audio) | – |
| `js/storage.js` | eigene Level (IndexedDB), Highscore/Einstellungen (localStorage) | `SNAKE1.HSC`, `*.CFG` |
| `tools/make_assets.py` | erzeugt Apfel, Herz, Ziegel und das Editor-Icon aus Code | – |
| `tools/convert.py` | übernimmt Schlangen-Sprites, App-Icon und Leveldaten aus dem Delphi-Original | – |

## Herkunft der Assets

- **Schlange** (Kopf, Körper, Schwanz) und **App-Icon**: selbst gezeichnet für das Delphi-Original.
- **Apfel, Herz, Ziegelmauer, Editor-Icon**: prozedural erzeugt durch `tools/make_assets.py`.
- **Knopf-Symbole**: eigene SVG-Zeichnungen in `index.html`/`editor.html`.
- **Geräusche** (Schmatzen, „Autsch“, Jingle, Fanfare mit Applaus): werden zur Laufzeit in `js/sound.js`
  synthetisiert. Es gibt keine Audiodateien.

## Abweichungen vom Original

- Zeitabzug beim Levelbonus: im Original gab es nur bis 600 Takte Abzug, wer langsamer war, bekam
  wieder die vollen 200 Punkte. Jetzt beträgt der Abzug höchstens 100 Punkte.
- Nach einer Pause läuft die Schlange in ihre bisherige Richtung weiter (im Original immer nach rechts).
- Eigene Level werden im Browser gespeichert. Austausch und Sicherung laufen über „Exportieren“/„Importieren“ (JSON).

## Lizenz

[MIT](LICENSE) © Andreas Schmack
