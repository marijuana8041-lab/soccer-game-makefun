// world.js — the match itself: teams and players, kickoff, possession,
// tackling, passing and shooting, the clock, goals, golden goal, stats,
// crowd excitement and confetti. It owns the rules; render.js only draws
// what this file decides, and ai.js only picks targets.

import { PITCH, GOAL, MATCH, TEAMS, FORMATION, PLAYER, BALL, AI, CROWD } from './config.js';
import { makeRng, hashSeed, clamp, dist, range, pick } from './random.js';
import { movePlayer, moveBall, bounceBall, separatePlayers, steerPlayer, kickToward, goalMouth } from './physics.js';
import { decideTeam } from './ai.js';

const CONFETTI_COLORS = ['#ffd23e', '#ff7a1a', '#1e7dff', '#ffffff', '#3f9e4d', '#ff5a5a'];

export function createWorld(seedText = 'cage-kings', opts = {}) {
  const rng = makeRng(hashSeed(seedText));
  const world = {
    rng,
    seedText,
    autoplay: !!opts.autoplay,
    state: 'title',
    stateTimer: 0,
    timeLeft: MATCH.durationSec,
    goldenGoal: false,
    extraTime: false,
    score: [0, 0],
    teams: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0, lift: 0, owner: null, passTarget: null, passPoint: null, holdTime: 0, lastTouch: -1 },
    controlled: null,
    stats: { shots: [0, 0], passes: [0, 0], completedPasses: [0, 0], tackles: [0, 0] },
    crowd: 0.25,
    shake: 0,
    particles: [],
    scorer: -1,
    goalScorerName: '',
    message: '',
    events: [], // { type: 'shot'|'goal', team, dist, at } — a plain log for tests
    pickupCooldown: 0,
    lastKickoffTeam: 0,
    paused: false,
  };
  world.teams = TEAMS.map((config, teamIndex) => ({
    config,
    players: FORMATION.map((slot, i) => {
      const attackDir = config.attackDir;
      // u runs from the team's own goal (0) to the opponent goal (1).
      const u = slot.u;
      const x = attackDir > 0
        ? PITCH.x + u * PITCH.width
        : PITCH.x + (1 - u) * PITCH.width;
      const y = PITCH.y + slot.v * PITCH.height;
      return {
        team: teamIndex, role: slot.role, index: i,
        x, y, vx: 0, vy: 0, homeX: x, homeY: y,
        fx: attackDir, fy: 0, // facing
        target: { x, y }, targetSpeed: PLAYER.walkSpeed,
        decideTimer: rng() * AI.decideEverySec,
        stamina: PLAYER.staminaMax,
        tackleCd: 0,
        controlled: false,
        skin: config.skin[i % config.skin.length],
        number: [1, 4, 5, 9, 10][i],
      };
    }),
  }));
  resetForKickoff(world, 0);
  world.state = 'title';
  return world;
}

export function resetForKickoff(world, teamWithBall) {
  for (const team of world.teams) {
    for (const p of team.players) {
      p.x = p.homeX;
      p.y = p.homeY;
      p.vx = 0; p.vy = 0;
      p.target = { x: p.homeX, y: p.homeY };
      p.tackleCd = 0;
    }
  }
  const cx = PITCH.x + PITCH.width / 2;
  const cy = PITCH.y + PITCH.height / 2;
  const striker = world.teams[teamWithBall].players[4];
  striker.x = cx - world.teams[teamWithBall].config.attackDir * 26;
  striker.y = cy;
  world.ball.x = cx;
  world.ball.y = cy;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.lift = 0;
  world.ball.owner = striker;
  world.ball.passTarget = null;
  world.ball.passPoint = null;
  world.ball.holdTime = 0;
  world.ball.lastTouch = teamWithBall;
  world.lastKickoffTeam = teamWithBall;
  // In autoplay (demo / soak test) nobody is "controlled": every player
  // needs the AI, or one Foxes player would stand brain-dead at kickoff.
  if (!world.autoplay) setControlled(world, nearestTeammateToBall(world, teamWithBall));
}

function nearestTeammateToBall(world, teamIndex) {
  const ball = world.ball;
  let best = null;
  let bestD = Infinity;
  for (const p of world.teams[teamIndex].players) {
    if (p.role === 'GK') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best ?? world.teams[teamIndex].players[1];
}

function setControlled(world, player) {
  if (world.controlled) world.controlled.controlled = false;
  world.controlled = player;
  if (player) player.controlled = true;
}

function burstConfetti(world, x, y, count = 90) {
  for (let i = 0; i < count; i++) {
    world.particles.push({
      x, y,
      vx: range(world.rng, -260, 260),
      vy: range(world.rng, -420, -60),
      color: pick(world.rng, CONFETTI_COLORS),
      life: range(world.rng, 1.2, 2.4),
      maxLife: 2.4,
      size: range(world.rng, 4, 8),
      rot: world.rng() * Math.PI,
      vr: range(world.rng, -6, 6),
    });
  }
}

function startMatch(world, audio) {
  world.score = [0, 0];
  world.stats = { shots: [0, 0], passes: [0, 0], completedPasses: [0, 0], tackles: [0, 0] };
  world.timeLeft = MATCH.durationSec;
  world.goldenGoal = false;
  world.extraTime = false;
  world.particles = [];
  world.crowd = 0.4;
  resetForKickoff(world, world.rng() < 0.5 ? 0 : 1);
  world.state = 'kickoff';
  world.stateTimer = MATCH.kickoffPauseSec;
  world.message = 'KICK OFF';
  audio.whistle(1);
}

function onGoal(world, audio, scoringTeam) {
  world.score[scoringTeam] += 1;
  world.scorer = scoringTeam;
  world.events.push({ type: 'goal', team: scoringTeam, at: Math.round(world.timeLeft), ballX: Math.round(world.ball.x), ballY: Math.round(world.ball.y), lastTouch: world.ball.lastTouch });
  if (world.events.length > 200) world.events.shift();
  world.state = 'goal';
  world.stateTimer = MATCH.goalCelebrateSec;
  world.crowd = CROWD.goalExcitement;
  world.shake = 11;
  const mouth = goalMouth(world.teams[scoringTeam].config.attackDir);
  burstConfetti(world, mouth.x, mouth.cy, 110);
  audio.whistle(1, 0.22);
  audio.cheer(2.2, 0.9);
  world.message = 'GOAL!';
}

// --- actions (shared by the human and the AI) ---------------------------

export function choosePassReceiver(world, passer) {
  const team = world.teams[passer.team];
  const attackDir = team.config.attackDir;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of team.players) {
    if (mate === passer) continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const d = Math.hypot(dx, dy);
    if (d < 30 || d > 620) continue;
    const forward = (dx * attackDir) / d; // 1 = straight at their goal
    let openness = Infinity;
    for (const foe of world.teams[1 - passer.team].players) {
      openness = Math.min(openness, dist(mate.x, mate.y, foe.x, foe.y));
    }
    const score = forward * 2.2 + openness / 120 - d / 500;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

export function doPass(world, audio, passer) {
  const receiver = choosePassReceiver(world, passer);
  if (!receiver) return false;
  const lead = 0.18;
  const tx = receiver.x + receiver.vx * lead;
  const ty = receiver.y + receiver.vy * lead;
  world.ball.owner = null;
  world.ball.passTarget = receiver;
  world.ball.passPoint = { x: tx, y: ty };
  world.pickupCooldown = 0.18;
  kickToward(world.ball, passer.x, passer.y, tx, ty, BALL.passSpeed, 0.12);
  world.ball.lastTouch = passer.team;
  world.stats.passes[passer.team] += 1;
  audio.kick(0.55);
  return true;
}

export function doPassToward(world, audio, passer, tx, ty) {
  // Mouse pass: the teammate nearest the clicked point receives it.
  let best = null;
  let bestD = Infinity;
  for (const mate of world.teams[passer.team].players) {
    if (mate === passer) continue;
    const d = dist(mate.x, mate.y, tx, ty);
    if (d < bestD) { bestD = d; best = mate; }
  }
  if (!best) return false;
  world.ball.owner = null;
  world.ball.passTarget = best;
  world.ball.passPoint = { x: tx, y: ty };
  world.pickupCooldown = 0.18;
  kickToward(world.ball, passer.x, passer.y, tx, ty, BALL.passSpeed, 0.12);
  world.ball.lastTouch = passer.team;
  world.stats.passes[passer.team] += 1;
  audio.kick(0.55);
  return true;
}

export function doShoot(world, audio, shooter, power = 0.8) {
  const team = world.teams[shooter.team];
  const mouth = goalMouth(team.config.attackDir);
  const cy = mouth.cy;
  // Aim inside the mouth: near post, far post, or centre, with error that
  // grows with distance — the AI's error is larger (AI.opponentError).
  // A share of shots miss the mouth outright and rattle the cage fence.
  const missChance = shooter.team === 1 ? 0.28 : 0.10;
  const misses = world.rng() < missChance;
  const errScale = shooter.team === 1 ? 1 + AI.opponentError : 1;
  let aimY;
  if (misses) {
    const side = world.rng() < 0.5 ? -1 : 1;
    aimY = cy + side * (GOAL.mouth / 2 + 22 + world.rng() * 46);
  } else {
    aimY = clamp(
      cy + range(world.rng, -1, 1) * (GOAL.mouth / 2 - 14) * errScale,
      mouth.yTop + 8,
      mouth.yBottom - 8,
    );
  }
  const distToGoal = dist(shooter.x, shooter.y, mouth.x, cy);
  world.events.push({ type: 'shot', team: shooter.team, dist: Math.round(distToGoal), miss: misses });
  if (world.events.length > 200) world.events.shift();
  const speed = BALL.shotSpeed * (0.72 + 0.45 * power);
  world.ball.owner = null;
  world.ball.passTarget = null;
  world.ball.passPoint = null;
  world.pickupCooldown = 0.1;
  kickToward(world.ball, shooter.x, shooter.y, mouth.x, aimY, speed, 0.35 + power * 0.55);
  world.ball.lastTouch = shooter.team;
  world.stats.shots[shooter.team] += 1;
  world.crowd = Math.max(world.crowd, CROWD.shotExcitement);
  audio.kick(1);
}

// --- per-frame update ----------------------------------------------------

export function updateWorld(world, input, audio, dt) {
  // Particles and crowd always animate, even on the title screen.
  updateParticles(world, dt);
  world.crowd = Math.max(0.12, world.crowd - CROWD.excitementDecayPerSec * dt);
  world.shake = Math.max(0, world.shake - dt * 26);

  if (input.wasPressed('mute')) audio.toggleMute();
  if (input.wasPressed('pause') && (world.state === 'play' || world.state === 'kickoff')) {
    world.paused = !world.paused;
  }

  switch (world.state) {
    case 'title': {
      idleDrift(world, dt);
      if (input.wasPressed('start') || input.mouse.clicked) {
        audio.unlock();
        audio.click();
        startMatch(world, audio);
      }
      break;
    }
    case 'kickoff': {
      world.stateTimer -= dt;
      if (world.stateTimer <= 0) {
        world.state = 'play';
        world.message = '';
      }
      break;
    }
    case 'play': {
      if (!world.paused) updatePlay(world, input, audio, dt);
      break;
    }
    case 'goal': {
      updateParticlesOnly(world, dt);
      world.stateTimer -= dt;
      if (world.stateTimer <= 0) {
        if (world.goldenGoal || world.timeLeft <= 0) endMatch(world, audio);
        else {
          resetForKickoff(world, 1 - world.scorer);
          world.state = 'kickoff';
          world.stateTimer = MATCH.kickoffPauseSec;
        }
      }
      break;
    }
    case 'fulltime': {
      if (input.wasPressed('restart') || input.wasPressed('start')) {
        audio.click();
        startMatch(world, audio);
      }
      break;
    }
    default:
      break;
  }
}

function idleDrift(world, dt) {
  // On the title screen the teams hold formation with a little sway.
  const t = performance.now() / 1000;
  for (const team of world.teams) {
    for (const p of team.players) {
      p.x = p.homeX + Math.sin(t * 0.7 + p.index * 1.3 + p.team * 2) * 3;
      p.y = p.homeY + Math.cos(t * 0.5 + p.index) * 3;
    }
  }
  world.ball.x = PITCH.x + PITCH.width / 2;
  world.ball.y = PITCH.y + PITCH.height / 2;
}

function updateParticlesOnly(world, dt) {
  updateParticles(world, dt);
  for (const team of world.teams) {
    for (const p of team.players) {
      p.vx = 0; p.vy = 0;
    }
  }
}

function updateParticles(world, dt) {
  for (const pt of world.particles) {
    pt.life -= dt;
    pt.vy += 520 * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.rot += pt.vr * dt;
  }
  world.particles = world.particles.filter((pt) => pt.life > 0 && pt.y < PITCH.y + PITCH.height + 60);
}

function updatePlay(world, input, audio, dt) {
  const ball = world.ball;

  // --- the clock
  world.timeLeft -= dt;
  if (world.timeLeft <= 0 && world.state === 'play') {
    if (world.score[0] === world.score[1] && !world.extraTime) {
      world.extraTime = true;
      world.goldenGoal = true;
      world.timeLeft = MATCH.goldenGoalSec;
      world.message = 'GOLDEN GOAL';
      audio.whistle(2);
    } else {
      endMatch(world, audio);
      return;
    }
  }

  // --- decisions: AI for everyone except the controlled player.
  const actions = {
    pass: (player) => doPass(world, audio, player),
    shoot: (player, power) => doShoot(world, audio, player, power),
  };
  decideTeam(world, 1, dt, actions);
  if (world.autoplay) decideTeam(world, 0, dt, actions);
  else decideTeam(world, 0, dt, actions); // AI skips the controlled player

  // --- the controlled player (human or autoplay spectator)
  const controlled = world.controlled;
  if (controlled && !world.autoplay) driveControlled(world, input, audio, controlled, dt);

  // --- move everybody
  const allPlayers = [...world.teams[0].players, ...world.teams[1].players];
  for (const p of allPlayers) {
    p.tackleCd = Math.max(0, p.tackleCd - dt);
    if (p.controlled && !world.autoplay) {
      // driven above
    } else if (p.target) {
      const dx = p.target.x - p.x;
      const dy = p.target.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 6) {
        const speed = Math.min(p.targetSpeed ?? PLAYER.walkSpeed, PLAYER.sprintSpeed);
        steerPlayer(p, dx / d, dy / d, speed, dt);
        p.fx = dx / d;
        p.fy = dy / d;
      }
    }
    // Stamina: sprinting drains, everything else regens.
    const sprinting = p.sprinting === true;
    if (sprinting) p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrainPerSec * dt);
    else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegenPerSec * dt);
    p.sprinting = false;
    movePlayer(p, dt);
  }
  separatePlayers(allPlayers);

  // --- the ball: stuck to its owner, or rolling free.
  if (ball.owner) {
    const o = ball.owner;
    ball.holdTime += dt;
    const ox = o.x + o.fx * 20;
    const oy = o.y + o.fy * 20;
    ball.x = ox;
    ball.y = oy;
    ball.vx = o.vx;
    ball.vy = o.vy;
    tryTackle(world, audio, o);
  } else {
    moveBall(ball, dt);
    const goal = bounceBall(ball);
    if (goal) {
      onGoal(world, audio, goal === 'goal-foxes' ? 0 : 1);
      return;
    }
    tryPickup(world, dt);
  }

  world.pickupCooldown = Math.max(0, world.pickupCooldown - dt);

  // --- auto-switch the controlled player when the other team has it.
  if (controlled && !world.autoplay && ball.owner && ball.owner.team === 1) {
    if (controlled !== nearestTeammateToBall(world, 0)) {
      // Only switch when the ball changed hands, not every frame.
      if (world.switchArmed) {
        setControlled(world, nearestTeammateToBall(world, 0));
        world.switchArmed = false;
      }
    }
  }
  if (!ball.owner || (ball.owner && ball.owner.team === 0)) world.switchArmed = true;
}

function driveControlled(world, input, audio, player, dt) {
  const move = input.moveVector();
  const sprinting = input.down('sprint') && player.stamina > 1 && (move.x !== 0 || move.y !== 0);
  let speed = PLAYER.walkSpeed;
  if (world.ball.owner === player) speed = PLAYER.dribbleSpeed;
  if (sprinting) speed = PLAYER.sprintSpeed;
  if (player.stamina < 25 && !sprinting) speed *= PLAYER.lowStaminaSpeed;
  player.sprinting = sprinting;

  if (move.x !== 0 || move.y !== 0) {
    steerPlayer(player, move.x, move.y, speed, dt);
    player.fx = move.x;
    player.fy = move.y;
  }

  if (input.wasPressed('switch')) {
    const mates = world.teams[0].players.filter((p) => p.role !== 'GK' && p !== player);
    mates.sort((a, b) => dist(a.x, a.y, world.ball.x, world.ball.y) - dist(b.x, b.y, world.ball.x, world.ball.y));
    if (mates.length > 0) setControlled(world, mates[0]);
  }

  if (world.ball.owner === player) {
    if (input.wasPressed('pass')) doPass(world, audio, player);
    else if (input.wasPressed('shoot')) doShoot(world, audio, player, 0.85);
    else if (input.mouse.clicked) {
      const attackDir = world.teams[0].config.attackDir;
      const goalX = attackDir > 0 ? PITCH.x + PITCH.width : PITCH.x;
      const nearGoal = Math.abs(input.mouse.clickX - goalX) < 190;
      if (nearGoal) doShoot(world, audio, player, 0.85);
      else doPassToward(world, audio, player, input.mouse.clickX, input.mouse.clickY);
    }
  }
}

// An opponent glued to the carrier can poke the ball loose — but only
// after the carrier has held it briefly, and only on a chance per second,
// so a carrier always gets a moment to pass, shoot or dribble away.
function tryTackle(world, audio, carrier) {
  if (world.ball.holdTime < AI.tackleHoldSec) return;
  const foeTeam = world.teams[1 - carrier.team];
  for (const foe of foeTeam.players) {
    if (foe.tackleCd > 0) continue;
    if (dist(foe.x, foe.y, carrier.x, carrier.y) < PLAYER.tackleRadius + 6) {
      if (world.rng() >= AI.tackleChancePerSec / 60) continue;
      foe.tackleCd = PLAYER.tackleCooldownSec;
      world.stats.tackles[foe.team] += 1;
      // The ball pops loose in front of the tackler.
      const ball = world.ball;
      ball.owner = null;
      ball.passTarget = null;
      ball.passPoint = null;
      world.pickupCooldown = 0.22;
      const dx = carrier.x - foe.x;
      const dy = carrier.y - foe.y;
      const d = Math.hypot(dx, dy) || 1;
      ball.vx = (dx / d) * BALL.stealPopSpeed + foe.vx * 0.5;
      ball.vy = (dy / d) * BALL.stealPopSpeed + foe.vy * 0.5;
      ball.x = carrier.x + (dx / d) * 18;
      ball.y = carrier.y + (dy / d) * 18;
      audio.kick(0.35);
      return;
    }
  }
}

// A free ball is picked up by the nearest player inside the control radius.
// The intended receiver of a pass gets a wider trap and priority while the
// ball travels; a goalkeeper reaches further and can trap a hotter ball.
function tryPickup(world) {
  const ball = world.ball;
  if (world.pickupCooldown > 0) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  const allPlayers = [...world.teams[0].players, ...world.teams[1].players];
  let best = null;
  let bestD = Infinity;
  let bestRadius = PLAYER.controlRadius;
  for (const p of allPlayers) {
    const radius = ball.passTarget === p ? 36 : p.role === 'GK' ? 30 : PLAYER.controlRadius;
    const maxTrap = p.role === 'GK' ? 820 : 620;
    if (speed > maxTrap) continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    const bonus = ball.passTarget === p ? -40 : 0; // receiver traps first
    if (d + bonus < bestD) { bestD = d + bonus; best = p; bestRadius = radius; }
  }
  if (best && bestD < bestRadius) {
    const wasPass = ball.passTarget !== null && ball.passTarget === best;
    if (wasPass) world.stats.completedPasses[best.team] += 1;
    ball.owner = best;
    ball.passTarget = null;
    ball.passPoint = null;
    ball.holdTime = 0;
    ball.lastTouch = best.team;
    ball.vx = 0;
    ball.vy = 0;
    if (best.team === 0 && !world.autoplay) setControlled(world, best);
  }
}

function endMatch(world, audio) {
  world.state = 'fulltime';
  world.stateTimer = 0;
  world.message = '';
  world.ball.owner = null;
  world.ball.vx = 0;
  world.ball.vy = 0;
  audio.whistle(3, 0.32);
  audio.cheer(1.5, 0.5);
}

export function matchResult(world) {
  if (world.score[0] > world.score[1]) return 'FOXES WIN';
  if (world.score[1] > world.score[0]) return 'WAVES WIN';
  return 'DRAW';
}
