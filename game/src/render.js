// render.js — every picture in the game: the arena and its crowd, the
// marked pitch and goals, the two kits, the ball, the scoreboard and clock,
// and the title / goal / full-time overlays. It reads the world and draws
// it; it never changes the world.

import { VIEW, PITCH, GOAL, BALL_RADIUS, PLAYER, PALETTE, MATCH } from './config.js';
import { makeRng, hashSeed, clamp, range } from './random.js';
import { matchResult } from './world.js';

// Crowd dots are generated once from a fixed seed, so every run draws the
// same stands and the screenshots are reproducible.
let crowdDots = null;
function getCrowdDots() {
  if (crowdDots) return crowdDots;
  const rng = makeRng(hashSeed('cage-kings-crowd'));
  const dots = [];
  const palette = ['#ff7a1a', '#1e7dff', '#f4f6ff', '#ffd23e', '#ff5a5a', '#7ee787', '#e8b4ff'];
  const bands = [
    { x: 18, y: 18, w: 1244, h: 74 }, // top stand
    { x: 18, y: 628, w: 1244, h: 74 }, // bottom stand
    { x: 18, y: 118, w: 66, h: 484 }, // left stand
    { x: 1196, y: 118, w: 66, h: 484 }, // right stand
  ];
  for (const band of bands) {
    for (let r = 0; r < 3; r++) {
      const y = band.y + 14 + r * 24 + rng() * 6;
      for (let x = band.x + 10; x < band.x + band.w - 8; x += 15) {
        dots.push({
          x: x + range(rng, -4, 4),
          y: y + range(rng, -3, 3),
          r: range(rng, 3.4, 5.2),
          color: palette[Math.floor(rng() * palette.length)],
          phase: rng() * Math.PI * 2,
          speed: range(rng, 5, 9),
        });
      }
    }
  }
  crowdDots = dots;
  return dots;
}

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function render(ctx, world, nowSec) {
  ctx.save();
  if (world.shake > 0.3) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  drawArena(ctx, world, nowSec);
  drawPitch(ctx);
  drawGoals(ctx);
  drawPlayers(ctx, world, nowSec);
  drawBall(ctx, world);
  drawParticles(ctx, world);
  ctx.restore();
  drawHud(ctx, world);
  drawOverlays(ctx, world, nowSec);
}

function drawArena(ctx, world, nowSec) {
  ctx.fillStyle = '#10142a';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Stands.
  ctx.fillStyle = PALETTE.stand;
  ctx.fillRect(10, 10, 1260, 92);
  ctx.fillRect(10, 618, 1260, 92);
  ctx.fillRect(10, 102, 84, 516);
  ctx.fillRect(1186, 102, 84, 516);
  ctx.strokeStyle = PALETTE.standEdge;
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, 1260, 92);
  ctx.strokeRect(10, 618, 1260, 92);
  ctx.strokeRect(10, 102, 84, 516);
  ctx.strokeRect(1186, 102, 84, 516);
  // The crowd: dots that bounce higher as the excitement rises.
  const excitement = world.crowd;
  for (const dot of getCrowdDots()) {
    const jump = excitement > 0.45 ? Math.abs(Math.sin(nowSec * dot.speed + dot.phase)) * excitement * 9 : 0;
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - jump, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Advertising boards between stands and pitch.
  ctx.fillStyle = '#1b2340';
  ctx.fillRect(PITCH.x - 8, PITCH.y - 8, PITCH.width + 16, PITCH.height + 16);
  ctx.fillStyle = '#e8ecff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CAGE KINGS  ·  MAKE.FUN  ·  EMBER FOXES vs AZURE WAVES', VIEW.width / 2, PITCH.y - 14);
}

function drawPitch(ctx) {
  const { x, y, width: w, height: h } = PITCH;
  // Mowing stripes.
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
    ctx.fillRect(x + (i * w) / 10, y, w / 10, h);
  }
  ctx.strokeStyle = PALETTE.line;
  ctx.lineWidth = 3;
  // Boundary.
  ctx.strokeRect(x, y, w, h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.line;
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty areas and six-yard boxes, both ends.
  for (const dir of [1, -1]) {
    const gx = dir > 0 ? x : x + w;
    const boxW = 150;
    const boxH = 260;
    const sixW = 62;
    const sixH = 150;
    ctx.strokeRect(dir > 0 ? gx : gx - boxW, y + (h - boxH) / 2, boxW, boxH);
    ctx.strokeRect(dir > 0 ? gx : gx - sixW, y + (h - sixH) / 2, sixW, sixH);
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(dir > 0 ? gx + 108 : gx - 108, y + h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    for (const cy of [y, y + h]) {
      ctx.beginPath();
      ctx.arc(dir > 0 ? gx : gx, cy, 14, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  const cy = PITCH.y + PITCH.height / 2;
  for (const dir of [1, -1]) {
    const gx = dir > 0 ? PITCH.x + PITCH.width : PITCH.x;
    const netX = dir > 0 ? gx : gx - GOAL.depth;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(netX, cy - GOAL.mouth / 2, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(netX, cy - GOAL.mouth / 2 + (i * GOAL.mouth) / 5);
      ctx.lineTo(netX + GOAL.depth, cy - GOAL.mouth / 2 + (i * GOAL.mouth) / 5);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx, cy - GOAL.mouth / 2);
    ctx.lineTo(gx, cy + GOAL.mouth / 2);
    ctx.stroke();
  }
}

function drawPlayers(ctx, world, nowSec) {
  const all = [...world.teams[0].players, ...world.teams[1].players];
  all.sort((a, b) => a.y - b.y);
  for (const p of all) {
    const team = world.teams[p.team].config;
    const bob = Math.hypot(p.vx, p.vy) > 30 ? Math.sin(nowSec * 14 + p.index * 2) * 1.5 : 0;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 13, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled-player ring.
    if (p.controlled && world.state === 'play') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y + bob, PLAYER.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER.radius - 14);
      ctx.lineTo(p.x - 6, p.y - PLAYER.radius - 22);
      ctx.lineTo(p.x + 6, p.y - PLAYER.radius - 22);
      ctx.closePath();
      ctx.fill();
    }
    // Body (shirt).
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.shirtTrim;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Head.
    ctx.fillStyle = p.skin;
    ctx.beginPath();
    ctx.arc(p.x + p.fx * 4, p.y + bob - 4, 6.5, 0, Math.PI * 2);
    ctx.fill();
    // Shirt number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y + bob + 5);
    // Goalkeeper badge.
    if (p.role === 'GK') {
      ctx.fillStyle = PALETTE.accent;
      ctx.font = 'bold 9px sans-serif';
      ctx.fillText('GK', p.x, p.y + bob - PLAYER.radius - 8);
    }
    // Pass-target chevron for the intended receiver.
    if (world.ball.passTarget === p) {
      ctx.fillStyle = PALETTE.accent;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER.radius - 12 + Math.sin(nowSec * 6) * 2);
      ctx.lineTo(p.x - 6, p.y - PLAYER.radius - 20 + Math.sin(nowSec * 6) * 2);
      ctx.lineTo(p.x + 6, p.y - PLAYER.radius - 20 + Math.sin(nowSec * 6) * 2);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawBall(ctx, world) {
  const ball = world.ball;
  const speed = Math.hypot(ball.vx, ball.vy);
  const lift = ball.lift ?? 0;
  const scale = 1 + lift * 0.45;
  const shadowLift = lift * 26;
  // Motion trail when the ball flies.
  if (speed > 420) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.x - (ball.vx / speed) * 34, ball.y - (ball.vy / speed) * 34);
    ctx.lineTo(ball.x, ball.y);
    ctx.stroke();
  }
  // Shadow stays on the grass; the ball rises above it.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 9, BALL_RADIUS, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const bx = ball.x;
  const by = ball.y - shadowLift;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(bx, by, BALL_RADIUS * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Pentagon patches so the ball reads at speed.
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(bx, by, 2.6 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx - 4.5 * scale, by - 3 * scale, 1.8 * scale, 0, Math.PI * 2);
  ctx.arc(bx + 4.5 * scale, by + 3.5 * scale, 1.8 * scale, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles(ctx, world) {
  for (const pt of world.particles) {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rot);
    ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.fillRect(-pt.size / 2, -pt.size / 4, pt.size, pt.size / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, world) {
  const foxes = world.teams[0].config;
  const waves = world.teams[1].config;
  // Top bar.
  ctx.fillStyle = PALETTE.hudBg;
  ctx.fillRect(0, 0, VIEW.width, 56);
  ctx.fillStyle = foxes.shirt;
  ctx.fillRect(0, 56, 10, 4);
  ctx.fillStyle = waves.shirt;
  ctx.fillRect(VIEW.width - 10, 56, 10, 4);

  ctx.textBaseline = 'middle';
  // Foxes (left).
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(foxes.name.toUpperCase(), 520, 28);
  // Waves (right).
  ctx.textAlign = 'left';
  ctx.fillText(waves.name.toUpperCase(), 760, 28);
  // Score, big in the middle.
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${world.score[0]}  :  ${world.score[1]}`, 640, 29);
  // Clock under the score.
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = world.goldenGoal ? PALETTE.accent : '#c7d0ff';
  ctx.fillText(world.goldenGoal ? `GOLDEN GOAL ${formatClock(world.timeLeft)}` : formatClock(world.timeLeft), 640, 50);
  // Small kit swatches beside the names.
  ctx.fillStyle = foxes.shirt;
  ctx.beginPath(); ctx.arc(540, 28, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = waves.shirt;
  ctx.beginPath(); ctx.arc(740, 28, 9, 0, Math.PI * 2); ctx.fill();

  // Stamina bar for the controlled player, bottom left.
  const controlled = world.controlled;
  if (controlled && (world.state === 'play' || world.state === 'kickoff')) {
    const x = 24;
    const y = VIEW.height - 34;
    const w = 190;
    ctx.fillStyle = 'rgba(16,20,34,0.85)';
    ctx.fillRect(x - 8, y - 8, w + 16, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`#${controlled.number}  STAMINA`, x, y + 6);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(x + 92, y, 98, 9);
    ctx.fillStyle = controlled.stamina > 25 ? '#7ee787' : '#ff5a5a';
    ctx.fillRect(x + 92, y, 98 * (controlled.stamina / 100), 9);
  }

  // Controls hint, bottom right.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(244,246,255,0.75)';
  ctx.font = '12px sans-serif';
  ctx.fillText('WASD move · SPACE pass · K shoot · SHIFT sprint · Q switch · P pause · M mute', VIEW.width - 20, VIEW.height - 14);

  if (world.paused) {
    ctx.fillStyle = 'rgba(10,12,24,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
    ctx.font = '16px sans-serif';
    ctx.fillText('Press P to resume', VIEW.width / 2, VIEW.height / 2 + 26);
  }
}

function drawOverlays(ctx, world, nowSec) {
  if (world.state === 'title') {
    ctx.fillStyle = 'rgba(8,10,22,0.62)';
    ctx.fillRect(0, 56, VIEW.width, VIEW.height - 56);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 74px sans-serif';
    ctx.fillText('CAGE KINGS', VIEW.width / 2, 250);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('Ember Foxes  vs  Azure Waves  ·  5-a-side cage soccer', VIEW.width / 2, 300);
    ctx.font = '17px sans-serif';
    ctx.fillStyle = '#dfe6ff';
    ctx.fillText('Two minutes on the clock. Most goals wins — level at full time means golden goal.', VIEW.width / 2, 340);
    ctx.fillText('WASD / arrows — move     SPACE — pass     K — shoot     SHIFT — sprint     Q — switch player', VIEW.width / 2, 372);
    ctx.fillText('Click — pass toward the click (click near their goal to shoot)', VIEW.width / 2, 398);
    const blink = 0.65 + 0.35 * Math.sin(nowSec * 4);
    ctx.globalAlpha = blink;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('PRESS ENTER OR CLICK TO KICK OFF', VIEW.width / 2, 452);
    ctx.globalAlpha = 1;
    ctx.font = '13px sans-serif';
    ctx.fillStyle = 'rgba(223,230,255,0.7)';
    ctx.fillText('An original game built by an AI agent · MIT licensed · No network, no accounts', VIEW.width / 2, 500);
  }

  if (world.state === 'goal') {
    const pop = 1 + 0.08 * Math.sin(nowSec * 10);
    ctx.save();
    ctx.translate(VIEW.width / 2, 300);
    ctx.scale(pop, pop);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,12,24,0.72)';
    ctx.fillRect(-260, -58, 520, 116);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('GOAL!', 0, 6);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`${world.teams[world.scorer].config.name}  ${world.score[0]} – ${world.score[1]}`, 0, 42);
    ctx.restore();
  }

  if (world.state === 'kickoff' && world.message) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,12,24,0.7)';
    ctx.fillRect(VIEW.width / 2 - 150, 250, 300, 64);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(world.message, VIEW.width / 2, 292);
  }

  if (world.state === 'fulltime') {
    ctx.fillStyle = 'rgba(8,10,22,0.68)';
    ctx.fillRect(0, 56, VIEW.width, VIEW.height - 56);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText('FULL TIME', VIEW.width / 2, 218);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(`${world.teams[0].config.name} ${world.score[0]} – ${world.score[1]} ${world.teams[1].config.name}`, VIEW.width / 2, 282);
    ctx.font = 'bold 24px sans-serif';
    ctx.fillStyle = world.score[0] > world.score[1] ? '#7ee787' : world.score[0] < world.score[1] ? '#ff5a5a' : '#ffd23e';
    ctx.fillText(matchResult(world), VIEW.width / 2, 326);
    ctx.fillStyle = '#dfe6ff';
    ctx.font = '17px sans-serif';
    const s = world.stats;
    ctx.fillText(`Shots   FOX ${s.shots[0]}  –  ${s.shots[1]} WAV`, VIEW.width / 2, 372);
    ctx.fillText(`Passes   FOX ${s.passes[0]} (${s.completedPasses[0]} completed)  –  ${s.passes[1]} (${s.completedPasses[1]}) WAV`, VIEW.width / 2, 400);
    ctx.fillText(`Tackles   FOX ${s.tackles[0]}  –  ${s.tackles[1]} WAV`, VIEW.width / 2, 428);
    const blink = 0.65 + 0.35 * Math.sin(nowSec * 4);
    ctx.globalAlpha = blink;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('PRESS R FOR A REMATCH', VIEW.width / 2, 482);
    ctx.globalAlpha = 1;
  }
}
