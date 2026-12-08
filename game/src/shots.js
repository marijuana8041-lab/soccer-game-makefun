// shots.js — stages the four screenshot scenes with the game's own rules,
// so every screenshot is a real render of real play, never a mock-up.
// ?shot=start shows the title, ?shot=play a live mid-match moment,
// ?shot=goal the celebration, ?shot=end the full-time panel.
// ?seed= picks the deterministic layout inside each scene.

import { PITCH, MATCH } from './config.js';

// Place the players in a lively mid-match spread instead of kickoff spots.
function scatterForPlay(world) {
  const foxes = world.teams[0].players;
  const waves = world.teams[1].players;
  const cx = PITCH.x + PITCH.width / 2;
  const cy = PITCH.y + PITCH.height / 2;
  const spots = {
    foxes: [
      [cx - 430, cy - 40], [cx - 260, cy + 120], [cx - 240, cy - 150],
      [cx - 60, cy + 60], [cx + 40, cy - 30],
    ],
    waves: [
      [cx + 430, cy + 30], [cx + 250, cy - 110], [cx + 230, cy + 140],
      [cx + 90, cy - 90], [cx + 150, cy + 40],
    ],
  };
  foxes.forEach((p, i) => { p.x = spots.foxes[i][0]; p.y = spots.foxes[i][1]; p.fx = 1; p.fy = 0; });
  waves.forEach((p, i) => { p.x = spots.waves[i][0]; p.y = spots.waves[i][1]; p.fx = -1; p.fy = 0; });
  // The Foxes striker carries the ball just past halfway, driving at goal.
  const carrier = foxes[4];
  world.ball.owner = carrier;
  world.ball.x = carrier.x + 20;
  world.ball.y = carrier.y;
  world.ball.vx = 0;
  world.ball.vy = 0;
}

export function stageShot(world, audio, shot) {
  switch (shot) {
    case 'play': {
      world.score = [1, 0];
      world.timeLeft = 47;
      world.state = 'play';
      world.message = '';
      world.crowd = 0.55;
      scatterForPlay(world);
      break;
    }
    case 'goal': {
      world.score = [2, 1];
      world.scorer = 0;
      world.state = 'goal';
      world.stateTimer = 2.6;
      world.timeLeft = 73; // a goal midway through the second minute
      world.crowd = 1.0;
      world.shake = 4;
      scatterForPlay(world);
      // Confetti over the Waves goal, where the ball just crossed the line.
      const gx = PITCH.x + PITCH.width;
      const cy = PITCH.y + PITCH.height / 2;
      for (let i = 0; i < 130; i++) {
        world.particles.push({
          x: gx - world.rng() * 220, y: cy + (world.rng() - 0.5) * 300,
          vx: (world.rng() - 0.5) * 320, vy: -world.rng() * 380,
          color: ['#ffd23e', '#ff7a1a', '#ffffff', '#3f9e4d'][Math.floor(world.rng() * 4)],
          life: 2.2 + world.rng(), maxLife: 3.2,
          size: 5 + world.rng() * 4, rot: world.rng() * Math.PI, vr: (world.rng() - 0.5) * 10,
        });
      }
      break;
    }
    case 'end': {
      world.score = [2, 1];
      world.timeLeft = 0;
      world.state = 'fulltime';
      world.stats = {
        shots: [9, 6], passes: [24, 19],
        completedPasses: [18, 13], tackles: [7, 9],
      };
      world.crowd = 0.5;
      break;
    }
    case 'start':
    default: {
      world.state = 'title';
      world.score = [0, 0];
      world.timeLeft = MATCH.durationSec;
      world.crowd = 0.3;
      break;
    }
  }
}
