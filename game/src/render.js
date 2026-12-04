// STARWARD SURVEY — the renderer. Everything on the canvas is drawn from world state plus
// a cosmetic tick, so a staged screenshot frame and a live frame are the same picture.
// No game rules live here: this file only looks at the world and paints it.
import { BEACONS_TO_WIN, COLOURS, ECONOMY, FUEL_MAX, GALAXY, HULL_MAX, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, SHIP } from './config.js';
import { mulberry32, range } from './random.js';

const KIND_PAINT = {
  verdant: ['#9be15d', '#2f7a3d', '#14532d'],
  ocean: ['#7dd3fc', '#2563eb', '#172554'],
  desert: ['#fcd34d', '#b45309', '#451a03'],
  frozen: ['#e0f2fe', '#7dd3fc', '#0c2d48'],
  volcanic: ['#fca5a5', '#dc2626', '#450a0a'],
  barren: ['#d6d3d1', '#78716c', '#292524'],
  gasgiant: ['#fcd9b8', '#c084fc', '#3b0764'],
};

let backdrop = null;

/** The starfield and nebulae for one seed, rebuilt only when the seed changes. */
function ensureBackdrop(seed) {
  if (backdrop && backdrop.seed === seed) return backdrop;
  const rng = mulberry32(seed * 7919 + 13);
  const nebulae = [];
  const nebulaColours = ['rgba(56,89,199,', 'rgba(124,58,237,', 'rgba(13,148,136,', 'rgba(190,60,120,', 'rgba(30,64,175,'];
  for (let i = 0; i < 18; i += 1) {
    nebulae.push({
      x: range(rng, 0, GALAXY.width), y: range(rng, 0, GALAXY.height),
      r: range(rng, 500, 1250), colour: nebulaColours[i % nebulaColours.length], a: range(rng, 0.05, 0.13),
    });
  }
  const layers = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const stars = [];
    for (let i = 0; i < 320; i += 1) {
      stars.push({ x: range(rng, 0, GALAXY.width), y: range(rng, 0, GALAXY.height), r: range(rng, 0.5, 1.7), phase: range(rng, 0, 6.28) });
    }
    layers.push(stars);
  }
  backdrop = { seed, nebulae, layers };
  return backdrop;
}

function fmtClock(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

export class Renderer {
  constructor() {
    this.tick = 0;
  }

  draw(ctx, world, width, height) {
    this.tick += 1;
    const ship = world.ship;
    const camX = Math.max(0, Math.min(GALAXY.width - width, ship.x - width / 2));
    const camY = Math.max(0, Math.min(GALAXY.height - height, ship.y - height / 2));
    this.camX = camX;
    this.camY = camY;
    const bd = ensureBackdrop(world.seed);

    ctx.fillStyle = COLOURS.space;
    ctx.fillRect(0, 0, width, height);

    // Nebulae drift at half parallax; the star layers at three depths behind them.
    for (const n of bd.nebulae) {
      const x = n.x - camX * 0.45;
      const y = n.y - camY * 0.45;
      if (x < -n.r || y < -n.r || x > width + n.r || y > height + n.r) continue;
      const g = ctx.createRadialGradient(x, y, 0, x, y, n.r);
      g.addColorStop(0, n.colour + n.a + ')');
      g.addColorStop(1, n.colour + '0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - n.r, y - n.r, n.r * 2, n.r * 2);
    }
    bd.layers.forEach((stars, layer) => {
      const par = 0.55 + layer * 0.18;
      ctx.fillStyle = '#cfe4ff';
      for (const s of stars) {
        const x = s.x - camX * par;
        const y = s.y - camY * par;
        if (x < -3 || y < -3 || x > width + 3 || y > height + 3) continue;
        const tw = 0.55 + 0.45 * Math.sin(world.time * 1.7 + s.phase);
        ctx.globalAlpha = (0.25 + layer * 0.3) * tw;
        ctx.beginPath();
        ctx.arc(x, y, s.r, 0, 6.2832);
        ctx.fill();
      }
    });
    ctx.globalAlpha = 1;

    const toScreen = (x, y) => [x - camX, y - camY];

    // Orbit rings and suns.
    for (const system of world.systems) {
      const [sx, sy] = toScreen(system.x, system.y);
      if (sx < -500 || sy < -500 || sx > width + 500 || sy > height + 500) continue;
      ctx.strokeStyle = 'rgba(125, 160, 220, 0.10)';
      ctx.lineWidth = 1;
      for (const pid of system.planets || []) {
        const p = world.planets[pid];
        ctx.beginPath();
        ctx.arc(sx, sy, Math.hypot(p.x - system.x, p.y - system.y), 0, 6.2832);
        ctx.stroke();
      }
      const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, system.starRadius * 4.6);
      glow.addColorStop(0, 'rgba(255, 240, 200, 0.5)');
      glow.addColorStop(0.25, 'rgba(255, 210, 130, 0.16)');
      glow.addColorStop(1, 'rgba(255, 210, 130, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sx - system.starRadius * 4.6, sy - system.starRadius * 4.6, system.starRadius * 9.2, system.starRadius * 9.2);
      const body = ctx.createRadialGradient(sx - system.starRadius * 0.3, sy - system.starRadius * 0.3, 1, sx, sy, system.starRadius);
      body.addColorStop(0, '#fffbe8');
      body.addColorStop(0.55, system.starColour);
      body.addColorStop(1, 'rgba(255, 170, 60, 0.9)');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(sx, sy, system.starRadius, 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = 'rgba(219, 231, 255, 0.75)';
      ctx.font = '11px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(system.name.toUpperCase(), sx, sy - system.starRadius - 12);
    }

    // The dashed nav course to the world the captain has laid in.
    const nav = world.navTargetId !== null ? world.planetById(world.navTargetId) : null;
    if (nav && world.screen === SCREEN_PLAY) {
      const [x1, y1] = toScreen(ship.x, ship.y);
      const [x2, y2] = toScreen(nav.x, nav.y);
      ctx.strokeStyle = 'rgba(94, 234, 212, 0.5)';
      ctx.setLineDash([7, 9]);
      ctx.lineDashOffset = -this.tick * 0.35;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(94, 234, 212, 0.85)';
      ctx.beginPath();
      ctx.arc(x2, y2, nav.radius + 10 + Math.sin(world.time * 3) * 2, 0, 6.2832);
      ctx.stroke();
    }

    // Planets.
    for (const p of world.planets) {
      const [x, y] = toScreen(p.x, p.y);
      if (x < -90 || y < -90 || x > width + 90 || y > height + 90) continue;
      this.drawPlanet(ctx, world, p, x, y);
    }

    // Asteroids.
    ctx.fillStyle = '#8d8578';
    for (const a of world.asteroids) {
      const [x, y] = toScreen(a.x, a.y);
      if (x < -30 || y < -30 || x > width + 30 || y > height + 30) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a.rot);
      ctx.beginPath();
      const jag = 0.72 + a.jag * 0.4;
      for (let i = 0; i < 7; i += 1) {
        const ang = (i / 7) * 6.2832;
        const r = a.radius * (i % 2 === 0 ? 1 : jag);
        if (i === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
        else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
      }
      ctx.closePath();
      ctx.fillStyle = '#7a7264';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.stroke();
      ctx.restore();
    }

    // Meridian Station, turning slowly on its ring.
    {
      const [x, y] = toScreen(world.station.x, world.station.y);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(world.time * 0.15);
      ctx.strokeStyle = COLOURS.teal;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, 6.2832);
      ctx.stroke();
      for (let i = 0; i < 3; i += 1) {
        ctx.rotate(2.094);
        ctx.strokeRect(15, -3.5, 17, 7);
      }
      ctx.restore();
      ctx.fillStyle = COLOURS.teal;
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, 6.2832);
      ctx.fill();
      ctx.font = '11px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MERIDIAN STATION', x, y - 40);
    }

    // The scan link and its progress rings, while a lock is being held.
    const action = world.currentAction();
    if ((action.kind === 'scan' || action.kind === 'harvest') && action.planet) {
      const [x1, y1] = toScreen(ship.x, ship.y);
      const [x2, y2] = toScreen(action.planet.x, action.planet.y);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      const pr = action.planet.radius + 13;
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x2, y2, pr, 0, 6.2832);
      ctx.stroke();
      ctx.strokeStyle = COLOURS.amber;
      ctx.beginPath();
      ctx.arc(x2, y2, pr, -Math.PI / 2, -Math.PI / 2 + action.progress * 6.2832);
      ctx.stroke();
      const pulse = ((world.time * 0.7) % 1) * (action.planet.radius + 42);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.3)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x2, y2, pulse, 0, 6.2832);
      ctx.stroke();
    }

    this.drawShip(ctx, world, toScreen(ship.x, ship.y));

    if (world.screen === SCREEN_PLAY || world.screen === SCREEN_WIN || world.screen === SCREEN_OVER) {
      this.drawHud(ctx, world, width, height);
    }
    if (world.screen === SCREEN_TITLE) this.drawTitle(ctx, world, width, height);
    if (world.screen === SCREEN_WIN) this.drawEnd(ctx, world, width, height, true);
    if (world.screen === SCREEN_OVER) this.drawEnd(ctx, world, width, height, false);

    // Vignette, to keep the eye in the frame.
    const v = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.42, width / 2, height / 2, Math.max(width, height) * 0.78);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, width, height);
  }

  drawPlanet(ctx, world, p, x, y) {
    const [hi, mid, low] = KIND_PAINT[p.kind];
    const system = world.systems[p.systemId];
    const lx = system.x - p.x;
    const ly = system.y - p.y;
    const llen = Math.hypot(lx, ly) || 1;
    const gx = x + (lx / llen) * p.radius * 0.45;
    const gy = y + (ly / llen) * p.radius * 0.45;
    const halo = ctx.createRadialGradient(x, y, p.radius * 0.8, x, y, p.radius * 1.9);
    halo.addColorStop(0, 'rgba(140, 190, 255, 0.14)');
    halo.addColorStop(1, 'rgba(140, 190, 255, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(x - p.radius * 2, y - p.radius * 2, p.radius * 4, p.radius * 4);
    const body = ctx.createRadialGradient(gx, gy, p.radius * 0.15, x, y, p.radius * 1.25);
    body.addColorStop(0, hi);
    body.addColorStop(0.55, mid);
    body.addColorStop(1, low);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, p.radius, 0, 6.2832);
    ctx.clip();
    ctx.fillStyle = body;
    ctx.fillRect(x - p.radius, y - p.radius, p.radius * 2, p.radius * 2);
    if (p.kind === 'gasgiant') {
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = '#ffffff';
      for (let i = -2; i <= 2; i += 1) {
        ctx.fillRect(x - p.radius, y + i * p.radius * 0.34 - 3, p.radius * 2, 6);
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.globalAlpha = 0.13;
      ctx.fillStyle = '#000000';
      const off = p.shade * p.radius;
      ctx.beginPath();
      ctx.arc(x - p.radius * 0.5 + off * 0.3, y + p.radius * 0.45, p.radius * 0.5, 0, 6.2832);
      ctx.arc(x + p.radius * 0.35, y - p.radius * 0.4 + off * 0.2, p.radius * 0.38, 0, 6.2832);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (p.ringed) {
      ctx.strokeStyle = 'rgba(230, 220, 200, 0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x, y, p.radius * 1.65, p.radius * 0.5, -0.35, 0, 6.2832);
      ctx.stroke();
    }
    if (p.isBeacon && !p.harvested) {
      ctx.strokeStyle = 'rgba(240, 171, 252, ' + (0.55 + 0.35 * Math.sin(world.time * 2.6)) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, p.radius + 8 + Math.sin(world.time * 2.6) * 2, 0, 6.2832);
      ctx.stroke();
    }
    // The name plate: the world's name, and under it what the chart knows of it so far.
    ctx.textAlign = 'center';
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.fillStyle = p.harvested ? 'rgba(125, 160, 200, 0.85)' : COLOURS.text;
    ctx.fillText(p.name, x, y + p.radius + 18);
    ctx.font = '10px Verdana, sans-serif';
    let sub;
    if (p.harvested) sub = 'SURVEYED ✓';
    else if (p.scanned) sub = (p.isBeacon ? 'ELDER BEACON' : p.kind.toUpperCase() + ' — IN REACH') ;
    else sub = p.kind.toUpperCase() + ' · UNSCANNED';
    ctx.fillStyle = p.isBeacon && p.scanned ? '#f0abfc' : p.scanned ? COLOURS.amber : COLOURS.dim;
    ctx.fillText(sub, x, y + p.radius + 32);
  }

  drawShip(ctx, world, [x, y]) {
    const ship = world.ship;
    const speed = world.speed();
    ctx.save();
    ctx.translate(x, y);
    // A fading wake opposite the motion, so even a still frame reads as flight.
    if (speed > 24) {
      const back = Math.atan2(-ship.vy, -ship.vx);
      const len = Math.min(74, speed * 0.24);
      const grad = ctx.createLinearGradient(0, 0, Math.cos(back) * len, Math.sin(back) * len);
      grad.addColorStop(0, 'rgba(125, 249, 255, 0.4)');
      grad.addColorStop(1, 'rgba(125, 249, 255, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(back) * len, Math.sin(back) * len);
      ctx.stroke();
    }
    ctx.rotate(ship.angle);
    const flame = speed > 30 ? 13 + Math.sin(this.tick * 0.9) * 3.5 : 5;
    const fg = ctx.createLinearGradient(-SHIP.radius, 0, -SHIP.radius - flame, 0);
    fg.addColorStop(0, 'rgba(255, 220, 150, 0.95)');
    fg.addColorStop(0.4, 'rgba(251, 146, 60, 0.7)');
    fg.addColorStop(1, 'rgba(251, 113, 133, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-SHIP.radius + 2, -4);
    ctx.lineTo(-SHIP.radius - flame, 0);
    ctx.lineTo(-SHIP.radius + 2, 4);
    ctx.closePath();
    ctx.fill();
    const hullGrad = ctx.createLinearGradient(0, -9, 0, 9);
    hullGrad.addColorStop(0, '#f1f5f9');
    hullGrad.addColorStop(0.5, '#94a3b8');
    hullGrad.addColorStop(1, '#475569');
    ctx.fillStyle = hullGrad;
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(-6, -6.5);
    ctx.lineTo(-11, -13);
    ctx.lineTo(-8, -2);
    ctx.lineTo(-8, 2);
    ctx.lineTo(-11, 13);
    ctx.lineTo(-6, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(10, 15, 30, 0.65)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = COLOURS.teal;
    ctx.beginPath();
    ctx.arc(4.5, 0, 3.4, 0, 6.2832);
    ctx.fill();
    ctx.restore();
  }

  gauge(ctx, x, y, w, label, value, max, colour) {
    ctx.textAlign = 'left';
    ctx.font = 'bold 10px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.dim;
    ctx.fillText(label, x, y - 3);
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.fillRect(x, y, w, 9);
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w * Math.max(0, Math.min(1, value / max)), 9);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.strokeRect(x, y, w, 9);
  }

  drawHud(ctx, world, width, height) {
    // The top bar: ship's name, the clock, the two gauges, credits, samples, beacons.
    ctx.fillStyle = COLOURS.panel;
    ctx.fillRect(12, 12, 560, 64);
    ctx.strokeStyle = COLOURS.panelEdge;
    ctx.lineWidth = 1;
    ctx.strokeRect(12, 12, 560, 64);
    ctx.textAlign = 'left';
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.text;
    ctx.fillText('SSV FAR LANTERN', 24, 34);
    ctx.font = '10px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.dim;
    ctx.fillText('SURVEY CLOCK ' + fmtClock(world.clock), 24, 50);
    this.gauge(ctx, 150, 24, 130, 'FUEL', world.fuel, FUEL_MAX, world.fuel < 22 ? COLOURS.bad : COLOURS.amber);
    this.gauge(ctx, 150, 52, 130, 'HULL', world.hull, HULL_MAX, world.hull < 30 ? COLOURS.bad : '#7dd3fc');
    ctx.font = 'bold 21px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.amber;
    ctx.textAlign = 'right';
    ctx.fillText(world.credits.toFixed(0) + ' ¤', 424, 44);
    ctx.font = '10px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.dim;
    ctx.fillText('SURVEY CREDITS', 424, 60);
    ctx.font = 'bold 15px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.text;
    ctx.fillText('▣ ' + world.samples, 486, 40);
    ctx.font = '10px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.dim;
    ctx.fillText('SAMPLES', 486, 56);
    let beacons = '';
    for (let i = 0; i < BEACONS_TO_WIN; i += 1) beacons += i < world.beacons ? '◆' : '◇';
    ctx.font = 'bold 15px Verdana, sans-serif';
    ctx.fillStyle = '#f0abfc';
    ctx.fillText(beacons, 556, 40);
    ctx.font = '10px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.dim;
    ctx.fillText('BEACONS', 556, 56);

    // The survey log down the right side: the running record of what was found.
    const lw = 342;
    const lh = 252;
    const lx = width - lw - 12;
    const ly = 12;
    ctx.fillStyle = COLOURS.panel;
    ctx.fillRect(lx, ly, lw, lh);
    ctx.strokeStyle = COLOURS.panelEdge;
    ctx.strokeRect(lx, ly, lw, lh);
    ctx.textAlign = 'left';
    ctx.font = 'bold 11px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.teal;
    ctx.fillText('SURVEY LOG — WHAT WAS FOUND', lx + 12, ly + 20);
    ctx.font = '10.5px Verdana, sans-serif';
    const entries = world.log.slice(-8);
    entries.forEach((entry, i) => {
      const y = ly + 42 + i * 24;
      ctx.fillStyle = COLOURS.dim;
      ctx.fillText('[' + fmtClock(entry.t) + ']', lx + 12, y);
      ctx.fillStyle = entry.kind === 'good' ? COLOURS.good : entry.kind === 'bad' ? COLOURS.bad : entry.kind === 'dim' ? COLOURS.dim : COLOURS.text;
      this.wrapText(ctx, entry.text, lx + 62, y, lw - 74, 12, 2);
    });

    // The galaxy chart, bottom-left: every world, the station, the course, the ship.
    const mw = 196;
    const mh = 132;
    const mx = 12;
    const my = height - mh - 12;
    ctx.fillStyle = COLOURS.panel;
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = COLOURS.panelEdge;
    ctx.strokeRect(mx, my, mw, mh);
    const kx = mw / GALAXY.width;
    const ky = mh / GALAXY.height;
    for (const p of world.planets) {
      ctx.fillStyle = p.harvested ? COLOURS.good : p.isBeacon ? '#f0abfc' : p.scanned ? COLOURS.amber : 'rgba(160, 180, 220, 0.55)';
      ctx.beginPath();
      ctx.arc(mx + p.x * kx, my + p.y * ky, p.harvested ? 2 : 2.6, 0, 6.2832);
      ctx.fill();
    }
    ctx.fillStyle = COLOURS.teal;
    ctx.fillRect(mx + world.station.x * kx - 2.5, my + world.station.y * ky - 2.5, 5, 5);
    const nav = world.navTargetId !== null ? world.planetById(world.navTargetId) : null;
    if (nav) {
      ctx.strokeStyle = COLOURS.teal;
      ctx.beginPath();
      ctx.arc(mx + nav.x * kx, my + nav.y * ky, 6, 0, 6.2832);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(mx + world.ship.x * kx, my + world.ship.y * ky, 3, 0, 6.2832);
    ctx.fill();
    ctx.font = '9px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.dim;
    ctx.fillText('GALAXY CHART', mx + 8, my + 13);

    // The context prompt along the bottom: what the action key would do right now.
    const action = world.currentAction();
    let prompt = '';
    if (world.nearStation) {
      prompt = world.samples > 0
        ? 'MERIDIAN STATION — PRESS E: SELL ' + world.samples + ' SAMPLES · HOLD E TO REFUEL'
        : 'MERIDIAN STATION — HOLD E TO REFUEL (' + ECONOMY.fuelPrice + '¤ PER UNIT)';
    } else if (action.kind === 'scan' && action.planet) {
      prompt = 'HOLD E — SCANNING ' + action.planet.name.toUpperCase() + ' … ' + Math.round(action.progress * 100) + '%';
    } else if (action.kind === 'harvest' && action.planet) {
      prompt = 'HOLD E — SAMPLING ' + action.planet.name.toUpperCase() + ' … ' + Math.round(action.progress * 100) + '%';
    } else if (action.kind === 'scoop') {
      prompt = 'SCOOPING HYDROGEN FROM ' + action.planet.name.toUpperCase() + ' — FUEL +FREE';
    } else if (action.kind === 'done' && action.planet) {
      prompt = action.planet.name.toUpperCase() + ' IS SURVEYED. THE CHART MOVES ON.';
    } else if (nav) {
      const d = Math.round(Math.hypot(nav.x - world.ship.x, nav.y - world.ship.y));
      prompt = 'NAV — ' + nav.name.toUpperCase() + ' · ' + d.toLocaleString('en-US') + ' KM';
    } else {
      prompt = 'CLICK A WORLD TO LAY IN A COURSE · E SCANS AND SAMPLES AT CLOSE RANGE';
    }
    ctx.font = 'bold 12.5px Verdana, sans-serif';
    const tw = ctx.measureText(prompt).width + 34;
    const px = (width - tw) / 2;
    const py = height - 44;
    ctx.fillStyle = COLOURS.panel;
    ctx.fillRect(px, py, tw, 30);
    ctx.strokeStyle = COLOURS.panelEdge;
    ctx.strokeRect(px, py, tw, 30);
    ctx.fillStyle = COLOURS.text;
    ctx.textAlign = 'center';
    ctx.fillText(prompt, width / 2, py + 20);
    ctx.font = '10px Verdana, sans-serif';
    ctx.fillStyle = 'rgba(160, 180, 220, 0.6)';
    ctx.textAlign = 'right';
    ctx.fillText('MOUSE STEERS · W THRUST · S BRAKE · E INTERACT', width - 14, height - 16);
  }

  wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    const words = text.split(' ');
    let line = '';
    let lines = 0;
    for (const word of words) {
      const trial = line ? line + ' ' + word : word;
      if (ctx.measureText(trial).width > maxWidth && line) {
        ctx.fillText(line, x, y + lines * lineHeight);
        lines += 1;
        if (lines >= maxLines) return;
        line = word;
      } else {
        line = trial;
      }
    }
    if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
  }

  drawTitle(ctx, world, width, height) {
    ctx.fillStyle = 'rgba(3, 6, 14, 0.48)';
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.font = 'bold 66px Georgia, "Times New Roman", serif';
    ctx.fillStyle = '#f4f8ff';
    ctx.fillText('STARWARD SURVEY', width / 2, height * 0.3);
    ctx.font = 'italic 19px Georgia, serif';
    ctx.fillStyle = COLOURS.teal;
    ctx.fillText('a deep-field charting game in twelve systems', width / 2, height * 0.3 + 36);
    ctx.font = '15px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.text;
    const story = [
      'The Survey pays for what no one has charted. Three Elder Beacons sleep',
      'on three unlisted worlds — find them, secure them, and the chart is sung',
      'complete. Mind your fuel: skim the gas giants, sell your samples at',
      'Meridian Station, and do not kiss the rocks.',
    ];
    story.forEach((line, i) => ctx.fillText(line, width / 2, height * 0.44 + i * 24));
    ctx.font = '13px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.dim;
    ctx.fillText('MOUSE — STEER      W — THRUST      S — BRAKE      E — SCAN · SAMPLE · DOCK      CLICK A WORLD — SET COURSE', width / 2, height * 0.44 + 118);
    if (Math.sin(this.tick * 0.06) > -0.25) {
      ctx.font = 'bold 17px Verdana, sans-serif';
      ctx.fillStyle = COLOURS.amber;
      ctx.fillText('CLICK OR PRESS ENTER TO BEGIN THE SURVEY', width / 2, height * 0.44 + 158);
    }
  }

  drawEnd(ctx, world, width, height, won) {
    ctx.fillStyle = 'rgba(3, 6, 14, 0.58)';
    ctx.fillRect(0, 0, width, height);
    // A quiet backing plate, so the reckoning reads cleanly over whatever world it ended on.
    ctx.fillStyle = 'rgba(4, 8, 18, 0.55)';
    ctx.fillRect(width / 2 - 235, height * 0.46 - 36, 470, 6 * 27 + 78);
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.3)';
    ctx.strokeRect(width / 2 - 235, height * 0.46 - 36, 470, 6 * 27 + 78);
    ctx.textAlign = 'center';
    ctx.font = 'bold 52px Georgia, "Times New Roman", serif';
    ctx.fillStyle = won ? COLOURS.good : COLOURS.bad;
    ctx.fillText(won ? 'THE SURVEY IS COMPLETE' : 'ADRIFT', width / 2, height * 0.32);
    ctx.font = 'italic 17px Georgia, serif';
    ctx.fillStyle = COLOURS.text;
    ctx.fillText(
      won ? 'Three Elder Beacons sing from the hold of the Far Lantern.' : 'The chart keeps what the Far Lantern found. Another ship will finish it.',
      width / 2, height * 0.32 + 34,
    );
    ctx.font = '16px Verdana, sans-serif';
    const rows = [
      ['Survey clock', fmtClock(world.clock)],
      ['Worlds discovered', String(world.discoveries)],
      ['Elder Beacons', world.beacons + ' of ' + BEACONS_TO_WIN],
      ['Credits earned', world.creditsEarned.toFixed(0) + ' ¤'],
      ['Hull remaining', Math.round(world.hull) + ' / ' + HULL_MAX],
      ['FINAL SCORE', String(world.finalScore())],
    ];
    rows.forEach(([k, v], i) => {
      const y = height * 0.46 + i * 27;
      ctx.fillStyle = COLOURS.dim;
      ctx.textAlign = 'right';
      ctx.fillText(k, width / 2 - 16, y);
      ctx.fillStyle = k === 'FINAL SCORE' ? COLOURS.amber : COLOURS.text;
      ctx.font = k === 'FINAL SCORE' ? 'bold 18px Verdana, sans-serif' : '16px Verdana, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(v, width / 2 + 16, y);
      ctx.font = '16px Verdana, sans-serif';
    });
    ctx.textAlign = 'center';
    ctx.font = 'bold 14px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.teal;
    ctx.fillText('PRESS R OR CLICK TO CHART A NEW GALAXY', width / 2, height * 0.46 + rows.length * 27 + 26);
  }
}
