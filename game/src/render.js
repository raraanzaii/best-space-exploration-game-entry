// STARWARD SURVEY — the renderer. It paints the world and nothing else: every mark on the
// canvas is read out of world state plus a cosmetic tick, so a staged screenshot and a
// frame of live play are the same picture arrived at the same way. No rules live here.
import { BEACONS_TO_WIN, COLOURS, ECONOMY, FUEL_MAX, GALAXY, HULL_MAX, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, SHIP } from './config.js';
import { mulberry32, range } from './random.js';

// The three-stop paint for each world kind: lit face, mid tone, terminator.
const KIND_PAINT = {
  verdant: ['#9be15d', '#2f7a3d', '#14532d'],
  ocean: ['#7dd3fc', '#2563eb', '#172554'],
  desert: ['#fcd34d', '#b45309', '#451a03'],
  frozen: ['#e0f2fe', '#7dd3fc', '#0c2d48'],
  volcanic: ['#fca5a5', '#dc2626', '#450a0a'],
  barren: ['#d6d3d1', '#78716c', '#292524'],
  gasgiant: ['#fcd9b8', '#c084fc', '#3b0764'],
};

let cachedField = null;

/**
 * The starfield behind everything: nebula washes and three depths of stars, generated
 * from the world seed and rebuilt only when the seed changes.
 */
function starfield(seed) {
  if (cachedField && cachedField.seed === seed) return cachedField;
  const rng = mulberry32(seed * 7919 + 13);
  const washColours = ['rgba(56,89,199,', 'rgba(124,58,237,', 'rgba(13,148,136,', 'rgba(190,60,120,', 'rgba(30,64,175,'];
  const nebulae = [];
  for (let i = 0; i < 18; i += 1) {
    nebulae.push({
      x: range(rng, 0, GALAXY.width),
      y: range(rng, 0, GALAXY.height),
      r: range(rng, 500, 1250),
      colour: washColours[i % washColours.length],
      a: range(rng, 0.05, 0.13),
    });
  }
  const layers = [];
  for (let depth = 0; depth < 3; depth += 1) {
    const starsAtDepth = [];
    for (let i = 0; i < 320; i += 1) {
      starsAtDepth.push({
        x: range(rng, 0, GALAXY.width),
        y: range(rng, 0, GALAXY.height),
        r: range(rng, 0.5, 1.7),
        phase: range(rng, 0, 6.28),
      });
    }
    layers.push(starsAtDepth);
  }
  cachedField = { seed, nebulae, layers };
  return cachedField;
}

/** Seconds as a survey clock: 07:42. */
function formatClock(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
}

export class Renderer {
  constructor() {
    this.tick = 0;
    this.camX = 0;
    this.camY = 0;
  }

  /** A HUD panel: the glass fill and its teal edge, drawn in one breath. */
  panel(ctx, x, y, w, h) {
    ctx.fillStyle = COLOURS.panel;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = COLOURS.panelEdge;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
  }

  draw(ctx, world, width, height) {
    this.tick += 1;
    const vessel = world.ship;
    // The camera keeps the ship centred and never shows past the chart's edge.
    const camX = Math.max(0, Math.min(GALAXY.width - width, vessel.x - width / 2));
    const camY = Math.max(0, Math.min(GALAXY.height - height, vessel.y - height / 2));
    this.camX = camX;
    this.camY = camY;
    const field = starfield(world.seed);
    const toScreen = (wx, wy) => [wx - camX, wy - camY];

    ctx.fillStyle = COLOURS.space;
    ctx.fillRect(0, 0, width, height);
    this.paintBackdrop(ctx, field, world, camX, camY, width, height);
    this.paintSystems(ctx, world, toScreen, width, height);
    this.paintCourse(ctx, world, toScreen);
    for (const planet of world.planets) {
      const [px, py] = toScreen(planet.x, planet.y);
      if (px < -90 || py < -90 || px > width + 90 || py > height + 90) continue;
      this.drawPlanet(ctx, world, planet, px, py);
    }
    this.paintAsteroids(ctx, world, toScreen, width, height);
    this.paintStation(ctx, world, toScreen);
    this.paintScanLink(ctx, world, toScreen);
    this.drawShip(ctx, world, toScreen(vessel.x, vessel.y));

    if (world.screen === SCREEN_PLAY || world.screen === SCREEN_WIN || world.screen === SCREEN_OVER) {
      this.drawHud(ctx, world, width, height);
    }
    if (world.screen === SCREEN_TITLE) this.drawTitle(ctx, world, width, height);
    if (world.screen === SCREEN_WIN) this.drawEnd(ctx, world, width, height, true);
    if (world.screen === SCREEN_OVER) this.drawEnd(ctx, world, width, height, false);

    // A soft vignette to hold the eye inside the frame.
    const vignette = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.42, width / 2, height / 2, Math.max(width, height) * 0.78);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
  }

  paintBackdrop(ctx, field, world, camX, camY, width, height) {
    // Nebulae drift at less than half parallax; the star depths sit behind them.
    for (const nebula of field.nebulae) {
      const nx = nebula.x - camX * 0.45;
      const ny = nebula.y - camY * 0.45;
      if (nx < -nebula.r || ny < -nebula.r || nx > width + nebula.r || ny > height + nebula.r) continue;
      const wash = ctx.createRadialGradient(nx, ny, 0, nx, ny, nebula.r);
      wash.addColorStop(0, nebula.colour + nebula.a + ')');
      wash.addColorStop(1, nebula.colour + '0)');
      ctx.fillStyle = wash;
      ctx.fillRect(nx - nebula.r, ny - nebula.r, nebula.r * 2, nebula.r * 2);
    }
    field.layers.forEach((stars, depth) => {
      const parallax = 0.55 + depth * 0.18;
      ctx.fillStyle = '#cfe4ff';
      for (const star of stars) {
        const sx = star.x - camX * parallax;
        const sy = star.y - camY * parallax;
        if (sx < -3 || sy < -3 || sx > width + 3 || sy > height + 3) continue;
        const twinkle = 0.55 + 0.45 * Math.sin(world.time * 1.7 + star.phase);
        ctx.globalAlpha = (0.25 + depth * 0.3) * twinkle;
        ctx.beginPath();
        ctx.arc(sx, sy, star.r, 0, 6.2832);
        ctx.fill();
      }
    });
    ctx.globalAlpha = 1;
  }

  paintSystems(ctx, world, toScreen, width, height) {
    for (const system of world.systems) {
      const [sx, sy] = toScreen(system.x, system.y);
      if (sx < -500 || sy < -500 || sx > width + 500 || sy > height + 500) continue;
      ctx.strokeStyle = 'rgba(125, 160, 220, 0.10)';
      ctx.lineWidth = 1;
      for (const planetId of system.planets || []) {
        const planet = world.planets[planetId];
        ctx.beginPath();
        ctx.arc(sx, sy, Math.hypot(planet.x - system.x, planet.y - system.y), 0, 6.2832);
        ctx.stroke();
      }
      const glowReach = system.starRadius * 4.6;
      const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, glowReach);
      glow.addColorStop(0, 'rgba(255, 240, 200, 0.5)');
      glow.addColorStop(0.25, 'rgba(255, 210, 130, 0.16)');
      glow.addColorStop(1, 'rgba(255, 210, 130, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sx - glowReach, sy - glowReach, glowReach * 2, glowReach * 2);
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
  }

  paintCourse(ctx, world, toScreen) {
    const target = world.navTargetId !== null ? world.planetById(world.navTargetId) : null;
    if (!target || world.screen !== SCREEN_PLAY) return;
    const [fromX, fromY] = toScreen(world.ship.x, world.ship.y);
    const [toX, toY] = toScreen(target.x, target.y);
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.5)';
    ctx.setLineDash([7, 9]);
    ctx.lineDashOffset = -this.tick * 0.35;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(toX, toY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.85)';
    ctx.beginPath();
    ctx.arc(toX, toY, target.radius + 10 + Math.sin(world.time * 3) * 2, 0, 6.2832);
    ctx.stroke();
  }

  paintAsteroids(ctx, world, toScreen, width, height) {
    for (const rock of world.asteroids) {
      const [ax, ay] = toScreen(rock.x, rock.y);
      if (ax < -30 || ay < -30 || ax > width + 30 || ay > height + 30) continue;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(rock.rot);
      ctx.beginPath();
      const jag = 0.72 + rock.jag * 0.4;
      for (let i = 0; i < 7; i += 1) {
        const ang = (i / 7) * 6.2832;
        const r = rock.radius * (i % 2 === 0 ? 1 : jag);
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
  }

  paintStation(ctx, world, toScreen) {
    const [sx, sy] = toScreen(world.station.x, world.station.y);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(world.time * 0.15);
    ctx.strokeStyle = COLOURS.teal;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, 6.2832);
    ctx.stroke();
    for (let arm = 0; arm < 3; arm += 1) {
      ctx.rotate(2.094);
      ctx.strokeRect(15, -3.5, 17, 7);
    }
    ctx.restore();
    ctx.fillStyle = COLOURS.teal;
    ctx.beginPath();
    ctx.arc(sx, sy, 4.5, 0, 6.2832);
    ctx.fill();
    ctx.font = '11px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MERIDIAN STATION', sx, sy - 40);
  }

  paintScanLink(ctx, world, toScreen) {
    const action = world.currentAction();
    if ((action.kind !== 'scan' && action.kind !== 'harvest') || !action.planet) return;
    const [shipX, shipY] = toScreen(world.ship.x, world.ship.y);
    const [worldX, worldY] = toScreen(action.planet.x, action.planet.y);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(shipX, shipY);
    ctx.lineTo(worldX, worldY);
    ctx.stroke();
    const ringRadius = action.planet.radius + 13;
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(worldX, worldY, ringRadius, 0, 6.2832);
    ctx.stroke();
    ctx.strokeStyle = COLOURS.amber;
    ctx.beginPath();
    ctx.arc(worldX, worldY, ringRadius, -Math.PI / 2, -Math.PI / 2 + action.progress * 6.2832);
    ctx.stroke();
    const pulse = ((world.time * 0.7) % 1) * (action.planet.radius + 42);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.3)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(worldX, worldY, pulse, 0, 6.2832);
    ctx.stroke();
  }

  drawPlanet(ctx, world, planet, x, y) {
    const [lit, mid, deep] = KIND_PAINT[planet.kind];
    // The light comes from the planet's own sun: aim the gradient at it.
    const home = world.systems[planet.systemId];
    const toSunX = home.x - planet.x;
    const toSunY = home.y - planet.y;
    const sunDist = Math.hypot(toSunX, toSunY) || 1;
    const gradX = x + (toSunX / sunDist) * planet.radius * 0.45;
    const gradY = y + (toSunY / sunDist) * planet.radius * 0.45;
    const halo = ctx.createRadialGradient(x, y, planet.radius * 0.8, x, y, planet.radius * 1.9);
    halo.addColorStop(0, 'rgba(140, 190, 255, 0.14)');
    halo.addColorStop(1, 'rgba(140, 190, 255, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(x - planet.radius * 2, y - planet.radius * 2, planet.radius * 4, planet.radius * 4);
    const body = ctx.createRadialGradient(gradX, gradY, planet.radius * 0.15, x, y, planet.radius * 1.25);
    body.addColorStop(0, lit);
    body.addColorStop(0.55, mid);
    body.addColorStop(1, deep);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, planet.radius, 0, 6.2832);
    ctx.clip();
    ctx.fillStyle = body;
    ctx.fillRect(x - planet.radius, y - planet.radius, planet.radius * 2, planet.radius * 2);
    if (planet.kind === 'gasgiant') {
      // Banding across the face, the way a giant wears its weather.
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = '#ffffff';
      for (let band = -2; band <= 2; band += 1) {
        ctx.fillRect(x - planet.radius, y + band * planet.radius * 0.34 - 3, planet.radius * 2, 6);
      }
      ctx.globalAlpha = 1;
    } else {
      // Two soft shadow patches stand in for terrain the chart has not mapped.
      ctx.globalAlpha = 0.13;
      ctx.fillStyle = '#000000';
      const drift = planet.shade * planet.radius;
      ctx.beginPath();
      ctx.arc(x - planet.radius * 0.5 + drift * 0.3, y + planet.radius * 0.45, planet.radius * 0.5, 0, 6.2832);
      ctx.arc(x + planet.radius * 0.35, y - planet.radius * 0.4 + drift * 0.2, planet.radius * 0.38, 0, 6.2832);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (planet.ringed) {
      ctx.strokeStyle = 'rgba(230, 220, 200, 0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x, y, planet.radius * 1.65, planet.radius * 0.5, -0.35, 0, 6.2832);
      ctx.stroke();
    }
    if (planet.isBeacon && !planet.harvested) {
      const shimmer = 0.55 + 0.35 * Math.sin(world.time * 2.6);
      ctx.strokeStyle = 'rgba(240, 171, 252, ' + shimmer + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, planet.radius + 8 + Math.sin(world.time * 2.6) * 2, 0, 6.2832);
      ctx.stroke();
    }
    // The name plate: the world's name, and under it what the chart knows so far.
    ctx.textAlign = 'center';
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.fillStyle = planet.harvested ? 'rgba(125, 160, 200, 0.85)' : COLOURS.text;
    ctx.fillText(planet.name, x, y + planet.radius + 18);
    ctx.font = '10px Verdana, sans-serif';
    let plate;
    if (planet.harvested) plate = 'SURVEYED ✓';
    else if (planet.scanned) plate = planet.isBeacon ? 'ELDER BEACON' : planet.kind.toUpperCase() + ' — IN REACH';
    else plate = planet.kind.toUpperCase() + ' · UNSCANNED';
    ctx.fillStyle = planet.isBeacon && planet.scanned ? '#f0abfc' : planet.scanned ? COLOURS.amber : COLOURS.dim;
    ctx.fillText(plate, x, y + planet.radius + 32);
  }

  drawShip(ctx, world, [x, y]) {
    const vessel = world.ship;
    const speedNow = world.speed();
    ctx.save();
    ctx.translate(x, y);
    if (speedNow > 24) {
      // A wake trailing opposite the motion, so a still frame still reads as flight.
      const wakeAngle = Math.atan2(-vessel.vy, -vessel.vx);
      const wakeLen = Math.min(74, speedNow * 0.24);
      const wake = ctx.createLinearGradient(0, 0, Math.cos(wakeAngle) * wakeLen, Math.sin(wakeAngle) * wakeLen);
      wake.addColorStop(0, 'rgba(125, 249, 255, 0.4)');
      wake.addColorStop(1, 'rgba(125, 249, 255, 0)');
      ctx.strokeStyle = wake;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(wakeAngle) * wakeLen, Math.sin(wakeAngle) * wakeLen);
      ctx.stroke();
    }
    ctx.rotate(vessel.angle);
    const flameLen = speedNow > 30 ? 13 + Math.sin(this.tick * 0.9) * 3.5 : 5;
    const flame = ctx.createLinearGradient(-SHIP.radius, 0, -SHIP.radius - flameLen, 0);
    flame.addColorStop(0, 'rgba(255, 220, 150, 0.95)');
    flame.addColorStop(0.4, 'rgba(251, 146, 60, 0.7)');
    flame.addColorStop(1, 'rgba(251, 113, 133, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-SHIP.radius + 2, -4);
    ctx.lineTo(-SHIP.radius - flameLen, 0);
    ctx.lineTo(-SHIP.radius + 2, 4);
    ctx.closePath();
    ctx.fill();
    const hullPaint = ctx.createLinearGradient(0, -9, 0, 9);
    hullPaint.addColorStop(0, '#f1f5f9');
    hullPaint.addColorStop(0.5, '#94a3b8');
    hullPaint.addColorStop(1, '#475569');
    ctx.fillStyle = hullPaint;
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
    this.paintTopBar(ctx, world);
    this.paintLog(ctx, world, width);
    this.paintChart(ctx, world, height);
    this.paintPrompt(ctx, world, width, height);
  }

  paintTopBar(ctx, world) {
    this.panel(ctx, 12, 12, 560, 64);
    ctx.textAlign = 'left';
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.text;
    ctx.fillText('SSV FAR LANTERN', 24, 34);
    ctx.font = '10px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.dim;
    ctx.fillText('SURVEY CLOCK ' + formatClock(world.clock), 24, 50);
    this.gauge(ctx, 150, 24, 130, 'FUEL', world.fuel, FUEL_MAX, world.fuel < 22 ? COLOURS.bad : COLOURS.amber);
    this.gauge(ctx, 150, 52, 130, 'HULL', world.hull, HULL_MAX, world.hull < 30 ? COLOURS.bad : '#7dd3fc');
    ctx.textAlign = 'right';
    ctx.font = 'bold 21px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.amber;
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
    let beaconPips = '';
    for (let i = 0; i < BEACONS_TO_WIN; i += 1) beaconPips += i < world.beacons ? '◆' : '◇';
    ctx.font = 'bold 15px Verdana, sans-serif';
    ctx.fillStyle = '#f0abfc';
    ctx.fillText(beaconPips, 556, 40);
    ctx.font = '10px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.dim;
    ctx.fillText('BEACONS', 556, 56);
  }

  paintLog(ctx, world, width) {
    const logW = 342;
    const logH = 252;
    const logX = width - logW - 12;
    const logY = 12;
    this.panel(ctx, logX, logY, logW, logH);
    ctx.textAlign = 'left';
    ctx.font = 'bold 11px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.teal;
    ctx.fillText('SURVEY LOG — THE RECORD OF FINDS', logX + 12, logY + 20);
    ctx.font = '10.5px Verdana, sans-serif';
    const recent = world.log.slice(-8);
    recent.forEach((entry, index) => {
      const rowY = logY + 42 + index * 24;
      ctx.fillStyle = COLOURS.dim;
      ctx.fillText('[' + formatClock(entry.t) + ']', logX + 12, rowY);
      ctx.fillStyle = entry.kind === 'good' ? COLOURS.good : entry.kind === 'bad' ? COLOURS.bad : entry.kind === 'dim' ? COLOURS.dim : COLOURS.text;
      this.wrapText(ctx, entry.text, logX + 62, rowY, logW - 74, 12, 2);
    });
  }

  paintChart(ctx, world, height) {
    const chartW = 196;
    const chartH = 132;
    const chartX = 12;
    const chartY = height - chartH - 12;
    this.panel(ctx, chartX, chartY, chartW, chartH);
    const scaleX = chartW / GALAXY.width;
    const scaleY = chartH / GALAXY.height;
    for (const planet of world.planets) {
      ctx.fillStyle = planet.harvested ? COLOURS.good : planet.isBeacon ? '#f0abfc' : planet.scanned ? COLOURS.amber : 'rgba(160, 180, 220, 0.55)';
      ctx.beginPath();
      ctx.arc(chartX + planet.x * scaleX, chartY + planet.y * scaleY, planet.harvested ? 2 : 2.6, 0, 6.2832);
      ctx.fill();
    }
    ctx.fillStyle = COLOURS.teal;
    ctx.fillRect(chartX + world.station.x * scaleX - 2.5, chartY + world.station.y * scaleY - 2.5, 5, 5);
    const target = world.navTargetId !== null ? world.planetById(world.navTargetId) : null;
    if (target) {
      ctx.strokeStyle = COLOURS.teal;
      ctx.beginPath();
      ctx.arc(chartX + target.x * scaleX, chartY + target.y * scaleY, 6, 0, 6.2832);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(chartX + world.ship.x * scaleX, chartY + world.ship.y * scaleY, 3, 0, 6.2832);
    ctx.fill();
    ctx.font = '9px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.dim;
    ctx.fillText('GALAXY CHART', chartX + 8, chartY + 13);
  }

  paintPrompt(ctx, world, width, height) {
    const action = world.currentAction();
    const target = world.navTargetId !== null ? world.planetById(world.navTargetId) : null;
    let prompt;
    if (world.nearStation) {
      prompt = world.samples > 0
        ? 'AT MERIDIAN STATION — PRESS E TO SELL ' + world.samples + ' SAMPLES · HOLD E TO TAKE ON FUEL'
        : 'AT MERIDIAN STATION — HOLD E TO TAKE ON FUEL (' + ECONOMY.fuelPrice + '¤ THE UNIT)';
    } else if (action.kind === 'scan' && action.planet) {
      prompt = 'HOLD E — SCAN OF ' + action.planet.name.toUpperCase() + ' UNDER WAY … ' + Math.round(action.progress * 100) + '%';
    } else if (action.kind === 'harvest' && action.planet) {
      prompt = 'HOLD E — SAMPLING ' + action.planet.name.toUpperCase() + ' … ' + Math.round(action.progress * 100) + '%';
    } else if (action.kind === 'scoop') {
      prompt = 'SKIMMING ' + action.planet.name.toUpperCase() + ' — HYDROGEN FOR NOTHING BUT TIME';
    } else if (action.kind === 'done' && action.planet) {
      prompt = action.planet.name.toUpperCase() + ' IS SURVEYED. ONWARD.';
    } else if (target) {
      const rangeKm = Math.round(Math.hypot(target.x - world.ship.x, target.y - world.ship.y));
      prompt = 'COURSE LAID — ' + target.name.toUpperCase() + ' · ' + rangeKm.toLocaleString('en-US') + ' KM';
    } else {
      prompt = 'CLICK A WORLD TO SET A COURSE · CLOSE IN AND HOLD E TO SCAN AND SAMPLE';
    }
    ctx.font = 'bold 12.5px Verdana, sans-serif';
    const pillW = ctx.measureText(prompt).width + 34;
    const pillX = (width - pillW) / 2;
    const pillY = height - 44;
    this.panel(ctx, pillX, pillY, pillW, 30);
    ctx.fillStyle = COLOURS.text;
    ctx.textAlign = 'center';
    ctx.fillText(prompt, width / 2, pillY + 20);
    ctx.font = '10px Verdana, sans-serif';
    ctx.fillStyle = 'rgba(160, 180, 220, 0.6)';
    ctx.textAlign = 'right';
    ctx.fillText('STEER WITH THE MOUSE · W TO BURN · S TO BRAKE · E TO WORK', width - 14, height - 16);
  }

  wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    // Greedy word wrap, capped: a log line gets two rows at most, then the chart moves on.
    let line = '';
    let linesDrawn = 0;
    for (const word of text.split(' ')) {
      const candidate = line ? line + ' ' + word : word;
      if (ctx.measureText(candidate).width > maxWidth && line) {
        ctx.fillText(line, x, y + linesDrawn * lineHeight);
        linesDrawn += 1;
        if (linesDrawn >= maxLines) return;
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line && linesDrawn < maxLines) ctx.fillText(line, x, y + linesDrawn * lineHeight);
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
    const storyLines = [
      'The Survey pays for what nobody has charted yet. Three Elder Beacons',
      'sleep on three unlisted worlds — find them, bring them home, and the',
      'chart is sung complete. Mind the tanks: skim the gas giants, sell at',
      'Meridian Station, and keep your hull off the rocks.',
    ];
    storyLines.forEach((line, index) => ctx.fillText(line, width / 2, height * 0.44 + index * 24));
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
    // A quiet plate behind the reckoning, so it reads over whatever world it ended on.
    const plateW = 470;
    const plateH = 6 * 27 + 78;
    const plateX = width / 2 - 235;
    const plateY = height * 0.46 - 36;
    ctx.fillStyle = 'rgba(4, 8, 18, 0.55)';
    ctx.fillRect(plateX, plateY, plateW, plateH);
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.3)';
    ctx.strokeRect(plateX, plateY, plateW, plateH);
    ctx.textAlign = 'center';
    ctx.font = 'bold 52px Georgia, "Times New Roman", serif';
    ctx.fillStyle = won ? COLOURS.good : COLOURS.bad;
    ctx.fillText(won ? 'THE SURVEY IS COMPLETE' : 'ADRIFT', width / 2, height * 0.32);
    ctx.font = 'italic 17px Georgia, serif';
    ctx.fillStyle = COLOURS.text;
    ctx.fillText(
      won ? 'The Far Lantern carries three Elder Beacons home, singing.' : 'What the Far Lantern found stays on the chart. Another ship will finish it.',
      width / 2, height * 0.32 + 34,
    );
    const rows = [
      ['Survey time', formatClock(world.clock)],
      ['Worlds discovered', String(world.discoveries)],
      ['Elder Beacons', world.beacons + ' of ' + BEACONS_TO_WIN],
      ['Credits earned', world.creditsEarned.toFixed(0) + ' ¤'],
      ['Hull remaining', Math.round(world.hull) + ' / ' + HULL_MAX],
      ['FINAL SCORE', String(world.finalScore())],
    ];
    ctx.font = '16px Verdana, sans-serif';
    rows.forEach((row, index) => {
      const rowY = height * 0.46 + index * 27;
      ctx.fillStyle = COLOURS.dim;
      ctx.textAlign = 'right';
      ctx.fillText(row[0], width / 2 - 16, rowY);
      const isScore = row[0] === 'FINAL SCORE';
      ctx.fillStyle = isScore ? COLOURS.amber : COLOURS.text;
      ctx.font = isScore ? 'bold 18px Verdana, sans-serif' : '16px Verdana, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(row[1], width / 2 + 16, rowY);
      ctx.font = '16px Verdana, sans-serif';
    });
    ctx.textAlign = 'center';
    ctx.font = 'bold 14px Verdana, sans-serif';
    ctx.fillStyle = COLOURS.teal;
    ctx.fillText('PRESS R OR CLICK TO CHART A NEW GALAXY', width / 2, height * 0.46 + rows.length * 27 + 26);
  }
}
