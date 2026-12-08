// physics.js — how bodies move: player acceleration and friction, ball
// roll and bounce off the cage fence, goal-mouth detection, and the soft
// push that keeps players from standing inside each other. Pure functions
// over plain objects; no rendering, no decisions.

import { PITCH, GOAL, BALL_RADIUS, BALL } from './config.js';
import { clamp } from './random.js';

export function goalMouth(teamAttackDir) {
  // The goal the team with this attack direction shoots at.
  const cx = PITCH.x + PITCH.width / 2;
  const cy = PITCH.y + PITCH.height / 2;
  const gx = teamAttackDir > 0 ? PITCH.x + PITCH.width : PITCH.x;
  return { x: gx, yTop: cy - GOAL.mouth / 2, yBottom: cy + GOAL.mouth / 2, cy };
}

export function movePlayer(player, dt) {
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  const damp = Math.exp(-6.5 * dt);
  player.vx *= damp;
  player.vy *= damp;
  player.x = clamp(player.x, PITCH.x + 14, PITCH.x + PITCH.width - 14);
  player.y = clamp(player.y, PITCH.y + 14, PITCH.y + PITCH.height - 14);
}

// Accelerate a player toward a desired velocity (walk / sprint / dribble).
export function steerPlayer(player, tx, ty, speed, dt) {
  const ACCEL = 2400;
  player.vx += tx * ACCEL * dt;
  player.vy += ty * ACCEL * dt;
  const sp = Math.hypot(player.vx, player.vy);
  if (sp > speed) {
    player.vx = (player.vx / sp) * speed;
    player.vy = (player.vy / sp) * speed;
  }
}

export function moveBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const damp = Math.exp(-BALL.friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  const sp = Math.hypot(ball.vx, ball.vy);
  if (sp > BALL.maxSpeed) {
    ball.vx = (ball.vx / sp) * BALL.maxSpeed;
    ball.vy = (ball.vy / sp) * BALL.maxSpeed;
  }
  // The ball's lift (a shot rising) decays back to the grass.
  ball.lift = Math.max(0, (ball.lift ?? 0) - dt * 1.4);
}

// Bounce the ball off the cage fence. Returns 'goal-foxes' / 'goal-waves'
// when the ball crosses a goal line inside the mouth, else null.
export function bounceBall(ball) {
  const left = PITCH.x;
  const right = PITCH.x + PITCH.width;
  const top = PITCH.y;
  const bottom = PITCH.y + PITCH.height;
  const cy = PITCH.y + PITCH.height / 2;
  const inMouth = ball.y > cy - GOAL.mouth / 2 && ball.y < cy + GOAL.mouth / 2;

  if (ball.x - BALL_RADIUS < left) {
    if (inMouth && ball.vx < 0) return 'goal-waves'; // Waves shoot left
    ball.x = left + BALL_RADIUS;
    ball.vx = Math.abs(ball.vx) * BALL.bounce;
  }
  if (ball.x + BALL_RADIUS > right) {
    if (inMouth && ball.vx > 0) return 'goal-foxes'; // Foxes shoot right
    ball.x = right - BALL_RADIUS;
    ball.vx = -Math.abs(ball.vx) * BALL.bounce;
  }
  if (ball.y - BALL_RADIUS < top) {
    ball.y = top + BALL_RADIUS;
    ball.vy = Math.abs(ball.vy) * BALL.bounce;
  }
  if (ball.y + BALL_RADIUS > bottom) {
    ball.y = bottom - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * BALL.bounce;
  }
  return null;
}

// Keep players apart with a soft push; goalkeepers may overlap the line.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 26;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

// Kick the ball from a point toward a target at a given speed.
export function kickToward(ball, fromX, fromY, toX, toY, speed, lift = 0) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const d = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.lift = lift;
  ball.lastTouch = null;
}
