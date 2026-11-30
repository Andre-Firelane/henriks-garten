"""Aufruf: python tools/make-atlas.py .   (braucht Pillow)
Packt die Bilder aus tools/atlas/<name>.txt in wenige große Blätter (Atlanten), damit das Spiel beim Laden statt
hunderter Einzeldateien nur eine Handvoll holt. Die Bilder werden dabei nicht verändert: jedes wird Pixel für Pixel
auf ein Blatt kopiert, eine JSON-Datei merkt sich, wo es liegt. Im Spiel packt src/atlas.js sie nach dem Laden wieder
unter ihren alten Namen aus.

Drei Fassungen je Atlas (wie die Einzelbilder): PNG für den PC, WebP mit hd/ für das Tablet, WebP mit hd2/ für das
Handy. Die WebP-Blätter entstehen wie die einzelnen WebP-Bilder (tools/make-webp.py) aus den PNGs, mit denselben
Einstellungen (Qualität 90, Transparenz verlustfrei) – sie sehen also aus wie bisher. Zwischen den Bildern bleibt Platz,
damit die Kompression nichts vom Nachbarbild herüberzieht.
Ausgabe: public/assets/atlas/<name>_<fassung>_<n>.png/.webp (die Blätter) und je Fassung eine gemeinsame Liste aller
Atlanten atlas_<fassung>.json (welches Bild auf welchem Blatt wo liegt).
Läuft bei jedem `vite build` mit (vite.config.js) und tut nichts, solange die Atlanten neuer sind als alle ihre Bilder,
die Listen und dieses Skript. Die Atlanten stehen nicht in git (zu groß, ändern sich bei jedem neuen Bild).
Die Listen in tools/atlas/ entstehen aus dem Lader des Spiels (startAtlasWant/groupAtlasWant in src/scenes/BootScene.js);
fehlt ein neues Bild darin, lädt es einfach einzeln."""
import json, os, sys
from PIL import Image

ROOT = sys.argv[1] if len(sys.argv) > 1 else '.'
PUB = os.path.join(ROOT, 'public')
OUT = os.path.join(PUB, 'assets', 'atlas')
SHEET = 4096  # größte Blattgröße (Pixel; die Blätter gehen nie auf die Grafikkarte, siehe src/atlas.js); größere Bilder bleiben einzeln
PAD = 8  # Abstand zwischen den Bildern (Pixel)
QUALITY = 80  # (die einzelnen WebP in tools/make-webp.py: 90) – Atlanten laden zum Start, 80 spart dort ein Viertel, sichtbar ist es nicht (30.11.2026)

# je Fassung: (Vorlage, Adresse im Spiel) zur Adresse am PC
webp = lambda u: u.replace('assets/', 'assets/webp/', 1)[:-4] + '.webp'
hd2 = lambda u: u.replace('assets/hd/', 'assets/hd2/')
VARIANTS = {
    'png': lambda u: (u, u),
    'webp_hd': lambda u: (u, webp(u)),
    'webp_hd2': lambda u: (hd2(u), webp(hd2(u))),
}


class MaxRects:
    """Freie Rechtecke eines Blatts; ein Bild kommt dorthin, wo am wenigsten Platz übrig bleibt (best short side fit)."""

    def __init__(self, size):
        self.free = [(0, 0, size, size)]

    def insert(self, w, h):
        best = None
        for fx, fy, fw, fh in self.free:
            if w <= fw and h <= fh:
                score = (min(fw - w, fh - h), max(fw - w, fh - h))
                if best is None or score < best[0]:
                    best = (score, fx, fy)
        if best is None:
            return None
        _, x, y = best
        self.split(x, y, w, h)
        return x, y

    def split(self, x, y, w, h):
        out = []
        for fx, fy, fw, fh in self.free:
            if x >= fx + fw or x + w <= fx or y >= fy + fh or y + h <= fy:
                out.append((fx, fy, fw, fh))
                continue
            if x > fx:
                out.append((fx, fy, x - fx, fh))
            if x + w < fx + fw:
                out.append((x + w, fy, fx + fw - x - w, fh))
            if y > fy:
                out.append((fx, fy, fw, y - fy))
            if y + h < fy + fh:
                out.append((fx, y + h, fw, fy + fh - y - h))
        # enthaltene Rechtecke weg
        self.free = [r for i, r in enumerate(out) if not any(
            j != i and o[0] <= r[0] and o[1] <= r[1] and o[0] + o[2] >= r[0] + r[2] and o[1] + o[3] >= r[1] + r[3] and (o != r or j < i)
            for j, o in enumerate(out))]


def build(name, urls, variant, manifest):
    items = []
    single = 0
    for u in urls:
        src, rel = VARIANTS[variant](u)
        path = os.path.join(PUB, src)
        if not os.path.exists(path) or not os.path.exists(os.path.join(PUB, rel)):
            print(f'  fehlt: {src}')
            continue
        im = Image.open(path).convert('RGBA')
        if im.width + PAD > SHEET or im.height + PAD > SHEET:
            continue  # zu groß: bleibt einzeln
        items.append((rel, im))
        single += os.path.getsize(os.path.join(PUB, rel))
    items.sort(key=lambda t: (t[1].height, t[1].width), reverse=True)
    sheets = []  # (packer, [(rel, im, x, y)])
    for rel, im in items:
        for packer, placed in sheets:
            pos = packer.insert(im.width + PAD, im.height + PAD)
            if pos:
                placed.append((rel, im, *pos))
                break
        else:
            packer = MaxRects(SHEET)
            pos = packer.insert(im.width + PAD, im.height + PAD)
            sheets.append((packer, [(rel, im, *pos)]))
    ext = 'png' if variant == 'png' else 'webp'
    total = 0
    first = len(manifest['sheets'])
    for i, (_, placed) in enumerate(sheets):
        w = max(x + im.width for _, im, x, _ in placed)
        h = max(y + im.height for _, im, _, y in placed)
        sheet = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        for rel, im, x, y in placed:
            sheet.paste(im, (x, y))
            manifest['frames'][rel] = [first + i, x, y, im.width, im.height]
        file = f'{name}_{variant}_{i}.{ext}'
        out = os.path.join(OUT, file)
        if ext == 'png':
            sheet.save(out, 'PNG', optimize=True)
        else:
            sheet.save(out, 'WEBP', quality=QUALITY, alpha_quality=100, method=5)
        total += os.path.getsize(out)
        manifest['sheets'].append(f'assets/atlas/{file}')
    print(f'  {variant}: {len(items)} Bilder auf {len(sheets)} Blätter, {total / 1e6:.1f} MB (einzeln {single / 1e6:.1f} MB)')


lists = sorted(f[:-4] for f in os.listdir(os.path.join(ROOT, 'tools', 'atlas')) if f.endswith('.txt'))
read_list = lambda name: [l.strip() for l in open(os.path.join(ROOT, 'tools', 'atlas', f'{name}.txt'), encoding='utf-8') if l.strip() and not l.startswith('#')]

# noch aktuell? (dann nichts tun)
outputs = [os.path.join(OUT, f'atlas_{v}.json') for v in VARIANTS]
if all(os.path.exists(o) for o in outputs):
    built = min(os.path.getmtime(o) for o in outputs)
    inputs = [os.path.abspath(__file__)] + [os.path.join(ROOT, 'tools', 'atlas', f'{n}.txt') for n in lists]
    for n in lists:
        for u in read_list(n):
            for v in VARIANTS.values():
                inputs.append(os.path.join(PUB, v(u)[0]))
    if all(not os.path.exists(i) or os.path.getmtime(i) <= built for i in inputs):
        print('Atlanten sind aktuell')
        sys.exit(0)

# alles neu (die Zahl der Blätter kann sich ändern)
if os.path.isdir(OUT):
    for old in os.listdir(OUT):
        os.remove(os.path.join(OUT, old))
os.makedirs(OUT, exist_ok=True)
manifests = {v: {'sheets': [], 'frames': {}} for v in VARIANTS}
for name in lists:
    urls = read_list(name)
    print(name)
    for variant in VARIANTS:
        build(name, urls, variant, manifests[variant])
for variant, manifest in manifests.items():
    with open(os.path.join(OUT, f'atlas_{variant}.json'), 'w', encoding='utf-8') as f:
        json.dump(manifest, f, separators=(',', ':'))
    print(f'{variant}: {len(manifest["frames"])} Bilder auf {len(manifest["sheets"])} Blättern')
