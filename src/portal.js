// CrazyGames (Portal-Build, npm run portal): das SDK aus dem <head> (vite.config.js) starten und nutzen.
//  - Speichern über SDK.data statt localStorage (so wandert der Spielstand mit dem CrazyGames-Konto mit; Gäste speichert
//    das SDK selbst im Browser). Grenze 1 MB, ein voller Park braucht etwa 10 KB.
//  - gameplayStart/gameplayStop: wann gespielt wird (Spiel läuft) und wann nicht (Startbildschirm, Menü)
//  - loadingStart/loadingStop um das Laden der Bilder
//  - muteAudio: schaltet CrazyGames den Ton aus, ist das Spiel stumm
// Außerhalb des Portals (eigene Seite, Tablet) tut hier nichts etwas.
// eslint-disable-next-line no-undef
export const PORTAL = typeof __PORTAL__ !== 'undefined' && __PORTAL__;
// eigene Seite: Spielstatistik und Postfach laufen auch im Portal über sie (sessions.js, ui/mailbox.js)
export const SITE = 'https://my-little-zoo-game.com';

let sdk = null; // das SDK, wenn es läuft (Umgebung 'crazygames' oder 'local')
let playing = false;

export async function initPortal() {
  if (!PORTAL) return;
  const S = window.CrazyGames?.SDK;
  if (!S) return;
  try {
    await S.init();
    if (S.environment !== 'disabled') sdk = S;
    // Handy oder Tablet laut CrazyGames: Touch-Steuerung gleich an (sonst erst bei der ersten Berührung, siehe touch.js)
    const device = S.user?.systemInfo?.device?.type;
    if (device === 'mobile' || device === 'tablet') document.body.classList.add('touch');
    migrateLocalSave('henrik-spiel-save'); // (Schlüssel wie KEY in save.js)
  } catch {
    sdk = null;
  }
}

export const portalSdk = () => sdk;

// Speicher: im Portal SDK.data, sonst localStorage (gleiche Aufrufe)
export const storage = {
  getItem(key) {
    try {
      return sdk ? sdk.data.getItem(key) : localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    if (sdk) sdk.data.setItem(key, value);
    else localStorage.setItem(key, value);
  },
  removeItem(key) {
    try {
      if (sdk) sdk.data.removeItem(key);
      else localStorage.removeItem(key);
    } catch {}
  },
};

// alter Spielstand im Browser (z. B. aus der Zeit vor dem SDK) einmal ins SDK übernehmen
export function migrateLocalSave(key) {
  if (!sdk) return;
  try {
    const local = localStorage.getItem(key);
    if (local && !sdk.data.getItem(key)) sdk.data.setItem(key, local);
  } catch {}
}

const call = (fn) => {
  try {
    fn?.();
  } catch {}
};

export function gameplayStart() {
  if (!sdk || playing) return;
  playing = true;
  call(() => sdk.game.gameplayStart());
}

export function gameplayStop() {
  if (!sdk || !playing) return;
  playing = false;
  call(() => sdk.game.gameplayStop());
}

export const loadingStart = () => sdk && call(() => sdk.game.loadingStart());
export const loadingStop = () => sdk && call(() => sdk.game.loadingStop());

// Ton aus, solange CrazyGames es will (Einstellung des Portals geht vor)
export function followMute(phaserGame) {
  if (!sdk) return;
  const apply = () => (phaserGame.sound.mute = !!sdk.game.settings?.muteAudio);
  apply();
  call(() => sdk.game.addSettingsChangeListener(apply));
}
