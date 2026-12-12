// Seeded generation of the mountain pass: nine connected regions, the quest, the true
// clue, the gear, the enemies and the plan for how the pass changes on the way back.
// Nothing here touches the browser; the same seed always builds the same mountain.
import { MAP, QUESTS, REGION_NAMES, TILES } from './config.js';
import { createRandom, int, pick } from './random.js';

const { cols, rows } = MAP;

// Region dividers: vertical walls at x=19 and x=39, horizontal walls at y=11 and y=23.
// Region r (1..9): column (r-1)%3, row floor((r-1)/3).
export function regionOf(x, y) {
  const col = x < 19 ? 0 : x < 39 ? 1 : 2;
  const row = y < 11 ? 0 : y < 23 ? 1 : 2;
  return row * 3 + col + 1;
}

function regionBounds(r) {
  const col = (r - 1) % 3;
  const row = Math.floor((r - 1) / 3);
  const x0 = col === 0 ? 1 : col === 1 ? 20 : 40;
  const x1 = col === 0 ? 18 : col === 1 ? 38 : 58;
  const y0 = row === 0 ? 1 : row === 1 ? 12 : 24;
  const y1 = row === 0 ? 10 : row === 1 ? 22 : 34;
  return { x0, x1, y0, y1 };
}

/** Breadth-first reachability over walkable tiles (chasm counts as blocked here). */
export function reachable(grid, from, walkChasm) {
  const seen = new Set([`${from.x},${from.y}`]);
  const queue = [from];
  const passable = (x, y) => {
    if (x < 0 || y < 0 || x >= cols || y >= rows) return false;
    const t = grid[y][x];
    if (t === TILES.WALL || t === TILES.TREE || t === TILES.ROCK) return false;
    if (t === TILES.CHASM && !walkChasm) return false;
    return true;
  };
  while (queue.length > 0) {
    const cur = queue.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const key = `${nx},${ny}`;
      if (!seen.has(key) && passable(nx, ny)) {
        seen.add(key);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return seen;
}

function randomFloorTile(random, grid, region, avoid) {
  const { x0, x1, y0, y1 } = regionBounds(region);
  for (let tries = 0; tries < 200; tries += 1) {
    const x = x0 + int(random, x1 - x0 + 1);
    const y = y0 + int(random, y1 - y0 + 1);
    const t = grid[y][x];
    if (t !== TILES.FLOOR && t !== TILES.GRASS && t !== TILES.SNOW) continue;
    if (avoid && avoid.some((a) => Math.abs(a.x - x) + Math.abs(a.y - y) < 3)) continue;
    return { x, y };
  }
  return { x: x0 + 2, y: y0 + 2 };
}

export function generateWorld(seed) {
  const random = createRandom(seed);
  const questKey = ['relic', 'curse', 'beast'][seed % 3];
  const quest = QUESTS[questKey];
  const targetRegion = 6 + int(random, 4); // 6..9, always past the halfway mark

  // --- the bare pass: open floor, outer walls, region dividers -----------------
  const grid = [];
  for (let y = 0; y < rows; y += 1) {
    grid.push(new Array(cols).fill(TILES.FLOOR));
  }
  for (let x = 0; x < cols; x += 1) {
    grid[0][x] = TILES.WALL;
    grid[rows - 1][x] = TILES.WALL;
  }
  for (let y = 0; y < rows; y += 1) {
    grid[y][0] = TILES.WALL;
    grid[y][cols - 1] = TILES.WALL;
  }
  for (let y = 1; y < rows - 1; y += 1) {
    grid[y][19] = TILES.WALL;
    grid[y][39] = TILES.WALL;
  }
  for (let x = 1; x < cols - 1; x += 1) {
    grid[11][x] = TILES.WALL;
    grid[23][x] = TILES.WALL;
  }

  // --- doors: one gap in each of the 12 shared edges, sometimes a second --------
  const doors = [];
  const edges = [];
  for (const x of [19, 39]) {
    for (const [y0, y1] of [[1, 10], [12, 22], [24, 34]]) edges.push({ x, y0, y1, vertical: true });
  }
  for (const y of [11, 23]) {
    for (const [x0, x1] of [[1, 18], [20, 38], [40, 58]]) edges.push({ y, x0, x1, vertical: false });
  }
  for (const edge of edges) {
    const put = (x, y) => {
      grid[y][x] = TILES.DOOR;
      doors.push({ x, y, vertical: edge.vertical });
    };
    if (edge.vertical) {
      put(edge.x, edge.y0 + 2 + int(random, edge.y1 - edge.y0 - 3));
      if (random() < 0.3) put(edge.x, edge.y0 + 2 + int(random, edge.y1 - edge.y0 - 3));
    } else {
      put(edge.x0 + 2 + int(random, edge.x1 - edge.x0 - 3), edge.y);
      if (random() < 0.3) put(edge.x0 + 2 + int(random, edge.x1 - edge.x0 - 3), edge.y);
    }
  }

  // --- terrain scatter per region theme ---------------------------------------
  // Scatter never lands beside a door: a rock behind a doorway would seal the pass.
  const doorSides = new Set();
  for (const door of doors) {
    if (door.vertical) {
      doorSides.add(`${door.x - 1},${door.y}`);
      doorSides.add(`${door.x + 1},${door.y}`);
    } else {
      doorSides.add(`${door.x},${door.y - 1}`);
      doorSides.add(`${door.x},${door.y + 1}`);
    }
  }
  const scatter = [];
  const scatterTile = (region, tile, count) => {
    for (let i = 0; i < count; i += 1) {
      const spot = randomFloorTile(random, grid, region, null);
      if (doorSides.has(`${spot.x},${spot.y}`)) continue;
      grid[spot.y][spot.x] = tile;
      scatter.push(spot);
    }
  };
  scatterTile(1, TILES.GRASS, 14);
  scatterTile(2, TILES.TREE, 9);
  scatterTile(2, TILES.GRASS, 8);
  scatterTile(3, TILES.ROCK, 10);
  scatterTile(4, TILES.TREE, 11);
  scatterTile(4, TILES.GRASS, 6);
  scatterTile(5, TILES.ROCK, 8);
  scatterTile(6, TILES.SNOW, 16);
  scatterTile(6, TILES.WATER, 4);
  scatterTile(7, TILES.ROCK, 9);
  scatterTile(8, TILES.ROCK, 8);
  scatterTile(9, TILES.GRASS, 10);

  // The chasm band across region 8: no bridge — only a rope gets you over it.
  for (let x = 21; x <= 37; x += 1) {
    grid[29][x] = TILES.CHASM;
    grid[30][x] = TILES.CHASM;
  }

  // Traps in the Ruins and the Caves.
  const traps = [];
  for (const region of [7, 7, 7, 5, 5]) {
    const spot = randomFloorTile(random, grid, region, traps);
    grid[spot.y][spot.x] = TILES.TRAP;
    traps.push(spot);
  }

  // If scatter ever sealed a door off, clear scatter until every door is reachable.
  const home = { x: 3, y: 3 };
  let seen = reachable(grid, home, true);
  let guard = 0;
  while (guard < 40 && doors.some((d) => !seen.has(`${d.x},${d.y}`))) {
    const spot = scatter[int(random, scatter.length)];
    if (grid[spot.y][spot.x] !== TILES.FLOOR) grid[spot.y][spot.x] = TILES.FLOOR;
    seen = reachable(grid, home, true);
    guard += 1;
  }
  // Every region must be reachable from home, doors included: a door that opens
  // onto a rock seals its region, so clear that region's scatter until it opens.
  for (let region = 1; region <= 9; region += 1) {
    const { x0, x1, y0, y1 } = regionBounds(region);
    guard = 0;
    while (guard < 60) {
      seen = reachable(grid, home, true);
      let open = false;
      for (let y = y0; y <= y1 && !open; y += 1) {
        for (let x = x0; x <= x1 && !open; x += 1) {
          if (seen.has(`${x},${y}`)) open = true;
        }
      }
      if (open) break;
      const spots = scatter.filter((s) => s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1);
      if (spots.length === 0) break;
      const spot = spots[int(random, spots.length)];
      grid[spot.y][spot.x] = TILES.FLOOR;
      guard += 1;
    }
  }

  // --- home cairn, player start ----------------------------------------------
  grid[home.y][home.x] = TILES.HOME;
  const player = { x: 4, y: 4 };

  // --- gear: each piece waits in its own region -------------------------------
  const placed = [home, player];
  const items = [];
  const putItem = (kind, region) => {
    const spot = randomFloorTile(random, grid, region, placed);
    grid[spot.y][spot.x] = TILES.ITEM;
    items.push({ x: spot.x, y: spot.y, kind });
    placed.push(spot);
    return spot;
  };
  putItem('torch', 2);
  putItem('charm', 3);
  putItem('rope', 4);
  putItem('lantern', 5);
  putItem('cloak', 6);
  putItem('sword', 7);
  putItem('herb', 2);
  putItem('herb', 4);
  putItem('herb', 7);
  putItem('oil', 2);
  putItem('oil', 6);

  // --- the clue: one true stone, two travellers' guesses ----------------------
  const clueRegion = pick(random, [3, 4]);
  const decoyRegions = [2, 5, 6].filter((r) => r !== clueRegion).slice(0, 2);
  const clueText = (region) =>
    `The mountain's own voice: "${quest.target} waits in REGION ${targetRegion} — ${REGION_NAMES[targetRegion - 1]}."`;
  const decoyText = (region) =>
    `A traveller's scratch: "${quest.target} lies in REGION ${region}, or so they say."`;
  const clues = [];
  const putClue = (region, text, isTrue) => {
    const spot = randomFloorTile(random, grid, region, placed);
    grid[spot.y][spot.x] = TILES.CLUE;
    clues.push({ x: spot.x, y: spot.y, text, isTrue });
    placed.push(spot);
  };
  putClue(clueRegion, clueText(targetRegion), true);
  for (const region of decoyRegions) putClue(region, decoyText(pick(random, [2, 3, 5, 6, 8])), false);

  // --- the quest target ---------------------------------------------------------
  const targetSpot = randomFloorTile(random, grid, targetRegion, placed);
  let target;
  if (questKey === 'relic') {
    grid[targetSpot.y][targetSpot.x] = TILES.RELIC;
    target = { x: targetSpot.x, y: targetSpot.y, kind: 'relic' };
  } else if (questKey === 'curse') {
    grid[targetSpot.y][targetSpot.x] = TILES.SHRINE;
    target = { x: targetSpot.x, y: targetSpot.y, kind: 'shrine' };
  } else {
    grid[targetSpot.y][targetSpot.x] = TILES.DEN;
    target = { x: targetSpot.x, y: targetSpot.y, kind: 'den' };
  }
  placed.push(targetSpot);

  // --- enemies ------------------------------------------------------------------
  const enemies = [];
  const byTheme = {
    meadow: ['rat', 'wolf'],
    forest: ['wolf', 'crow', 'wolf'],
    rocky: ['crow', 'golem'],
    cave: ['rat', 'rat', 'crow'],
    frozen: ['wolf', 'wolf', 'crow'],
    ruins: ['golem', 'rat', 'crow'],
    chasm: ['crow', 'crow', 'wolf'],
    shrine: ['wolf', 'crow'],
  };
  const themes = ['meadow', 'forest', 'rocky', 'forest', 'cave', 'frozen', 'ruins', 'chasm', 'shrine'];
  for (let region = 1; region <= 9; region += 1) {
    const count = region === 1 ? 1 : 2 + int(random, 2);
    for (let i = 0; i < count; i += 1) {
      const spot = randomFloorTile(random, grid, region, placed);
      const type = pick(random, byTheme[themes[region - 1]]);
      enemies.push({ x: spot.x, y: spot.y, type });
      placed.push(spot);
    }
  }
  if (questKey === 'beast') {
    enemies.push({ x: targetSpot.x, y: targetSpot.y - 1, type: 'greatwolf' });
  }

  // --- the return journey: what changes once the quest is done ------------------
  // Two doors collapse, rock falls on open floor, hounds move in, one shortcut opens.
  const returnPlan = {
    closeDoors: [],
    rockfall: [],
    hounds: [],
    shortcut: null,
  };
  const shuffledDoors = [...doors];
  for (let i = shuffledDoors.length - 1; i > 0; i -= 1) {
    const j = int(random, i + 1);
    [shuffledDoors[i], shuffledDoors[j]] = [shuffledDoors[j], shuffledDoors[i]];
  }
  returnPlan.closeDoors = shuffledDoors.slice(0, 2).map((d) => ({ x: d.x, y: d.y }));
  for (let i = 0; i < 12; i += 1) {
    const region = 1 + int(random, 9);
    const spot = randomFloorTile(random, grid, region, placed);
    returnPlan.rockfall.push(spot);
  }
  for (let i = 0; i < 3; i += 1) {
    const region = 1 + int(random, 9);
    const spot = randomFloorTile(random, grid, region, placed);
    returnPlan.hounds.push(spot);
  }
  // A shortcut: a wall tile on a divider, away from any door.
  const dividers = [];
  for (let y = 2; y < rows - 2; y += 1) {
    dividers.push({ x: 19, y });
    dividers.push({ x: 39, y });
  }
  for (let x = 2; x < cols - 2; x += 1) {
    dividers.push({ x, y: 11 });
    dividers.push({ x, y: 23 });
  }
  const free = dividers.filter((d) => grid[d.y][d.x] === TILES.WALL);
  returnPlan.shortcut = free[int(random, free.length)];

  return {
    seed,
    questKey,
    quest,
    targetRegion,
    grid: grid.map((row) => row.join('')),
    player,
    home,
    items,
    clues,
    target,
    enemies,
    traps,
    doors,
    returnPlan,
  };
}
