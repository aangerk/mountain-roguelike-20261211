// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Everything is ASCII in a monospace font: the map, the HUD, the side panel that
// names the seed, the region, the quest, the clue and the gear, and the message log.
import { FIELD, LOG, MAP, PALETTE, PANEL, REGION_NAMES, TILES } from './config.js';
import { ENEMIES } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WON = 'won';

const TILE_COLORS = {
  [TILES.WALL]: PALETTE.wall,
  [TILES.FLOOR]: PALETTE.floor,
  [TILES.GRASS]: PALETTE.grass,
  [TILES.TREE]: PALETTE.tree,
  [TILES.ROCK]: PALETTE.rock,
  [TILES.WATER]: PALETTE.water,
  [TILES.SNOW]: PALETTE.snow,
  [TILES.CHASM]: PALETTE.chasm,
  [TILES.DOOR]: PALETTE.door,
  [TILES.SHRINE]: PALETTE.purple,
  [TILES.CLUE]: PALETTE.blue,
  [TILES.ITEM]: PALETTE.gold,
  [TILES.RELIC]: PALETTE.gold,
  [TILES.DEN]: PALETTE.red,
  [TILES.TRAP]: PALETTE.orange,
  [TILES.HOME]: PALETTE.green,
};

function wrap(text, width) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > width && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = (line + ' ' + word).trim();
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  function font(size, bold) {
    const key = `${bold ? 'bold ' : ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? 'bold ' : ''}${size}px ${'"IBM Plex Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace'}`);
    return fonts.get(key);
  }
  function text(value, x, y, size, color, align, bold) {
    context.font = font(size, bold);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function drawHud(world) {
    const { state, player } = world;
    context.fillStyle = PALETTE.hud;
    context.fillRect(0, 0, FIELD.width, 44);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, 44, FIELD.width, 1);
    // HP bar
    context.fillStyle = '#3a2024';
    context.fillRect(16, 14, 160, 16);
    context.fillStyle = player.hp > 6 ? PALETTE.green : PALETTE.red;
    context.fillRect(16, 14, Math.round(160 * (player.hp / player.maxHp)), 16);
    text(`HP ${player.hp}/${player.maxHp}`, 186, 29, 16, PALETTE.text, 'left', true);
    text(`TURN ${state.turn}`, 320, 29, 16, PALETTE.muted, 'left');
    const region = world.region;
    text(`REGION ${region}/9 — ${REGION_NAMES[region - 1]}`, 460, 29, 16, PALETTE.text, 'left', true);
    const quest = state.questDone ? 'QUEST DONE' : state.quest.short;
    text(quest, MAP.width - 16, 29, 16, state.questDone ? PALETTE.green : PALETTE.gold, 'right', true);
  }

  function drawMap(world) {
    const { grid, player } = world;
    context.textBaseline = 'top';
    for (let y = 0; y < MAP.rows; y += 1) {
      for (let x = 0; x < MAP.cols; x += 1) {
        const k = `${x},${y}`;
        const px = MAP.x + x * MAP.cell;
        const py = MAP.y + y * MAP.cell;
        if (!world.explored.has(k)) {
          context.fillStyle = '#0a0d13';
          context.fillRect(px, py, MAP.cell, MAP.cell);
          continue;
        }
        const glyph = grid[y][x];
        const seen = world.visible.has(k);
        const color = TILE_COLORS[glyph] || PALETTE.text;
        context.fillStyle = seen ? '#141b28' : '#0e131e';
        context.fillRect(px, py, MAP.cell, MAP.cell);
        if (glyph === TILES.CHASM) {
          context.fillStyle = seen ? '#000000' : '#05070b';
          context.fillRect(px, py, MAP.cell, MAP.cell);
        }
        if (glyph !== TILES.FLOOR) {
          text(glyph, px + 1, py + 1, 15, seen ? color : PALETTE.wallDim, 'left');
        }
        if (world.changedTiles.has(k) && (glyph === TILES.ROCK || glyph === TILES.WALL || glyph === TILES.DOOR)) {
          context.fillStyle = PALETTE.orange;
          context.fillRect(px, py + MAP.cell - 2, MAP.cell, 2);
        }
      }
    }
    // Enemies, then the adventurer on top.
    for (const enemy of world.enemies) {
      if (!enemy.alive) continue;
      const k = `${enemy.x},${enemy.y}`;
      if (!world.visible.has(k)) continue;
      const def = ENEMIES[enemy.type];
      const px = MAP.x + enemy.x * MAP.cell;
      const py = MAP.y + enemy.y * MAP.cell;
      text(def.glyph, px + 1, py, 15, enemy.type === 'greatwolf' ? PALETTE.boss : PALETTE.enemy, 'left', true);
    }
    const px = MAP.x + player.x * MAP.cell;
    const py = MAP.y + player.y * MAP.cell;
    text('@', px + 1, py, 15, PALETTE.player, 'left', true);
    if (player.torchLit) {
      context.strokeStyle = 'rgba(242, 201, 76, 0.5)';
      context.lineWidth = 1;
      context.beginPath();
      context.arc(px + MAP.cell / 2, py + MAP.cell / 2, MAP.cell * 1.6, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawLog(world, screen) {
    const { state } = world;
    context.fillStyle = PALETTE.hud;
    context.fillRect(0, MAP.y + MAP.height, MAP.width, FIELD.height - MAP.y - MAP.height);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, MAP.y + MAP.height, MAP.width, 1);
    const lines = state.log.slice(-LOG.lines);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], LOG.x, LOG.y + i * LOG.gap, 16, i === lines.length - 1 ? PALETTE.text : PALETTE.muted, 'left');
    }
    // The tactical choice, shown whenever a foe stands beside the adventurer.
    const foeNear = world.enemies.some(
      (e) => e.alive && Math.abs(e.x - world.player.x) <= 1 && Math.abs(e.y - world.player.y) <= 1,
    );
    if (foeNear && screen === SCREEN_PLAY) {
      const y = LOG.y + LOG.lines * LOG.gap + 2;
      context.fillStyle = '#2a1f10';
      context.fillRect(8, y - 4, MAP.width - 16, 26);
      text('FOE BESIDE YOU — bump to strike · T torch · F oil · H herb · . wait', 16, y + 1, 15, PALETTE.gold, 'left', true);
    }
  }

  function drawPanel(world) {
    const { state, player } = world;
    const x = PANEL.x;
    const w = PANEL.width;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, 0, w, FIELD.height);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(x, 0, 1, FIELD.height);
    let y = 22;
    const label = (t) => {
      text(t, x + 16, y, 13, PALETTE.dim, 'left', true);
      y += 18;
    };
    const value = (t, color) => {
      text(t, x + 16, y, 16, color || PALETTE.text, 'left', true);
      y += 24;
    };
    const wrapped = (t, color) => {
      for (const line of wrap(t, 34)) {
        text(line, x + 16, y, 15, color || PALETTE.text, 'left');
        y += 21;
      }
      y += 4;
    };
    const rule = () => {
      context.fillStyle = PALETTE.panelEdge;
      context.fillRect(x + 16, y, w - 32, 1);
      y += 14;
    };

    label('SEED');
    value(`#${state.seed}`, PALETTE.gold);
    rule();
    label('REGION');
    value(`${world.region} / 9 — ${REGION_NAMES[world.region - 1]}`);
    rule();
    label('QUEST');
    wrapped(state.quest.name, state.questDone ? PALETTE.green : PALETTE.text);
    value(state.questDone ? 'DONE — return to the home cairn (H)' : `Target: Region ${state.targetRegion}`, state.questDone ? PALETTE.green : PALETTE.muted);
    rule();
    label('CLUE');
    if (state.clueKnown) wrapped(state.clue, PALETTE.blue);
    else wrapped('Not found yet — seek the standing stones (?). One of them speaks true.', PALETTE.muted);
    rule();
    label('GEAR');
    const gearNames = { torch: 'Torch', rope: 'Rope', lantern: 'Lantern', cloak: 'Warm Cloak', sword: 'Iron Sword', charm: 'Ember Charm' };
    const carried = Object.keys(player.gear).map((g) => gearNames[g]);
    if (player.torchLit) carried[carried.indexOf('Torch')] = 'Torch (lit)';
    wrapped(carried.length > 0 ? carried.join(' · ') : 'Nothing yet — gear in the pass opens the way.', carried.length > 0 ? PALETTE.text : PALETTE.muted);
    value(`Herbs x${player.herbs}   Oil x${player.oil}   Kills ${state.kills}`, PALETTE.muted);
    rule();
    if (state.changed) {
      label('THE PASS HAS CHANGED');
      wrapped('Rockfall seals old doors. A storm closes in. Hounds hunt the way home. A shortcut cracked open.', PALETTE.orange);
      rule();
    }
    label('KEYS');
    wrapped('Move: arrows / HJKL / WASD', PALETTE.muted);
    wrapped('. wait · T torch · H herb · F oil · P pause', PALETTE.muted);
    wrapped('Shove a foe into the chasm or a wall to hurt it more. Wolves fear a lit torch.', PALETTE.muted);
    y = FIELD.height - 44;
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(x + 16, y - 8, w - 32, 1);
    text('ASCII art drawn in code · original roguelike', x + 16, y + 6, 12, PALETTE.dim, 'left');
    text('No external assets. When the Mountain Calls.', x + 16, y + 24, 12, PALETTE.dim, 'left');
  }

  function drawCentrePanel(title, lines, prompt, titleColor) {
    const width = 640;
    const height = 150 + lines.length * 30;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(5, 8, 12, 0.82)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 66, 40, titleColor || PALETTE.text, 'center', true);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 118 + i * 30, 19, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 30, 20, PALETTE.gold, 'center');
  }

  const MOUNTAIN = [
    '          /\\          ',
    '         /  \\    /\\   ',
    '        / /\\ \\  /  \\  ',
    '       / /  \\ \\/ /\\ \\ ',
    '      /_/____\\/_/  \\_\\',
    '     ~~~~~~~~~~~~~~~~~~~',
  ];

  function drawTitle(world, best) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.textBaseline = 'top';
    for (let i = 0; i < MOUNTAIN.length; i += 1) {
      text(MOUNTAIN[i], FIELD.width / 2, 84 + i * 30, 26, i === MOUNTAIN.length - 1 ? PALETTE.blue : PALETTE.wall, 'center');
    }
    context.textBaseline = 'alphabetic';
    text('WHEN THE MOUNTAIN CALLS', FIELD.width / 2, 330, 46, PALETTE.gold, 'center', true);
    text('an ASCII roguelike  ·  nine regions  ·  one quest  ·  one @', FIELD.width / 2, 372, 19, PALETTE.muted, 'center');
    text(`Seed #${world.state.seed}  —  Quest: ${world.state.quest.name}`, FIELD.width / 2, 420, 19, PALETTE.text, 'center');
    const target = world.state.quest.target;
    text(`${target[0].toUpperCase() + target.slice(1)} waits in Region ${world.state.targetRegion} — but only a true clue says so.`, FIELD.width / 2, 452, 17, PALETTE.blue, 'center');
    text('Move with arrows / HJKL / WASD · bump a foe to strike it · gear opens the way · death ends the run', FIELD.width / 2, 500, 16, PALETTE.muted, 'center');
    text('Press ENTER to begin the climb', FIELD.width / 2, 560, 22, PALETTE.gold, 'center', true);
    if (best > 0) text(`Best run: ${best} turns survived`, FIELD.width / 2, 600, 16, PALETTE.muted, 'center');
    text('ASCII art drawn in code · an original roguelike · no external assets', FIELD.width / 2, 668, 14, PALETTE.dim, 'center');
  }

  function drawEnd(world, won, best) {
    const { state, player } = world;
    drawMap(world);
    drawPanel(world);
    const title = won ? 'YOU CAME HOME' : 'THE MOUNTAIN KEEPS YOU';
    const lines = won
      ? [
          `${state.quest.name} — done.`,
          `Turns ${state.turn} · Kills ${state.kills} · Regions seen ${state.regionsSeen.size} of 9 · Seed #${state.seed}`,
          `The pass is behind you. The bell still hums.`,
        ]
      : [
          `Slain by ${state.deathCause} on turn ${state.turn}.`,
          `Quest: ${state.quest.name} — ${state.questDone ? 'done, but the way home was too far' : 'unfinished'}.`,
          `Kills ${state.kills} · Regions seen ${state.regionsSeen.size} of 9 · Seed #${state.seed}`,
        ];
    drawCentrePanel(title, lines, 'Press R for a new mountain · ENTER to retry', won ? PALETTE.green : PALETTE.red);
  }

  function draw(world, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawTitle(world, best);
      return;
    }
    if (screen === SCREEN_OVER) {
      drawEnd(world, false, best);
      return;
    }
    if (screen === SCREEN_WON) {
      drawEnd(world, true, best);
      return;
    }
    drawHud(world);
    drawMap(world);
    drawLog(world, screen);
    drawPanel(world);
    if (screen === SCREEN_PAUSED) {
      drawCentrePanel('PAUSED', ['The mountain waits.'], 'Press P to carry on');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
