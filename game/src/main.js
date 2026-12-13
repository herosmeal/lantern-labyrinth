// Lantern Labyrinth — boot, the fixed-step loop, screen flow and sound
// cues. The rules live in world.js, the painting in render.js.

import { BEST_KEY, FIELD, STEP } from './config.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { SCREEN, draw, mazeGeometry } from './render.js';
import { stageShot } from './shots.js';
import { createGame, nextLevel, resetGame, setPathTarget, stepGame } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const seedParam = params.get('seed');
const seed = seedParam !== null && seedParam !== '' ? seedParam : String(Math.floor(Math.random() * 1e9));
const game = createGame(seed);
const sound = new SoundBank();

let best = 0;
try {
  best = Number(window.localStorage.getItem(BEST_KEY)) || 0;
} catch {
  best = 0;
}

let screen = SCREEN.TITLE;
let shotBest = null;

function saveBest() {
  if (game.score > best) {
    best = game.score;
    try {
      window.localStorage.setItem(BEST_KEY, String(best));
    } catch {
      // Private browsing: the best score simply lasts the session.
    }
  }
}

function announce(message) {
  if (status) status.textContent = message;
}

// ------------------------------------------------------------ canvas fit ----

function resize() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
  canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
  canvas.width = Math.round(FIELD.width * scale * dpr);
  canvas.height = Math.round(FIELD.height * scale * dpr);
  render();
}

function toLogical(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * FIELD.width,
    y: ((clientY - rect.top) / rect.height) * FIELD.height,
  };
}

function render() {
  const scale = canvas.width / FIELD.width;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  draw(ctx, game, screen, shotBest ?? best, sound.muted);
}

// ------------------------------------------------------------- shot mode ----

const shot = params.get('shot');
if (shot !== null) {
  const staged = stageShot(shot, game);
  screen = staged.screen;
  shotBest = staged.best;
  window.addEventListener('resize', resize);
  resize();
} else {
  const input = new Input(canvas, toLogical);
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN.PLAY) screen = SCREEN.PAUSE;
  });
  resize();
  announce('Lantern Labyrinth. Press Enter to descend.');

  function beginRun() {
    resetGame(game);
    screen = SCREEN.PLAY;
    announce(`Level 1, ${game.spec.name}. Find the brass keys and reach the Deep Gate.`);
  }

  function descend() {
    nextLevel(game);
    screen = SCREEN.PLAY;
    announce(`Level ${game.level}, ${game.spec.name}.`);
  }

  function handleActions() {
    for (const action of input.takeActions()) {
      sound.unlock();
      if (action === 'mute') {
        sound.toggleMute();
        continue;
      }
      if (screen === SCREEN.TITLE && action === 'confirm') {
        sound.click();
        sound.startAmbient();
        beginRun();
      } else if (screen === SCREEN.PLAY && action === 'pause') {
        screen = SCREEN.PAUSE;
        announce('Paused.');
      } else if (screen === SCREEN.PLAY && action === 'restart') {
        sound.click();
        beginRun();
      } else if (screen === SCREEN.PAUSE && (action === 'pause' || action === 'confirm')) {
        screen = SCREEN.PLAY;
        announce('Resumed.');
      } else if (screen === SCREEN.PAUSE && action === 'restart') {
        beginRun();
      } else if ((screen === SCREEN.CLEAR || screen === SCREEN.VICTORY) && (action === 'confirm' || action === 'next')) {
        sound.click();
        descend();
      } else if ((screen === SCREEN.CLEAR || screen === SCREEN.VICTORY) && action === 'restart') {
        beginRun();
      } else if (screen === SCREEN.OVER && (action === 'confirm' || action === 'restart')) {
        sound.click();
        beginRun();
      }
    }
  }

  function handleClicks() {
    for (const click of input.takeClicks()) {
      sound.unlock();
      if (screen === SCREEN.TITLE) {
        sound.click();
        sound.startAmbient();
        beginRun();
      } else if (screen === SCREEN.CLEAR || screen === SCREEN.VICTORY) {
        sound.click();
        descend();
      } else if (screen === SCREEN.OVER) {
        sound.click();
        beginRun();
      } else if (screen === SCREEN.PAUSE) {
        screen = SCREEN.PLAY;
      } else if (screen === SCREEN.PLAY) {
        const geo = mazeGeometry(game);
        const tileX = Math.floor((click.x - geo.x) / geo.tile);
        const tileY = Math.floor((click.y - geo.y) / geo.tile);
        if (tileX >= 0 && tileY >= 0 && tileX < game.maze.tileCols && tileY < game.maze.tileRows) {
          setPathTarget(game, tileX, tileY);
        }
      }
    }
  }

  function playEventSounds() {
    for (const event of game.events) {
      if (event === 'gem') sound.gem(game.gemChain);
      else if (event === 'key') sound.key();
      else if (event === 'oil') sound.oil();
      else if (event === 'heart') sound.heart();
      else if (event === 'hurt') sound.hurt();
      else if (event === 'chase') sound.chase();
      else if (event === 'graze') sound.graze();
      else if (event === 'denied') sound.denied();
      else if (event === 'unlock') sound.unlock();
      else if (event === 'clear') sound.clear();
      else if (event === 'over') sound.over();
      else if (event === 'timeout') sound.timeout();
      else if (event === 'click') sound.click();
    }
    game.events.length = 0;
  }

  let last = performance.now();
  let accumulator = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;

    handleActions();
    handleClicks();

    if (screen === SCREEN.PLAY) {
      accumulator += elapsed;
      const vector = input.vector();
      while (accumulator >= STEP) {
        accumulator -= STEP;
        stepGame(game, vector, STEP);
        if (game.phase !== 'playing') break;
      }
      playEventSounds();
      if (game.phase === 'clear') {
        saveBest();
        screen = game.campaignDone && game.level === 5 ? SCREEN.VICTORY : SCREEN.CLEAR;
        announce(screen === SCREEN.VICTORY
          ? 'The Deep Gate opens. You crossed all five depths.'
          : `Level clear. Bonus ${game.lastBonus}. Press Enter to descend.`);
      } else if (game.phase === 'over') {
        saveBest();
        screen = SCREEN.OVER;
        announce(`The lantern goes out. Final score ${game.score}. Press Enter to try again.`);
      }
    } else if (screen === SCREEN.CLEAR || screen === SCREEN.OVER || screen === SCREEN.VICTORY) {
      // Let particles and floaters settle behind the panel.
      stepGame(game, { x: 0, y: 0 }, Math.min(elapsed, STEP * 2));
      game.events.length = 0;
    } else {
      // Title and pause: only the flame and the dust keep moving.
      game.time += elapsed;
    }

    render();
  }
  requestAnimationFrame(frame);
}
