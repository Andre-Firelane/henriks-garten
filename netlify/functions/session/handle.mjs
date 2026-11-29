// Spielrunden: Meldungen des Spiels annehmen (POST) und die Liste zeigen (GET mit Schlüssel).
// Getrennt von session.mjs, damit es sich ohne Netlify testen lässt (store: Netlify Blobs oder ein Ersatz).
// Die Tierbilder kommen aus den Spritesheets des Spiels (src/ui/icons.js, Bilder unter /assets).
//
// POST { type: 'start', id, kind, lang, device }  neue Runde
// POST { type: 'update', id, seconds, load, loaded, step, tut, catches, events, promos, exp, cards, chests, park, trophies }  Spieldauer bisher (ab dem Ende des
//                                                  Ladens; kommt mehrmals, die größte zählt), Ladezeit in Sekunden (loaded: fertig
//                                                  geladen, sonst so lange wurde bis zum Aufgeben geladen), Fortschritt (siehe
//                                                  progress in src/sessions.js; tut: Fassung des Tutorials) und gefangene Tiere, gestartete Events bzw.
//                                                  Tafeln im Tierpark der Runde: { Art: Anzahl }; exp: geschaffte Expeditions-Maps
//                                                  je Gebiet, cards: gewählte Karten vor den Maps, chests: gewählte Kistenkarten,
//                                                  park: im Tierpark { named, decor, wishes } (benannt, Deko aufgestellt, Wünsche erfüllt),
//                                                  trophies: erreichte Trophäen { Id: 1 } (Ids wie in src/world/trophies.js)
// GET  ?key=<SESSIONS_KEY>                         Tabelle; &format=csv für Excel; &range=today|7d|all (Zeitraum, ohne: heute)
import { animalIcon } from '../../../src/ui/icons.js';

const KINDS = { continue: 'Weiterspielen', new: 'Neues Spiel', test: 'Test-Spiel' };
// woher die Runde kommt, wenn nicht von der eigenen Seite (Portal-Build, siehe src/portal.js)
const SITES = { crazygames: 'CrazyGames' };
const CORS = { 'Access-Control-Allow-Origin': '*' }; // (Meldungen auch aus dem Portal, wo das Spiel auf einer anderen Domain läuft)
const DEVICES = { tablet: 'Tablet', phone: 'Handy', pc: 'PC' };
const LANGS = ['de', 'en'];
const ID = /^[\w-]{8,40}$/;
const MAX_SECONDS = 24 * 60 * 60;
const KEY = /^[a-zA-Z0-9_]{1,24}$/; // (Boni und Glücksbringer heißen z. B. moreAnimals, Trophäen z. B. world_meadow)
// Events mit Symbol und Namen (Ids wie in src/world/events.js)
const EVENTS = {
  babies: ['🍼', 'Tierbabys'],
  ride: ['🐎', 'Reittier'],
  flamingo: ['🦩', 'Flamingo-Flug'],
  farm: ['🐄', 'Bauernhof'],
  rare: ['✨', 'Seltene Tiere'],
  jellyfish: ['🪼', 'Quallen-Schwarm'],
  migration: ['🐃', 'Große Wanderung'],
  wolves: ['🐺', 'Wolfsnacht'],
  fireflies: ['🏮', 'Glühwürmchen-Abend'],
  weather: ['🌦️', 'Wetterwechsel'],
  icecream: ['🍦', 'Eisstand'],
};
// Tafeln im Tierpark (Ids wie in src/sessions.js, countPromo)
const PROMOS = {
  gift: 'Geschenk gezeigt',
  giftbabies: 'Geschenk: Tierbabys',
  giftride: 'Geschenk: Reittier',
  worlds: 'Welten gezeigt',
  worldsmap: 'Welten durchgeblättert',
  surprise: 'Überraschungs-Flamingos',
};
// Tierpark (Ids wie in src/sessions.js, countPark)
const PARK = { named: 'Tiere benannt', decor: 'Deko aufgestellt', wishes: 'Besucherwünsche erfüllt' };
// Expeditionen: Gebiete (expedition in src/world/expeditionMaps.js)
const EXP_BIOMES = { savanna: 'Savanne', jungle: 'Dschungel', asia: 'Bambuswald', forest: 'Wald' };
// Bilder unter /assets (wie im Spiel): Boni und Glücksbringer (src/world/luck.js), Kiste
const img = (file) => `<img class="pic" src="assets/${file}.png" alt="">`;
const BONI = { moreAnimals: 'Mehr Tiere', ride: 'Reittier', toolsEverywhere: 'Werkzeug überall', stands: 'Hochstand', binoculars: 'Fernglas', bigWagon: 'Größerer Wagen', bigCatch: 'Großes Lasso', heartRain: 'Herzregen', eventCall: 'Event-Ruf' };
const CHARMS = { cheapReroll: 'Glückswürfel', swift: 'Flinke Schuhe', rareLuck: 'Sternschnuppe', chestRadar: 'Kisten-Kompass', campfire: 'Lagerfeuer', longEvents: 'Festtags-Glocke', clover: 'Kleeblatt', hourglass: 'Sanduhr', piggy: 'Sparschwein', bigCage: 'Großer Käfig', bait: 'Köder', teddy: 'Stoffteddy' };
// Karten: Symbol und Name (Expeditionskarten: Art der Karte bzw. die Id des Bonus; Kistenkarten: Bonus, Glücksbringer,
// seltenes Tier oder der Schatz der Abschlusskiste)
function cardInfo(id) {
  if (BONI[id]) return [img(`bonus_${id}`), `Bonus: ${BONI[id]}`];
  if (CHARMS[id]) return [img(`charm_${id}`), `Glücksbringer: ${CHARMS[id]}`];
  return { animal: ['🐾', 'Tier'], rare: ['✨', 'Seltenes Tier'], chest: [img('treasure_chest0'), 'Kiste'], event: ['🎉', 'Event'], treasure: ['💰', 'Schatz'] }[id] ?? [esc(id), id];
}
const cardName = (id) => cardInfo(id)[1];

// Fortschritt (step, siehe progress in src/sessions.js): die Aufgabe in Mavis Geschichte (src/story/steps.js), danach fertig.
// tut: Fassung des Tutorials (TUTORIAL_VERSION in sessions.js). Runden ohne tut stammen noch vom alten Mini-Tutorial mit den
// Starter-Aufgaben, die der Fassung 2 (erste Geschichte mit Mavi, kurz online) zählen nur mit Nummer
// (Fassung 4 hatte dieselben Aufgaben, nur hieß die erste Begrüßung: Mavi erzählte, dann ging es zum Auto. Seit 5 bringt man
// erst die ausgebüxte Ziege zurück in den Streichelzoo)
const TUTORIAL_VERSION = 5;
const STEPS = ['beim Laden', 'Ziege', 'Schafe', 'Wiesentiere', 'Besucher', 'Eiswagen', 'Wald', 'Ausbau', 'Savanne', 'Savannentiere abgeben', 'Aquarium', 'Bambuswald', 'Bambus-Tiere abgeben', 'Dschungel', 'Event', 'Tutorial fertig'];
const OLD_STEPS = ['beim Laden', 'Auto', 'Regal', 'Schafe', 'Schafgehege', 'Herzen', 'Computer', 'Tutorial fertig'];
const stepName = (r) => {
  const n = r.step;
  if (n == null) return '–';
  if (r.tut === TUTORIAL_VERSION) return STEPS[Math.min(n, STEPS.length - 1)];
  if (r.tut === 4) return n === 1 ? 'Begrüßung' : STEPS[Math.min(n, STEPS.length - 1)];
  if (r.tut) return `Aufgabe ${n} (ältere Fassung)`;
  return n < OLD_STEPS.length ? `${OLD_STEPS[n]} (altes Tutorial)` : `altes Tutorial + ${n - 7} Aufg.`;
};
// Trichter für neue Spiele: so viele kamen mindestens bis hierher
// Trichter (nur neue Spiele mit dem aktuellen Tutorial): so viele kamen mindestens bis hierher – je eine Marke pro Aufgabe
const FUNNEL = [[1, 'geladen'], [2, 'Ziege zurückgebracht'], [3, 'Schafe gefangen'], [4, 'Wiesentiere gefangen'], [5, 'Besucher-Herzen'], [6, 'Eiswagen steht'], [7, 'Wald geschafft'], [8, 'Gehege ausgebaut'], [9, 'Savanne geschafft'], [10, 'Savannentiere abgegeben'], [11, 'Aquarium gesehen'], [12, 'Bambuswald geschafft'], [13, 'Bambus-Tiere abgegeben'], [14, 'Dschungel geschafft'], [15, 'Tutorial fertig']];

// unread(): Zahl der ungelesenen Nachrichten im Postfach (für den Reiter oben; fehlt sie, steht dort keine Zahl)
export async function handle(req, store, secret, unread = null) {
  if (req.method === 'POST') return record(req, store);
  if (req.method === 'GET') return show(req, store, secret, unread);
  return new Response(null, { status: 405 });
}

// { Art: Anzahl } aus einer Meldung übernehmen: nur vernünftige Schlüssel und Zahlen, je Art zählt die größte gemeldete Zahl
function merge(old, sent) {
  const out = { ...old };
  if (!sent || typeof sent !== 'object') return out;
  for (const [k, v] of Object.entries(sent).slice(0, 80)) {
    const n = Math.round(Number(v));
    if (KEY.test(k) && Number.isFinite(n) && n > 0) out[k] = Math.max(out[k] ?? 0, Math.min(n, 9999));
  }
  return out;
}

async function record(req, store) {
  const text = await req.text();
  if (text.length > 4000) return new Response(null, { status: 413 });
  let msg;
  try {
    msg = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!ID.test(msg?.id ?? '')) return new Response(null, { status: 400 });
  if (msg.type === 'start') {
    if (!KINDS[msg.kind] || !DEVICES[msg.device] || !LANGS.includes(msg.lang)) return new Response(null, { status: 400 });
    if (await store.get(msg.id, { type: 'json' })) return new Response(null, { status: 204, headers: CORS }); // schon da
    await store.setJSON(msg.id, { start: new Date().toISOString(), kind: msg.kind, lang: msg.lang, device: msg.device, seconds: 0, ...(SITES[msg.site] ? { site: msg.site } : {}) });
    return new Response(null, { status: 204, headers: CORS });
  }
  if (msg.type === 'update') {
    const s = await store.get(msg.id, { type: 'json' });
    const seconds = Math.round(Number(msg.seconds));
    if (!s || !Number.isFinite(seconds)) return new Response(null, { status: 404 });
    s.seconds = Math.max(s.seconds, Math.min(seconds, MAX_SECONDS));
    const load = Math.round(Number(msg.load));
    if (Number.isFinite(load) && load >= 0 && !s.loaded) {
      s.load = Math.max(s.load ?? 0, Math.min(load, MAX_SECONDS));
      s.loaded = msg.loaded === true;
    }
    const step = Math.round(Number(msg.step));
    if (Number.isFinite(step) && step >= 0) s.step = Math.max(s.step ?? 0, Math.min(step, 99));
    const tut = Math.round(Number(msg.tut));
    if (Number.isFinite(tut) && tut > 0 && tut < 100) s.tut = tut;
    if (typeof msg.error === 'string' && !s.error) s.error = msg.error.slice(0, 300); // Fehler beim Laden (siehe sessionError)
    s.catches = merge(s.catches, msg.catches);
    s.events = merge(s.events, msg.events);
    s.promos = merge(s.promos, msg.promos);
    s.exp = merge(s.exp, msg.exp);
    s.cards = merge(s.cards, msg.cards);
    s.chests = merge(s.chests, msg.chests);
    s.park = merge(s.park, msg.park);
    s.trophies = merge(s.trophies, msg.trophies);
    s.last = new Date().toISOString();
    await store.setJSON(msg.id, s);
    return new Response(null, { status: 204, headers: CORS });
  }
  return new Response(null, { status: 400 });
}

// Zeiträume für den Filter oben auf der Seite (days: so viele Kalendertage bis heute)
const RANGES = { today: { name: 'Heute', days: 1 }, '7d': { name: 'Letzte 7 Tage', days: 7 }, all: { name: 'Gesamte Zeit' } };

const berlin = (iso, opts) => new Date(iso).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', ...opts });
const minutes = (sec) => (sec < 60 ? `${sec} s` : `${Math.round(sec / 60)} min`);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const sorted = (map) => Object.entries(map ?? {}).sort((a, b) => b[1] - a[1]); // die meisten zuerst
const total = (map) => Object.values(map).reduce((n, k) => n + k, 0);
function sum(maps) {
  const out = {};
  for (const m of maps) for (const [k, n] of Object.entries(m)) out[k] = (out[k] ?? 0) + n;
  return out;
}

// kleines Tierbild (oder der Name, falls es keins gibt) bzw. Event-Symbol, jeweils mit Anzahl
function catchTag(species, n) {
  let icon;
  try {
    icon = animalIcon(species, 2);
  } catch {
    icon = esc(species);
  }
  return `<span class="tag" title="${esc(species)}">${icon}<b>${n}</b></span>`;
}
const eventTag = (id, n) => `<span class="tag" title="${esc(EVENTS[id]?.[1] ?? id)}">${EVENTS[id]?.[0] ?? esc(id)}<b>${n}</b></span>`;
const expTag = (id, n) => `<span class="tag">${esc(EXP_BIOMES[id] ?? id)}<b>${n}</b></span>`;
const cardTag = (id, n) => `<span class="tag" title="${esc(cardName(id))}">${cardInfo(id)[0]}<b>${n}</b></span>`;
const trophyTag = (id, n) => `<span class="tag">${esc(id)}<b>${n}</b></span>`;
const parkTag = (id, n) => `<span class="tag">${esc(PARK[id] ?? id)}<b>${n}</b></span>`;
const promoTag = (id, n) => `<span class="tag">${esc(PROMOS[id] ?? id)}<b>${n}</b></span>`;
const tags = (map, tag) => sorted(map).map(([k, n]) => tag(k, n)).join('') || '<span class="none">–</span>';

async function show(req, store, secret, unread) {
  const url = new URL(req.url);
  if (!secret) return new Response('SESSIONS_KEY ist bei Netlify nicht eingetragen.', { status: 500 });
  if (url.searchParams.get('key') !== secret) return new Response('Kein Zugriff.', { status: 403 });
  const { blobs } = await store.list();
  const all = (await Promise.all(blobs.map((b) => store.get(b.key, { type: 'json' })))).filter(Boolean);
  all.sort((a, b) => (a.start < b.start ? 1 : -1)); // neueste zuerst
  // Zeitraum (Kalendertage in Berlin): heute, die letzten 7 Tage (heute mitgezählt) oder alles
  const range = RANGES[url.searchParams.get('range')] ? url.searchParams.get('range') : 'today';
  const dayKey = (d) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }); // JJJJ-MM-TT
  const from = range === 'all' ? '' : dayKey(Date.now() - (RANGES[range].days - 1) * 24 * 60 * 60 * 1000);
  const inRange = all.filter((s) => dayKey(s.start) >= from);
  const rows = inRange.map((s) => ({
    day: berlin(s.start, { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }),
    time: berlin(s.start, { hour: '2-digit', minute: '2-digit' }),
    device: (DEVICES[s.device] ?? s.device) + (SITES[s.site] ? ` · ${SITES[s.site]}` : ''), // (Runden aus dem Portal: z. B. „PC · CrazyGames“)
    lang: s.lang,
    kind: KINDS[s.kind] ?? s.kind,
    seconds: s.seconds,
    catches: s.catches ?? {},
    events: s.events ?? {},
    promos: s.promos ?? {},
    exp: s.exp ?? {},
    cards: s.cards ?? {},
    chests: s.chests ?? {},
    park: s.park ?? {},
    trophies: s.trophies ?? {},
    load: s.load ?? null, // ältere Runden haben keine Ladezeit
    loaded: !!s.loaded,
    step: s.step ?? null,
    tut: s.tut ?? null,
    error: s.error ?? null, // Fehler beim Laden (Meldung der Fehlertafel)
  }));
  const progressText = (r) => (r.error ? `${stepName(r)} · Fehler: ${r.error.replace(/[;\n]/g, ',')}` : stepName(r)); // (; trennt die Spalten im CSV)
  const loadText = (r) => (r.load == null ? '–' : r.loaded ? `${r.load} s` : `abgebrochen nach ${r.load} s`);

  if (url.searchParams.get('format') === 'csv') {
    const list = (map, name = (k) => k) => sorted(map).map(([k, n]) => `${name(k)} ${n}`).join(', ');
    const lines = [
      'Datum;Uhrzeit;Gerät;Sprache;Art;Spieldauer (Minuten);Laden;Fortschritt;Gefangen;Events;Tafeln;Expeditions-Maps;Expeditions-Karten;Kisten;Tierpark;Trophäen',
      ...rows.map((r) => [r.day, r.time, r.device, r.lang, r.kind, (r.seconds / 60).toFixed(1).replace('.', ','), loadText(r), progressText(r), list(r.catches), list(r.events), list(r.promos), list(r.exp, (k) => EXP_BIOMES[k] ?? k), list(r.cards, cardName), list(r.chests, cardName), list(r.park, (k) => PARK[k] ?? k), list(r.trophies)].join(';')),
    ];
    return new Response('﻿' + lines.join('\r\n'), {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="spielrunden.csv"' },
    });
  }

  const real = rows.filter((r) => r.kind !== KINDS.test);
  const played = real.reduce((n, r) => n + r.seconds, 0);
  const caught = sum(real.map((r) => r.catches));
  const started = sum(real.map((r) => r.events));
  const shown = sum(real.map((r) => r.promos));
  const expMaps = sum(real.map((r) => r.exp));
  const expCards = sum(real.map((r) => r.cards));
  const chestPicks = sum(real.map((r) => r.chests));
  const parkDone = sum(real.map((r) => r.park));
  const trophiesGot = sum(real.map((r) => r.trophies));
  // Laden je Gerät (nur Runden, die schon die Ladezeit melden): Median der Ladezeit, wie viele beim Laden aufgegeben haben
  const median = (xs) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : null);
  const loading = Object.values(DEVICES).map((device) => {
    const rs = real.filter((r) => r.device.startsWith(device) && r.load != null);
    const done = rs.filter((r) => r.loaded).map((r) => r.load);
    return rs.length ? `<span class="tag">${device}: Median ${median(done) ?? '–'} s · beim Laden aufgegeben <b>${rs.length - done.length} von ${rs.length}</b></span>` : '';
  }).join('');
  const fresh = real.filter((r) => r.kind === KINDS.new && r.step != null && r.tut === TUTORIAL_VERSION);
  const mailNew = url.searchParams.get('format') === 'csv' ? 0 : await Promise.resolve(unread?.()).catch(() => 0);
  const funnel = FUNNEL.map(([n, label]) => `<span class="tag">${label} <b>${fresh.filter((r) => r.step >= n).length}</b></span>`).join('');
  // <base href="/">: die Tierbilder liegen unter /assets (wie im Spiel), die Seite selbst unter /api/session
  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<base href="/">
<title>Spielrunden · My Little Zoo</title>
<style>
  body { margin: 0; padding: 16px; font: 15px/1.4 "Trebuchet MS", Arial, sans-serif; color: #2b1d14; background: #f4dcae; }
  h1 { margin: 0 0 8px; font-size: 22px; } p { margin: 0 0 12px; }
  h2 { margin: 16px 0 6px; font-size: 17px; }
  .box { max-width: 1100px; padding: 8px 10px; background: #fff8e6; border-radius: 8px; }
  .wrap { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; max-width: 1100px; background: #fff8e6; }
  th, td { padding: 5px 10px; border-bottom: 1px solid #e0c08a; text-align: left; white-space: nowrap; vertical-align: middle; }
  th { background: #6b4224; color: #fff8e6; } td.num { text-align: right; } tr.test { color: #8a7a6a; }
  td.tags { white-space: normal; min-width: 160px; font-size: 13px; }
  .tag { display: inline-flex; align-items: flex-end; gap: 2px; margin: 2px 10px 2px 0; }
  .tag b { font-size: 0.85em; }
  .pic { width: 24px; height: 24px; object-fit: contain; }
  .animal { display: inline-block; background-repeat: no-repeat; }
  .none { color: #8a7a6a; }
  td.err { color: #c0392b; max-width: 340px; word-break: break-word; }
  a { color: #6b4224; }
  .filter { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 12px; }
  .filter a { padding: 4px 12px; border-radius: 14px; background: #fff8e6; text-decoration: none; }
  .filter a.on { background: #6b4224; color: #fff8e6; font-weight: bold; }
  .tabs { display: flex; gap: 6px; margin: 0 0 14px; }
  .tabs a { padding: 6px 14px; border-radius: 14px; background: #fff8e6; text-decoration: none; }
  .tabs a.on { background: #6b4224; color: #fff8e6; font-weight: bold; }
  .tabs a.new { background: #e8483f; color: #fff; font-weight: bold; }
</style></head><body>
<h1>Spielrunden · My Little Zoo</h1>
<div class="tabs"><a class="on" href="/api/session?key=${encodeURIComponent(secret)}">Spielrunden</a><a${mailNew ? ' class="new"' : ''} href="/api/mail?key=${encodeURIComponent(secret)}">Nachrichten${mailNew ? ` (${mailNew} neu)` : ''}</a></div>
<div class="filter">${Object.entries(RANGES).map(([id, r]) => `<a${id === range ? ' class="on"' : ''} href="/api/session?key=${encodeURIComponent(secret)}&amp;range=${id}">${r.name}</a>`).join('')}</div>
<p><b>${real.length}</b> Runden (ohne Test-Spiele) · gesamt <b>${minutes(played)}</b> gespielt ·
<a href="/api/session?key=${encodeURIComponent(secret)}&amp;range=${range}&amp;format=csv">als CSV für Excel</a></p>
<h2>Laden</h2>
<div class="box">${loading || '<span class="none">noch keine Daten</span>'}</div>
<h2>Fortschritt neuer Spiele im Tutorial mit Mavi (${fresh.length} Runden)</h2>
<div class="box">${fresh.length ? funnel : '<span class="none">noch keine Daten</span>'}</div>
<h2>Gefangene Tiere (${total(caught)})</h2>
<div class="box">${tags(caught, catchTag)}</div>
<h2>Gestartete Events (${total(started)})</h2>
<div class="box">${tags(started, eventTag)}</div>
<h2>Tafeln im Tierpark und Überraschungen</h2>
<div class="box">${tags(shown, promoTag)}</div>
<h2>Geschaffte Expeditions-Maps (${total(expMaps)})</h2>
<div class="box">${tags(expMaps, expTag)}</div>
<h2>Gewählte Karten in Expeditionen (${total(expCards)})</h2>
<div class="box">${tags(expCards, cardTag)}</div>
<h2>Gewählt aus Kisten (${total(chestPicks)})</h2>
<div class="box">${tags(chestPicks, cardTag)}</div>
<h2>Im Tierpark</h2>
<div class="box">${Object.keys(PARK).map((k) => parkTag(k, parkDone[k] ?? 0)).join('')}</div>
<h2>Erreichte Trophäen (${total(trophiesGot)})</h2>
<div class="box">${tags(trophiesGot, trophyTag)}</div>
<h2>Runden</h2>
<div class="wrap"><table><tr><th>Datum</th><th>Uhrzeit</th><th>Gerät</th><th>Sprache</th><th>Art</th><th>Spieldauer</th><th>Laden</th><th>Fortschritt</th><th>Gefangen</th><th>Events</th><th>Tafeln</th><th>Expeditions-Maps</th><th>Expeditions-Karten</th><th>Kisten</th><th>Tierpark</th><th>Trophäen</th></tr>
${rows.map((r) => `<tr${r.kind === KINDS.test ? ' class="test"' : ''}><td>${esc(r.day)}</td><td>${esc(r.time)}</td><td>${esc(r.device)}</td><td>${esc(r.lang)}</td><td>${esc(r.kind)}</td><td class="num">${minutes(r.seconds)}</td><td>${esc(loadText(r))}</td><td${r.error ? ' class="err"' : ''}>${esc(progressText(r))}</td><td class="tags">${tags(r.catches, catchTag)}</td><td class="tags">${tags(r.events, eventTag)}</td><td class="tags">${tags(r.promos, promoTag)}</td><td class="tags">${tags(r.exp, expTag)}</td><td class="tags">${tags(r.cards, cardTag)}</td><td class="tags">${tags(r.chests, cardTag)}</td><td class="tags">${tags(r.park, parkTag)}</td><td class="tags">${tags(r.trophies, trophyTag)}</td></tr>`).join('\n')}
</table></div></body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
