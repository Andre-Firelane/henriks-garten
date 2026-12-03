// Impressum und Datenschutzerklärung (Startbildschirm: kleine Links neben den Sprachknöpfen; Postfach: Link beim Hinweis).
// Der Datenschutztext beschreibt, was das Spiel wirklich tut: Spielstand nur im Browser bzw. bei CrazyGames, anonyme
// Spielrunden (src/sessions.js), Postfach (src/ui/mailbox.js), Hosting bei Netlify. Ändert sich daran etwas, hier anpassen.
import { tr } from '../i18n.js';
import { PORTAL } from '../portal.js';

// Impressum: leere Angaben werden nicht angezeigt
export const IMPRINT = {
  name: 'Andre Peschka',
  address: ['Zollamtsbogen 4', '21035 Hamburg', tr('Deutschland', 'Germany')], // Straße und Hausnummer, PLZ und Ort, Land (je eine Zeile)
  email: 'andrepeschka@gmail.com',
};

const STAND = tr('Stand: 29. November 2026', 'Last updated: 29 November 2026');

const mail = () => `<a href="mailto:${IMPRINT.email}">${IMPRINT.email}</a>`;

export function imprintHtml() {
  const lines = [IMPRINT.name, ...IMPRINT.address, IMPRINT.email && mail()].filter(Boolean);
  return `<div class="start-imprint"><b>${tr('Impressum', 'Legal notice')}</b><br>${lines.join('<br>')}</div>`;
}

export function privacyHtml() {
  const who = `${IMPRINT.name}, ${IMPRINT.address.join(', ')}, ${mail()}`;
  const sections = tr(
    [
      ['Verantwortlich', `${who}.`],
      ['Kurz gesagt', 'Das Spiel braucht kein Konto, setzt keine Cookies, zeigt keine Werbung und nutzt keine Tracking-Dienste. Wir möchten nicht wissen, wer du bist.'],
      ['Spielstand', PORTAL
        ? 'Dein Spielstand wird über CrazyGames gespeichert (bei Gästen in deinem Browser, mit CrazyGames-Konto in deinem Konto). Dafür gilt die Datenschutzerklärung von CrazyGames.'
        : 'Dein Spielstand bleibt in deinem Browser (localStorage) und wird nicht an uns geschickt. Löschst du die Browserdaten, ist er weg.'],
      ['Spielstatistik', 'Damit wir das Spiel verbessern können, schickt es während des Spielens anonyme Angaben zu jeder Spielrunde an unseren Server: eine zufällige Nummer der Runde (wird nirgends gespeichert und gilt nur für diese Runde), Gerätetyp (PC, Tablet, Handy), Sprache, Spieldauer, Ladezeit, Fortschritt im Tutorial und was im Spiel passiert ist (z. B. gefangene Tiere, Trophäen). Geht beim Laden etwas schief, dazu die Fehlermeldung samt Browser, Grafikchip und Größe des Arbeitsspeichers. Keine Namen, keine IP-Adressen, keine Cookies – wir können niemanden wiedererkennen. Rechtsgrundlage: berechtigtes Interesse (Art. 6 Abs. 1 lit. f DSGVO) an einem funktionierenden, verbesserten Spiel.'],
      ['Postfach', 'Schreibst du uns über „Nachricht an den Entwickler“, speichern wir deine Nachricht, unsere Antwort, Gerätetyp, Sprache und eine zufällige Postfach-Nummer, die nur dein Gerät kennt (damit du die Antwort siehst). Bitte schreib keine persönlichen Angaben wie Name, Adresse oder E-Mail hinein. Nachrichten löschen wir, wenn sie nicht mehr gebraucht werden, oder sofort, wenn du es uns schreibst. Rechtsgrundlage: berechtigtes Interesse (Art. 6 Abs. 1 lit. f DSGVO), deine Nachricht zu beantworten.'],
      ['Hosting', `Spielstatistik und Postfach laufen bei Netlify, Inc. (USA), das auch ${PORTAL ? 'unsere Webseite' : 'diese Seite'} ausliefert. Beim Aufruf verarbeitet Netlify technisch notwendig Verbindungsdaten wie deine IP-Adresse. Wir selbst speichern keine IP-Adressen.${PORTAL ? ' Das Spiel selbst wird von CrazyGames ausgeliefert, dafür gilt deren Datenschutzerklärung.' : ''}`],
      ['Deine Rechte', `Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und Widerspruch. Schreib uns dafür an ${mail()}. Du kannst dich auch bei einer Datenschutz-Aufsichtsbehörde beschweren, z. B. beim Hamburgischen Beauftragten für Datenschutz und Informationsfreiheit.`],
    ],
    [
      ['Controller', `${who}.`],
      ['In short', 'The game needs no account, sets no cookies, shows no ads and uses no tracking services. We don’t want to know who you are.'],
      ['Saved game', PORTAL
        ? 'Your progress is saved via CrazyGames (in your browser as a guest, in your account if you have a CrazyGames account). The CrazyGames privacy policy applies to this.'
        : 'Your saved game stays in your browser (localStorage) and is not sent to us. If you clear your browser data, it is gone.'],
      ['Game statistics', 'To improve the game, it sends anonymous information about each play session to our server while you play: a random session number (not stored anywhere, valid for this session only), device type (PC, tablet, phone), language, play time, loading time, tutorial progress and what happened in the game (e.g. animals caught, trophies). If something goes wrong while loading, also the error message with browser, graphics chip and memory size. No names, no IP addresses, no cookies – we cannot recognise anyone. Legal basis: legitimate interest (Art. 6(1)(f) GDPR) in a working, improving game.'],
      ['Mailbox', 'If you write to us via “Message the developer”, we store your message, our reply, device type, language and a random mailbox number that only your device knows (so you can see the reply). Please don’t include personal details like your name, address or email. We delete messages when they are no longer needed, or right away if you ask us to. Legal basis: legitimate interest (Art. 6(1)(f) GDPR) in answering your message.'],
      ['Hosting', `Statistics and the mailbox run on Netlify, Inc. (USA), which also serves ${PORTAL ? 'our website' : 'this site'}. When you connect, Netlify processes technically necessary connection data such as your IP address. We do not store IP addresses ourselves.${PORTAL ? ' The game itself is served by CrazyGames; their privacy policy applies to that.' : ''}`],
      ['Your rights', `You have the right to access, rectification, erasure, restriction of processing and to object. Just write to ${mail()}. You may also complain to a data protection authority, e.g. the Hamburg Commissioner for Data Protection and Freedom of Information.`],
    ],
  );
  return `<div class="privacy-text"><b>${tr('Datenschutz', 'Privacy policy')}</b>${sections.map(([h, t]) => `<p><b>${h}:</b> ${t}</p>`).join('')}<p class="privacy-stand">${STAND}</p></div>`;
}
