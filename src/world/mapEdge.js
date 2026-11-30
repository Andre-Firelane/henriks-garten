// Kartenrand: außerhalb der Karte keine einfarbige Fläche, sondern Boden und Pflanzen des Gebiets (siehe
// docs/plan-qualitaet.md, Punkt 1). Ohne neue Bilder und fast ohne Ladezeit:
// - Boden: ein kleines Musterstück aus den Bodenkacheln am Kartenrand, einmal gemalt und als eine einzige sich
//   wiederholende Fläche (TileSprite) unter die Karte gelegt; die Grafikkarte zeichnet davon nur den sichtbaren Teil
// - Pflanzen: ein Gürtel aus den Bäumen und Büschen, die am Kartenrand schon stehen (gleiche Mischung), nach außen hin
//   lichter. Vor der Karte (unten im Bild) nur so hohe, dass sie die Figur am Rand nicht verdecken
// Innenräume (Haupthaus, Aquarium: die Karte ist ganz Gebäude) bekommen nichts davon.
import { TILE_W, TILE_H, tileToWorld } from './iso.js';
import { diagMark } from '../diag.js';
import { LEVEL, LEVEL_ID, MAP_W, MAP_H, OBJECTS, charAt, groundAt, buildingAt, enclosureAt } from './map.js';

const PATTERN = 16; // Musterstück: so viele Kachelschritte breit und hoch (16 x 16 halbe Kacheln = 8 x 8 Kacheln)
const DEPTH_OUT = 12; // so viele Kacheln weit außerhalb der Karte stehen noch Pflanzen (weiter sieht man mit der Kamera kaum)
const MIX_RINGS = 2; // aus so vielen äußeren Kachelringen der Karte kommt die Mischung (Boden und Pflanzen)
const hash = (a, b, s = 0) => {
  let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(s, 83492791)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};

// nur Pflanzen und Steine (keine Laternen, Fassaden, Möbel ...)
const PLANT = /tree|pine|bush|acacia|bamboo|fern|tuft|grass|palm|shrub|reed|birch|oak|cherry|flower|willow|hazel|elder|rock|boulder/i;
const NOT_PLANT = /lantern|facade|statue|sign|bench|table|seat/i;

const isWater = (tx, ty) => /water|sea_ice|fishpond/.test(groundAt(tx, ty) ?? '');
const inMap = (tx, ty) => tx >= 0 && ty >= 0 && tx < MAP_W && ty < MAP_H && charAt(tx, ty) !== ' ';

// Pflanzen und Steine, die am Rand stehen dürfen: Bilder ohne Sonderrolle (auch kleine wie Grasbüschel und Farne)
function plantKey(tx, ty) {
  const c = charAt(tx, ty);
  const o = OBJECTS[c];
  if (!o?.key || o.fence || o.chest || o.bed || o.stand || o.waterfall || o.styled || o.bridge || o.computer || o.floor) return null;
  if (o.key === 'signpost_post' || buildingAt(tx, ty)) return null;
  const variant = o.variants && o.variants[(((tx * 73856093) ^ (ty * 19349663)) >>> 0) % o.variants.length];
  const key = LEVEL.objectKeys?.[c] ?? variant ?? o.key;
  return PLANT.test(key) && !NOT_PLANT.test(key) ? { key, originY: o.originY ?? 0.5 } : null;
}

// gewichtete Auswahl: list = [[wert, gewicht], ...], r in [0, 1)
const pick = (list, r) => {
  let t = r * list.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of list) if ((t -= w) < 0) return v;
  return list[list.length - 1][0];
};

// bounds: Kamerarahmen der Szene (x, y, w, h). Gibt die Pflanzenbilder zurück (werden wie die anderen festen Dinge außerhalb
// des Bildes ausgeblendet)
export function addMapSurround(scene, bounds) {
  const t0 = performance.now();
  const imgs = surround(scene, bounds);
  diagMark('map-surround', { level: LEVEL_ID, ms: Math.round(performance.now() - t0), plants: imgs.length }); // (am Tablet nachmessen: ?diag)
  return imgs;
}

function surround(scene, bounds) {
  // Randkacheln der Karte: die äußeren MIX_RINGS Ringe (bei nicht rechteckigen Karten auch neben den Lücken)
  const rim = [];
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      if (!inMap(tx, ty)) continue;
      let near = false;
      for (let d = 1; d <= MIX_RINGS && !near; d++) near = !inMap(tx - d, ty) || !inMap(tx + d, ty) || !inMap(tx, ty - d) || !inMap(tx, ty + d);
      if (near) rim.push([tx, ty]);
    }
  }
  if (!rim.length) return [];
  if (rim.filter(([tx, ty]) => buildingAt(tx, ty)).length > rim.length / 2) {
    addFloorSlab(scene); // Innenraum: der Boden bekommt eine sichtbare Kante (wie ein Modellhaus), draußen bleibt es dunkel
    return [];
  }
  const isPath = (tx, ty) => groundAt(tx, ty) === LEVEL.path || '#GXI'.includes(charAt(tx, ty));

  // Mischung am Rand: Boden (ohne Wege) und Pflanzen, gezählt
  const grounds = new Map();
  const plants = new Map();
  for (const [tx, ty] of rim) {
    if (!isPath(tx, ty)) grounds.set(groundAt(tx, ty), (grounds.get(groundAt(tx, ty)) ?? 0) + 1);
    const p = plantKey(tx, ty);
    if (p) {
      const k = p.key + '|' + p.originY;
      plants.set(k, { ...p, n: (plants.get(k)?.n ?? 0) + 1 });
    }
  }
  // dazu die Pflanzen der ganzen Karte (außerhalb der Gehege), gleich stark wie der Rand: im Tierpark ist der Rand nur
  // eine Hecke aus einer einzigen Pflanze, draußen soll es nach dem Gebiet aussehen (Savanne: Akazien, Gras, Büsche)
  const inner = new Map();
  let innerN = 0;
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      if (!inMap(tx, ty) || enclosureAt(tx, ty) || '123456ṩ'.includes(charAt(tx, ty))) continue; // (ohne die Füller-Hecken)
      const p = plantKey(tx, ty);
      if (!p) continue;
      const k = p.key + '|' + p.originY;
      inner.set(k, { ...p, n: (inner.get(k)?.n ?? 0) + 1 });
      innerN++;
    }
  }
  const rimN = [...plants.values()].reduce((a, p) => a + p.n, 0);
  for (const p of plants.values()) p.n /= rimN || 1;
  for (const [k, p] of inner) plants.set(k, { ...p, n: (plants.get(k)?.n ?? 0) + p.n / innerN });

  // nur die häufigste Bodenart (Varianten wie fgrass0..2 gehören zusammen): einzelne Rauten eines anderen Bodens
  // (Laub, Moor) sähen draußen wie Flicken aus
  const family = (k) => k.replace(/\d+$/, '');
  const families = new Map();
  for (const [k, n] of grounds) families.set(family(k), (families.get(family(k)) ?? 0) + n);
  const main = [...families].sort((a, b) => b[1] - a[1])[0]?.[0];
  const groundMix = [...grounds].filter(([k]) => family(k) === main && scene.textures.exists(k));
  if (groundMix.length) addGroundPattern(scene, bounds, groundMix);

  // Abstand jeder Kachel außerhalb zur Karte (Ringe nach außen) und die nächste Kartenkachel (für die Höhe vor der Karte
  // und die Wege, die aus der Karte hinausführen)
  // Steine nur selten (sonst sieht ein felsiger Randstreifen draußen wie ein Geröllfeld aus)
  const stony = (k) => /rock|boulder|stone|cliff/i.test(k);
  // so dicht wie der Rand der Karte selbst (Wald: fast jede Kachel, Savanne: locker)
  const share = rim.filter(([tx, ty]) => plantKey(tx, ty)).length / rim.length;
  const near = Math.min(0.85, share * 1.2 + 0.1);
  const plantMix = [...plants.values()].filter((p) => scene.textures.exists(p.key)).map((p) => [p, p.n * (stony(p.key) ? 0.15 : 1)]);
  if (!plantMix.length) return [];
  const pad = DEPTH_OUT + 1;
  const W = MAP_W + 2 * pad, H = MAP_H + 2 * pad;
  const idx = (tx, ty) => (ty + pad) * W + (tx + pad);
  const dist = new Int16Array(W * H).fill(-1);
  const from = new Int32Array(W * H); // nächste Kartenkachel (als idx)
  let queue = [];
  for (let ty = -pad; ty < MAP_H + pad; ty++) {
    for (let tx = -pad; tx < MAP_W + pad; tx++) {
      if (!inMap(tx, ty)) continue;
      const i = idx(tx, ty);
      dist[i] = 0;
      from[i] = i;
      // nur Kartenkacheln mit einem Nachbarn draußen breiten sich aus
      if (!inMap(tx - 1, ty) || !inMap(tx + 1, ty) || !inMap(tx, ty - 1) || !inMap(tx, ty + 1)) queue.push(i);
    }
  }
  // Wege, die am Rand hinausführen (Durchgänge): eine Gasse ohne Pflanzen geradeaus nach außen
  const lanes = new Uint8Array(W * H);
  const inGrid = (tx, ty) => tx >= -pad && ty >= -pad && tx < MAP_W + pad && ty < MAP_H + pad;
  const pathKey = scene.textures.exists(LEVEL.path) ? LEVEL.path : null;
  for (const [tx, ty] of rim) {
    if (!isPath(tx, ty)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (inMap(tx + dx, ty + dy)) continue;
      for (let d = 1; d <= DEPTH_OUT; d++) {
        for (const s of [-1, 0, 1]) {
          const lx = tx + dx * d + dy * s, ly = ty + dy * d + dx * s;
          if (inGrid(lx, ly)) lanes[idx(lx, ly)] = 1;
        }
        // der Weg läuft noch ein Stück weiter und verliert sich dann im Boden
        if (pathKey && d <= 4) {
          const { x, y } = tileToWorld(tx + dx * d, ty + dy * d);
          scene.add.image(x, y, pathKey).setDepth(-99999.5).setAlpha(1 - d * 0.2).noCull = true;
        }
      }
    }
  }
  const STEPS = [1, -1, W, -W, W + 1, -W - 1, W - 1, -W + 1]; // die 8 Nachbarn im Feld
  for (let d = 1; d <= DEPTH_OUT; d++) {
    const next = [];
    for (const i of queue) {
      const x = i % W;
      for (const st of STEPS) {
        const n = i + st;
        const nx = n % W;
        if (n < 0 || n >= W * H || Math.abs(nx - x) > 1 || dist[n] >= 0) continue; // (nicht über den Rand des Felds springen)
        dist[n] = d;
        from[n] = from[i];
        next.push(n);
      }
    }
    queue = next;
  }

  const imgs = [];
  const { x: bx, y: by, width: bw, height: bh } = bounds;
  for (let ty = -pad; ty < MAP_H + pad; ty++) {
    for (let tx = -pad; tx < MAP_W + pad; tx++) {
      const d = dist[idx(tx, ty)];
      if (d < 1 || lanes[idx(tx, ty)]) continue;
      const { x, y } = tileToWorld(tx, ty);
      if (x < bx - TILE_W || x > bx + bw + TILE_W || y < by || y > by + bh + 140) continue; // nie im Bild
      // dicht am Rand, nach außen lichter
      const density = near * (d <= 2 ? 1 : d <= 5 ? 0.5 : 0.2);
      if (hash(tx, ty, 1) > density) continue;
      // vor der Karte (weiter unten im Bild als die nächste Kartenkachel): höchstens so hoch, dass die Pflanze kaum in die
      // Karte hineinragt (eine halbe Kachel)
      const f = from[idx(tx, ty)];
      const ftx = (f % W) - pad, fty = Math.floor(f / W) - pad;
      // am Wasser nichts: das Wasser ist schon die Grenze (Eiswelt: Bäume nur an der Taiga)
      if (isWater(ftx, fty)) continue;
      const below = (tx + ty - (ftx + fty)) * (TILE_H / 2);
      const fits = plantMix.filter(([p]) => below <= 0 || scene.textures.getFrame(p.key).height * p.originY <= below + TILE_H / 2);
      if (!fits.length) continue;
      const p = pick(fits, hash(tx, ty, 2));
      const jx = (hash(tx, ty, 3) - 0.5) * 16, jy = (hash(tx, ty, 4) - 0.5) * 8; // nicht ganz im Raster
      const img = scene.add.image(x + jx, y + jy, p.key).setOrigin(0.5, p.originY).setDepth(y + jy);
      if (hash(tx, ty, 5) < 0.5) img.setFlipX(true);
      imgs.push(img);
    }
  }
  return imgs;
}

// Boden außerhalb: Musterstück aus den Bodenkacheln (Mischung wie am Rand), so gemalt, dass es nahtlos weiterläuft und
// genau ins Kachelraster der Karte passt
function addGroundPattern(scene, bounds, mix) {
  const hd = Math.max(...mix.map(([k]) => scene.textures.get(k).customData.hd ?? 1)) > 1;
  const res = hd ? 2 : 1;
  const PW = PATTERN * (TILE_W / 2), PH = PATTERN * (TILE_H / 2);
  const key = 'map_surround_' + (scene.mapSurroundN = (scene.mapSurroundN ?? 0) + 1);
  // auf ein Canvas (die Kachelfläche von Phaser kann nicht aus einer Grafikkarten-Textur kopieren); die Bodenbilder sind
  // einzelne Bilder (auch die aus den Atlanten), in hoher Auflösung um hd größer als ihre Spielgröße
  const canvas = document.createElement('canvas');
  canvas.width = PW * res;
  canvas.height = PH * res;
  const ctx = canvas.getContext('2d');
  // Kachelmitten liegen bei x = s * TILE_W / 2, y = t * TILE_H / 2 + TILE_H / 2 (s = tx - ty, t = tx + ty, gleiche Parität);
  // eine Reihe mehr rundum, damit die angeschnittenen Kacheln an den Rändern des Stücks auch gemalt sind
  for (let t = -3; t <= PATTERN + 1; t++) {
    for (let s = -2; s <= PATTERN + 2; s++) {
      if ((s - t) % 2) continue;
      const k = pick(mix, hash(((s % PATTERN) + PATTERN) % PATTERN, ((t % PATTERN) + PATTERN) % PATTERN, 7));
      const fr = scene.textures.getFrame(k);
      const f = scene.textures.get(k).customData.hd ?? 1;
      const x = (s * TILE_W) / 2, y = (t * TILE_H) / 2 + TILE_H / 2;
      const w = fr.width * res, h = fr.height * res;
      ctx.drawImage(fr.source.image, fr.cutX * f, fr.cutY * f, fr.cutWidth * f, fr.cutHeight * f, x * res - w / 2, y * res - h / 2, w, h);
    }
  }
  scene.textures.addCanvas(key, canvas);
  // Fläche: der ganze Kamerarahmen und reichlich drumherum (beim Herauszoomen vom Hochstand), auf ein Vielfaches des
  // Musters gelegt, damit das Raster stimmt
  const x0 = Math.floor((bounds.x - 2048) / PW) * PW, y0 = Math.floor((bounds.y - 2048) / PH) * PH;
  const x1 = Math.ceil((bounds.x + bounds.width + 2048) / PW) * PW, y1 = Math.ceil((bounds.y + bounds.height + 2048) / PH) * PH;
  const ts = scene.add.tileSprite(x0, y0, (x1 - x0) * res, (y1 - y0) * res, key).setOrigin(0).setScale(1 / res).setDepth(-100001);
  ts.noCull = true;
  scene.events.once('shutdown', () => scene.textures.exists(key) && scene.textures.remove(key));
  return ts;
}

// Innenraum (Haupthaus, Aquarium): unter den beiden vorderen Kanten der Karte eine Bodenplatte in der Farbe des Bodens,
// abgedunkelt (links dunkler als rechts, wie das Licht im Spiel). Sonst hört der Boden einfach im Dunkeln auf
const SLAB = 22; // so dick ist die Platte (Pixel)
function addFloorSlab(scene) {
  const key = LEVEL.grass?.[0];
  let rgb = [150, 120, 90];
  if (key && scene.textures.exists(key)) {
    // mittlere Farbe des Bodenbilds (auf 1 x 1 Pixel verkleinert)
    const fr = scene.textures.getFrame(key);
    const f = scene.textures.get(key).customData.hd ?? 1;
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(fr.source.image, fr.cutX * f + (fr.cutWidth * f) / 4, fr.cutY * f + (fr.cutHeight * f) / 4, (fr.cutWidth * f) / 2, (fr.cutHeight * f) / 2, 0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    if (d[3] > 0) rgb = [d[0], d[1], d[2]];
  }
  const shade = (k) => ((rgb[0] * k) << 16) | ((rgb[1] * k) << 8) | (rgb[2] * k);
  // Ecken des Kachelrasters: (i, j) -> Welt ((i - j) * TILE_W / 2, (i + j) * TILE_H / 2)
  const pt = (i, j) => ({ x: ((i - j) * TILE_W) / 2, y: ((i + j) * TILE_H) / 2 });
  const L = pt(0, MAP_H), B = pt(MAP_W, MAP_H), R = pt(MAP_W, 0);
  const g = scene.add.graphics().setDepth(-100001);
  const face = (a, b, color) => {
    g.fillStyle(color, 1);
    g.fillPoints([a, b, { x: b.x, y: b.y + SLAB }, { x: a.x, y: a.y + SLAB }], true);
  };
  face(L, B, shade(0.72));
  face(B, R, shade(0.56));
  // helle Oberkante und dunkle Unterkante
  g.lineStyle(2, shade(0.85), 1).strokePoints([L, B, R]);
  g.lineStyle(2, shade(0.3), 1).strokePoints([{ x: L.x, y: L.y + SLAB }, { x: B.x, y: B.y + SLAB }, { x: R.x, y: R.y + SLAB }]);
  g.noCull = true;
}
