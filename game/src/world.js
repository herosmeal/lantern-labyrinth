// Lantern Labyrinth — the simulation. Pure logic, no DOM: maze carving,
// movement and collision, sentry behaviour, pickups, timer and scoring.
// Everything is driven by a seeded RNG so a seed always plays the same.

import { OIL, PLAYER, SCORE, SENTRY, levelSpec } from './config.js';
import { makeRng } from './random.js';

export const EVENT = {
  gem: 'gem',
  key: 'key',
  oil: 'oil',
  heart: 'heart',
  hurt: 'hurt',
  unlock: 'unlock',
  clear: 'clear',
  over: 'over',
  timeout: 'timeout',
  graze: 'graze',
  chase: 'chase',
  click: 'click',
  denied: 'denied',
};

const DIRS = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

// ---------------------------------------------------------------- maze ----

export function tileIndex(maze, x, y) {
  return y * maze.tileCols + x;
}

export function isWall(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.tileCols || y >= maze.tileRows) return true;
  return maze.grid[tileIndex(maze, x, y)] === 1;
}

/** Breadth-first distances over floor tiles from (sx, sy); -1 = unreachable. */
export function bfsDistances(maze, sx, sy) {
  const dist = new Int32Array(maze.tileCols * maze.tileRows).fill(-1);
  if (isWall(maze, sx, sy)) return dist;
  const queue = [sx, sy];
  dist[tileIndex(maze, sx, sy)] = 0;
  for (let head = 0; head < queue.length; head += 2) {
    const x = queue[head];
    const y = queue[head + 1];
    const d = dist[tileIndex(maze, x, y)];
    for (const dir of DIRS) {
      const nx = x + dir.x;
      const ny = y + dir.y;
      if (isWall(maze, nx, ny) || dist[tileIndex(maze, nx, ny)] !== -1) continue;
      dist[tileIndex(maze, nx, ny)] = d + 1;
      queue.push(nx, ny);
    }
  }
  return dist;
}

/** Shortest floor path from (sx, sy) to (tx, ty) as tile centres, or null. */
export function findPath(maze, sx, sy, tx, ty) {
  if (isWall(maze, tx, ty)) return null;
  const dist = bfsDistances(maze, tx, ty);
  if (dist[tileIndex(maze, sx, sy)] < 0) return null;
  return descendField(maze, dist, sx, sy);
}

/** Walk a distance field downhill to its source, returning tile centres. */
function descendField(maze, dist, sx, sy) {
  const path = [];
  let x = sx;
  let y = sy;
  let guard = maze.tileCols * maze.tileRows + 4;
  while (dist[tileIndex(maze, x, y)] > 0 && guard > 0) {
    guard -= 1;
    const here = dist[tileIndex(maze, x, y)];
    let moved = false;
    for (const dir of DIRS) {
      const nx = x + dir.x;
      const ny = y + dir.y;
      if (isWall(maze, nx, ny)) continue;
      if (dist[tileIndex(maze, nx, ny)] === here - 1) {
        x = nx;
        y = ny;
        path.push({ x: x + 0.5, y: y + 0.5 });
        moved = true;
        break;
      }
    }
    if (!moved) break;
  }
  return path;
}

/**
 * Carve a maze with an iterative recursive-backtracker over a cols x rows
 * cell grid, expand it to tiles (wall / floor), then braid a few extra
 * loops so a chased keeper always has somewhere to dodge.
 */
function carveMaze(rng, cols, rows) {
  const tileCols = cols * 2 + 1;
  const tileRows = rows * 2 + 1;
  const grid = new Uint8Array(tileCols * tileRows).fill(1);
  const maze = { cols, rows, tileCols, tileRows, grid };
  const visited = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: rows - 1 }];
  visited[(rows - 1) * cols] = 1;
  grid[tileIndex(maze, 1, rows * 2 - 1)] = 0;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = cell.x + dir.x;
      const ny = cell.y + dir.y;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !visited[ny * cols + nx];
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = rng.pick(options);
    const nx = cell.x + dir.x;
    const ny = cell.y + dir.y;
    visited[ny * cols + nx] = 1;
    grid[tileIndex(maze, cell.x * 2 + 1 + dir.x, cell.y * 2 + 1 + dir.y)] = 0;
    grid[tileIndex(maze, nx * 2 + 1, ny * 2 + 1)] = 0;
    stack.push({ x: nx, y: ny });
  }
  // Braid: knock through some interior walls that separate two floors.
  for (let y = 1; y < tileRows - 1; y += 1) {
    for (let x = 1; x < tileCols - 1; x += 1) {
      if (!isWall(maze, x, y)) continue;
      const horizontal = !isWall(maze, x - 1, y) && !isWall(maze, x + 1, y) && isWall(maze, x, y - 1) && isWall(maze, x, y + 1);
      const vertical = !isWall(maze, x, y - 1) && !isWall(maze, x, y + 1) && isWall(maze, x - 1, y) && isWall(maze, x + 1, y);
      if ((horizontal || vertical) && rng.chance(0.11)) grid[tileIndex(maze, x, y)] = 0;
    }
  }
  return maze;
}

function floorTiles(maze) {
  const tiles = [];
  for (let y = 0; y < maze.tileRows; y += 1) {
    for (let x = 0; x < maze.tileCols; x += 1) {
      if (!isWall(maze, x, y)) tiles.push({ x, y });
    }
  }
  return tiles;
}

/** Pick `count` tiles from candidates, spread as far apart as greedily possible. */
function pickSpread(rng, candidates, count, anchors) {
  const pool = rng.shuffle([...candidates]);
  const chosen = [];
  while (chosen.length < count && pool.length > 0) {
    let best = null;
    let bestScore = -Infinity;
    for (const tile of pool) {
      let nearest = Infinity;
      for (const anchor of [...anchors, ...chosen]) {
        const d = Math.hypot(tile.x - anchor.x, tile.y - anchor.y);
        if (d < nearest) nearest = d;
      }
      const score = nearest + rng.next() * 2;
      if (score > bestScore) {
        bestScore = score;
        best = tile;
      }
    }
    chosen.push(best);
    pool.splice(pool.indexOf(best), 1);
  }
  return chosen;
}

// ---------------------------------------------------------------- game ----

export function createGame(seed = 1) {
  const game = {
    seed,
    rng: makeRng(seed),
    level: 1,
    score: 0,
    hearts: 3,
    maxHearts: 5,
    phase: 'playing', // playing | clear | over
    events: [],
    particles: [],
    floaters: [],
    time: 0,
    shake: 0,
    flash: 0,
    message: '',
    messageT: 0,
    lastBonus: 0,
    campaignDone: false,
    stats: { gems: 0, keys: 0, levelsCleared: 0, grazes: 0, hurts: 0 },
  };
  startLevel(game, 1);
  return game;
}

export function resetGame(game) {
  game.rng = makeRng(game.seed);
  game.score = 0;
  game.hearts = 3;
  game.campaignDone = false;
  game.stats = { gems: 0, keys: 0, levelsCleared: 0, grazes: 0, hurts: 0 };
  game.particles.length = 0;
  game.floaters.length = 0;
  startLevel(game, 1);
}

export function startLevel(game, level) {
  const spec = levelSpec(level);
  const rng = makeRng(`${game.seed}:level:${level}`);
  const maze = carveMaze(rng, spec.cols, spec.rows);
  const start = { x: 1, y: maze.tileRows - 2 };
  const distFromStart = bfsDistances(maze, start.x, start.y);

  // The exit gate sits in the reachable tile farthest from the entrance.
  let exit = start;
  let exitDist = -1;
  for (const tile of floorTiles(maze)) {
    const d = distFromStart[tileIndex(maze, tile.x, tile.y)];
    if (d > exitDist) {
      exitDist = d;
      exit = tile;
    }
  }
  maze.start = start;
  maze.exit = exit;

  const far = (minDist) =>
    floorTiles(maze).filter((tile) => {
      const d = distFromStart[tileIndex(maze, tile.x, tile.y)];
      return d >= minDist && !(tile.x === exit.x && tile.y === exit.y);
    });

  const used = new Set([`${start.x},${start.y}`, `${exit.x},${exit.y}`]);
  const claim = (tiles) => tiles.map((t) => {
    used.add(`${t.x},${t.y}`);
    return t;
  });
  const available = (tiles) => tiles.filter((t) => !used.has(`${t.x},${t.y}`));

  // Keys hide in the deep half of the maze, spread apart.
  const keyTiles = claim(pickSpread(rng, available(far(Math.floor(exitDist * 0.45))), spec.keys, [start, exit]));
  const sentryTiles = claim(pickSpread(rng, available(far(14)), spec.sentries, [start]));
  const gemTiles = claim(pickSpread(rng, available(far(4)), spec.gems, [start]));
  const oilTiles = claim(pickSpread(rng, available(far(6)), 2, [start]));
  const heartTiles = claim(pickSpread(rng, available(far(8)), 1, [start]));

  // Wall torches: decorative light points on walls facing a corridor.
  const torchCandidates = [];
  for (let y = 1; y < maze.tileRows - 1; y += 1) {
    for (let x = 1; x < maze.tileCols - 1; x += 1) {
      if (!isWall(maze, x, y)) continue;
      if (DIRS.some((dir) => !isWall(maze, x + dir.x, y + dir.y))) torchCandidates.push({ x, y });
    }
  }
  maze.torches = pickSpread(rng, torchCandidates, Math.round(spec.cols * 0.9), []);

  game.level = level;
  game.spec = spec;
  game.maze = maze;
  game.phase = 'playing';
  game.player = {
    x: start.x + 0.5,
    y: start.y + 0.5,
    vx: 0,
    vy: 0,
    face: 1,
    moving: false,
    walkCycle: 0,
    invulnerable: 0,
  };
  game.path = [];
  game.pathTarget = null;
  game.sentries = sentryTiles.map((tile, i) => ({
    x: tile.x + 0.5,
    y: tile.y + 0.5,
    home: tile,
    path: [],
    repath: i * 0.13,
    state: 'patrol', // patrol | chase | stunned
    stun: 0,
    grazed: false,
    phase: rng.range(0, Math.PI * 2),
    face: 1,
  }));
  const toPickup = (kind) => (tile) => ({
    kind,
    x: tile.x + 0.5,
    y: tile.y + 0.5,
    taken: false,
    phase: rng.range(0, Math.PI * 2),
  });
  game.pickups = [
    ...keyTiles.map(toPickup('key')),
    ...gemTiles.map(toPickup('gem')),
    ...oilTiles.map(toPickup('oil')),
    ...heartTiles.map(toPickup('heart')),
  ];
  game.keysHeld = 0;
  game.keysTotal = keyTiles.length;
  game.gemsGot = 0;
  game.gemsTotal = gemTiles.length;
  game.timeLeft = spec.seconds;
  game.elapsed = 0;
  game.oil = Math.max(game.oil ?? OIL.max, 70);
  if (level === 1) game.oil = OIL.max;
  game.explored = new Uint8Array(maze.tileCols * maze.tileRows);
  game.distFromPlayer = distFromStart;
  game.distTimer = 0;
  game.gemChain = 0;
  game.chainTimer = 0;
  game.deniedCooldown = 0;
  game.message = `Level ${level} — ${spec.name}`;
  game.messageT = 2.6;
  markExplored(game);
}

export function nextLevel(game) {
  game.hearts = Math.min(game.maxHearts, game.hearts + 1);
  startLevel(game, game.level + 1);
}

// ------------------------------------------------------------- movement ----

/** Push a circle out of any wall tiles it overlaps; run twice for corners. */
function resolveWalls(maze, ent, radius) {
  for (let pass = 0; pass < 2; pass += 1) {
    const minX = Math.floor(ent.x - radius);
    const maxX = Math.floor(ent.x + radius);
    const minY = Math.floor(ent.y - radius);
    const maxY = Math.floor(ent.y + radius);
    for (let ty = minY; ty <= maxY; ty += 1) {
      for (let tx = minX; tx <= maxX; tx += 1) {
        if (!isWall(maze, tx, ty)) continue;
        const closestX = Math.min(Math.max(ent.x, tx), tx + 1);
        const closestY = Math.min(Math.max(ent.y, ty), ty + 1);
        const dx = ent.x - closestX;
        const dy = ent.y - closestY;
        const d2 = dx * dx + dy * dy;
        if (d2 >= radius * radius) continue;
        if (d2 > 1e-9) {
          const d = Math.sqrt(d2);
          ent.x = closestX + (dx / d) * radius;
          ent.y = closestY + (dy / d) * radius;
        } else {
          // Centre inside the wall tile: leave by the nearest face.
          const left = ent.x - tx;
          const right = tx + 1 - ent.x;
          const top = ent.y - ty;
          const bottom = ty + 1 - ent.y;
          const nearest = Math.min(left, right, top, bottom);
          if (nearest === left) ent.x = tx - radius;
          else if (nearest === right) ent.x = tx + 1 + radius;
          else if (nearest === top) ent.y = ty - radius;
          else ent.y = ty + 1 + radius;
        }
      }
    }
  }
}

function moveEntity(game, ent, dx, dy, radius) {
  ent.x += dx;
  ent.y += dy;
  resolveWalls(game.maze, ent, radius);
}

/** Steer an entity along its waypoint path; returns true while still walking. */
function followPath(game, ent, speed, dt, radius) {
  while (ent.path.length > 0) {
    const target = ent.path[0];
    const dx = target.x - ent.x;
    const dy = target.y - ent.y;
    const dist = Math.hypot(dx, dy);
    const step = speed * dt;
    if (dist <= Math.max(step, 0.04)) {
      ent.x = target.x;
      ent.y = target.y;
      ent.path.shift();
      continue;
    }
    moveEntity(game, ent, (dx / dist) * step, (dy / dist) * step, radius);
    if (Math.abs(dx) > 0.05) ent.face = dx > 0 ? 1 : -1;
    return true;
  }
  return false;
}

/** Click / tap pathing: route the keeper to a tile (nearest floor if a wall). */
export function setPathTarget(game, tileX, tileY) {
  const maze = game.maze;
  let target = { x: tileX, y: tileY };
  if (isWall(maze, tileX, tileY)) {
    let found = null;
    for (let ring = 1; ring <= 2 && !found; ring += 1) {
      for (let dy = -ring; dy <= ring && !found; dy += 1) {
        for (let dx = -ring; dx <= ring; dx += 1) {
          if (!isWall(maze, tileX + dx, tileY + dy)) {
            found = { x: tileX + dx, y: tileY + dy };
            break;
          }
        }
      }
    }
    if (!found) return false;
    target = found;
  }
  const path = findPath(maze, Math.floor(game.player.x), Math.floor(game.player.y), target.x, target.y);
  if (!path || path.length === 0) return false;
  game.path = path;
  game.pathTarget = { x: target.x + 0.5, y: target.y + 0.5 };
  game.events.push(EVENT.click);
  return true;
}

function markExplored(game) {
  const maze = game.maze;
  const radius = PLAYER.lanternTiles * 0.85;
  const cx = Math.floor(game.player.x);
  const cy = Math.floor(game.player.y);
  const r = Math.ceil(radius);
  for (let y = cy - r; y <= cy + r; y += 1) {
    for (let x = cx - r; x <= cx + r; x += 1) {
      if (x < 0 || y < 0 || x >= maze.tileCols || y >= maze.tileRows) continue;
      if (Math.hypot(x + 0.5 - game.player.x, y + 0.5 - game.player.y) <= radius) {
        game.explored[tileIndex(maze, x, y)] = 1;
      }
    }
  }
}

// -------------------------------------------------------------- effects ----

export function spawnBurst(game, x, y, colour, count = 14, speed = 2.4) {
  for (let i = 0; i < count; i += 1) {
    const angle = game.rng.range(0, Math.PI * 2);
    const velocity = game.rng.range(speed * 0.3, speed);
    game.particles.push({
      x,
      y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - 0.6,
      life: game.rng.range(0.35, 0.8),
      maxLife: 0.8,
      colour,
      size: game.rng.range(0.03, 0.075),
    });
  }
}

function addFloater(game, x, y, text, colour) {
  game.floaters.push({ x, y, text, colour, life: 1.15 });
}

function say(game, text, seconds = 2.2) {
  game.message = text;
  game.messageT = seconds;
}

// ----------------------------------------------------------------- step ----

function hurtKeeper(game, sentry) {
  game.hearts -= 1;
  game.stats.hurts += 1;
  game.player.invulnerable = PLAYER.invulnerable;
  game.shake = 0.45;
  game.flash = 0.55;
  game.gemChain = 0;
  if (sentry) {
    sentry.state = 'stunned';
    sentry.stun = 1.6;
    sentry.path = [];
    // Knock the keeper away from the wraith so the touch cannot repeat.
    const dx = game.player.x - sentry.x;
    const dy = game.player.y - sentry.y;
    const d = Math.hypot(dx, dy) || 1;
    moveEntity(game, game.player, (dx / d) * 0.85, (dy / d) * 0.85, PLAYER.radius);
  }
  spawnBurst(game, game.player.x, game.player.y, '#ff5d73', 20, 3);
  game.events.push(EVENT.hurt);
  if (game.hearts <= 0) {
    game.phase = 'over';
    game.events.push(EVENT.over);
  } else {
    say(game, 'A sentry caught you! The lantern sputters…');
  }
}

function stepSentry(game, sentry, dt) {
  if (sentry.stun > 0) {
    sentry.stun -= dt;
    if (sentry.stun <= 0) sentry.state = 'patrol';
    return;
  }
  const maze = game.maze;
  const tileX = Math.floor(sentry.x);
  const tileY = Math.floor(sentry.y);
  const distToPlayer = game.distFromPlayer[tileIndex(maze, tileX, tileY)];
  const chasing = distToPlayer >= 0 && distToPlayer <= SENTRY.sightTiles && game.phase === 'playing';
  if (chasing && sentry.state !== 'chase') {
    sentry.state = 'chase';
    sentry.grazed = false;
    sentry.repath = 0;
    game.events.push(EVENT.chase);
    addFloater(game, sentry.x, sentry.y - 0.55, '!', '#ff5d5d');
  } else if (!chasing && sentry.state === 'chase') {
    sentry.state = 'patrol';
    sentry.path = [];
  }

  sentry.repath -= dt;
  if (sentry.repath <= 0) {
    sentry.repath = chasing ? 0.35 : 0.8;
    if (chasing) {
      sentry.path = descendField(maze, game.distFromPlayer, tileX, tileY);
    } else if (sentry.path.length === 0) {
      const options = floorTiles(maze).filter((tile) => {
        const d = Math.hypot(tile.x - tileX, tile.y - tileY);
        return d > 5 && d < 16;
      });
      if (options.length > 0) {
        const target = game.rng.pick(options);
        sentry.path = findPath(maze, tileX, tileY, target.x, target.y) ?? [];
      }
    }
  }
  const speed = chasing ? SENTRY.chaseSpeed : SENTRY.patrolSpeed;
  followPath(game, sentry, speed, dt, SENTRY.radius);

  // Touch, and the near-miss graze bonus.
  const gap = Math.hypot(game.player.x - sentry.x, game.player.y - sentry.y);
  if (game.phase === 'playing' && game.player.invulnerable <= 0 && gap < SENTRY.touchTiles) {
    hurtKeeper(game, sentry);
  } else if (chasing && !sentry.grazed && gap >= SENTRY.touchTiles && gap < 1.15) {
    sentry.grazed = true;
    game.score += SCORE.sentryGraze;
    game.stats.grazes += 1;
    addFloater(game, game.player.x, game.player.y - 0.6, `Graze +${SCORE.sentryGraze}`, '#ffd166');
    game.events.push(EVENT.graze);
  }
}

function collectPickups(game) {
  for (const pickup of game.pickups) {
    if (pickup.taken) continue;
    if (Math.hypot(game.player.x - pickup.x, game.player.y - pickup.y) > 0.52) continue;
    pickup.taken = true;
    if (pickup.kind === 'gem') {
      game.gemChain = game.chainTimer > 0 ? game.gemChain + 1 : 1;
      game.chainTimer = 4;
      const points = SCORE.gem + Math.min(50, (game.gemChain - 1) * 10);
      game.score += points;
      game.gemsGot += 1;
      game.stats.gems += 1;
      addFloater(game, pickup.x, pickup.y - 0.45, `+${points}`, '#3fd8c2');
      spawnBurst(game, pickup.x, pickup.y, '#3fd8c2', 12, 2);
      game.events.push(EVENT.gem);
    } else if (pickup.kind === 'key') {
      game.keysHeld += 1;
      game.stats.keys += 1;
      game.score += SCORE.key;
      spawnBurst(game, pickup.x, pickup.y, '#f5c451', 18, 2.6);
      game.events.push(EVENT.key);
      if (game.keysHeld >= game.keysTotal) {
        say(game, 'The Deep Gate is unlocked — make for the exit!');
        game.events.push(EVENT.unlock);
      } else {
        say(game, `Brass key found (${game.keysHeld}/${game.keysTotal})`);
        addFloater(game, pickup.x, pickup.y - 0.45, `Key +${SCORE.key}`, '#f5c451');
      }
    } else if (pickup.kind === 'oil') {
      game.oil = Math.min(OIL.max, game.oil + OIL.flaskRefill);
      game.score += SCORE.oil;
      addFloater(game, pickup.x, pickup.y - 0.45, 'Lantern oil', '#ffb347');
      spawnBurst(game, pickup.x, pickup.y, '#ffb347', 10, 1.8);
      game.events.push(EVENT.oil);
    } else if (pickup.kind === 'heart') {
      if (game.hearts < game.maxHearts) game.hearts += 1;
      game.score += SCORE.heart;
      addFloater(game, pickup.x, pickup.y - 0.45, '+1 heart', '#ff8fa3');
      spawnBurst(game, pickup.x, pickup.y, '#ff8fa3', 14, 2.2);
      game.events.push(EVENT.heart);
    }
  }
}

/**
 * Advance the simulation one fixed step. `input` is {x, y} in [-1, 1];
 * manual input cancels any click-path. Events accumulate in game.events
 * for the caller (sound, screen changes) to drain.
 */
export function stepGame(game, input, dt) {
  game.time += dt;
  game.shake = Math.max(0, game.shake - dt * 1.6);
  game.flash = Math.max(0, game.flash - dt * 1.8);
  game.messageT = Math.max(0, game.messageT - dt);
  game.deniedCooldown = Math.max(0, game.deniedCooldown - dt);
  game.chainTimer = Math.max(0, game.chainTimer - dt);
  if (game.chainTimer === 0) game.gemChain = 0;
  game.player.invulnerable = Math.max(0, game.player.invulnerable - dt);

  for (let i = game.particles.length - 1; i >= 0; i -= 1) {
    const p = game.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      game.particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 2.2 * dt;
    p.vx *= 1 - 2.4 * dt;
  }
  for (let i = game.floaters.length - 1; i >= 0; i -= 1) {
    const floater = game.floaters[i];
    floater.life -= dt;
    floater.y -= dt * 0.55;
    if (floater.life <= 0) game.floaters.splice(i, 1);
  }

  if (game.phase !== 'playing') return;

  game.elapsed += dt;
  game.timeLeft -= dt;
  game.oil = Math.max(0, game.oil - OIL.drainPerSecond * dt);
  if (game.timeLeft <= 0) {
    game.events.push(EVENT.timeout);
    say(game, 'The bell tolls — time is up!');
    hurtKeeper(game, null);
    if (game.phase === 'playing') game.timeLeft = 45;
    return;
  }

  // Keeper movement: keys win over a click-path.
  const player = game.player;
  const manual = Math.hypot(input.x, input.y) > 0.01;
  player.moving = false;
  if (manual) {
    game.path = [];
    game.pathTarget = null;
    const length = Math.hypot(input.x, input.y);
    const scale = Math.min(1, length) / (length || 1);
    const dx = input.x * scale * PLAYER.speed * dt;
    const dy = input.y * scale * PLAYER.speed * dt;
    moveEntity(game, player, dx, dy, PLAYER.radius);
    player.vx = dx / dt;
    player.vy = dy / dt;
    if (Math.abs(input.x) > 0.1) player.face = input.x > 0 ? 1 : -1;
    player.moving = true;
  } else if (game.path.length > 0) {
    const holder = { x: player.x, y: player.y, path: game.path, face: player.face };
    player.moving = followPath(game, holder, PLAYER.speed, dt, PLAYER.radius);
    player.x = holder.x;
    player.y = holder.y;
    player.face = holder.face;
    game.path = holder.path;
    if (game.path.length === 0) game.pathTarget = null;
  }
  if (player.moving) {
    player.walkCycle += dt * 11;
    if (game.rng.chance(0.25)) {
      game.particles.push({
        x: player.x + game.rng.range(-0.12, 0.12),
        y: player.y + 0.3,
        vx: game.rng.range(-0.2, 0.2),
        vy: game.rng.range(-0.5, -0.15),
        life: 0.5,
        maxLife: 0.5,
        colour: '#8fa3d9',
        size: 0.035,
      });
    }
  }
  markExplored(game);

  // Shared distance field from the keeper, refreshed a few times a second.
  game.distTimer -= dt;
  if (game.distTimer <= 0) {
    game.distTimer = 0.3;
    game.distFromPlayer = bfsDistances(game.maze, Math.floor(player.x), Math.floor(player.y));
  }

  for (const sentry of game.sentries) stepSentry(game, sentry, dt);
  if (game.phase !== 'playing') return;

  collectPickups(game);

  // The exit gate.
  const exit = game.maze.exit;
  const atExit = Math.hypot(player.x - (exit.x + 0.5), player.y - (exit.y + 0.5)) < 0.5;
  if (atExit) {
    if (game.keysHeld >= game.keysTotal) {
      game.lastBonus = SCORE.levelClear + Math.floor(Math.max(0, game.timeLeft)) * SCORE.perSecondLeft;
      game.score += game.lastBonus;
      game.stats.levelsCleared += 1;
      game.phase = 'clear';
      if (game.level === 5) game.campaignDone = true;
      spawnBurst(game, exit.x + 0.5, exit.y + 0.5, '#f5c451', 42, 3.6);
      spawnBurst(game, exit.x + 0.5, exit.y + 0.5, '#3fd8c2', 30, 2.8);
      game.events.push(EVENT.clear);
    } else if (game.deniedCooldown <= 0) {
      game.deniedCooldown = 1.6;
      const missing = game.keysTotal - game.keysHeld;
      say(game, `Locked. ${missing} brass key${missing === 1 ? '' : 's'} still hidden in the dark.`);
      game.events.push(EVENT.denied);
    }
  }
}
