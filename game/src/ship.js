// ship.js — the KSV Kestrel: Newtonian flight, fuel, hull, collisions.
// One job: move the ship and keep it alive. No rendering, no input mapping.

import { SHIP, ASTEROID, SCAN, STATION } from './config.js';

export function createShip() {
  return {
    x: STATION.x + 190, y: STATION.y + 40,
    vx: 0, vy: 0,
    angle: -Math.PI / 2,
    fuel: 100, hull: 100,
    thrusting: false,
    braking: false,
    waypoint: null, // {x, y, label} or null
    detour: null, // temporary tangent point while routing around a planet
    docked: false,
    skimTimer: 0,
  };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// A straight line to the waypoint can run through a planet: the ship would
// grind against the surface, burning fuel and hull. If a planet blocks the
// direct segment, steer first to a tangent point on a safety circle around
// it (radius + 170), on the side nearer the waypoint, then continue. If the
// ship is parked inside that circle, escape radially first.
function tangentDetour(ship, aim, world) {
  const dx = aim.x - ship.x;
  const dy = aim.y - ship.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1) return null;
  for (const w of world.worlds) {
    let t = ((w.x - ship.x) * dx + (w.y - ship.y) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = ship.x + dx * t;
    const cy = ship.y + dy * t;
    if (Math.hypot(w.x - cx, w.y - cy) >= w.radius + 80) continue; // clear
    const R = w.radius + 170;
    const dShip = Math.hypot(ship.x - w.x, ship.y - w.y);
    if (dShip < R + 30) {
      // Inside (or on) the safety circle: leave radially, biased toward the
      // aim. The tangent formula degenerates on the circle itself, so never
      // use it there — it would return the ship's own position.
      const ux = (ship.x - w.x) / (dShip || 1);
      const uy = (ship.y - w.y) / (dShip || 1);
      const tl = Math.sqrt(len2);
      let ex = ux * 0.7 + (dx / tl) * 0.3;
      let ey = uy * 0.7 + (dy / tl) * 0.3;
      const el = Math.hypot(ex, ey) || 1;
      return { x: w.x + (ex / el) * (R + 30), y: w.y + (ey / el) * (R + 30) };
    }
    // Tangent points from the ship to the safety circle.
    const phi = Math.atan2(ship.y - w.y, ship.x - w.x);
    const beta = Math.acos(Math.min(1, R / dShip));
    const t1 = { x: w.x + R * Math.cos(phi + beta), y: w.y + R * Math.sin(phi + beta) };
    const t2 = { x: w.x + R * Math.cos(phi - beta), y: w.y + R * Math.sin(phi - beta) };
    const d1 = Math.hypot(t1.x - aim.x, t1.y - aim.y);
    const d2 = Math.hypot(t2.x - aim.x, t2.y - aim.y);
    const pick = d1 <= d2 ? t1 : t2;
    // Never detour to (almost) where the ship already is.
    if (Math.hypot(pick.x - ship.x, pick.y - ship.y) < 100) return null;
    return pick;
  }
  return null;
}

// Autopilot: turn toward the waypoint, burn when aligned, brake when close.
// Returns true while the autopilot is steering this frame.
export function autopilotSteer(ship, dt, world) {
  if (!ship.waypoint) return false;
  // Re-evaluate every frame: if the direct line is clear now, drop the detour.
  if (ship.detour && world && !tangentDetour(ship, ship.waypoint, world)) {
    ship.detour = null;
  }
  let aim = ship.waypoint;
  let arriveAt = 70;
  if (ship.detour) {
    const dd = Math.hypot(ship.detour.x - ship.x, ship.detour.y - ship.y);
    if (dd < 90) ship.detour = null;
    else { aim = ship.detour; arriveAt = 90; }
  }
  if (!ship.detour && world) {
    const detour = tangentDetour(ship, ship.waypoint, world);
    if (detour) {
      ship.detour = detour;
      aim = detour;
      arriveAt = 90;
    }
  }
  const dx = aim.x - ship.x;
  const dy = aim.y - ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < arriveAt) {
    if (aim === ship.waypoint) {
      ship.waypoint = null;
      ship.detour = null;
      ship.thrusting = false;
      return false;
    }
    ship.detour = null;
    return true;
  }
  const want = Math.atan2(dy, dx);
  const diff = wrapAngle(want - ship.angle);
  const turn = Math.max(-SHIP.turnRate * dt, Math.min(SHIP.turnRate * dt, diff));
  ship.angle += turn;
  const speed = Math.hypot(ship.vx, ship.vy);
  const cruise = 300; // autopilot cruises; burning past this wastes fuel
  if (Math.abs(diff) < 0.35) {
    // Burn while far and below cruise, coast while close, brake if too fast.
    ship.thrusting = speed < cruise && (dist > 260 || speed < 120);
    ship.braking = dist < 260 && speed > 160;
  } else {
    ship.thrusting = false;
    ship.braking = speed > 200;
  }
  return true;
}

export function updateShip(ship, world, input, dt, events) {
  const wasDocked = ship.docked;

  // Manual control overrides the autopilot while a key is held.
  let manual = false;
  if (input.left) { ship.angle -= SHIP.turnRate * dt; manual = true; }
  if (input.right) { ship.angle += SHIP.turnRate * dt; manual = true; }
  if (input.thrust) {
    ship.thrusting = true;
    manual = true;
  } else if (!ship.waypoint) {
    ship.thrusting = false;
  }
  ship.braking = !!input.brake;
  if (input.brake) manual = true;

  if (!manual && ship.waypoint) autopilotSteer(ship, dt, world);

  if (ship.thrusting && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * SHIP.thrustAccel * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.thrustAccel * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.thrustFuelPerSec * dt);
  }
  if (ship.braking) {
    const sp = Math.hypot(ship.vx, ship.vy);
    if (sp > 0.01) {
      const dec = Math.min(sp, SHIP.brakeAccel * dt);
      ship.vx -= (ship.vx / sp) * dec;
      ship.vy -= (ship.vy / sp) * dec;
    }
  }

  // Light drag keeps drift honest without killing it.
  const dragF = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= dragF;
  ship.vy *= dragF;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Helium-3 skim: crossing Mirell's ring band tops the tanks up.
  const mirell = world.worlds.find((w) => w.id === 'mirell');
  if (mirell) {
    const d = Math.hypot(ship.x - mirell.x, ship.y - mirell.y);
    const inBand = d > mirell.radius * 1.15 && d < mirell.radius * 1.65;
    if (inBand && ship.fuel < 100) {
      ship.fuel = Math.min(100, ship.fuel + SCAN.skimFuelPerSec * dt);
      ship.skimTimer += dt;
      if (ship.skimTimer > 6) {
        ship.skimTimer = 0;
        events.push({ type: 'skim', text: 'Skimming Helium-3 — tanks filling.' });
      }
    } else {
      ship.skimTimer = 0;
    }
  }

  // Planet collisions: bounce off, lose hull.
  for (const w of world.worlds) {
    const dx = ship.x - w.x;
    const dy = ship.y - w.y;
    const d = Math.hypot(dx, dy);
    const min = w.radius + SHIP.radius;
    if (d < min && d > 0.01) {
      const nx = dx / d;
      const ny = dy / d;
      ship.x = w.x + nx * min;
      ship.y = w.y + ny * min;
      const into = ship.vx * nx + ship.vy * ny;
      if (into < 0) {
        ship.vx -= 1.6 * into * nx;
        ship.vy -= 1.6 * into * ny;
        if (into < -60) {
          ship.hull = Math.max(0, ship.hull - 8);
          events.push({ type: 'hull', damage: 8, text: `Hull impact on ${w.name} — minus 8 hull.` });
        }
      }
    }
  }

  // Asteroid collisions: smaller hits, same idea.
  for (const a of world.asteroids) {
    const dx = ship.x - a.x;
    const dy = ship.y - a.y;
    const d = Math.hypot(dx, dy);
    const min = a.radius + SHIP.radius;
    if (d < min && d > 0.01) {
      const nx = dx / d;
      const ny = dy / d;
      ship.x = a.x + nx * min;
      ship.y = a.y + ny * min;
      const into = ship.vx * nx + ship.vy * ny;
      if (into < 0) {
        ship.vx -= 1.5 * into * nx;
        ship.vy -= 1.5 * into * ny;
        if (into < -50) {
          ship.hull = Math.max(0, ship.hull - ASTEROID.damage);
          events.push({ type: 'hull', damage: ASTEROID.damage, text: `Asteroid strike — minus ${ASTEROID.damage} hull.` });
        }
      }
    }
  }

  // Docking: slow and close to Hearthgate.
  const sd = Math.hypot(ship.x - world.station.x, ship.y - world.station.y);
  ship.docked = sd < STATION.dockRadius && speed < STATION.dockMaxSpeed;
  if (ship.docked && !wasDocked) {
    events.push({ type: 'dock', text: `Docked at ${world.station.name} — trade open (1/2/3).` });
  }
  if (ship.docked) {
    // Gentle settle while docked: stops a docking ship, but lets a
    // thrusting ship clear the dock without crawling.
    ship.vx *= 0.97;
    ship.vy *= 0.97;
  }
}
