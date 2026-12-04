// main.js — boot, game loop, screens, HUD and trade wiring.
// One job: own the game object and the frame. Systems live in their files.

import { createWorld, nearestTarget } from './world.js';
import { createShip, updateShip } from './ship.js';
import { createSurvey, updateSurvey, checkOutcome, logLine, cargoCount, cargoValue, tradeRefuel, tradeRepair, tradeSell, outcomeText, outcomeBlurb } from './scan.js';
import { createInput, bindInput, consumeKey, endFrame } from './input.js';
import { createAudio, ensureAudio, setThrustHum, setMuted, playClick, playPing, playChime, playAlarm, playThud } from './audio.js';
import { makeCamera, worldToScreen, screenToWorld, drawPlay, drawMap } from './render.js';
import { stageShot } from './shots.js';
import { MISSION_SECONDS, CARGO_MAX } from './config.js';

const $ = (id) => document.getElementById(id);

export function createGame(seed) {
  const world = createWorld(seed);
  const game = {
    seed,
    world,
    ship: createShip(),
    survey: createSurvey(),
    input: createInput(),
    audio: createAudio(),
    camera: makeCamera(),
    particles: [],
    screen: 'title', // title | play | map | over
    elapsed: 0,
    frozen: false,
    tradeOpen: false,
    scanTarget: null,
    paused: false,
    lastHull: 100,
    shotName: null,
  };
  game.survey.timeLeft = MISSION_SECONDS;
  logLine(game.survey, 0, 'Survey the Reach: chart all 10 targets before the mothership sails.');
  logLine(game.survey, 0, 'KSV Kestrel cleared Hearthgate dock. Good hunting, Surveyor.');
  return game;
}

function emitTrail(game, dt) {
  const ship = game.ship;
  if (!ship.thrusting || ship.fuel <= 0) return;
  game.particles.push({
    x: ship.x - Math.cos(ship.angle) * 26,
    y: ship.y - Math.sin(ship.angle) * 26,
    vx: -Math.cos(ship.angle) * 40 + (Math.random() - 0.5) * 20,
    vy: -Math.sin(ship.angle) * 40 + (Math.random() - 0.5) * 20,
    life: 0.7, maxLife: 0.7, size: 3.5, color: '#ffb347',
  });
  if (game.particles.length > 220) game.particles.splice(0, game.particles.length - 220);
}

function updateParticles(game, dt) {
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}

function updateCamera(game, dt) {
  const cam = game.camera;
  const tx = game.ship.x;
  const ty = game.ship.y;
  const k = 1 - Math.pow(0.001, dt); // smooth follow, no snap except staging
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
}

// One simulation step. Pure game logic; rendering reads the same state.
function update(game, dt) {
  if (game.screen !== 'play' && game.screen !== 'map') return;
  if (game.paused) return;
  game.elapsed += dt;
  game.survey.timeLeft = Math.max(0, game.survey.timeLeft - dt);

  const events = [];
  updateShip(game.ship, game.world, game.input, dt, events);
  updateSurvey(game.survey, game.world, game.ship, game.input, dt, game.elapsed);
  for (const e of events) {
    logLine(game.survey, game.elapsed, e.text);
    if (e.type === 'hull') playThud(game.audio);
  }
  if (game.ship.hull <= 25 && game.lastHull > 25) {
    playAlarm(game.audio);
    logLine(game.survey, game.elapsed, 'WARNING — hull critical. Find Hearthgate.');
  }
  game.lastHull = game.ship.hull;

  // Banner chime once when a chart completes.
  const b = game.survey.banner;
  if (b && !b.chimed && game.elapsed <= b.until) {
    b.chimed = true;
    playChime(game.audio);
  }

  const { target } = nearestTarget(game.world, game.ship.x, game.ship.y);
  game.scanTarget = target;
  game.tradeOpen = game.ship.docked;

  emitTrail(game, dt);
  updateParticles(game, dt);
  updateCamera(game, dt);
  setThrustHum(game.audio, game.ship.thrusting && game.ship.fuel > 0);

  const outcome = checkOutcome(game.survey, game.ship, game.elapsed);
  if (outcome) {
    game.screen = 'over';
    setThrustHum(game.audio, false);
  }
}

// Trade actions, callable from keys and from staging. Always logs.
function doTrade(game, kind) {
  if (!game.ship.docked) return;
  let line = null;
  if (kind === 'refuel') line = tradeRefuel(game.survey, game.ship);
  if (kind === 'repair') line = tradeRepair(game.survey, game.ship);
  if (kind === 'sell') line = tradeSell(game.survey);
  if (line) {
    logLine(game.survey, game.elapsed, line);
    playClick(game.audio);
  }
}

function fmtTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function renderHud(game) {
  const s = game.survey;
  const ship = game.ship;
  $('hud-credits').textContent = `${s.credits}¢`;
  $('hud-fuel').textContent = `${Math.floor(ship.fuel)}`;
  $('hud-fuel-bar').style.width = `${ship.fuel}%`;
  $('hud-fuel-bar').className = ship.fuel < 25 ? 'bar low' : 'bar';
  $('hud-hull').textContent = `${Math.floor(ship.hull)}`;
  $('hud-hull-bar').style.width = `${ship.hull}%`;
  $('hud-hull-bar').className = ship.hull < 25 ? 'bar low' : 'bar';
  $('hud-cargo').textContent = `${cargoCount(s)}/${CARGO_MAX}`;
  $('hud-charted').textContent = `${s.chartedCount}/10`;
  $('hud-time').textContent = fmtTime(s.timeLeft);
  $('hud-time').className = s.timeLeft < 120 ? 'warn' : '';
  const speed = Math.round(Math.hypot(ship.vx, ship.vy));
  $('hud-speed').textContent = `${speed} u/s`;

  const logEl = $('log');
  const html = s.log.slice(-9).map((l) => `<div><span class="lt">${l.t}</span> ${l.text}</div>`).join('');
  if (logEl.dataset.html !== html) {
    logEl.innerHTML = html;
    logEl.dataset.html = html;
  }

  const tradeEl = $('trade-panel');
  if (game.ship.docked && (game.screen === 'play' || game.screen === 'map')) {
    tradeEl.classList.remove('hidden');
    const lines = s.cargo.map((c) => `<div class="trow"><span>${c.name} ×${c.count}</span><span>${c.price}¢/unit</span></div>`).join('');
    const fuelNeed = Math.floor(100 - ship.fuel);
    const hullNeed = Math.floor(100 - ship.hull);
    const repairCost = Math.ceil(hullNeed / 2);
    tradeEl.innerHTML = `
      <div class="thead">HEARTHGATE — TRADE</div>
      ${lines || '<div class="trow dim">Cargo hold empty</div>'}
      <div class="trow"><span>Cargo value</span><span>${cargoValue(s)}¢</span></div>
      <div class="trow"><span>Fuel ${Math.floor(ship.fuel)}/100 — refuel ${fuelNeed} units</span><span>${fuelNeed}¢</span></div>
      <div class="trow"><span>Hull ${Math.floor(ship.hull)}/100 — repair ${hullNeed} hull</span><span>${repairCost}¢</span></div>
      <div class="tbtn">1 · Refuel ${fuelNeed} units — ${fuelNeed}¢</div>
      <div class="tbtn">2 · Repair hull — ${repairCost}¢</div>
      <div class="tbtn">3 · Sell all cargo — ${cargoValue(s)}¢</div>`;
  } else {
    tradeEl.classList.add('hidden');
  }

  const prompt = $('prompt');
  if (game.screen === 'play') {
    prompt.textContent = game.ship.docked
      ? 'Docked — trade below · 1 refuel · 2 repair · 3 sell cargo'
      : 'WASD thrust · E hold to scan · F hold to mine · Click to set waypoint · M map · P pause · U mute';
  } else if (game.screen === 'map') {
    prompt.textContent = 'Sector map — click a target to set a waypoint · M to close';
  }
}

function showOver(game) {
  const s = game.survey;
  $('over-title').textContent = outcomeText(s.outcome);
  $('over-blurb').textContent = outcomeBlurb(s.outcome);
  $('over-score').textContent = s.outcome === 'win'
    ? `Score ${s.finalScore}¢ · ${s.finalRank} · Charted ${s.chartedCount}/10 · Credits ${s.credits}¢ · Time left ${fmtTime(s.timeLeft)}`
    : `Charted ${s.chartedCount}/10 · Credits ${s.credits}¢ · The Reach keeps its charts.`;
  $('over-screen').classList.remove('hidden');
}

function handleKeys(game) {
  const input = game.input;
  if (consumeKey(input, 'KeyM')) {
    if (game.screen === 'play') { game.screen = 'map'; playClick(game.audio); }
    else if (game.screen === 'map') { game.screen = 'play'; playClick(game.audio); }
  }
  if (consumeKey(input, 'KeyP')) {
    if (game.screen === 'play' || game.screen === 'map') {
      game.paused = !game.paused;
      $('prompt').textContent = game.paused ? 'PAUSED — P to resume' : '';
      playClick(game.audio);
    }
  }
  if (consumeKey(input, 'KeyU')) {
    setMuted(game.audio, !game.audio.muted);
  }
  if (consumeKey(input, 'Digit1')) doTrade(game, 'refuel');
  if (consumeKey(input, 'Digit2')) doTrade(game, 'repair');
  if (consumeKey(input, 'Digit3')) doTrade(game, 'sell');
  if (consumeKey(input, 'Enter') || consumeKey(input, 'Space')) {
    if (game.screen === 'title') startGame(game);
    else if (game.screen === 'over') restartGame(game);
  }
  if (input.click) {
    ensureAudio(game.audio);
    const w = screenToWorld(game.camera, input.click.x, input.click.y, game.canvas.width, game.canvas.height);
    if (game.screen === 'map') {
      // Click a target on the map to waypoint it; else waypoint the point.
      const { target, edgeDist } = nearestTarget(game.world, w.x, w.y);
      if (target && edgeDist < 400) {
        game.ship.waypoint = { x: target.x, y: target.y, label: target.name };
      } else {
        game.ship.waypoint = { x: w.x, y: w.y, label: 'Custom point' };
      }
      game.screen = 'play';
      playClick(game.audio);
    } else if (game.screen === 'play') {
      const { target, edgeDist } = nearestTarget(game.world, w.x, w.y);
      game.ship.waypoint = target && edgeDist < 260
        ? { x: target.x, y: target.y, label: target.name }
        : { x: w.x, y: w.y, label: 'Custom point' };
      playClick(game.audio);
    }
  }
}

function startGame(game) {
  ensureAudio(game.audio);
  game.screen = 'play';
  $('title-screen').classList.add('hidden');
  playClick(game.audio);
}

function restartGame(game) {
  const fresh = createGame(game.seed);
  Object.assign(game, fresh);
  game.canvas = document.getElementById('game');
  $('title-screen').classList.remove('hidden');
  $('over-screen').classList.add('hidden');
  game.screen = 'title';
}

function frame(game, now) {
  if (!game.frozen) {
    handleKeys(game);
    update(game, 1 / 60);
    endFrame(game.input);
  }
  const canvas = game.canvas;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  if (game.screen === 'map') drawMap(ctx, game, w, h, now);
  else drawPlay(ctx, game, w, h, now);
  renderHud(game);
  if (game.screen === 'over' && $('over-screen').classList.contains('hidden')) showOver(game);
}

export function boot() {
  const params = new URLSearchParams(location.search);
  const seed = parseInt(params.get('seed') || '7', 10) || 7;
  const shot = params.get('shot');
  const game = createGame(seed);
  game.canvas = document.getElementById('game');
  game.trade = (kind) => doTrade(game, kind);
  game.update = (dt) => update(game, dt);
  bindInput(game.input, game.canvas, () => ensureAudio(game.audio));
  $('title-screen').classList.remove('hidden');
  $('launch-btn').addEventListener('click', () => startGame(game));
  $('again-btn').addEventListener('click', () => restartGame(game));

  if (shot) {
    game.shotName = shot;
    game.screen = 'play';
    $('title-screen').classList.add('hidden');
    ensureAudio(game.audio);
    const info = stageShot(game, shot);
    game.shotInfo = info;
    window.__shotInfo = info;
    window.__game = game;
    // Frozen frame: render once, then keep painting the same frame.
    frame(game, performance.now());
    setInterval(() => frame(game, performance.now()), 100);
    return game;
  }

  window.__game = game;
  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    frame(game, now);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return game;
}

boot();
