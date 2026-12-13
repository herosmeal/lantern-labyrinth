// Lantern Labyrinth — all drawing. Canvas 2D, no images: stone, moss,
// torchlight and characters are painted with paths and gradients, and a
// lantern-radius darkness pass gives the maze its mood while explored
// corridors stay faintly remembered.

import { FIELD, FONT, FONT_DISPLAY, LAYOUT, OIL, PALETTE, PLAYER } from './config.js';
import { isWall, tileIndex } from './world.js';
import { tileNoise } from './random.js';

export const SCREEN = {
  TITLE: 'title',
  PLAY: 'play',
  PAUSE: 'pause',
  CLEAR: 'clear',
  OVER: 'over',
  VICTORY: 'victory',
};

/** Where the tile grid lands inside the maze panel, in logical pixels. */
export function mazeGeometry(game) {
  const area = LAYOUT.maze;
  const tile = Math.floor(Math.min(area.width / game.maze.tileCols, area.height / game.maze.tileRows));
  const width = tile * game.maze.tileCols;
  const height = tile * game.maze.tileRows;
  return {
    tile,
    x: area.x + Math.floor((area.width - width) / 2),
    y: area.y + Math.floor((area.height - height) / 2),
    width,
    height,
  };
}

function rr(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = PALETTE.panel, edge = PALETTE.panelEdge) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  rr(ctx, x, y, w, h, 16);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
  rr(ctx, x, y, w, h, 16);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, value, x, y, { size = 16, colour = PALETTE.text, weight = 600, align = 'left', font = FONT, spacing = 0 } = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (spacing && 'letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(value, x, y);
  ctx.restore();
}

function formatTime(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- icons ----

function drawHeart(ctx, x, y, size, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 20, size / 20);
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-11, -3, -7, -11, 0, -5);
  ctx.bezierCurveTo(7, -11, 11, -3, 0, 7);
  ctx.closePath();
  ctx.fillStyle = filled ? PALETTE.ruby : 'rgba(120,130,165,0.35)';
  ctx.fill();
  if (filled) {
    ctx.beginPath();
    ctx.ellipse(-3.4, -4.6, 2.4, 1.5, -0.6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fill();
  }
  ctx.restore();
}

function drawKeyIcon(ctx, x, y, size, colour = PALETTE.gold) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  ctx.strokeStyle = colour;
  ctx.lineWidth = size * 0.16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-size * 0.28, 0, size * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-size * 0.02, 0);
  ctx.lineTo(size * 0.55, 0);
  ctx.moveTo(size * 0.34, 0);
  ctx.lineTo(size * 0.34, size * 0.3);
  ctx.moveTo(size * 0.55, 0);
  ctx.lineTo(size * 0.55, size * 0.36);
  ctx.stroke();
  ctx.restore();
}

function drawGemIcon(ctx, x, y, size, colour = PALETTE.teal) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.55);
  ctx.lineTo(size * 0.42, -size * 0.12);
  ctx.lineTo(0, size * 0.6);
  ctx.lineTo(-size * 0.42, -size * 0.12);
  ctx.closePath();
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.55);
  ctx.lineTo(size * 0.42, -size * 0.12);
  ctx.lineTo(-size * 0.42, -size * 0.12);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-size * 0.42, -size * 0.12);
  ctx.lineTo(size * 0.42, -size * 0.12);
  ctx.moveTo(0, -size * 0.55);
  ctx.lineTo(0, size * 0.6);
  ctx.stroke();
  ctx.restore();
}

function drawLanternIcon(ctx, x, y, size, flicker = 0) {
  ctx.save();
  ctx.translate(x, y);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 1.5);
  glow.addColorStop(0, `rgba(255,190,80,${0.5 + flicker * 0.12})`);
  glow.addColorStop(1, 'rgba(255,190,80,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, size * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.goldDeep;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, -size * 0.62, size * 0.3, Math.PI, 0);
  ctx.stroke();
  rr(ctx, -size * 0.42, -size * 0.55, size * 0.84, size * 1.1, 4);
  ctx.fillStyle = 'rgba(255,214,120,0.9)';
  ctx.fill();
  ctx.strokeStyle = '#7a5514';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, size * 0.08, size * 0.16, size * 0.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#fff3c4';
  ctx.fill();
  ctx.fillStyle = '#7a5514';
  ctx.fillRect(-size * 0.5, -size * 0.68, size, size * 0.16);
  ctx.fillRect(-size * 0.5, size * 0.55, size, size * 0.16);
  ctx.restore();
}

// ----------------------------------------------------------------- maze ----

function drawFloorTile(ctx, px, py, tile, x, y) {
  ctx.fillStyle = (x + y) % 2 === 0 ? PALETTE.floorA : PALETTE.floorB;
  ctx.fillRect(px, py, tile, tile);
  ctx.strokeStyle = PALETTE.floorEdge;
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, tile - 1, tile - 1);
  const n = tileNoise(x, y, 3);
  if (n > 0.72) {
    // A hairline crack, same place every frame.
    ctx.strokeStyle = 'rgba(10,14,28,0.5)';
    ctx.beginPath();
    ctx.moveTo(px + tile * (0.2 + n * 0.3), py + tile * 0.25);
    ctx.lineTo(px + tile * 0.55, py + tile * 0.55);
    ctx.lineTo(px + tile * (0.45 + n * 0.25), py + tile * 0.82);
    ctx.stroke();
  } else if (n < 0.14) {
    ctx.fillStyle = 'rgba(160,180,230,0.16)';
    ctx.beginPath();
    ctx.arc(px + tile * 0.3, py + tile * 0.65, Math.max(1.2, tile * 0.045), 0, Math.PI * 2);
    ctx.arc(px + tile * 0.68, py + tile * 0.34, Math.max(1, tile * 0.035), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWallTile(ctx, game, px, py, tile, x, y) {
  const maze = game.maze;
  const n = tileNoise(x, y, 11);
  const border = x === 0 || y === 0 || x === maze.tileCols - 1 || y === maze.tileRows - 1;
  ctx.fillStyle = border ? '#2b3554' : PALETTE.wallFace;
  ctx.fillRect(px, py, tile, tile);
  // Lit top face and shaded foot give the blocks their height.
  ctx.fillStyle = border ? '#3d4a70' : PALETTE.wallTop;
  ctx.fillRect(px, py, tile, Math.max(3, tile * 0.24));
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.fillRect(px, py, tile, 2);
  ctx.fillStyle = PALETTE.wallShade;
  ctx.fillRect(px, py + tile - Math.max(3, tile * 0.18), tile, Math.max(3, tile * 0.18));
  // Brick joints, offset on alternate rows.
  ctx.strokeStyle = 'rgba(12,17,34,0.55)';
  ctx.lineWidth = 1;
  const joint = px + tile * (y % 2 === 0 ? 0.5 : 0.22);
  ctx.beginPath();
  ctx.moveTo(joint, py + tile * 0.24);
  ctx.lineTo(joint, py + tile * 0.82);
  ctx.moveTo(px, py + tile * 0.55);
  ctx.lineTo(px + tile, py + tile * 0.55);
  ctx.stroke();
  if (n > 0.8) {
    // Moss creeping over the stone.
    ctx.fillStyle = 'rgba(63,125,90,0.75)';
    for (let i = 0; i < 4; i += 1) {
      const mx = px + tile * tileNoise(x, y, 20 + i);
      const my = py + tile * (0.08 + tileNoise(x, y, 30 + i) * 0.3);
      ctx.beginPath();
      ctx.arc(mx, my, tile * (0.07 + tileNoise(x, y, 40 + i) * 0.08), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawExit(ctx, game, geo) {
  const exit = game.maze.exit;
  const px = geo.x + exit.x * geo.tile;
  const py = geo.y + exit.y * geo.tile;
  const t = geo.tile;
  const unlocked = game.keysHeld >= game.keysTotal;
  const pulse = 0.5 + 0.5 * Math.sin(game.time * 3);

  if (unlocked) {
    const glow = ctx.createRadialGradient(px + t / 2, py + t / 2, 0, px + t / 2, py + t / 2, t * 1.7);
    glow.addColorStop(0, `rgba(63,216,194,${0.4 + pulse * 0.18})`);
    glow.addColorStop(1, 'rgba(63,216,194,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - t, py - t, t * 3, t * 3);
  }
  // Stone arch.
  ctx.fillStyle = '#57648c';
  rr(ctx, px + t * 0.04, py + t * 0.02, t * 0.92, t * 0.98, t * 0.3);
  ctx.fill();
  ctx.fillStyle = unlocked ? '#0d3f3a' : '#1a2038';
  rr(ctx, px + t * 0.16, py + t * 0.14, t * 0.68, t * 0.86, t * 0.24);
  ctx.fill();
  if (unlocked) {
    // Swirling portal light.
    ctx.save();
    rr(ctx, px + t * 0.16, py + t * 0.14, t * 0.68, t * 0.86, t * 0.24);
    ctx.clip();
    for (let i = 0; i < 3; i += 1) {
      ctx.strokeStyle = `rgba(120,255,230,${0.55 - i * 0.14})`;
      ctx.lineWidth = Math.max(2, t * 0.07);
      ctx.beginPath();
      ctx.arc(px + t / 2, py + t * 0.55, t * (0.12 + i * 0.11),
        game.time * (1.6 - i * 0.35) + i * 2.1, game.time * (1.6 - i * 0.35) + i * 2.1 + Math.PI * 1.35);
      ctx.stroke();
    }
    ctx.restore();
  } else {
    // Iron bars and a padlock.
    ctx.strokeStyle = '#8d99bd';
    ctx.lineWidth = Math.max(2, t * 0.07);
    for (const fx of [0.32, 0.5, 0.68]) {
      ctx.beginPath();
      ctx.moveTo(px + t * fx, py + t * 0.18);
      ctx.lineTo(px + t * fx, py + t * 0.96);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(px + t * 0.18, py + t * 0.45);
    ctx.lineTo(px + t * 0.82, py + t * 0.45);
    ctx.stroke();
    rr(ctx, px + t * 0.36, py + t * 0.5, t * 0.28, t * 0.26, 3);
    ctx.fillStyle = PALETTE.gold;
    ctx.fill();
    ctx.strokeStyle = PALETTE.goldDeep;
    ctx.lineWidth = Math.max(2, t * 0.06);
    ctx.beginPath();
    ctx.arc(px + t / 2, py + t * 0.5, t * 0.1, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#5c3d08';
    ctx.beginPath();
    ctx.arc(px + t / 2, py + t * 0.62, t * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPickup(ctx, game, geo, pickup) {
  const t = geo.tile;
  const bob = Math.sin(game.time * 2.6 + pickup.phase) * t * 0.06;
  const cx = geo.x + pickup.x * t;
  const cy = geo.y + pickup.y * t + bob;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, geo.y + pickup.y * t + t * 0.3, t * 0.24, t * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
  const haloColour = {
    gem: 'rgba(63,216,194,0.35)',
    key: 'rgba(245,196,81,0.45)',
    oil: 'rgba(255,179,71,0.4)',
    heart: 'rgba(255,93,115,0.4)',
  }[pickup.kind];
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, t * 0.62);
  halo.addColorStop(0, haloColour);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, t * 0.62, 0, Math.PI * 2);
  ctx.fill();

  if (pickup.kind === 'gem') {
    const colour = pickup.phase > Math.PI ? PALETTE.violet : PALETTE.teal;
    drawGemIcon(ctx, cx, cy, t * 0.62, colour);
    const twinkle = 0.5 + 0.5 * Math.sin(game.time * 5 + pickup.phase * 3);
    ctx.strokeStyle = `rgba(255,255,255,${0.35 + twinkle * 0.5})`;
    ctx.lineWidth = 1.6;
    const s = t * (0.1 + twinkle * 0.08);
    ctx.beginPath();
    ctx.moveTo(cx + t * 0.22 - s, cy - t * 0.3);
    ctx.lineTo(cx + t * 0.22 + s, cy - t * 0.3);
    ctx.moveTo(cx + t * 0.22, cy - t * 0.3 - s);
    ctx.lineTo(cx + t * 0.22, cy - t * 0.3 + s);
    ctx.stroke();
  } else if (pickup.kind === 'key') {
    drawKeyIcon(ctx, cx, cy, t * 0.78);
  } else if (pickup.kind === 'oil') {
    ctx.fillStyle = '#8a5a1d';
    rr(ctx, cx - t * 0.09, cy - t * 0.42, t * 0.18, t * 0.16, 2);
    ctx.fill();
    rr(ctx, cx - t * 0.2, cy - t * 0.28, t * 0.4, t * 0.58, t * 0.14);
    ctx.fillStyle = PALETTE.amber;
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    rr(ctx, cx - t * 0.13, cy - t * 0.2, t * 0.1, t * 0.4, t * 0.05);
    ctx.fill();
  } else {
    drawHeart(ctx, cx, cy, t * 0.72, true);
  }
  ctx.restore();
}

function drawKeeper(ctx, game, geo) {
  const player = game.player;
  const t = geo.tile;
  const cx = geo.x + player.x * t;
  const cy = geo.y + player.y * t;
  const bob = player.moving ? Math.abs(Math.sin(player.walkCycle)) * t * 0.07 : Math.sin(game.time * 2) * t * 0.02;
  ctx.save();
  if (player.invulnerable > 0 && Math.floor(game.time * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + t * 0.38, t * 0.3, t * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(cx, cy - bob);
  ctx.scale(player.face, 1);
  // Cloak.
  const sway = player.moving ? Math.sin(player.walkCycle) * t * 0.05 : 0;
  ctx.beginPath();
  ctx.moveTo(-t * 0.3 + sway, t * 0.42);
  ctx.quadraticCurveTo(-t * 0.36, -t * 0.05, -t * 0.16, -t * 0.28);
  ctx.lineTo(t * 0.18, -t * 0.28);
  ctx.quadraticCurveTo(t * 0.34, t * 0.02, t * 0.3 - sway, t * 0.42);
  ctx.quadraticCurveTo(0, t * 0.32, -t * 0.3 + sway, t * 0.42);
  ctx.closePath();
  const cloak = ctx.createLinearGradient(0, -t * 0.3, 0, t * 0.45);
  cloak.addColorStop(0, PALETTE.keeperCloak);
  cloak.addColorStop(1, PALETTE.keeperCloakDark);
  ctx.fillStyle = cloak;
  ctx.fill();
  // Gold trim and belt.
  ctx.strokeStyle = 'rgba(245,196,81,0.8)';
  ctx.lineWidth = Math.max(1.5, t * 0.045);
  ctx.beginPath();
  ctx.moveTo(-t * 0.24, t * 0.36);
  ctx.quadraticCurveTo(0, t * 0.27, t * 0.24, t * 0.36);
  ctx.stroke();
  ctx.fillStyle = '#6b4a1f';
  ctx.fillRect(-t * 0.2, t * 0.08, t * 0.4, t * 0.09);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(-t * 0.05, t * 0.08, t * 0.1, t * 0.09);
  // Hood and face.
  ctx.beginPath();
  ctx.arc(0, -t * 0.34, t * 0.27, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.keeperCloakDark;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(t * 0.04, -t * 0.32, t * 0.19, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.skin;
  ctx.fill();
  ctx.fillStyle = '#26304d';
  ctx.beginPath();
  ctx.arc(t * 0.1, -t * 0.34, t * 0.032, 0, Math.PI * 2);
  ctx.arc(t * 0.2, -t * 0.34, t * 0.032, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,70,40,0.8)';
  ctx.lineWidth = Math.max(1.2, t * 0.035);
  ctx.beginPath();
  ctx.arc(t * 0.14, -t * 0.24, t * 0.06, 0.15 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();
  // Scarf.
  ctx.fillStyle = PALETTE.gold;
  rr(ctx, -t * 0.18, -t * 0.16, t * 0.38, t * 0.11, t * 0.05);
  ctx.fill();
  // Arm reaching to the lantern, swinging as the keeper walks.
  const swing = player.moving ? Math.sin(player.walkCycle) * 0.35 : Math.sin(game.time * 1.8) * 0.08;
  ctx.save();
  ctx.translate(t * 0.2, -t * 0.02);
  ctx.rotate(0.5 + swing * 0.4);
  ctx.strokeStyle = PALETTE.keeperCloakDark;
  ctx.lineWidth = t * 0.13;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(t * 0.3, t * 0.12);
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  // The lantern itself, unflipped so its glow stays round.
  const lanternX = cx + player.face * t * 0.52;
  const lanternY = cy - bob + t * 0.12 + (player.moving ? Math.sin(player.walkCycle) * t * 0.05 : 0);
  drawLanternIcon(ctx, lanternX, lanternY, t * 0.34, Math.sin(game.time * 9) * 0.5 + 0.5);
}

function drawSentry(ctx, game, geo, sentry) {
  const t = geo.tile;
  const cx = geo.x + sentry.x * t;
  const cy = geo.y + sentry.y * t + Math.sin(game.time * 2.4 + sentry.phase) * t * 0.06;
  const chasing = sentry.state === 'chase';
  ctx.save();
  const aura = ctx.createRadialGradient(cx, cy, 0, cx, cy, t * 0.85);
  aura.addColorStop(0, chasing ? 'rgba(255,70,90,0.32)' : 'rgba(120,90,255,0.26)');
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, cy, t * 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(cx, geo.y + sentry.y * t + t * 0.4, t * 0.3, t * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  // Ragged cloak with a wavy hem.
  ctx.beginPath();
  ctx.moveTo(cx - t * 0.34, cy + t * 0.42);
  ctx.quadraticCurveTo(cx - t * 0.42, cy - t * 0.1, cx - t * 0.2, cy - t * 0.38);
  ctx.quadraticCurveTo(cx, cy - t * 0.58, cx + t * 0.2, cy - t * 0.38);
  ctx.quadraticCurveTo(cx + t * 0.42, cy - t * 0.1, cx + t * 0.34, cy + t * 0.42);
  for (let i = 0; i < 4; i += 1) {
    const fx = cx + t * 0.34 - (i + 0.5) * t * 0.17;
    const fy = cy + t * 0.42 + Math.sin(game.time * 6 + sentry.phase + i * 1.7) * t * 0.07;
    ctx.lineTo(fx, fy);
    ctx.lineTo(cx + t * 0.34 - (i + 1) * t * 0.17, cy + t * 0.42);
  }
  ctx.closePath();
  const body = ctx.createLinearGradient(cx, cy - t * 0.55, cx, cy + t * 0.45);
  body.addColorStop(0, '#2c2150');
  body.addColorStop(1, PALETTE.wraith);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = 'rgba(155,123,255,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Hood shadow and burning eyes.
  ctx.beginPath();
  ctx.ellipse(cx, cy - t * 0.28, t * 0.2, t * 0.23, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#0b0718';
  ctx.fill();
  const eyeColour = sentry.stun > 0 ? '#8b93a3' : chasing ? PALETTE.wraithEyeAngry : PALETTE.wraithEye;
  ctx.fillStyle = eyeColour;
  ctx.shadowColor = eyeColour;
  ctx.shadowBlur = chasing ? 12 : 8;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + side * t * 0.09 + sentry.face * t * 0.03, cy - t * 0.3, t * 0.045, t * 0.065, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  if (chasing) {
    ctx.strokeStyle = eyeColour;
    ctx.lineWidth = Math.max(1.6, t * 0.05);
    ctx.beginPath();
    ctx.moveTo(cx - t * 0.16, cy - t * 0.44);
    ctx.lineTo(cx - t * 0.03, cy - t * 0.37);
    ctx.moveTo(cx + t * 0.16, cy - t * 0.44);
    ctx.lineTo(cx + t * 0.03, cy - t * 0.37);
    ctx.stroke();
  }
  // Wispy claws.
  ctx.strokeStyle = 'rgba(155,123,255,0.7)';
  ctx.lineWidth = Math.max(1.6, t * 0.05);
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const reach = chasing ? t * 0.52 : t * 0.42;
    const wave = Math.sin(game.time * 5 + sentry.phase + side) * t * 0.05;
    ctx.beginPath();
    ctx.moveTo(cx + side * t * 0.3, cy + t * 0.02);
    ctx.quadraticCurveTo(cx + side * reach, cy + t * 0.1 + wave, cx + side * (reach + t * 0.08), cy + t * 0.24 + wave);
    ctx.stroke();
  }
  if (sentry.stun > 0) {
    for (let i = 0; i < 3; i += 1) {
      const angle = game.time * 4 + (i * Math.PI * 2) / 3;
      drawGemIcon(ctx, cx + Math.cos(angle) * t * 0.3, cy - t * 0.62 + Math.sin(angle) * t * 0.09, t * 0.2, PALETTE.gold);
    }
  }
  ctx.restore();
}

function drawDarkness(ctx, game, geo, alphaScale = 1) {
  const maze = game.maze;
  const oilRatio = game.oil / OIL.max;
  const radius = 2.1 + oilRatio * (PLAYER.lanternTiles - 2.1);
  const flicker = Math.sin(game.time * 9.3) * 0.06 + Math.sin(game.time * 23.7) * 0.03;
  ctx.save();
  rr(ctx, geo.x, geo.y, geo.width, geo.height, 10);
  ctx.clip();
  for (let y = 0; y < maze.tileRows; y += 1) {
    for (let x = 0; x < maze.tileCols; x += 1) {
      const dist = Math.hypot(x + 0.5 - game.player.x, y + 0.5 - game.player.y);
      const explored = game.explored[tileIndex(maze, x, y)] === 1;
      const maxAlpha = (explored ? 0.5 : 0.79) * alphaScale;
      const inner = radius * (0.62 + flicker);
      let alpha = 0;
      if (dist > inner) {
        alpha = Math.min(maxAlpha, ((dist - inner) / (radius * 0.85)) * maxAlpha);
      }
      if (alpha <= 0.01) continue;
      ctx.fillStyle = `rgba(4,7,20,${alpha.toFixed(3)})`;
      ctx.fillRect(geo.x + x * geo.tile - 0.5, geo.y + y * geo.tile - 0.5, geo.tile + 1, geo.tile + 1);
    }
  }
  // Warm lantern glow pooling around the keeper.
  const cx = geo.x + game.player.x * geo.tile;
  const cy = geo.y + game.player.y * geo.tile;
  const glowRadius = radius * geo.tile * 1.15;
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowRadius);
  glow.addColorStop(0, 'rgba(255,196,92,0.27)');
  glow.addColorStop(0.55, 'rgba(255,170,70,0.11)');
  glow.addColorStop(1, 'rgba(255,170,70,0)');
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = glow;
  ctx.fillRect(cx - glowRadius, cy - glowRadius, glowRadius * 2, glowRadius * 2);
  // Torch flames still prick the dark at a distance.
  for (const torch of maze.torches) {
    const tx = geo.x + (torch.x + 0.5) * geo.tile;
    const ty = geo.y + (torch.y + 0.5) * geo.tile;
    const flame = 0.75 + 0.25 * Math.sin(game.time * 11 + torch.x * 3.1 + torch.y * 1.7);
    const torchGlow = ctx.createRadialGradient(tx, ty, 0, tx, ty, geo.tile * 1.5);
    torchGlow.addColorStop(0, `rgba(255,170,70,${0.34 * flame})`);
    torchGlow.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = torchGlow;
    ctx.beginPath();
    ctx.arc(tx, ty, geo.tile * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  for (const torch of maze.torches) {
    const tx = geo.x + (torch.x + 0.5) * geo.tile;
    const ty = geo.y + (torch.y + 0.5) * geo.tile;
    const flame = 0.8 + 0.2 * Math.sin(game.time * 13 + torch.x * 2.3 + torch.y);
    ctx.fillStyle = '#5c3d08';
    ctx.fillRect(tx - 2, ty, 4, geo.tile * 0.34);
    ctx.beginPath();
    ctx.ellipse(tx, ty - geo.tile * 0.1, geo.tile * 0.11 * flame, geo.tile * 0.2 * flame, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffb347';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(tx, ty - geo.tile * 0.08, geo.tile * 0.055, geo.tile * 0.11 * flame, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3c4';
    ctx.fill();
  }
  ctx.restore();
}

function drawMaze(ctx, game, geo, screen) {
  const maze = game.maze;
  ctx.save();
  if (game.shake > 0) {
    const amount = game.shake * 9;
    ctx.translate(Math.sin(game.time * 71) * amount, Math.cos(game.time * 83) * amount * 0.7);
  }
  panel(ctx, geo.x - 8, geo.y - 8, geo.width + 16, geo.height + 16, '#101830', PALETTE.panelEdge);
  ctx.save();
  rr(ctx, geo.x, geo.y, geo.width, geo.height, 10);
  ctx.clip();
  for (let y = 0; y < maze.tileRows; y += 1) {
    for (let x = 0; x < maze.tileCols; x += 1) {
      const px = geo.x + x * geo.tile;
      const py = geo.y + y * geo.tile;
      if (isWall(maze, x, y)) drawWallTile(ctx, game, px, py, geo.tile, x, y);
      else drawFloorTile(ctx, px, py, geo.tile, x, y);
    }
  }
  // Entrance marker.
  const startX = geo.x + (maze.start.x + 0.5) * geo.tile;
  const startY = geo.y + (maze.start.y + 0.5) * geo.tile;
  ctx.strokeStyle = 'rgba(159,180,230,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(startX, startY, geo.tile * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  text(ctx, 'IN', startX, startY, { size: Math.max(9, geo.tile * 0.3), colour: 'rgba(190,205,245,0.75)', align: 'center', weight: 800 });

  drawExit(ctx, game, geo);

  // Click-path breadcrumb dots.
  if (game.path.length > 0) {
    ctx.fillStyle = 'rgba(245,196,81,0.75)';
    for (let i = 0; i < game.path.length; i += 1) {
      const point = game.path[i];
      ctx.beginPath();
      ctx.arc(geo.x + point.x * geo.tile, geo.y + point.y * geo.tile, Math.max(2, geo.tile * 0.09), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (game.pathTarget) {
    const tx = geo.x + game.pathTarget.x * geo.tile;
    const ty = geo.y + game.pathTarget.y * geo.tile;
    const pulse = 0.5 + 0.5 * Math.sin(game.time * 6);
    ctx.strokeStyle = `rgba(245,196,81,${0.55 + pulse * 0.4})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(tx, ty, geo.tile * (0.3 + pulse * 0.1), 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const pickup of game.pickups) {
    if (!pickup.taken) drawPickup(ctx, game, geo, pickup);
  }
  for (const sentry of game.sentries) drawSentry(ctx, game, geo, sentry);
  drawKeeper(ctx, game, geo);

  for (const particle of game.particles) {
    const alpha = Math.max(0, particle.life / particle.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(geo.x + particle.x * geo.tile, geo.y + particle.y * geo.tile,
      Math.max(1.4, particle.size * geo.tile), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // The title screen shows the labyrinth as a backdrop, so its dark is thinner.
  drawDarkness(ctx, game, geo, screen === SCREEN.TITLE ? 0.42 : 1);

  // Floating score text floats above the darkness.
  for (const floater of game.floaters) {
    ctx.globalAlpha = Math.min(1, floater.life * 1.6);
    text(ctx, floater.text, geo.x + floater.x * geo.tile, geo.y + floater.y * geo.tile, {
      size: Math.max(14, geo.tile * 0.52),
      colour: floater.colour,
      weight: 800,
      align: 'center',
    });
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

// -------------------------------------------------------------- sidebar ----

function drawMinimap(ctx, game, x, y, w) {
  const maze = game.maze;
  const cell = Math.min(w / maze.tileCols, 158 / maze.tileRows);
  const mapW = cell * maze.tileCols;
  const mapH = cell * maze.tileRows;
  const ox = x + (w - mapW) / 2;
  rr(ctx, ox - 6, y - 6, mapW + 12, mapH + 12, 10);
  ctx.fillStyle = '#0b1122';
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  for (let ty = 0; ty < maze.tileRows; ty += 1) {
    for (let tx = 0; tx < maze.tileCols; tx += 1) {
      if (!game.explored[tileIndex(maze, tx, ty)]) continue;
      ctx.fillStyle = isWall(maze, tx, ty) ? '#39466e' : '#8fa3d9';
      ctx.fillRect(ox + tx * cell, y + ty * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }
  const marker = (tileX, tileY, colour, r = 3.4) => {
    ctx.beginPath();
    ctx.arc(ox + (tileX + 0.5) * cell, y + (tileY + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,19,0.8)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  };
  if (game.explored[tileIndex(maze, maze.exit.x, maze.exit.y)]) {
    marker(maze.exit.x, maze.exit.y, game.keysHeld >= game.keysTotal ? PALETTE.teal : PALETTE.gold, 4.2);
  }
  for (const pickup of game.pickups) {
    if (pickup.taken || pickup.kind !== 'key') continue;
    const tx = Math.floor(pickup.x);
    const ty = Math.floor(pickup.y);
    if (game.explored[tileIndex(maze, tx, ty)]) marker(tx, ty, PALETTE.gold, 3);
  }
  const pulse = 3.6 + Math.sin(game.time * 5) * 0.8;
  marker(Math.floor(game.player.x), Math.floor(game.player.y), '#ffe9a8', pulse);
  return mapH + 12;
}

function objectiveRow(ctx, x, y, done, label, detail) {
  ctx.beginPath();
  ctx.arc(x + 9, y, 9, 0, Math.PI * 2);
  ctx.fillStyle = done ? PALETTE.teal : 'rgba(120,135,180,0.25)';
  ctx.fill();
  if (done) {
    ctx.strokeStyle = '#07332d';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 4.5, y);
    ctx.lineTo(x + 7.8, y + 3.4);
    ctx.lineTo(x + 13.5, y - 3.6);
    ctx.stroke();
  }
  text(ctx, label, x + 27, y, { size: 15.5, colour: done ? PALETTE.muted : PALETTE.text, weight: 650 });
  if (detail) text(ctx, detail, x + 244, y, { size: 15.5, colour: PALETTE.gold, weight: 800, align: 'right' });
}

function drawSidebar(ctx, game, best, muted) {
  const { x, y, width, height } = LAYOUT.sidebar;
  panel(ctx, x, y, width, height);
  const innerX = x + 16;
  const innerW = width - 32;
  let cursor = y + 24;

  text(ctx, 'MAP OF THE DARK', innerX, cursor, { size: 13, colour: PALETTE.faint, weight: 800, spacing: 2 });
  cursor += 16;
  cursor += drawMinimap(ctx, game, innerX, cursor, innerW) + 18;

  text(ctx, 'QUEST', innerX, cursor, { size: 13, colour: PALETTE.faint, weight: 800, spacing: 2 });
  cursor += 26;
  objectiveRow(ctx, innerX, cursor, game.keysHeld >= game.keysTotal, 'Find the brass keys', `${game.keysHeld}/${game.keysTotal}`);
  cursor += 30;
  objectiveRow(ctx, innerX, cursor, game.phase === 'clear', 'Reach the gate', game.keysHeld >= game.keysTotal ? 'OPEN' : 'LOCKED');
  cursor += 30;
  objectiveRow(ctx, innerX, cursor, game.gemsGot >= game.gemsTotal, 'Gather lost gems', `${game.gemsGot}/${game.gemsTotal}`);
  cursor += 38;

  // Lantern oil.
  drawLanternIcon(ctx, innerX + 10, cursor, 11, Math.sin(game.time * 9) * 0.5 + 0.5);
  text(ctx, 'Lantern oil', innerX + 30, cursor, { size: 15.5, weight: 650 });
  text(ctx, `${Math.round(game.oil)}%`, innerX + innerW, cursor, {
    size: 15.5,
    colour: game.oil <= OIL.lowMark ? PALETTE.ruby : PALETTE.gold,
    weight: 800,
    align: 'right',
  });
  cursor += 20;
  rr(ctx, innerX, cursor, innerW, 13, 7);
  ctx.fillStyle = '#0b1122';
  ctx.fill();
  const oilW = Math.max(0, (innerW - 4) * (game.oil / OIL.max));
  if (oilW > 4) {
    const gradient = ctx.createLinearGradient(innerX, 0, innerX + innerW, 0);
    gradient.addColorStop(0, '#c98f2b');
    gradient.addColorStop(1, game.oil <= OIL.lowMark ? '#ff5d5d' : '#ffd166');
    rr(ctx, innerX + 2, cursor + 2, oilW, 9, 5);
    ctx.fillStyle = gradient;
    ctx.fill();
  }
  cursor += 34;
  if (game.oil <= OIL.lowMark) {
    const blink = 0.55 + 0.45 * Math.sin(game.time * 6);
    ctx.globalAlpha = blink;
    text(ctx, 'Oil low — find a flask!', innerX, cursor, { size: 14, colour: PALETTE.ruby, weight: 750 });
    ctx.globalAlpha = 1;
    cursor += 24;
  }

  // Legend.
  text(ctx, 'IN THE DARK', innerX, cursor, { size: 13, colour: PALETTE.faint, weight: 800, spacing: 2 });
  cursor += 25;
  const legend = [
    ['key', 'Brass key opens the gate'],
    ['gem', 'Gem — chain them for bonus'],
    ['sentry', 'Sentry wraith — do not touch'],
  ];
  for (const [kind, label] of legend) {
    if (kind === 'key') drawKeyIcon(ctx, innerX + 11, cursor, 15);
    else if (kind === 'gem') drawGemIcon(ctx, innerX + 11, cursor, 17);
    else {
      ctx.beginPath();
      ctx.arc(innerX + 11, cursor, 8, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.wraith;
      ctx.fill();
      ctx.strokeStyle = PALETTE.wraithEdge;
      ctx.stroke();
      ctx.fillStyle = PALETTE.wraithEye;
      ctx.beginPath();
      ctx.arc(innerX + 8, cursor - 1, 1.8, 0, Math.PI * 2);
      ctx.arc(innerX + 14, cursor - 1, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    text(ctx, label, innerX + 30, cursor, { size: 14.5, colour: PALETTE.muted, weight: 550 });
    cursor += 27;
  }
  cursor += 8;
  text(ctx, 'WASD / arrows — move', innerX, cursor, { size: 14, colour: PALETTE.faint, weight: 600 });
  cursor += 23;
  text(ctx, 'Click / tap — walk there', innerX, cursor, { size: 14, colour: PALETTE.faint, weight: 600 });
  cursor += 23;
  text(ctx, `P pause · R restart · M ${muted ? 'unmute' : 'mute'}`, innerX, cursor, { size: 14, colour: PALETTE.faint, weight: 600 });

  text(ctx, `Best score  ${best.toLocaleString('en-US')}`, innerX, y + height - 22, {
    size: 14.5,
    colour: PALETTE.muted,
    weight: 700,
  });
}

// ------------------------------------------------------------------ HUD ----

function hudPill(ctx, x, y, w, draw) {
  rr(ctx, x, y, w, 40, 20);
  ctx.fillStyle = 'rgba(20,27,48,0.92)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  draw(x, y + 20);
  return x + w + 10;
}

function drawHud(ctx, game) {
  const y = 11;
  drawLanternIcon(ctx, 38, 32, 15, Math.sin(game.time * 9) * 0.5 + 0.5);
  text(ctx, 'LANTERN', 62, 24, { size: 17, weight: 850, spacing: 2.5 });
  text(ctx, 'LABYRINTH', 62, 44, { size: 17, weight: 850, spacing: 2.5, colour: PALETTE.gold });

  let x = 262;
  x = hudPill(ctx, x, y, 262, (px, cy) => {
    text(ctx, `LEVEL ${game.level}`, px + 18, cy, { size: 15, colour: PALETTE.teal, weight: 850, spacing: 1 });
    text(ctx, game.spec.name, px + 92, cy, { size: 15.5, weight: 650 });
  });
  x = hudPill(ctx, x, y, 148, (px, cy) => {
    const slots = Math.max(3, game.hearts);
    const startX = px + 74 - ((slots - 1) * 27) / 2;
    for (let i = 0; i < slots; i += 1) {
      drawHeart(ctx, startX + i * 27, cy + 1, 21, i < game.hearts);
    }
  });
  x = hudPill(ctx, x, y, 104, (px, cy) => {
    drawKeyIcon(ctx, px + 26, cy, 17);
    text(ctx, `${game.keysHeld} / ${game.keysTotal}`, px + 48, cy, { size: 17, weight: 800 });
  });
  x = hudPill(ctx, x, y, 104, (px, cy) => {
    drawGemIcon(ctx, px + 24, cy, 19);
    text(ctx, `${game.gemsGot} / ${game.gemsTotal}`, px + 44, cy, { size: 17, weight: 800 });
  });
  x = hudPill(ctx, x, y, 168, (px, cy) => {
    text(ctx, 'SCORE', px + 16, cy, { size: 12.5, colour: PALETTE.faint, weight: 850, spacing: 1.5 });
    text(ctx, game.score.toLocaleString('en-US'), px + 152, cy, { size: 19, colour: PALETTE.gold, weight: 850, align: 'right' });
  });
  const urgent = game.timeLeft < 20 && game.phase === 'playing';
  hudPill(ctx, x, y, 132, (px, cy) => {
    text(ctx, 'TIME', px + 16, cy, { size: 12.5, colour: PALETTE.faint, weight: 850, spacing: 1.5 });
    ctx.globalAlpha = urgent ? 0.55 + 0.45 * Math.sin(game.time * 8) : 1;
    text(ctx, formatTime(game.timeLeft), px + 116, cy, {
      size: 19,
      colour: urgent ? PALETTE.ruby : PALETTE.text,
      weight: 850,
      align: 'right',
    });
    ctx.globalAlpha = 1;
  });
}

function drawMessage(ctx, game, geo) {
  if (game.messageT <= 0 || !game.message) return;
  const alpha = Math.min(1, game.messageT / 0.45);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `700 19px ${FONT}`;
  const width = Math.min(geo.width - 40, ctx.measureText(game.message).width + 52);
  const x = geo.x + (geo.width - width) / 2;
  const y = geo.y + 14;
  rr(ctx, x, y, width, 42, 21);
  ctx.fillStyle = 'rgba(10,15,32,0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(245,196,81,0.55)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  text(ctx, game.message, geo.x + geo.width / 2, y + 21, { size: 19, weight: 700, align: 'center', colour: '#ffe9a8' });
  ctx.restore();
}

// -------------------------------------------------------------- overlays ----

function dimScene(ctx, alpha = 0.62) {
  ctx.fillStyle = `rgba(5,8,18,${alpha})`;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
}

function promptLine(ctx, value, cx, y, time) {
  const pulse = 0.72 + 0.28 * Math.sin(time * 3.4);
  ctx.globalAlpha = pulse;
  text(ctx, value, cx, y, { size: 20, colour: PALETTE.gold, weight: 800, align: 'center', spacing: 0.5 });
  ctx.globalAlpha = 1;
}

function statRow(ctx, cx, y, label, value) {
  text(ctx, label, cx - 170, y, { size: 17, colour: PALETTE.muted, weight: 600 });
  text(ctx, value, cx + 170, y, { size: 17, weight: 800, align: 'right' });
}

function drawTitle(ctx, game, best) {
  dimScene(ctx, 0.55);
  const w = 800;
  const h = 540;
  const x = (FIELD.width - w) / 2;
  const y = (FIELD.height - h) / 2;
  panel(ctx, x, y, w, h, 'rgba(16,22,42,0.96)', 'rgba(245,196,81,0.4)');
  const cx = FIELD.width / 2;
  drawLanternIcon(ctx, cx, y + 74, 30, Math.sin(game.time * 9) * 0.5 + 0.5);
  text(ctx, 'LANTERN LABYRINTH', cx, y + 146, {
    size: 54,
    weight: 700,
    align: 'center',
    font: FONT_DISPLAY,
    colour: '#ffe9a8',
    spacing: 3,
  });
  text(ctx, 'Five depths of stone and shadow. One small flame.', cx, y + 188, {
    size: 19,
    colour: PALETTE.muted,
    weight: 550,
    align: 'center',
  });

  const cards = [
    ['key', 'Find the keys', 'Brass keys hide in the\ndeep corridors.'],
    ['sentry', 'Dodge the sentries', 'Wraiths hunt by lantern-\nlight. Graze them for points.'],
    ['gate', 'Reach the Deep Gate', 'Unlock it, escape before\nthe bell tolls.'],
  ];
  cards.forEach(([kind, title, body], i) => {
    const cardX = x + 48 + i * 242;
    const cardY = y + 224;
    rr(ctx, cardX, cardY, 220, 142, 14);
    ctx.fillStyle = PALETTE.panelSoft;
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (kind === 'key') drawKeyIcon(ctx, cardX + 110, cardY + 38, 30);
    else if (kind === 'sentry') {
      ctx.beginPath();
      ctx.arc(cardX + 110, cardY + 38, 19, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.wraith;
      ctx.fill();
      ctx.strokeStyle = PALETTE.wraithEdge;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = PALETTE.wraithEye;
      ctx.beginPath();
      ctx.arc(cardX + 103, cardY + 36, 3.4, 0, Math.PI * 2);
      ctx.arc(cardX + 117, cardY + 36, 3.4, 0, Math.PI * 2);
      ctx.fill();
    } else drawGemIcon(ctx, cardX + 110, cardY + 38, 34, PALETTE.teal);
    text(ctx, title, cardX + 110, cardY + 78, { size: 17.5, weight: 800, align: 'center' });
    body.split('\n').forEach((line, lineIndex) => {
      text(ctx, line, cardX + 110, cardY + 104 + lineIndex * 21, {
        size: 14.5,
        colour: PALETTE.muted,
        weight: 550,
        align: 'center',
      });
    });
  });

  text(ctx, 'WASD / arrow keys to move · click or tap to walk there · P pause · M mute', cx, y + 404, {
    size: 16,
    colour: PALETTE.faint,
    weight: 600,
    align: 'center',
  });
  promptLine(ctx, 'Press ENTER or click to descend', cx, y + 452, game.time);
  if (best > 0) {
    text(ctx, `Best score ${best.toLocaleString('en-US')}`, cx, y + 492, {
      size: 15,
      colour: PALETTE.muted,
      weight: 650,
      align: 'center',
    });
  }
}

function drawPause(ctx, game) {
  dimScene(ctx, 0.6);
  const w = 440;
  const h = 300;
  const x = (FIELD.width - w) / 2;
  const y = (FIELD.height - h) / 2;
  panel(ctx, x, y, w, h, 'rgba(16,22,42,0.97)', PALETTE.panelEdge);
  const cx = FIELD.width / 2;
  drawLanternIcon(ctx, cx, y + 62, 22, 0.4);
  text(ctx, 'PAUSED', cx, y + 126, { size: 40, weight: 700, align: 'center', font: FONT_DISPLAY, spacing: 4, colour: '#ffe9a8' });
  text(ctx, 'The flame holds its breath.', cx, y + 164, { size: 16.5, colour: PALETTE.muted, weight: 550, align: 'center' });
  promptLine(ctx, 'P or ENTER to keep walking', cx, y + 216, game.time);
  text(ctx, 'R restarts the descent', cx, y + 254, { size: 15, colour: PALETTE.faint, weight: 600, align: 'center' });
}

function drawClear(ctx, game) {
  dimScene(ctx, 0.5);
  const w = 560;
  const h = 420;
  const x = (FIELD.width - w) / 2;
  const y = (FIELD.height - h) / 2;
  panel(ctx, x, y, w, h, 'rgba(16,22,42,0.97)', 'rgba(63,216,194,0.5)');
  const cx = FIELD.width / 2;
  drawGemIcon(ctx, cx, y + 58, 40, PALETTE.teal);
  text(ctx, 'LEVEL CLEAR', cx, y + 118, { size: 42, weight: 700, align: 'center', font: FONT_DISPLAY, spacing: 3, colour: '#b8fff2' });
  text(ctx, `${game.spec.name} — escaped with ${formatTime(game.timeLeft)} to spare`, cx, y + 156, {
    size: 16.5,
    colour: PALETTE.muted,
    weight: 550,
    align: 'center',
  });
  statRow(ctx, cx, y + 202, 'Clear + time bonus', `+${game.lastBonus.toLocaleString('en-US')}`);
  statRow(ctx, cx, y + 238, 'Gems gathered', `${game.gemsGot} / ${game.gemsTotal}`);
  statRow(ctx, cx, y + 274, 'Score', game.score.toLocaleString('en-US'));
  promptLine(ctx, `ENTER — descend to level ${game.level + 1}`, cx, y + 336, game.time);
  text(ctx, 'A heart is restored as you descend.', cx, y + 374, {
    size: 15,
    colour: PALETTE.faint,
    weight: 600,
    align: 'center',
  });
}

function drawOver(ctx, game, best) {
  dimScene(ctx, 0.68);
  const w = 560;
  const h = 460;
  const x = (FIELD.width - w) / 2;
  const y = (FIELD.height - h) / 2;
  panel(ctx, x, y, w, h, 'rgba(16,22,42,0.97)', 'rgba(255,93,115,0.45)');
  const cx = FIELD.width / 2;
  drawLanternIcon(ctx, cx, y + 62, 24, 0);
  text(ctx, 'THE LANTERN GOES OUT', cx, y + 128, {
    size: 36,
    weight: 700,
    align: 'center',
    font: FONT_DISPLAY,
    spacing: 2,
    colour: '#ffc2cb',
  });
  text(ctx, `The dark keeps level ${game.level} — ${game.spec.name}.`, cx, y + 166, {
    size: 16.5,
    colour: PALETTE.muted,
    weight: 550,
    align: 'center',
  });
  statRow(ctx, cx, y + 214, 'Final score', game.score.toLocaleString('en-US'));
  statRow(ctx, cx, y + 250, 'Best score', best.toLocaleString('en-US'));
  statRow(ctx, cx, y + 286, 'Levels cleared', String(game.stats.levelsCleared));
  statRow(ctx, cx, y + 322, 'Gems · keys · grazes', `${game.stats.gems} · ${game.stats.keys} · ${game.stats.grazes}`);
  promptLine(ctx, 'ENTER or R — light it again', cx, y + 386, game.time);
}

function drawVictory(ctx, game, best) {
  dimScene(ctx, 0.52);
  const w = 600;
  const h = 470;
  const x = (FIELD.width - w) / 2;
  const y = (FIELD.height - h) / 2;
  panel(ctx, x, y, w, h, 'rgba(16,22,42,0.97)', 'rgba(245,196,81,0.6)');
  const cx = FIELD.width / 2;
  drawLanternIcon(ctx, cx, y + 64, 28, Math.sin(game.time * 9) * 0.5 + 0.5);
  text(ctx, 'THE DEEP GATE OPENS', cx, y + 132, {
    size: 38,
    weight: 700,
    align: 'center',
    font: FONT_DISPLAY,
    spacing: 2,
    colour: '#ffe9a8',
  });
  text(ctx, 'Five depths crossed, and the flame never died.', cx, y + 170, {
    size: 17,
    colour: PALETTE.muted,
    weight: 550,
    align: 'center',
  });
  statRow(ctx, cx, y + 218, 'Score', game.score.toLocaleString('en-US'));
  statRow(ctx, cx, y + 254, 'Best score', best.toLocaleString('en-US'));
  statRow(ctx, cx, y + 290, 'Gems · keys · grazes', `${game.stats.gems} · ${game.stats.keys} · ${game.stats.grazes}`);
  promptLine(ctx, 'ENTER — keep descending (endless)', cx, y + 352, game.time);
  text(ctx, 'R starts a fresh descent.', cx, y + 392, { size: 15, colour: PALETTE.faint, weight: 600, align: 'center' });
}

// ----------------------------------------------------------------- root ----

function drawBackdrop(ctx, game) {
  const gradient = ctx.createRadialGradient(
    FIELD.width * 0.42, FIELD.height * 0.42, 80,
    FIELD.width * 0.5, FIELD.height * 0.55, FIELD.width * 0.75,
  );
  gradient.addColorStop(0, '#141d38');
  gradient.addColorStop(0.6, PALETTE.backdrop);
  gradient.addColorStop(1, PALETTE.backdropEdge);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Drifting motes of dust in the dark beyond the walls.
  for (let i = 0; i < 46; i += 1) {
    const baseX = tileNoise(i, 7, 1) * FIELD.width;
    const baseY = tileNoise(i, 13, 2) * FIELD.height;
    const driftX = Math.sin(game.time * 0.24 + i * 1.7) * 16;
    const driftY = Math.cos(game.time * 0.18 + i * 2.3) * 10;
    ctx.globalAlpha = 0.1 + 0.14 * (0.5 + 0.5 * Math.sin(game.time * 0.9 + i * 2.9));
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(baseX + driftX, baseY + driftY, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function draw(ctx, game, screen, best = 0, muted = false) {
  drawBackdrop(ctx, game);
  drawHud(ctx, game);
  const geo = mazeGeometry(game);
  drawMaze(ctx, game, geo, screen);
  drawSidebar(ctx, game, best, muted);
  if (screen === SCREEN.PLAY) drawMessage(ctx, game, geo);
  if (game.flash > 0) {
    ctx.fillStyle = `rgba(255,60,80,${(game.flash * 0.32).toFixed(3)})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }
  if (screen === SCREEN.TITLE) drawTitle(ctx, game, best);
  else if (screen === SCREEN.PAUSE) drawPause(ctx, game);
  else if (screen === SCREEN.CLEAR) drawClear(ctx, game);
  else if (screen === SCREEN.OVER) drawOver(ctx, game, best);
  else if (screen === SCREEN.VICTORY) drawVictory(ctx, game, best);
}
