// Aufruf: node tools/portal-download.cjs   (nach npm run portal; im Bash-Tool mit dangerouslyDisableSandbox)
// Misst wie CrazyGames die „initial download size“: alles, was bis zum ersten gameplayStart des SDK geladen wird (hier:
// bis die Herzanzeige erscheint, das ist gleich danach).
// Grenzen dort: über 50 MB wird abgelehnt, über 20 MB nicht auf der Handy-Startseite gezeigt.
// Startet dist-portal/ auf Port 5182 (vite preview), spielt am PC, am Tablet und am Handy je ein neues Spiel an.
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

function loadPlaywright() {
  try {
    return require('playwright');
  } catch {}
  const cache = path.join(process.env.LOCALAPPDATA ?? '', 'npm-cache', '_npx');
  for (const d of fs.existsSync(cache) ? fs.readdirSync(cache) : []) {
    const p = path.join(cache, d, 'node_modules', 'playwright');
    if (fs.existsSync(p)) return require(p);
  }
  console.error('Playwright fehlt: einmal "npx playwright install chromium" ausführen.');
  process.exit(1);
}

const PORT = 5182;
const url = `http://localhost:${PORT}/`;
const up = () => new Promise((res) => http.get(url, (r) => (r.resume(), res(true))).on('error', () => res(false)));
const SIZES = { PC: [1400, 800, false], Tablet: [1280, 800, true], Handy: [844, 390, true] };

(async () => {
  const root = path.join(__dirname, '..');
  const server = spawn('npx', ['vite', 'preview', '--outDir', 'dist-portal', '--port', String(PORT), '--strictPort'], { cwd: root, shell: true, stdio: 'ignore' });
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  try {
    for (const [name, [w, h, touch]] of Object.entries(SIZES)) {
      const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
      let bytes = 0;
      let counting = true;
      let files = 0;
      page.on('response', async (res) => {
        if (!counting) return;
        try {
          const body = await res.body();
          if (counting) {
            bytes += body.length;
            files++;
          }
        } catch {}
      });
      await page.addInitScript(() => localStorage.setItem('my-little-zoo-tour', '1')); // Vorschau überspringen
      await page.goto(`${url}?test`);
      await (await page.waitForSelector('[data-act=new]', { timeout: 60000 })).click();
      // (gameplayStart kommt direkt beim Start des Spiels, die Herzanzeige gleich danach; weitere Pakete laden erst beim
      // Betreten anderer Welten, siehe whenGroupsLoaded in src/scenes/BootScene.js)
      await page.waitForFunction(() => document.querySelector('#hud .hearts'), null, { timeout: 180000 });
      counting = false;
      console.log(`${name}: bis zum ersten gameplayStart ${files} Dateien, ${(bytes / 1e6).toFixed(1)} MB (unkomprimiert übertragen)`);
      await page.close();
    }
  } finally {
    await browser.close();
    server.kill();
    spawn('taskkill', ['/pid', String(server.pid), '/t', '/f'], { stdio: 'ignore' });
  }
})();
