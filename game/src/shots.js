// The screenshot scenes behind ?shot=start|play|scan|end, and the autopilot that flies
// them. Each scene starts from a freshly reset world and plays the real rules forward —
// the pilot below steers the ship the way a careful player would: survey the nearest
// unfinished world, skim a gas giant when the tanks run low, sell the hold at Meridian
// Station — so the frozen frame is a real game mid-flight, and the same seed always
// stages the same frame.
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, SHIP, STEP } from './config.js';
import { EVENT_WIN } from './world.js';

const IDLE_INPUT = { aimX: null, aimY: null, thrust: 0, brake: false, interact: false };

function distanceBetween(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function closestToShip(world, candidates) {
  let best = null;
  let bestDistance = Infinity;
  for (const candidate of candidates) {
    const d = distanceBetween(world.ship, candidate);
    if (d < bestDistance) {
      bestDistance = d;
      best = candidate;
    }
  }
  return best;
}

/**
 * One autopilot for one world. `priorityWorld` (a planet) is surveyed before all others —
 * the scan scene uses it to make sure the held lock is on a beacon world. The returned
 * function reads the world fresh each call and hands back one step of input.
 */
export function createPilot(world, priorityWorld = null) {
  let errand = 'survey';

  // Where the ship is bound this tick, how close is close enough, and whether arriving
  // means working the action key.
  function pickErrand() {
    if (errand === 'scoop') {
      const giant = closestToShip(world, world.planets.filter((p) => p.kind === 'gasgiant'));
      return { target: giant, arrive: giant ? giant.radius + 40 : 60, interact: false };
    }
    if (errand === 'dock') {
      return { target: world.station, arrive: 70, interact: world.nearStation };
    }
    const open = world.planets.filter((p) => p.kind !== 'gasgiant' && !p.harvested);
    const target = priorityWorld && !priorityWorld.harvested ? priorityWorld : closestToShip(world, open);
    if (!target) return { target: world.station, arrive: 70, interact: false };
    return {
      target,
      arrive: target.radius + SHIP.actionPad * 0.5,
      interact: world.nearPlanet === target && world.speed() <= SHIP.scanMaxSpeed + 8,
    };
  }

  return function pilot() {
    const vessel = world.ship;
    // Errands change on the ship's state: low tanks send her scooping, a full hold sends
    // her home to sell, and each errand ends when its need is met.
    if (errand !== 'scoop' && world.fuel < 26) errand = 'scoop';
    if (errand === 'scoop' && world.fuel > 88) errand = 'survey';
    if (errand !== 'dock' && world.samples >= 7 && world.fuel < 95) errand = 'dock';
    if (errand === 'dock' && world.samples === 0 && world.fuel > 92) errand = 'survey';

    const { target, arrive, interact } = pickErrand();
    if (target && target.id !== undefined) world.navTargetId = target.id;

    // Fly by chasing a desired velocity rather than a point: fast in open space, gentle
    // on approach, and bleeding speed early enough to stop inside scanner range.
    const dx = target.x - vessel.x;
    const dy = target.y - vessel.y;
    const dist = Math.hypot(dx, dy) || 1;
    const gap = dist - arrive;
    let desiredSpeed = 0;
    if (gap > 420) desiredSpeed = 330;
    else if (gap > 160) desiredSpeed = 190;
    else if (gap > 0) desiredSpeed = Math.max(24, gap * 0.85);
    let wantVx = (dx / dist) * desiredSpeed - vessel.vx;
    let wantVy = (dy / dist) * desiredSpeed - vessel.vy;
    // Sidestep any rock looming close, the way a player nudges off a collision line.
    for (const rock of world.asteroids) {
      const rockDist = Math.hypot(rock.x - vessel.x, rock.y - vessel.y);
      if (rockDist < 120 && rockDist > 1) {
        wantVx += ((vessel.x - rock.x) / rockDist) * 130;
        wantVy += ((vessel.y - rock.y) / rockDist) * 130;
      }
    }
    const velocityError = Math.hypot(wantVx, wantVy);
    const aimX = vessel.x + wantVx;
    const aimY = vessel.y + wantVy;
    if (errand === 'scoop' && world.nearPlanet === target) {
      return { aimX, aimY, thrust: 0, brake: true, interact: false };
    }
    return {
      aimX,
      aimY,
      thrust: velocityError > 30 && gap > -10 ? 1 : 0,
      brake: gap <= 30 && world.speed() > SHIP.scanMaxSpeed - 6,
      interact,
    };
  };
}

/** Step a world forward in real time; returns early, true, the moment `until` holds. */
function playForward(world, pilot, seconds, until = null) {
  const totalSteps = Math.floor(seconds / STEP);
  for (let i = 0; i < totalSteps; i += 1) {
    world.step(STEP, pilot ? pilot() : IDLE_INPUT);
    if (until && until()) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene and say which screen to show. The scenes: start (the
 * title over a drifting galaxy), play (two worlds surveyed, the ship at speed on its next
 * course), scan (a held lock, part-way round an Elder Beacon's world), end (the survey
 * complete, won under the real rules).
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'scan' && name !== 'end') {
    // The title hangs over the home system: park the ship where the sun, the station and
    // two of Meridian's worlds share the frame without crowding the words.
    world.ship.x = world.station.x + 330;
    world.ship.y = world.station.y + 330;
    playForward(world, null, 3.5);
    return { screen: SCREEN_TITLE };
  }
  world.screen = SCREEN_PLAY;
  if (name === 'play') {
    const pilot = createPilot(world);
    playForward(world, pilot, 240, () => world.planets.filter((p) => p.harvested).length >= 2);
    // Freeze mid-flight: fast, clear of the station, with sky still ahead of the bow.
    playForward(world, pilot, 30, () => world.speed() > 190 && world.nearPlanet === null && !world.nearStation);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'scan') {
    const beaconWorld = closestToShip(world, world.planets.filter((p) => p.isBeacon));
    const pilot = createPilot(world, beaconWorld);
    playForward(world, pilot, 420, () => world.scanProgress > 0.45 && world.scanProgress < 0.8 && world.nearPlanet === beaconWorld);
    return { screen: SCREEN_PLAY };
  }
  const pilot = createPilot(world);
  playForward(world, pilot, 3000, () => world.screen === SCREEN_WIN);
  return { screen: world.screen };
}

export { EVENT_WIN };
