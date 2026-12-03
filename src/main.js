import Phaser from 'phaser';
import BootScene from './scenes/BootScene.js';
import GardenScene from './scenes/GardenScene.js';
import { setupTouchControls } from './ui/touch.js';
import { setupUpdateCheck } from './update.js';
import { setDeviceInfo, setupSessions } from './sessions.js';
import { setupMailbox } from './ui/mailbox.js';
import { followMute, initPortal } from './portal.js';
import { setupLoadingErrors } from './ui/loading.js';
import { setupAutosave } from './save.js';
import { setupScrollbars } from './ui/scrollbar.js';
import { gpu, watchGpuTextures } from './gpuTextures.js';
import { game as gameState } from './state.js';
import { setupDiag } from './diag.js';
import { versionLoaderUrls } from './assetVersions.js';
import { loadedGroupNames } from './scenes/BootScene.js';
import { coatJobs } from './animals/coats.js';
import { LEVEL_ID } from './world/map.js';

versionLoaderUrls(); // Bilder und Töne über gestempelte Adressen laden (dürfen im Browser bleiben, siehe assetVersions.js)
setupTouchControls();
setupMailbox(); // Postfach: kam eine Antwort vom Entwickler? (roter Punkt am Menü-Knopf)
setupUpdateCheck();
setupSessions();
setupScrollbars(); // dicker Scrollbalken an allen Tafeln (auf dem Handy sonst unsichtbar)
setupLoadingErrors(); // statt ewig zu laden: Fehler zeigen und Ausweg anbieten
setupAutosave(); // alle 5 Minuten und wenn die Seite in den Hintergrund geht (Tab zu, Tablet weggewischt)

// in der vollen Auflösung des Displays zeichnen (sonst vergrößert der Browser das Bild und es wird unscharf);
// höchstens doppelt, damit das Tablet nicht zu viele Pixel malen muss
// zum Ausprobieren auf dem Tablet: ?dpr=1.5 (weniger Pixel) und ?fps (Bilder pro Sekunde oben links)
const params = new URLSearchParams(location.search);
const DPR = Math.min(window.devicePixelRatio || 1, Number(params.get('dpr')) || 2);
const parent = document.getElementById('game');
const size = () => [Math.round(parent.clientWidth * DPR), Math.round(parent.clientHeight * DPR)];

// im CrazyGames-Portal erst das SDK starten (es lädt dabei auch den Spielstand, siehe portal.js), dann das Spiel
function startGame() {
  const game = new Phaser.Game({
    type: params.has('canvas') ? Phaser.CANVAS : Phaser.AUTO, // (?canvas: wie ein Rechner ohne WebGL, zum Testen)
    parent,
    backgroundColor: '#4f8a2f',
    roundPixels: true,
    powerPreference: 'high-performance', // auf dem Tablet die schnellere Grafik nutzen
    scale: {
      mode: Phaser.Scale.NONE,
      width: size()[0],
      height: size()[1],
      zoom: 1 / DPR, // Spielfläche in Display-Pixeln, auf der Seite so groß wie das Fenster
    },
    scene: [BootScene, GardenScene],
  });
  if (import.meta.env.DEV) {
    // nur beim Entwickeln (vite): für Tests im Browser
    window.__game = game;
    window.__state = gameState;
  }
  game.events.once(Phaser.Core.Events.READY, () => setDeviceInfo(game.renderer)); // (für Fehlermeldungen: WebGL oder Canvas, Grafikchip)
  watchGpuTextures(game); // Bilder erst beim Malen auf die Grafikkarte (sonst friert das Tablet ein)
  setupDiag(game, { level: () => LEVEL_ID ?? null, groups: loadedGroupNames, coatJobs }); // nur mit ?diag: Messwerte an den Server (diag.js)
  window.addEventListener('resize', () => game.scale.resize(...size()));
  // iPhone/iPad: nach dem Wechsel in eine andere App bleibt der Ton stumm (AudioContext „interrupted“), bis man ihn bei
  // einer Berührung wieder anwirft
  const wakeAudio = () => {
    const ctx = game.sound?.context;
    if (ctx && ctx.state !== 'running') ctx.resume?.().catch(() => {});
  };
  for (const ev of ['touchend', 'pointerdown', 'keydown']) window.addEventListener(ev, wakeAudio, { passive: true });
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && wakeAudio());
  if (params.has('fps')) {
    const box = Object.assign(document.createElement('div'), { style: 'position:fixed;left:4px;bottom:4px;z-index:99;max-width:60vw;font:bold 14px monospace;color:#fff;background:#000a;padding:2px 6px;pointer-events:none' });
    document.body.append(box);
    // zur Fehlersuche auf dem Tablet: verlorene Grafik (WebGL-Kontext), Fehler beim Hochladen, letzter Absturz
    const diag = { lost: 0, restored: 0, error: '' };
    window.addEventListener('error', (e) => (diag.error = e.message));
    window.addEventListener('unhandledrejection', (e) => (diag.error = String(e.reason)));
    game.events.once(Phaser.Core.Events.READY, () => {
      game.canvas.addEventListener('webglcontextlost', () => diag.lost++);
      game.canvas.addEventListener('webglcontextrestored', () => diag.restored++);
    });
    setInterval(() => {
      const gl = game.renderer?.gl;
      box.textContent = `${Math.round(game.loop.actualFps)} fps · ${game.canvas.width}×${game.canvas.height} · ${Math.round(gpu.bytes / 2 ** 20)} MB` +
        ` · ${gl ? `WebGL max ${gl.getParameter(gl.MAX_TEXTURE_SIZE)}` : 'Canvas'} · hoch ${gpu.uploads} · GL-Fehler ${gpu.errors}` +
        ` · verloren ${diag.lost}/${diag.restored}${diag.error ? ` · ${diag.error}` : ''}`;
    }, 500);
  }
  followMute(game); // (Portal: Ton aus, wenn CrazyGames es will)
}
initPortal().then(startGame);
