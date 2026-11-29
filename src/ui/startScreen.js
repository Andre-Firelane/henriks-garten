// Startbildschirm: letzten Stand weiterspielen, neues Spiel beginnen oder (nur mit ?test) ein Test-Spiel (speichert nie,
// der echte Spielstand bleibt unberührt). Ein neues Spiel löscht den alten Stand erst nach einer Rückfrage.
// Unten wählt man die Sprache (Deutsch oder Englisch); das lädt die Seite neu. Daneben klappt ein kleiner Link das Impressum auf.
// Darunter öffnet ein Link das Postfach (Nachricht an den Entwickler, wie im Menü; roter Punkt bei einer neuen Antwort).
import { LEVELS } from '../world/levels.js';
import { resetGame } from '../state.js';
import { save, readSave, loadSave, deleteSave } from '../save.js';
import { lang, locale, setLang, tr } from '../i18n.js';
import { startSession } from '../sessions.js';
import { DIAG } from '../diag.js';
import { fillParkForDiag } from '../diagFill.js';
import { openMailbox } from './gameMenu.js';
import { hasNewReply, markMailButtons } from './mailbox.js';

let panel = null;
// Test-Spiel nur mit ?test in der Adresse (für Spieler wäre es eine verwirrende dritte Wahl)
const TEST_BUTTON = new URLSearchParams(location.search).has('test');

// Impressum: leere Angaben werden nicht angezeigt
const IMPRINT = {
  name: 'Andre Peschka',
  address: ['Zollamtsbogen 4', '21035 Hamburg', tr('Deutschland', 'Germany')], // Straße und Hausnummer, PLZ und Ort, Land (je eine Zeile)
  email: 'andrepeschka@gmail.com',
};

function imprintHtml() {
  const lines = [IMPRINT.name, ...IMPRINT.address, IMPRINT.email && `<a href="mailto:${IMPRINT.email}">${IMPRINT.email}</a>`].filter(Boolean);
  return `<div class="start-imprint"><b>${tr('Impressum', 'Legal notice')}</b><br>${lines.join('<br>')}</div>`;
}

function savedText(s) {
  const d = new Date(s.savedAt);
  const day = d.toLocaleDateString(locale, { day: 'numeric', month: tr('numeric', 'short') });
  const time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  return `${LEVELS[s.level]?.name ?? ''} · ${day} ${tr('um', 'at')} ${time}`;
}

// onStart(data): startet das Spiel mit diesen Daten für die Szene ({ level } beim Weiterspielen)
export function openStartScreen(onStart) {
  panel = document.getElementById('start');
  const s = readSave();
  panel.innerHTML = `<div class="start-box">
      <img class="start-logo" src="assets/logo.png" alt="My Little Zoo">
      <button class="start-btn" data-act="continue"${s ? '' : ' disabled'}>${tr('Weiterspielen', 'Continue')}<small>${s ? savedText(s) : tr('noch kein Spielstand', 'no saved game yet')}</small></button>
      <button class="start-btn" data-act="new">${tr('Neues Spiel', 'New game')}</button>
      <div class="start-ask">
        <p>${tr('Wirklich neu anfangen? Der alte Spielstand wird gelöscht.', 'Really start over? Your saved game will be deleted.')}</p>
        <button class="start-btn small danger" data-act="new-yes">${tr('Ja, neu anfangen', 'Yes, start over')}</button>
        <button class="start-btn small" data-act="new-no">${tr('Nein', 'No')}</button>
      </div>
      ${TEST_BUTTON ? `<button class="start-btn test" data-act="test">${tr('Test-Spiel', 'Test game')}<small>${tr('wird nicht gespeichert', 'will not be saved')}</small></button>` : ''}
      <div class="start-lang">
        <button class="lang-btn${lang === 'de' ? ' on' : ''}" data-lang="de">Deutsch</button>
        <button class="lang-btn${lang === 'en' ? ' on' : ''}" data-lang="en">English</button>
        <button class="imprint-link" data-act="imprint">${tr('Impressum', 'Legal notice')}</button>
      </div>
      ${imprintHtml()}
      <button class="mail-link${hasNewReply() ? ' new' : ''}" data-act="mail">${tr('Nachricht an den Entwickler', 'Message the developer')}</button>
    </div>`;
  panel.classList.add('show');
  const start = (data) => {
    panel.classList.remove('show');
    panel.onclick = null;
    onStart(data);
  };
  panel.onclick = (e) => {
    const l = e.target.closest('.lang-btn')?.dataset.lang;
    if (l) return setLang(l);
    if (e.target.closest('.imprint-link')) return panel.classList.toggle('imprint');
    if (e.target.closest('.mail-link')) return openMailbox(markMailButtons);
    const act = e.target.closest('.start-btn')?.dataset.act;
    if (act === 'continue') {
      startSession('continue');
      start({ level: loadSave() });
    } else if (act === 'new' && s) panel.classList.add('asking');
    else if (act === 'new-no') panel.classList.remove('asking');
    else if (act === 'new' || act === 'new-yes') {
      deleteSave();
      resetGame();
      startSession('new');
      start({});
    } else if (act === 'test') {
      save.testMode = true;
      resetGame();
      if (DIAG) fillParkForDiag(); // mit ?diag: volles Zentrum zum Messen (diagFill.js)
      startSession('test');
      start({});
    }
  };
}
