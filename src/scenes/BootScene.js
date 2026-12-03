import { diagMark } from '../diag.js';
import Phaser from 'phaser';
import { openStartScreen, needsStartScreen, startNewGame } from '../ui/startScreen.js';
import { afterPaint, hideLoading, setLoadingProgress, showLoading } from '../ui/loading.js';
import { tr } from '../i18n.js';
import { HD, HD_DIR, hdFactor, shrinkTexture } from '../world/hd.js';
import { TOYS, toyKey } from '../world/toys.js';
import { game } from '../state.js';
import { isActive } from '../world/events.js';
import { LEVELS, isPark } from '../world/levels.js';
import { itemDef } from '../world/decor.js';
import { FURNITURE_KEYS } from '../world/hd.js';
import { makeCoatIcons } from '../animals/coats.js';
import { fromAtlas, loadAtlasManifest, queueAtlasSheets, unpackAtlas } from '../atlas.js';
import { PORTAL, gameplayStart, loadingStart, loadingStop } from '../portal.js';

// Handy und Tablet (Touch): WebP-Fassung statt PNG (etwa ein Viertel so groß, siehe tools/make-webp.py); der PC lädt PNG
const USE_WEBP = PORTAL || matchMedia('(pointer: coarse)').matches; // (im CrazyGames-Portal überall: dort gibt es nur die WebP-Fassung, siehe tools/portal.mjs)
const webpUrl = (url) => (USE_WEBP && /^assets\/(hd2?\/)?[^/]+\.png$/.test(url) ? url.replace(/^assets\//, 'assets/webp/').replace(/\.png$/, '.webp') : url);

// Laden in Paketen, damit das Spiel vor allem am Handy schnell losgeht: erst nur, was Tierpark und Wiese brauchen
// (FIRST_*), dazu die Pakete des Startgebiets. Alles Weitere lädt erst, wenn es gebraucht wird: fährt man in ein Gebiet,
// dessen Pakete noch fehlen, wartet das Spiel mit der Ladeanzeige auf sie (levelGroups, whenGroupsLoaded). Events mit
// Tieren aus einem Paket warten ebenso (EVENT_GROUPS). Früher lud der Rest gleich nach dem Start im Hintergrund: das
// Auspacken der Atlanten (über 700 MB Pixel) ließ das Handy minutenlang ruckeln, und die Pakete sind inzwischen klein.
// Bilder der Tiere in Tierpark und Wiese (von Reh, Fuchs, Eichhörnchen, Elch, Wildschwein, Igel und Biber nur das Grundbild, das
// der Tierpark zeigt, z. B. auf den Gehegeschildern),
// Spielfigur in Wiesen-Kleidung, Besucher, Auto
const FIRST_SHEETS = /^(hero|hero_walk|hero_walk_back|hero_idle|(sheep|cat|cat2|frog|frog2|heron|fish|fish2|butterfly)(_.+)?|deer|fox|squirrel|elk|boar|hedgehog|beaver|fishbag|freshfish|koi\d|visitor\d|(icecream|popcorn|lemonade|cottoncandy|pretzel)_seller|scooter|scooter_empty|scooter_walk|scooter_walk_back|mavi|mavi_idle|mavi_wave|nuggets|car_zoo)$/;
const FIRST_SOUNDS = ['step', 'step_indoor', 'whoosh', 'trap', 'car', 'animal_sheep', 'animal_cat', 'animal_frog', 'animal_fish', 'animal_koi'];
// Pakete je Welt: Tierarten (auch für ihre Gehege im Tierpark), weitere Bilder und Töne (keys, Anfang des Namens; Töne
// der Tiere als Name der Tierart) und Pixel-Art (art). Pixel-Art ohne Paket steht in Tierpark oder Wiese und kommt gleich
// mit (z. B. Grasbüschel, Akazie, Kirschbaum und Steinlaterne als Deko im Tierpark); alles andere ohne Paket
// (Reittier der Wiese ...) kommt ins Paket misc
const GROUPS = {
  // Möbel im Haupthaus (zuerst: ihre Namen enthalten die Welten, z. B. fn_desk_savanna_0)
  house: { art: /^fn_/ },
  // Hoftiere der Wiese und des Streichelzoos (Kuh, Schwein, Ziege). Ihre Töne bleiben in misc: Wildschwein und
  // Warzenschwein grunzen wie das Schwein
  farm: { species: ['cow', 'pig', 'goat'], keys: /^farm_/ },
  // Wolf und schwarzer Wolf: eigenes kleines Paket, das auch die Eiswelt lädt (der Polarwolf zeigt vorerst ihre Bilder)
  wolves: { species: ['wolf', 'arcticwolf'], keys: /^wolf(?!_forest_edge$)/ },
  forest: { species: ['deer', 'fox', 'squirrel', 'beaver', 'elk', 'hedgehog', 'boar'], keys: /^(deer|stag|fox|squirrel|wolf|beaver|elk|hedgehog|boar|piglet|hero_forest|ride_forest|forest_waterfall)/, art: /^forest_(?!path$|gnawed_tree$|beaver_lodge$|dark_soil$|stand$|oak$|leafpile$|elder$|hazel$|stump$|mossy_log$|boulder2?$)/ }, // angenagter Baum und Biberburg (samt dunkler Erde) stehen auch im Teich im Tierpark, die Laubhaufen in der Igel-Voliere, Holunder, Hasel, Baumstumpf, bemooster Stamm und Felsbrocken im Wildpark: gleich mitladen; den Hochstand gibt es als Bonus aus einer Kiste in jeder Welt
  savanna: {
    species: ['antelope', 'zebra', 'giraffe', 'lion', 'crocodile', 'meerkat', 'hippo', 'gnu', 'hyena', 'warthog', 'vulture', 'flamingo', 'lungfish', 'shoebill'],
    keys: /^(antelope|zebra|giraffe|lion|croc|meerkat|hippo|gnu|hyena|warthog|vulture|flamingo|lungfish|shoebill|hero_savanna|ride_savanna|bone_pile)/,
    art: /savanna|^safari_|^sgrass|^sdry|^(acacia_bare|mud|den_sand|boulder)$/,
  },
  asia: {
    species: ['panda', 'redpanda', 'macaque', 'tiger', 'orangutan', 'peacock', 'tanuki', 'yak', 'snowleopard'],
    keys: /^(panda|redpanda|macaque|tiger|orangutan|peacock|tanuki|yak|snowleopard|hero_asia|ride_asia)/,
    art: /asia|^agrass|^(hotspring|bamboo|hammock|peacock_perch|sun_rock|torii|prayer_pole|stupa|salt_stone|salttool|brush)$/,
  },
  jungle: {
    species: ['macaw', 'toucan', 'iguana', 'jaguar', 'gorilla', 'howler', 'anteater', 'tapir', 'okapi', 'snake', 'tarantula', 'piranha', 'dartfrog'],
    keys: /^(macaw|toucan|iguana|jaguar|panther|gorilla|howler|gibbon|anteater|tapir|okapi|snake|tarantula|piranha|dartfrog|canoe|waterfall|seaplane|hero_jungle|ride_jungle|tree_rustle)/,
    art: /jungle(?!_tree$)|reptile|terrarium|^jgrass|^thicket|^(cliff|mangrove|heliconia|hibiscus|spider_web|leaf_bush|leaf_bush_bare|leaf_branch)$/, // der Urwaldbaum steht auch im Bambuswald (Orang-Utans): gleich mitladen
  },
  reef: {
    species: ['reeffish', 'seahorse', 'octopus', 'turtle', 'ray', 'jellyfish'],
    keys: /^(reeffish|seahorse|octopus|turtle|ray|jellyfish|minifish|boat_zoo|hero_swim|ride_reef)/,
    art: /reef|aquarium|tank|^aq_|^(anchor_sack|seaweed|coral|shell)$/,
  },
  ice: {
    species: ['penguin', 'seal', 'snowhare', 'arcticfox', 'snowowl', 'reindeer', 'walrus', 'polarbear', 'puffin'],
    keys: /^(hero_ice|ride_ice|car_snow|penguin|seal|step_snow|snowhare|arcticfox|arcticwolf|snowowl|reindeer|walrus|polarbear|puffin|warmer)/,
    art: /^snow\d$|^snow_path$|^snowman$|^snow_pine$|_ice|^ice_|^tundra|^glacier/, // die verschneiten Felsen (snow_kopje ...) stehen in Bambuswald und Eiswelt: Paket misc
  },
};
// alle Pakete (etwa der Weg durchs Spiel)
const GROUP_ORDER = ['farm', 'misc', 'forest', 'wolves', 'savanna', 'asia', 'jungle', 'reef', 'ice', 'house'];
// Pakete je Gebiet (dazu kommen die der Tiere, die dort stehen oder einem folgen, siehe levelGroups)
const LEVEL_GROUPS = { park: ['farm'], meadow: ['farm'], forest: ['forest', 'wolves'], savanna: ['savanna'], asia: ['asia'], jungle: ['jungle'], aquarium: ['reef'], house: ['farm', 'house'], reef: ['reef'], ice: ['ice', 'wolves'], park2: ['savanna', 'reef'], park3: ['asia', 'jungle', 'reef'], park4: ['farm', 'ice', 'wolves'], polarunder: ['ice'] }; // (reef: Wände des Piranha-Beckens in der Tropenhalle; wolves in park4: der Polarwolf hat das Bild des Wolfs)
// Events mit Bildern aus einem Paket (Flamingos fliegen auch über Wiese und Wald; Reittier auf der Wiese)
export const EVENT_GROUPS = { flamingo: ['savanna'], ride: ['misc'] };
const SPECIES_GROUP = Object.fromEntries(Object.entries(GROUPS).flatMap(([group, { species = [] }]) => species.map((s) => [s, group])));

const loaded = new Set(); // fertig geladene Pakete
let queue = []; // Pakete, die noch laden, in dieser Reihenfolge
let current = null; // Paket, das gerade lädt
let currentProgress = 0;
let boot = null; // die Boot-Szene, sobald das Spiel läuft (sie lädt die Pakete nach)
const waiting = []; // { groups, resolve, onProgress }

export const groupsLoaded = (groups) => groups.every((g) => loaded.has(g));
export const loadedGroupNames = () => [...loaded].join(','); // (für die Diagnose, siehe diag.js)

// Pakete, die ein Gebiet braucht: seine eigenen und die der Tiere, die dort stehen bzw. einem folgen (Gehege im Tierpark)
export function levelGroups(level) {
  const groups = new Set(LEVEL_GROUPS[level] ?? LEVEL_GROUPS[LEVELS[level]?.expedition] ?? GROUP_ORDER); // Expedition: wie ihre Welt
  groups.add('misc'); // (Tierpfleger, seltener Widder und Reiher der Wiese, die meisten Töne: fast überall gebraucht)
  for (const a of [...(game.levels[level]?.animals ?? []), ...game.followers]) {
    const group = SPECIES_GROUP[a.species];
    if (group) groups.add(group);
  }
  for (const [id, gs] of Object.entries(EVENT_GROUPS)) if (isActive(id)) gs.forEach((g) => groups.add(g));
  // Tierpark: Bilder der Deko, die man hat bzw. die hier steht (z. B. Koralle aus dem Riff, Eisblock aus der Eiswelt)
  if ((isPark(level) || level === 'house') && game.decor) {
    const ids = [...Object.keys(game.decor.owned ?? {}), ...(game.decor.placed?.[level] ?? []).map((d) => d.id)];
    for (const id of ids) {
      if (!!itemDef(id)?.indoor !== (level === 'house')) continue; // (Möbel nur im Haupthaus, Deko nur draußen)
      const key = itemDef(id)?.key;
      const group = key && groupOf(key);
      if (group && group !== 'misc') groups.add(group);
    }
  }
  return [...groups];
}

function progressOf(groups) {
  const open = groups.filter((g) => !loaded.has(g));
  return (groups.length - open.length + (open.includes(current) ? currentProgress : 0)) / groups.length;
}

function notify() {
  for (const w of [...waiting]) {
    if (!groupsLoaded(w.groups)) w.onProgress(progressOf(w.groups));
    else {
      waiting.splice(waiting.indexOf(w), 1);
      w.resolve();
    }
  }
}

// lädt diese Pakete (soweit sie fehlen) und wartet, bis sie da sind; onProgress(0..1) solange
export function whenGroupsLoaded(groups, onProgress = () => {}) {
  if (groupsLoaded(groups)) return Promise.resolve();
  const open = groups.filter((g) => !loaded.has(g) && g !== current && !queue.includes(g));
  queue = [...queue.filter((g) => groups.includes(g)), ...open, ...queue.filter((g) => !groups.includes(g))];
  onProgress(progressOf(groups));
  boot?.loadNext();
  return new Promise((resolve) => waiting.push({ groups, resolve, onProgress }));
}

// Paket eines Bilds bzw. Tons (sound); misc, wenn es in keinem steht
function groupOf(key, sound = false) {
  const name = sound && key.startsWith('animal_') ? key.slice(7) : key;
  const art = PIXEL_ART.includes(name);
  for (const [group, def] of Object.entries(GROUPS)) if ((art ? def.art : def.keys)?.test(name)) return group;
  return 'misc';
}

// Paket eines Bilds (z. B. für Deko aus einer anderen Welt, siehe ensureDecorArt in GardenScene)
export const groupOfKey = (key) => groupOf(key);

const isFirstAsset = (key, sound) => (sound ? FIRST_SOUNDS.includes(key) : ITEMS.includes(key) || FIRST_SHEETS.test(key) || (PIXEL_ART.includes(key) && groupOf(key) === 'misc'));
// Bilder des Start-Atlas (tools/make-atlas.py): was ein Spiel im Tierpark bzw. auf der Wiese zum Start lädt
export const startAtlasWant = (key, sound) => !sound && (isFirstAsset(key, false) || groupOf(key) === 'farm');
// … und der Atlas eines Pakets, das später nachlädt (wie loadNext): alles aus dem Paket, was nicht schon zum Start kam
export const ATLAS_GROUPS = ['misc', 'forest', 'wolves', 'savanna', 'asia', 'jungle', 'reef', 'ice', 'house']; // (farm steckt im Start-Atlas)
export const groupAtlasWant = (group) => (key, sound) => !sound && !isFirstAsset(key, false) && groupOf(key) === group;

// Pixel-Art-Grafiken aus tools/make-sprites.js
const PIXEL_ART = [
  ...Object.entries(TOYS).filter(([, t]) => !t.key).map(([id]) => toyKey(id)), // Spielzeug der zweiten Ausbaustufe (src/world/toys.js; mit key: ein vorhandenes Bild)
  'grass0', 'grass1', 'grass2', 'path', 'soil', 'water',
  'tree', 'bush', 'rock', 'flowers_red', 'flowers_yellow', 'fence_x', 'fence_y', 'gate_x', 'sign_fish', 'fishpond0', 'fishpond1',
  // Wiese (Platzhalter aus tools/meadow-placeholders.py): Weide, Felder, Blumen, Hof, Windmühle, Steg, Seerosen, Enten, Bienen
  'willow', 'sunflowers', 'corn', 'pumpkins', 'cabbages', 'scarecrow', 'flowers_blue', 'flowers_purple', 'flowers_white',
  'dandelion', 'dandelion_blown', 'beehive', 'birdhouse', 'meadow_well', 'meadow_bench', 'woodpile', 'mailbox', 'clothesline',
  'hay_bale', 'windmill', 'windmill_sails', 'meadow_dock', 'lily_pads', 'duck', 'duck_fly0', 'duck_fly1', 'bee',
  'fgrass0', 'fgrass1', 'fgrass2', 'forest_path', 'pine', 'dark_tree', 'dark_bush', 'log', 'fern', 'mushroom',
  // Wald (Platzhalter aus tools/forest-placeholders.py): Felsen, Sträucher, Blumen, Höhle, Hochstand, Fledermaus, Vögel, Moos,
  // Felskante, fließendes Waldwasser (Wasserfall: Bildstreifen, siehe unten)
  'forest_boulder', 'forest_boulder2', 'forest_stump', 'forest_mossy_log', 'forest_elder', 'forest_hazel', 'forest_bluebells', 'forest_foxglove',
  'forest_anemones', 'forest_violets', 'forest_cave', 'forest_stand', 'forest_bat0', 'forest_bat1', 'forest_bird', 'forest_bird_fly0', 'forest_bird_fly1', 'forest_log_bridge', 'forest_river_rock', 'forest_foam0', 'forest_foam1', 'forest_bridge', 'forest_bridge_front', 'forest_moss0', 'forest_moss1',
  'forest_cliff',
  // Biber (Platzhalter aus tools/beaver-placeholders.py): Damm mit und ohne Loch, großer Stock, angenagter Baum, Biberburg
  'forest_beaver_dam', 'forest_beaver_dam_hole', 'forest_stick', 'forest_gnawed_tree', 'forest_beaver_lodge', 'forest_dark_soil',
  'forest_flow0', 'forest_flow1', 'forest_flow2', 'forest_flow3',
  // Moor und Eichenhain (Platzhalter aus tools/moor-oak-placeholders.py): Birke, Wollgras, Eiche, Laubhaufen, Pilzkreis, Steg, Böden, Moorwasser, Suhle
  'forest_birch', 'forest_cottongrass', 'forest_oak', 'forest_leafpile', 'forest_toadstools', 'forest_boardwalk', 'forest_moor0', 'forest_moor1', 'forest_moor2', 'forest_leaves0', 'forest_leaves1', 'forest_leaves2', 'forest_moor_water', 'forest_mud', 'forest_bogtree', 'forest_bogtree2',
  'acorns', // Eicheln (Werkzeug im Wald: aus der Eiche geschüttelt, locken Igel und Wildschweine)
  'wallow', // Schlammloch im Gehege (Tierpark), zum Suhlen der Wildschweine
  'boar_ground0', 'boar_ground1', 'boar_ground2', // durchwühlter Boden im Wildschweingehege
  // Futterstrauch für Tapir und Okapi (Dschungel, tools/leaf-bush.py): voll, abgeerntet, der Blätterzweig in der Hand
  'leaf_bush', 'leaf_bush_bare', 'leaf_branch',
  'sgrass0', 'sgrass1', 'sgrass2', 'savanna_path', 'acacia', 'boulder', 'dry_bush', 'tuft',
  // Savanne (Platzhalter aus tools/savanna-placeholders.py): hohes Gras, Busch, Strauch im Regen, Felsgruppe, Termitenhügel, Elefantenfriedhof
  'savanna_tallgrass', 'savanna_tallgrass_rain', 'savanna_tallgrass_dry', 'savanna_bush', 'savanna_bush_rain', 'savanna_shrub_rain',
  'savanna_kopje', 'savanna_termite', 'savanna_skull', 'savanna_ribs', 'savanna_pelvis', 'savanna_bones',
  'savanna_rock0', 'savanna_rock1', 'savanna_rock2', 'savanna_rock3', 'savanna_rock4',
  'savanna_grave_patch', 'savanna_grave_patch_soft', // _soft: weich auslaufend (Expedition, tools/grave-patch-soft.py)
  'exp_tent', 'exp_board', 'campfire', // Expedition: Zelt und Tafel im Camp, Lagerfeuer (auch Glücksbringer; tools/expedition-sprites.py)
  'planks', 'cat_tree', 'mesh_x', 'mesh_y', 'gate_y', 'net_x', 'net_y',
  'chain_x', 'chain_y', 'post_wood', 'post_mesh', 'post_net', 'post_chain',
  'gate_chain_x', 'gate_chain_y', 'gate_glass_x', 'gate_glass_y', 'gate_glassflap_x', 'gate_glassflap_y', 'gate_net_x', 'gate_net_y',
  'tall_x', 'tall_y', 'post_tall', 'gate_tall_x', 'gate_tall_y', 'den', 'den_sand',
  // Asien
  'agrass0', 'agrass1', 'agrass2', 'asia_path', 'asia_water0', 'asia_water1', 'asia_water2', 'hotspring',
  'bamboo', 'tall_grass', 'jungle_tree', 'cherry_tree', 'hammock', 'peacock_perch',
  'sun_rock', 'stone_lantern', 'torii',
  // neuer Bambuswald (Platzhalter aus tools/bamboo-placeholders.py): Glaswand des Glaspavillons, Teehaus, Stehtisch, Kies des Zen-Gartens
  'glass_x', 'glass_y', 'post_glass', 'teahouse', 'tea_table', 'zen_gravel',
  'glasswall_x', 'glasswall_y', 'post_glasswall', 'gate_glassdoor_x', 'gate_glassdoor_y', // Glasfassade der Polarhalle (tools/glass-facade.py)
  'glasslow_x', 'glasslow_y', 'post_glasslow', 'gate_glasslow_x', 'gate_glasslow_y',
  'stairs_ice', 'seat_stone_ice', // große Treppe in der Polarhalle und Sitzsteine an der Unterwasser-Scheibe (Tierpark, Eiswelt; Platzhalter aus tools/polar-stairs.py und tools/stone-seat-ice.py)
  'gate_curtain_x', 'gate_curtain_y', 'fruit_plate', 'jungle_shrub', // Tropenhalle (tools/junglehall-placeholders.py)
  // Hochebene im Bambuswald (der Schnee selbst: src/world/SnowCover.js): Gebetsfahnen-Stange, Stupa, Salzstein (am Boden
  // und in der Hand) und Bürste für die Yaks (tools/plateau-hd.py)
  'prayer_pole', 'stupa', 'salt_stone', 'salttool', 'brush',
  // verschneite Felsen der Hochebene (tools/snow-rocks.py)
  'snow_kopje', 'snow_rocks0', 'snow_rocks1', 'snow_pair', 'snow_spire', 'snow_rubble', 'snow_stack', 'snow_lionrock', 'snow_cairn',
  // Tierpark
  'park_path', 'signpost_post',
  'stall', // Stall hinter dem Haupthaus (aus Sprites/Stall.webp, tools/stall-cut.py)
  'deco_stand', // Bude „Blumen & Andenken“ (Marktstand aus Sprites/Dekoladen.webp, tools/deco-stand.py)
  // neue Deko (Bilder von Andre aus tools/decor-sprites.py; Wegsteine noch Platzhalter aus tools/decor-placeholders.py)
  'stepping_stones', 'flower_arch', 'lantern_post', 'pavilion', 'snowman', 'anchor',
  'wildpark_arch', // Torbogen über dem Eingang des Wildparks (Platzhalter aus tools/wildpark-placeholders.py)
  // begehbare Hütten
  'hutwall_meadow_x', 'hutwall_meadow_y', 'post_hutwall_meadow', 'gate_door_meadow_x', 'gate_door_meadow_y', 'hutroof_meadow',
  'hutwall_forest_x', 'hutwall_forest_y', 'post_hutwall_forest', 'gate_door_forest_x', 'gate_door_forest_y', 'hutroof_forest',
  'hutwall_savanna_x', 'hutwall_savanna_y', 'post_hutwall_savanna', 'gate_door_savanna_x', 'gate_door_savanna_y', 'hutroof_savanna',
  'hutwall_asia_x', 'hutwall_asia_y', 'post_hutwall_asia', 'gate_door_asia_x', 'gate_door_asia_y', 'hutroof_asia',
  'hutwall_cathouse_x', 'hutwall_cathouse_y', 'post_hutwall_cathouse', 'hutroof_cathouse',
  'hut_chest_small', 'feeder',
  // Einrichtung der Hütten je Gebiet und ihr Boden
  'hut_desk_meadow', 'hut_chair_meadow', 'hut_plant_meadow', 'hut_shelf_meadow', 'hut_desk_forest', 'hut_chair_forest', 'hut_plant_forest', 'hut_shelf_forest', 'hut_desk_savanna', 'hut_chair_savanna', 'hut_plant_savanna', 'hut_shelf_savanna', 'hut_desk_asia', 'hut_chair_asia', 'hut_plant_asia', 'hut_shelf_asia',
  'planks_forest', 'planks_savanna', 'planks_asia',
  // Haupthaus im Tierpark
  'hutwall_office_x', 'hutwall_office_y', 'post_hutwall_office', 'gate_door_office_x', 'gate_door_office_y', 'hutroof_office',
  'floor_office', 'office_desk', 'office_chair', 'office_plant_monstera', 'office_plant_strelitzia',
  'office_sofa', 'office_table', 'office_armchair', 'office_rug',
  // Möbel im Haupthaus, je Ansicht ein Bild (tools/furniture-sprites.py, Paket house)
  ...FURNITURE_KEYS,
  'icecream_stand', // Eisstand-Event
  'popcorn_stand', 'lemonade_stand', 'cottoncandy_stand', 'pretzel_stand', // feste Buden (src/world/shops.js)
  // Riesenrad (vorerst gestrichen, siehe wheelSlot in levels.js): 'wheel_ring', 'wheel_stand', 'wheel_gondola', 'visitor1_sit' … 'visitor8_sit'
  'tire_swing', 'toy_ball', // Spielzeug im Pandagehege
  'climb_tree', // Kletterbaum im Affengehege
  'hay_shelter', 'hay_rack', 'reeds', 'fountain', 'nest_box', 'lion_rock', // Ausstattung ausgebauter Gehege
  'safari_jeep_front', 'safari_jeep_back', // Besucherautos der Safari (tools/safari-jeep-cut.py, Paket savanna)
  'build_stakes', 'build_planks', // Baustelle vor dem Ausbau
  // Aquarium: Fassade im Tierpark, Halle und Wassertanks, Böden, Deko im Tank
  'hutwall_terrarium_x', 'hutwall_terrarium_y',
  'post_hutwall_terrarium', 'hutwall_terrarium_raised_x', 'hutwall_terrarium_raised_y', 'post_hutwall_terrarium_raised', 'hutwall_terrarium_raised_back_x', 'hutwall_terrarium_raised_back_y', 'post_hutwall_terrarium_raised_back',
  'floor_reptiles', 'terrarium_floor', 'aquarium_facade', 'hutwall_aquarium_x', 'hutwall_aquarium_y', 'post_hutwall_aquarium', 'hutwall_tank_x', 'hutwall_tank_y', 'post_hutwall_tank',
  'floor_aquarium', 'tank_floor', 'seaweed', 'coral', 'tank_rock', 'shell', 'tank_chest',
  // Unterwasserwelt (Riff)
  'reef_sand0', 'reef_sand1', 'reef_sand2', 'reef_path', 'reef_branch', 'reef_fan', 'reef_brain', 'reef_tube', 'reef_kelp',
  'reef_starfish', 'reef_anemone', 'reef_rock', 'anchor_sack', 'reef_branch2', 'reef_fan2', 'reef_brain2', 'reef_tube2',
  'reef_gravel', 'reef_seagrass', 'reef_algae', 'reef_dark',
  'aq_path', 'aq_bench', 'aq_lamp', 'aq_statue',
  'wolf_forest_edge', // dunkler Wald hinter dem Wolfswald (Tierpark)
  // Savanne in den Wetterphasen (Platzhalter aus tools/season-placeholders.cjs): Boden bei Starkregen, trockener Boden,
  // Schlamm im ausgetrockneten Wasserloch, kahle Akazie
  'sgrass_rain0', 'sgrass_rain1', 'sgrass_rain2', 'sdry0', 'sdry1', 'sdry2', 'mud', 'acacia_bare',
  // Dschungel (Platzhalter aus tools/jungle-placeholders.cjs): Boden, Fluss, Steg, Dickicht, Felsklippe, Fischerhütte
  'jgrass0', 'jgrass1', 'jgrass2', 'jgrass_rain0', 'jgrass_rain1', 'jgrass_rain2', 'jungle_path', 'jungle_water0', 'jungle_water1', 'jungle_dock',
  'thicket', 'thicket_small', 'thicket_cut', 'cliff', 'jungle_flow0', 'jungle_flow1', 'jungle_flow2', 'jungle_flow3',
  'mangrove', 'heliconia', 'hibiscus', 'jungle_plant', 'spider_web',
  'hutwall_jungle_x', 'hutwall_jungle_y', 'post_hutwall_jungle', 'gate_door_jungle_x', 'gate_door_jungle_y', 'hutroof_jungle',
  'hut_desk_jungle', 'hut_chair_jungle', 'hut_plant_jungle', 'hut_shelf_jungle', 'hut_bed_savanna', 'hut_bed_jungle', 'hut_bed_savanna_sleep', 'hut_bed_jungle_sleep', 'planks_jungle',
  // Eiswelt (Platzhalter aus tools/ice-placeholders.cjs): Schnee, Polarmeer, zugefrorenes Meer, Eisfelsen, Forschungsstation
  'snow0', 'snow1', 'snow2', 'snow_path', 'ice_water0', 'ice_water1', 'sea_ice0', 'sea_ice1', 'sea_ice2', 'ice_rock', 'ice_block',
  'tundra0', 'tundra1', 'tundra2', 'ice_beach0', 'ice_beach1', 'ice_beach2', // Tundra und Kiesstrand (Platzhalter aus tools/ice-grounds.py)
  'glacier0', 'glacier1', 'glacier2', 'snow_pine', // Gletscher und verschneite Tanne (Platzhalter aus tools/ice-placeholders2.py)
  'hutwall_ice_x', 'hutwall_ice_y', 'post_hutwall_ice', 'gate_door_ice_x', 'gate_door_ice_y', 'hutroof_ice', 'planks_ice',
  'hut_desk_ice', 'hut_chair_ice', 'hut_shelf_ice', 'hut_bed_ice', 'hut_bed_ice_sleep',
];

// Test: neu gemalte Grafiken statt der Pixel-Art aus tools/make-sprites.js (Schlüssel -> Dateiname; leeren = alte Grafik)
// pine_new: Pine2.png ohne den Schnee am Fuß
const TEST_ART = {};

// Gegenstände in doppelter Auflösung (werden halb so groß angezeigt)
const ITEMS = ['icecream', 'icecream2', 'icecream3', 'tea_cup', 'popcorn', 'lemonade', 'cottoncandy', 'pretzel', 'net', 'lasso', 'trap', 'hand', 'food', 'esign_pasture', 'esign_cats', 'esign_pond', 'esign_aviary', 'esign_savanna', 'esign_deerpark', 'esign_foxden', 'esign_forestaviary', 'esign_meerkat', 'esign_lion', 'esign_crocodile', 'koifood', 'esign_koi', 'esign_board', 'parkfood', 'jar', 'scissors', 'lantern', 'bone', 'jar_glow', 'machete', 'banana', 'canoe_icon', 'rod', 'drum', 'herring', 'ball', 'warmer', 'treasure_chest0', 'treasure_chest1'];

// Muss zu tools/prepare-characters.js passen
const HERO_FRAME = { frameWidth: 72, frameHeight: 116 };
const HERO_WALK_FRAME = { frameWidth: 88, frameHeight: 116 };
const SHEEP_FRAME = { frameWidth: 80, frameHeight: 88 };
const CAT_FRAME = { frameWidth: 72, frameHeight: 80 };
const KOI_FRAME = { frameWidth: 88, frameHeight: 52 };
const CAR_FRAME = { frameWidth: 240, frameHeight: 140 };
const CAT_SLEEP_FRAME = { frameWidth: 56, frameHeight: 60 };
const DEER_FRAME = { frameWidth: 72, frameHeight: 96 };
const STAG_FRAME = { frameWidth: 80, frameHeight: 112 };
const FROG_FRAME = { frameWidth: 56, frameHeight: 52 };
const HERON_FRAME = { frameWidth: 88, frameHeight: 108 };
const HERON_FLY_FRAME = { frameWidth: 96, frameHeight: 92 };
const FISH_FRAME = { frameWidth: 84, frameHeight: 64 };
const FISHBAG_FRAME = { frameWidth: 64, frameHeight: 76 };
const SQUIRREL_FRAME = { frameWidth: 56, frameHeight: 60 };
const FOX_FRAME = { frameWidth: 72, frameHeight: 72 };
const FOX_SLEEP_FRAME = { frameWidth: 56, frameHeight: 44 };
const ANTELOPE_FRAME = { frameWidth: 72, frameHeight: 100 };
// Savannentiere: Laufen, Stehen, Trinken, Fressen, Fliegen (tools/prepare-characters.js), je Bogen [Breite, Höhe, Anzahl Bilder]
// (breite Bögen sind in zwei Reihen umgebrochen: ohne Anzahl kämen die leeren Felder am Ende als Bilder dazu);
// optional die Fußlinie, wenn darunter noch etwas hängt (Schwanz des Krokodils), sonst 4 Pixel über dem unteren Rand
const SAVANNA_ANIMS = {
  antelope_walk_back: [72, 100, 18],
  antelope_idle: [72, 100, 40],
  antelope_idle_back: [72, 100, 40],
  antelope2_walk: [72, 100, 32],
  antelope2_walk_back: [72, 100, 10],
  antelope2_idle: [72, 100, 20],
  antelope2_idle_back: [72, 100, 12],
  zebra_idle: [80, 104, 40],
  zebra_idle_back: [80, 104, 40],
  zebra2_walk: [80, 104, 10],
  zebra2_walk_back: [80, 104, 10],
  zebra2_idle: [80, 104, 40],
  zebra2_idle_back: [80, 104, 40],
  giraffe_walk: [106, 168, 11],
  giraffe_walk_back: [104, 168, 10],
  giraffe_idle: [114, 168, 20],
  giraffe_idle_back: [128, 168, 39],
  // Schoko-Giraffe (seltene Variante, ohne Flecken)
  giraffe2_walk: [106, 168, 11],
  giraffe2_walk_back: [104, 168, 10],
  giraffe2_idle: [114, 168, 20],
  giraffe2_idle_back: [128, 168, 39],
  lion_walk: [74, 96, 10],
  lion_walk_back: [72, 96, 10],
  lion_idle: [78, 96, 21],
  lion_idle_back: [74, 96, 20],
  lion2_walk: [74, 96, 12],
  lion2_walk_back: [72, 96, 10],
  lion2_idle: [82, 96, 18],
  lion2_idle_back: [72, 96, 40],
  meerkat_walk: [40, 56, 10],
  meerkat_walk_back: [40, 56, 12],
  meerkat_idle: [40, 56, 20],
  meerkat_idle_back: [40, 56, 40],
  croc_walk: [72, 104, 10, 88],
  croc_walk_back: [112, 156, 40, 120],
  croc_idle: [72, 92, 40],
  croc_idle_back: [72, 92, 40],
  croc_albino_walk: [86, 104, 11, 88],
  croc_albino_walk_back: [76, 104, 12, 88],
  croc_albino_idle: [78, 92, 40],
  croc_albino_idle_back: [72, 92, 15],
  hippo_walk: [96, 88, 14],
  hippo_walk_back: [96, 88, 11],
  hippo_idle: [96, 88, 37],
  hippo_idle_back: [96, 88, 15],
  gnu_walk: [88, 96, 15],
  gnu_walk_back: [88, 96, 15],
  gnu_idle: [88, 96, 40],
  gnu_idle_back: [88, 96, 40],
  vulture_idle: [88, 108, 38],
  vulture_idle_back: [88, 108, 32],
  shoebill_idle: [88, 108, 40],
  shoebill_idle_back: [88, 108, 40],
  // Warzenschwein, Flamingo
  warthog_walk: [80, 88, 10],
  warthog_walk_back: [80, 88, 33],
  warthog_idle: [80, 88, 35],
  warthog_idle_back: [80, 88, 20],
  flamingo_idle: [88, 108, 36],
  flamingo_idle_back: [88, 108, 38],
  flamingo_flap: [104, 100, 16],
  flamingo_flap_back: [104, 100, 41],
  // trinken, fressen, fliegen
  zebra_drinking: [80, 104, 38],
  zebra_drinking_back: [80, 104, 39],
  zebra2_drinking: [80, 104, 38],
  zebra2_drinking_back: [80, 104, 39],
  giraffe_eating: [108, 180, 21],
  giraffe_eating_back: [106, 180, 10],
  giraffe2_eating: [108, 180, 21],
  giraffe2_eating_back: [106, 180, 10],
  vulture_flap: [126, 108, 40],
  vulture_flap_back: [96, 100, 37],
  shoebill_flap: [96, 92, 40],
  shoebill_flap_back: [96, 92, 40],
};

// Animationen aus Videos (tools/prepare-characters.js), je Bogen [Breite, Höhe, Anzahl Bilder]. Sie laufen mit 24 Bildern
// pro Sekunde wie im Video; Stehen (_idle) vor und zurück, weil die Videos nicht nahtlos im Kreis laufen. Ein Bild
// (Anzahl 1) ist ein Standbild, das wie eine Animation eingesetzt wird (Japanmakak sitzt)
// Stücke der Trommel-Animation des Gorillas: [erstes Bild, letztes Bild, Wiederholungen (-1: endlos)]. Das Aufrichten
// dauert 1 Sekunde, so lange wie die Pause vor seinem ersten Schlag (siehe DrumTool.js)
const GORILLA_DRUM = { gorilla_drum_in: [0, 23, 0], gorilla_drum_loop: [24, 92, -1], gorilla_drum_out: [93, 101, 0] };
// Albino-Gorilla: der Bogen hat nur Anfang, einen Trommel-Loop (13 Bilder) und das Ende (tools/prepare-characters.js)
const GORILLA2_DRUM = { gorilla2_drum_in: [0, 14, 0], gorilla2_drum_loop: [15, 27, -1], gorilla2_drum_out: [28, 43, 0] };
// Stehen mit nur jedem zweiten Videobild (every: 2 in tools/prepare-characters.js): läuft mit 12 statt 24 Bildern pro
// Sekunde, also genauso schnell wie im Video. Die Bewegungen im Stehen sind langsam, die Bögen werden so halb so groß
const VIDEO_HALF = `sheep2_idle sheep2_idle_back heron2_idle fox2_idle arcticfox_idle hyena_idle hyena_idle_back panda_idle tiger_idle_back tiger2_idle
  hero_asia_idle hero_asia_idle_back wolf_idle wolf_idle_back wolf2_idle wolf2_idle_back farm_cow_idle farm_cow_idle_back farm_goat_idle
  farm_goat_idle_back hero_jungle_idle hero_jungle_idle_back hero_ice_idle hero_ice_idle_back macaw_idle macaw2_idle toucan_idle
  toucan_idle_back snake_idle snake2_idle anteater_idle anteater_idle_back iguana_idle jaguar_idle gorilla_idle gorilla_idle_back
  howler_idle gibbon_idle gibbon_idle_back ride_jungle_idle ride_jungle_idle_back ride_reef_idle ride_reef_idle_back ride_asia_idle
  ride_asia_idle_back elk_idle elk_idle_back hedgehog_idle hedgehog_idle_back boar_idle boar_idle_back boar_mud_idle piglet_idle
  piglet_idle_back okapi_idle okapi_idle_back tapir_idle tapir_idle_back tanuki_idle tanuki_idle_back yak_idle yak_idle_back
  anteater2_idle okapi2_idle okapi2_idle_back tanuki2_idle tanuki2_idle_back yak2_idle yak2_idle_back
  snowleopard_idle snowleopard_idle_back reindeer_idle reindeer_idle_back snowhare_idle snowhare_idle_back
  polarbear_idle polarbear_idle_back polarbear_eat walrus_idle walrus_idle_back puffin_idle puffin_idle_back
  elk2_idle elk2_idle_back meerkat2_idle meerkat2_idle_back vulture2_idle hyena2_idle hyena2_idle_back gorilla2_idle gorilla2_idle_back
  reindeer2_idle reindeer2_idle_back snowowl_idle ride_ice_idle ride_ice_idle_back dartfrog_idle dartfrog_idle_back`.split(/\s+/);
const VIDEO_ANIMS = {
  // Pfeilgiftfrosch (Leuchtnacht im Dschungel): krabbelt und sitzt (blinzelt); Farben über coats.js
  dartfrog_walk: [56, 60, 32],
  dartfrog_walk_back: [56, 60, 39],
  dartfrog_idle: [56, 60, 49],
  dartfrog_idle_back: [56, 60, 49],
  // seltene Varianten aus Videos (Schaf2: gefleckter Widder, Reiher2: Storch, Fuchs2: Silberfuchs, Eichhörnchen2:
  // Streifenhörnchen, Biber2: Nutria, Affe2: Goldstumpfnase); gleiche Größe wie die normalen Tiere
  sheep2_walk: [80, 88, 23],
  sheep2_walk_back: [80, 88, 24],
  sheep2_idle: [80, 88, 47],
  sheep2_idle_back: [80, 88, 47],
  heron2_flap: [96, 96, 13], // ein Flügelschlag, läuft hin und zurück (VIDEO_YOYO; im Video dreht er sich danach)
  heron2_flap_back: [96, 96, 24],
  heron2_idle: [88, 108, 45],
  heron2_idle_back: [88, 108, 24],
  fox2_walk: [72, 72, 22],
  fox2_walk_back: [72, 72, 20],
  fox2_idle: [72, 72, 22],
  fox2_idle_back: [72, 72, 39],
  arcticfox_walk: [72, 72, 22], // Polarfuchs: der Silberfuchs aufgehellt (tools/arctic-fox.py)
  arcticfox_walk_back: [72, 72, 20],
  arcticfox_idle: [72, 72, 22],
  arcticfox_idle_back: [72, 72, 39],
  squirrel2_run: [64, 60, 22],
  squirrel2_idle: [64, 60, 31],
  squirrel2_idle_back: [64, 60, 37],
  beaver2_walk: [112, 60, 15], // breiterer Rahmen: langer Schwanz
  beaver2_walk_back: [96, 72, 16],
  beaver2_gnaw: [96, 72, 42],
  macaque2_walk: [72, 72, 12],
  macaque2_walk_back: [72, 72, 12],
  macaque2_idle: [72, 72, 37],
  macaque2_idle_back: [72, 72, 24],
  // Mavi die Tierpflegerin: steht (blinzelt) bzw. winkt
  mavi_idle: [88, 116, 36],
  mavi_wave: [88, 116, 107],
  antelope_walk: [72, 100, 24],
  // Wolf und schwarzer Wolf (Wolfsnacht); Dschungel-Kleidung der Spielfigur
  wolf_walk: [80, 80, 26],
  wolf_walk_back: [80, 80, 19],
  wolf_idle: [80, 80, 54],
  wolf_idle_back: [80, 80, 54],
  wolf2_walk: [80, 80, 25],
  wolf2_walk_back: [80, 80, 27],
  wolf2_idle: [80, 80, 54],
  wolf2_idle_back: [80, 80, 54],
  hero_jungle_walk: [88, 116, 25],
  hero_jungle_walk_back: [88, 116, 23],
  hero_jungle_idle: [88, 116, 27],
  hero_jungle_idle_back: [88, 116, 42],
  hero_ice_walk: [88, 145, 24], // Eiswelt (Parka): höher wegen der Kapuze, Fußlinie im selben Verhältnis (140 / 145)
  hero_ice_walk_back: [88, 145, 21],
  hero_ice_idle: [104, 145, 40],
  hero_ice_idle_back: [104, 145, 42],
  penguin_walk: [72, 80, 23], // Pinguin (Eiswelt)
  penguin_walk_back: [72, 80, 12],
  penguin_idle: [72, 80, 24],
  penguin_idle_back: [72, 80, 26],
  seal_walk: [96, 80, 20], // Robbe robbt an Land (Eiswelt)
  seal_walk_back: [96, 72, 21],
  seal_swim_idle: [72, 88, 25], // ... und wippt aufgetaucht im Wasser, während sie Henrik anschaut
  // Hoftiere: Kuh, Schwein, Ziege
  farm_cow_walk: [96, 88, 29],
  farm_cow_walk_back: [96, 88, 21],
  farm_cow_idle: [96, 88, 54],
  farm_cow_idle_back: [96, 88, 54],
  farm_pig_walk: [80, 88, 26],
  farm_pig_walk_back: [80, 88, 27],
  farm_goat_walk: [80, 88, 22],
  farm_goat_walk_back: [80, 88, 23],
  farm_goat_idle: [80, 88, 26],
  farm_goat_idle_back: [80, 88, 54],
  // Dschungel-Tiere
  macaw_idle: [64, 80, 54],
  macaw2_idle: [64, 80, 54],
  macaw_flap: [104, 96, 12],
  toucan_idle: [64, 80, 54],
  toucan_idle_back: [64, 80, 54],
  toucan_flap: [104, 96, 12],
  toucan_flap_back: [104, 96, 14],
  macaw_flap_back: [104, 96, 23],
  macaw2_flap: [104, 96, 20],
  macaw2_flap_back: [104, 96, 10],
  snake_walk: [96, 72, 107],
  snake_walk_back: [96, 72, 94],
  snake_idle: [72, 72, 26],
  snake2_walk: [96, 72, 47],
  snake2_walk_back: [96, 72, 24],
  snake2_idle: [72, 72, 54],
  tarantula_walk: [64, 64, 23],
  tarantula_walk_back: [64, 64, 12],
  tarantula2_walk: [64, 64, 24],
  tarantula2_walk_back: [64, 64, 16],
  howler_walk: [88, 88, 25],
  howler_walk_back: [88, 88, 27],
  howler_idle: [88, 88, 54],
  gibbon_walk: [88, 88, 25],
  gibbon_walk_back: [88, 88, 34],
  gibbon_idle: [88, 88, 34],
  gibbon_idle_back: [88, 88, 54],
  anteater_walk: [104, 72, 24],
  iguana_walk: [96, 56, 24],
  // Biber (Wald): läuft vorne und hinten, knabbert an einem Holzstück
  beaver_walk: [80, 60, 23],
  beaver_walk_back: [96, 72, 21], // größerer Rahmen: von hinten ist er höher
  beaver_gnaw: [96, 72, 95],
  iguana_idle: [96, 56, 54],
  iguana2_walk: [96, 56, 28],
  iguana2_idle: [96, 56, 37],
  jaguar_walk: [104, 96, 10],
  jaguar_walk_back: [104, 96, 10],
  jaguar_idle: [104, 96, 43],
  gorilla_walk: [104, 96, 39],
  gorilla_walk_back: [104, 96, 42],
  gorilla_idle: [104, 96, 54],
  gorilla_idle_back: [104, 96, 54],
  gorilla_drum: [104, 96, 102], // trommelt auf die Brust: aufrichten, trommeln, zurück (siehe GORILLA_DRUM)
  panther_walk: [104, 96, 12],
  panther_walk_back: [104, 96, 17],
  panther_idle: [104, 96, 35],
  panther_idle_back: [104, 96, 24],
  jaguar_tail_idle: [48, 48, 85], // der Schwanz, der aus der Baumkrone hängt (tools/jaguar-tail.py)
  panther_tail_idle: [48, 48, 85],
  anteater_walk_back: [104, 72, 25],
  anteater_idle: [104, 72, 54],
  anteater_idle_back: [104, 72, 52],
  // Tamandua (seltener Ameisenbär): ohne Stehen von hinten (dort das Standbild)
  anteater2_walk: [104, 72, 24],
  anteater2_walk_back: [104, 72, 21],
  anteater2_idle: [104, 72, 18],
  canoe_paddle_anim: [160, 152, 29],
  canoe_paddle_anim_back: [160, 152, 49],
  // Reittiere Maultier (Dschungel) und Seabob (Riff)
  ride_jungle_walk: [160, 230, 26],
  ride_jungle_walk_back: [160, 230, 20],
  ride_jungle_idle: [160, 230, 25],
  ride_jungle_idle_back: [160, 230, 26],
  ride_reef_walk: [160, 230, 32],
  ride_reef_walk_back: [160, 230, 31],
  ride_reef_idle: [160, 230, 45],
  ride_reef_idle_back: [160, 230, 25],
  // Hundeschlitten (Eiswelt, tools/dogsled-anim.py): breite Bilder, Henrik in der Mitte, die Hunde voraus
  ride_ice_walk: [464, 250, 12],
  ride_ice_walk_back: [464, 250, 20],
  ride_ice_idle: [464, 250, 8],
  ride_ice_idle_back: [464, 250, 8],
  // Riff-Tiere schwimmen (auch im Stillhalten)
  ray_swim: [112, 80, 50],
  ray_swim_back: [112, 80, 47],
  ray2_swim: [112, 80, 50],
  ray2_swim_back: [112, 80, 47],
  seahorse_swim: [48, 64, 21],
  seahorse_swim_back: [48, 64, 35],
  turtle_swim: [112, 88, 26],
  turtle_swim_back: [112, 88, 48],
  octopus_swim: [88, 72, 55],
  octopus2_swim: [88, 72, 36], // Kalmar (seltene Variante der Krake)
  jellyfish_swim: [72, 96, 42],
  jellyfish_swim_back: [72, 96, 61],
  jellyfish2_swim: [72, 96, 45],
  jellyfish2_swim_back: [72, 96, 60],
  // Spielfigur taucht (Riff), für Schwimmen und Stillhalten
  hero_swim_anim: [88, 116, 47],
  hero_swim_anim_back: [88, 116, 65],
  // Spielfigur und Wasserbüffel im Bambuswald
  hero_asia_walk: [88, 116, 22],
  hero_asia_walk_back: [88, 116, 25],
  hero_asia_idle: [88, 116, 30],
  hero_asia_idle_back: [88, 116, 25],
  ride_asia_walk: [160, 230, 27],
  ride_asia_walk_back: [160, 230, 21],
  ride_asia_idle: [160, 230, 26],
  ride_asia_idle_back: [160, 230, 26],
  zebra_walk: [80, 104, 24],
  zebra_walk_back: [80, 104, 25],
  hyena_walk: [80, 80, 24],
  hyena_walk_back: [80, 80, 25],
  hyena_idle: [80, 80, 25],
  hyena_idle_back: [80, 80, 24],
  panda_walk: [88, 96, 26],
  panda_walk_back: [88, 96, 25],
  panda_idle: [88, 96, 47],
  redpanda_walk: [72, 72, 30],
  tiger_walk: [120, 104, 32],
  tiger_walk_back: [120, 104, 27],
  tiger_idle: [120, 104, 34],
  tiger_idle_back: [120, 104, 24],
  tiger2_walk: [120, 104, 30],
  tiger2_walk_back: [120, 104, 24],
  tiger2_idle: [120, 104, 24],
  tiger2_idle_back: [120, 104, 24],
  peacock_walk: [96, 96, 30],
  peacock_walk_back: [96, 96, 29],
  peacock2_walk: [96, 96, 31],
  macaque_walk: [72, 72, 10],
  macaque_sit: [72, 72, 1],
  macaque_sit_back: [72, 72, 1],
  macaque_walk_back: [72, 72, 12],
  orangutan_walk: [96, 96, 34],
  orangutan_jump: [112, 96, 40], // Bilder einzeln gezeigt, passend zum Sprung (siehe Orangutan.js)
  orangutan2_jump: [112, 96, 39],
  orangutan_walk_back: [96, 96, 44],
  orangutan_idle: [96, 96, 76],
  orangutan_wave: [112, 96, 81],
  orangutan2_walk: [96, 96, 26],
  orangutan2_walk_back: [96, 96, 46],
  orangutan2_idle: [96, 96, 93],
  orangutan2_wave: [112, 96, 48],
  // Wald: Elch (im Moorwasser wild weiter das Standbild), Igel, Wildschwein sauber und schlammig, Frischling
  elk_walk: [128, 128, 24],
  elk_walk_back: [128, 128, 24],
  elk_idle: [128, 128, 41],
  elk_idle_back: [128, 128, 13],
  hedgehog_walk: [80, 64, 16],
  hedgehog_walk_back: [80, 64, 12],
  hedgehog_idle: [80, 64, 29],
  hedgehog_idle_back: [80, 64, 12],
  boar_walk: [104, 96, 26],
  boar_walk_back: [104, 96, 23],
  boar_idle: [104, 96, 47],
  boar_idle_back: [104, 96, 47],
  boar_mud_walk: [104, 96, 29],
  boar_mud_walk_back: [104, 96, 23],
  boar_mud_idle: [104, 96, 47],
  piglet_walk: [48, 40, 19],
  piglet_walk_back: [48, 40, 18],
  piglet_idle: [48, 40, 25],
  piglet_idle_back: [48, 40, 19],
  // Dschungel: Okapi, Tapir (im Wasser weiter das Standbild)
  okapi_walk: [80, 104, 27],
  okapi_walk_back: [80, 104, 18],
  okapi_idle: [80, 104, 12],
  okapi_idle_back: [80, 104, 47],
  tapir_walk: [96, 88, 23],
  tapir_walk_back: [96, 88, 23],
  tapir_idle: [96, 88, 30],
  tapir_idle_back: [96, 88, 45],
  okapi2_walk: [88, 104, 24], // Streifen-Okapi; breitere Rahmen, die Figur passt sonst nicht hinein
  okapi2_walk_back: [80, 104, 21],
  okapi2_idle: [96, 104, 24],
  okapi2_idle_back: [80, 104, 26],
  // Bambuswald: Tanuki, Yak, Schneeleopard
  tanuki_walk: [72, 72, 21],
  tanuki_walk_back: [72, 72, 24],
  tanuki_idle: [72, 72, 47],
  tanuki_idle_back: [72, 72, 26],
  yak_walk: [112, 104, 28],
  yak_walk_back: [112, 104, 22],
  yak_idle: [112, 104, 25],
  yak_idle_back: [112, 104, 17],
  tanuki2_walk: [72, 72, 25], // Fuchs-Tanuki
  tanuki2_walk_back: [72, 72, 24],
  tanuki2_idle: [72, 72, 22],
  tanuki2_idle_back: [72, 72, 23],
  yak2_walk: [112, 104, 25], // gefleckter Yak (auch Vorlage seiner Fellfarben)
  yak2_walk_back: [112, 104, 24],
  yak2_idle: [128, 104, 20], // breiter: der Schwanz schlägt aus
  yak2_idle_back: [112, 104, 17],
  snowleopard_walk: [88, 80, 48],
  snowleopard_walk_back: [88, 80, 27],
  snowleopard_idle: [88, 80, 47], // ganzes Video: duckt sich mittendrin
  snowleopard_idle_back: [104, 80, 44], // breiter: geduckt
  // Eiswelt: Rentier läuft (Gehege, folgend) und rennt (wild auf dem Pfad), Schneehase hoppelt
  reindeer_walk: [88, 128, 23],
  reindeer_walk_back: [88, 128, 33],
  reindeer_run: [88, 128, 10],
  reindeer_run_back: [88, 128, 13],
  reindeer_idle: [88, 128, 24],
  reindeer_idle_back: [88, 128, 12],
  snowhare_walk: [56, 88, 21],
  snowhare_walk_back: [56, 100, 19], // (jedes zweite Videobild; höher, sonst sind die Ohren beim Sprung oben abgeschnitten)
  snowhare_idle: [56, 88, 24],
  snowhare_idle_back: [56, 88, 24],
  // Eiswelt: Eisbär läuft, steht und frisst (vor und zurück, VIDEO_YOYO); Walross robbt (von hinten mit dem Video von
  // vorne) und steht; Papageitaucher steht und fliegt (Seitenansicht); unter Wasser (Unterwasser-Scheibe) schwimmen
  // Robbe, Sattelrobbe und Walross in Seitenansicht
  polarbear_walk: [152, 148, 20],
  polarbear_walk_back: [168, 148, 26],
  polarbear_idle: [152, 148, 24],
  polarbear_idle_back: [152, 148, 20],
  polarbear_eat: [152, 148, 24],
  walrus_walk: [152, 128, 20],
  walrus_idle: [136, 128, 24],
  walrus_idle_back: [136, 128, 24],
  walrus_underwater: [136, 128, 23],
  seal_underwater: [160, 120, 35],
  seal2_underwater: [200, 120, 39],
  puffin_idle: [64, 68, 24],
  puffin_idle_back: [64, 68, 24],
  puffin_fly_anim: [112, 100, 14],
  // Schneeeule: sitzt (nur von vorne) und fliegt (Flügelschlag, nach rechts; nach links gespiegelt)
  snowowl_idle: [72, 80, 24],
  snowowl_flap: [152, 128, 22],
  // seltene Varianten: Rotbrauner Elch, Fuchsmanguste, Ohrengeier (nur von vorne), Streifenhyäne,
  // Albino-Gorilla (mit Trommeln, siehe GORILLA2_DRUM), weißes Rentier (höherer Rahmen wegen des großen Geweihs)
  elk2_walk: [136, 128, 23],
  elk2_walk_back: [128, 128, 29],
  elk2_idle: [128, 128, 32],
  elk2_idle_back: [128, 128, 22],
  meerkat2_walk: [56, 56, 19],
  meerkat2_walk_back: [56, 64, 21, 48], // höherer Rahmen: von hinten liegt der Schwanz unter den Füßen (Fußlinie 48, Schwanzspitze bis 62)
  meerkat2_idle: [56, 56, 12],
  meerkat2_idle_back: [56, 56, 43],
  vulture2_idle: [88, 108, 49],
  vulture2_flap: [126, 124, 20],
  hyena2_walk: [80, 80, 26],
  hyena2_walk_back: [80, 80, 24],
  hyena2_idle: [80, 80, 17],
  hyena2_idle_back: [80, 80, 15],
  // Zwergflusspferd, Pinselohrschwein, Fischertukan (Tempo siehe VIDEO_RATE)
  hippo2_walk: [96, 88, 25],
  hippo2_walk_back: [96, 88, 25],
  hippo2_idle: [96, 88, 14],
  hippo2_idle_back: [96, 88, 24],
  warthog2_walk: [80, 88, 40],
  warthog2_walk_back: [80, 88, 12],
  warthog2_idle: [80, 88, 11],
  toucan2_idle: [64, 80, 19],
  toucan2_flap: [104, 96, 16],
  toucan2_flap_back: [104, 96, 11],
  // Felsenpinguin, Sattelrobbe, Fetzenfisch, Karettschildkröte (Tempo siehe VIDEO_RATE)
  penguin2_walk: [72, 80, 20],
  penguin2_walk_back: [72, 80, 23],
  penguin2_idle: [72, 80, 11],
  penguin2_idle_back: [72, 80, 13],
  seal2_walk: [96, 80, 11],
  seal2_walk_back: [96, 72, 26],
  seal2_swim_idle: [72, 88, 17],
  seahorse2_swim: [48, 64, 10],
  turtle2_swim: [112, 88, 31],
  turtle2_swim_back: [112, 88, 33],
  gorilla2_walk: [104, 96, 32],
  gorilla2_walk_back: [104, 96, 31],
  gorilla2_idle: [104, 96, 49],
  gorilla2_idle_back: [104, 96, 49],
  gorilla2_drum: [104, 96, 44],
  reindeer2_walk: [96, 136, 17],
  reindeer2_walk_back: [96, 136, 27],
  reindeer2_run: [96, 136, 14],
  reindeer2_run_back: [96, 136, 12],
  reindeer2_idle: [96, 136, 49],
  reindeer2_idle_back: [96, 136, 49],
};

const ZEBRA_FRAME = { frameWidth: 80, frameHeight: 104 };
const MEERKAT_FRAME = { frameWidth: 40, frameHeight: 56 };
const MEERKAT_HOLE_FRAME = { frameWidth: 48, frameHeight: 32 };
const LION_FRAME = { frameWidth: 72, frameHeight: 96 };
const CROC_FRAME = { frameWidth: 72, frameHeight: 92 };
const CROC_WATER_FRAME = { frameWidth: 64, frameHeight: 44 };
const GIRAFFE_FRAME = { frameWidth: 104, frameHeight: 168 };
const GIRAFFE_EAT_FRAME = { frameWidth: 96, frameHeight: 180 };
const ANIMAL_SOUNDS = {
  sheep: 'animal_sheep.mp3',
  cat: 'animal_cat.mp3',
  squirrel: 'animal_squirrel.wav',
  frog: 'animal_frog.mp3',
  zebra: 'animal_zebra.wav',
  flamingo: 'animal_flamingo.wav',
  panda: 'animal_panda.wav',
  macaque: 'animal_macaque.wav',
  peacock: 'animal_peacock.wav', // schallt ab und zu durchs ganze Gebiet
  cow: 'animal_cow.wav',
  pig: 'animal_pig.wav',
  goat: 'animal_goat.wav',
  fish: 'animal_fish.mp3',
  koi: 'animal_fish.mp3', // derselbe Platscher wie beim Fisch
  wolf: 'animal_wolf.wav', // Knurren beim Fangen
  gnu: 'animal_gnu.wav', // Grunzen (beim Fangen und aus der Herde)
  hyena: 'animal_hyena.wav', // kurzes Kichern beim Fangen
  vulture: 'animal_vulture.wav', // Krächzen
  hippo: 'animal_hippo.wav', // Grunzen (auch ab und zu aus dem Wasserloch)
  howler: 'animal_howler.wav', // Brüllen (beim Springen von Baum zu Baum und beim Fangen)
  tapir: 'animal_tapir.wav', // Fiepen (beim Fangen und ab und zu aus dem Wasser)
  tanuki: 'animal_tanuki.wav',
  yak: 'animal_yak.wav', // Grunzen
  elk: 'animal_elk.wav', // tiefes Grunzen (beim Fangen und ab und zu aus dem Nebel)
  gibbon: 'animal_gibbon.wav', // Rufe (beim Springen von Baum zu Baum und beim Fangen)
  macaw: 'animal_macaw.wav', // Krächzen (beim Losfliegen und beim Fangen)
  toucan: 'animal_toucan.wav', // Tukan-Ruf (beim Losfliegen und beim Fangen)
  penguin: 'animal_penguin.wav', // Ruf (beim Fangen und ab und zu aus der Gruppe)
  snowowl: 'animal_snowowl.mp3', // Ruf der Schneeeule (Andre, 24.11.2026)
  polarbear: 'animal_polarbear.mp3', // Brummen (beim Fangen, am Köder, wenn er Henrik riecht)
  reindeer: 'animal_reindeer.mp3', // Grunzen (beim Fangen und ab und zu aus der vorbeitrabenden Herde)
};

export default class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
    this.prepared = new Set(); // Bilder, die setupAssets schon vorbereitet hat
  }

  // überarbeitete Bilder in hoher Auflösung (siehe world/hd.js); nicht bei einem Test-Bild. Auch ohne WebGL (Canvas):
  // im CrazyGames-Portal gibt es nur noch die großen Bilder, shrinkTexture rechnet sie dort klein
  useHd(key) {
    return HD.includes(key) && !TEST_ART[key];
  }

  // Erst nur das Menü (Startbildschirm, ist HTML); die Bilder und Töne lädt das Spiel, sobald man dort etwas gewählt hat
  create() {
    hideLoading();
    const atlasReady = loadAtlasManifest(USE_WEBP, HD_DIR); // Atlanten (src/atlas.js): wo die Bilder auf den Blättern liegen
    const launch = async (data) => {
      await atlasReady;
      loadingStart(); // (CrazyGames: Laden beginnt)
      // Startgebiet: gespeichert, zum Ausprobieren über die Adresse (?level=forest) oder der Tierpark
      const startGroups = levelGroups(data.level ?? new URLSearchParams(location.search).get('level') ?? 'park');
      diagMark('load-start', { groups: startGroups.join(',') });
      showLoading(tr('Das Spiel wird geladen …', 'Loading the game …'), 0);
      this.load.on('progress', setLoadingProgress);
      this.load.once('complete', async () => {
        this.load.off('progress', setLoadingProgress);
        await unpackAtlas(this); // Bilder aus dem Start-Atlas ausschneiden
        diagMark('load-done');
        this.setupAssets();
        // das erste Gebiet aufzubauen dauert einen Moment: solange die Ladeanzeige
        showLoading(tr('Das Spiel startet …', 'Starting the game …'));
        afterPaint(() => {
          // die Boot-Szene läuft weiter (ohne Bild), damit sie später Pakete nachladen kann
          this.scene.launch('Garden', data);
          diagMark('garden-launch');
          loadingStop(); // (CrazyGames: fertig geladen, es wird gespielt)
          gameplayStart();
          startGroups.forEach((g) => loaded.add(g));
          boot = this;
          this.loadNext(); // (falls schon jemand auf ein Paket wartet)
        });
      });
      this.queueAssets((key, sound) => isFirstAsset(key, sound) || startGroups.includes(groupOf(key, sound)));
      this.load.start();
    };
    // neue Spieler: ohne Vorschau und Startbildschirm gleich ins Spiel (höchstens ein Klick bis zum Spielen, CrazyGames);
    // Rückkehrer wählen auf dem Startbildschirm (Weiterspielen ist der eine Klick). Die frühere Vorschau (featureTour.js)
    // zeigt das Spiel nicht mehr beim Start
    if (needsStartScreen()) openStartScreen(launch);
    else {
      startNewGame();
      launch({});
    }
  }

  // nächstes angefordertes Paket laden, danach das übernächste usw.
  loadNext() {
    if (current || !queue.length) return;
    current = queue.shift();
    diagMark('group-start', { group: current });
    currentProgress = 0;
    const onProgress = (p) => {
      currentProgress = p;
      notify();
    };
    this.load.on('progress', onProgress);
    this.load.once('complete', async () => {
      this.load.off('progress', onProgress);
      await unpackAtlas(this); // (spielt man woanders weiter, kommen z. B. die Hoftiere erst hier aus dem Start-Atlas)
      this.setupAssets();
      diagMark('group-done', { group: current });
      loaded.add(current);
      current = null;
      notify();
      this.loadNext();
    });
    this.queueAssets((key, sound) => !isFirstAsset(key, sound) && groupOf(key, sound) === current);
    this.load.start();
  }

  // alle Bilder und Töne in die Warteschlange des Laders, für die want(key, sound) zutrifft
  queueAssets(want) {
    const load = {
      // (liegt ein Bild in einem Atlas, kommt es von dort, siehe src/atlas.js)
      image: (key, url, ...args) => want(key) && (fromAtlas(key, webpUrl(url), 'image') || this.load.image(key, webpUrl(url), ...args)),
      spritesheet: (key, url, cfg, ...args) => want(key) && (fromAtlas(key, webpUrl(url), 'spritesheet', cfg) || this.load.spritesheet(key, webpUrl(url), cfg, ...args)),
      audio: (key, ...args) => want(key, true) && this.load.audio(key, ...args),
    };
    for (const key of [...PIXEL_ART, ...ITEMS]) load.image(key, `assets/${TEST_ART[key] ?? (this.useHd(key) ? `${HD_DIR}/${key}` : key)}.png`);
    load.spritesheet('hero', 'assets/hero.png', HERO_FRAME);
    // Kleidung je Gebiet (siehe hero in levels.js)
    load.spritesheet('hero_forest', 'assets/hero_forest.png', HERO_FRAME);
    load.spritesheet('hero_savanna', 'assets/hero_savanna.png', HERO_FRAME);
    load.spritesheet('hero_asia', 'assets/hero_asia.png', HERO_FRAME);
    load.spritesheet('hero_jungle', 'assets/hero_jungle.png', HERO_FRAME);
    load.spritesheet('hero_ice', 'assets/hero_ice.png', HERO_FRAME); // Eiswelt (Parka)
    load.spritesheet('hero_swim', 'assets/hero_swim.png', HERO_FRAME); // Taucheranzug (Riff)
    load.spritesheet('hero_walk', 'assets/hero_walk.png', HERO_WALK_FRAME); // Laufanimation (Test, nur Wiesen-Kleidung)
    load.spritesheet('hero_walk_back', 'assets/hero_walk_back.png', HERO_WALK_FRAME); // dasselbe von hinten
    load.spritesheet('hero_idle', 'assets/hero_idle.png', HERO_WALK_FRAME); // steht, atmet und blinzelt
    load.spritesheet('hero_forest_walk', 'assets/hero_forest_walk.png', HERO_WALK_FRAME); // Wald-Kleidung läuft (Test)
    load.spritesheet('hero_forest_walk_back', 'assets/hero_forest_walk_back.png', HERO_WALK_FRAME);
    load.spritesheet('hero_forest_idle', 'assets/hero_forest_idle.png', HERO_WALK_FRAME);
    load.spritesheet('hero_forest_idle_back', 'assets/hero_forest_idle_back.png', HERO_WALK_FRAME);
    for (const k of ['walk', 'walk_back', 'idle', 'idle_back']) load.spritesheet(`hero_savanna_${k}`, `assets/hero_savanna_${k}.png`, HERO_WALK_FRAME); // Safari-Kleidung
    load.spritesheet('sheep', 'assets/sheep.png', SHEEP_FRAME);
    load.spritesheet('sheep_eat', 'assets/sheep_eat.png', SHEEP_FRAME); // grasend, Kopf unten
    for (const key of ['sheep2', 'sheep2_eat']) load.spritesheet(key, `assets/${key}.png`, SHEEP_FRAME); // gefleckter Widder (selten)
    // Lauf- und Stehanimation (Test), von vorne und hinten
    for (const key of ['sheep_walk', 'sheep_walk_back', 'sheep_idle', 'sheep_idle_back']) load.spritesheet(key, `assets/${key}.png`, SHEEP_FRAME);
    // Hoftiere: Kuh, Schwein und Ziege (gleiches Format wie das Schaf)
    for (const k of ['cow', 'pig', 'goat']) {
      const frame = k === 'cow' ? { frameWidth: 96, frameHeight: 88 } : SHEEP_FRAME; // die Kuh ist breiter
      load.spritesheet(`farm_${k}`, `assets/farm_${k}.png`, frame);
      load.spritesheet(`farm_${k}_eat`, `assets/farm_${k}_eat.png`, frame);
    }
    load.spritesheet('cat', 'assets/cat.png', CAT_FRAME);
    // Lauf- und Stehanimation (Test), von vorne und hinten
    for (const key of ['cat_walk', 'cat_walk_back', 'cat_idle', 'cat_idle_back']) load.spritesheet(key, `assets/${key}.png`, CAT_FRAME);
    load.spritesheet('cat_eat', 'assets/cat_eat.png', CAT_FRAME); // frisst am Futter (Kopf unten)
    for (const k of ['koi1', 'koi2', 'koi3']) load.spritesheet(k, `assets/${k}.png`, KOI_FRAME); // drei Farbmuster
    load.spritesheet('icecream_seller', 'assets/icecream_seller.png', HERO_FRAME); // Eisverkäuferin (Eisstand-Event)
    for (const k of ['popcorn', 'lemonade', 'cottoncandy', 'pretzel']) load.spritesheet(`${k}_seller`, `assets/${k}_seller.png`, HERO_FRAME); // Verkäufer der festen Buden
    // E-Roller im Tierpark: mit Henrik und abgestellt (tools/scooter-cut.py), fährt von vorne und hinten (tools/scooter-anim.py)
    for (const k of ['scooter', 'scooter_empty', 'scooter_walk', 'scooter_walk_back']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 170, frameHeight: 170 });
    load.spritesheet('mavi', 'assets/mavi.png', HERO_FRAME); // Mavi die Tierpflegerin (führt durch die Geschichte)
    for (const k of ['keeper1', 'keeper2']) load.spritesheet(k, `assets/${k}.png`, HERO_FRAME); // Tierpflegerin und Tierpfleger mit Eimer (füttern, KeeperFeeder.js)
    load.image('nuggets', 'assets/nuggets.png'); // Mr. Nuggets der Expeditionsleiter (steht im Camp, src/npc/Nuggets.js)
    for (let n = 1; n <= 8; n++) load.spritesheet(`visitor${n}`, `assets/visitor${n}.png`, HERO_FRAME); // Besucher im Tierpark
    for (const w of ['meadow', 'forest', 'savanna', 'asia', 'jungle', 'reef']) load.spritesheet(`ride_${w}`, `assets/ride_${w}.png`, { frameWidth: 160, frameHeight: 230 }); // Reittiere
    load.spritesheet('ride_ice', 'assets/ride_ice.png', { frameWidth: 464, frameHeight: 250 }); // Hundeschlitten (Eiswelt, breit: Hunde voraus, tools/dogsled-cut.py)
    // Esel, Pferd und Elefant laufen und stehen (Test)
    for (const w of ['meadow', 'forest']) {
      for (const k of ['walk', 'walk_back', 'idle', 'idle_back']) load.spritesheet(`ride_${w}_${k}`, `assets/ride_${w}_${k}.png`, { frameWidth: 160, frameHeight: 230 });
    }
    // Elefant: die Steh-Bögen sind in zwei Reihen umgebrochen, darum mit Anzahl der Bilder (sonst leere Felder)
    for (const [k, count] of [['walk', 14], ['walk_back', 26], ['idle', 20], ['idle_back', 21]]) {
      load.spritesheet(`ride_savanna_${k}`, `assets/ride_savanna_${k}.png`, { frameWidth: 160, frameHeight: 230, endFrame: count - 1 });
    }
    // Zooauto (Schnellreise, in allen Gebieten): wird vergrößert gezeigt, daher in großer Fassung (tools/car-hd.py)
    const cz = this.useHd('car_zoo') ? hdFactor('car_zoo') : 1;
    load.spritesheet('car_zoo', `assets/${cz > 1 ? `${HD_DIR}/` : ''}car_zoo.png`, { frameWidth: CAR_FRAME.frameWidth * cz, frameHeight: CAR_FRAME.frameHeight * cz });
    const cs = this.useHd('car_snow') ? hdFactor('car_snow') : 1; // Schneemobil (Eiswelt im Tierpark), so groß wie das Zooauto
    load.spritesheet('car_snow', `assets/${cs > 1 ? `${HD_DIR}/` : ''}car_snow.png`, { frameWidth: CAR_FRAME.frameWidth * cs, frameHeight: CAR_FRAME.frameHeight * cs });
    const bz = this.useHd('boat_zoo') ? hdFactor('boat_zoo') : 1; // Zoo-U-Boot (Schnellreise in der Unterwasserwelt), groß wie der Wasserfall
    load.spritesheet('boat_zoo', `assets/${bz > 1 ? `${HD_DIR}/` : ''}boat_zoo.png`, { frameWidth: 240 * bz, frameHeight: 160 * bz });
    load.spritesheet('seaplane', 'assets/seaplane.png', CAR_FRAME); // Schnellreise im Dschungel (Wasserflugzeug)
    // Kanu (Dschungel): leer und mit Henrik darin, je 4 Ansichten
    for (const k of ['canoe', 'canoe_hero']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 144, frameHeight: 152 });
    const wf = this.useHd('waterfall') ? hdFactor('waterfall') : 1; // große Fassung: Bilder 4-mal (Handy 2-mal) so groß, danach verkleinert (shrinkTexture)
    // Wasserfall im Dschungel und derselbe im Wald (eigener Name fürs Wald-Paket)
    for (const key of ['waterfall', 'forest_waterfall']) load.spritesheet(key, `assets/${wf > 1 ? `${HD_DIR}/` : ''}${key}.png`, { frameWidth: 128 * wf, frameHeight: 160 * wf });
    load.spritesheet('cat_sleep', 'assets/cat_sleep.png', CAT_SLEEP_FRAME); // eingerollt auf dem Kratzbaum
    // Katze 2 (seltener Skin)
    load.spritesheet('cat2', 'assets/cat2.png', CAT_FRAME);
    for (const key of ['cat2_walk', 'cat2_walk_back', 'cat2_idle', 'cat2_idle_back']) load.spritesheet(key, `assets/${key}.png`, CAT_FRAME); // läuft und steht (Test)
    load.spritesheet('cat2_eat', 'assets/cat2_eat.png', CAT_FRAME);
    load.spritesheet('cat2_sleep', 'assets/cat2_sleep.png', { frameWidth: 88, frameHeight: 60 }); // Perserkatze liegt breiter
    load.spritesheet('deer', 'assets/deer.png', DEER_FRAME);
    load.spritesheet('deer_eat', 'assets/deer_eat.png', DEER_FRAME);
    load.spritesheet('deer_walk', 'assets/deer_walk.png', DEER_FRAME); // Laufanimation von vorne (Test)
    load.spritesheet('deer_walk_back', 'assets/deer_walk_back.png', DEER_FRAME); // dasselbe von hinten
    load.spritesheet('deer_idle', 'assets/deer_idle.png', DEER_FRAME); // steht (Test)
    load.spritesheet('deer_idle_back', 'assets/deer_idle_back.png', DEER_FRAME);
    load.spritesheet('stag', 'assets/stag.png', STAG_FRAME);
    load.spritesheet('stag_idle', 'assets/stag_idle.png', STAG_FRAME); // Hirsch steht (Test)
    load.spritesheet('stag_idle_back', 'assets/stag_idle_back.png', STAG_FRAME);
    load.spritesheet('stag_walk', 'assets/stag_walk.png', STAG_FRAME); // Hirsch läuft
    load.spritesheet('stag_walk_back', 'assets/stag_walk_back.png', STAG_FRAME);
    load.spritesheet('stag_eat', 'assets/stag_eat.png', STAG_FRAME);
    load.spritesheet('frog', 'assets/frog.png', FROG_FRAME);
    load.spritesheet('frog_hop', 'assets/frog_hop.png', { frameWidth: 56, frameHeight: 78 }); // Sprung (Test, siehe Frog.js)
    load.spritesheet('frog_hop_back', 'assets/frog_hop_back.png', { frameWidth: 56, frameHeight: 78 }); // dasselbe von hinten
    load.spritesheet('frog_idle', 'assets/frog_idle.png', { frameWidth: 56, frameHeight: 78 }); // sitzt (Test)
    load.spritesheet('frog2_hop', 'assets/frog2_hop.png', { frameWidth: 56, frameHeight: 78 }); // blauer Frosch hüpft (Test)
    load.spritesheet('frog2_hop_back', 'assets/frog2_hop_back.png', { frameWidth: 56, frameHeight: 78 });
    load.spritesheet('frog_idle_back', 'assets/frog_idle_back.png', { frameWidth: 56, frameHeight: 78 });
    load.spritesheet('frog2', 'assets/frog2.png', FROG_FRAME); // seltener blauer Frosch
    load.spritesheet('heron', 'assets/heron.png', HERON_FRAME);
    load.spritesheet('heron_fly', 'assets/heron_fly.png', HERON_FLY_FRAME);
    load.spritesheet('heron2', 'assets/heron2.png', HERON_FRAME); // Storch (selten)
    load.spritesheet('heron2_fly', 'assets/heron2_fly.png', HERON_FLY_FRAME);
    load.spritesheet('heron_flap', 'assets/heron_flap.png', { frameWidth: 96, frameHeight: 96 }); // Flügelschlag (Test)
    load.spritesheet('heron_idle', 'assets/heron_idle.png', HERON_FRAME); // steht (Test)
    load.spritesheet('heron_idle_back', 'assets/heron_idle_back.png', HERON_FRAME);
    load.spritesheet('heron_flap_back', 'assets/heron_flap_back.png', { frameWidth: 96, frameHeight: 96 });
    load.spritesheet('macaque', 'assets/macaque.png', { frameWidth: 72, frameHeight: 72 }); // Japanmakak (Asien)
    load.spritesheet('macaque2', 'assets/macaque2.png', { frameWidth: 72, frameHeight: 72 }); // Goldstumpfnase (selten)
    // Brüllaffe (Dschungel): laufend, springend (von Krone zu Krone) und mit der Banane
    // Ameisenbär (Dschungel): Standbilder und aufgerichtet am Baum beim Ameisen-Schlecken
    // seltene Varianten (Tamandua, Felsenpinguin, Sattelrobbe) vorerst als Standbilder, ohne Animationen
    for (const k of ['anteater', 'anteater2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 104, frameHeight: 72 });
    for (const k of ['penguin', 'penguin2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 72, frameHeight: 80 }); // Pinguin (Eiswelt)
    // neue Eiswelt-Tiere (Standbilder mit 4 Ansichten, tools/static-sheet.py)
    for (const [k, w, h] of [['snowhare', 76, 82], ['arcticfox', 72, 72], ['snowowl', 72, 80], ['snowowl_fly', 88, 76], ['reindeer', 92, 128], ['reindeer2', 92, 128], ['walrus', 136, 128], ['walrus_sleep', 136, 128], ['polarbear', 152, 148], ['polarbear_wait', 152, 148], ['polarbear_sleep', 152, 148], ['puffin', 64, 68], ['puffin_fly', 84, 78]]) load.spritesheet(k, `assets/${k}.png`, { frameWidth: w, frameHeight: h });
    for (const k of ['seal', 'seal2_water']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 72, frameHeight: 88 }); // Robbe (Eiswelt) im Wasser, mit Wasserring
    for (const k of ['seal_lie', 'seal2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 96, frameHeight: 72 }); // ... an Land (liegt)
    // Tapir und Okapi (Dschungel) mit ihren seltenen Varianten (Schabrackentapir, Streifen-Okapi): Standbilder aus
    // tools/static-sheet.py; der Tapir im Wasser: nur Kopf und Rücken (wie das Nilpferd)
    for (const k of ['tapir', 'tapir2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 96, frameHeight: 88 });
    for (const k of ['tapir_water', 'tapir2_water']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 96, frameHeight: 64 }); // ganze Breite, Wasserkante schräg
    for (const k of ['okapi', 'okapi2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 80, frameHeight: 104 });
    // Elch (Wald, Moor; grau) und der seltene rotbraune Elch: Standbilder aus tools/static-sheet.py; im Wasser nur der obere Teil
    for (const k of ['elk', 'elk2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 128, frameHeight: 128 });
    for (const k of ['elk_water', 'elk2_water']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 128, frameHeight: 112 }); // Wasserkante schräg (Iso-Winkel)
    for (const k of ['hedgehog', 'hedgehog2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 80, frameHeight: 64 }); // Igel und Apfel-Igel (Wald)
    // Wildschwein (Wald), sauber und nach dem Suhlen schlammig; die Bache (seltene Variante boar2) sieht genauso aus, ihr laufen Frischlinge hinterher
    for (const [k, f] of [['boar', 'boar'], ['boar2', 'boar'], ['boar_mud', 'boar_mud'], ['boar2_mud', 'boar_mud']]) load.spritesheet(k, `assets/${f}.png`, { frameWidth: 104, frameHeight: 96 });
    load.spritesheet('piglet', 'assets/piglet.png', { frameWidth: 48, frameHeight: 40 });
    for (const k of ['anteater_eat', 'anteater2_eat']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 88, frameHeight: 80 });
    load.spritesheet('beaver', 'assets/beaver.png', { frameWidth: 80, frameHeight: 60 }); // Biber (Wald, aus Sprites/Biber.webp)
    load.image('beaver_swim', 'assets/beaver_swim.png'); // ... schwimmt (aus dem Biber-Sprite, tools/beaver-swim.py)
    load.spritesheet('beaver2', 'assets/beaver2.png', { frameWidth: 80, frameHeight: 60 }); // Nutria (selten)
    load.image('beaver2_swim', 'assets/beaver2_swim.png');
    for (const k of ['iguana', 'iguana2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 96, frameHeight: 56 }); // Leguan und der seltene blaue
    load.audio('gorilla_beat', 'assets/sounds/gorilla_beat.wav'); // Schlag auf die Brust
    for (const k of ['gorilla', 'gorilla2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 104, frameHeight: 96 }); // Gorilla (Nebel, Lichtung) und Albino-Gorilla
    for (const k of ['jaguar', 'panther']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 104, frameHeight: 96 }); // Jaguar und Panther (seltene Variante)
    for (const k of ['howler', 'howler_jump', 'howler_eat', 'gibbon', 'gibbon_jump', 'gibbon_eat']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 88, frameHeight: 88 }); // ... und der Gibbon (bei Nebel)
    // Schlange und Vogelspinne (Dschungel, Reptilienhaus), dazu ihre seltenen Farben
    // Ara (Dschungel) und der seltene blau-gelbe Ara: sitzend und fliegend
    for (const k of ['macaw', 'macaw2', 'toucan', 'toucan2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 64, frameHeight: 80 });
    for (const k of ['macaw_fly', 'macaw2_fly', 'toucan_fly', 'toucan2_fly']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 88, frameHeight: 80 });
    for (const k of ['snake', 'snake2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 72, frameHeight: 72 });
    for (const k of ['tarantula', 'tarantula2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 64, frameHeight: 64 });
    load.spritesheet('macaque_bath', 'assets/macaque_bath.png', { frameWidth: 72, frameHeight: 72 }); // badet in der heißen Quelle
    load.spritesheet('macaque2_bath', 'assets/macaque2_bath.png', { frameWidth: 72, frameHeight: 72 });
    load.spritesheet('panda', 'assets/panda.png', { frameWidth: 88, frameHeight: 96 }); // Panda (Asien)
    for (const k of ['redpanda', 'redpanda_sit']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 72, frameHeight: 72 }); // roter Panda (Glühwürmchen-Abend), laufend und sitzend
    load.image('redpanda_tree', 'assets/redpanda_tree.png'); // ... oben im Kirschbaum
    // Tanuki (Bambuswald) und Fuchs-Tanuki (seltene Variante), Standbilder; dazu je der Schwanz, der hinter der Verkleidung
    // hervorschaut (doppelte Auflösung)
    for (const k of ['tanuki', 'tanuki2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 72, frameHeight: 72 });
    for (const k of ['tanuki_tail', 'tanuki2_tail']) load.image(k, `assets/${k}.png`);
    for (const k of ['yak', 'yak2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 112, frameHeight: 104 }); // Yak und gefleckter Yak (Hochebene)
    load.spritesheet('snowleopard', 'assets/snowleopard.png', { frameWidth: 88, frameHeight: 80 }); // Schneeleopard (Hochebene)
    load.spritesheet('panda_eat', 'assets/panda_eat.png', { frameWidth: 88, frameHeight: 96 }); // sitzt und frisst Bambus
    for (const key of ['panda2', 'panda2_eat']) load.spritesheet(key, `assets/${key}.png`, { frameWidth: 88, frameHeight: 96 }); // Panda ohne Augenflecken (seltene Variante)
    load.spritesheet('minifish', 'assets/minifish.png', { frameWidth: 20, frameHeight: 16 }); // Zierfische im Aquarium
    load.spritesheet('minifish_swim', 'assets/minifish_swim.png', { frameWidth: 20, frameHeight: 16 }); // ... mit wackelnder Schwanzflosse (tools/fish-wag.cjs)
    load.spritesheet('butterfly', 'assets/butterfly.png', { frameWidth: 64, frameHeight: 64 }); // Schmetterlinge (12 Farben, Platzhalter aus tools/butterfly-sprites.cjs)
    load.spritesheet('reeffish', 'assets/reeffish.png', { frameWidth: 96, frameHeight: 64 }); // Riff-Fische (22 Arten, siehe tools/reef-fish.cjs)
    // Piranha (Dschungel, Regenzeit): schwimmt wie die Riff-Fische; gefangen in der Transportbox
    load.spritesheet('piranha', 'assets/piranha.png', { frameWidth: 96, frameHeight: 64 });
    load.spritesheet('piranha_swim', 'assets/piranha_swim.png', { frameWidth: 96, frameHeight: 64 });
    load.spritesheet('piranha_box', 'assets/piranha_box.png', { frameWidth: 64, frameHeight: 76 });
    load.spritesheet('reeffish_swim', 'assets/reeffish_swim.png', { frameWidth: 96, frameHeight: 64 }); // ... mit wackelnder Schwanzflosse (tools/fish-wag.cjs)
    // Angelfische (docs/plan-angeln.md): 30 Arten in doppelter Auflösung (tools/freshwater-fish.py), mit wackelnder Schwanzflosse
    load.spritesheet('freshfish', 'assets/freshfish.png', { frameWidth: 192, frameHeight: 128 });
    load.spritesheet('freshfish_swim', 'assets/freshfish_swim.png', { frameWidth: 192, frameHeight: 128 });
    for (const k of ['seahorse', 'seahorse2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 48, frameHeight: 64 }); // Seepferdchen (Riff) und Fetzenfisch
    for (const k of ['octopus', 'octopus2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 72, frameHeight: 72 }); // Krake (Riff) und Kalmar (seltene Variante)
    load.spritesheet('dartfrog', 'assets/dartfrog.png', FROG_FRAME); // Pfeilgiftfrosch (Leuchtnacht), Standbild
    for (const k of ['jellyfish', 'jellyfish2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 64, frameHeight: 96 }); // Qualle und Goldqualle (Quallen-Schwarm)
    load.spritesheet('gnu', 'assets/gnu.png', { frameWidth: 88, frameHeight: 96 }); // Gnu (Große Wanderung)
    for (const k of ['wolf', 'wolf_howl', 'wolf_eat', 'wolf2', 'wolf2_howl', 'wolf2_eat']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 80, frameHeight: 80 }); // Wolf und schwarzer Wolf (Wolfsnacht)
    for (const k of ['ray', 'ray2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 112, frameHeight: 80 }); // Rochen und Mantarochen (Riff)
    for (const k of ['turtle', 'turtle2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 112, frameHeight: 88 }); // Meeresschildkröte (und Karettschildkröte) (Riff); im Netz: turtle_net (kommt noch)
    // Pfau (Asien) und der weiße Pfau (seltene Variante); _wheel: schlägt ein Rad
    for (const k of ['peacock', 'peacock_wheel', 'peacock2', 'peacock2_wheel']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 96, frameHeight: 96 });
    // Orang-Utan (Asien) und das Flanschen-Männchen (seltene Variante); _eat: sitzt und frisst; _tree: oben in der Baumkrone
    load.spritesheet('orangutan_eat', 'assets/orangutan_eat.png', { frameWidth: 88, frameHeight: 88 });
    load.spritesheet('orangutan2_eat', 'assets/orangutan2_eat.png', { frameWidth: 88, frameHeight: 88 });
    for (const k of ['orangutan', 'orangutan2']) {
      load.spritesheet(k, `assets/${k}.png`, { frameWidth: 88, frameHeight: 88 });
      load.image(`${k}_tree`, `assets/${k}_tree.png`);
    }
    // Tiger (Asien) und der weiße Tiger (seltene Variante); _peek: neugieriges Gesicht im Bambus
    for (const k of ['tiger_eat', 'tiger2_eat']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 120, frameHeight: 104 });
    for (const k of ['tiger', 'tiger2']) {
      load.spritesheet(k, `assets/${k}.png`, { frameWidth: 120, frameHeight: 104 });
      load.image(`${k}_peek`, `assets/${k}_peek.png`);
    }
    load.spritesheet('flamingo', 'assets/flamingo.png', HERON_FRAME); // Flamingo-Flug (Event)
    load.spritesheet('flamingo_fly', 'assets/flamingo_fly.png', { frameWidth: 104, frameHeight: 100 });
    load.spritesheet('flamingo_baby', 'assets/flamingo_baby.png', HERON_FRAME); // Küken (Tierbabys)
    load.spritesheet('fish', 'assets/fish.png', FISH_FRAME);
    // weitere Fischarten (Skins): Wiese Karpfen, Schleie, Rotauge, Barsch; Wald Forelle, Äsche, Hecht, Wels (fish2), Stör
    for (const k of ['fish2', 'fish_carp', 'fish_tench', 'fish_roach', 'fish_perch', 'fish_trout', 'fish_grayling', 'fish_pike', 'fish_sturgeon']) load.spritesheet(k, `assets/${k}.png`, FISH_FRAME);
    load.spritesheet('fishbag', 'assets/fishbag.png', FISHBAG_FRAME);
    load.spritesheet('squirrel', 'assets/squirrel.png', SQUIRREL_FRAME);
    load.spritesheet('squirrel2', 'assets/squirrel2.png', SQUIRREL_FRAME); // Streifenhörnchen (selten)
    load.spritesheet('squirrel_run', 'assets/squirrel_run.png', { frameWidth: 64, frameHeight: 60 }); // rennt (Test)
    load.spritesheet('squirrel_idle', 'assets/squirrel_idle.png', { frameWidth: 64, frameHeight: 60 }); // sitzt (Test)
    load.spritesheet('fox', 'assets/fox.png', FOX_FRAME);
    load.spritesheet('fox_eat', 'assets/fox_eat.png', FOX_FRAME);
    for (const key of ['fox2', 'fox2_eat']) load.spritesheet(key, `assets/${key}.png`, FOX_FRAME); // Silberfuchs (selten)
    load.spritesheet('fox_walk', 'assets/fox_walk.png', FOX_FRAME); // Laufanimation von vorne (Test)
    load.spritesheet('fox_walk_back', 'assets/fox_walk_back.png', FOX_FRAME); // dasselbe von hinten
    load.spritesheet('fox_idle', 'assets/fox_idle.png', FOX_FRAME); // steht (Test)
    load.spritesheet('fox_idle_back', 'assets/fox_idle_back.png', FOX_FRAME); // dasselbe von hinten
    load.spritesheet('fox_sleep', 'assets/fox_sleep.png', FOX_SLEEP_FRAME); // eingerollt vor der Höhle
    load.spritesheet('fox2_sleep', 'assets/fox2_sleep.png', FOX_SLEEP_FRAME); // ... Silberfuchs (aus fox_sleep umgefärbt)
    load.spritesheet('arcticfox_eat', 'assets/arcticfox_eat.png', FOX_FRAME); // Polarfuchs (Eiswelt-Paket, tools/arctic-fox.py)
    load.spritesheet('arcticfox_sleep', 'assets/arcticfox_sleep.png', FOX_SLEEP_FRAME);
    load.spritesheet('antelope', 'assets/antelope.png', ANTELOPE_FRAME);
    load.spritesheet('antelope_eat', 'assets/antelope_eat.png', ANTELOPE_FRAME);
    load.spritesheet('antelope2', 'assets/antelope2.png', ANTELOPE_FRAME); // Oryx (seltener Skin)
    load.spritesheet('antelope2_eat', 'assets/antelope2_eat.png', ANTELOPE_FRAME);
    load.spritesheet('zebra', 'assets/zebra.png', ZEBRA_FRAME);
    // Schläfchen im Gehege (tools/sleep-sheets.py, siehe penLife.js): liegend, je Ansicht ein Bild, so hoch wie das Grundbild.
    // Jedes Bild kommt mit dem Paket seiner Art (Name beginnt mit dem Tier)
    for (const [k, w, h] of [['deer', 72, 96], ['stag', 80, 112], ['sheep', 80, 88], ['sheep2', 80, 88], ['antelope', 72, 100], ['zebra', 80, 104], ['okapi', 80, 104], ['penguin', 72, 80], ['reindeer', 92, 128], ['tanuki', 72, 72], ['wolf', 80, 80]]) {
      load.spritesheet(`${k}_sleep`, `assets/${k}_sleep.png`, { frameWidth: w, frameHeight: h });
    }
    load.spritesheet('zebra_drink', 'assets/zebra_drink.png', ZEBRA_FRAME); // trinkt mit gesenktem Kopf
    // Schoko-Zebra (seltener Skin, umgefärbt mit tools/recolor.js)
    load.spritesheet('zebra2', 'assets/zebra2.png', ZEBRA_FRAME);
    load.spritesheet('zebra2_drink', 'assets/zebra2_drink.png', ZEBRA_FRAME);
    for (const [key, [frameWidth, frameHeight, count]] of Object.entries(SAVANNA_ANIMS)) load.spritesheet(key, `assets/${key}.png`, { frameWidth, frameHeight, endFrame: count - 1 });
    for (const [key, [frameWidth, frameHeight, count]] of Object.entries(VIDEO_ANIMS)) load.spritesheet(key, `assets/${key}.png`, { frameWidth, frameHeight, endFrame: count - 1 });
    for (const k of ['meerkat', 'meerkat2']) load.spritesheet(k, `assets/${k}.png`, MEERKAT_FRAME); // Erdmännchen und Fuchsmanguste
    load.spritesheet('meerkat_hole', 'assets/meerkat_hole.png', MEERKAT_HOLE_FRAME); // im Erdloch
    load.audio('meerkat_alarm', 'assets/sounds/meerkat_alarm.wav'); // Warnpfiff des Wächters
    load.spritesheet('lion', 'assets/lion.png', LION_FRAME);
    load.spritesheet('lion_eat', 'assets/lion_eat.png', LION_FRAME);
    load.image('lion_sleep', 'assets/lion_sleep.png'); // liegend, schläft (Kopf nach rechts)
    load.image('lion_alert', 'assets/lion_alert.png'); // liegend, schaut auf
    // Schwarzmähnen-Löwe (seltener Skin): dieselben vier Bilder
    load.spritesheet('lion2', 'assets/lion2.png', LION_FRAME);
    load.spritesheet('lion2_eat', 'assets/lion2_eat.png', LION_FRAME);
    load.image('lion2_sleep', 'assets/lion2_sleep.png');
    load.image('lion2_alert', 'assets/lion2_alert.png');
    load.audio('lion_roar', 'assets/sounds/lion_roar.wav');
    load.audio('wolf_howl', 'assets/sounds/wolf_howl.wav'); // Wolfsgeheul (siehe tools/prepare-sounds.js)
    load.spritesheet('croc', 'assets/croc.png', CROC_FRAME);
    load.spritesheet('croc_water', 'assets/croc_water.png', CROC_WATER_FRAME); // nur der Kopf schaut aus dem Wasser
    // Savanne in den Wetterphasen: Skins (Schuhschnabel, Albino-Krokodil, Lungenfisch) und neue Tiere
    load.spritesheet('shoebill', 'assets/shoebill.png', HERON_FRAME);
    load.spritesheet('shoebill_fly', 'assets/shoebill_fly.png', HERON_FLY_FRAME);
    load.spritesheet('croc_albino', 'assets/croc_albino.png', CROC_FRAME);
    load.spritesheet('croc_albino_water', 'assets/croc_albino_water.png', CROC_WATER_FRAME); // Platzhalter (umgefärbt)
    load.spritesheet('lungfish', 'assets/lungfish.png', FISH_FRAME);
    load.spritesheet('lungfish_mud', 'assets/lungfish_mud.png', FISH_FRAME); // steckt im Schlamm (Trockenzeit, Platzhalter)
    for (const k of ['hippo', 'hippo2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 96, frameHeight: 88 }); // Nilpferd (Starkregen) und Zwergflusspferd
    for (const k of ['hippo_water', 'hippo2_water']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 64, frameHeight: 44 }); // ... schwimmend: obere Kopfhälfte
    for (const k of ['hyena', 'hyena_eat', 'hyena2', 'hyena2_eat']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 80, frameHeight: 80 }); // Hyäne (Trockenzeit) und Streifenhyäne
    for (const k of ['warthog', 'warthog2']) load.spritesheet(k, `assets/${k}.png`, { frameWidth: 80, frameHeight: 88 }); // Warzenschwein (Trockenzeit) und Pinselohrschwein
    load.image('warthog_hole', 'assets/warthog_hole.png'); // sein Erdloch (Platzhalter)
    for (const k of ['vulture', 'vulture2']) load.spritesheet(k, `assets/${k}.png`, HERON_FRAME); // Geier (Trockenzeit) und Ohrengeier
    for (const k of ['vulture_fly', 'vulture2_fly']) load.spritesheet(k, `assets/${k}.png`, HERON_FLY_FRAME);
    load.image('bone_pile', `assets/${this.useHd('bone_pile') ? `${HD_DIR}/` : ''}bone_pile.png`); // gestreute Knochen (lockt die Hyänen an)
    load.audio('hyena_laugh', 'assets/sounds/hyena_laugh.wav');
    load.audio('tree_rustle', 'assets/sounds/tree_rustle.wav'); // Rascheln in der Baumkrone (Brüllaffen, Dschungel)
    load.spritesheet('giraffe', 'assets/giraffe.png', GIRAFFE_FRAME);
    load.spritesheet('giraffe_eat', 'assets/giraffe_eat.png', GIRAFFE_EAT_FRAME); // frisst mit gestrecktem Hals an einer Akazie
    load.spritesheet('giraffe2', 'assets/giraffe2.png', GIRAFFE_FRAME); // Schoko-Giraffe (Standbilder aus ihren Animationen)
    load.spritesheet('giraffe2_eat', 'assets/giraffe2_eat.png', GIRAFFE_EAT_FRAME);
    load.audio('step', 'assets/sounds/step.wav'); // Schritt-Geräusch (siehe tools/prepare-sounds.js)
    load.audio('step_indoor', 'assets/sounds/step_indoor.wav'); // ... drinnen (Haupthaus, Hütten, Aquarium)
    load.audio('step_snow', 'assets/sounds/step_snow.wav'); // ... im Schnee (Eiswelt, stepSound in levels.js)
    load.audio('whoosh', 'assets/sounds/whoosh.wav'); // beim Einsetzen eines Werkzeugs
    load.audio('trap', 'assets/sounds/trap.wav'); // Falle schnappt zu
    load.audio('car', 'assets/sounds/car.mp3'); // Auto fährt los (Schnellreise)
    // Tierrufe beim Fangen; Tierarten ohne Eintrag bleiben still
    for (const [species, file] of Object.entries(ANIMAL_SOUNDS)) load.audio(`animal_${species}`, `assets/sounds/${file}`);
    queueAtlasSheets(this.load); // die Atlas-Blätter für die Bilder, die von dort kommen
  }

  // nach dem Laden: Bilder vorbereiten, Animationen anlegen. Läuft nach jedem Ladeschritt (siehe loadRest): nur für die
  // Bilder, die schon da sind, und jedes nur einmal
  setupAssets() {
    const fresh = (key) => this.textures.exists(key) && !this.prepared.has(key);
    // Pixel-Art scharf vergrößern; Figuren und gedrehte Gegenstände bleiben weich
    for (const key of PIXEL_ART) if (!this.useHd(key) && fresh(key)) this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    for (const key of HD) if (this.useHd(key) && fresh(key)) shrinkTexture(this.textures.get(key), hdFactor(key)); // große Bilder in alter Größe anzeigen
    for (const key of this.textures.getTextureKeys()) this.prepared.add(key);
    // Animationen nur für geladene Bilder und nur einmal
    const anims = {
      generateFrameNumbers: (key, config) => (this.textures.exists(key) ? this.anims.generateFrameNumbers(key, config) : null),
      create: (config) => config.frames && !this.anims.exists(config.key) && this.anims.create(config),
    };
    // Bilder pro Sekunde so, dass ein Doppelschritt etwa 0,7 Sekunden dauert (vorne 10 Bilder, hinten 13)
    anims.create({ key: 'hero_walk', frames: anims.generateFrameNumbers('hero_walk'), frameRate: 14, repeat: -1 });
    // E-Roller fährt (alle Videobilder, 24 je Sekunde)
    for (const key of ['scooter_walk', 'scooter_walk_back']) if (this.textures.exists(key)) anims.create({ key, frames: anims.generateFrameNumbers(key), frameRate: 24, repeat: -1 });
    anims.create({ key: 'hero_walk_back', frames: anims.generateFrameNumbers('hero_walk_back'), frameRate: 14, repeat: -1 });
    anims.create({ key: 'hero_idle', frames: anims.generateFrameNumbers('hero_idle'), frameRate: 12, repeat: -1 });
    anims.create({ key: 'mavi_idle', frames: anims.generateFrameNumbers('mavi_idle'), frameRate: 16, repeat: -1, yoyo: true }); // vor und zurück (nur Bilder mit offenen Augen)
    anims.create({ key: 'mavi_wave', frames: anims.generateFrameNumbers('mavi_wave'), frameRate: 24 }); // einmal winken
    anims.create({ key: 'hero_forest_walk', frames: anims.generateFrameNumbers('hero_forest_walk'), frameRate: 14, repeat: -1 });
    // von hinten mehr Bilder pro Doppelschritt (etwa 16), daher schneller abspielen
    anims.create({ key: 'hero_forest_walk_back', frames: anims.generateFrameNumbers('hero_forest_walk_back'), frameRate: 20, repeat: -1 });
    anims.create({ key: 'hero_forest_idle', frames: anims.generateFrameNumbers('hero_forest_idle'), frameRate: 10, repeat: -1 });
    anims.create({ key: 'hero_forest_idle_back', frames: anims.generateFrameNumbers('hero_forest_idle_back'), frameRate: 12, repeat: -1 });
    // Safari-Kleidung: etwas langsamere Schritte als die Wald-Kleidung (ihre Vorlagen haben mehr Bilder pro Schritt)
    for (const [key, frameRate] of [['hero_savanna_walk', 11], ['hero_savanna_walk_back', 12], ['hero_savanna_idle', 10], ['hero_savanna_idle_back', 12]]) {
      anims.create({ key, frames: anims.generateFrameNumbers(key), frameRate, repeat: -1 });
    }
    for (const key of ['deer_walk', 'deer_walk_back', 'stag_walk', 'stag_walk_back']) anims.create({ key, frames: anims.generateFrameNumbers(key), frameRate: 12, repeat: -1 });
    anims.create({ key: 'squirrel_run', frames: anims.generateFrameNumbers('squirrel_run'), frameRate: 16, repeat: -1 });
    anims.create({ key: 'fox_walk', frames: anims.generateFrameNumbers('fox_walk'), frameRate: 12, repeat: -1 });
    anims.create({ key: 'fox_walk_back', frames: anims.generateFrameNumbers('fox_walk_back'), frameRate: 16, repeat: -1 }); // mehr Bilder pro Schritt
    for (const key of ['fox_idle', 'fox_idle_back']) anims.create({ key, frames: anims.generateFrameNumbers(key), frameRate: 10, repeat: -1 });
    // Frosch im Gehege und beim Folgen: Sprung an Sprung (ducken, Flug, landen); in der Wildnis steuert Frog.js die Bilder
    anims.create({ key: 'frog_hop', frames: anims.generateFrameNumbers('frog_hop', { start: 3, end: 18 }), frameRate: 22, repeat: -1 });
    anims.create({ key: 'frog2_hop', frames: anims.generateFrameNumbers('frog2_hop', { start: 5, end: 17 }), frameRate: 18, repeat: -1 });
    anims.create({ key: 'frog2_hop_back', frames: anims.generateFrameNumbers('frog2_hop_back', { start: 10, end: 28 }), frameRate: 26, repeat: -1 });
    for (const key of ['frog_idle', 'frog_idle_back']) anims.create({ key, frames: anims.generateFrameNumbers(key), frameRate: 10, repeat: -1 });
    anims.create({ key: 'frog_hop_back', frames: anims.generateFrameNumbers('frog_hop_back', { start: 3, end: 17 }), frameRate: 21, repeat: -1 });
    anims.create({ key: 'squirrel_idle', frames: anims.generateFrameNumbers('squirrel_idle'), frameRate: 10, repeat: -1 });
    for (const key of ['ride_meadow_walk', 'ride_meadow_walk_back', 'ride_forest_walk']) anims.create({ key, frames: anims.generateFrameNumbers(key), frameRate: 12, repeat: -1 });
    // Pferd von hinten: mehrere Schritte in 31 Bildern, etwas schneller, damit es nicht langsamer trabt als von vorne
    anims.create({ key: 'ride_forest_walk_back', frames: anims.generateFrameNumbers('ride_forest_walk_back'), frameRate: 14, repeat: -1 });
    for (const key of ['ride_savanna_walk', 'ride_savanna_walk_back']) anims.create({ key, frames: anims.generateFrameNumbers(key), frameRate: 16, repeat: -1 });
    for (const key of ['ride_meadow_idle', 'ride_meadow_idle_back', 'ride_forest_idle', 'ride_forest_idle_back', 'ride_savanna_idle', 'ride_savanna_idle_back']) anims.create({ key, frames: anims.generateFrameNumbers(key), frameRate: 10, repeat: -1 });
    for (const key of ['cat2_walk', 'cat2_walk_back']) anims.create({ key, frames: anims.generateFrameNumbers(key), frameRate: 12, repeat: -1 });
    for (const key of ['cat_walk', 'cat_walk_back']) anims.create({ key, frames: anims.generateFrameNumbers(key), frameRate: 12, repeat: -1 });
    for (const key of ['cat_idle', 'cat_idle_back', 'cat2_idle', 'cat2_idle_back']) anims.create({ key, frames: anims.generateFrameNumbers(key), frameRate: 10, repeat: -1 });
    for (const key of ['sheep_walk', 'sheep_walk_back']) anims.create({ key, frames: anims.generateFrameNumbers(key), frameRate: 12, repeat: -1 });
    for (const key of ['sheep_idle', 'sheep_idle_back']) anims.create({ key, frames: anims.generateFrameNumbers(key), frameRate: 10, repeat: -1 });
    for (const key of ['heron_idle', 'heron_idle_back']) anims.create({ key, frames: anims.generateFrameNumbers(key), frameRate: 10, repeat: -1 });
    for (const key of ['heron_flap', 'heron_flap_back']) anims.create({ key, frames: anims.generateFrameNumbers(key), frameRate: 12, repeat: -1 });
    for (const key of ['stag_idle', 'stag_idle_back']) anims.create({ key, frames: anims.generateFrameNumbers(key), frameRate: 10, repeat: -1 });
    for (const key of ['deer_idle', 'deer_idle_back']) anims.create({ key, frames: anims.generateFrameNumbers(key), frameRate: 10, repeat: -1 });
    // Savannentiere: Laufen und Fliegen 12 Bilder pro Sekunde (das Lauftempo passt Animal.render an), sonst 10
    // Giraffe: lange Beine, gemächliches Tempo – langsamere Schritte, sonst trippelt sie. Geier: ein Flügelschlag hat nur
    // 5 Bilder, schnell abgespielt flackert er
    // Gnu: rennt mit der Herde fast doppelt so schnell wie sein Gehtempo (die Animation wird dafür schneller), daher langsamer angesetzt
    const SAVANNA_RATE = { giraffe_walk: 7, giraffe_walk_back: 7, giraffe2_walk: 7, giraffe2_walk_back: 7, vulture_flap: 7, vulture_flap_back: 7, gnu_walk: 7, gnu_walk_back: 7 };
    for (const [key, [, , , feetY]] of [...Object.entries(SAVANNA_ANIMS), ...Object.entries(VIDEO_ANIMS)]) if (feetY && this.textures.exists(key)) this.textures.get(key).customData.feetY = feetY;
    for (const key of Object.keys(SAVANNA_ANIMS)) anims.create({ key, frames: anims.generateFrameNumbers(key), frameRate: SAVANNA_RATE[key] ?? (key.includes('_walk') || key.includes('_flap') ? 12 : 10), repeat: -1 });
    // schneller als im Video: der Wasserbüffel läuft sonst zu gemächlich für das Reittier-Tempo
    // Eiswelt: Henrik macht schnellere Schritte, sonst gleitet er vor dem hellen Schnee sichtbar über den Boden
    // Elch: große, ruhige Schritte – langsamer als im Video, sonst trippelt er
    const VIDEO_RATE = { ride_asia_walk: 31, ride_asia_walk_back: 31, hero_ice_walk: 30, hero_ice_walk_back: 30, elk_walk: 15, elk_walk_back: 15,
      reindeer_run: 18, reindeer_run_back: 18, snowhare_walk: 44, snowhare_walk_back: 42, // Rentier rennt etwas ruhiger, Schneehase hoppelt flink
      // seltene Varianten: ein Schrittzyklus dauert so lange wie beim normalen Tier (ihre Loops sind anders lang). Das
      // weiße Rentier galoppiert im Video viel gemächlicher (14 statt 10 Bilder je Sprung), daher deutlich schneller
      elk2_walk: 14, elk2_walk_back: 18, meerkat2_walk: 23, meerkat2_walk_back: 21, hyena2_walk: 26, hyena2_walk_back: 23, gorilla2_walk: 20, gorilla2_walk_back: 18,
      reindeer2_walk: 18, reindeer2_walk_back: 20, reindeer2_run: 16, reindeer2_run_back: 13, // Rennen ruhiger (war 25 bzw. 17, wirkte hektisch)
      hippo2_walk: 21, hippo2_walk_back: 26, warthog2_walk_back: 15,
      // Stehen als kurzer Loop mit allen Videobildern: deutlich langsamer als im Video, sonst wirkt es hektisch
      dartfrog_walk: 36, dartfrog_walk_back: 36, dartfrog_idle: 18, dartfrog_idle_back: 18, // Pfeilgiftfrosch: flinker als im Video
      hippo2_idle: 10, hippo2_idle_back: 10, warthog2_idle: 10, toucan2_idle: 10,
      // Felsenpinguin, Sattelrobbe, Fetzenfisch, Karettschildkröte: so lange je Zyklus wie beim normalen Tier; Fetzenfisch und
      // Karettschildkröte gemächlicher (das Seepferdchen wedelt im Video hektisch)
      penguin2_walk: 21, penguin2_idle: 11, penguin2_idle_back: 12, seal2_walk: 13, seal2_walk_back: 30, seal2_swim_idle: 16,
      seahorse2_swim: 8, turtle2_swim: 22, turtle2_swim_back: 16 };
    const VIDEO_YOYO = ['heron2_flap', 'polarbear_eat']; // auch vor und zurück (nicht nur Stehen)
    for (const key of Object.keys(VIDEO_ANIMS)) anims.create({ key, frames: anims.generateFrameNumbers(key), frameRate: VIDEO_RATE[key] ?? (VIDEO_HALF.includes(key) ? 12 : 24), repeat: -1, yoyo: key.includes('_idle') || VIDEO_YOYO.includes(key) });
    // Gorilla beim Trommel-Duell: dasselbe Video in drei Stücken (aufrichten, durchgehend trommeln, zurück)
    for (const [key, [start, end, repeat]] of Object.entries(GORILLA_DRUM)) {
      anims.create({ key, frames: anims.generateFrameNumbers('gorilla_drum', { start, end }), frameRate: 24, repeat });
    }
    for (const [key, [start, end, repeat]] of Object.entries(GORILLA2_DRUM)) {
      anims.create({ key, frames: anims.generateFrameNumbers('gorilla2_drum', { start, end }), frameRate: 24, repeat });
    }
    // Fellfarben (z. B. graue und schwarze Schafe): vorab nur die kleinen Bilder fürs Tierbuch; die Spritesheets entstehen,
    // sobald ein Tier die Farbe bekommt (ensureCoat in animals/coats.js)
    makeCoatIcons(this);
  }
}
