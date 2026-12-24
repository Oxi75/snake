# Snake V2.0.3 – PWA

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
| `tools/make_levels.py` | die 15 neuen Level (4–18) als Textkarten bzw. Generatoren | – |
| `tools/check_levels.mjs` | Autopilot prüft, ob jedes Level ohne Crash schaffbar ist | – |
| `js/update.js` | sucht nach neuen Versionen und bietet sie im Hinweisfenster an | – |
| `sw.js` | Service Worker: Offline-Cache, eine Version pro Cache | – |
| `tools/release.py` | Versionsnummer und Dateiliste des Service Workers | – |

## Level

18 Standard-Level: die 3 Level des Originals und 15 neue mit steigender Schwierigkeit: mehr Mauern,
engere Gänge, nahrhaftere Äpfel (längere Schlange) und zum Schluss Irrgärten.
Nach Änderungen an den Leveln:

```
python tools/make_levels.py
node tools/check_levels.mjs
```

Der Prüfer spielt jedes Level mit der echten Spiellogik. Er frisst einen Apfel nur, wenn er danach noch
seinen eigenen Schwanz erreichen kann. Zusätzlich prüft er, dass alle Äpfel erreichbar sind und rechts vom
Start 4 Felder Anlauf frei bleiben.

## Versionen und Updates

Die Versionsnummer (`Snake V2.0.3`) zählt `tools/release.py` automatisch hoch: Ändert sich der Inhalt
einer ausgelieferten Datei, steigt sie um mindestens 0.0.1. Der Git-Hook `.githooks/pre-commit` ruft das
Skript vor jedem Commit auf und lehnt außerdem Original-Sounds und -Grafiken (WAV, BMP, ICO) ab.
Einmalig pro Klon aktivieren:

```
git config core.hooksPath .githooks
```

Größere Sprünge von Hand: `python tools/release.py --minor`, `--major` oder z. B. `python tools/release.py 3.0.0`.

Die App prüft beim Öffnen und bei jeder Rückkehr, ob eine neue Version vorliegt. Sie lädt sie im
Hintergrund vollständig herunter und zeigt dann den Hinweis „Neue Version verfügbar – Später / Aktualisieren“.
Bis dahin läuft die alte Version unverändert weiter.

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
- Auf Handy/Tablet gibt es eine moderne Ansicht mit Menü, Steuerkreuz und Wischsteuerung; der Desktop bleibt klassisch.
- Äpfel statt Kugeln, dazu 15 zusätzliche Level.
- Eigene Level werden im Browser gespeichert. Austausch und Sicherung laufen über „Exportieren“/„Importieren“ (JSON).

## Lizenz

[MIT](LICENSE) © Andreas Schmack
