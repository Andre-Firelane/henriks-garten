// Weltenmenü für die Schnellreise (am Auto, docs/plan-wiese.md „Weltenmenü statt Weltkarte“): je Welt eine große Kachel
// mit einem Bild aus der Welt (public/assets/worlds/<id>.webp, aufgenommen im Spiel), darin klein der Ausschnitt der
// alten Weltkarte mit einer Nadel (wohin die Reise geht). Darunter die Tiere der Welt als Umrisse (gefangene in Farbe),
// „3 / 9“ und die seltenen Varianten. Gesperrte Welten sind grau und sagen, mit welcher Aufgabe von Mavi sie kommen.
// Der Tierpark ist eine Kachel mit einem Feld je Abschnitt.
// Tablet: auf die Kachel tippen. Laptop: mit WASD (oder Pfeiltasten) auswählen, mit E, Enter oder Leertaste losfahren.
// Esc oder ein Tipp neben die Kacheln schließt das Menü.
import { animalIconFit, animalIconSquare } from './icons.js';
import { CLOSE_BUTTON, isCloseClick } from './closeButton.js';
import { tr } from '../i18n.js';
import { isTouch, IS_PHONE } from './touch.js';

const MINI_ZOOM = 4; // der Kartenausschnitt zeigt ein Viertel der Weltkarte (Breite und Höhe)

let panel = null;
let state = null;
let openedAt = 0;
const OPEN_GRACE = 400; // Millisekunden nach dem Öffnen, in denen Klicks nichts tun

export function isTravelMapOpen() {
  return !!panel?.classList.contains('show');
}

// Ausschnitt der Weltkarte um (x, y) (Prozent), am Rand bündig; die Nadel steht dann nicht mehr mittig
function miniMap(x, y) {
  const axis = (f) => {
    const p = Math.min(1, Math.max(0, (MINI_ZOOM * f - 0.5) / (MINI_ZOOM - 1)));
    return { bg: p * 100, pin: ((1 - MINI_ZOOM) * p + MINI_ZOOM * f) * 100 };
  };
  const ax = axis(x / 100), ay = axis(y / 100);
  return `<span class="w-mini" style="background-position:${ax.bg.toFixed(1)}% ${ay.bg.toFixed(1)}%"><i class="w-pin" style="left:${ax.pin.toFixed(1)}%;top:${ay.pin.toFixed(1)}%"></i></span>`;
}

// places: [{ id, name, icon, x, y, image, status, events, locked, lockedBy, animals, rare, parts }]
//   x/y: Lage auf der Weltkarte (Prozent); image: Bild der Kachel; status: z. B. die Wetterphase der Savanne;
//   events: laufende Events (Texte, z. B. "Wolfsnacht 3:12"): leuchtender Rahmen und Schild;
//   locked: noch gesperrt (grau, nicht anklickbar), lockedBy: was sie freischaltet (Text);
//   animals: [{ species, caught }] die Tiere der Welt; home: { have, cap } belegte Plätze im Zoo für ihre Tiere;
//   parts: [{ id, name, icon, main, locked, event }] – der Tierpark: ein Feld je Abschnitt
// current: Ziel, an dem man gerade ist; onTravel(id) beim Losfahren, onClose beim Schließen ohne Reise
// opts: { point: Ziel mit Mavis Pfeil, hint: Text statt der Anleitung, lockedHint: Text beim Antippen einer gesperrten }
export function openTravelMap(places, current, onTravel, onClose, opts = {}) {
  panel = document.getElementById('travel');
  const arrow = (id, side = false) => (id === opts.point ? `<span class="tut-arrow${side ? ' side' : ''}">${side ? '◀' : '▼'}</span>` : ''); // (Tierpark-Felder: von der Seite)
  const badges = (p) =>
    `${p.status ? `<span class="w-tag">${p.status}</span>` : ''}${p.events?.length ? `<span class="w-tag event">${p.events.join('<br>')}</span>` : ''}`;
  const picture = (p, here) =>
    `<span class="w-img" style="background-image:url(assets/worlds/${p.image ?? p.id}.webp)">
      <span class="w-tags">${badges(p)}</span>${here ? `<span class="w-here">${tr('Du bist hier', 'You are here')}</span>` : ''}${miniMap(p.x, p.y)}
    </span>`;
  const animals = (p) => {
    if (!p.animals?.length) return '';
    const icons = p.animals.map((a) => `<span class="w-animal${a.caught ? '' : ' sil'}">${animalIconFit(a.species, 2.6)}</span>`).join('');
    const home = p.home ? `<span class="w-count">${tr(`<b>${p.home.have} / ${p.home.cap}</b> Plätze im Zoo belegt`, `<b>${p.home.have} / ${p.home.cap}</b> zoo spots filled`)}</span>` : '';
    return `${home}<span class="w-animals">${icons}</span>`;
  };
  const tile = (p) => {
    const cls = `place world${p.id === current ? ' here' : ''}${p.locked ? ' locked' : ''}${p.events?.length ? ' event' : ''}${p.id === opts.point ? ' point' : ''}`;
    if (p.parts) {
      // Tierpark: die Kachel selbst ist kein Ziel, nur ihre Felder
      const parts = p.parts
        .map((q) => `<button class="place part${q.id === current ? ' here' : ''}${q.locked ? ' locked' : ''}${q.event ? ' event' : ''}" data-id="${q.id}">${animalIconSquare(q.icon, 2.2)}<span>${q.name}</span>${arrow(q.id, true)}</button>`)
        .join('');
      return `<div class="world park${p.events?.length ? ' event' : ''}${p.parts.some((q) => q.id === opts.point) ? ' point' : ''}">${picture(p, false)}<span class="w-name">${p.name}</span><span class="w-parts">${parts}</span></div>`;
    }
    const foot = p.locked ? `<span class="w-lock">🔒 ${p.lockedBy ?? tr('gesperrt', 'locked')}</span>` : animals(p);
    // (Mavis Pfeil im Bild, nicht darüber: über der Kachel schneidet ihn auf dem Handy der Rand des Menüs ab)
    return `<button class="${cls}" data-id="${p.id}">${picture(p, p.id === current)}${arrow(p.id)}<span class="w-name">${p.name}</span>${foot}</button>`;
  };
  // (der Hinweis steht oben neben der Überschrift: so bleibt für die Kacheln die ganze Höhe)
  panel.innerHTML = `<div class="travel-box worlds${IS_PHONE ? ' phone' : ''}">
      <div class="w-head"><h2 class="w-title">${tr('Wohin soll die Reise gehen?', 'Where do you want to go?')}</h2>
      <p class="travel-hint${opts.hint ? ' tut' : ''}">${opts.hint ? `<span class="tut-hint">${opts.hint}</span>` : isTouch() ? '' : tr('Wähle mit <b>WASD</b>, fahre mit <b>E</b> los.', 'Choose with <b>WASD</b>, drive off with <b>E</b>.')}</p>${CLOSE_BUTTON}</div>
      <div class="worlds-grid">${places.map(tile).join('')}</div>
    </div>`;
  panel.classList.add('show');
  openedAt = performance.now();
  // Ziele zum Auswählen mit WASD (in der Reihenfolge auf dem Bildschirm, siehe move)
  const targets = [...panel.querySelectorAll('.place:not(.here):not(.locked)')];
  // keys: die Auswahl ist zu sehen (am PC gleich, auf Tablet und Handy erst nach einem Tastendruck – dort tippt man direkt)
  // im Mini-Tutorial ist das Ziel des Pfeils vorausgewählt
  state = { targets, selected: Math.max(0, targets.findIndex((el) => el.dataset.id === opts.point)), keys: !isTouch(), onTravel, onClose, lockedHint: opts.lockedHint };
  highlight();
  // Mavis Ziel ins Bild holen (Handy: das Menü lässt sich verschieben)
  panel.querySelector('.tut-arrow')?.closest('.world')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  // erst nach diesem Tastendruck reagieren, sonst fährt die Taste E gleich los
  setTimeout(() => {
    window.addEventListener('keydown', onKey, true);
    panel.addEventListener('click', onClick);
  }, 0);
}

function highlight() {
  const sel = state.keys ? state.targets[state.selected] : null;
  for (const el of state.targets) el.classList.toggle('selected', el === sel);
  sel?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// nächstes Ziel in Richtung (dx, dy) auf dem Bildschirm
function move(dx, dy) {
  const center = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  const cur = center(state.targets[state.selected]);
  let best = null;
  state.targets.forEach((el, i) => {
    if (i === state.selected) return;
    const c = center(el);
    const vx = c.x - cur.x, vy = c.y - cur.y;
    const along = vx * dx + vy * dy;
    if (along <= 4) return;
    const score = along + Math.abs(vx * dy - vy * dx) * 2; // gerade Richtung bevorzugen
    if (!best || score < best.score) best = { i, score };
  });
  if (best) {
    state.selected = best.i;
    highlight();
  }
}

function onKey(e) {
  e.preventDefault();
  e.stopPropagation(); // die Taste soll im Spiel nichts auslösen
  const k = e.key.toLowerCase();
  if (!state.keys && k !== 'escape') {
    state.keys = true; // erster Tastendruck auf dem Tablet: erst einmal die Auswahl zeigen
    return highlight();
  }
  if (k === 'w' || k === 'arrowup') move(0, -1);
  else if (k === 's' || k === 'arrowdown') move(0, 1);
  else if (k === 'a' || k === 'arrowleft') move(-1, 0);
  else if (k === 'd' || k === 'arrowright') move(1, 0);
  else if (k === 'e' || k === 'enter' || k === ' ') travel(state.targets[state.selected]?.dataset.id);
  else if (k === 'escape') close(true);
}

function onClick(e) {
  // auf dem Tablet kommt nach dem Antippen, das die Tafel geöffnet hat, noch ein Klick hinterher: nicht gleich wieder schließen
  if (performance.now() - openedAt < OPEN_GRACE) return;
  if (isCloseClick(e)) return close(true);
  const place = e.target.closest('.place');
  if (place?.classList.contains('locked')) return showLockedHint(place);
  if (place && !place.classList.contains('here')) travel(place.dataset.id);
  else if (!place && !e.target.closest('.world')) close(true);
}

// gesperrte Welt angetippt: der Hinweis unten sagt, wann sie kommt (bzw. dass Mavi sie bald zeigt)
function showLockedHint(place) {
  const hint = panel.querySelector('.travel-hint');
  const text = place.querySelector('.w-lock')?.textContent.replace('🔒', '').trim() || state.lockedHint;
  if (!hint || !text) return;
  hint.classList.add('tut');
  hint.innerHTML = `<span class="tut-hint">${text}</span>`;
}

function travel(id) {
  if (!id) return;
  const cb = state.onTravel;
  close(false);
  cb(id);
}

function close(cancelled) {
  window.removeEventListener('keydown', onKey, true);
  panel.removeEventListener('click', onClick);
  panel.classList.remove('show');
  const cb = state.onClose;
  state = null;
  if (cancelled) cb?.();
}
