// shots.js — staged screenshot scenes (?shot=cover|trade|scan|map&seed=7).
// One job: play the real game, fast, into a frame worth judging, then freeze
// it. Every number in the frame comes from real actions (chart, mine, sell);
// the mission clock and fuel are staged to mid-mission where the dossier
// asks for pressure to be visible. No mockups, no hand-drawn frames.

const DT = 1 / 60;

function stepGame(game, n, keys) {
  for (let i = 0; i < n; i++) {
    game.input.scan = !!keys.scan;
    game.input.mine = !!keys.mine;
    game.update(DT);
    if (game.survey.outcome) break;
  }
  game.input.scan = false;
  game.input.mine = false;
}

// Fly the autopilot to a parking point OFF the target (radius + 120 along
// the approach line) — never to the target's centre, or the ship grinds
// against the planet, burns its fuel and takes hull damage getting there.
function flyTo(game, target, budget) {
  const r = (target.radius || 0) + 120;
  const dx = game.ship.x - target.x;
  const dy = game.ship.y - target.y;
  const d = Math.hypot(dx, dy) || 1;
  game.ship.waypoint = { x: target.x + (dx / d) * r, y: target.y + (dy / d) * r, label: target.name };
  let guard = budget || 60 * 60;
  while (game.ship.waypoint && guard-- > 0) stepGame(game, 1, {});
  game.ship.waypoint = null;
  game.ship.vx *= 0.2;
  game.ship.vy *= 0.2;
}

// Hold E until the target is charted (it must already be in scan range).
function scanUntilCharted(game, target) {
  let guard = 60 * 20;
  while (!target.charted && guard-- > 0) stepGame(game, 1, { scan: true });
}

// Hold F until the hold gains n units of the target's resource.
function mineUnits(game, target, n) {
  const before = game.survey.cargo.reduce((s, c) => s + c.count, 0);
  let guard = 60 * 40;
  while (game.survey.cargo.reduce((s, c) => s + c.count, 0) < before + n && guard-- > 0) {
    stepGame(game, 1, { mine: true });
  }
}

function chartAndMine(game, id, mineN) {
  const t = game.world.worlds.find((w) => w.id === id) || game.world.anomalies.find((a) => a.id === id);
  flyTo(game, t, 60 * 90);
  // Park just off the surface, inside scan range.
  const dx = game.ship.x - t.x;
  const dy = game.ship.y - t.y;
  const d = Math.hypot(dx, dy) || 1;
  const park = t.radius + 90;
  game.ship.x = t.x + (dx / d) * park;
  game.ship.y = t.y + (dy / d) * park;
  game.ship.vx = 0;
  game.ship.vy = 0;
  scanUntilCharted(game, t);
  if (mineN) mineUnits(game, t, mineN);
  return t;
}

function dockAtStation(game) {
  const st = game.world.station;
  flyTo(game, { x: st.x + 190, y: st.y + 40, name: st.name }, 60 * 90);
  let guard = 60 * 20;
  while (!game.ship.docked && guard-- > 0) {
    game.ship.waypoint = { x: st.x + 120, y: st.y + 30, label: st.name };
    stepGame(game, 1, {});
  }
  game.ship.waypoint = null;
  game.ship.vx = 0;
  game.ship.vy = 0;
  game.ship.thrusting = false;
}

function setClock(game, secondsLeft, fuel) {
  game.survey.timeLeft = secondsLeft;
  game.elapsed = 900 - secondsLeft;
  if (fuel !== undefined) game.ship.fuel = fuel;
}

// --- scenes ---

function stageCover(game) {
  chartAndMine(game, 'aureline', 2);
  chartAndMine(game, 'thessa', 0);
  const mirell = game.world.worlds.find((w) => w.id === 'mirell');
  const kargath = game.world.worlds.find((w) => w.id === 'kargath');
  // Fly toward Mirell, burning, then freeze mid-approach.
  game.ship.waypoint = { x: mirell.x - 700, y: mirell.y - 500, label: mirell.name };
  stepGame(game, 60 * 9, {});
  game.ship.waypoint = { x: kargath.x, y: kargath.y, label: kargath.name }; // next leg
  game.ship.thrusting = true;
  stepGame(game, 12, {});
  game.ship.thrusting = true; // keep the flame on for the frame
  // Camera between ship and Mirell, ship in the left third.
  const mx = (game.ship.x + mirell.x) / 2;
  const my = (game.ship.y + mirell.y) / 2;
  game.camera.x = mx - 260;
  game.camera.y = my - 120;
  game.camera.zoom = 1;
  return {
    hud: `Credits ${game.survey.credits}¢ · Fuel ${Math.round(game.ship.fuel)} · Charted ${game.survey.chartedCount}/10`,
  };
}

function stageTrade(game) {
  // First haul: chart Aureline, mine, sell at Hearthgate (the sale stays in
  // the log). Second haul: chart Thessa, mine, dock again with cargo to show.
  chartAndMine(game, 'aureline', 2);
  dockAtStation(game);
  const sale = game.trade('sell');
  void sale;
  game.trade('refuel');
  chartAndMine(game, 'thessa', 2);
  dockAtStation(game);
  setClock(game, 504, 41); // T+08:24 left, tanks low: the decision is visible
  game.ship.hull = 82;
  game.tradeOpen = true;
  game.camera.x = game.world.station.x + 120;
  game.camera.y = game.world.station.y - 40;
  game.camera.zoom = 1;
  return { hud: `Trade open · Credits ${game.survey.credits}¢ · Fuel ${Math.round(game.ship.fuel)}` };
}

function stageScan(game) {
  chartAndMine(game, 'aureline', 2);
  chartAndMine(game, 'kargath', 2);
  chartAndMine(game, 'veyl', 0);
  const thessa = game.world.worlds.find((w) => w.id === 'thessa');
  flyTo(game, thessa, 60 * 90);
  const dx = game.ship.x - thessa.x;
  const dy = game.ship.y - thessa.y;
  const d = Math.hypot(dx, dy) || 1;
  const park = thessa.radius + 110;
  game.ship.x = thessa.x + (dx / d) * park;
  game.ship.y = thessa.y + (dy / d) * park;
  // A slow tangential drift so the ship reads as moving, not parked.
  const tx = -dy / d;
  const ty = dx / d;
  game.ship.vx = tx * 30;
  game.ship.vy = ty * 30;
  // Scan to ~80%, then one short burn so the flame shows in the frame.
  let guard = 60 * 20;
  while (thessa.scan < 80 && guard-- > 0) stepGame(game, 1, { scan: true });
  game.ship.angle = Math.atan2(ty, tx);
  game.input.thrust = true;
  stepGame(game, 24, { scan: true });
  game.input.thrust = false;
  game.ship.thrusting = true;
  setClock(game, 560, 61);
  // Thessa centre-left, Veyl far in the right background.
  game.camera.x = thessa.x + 200;
  game.camera.y = thessa.y + 40;
  game.camera.zoom = 1;
  return { hud: `Scan ${Math.floor(thessa.scan)}% · Charted ${game.survey.chartedCount}/10 · Cargo ${game.survey.cargo.reduce((s, c) => s + c.count, 0)}/12` };
}

function stageMap(game) {
  chartAndMine(game, 'aureline', 2);
  chartAndMine(game, 'thessa', 2);
  chartAndMine(game, 'kargath', 0);
  const mirell = game.world.worlds.find((w) => w.id === 'mirell');
  flyTo(game, { x: mirell.x - 900, y: mirell.y - 600, name: mirell.name }, 60 * 60);
  setClock(game, 527, 58); // T+08:47 left
  game.screen = 'map';
  game.camera.x = game.ship.x;
  game.camera.y = game.ship.y;
  return { hud: `Map · Charted ${game.survey.chartedCount}/10 · Fuel ${Math.round(game.ship.fuel)}` };
}

export const SHOT_SCENES = {
  cover: stageCover,
  trade: stageTrade,
  scan: stageScan,
  map: stageMap,
};

// Runs a scene on a fresh game and freezes it for the screenshot.
// Returns staging info for the capture script to log.
export function stageShot(game, name) {
  const fn = SHOT_SCENES[name];
  if (!fn) throw new Error(`unknown shot scene: ${name}`);
  const info = fn(game);
  game.frozen = true;
  game.screen = name === 'map' ? 'map' : 'play';
  return info;
}
