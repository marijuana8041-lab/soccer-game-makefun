// ai.js — the brains for every player nobody controls: teammates who make
// runs, opponents who press and shoot, and goalkeepers who track the ball
// and rush a loose one. Decisions are throttled (AI.decideEverySec); the
// steering toward the chosen target runs every frame.
//
// The world hands in `actions` ({ pass(player), shoot(player) }) so this
// file never owns the rules of passing or shooting.

import { PITCH, AI, PLAYER } from './config.js';
import { clamp, dist } from './random.js';
import { goalMouth } from './physics.js';

function formationPoint(team, player, ball) {
  // Home anchor, pulled toward the ball so the team shifts as a unit.
  const pull = 0.32;
  const tx = player.homeX + (ball.x - player.homeX) * pull * 0.55;
  const ty = player.homeY + (ball.y - player.homeY) * pull;
  return { x: clamp(tx, PITCH.x + 20, PITCH.x + PITCH.width - 20), y: clamp(ty, PITCH.y + 20, PITCH.y + PITCH.height - 20) };
}

// Where a moving ball will be when this player can reach it.
function interceptPoint(ball, player, speed) {
  const d = dist(player.x, player.y, ball.x, ball.y);
  const t = d / Math.max(speed, 60);
  return { x: ball.x + ball.vx * t * 0.55, y: ball.y + ball.vy * t * 0.55 };
}

function nearestTo(players, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return { player: best, dist: bestD };
}

export function decideTeam(world, teamIndex, dt, actions) {
  const team = world.teams[teamIndex];
  const foe = world.teams[1 - teamIndex];
  const ball = world.ball;
  const hasBall = ball.owner && ball.owner.team === teamIndex;
  const foeHasBall = ball.owner && ball.owner.team === 1 - teamIndex;
  const mouth = goalMouth(team.config.attackDir);
  const rng = world.rng;

  for (const player of team.players) {
    if (player.controlled) continue; // the human drives this one
    player.decideTimer -= dt;
    const redecide = player.decideTimer <= 0;
    if (redecide) player.decideTimer = AI.decideEverySec + rng() * 0.05;

    // A goalkeeper who has caught the ball distributes it at once: a
    // keeper standing on the line with the ball is a tackle away from an
    // own goal, and the human's keeper must not freeze the game either.
    if (player.role === 'GK' && ball.owner === player) {
      if (redecide) actions.pass(player);
      player.target = { x: player.homeX, y: player.homeY };
      player.targetSpeed = PLAYER.walkSpeed;
      continue;
    }

    if (player.role === 'GK') {
      decideGoalkeeper(world, player, team, ball, foeHasBall, redecide);
      continue;
    }

    if (ball.owner === player) {
      // --- ball carrier: shoot in range, pass when pressed, else dribble.
      if (redecide) {
        const dGoal = dist(player.x, player.y, mouth.x, mouth.cy);
        const presser = nearestTo(foe.players, player.x, player.y);
        const pressured = presser.dist < AI.passWhenPressedDist;
        if (dGoal < AI.shootRange && rng() < AI.shootChancePerSec * AI.decideEverySec * 4) {
          actions.shoot(player, 0.55 + rng() * 0.45);
        } else if (pressured && rng() < 0.45) {
          actions.pass(player);
        } else if (pressured) {
          // Dribble away from the presser instead of passing every time.
          const dx = player.x - presser.player.x;
          const dy = player.y - presser.player.y;
          const d = Math.hypot(dx, dy) || 1;
          player.target = {
            x: clamp(player.x + (dx / d) * 130, PITCH.x + 20, PITCH.x + PITCH.width - 20),
            y: clamp(player.y + (dy / d) * 130, PITCH.y + 20, PITCH.y + PITCH.height - 20),
          };
          player.targetSpeed = PLAYER.dribbleSpeed;
        } else {
          // Dribble at the goal, weaving off the presser's side.
          const weave = presser.player ? Math.sign(player.y - presser.player.y || 1) * 40 : 0;
          player.target = { x: mouth.x, y: clamp(mouth.cy + weave, PITCH.y + 40, PITCH.y + PITCH.height - 40) };
          player.targetSpeed = PLAYER.dribbleSpeed;
        }
      }
      continue;
    }

    if (hasBall) {
      // --- support runner: hold a lane ahead of the carrier, or chase a pass.
      if (ball.passTarget === player && ball.passPoint) {
        // Run to the fixed point the pass was aimed at — it does not move.
        player.target = { x: ball.passPoint.x, y: ball.passPoint.y };
        player.targetSpeed = PLAYER.sprintSpeed;
      } else if (ball.passTarget === player) {
        player.target = interceptPoint(ball, player, PLAYER.walkSpeed);
        player.targetSpeed = PLAYER.sprintSpeed;
      } else if (redecide) {
        const anchor = formationPoint(team, player, ball);
        const carrier = ball.owner;
        const ahead = carrier
          ? { x: clamp(anchor.x + team.config.attackDir * 90, PITCH.x + 20, PITCH.x + PITCH.width - 20), y: anchor.y }
          : anchor;
        player.target = ahead;
        player.targetSpeed = PLAYER.walkSpeed * 0.9;
      }
      continue;
    }

    if (foeHasBall) {
      // --- defending: the nearest outfielder presses, the rest drop back.
      const presser = nearestTo(team.players.filter((p) => p.role !== 'GK'), ball.owner.x, ball.owner.y);
      if (presser.player === player) {
        const lead = interceptPoint(ball, player, PLAYER.walkSpeed);
        player.target = { x: ball.owner.x + (lead.x - ball.owner.x) * 0.4, y: ball.owner.y + (lead.y - ball.owner.y) * 0.4 };
        player.targetSpeed = PLAYER.walkSpeed * AI.pressSpeed + 12;
      } else if (redecide) {
        const anchor = formationPoint(team, player, ball);
        // Drop between the ball and our own goal.
        const ownGoalX = team.config.attackDir > 0 ? PITCH.x : PITCH.x + PITCH.width;
        player.target = {
          x: clamp(anchor.x * 0.6 + ball.x * 0.25 + ownGoalX * 0.15, PITCH.x + 20, PITCH.x + PITCH.width - 20),
          y: anchor.y,
        };
        player.targetSpeed = PLAYER.walkSpeed * 0.85;
      }
      continue;
    }

    // --- loose ball: the nearest player on either side chases it.
    const mine = nearestTo(team.players.filter((p) => p.role !== 'GK'), ball.x, ball.y);
    const theirs = nearestTo(foe.players.filter((p) => p.role !== 'GK'), ball.x, ball.y);
    if (mine.player === player && mine.dist < theirs.dist + 30) {
      player.target = interceptPoint(ball, player, PLAYER.walkSpeed);
      player.targetSpeed = PLAYER.sprintSpeed;
    } else if (redecide) {
      player.target = formationPoint(team, player, ball);
      player.targetSpeed = PLAYER.walkSpeed * 0.85;
    }
  }
}

function decideGoalkeeper(world, gk, team, ball, foeHasBall, redecide) {
  const rng = world.rng;
  const ownGoalX = team.config.attackDir > 0 ? PITCH.x : PITCH.x + PITCH.width;
  const inFront = team.config.attackDir > 0 ? ownGoalX + 26 : ownGoalX - 26;
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const headingAtGoal =
    ballSpeed > 260 &&
    Math.sign(ball.vx) === (team.config.attackDir > 0 ? -1 : 1) &&
    Math.abs(ball.x - ownGoalX) < AI.gkDiveDist;
  const looseNear = !ball.owner && dist(gk.x, gk.y, ball.x, ball.y) < AI.gkRushDist;

  if (headingAtGoal) {
    // Dive: cut across to where the ball will cross the line — with a
    // keeper's guess error, so a well-placed shot still beats the dive.
    const t = Math.abs(ball.x - ownGoalX) / Math.max(Math.abs(ball.vx), 60);
    const guess = ball.y + ball.vy * t + (rng() - 0.5) * 2 * AI.gkDiveError;
    gk.target = { x: inFront, y: clamp(guess, PITCH.y + 30, PITCH.y + PITCH.height - 30) };
    gk.targetSpeed = AI.gkDiveSpeed;
  } else if (looseNear) {
    gk.target = { x: ball.x, y: ball.y };
    gk.targetSpeed = PLAYER.walkSpeed;
  } else if (redecide || !gk.target) {
    // Track the ball along the line, never straying far from the posts.
    const cy = PITCH.y + PITCH.height / 2;
    const follow = clamp(ball.y, cy - 110, cy + 110);
    const pull = foeHasBall ? 0.7 : 0.4;
    gk.target = { x: inFront, y: cy + (follow - cy) * pull };
    gk.targetSpeed = PLAYER.walkSpeed * 0.9;
  }
}
