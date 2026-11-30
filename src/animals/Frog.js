// Frosch: hüpft in regelmäßigen Abständen auf einem kleinen Kreis um seinen Platz herum.
// Ist der nächste Punkt auf dem Kreis versperrt (Wasser, Baum …), dreht er um.
// Über die Seerosen (docs/plan-wiese.md): Liegt ein See mit Seerosen in der Nähe (scene.lilyPadSpots, siehe
// MeadowLife.js) und kommt man nah, hüpft er in Sätzen über den See: Ziele sind die Seerosen und Uferstellen direkt am
// Wasser, jeder Satz höchstens MAX_JUMP weit (lieber auf eine Seerose, zwischendurch auch mal ans Ufer und wieder aufs
// Wasser), insgesamt PAD_HOPS Sätze, weg vom Spieler. Der letzte Satz geht immer ans Ufer – erst dort, an Land, lässt er
// sich fangen. Ohne See wie bisher.
import Phaser from 'phaser';
import Animal from './Animal.js';
import { tileToWorld, worldToTile } from '../world/iso.js';
import { MAP_H, MAP_W, charAt, isBlocked } from '../world/map.js';

const HOP_EVERY = 1.2; // Sekunden zwischen zwei Sprüngen
const HOP_TIME = 0.35; // Dauer eines Sprungs
const HOP_HEIGHT = 8; // so hoch springt er
const CIRCLE_R = 22; // Radius des Kreises
const STEPS = 8; // Sprünge für eine ganze Runde
// Sprung-Bilder je Aussehen (grün bzw. Skin), von vorne und hinten (siehe tools/prepare-characters.js): sitzen, ducken,
// Flug, landen (Bilder von, bis). Im Flug ist der Frosch im Bild selbst angehoben, er wird dann nicht zusätzlich
// hochgesetzt. Dazwischen sitzt er: mit Sitz-Animation (kind.anims, wie bei den anderen Tieren), sonst auf dem Sitzbild
const HOP_SHEETS = {
  frog: {
    down: { key: 'frog_hop', sit: 0, crouch: [3, 9], air: [10, 14], land: [15, 18] },
    up: { key: 'frog_hop_back', sit: 0, crouch: [3, 8], air: [9, 14], land: [15, 17] },
  },
  frog2: { // Sitzbild vorne: Bild 3 (in 0 und 1 blinzelt er)
    down: { key: 'frog2_hop', sit: 3, crouch: [5, 8], air: [9, 14], land: [15, 17] },
    up: { key: 'frog2_hop_back', sit: 0, crouch: [10, 16], air: [17, 23], land: [24, 28] },
  },
};
const CROUCH_TIME = 0.3; // so lange duckt er sich vor dem Absprung
// über die Seerosen
const PAD_REVEAL = 56; // so nah (Pixel, Kachel-Proportionen) heran, dann springt er los
const PAD_SEARCH = 240; // so nah muss eine Seerose liegen, damit er überhaupt über den See hüpft (Pixel, Kachel-Proportionen)
const MAX_JUMP = 140; // so weit geht ein Satz höchstens (etwa vier Kacheln) …
const MIN_JUMP = 55; // … und mindestens (keine Mini-Hüpfer)
const PAD_HOPS = 3; // so viele Sätze über den See, dann ans Ufer
const PAD_BONUS = 1.2; // Seerosen sind als Ziel klar lieber als Uferstellen (die nur als Zwischenschritt) …
const AWAY = 0.5; // … und etwas lieber weg vom Spieler
const PAD_WAIT = 0.6; // so lange sitzt er an jedem Zwischenziel
const LONG_HOP = 0.5; // ein Satz dauert so lange …
const LONG_HEIGHT = 14; // … und geht so hoch
const SHORE_NEAR = 0.4; // der Platz am Ufer zum Schluss: lieber einer, der nicht zu weit vom Spieler liegt
const SHORE_AROUND = 5; // Uferstellen (Land direkt am Wasser) sucht das Spiel so weit (Kacheln) um die Seerosen
const dist = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 2);
const LAND_TIME = 0.25; // so lange dauert das Landen

export default class Frog extends Animal {
  constructor(scene, x, y) {
    super(scene, x, y, 'frog');
    this.center = { x, y };
    this.step = Phaser.Math.Between(0, STEPS - 1);
    this.turn = Math.random() < 0.5 ? 1 : -1; // Richtung im oder gegen den Uhrzeigersinn
    this.hopTimer = Phaser.Math.FloatBetween(0, HOP_EVERY); // nicht alle gleichzeitig
    this.hopT = -1; // < 0: gerade kein Sprung
    this.jump = 0;
    this.sinceLand = Infinity; // Zeit seit der letzten Landung
    Object.assign(this, this.circlePoint(this.step));
  }

  // Punkt auf dem Kreis (flach gedrückt wie die Kacheln)
  circlePoint(step) {
    const a = (step / STEPS) * Math.PI * 2;
    return { x: this.center.x + Math.cos(a) * CIRCLE_R, y: this.center.y + (Math.sin(a) * CIRCLE_R) / 2 };
  }

  updateFree(dt, player) {
    if (this.state === 'penned') return super.updateFree(dt, player); // im Gehege hüpft er frei herum

    this.sinceLand += dt;
    // laufender Sprung
    if (this.hopT >= 0) {
      this.hopT += dt;
      const t = Math.min(1, this.hopT / (this.hopDur ?? HOP_TIME));
      this.x = this.from.x + (this.to.x - this.from.x) * t;
      this.y = this.from.y + (this.to.y - this.from.y) * t;
      this.jump = Math.sin(Math.PI * t) * (this.hopHeight ?? HOP_HEIGHT);
      if (t >= 1) {
        this.hopT = -1;
        this.sinceLand = 0;
        this.hopDur = null;
        this.hopHeight = null;
        if (this.pads && !this.pads.at.shore) this.splash(); // auf der Seerose gelandet: Ring auf dem Wasser
      }
      return false;
    }
    if (this.updatePads(dt, player)) return false;

    this.hopTimer -= dt;
    if (this.hopTimer > 0) return false;
    this.hopTimer = HOP_EVERY;

    // nächster Punkt auf dem Kreis; versperrt: umdrehen; auch dort versperrt: sitzen bleiben
    let next = this.step + this.turn;
    let target = this.circlePoint(next);
    if (this.blocked(target.x, target.y)) {
      this.turn = -this.turn;
      next = this.step + this.turn;
      target = this.circlePoint(next);
      if (this.blocked(target.x, target.y)) return false;
    }
    this.step = (next + STEPS) % STEPS;
    this.from = { x: this.x, y: this.y };
    this.to = target;
    this.hopT = 0;
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    if (Math.abs(dx) > 0.5) this.faceX = Math.sign(dx);
    if (Math.abs(dy) > 0.5) this.faceY = Math.sign(dy);
    return false;
  }

  // weiter Satz zu einem Punkt (Seerose oder Ufer)
  longHop(to) {
    this.from = { x: this.x, y: this.y };
    this.to = { x: to.x, y: to.y };
    this.hopT = 0;
    this.hopDur = LONG_HOP;
    this.hopHeight = LONG_HEIGHT;
    const dx = to.x - this.x;
    const dy = to.y - this.y;
    if (Math.abs(dx) > 0.5) this.faceX = Math.sign(dx);
    if (Math.abs(dy) > 0.5) this.faceY = Math.sign(dy);
  }

  // Uferstellen rund um die Seerosen: Land direkt am Wasser, das man zu Fuß erreicht (einmal je Gebiet, in der Szene
  // gemerkt) – sonst landet er in einer Ecke zwischen Bäumen und lässt sich nie fangen
  shoreSpots() {
    const scene = this.scene;
    if (scene.frogShoreSpots) return scene.frogShoreSpots;
    const pads = scene.lilyPadSpots ?? [];
    const out = [];
    const water = (tx, ty) => charAt(tx, ty) === '~';
    // begehbares Land, das vom Spieler aus erreichbar ist (Flutfüllung über die Kacheln)
    const start = worldToTile(scene.player.x, scene.player.y);
    const reach = new Set([start.tx + ',' + start.ty]);
    const todo = [start];
    while (todo.length) {
      const { tx, ty } = todo.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = tx + dx;
        const ny = ty + dy;
        const k = nx + ',' + ny;
        if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H || reach.has(k) || water(nx, ny) || isBlocked(nx, ny)) continue;
        reach.add(k);
        todo.push({ tx: nx, ty: ny });
      }
    }
    for (let ty = 1; ty < MAP_H - 1; ty++) {
      for (let tx = 1; tx < MAP_W - 1; tx++) {
        if (water(tx, ty) || isBlocked(tx, ty) || !reach.has(tx + ',' + ty)) continue;
        if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => water(tx + dx, ty + dy))) continue;
        if (!pads.some((q) => Math.abs(q.tx - tx) <= SHORE_AROUND && Math.abs(q.ty - ty) <= SHORE_AROUND)) continue;
        const p = tileToWorld(tx, ty);
        if (!this.blocked(p.x, p.y)) out.push({ tx, ty, x: p.x, y: p.y, shore: true, frog: null });
      }
    }
    return (scene.frogShoreSpots = out);
  }

  // über den See ans Ufer; gibt true zurück, solange er dabei ist (dann hüpft er nicht im Kreis)
  updatePads(dt, player) {
    if (this.padsDone) return false;
    const pads = this.scene.lilyPadSpots ?? [];
    const free = (q) => !q.frog || q.frog === this;
    if (!this.pads) {
      if (dist(this, player) >= PAD_REVEAL) return false;
      if (!pads.some((q) => dist(q, this) < PAD_SEARCH)) {
        this.padsDone = true; // kein See mit Seerosen in der Nähe: ein ganz normaler Frosch
        return false;
      }
      this.pads = { at: { x: this.x, y: this.y }, left: PAD_HOPS, wait: 0, seen: [] };
    }
    const st = this.pads;
    st.wait -= dt;
    if (st.wait > 0) return true;
    if (st.at.frog === this) st.at.frog = null;
    // nächstes Zwischenziel: Seerose oder Uferstelle in Reichweite, weg vom Spieler, lieber eine Seerose
    const reach = (q) => free(q) && !st.seen.includes(q) && dist(q, st.at) <= MAX_JUMP && dist(q, st.at) >= MIN_JUMP;
    const score = (q) => (dist(q, player) / MAX_JUMP) * AWAY + (q.shore ? 0 : PAD_BONUS) - (st.lastShore && q.shore ? 2 : 0); // (nicht zweimal hintereinander ans Ufer)
    const next = st.left > 1 ? [...pads, ...this.shoreSpots()].filter(reach).sort((a, b) => score(b) - score(a))[0] : null;
    if (next) {
      next.frog = this;
      st.seen.push(next);
      st.at = next;
      st.lastShore = !!next.shore;
      st.left--;
      st.wait = PAD_WAIT; // (zählt erst nach der Landung: während des Satzes läuft updatePads nicht)
      this.longHop(next);
      return true;
    }
    // zum Schluss ans Ufer: in Reichweite, nicht zu weit vom Spieler (hier lässt er sich fangen). Steht er schon am Ufer,
    // bleibt er gleich dort (kein Mini-Hüpfer)
    const shores = this.shoreSpots().filter((q) => free(q) && dist(q, st.at) <= MAX_JUMP && q !== st.at);
    const end = st.at.shore ? st.at : shores.sort((a, b) => dist(a, st.at) + dist(a, player) * SHORE_NEAR - (dist(b, st.at) + dist(b, player) * SHORE_NEAR))[0]
      ?? (st.at.shore ? null : this.shoreSpots().filter(free).sort((a, b) => dist(a, st.at) - dist(b, st.at))[0]);
    this.pads = null;
    this.padsDone = true;
    const land = end ?? (st.at.shore ? st.at : null); // (steht er schon am Ufer und es gibt nichts Besseres: bleibt er dort)
    if (land) {
      if (land !== st.at) this.longHop(land);
      // danach hüpft er dort im Kreis (Mittelpunkt so, dass der Landepunkt auf dem Kreis liegt)
      this.center = { x: land.x - CIRCLE_R, y: land.y };
      this.step = 0;
      this.hopTimer = HOP_EVERY * 2;
    }
    return true;
  }

  // auf den Seerosen (oder im Sprung dorthin): nicht zu fangen
  canBeCaughtNow() {
    if (this.pads) return false;
    return super.canBeCaughtNow();
  }

  destroy() {
    if (this.pads?.at?.frog === this) this.pads.at.frog = null;
    super.destroy();
  }

  // Sprung-Sheet für Aussehen und Blickrichtung, oder null
  hopSheet() {
    const set = HOP_SHEETS[this.skin ?? 'frog'];
    const s = set && (this.faceY > 0 ? set.down : set.up);
    return s && this.scene.textures.exists(s.key) ? s : null;
  }

  // Bild aus dem Sprung-Sheet: in der Wildnis passend zum Stand des Sprungs, im Sitzen ohne Sitz-Animation das Sitzbild;
  // sonst null (dann wie die anderen Tiere: Sitz-Animation, im Gehege und beim Folgen die Sprung-Animation beim Laufen)
  hopFrame(moving) {
    const s = this.hopSheet();
    if (!s) return null;
    const span = ([a, b], t) => a + Math.min(b - a, Math.floor(Math.max(0, t) * (b - a + 1)));
    if (this.state === 'wild') {
      if (this.hopT >= 0) return span(s.air, this.hopT / (this.hopDur ?? HOP_TIME));
      if (this.sinceLand < LAND_TIME) return span(s.land, this.sinceLand / LAND_TIME);
      if (this.hopTimer < CROUCH_TIME) return span(s.crouch, 1 - this.hopTimer / CROUCH_TIME);
    }
    if (!moving && !this.animSet()?.idleDown) return s.sit;
    return null;
  }

  render(moving) {
    const frame = this.hopFrame(moving);
    if (frame !== null) {
      const key = this.hopSheet().key;
      this.sprite.stop();
      if (this.sprite.texture.key !== key) this.sprite.setTexture(key);
      this.sprite.setFrame(frame).setFlipX(this.faceX < 0);
      this.placeSprite(false);
      // Schatten bleibt am Boden und wird beim Sprung kleiner
      if (this.state === 'wild') this.shadow.setScale((this.baby ? 0.6 : 1) * (1 - this.jump / 20));
      return;
    }
    super.render(moving);
    if (this.state !== 'wild') return;
    // Sprung ohne Sprung-Bilder: Frosch hebt ab, Schatten bleibt am Boden und wird kleiner
    this.sprite.y -= this.jump;
    this.shadow.setScale((this.baby ? 0.6 : 1) * (1 - this.jump / 20));
  }
}
