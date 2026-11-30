// Schaf und die anderen Hoftiere (Kuh, Schwein, Ziege): laufen gemütlich herum und senken in regelmäßigen Abständen den
// Kopf zum Grasen – draußen wie im Streichelzoo.
// Draußen stehen sie in kleinen Herden („Nachzügler“, docs/plan-wiese.md): Ein Tier mitten in der Herde lässt sich nicht
// fangen. Läuft man hinein, stiebt die Herde auseinander und ein Tier wird abgetrennt – das fängt man, bevor es zur Herde
// zurückgetrottet ist (sonst einfach noch einmal hineinlaufen). Die Herde selbst flieht nicht weit.
import Phaser from 'phaser';
import Animal, { DODGE_SPEED } from './Animal.js';

const GRAZE_EVERY = [6, 12]; // Sekunden zwischen zwei Grasepausen
const GRAZE_TIME = [3, 6]; // so lange grast es

// Herde (Abstände in Pixeln, gemessen in Kachel-Proportionen wie die Leine, siehe Animal.pickWander)
const FLOCK_R = 46; // so weit grasen die Tiere um die Mitte ihrer Herde
const SPLIT_DIST = 50; // so nah muss man an ein Tier der Herde, damit sie auseinanderstiebt
const SPLIT_COOLDOWN = 2.5; // Sekunden, bis sie danach wieder auseinanderstieben kann
const FLEE_TIME = 0.9; // so lange rennt die Herde geschlossen vom Spieler weg (Tempo: DODGE_SPEED in Animal.js) …
const FLEE_SPREAD = 0.12; // … alle in fast dieselbe Richtung (Streuung im Bogenmaß), damit sie zusammenbleibt
const ISO_RUN = 0.9; // das abgetrennte Tier läuft so lange in eine ganz andere Richtung …
const ISO_RUN_SPEED = 3; // … so viel schneller als sonst …
const ISO_SIDE = 0.5; // … zur Seite der Herdenrichtung (Anteil eines halben Kreises) …
const NOT_TOWARD = Math.PI * 0.55; // … aber höchstens so weit von „weg vom Spieler“ (nie auf ihn zu)
const ISO_WAIT = 4; // so lange steht es dann allein da und schaut sich um
const MARK_AFTER = 1; // das kleine „?“ erscheint erst nach so vielen Sekunden Stehen
const LOOK_EVERY = 1.1; // dabei dreht es alle so viele Sekunden den Kopf
const BACK_SPEED = 0.8; // dann trottet es gemächlich zurück (bis es wieder bei der Herde ist, lässt es sich fangen)
const REGROUP = 1.4; // ein Tier der Herde, das weiter als so viele FLOCK_R von der Mitte steht, …
const REGROUP_SPEED = 1.8; // … läuft so viel schneller als sonst zur Herde zurück …
const REGROUP_DONE = 0.7; // … bis es näher als so viele FLOCK_R an der Mitte ist
const CALM_TIME = [1.5, 3]; // nach dem Wegrennen grasen die Tiere erst einmal so lange (Sekunden)
const dist = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 2);

// wie weit ein Tier von x/y aus in Richtung angle frei laufen kann (höchstens want Pixel)
function freeRun(a, x, y, angle, want) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  for (let d = 6; d <= want; d += 6) if (a.blocked(x + dx * d, y + dy * d)) return d - 6;
  return want;
}

// freieste Richtung nahe der gewünschten (höchstens maxTurn daneben); notFrom: nie entgegen dieser Richtung (mehr als
// NOT_TOWARD daneben, z. B. nicht auf den Spieler zu). { angle, free, score }
function bestRun(a, x, y, want, dist, maxTurn, notFrom = null) {
  let best = null;
  for (let k = 0; k <= 8; k++) {
    for (const sign of k ? [1, -1] : [1]) {
      const turn = sign * k * (maxTurn / 8);
      const angle = want + turn;
      if (notFrom != null && Math.abs(Phaser.Math.Angle.Wrap(angle - notFrom)) > NOT_TOWARD) continue;
      const free = freeRun(a, x, y, angle, dist);
      const score = free / dist - Math.abs(turn) * 0.15;
      if (!best || score > best.score) best = { angle, free, score };
    }
  }
  return best ?? { angle: want, free: 0, score: -1 };
}

// Herde anlegen (order: in dieser Reihenfolge werden Tiere abgetrennt, z. B. beim festgelegten ersten Besuch der Wiese)
export function makeFlock(members, order = null) {
  const f = { members: [...members], x: 0, y: 0, cooldown: 0, order: order ? [...order] : null, frame: -1 };
  for (const a of members) {
    a.flock = f;
    f.x += a.x / members.length;
    f.y += a.y / members.length;
  }
  return f;
}

// einmal je Bild (vom ersten Tier der Herde, das dran ist): Leinen, Abkühlzeit, auseinanderstieben
function updateFlock(f, dt, player, scene) {
  if (f.frame === scene.game.loop.frame) return;
  f.frame = scene.game.loop.frame;
  f.members = f.members.filter((a) => a.state === 'wild' && scene.animals.includes(a));
  f.cooldown -= dt;
  for (const a of f.members) if (!a.isolated) a.leash = { x: f.x, y: f.y, r: FLOCK_R };
  if (f.cooldown > 0 || f.members.length < 2 || f.members.some((a) => a.isolated)) return;
  const nearest = f.members.reduce((best, a) => (!best || dist(a, player) < dist(best, player) ? a : best), null);
  if (dist(nearest, player) >= SPLIT_DIST) return;
  let iso = null;
  while (!iso && f.order?.length) {
    const next = f.order.shift();
    if (f.members.includes(next)) iso = next;
  }
  iso ??= nearest;
  // die Herde rennt geschlossen vom Spieler weg (alle fast in dieselbe Richtung) und sammelt sich dort wieder; das
  // abgetrennte Tier läuft schräg zur Seite, ebenfalls vom Spieler weg, und steht danach sichtbar allein. Beide nehmen
  // eine Richtung ohne Zaun, Auto oder Wasser im Weg (die freieste nahe der gewünschten)
  const run = nearest.kind.speed * DODGE_SPEED * FLEE_TIME; // so weit kommt die Herde
  const herd = bestRun(nearest, f.x, f.y, Math.atan2(f.y - player.y, f.x - player.x), run, Math.PI * 0.6);
  f.x += Math.cos(herd.angle) * herd.free;
  f.y += Math.sin(herd.angle) * herd.free;
  for (const a of f.members) {
    if (a === iso) continue;
    a.grazing = false;
    a.afterFlee = true; // (danach erst einmal grasen, siehe updateFree)
    a.dodgeTime = FLEE_TIME;
    a.dodgeAway = herd.angle + Phaser.Math.FloatBetween(-FLEE_SPREAD, FLEE_SPREAD);
  }
  // das abgetrennte: zur Seite der Herdenrichtung, aber nie auf den Spieler zu
  const isoRun = iso.kind.speed * ISO_RUN_SPEED * ISO_RUN;
  const fromPlayer = Math.atan2(iso.y - player.y, iso.x - player.x);
  const sides = [1, -1].map((side) => bestRun(iso, iso.x, iso.y, herd.angle + side * Math.PI * ISO_SIDE, isoRun, Math.PI * 0.3, fromPlayer));
  const side = sides[0].score >= sides[1].score ? sides[0] : sides[1];
  iso.grazing = false;
  iso.isolated = { phase: 'run', t: ISO_RUN, look: LOOK_EVERY, angle: side.angle };
  f.cooldown = SPLIT_COOLDOWN;
  const call = 'animal_' + iso.species;
  if (scene.cache.audio.exists(call)) scene.sound.play(call, { volume: 0.35 });
}

export default class Sheep extends Animal {
  constructor(scene, x, y, species = 'sheep') {
    super(scene, x, y, species);
    this.grazing = false;
    this.grazeTime = Phaser.Math.FloatBetween(1, GRAZE_EVERY[1]); // nicht alle gleichzeitig
  }

  updateFree(dt, player) {
    if (this.state === 'following' || this.state === 'trapped') {
      this.grazing = false;
      return super.updateFree(dt, player);
    }
    if (this.flock && this.state === 'wild') {
      updateFlock(this.flock, dt, player, this.scene);
      if (this.isolated) return this.updateIsolated(dt);
      // versprengt (z. B. an einem Zaun abgerutscht): zügig zurück zur Herde, damit sie wieder zusammensteht
      // (einmal losgelaufen, bis es wirklich wieder mittendrin ist – sonst wechselt es an der Grenze in jedem Bild
      // zwischen Zurücklaufen und Herumlaufen und zappelt)
      const f = this.flock;
      const far = dist(this, f);
      if (far > FLOCK_R * REGROUP) this.regrouping = true;
      else if (far < FLOCK_R * REGROUP_DONE) this.regrouping = false;
      if (this.regrouping) {
        this.grazing = false;
        const d = Math.hypot(f.x - this.x, f.y - this.y);
        const step = this.kind.speed * REGROUP_SPEED * dt;
        if (this.move(((f.x - this.x) / d) * step, ((f.y - this.y) / d) * step)) return true;
        this.regrouping = false; // (kommt nicht weiter: dann eben dort grasen)
        this.afterFlee = true;
      }
      // nach dem Wegrennen (bzw. Zurücklaufen) erst einmal stehen bleiben und grasen – wie Schafe, die sich beruhigen
      if (this.afterFlee) {
        this.afterFlee = false;
        this.grazing = true;
        this.grazeTime = Phaser.Math.FloatBetween(...CALM_TIME);
        return false;
      }
    }
    this.grazeTime -= dt;
    if (this.grazing) {
      if (this.grazeTime <= 0 || this.shouldFlee(player)) {
        this.grazing = false;
        this.grazeTime = Phaser.Math.FloatBetween(...GRAZE_EVERY);
        this.pickWander();
      }
      return false;
    }
    if (this.grazeTime <= 0) {
      this.grazing = true;
      this.grazeTime = Phaser.Math.FloatBetween(...GRAZE_TIME);
      return false;
    }
    return super.updateFree(dt, player);
  }

  // abgetrennt von der Herde: erst zur Seite weg, dann still stehen und umschauen (mit „?“), dann zurück zur Herde
  updateIsolated(dt) {
    const iso = this.isolated;
    const f = this.flock;
    iso.t -= dt;
    let moved = false;
    if (iso.phase === 'run') {
      // (wie Animal.updateDodge: eine gefundene Ausweichrichtung bleibt, sonst zappelt es am Hindernis)
      const step = this.kind.speed * ISO_RUN_SPEED * dt;
      for (const turn of [0, 0.5, -0.5, 1, -1]) {
        if ((moved = this.move(Math.cos(iso.angle + turn) * step, Math.sin(iso.angle + turn) * step))) {
          iso.angle += turn;
          break;
        }
      }
      if (iso.t <= 0 || !moved) Object.assign(iso, { phase: 'wait', t: ISO_WAIT });
    } else if (iso.phase === 'wait') {
      // schaut sich um: dreht immer wieder den Kopf hin und her
      iso.look -= dt;
      if (iso.look <= 0) {
        iso.look = LOOK_EVERY;
        this.faceX = -this.faceX || 1;
      }
      if (iso.t <= 0) {
        if (f.members.length > 1) iso.phase = 'back';
        else iso.t = ISO_WAIT; // allein übrig: bleibt einfach stehen
      }
    } else if (dist(this, f) < FLOCK_R * 0.6) {
      this.isolated = null; // wieder bei der Herde
    } else {
      const d = Math.hypot(f.x - this.x, f.y - this.y);
      const step = Math.min(d, this.kind.speed * BACK_SPEED * dt);
      moved = this.move(((f.x - this.x) / d) * step, ((f.y - this.y) / d) * step);
      if (!moved) this.isolated = null; // (hängt fest: dann gilt es als zurück)
    }
    this.updateIsoMark();
    return moved;
  }

  // kleines, blasses „?“ über dem abgetrennten Tier, solange es allein dasteht (dann lässt es sich fangen)
  updateIsoMark() {
    const iso = this.isolated;
    const show = iso && this.state === 'wild' && (iso.phase === 'back' || (iso.phase === 'wait' && ISO_WAIT - iso.t >= MARK_AFTER));
    if (!show) {
      this.isoMark?.destroy();
      this.isoMark = null;
      return;
    }
    this.isoMark ??= this.scene.add
      .text(0, 0, '?', { fontFamily: 'Trebuchet MS, Arial', fontSize: '13px', fontStyle: 'bold', color: '#fff8e6', stroke: '#6b4224', strokeThickness: 2, resolution: 3 })
      .setOrigin(0.5, 1)
      .setAlpha(0.8)
      .setDepth(100000);
    this.isoMark.setPosition(this.x, this.y - this.sprite.displayHeight * 0.85 + Math.sin(this.scene.time.now / 300) * 1.5);
  }

  // in der Herde lässt es sich nicht fangen – nur abgetrennt (oder wenn es allein übrig ist)
  canBeCaughtNow() {
    if (this.flock && this.state === 'wild' && !this.isolated && this.flock.members.length > 1) return false;
    if (this.isolated?.phase === 'run') return false; // (erst wenn es steht – sonst fängt man es im Vorbeirennen)
    return super.canBeCaughtNow();
  }

  leaveFlock() {
    if (this.flock) this.flock.members = this.flock.members.filter((a) => a !== this);
    this.flock = null;
    this.isolated = null;
    this.updateIsoMark();
  }

  destroy() {
    this.leaveFlock();
    super.destroy();
  }

  // beim Streicheln nicht grasen (siehe Animal.petStill)
  petStill() {
    this.grazing = false;
    super.petStill();
  }

  startFeed() {
    this.grazing = false;
  }

  setEating(on) {
    this.grazing = on;
  }

  catch() {
    this.grazing = false;
    this.leaveFlock();
    super.catch();
  }

  // beim Grasen das Standbild
  animKey(moving) {
    return this.grazing ? null : super.animKey(moving);
  }

  // Grasen: das Fress-Bild (mit Skin dessen, z. B. sheep2_eat), sonst das Bild der Art
  grazeTexture() {
    return this.eatTexture() ?? `${this.baseTexture()}_eat`;
  }

  // auch für Animal.render: mit Skin (Widder, Fellfarben) setzt es sonst gleich wieder das Standbild statt des Grase-Bilds
  lookTexture() {
    return this.grazing ? this.grazeTexture() : super.lookTexture();
  }

  render(moving) {
    if (this.napping) return super.render(moving); // Schläfchen im Gehege (penLife.js)
    const key = this.grazing ? this.grazeTexture() : this.baseTexture();
    // eine laufende Animation setzt ihr Bild selbst (siehe Animal.render)
    const onAnim = !this.grazing && Object.values(this.animSet() ?? {}).includes(this.sprite.texture.key);
    if (this.sprite.texture.key !== key && !onAnim) {
      const skinAnims = Object.values(this.kind.skinAnims ?? {}).flatMap((s) => Object.values(s));
      const fromAnim = [...Object.values(this.kind.anims ?? {}), ...skinAnims].includes(this.sprite.texture.key);
      this.sprite.stop().setFlipX(false);
      this.sprite.setTexture(key, fromAnim ? 0 : this.sprite.frame.name);
    }
    super.render(moving);
  }
}
