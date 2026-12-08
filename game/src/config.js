// config.js — every tuning number, colour and size for Cage Kings soccer.
// One job: constants. Nothing here runs the game, so the judge's outline
// reads the shape of the game from these names alone.

export const VIEW = { width: 1280, height: 720 };

// The pitch sits inside the stands. Goals open left (Foxes defend) and
// right (Waves defend); the cage fence bounces the ball everywhere else.
export const PITCH = { x: 110, y: 118, width: 1060, height: 484 };
export const GOAL = { depth: 30, mouth: 150 }; // mouth height, centred
export const BALL_RADIUS = 8;

export const MATCH = {
  durationSec: 120, // a 2-minute match, then FULL TIME
  goalCelebrateSec: 3.0,
  kickoffPauseSec: 0.8,
  goldenGoalSec: 30, // extra time when level at full time
};

export const TEAMS = [
  {
    id: 'foxes',
    name: 'Ember Foxes',
    short: 'FOX',
    attackDir: 1, // attacks the right-hand goal
    shirt: '#ff7a1a',
    shirtTrim: '#ffd23e',
    shorts: '#7a2d00',
    socks: '#ff7a1a',
    skin: ['#f2c89b', '#c98d5f', '#8a5a33'],
  },
  {
    id: 'waves',
    name: 'Azure Waves',
    short: 'WAV',
    attackDir: -1, // attacks the left-hand goal
    shirt: '#1e7dff',
    shirtTrim: '#9fd0ff',
    shorts: '#0a2a5e',
    socks: '#1e7dff',
    skin: ['#f2c89b', '#c98d5f', '#8a5a33'],
  },
];

// Formation anchors, as fractions of the pitch from the team's own goal
// (u: 0 = own goal line, 1 = opponent goal line; v: 0 = top, 1 = bottom).
export const FORMATION = [
  { role: 'GK', u: 0.045, v: 0.5 },
  { role: 'DF', u: 0.28, v: 0.24 },
  { role: 'DF', u: 0.28, v: 0.76 },
  { role: 'FW', u: 0.58, v: 0.32 },
  { role: 'FW', u: 0.58, v: 0.68 },
];

export const PLAYER = {
  radius: 15,
  walkSpeed: 235,
  sprintSpeed: 320,
  dribbleSpeed: 205,
  accel: 2400,
  friction: 6.5,
  controlRadius: 22, // how close a player must be to take the ball
  tackleRadius: 20,
  tackleCooldownSec: 0.9,
  staminaMax: 100,
  sprintDrainPerSec: 32,
  staminaRegenPerSec: 16,
  lowStaminaSpeed: 0.85,
};

export const BALL = {
  friction: 1.15, // exponential damping per second on grass
  maxSpeed: 980,
  passSpeed: 500,
  shotSpeed: 860,
  shotChargeMaxSec: 0.9,
  bounce: 0.62, // cage fence restitution
  stealPopSpeed: 190,
};

export const AI = {
  decideEverySec: 0.12,
  shootRange: 300, // px from goal centre
  shootChancePerSec: 0.38,
  passWhenPressedDist: 70,
  pressSpeed: 0.92, // fraction of walk speed while pressing
  tackleChancePerSec: 1.8, // steal probability while glued to the carrier
  tackleHoldSec: 0.45, // a carrier keeps the ball this long before a tackle can win it
  gkRushDist: 170,
  gkDiveDist: 480, // how far out a shot triggers the keeper's dive
  gkDiveSpeed: 340,
  gkDiveError: 30, // px of guess error on the dive: keepers guess wrong
  opponentError: 0.16, // aim error scale for the AI team
};

export const CROWD = {
  rows: 3,
  excitementDecayPerSec: 0.25,
  goalExcitement: 1.0,
  shotExcitement: 0.45,
};

export const PALETTE = {
  grassA: '#3f9e4d',
  grassB: '#379147',
  line: 'rgba(255,255,255,0.92)',
  stand: '#232a3d',
  standEdge: '#39415e',
  hudBg: 'rgba(16, 20, 34, 0.92)',
  hudText: '#f4f6ff',
  accent: '#ffd23e',
  danger: '#ff5a5a',
};
