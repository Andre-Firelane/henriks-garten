// Sprechblasen für Mavi (und Mr. Nuggets im Expeditions-Camp, opts.name): über ihrem Kopf (say) oder klein am Bildschirmrand mit ihrem Gesicht (sayToast), wenn sie
// gerade nicht zu sehen ist. Der Text erscheint Buchstabe für Buchstabe; Antippen (irgendwo) oder eine beliebige Taste
// zeigt ihn ganz bzw. die nächste Seite (unten in der Blase steht, wie es weitergeht). Solange die Blase offen ist, läuft
// die Spielfigur nicht – außer auf einer freien letzten Seite (opts.free): die hält nicht an, bleibt ein paar Sekunden
// stehen und geht von selbst weg (Mavis Begrüßung: nur die erste Blase muss man wegklicken).
import { tr } from '../i18n.js';
import { isTouch } from './touch.js';

const CHARS_PER_SECOND = 45;
const TOAST_TIME = 6500; // so lange bleibt die kleine Blase am Rand (Millisekunden)

let bubble = null;
let catcher = null;
let toastEl = null;
let state = null; // { pages, page, shown, timer, onDone, onClose, name, choices, free, freeNow, closeTimer }
let toastTimer = null;
let toastQueue = []; // weitere Sätze für die kleine Blase am Rand (einer nach dem anderen)

function ensure() {
  if (bubble) return;
  catcher = document.createElement('div');
  catcher.id = 'speech-catch';
  bubble = document.createElement('div');
  bubble.id = 'speech';
  toastEl = document.createElement('div');
  toastEl.id = 'speech-toast';
  document.body.append(catcher, bubble, toastEl);
  const next = (e) => {
    e.stopPropagation();
    e.preventDefault();
    speechNext();
  };
  catcher.addEventListener('pointerdown', next);
  // jede Taste blättert weiter (vor dem Spiel abgefangen, damit E nicht gleich noch ein Werkzeug benutzt)
  window.addEventListener(
    'keydown',
    (e) => {
      if (!state || state.freeNow || e.repeat || ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      // Frage mit Knöpfen (letzte Seite, ganz zu sehen): E/Enter/J/Y = erster Knopf, Esc/N = zweiter
      if (asking()) {
        const k = e.key.toLowerCase();
        if (['e', 'enter', ' ', 'j', 'y'].includes(k)) return choose(0);
        if (['escape', 'n'].includes(k)) return choose(1);
        return;
      }
      speechNext();
    },
    true,
  );
  bubble.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-choice]');
    if (b) {
      e.stopPropagation();
      e.preventDefault();
      return choose(Number(b.dataset.choice));
    }
    if (asking()) return e.stopPropagation(); // (die Frage bleibt, bis man einen Knopf nimmt)
    next(e);
  });
  toastEl.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    hideToast(); // (antippen: gleich der nächste Satz)
  });
}

// hält die Blase das Spiel an? (nicht auf einer freien letzten Seite)
export function isSpeaking() {
  return !!state && !state.freeNow;
}

// ist eine Blase über dem Kopf zu sehen (auch eine freie)?
export function speechShown() {
  return !!state;
}

// pages: Texte (je eine Seite); onDone nach der letzten. opts.name: wer spricht (sonst Mavi); opts.choices: Knöpfe auf der
// letzten Seite (z. B. Ja/Nein) – dann bekommt onDone die Nummer des Knopfs, und nur ein Knopf schließt die Blase.
// opts.free: die letzte Seite hält das Spiel nicht an (onDone kommt, sobald sie erscheint) und geht so viele
// Millisekunden nach dem letzten Buchstaben von selbst weg. opts.onClose: wenn die Blase verschwindet
export function say(pages, onDone = null, opts = {}) {
  ensure();
  hideToast();
  clearInterval(state?.timer);
  clearTimeout(state?.closeTimer);
  state?.onClose?.();
  state = { pages, page: 0, shown: 0, timer: null, onDone, onClose: opts.onClose ?? null, name: opts.name ?? 'Mavi', choices: opts.choices ?? null, free: opts.choices ? 0 : opts.free ?? 0, freeNow: false, closeTimer: null };
  bubble.classList.add('show');
  catcher.classList.add('show');
  showPage();
}

function showPage() {
  const text = state.pages[state.page];
  state.shown = 0;
  const last = state.page === state.pages.length - 1;
  const hint = isTouch()
    ? tr(last ? 'Antippen zum Schließen' : 'Zum Weiterlesen antippen', last ? 'Tap to close' : 'Tap to continue')
    : tr(last ? 'Schließen mit beliebiger Taste' : 'Weiter mit beliebiger Taste', last ? 'Press any key to close' : 'Press any key to continue');
  const free = last && !!state.free;
  if (free) {
    // freie letzte Seite: man läuft schon, Tasten und Tippen gehen ans Spiel (nur die Blase selbst schließt beim Antippen)
    state.freeNow = true;
    catcher.classList.remove('show');
    const done = state.onDone;
    state.onDone = null;
    done?.();
    if (!state?.freeNow) return; // (onDone hat schon eine neue Blase geöffnet)
  }
  const buttons = last && state.choices ? `<span class="speech-choices">${state.choices.map((c, i) => `<button type="button" data-choice="${i}">${c}</button>`).join('')}</span>` : '';
  bubble.classList.toggle('ask', !!buttons);
  bubble.innerHTML = `<b class="speech-name">${state.name}</b><span class="speech-text"></span>${buttons}${buttons || free ? '' : `<span class="speech-more">${hint} ${last ? '' : '▶'}</span>`}`;
  const el = bubble.querySelector('.speech-text');
  clearInterval(state.timer);
  // nach der vergangenen Zeit (nicht je Tick ein Buchstabe: auf einem ausgelasteten Gerät kommen die Ticks seltener)
  const start = performance.now();
  state.timer = setInterval(() => {
    state.shown = Math.min(text.length, Math.max(state.shown, Math.floor(((performance.now() - start) * CHARS_PER_SECOND) / 1000)));
    el.textContent = text.slice(0, state.shown);
    if (state.shown >= text.length) {
      clearInterval(state.timer);
      bubble.classList.add('done');
      if (free) autoClose();
    }
  }, 1000 / CHARS_PER_SECOND);
  bubble.classList.remove('done');
}

// letzte Seite einer Frage, ganz zu sehen: jetzt zählen nur die Knöpfe
function asking() {
  return !!state?.choices && state.page === state.pages.length - 1 && state.shown >= state.pages[state.page].length;
}

function choose(i) {
  if (!state?.choices) return;
  if (!asking()) return speechNext(); // (erst den ganzen Text zeigen)
  const done = state.onDone;
  closeSpeech();
  done?.(i);
}

// Antippen bzw. Aktionstaste: erst den ganzen Text, dann die nächste Seite, nach der letzten schließen
export function speechNext() {
  if (!state) return;
  const text = state.pages[state.page];
  // mit freier letzter Seite (Begrüßung): ein Klick blättert gleich weiter, auch wenn der Text noch läuft
  const skip = state.free && !state.freeNow && state.page < state.pages.length - 1;
  if (state.shown < text.length && !skip) {
    clearInterval(state.timer);
    state.shown = text.length;
    bubble.querySelector('.speech-text').textContent = text;
    bubble.classList.add('done');
    if (state.freeNow) autoClose();
    return;
  }
  if (state.page < state.pages.length - 1) {
    state.page++;
    showPage();
    return;
  }
  if (state.choices) return; // (Frage: nur die Knöpfe schließen)
  const done = state.onDone;
  closeSpeech();
  done?.();
}

// freie letzte Seite: nach state.free Millisekunden von selbst schließen
function autoClose() {
  const s = state;
  clearTimeout(s.closeTimer);
  s.closeTimer = setTimeout(() => state === s && closeSpeech(), s.free);
}

export function closeSpeech() {
  if (!state) return;
  clearInterval(state.timer);
  clearTimeout(state.closeTimer);
  const onClose = state.onClose;
  state = null;
  onClose?.();
  bubble.classList.remove('show');
  catcher.classList.remove('show');
}

// Blase über dem Kopf: Bildschirmpunkt (Pixel), auf den die Spitze zeigt
export function placeSpeech(x, y) {
  if (!state) return;
  // nicht über den Rand hinaus (die Spitze bleibt über dem Kopf, die Blase rückt zur Seite)
  const w = bubble.offsetWidth;
  const left = Math.max(8 + w / 2, Math.min(window.innerWidth - 8 - w / 2, x));
  bubble.style.left = `${left}px`;
  bubble.style.top = `${Math.max(bubble.offsetHeight + 8, y)}px`;
  bubble.style.setProperty('--tail', `${x - left}px`);
}

// kleine Blase am Rand mit Mavis Gesicht (sie ist gerade nicht zu sehen); geht von selbst wieder weg
// text: ein Satz oder mehrere (Liste) – mehrere kommen nacheinander, jeder als eigene kurze Blase (antippen: weiter)
// opts.name / opts.face: wer spricht (Name und CSS-Klasse fürs Gesicht, z. B. 'nuggets'; sonst Mavi)
let toastWho = { name: 'Mavi', face: '' };

// Meldungen oben nacheinander statt übereinander (auf dem Handy liegen Fangmeldung, Erfolgstafel und Mavis Blase sonst
// aufeinander): markBusy(ms) – gerade steht etwas (z. B. die Fangmeldung); inTurn(fn, ms) – fn erst, wenn nichts mehr
// steht, in der Reihenfolge des Aufrufs; ms: so lange belegt es danach selbst den Platz (Mavis Blase: 0, nichts wartet
// auf sie)
const turns = [];
let busyUntil = 0;
let turnTimer = null;
export function markBusy(ms) {
  busyUntil = Math.max(busyUntil, performance.now() + ms);
  pumpTurns();
}
export function inTurn(fn, ms = 0) {
  turns.push({ fn, ms });
  pumpTurns();
}
function pumpTurns() {
  clearTimeout(turnTimer);
  while (turns.length && performance.now() >= busyUntil) {
    const t = turns.shift();
    t.fn();
    if (t.ms) busyUntil = performance.now() + t.ms;
  }
  if (turns.length) turnTimer = setTimeout(pumpTurns, busyUntil - performance.now() + 50);
}

export function sayToast(text, opts = {}) {
  inTurn(() => showSayToast(text, opts));
}

function showSayToast(text, opts) {
  ensure();
  toastWho = { name: opts.name ?? 'Mavi', face: opts.face ?? '' };
  if (Array.isArray(text)) {
    toastQueue = text.slice(1);
    if (!text.length) return;
    text = text[0];
  } else toastQueue = [];
  showToastLine(text);
}

function showToastLine(text) {
  toastEl.innerHTML = `<span class="speech-face ${toastWho.face}"></span><span><b class="speech-name">${toastWho.name}</b>${text}</span>`;
  toastEl.classList.remove('show');
  void toastEl.offsetWidth; // Animation neu starten
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, TOAST_TIME);
}

function hideToast() {
  clearTimeout(toastTimer);
  toastEl?.classList.remove('show');
  if (toastQueue.length) {
    const next = toastQueue.shift();
    toastTimer = setTimeout(() => showToastLine(next), 350); // kurz weg, dann der nächste Satz
  }
}
