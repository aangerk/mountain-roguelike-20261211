// The screenshot scenes behind ?shot=start|play|return|end. Each one plays the real rules
// forward from a fresh world, steered by a simple autopilot, so the frame is what a short
// game really looks like and the same seed always gives the same frame.
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';
import { TILES } from './config.js';

/** Step away from `foe`: the neighbouring tile farthest from it, or null when cornered. */
function retreat(world, foe) {
  const { player } = world;
  const options = [[0, -1], [-1, 0], [1, 0], [0, 1]]
    .map(([dx, dy]) => ({ x: player.x + dx, y: player.y + dy }))
    .filter((p) => world.passableForPlayer(p.x, p.y));
  if (options.length === 0) return null;
  options.sort((a, b) => (Math.abs(b.x - foe.x) + Math.abs(b.y - foe.y)) - (Math.abs(a.x - foe.x) + Math.abs(a.y - foe.y)));
  const best = options[0];
  return { type: 'move', dx: Math.sign(best.x - player.x), dy: Math.sign(best.y - player.y) };
}

/** The autopilot's next turn action for the world it is steering. Exported for tests. */
export function autopilot(world, reckless) {
  const { state, player } = world;
  // The pilot's scratch memory, kept on the world it steers: a golem it cannot hurt
  // sends it to fetch the Iron Sword before it tries the way again.
  const mem = (world._pilot ??= { swordDetour: false });
  const adjacent = world.enemies.filter(
    (e) => e.alive && Math.abs(e.x - player.x) <= 1 && Math.abs(e.y - player.y) <= 1,
  );
  if (adjacent.length > 0) {
    // A wolf beside a burning torch keeps its distance; raise it first.
    if (!reckless && player.gear.torch && !player.torchLit && adjacent.some((e) => e.type === 'wolf')) {
      return { type: 'torch' };
    }
    if (!reckless && player.hp <= 12 && player.herbs > 0) return { type: 'herb' };
    // Two foes at once is a flask's job, not a sword's.
    if (!reckless && adjacent.length >= 2 && player.oil > 0) return { type: 'oil' };
    // Hurt and out of herbs: give ground instead of trading blows.
    if (!reckless && player.hp <= 5 && player.herbs === 0) {
      const away = retreat(world, adjacent[0]);
      if (away) return away;
    }
    const foe = adjacent[0];
    // A bare-handed climber does not trade blows with a golem: step back instead,
    // and go and fetch the sword before trying that way again.
    if (!reckless && foe.type === 'golem' && !player.gear.sword) {
      mem.swordDetour = true;
      return retreat(world, foe) ?? { type: 'move', dx: Math.sign(foe.x - player.x), dy: Math.sign(foe.y - player.y) };
    }
    return { type: 'move', dx: Math.sign(foe.x - player.x), dy: Math.sign(foe.y - player.y) };
  }
  if (!reckless && player.hp <= 10 && player.herbs > 0) return { type: 'herb' };

  const stepToward = (tx, ty, foeTile) => {
    const goal = foeTile
      ? (x, y) => Math.abs(x - tx) <= 1 && Math.abs(y - ty) <= 1
      : (x, y) => x === tx && y === ty;
    const path = world.findPath(player, goal, (x, y) => world.passableForPlayer(x, y));
    if (!path || path.length === 0) return null;
    const step = path[0];
    return { type: 'move', dx: Math.sign(step.x - player.x), dy: Math.sign(step.y - player.y) };
  };

  if (reckless) {
    // A reckless climber hunts the nearest foe and nothing else.
    const goal = (x, y) => world.enemies.some((e) => e.alive && Math.abs(e.x - x) <= 1 && Math.abs(e.y - y) <= 1);
    const path = world.findPath(player, goal, (x, y) => world.passableForPlayer(x, y));
    if (path && path.length > 0) {
      const step = path[0];
      return { type: 'move', dx: Math.sign(step.x - player.x), dy: Math.sign(step.y - player.y) };
    }
    return { type: 'wait' };
  }

  // A careful climber walks the quest: clue, gear it needs, target, home. A foe that
  // stands on the only way through is walked up to and struck; foes elsewhere are
  // left alone — fighting everything in the pass is how climbers die.
  const target = questGoal(world);
  if (target) {
    const step = stepToward(target.x, target.y, target.foe);
    if (step) return step;
    const greedy = greedyStep(world, target.x, target.y);
    if (greedy) return greedy;
  }
  // The way is shut (the chasm, most often): go and take the gear that opens it.
  // If the way is shut by a foe camped in a doorway, go and clear it instead.
  const blocker = world.enemies
    .filter((e) => e.alive && world.tileAt(e.x, e.y) === TILES.DOOR)
    .sort((a, b) => (Math.abs(a.x - player.x) + Math.abs(a.y - player.y)) - (Math.abs(b.x - player.x) + Math.abs(b.y - player.y)))[0];
  if (blocker && !(blocker.type === 'golem' && !player.gear.sword)) {
    const step = stepToward(blocker.x, blocker.y, true);
    if (step) return step;
  }
  for (const item of world.items) {
    if (world.tileAt(item.x, item.y) !== TILES.ITEM) continue;
    const step = stepToward(item.x, item.y, false);
    if (step) return step;
  }
  return { type: 'wait' };
}

/** One greedy step toward (tx, ty): the passable neighbour closest to it. Used when no
 *  path exists because a foe stands on the way — walking up to it starts the fight. */
function greedyStep(world, tx, ty) {
  const { player } = world;
  const options = [[0, -1], [-1, 0], [1, 0], [0, 1]]
    .map(([dx, dy]) => ({ x: player.x + dx, y: player.y + dy }))
    .filter((p) => world.passableForPlayer(p.x, p.y));
  if (options.length === 0) return null;
  options.sort((a, b) => (Math.abs(a.x - tx) + Math.abs(a.y - ty)) - (Math.abs(b.x - tx) + Math.abs(b.y - ty)));
  const best = options[0];
  if (Math.abs(best.x - tx) + Math.abs(best.y - ty) >= Math.abs(player.x - tx) + Math.abs(player.y - ty)) return null;
  return { type: 'move', dx: Math.sign(best.x - player.x), dy: Math.sign(best.y - player.y) };
}

/** The tile the autopilot wants next on its way to finishing the quest. */
function questGoal(world) {
  const { state, player } = world;
  if (state.questDone) return { x: world.home.x, y: world.home.y, foe: false };
  // The curse's charm comes first: it is the quest, not a detour.
  if (state.questKey === 'curse' && !player.gear.charm) {
    const charm = world.items.find((i) => i.kind === 'charm' && world.tileAt(i.x, i.y) === TILES.ITEM);
    if (charm) return { x: charm.x, y: charm.y, foe: false };
  }
  // Sent to fetch the sword by a golem it could not hurt: the blade comes first.
  if (world._pilot?.swordDetour && !player.gear.sword) {
    const sword = world.items.find((i) => i.kind === 'sword' && world.tileAt(i.x, i.y) === TILES.ITEM);
    if (sword) return { x: sword.x, y: sword.y, foe: false };
    world._pilot.swordDetour = false;
  }
  const unread = world.clues.find((c) => world.tileAt(c.x, c.y) === TILES.CLUE);
  if (unread && !state.clueKnown) return { x: unread.x, y: unread.y, foe: false };
  const target = world.state.target;
  if (state.questKey === 'beast') {
    const boss = world.enemies.find((e) => e.alive && e.type === 'greatwolf');
    if (boss) return { x: boss.x, y: boss.y, foe: true };
  }
  return { x: target.x, y: target.y, foe: false };
}

/**
 * Set `world` to the named scene (start, play, return or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  if (name !== 'play' && name !== 'return' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    // Read a clue, take the torch, then stop beside the first foe met.
    let turns = 0;
    let met = false;
    while (turns < 400 && !world.state.outcome) {
      const { player } = world;
      const near = world.enemies.some(
        (e) => e.alive && Math.abs(e.x - player.x) <= 1 && Math.abs(e.y - player.y) <= 1,
      );
      const clueRead = world.clues.some((c) => world.tileAt(c.x, c.y) !== TILES.CLUE);
      if (near && turns >= 6 && clueRead) met = true;
      if (met) break;
      const action = playPilot(world);
      world.act(action);
      turns += 1;
    }
    return { screen: SCREEN_PLAY, best: world.state.turn };
  }
  if (name === 'return') {
    // Finish the quest, then walk home a few steps through the changed pass.
    let turns = 0;
    while (turns < 600 && !world.state.questDone && !world.state.outcome) {
      world.act(autopilot(world, false));
      turns += 1;
    }
    let homeSteps = 0;
    while (homeSteps < 8 && !world.state.outcome) {
      const { player } = world;
      const houndNear = world.enemies.some(
        (e) => e.alive && e.type === 'hound' && Math.abs(e.x - player.x) <= 1 && Math.abs(e.y - player.y) <= 1,
      );
      if (houndNear) break;
      world.act(autopilot(world, false));
      homeSteps += 1;
    }
    return { screen: SCREEN_PLAY, best: world.state.turn };
  }
  // end: a reckless climber — always at the nearest foe, never a torch, herb or oil.
  let turns = 0;
  while (turns < 1000 && !world.state.outcome) {
    world.act(autopilot(world, true));
    turns += 1;
  }
  if (world.state.outcome === 'won') return { screen: SCREEN_WON, best: world.state.turn };
  if (world.state.outcome === 'dead') return { screen: SCREEN_OVER, best: world.state.turn };
  return { screen: SCREEN_PLAY, best: world.state.turn };
}

/** The play scene's pilot: clue first, then gear, then the nearest foe. */
function playPilot(world) {
  const { state, player } = world;
  const adjacent = world.enemies.filter(
    (e) => e.alive && Math.abs(e.x - player.x) <= 1 && Math.abs(e.y - player.y) <= 1,
  );
  if (adjacent.length > 0) {
    if (player.gear.torch && !player.torchLit && adjacent.some((e) => e.type === 'wolf')) {
      return { type: 'torch' };
    }
    if (player.hp <= 12 && player.herbs > 0) return { type: 'herb' };
    const foe = adjacent[0];
    if (foe.type === 'golem' && !player.gear.sword) {
      const mem = (world._pilot ??= { swordDetour: false });
      mem.swordDetour = true;
      return retreat(world, foe) ?? { type: 'move', dx: Math.sign(foe.x - player.x), dy: Math.sign(foe.y - player.y) };
    }
    return { type: 'move', dx: Math.sign(foe.x - player.x), dy: Math.sign(foe.y - player.y) };
  }
  const stepToward = (tx, ty) => {
    const path = world.findPath(player, (x, y) => x === tx && y === ty, (x, y) => world.passableForPlayer(x, y));
    if (!path || path.length === 0) return null;
    const step = path[0];
    return { type: 'move', dx: Math.sign(step.x - player.x), dy: Math.sign(step.y - player.y) };
  };
  // 1. Read a standing stone. 2. Take the torch. 3. Find a foe.
  const unread = world.clues.find((c) => world.tileAt(c.x, c.y) === TILES.CLUE);
  if (unread && !state.clueKnown) {
    const step = stepToward(unread.x, unread.y);
    if (step) return step;
  }
  if (!player.gear.torch) {
    const torch = world.items.find((i) => i.kind === 'torch' && world.tileAt(i.x, i.y) === TILES.ITEM);
    if (torch) {
      const step = stepToward(torch.x, torch.y);
      if (step) return step;
    }
  }
  return autopilot(world, false);
}
