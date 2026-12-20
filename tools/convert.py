"""Übernimmt die selbst gezeichneten Teile des Delphi-Originals in die PWA.

Aufruf:  python tools/convert.py <Pfad zum Delphi-SNAKE-Ordner>

Übernommen werden NUR:
- die Schlangen-Sprites data/KOPF_*.BMP, SENDE_*.BMP, BODY.BMP  -> assets/sprites/*.png
- das App-Icon resource/SNAKE.ICO                                -> assets/icons/*.png
- die Leveldaten level_data/SNAKE1.xxx                           -> assets/levels/levels.json

Alle anderen Grafiken und Sounds des Originals werden bewusst NICHT übernommen
(unklare Herkunft); Ersatz erzeugen tools/make_assets.py und js/sound.js.
"""
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"

COLS, ROWS = 25, 20          # spielbares Feld
FX, FY = 27, 22              # Feld inkl. Rahmen: array[0..26, 0..21]
SNAKE_SPRITES = ["BODY"] + [f"{p}_{d}" for p in ("KOPF", "SENDE") for d in "RDLU"]


def short_string(data: bytes, offset: int, maxlen: int) -> str:
    """Pascal ShortString: 1 Längenbyte + maxlen Zeichen (Windows-1252)."""
    n = min(data[offset], maxlen)
    return data[offset + 1: offset + 1 + n].decode("cp1252")


def parse_level(data: bytes) -> dict:
    assert len(data) == 688, f"unerwartete Größe {len(data)}"
    feld = data[: FX * FY]   # spaltenweise: Index = x*22 + y
    grid = [[feld[x * FY + y] for x in range(1, COLS + 1)] for y in range(1, ROWS + 1)]
    name = short_string(data, FX * FY + 33, 60)
    # Mauern stehen im Raster und werden gezeichnet; das alte Hintergrundbild wird nicht übernommen
    return {"name": name, "background": None, "drawWalls": True, "grid": grid}


def make_icons(ico: Image.Image) -> None:
    icons = ASSETS / "icons"
    black = (0, 0, 0, 255)

    def place(size, scale):
        canvas = Image.new("RGBA", (size, size), black)
        big = ico.resize((32 * scale, 32 * scale), Image.NEAREST)
        canvas.alpha_composite(big, ((size - big.width) // 2, (size - big.height) // 2))
        return canvas

    place(192, 5).save(icons / "icon-192.png")            # 160 px Motiv, etwas Rand
    place(512, 14).save(icons / "icon-512.png")           # 448 px Motiv
    place(512, 11).save(icons / "icon-maskable-512.png")  # 352 px: Motiv bleibt im 80-%-Kreis
    place(180, 5).save(icons / "apple-touch-icon.png")
    ico.save(icons / "favicon-32.png")


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit("Aufruf: python tools/convert.py <Pfad zum Delphi-SNAKE-Ordner>")
    src = Path(sys.argv[1])
    for d in ("sprites", "levels", "icons"):
        (ASSETS / d).mkdir(parents=True, exist_ok=True)

    for name in SNAKE_SPRITES:
        Image.open(src / "data" / f"{name}.BMP").convert("RGB").save(ASSETS / "sprites" / f"{name.lower()}.png")

    levels = []
    for f in sorted((src / "level_data").glob("SNAKE1.[0-9][0-9][0-9]")):
        lvl = parse_level(f.read_bytes())
        levels.append(lvl)
        food = sum(1 for row in lvl["grid"] for c in row if 60 <= c <= 69)
        hearts = sum(1 for row in lvl["grid"] for c in row if 70 <= c <= 79)
        print(f"{f.name}: Futter={food} Herzen={hearts}")
    (ASSETS / "levels" / "levels.json").write_text(json.dumps(levels, ensure_ascii=False), encoding="utf-8")

    make_icons(Image.open(src / "resource" / "SNAKE.ICO").convert("RGBA"))
    print("fertig")


if __name__ == "__main__":
    main()
