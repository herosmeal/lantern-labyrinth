// Lantern Labyrinth — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical canvas; the renderer scales it
// to the window, so no rule depends on the actual screen size.

export const FIELD = { width: 1280, height: 720 };

/** Fixed simulation step: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** Layout regions inside the logical canvas. */
export const LAYOUT = {
  hudHeight: 62,
  maze: { x: 18, y: 78, width: 952, height: 624 },
  sidebar: { x: 986, y: 78, width: 276, height: 624 },
};

export const PLAYER = {
  radius: 0.30,          // in tile units
  speed: 5.1,            // tiles per second
  invulnerable: 2.0,     // seconds of grace after a sentry touch
  lanternTiles: 5.6,     // full-bright radius around the keeper
};

export const SENTRY = {
  radius: 0.32,
  patrolSpeed: 2.35,
  chaseSpeed: 3.55,
  sightTiles: 6.5,       // BFS distance at which a sentry gives chase
  touchTiles: 0.62,
};

export const OIL = {
  max: 100,
  drainPerSecond: 0.85,  // a full lantern lasts about two minutes
  flaskRefill: 45,
  lowMark: 25,
};

export const SCORE = {
  gem: 50,
  key: 150,
  oil: 25,
  heart: 100,
  levelClear: 500,
  perSecondLeft: 10,
  sentryGraze: 15,       // slipping past a chasing sentry, once per chase
};

/**
 * Five hand-tuned depths. Past the fifth the labyrinth keeps growing a
 * little each level (endless mode) until the keeper falls.
 */
export const LEVELS = [
  { name: 'The Threshold',    cols: 12, rows: 8,  keys: 1, gems: 8,  sentries: 1, seconds: 110 },
  { name: 'Moss and Mortar',  cols: 13, rows: 9,  keys: 2, gems: 10, sentries: 2, seconds: 140 },
  { name: 'The Drowned Stair',cols: 14, rows: 9,  keys: 2, gems: 12, sentries: 3, seconds: 160 },
  { name: 'Hall of Echoes',   cols: 15, rows: 10, keys: 3, gems: 14, sentries: 3, seconds: 190 },
  { name: 'The Deep Gate',    cols: 16, rows: 11, keys: 3, gems: 16, sentries: 4, seconds: 220 },
];

export function levelSpec(level) {
  if (level <= LEVELS.length) return LEVELS[level - 1];
  const extra = level - LEVELS.length;
  return {
    name: `Below the Deep Gate ${extra}`,
    cols: Math.min(19, 16 + extra),
    rows: Math.min(12, 11 + Math.floor(extra / 2)),
    keys: 3,
    gems: 16 + extra,
    sentries: Math.min(6, 4 + Math.floor(extra / 2)),
    seconds: 220 + extra * 15,
  };
}

export const PALETTE = {
  backdrop: '#0a0e1a',
  backdropEdge: '#060913',
  panel: '#141b30',
  panelEdge: '#2a3557',
  panelSoft: '#1a2240',
  text: '#f3ecd9',
  muted: '#9aa5c4',
  faint: '#66739c',
  gold: '#f5c451',
  goldDeep: '#c98f2b',
  amber: '#ffb347',
  teal: '#3fd8c2',
  ruby: '#ff5d73',
  violet: '#9b7bff',
  floorA: '#28335a',
  floorB: '#252f52',
  floorEdge: '#171e33',
  wallTop: '#55648e',
  wallFace: '#333f63',
  wallShade: '#232c47',
  moss: '#3f7d5a',
  keeperCloak: '#2e8f86',
  keeperCloakDark: '#1f655f',
  skin: '#f2c9a0',
  wraith: '#1b1430',
  wraithEdge: '#4b3a7d',
  wraithEye: '#ffcf5c',
  wraithEyeAngry: '#ff5d5d',
};

export const FONT = '"Avenir Next", "Segoe UI", system-ui, -apple-system, sans-serif';
export const FONT_DISPLAY = 'Georgia, "Times New Roman", serif';

export const BEST_KEY = 'lantern-labyrinth.best';
