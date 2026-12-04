// The screenshot scenes behind ?shot=start|play|scan|end. Each one plays the real rules
// forward from a fresh world, steered by a small autopilot that flies the ship the way a
// careful player would — survey the nearest unfinished world, skim a gas giant when the
// tanks run low, sell the hold at Meridian Station — so the frozen frame is what a real
// game looks like mid-flight, and the same seed always stages the same frame.
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, SHIP, STEP } from './config.js';
import { EVENT_WIN } from './world.js';

const IDLE = { aimX: null, aimY: null, thrust: 0, brake: false, interact: false };

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function nearest(world, list) {
  let best = null;
  let bestD = Infinity;
  for (const item of list) {
    const d = dist(world.ship, item);
    if (d < bestD) { bestD = d; best = item; }
  }
  return best;
}

/**
 * One autopilot. `firstTarget` (a planet) is surveyed before all others, for the scan
 * scene. The returned function reads the world and hands back one step of input.
 */
export function createPilot(world, firstTarget = null) {
  let mode = 'survey';
  return function pilot() {
    const ship = world.ship;
    // --- choose the errand ---
    if (mode !== 'scoop' && world.fuel < 26) mode = 'scoop';
    if (mode === 'scoop' && world.fuel > 88) mode = 'survey';
    if (mode !== 'dock' && world.samples >= 7 && world.fuel < 95) mode = 'dock';
    if (mode === 'dock' && world.samples === 0 && world.fuel > 92) mode = 'survey';

    let target = null;
    let arrive = 60;
    let interact = false;
    if (mode === 'scoop') {
      target = nearest(world, world.planets.filter((p) => p.kind === 'gasgiant'));
      arrive = target ? target.radius + 40 : 60;
    } else if (mode === 'dock') {
      target = world.station;
      arrive = 70;
      interact = world.nearStation;
    } else {
      const open = world.planets.filter((p) => p.kind !== 'gasgiant' && !p.harvested);
      target = (firstTarget && !firstTarget.harvested) ? firstTarget : nearest(world, open);
      if (!target) target = world.station;
      arrive = target.radius !== undefined ? target.radius + SHIP.actionPad * 0.5 : 70;
      interact = world.nearPlanet === target && world.speed() <= SHIP.scanMaxSpeed + 8;
    }
    if (target && target.id !== undefined) world.navTargetId = target.id;

    // --- fly to it: chase a desired velocity, not just a point ---
    const dx = target.x - ship.x;
    const dy = target.y - ship.y;
    const d = Math.hypot(dx, dy) || 1;
    const gap = d - arrive;
    let desired = 0;
    if (gap > 420) desired = 330;
    else if (gap > 160) desired = 190;
    else if (gap > 0) desired = Math.max(24, gap * 0.85);
    let dvx = (dx / d) * desired - ship.vx;
    let dvy = (dy / d) * desired - ship.vy;
    // Sidestep any rock looming close, the way a player nudges the nose off a collision.
    for (const a of world.asteroids) {
      const ad = Math.hypot(a.x - ship.x, a.y - ship.y);
      if (ad < 120 && ad > 1) {
        dvx += ((ship.x - a.x) / ad) * 130;
        dvy += ((ship.y - a.y) / ad) * 130;
      }
    }
    const err = Math.hypot(dvx, dvy);
    const aimX = ship.x + dvx;
    const aimY = ship.y + dvy;
    const thrust = err > 30 && gap > -10 ? 1 : 0;
    const brake = gap <= 30 && world.speed() > SHIP.scanMaxSpeed - 6;
    if (mode === 'scoop' && world.nearPlanet === target) {
      return { aimX, aimY, thrust: 0, brake: true, interact: false };
    }
    return { aimX, aimY, thrust, brake, interact };
  };
}

function run(world, pilot, seconds, until = null) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, pilot ? pilot() : IDLE);
    if (until && until()) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene and return the screen to show. The scenes: start (the
 * title over a drifting galaxy), play (two worlds surveyed, the ship at speed on its next
 * course), scan (a held lock, part-way round an Elder Beacon's world), end (the survey
 * complete, won under the real rules).
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'scan' && name !== 'end') {
    // The title hangs over the home system: put the ship out where the sun, the station
    // and two of Meridian's worlds share the frame without crowding the words.
    world.ship.x = world.station.x + 330;
    world.ship.y = world.station.y + 330;
    run(world, null, 3.5);
    return { screen: SCREEN_TITLE };
  }
  world.screen = SCREEN_PLAY;
  if (name === 'play') {
    const pilot = createPilot(world);
    run(world, pilot, 240, () => world.planets.filter((p) => p.harvested).length >= 2);
    // Freeze the frame mid-flight: fast, clear of the station, with sky still ahead.
    run(world, pilot, 30, () => world.speed() > 190 && world.nearPlanet === null && !world.nearStation);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'scan') {
    const beacon = nearest(world, world.planets.filter((p) => p.isBeacon));
    const pilot = createPilot(world, beacon);
    run(world, pilot, 420, () => world.scanProgress > 0.45 && world.scanProgress < 0.8 && world.nearPlanet === beacon);
    return { screen: SCREEN_PLAY };
  }
  const pilot = createPilot(world);
  run(world, pilot, 3000, () => world.screen === SCREEN_WIN);
  return { screen: world.screen };
}

export { EVENT_WIN };
