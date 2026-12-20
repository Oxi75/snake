"""Versionsverwaltung der Snake-PWA.

Erzeugt die Dateiliste des Service Workers (sw.js) und zählt die Versionsnummer hoch,
sobald sich der Inhalt einer ausgelieferten Datei geändert hat. Ein anderer VERSION-String
in sw.js sorgt dafür, dass installierte Apps das Update finden und anbieten.

    python tools/release.py            # bei Änderungen Patch +1 (2.0.0 -> 2.0.1)
    python tools/release.py --minor    # 2.0.5 -> 2.1.0
    python tools/release.py --major    # 2.1.0 -> 3.0.0
    python tools/release.py 2.3.0      # Version direkt setzen
    python tools/release.py --check    # nur prüfen; Exit 1, wenn eine neue Version fällig ist

Läuft automatisch vor jedem Commit (.githooks/pre-commit).
Die Versionsnummer steht als „Snake V<x.y.z>“ in index.html, js/main.js,
manifest.webmanifest und README.md und als 'snake-<x.y.z>' in sw.js.
"""
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SW = ROOT / 'sw.js'
# Dateien, die die App braucht (relativ zu ROOT). Ordner werden komplett aufgenommen.
SERVED = ['index.html', 'editor.html', 'manifest.webmanifest', 'css', 'js',
          'assets/icons', 'assets/levels', 'assets/sprites']
SKIP_SUFFIX = {'.wav', '.bmp', '.ico', '.mp3', '.ogg', '.py', '.md'}
# Dateien, in denen „Snake V<version>“ steht
TITLED = ['index.html', 'js/main.js', 'manifest.webmanifest', 'README.md']
TITLE_RE = re.compile(r'Snake V\d+\.\d+(?:\.\d+)?')
VERSION_RE = re.compile(r"const VERSION = 'snake-(\d+)\.(\d+)\.(\d+)';")
HASH_RE = re.compile(r'// Inhalts-Hash: ([0-9a-f]*)')


def read(p):
    with open(p, encoding='utf-8', newline='') as f:
        return f.read()


def write(p, text):
    with open(p, 'w', encoding='utf-8', newline='') as f:
        f.write(text)


def served_files():
    out = []
    for entry in SERVED:
        p = ROOT / entry
        items = sorted(f for f in p.rglob('*') if f.is_file()) if p.is_dir() else [p]
        out += [f for f in items if f.suffix.lower() not in SKIP_SUFFIX]
    return sorted(out, key=lambda f: f.relative_to(ROOT).as_posix())


def content_hash(files):
    h = hashlib.sha256()
    for f in files:
        data = f.read_bytes()
        if f.suffix in ('.html', '.js', '.webmanifest', '.css', '.json'):
            text = data.decode('utf-8').replace('\r\n', '\n')  # Zeilenenden egal (Git autocrlf)
            data = TITLE_RE.sub('Snake V#', text).encode('utf-8')
        h.update(f.relative_to(ROOT).as_posix().encode() + b'\0' + data + b'\0')
    # sw.js selbst zählt mit – ohne den hier erzeugten Block (Version, Hash, Dateiliste)
    sw = read(SW)
    sw = sw[:sw.index('const VERSION')] + sw[sw.index('];', sw.index('const FILES')) + 2:]
    h.update(b'sw.js\0' + sw.replace('\r\n', '\n').encode('utf-8'))
    return h.hexdigest()[:12]


def main(args):
    sw = read(SW)
    m = VERSION_RE.search(sw)
    current = tuple(map(int, m.groups())) if m else (1, 2, 0)
    old_hash = (HASH_RE.search(sw) or [None, ''])[1]
    files = served_files()
    new_hash = content_hash(files)

    explicit = next((a for a in args if re.fullmatch(r'\d+\.\d+\.\d+', a)), None)
    if explicit:
        version = tuple(map(int, explicit.split('.')))
    elif '--major' in args:
        version = (current[0] + 1, 0, 0)
    elif '--minor' in args:
        version = (current[0], current[1] + 1, 0)
    elif new_hash != old_hash or not m:
        version = (current[0], current[1], current[2] + 1)
    else:
        version = current

    file_list = ',\n'.join(f'  "./{f.relative_to(ROOT).as_posix()}"' for f in files)
    block = (f"const VERSION = 'snake-{'.'.join(map(str, version))}';\n"
             f"// Inhalts-Hash: {new_hash}\n"
             f"const FILES = [\n  './',\n{file_list}\n];")
    start = sw.index('const VERSION')
    end = sw.index('];', sw.index('const FILES')) + 2
    new_sw = sw[:start] + block + sw[end:]

    if '--check' in args:
        if new_sw != sw:
            print('Neue Version fällig: python tools/release.py ausführen.')
            return 1
        return 0

    vtext = '.'.join(map(str, version))
    changed = []
    if new_sw != sw:
        write(SW, new_sw)
        changed.append('sw.js')
    for name in TITLED:
        p = ROOT / name
        text = read(p)
        new = TITLE_RE.sub(f'Snake V{vtext}', text)
        if new != text:
            write(p, new)
            changed.append(name)
    if version != current or not m:
        print(f"Version {'.'.join(map(str, current))} -> {vtext}")
    else:
        print(f'Version {vtext} (unverändert)')
    for c in changed:
        print('geändert:', c)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
