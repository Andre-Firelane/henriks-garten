// Portal-Build (CrazyGames, `npm run portal`): nach `vite build --mode portal` aus dist-portal/ alles entfernen, was das
// Spiel dort nicht lädt, und ein ZIP zum Hochladen packen. Grenzen des Portals: höchstens 1500 Dateien, 250 MB.
//
// Im Portal lädt das Spiel überall die WebP-Atlanten (auch am PC, siehe USE_WEBP in src/scenes/BootScene.js). Weg kommen:
//  - die PNG-Atlanten und alle PNGs unter hd/ (die nimmt nur der PC-Lader; die Oberfläche nimmt im Portal hd2/)
//  - WebP-Einzelbilder, die in einem Atlas stecken (oder die der Lader gar nicht braucht)
//  - PNG-Einzelbilder, die nur der Lader kennt (er nimmt im Portal die Atlanten). Bleiben müssen die, die die Oberfläche
//    direkt zeigt: alles, was der Lader gar nicht holt; die Liste tools/portal-ui.txt (aus den Daten des Spiels
//    aufgezeichnet: Tierbildchen, Deko, Werkzeuge …); feste Bildpfade im Code ('assets/hand.png') und zusammengesetzte
//    (`assets/ride_${w}.png`, `assets/${k}_tree.png`).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const rel = (out, p) => path.relative(out, p).split(path.sep).join('/');
const lines = (file) => fs.readFileSync(file, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));

// Code, der Bilder direkt in der Oberfläche zeigt: alles außer dem Lader (BootScene) und der HD-Liste
function codeText() {
  const files = walk('src').filter((f) => /\.(js|css|html)$/.test(f) && !/BootScene\.js$|[\\/]world[\\/]hd\.js$/.test(f));
  return [...files, 'index.html'].map((f) => fs.readFileSync(f, 'utf8')).join('\n');
}

export function prunePortal(out) {
  const text = codeText();
  // feste Bildpfade im Code ('assets/hand.png', 'assets/hd2/x.png') und zusammengesetzte: assets/<vorne>${…}<hinten>.png
  const fixed = new Set([...text.matchAll(/assets\/((?:hd2\/)?[A-Za-z0-9_-]+)\.png/g)].map((m) => `assets/${m[1]}.png`));
  const paths = [...text.matchAll(/assets\/(?:hd2?\/)?([A-Za-z0-9_-]*)\$\{[^`]*?\}([A-Za-z0-9_-]*)\.png/g)];
  const prefixes = [...new Set(paths.map((m) => m[1]).filter((s) => s.length >= 2))];
  const suffixes = [...new Set(paths.map((m) => m[2]).filter((s) => s.length >= 3))];
  const ui = new Set(lines('tools/portal-ui.txt'));
  const atlasLists = fs.readdirSync('tools/atlas').filter((n) => n.endsWith('.txt')).map((n) => path.join('tools/atlas', n));
  const loaderNames = new Set(atlasLists.flatMap(lines).map((u) => path.basename(u, '.png')));
  // r: assets/x.png bzw. assets/hd2/x.png
  const shownInUi = (r, name) => !loaderNames.has(name) || ui.has(r) || fixed.has(r) || prefixes.some((p) => name.startsWith(p)) || suffixes.some((s) => name.endsWith(s));

  const inAtlas = new Set();
  for (const v of ['webp_hd', 'webp_hd2']) {
    const m = JSON.parse(fs.readFileSync(path.join(out, 'assets/atlas', `atlas_${v}.json`), 'utf8'));
    for (const url of Object.keys(m.frames)) inAtlas.add(url);
  }
  // WebP-Einzelbilder, die der Lader braucht, weil sie in keinem Atlas stecken (zu groß für ein Blatt)
  const loaderWebp = new Set();
  for (const u of atlasLists.flatMap(lines)) {
    for (const p of [u, u.replace('assets/hd/', 'assets/hd2/')]) {
      const w = p.replace('assets/', 'assets/webp/').replace(/\.png$/, '.webp');
      if (!inAtlas.has(w)) loaderWebp.add(w);
    }
  }

  let removed = 0;
  for (const file of walk(path.join(out, 'assets'))) {
    const r = rel(out, file);
    const name = path.basename(r).replace(/\.[^.]+$/, '');
    let drop = false;
    if (r.startsWith('assets/atlas/')) drop = r.includes('_png');
    else if (r.startsWith('assets/hd/')) drop = true;
    else if (r.startsWith('assets/webp/')) drop = !loaderWebp.has(r);
    else if (/^assets\/(hd2\/)?[^/]+\.png$/.test(r)) drop = !shownInUi(r, name);
    if (drop) {
      fs.rmSync(file);
      removed++;
    }
  }
  // leere Ordner weg
  for (const d of ['assets/hd', 'assets/webp/hd', 'assets/webp/hd2', 'assets/webp']) {
    const p = path.join(out, d);
    if (fs.existsSync(p) && !walk(p).length) fs.rmSync(p, { recursive: true });
  }

  const files = walk(out);
  const bytes = files.reduce((n, f) => n + fs.statSync(f).size, 0);
  console.log(`\nPortal-Build: ${removed} Dateien entfernt, übrig ${files.length} Dateien, ${(bytes / 1e6).toFixed(0)} MB (Grenze: 1500 Dateien, 250 MB)`);
  if (files.length > 1500 || bytes > 250e6) console.warn('ACHTUNG: über der Grenze des Portals!');

  // ZIP zum Hochladen (index.html liegt oben im ZIP)
  const zip = path.resolve('my-little-zoo-portal.zip');
  if (fs.existsSync(zip)) fs.rmSync(zip);
  const r = process.platform === 'win32'
    ? spawnSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${path.resolve(out)}\\*' -DestinationPath '${zip}'`], { stdio: 'inherit' })
    : spawnSync('zip', ['-qr', zip, '.'], { cwd: out, stdio: 'inherit' });
  if (!r.error && r.status === 0) console.log(`ZIP: ${zip} (${(fs.statSync(zip).size / 1e6).toFixed(0)} MB)`);
  else console.warn('ZIP konnte nicht gepackt werden – dist-portal/ bitte von Hand zippen.');
}
