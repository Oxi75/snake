"""Erzeugt alle Grafiken der App, die nicht aus dem Original stammen, rein aus Code.

Aufruf:  python tools/make_assets.py

- assets/sprites/apfel.png   Futter (Apfel)
- assets/sprites/herz.png    Extraleben
- assets/sprites/mauer.png   Ziegelmauer (nahtlos kachelbar)
- assets/icons/editor-*.png  Icon für den Level-Editor

Alles ist mit Formeln und Pixelmasken gezeichnet, ohne Vorlagen.
"""
import math
import random
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SPRITES = ROOT / "assets" / "sprites"
ICONS = ROOT / "assets" / "icons"
N = 20  # Sprite-Größe


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def shade(ramp, t):
    """Wert t (0 = dunkel … 1 = hell) auf eine Farbrampe abbilden."""
    t = max(0.0, min(1.0, t))
    pos = t * (len(ramp) - 1)
    i = min(int(pos), len(ramp) - 2)
    return lerp(ramp[i], ramp[i + 1], pos - i)


def outline(img, color):
    """Dunkle Kontur um alle deckenden Pixel (nur nach außen)."""
    px = img.load()
    w, h = img.size
    edge = []
    for y in range(h):
        for x in range(w):
            if px[x, y][3]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 255 and px[nx, ny][:3] != color:
                    edge.append((x, y))
                    break
    for x, y in edge:
        px[x, y] = color + (255,)


def lit(nx, ny, nz):
    """Einfache Beleuchtung von links oben."""
    lx, ly, lz = -0.5, -0.6, 0.62
    return max(0.0, nx * lx + ny * ly + nz * lz)


# ---------------------------------------------------------------------------

def apple(size=N):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = img.load()
    s = size / 20
    red = [(45, 80, 0), (105, 150, 10), (165, 200, 30), (220, 228, 70), (252, 250, 190)]   # grün → gelb
    # Körper: zwei überlappende Kreise, oben eine Delle
    c1, c2, r = (7.6 * s, 11.6 * s), (12.4 * s, 11.6 * s), 5.9 * s
    for y in range(size):
        for x in range(size):
            fx, fy = x + 0.5, y + 0.5
            d1 = math.hypot(fx - c1[0], fy - c1[1])
            d2 = math.hypot(fx - c2[0], fy - c2[1])
            dent = math.hypot(fx - 10 * s, fy - 4.6 * s) < 1.8 * s
            if (d1 <= r or d2 <= r) and not dent and fy < 17.8 * s:
                # Normale grob aus dem näheren Kreis
                cx, cy, d = (c1[0], c1[1], d1) if d1 / r < d2 / r else (c2[0], c2[1], d2)
                nx, ny = (fx - cx) / r, (fy - cy) / r
                nz = math.sqrt(max(0.0, 1 - min(1.0, nx * nx + ny * ny)))
                t = 0.15 + 0.85 * lit(nx, ny, nz)
                px[x, y] = shade(red, t) + (255,)
    # Glanzlicht
    for (gx, gy) in ((6, 8), (6, 9), (7, 8)):
        x, y = int(gx * s), int(gy * s)
        if px[x, y][3]:
            px[x, y] = (255, 255, 230, 255)
    outline(img, (30, 55, 0))
    # Stiel
    brown = (95, 55, 20, 255)
    for (x, y) in ((10, 2), (10, 3), (10, 4), (9, 5), (10, 5)):
        px[int(x * s), int(y * s)] = brown
    # Blatt
    leaf = [(11, 3, (20, 110, 40)), (12, 3, (30, 140, 55)), (13, 3, (30, 140, 55)), (14, 3, (20, 110, 40)),
            (12, 2, (10, 85, 30)), (13, 2, (20, 110, 40)), (14, 2, (10, 85, 30)), (12, 4, (10, 80, 30)),
            (13, 4, (10, 80, 30))]
    for x, y, c in leaf:
        px[int(x * s), int(y * s)] = c + (255,)
    return img


def heart(size=N):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = img.load()
    ramp = [(100, 0, 20), (190, 20, 40), (235, 50, 60), (255, 120, 120), (255, 225, 225)]

    def inside(u, v):
        return (u * u + v * v - 1) ** 3 - u * u * v ** 3 <= 0

    k = 2.32 / (size - 2)         # Kurve (Breite 2,28) passt mit 1 px Rand für die Kontur
    for y in range(size):
        for x in range(size):
            u = (x + 0.5 - size / 2) * k
            v = -(y + 0.5 - size / 2) * k + 0.2
            if inside(u, v):
                # Licht: hell bei der linken oberen Rundung, dunkel nach rechts unten
                d = math.hypot(u + 0.55, v - 0.55)
                px[x, y] = shade(ramp, 0.95 - d * 0.42) + (255,)
    px[int(size * 0.27), int(size * 0.27)] = (255, 240, 240, 255)  # Glanzpunkt
    outline(img, (70, 0, 15))
    return img


def bricks(size=N, seed=7):
    """Läuferverband: Steine 10×5 inkl. Fuge, jede zweite Reihe um 5 versetzt → Kachel 20×20 nahtlos."""
    rnd = random.Random(seed)
    img = Image.new("RGBA", (size, size), (0, 0, 0, 255))
    px = img.load()
    mortar = (222, 214, 200)
    for row in range(4):
        offset = 5 if row % 2 else 0
        for b in range(3):
            base = (rnd.randint(176, 214), rnd.randint(58, 84), rnd.randint(46, 64))
            x0 = b * 10 - offset
            for dy in range(5):
                for dx in range(10):
                    x, y = (x0 + dx) % size, row * 5 + dy
                    if dy == 4 or dx == 9:
                        c = mortar
                    elif dy == 0:
                        c = lerp(base, (255, 255, 255), 0.25)
                    elif dy == 3 or dx == 8:
                        c = lerp(base, (0, 0, 0), 0.25)
                    else:
                        c = lerp(base, (0, 0, 0), rnd.random() * 0.08)
                    px[x, y] = c + (255,)
    return img


def editor_icon():
    """32×32: Raster mit Mauer, Apfel und Stift auf schwarzem Grund."""
    img = Image.new("RGBA", (32, 32), (0, 0, 0, 255))
    px = img.load()
    # Gitterfläche
    for y in range(3, 29):
        for x in range(3, 29):
            on_line = (x - 3) % 5 == 0 or (y - 3) % 5 == 0
            px[x, y] = (110, 110, 110, 255) if on_line else (171, 171, 171, 255)
    # Mauerreihe
    wall = bricks(20)
    for y in range(5):
        for x in range(25):
            px[4 + x, 9 + y] = wall.getpixel((x % 20, y + 5))
    # Apfel
    a = apple(10)
    img.alpha_composite(a, (7, 16))
    # Stift diagonal von rechts oben nach links unten
    for i in range(13):
        x, y = 27 - i, 6 + i
        for d, col in ((-1, (230, 180, 40)), (0, (250, 210, 60)), (1, (190, 140, 20))):
            if 0 <= x + d < 32:
                px[x + d, y] = col + (255,)
    for i, col in enumerate([(240, 150, 150), (240, 150, 150)]):     # Radiergummi
        px[27 + i - 1, 5] = col + (255,)
        px[28, 4 + i] = col + (255,)
    for (x, y, col) in ((14, 19, (230, 200, 160)), (13, 20, (230, 200, 160)), (15, 19, (230, 200, 160)),
                        (13, 21, (40, 40, 40)), (12, 21, (40, 40, 40))):  # Holzspitze + Mine
        px[x, y] = col + (255,)
    return img


def main():
    SPRITES.mkdir(parents=True, exist_ok=True)
    ICONS.mkdir(parents=True, exist_ok=True)
    apple().save(SPRITES / "apfel.png")
    heart().save(SPRITES / "herz.png")
    bricks().save(SPRITES / "mauer.png")
    ed = editor_icon()
    ed.resize((192, 192), Image.NEAREST).save(ICONS / "editor-192.png")
    ed.resize((512, 512), Image.NEAREST).save(ICONS / "editor-512.png")
    print("Grafiken erzeugt.")


if __name__ == "__main__":
    main()
