// main.js — boot and the fixed-step loop. Reads ?seed=, ?shot= and
// ?autoplay= from the URL, builds the world, and runs it at 60 Hz.
// Autoplay (for the soak test and for spectators) lets the AI drive both
// teams and starts the match on its own. window.__game exposes the live
// world so an automated test can assert the match really plays.

import { VIEW } from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createWorld, updateWorld } from './world.js';
import { render } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seed = params.get('seed') ?? 'cage-kings';
const shot = params.get('shot') ?? '';
const autoplay = params.get('autoplay') === '1';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const input = createInput(canvas);
const audio = createAudio();
const world = createWorld(seed, { autoplay });
window.__game = { world, input, audio, params };

if (shot) {
  stageShot(world, audio, shot);
} else if (autoplay) {
  // Demo mode: kick off without waiting for a key press.
  world.state = 'kickoff';
  world.stateTimer = 0.5;
  world.message = 'KICK OFF';
}

const STEP = 1 / 60;
let last = performance.now();
let acc = 0;

function frame(now) {
  const elapsed = Math.min(0.25, (now - last) / 1000);
  last = now;
  acc += elapsed;
  while (acc >= STEP) {
    updateWorld(world, input, audio, STEP);
    input.endFrame();
    acc -= STEP;
  }
  render(ctx, world, now / 1000);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
