// STARWARD SURVEY — the world itself: one seeded galaxy of systems and planets, the ship,
// and every rule of the survey (flight, scanning, sampling, scooping, docking, winning,
// being lost). There is no DOM and no canvas in this file: main.js feeds it input,
// render.js draws what it holds, and shots.js replays it under an autopilot — so a staged
// screenshot is the real game, stepped forward, never a mock-up.
import { BEACONS_TO_WIN, ECONOMY, FUEL_MAX, GALAXY, HULL_MAX, PLANET_KINDS, SCREEN_OVER, SCREEN_PLAY, SCREEN_WIN, SHIP } from './config.js';
import { chance, intRange, mulberry32, pick, planetName, range, starName } from './random.js';

// Event bits handed back from step(): main.js turns each into a sound.
export const EVENT_SCAN = 1;
export const EVENT_HARVEST = 2;
export const EVENT_DOCK = 4;
export const EVENT_WIN = 8;
export const EVENT_OVER = 16;
export const EVENT_HIT = 32;
export const EVENT_BEACON = 64;

const STAR_COLOURS = ['#ffd9a0', '#fff3c4', '#ffb36b', '#a8c8ff', '#ff9d7a', '#d7ecff', '#ffe9b8'];

// What a scan can find on each planet kind, and how likely each find is. A world's find
// is dealt once, at generation, and waits under the surface until somebody scans it.
const FIND_TABLE = {
  verdant: [{ kind: 'flora', weight: 5 }, { kind: 'life', weight: 2 }, { kind: 'ore', weight: 2 }, { kind: 'crystal', weight: 1 }],
  ocean: [{ kind: 'helium', weight: 4 }, { kind: 'life', weight: 2 }, { kind: 'crystal', weight: 2 }, { kind: 'flora', weight: 1 }],
  desert: [{ kind: 'ore', weight: 4 }, { kind: 'artifact', weight: 2 }, { kind: 'crystal', weight: 2 }, { kind: 'empty', weight: 1 }],
  frozen: [{ kind: 'crystal', weight: 4 }, { kind: 'helium', weight: 3 }, { kind: 'ore', weight: 2 }, { kind: 'empty', weight: 1 }],
  volcanic: [{ kind: 'ore', weight: 5 }, { kind: 'helium', weight: 2 }, { kind: 'crystal', weight: 2 }, { kind: 'artifact', weight: 1 }],
  barren: [{ kind: 'ore', weight: 3 }, { kind: 'empty', weight: 3 }, { kind: 'artifact', weight: 1 }, { kind: 'crystal', weight: 1 }],
  gasgiant: [{ kind: 'helium', weight: 6 }, { kind: 'crystal', weight: 1 }],
};

// How each find reads in the survey log.
const FIND_TEXT = {
  flora: (f) => `Beds of xenoflora — ${f.samples} samples crated`,
  life: (f) => `Life, listening back: a reef answers the ping — ${f.samples} samples, data worth ${f.credits}¤`,
  ore: (f) => `Veins of ferric ore — ${f.samples} samples crated`,
  helium: (f) => `Helium-3 on the skim — ${f.samples} samples crated`,
  crystal: (f) => `A lattice of cryo-crystals — ${f.samples} samples crated`,
  artifact: (f) => `A machine drowned before the chart was drawn — sold on for ${f.credits}¤`,
  empty: () => 'Dust, and sunlight older than the Survey. Nothing payable here',
  beacon: (f) => `AN ELDER BEACON, singing still — secured for ${f.credits}¤`,
};

/** Deal the find a world of the given kind will surrender to a scan. */
function dealFind(rng, kind) {
  const table = FIND_TABLE[kind];
  const totalWeight = table.reduce((sum, entry) => sum + entry.weight, 0);
  let remaining = rng() * totalWeight;
  let dealtKind = table[table.length - 1].kind;
  for (const entry of table) {
    remaining -= entry.weight;
    if (remaining <= 0) {
      dealtKind = entry.kind;
      break;
    }
  }
  const find = { kind: dealtKind, samples: 0, credits: 0 };
  if (dealtKind === 'flora' || dealtKind === 'ore' || dealtKind === 'helium' || dealtKind === 'crystal') {
    find.samples = intRange(rng, 2, 4);
  } else if (dealtKind === 'life') {
    find.samples = 2;
    find.credits = intRange(rng, 25, 45);
  } else if (dealtKind === 'artifact') {
    find.credits = intRange(rng, 85, 140);
  } else if (dealtKind === 'empty') {
    find.credits = 5;
  }
  return find;
}

/** The twelve systems: Meridian at the chart's centre, eleven more placed clear of it. */
function layOutSystems(rng) {
  const usedNames = new Set(['Meridian']);
  const systems = [{
    id: 0, name: 'Meridian',
    x: GALAXY.width / 2, y: GALAXY.height / 2,
    starRadius: 40, starColour: '#ffe9b8', home: true,
  }];
  for (let id = 1; id < 12; id += 1) {
    let placedX = 0;
    let placedY = 0;
    for (let attempt = 0; attempt < 200; attempt += 1) {
      placedX = range(rng, 520, GALAXY.width - 520);
      placedY = range(rng, 520, GALAXY.height - 520);
      const clearOfOthers = systems.every((s) => Math.hypot(s.x - placedX, s.y - placedY) > 980);
      if (clearOfOthers) break;
    }
    systems.push({
      id,
      name: starName(rng, usedNames),
      x: placedX,
      y: placedY,
      starRadius: range(rng, 26, 44),
      starColour: pick(rng, STAR_COLOURS),
      home: false,
    });
  }
  return systems;
}

/** The worlds: a fixed three around Meridian, two to four around every foreign star. */
function growWorlds(rng, systems) {
  const planets = [];
  const homeKinds = ['verdant', 'ocean', 'barren'];
  for (const system of systems) {
    const worldCount = system.home ? 3 : intRange(rng, 2, 4);
    system.planets = [];
    for (let index = 0; index < worldCount; index += 1) {
      const orbitAngle = range(rng, 0, Math.PI * 2);
      const orbitDist = range(rng, 170, 430);
      const kind = system.home ? homeKinds[index] : pick(rng, PLANET_KINDS);
      const world = {
        id: planets.length,
        systemId: system.id,
        name: planetName(system.name, index),
        kind,
        x: system.x + Math.cos(orbitAngle) * orbitDist,
        y: system.y + Math.sin(orbitAngle) * orbitDist,
        radius: kind === 'gasgiant' ? range(rng, 34, 46) : range(rng, 16, 30),
        ringed: kind === 'gasgiant' ? chance(rng, 0.6) : chance(rng, 0.12),
        shade: rng(),
        scanned: false,
        harvested: false,
        isBeacon: false,
        find: dealFind(rng, kind),
      };
      planets.push(world);
      system.planets.push(world.id);
    }
  }
  return planets;
}

/**
 * Three Elder Beacons, in three different foreign systems, and never on a gas giant:
 * a beacon world must be one a captain can scan and sample.
 */
function hideBeacons(rng, systems, planets) {
  const foreign = systems.filter((s) => !s.home);
  const shuffled = [...foreign].sort(() => rng() - 0.5);
  for (const system of shuffled.slice(0, BEACONS_TO_WIN)) {
    const candidates = planets.filter((p) => p.systemId === system.id && p.kind !== 'gasgiant');
    if (candidates.length === 0) continue;
    const beaconWorld = pick(rng, candidates);
    beaconWorld.isBeacon = true;
    beaconWorld.find = { kind: 'beacon', samples: 0, credits: ECONOMY.beaconBonus };
  }
}

/** The rocks: three loose clusters and a scatter of strays, all drifting slowly. */
function scatterRocks(rng) {
  const rocks = [];
  const makeRock = (x, y) => ({
    x,
    y,
    vx: range(rng, -9, 9),
    vy: range(rng, -9, 9),
    radius: range(rng, 8, 22),
    rot: range(rng, 0, Math.PI * 2),
    rotSpeed: range(rng, -0.4, 0.4),
    jag: rng(),
  });
  for (let cluster = 0; cluster < 3; cluster += 1) {
    const centreX = range(rng, 700, GALAXY.width - 700);
    const centreY = range(rng, 700, GALAXY.height - 700);
    for (let i = 0; i < 22; i += 1) {
      rocks.push(makeRock(centreX + range(rng, -260, 260), centreY + range(rng, -200, 200)));
    }
  }
  for (let i = 0; i < 30; i += 1) {
    rocks.push(makeRock(range(rng, 200, GALAXY.width - 200), range(rng, 200, GALAXY.height - 200)));
  }
  return rocks;
}

export class World {
  constructor(seed) {
    this.seed = seed;
    this.reset();
  }

  reset() {
    const rng = mulberry32(this.seed);
    this.rng = rng;
    this.time = 0;
    this.clock = 0;
    this.screen = 'title';
    this.systems = [];
    this.planets = [];
    this.asteroids = [];
    this.generate(rng);
    this.ship = { x: this.station.x + 190, y: this.station.y + 130, vx: 0, vy: 0, angle: -0.7 };
    this.fuel = FUEL_MAX;
    this.hull = HULL_MAX;
    this.credits = 40;
    this.creditsEarned = 0;
    this.samples = 0;
    this.beacons = 0;
    this.discoveries = 0;
    this.log = [];
    this.navTargetId = null;
    this.nearPlanet = null;
    this.nearStation = false;
    this.scooping = false;
    this.scanProgress = 0;
    this.harvestProgress = 0;
    this.hitCooldown = 0;
    this.strandedTimer = 0;
    this.prevInteract = false;
    this.scoopLogged = false;
    this.helpOpen = false;
    this.addLog('Charter granted by the Survey. Three Elder Beacons are waiting to be found.', 'good');
    this.addLog('Meridian Station buys samples and sells fuel. A gas giant gives its fuel away.', 'dim');
  }

  generate(rng) {
    // Assembly only: the four builders below lay the galaxy out in order — systems,
    // their worlds, the hidden beacons, the station, the rocks — and the rng stream
    // runs through them in exactly that order, which is what makes a seed a galaxy.
    this.systems = layOutSystems(rng);
    this.planets = growWorlds(rng, this.systems);
    hideBeacons(rng, this.systems, this.planets);
    const home = this.systems[0];
    this.station = { x: home.x + 120, y: home.y - 150, name: 'Meridian Station' };
    this.asteroids = scatterRocks(rng);
  }

  addLog(text, kind = 'info') {
    this.log.push({ t: this.clock, text, kind });
    if (this.log.length > 48) this.log.shift();
  }

  planetById(id) {
    return this.planets[id] || null;
  }

  speed() {
    return Math.hypot(this.ship.vx, this.ship.vy);
  }

  finalScore() {
    return Math.max(0, Math.round(this.creditsEarned + this.discoveries * ECONOMY.discoveryBonus - this.clock / 10));
  }

  /** What holding the action key would do right now; the renderer words its prompt from this. */
  currentAction() {
    if (this.nearStation) return { kind: 'dock', progress: 0 };
    const world = this.nearPlanet;
    if (!world) return { kind: 'none', progress: 0 };
    if (world.kind === 'gasgiant' && !world.harvested) return { kind: 'scoop', progress: 0, planet: world };
    if (!world.scanned) return { kind: 'scan', progress: this.scanProgress, planet: world };
    if (!world.harvested) return { kind: 'harvest', progress: this.harvestProgress, planet: world };
    return { kind: 'done', progress: 0, planet: world };
  }

  step(dt, input) {
    let events = 0;
    this.time += dt;
    this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    this.driftAsteroids(dt);
    if (this.screen !== SCREEN_PLAY) return events;
    this.clock += dt;

    this.flyShip(dt, input);
    events |= this.collideAsteroids();
    if (this.screen !== SCREEN_PLAY) return events; // the hull gave out among the rocks

    this.senseProximity();
    const slowEnough = this.speed() <= SHIP.scanMaxSpeed;
    const interactEdge = input.interact && !this.prevInteract;
    this.prevInteract = input.interact;

    events |= this.stationBusiness(dt, interactEdge);
    this.scoopGasGiant(dt, slowEnough);
    events |= this.workCurrentWorld(dt, input, slowEnough);
    if (this.screen !== SCREEN_PLAY) return events; // the third beacon ends the charter

    events |= this.checkStranded(dt);
    return events;
  }

  driftAsteroids(dt) {
    for (const rock of this.asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.rot += rock.rotSpeed * dt;
      if (rock.x < 60) rock.x = GALAXY.width - 60;
      if (rock.x > GALAXY.width - 60) rock.x = 60;
      if (rock.y < 60) rock.y = GALAXY.height - 60;
      if (rock.y > GALAXY.height - 60) rock.y = 60;
    }
  }

  flyShip(dt, input) {
    const vessel = this.ship;
    // The nose chases the aim point, turning no faster than the helm allows.
    if (input.aimX !== null && input.aimX !== undefined) {
      const wanted = Math.atan2(input.aimY - vessel.y, input.aimX - vessel.x);
      let diff = wanted - vessel.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const maxTurn = SHIP.turnRate * dt;
      vessel.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));
    }
    // The drive pushes along the nose and drinks fuel while it burns.
    if (input.thrust > 0 && this.fuel > 0) {
      vessel.vx += Math.cos(vessel.angle) * SHIP.accel * input.thrust * dt;
      vessel.vy += Math.sin(vessel.angle) * SHIP.accel * input.thrust * dt;
      this.fuel = Math.max(0, this.fuel - SHIP.burnRate * input.thrust * dt);
    }
    if (input.brake) {
      const brakeDamp = Math.exp(-2.4 * dt);
      vessel.vx *= brakeDamp;
      vessel.vy *= brakeDamp;
    }
    const drag = Math.exp(-0.16 * dt);
    vessel.vx *= drag;
    vessel.vy *= drag;
    const speedNow = this.speed();
    if (speedNow > SHIP.maxSpeed) {
      vessel.vx = (vessel.vx / speedNow) * SHIP.maxSpeed;
      vessel.vy = (vessel.vy / speedNow) * SHIP.maxSpeed;
    }
    vessel.x += vessel.vx * dt;
    vessel.y += vessel.vy * dt;
    vessel.x = Math.max(30, Math.min(GALAXY.width - 30, vessel.x));
    vessel.y = Math.max(30, Math.min(GALAXY.height - 30, vessel.y));
  }

  collideAsteroids() {
    let events = 0;
    const vessel = this.ship;
    if (this.hitCooldown > 0) return events;
    for (const rock of this.asteroids) {
      const gap = Math.hypot(rock.x - vessel.x, rock.y - vessel.y);
      if (gap >= rock.radius + SHIP.radius - 2) continue;
      // A glancing blow off a slow ship is a shrug; a fast one costs hull.
      const impactSpeed = this.speed();
      const awayX = (vessel.x - rock.x) / (gap || 1);
      const awayY = (vessel.y - rock.y) / (gap || 1);
      vessel.x = rock.x + awayX * (rock.radius + SHIP.radius + 2);
      vessel.y = rock.y + awayY * (rock.radius + SHIP.radius + 2);
      vessel.vx = awayX * Math.max(90, impactSpeed * 0.45);
      vessel.vy = awayY * Math.max(90, impactSpeed * 0.45);
      this.hitCooldown = 0.7;
      if (impactSpeed > 55) {
        const damage = Math.round((impactSpeed - 55) / 14);
        this.hull = Math.max(0, this.hull - damage);
        events |= EVENT_HIT;
        this.addLog('Hull strike — a charted rock, kissed at speed. No fine from the Survey, this time.', 'bad');
        if (this.hull <= 0) {
          this.screen = SCREEN_OVER;
          events |= EVENT_OVER;
          this.addLog('Among the rocks, the Far Lantern came apart.', 'bad');
        }
      }
      break; // one rock per step is punishment enough
    }
    return events;
  }

  senseProximity() {
    this.nearPlanet = null;
    let closest = Infinity;
    for (const world of this.planets) {
      const clearance = Math.hypot(world.x - this.ship.x, world.y - this.ship.y) - world.radius;
      if (clearance < SHIP.actionPad && clearance < closest) {
        closest = clearance;
        this.nearPlanet = world;
      }
    }
    this.nearStation = Math.hypot(this.station.x - this.ship.x, this.station.y - this.ship.y) < 140;
  }

  stationBusiness(dt, interactEdge) {
    let events = 0;
    if (!this.nearStation) return events;
    // A fresh press sells whatever the hold carries.
    if (interactEdge && this.samples > 0) {
      const takings = this.samples * ECONOMY.samplePrice;
      this.credits += takings;
      this.creditsEarned += takings;
      this.addLog(`Meridian Station took ${this.samples} samples off the hold for ${takings}¤.`, 'good');
      this.samples = 0;
      events |= EVENT_DOCK;
    }
    // Holding on buys fuel, as fast as the pumps run and the credits last.
    if (this.prevInteract && this.fuel < FUEL_MAX && this.credits > 0) {
      const wanted = Math.min(FUEL_MAX - this.fuel, dt * 26);
      const cost = wanted * ECONOMY.fuelPrice;
      if (this.credits >= cost) {
        this.fuel += wanted;
        this.credits -= cost;
        events |= EVENT_DOCK;
      }
    }
    return events;
  }

  scoopGasGiant(dt, slowEnough) {
    this.scooping = false;
    const world = this.nearPlanet;
    if (world && world.kind === 'gasgiant' && slowEnough && this.fuel < FUEL_MAX) {
      this.scooping = true;
      this.fuel = Math.min(FUEL_MAX, this.fuel + ECONOMY.scoopRate * dt);
      if (!this.scoopLogged) {
        this.scoopLogged = true;
        this.addLog(`Riding the upper winds of ${world.name}: fuel for nothing but patience.`, 'info');
      }
    } else if (!world) {
      this.scoopLogged = false;
    }
  }

  workCurrentWorld(dt, input, slowEnough) {
    let events = 0;
    const world = this.nearPlanet;
    if (world && !world.scanned) {
      events |= this.holdScan(dt, input, slowEnough, world);
    } else if (world && world.scanned && !world.harvested && world.kind !== 'gasgiant') {
      events |= this.holdHarvest(dt, input, slowEnough, world);
    } else {
      this.scanProgress = 0;
      this.harvestProgress = 0;
    }
    return events;
  }

  holdScan(dt, input, slowEnough, world) {
    if (!(input.interact && slowEnough && this.fuel > 0)) {
      this.scanProgress = Math.max(0, this.scanProgress - dt * 0.7);
      return 0;
    }
    this.scanProgress += dt / SHIP.scanSeconds;
    if (this.scanProgress < 1) return 0;
    world.scanned = true;
    this.scanProgress = 0;
    this.discoveries += 1;
    if (world.isBeacon) {
      this.addLog(`SCAN ${world.name}: an old, patient signal, and not a human one. An Elder Beacon sleeps here.`, 'good');
    } else {
      this.addLog(`SCAN ${world.name} (${world.kind}): ${FIND_TEXT[world.find.kind](world.find)}.`, 'info');
    }
    return EVENT_SCAN;
  }

  holdHarvest(dt, input, slowEnough, world) {
    if (!(input.interact && slowEnough)) {
      this.harvestProgress = Math.max(0, this.harvestProgress - dt * 0.7);
      return 0;
    }
    this.harvestProgress += dt / 0.8;
    if (this.harvestProgress < 1) return 0;
    world.harvested = true;
    this.harvestProgress = 0;
    let events = EVENT_HARVEST;
    this.samples += world.find.samples;
    if (world.find.credits > 0) {
      this.credits += world.find.credits;
      this.creditsEarned += world.find.credits;
    }
    if (world.isBeacon) {
      this.beacons += 1;
      events |= EVENT_BEACON;
      this.addLog(`Elder Beacon ${this.beacons} of ${BEACONS_TO_WIN} is in the Far Lantern's hold.`, 'good');
      if (this.beacons >= BEACONS_TO_WIN) {
        this.screen = SCREEN_WIN;
        events |= EVENT_WIN;
        this.addLog('The chart is complete and the Survey is satisfied.', 'good');
      }
    } else if (world.find.kind !== 'empty') {
      this.addLog(`SURVEYED ${world.name} — ${FIND_TEXT[world.find.kind](world.find)}.`, 'good');
    } else {
      this.addLog(`SURVEYED ${world.name} — dust, witnessed and filed (+5¤).`, 'dim');
    }
    return events;
  }

  checkStranded(dt) {
    // Dry tanks and no drift left is the end of the charter — unless a giant is feeding her.
    if (this.fuel <= 0 && !this.scooping && this.speed() < 5) {
      this.strandedTimer += dt;
      if (this.strandedTimer > 2.5) {
        this.screen = SCREEN_OVER;
        this.addLog('The tanks are dry and the drive is cold. The Far Lantern drifts on, uncrewed by then.', 'bad');
        return EVENT_OVER;
      }
    } else {
      this.strandedTimer = 0;
    }
    return 0;
  }
}
