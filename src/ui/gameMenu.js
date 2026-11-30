// Menü (Knopf oben rechts oder Esc): weiterspielen, Steuerung ansehen, von Hand speichern, zurück zum Startbildschirm,
// solange es läuft auch das Tutorial überspringen (mit Rückfrage), und eine Nachricht an den Entwickler schreiben (Postfach,
// siehe mailbox.js: zeigt sich in derselben Tafel).
// Das Spiel pausiert so lange. Esc schließt das Menü wieder.
import { save } from '../save.js';
import { CLOSE_BUTTON, isCloseClick } from './closeButton.js';
import { locale, tr } from '../i18n.js';
import { privacyHtml } from './privacy.js';
import { MAX_TEXT, checkMail, conversationHtml, hasNewReply, markRepliesSeen, sendMail } from './mailbox.js';

let panel = null;
let state = null;
let openedAt = 0;
const OPEN_GRACE = 400; // Millisekunden nach dem Öffnen, in denen Klicks nichts tun

// nur das Postfach (vom Startbildschirm aus, ohne Spiel dahinter): Zurück und Esc schließen es
export function openMailbox(onClose) {
  panel = document.getElementById('menu');
  state = { onClose, view: 'mail', mailOnly: true };
  panel.classList.add('show', 'over-start');
  openedAt = performance.now();
  openMail();
  setTimeout(() => {
    window.addEventListener('keydown', onKey, true);
    panel.addEventListener('click', onClick);
  }, 0);
}

export function isMenuOpen() {
  return !!panel?.classList.contains('show');
}

function savedLine() {
  if (save.testMode) return tr('Test-Spiel – wird nicht gespeichert', 'Test game – not saved');
  if (!save.lastSaved) return tr('Noch nicht gespeichert', 'Not saved yet');
  const time = new Date(save.lastSaved).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  return tr(`Zuletzt gespeichert: ${time} Uhr`, `Last saved: ${time}`);
}

// Postfach: bisherige Nachrichten, darunter das Textfeld
function renderMail() {
  const talk = conversationHtml();
  panel.innerHTML = `<div class="chest-box menu-box mail-box${talk ? ' talk' : ''}">${CLOSE_BUTTON}
      <h2>${tr('Nachricht an den Entwickler', 'Message the developer')}</h2>
      <p class="mail-intro">${tr('Wie gefällt dir das Spiel? Schreib mir Ideen, Wünsche oder Fehler. Ich lese alles und antworte dir hier.', 'How do you like the game? Send me ideas, wishes or bugs. I read everything and reply right here.')}</p>
      <div class="mail-list">${talk}</div>
      <textarea class="mail-text" maxlength="${MAX_TEXT}" rows="4" placeholder="${tr('Deine Nachricht …', 'Your message …')}"></textarea>
      <p class="mail-hint">${tr('Bitte keine persönlichen Angaben wie Name, Adresse oder E-Mail.', 'Please don’t share personal details like your name, address or email.')} <button type="button" class="privacy-link" data-privacy>${tr('Datenschutz', 'Privacy')}</button></p>
      <div class="mail-privacy">${privacyHtml()}</div>
      <div class="menu-ask-btns"><button class="start-btn small" data-act="back">${tr('Zurück', 'Back')}</button><button class="start-btn small" data-act="send">${tr('Senden', 'Send')}</button></div>
      <p class="menu-saved mail-status"></p>
    </div>`;
  scrollMail();
}

function scrollMail() {
  const list = panel.querySelector('.mail-list');
  if (list) list.scrollTop = list.scrollHeight; // die neueste Nachricht unten zeigen
}

// nur das Gespräch neu zeichnen (das Textfeld behält, was schon getippt ist)
function refreshMail() {
  const list = panel?.querySelector('.mail-list');
  if (!list) return;
  list.innerHTML = conversationHtml();
  list.closest('.mail-box').classList.toggle('talk', !!list.innerHTML);
  scrollMail();
  markRepliesSeen();
}

function openMail() {
  state.view = 'mail';
  renderMail();
  markRepliesSeen();
  checkMail().then(() => state?.view === 'mail' && refreshMail());
}

async function send(b) {
  const area = panel.querySelector('.mail-text');
  const status = panel.querySelector('.mail-status');
  const text = area.value.trim();
  if (!text) return area.focus();
  b.disabled = true;
  status.textContent = tr('Wird gesendet …', 'Sending …');
  const result = await sendMail(text);
  if (state?.view !== 'mail') return;
  b.disabled = false;
  if (result === 'ok') {
    area.value = '';
    refreshMail();
  }
  status.textContent = { ok: tr('Gesendet ✓ Danke!', 'Sent ✓ Thank you!'), limit: tr('Für heute ist genug geschrieben – morgen wieder.', 'That’s enough for today – try again tomorrow.') }[result] ?? tr('Hat nicht geklappt – versuch es später nochmal.', 'That didn’t work – please try again later.');
}

function render() {
  if (state.view === 'mail') return renderMail();
  panel.innerHTML = `<div class="chest-box menu-box">${CLOSE_BUTTON}
      <img class="menu-logo" src="assets/logo.webp" alt="My Little Zoo">
      <h2>${tr('Menü', 'Menu')}</h2>
      <button class="start-btn" data-act="resume">${tr('Weiterspielen', 'Resume')}</button>
      <button class="start-btn" data-act="controls">${tr('Steuerung', 'Controls')}</button>
      <button class="start-btn" data-act="save"${save.testMode ? ' disabled' : ''}>${tr('Speichern', 'Save')}</button>
      <button class="start-btn" data-act="title">${tr('Zum Startbildschirm', 'Title screen')}</button>
      <button class="start-btn small mail-btn${hasNewReply() ? ' new' : ''}" data-act="mail">${tr('Nachricht an den Entwickler', 'Message the developer')}${hasNewReply() ? `<small>${tr('Neue Antwort!', 'New reply!')}</small>` : ''}</button>
      ${!state.onSkip ? '' : state.asking
        ? `<p class="menu-ask">${tr('Tutorial wirklich überspringen? Alle Welten sind dann offen, Mavis Aufgaben fallen weg.', 'Really skip the tutorial? All worlds will be open and Mavi’s tasks are gone.')}</p>
      <div class="menu-ask-btns"><button class="start-btn small danger" data-act="skip-yes">${tr('Ja, überspringen', 'Yes, skip')}</button><button class="start-btn small" data-act="skip-no">${tr('Nein', 'No')}</button></div>`
        : `<button class="start-btn small" data-act="skip">${tr('Tutorial überspringen', 'Skip tutorial')}</button>`}
      <p class="menu-saved">${savedLine()}</p>
    </div>`;
}

// onSave(): speichert, gibt true zurück, wenn es geklappt hat; onTitle(): zurück zum Startbildschirm; onClose(): Menü zu;
// onControls(): Steuerung zeigen (nach dem Schließen des Menüs); onSkip(): Tutorial überspringen (null: läuft keins mehr)
export function openMenu(onSave, onTitle, onClose, onControls, onSkip = null) {
  panel = document.getElementById('menu');
  state = { onSave, onTitle, onClose, onControls, onSkip, asking: false, view: 'menu' };
  render();
  panel.classList.add('show');
  openedAt = performance.now();
  // erst nach diesem Tastendruck reagieren, sonst schließt Esc das Menü gleich wieder
  setTimeout(() => {
    window.addEventListener('keydown', onKey, true);
    panel.addEventListener('click', onClick);
  }, 0);
}

function onKey(e) {
  e.stopPropagation(); // die Taste soll im Spiel nichts auslösen
  const typing = e.target?.tagName === 'TEXTAREA';
  if (!typing || e.key === 'Escape') e.preventDefault(); // (im Textfeld des Postfachs tippt man ganz normal)
  if (e.key !== 'Escape') return;
  if (state.view === 'mail' && !state.mailOnly) {
    state.view = 'menu';
    render();
  } else close();
}

function onClick(e) {
  if (performance.now() - openedAt < OPEN_GRACE) return;
  if (isCloseClick(e)) return close();
  const b = e.target.closest('.start-btn');
  const act = b?.dataset.act;
  if (!e.target.closest('.menu-box')) return close(); // neben die Tafel tippen schließt
  if (e.target.closest('[data-privacy]')) return panel.querySelector('.mail-box')?.classList.toggle('show-privacy'); // Datenschutz auf- und zuklappen
  if (!b) return;
  if (act === 'mail') openMail();
  else if (act === 'back' && state.mailOnly) close();
  else if (act === 'back') {
    state.view = 'menu';
    render();
  } else if (act === 'send' && !b.disabled) send(b);
  else if (act === 'resume') close();
  else if (act === 'controls') {
    const cb = state.onControls;
    close();
    cb();
  } else if (act === 'save' && !b.disabled) {
    const ok = state.onSave();
    render();
    panel.querySelector('.menu-saved').textContent = ok ? tr('Gespeichert ✓', 'Saved ✓') : tr('Speichern hat nicht geklappt', 'Saving did not work');
  } else if (act === 'skip' || act === 'skip-no') {
    state.asking = act === 'skip';
    render();
  } else if (act === 'skip-yes') {
    const cb = state.onSkip;
    close();
    cb();
  } else if (act === 'title') {
    const cb = state.onTitle;
    close();
    cb();
  }
}

function close() {
  window.removeEventListener('keydown', onKey, true);
  panel.removeEventListener('click', onClick);
  panel.classList.remove('show', 'over-start');
  const cb = state?.onClose;
  state = null;
  cb?.();
}
