// The game's rules and state, with no drawing and no browser in it: the seeded mountain,
// the adventurer, the enemies, the gear, the quest and the pass that changes behind you.
// act() advances one keyboard turn and returns what happened as bit flags, so the caller
// can react without the world knowing about screens or sound. Nothing here rolls dice
// outside the seeded stream, so the same seed and the same keys always play the same run.
import {
  COLD_DAMAGE, COLD_TURNS, ENEMIES, MAP, PLAYER, SHOVE_BONUS, SHOVE_CHASM_DAMAGE,
  TILES, TRAP_DAMAGE, VISION,
} from './config.js';
import { generateWorld, regionOf, reachable } from './gen.js';

export const EVENT_HIT = 1; // the adventurer took damage
export const EVENT_KILL = 2; // a foe fell
export const EVENT_PICKUP = 4; // gear, herb or oil taken
export const EVENT_CLUE = 8; // a standing stone was read
export const EVENT_QUEST = 16; // the quest's goal is done
export const EVENT_CHANGED = 32; // the pass changed on the way back
export const EVENT_OVER = 64; // death ended the run
export const EVENT_WIN = 128; // the adventurer came home

const BLOCK_SIGHT = new Set([TILES.WALL, TILES.TREE, TILES.ROCK]);
const WALKABLE = new Set([
  TILES.FLOOR, TILES.GRASS, TILES.SNOW, TILES.WATER, TILES.DOOR, TILES.ITEM,
  TILES.CLUE, TILES.RELIC, TILES.SHRINE, TILES.DEN, TILES.TRAP, TILES.HOME,
]);

function key(x, y) {
  return `${x},${y}`;
}

/** Line of sight: true when no sight-blocking tile stands between the two points. */
function lineOfSight(grid, x0, y0, x1, y1) {
  let dx = Math.abs(x1 - x0);
  let dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  for (;;) {
    if (x === x1 && y === y1) return true;
    if (!(x === x0 && y === y0) && BLOCK_SIGHT.has(grid[y][x])) return false;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}

export function createWorld(seed) {
  const gen = generateWorld(seed);
  const grid = gen.grid.map((row) => row.split(''));
  const player = {
    x: gen.player.x, y: gen.player.y, hp: PLAYER.hp, maxHp: PLAYER.hp,
    facing: { dx: 1, dy: 0 },
    gear: {}, herbs: 0, oil: 0, torchLit: false,
  };
  const enemies = gen.enemies.map((e, index) => ({
    x: e.x, y: e.y, type: e.type, hp: ENEMIES[e.type].hp, alive: true, index,
  }));
  const state = {
    seed,
    questKey: gen.questKey,
    quest: gen.quest,
    targetRegion: gen.targetRegion,
    target: gen.target,
    turn: 0,
    questDone: false,
    changed: false,
    storm: false,
    outcome: null, // 'won' | 'dead'
    deathCause: '',
    clue: null, // the true clue's text, once read
    clueKnown: false,
    log: [],
    kills: 0,
    regionsSeen: new Set([1]),
  };
  const explored = new Set();
  let visible = new Set();
  let changedTiles = new Set(); // tiles the return-change altered, drawn marked

  function log(message) {
    state.log.push(message);
    if (state.log.length > 60) state.log.shift();
  }

  function region() {
    return regionOf(player.x, player.y);
  }

  function visionRadius() {
    if (state.storm) return VISION.storm;
    if (region() === 5 && !player.gear.lantern) return VISION.dark;
    if (player.gear.lantern) return VISION.lantern;
    return VISION.base;
  }

  function computeVisible() {
    visible = new Set();
    const radius = visionRadius();
    for (let y = Math.max(0, player.y - radius); y <= Math.min(MAP.rows - 1, player.y + radius); y += 1) {
      for (let x = Math.max(0, player.x - radius); x <= Math.min(MAP.cols - 1, player.x + radius); x += 1) {
        const dx = x - player.x;
        const dy = y - player.y;
        if (dx * dx + dy * dy > radius * radius) continue;
        if (lineOfSight(grid, player.x, player.y, x, y)) {
          visible.add(key(x, y));
          explored.add(key(x, y));
        }
      }
    }
  }

  function tileAt(x, y) {
    return grid[y][x];
  }

  function enemyAt(x, y) {
    for (const e of enemies) if (e.alive && e.x === x && e.y === y) return e;
    return null;
  }

  function canWalk(x, y, flying) {
    if (x < 0 || y < 0 || x >= MAP.cols || y >= MAP.rows) return false;
    const t = tileAt(x, y);
    if (t === TILES.CHASM) return flying || Boolean(player.gear.rope);
    // The shrine only opens to the Ember Charm: without it the tile is a wall.
    if (t === TILES.SHRINE) return Boolean(player.gear.charm);
    return WALKABLE.has(t);
  }

  function damagePlayer(amount, cause) {
    player.hp -= amount;
    if (player.hp <= 0) {
      player.hp = 0;
      state.outcome = 'dead';
      state.deathCause = cause;
      return EVENT_HIT | EVENT_OVER;
    }
    return EVENT_HIT;
  }

  function killEnemy(enemy, cause) {
    enemy.alive = false;
    state.kills += 1;
    log(`${ENEMIES[enemy.type].name} falls. ${cause}`);
    return EVENT_KILL;
  }

  function attack(enemy, dx, dy) {
    let events = 0;
    let damage = player.gear.sword ? PLAYER.swordDamage : PLAYER.damage;
    if (enemy.type === 'golem' && !player.gear.sword) damage = 1;
    const bx = enemy.x + dx;
    const by = enemy.y + dy;
    let shoved = false;
    if (bx >= 0 && by >= 0 && bx < MAP.cols && by < MAP.rows) {
      if (tileAt(bx, by) === TILES.CHASM) {
        enemy.hp -= SHOVE_CHASM_DAMAGE;
        damage += SHOVE_CHASM_DAMAGE;
        shoved = true;
        log(`You shove the ${ENEMIES[enemy.type].name} toward the chasm!`);
      } else if (BLOCK_SIGHT.has(tileAt(bx, by))) {
        damage += SHOVE_BONUS;
        log(`You slam the ${ENEMIES[enemy.type].name} against the rock! (+${SHOVE_BONUS})`);
      } else if (canWalk(bx, by, false) && !enemyAt(bx, by) && !(player.x === bx && player.y === by)) {
        enemy.x = bx;
        enemy.y = by;
        shoved = true;
        log(`You shove the ${ENEMIES[enemy.type].name} back a step.`);
      }
    }
    enemy.hp -= damage;
    if (enemy.hp <= 0) {
      events |= killEnemy(enemy, shoved ? 'It never gets up.' : '');
      if (enemy.type === 'greatwolf') {
        state.questDone = true;
        events |= EVENT_QUEST;
        log('The Great Wolf is driven out! The mountain exhales. Now come home.');
        changeThePass();
        events |= EVENT_CHANGED;
      }
    } else {
      log(`You strike the ${ENEMIES[enemy.type].name} for ${damage}. (${enemy.hp} left)`);
    }
    return events;
  }

  function pickUp(tile) {
    const item = gen.items.find((i) => i.x === player.x && i.y === player.y);
    if (!item) return 0;
    grid[player.y][player.x] = TILES.FLOOR;
    if (item.kind === 'herb') {
      player.herbs += 1;
      log(`Picked up Herbs. (press H to heal ${PLAYER.herbHeal})`);
    } else if (item.kind === 'oil') {
      player.oil += 1;
      log('Picked up an Oil Flask. (press F to hurl it)');
    } else {
      player.gear[item.kind] = true;
      const names = { torch: 'Torch', rope: 'Rope', lantern: 'Lantern', cloak: 'Warm Cloak', sword: 'Iron Sword', charm: 'Ember Charm' };
      log(`Picked up the ${names[item.kind]}.`);
      if (item.kind === 'torch') log('Press T to raise it — wolves will not come close.');
      if (item.kind === 'rope') log('The chasm can be crossed now.');
      if (item.kind === 'lantern') log('The dark Caves are lit for you now.');
      if (item.kind === 'cloak') log('The cold of the Frozen Tarn cannot bite you now.');
    }
    return EVENT_PICKUP;
  }

  function readClue() {
    const clue = gen.clues.find((c) => c.x === player.x && c.y === player.y);
    if (!clue) return 0;
    grid[player.y][player.x] = TILES.FLOOR;
    log(clue.text);
    if (clue.isTrue) {
      state.clue = clue.text;
      state.clueKnown = true;
      log('That is the mountain\'s own voice — a TRUE clue.');
    } else {
      log('A traveller\'s guess. It may be wrong.');
    }
    return EVENT_CLUE;
  }

  function stepOnTile() {
    let events = 0;
    const t = tileAt(player.x, player.y);
    if (t === TILES.ITEM) events |= pickUp(t);
    if (t === TILES.CLUE) events |= readClue();
    if (t === TILES.TRAP) {
      grid[player.y][player.x] = TILES.FLOOR;
      log('Spikes! The trap snaps shut under you.');
      events |= damagePlayer(TRAP_DAMAGE, 'spike trap in the Ruins');
      if (events & EVENT_OVER) return events;
    }
    if (t === TILES.RELIC) {
      grid[player.y][player.x] = TILES.FLOOR;
      state.questDone = true;
      events |= EVENT_QUEST;
      log('You lift the Sunken Bell. It hums against your palm. Now come home.');
      changeThePass();
      events |= EVENT_CHANGED;
    }
    if (t === TILES.HOME && state.questDone) {
      state.outcome = 'won';
      events |= EVENT_WIN;
      log('You stand at the home cairn, quest done. The mountain lets you go.');
    }
    const r = region();
    if (!state.regionsSeen.has(r)) {
      state.regionsSeen.add(r);
      log(`Region ${r} of 9 — ${['Trailhead Meadow', 'Pinewood', 'Rocky Slope', 'Old Forest', 'The Caves', 'Frozen Tarn', 'The Ruins', 'Chasm Crossing', 'Shrine Grounds'][r - 1]}.`);
    }
    return events;
  }

  /** The return journey: doors collapse, rock falls, hounds move in, a shortcut opens. */
  function changeThePass() {
    if (state.changed) return;
    state.changed = true;
    state.storm = true;
    log('THE PASS HAS CHANGED — rockfall, storm, and new beasts behind you!');
    const plan = gen.returnPlan;
    // Close doors only where the pass stays connected for the way home.
    for (const door of plan.closeDoors) {
      const saved = grid[door.y][door.x];
      grid[door.y][door.x] = TILES.WALL;
      const seen = reachable(grid, { x: player.x, y: player.y }, Boolean(player.gear.rope));
      const homeSeen = seen.has(key(gen.home.x, gen.home.y));
      if (homeSeen) {
        changedTiles.add(key(door.x, door.y));
        log('A rockfall seals a door behind you.');
      } else {
        grid[door.y][door.x] = saved;
      }
    }
    for (const spot of plan.rockfall) {
      if (tileAt(spot.x, spot.y) === TILES.FLOOR || tileAt(spot.x, spot.y) === TILES.GRASS || tileAt(spot.x, spot.y) === TILES.SNOW) {
        grid[spot.y][spot.x] = TILES.ROCK;
        changedTiles.add(key(spot.x, spot.y));
      }
    }
    if (plan.shortcut && tileAt(plan.shortcut.x, plan.shortcut.y) === TILES.WALL) {
      grid[plan.shortcut.y][plan.shortcut.x] = TILES.DOOR;
      changedTiles.add(key(plan.shortcut.x, plan.shortcut.y));
      log('A fresh crack opens a shortcut through the rock.');
    }
    for (const spot of plan.hounds) {
      enemies.push({ x: spot.x, y: spot.y, type: 'hound', hp: ENEMIES.hound.hp, alive: true, index: enemies.length });
    }
    log('Avalanche hounds pour over the ridge!');
  }

  function tryMove(dx, dy) {
    player.facing = { dx, dy };
    const nx = player.x + dx;
    const ny = player.y + dy;
    const foe = enemyAt(nx, ny);
    if (foe) return attack(foe, dx, dy);
    const t = tileAt(nx, ny);
    if (t === TILES.SHRINE) {
      if (player.gear.charm) {
        grid[ny][nx] = TILES.FLOOR;
        state.questDone = true;
        log('The Ember Charm flares. The curse breaks like ice on a lake!');
        changeThePass();
        return EVENT_QUEST | EVENT_CHANGED;
      }
      log('The shrine repels you — cold, voiceless. You need the Ember Charm.');
      return 0;
    }
    if (!canWalk(nx, ny, false)) {
      if (t === TILES.CHASM) log('The chasm yawns below. You need a Rope to cross.');
      else if (t === TILES.TREE) log('A pine blocks the way.');
      else log('The rock will not move.');
      return 0;
    }
    player.x = nx;
    player.y = ny;
    return stepOnTile();
  }

  function enemyTurn() {
    let events = 0;
    // Distance field from the player, for chasing; crows fly over the chasm.
    const dist = new Map();
    const queue = [{ x: player.x, y: player.y, d: 0 }];
    dist.set(key(player.x, player.y), 0);
    while (queue.length > 0) {
      const cur = queue.shift();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        if (nx < 0 || ny < 0 || nx >= MAP.cols || ny >= MAP.rows) continue;
        const k = key(nx, ny);
        if (dist.has(k)) continue;
        const t = tileAt(nx, ny);
        if (!WALKABLE.has(t) && t !== TILES.CHASM) continue; // the field is a heuristic: crows may cross the chasm
        dist.set(k, cur.d + 1);
        queue.push({ x: nx, y: ny, d: cur.d + 1 });
      }
    }
    for (const enemy of enemies) {
      if (!enemy.alive || state.outcome) continue;
      const def = ENEMIES[enemy.type];
      if (def.slow && state.turn % 2 === 1) continue; // golems lumber: every other turn
      const dx = player.x - enemy.x;
      const dy = player.y - enemy.y;
      const adjacent = Math.abs(dx) <= 1 && Math.abs(dy) <= 1;
      if (adjacent) {
        log(`The ${def.name} hits you for ${def.damage}.`);
        events |= damagePlayer(def.damage, `a ${def.name}`);
        if (events & EVENT_OVER) break;
        continue;
      }
      const sense = { greatwolf: 10, golem: 5, wolf: 6, crow: 6, rat: 5, hound: 7 }[enemy.type] ?? 6;
      const distance = Math.abs(dx) + Math.abs(dy);
      // A foe loitering in a doorway seals the pass: step off it when the
      // adventurer is too far away to be worth blocking.
      if (distance > sense && tileAt(enemy.x, enemy.y) === TILES.DOOR) {
        const off = [[0, -1], [-1, 0], [1, 0], [0, 1]]
          .map(([mx, my]) => ({ x: enemy.x + mx, y: enemy.y + my }))
          .find((p) => tileAt(p.x, p.y) !== TILES.DOOR && canWalk(p.x, p.y, false) && !enemyAt(p.x, p.y) && !(p.x === player.x && p.y === player.y));
        if (off) {
          enemy.x = off.x;
          enemy.y = off.y;
        }
        continue;
      }
      if (distance > sense) continue;
      // Wolves will not close on a burning torch: they back away instead.
      if (def.fearsTorch && player.torchLit && distance <= 3) {
        const away = [[1, 0], [-1, 0], [0, 1], [0, -1]]
          .map(([mx, my]) => ({ x: enemy.x + mx, y: enemy.y + my }))
          .filter((p) => canWalk(p.x, p.y, false) && !enemyAt(p.x, p.y) && !(p.x === player.x && p.y === player.y));
        if (away.length > 0) {
          away.sort((a, b) => (Math.abs(b.x - player.x) + Math.abs(b.y - player.y)) - (Math.abs(a.x - player.x) + Math.abs(a.y - player.y)));
          enemy.x = away[0].x;
          enemy.y = away[0].y;
          log(`The wolf backs away from your torch.`);
        }
        continue;
      }
      // Step to the neighbouring tile closest to the player (fixed order breaks ties).
      const options = [[0, -1], [-1, 0], [1, 0], [0, 1]]
        .map(([mx, my]) => ({ x: enemy.x + mx, y: enemy.y + my }))
        .filter((p) => {
          if (enemyAt(p.x, p.y) || (p.x === player.x && p.y === player.y)) return false;
          if (def.flying) return tileAt(p.x, p.y) !== TILES.WALL && tileAt(p.x, p.y) !== TILES.TREE && tileAt(p.x, p.y) !== TILES.ROCK;
          return canWalk(p.x, p.y, false);
        });
      if (options.length === 0) continue;
      // Closest first; ties go to the step that ends up nearest the adventurer, so a
      // foe closes in to strike instead of shadowing from two tiles away.
      options.sort((a, b) => {
        const da = dist.get(key(a.x, a.y)) ?? 999;
        const db = dist.get(key(b.x, b.y)) ?? 999;
        if (da !== db) return da - db;
        const ca = Math.max(Math.abs(a.x - player.x), Math.abs(a.y - player.y));
        const cb = Math.max(Math.abs(b.x - player.x), Math.abs(b.y - player.y));
        return ca - cb;
      });
      const best = options[0];
      if ((dist.get(key(best.x, best.y)) ?? 999) < (dist.get(key(enemy.x, enemy.y)) ?? 999)) {
        enemy.x = best.x;
        enemy.y = best.y;
      }
    }
    return events;
  }

  function coldBite() {
    if (region() === 6 && !player.gear.cloak && state.turn > 0 && state.turn % COLD_TURNS === 0) {
      log('The cold of the Frozen Tarn bites you. (-1)');
      return damagePlayer(COLD_DAMAGE, 'the cold of the Frozen Tarn');
    }
    return 0;
  }

  /**
   * One keyboard turn. `action` is { type: 'move', dx, dy } | { type: 'wait' } |
   * { type: 'torch' } | { type: 'herb' } | { type: 'oil' }. Blocked moves and shrine
   * refusals cost no turn; everything else does.
   */
  function act(action) {
    if (state.outcome) return 0;
    let events = 0;
    let spent = true;
    if (action.type === 'move') {
      const foe = enemyAt(player.x + action.dx, player.y + action.dy);
      const before = { x: player.x, y: player.y, hp: player.hp };
      events |= tryMove(action.dx, action.dy);
      // A swing at a foe always spends the turn, even when it does not kill;
      // a step spends it when the adventurer moved or was hurt.
      spent = foe !== null || player.x !== before.x || player.y !== before.y || player.hp !== before.hp
        || (events & (EVENT_KILL | EVENT_QUEST | EVENT_CHANGED | EVENT_WIN)) !== 0;
      if (events & EVENT_OVER) spent = false;
    } else if (action.type === 'wait') {
      log('You hold still and listen to the mountain.');
    } else if (action.type === 'torch') {
      if (!player.gear.torch) {
        log('You have no torch yet.');
        spent = false;
      } else {
        player.torchLit = !player.torchLit;
        log(player.torchLit ? 'You raise the torch. The dark pulls back.' : 'You lower the torch.');
      }
    } else if (action.type === 'herb') {
      if (player.herbs <= 0) {
        log('No herbs left.');
        spent = false;
      } else if (player.hp >= player.maxHp) {
        log('You are already hale.');
        spent = false;
      } else {
        player.herbs -= 1;
        player.hp = Math.min(player.maxHp, player.hp + PLAYER.herbHeal);
        log(`You chew the herbs. (+${PLAYER.herbHeal} HP)`);
      }
    } else if (action.type === 'oil') {
      const foe = [[0, -1], [-1, 0], [1, 0], [0, 1], [0, 0]]
        .map(([dx, dy]) => enemyAt(player.x + dx, player.y + dy))
        .find(Boolean);
      if (player.oil <= 0) {
        log('No oil flasks left.');
        spent = false;
      } else if (!foe) {
        log('No foe close enough to hit with oil.');
        spent = false;
      } else {
        player.oil -= 1;
        foe.hp -= PLAYER.oilDamage;
        log(`You hurl the flask — it bursts in flame! (${PLAYER.oilDamage} damage)`);
        if (foe.hp <= 0) {
          events |= killEnemy(foe, '');
          if (foe.type === 'greatwolf') {
            state.questDone = true;
            events |= EVENT_QUEST;
            log('The Great Wolf is driven out! Now come home.');
            changeThePass();
            events |= EVENT_CHANGED;
          }
        }
      }
    }
    if (spent && !state.outcome) {
      state.turn += 1;
      events |= enemyTurn();
      if (!state.outcome) events |= coldBite();
      computeVisible();
    } else {
      computeVisible();
    }
    return events;
  }

  /** Breadth-first path for the autopilot: steps from `from` to the first tile passing `goal`. */
  function findPath(from, goal, passable) {
    const prev = new Map();
    const start = key(from.x, from.y);
    prev.set(start, null);
    const queue = [from];
    let found = null;
    while (queue.length > 0) {
      const cur = queue.shift();
      if (goal(cur.x, cur.y)) {
        found = cur;
        break;
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        const k = key(nx, ny);
        if (prev.has(k)) continue;
        if (!passable(nx, ny)) continue;
        prev.set(k, cur);
        queue.push({ x: nx, y: ny });
      }
    }
    if (!found) return null;
    const path = [];
    let cur = found;
    while (cur && !(cur.x === from.x && cur.y === from.y)) {
      path.unshift(cur);
      cur = prev.get(key(cur.x, cur.y));
    }
    return path;
  }

  function passableForPlayer(x, y) {
    if (x < 0 || y < 0 || x >= MAP.cols || y >= MAP.rows) return false;
    if (enemyAt(x, y)) return false;
    return canWalk(x, y, false);
  }

  function serialize() {
    return JSON.stringify({
      grid: grid.map((row) => row.join('')),
      player: { x: player.x, y: player.y, hp: player.hp },
      enemies: enemies.filter((e) => e.alive).map((e) => [e.x, e.y, e.type, e.hp]),
      turn: state.turn,
      questDone: state.questDone,
      outcome: state.outcome,
      log: state.log,
    });
  }

  computeVisible();
  log(`Seed ${seed}. Quest: ${state.quest.name}. Find the standing stones (?) — one of them tells the truth.`);
  log('Move with arrows or HJKL. Bump a foe to strike it.');

  return {
    state, player, enemies, grid,
    get region() { return region(); },
    get visible() { return visible; },
    get explored() { return explored; },
    get changedTiles() { return changedTiles; },
    get home() { return gen.home; },
    get clues() { return gen.clues; },
    get items() { return gen.items; },
    act, findPath, passableForPlayer, enemyAt, tileAt, regionOf: region, serialize,
  };
}
