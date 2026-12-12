// When the Mountain Calls — every tuning number, colour, name and text in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window,
// so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

// The map: 60 columns x 36 rows of 15px cells, top-left at (0, 44) under the HUD bar.
// The side panel takes x 900..1280; the message log takes y 584..720.
export const MAP = { cols: 60, rows: 36, cell: 15, x: 0, y: 44, width: 900, height: 540 };
export const PANEL = { x: 908, width: 364 };
export const LOG = { x: 12, y: 606, lines: 3, gap: 26 };

export const PLAYER = { hp: 24, damage: 4, swordDamage: 6, herbHeal: 8, oilDamage: 8 };

// Vision in tiles: base, with a lantern, inside the dark Caves without one, in the storm.
export const VISION = { base: 8, lantern: 11, dark: 3, storm: 6 };

export const COLD_TURNS = 6; // turns between cold bites in the Frozen Tarn without a cloak
export const COLD_DAMAGE = 1;
export const TRAP_DAMAGE = 3;
export const SHOVE_BONUS = 2; // extra damage when an attack slams a foe into a wall
export const SHOVE_CHASM_DAMAGE = 6; // damage when a foe is shoved into the chasm

export const QUESTS = {
  relic: { name: 'Recover the Sunken Bell', short: 'RELIC', target: 'the Sunken Bell', verb: 'Recover' },
  curse: { name: 'Break the Curse of the Shrine', short: 'CURSE', target: 'the Cursed Shrine', verb: 'Break' },
  beast: { name: 'Drive out the Great Wolf', short: 'BEAST', target: 'the Great Wolf', verb: 'Drive out' },
};

export const REGION_NAMES = [
  'Trailhead Meadow', // 1
  'Pinewood', // 2
  'Rocky Slope', // 3
  'Old Forest', // 4
  'The Caves', // 5 — dark without a lantern
  'Frozen Tarn', // 6 — cold without a cloak
  'The Ruins', // 7
  'Chasm Crossing', // 8 — chasm needs a rope
  'Shrine Grounds', // 9
];

export const REGION_THEME = [
  'meadow', 'forest', 'rocky', 'forest', 'cave', 'frozen', 'ruins', 'chasm', 'shrine',
];

// Tile glyphs and what they mean. Walls, trees and rocks block sight; chasm blocks
// walking unless the adventurer carries a rope.
export const TILES = {
  WALL: '#', FLOOR: '.', GRASS: ',', TREE: 'T', ROCK: '^', WATER: '~', SNOW: '*',
  CHASM: '=', DOOR: '+', SHRINE: '%', CLUE: '?', ITEM: '!', RELIC: '$', DEN: 'B',
  TRAP: 'x', HOME: 'H',
};

export const ENEMIES = {
  wolf: { glyph: 'w', name: 'wolf', hp: 6, damage: 2, fearsTorch: true, flying: false, slow: false },
  crow: { glyph: 'c', name: 'crow', hp: 3, damage: 1, fearsTorch: false, flying: true, slow: false },
  rat: { glyph: 'r', name: 'cave rat', hp: 2, damage: 1, fearsTorch: false, flying: false, slow: false },
  golem: { glyph: 'g', name: 'stone golem', hp: 12, damage: 3, fearsTorch: false, flying: false, slow: true },
  hound: { glyph: 'h', name: 'avalanche hound', hp: 8, damage: 3, fearsTorch: false, flying: false, slow: false },
  greatwolf: { glyph: 'W', name: 'Great Wolf', hp: 30, damage: 5, fearsTorch: false, flying: false, slow: false },
};

export const GEAR = {
  torch: { glyph: '!', name: 'Torch', blurb: 'wolves will not come close while it burns' },
  rope: { glyph: '!', name: 'Rope', blurb: 'lets you cross the chasm' },
  lantern: { glyph: '!', name: 'Lantern', blurb: 'lights the dark Caves' },
  cloak: { glyph: '!', name: 'Warm Cloak', blurb: 'keeps the Frozen Tarn from biting' },
  sword: { glyph: '!', name: 'Iron Sword', blurb: '+2 damage; golems feel its edge' },
  herb: { glyph: '!', name: 'Herbs', blurb: 'press H to heal 8' },
  oil: { glyph: '!', name: 'Oil Flask', blurb: 'press F to hurl it at a foe' },
  charm: { glyph: '!', name: 'Ember Charm', blurb: 'breaks the shrine curse' },
};

export const PALETTE = {
  backdrop: '#0b0e14',
  hud: '#121826',
  panel: '#101623',
  panelEdge: '#2a3648',
  text: '#e8eef7',
  muted: '#93a0b4',
  dim: '#5b6b82',
  gold: '#f2c94c',
  green: '#7dc98a',
  red: '#e5534b',
  orange: '#e8913f',
  blue: '#6cb6ff',
  purple: '#c39bd3',
  floor: '#232c3d',
  floorDim: '#161d2b',
  wall: '#55627a',
  wallDim: '#2c3648',
  grass: '#4d7a52',
  tree: '#3f7a44',
  rock: '#8a8f98',
  water: '#3f7fa8',
  snow: '#c8d4e0',
  chasm: '#05070b',
  door: '#c9a86a',
  player: '#ffd94d',
  enemy: '#ff7a6b',
  boss: '#ff4d6d',
};

export const FONT = '"IBM Plex Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'mountain-calls.best';
