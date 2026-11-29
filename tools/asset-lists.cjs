// Aufruf: node tools/asset-lists.cjs   (im Bash-Tool mit dangerouslyDisableSandbox, wie tools/screenshot.cjs)
// Zeichnet die Bilderlisten neu auf, aus dem Spiel selbst (über tools/screenshot.cjs):
//  - tools/atlas/<paket>.txt: welche Bilder der Lader je Paket holt (startAtlasWant/groupAtlasWant in src/scenes/BootScene.js)
//    → daraus baut tools/make-atlas.py die Atlanten
//  - tools/portal-ui.txt: welche Bilder die Oberfläche direkt zeigt (Tierbildchen, Deko, Werkzeuge, Eigenschaften, Buden,
//    Vorschaubilder, Möbel) → die behält der Portal-Build als Einzeldatei (tools/portal.mjs)
// Nach neuen Tieren, Deko, Werkzeugen usw. laufen lassen (sonst laden neue Bilder einzeln bzw. fehlen im Portal).
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const EVAL = `(async () => {
  const B = await import('/src/scenes/BootScene.js');
  (await import('/src/atlas.js')).disableAtlas();
  const boot = window.__game.scene.scenes.find((s) => typeof s.queueAssets === 'function');
  const run = (want) => {
    const items = [];
    const load = new Proxy({}, { get: (t, name) => (key, url) => { if (name === 'image' || name === 'spritesheet') items.push(url.replace(/^.*?assets\\//, 'assets/')); return load; } });
    const fake = Object.create(boot);
    Object.defineProperty(fake, 'load', { value: load });
    fake.queueAssets(want);
    return [...new Set(items)].sort();
  };
  const out = { start: run(B.startAtlasWant) };
  for (const g of B.ATLAS_GROUPS) out[g] = run(B.groupAtlasWant(g));
  const { iconFiles } = await import('/src/ui/icons.js');
  const { thumbImages } = await import('/src/ui/eventsPanel.js');
  const { toolImages } = await import('/src/scenes/GardenScene.js');
  const { DECOR, itemDef } = await import('/src/world/decor.js');
  const { TRAITS } = await import('/src/world/friends.js');
  const { SHOPS } = await import('/src/world/shops.js');
  const { HD, FURNITURE_KEYS } = await import('/src/world/hd.js');
  const top = new Set(), hd2 = new Set();
  const add = (k) => { if (!k) return; top.add(k); if (HD.includes(k)) hd2.add(k); };
  iconFiles().forEach((f) => top.add(f));
  thumbImages().forEach((f) => top.add(f));
  for (const id of Object.keys(DECOR)) add(itemDef(id)?.key);
  for (const t of Object.values(TRAITS)) if (t.icon) top.add(t.icon);
  for (const s of SHOPS) { if (s.seller) top.add(s.seller); add(s.stand); for (const i of s.items ?? []) top.add(i); }
  toolImages().forEach(add);
  for (const k of FURNITURE_KEYS) { if (HD.includes(k)) hd2.add(k); else top.add(k); }
  hd2.add('forest_stand');
  out.__ui = [...[...top].map((k) => 'assets/' + k + '.png'), ...[...hd2].map((k) => 'assets/hd2/' + k + '.png')].sort();
  for (const [name, list] of Object.entries(out)) for (let i = 0; i < list.length; i += 150) console.log('[shot] LIST ' + name + ' ' + JSON.stringify(list.slice(i, i + 150)));
  console.log('[shot] DONE');
})()`;

const r = spawnSync(process.execPath, [path.join(__dirname, 'screenshot.cjs'), '--size', 'pc', '--eval', EVAL, '--out', path.join(__dirname, 'shots', 'asset-lists.png')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const out = (r.stdout ?? '') + (r.stderr ?? '');
if (!out.includes('[shot] DONE')) {
  console.error(out.slice(-2000));
  process.exit(1);
}
const lists = {};
for (const line of out.split(/\r?\n/)) {
  const m = line.match(/\[shot\] LIST (\S+) (.*)$/);
  if (m) (lists[m[1]] ??= []).push(...JSON.parse(m[2]));
}
const NOTE = '# Pfade wie am PC; Handy und Tablet bekommen dieselben Bilder als WebP (hd2 statt hd am Handy).\n# Aufgezeichnet mit node tools/asset-lists.cjs (neue Bilder fehlen sonst: sie laden dann einzeln).\n';
for (const [name, urls] of Object.entries(lists)) {
  if (name === '__ui') {
    fs.writeFileSync(path.join(__dirname, 'portal-ui.txt'),
      '# Bilder, die die Oberfläche direkt zeigt (Tierbildchen, Deko, Werkzeuge, Eigenschaften, Buden samt Stand, Vorschaubilder,\n'
      + '# Möbel): im Portal-Build bleiben sie als Einzeldatei (tools/portal.mjs). Aufgezeichnet mit node tools/asset-lists.cjs.\n'
      + urls.join('\n') + '\n');
  } else {
    const what = name === 'start'
      ? 'Was ein Spiel im Tierpark bzw. auf der Wiese zum Start lädt (startAtlasWant in src/scenes/BootScene.js).'
      : `Paket ${name}: was es nachlädt, ohne die Startbilder (groupAtlasWant in src/scenes/BootScene.js).`;
    fs.writeFileSync(path.join(__dirname, 'atlas', `${name}.txt`), `# Bilder im Atlas „${name}“. ${what}\n${NOTE}${urls.join('\n')}\n`);
  }
  console.log(`${name === '__ui' ? 'portal-ui' : name}: ${urls.length}`);
}
