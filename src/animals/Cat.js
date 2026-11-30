// Katze: Im Katzenhaus springt sie ab und zu auf einen freien Kratzbaum, rollt sich auf dem Kissen oben zusammen und
// schläft (Zzz); danach springt sie wieder herunter.
// Draußen spielt sie Verstecken (docs/plan-wiese.md): Sie sitzt hinter einem Busch, nur ihr Schwanz schaut oben heraus
// (Ausschnitt der Steh-Animation, er schwingt), und der Busch raschelt ab und zu. Kommt man nah, huscht sie zum nächsten
// Busch; nach HIDE_HOPS Verstecken bleibt sie draußen sitzen und lässt sich fangen. Ohne Busch in der Nähe läuft sie wie
// jedes andere Tier herum.
import Phaser from 'phaser';
import Animal, { SPRITE_SINK } from './Animal.js';
import { tileToWorld } from '../world/iso.js';
import { objectAt } from '../world/map.js';

const ROAM_TIME = [8, 16]; // so lange läuft sie im Katzenhaus herum, bevor sie auf einen Kratzbaum will
const SLEEP_TIME = [12, 22]; // so lange schläft sie oben
const WALK_TIMEOUT = 10; // kommt sie nicht an den Kratzbaum, versucht sie es später wieder
const CUSHION = 47; // Höhe des Kissens oben auf dem Kratzbaum über dem Boden (Bild "cat_tree")
const BASKET = 6; // ... und im Katzenkörbchen (Spielzeug der zweiten Ausbaustufe)
// Plätze rund um den Stamm, von denen sie hinauf- und wieder hinunterspringt (der erste freie wird genommen)
const JUMP_SPOTS = [[0, 14], [-20, 10], [20, 10], [-20, -10], [20, -10]];
const JUMP_MS = 280;
const ZZZ_EVERY = 1.2;
const SLEEP_ORIGIN_Y = 56 / 60; // Bild "cat_sleep"

// Verstecken draußen
const HIDE_SEARCH = 4.5; // so weit (Kacheln) sucht sie einen Busch (nicht zu weit: das Hinterherlaufen soll kurz bleiben)
const HIDE_HOPS = 2; // so oft wechselt sie das Versteck, dann bleibt sie draußen
const REVEAL_DIST = 52; // so nah (Pixel, Kachel-Proportionen) heran, dann huscht sie weiter bzw. kommt heraus
const HOP_SPEED = 2.6; // so viel schneller als sonst huscht sie zum nächsten Busch
const RUSTLE_EVERY = [2.5, 5]; // so oft raschelt ihr Busch (Sekunden)
// was oben aus dem Busch schaut (Ausschnitt der Steh-Animation, Bild 72×80: x, y, Breite, Höhe), wie hoch sie dafür sitzt
// und wie weit nach rechts (Pixel): bei den getigerten, grauen und schwarzen Katzen der aufgestellte Schwanz (er schwingt),
// bei der Glöckchen-Katze (ihr Schwanz liegt flauschig am Körper) die Ohren mit der Schleife. Die Farbe ist immer die der
// Katze selbst (es ist ihr eigenes Bild)
const PEEK = {
  tail: { crop: [8, 4, 26, 50], rise: 9, shift: 7 },
  cat2: { crop: [41, 16, 27, 26], rise: 5, shift: -9 },
};
const OUT_SIT = 6; // so lange (Sekunden) bleibt sie danach sitzen, bevor sie wieder herumläuft
const dist = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 2);

export default class Cat extends Animal {
  constructor(scene, x, y, allAnimals) {
    super(scene, x, y, 'cat');
    this.allAnimals = allAnimals;
    this.lift = 0; // Höhe über dem Boden (beim Sprung und oben auf dem Kratzbaum)
  }

  // Kratzbäume im eigenen Gehege, auf denen gerade keine andere Katze ist
  freeTrees() {
    const a = this.enclosure?.area;
    if (!a) return [];
    const taken = this.allAnimals.filter((c) => c !== this && c.tree).map((c) => c.tree.key);
    const trees = [];
    for (const { tx, ty } of this.enclosure.tiles) {
      { // nur Kacheln, die wirklich zum Gehege gehören (auch bei L-Formen)
        const obj = objectAt(tx, ty);
        const basket = obj?.toy === 'cat_basket'; // im Körbchen schläft sie genauso, nur am Boden
        if ((obj?.key !== 'cat_tree' && !basket) || taken.includes(`${tx},${ty}`)) continue;
        trees.push({ key: `${tx},${ty}`, ...tileToWorld(tx, ty), lift: basket ? BASKET : CUSHION });
      }
    }
    return trees;
  }

  updateFree(dt, player) {
    if (this.state === 'wild') {
      const hide = this.updateHide(dt, player);
      if (hide !== null) return hide;
    }
    if (this.state !== 'penned') return super.updateFree(dt, player);
    this.penTime = (this.penTime ?? Phaser.Math.FloatBetween(2, ROAM_TIME[1])) - dt;
    if (this.jumping) return false;

    if (this.sleeping) {
      this.zzzTime -= dt;
      if (this.zzzTime <= 0) {
        this.spawnZ();
        this.zzzTime = ZZZ_EVERY;
      }
      if (this.penTime <= 0) this.jumpDown();
      return false;
    }

    if (!this.tree) {
      if (this.penTime > 0) return super.updateFree(dt, player);
      const trees = this.freeTrees();
      if (!trees.length) {
        this.penTime = Phaser.Math.FloatBetween(...ROAM_TIME);
        return super.updateFree(dt, player);
      }
      trees.sort((p, q) => Math.hypot(p.x - this.x, p.y - this.y) - Math.hypot(q.x - this.x, q.y - this.y));
      for (const t of trees) {
        const spot = JUMP_SPOTS.find(([dx, dy]) => !this.blocked(t.x + dx, t.y + dy));
        if (spot) {
          this.tree = { ...t, front: { x: t.x + spot[0], y: t.y + spot[1] } };
          break;
        }
      }
      this.penTime = this.tree ? WALK_TIMEOUT : Phaser.Math.FloatBetween(...ROAM_TIME);
      if (!this.tree) return super.updateFree(dt, player);
    }

    // zum Platz vor dem Kratzbaum laufen
    const t = this.tree;
    const dx = t.front.x - this.x;
    const dy = t.front.y - this.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) {
      this.jumpUp();
      return false;
    }
    if (this.penTime <= 0) {
      this.tree = null;
      this.penTime = Phaser.Math.FloatBetween(...ROAM_TIME);
      return false;
    }
    const step = Math.min(d, this.kind.speed * dt);
    return this.move((dx / d) * step, (dy / d) * step);
  }

  jumpUp() {
    const t = this.tree;
    this.jumping = true;
    this.faceY = 1;
    this.scene.tweens.add({
      targets: this,
      x: t.x,
      y: t.y + 1, // knapp vor dem Kratzbaum, damit sie über ihm gezeichnet wird
      lift: t.lift ?? CUSHION,
      duration: JUMP_MS,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.jumping = false;
        this.sleeping = true;
        this.zzzTime = ZZZ_EVERY;
        this.penTime = Phaser.Math.FloatBetween(...SLEEP_TIME);
      },
    });
  }

  jumpDown() {
    const t = this.tree;
    this.sleeping = false;
    this.jumping = true;
    this.scene.tweens.add({
      targets: this,
      x: t.front.x,
      y: t.front.y,
      lift: 0,
      duration: JUMP_MS,
      ease: 'Quad.easeIn',
      onComplete: () => {
        this.jumping = false;
        this.tree = null;
        this.penTime = Phaser.Math.FloatBetween(...ROAM_TIME);
        this.pickWander();
      },
    });
  }

  spawnZ() {
    const x = this.x + this.faceX * 8;
    const y = this.y - this.lift - 18;
    const z = this.scene.add
      .text(x, y, 'z', { fontFamily: 'Trebuchet MS, Arial', fontSize: '10px', fontStyle: 'bold', color: '#ffffff', stroke: '#2b1d14', strokeThickness: 3, resolution: 4 })
      .setOrigin(0.5)
      .setDepth(100000);
    this.scene.tweens.add({
      targets: z,
      x: x + this.faceX * 6,
      y: y - 14,
      scale: 1.4,
      alpha: 0,
      duration: 1500,
      ease: 'Sine.easeOut',
      onComplete: () => z.destroy(),
    });
  }

  // beim Speichern: oben auf dem Kratzbaum (oder im Sprung) steht sie mitten im Stamm – gespeichert wird der Platz davor,
  // sonst steckt sie nach dem Laden am Sockel fest
  savedSpot() {
    return this.tree && (this.sleeping || this.jumping) ? { x: this.tree.front.x, y: this.tree.front.y } : { x: this.x, y: this.y };
  }

  // auf dem Kratzbaum (oder im Sprung) kommt sie nicht zum Futter
  canFeed() {
    return super.canFeed() && !this.sleeping && !this.jumping && !this.tree;
  }

  // aufräumen, falls sie mitten im Schlaf oder Sprung aus dem Gehege geholt wird
  resetPen() {
    this.scene.tweens.killTweensOf(this);
    this.tree = null;
    this.sleeping = false;
    this.jumping = false;
    this.lift = 0;
    this.penTime = undefined;
  }

  catch() {
    this.resetPen();
    super.catch();
  }

  // ein freier Busch in der Nähe (Kacheln, siehe GardenScene.catBushes); away: möglichst weit weg von diesem Punkt
  freeBush(except = null, away = null) {
    const bushes = (this.scene.catBushes?.() ?? []).filter((b) => b !== except && (!b.cat || b.cat === this) && Math.hypot(b.x - this.x, (b.y - this.y) * 2) < HIDE_SEARCH * 64);
    if (!bushes.length) return null;
    const score = (b) => (away ? -dist(b, away) : Math.hypot(b.x - this.x, (b.y - this.y) * 2));
    return bushes.sort((a, b) => score(a) - score(b))[0];
  }

  // Verstecken draußen; gibt zurück, ob sie sich bewegt (oder null: kein Versteckspiel, normal weiter)
  updateHide(dt, player) {
    if (this.hideDone) {
      if (this.sitTime > 0) {
        this.sitTime -= dt;
        this.dirX = 0;
        this.dirY = 0;
        if (Math.abs(player.x - this.x) > 4) this.faceX = player.x < this.x ? -1 : 1; // schaut zum Spieler
        return false;
      }
      return null;
    }
    if (!this.hide) {
      const bush = this.freeBush();
      if (!bush) {
        this.hideDone = true;
        return null;
      }
      bush.cat = this;
      this.hide = { bush, hops: HIDE_HOPS, phase: 'hidden', rustle: Phaser.Math.FloatBetween(0.5, RUSTLE_EVERY[1]) };
      this.x = bush.x;
      this.y = bush.y;
    }
    const h = this.hide;
    if (h.phase === 'run') {
      const d = Math.hypot(h.bush.x - this.x, h.bush.y - this.y);
      if (d < 6) {
        this.x = h.bush.x;
        this.y = h.bush.y;
        h.phase = 'hidden';
        h.rustle = RUSTLE_EVERY[0];
        this.scene.rustleBush?.(h.bush);
        return false;
      }
      const step = Math.min(d, this.kind.speed * HOP_SPEED * dt);
      this.x += ((h.bush.x - this.x) / d) * step;
      this.y += ((h.bush.y - this.y) / d) * step;
      if (Math.abs(h.bush.x - this.x) > 2) this.faceX = h.bush.x < this.x ? -1 : 1;
      this.faceY = h.bush.y < this.y ? -1 : 1;
      return true;
    }
    // versteckt: ab und zu raschelt der Busch; kommt man nah, huscht sie weiter oder kommt heraus
    h.rustle -= dt;
    if (h.rustle <= 0) {
      h.rustle = Phaser.Math.FloatBetween(...RUSTLE_EVERY);
      this.scene.rustleBush?.(h.bush);
    }
    if (dist(this, player) >= REVEAL_DIST) return false;
    this.scene.rustleBush?.(h.bush);
    const next = h.hops > 0 ? this.freeBush(h.bush, player) : null;
    h.bush.cat = null;
    if (next) {
      next.cat = this;
      h.bush = next;
      h.hops--;
      h.phase = 'run';
      return true;
    }
    // genug versteckt: neben dem Busch sitzen bleiben (jetzt lässt sie sich fangen)
    const side = player.x < this.x ? 1 : -1;
    this.x += side * 20;
    this.y += 8;
    this.hide = null;
    this.hideDone = true;
    this.sitTime = OUT_SIT;
    return false;
  }

  // versteckt oder auf dem Weg ins nächste Versteck: nicht zu fangen
  canBeCaughtNow() {
    if (this.hide) return false;
    return super.canBeCaughtNow();
  }

  destroy() {
    if (this.hide?.bush?.cat === this) this.hide.bush.cat = null;
    super.destroy();
  }

  restore(state) {
    this.resetPen();
    super.restore(state);
  }

  render(moving) {
    // im Busch: nur der Schwanz schaut oben heraus (hinter dem Busch, schwingt mit der Steh-Animation)
    if (this.hide?.phase === 'hidden') {
      this.faceX = 1;
      this.faceY = 1;
      super.render(false);
      const peek = this.skin?.startsWith('cat2') ? PEEK.cat2 : PEEK.tail;
      this.sprite.setCrop(...peek.crop);
      this.sprite.setPosition(this.x + peek.shift, this.y - peek.rise);
      this.sprite.setDepth(this.y - 1);
      this.shadow.setVisible(false);
      return;
    }
    if (this.sprite.isCropped) this.sprite.setCrop();
    if (!this.sleeping) {
      // nach dem Schlafen zurück aufs normale Bild (eine Animation setzt ihr Bild selbst, siehe Animal.render)
      const key = this.sprite.texture.key;
      const onAnim = Object.values(this.animSet() ?? {}).includes(key);
      if (key !== this.lookTexture() && !onAnim) this.sprite.setTexture(this.lookTexture(), 0).setOrigin(0.5, this.kind.originY);
      super.render(moving);
      // beim Sprung angehoben, der Schatten bleibt am Boden
      if (this.lift) this.sprite.setPosition(this.sprite.x, this.sprite.y - this.lift);
      this.shadow.setVisible(!this.lift);
      return;
    }
    // eingerollt oben auf dem Kissen
    const sleep = `${this.baseTexture()}_sleep`; // cat_sleep bzw. cat2_sleep
    if (this.sprite.texture.key !== sleep) {
      this.sprite.stop().setFlipX(false);
      this.sprite.setTexture(sleep, 0).setOrigin(0.5, SLEEP_ORIGIN_Y);
    }
    const f = this.kind.frames;
    this.sprite.setFrame(this.faceY > 0 ? (this.faceX < 0 ? f.downLeft : f.downRight) : this.faceX > 0 ? f.upRight : f.upLeft);
    this.sprite.setPosition(this.x, this.y - this.lift + SPRITE_SINK);
    this.sprite.setAngle(0);
    this.sprite.setDepth(this.y);
    this.shadow.setVisible(false);
  }
}
