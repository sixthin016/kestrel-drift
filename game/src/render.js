// render.js — every pixel of the game, drawn on one canvas.
// One job: draw the sector (stars, nebulae, planets, station, anomalies,
// ship, effects) and the sector map. HUD text lives in the DOM, not here.

import { SHIP } from './config.js';

// ---------- camera helpers ----------

export function makeCamera() {
  return { x: 0, y: 0, zoom: 1 };
}

export function worldToScreen(cam, x, y, w, h) {
  return { x: (x - cam.x) * cam.zoom + w / 2, y: (y - cam.y) * cam.zoom + h / 2 };
}

export function screenToWorld(cam, x, y, w, h) {
  return { x: (x - w / 2) / cam.zoom + cam.x, y: (y - h / 2) / cam.zoom + cam.y };
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function ring(ctx, x, y, r, width, color) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

// Labels are never allowed to stack: each label claims a box; a collision
// pushes the new one down 18px until it is clear.
export function placeLabel(placed, x, y, w, h) {
  let yy = y;
  for (let tries = 0; tries < 12; tries++) {
    const hit = placed.some((b) => x < b.x + b.w && x + w > b.x && yy < b.y + b.h && yy + h > b.y);
    if (!hit) break;
    yy += 18;
  }
  placed.push({ x, y: yy, w, h });
  return yy;
}

// ---------- background ----------

function drawBackground(ctx, game, cam, w, h, now) {
  ctx.fillStyle = '#04060d';
  ctx.fillRect(0, 0, w, h);

  // Nebulae first: soft colour washes so no frame is dead black.
  for (const n of game.world.nebulae) {
    const s = worldToScreen(cam, n.x, n.y, w, h);
    const r = n.r * cam.zoom;
    if (s.x < -r || s.x > w + r || s.y < -r || s.y > h + r) continue;
    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r);
    g.addColorStop(0, n.hue);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(s.x - r, s.y - r, r * 2, r * 2);
  }

  // Three parallax star layers, denser than the void: 680 stars.
  for (const st of game.world.stars) {
    const par = 0.25 + st.layer * 0.25;
    const sx = ((st.x * par - cam.x * par) % (w + 80) + w + 80) % (w + 80) - 40;
    const sy = ((st.y * par - cam.y * par) % (h + 80) + h + 80) % (h + 80) - 40;
    const tw = 0.55 + 0.45 * Math.sin(now / 700 + st.twinkle);
    ctx.globalAlpha = tw * (st.layer === 2 ? 0.95 : 0.55 + st.layer * 0.15);
    ctx.fillStyle = st.bright ? '#dfeaff' : '#aebfe0';
    if (st.bright) {
      ctx.shadowColor = '#bcd2ff';
      ctx.shadowBlur = 6;
    }
    circle(ctx, sx, sy, st.size);
    ctx.shadowBlur = 0;
  }
  ctx.globalAlpha = 1;
}

// ---------- planets ----------

function drawAtmosphere(ctx, x, y, r, color) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 26;
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y, r + 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawTerminator(ctx, x, y, r) {
  const g = ctx.createRadialGradient(x - r * 0.55, y - r * 0.55, r * 0.2, x, y, r * 1.25);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.62, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = g;
  circle(ctx, x, y, r);
}

function clipDisc(ctx, x, y, r, draw) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  draw();
  ctx.restore();
}

function drawPlanetSurface(ctx, p, x, y, r, now) {
  const pal = p.palette;
  ctx.fillStyle = pal.base;
  circle(ctx, x, y, r);
  clipDisc(ctx, x, y, r, () => {
    if (p.kind === 'desert') {
      ctx.fillStyle = pal.dark;
      for (let i = 0; i < 5; i++) {
        const yy = y - r + (i + 0.5) * (2 * r / 5);
        ctx.beginPath();
        ctx.ellipse(x, yy, r * 1.05, r * 0.16, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(60,25,8,0.55)';
      circle(ctx, x - r * 0.35, y + r * 0.2, r * 0.14);
      circle(ctx, x + r * 0.45, y - r * 0.35, r * 0.1);
      circle(ctx, x + r * 0.1, y + r * 0.55, r * 0.08);
      ctx.fillStyle = pal.light;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.ellipse(x, y - r * 0.55, r * 0.9, r * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (p.kind === 'ocean') {
      ctx.strokeStyle = pal.dark;
      ctx.lineWidth = r * 0.1;
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(x + (i - 1.5) * r * 0.35, y + (i % 2 ? -r * 0.2 : r * 0.25), r * 0.42, 0.6 + i, 3.6 + i);
        ctx.stroke();
      }
      ctx.strokeStyle = pal.light;
      ctx.lineWidth = r * 0.05;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(x - r * 0.3 + i * r * 0.3, y - r * 0.1 + (i % 2) * r * 0.3, r * 0.3, 1.2 + i, 3.4 + i);
        ctx.stroke();
      }
      // Polar ice caps.
      ctx.fillStyle = 'rgba(240,248,255,0.9)';
      ctx.beginPath();
      ctx.ellipse(x, y - r * 0.94, r * 0.62, r * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x, y + r * 0.94, r * 0.5, r * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'volcanic') {
      ctx.strokeStyle = '#ff5a1e';
      ctx.lineWidth = Math.max(2, r * 0.035);
      ctx.shadowColor = '#ff6a00';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.7, y - r * 0.2);
      ctx.lineTo(x - r * 0.2, y + r * 0.1);
      ctx.lineTo(x + r * 0.2, y - r * 0.3);
      ctx.lineTo(x + r * 0.75, y + r * 0.25);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - r * 0.4, y + r * 0.6);
      ctx.lineTo(x + r * 0.1, y + r * 0.3);
      ctx.lineTo(x + r * 0.6, y + r * 0.65);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ff8a3c';
      circle(ctx, x - r * 0.2, y + r * 0.1, r * 0.09);
      circle(ctx, x + r * 0.45, y - r * 0.4, r * 0.07);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      circle(ctx, x + r * 0.3, y + r * 0.5, r * 0.12);
    } else if (p.kind === 'gas-giant') {
      const bands = [pal.light, pal.base, pal.dark, pal.light, pal.base, pal.dark, pal.light];
      bands.forEach((c, i) => {
        ctx.fillStyle = c;
        const yy = y - r + (i + 0.5) * (2 * r / bands.length);
        ctx.fillRect(x - r, yy - r / bands.length, r * 2, (2 * r) / bands.length + 1);
      });
      // Storm spot.
      ctx.fillStyle = 'rgba(255,236,180,0.9)';
      ctx.beginPath();
      ctx.ellipse(x + r * 0.35, y + r * 0.3, r * 0.22, r * 0.12, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(140,90,30,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x + r * 0.35, y + r * 0.3, r * 0.22, r * 0.12, -0.2, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'ice') {
      ctx.fillStyle = pal.light;
      ctx.globalAlpha = 0.85;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.4;
        const cx = x + Math.cos(a) * r * 0.45;
        const cy = y + Math.sin(a) * r * 0.45;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r * 0.22);
        ctx.lineTo(cx + r * 0.2, cy + r * 0.14);
        ctx.lineTo(cx - r * 0.2, cy + r * 0.14);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      circle(ctx, x - r * 0.3, y - r * 0.4, 2.5);
      circle(ctx, x + r * 0.4, y + r * 0.1, 2);
      circle(ctx, x + r * 0.1, y + r * 0.5, 2.5);
    } else if (p.kind === 'jungle') {
      ctx.fillStyle = pal.dark;
      for (let i = 0; i < 4; i++) {
        const a = i * 1.7;
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.35, r * 0.42, r * 0.26, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = pal.light;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(x - r * 0.25, y - r * 0.3, r * 0.4, r * 0.18, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = r * 0.05;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(x + r * 0.2, y - r * 0.45, r * 0.3, 0.4, 2.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x - r * 0.35, y + r * 0.4, r * 0.24, 2.2, 4.4);
      ctx.stroke();
    } else if (p.kind === 'dead') {
      ctx.fillStyle = 'rgba(40,40,38,0.6)';
      circle(ctx, x - r * 0.3, y - r * 0.2, r * 0.16);
      circle(ctx, x + r * 0.4, y + r * 0.3, r * 0.12);
      circle(ctx, x + r * 0.05, y - r * 0.55, r * 0.09);
      circle(ctx, x - r * 0.55, y + r * 0.45, r * 0.08);
      // Buried machine glints.
      const pulse = 0.5 + 0.5 * Math.sin(now / 500);
      ctx.fillStyle = `rgba(140,220,255,${0.5 + 0.5 * pulse})`;
      circle(ctx, x + r * 0.15, y + r * 0.35, 2.5);
      circle(ctx, x - r * 0.45, y - r * 0.1, 2);
    }
  });
  drawTerminator(ctx, x, y, r);
  drawAtmosphere(ctx, x, y, r, pal.atmosphere);
}

function drawRings(ctx, p, x, y, r) {
  // Back half of the ring, drawn before the disc in the caller; this is the
  // front half. Kept as one helper drawing both arcs with a tilt.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.32);
  ctx.strokeStyle = 'rgba(232,205,150,0.85)';
  ctx.lineWidth = r * 0.1;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.9, r * 0.42, 0, 0, Math.PI);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(190,150,95,0.7)';
  ctx.lineWidth = r * 0.05;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.65, r * 0.36, 0, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawPlanet(ctx, p, game, cam, w, h, now, placed) {
  const s = worldToScreen(cam, p.x, p.y, w, h);
  const r = p.radius * cam.zoom;
  if (s.x < -r * 2.2 || s.x > w + r * 2.2 || s.y < -r * 2.2 || s.y > h + r * 2.2) return;
  if (p.kind === 'gas-giant') {
    // Ring back half behind the disc.
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(-0.32);
    ctx.strokeStyle = 'rgba(232,205,150,0.55)';
    ctx.lineWidth = r * 0.1;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.9, r * 0.42, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  drawPlanetSurface(ctx, p, s.x, s.y, r, now);
  if (p.kind === 'gas-giant') drawRings(ctx, p, s.x, s.y, r);
  // Charted seal.
  if (p.charted) {
    ctx.save();
    ctx.strokeStyle = '#7dff9a';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(s.x, s.y, r + 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
  // Name label: above the disc, never on it, never off the frame's edge.
  // Skipped while this planet is being scanned — the scan block names it.
  const ship = game.ship;
  if (game.scanTarget === p && p.scan > 0) return;
  const dist = Math.round(Math.hypot(p.x - ship.x, p.y - ship.y));
  ctx.font = '600 13px system-ui, sans-serif';
  const nameW = ctx.measureText(p.name).width;
  const lx = Math.max(8, Math.min(w - nameW - 8, s.x - nameW / 2)) - 4;
  const ly = placeLabel(placed, lx, s.y - r - 34, nameW + 8, 30);
  ctx.fillStyle = p.charted ? '#7dff9a' : '#ffd97a';
  ctx.fillText(p.name, lx + 4, ly + 13);
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(220,230,245,0.75)';
  const dText = `${dist}u${p.charted ? ' · ✓ charted' : ''}`;
  const dW = ctx.measureText(dText).width;
  const dx0 = Math.max(8, Math.min(w - dW - 8, s.x - dW / 2));
  ctx.fillText(dText, dx0, ly + 27);
}

// ---------- station & anomalies ----------

function drawStation(ctx, st, game, cam, w, h, now, placed) {
  const s = worldToScreen(cam, st.x, st.y, w, h);
  const r = st.radius * cam.zoom;
  if (s.x < -r * 3 || s.x > w + r * 3 || s.y < -r * 3 || s.y > h + r * 3) return;
  ctx.save();
  ctx.translate(s.x, s.y);
  // Habitat ring.
  ctx.strokeStyle = '#c8d4e8';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#5a6b85';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
  ctx.stroke();
  // Spine + dock arms.
  ctx.fillStyle = '#8fa0b8';
  ctx.fillRect(-r * 0.08, -r * 0.9, r * 0.16, r * 1.8);
  ctx.fillRect(-r * 0.9, -r * 0.08, r * 1.8, r * 0.16);
  ctx.fillStyle = '#dfe8f5';
  circle(ctx, 0, 0, r * 0.2);
  // Dock lights blink.
  const blink = Math.sin(now / 280) > 0;
  ctx.fillStyle = blink ? '#ffd24d' : '#7a5a1e';
  circle(ctx, -r * 0.9, 0, 4);
  circle(ctx, r * 0.9, 0, 4);
  circle(ctx, 0, -r * 0.9, 4);
  circle(ctx, 0, r * 0.9, 4);
  // Windows on the ring.
  ctx.fillStyle = '#ffe9a8';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    circle(ctx, Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, 2.5);
  }
  ctx.restore();
  ctx.font = '600 13px system-ui, sans-serif';
  const nameW = ctx.measureText(st.name).width;
  const ly = placeLabel(placed, s.x - nameW / 2 - 4, s.y + r + 14, nameW + 8, 16);
  ctx.fillStyle = '#9fd0ff';
  ctx.fillText(st.name, s.x - nameW / 2, ly + 13);
  if (game.ship.docked) {
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillStyle = '#7dff9a';
    const t = 'DOCKED — trade open (1/2/3)';
    ctx.fillText(t, s.x - ctx.measureText(t).width / 2, s.y - r - 26);
  }
}

function drawAnomaly(ctx, a, game, cam, w, h, now, placed) {
  const s = worldToScreen(cam, a.x, a.y, w, h);
  const r = a.radius * cam.zoom;
  if (s.x < -r * 3 || s.x > w + r * 3 || s.y < -r * 3 || s.y > h + r * 3) return;
  ctx.save();
  if (a.kind === 'derelict') {
    ctx.translate(s.x, s.y);
    ctx.rotate(0.5);
    ctx.fillStyle = '#6a7078';
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, -r * 0.18);
    ctx.lineTo(r * 0.4, -r * 0.22);
    ctx.lineTo(r * 0.9, 0);
    ctx.lineTo(r * 0.4, r * 0.22);
    ctx.lineTo(-r * 0.9, r * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a3e44';
    ctx.fillRect(-r * 0.1, -r * 0.5, r * 0.2, r * 0.32);
    const blink = Math.sin(now / 400) > 0;
    ctx.fillStyle = blink ? '#ff5a4d' : '#5a1e18';
    circle(ctx, r * 0.55, -r * 0.1, 3);
  } else if (a.kind === 'signal') {
    const pulse = (now / 1400) % 1;
    ctx.strokeStyle = `rgba(190,140,255,${0.9 - pulse * 0.7})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const rr = r * (0.35 + ((pulse + i / 3) % 1) * 0.8);
      ctx.beginPath();
      ctx.arc(s.x, s.y, rr, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#d9b8ff';
    circle(ctx, s.x, s.y, 5);
  } else if (a.kind === 'belt') {
    ctx.strokeStyle = 'rgba(200,170,255,0.6)';
    ctx.setLineDash([6, 8]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
  if (a.kind === 'belt') return; // belt label comes from the map, not the play view
  ctx.font = '600 13px system-ui, sans-serif';
  const nameW = ctx.measureText(a.name).width;
  const ly = placeLabel(placed, s.x - nameW / 2 - 4, s.y + r * 0.6 + 10, nameW + 8, 16);
  ctx.fillStyle = a.charted ? '#7dff9a' : '#d9b8ff';
  ctx.fillText(a.name, s.x - nameW / 2, ly + 13);
}

function drawAsteroids(ctx, game, cam, w, h, now) {
  for (const a of game.world.asteroids) {
    const s = worldToScreen(cam, a.x, a.y, w, h);
    const r = a.radius * cam.zoom;
    if (s.x < -r - 20 || s.x > w + r + 20 || s.y < -r - 20 || s.y > h + r + 20) continue;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(a.angle + now * 0.0001 * a.spin);
    ctx.fillStyle = `rgb(${Math.floor(96 * a.shade)},${Math.floor(94 * a.shade)},${Math.floor(88 * a.shade)})`;
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.4);
    ctx.lineTo(-r * 0.3, -r);
    ctx.lineTo(r * 0.8, -r * 0.5);
    ctx.lineTo(r, r * 0.4);
    ctx.lineTo(r * 0.2, r);
    ctx.lineTo(-r * 0.8, r * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

// ---------- ship, particles, scan, waypoint ----------

function drawShip(ctx, game, cam, w, h, now) {
  const ship = game.ship;
  const s = worldToScreen(cam, ship.x, ship.y, w, h);
  const R = SHIP.radius * SHIP.visualScale * cam.zoom;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(ship.angle + Math.PI / 2);
  // Thruster flame: longer and brighter while burning.
  if (ship.thrusting && ship.fuel > 0) {
    const flick = 0.8 + 0.4 * Math.sin(now / 40);
    const len = R * 2.1 * flick;
    const g = ctx.createLinearGradient(0, R * 0.8, 0, R * 0.8 + len);
    g.addColorStop(0, 'rgba(255,220,120,0.95)');
    g.addColorStop(0.5, 'rgba(255,140,50,0.8)');
    g.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-R * 0.34, R * 0.7);
    ctx.lineTo(0, R * 0.8 + len);
    ctx.lineTo(R * 0.34, R * 0.7);
    ctx.closePath();
    ctx.fill();
  }
  // Dart silhouette.
  ctx.fillStyle = '#e8eef7';
  ctx.strokeStyle = '#5a6b85';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -R);
  ctx.lineTo(R * 0.72, R * 0.7);
  ctx.lineTo(R * 0.3, R * 0.42);
  ctx.lineTo(-R * 0.3, R * 0.42);
  ctx.lineTo(-R * 0.72, R * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#57b6ff';
  circle(ctx, 0, -R * 0.32, R * 0.16);
  ctx.restore();
  // Engine trail.
  ctx.save();
  for (const p of game.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.55;
    ctx.fillStyle = p.color;
    circle(ctx, (p.x - cam.x) * cam.zoom + w / 2, (p.y - cam.y) * cam.zoom + h / 2, p.size * cam.zoom);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawScan(ctx, game, cam, w, h, now) {
  const target = game.scanTarget;
  // Only draw while a scan is actually in progress; a fresh 0% ring would
  // clutter every frame the ship merely flies past a world.
  if (!target || target.charted || target.scan <= 0) { game._scanBlock = null; return; }
  const s = worldToScreen(cam, target.x, target.y, w, h);
  const r = target.radius * cam.zoom;
  const frac = target.scan / 100;
  // Scan ring.
  ctx.save();
  ctx.strokeStyle = 'rgba(120,220,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r + 26, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120,220,255,0.25)';
  ctx.beginPath();
  ctx.arc(s.x, s.y, r + 26, 0, Math.PI * 2);
  ctx.stroke();
  // Beam from ship to target.
  const ship = worldToScreen(cam, game.ship.x, game.ship.y, w, h);
  const g = ctx.createLinearGradient(ship.x, ship.y, s.x, s.y);
  g.addColorStop(0, 'rgba(120,220,255,0.7)');
  g.addColorStop(1, 'rgba(120,220,255,0.08)');
  ctx.strokeStyle = g;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(s.x, s.y);
  ctx.stroke();
  ctx.restore();
  // Big percent + resource line, clear of the disc.
  const pct = `${Math.floor(target.scan)}%`;
  ctx.font = '700 34px system-ui, sans-serif';
  ctx.fillStyle = '#bfe9ff';
  const pw = ctx.measureText(pct).width;
  const tx = Math.min(Math.max(s.x - pw / 2, 16), w - pw - 16);
  const ty = Math.max(s.y - r - 64, 70);
  ctx.fillText(pct, tx, ty);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(220,235,250,0.9)';
  const res = target.resource
    ? `Resource: ${target.resource} · ${target.price}¢/unit`
    : `Scanning ${target.name}…`;
  ctx.fillText(res, tx, ty + 22);
  const hint = `Hold E — scan ${target.name} · F — mine`;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(220,235,250,0.75)';
  ctx.fillText(hint, tx, ty + 40);
  // Remember the block so edge markers can dodge it.
  const bw = Math.max(pw, ctx.measureText(res).width, ctx.measureText(hint).width) + 8;
  game._scanBlock = { x: tx - 4, y: ty - 38, w: bw, h: 86 };
}

function drawWaypoint(ctx, game, cam, w, h) {
  const wp = game.ship.waypoint;
  if (!wp) return;
  const from = worldToScreen(cam, game.ship.x, game.ship.y, w, h);
  const to = worldToScreen(cam, wp.x, wp.y, w, h);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,217,122,0.8)';
  ctx.setLineDash([7, 7]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.translate(to.x, to.y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#ffd97a';
  ctx.fillRect(-6, -6, 12, 12);
  ctx.restore();
  if (wp.label) {
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillStyle = '#ffd97a';
    ctx.fillText(`WAYPOINT — ${wp.label}`, to.x + 14, to.y - 10);
  }
}

// ---------- edge markers ----------

function drawEdgeMarkers(ctx, game, cam, w, h) {
  const ship = game.ship;
  const placed = [];
  const targets = [...game.world.worlds, ...game.world.anomalies, game.world.station];
  for (const t of targets) {
    const s = worldToScreen(cam, t.x, t.y, w, h);
    const r = (t.radius || 100) * cam.zoom;
    if (s.x > -r && s.x < w + r && s.y > -r && s.y < h + r) continue; // on screen
    const dx = t.x - ship.x;
    const dy = t.y - ship.y;
    const dist = Math.round(Math.hypot(dx, dy));
    const ang = Math.atan2(dy, dx);
    const m = 46;
    let mx = w / 2 + Math.cos(ang) * (w / 2 - m);
    let my = h / 2 + Math.sin(ang) * (h / 2 - m);
    mx = Math.max(74, Math.min(w - 74, mx));
    my = Math.max(64, Math.min(h - 48, my));
    // Dodge the log panel (right side, top): pull in and right-align.
    let alignRight = false;
    if (mx > 880 && my < 350) {
      mx = 880;
      alignRight = true;
    }
    // Dodge the trade panel (bottom-left, only while docked).
    if (game.ship.docked && mx < 340 && my > h - 300) {
      my = h - 300;
    }
    // Stagger: no two markers share a corner.
    for (let tries = 0; tries < 8; tries++) {
      const hit = placed.some((b) => Math.abs(b.x - mx) < 30 && Math.abs(b.y - my) < 26);
      if (!hit) break;
      my += 36;
      if (my > h - 48) { my = 64; mx = Math.max(74, mx - 120); }
    }
    // Dodge the scan block (percent + resource lines) while a scan runs.
    // The LABEL is what reaches into the block, not the triangle: test the
    // label's own box, and push the whole marker down when they intersect.
    const sb = game._scanBlock;
    ctx.font = '600 12px system-ui, sans-serif';
    const label = `${t.name} ${dist}u`;
    const lw = ctx.measureText(label).width;
    let lx = alignRight ? mx - lw - 18 : mx + 14;
    if (lx + lw > w - 8) lx = mx - lw - 18;
    if (sb && lx < sb.x + sb.w + 6 && lx + lw > sb.x - 6 && my - 5 < sb.y + sb.h + 6 && my + 11 > sb.y - 6) {
      // First try flipping the label to the left of the marker; only push
      // the marker down when that still collides (pushing down can land
      // the label on a planet's rim).
      const lxLeft = mx - lw - 18;
      if (lxLeft >= 8 && !(lxLeft < sb.x + sb.w + 6 && lxLeft + lw > sb.x - 6)) {
        lx = lxLeft;
      } else {
        my = sb.y + sb.h + 26;
        if (my > h - 48) my = Math.max(64, sb.y - 30);
      }
    }
    placed.push({ x: mx, y: my });
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(ang);
    ctx.fillStyle = t.charted ? '#7dff9a' : '#ffd97a';
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, -7);
    ctx.lineTo(-8, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillStyle = t.charted ? '#7dff9a' : '#ffd97a';
    const ly = placeLabel(placed, lx - 2, my - 5, lw + 4, 16) + 12;
    ctx.fillText(label, lx, ly);
  }
}

// ---------- banner & vignette ----------

function drawBanner(ctx, game, w, now) {
  const b = game.survey.banner;
  if (!b) return;
  const elapsed = game.elapsed;
  if (elapsed > b.until) return;
  const alpha = Math.min(1, (b.until - elapsed) / 0.4);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '700 26px system-ui, sans-serif';
  const tw = ctx.measureText(b.text).width;
  ctx.fillStyle = 'rgba(6,12,20,0.82)';
  ctx.fillRect(w / 2 - tw / 2 - 22, 96, tw + 44, 46);
  ctx.strokeStyle = '#ffd97a';
  ctx.lineWidth = 2;
  ctx.strokeRect(w / 2 - tw / 2 - 22, 96, tw + 44, 46);
  ctx.fillStyle = '#ffd97a';
  ctx.fillText(b.text, w / 2 - tw / 2, 126);
  ctx.restore();
}

function drawVignette(ctx, w, h) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// ---------- play view ----------

export function drawPlay(ctx, game, w, h, now) {
  const cam = game.camera;
  const placed = [];
  drawBackground(ctx, game, cam, w, h, now);
  drawAsteroids(ctx, game, cam, w, h, now);
  for (const p of game.world.worlds) drawPlanet(ctx, p, game, cam, w, h, now, placed);
  drawStation(ctx, game.world.station, game, cam, w, h, now, placed);
  for (const a of game.world.anomalies) drawAnomaly(ctx, a, game, cam, w, h, now, placed);
  drawWaypoint(ctx, game, cam, w, h);
  drawShip(ctx, game, cam, w, h, now);
  drawScan(ctx, game, cam, w, h, now);
  if (game.screen !== 'title') drawEdgeMarkers(ctx, game, cam, w, h);
  drawBanner(ctx, game, w, now);
  if (game.screen === 'title') {
    ctx.fillStyle = 'rgba(3,5,10,0.55)';
    ctx.fillRect(0, 0, w, h);
  }
  drawVignette(ctx, w, h);
}

// ---------- sector map ----------

export function drawMap(ctx, game, w, h, now) {
  const world = game.world;
  const padLeft = 90;
  const padRight = 390;
  const padTop = 142;
  const padBottom = 90;
  const mapW = w - padLeft - padRight;
  const mapH = h - padTop - padBottom;
  const scale = Math.min(mapW / 6800, mapH / 5200);
  const ox = padLeft + (mapW - 6800 * scale) / 2;
  const oy = padTop + (mapH - 5200 * scale) / 2;
  const toMap = (x, y) => ({ x: ox + (x + 3400) * scale, y: oy + (y + 2600) * scale });

  ctx.fillStyle = 'rgba(4,7,14,0.94)';
  ctx.fillRect(0, 0, w, h);

  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillStyle = '#ffd97a';
  ctx.textAlign = 'center';
  ctx.fillText('VIRELIA REACH — SECTOR MAP', padLeft + mapW / 2, 62);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(220,230,245,0.8)';
  ctx.fillText('Click a target to set a waypoint · M to close', padLeft + mapW / 2, 86);
  ctx.textAlign = 'left';

  // Faint nebula washes behind the dots.
  for (const n of world.nebulae) {
    const s = toMap(n.x, n.y);
    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, n.r * scale);
    g.addColorStop(0, n.hue);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(s.x - n.r * scale, s.y - n.r * scale, n.r * scale * 2, n.r * scale * 2);
  }

  // Route: Kestrel -> next two uncharted targets, with a distance per leg.
  const uncharted = [...world.worlds, ...world.anomalies].filter((t) => !t.charted);
  const route = uncharted
    .map((t) => ({ t, d: Math.hypot(t.x - game.ship.x, t.y - game.ship.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 2)
    .map((e) => e.t);
  if (route.length) {
    ctx.save();
    ctx.strokeStyle = '#ffd97a';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    let px = game.ship.x;
    let py = game.ship.y;
    let from = toMap(px, py);
    ctx.moveTo(from.x, from.y);
    for (const t of route) {
      const s = toMap(t.x, t.y);
      ctx.lineTo(s.x, s.y);
      const leg = Math.round(Math.hypot(t.x - px, t.y - py));
      const mx = (from.x + s.x) / 2;
      const my = (from.y + s.y) / 2 - 8;
      ctx.font = '11px system-ui, sans-serif';
      const legText = `${leg}u`;
      const legW = ctx.measureText(legText).width;
      ctx.fillStyle = 'rgba(4,7,14,0.85)';
      ctx.fillRect(mx - legW / 2 - 3, my - 11, legW + 6, 14);
      ctx.fillStyle = '#ffd97a';
      ctx.fillText(legText, mx - legW / 2, my);
      px = t.x;
      py = t.y;
      from = s;
    }
    ctx.stroke();
    ctx.restore();
  }

  // Worlds.
  for (const p of world.worlds) {
    const s = toMap(p.x, p.y);
    const r = Math.max(5, p.radius * scale * 1.4);
    ctx.fillStyle = p.palette.base;
    circle(ctx, s.x, s.y, r);
    ctx.strokeStyle = p.charted ? '#7dff9a' : '#ffd97a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r + 2.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillStyle = p.charted ? '#7dff9a' : '#e8eef7';
    ctx.fillText(p.name, s.x + r + 6, s.y + 4);
  }
  // Station.
  {
    const s = toMap(world.station.x, world.station.y);
    ctx.fillStyle = '#9fd0ff';
    ctx.fillRect(s.x - 5, s.y - 5, 10, 10);
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillText(world.station.name, s.x + 10, s.y + 16);
  }
  // Anomalies with distinct glyphs.
  for (const a of world.anomalies) {
    const s = toMap(a.x, a.y);
    ctx.strokeStyle = a.charted ? '#7dff9a' : '#d9b8ff';
    ctx.fillStyle = a.charted ? '#7dff9a' : '#d9b8ff';
    if (a.kind === 'derelict') {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(0.5);
      ctx.fillRect(-9, -2.5, 18, 5);
      ctx.restore();
    } else if (a.kind === 'signal') {
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(s.x, s.y, 8, 0, Math.PI * 2);
      ctx.stroke();
    } else if (a.kind === 'belt') {
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#c8aaff';
      circle(ctx, s.x - 8, s.y + 6, 1.8);
      circle(ctx, s.x + 9, s.y - 5, 1.8);
      circle(ctx, s.x + 2, s.y + 10, 1.5);
    }
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillText(a.name, s.x + 12, s.y + 4);
  }
  // Ship marker.
  {
    const s = toMap(game.ship.x, game.ship.y);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(game.ship.angle + Math.PI / 2);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 7);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('KESTREL', s.x + 10, s.y - 6);
  }
  // Legend.
  const lx = padLeft;
  const ly = h - 58;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = '#7dff9a';
  ctx.fillText('● charted', lx, ly);
  ctx.fillStyle = '#ffd97a';
  ctx.fillText('● uncharted', lx + 90, ly);
  ctx.fillStyle = '#9fd0ff';
  ctx.fillText('■ Hearthgate', lx + 200, ly);
  ctx.fillStyle = '#d9b8ff';
  ctx.fillText('◆ anomaly', lx + 300, ly);
  ctx.fillStyle = 'rgba(220,230,245,0.8)';
  ctx.fillText(`Charted ${game.survey.chartedCount}/10 · Route to the nearest uncharted targets`, lx, ly + 20);
}
