// Ladeanzeige: beim Spielstart (Bilder und Töne laden, Balken füllt sich) und solange ein Gebiet aufgebaut wird
// (Spiel starten, Gehege ausbauen, Gebiet wechseln – dort läuft der Balken, weil sich der Aufbau nicht messen lässt).
// Die Tafel steht schon in index.html und ist beim Öffnen der Seite gleich zu sehen.
// Geht beim Laden etwas schief, bleibt sie nicht einfach stehen: sie zeigt den Fehler und bietet an, im Tierpark
// weiterzuspielen bzw. den Spielstand zu reparieren (siehe repairSave).
import { repairSave, save } from '../save.js';
import { sessionError } from '../sessions.js';
import { tr } from '../i18n.js';
import { LEVELS } from '../world/levels.js';

const panel = () => document.getElementById('loading');

// Text und Fortschritt (0 bis 1); ohne Fortschritt ein laufender Balken
export function showLoading(text, progress = null) {
  const el = panel();
  if (!el) return;
  el.querySelector('.loading-text').textContent = text;
  el.classList.toggle('busy', progress === null);
  if (progress !== null) setLoadingProgress(progress);
  el.classList.add('show');
}

// Hintergrund von Lade- und Startbildschirm: Bildschirmfoto dieser Welt (gibt es keins, bleibt das bisherige)
// (die Abschnitte des Tierparks haben je ein eigenes Bild)
const BACKGROUNDS = ['park', 'park2', 'park3', 'park4', 'meadow', 'forest', 'savanna', 'asia', 'jungle', 'ice', 'reef', 'aquarium'];
export function setLoadingBackground(level) {
  level = LEVELS[level]?.expedition ?? level; // Expedition: Bild ihrer Welt
  if (BACKGROUNDS.includes(level)) document.documentElement.style.setProperty('--bg', `url(assets/bg/bg_${level}.jpg)`);
}

export function setLoadingProgress(p) {
  const bar = panel()?.querySelector('.loading-fill');
  if (bar) bar.style.width = `${Math.round(Math.min(1, Math.max(0, p)) * 100)}%`;
}

export function hideLoading() {
  panel()?.classList.remove('show');
}

// Fehler, während die Ladeanzeige zu sehen ist: Meldung mit Ausweg statt ewigem Laden
export function setupLoadingErrors() {
  // where: Stelle im Code (Datei:Zeile:Spalte, im fertigen Spiel die gebündelte Datei) – für die Liste der Spielrunden
  const onError = (message, where = '') => {
    const el = panel();
    if (!el?.classList.contains('show') || el.classList.contains('failed')) return;
    save.broken = true; // ab jetzt nicht mehr speichern (der halbe Stand würde den echten überschreiben)
    sessionError(`${message}${where ? ` @ ${where}` : ''}`); // in der Liste der Spielrunden: welcher Fehler
    el.classList.add('failed');
    el.classList.remove('busy');
    el.querySelector('.loading-text').textContent = tr('Hoppla – beim Laden ist etwas schiefgegangen.', 'Oops – something went wrong while loading.');
    const box = el.querySelector('.loading-box');
    box.insertAdjacentHTML(
      'beforeend',
      `<p class="loading-error">${String(message).replace(/[<>&]/g, '')}</p>
       <button class="start-btn" data-fix="park">${tr('Im Tierpark weiterspielen', 'Continue in the zoo')}</button>
       <button class="start-btn" data-fix="repair">${tr('Spielstand reparieren', 'Repair saved game')}<small>${tr('Tiere in Gehegen und Becken, Herzen und Ausbauten bleiben', 'Animals in enclosures and tanks, hearts and upgrades stay')}</small></button>`,
    );
    box.onclick = (e) => {
      const fix = e.target.closest('[data-fix]')?.dataset.fix;
      if (!fix) return;
      repairSave(fix);
      location.reload();
    };
  };
  // erste Code-Stelle aus dem Stacktrace (nur Dateiname:Zeile:Spalte)
  const at = (stack) => String(stack ?? '').split('\n').find((l) => /:\d+:\d+/.test(l))?.match(/([^/\s(]+:\d+:\d+)/)?.[1] ?? '';
  window.addEventListener('error', (e) => onError(e.message || e.error, e.filename ? `${e.filename.split('/').pop()}:${e.lineno}:${e.colno}` : at(e.error?.stack)));
  window.addEventListener('unhandledrejection', (e) => onError(e.reason?.message ?? e.reason, at(e.reason?.stack)));
}

// erst die Anzeige zeichnen lassen, dann die (lange, blockierende) Arbeit: sonst sieht man sie nie
export function afterPaint(fn) {
  requestAnimationFrame(() => requestAnimationFrame(fn));
}
