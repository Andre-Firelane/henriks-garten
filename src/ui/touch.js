// Touch-Steuerung fürs Tablet: Joystick (linke Bildschirmhälfte, erscheint dort, wo der Finger aufsetzt),
// Aktionsknopf rechts unten (zeigt das getragene Werkzeug) und Menü-Knopf oben rechts.
// Erscheint erst, wenn der Bildschirm berührt wird; am PC mit Tastatur ändert sich nichts.
import { tr } from '../i18n.js';
import { PORTAL } from '../portal.js';

const RADIUS = 55; // so weit (CSS-Pixel) lässt sich der Knopf des Joysticks ziehen
const DEADZONE = 0.15; // kleine Ausschläge zählen nicht

// Laufrichtung vom Joystick: x/y zwischen -1 und 1 (Bildschirmrichtung), 0/0 = steht
export const touch = { x: 0, y: 0 };

// Symbole des Vollbild-Knopfs: Ecken nach außen (Vollbild an) bzw. nach innen (Vollbild aus)
const ICON = (d) => `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON_EXPAND = ICON('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>');
const ICON_SHRINK = ICON('<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>');

// Handy (nicht Tablet): Finger-Bedienung und eine kurze Bildschirmseite unter 600 CSS-Pixeln. Dort kleinere Bilder
// (siehe world/hd.js) und etwas näher herangezoomt (siehe fitZoom in GardenScene)
export const IS_PHONE = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;

// Die Szene trägt hier ein, was die Knöpfe tun (wird bei jedem Levelwechsel neu gesetzt)
// tap(clientX, clientY): kurzes Tippen ins Bild; hold(clientX, clientY): Finger lange ruhig (Bauen: Teil greifen, true =
// gegriffen – dann bekommen holdMove/holdEnd den Finger statt des Joysticks)
export const touchHandlers = { action: null, menu: null, tap: null, hold: null, holdMove: null, holdEnd: null };

const TAP_MS = 300; // so kurz und …
const TAP_PX = 12; // … so ruhig (CSS-Pixel) ist ein Tippen in der Joystick-Hälfte (sonst Laufen)
const HOLD_MS = 350; // so lange ruhig: gedrückt gehalten (siehe touchHandlers.hold)

let ui = null;

export function setupTouchControls() {
  const zone = document.getElementById('stick-zone');
  const base = document.getElementById('stick');
  const knob = document.getElementById('stick-knob');
  const action = document.getElementById('btn-action');
  const menu = document.getElementById('btn-menu');
  ui = { action };
  action.setAttribute('aria-label', tr('Aktion', 'Action'));
  menu.setAttribute('aria-label', tr('Menü', 'Menu'));
  document.getElementById('btn-swap').setAttribute('aria-label', tr('Werkzeug wechseln', 'Switch tool'));

  // Sobald der Bildschirm berührt wird: Touch-Ansicht einschalten
  window.addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true, passive: true });
  // Vollbild: Chrome erlaubt es erst beim Loslassen des Fingers (touchend), nicht beim Aufsetzen.
  // Bei jedem Tippen erneut versuchen, falls das Vollbild verlassen wurde – außer man hat es mit dem Knopf selbst beendet.
  // Der Knopf oben rechts schaltet um: Vollbild an bzw. wieder aus.
  // Im CrazyGames-Portal kein eigenes Vollbild (verboten: das Portal hat seinen eigenen Knopf), weder Knopf noch Antippen
  const root = document.documentElement;
  const request = PORTAL ? null : root.requestFullscreen?.bind(root) ?? root.webkitRequestFullscreen?.bind(root);
  const isFull = () => !!(document.fullscreenElement ?? document.webkitFullscreenElement);
  let leftOnPurpose = false; // mit dem Knopf beendet: dann nicht bei jedem Tippen wieder ins Vollbild
  const enterFullscreen = () => {
    if (isFull() || !request || leftOnPurpose) return;
    Promise.resolve(request({ navigationUI: 'hide' }))
      .then(() => screen.orientation?.lock?.('landscape')) // im Vollbild auf quer festhalten
      .catch(() => {});
  };
  if (!request) document.body.classList.add('no-fullscreen'); // z. B. iPhone: dort geht es nicht
  const button = document.getElementById('btn-full');
  const markFull = () => {
    document.body.classList.toggle('fullscreen', isFull());
    button.innerHTML = isFull() ? ICON_SHRINK : ICON_EXPAND;
    button.setAttribute('aria-label', isFull() ? tr('Vollbild beenden', 'Exit full screen') : tr('Vollbild', 'Full screen'));
  };
  markFull();
  document.addEventListener('fullscreenchange', markFull);
  document.addEventListener('webkitfullscreenchange', markFull);
  window.addEventListener('touchend', enterFullscreen);
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    if (isFull()) {
      leftOnPurpose = true;
      (document.exitFullscreen ?? document.webkitExitFullscreen)?.call(document);
    } else {
      leftOnPurpose = false;
      enterFullscreen();
    }
  });

  let stickId = null;
  let origin = null;
  let downAt = 0;
  let wander = 0; // so weit hat sich der Finger seit dem Aufsetzen höchstens bewegt
  let holdTimer = 0;
  let held = false; // Finger hält ein Teil (Bauen): kein Laufen bis zum Loslassen
  const move = (e) => {
    if (held) return touchHandlers.holdMove?.(e.clientX, e.clientY);
    let dx = e.clientX - origin.x;
    let dy = e.clientY - origin.y;
    const d = Math.hypot(dx, dy);
    wander = Math.max(wander, d);
    if (d > RADIUS) {
      dx = (dx / d) * RADIUS;
      dy = (dy / d) * RADIUS;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const mag = Math.min(1, d / RADIUS);
    if (mag < DEADZONE) {
      touch.x = 0;
      touch.y = 0;
    } else {
      touch.x = dx / RADIUS;
      touch.y = dy / RADIUS;
    }
  };
  const release = (e) => {
    if (e.pointerId !== stickId) return;
    stickId = null;
    clearTimeout(holdTimer);
    if (held) {
      held = false;
      touchHandlers.holdEnd?.(e.clientX, e.clientY);
      return;
    }
    // kurz getippt statt gelaufen: als Tippen ins Bild weitergeben (z. B. Bauen: Deko auf diese Kachel)
    if (e.type === 'pointerup' && wander < TAP_PX && e.timeStamp - downAt < TAP_MS) touchHandlers.tap?.(e.clientX, e.clientY);
    touch.x = 0;
    touch.y = 0;
    base.classList.remove('show');
    knob.style.transform = '';
  };

  zone.addEventListener('pointerdown', (e) => {
    if (stickId !== null) return;
    stickId = e.pointerId;
    zone.setPointerCapture(e.pointerId);
    origin = { x: e.clientX, y: e.clientY };
    downAt = e.timeStamp;
    wander = 0;
    held = false;
    clearTimeout(holdTimer);
    const id = e.pointerId;
    const at = { x: e.clientX, y: e.clientY };
    holdTimer = setTimeout(() => {
      if (stickId !== id || wander >= TAP_PX || !touchHandlers.hold?.(at.x, at.y)) return;
      held = true; // gegriffen: Joystick weg, Henrik bleibt stehen
      touch.x = 0;
      touch.y = 0;
      base.classList.remove('show');
      knob.style.transform = '';
    }, HOLD_MS);
    base.style.left = `${origin.x}px`;
    base.style.top = `${origin.y}px`;
    base.classList.add('show');
    move(e);
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId === stickId) move(e);
  });
  zone.addEventListener('pointerup', release);
  zone.addEventListener('pointercancel', release);

  action.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    action.classList.add('pressed');
    touchHandlers.action?.();
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) action.addEventListener(ev, () => action.classList.remove('pressed'));

  menu.addEventListener('click', (e) => {
    e.stopPropagation();
    touchHandlers.menu?.();
  });

  // Kein Kontextmenü beim langen Drücken
  window.addEventListener('contextmenu', (e) => e.preventDefault());
}

export function isTouch() {
  return document.body.classList.contains('touch');
}

// Aktionsknopf zeigt das getragene Werkzeug (oder ist ausgegraut); am PC zeigt das die Leiste #tools unten rechts
// id: Werkzeug (Bild assets/<id>.png); image: anderes Bild, z. B. die Weltkarte am Auto
export function setTouchTool(id, image) {
  if (!ui) return;
  const src = image ?? (id ? `assets/${id}.png` : null);
  const bg = src ? `url("${src}")` : '';
  if (ui.action.style.backgroundImage === bg) return;
  ui.action.classList.toggle('empty', !src);
  ui.action.style.backgroundImage = bg;
  // neue Möglichkeit ohne Werkzeug (Auto, Regal, Winken …): kurz aufpulsieren, damit man sie bemerkt
  ui.action.classList.remove('hint');
  if (src && !id) {
    void ui.action.offsetWidth; // Animation neu starten
    ui.action.classList.add('hint');
  }
}
