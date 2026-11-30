// Atlanten (tools/make-atlas.py): die Bilder jedes Ladepakets (Start, Savanne, Bambuswald …) liegen zusätzlich auf
// wenigen großen Blättern. Statt hunderter Einzeldateien holt der Lader dann nur diese Blätter – das geht vor allem am
// Handy viel schneller. Danach werden die Bilder Pixel für Pixel wieder ausgeschnitten und unter ihren alten Namen
// angelegt (als einzelnes Bild bzw. Spritesheet), der Rest des Spiels merkt keinen Unterschied.
// Die Blätter lädt der Lader als Daten (binary), nicht als Textur: so muss die Grafikkarte nie ein riesiges Blatt halten.
// Fehlt etwas (Atlas nicht da, Blatt kaputt), lädt das Spiel die betroffenen Bilder wie früher einzeln.
import { noteLoaderUrl, versioned } from './assetVersions.js';

// alle Atlanten einer Fassung: { sheets: [Adresse], frames: { Adresse des Einzelbilds: [Blatt, x, y, Breite, Höhe] } }
let manifest = null;
let pending = []; // Bilder, die aus einem Atlas kommen: { key, url, type, cfg, f }

// Fassung wie bei den Einzelbildern: PNG am PC, WebP mit hd/ am Tablet, WebP mit hd2/ am Handy
export async function loadAtlasManifest(webp, hdDir) {
  const variant = webp ? `webp_${hdDir}` : 'png';
  try {
    const res = await fetch(versioned(`assets/atlas/atlas_${variant}.json`));
    manifest = res.ok ? await res.json() : null;
  } catch {
    manifest = null;
  }
}

// ohne Atlanten (zum Aufzeichnen der Bilderlisten für tools/make-atlas.py)
export const disableAtlas = () => (manifest = null);

// liegt dieses Bild in einem Atlas? Dann merken (statt einzeln zu laden) und true
export function fromAtlas(key, url, type, cfg) {
  const f = manifest?.frames[url];
  if (!f) return false;
  pending.push({ key, url, type, cfg, f });
  return true;
}

const sheetKey = (i) => `atlas_sheet_${i}`;

// Auspacken in Stücken: nach höchstens SLICE_MS kurz abgeben, damit Ladeanzeige und Spiel weiterlaufen (am Handy dauert
// ein ganzes Blatt sonst Hunderte Millisekunden am Stück)
const SLICE_MS = 8;
let sliceStart = 0;
async function yieldIfLong() {
  if (performance.now() - sliceStart < SLICE_MS) return;
  await new Promise((resolve) => setTimeout(resolve, 0));
  sliceStart = performance.now();
}

// die Blätter in die Warteschlange des Laders, die für die gemerkten Bilder nötig sind
export function queueAtlasSheets(load) {
  if (!manifest) return;
  for (const i of new Set(pending.map((p) => p.f[0]))) load.binary(sheetKey(i), manifest.sheets[i]);
}

// nach dem Laden: die gemerkten Bilder aus den Blättern ausschneiden. Was nicht klappt, lädt einzeln nach.
export async function unpackAtlas(scene) {
  if (!pending.length) return;
  const items = pending;
  pending = [];
  const failed = [];
  const bySheet = new Map();
  for (const p of items) {
    if (!bySheet.has(p.f[0])) bySheet.set(p.f[0], []);
    bySheet.get(p.f[0]).push(p);
  }
  sliceStart = performance.now();
  for (const [i, list] of bySheet) {
    const key = sheetKey(i);
    const data = scene.cache.binary.get(key);
    scene.cache.binary.remove(key);
    let bitmap = null;
    try {
      const file = manifest?.sheets[i] ?? '';
      if (data) bitmap = await createImageBitmap(new Blob([data], { type: file.endsWith('.webp') ? 'image/webp' : 'image/png' }));
    } catch {
      bitmap = null;
    }
    if (!bitmap) {
      failed.push(...list);
      continue;
    }
    for (const p of list) {
      await yieldIfLong();
      if (scene.textures.exists(p.key)) continue;
      const [, x, y, w, h] = p.f;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      // willReadFrequently: Fläche im normalen Speicher statt auf der Grafikkarte. Sonst muss das Tablet (Android) jede
      // Fläche beim ersten Malen erst von der Grafikkarte zurückholen, bevor WebGL sie hochlädt: Ruckeln am Spielstart
      canvas.getContext('2d', { willReadFrequently: true }).drawImage(bitmap, x, y, w, h, 0, 0, w, h);
      canvas.lazyGpu = true; // wie ein geladenes Bild: erst beim ersten Malen auf die Grafikkarte (src/gpuTextures.js)
      if (p.type === 'spritesheet') scene.textures.addSpriteSheet(p.key, canvas, p.cfg);
      else scene.textures.addImage(p.key, canvas);
      noteLoaderUrl(p.key, versioned(p.url)); // (wie beim Einzelladen: die Fellfarben erkennen daran ihre Vorlage)
    }
    bitmap.close?.();
  }
  if (failed.length) await loadSingly(scene, failed);
}

function loadSingly(scene, list) {
  return new Promise((resolve) => {
    for (const p of list) {
      if (scene.textures.exists(p.key)) continue;
      if (p.type === 'spritesheet') scene.load.spritesheet(p.key, p.url, p.cfg);
      else scene.load.image(p.key, p.url);
    }
    scene.load.once('complete', resolve);
    scene.load.start();
  });
}
