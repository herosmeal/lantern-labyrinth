// Lantern Labyrinth — deterministic screenshot scenes behind
// ?shot=start|play|clear|end&seed=N. Each scene is staged by actually
// playing the real rules with a simple autopilot (click-path to gems,
// keys, the gate — or, for the end scene, straight at the sentries),
// so every frame is a moment a real game could reach, and the same
// seed always gives the same frame.

import { STEP } from './config.js';
import { SCREEN } from './render.js';
import { resetGame, setPathTarget, stepGame } from './world.js';

const IDLE = { x: 0, y: 0 };

function step(game, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) stepGame(game, IDLE, STEP);
}

/**
 * Walk the keeper to a tile via the same click-path a player uses.
 * Stops early when `until` returns true or the phase changes.
 */
function navigate(game, tileX, tileY, maxSeconds, until = null) {
  setPathTarget(game, tileX, tileY);
  const steps = Math.round(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (game.phase !== 'playing') return;
    if (until && until()) return;
    if (game.path.length === 0) {
      const arrived = Math.hypot(game.player.x - (tileX + 0.5), game.player.y - (tileY + 0.5)) < 0.45;
      if (arrived) return;
      setPathTarget(game, tileX, tileY);
      if (game.path.length === 0) return;
    }
    stepGame(game, IDLE, STEP);
  }
}

function nearestPickup(game, kind) {
  let best = null;
  let bestDist = Infinity;
  for (const pickup of game.pickups) {
    if (pickup.taken || pickup.kind !== kind) continue;
    const dist = Math.hypot(pickup.x - game.player.x, pickup.y - game.player.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = pickup;
    }
  }
  return best;
}

function collectNearest(game, kind, maxSeconds = 40) {
  const pickup = nearestPickup(game, kind);
  if (!pickup) return false;
  navigate(game, Math.floor(pickup.x), Math.floor(pickup.y), maxSeconds, () => pickup.taken);
  return pickup.taken;
}

/** Collect every key, then walk through the gate. Returns true if cleared. */
function clearLevel(game) {
  let guard = 0;
  while (game.keysHeld < game.keysTotal && game.phase === 'playing' && guard < 6) {
    guard += 1;
    if (!collectNearest(game, 'key', 60)) break;
  }
  if (game.phase === 'playing' && game.keysHeld >= game.keysTotal) {
    navigate(game, game.maze.exit.x, game.maze.exit.y, 60);
  }
  return game.phase === 'clear';
}

function stagePlay(game) {
  // A short, honest run: two gems, the brass key, a brush with the
  // nearest sentry, then a dash for the gate with it in pursuit and
  // the breadcrumb path still showing.
  collectNearest(game, 'gem');
  collectNearest(game, 'gem');
  collectNearest(game, 'key');
  if (game.phase === 'playing' && game.sentries.length > 0) {
    // Track the moving wraith, re-pathing as it patrols, until it is
    // close enough to have spotted the lantern.
    const sentry = game.sentries[0];
    for (let i = 0; i < 60 * 45 && game.phase === 'playing'; i += 1) {
      const gap = Math.hypot(sentry.x - game.player.x, sentry.y - game.player.y);
      if (sentry.state === 'chase' && gap < 4.3) break;
      if (i % 30 === 0) setPathTarget(game, Math.floor(sentry.x), Math.floor(sentry.y));
      stepGame(game, IDLE, STEP);
    }
  }
  if (game.phase === 'playing') {
    setPathTarget(game, game.maze.exit.x, game.maze.exit.y);
    step(game, 1.0);
  }
  game.events.length = 0;
  return { screen: SCREEN.PLAY, best: game.score };
}

function stageClear(game) {
  collectNearest(game, 'gem');
  collectNearest(game, 'gem');
  collectNearest(game, 'gem');
  clearLevel(game);
  step(game, 1.15); // let the gate burst bloom and the floaters fade
  game.events.length = 0;
  return { screen: SCREEN.CLEAR, best: game.score };
}

function stageEnd(game) {
  // Play well for a while, then walk straight at the sentries until the
  // lantern goes out — a real game over, reached by the real rules.
  collectNearest(game, 'gem');
  collectNearest(game, 'gem');
  collectNearest(game, 'key');
  let guard = 0;
  while (game.phase === 'playing' && guard < 40) {
    guard += 1;
    let nearest = null;
    let nearestDist = Infinity;
    for (const sentry of game.sentries) {
      const dist = Math.hypot(sentry.x - game.player.x, sentry.y - game.player.y);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = sentry;
      }
    }
    if (!nearest) break;
    navigate(game, Math.floor(nearest.x), Math.floor(nearest.y), 6);
    step(game, 2.2); // outlast the invulnerability grace
  }
  step(game, 0.3);
  game.events.length = 0;
  return { screen: SCREEN.OVER, best: game.score };
}

/**
 * Set `game` to the named scene and return the screen to draw over it
 * plus the best score to show. Unknown names fall back to the title.
 */
export function stageShot(name, game) {
  resetGame(game);
  if (name === 'play') return stagePlay(game);
  if (name === 'clear') return stageClear(game);
  if (name === 'end') return stageEnd(game);
  game.time = 2.4; // a settled title frame: flicker mid-swing, motes adrift
  game.events.length = 0;
  return { screen: SCREEN.TITLE, best: 0 };
}
