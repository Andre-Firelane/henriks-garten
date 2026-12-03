// Bilder in höherer Auflösung (public/assets/hd/, aus tools/hd-sprites.py): sie werden so groß angezeigt wie die
// alten Pixel-Sprites, behalten beim Heranzoomen aber ihre Details. Dazu bekommt jedes Bild seine alte Größe
// (Breite, Höhe, Fußpunkt bleiben gleich), zeigt aber das ganze große Bild.
import Phaser from 'phaser';
import { IS_PHONE } from '../ui/touch.js';
import { TOYS, toyKey } from './toys.js';
import { FURNITURE_ART } from './furnitureArt.js';

// Möbel im Haupthaus: ein Bild je Ansicht (tools/furniture-sprites.py)
export const FURNITURE_KEYS = Object.entries(FURNITURE_ART).flatMap(([id, a]) => a.art.flatMap((v, k) => (v.front ? [`fn_${id}_${k}`, `fn_${id}_${k}_f`] : [`fn_${id}_${k}`])));

export const HD_SCALE = 4;

export const HD = [
  ...Object.keys(TOYS).map(toyKey), // Spielzeug der zweiten Ausbaustufe
  ...FURNITURE_KEYS,
  // Wald
  'fgrass0', 'fgrass1', 'fgrass2', 'forest_path', 'planks_forest', 'pine', 'dark_tree', 'dark_bush', 'log', 'fern', 'mushroom',
  'forest_boulder', 'forest_boulder2', 'forest_stump', 'forest_mossy_log', 'forest_elder', 'forest_hazel', 'forest_bluebells', 'forest_foxglove',
  'forest_anemones', 'forest_violets', 'forest_cave', 'forest_stand', 'forest_bat0', 'forest_bat1', 'forest_bird', 'forest_bird_fly0', 'forest_bird_fly1', 'forest_log_bridge', 'forest_river_rock', 'forest_foam0', 'forest_foam1', 'forest_bridge', 'forest_bridge_front', 'forest_moss0', 'forest_moss1',
  'forest_cliff', 'forest_waterfall',
  'forest_beaver_dam', 'forest_beaver_dam_hole', 'forest_stick', 'forest_gnawed_tree', 'forest_beaver_lodge', 'forest_dark_soil',
  'forest_birch', 'forest_cottongrass', 'forest_oak', 'forest_leafpile', 'forest_toadstools', 'forest_boardwalk', 'forest_moor0', 'forest_moor1', 'forest_moor2', 'forest_leaves0', 'forest_leaves1', 'forest_leaves2', 'forest_moor_water', 'forest_mud', 'forest_bogtree', 'forest_bogtree2', 'acorns', 'wallow', 'boar_ground0', 'boar_ground1', 'boar_ground2',
  'hutwall_forest_x', 'hutwall_forest_y', 'post_hutwall_forest', 'gate_door_forest_x', 'gate_door_forest_y', 'hutroof_forest',
  'hut_desk_forest', 'hut_chair_forest', 'hut_plant_forest', 'hut_shelf_forest', 'trap',
  // Wiese
  'grass0', 'grass1', 'grass2', 'path', 'soil', 'water', 'planks', 'tree', 'bush', 'rock', 'flowers_red', 'flowers_yellow', 'signpost_post',
  'hutwall_meadow_x', 'hutwall_meadow_y', 'post_hutwall_meadow', 'gate_door_meadow_x', 'gate_door_meadow_y', 'hutroof_meadow',
  'hut_desk_meadow', 'hut_chair_meadow', 'hut_plant_meadow', 'hut_shelf_meadow',
  'willow', 'sunflowers', 'corn', 'pumpkins', 'cabbages', 'scarecrow', 'flowers_blue', 'flowers_purple', 'flowers_white',
  'dandelion', 'dandelion_blown', 'beehive', 'birdhouse', 'meadow_well', 'meadow_bench', 'woodpile', 'mailbox', 'clothesline',
  'hay_bale', 'windmill', 'windmill_sails', 'meadow_dock', 'lily_pads', 'duck', 'duck_fly0', 'duck_fly1', 'bee',
  // Tierpark (auch in Asien, Savanne und Dschungel)
  'acacia', 'acacia_bare', 'agrass0', 'agrass1', 'agrass2', 'aquarium_facade', 'asia_water0', 'asia_water1', 'asia_water2', 'bamboo',
  'boulder', 'build_planks', 'build_stakes', 'cat_tree', 'chain_x', 'chain_y', 'cherry_tree', 'climb_tree', 'den', 'den_sand', 'dry_bush',
  'feeder', 'fence_x', 'fence_y', 'wildpark_arch', 'fishpond0', 'fishpond1', 'floor_office', 'fountain', 'gate_chain_x', 'gate_chain_y',
  'gate_door_office_x', 'gate_door_office_y', 'gate_glass_x', 'gate_glass_y', 'gate_glassflap_x', 'gate_glassflap_y', 'gate_net_x',
  'gate_net_y', 'gate_tall_x', 'gate_tall_y', 'gate_x', 'gate_y', 'hammock', 'hay_rack', 'hay_shelter', 'heliconia', 'hibiscus', 'leaf_bush', 'leaf_bush_bare', 'leaf_branch',
  'hotspring', 'hutroof_cathouse', 'hutroof_office', 'hutwall_cathouse_x', 'hutwall_cathouse_y', 'hutwall_office_x', 'hutwall_office_y',
  'hand', 'lantern', 'lasso', 'net', 'rod', 'drum', 'ball', // Werkzeuge (Bilder von Andre, tools/replace-sprites.py)
  'icecream', 'icecream2', 'icecream3', 'icecream_stand', 'popcorn', 'lemonade', 'cottoncandy', 'pretzel', 'popcorn_stand', 'lemonade_stand', 'cottoncandy_stand', 'pretzel_stand', 'jgrass0', 'jgrass1', 'jgrass2', 'jgrass_rain0', 'jgrass_rain1', 'jgrass_rain2',
  'jungle_plant', 'jungle_tree', 'lion_rock', 'mesh_x', 'mesh_y', 'nest_box', 'net_x', 'net_y', 'office_armchair', 'office_chair',
  'office_desk', 'office_plant_monstera', 'office_plant_strelitzia', 'office_rug', 'office_sofa', 'office_table', 'park_path', 'parkfood',
  'peacock_perch', 'reeds', 'reptile_facade', 'sgrass0', 'sgrass1', 'sgrass2', 'stone_lantern', 'sun_rock', 'tall_grass', 'tall_x',
  'tall_y', 'tire_swing', 'torii', 'toy_ball', 'tuft', 'deco_stand', 'stall',
  'stepping_stones', 'flower_arch', 'lantern_post', 'pavilion', 'snowman', 'anchor',
  // Savanne
  'savanna_tallgrass', 'savanna_tallgrass_rain', 'savanna_tallgrass_dry', 'savanna_bush', 'savanna_bush_rain', 'savanna_shrub_rain',
  'savanna_kopje', 'savanna_termite', 'savanna_skull', 'savanna_ribs', 'savanna_pelvis', 'savanna_bones',
  'savanna_rock0', 'savanna_rock1', 'savanna_rock2', 'savanna_rock3', 'savanna_rock4',
  'savanna_grave_patch', 'savanna_grave_patch_soft',
  'exp_tent', 'exp_board', 'campfire', // Expedition (Camp), Lagerfeuer
  'bone', 'bone_pile', 'food', 'gate_door_savanna_x', 'gate_door_savanna_y', 'hut_chair_savanna', 'hut_desk_savanna', 'hut_plant_savanna',
  'hut_shelf_savanna', 'hutroof_savanna', 'hutwall_savanna_x', 'hutwall_savanna_y', 'mud', 'planks_savanna', 'savanna_path',
  'sdry0', 'sdry1', 'sdry2', 'sgrass_rain0', 'sgrass_rain1', 'sgrass_rain2',
  // Bambuswald
  'asia_path', 'planks_asia', 'gate_door_asia_x', 'gate_door_asia_y', 'hutwall_asia_x', 'hutwall_asia_y', 'hutroof_asia', 'hut_chair_asia',
  'hut_chest_small', 'hut_desk_asia', 'hut_plant_asia', 'hut_shelf_asia', 'jar', 'jar_glow', 'koifood',
  'snow_kopje', 'snow_rocks0', 'snow_rocks1', 'snow_pair', 'snow_spire', 'snow_rubble', 'snow_stack', 'snow_lionrock', 'snow_cairn', // verschneite Felsen (tools/snow-rocks.py)
  'prayer_pole', 'stupa', 'salt_stone', 'salttool', 'brush', // Hochebene (tools/plateau-hd.py)
  'glass_x', 'glass_y', 'teahouse', 'tea_table', 'zen_gravel', // neuer Bambuswald (tools/bamboo-placeholders.py)
  'gate_curtain_x', 'gate_curtain_y', 'fruit_plate', 'jungle_shrub', // Tropenhalle (tools/junglehall-placeholders.py)
  // Riff
  'car_zoo', // Zooauto (Schnellreise, vergrößert gezeigt)
  'car_snow', // Schneemobil mit Anhänger (Eiswelt im Tierpark, tools/snowmobile-cut.py)
  'anchor_sack', 'boat_zoo', 'reef_algae', 'reef_anemone', 'reef_brain', 'reef_brain2', 'reef_branch', 'reef_branch2', 'reef_dark', 'reef_fan',
  'reef_fan2', 'reef_gravel', 'reef_kelp', 'reef_path', 'reef_rock', 'reef_sand0', 'reef_sand1', 'reef_sand2', 'reef_seagrass',
  'reef_starfish', 'reef_tube', 'reef_tube2', 'scissors', 'shell', 'tank_rock',
  // Dschungel (waterfall ist ein Bildstreifen, siehe BootScene)
  'banana', 'cliff', 'gate_door_jungle_x', 'gate_door_jungle_y', 'hut_chair_jungle', 'hut_desk_jungle', 'hut_plant_jungle',
  'hut_shelf_jungle', 'hutroof_jungle', 'hutwall_jungle_x', 'hutwall_jungle_y', 'jungle_dock', 'jungle_path', 'machete', 'mangrove',
  'planks_jungle', 'thicket', 'thicket_cut', 'thicket_small', 'waterfall',
  // Aquarium
  'aq_bench', 'aq_lamp', 'aq_path', 'aq_statue', 'coral', 'floor_aquarium', 'hutwall_aquarium_x', 'hutwall_aquarium_y', 'hutwall_tank_x',
  'hutwall_tank_y', 'seaweed', 'tank_chest',
  // Betten in den Hütten (tools/beds.py)
  'hut_bed_savanna', 'hut_bed_savanna_sleep', 'hut_bed_jungle', 'hut_bed_jungle_sleep',
  // Reptilienhaus
  'floor_reptiles', 'terrarium_floor', 'hutwall_reptiles_x', 'hutwall_reptiles_y', 'post_hutwall_reptiles', 'hutwall_terrarium_x',
  'hutwall_terrarium_y', 'post_hutwall_terrarium', 'spider_web',
  // große Glasterrarien, das der Spinnen auf einem Sockel, und der Eckpfosten der Wassertanks (tools/terrarium-glass.py)
  'hutwall_terrarium_raised_x', 'hutwall_terrarium_raised_y', 'post_hutwall_terrarium_raised', 'hutwall_terrarium_raised_back_x', 'hutwall_terrarium_raised_back_y', 'post_hutwall_terrarium_raised_back', 'post_hutwall_tank',
  // Eiswelt (Platzhalter)
  'snow0', 'snow1', 'snow2', 'snow_path', 'ice_water0', 'ice_water1', 'sea_ice0', 'sea_ice1', 'sea_ice2', 'ice_rock', 'ice_block',
  'tundra0', 'tundra1', 'tundra2', 'ice_beach0', 'ice_beach1', 'ice_beach2', // Tundra und Kiesstrand (tools/ice-grounds.py)
  'glacier0', 'glacier1', 'glacier2', 'snow_pine', // Gletscher und verschneite Tanne (tools/ice-placeholders2.py)
  'hutwall_ice_x', 'hutwall_ice_y', 'gate_door_ice_x', 'gate_door_ice_y', 'hutroof_ice', 'planks_ice',
  'hut_desk_ice', 'hut_chair_ice', 'hut_shelf_ice', 'hut_bed_ice', 'hut_bed_ice_sleep',
  'glasswall_x', 'glasswall_y', 'post_glasswall', 'gate_glassdoor_x', 'gate_glassdoor_y', 'glasslow_x', 'glasslow_y', 'post_glasslow', 'gate_glasslow_x', 'gate_glasslow_y', // Glasfassade der Polarhalle (tools/glass-facade.py)
  'stairs_ice', 'seat_stone_ice', // Treppe und Sitzsteine (Tierpark, Eiswelt; tools/polar-stairs.py, tools/stone-seat-ice.py)
];

// Bild für die Menüs (HTML, z. B. Werkzeugkiste, Aktionsknopf): die halb große Fassung aus hd2/, falls es eine gibt –
// das kleine Bild ist dort zu unscharf (der Ball hat nur 32 Pixel)
const HD_SET = new Set(HD);
export const uiImg = (key) => `assets/${HD_SET.has(key) ? 'hd2/' : ''}${key}.png`;

// sehr große Bilder (Dächer, Gebäude) sind nur 2- bzw. 1-mal so groß, sonst zu viel Speicher
const SCALE = { hutroof_cathouse: 2, hutroof_office: 2, hutroof_savanna: 2, hutroof_asia: 2, hutroof_jungle: 2, hutroof_ice: 2, aquarium_facade: 1, reptile_facade: 1, savanna_grave_patch: 2, savanna_grave_patch_soft: 2 };
// auf dem Handy die halb so großen Bilder aus hd2/ (tools/hd-phone.py): ein Viertel des Speichers
export const HD_DIR = IS_PHONE ? 'hd2' : 'hd';
export const hdFactor = (key) => (IS_PHONE ? Math.max(1, (SCALE[key] ?? HD_SCALE) / 2) : (SCALE[key] ?? HD_SCALE));

// Bilder einer großen Textur auf die kleine Größe bringen; die Bildkoordinaten (UV) zeigen weiter auf das ganze Bild.
// Das gilt nur für WebGL. Der Canvas-Renderer (Rechner ohne WebGL, z. B. abgeschaltete Grafikbeschleunigung) würde so nur
// einen Ausschnitt zeigen: dort wird das Bild wirklich verkleinert (downscaleTexture)
export function shrinkTexture(texture, f = HD_SCALE) {
  if (texture.manager.game.renderer.type !== Phaser.WEBGL) return downscaleTexture(texture, f);
  for (const frame of Object.values(texture.frames)) {
    const { u0, v0, u1, v1 } = frame;
    frame.setSize(frame.cutWidth / f, frame.cutHeight / f, frame.cutX / f, frame.cutY / f);
    Object.assign(frame, { u0, v0, u1, v1 });
    // Ausschnitte (setCrop, z. B. halbe Zäune) rechnet Phaser mit der großen Bildbreite: die UVs auf das ganze Bild strecken
    const setCropUVs = frame.setCropUVs;
    frame.setCropUVs = function (crop, ...args) {
      setCropUVs.call(this, crop, ...args);
      crop.u0 *= f;
      crop.v0 *= f;
      crop.u1 *= f;
      crop.v1 *= f;
      return crop;
    };
  }
  texture.customData.hd = f;
}

// Canvas-Renderer: das Bild selbst auf die kleine Größe rechnen, die Ausschnitte (Frames) mit. Danach ist es ein ganz
// normales kleines Bild (customData.hd bleibt leer, hdScale also 1)
function downscaleTexture(texture, f) {
  for (const src of texture.source) {
    if (src.isRenderTexture || !src.image) continue;
    const w = Math.max(1, Math.round(src.width / f));
    const h = Math.max(1, Math.round(src.height / f));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src.image, 0, 0, w, h);
    Object.assign(src, { source: canvas, image: canvas, width: w, height: h, isCanvas: true });
  }
  for (const frame of Object.values(texture.frames)) frame.setSize(frame.cutWidth / f, frame.cutHeight / f, frame.cutX / f, frame.cutY / f);
}

export const hdScale = (scene, key) => scene.textures.get(key).customData.hd ?? 1;

// Deckkraft eines Pixels (in alter Größe gemessen) – wie textures.getPixelAlpha, aber auch für große Bilder
let pixelCtx;
export function pixelAlpha(scene, x, y, key, frameName) {
  const f = hdScale(scene, key);
  if (f === 1) return scene.textures.getPixelAlpha(x, y, key, frameName);
  const frame = scene.textures.getFrame(key, frameName);
  if (!frame || x < 0 || y < 0 || x >= frame.cutWidth || y >= frame.cutHeight) return null;
  pixelCtx ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  pixelCtx.clearRect(0, 0, 1, 1);
  pixelCtx.drawImage(frame.source.image, Math.floor((frame.cutX + x) * f), Math.floor((frame.cutY + y) * f), 1, 1, 0, 0, 1, 1);
  return pixelCtx.getImageData(0, 0, 1, 1).data[3];
}
