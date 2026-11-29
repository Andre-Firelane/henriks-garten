// Postfach: Nachricht an den Entwickler (im Menü, siehe gameMenu.js). Der Entwickler antwortet auf der geheimen Seite neben
// der Spielstatistik (netlify/functions/mail), die Antwort erscheint hier. Kommt eine neue Antwort, bekommt der Menü-Knopf
// oben rechts einen roten Punkt.
// Das Gerät bekommt erst beim ersten Schreiben eine zufällige Postfach-Nummer (nur hier im Browser gespeichert, nicht im
// Spielstand). Keine E-Mail, kein Name. Wer nie schreibt, fragt auch nie beim Server nach.
import { lang, locale, tr } from '../i18n.js';
import { PORTAL, SITE } from '../portal.js';

const API = `${PORTAL ? SITE : ''}/api/mail`; // (im CrazyGames-Portal: volle Adresse, siehe sessions.js)
const KEY = 'my-little-zoo-mailbox'; // { box, seen: so viele Antworten schon gesehen }
export const MAX_TEXT = 1000; // Zeichen je Nachricht (wie MAX_TEXT in netlify/functions/mail/handle.mjs)
const CHECK_EVERY = 5 * 60 * 1000; // so oft nachsehen, ob eine Antwort da ist (nur solange das Spiel zu sehen ist)

let msgs = null; // das Gespräch (vom Server), null: noch nicht geladen

function stored() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
}

function store(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...stored(), ...data }));
  } catch {}
}

function randomId() {
  return crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

function device() {
  const ua = navigator.userAgent;
  if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua)) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'tablet';
  if (/Mobi|iPhone|Android/i.test(ua)) return 'phone';
  return 'pc';
}

const replies = () => (msgs ?? []).filter((m) => m.from === 'dev').length;

// gibt es eine Antwort, die noch niemand gesehen hat?
export function hasNewReply() {
  return replies() > (stored().seen ?? 0);
}

// roter Punkt am Menü-Knopf und am Postfach-Link auf dem Startbildschirm
function markButton() {
  for (const b of document.querySelectorAll('#btn-menu, .mail-link')) b.classList.toggle('new', hasNewReply());
}

// Gespräch vom Server holen (nur wenn schon einmal geschrieben wurde)
export async function checkMail() {
  const { box } = stored();
  if (!box) return;
  try {
    const res = await fetch(`${API}?box=${encodeURIComponent(box)}`, { cache: 'no-store' });
    if (!res.ok) return;
    msgs = (await res.json()).msgs ?? [];
    markButton();
  } catch {}
}

export function setupMailbox() {
  checkMail();
  setInterval(() => {
    if (document.visibilityState === 'visible') checkMail();
  }, CHECK_EVERY);
}

export const markMailButtons = () => markButton();

// Antworten gesehen (das Postfach ist offen)
export function markRepliesSeen() {
  if (msgs) store({ seen: replies() });
  markButton();
}

// Nachricht senden; gibt 'ok', 'limit' oder 'error' zurück
export async function sendMail(text) {
  let { box } = stored();
  if (!box) {
    box = randomId();
    store({ box, seen: 0 });
  }
  try {
    const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': PORTAL ? 'text/plain' : 'application/json' }, body: JSON.stringify({ type: 'send', box, text: text.slice(0, MAX_TEXT), lang, device: device() }) });
    if (res.status === 429) return 'limit';
    if (!res.ok) return 'error';
    msgs = (await res.json()).msgs ?? msgs;
    return 'ok';
  } catch {
    return 'error';
  }
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const when = (iso) => new Date(iso).toLocaleString(locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

// die bisherigen Nachrichten (leer, solange es keine gibt)
export function conversationHtml() {
  return (msgs ?? []).map((m) => `<div class="mail-msg ${m.from === 'dev' ? 'dev' : 'me'}"><div class="mail-who">${m.from === 'dev' ? tr('Entwickler', 'Developer') : tr('Du', 'You')} · ${esc(when(m.at))}</div>${esc(m.text).replace(/\n/g, '<br>')}</div>`).join('');
}
