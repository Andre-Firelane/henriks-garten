// Stand der Geschichte mit Mavi (game.story) und die Sperren der Gebiete. Die Aufgaben selbst stehen in steps.js,
// was Mavi dazu sagt und tut, in src/npc/Mavi.js.
import { game } from '../state.js';
import { STEPS, seaCatches } from './steps.js';

// Gebiete, die erst eine Aufgabe freischaltet (alles andere ist immer offen; das Aquarium hängt an park2)
const LOCKABLE = ['meadow', 'forest', 'savanna', 'reef', 'asia', 'jungle', 'ice', 'park2', 'park3', 'reptiles'];

export function newStory(locks = true) {
  return { step: 0, id: STEPS[0].id, done: [], unlocked: [], heard: false, readyShown: false, locks, flags: {} };
}

// umbenannte Aufgaben (alt → neu) und neue, die als erledigt gelten, wenn eine frühere schon erledigt ist (sonst würde
// syncStory Spielstände, die schon weiter sind, auf die neue Aufgabe zurückwerfen)
const STEP_RENAMES = { icecream: 'babies' };
// (upgrade: die frühere Ausbau-Aufgabe; gibt es nicht mehr, syncStory springt zur nächsten. friend: der Tierfreund kam an ihre
// Stelle; wer die Bude schon gebaut hat und nicht gerade bei dieser Aufgabe ist, muss nicht zurück)
// (stable: der Stall kam später dazu; wer die Bude schon hat, muss nicht zurück)
const DONE_WITH = { stands: 'upgrade', friend: 'stands', stable: 'stands' };

// beim Laden: die aktive Aufgabe steht auch mit Namen im Spielstand (id) – kommen Aufgaben dazu oder fallen weg, stimmt so
// die Nummer wieder (eine weggefallene: die erste danach, die noch nicht erledigt ist)
export function syncStory() {
  const s = game.story;
  s.done = s.done.map((id) => STEP_RENAMES[id] ?? id);
  if (STEP_RENAMES[s.id]) s.id = STEP_RENAMES[s.id];
  for (const [id, after] of Object.entries(DONE_WITH)) if (s.done.includes(after) && !s.done.includes(id) && s.id !== id) s.done.push(id);
  if (s.id === undefined) return (s.id = STEPS[s.step]?.id ?? null);
  if (s.id === null) return (s.step = STEPS.length); // alles geschafft
  let i = STEPS.findIndex((t) => t.id === s.id);
  if (i < 0) i = STEPS.findIndex((t) => !s.done.includes(t.id));
  if (i < 0) i = STEPS.length;
  // wurde eine Aufgabe nach hinten verschoben (z. B. das Event ans Ende), nicht die übersprungenen davor auslassen
  const open = STEPS.findIndex((t) => !s.done.includes(t.id));
  if (s.locks && open >= 0 && open < i) {
    i = open;
    s.heard = false;
    s.readyShown = false;
  }
  s.step = i;
  s.id = STEPS[i]?.id ?? null;
}

export function activeStep() {
  return STEPS[game.story.step] ?? null;
}

export function activeId() {
  return activeStep()?.id ?? null;
}

// ist die Geschichte schon bei (oder hinter) dieser Aufgabe?
export function storyAt(id) {
  const i = STEPS.findIndex((s) => s.id === id);
  return game.story.step >= i;
}

// das Haupthaus (Level house) öffnet sich erst mit dieser Aufgabe (vorher ist die Tür einfach zu, ohne Schild)
const HOUSE_OPENS = 'babies';

export function isUnlocked(level) {
  if (!game.story.locks) return true;
  if (level === 'house') return storyAt(HOUSE_OPENS);
  const id = level === 'aquarium' ? 'park2' : level === 'park4' ? 'ice' : level; // die Eiswelt im Tierpark ist mit der Eiswelt offen
  return !LOCKABLE.includes(id) || game.story.unlocked.includes(id);
}

// laut Spielstand erledigt? (Aufgaben ohne done sind reine Gespräche: nie von selbst)
export function stepDone(step) {
  return !!step?.done?.(game);
}

// aktive Aufgabe abhaken und zur nächsten; gibt die erledigte zurück
export function completeStep() {
  const s = activeStep();
  if (!s) return null;
  if (!game.story.done.includes(s.id)) game.story.done.push(s.id);
  for (const id of s.unlocks ?? []) if (!game.story.unlocked.includes(id)) game.story.unlocked.push(id);
  game.story.step++;
  game.story.id = STEPS[game.story.step]?.id ?? null;
  game.story.heard = false;
  game.story.readyShown = false;
  if (game.story.locks !== false) activeStep()?.begin?.(game); // (nicht beim stillen Durchlaufen in migrateStory)
  return s;
}

// Tutorial überspringen (Menü): alle Aufgaben gelten als erledigt (ohne Belohnung), alle Gebiete sind offen
export function skipStory() {
  const s = game.story;
  for (const t of STEPS) if (!s.done.includes(t.id)) s.done.push(t.id);
  s.unlocked = [...new Set([...s.unlocked, ...LOCKABLE])];
  s.locks = false;
  s.step = STEPS.length;
  s.id = null;
  s.heard = false;
  s.readyShown = false;
}

// Fang zählen (für die Aufgaben; zählt auch Fänge, bevor die Aufgabe dran ist)
// origin: Welt, in der es gefangen wurde (für "verschiedene Tierarten in der Savanne" usw.)
export function countStoryCatch(species, origin) {
  game.catches[species] = (game.catches[species] ?? 0) + 1;
  if (!origin) return;
  game.caughtIn ??= {};
  const list = (game.caughtIn[origin] ??= []);
  if (!list.includes(species)) list.push(species);
}

// Spielstände von vor Mavi: nichts ist gesperrt, die Fänge werden aus Tierbuch und Gehegen geschätzt, und die
// Geschichte springt still zur ersten Aufgabe, die laut Spielstand noch offen ist (das Abschiedsgespräch bleibt)
export function migrateStory() {
  game.story = newStory(false);
  const catches = {};
  for (const s of game.caughtSpecies) catches[s] = 1;
  const home = {};
  for (const lvl of Object.values(game.levels)) for (const a of lvl.animals ?? []) if (a.state === 'penned' && !a.baby) home[a.species] = (home[a.species] ?? 0) + 1;
  for (const [s, n] of Object.entries(home)) catches[s] = Math.max(catches[s] ?? 0, n);
  game.catches = catches;
  if (seaCatches(game) > 0) game.story.flags.aquarium = true; // das Aquarium kennt man dann schon
  if (Object.keys(game.events).some((id) => id !== 'icecream')) game.story.flags.event = true;
  game.story.flags.goatHome = true; // (die Ziege der ersten Aufgabe gab es damals nicht – nicht daran hängen bleiben)
  while (game.story.step < STEPS.length) {
    const s = activeStep();
    if (s.done && !stepDone(s)) break;
    completeStep();
  }
}
