import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { prunePortal } from './tools/portal.mjs';

// Kennung dieses Builds: steckt im Spiel (__BUILD__) und in dist/version.json. Ist die Seite auf dem Tablet noch
// offen, vergleicht sie beides und lädt neu, wenn es eine neuere Version gibt (siehe src/update.js).
const BUILD = String(Date.now());

// Versionsstempel der Bilder und Töne (nur beim Bauen): Prüfsumme je Datei unter public/assets. Das Spiel lädt sie über
// v/<Prüfsumme>/assets/… (src/assetVersions.js), und diese Adressen darf der Browser für immer behalten (netlify.toml):
// beim nächsten Start fragt er nicht mehr bei jeder Datei einzeln nach, ob sie noch aktuell ist (auf dem Tablet über
// 500 Nachfragen, eine halbe Minute Laden). Ändert sich eine Datei, ändert sich ihre Prüfsumme und damit die Adresse.
// (Vorlagen und nicht mehr benutzte Bilder liegen in asset-archive/, nicht im Spiel.)
function assetVersions() {
  const out = {};
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        walk(p);
      } else out[path.relative('public', p).split(path.sep).join('/')] = crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex').slice(0, 10);
    }
  };
  walk('public/assets');
  return out;
}

// gestempelte Adresse v/<Prüfsumme>/… auf die Datei selbst umleiten (vite dev/preview; bei Netlify macht das netlify.toml)
function versionMiddleware(req, res, next) {
  const m = req.url.match(/^\/v\/[0-9a-f]{10}(\/.*)$/);
  if (m) req.url = m[1];
  next();
}

function diagMiddleware(req, res) {
  const id = (new URL(req.url, 'http://x').searchParams.get('id') ?? 'unbekannt').replace(/[^\w-]/g, '').slice(0, 40);
  if (req.method !== 'POST' || !id) {
    res.statusCode = 405;
    return res.end();
  }
  let body = '';
  req.on('data', (c) => {
    body += c;
    if (body.length > 20e6) req.destroy(); // (mehr kommt nie, auch nicht mit dem Spielstand)
  });
  req.on('end', () => {
    fs.mkdirSync('diag', { recursive: true });
    fs.appendFileSync(path.join('diag', `${id}.jsonl`), body);
    res.statusCode = 204;
    res.end();
  });
}

// Postfach (netlify/functions/mail) für den lokalen Server: dieselbe Logik, die Nachrichten liegen nur im Speicher (weg nach
// dem Neustart). Die Seite zum Antworten: /api/mail?key=local
const mailMemory = new Map();
const mailStore = {
  get: async (k) => (mailMemory.has(k) ? JSON.parse(mailMemory.get(k)) : null),
  setJSON: async (k, v) => void mailMemory.set(k, JSON.stringify(v)),
  list: async () => ({ blobs: [...mailMemory.keys()].map((key) => ({ key })) }),
  delete: async (k) => void mailMemory.delete(k),
};
async function mailMiddleware(req, res) {
  const { handle } = await import('./netlify/functions/mail/handle.mjs');
  let body = '';
  for await (const c of req) body += c;
  const request = new Request(new URL(req.originalUrl ?? req.url, `http://${req.headers.host}`), { method: req.method, headers: { 'Content-Type': req.headers['content-type'] ?? '' }, body: req.method === 'POST' ? body : undefined });
  const response = await handle(request, mailStore, 'local');
  res.statusCode = response.status;
  response.headers.forEach((v, k) => res.setHeader(k, v));
  res.end(await response.text());
}

// Atlanten (tools/make-atlas.py, src/atlas.js): vor dem Bauen erzeugen, falls ein Bild neuer ist (sonst tut das Skript
// nichts). Gibt es kein Python mit Pillow (pip install -r requirements.txt), lädt das Spiel eben die Einzelbilder.
function makeAtlases() {
  for (const py of ['python', 'python3', 'py']) {
    const r = spawnSync(py, ['tools/make-atlas.py', '.'], { stdio: 'inherit' });
    if (!r.error && r.status === 0) return;
    if (!r.error) break; // Python lief, aber das Skript ist gescheitert (z. B. ohne Pillow)
  }
  console.warn('Atlanten konnten nicht erzeugt werden – das Spiel lädt die Bilder einzeln.');
}

// Portal-Build für CrazyGames (npm run portal, --mode portal): relative Pfade, keine Versionsstempel (dort gibt es keine
// Umleitung wie in netlify.toml), das CrazyGames-SDK im <head>, Ausgabe in dist-portal/ und danach aufräumen und zippen
// (tools/portal.mjs). Im Spiel: __PORTAL__ (siehe src/portal.js)
const SDK_TAG = '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>';

export default defineConfig(({ command, mode }) => {
  const portal = mode === 'portal';
  if (command === 'build') makeAtlases(); // (vor assetVersions: die Blätter bekommen so auch ihren Versionsstempel)
  return {
  base: portal ? './' : '/',
  build: portal ? { outDir: 'dist-portal', emptyOutDir: true } : {},
  define: {
    __BUILD__: JSON.stringify(BUILD),
    __ASSET_VERSIONS__: command === 'build' && !portal ? JSON.stringify(assetVersions()) : 'null',
    __PORTAL__: JSON.stringify(portal),
  },
  plugins: [
    {
      name: 'portal',
      apply: () => portal,
      transformIndexHtml: (html) => html.replace('<head>', `<head>
    ${SDK_TAG}`),
      closeBundle() {
        prunePortal('dist-portal');
      },
    },
    {
      // Handy und Tablet laden die WebP-Fassungen der Bilder (public/assets/webp, aus tools/make-webp.py): fehlt eine, abbrechen;
      // ist eine älter als ihr PNG, warnen (nach dem Auschecken bei Netlify stimmen die Zeitstempel nicht)
      name: 'webp-check',
      buildStart() {
        const missing = [];
        const stale = [];
        for (const sub of ['', 'hd', 'hd2']) {
          const dir = path.join('public/assets', sub);
          for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.png'))) {
            const webp = path.join('public/assets/webp', sub, name.replace(/\.png$/, '.webp'));
            if (!fs.existsSync(webp)) missing.push(path.join(sub, name));
            else if (fs.statSync(webp).mtimeMs < fs.statSync(path.join(dir, name)).mtimeMs) stale.push(path.join(sub, name));
          }
        }
        if (stale.length) this.warn(`WebP älter als das PNG (python tools/make-webp.py .): ${stale.join(', ')}`);
        if (missing.length) this.error(`WebP fehlt für Handy und Tablet – bitte python tools/make-webp.py . laufen lassen: ${missing.join(', ')}`);
      },
    },
    {
      // Diagnose vom Tablet (?diag, siehe src/diag.js): Messwerte kommen per POST /__diag?id=… und landen in diag/<id>.jsonl
      name: 'diag',
      configureServer(server) {
        server.middlewares.use('/__diag', diagMiddleware);
        server.middlewares.use('/api/mail', mailMiddleware);
        server.middlewares.use(versionMiddleware);
      },
      configurePreviewServer(server) {
        server.middlewares.use('/__diag', diagMiddleware);
        server.middlewares.use('/api/mail', mailMiddleware);
        server.middlewares.use(versionMiddleware);
      },
    },
    {
      name: 'version-json',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD }) });
      },
    },
  ],
  // im WLAN erreichbar machen, damit man auf dem Tablet spielen kann (Adresse zeigt der Server beim Start)
  server: { host: true, port: 5173 },
  // no-cache: der Browser fragt jedes Mal nach, ob sich etwas geändert hat (sonst nimmt er gern die alte Seite)
  preview: { host: true, port: 5173, headers: { 'Cache-Control': 'no-cache' } },
};
});
