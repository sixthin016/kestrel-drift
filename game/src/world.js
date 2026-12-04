// world.js — builds the Virelia Reach sector from one seed.
// One job: turn config tables + seed into the placed sector (worlds, station,
// anomalies, asteroids, stars, nebulae). Positions of named bodies are fixed.

import { WORLDS, ANOMALIES, STATION, SECTOR, ASTEROID } from './config.js';
import { makeRng } from './random.js';

export function createWorld(seed) {
  const rng = makeRng(seed);

  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    const count = layer === 0 ? 340 : layer === 1 ? 220 : 120;
    for (let i = 0; i < count; i++) {
      stars.push({
        x: rng.range(-SECTOR.width / 2, SECTOR.width / 2),
        y: rng.range(-SECTOR.height / 2, SECTOR.height / 2),
        layer,
        size: layer === 0 ? rng.range(0.6, 1.4) : layer === 1 ? rng.range(1.2, 2.2) : rng.range(1.8, 3.0),
        bright: rng.next() < (layer === 2 ? 0.35 : 0.08),
        twinkle: rng.range(0, Math.PI * 2),
      });
    }
  }

  const nebulae = [
    { x: -1900, y: 900, r: 1500, hue: 'rgba(46, 160, 170, 0.14)' },
    { x: 1900, y: -1600, r: 1300, hue: 'rgba(128, 84, 200, 0.14)' },
    { x: 400, y: 1900, r: 1100, hue: 'rgba(40, 120, 190, 0.12)' },
    { x: -2600, y: -1900, r: 1000, hue: 'rgba(200, 110, 60, 0.10)' },
    { x: 2800, y: 800, r: 1300, hue: 'rgba(200, 150, 70, 0.12)' },
  ];

  const asteroids = [];
  for (let i = 0; i < ASTEROID.count; i++) {
    // Two thirds of the rocks live in the Shatterfield belt, the rest drift free.
    let x, y;
    if (i < Math.floor(ASTEROID.count * 0.66)) {
      const a = rng.angle();
      const d = rng.range(60, 420);
      x = ANOMALIES[2].x + Math.cos(a) * d;
      y = ANOMALIES[2].y + Math.sin(a) * d;
    } else {
      x = rng.range(-SECTOR.width / 2, SECTOR.width / 2);
      y = rng.range(-SECTOR.height / 2, SECTOR.height / 2);
    }
    asteroids.push({
      x, y,
      radius: rng.range(ASTEROID.radiusMin, ASTEROID.radiusMax),
      angle: rng.angle(),
      spin: rng.range(-0.4, 0.4),
      vx: rng.range(-6, 6),
      vy: rng.range(-6, 6),
      shade: rng.range(0.5, 1),
    });
  }

  const worlds = WORLDS.map((w) => ({ ...w, charted: false, scan: 0, mineTimer: 0 }));
  const anomalies = ANOMALIES.map((a) => ({ ...a, charted: false, scan: 0, mineTimer: 0 }));
  const station = { ...STATION };

  return { seed, stars, nebulae, asteroids, worlds, anomalies, station };
}

export function allTargets(world) {
  return [...world.worlds, ...world.anomalies];
}

export function targetById(world, id) {
  return allTargets(world).find((t) => t.id === id) || null;
}

export function nearestTarget(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const t of allTargets(world)) {
    const d = Math.hypot(t.x - x, t.y - y) - t.radius;
    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }
  return { target: best, edgeDist: bestD };
}
