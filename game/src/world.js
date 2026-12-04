// STARWARD SURVEY — the world itself: one seeded galaxy of systems and planets, the ship,
// and every rule of the survey (flight, scanning, sampling, scooping, docking, winning,
// being lost). There is no DOM and no canvas in this file: main.js feeds it input,
// render.js draws what it holds, and shots.js replays it under an autopilot — so a staged
// screenshot is the real game, stepped forward, never a mock-up.
import { BEACONS_TO_WIN, ECONOMY, FUEL_MAX, GALAXY, HULL_MAX, PLANET_KINDS, SCREEN_OVER, SCREEN_PLAY, SCREEN_WIN, SHIP } from './config.js';
import { chance, intRange, mulberry32, pick, planetName, range, starName } from './random.js';

export const EVENT_SCAN = 1;
export const EVENT_HARVEST = 2;
export const EVENT_DOCK = 4;
export const EVENT_WIN = 8;
export const EVENT_OVER = 16;
export const EVENT_HIT = 32;
export const EVENT_BEACON = 64;

const STAR_COLOURS = ['#ffd9a0', '#fff3c4', '#ffb36b', '#a8c8ff', '#ff9d7a', '#d7ecff', '#ffe9b8'];

/** What a scan can find on each planet kind: [findKind, weight]. Finds are dealt at generation. */
const FIND_TABLE = {
  verdant: [['flora', 5], ['life', 2], ['ore', 2], ['crystal', 1]],
  ocean: [['helium', 4], ['life', 2], ['crystal', 2], ['flora', 1]],
  desert: [['ore', 4], ['artifact', 2], ['crystal', 2], ['empty', 1]],
  frozen: [['crystal', 4], ['helium', 3], ['ore', 2], ['empty', 1]],
  volcanic: [['ore', 5], ['helium', 2], ['crystal', 2], ['artifact', 1]],
  barren: [['ore', 3], ['empty', 3], ['artifact', 1], ['crystal', 1]],
  gasgiant: [['helium', 6], ['crystal', 1]],
};

const FIND_TEXT = {
  flora: (f) => `Xenoflora beds — ${f.samples} samples crated`,
  life: (f) => `Life signs! A listening reef answers the ping — ${f.samples} samples, data worth ${f.credits}¤`,
  ore: (f) => `Ferric ore veins — ${f.samples} samples crated`,
  helium: (f) => `Helium-3 skimmings — ${f.samples} samples crated`,
  crystal: (f) => `Cryo-crystal lattice — ${f.samples} samples crated`,
  artifact: (f) => `A drowned machine, older than the chart — sold on for ${f.credits}¤`,
  empty: () => 'Dust and old sunlight. Nothing the Survey will pay for',
  beacon: (f) => `AN ELDER BEACON, still singing — secured for ${f.credits}¤`,
};

function dealFind(rng, kind) {
  const table = FIND_TABLE[kind];
  let total = 0;
  for (const [, w] of table) total += w;
  let roll = rng() * total;
  let findKind = 'empty';
  for (const [name, w] of table) {
    roll -= w;
    if (roll <= 0) { findKind = name; break; }
  }
  const find = { kind: findKind, samples: 0, credits: 0 };
  if (findKind === 'flora' || findKind === 'ore' || findKind === 'helium' || findKind === 'crystal') {
    find.samples = intRange(rng, 2, 4);
  } else if (findKind === 'life') {
    find.samples = 2;
    find.credits = intRange(rng, 25, 45);
  } else if (findKind === 'artifact') {
    find.credits = intRange(rng, 85, 140);
  } else if (findKind === 'empty') {
    find.credits = 5;
  }
  return find;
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
    this.addLog('Survey charter granted. Find the three Elder Beacons.', 'good');
    this.addLog('Meridian Station sells fuel and buys samples. Gas giants give fuel free.', 'dim');
  }

  generate(rng) {
    const used = new Set(['Meridian']);
    const home = { id: 0, name: 'Meridian', x: GALAXY.width / 2, y: GALAXY.height / 2, starRadius: 40, starColour: '#ffe9b8', home: true };
    this.systems.push(home);
    for (let i = 1; i < 12; i += 1) {
      let x = 0;
      let y = 0;
      for (let tries = 0; tries < 200; tries += 1) {
        x = range(rng, 520, GALAXY.width - 520);
        y = range(rng, 520, GALAXY.height - 520);
        if (this.systems.every((s) => Math.hypot(s.x - x, s.y - y) > 980)) break;
      }
      this.systems.push({
        id: i, name: starName(rng, used), x, y,
        starRadius: range(rng, 26, 44), starColour: pick(rng, STAR_COLOURS), home: false,
      });
    }
    let planetId = 0;
    for (const system of this.systems) {
      const count = system.home ? 3 : intRange(rng, 2, 4);
      for (let i = 0; i < count; i += 1) {
        const angle = range(rng, 0, Math.PI * 2);
        const dist = range(rng, 170, 430);
        const kind = system.home ? ['verdant', 'ocean', 'barren'][i] : pick(rng, PLANET_KINDS);
        const planet = {
          id: planetId,
          systemId: system.id,
          name: planetName(system.name, i),
          kind,
          x: system.x + Math.cos(angle) * dist,
          y: system.y + Math.sin(angle) * dist,
          radius: kind === 'gasgiant' ? range(rng, 34, 46) : range(rng, 16, 30),
          ringed: kind === 'gasgiant' ? chance(rng, 0.6) : chance(rng, 0.12),
          shade: rng(),
          scanned: false,
          harvested: false,
          isBeacon: false,
          find: dealFind(rng, kind),
        };
        planetId += 1;
        this.planets.push(planet);
        system.planets = system.planets || [];
        system.planets.push(planet.id);
      }
    }
    // Three Elder Beacons, in three different foreign systems, and never on a gas giant:
    // a beacon world must be one a captain can scan and sample.
    const foreign = this.systems.filter((s) => !s.home);
    const shuffled = [...foreign].sort(() => rng() - 0.5);
    for (const system of shuffled.slice(0, BEACONS_TO_WIN)) {
      const candidates = this.planets.filter((p) => p.systemId === system.id && p.kind !== 'gasgiant');
      if (candidates.length === 0) continue;
      const planet = pick(rng, candidates);
      planet.isBeacon = true;
      planet.find = { kind: 'beacon', samples: 0, credits: ECONOMY.beaconBonus };
    }
    this.station = { x: home.x + 120, y: home.y - 150, name: 'Meridian Station' };
    // Asteroid fields: three loose clusters plus strays, all drifting slowly.
    for (let c = 0; c < 3; c += 1) {
      const cx = range(rng, 700, GALAXY.width - 700);
      const cy = range(rng, 700, GALAXY.height - 700);
      for (let i = 0; i < 22; i += 1) {
        this.asteroids.push(this.makeAsteroid(rng, cx + range(rng, -260, 260), cy + range(rng, -200, 200)));
      }
    }
    for (let i = 0; i < 30; i += 1) {
      this.asteroids.push(this.makeAsteroid(rng, range(rng, 200, GALAXY.width - 200), range(rng, 200, GALAXY.height - 200)));
    }
  }

  makeAsteroid(rng, x, y) {
    return {
      x, y,
      vx: range(rng, -9, 9), vy: range(rng, -9, 9),
      radius: range(rng, 8, 22),
      rot: range(rng, 0, Math.PI * 2),
      rotSpeed: range(rng, -0.4, 0.4),
      jag: rng(),
    };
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
    const p = this.nearPlanet;
    if (!p) return { kind: 'none', progress: 0 };
    if (p.kind === 'gasgiant' && !p.harvested) return { kind: 'scoop', progress: 0, planet: p };
    if (!p.scanned) return { kind: 'scan', progress: this.scanProgress, planet: p };
    if (!p.harvested) return { kind: 'harvest', progress: this.harvestProgress, planet: p };
    return { kind: 'done', progress: 0, planet: p };
  }

  step(dt, input) {
    let events = 0;
    this.time += dt;
    for (const a of this.asteroids) {
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.rot += a.rotSpeed * dt;
      if (a.x < 60) a.x = GALAXY.width - 60;
      if (a.x > GALAXY.width - 60) a.x = 60;
      if (a.y < 60) a.y = GALAXY.height - 60;
      if (a.y > GALAXY.height - 60) a.y = 60;
    }
    if (this.screen !== SCREEN_PLAY) return events;
    this.clock += dt;
    const ship = this.ship;

    // --- flight: the nose chases the aim, the drive pushes along the nose ---
    if (input.aimX !== null && input.aimX !== undefined) {
      const want = Math.atan2(input.aimY - ship.y, input.aimX - ship.x);
      let diff = want - ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turn = SHIP.turnRate * dt;
      ship.angle += Math.max(-turn, Math.min(turn, diff));
    }
    const thrusting = input.thrust > 0 && this.fuel > 0;
    if (thrusting) {
      ship.vx += Math.cos(ship.angle) * SHIP.accel * input.thrust * dt;
      ship.vy += Math.sin(ship.angle) * SHIP.accel * input.thrust * dt;
      this.fuel = Math.max(0, this.fuel - SHIP.burnRate * input.thrust * dt);
    }
    if (input.brake) {
      const damp = Math.exp(-2.4 * dt);
      ship.vx *= damp;
      ship.vy *= damp;
    }
    const drag = Math.exp(-0.16 * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const sp = this.speed();
    if (sp > SHIP.maxSpeed) {
      ship.vx = (ship.vx / sp) * SHIP.maxSpeed;
      ship.vy = (ship.vy / sp) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    ship.x = Math.max(30, Math.min(GALAXY.width - 30, ship.x));
    ship.y = Math.max(30, Math.min(GALAXY.height - 30, ship.y));

    // --- asteroids: a bounce, a fine of hull plate, and a short mercy window ---
    this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    for (const a of this.asteroids) {
      const d = Math.hypot(a.x - ship.x, a.y - ship.y);
      if (d < a.radius + SHIP.radius && d > 0.01) {
        const nx = (ship.x - a.x) / d;
        const ny = (ship.y - a.y) / d;
        ship.x = a.x + nx * (a.radius + SHIP.radius + 2);
        ship.y = a.y + ny * (a.radius + SHIP.radius + 2);
        const dot = ship.vx * nx + ship.vy * ny;
        if (dot < 0) {
          ship.vx -= 1.6 * dot * nx;
          ship.vy -= 1.6 * dot * ny;
        }
        if (this.hitCooldown === 0) {
          this.hull -= 7;
          this.hitCooldown = 0.9;
          events |= EVENT_HIT;
          this.addLog('Hull strike on a charted rock. The Survey fines no one, this time.', 'bad');
          if (this.hull <= 0) {
            this.hull = 0;
            this.screen = SCREEN_OVER;
            events |= EVENT_OVER;
            this.addLog('The Far Lantern broke up among the rocks.', 'bad');
            return events;
          }
        }
      }
    }

    // --- proximity: the nearest world inside the action pad, and the station ---
    this.nearPlanet = null;
    let best = Infinity;
    for (const p of this.planets) {
      const d = Math.hypot(p.x - ship.x, p.y - ship.y) - p.radius;
      if (d < SHIP.actionPad && d < best) {
        best = d;
        this.nearPlanet = p;
      }
    }
    this.nearStation = Math.hypot(this.station.x - ship.x, this.station.y - ship.y) < 140;
    const slow = this.speed() <= SHIP.scanMaxSpeed;
    const interactEdge = input.interact && !this.prevInteract;
    this.prevInteract = input.interact;

    // --- the station: a press sells the hold; holding on buys fuel ---
    if (this.nearStation && interactEdge && this.samples > 0) {
      const sold = this.samples * ECONOMY.samplePrice;
      this.credits += sold;
      this.creditsEarned += sold;
      this.addLog(`Sold ${this.samples} samples at Meridian Station for ${sold}¤.`, 'good');
      this.samples = 0;
      events |= EVENT_DOCK;
    }
    if (this.nearStation && input.interact && this.fuel < FUEL_MAX && this.credits > 0) {
      const want = Math.min(FUEL_MAX - this.fuel, dt * 26);
      const cost = want * ECONOMY.fuelPrice;
      if (this.credits >= cost) {
        this.fuel += want;
        this.credits -= cost;
        events |= EVENT_DOCK;
      }
    }

    // --- gas giants: free fuel for a steady hand, skimmed off the upper winds ---
    this.scooping = false;
    const near = this.nearPlanet;
    if (near && near.kind === 'gasgiant' && slow && this.fuel < FUEL_MAX) {
      this.scooping = true;
      this.fuel = Math.min(FUEL_MAX, this.fuel + ECONOMY.scoopRate * dt);
      if (!this.scoopLogged) {
        this.scoopLogged = true;
        this.addLog(`Skimming the upper winds of ${near.name} — fuel, free and slow.`, 'info');
      }
    } else if (!near) {
      this.scoopLogged = false;
    }

    // --- scanning, then sampling: both are held locks at a near standstill ---
    if (near && !near.scanned) {
      if (input.interact && slow && this.fuel > 0) {
        this.scanProgress += dt / SHIP.scanSeconds;
        if (this.scanProgress >= 1) {
          near.scanned = true;
          this.scanProgress = 0;
          this.discoveries += 1;
          events |= EVENT_SCAN;
          if (near.isBeacon) {
            this.addLog(`SCAN ${near.name}: the signal is old, patient, and not human. An Elder Beacon sleeps here.`, 'good');
          } else {
            this.addLog(`SCAN ${near.name} (${near.kind}): ${FIND_TEXT[near.find.kind](near.find)}.`, 'info');
          }
        }
      } else {
        this.scanProgress = Math.max(0, this.scanProgress - dt * 0.7);
      }
    } else if (near && near.scanned && !near.harvested && near.kind !== 'gasgiant') {
      if (input.interact && slow) {
        this.harvestProgress += dt / 0.8;
        if (this.harvestProgress >= 1) {
          near.harvested = true;
          this.harvestProgress = 0;
          events |= EVENT_HARVEST;
          this.samples += near.find.samples;
          if (near.find.credits > 0) {
            this.credits += near.find.credits;
            this.creditsEarned += near.find.credits;
          }
          if (near.isBeacon) {
            this.beacons += 1;
            events |= EVENT_BEACON;
            this.addLog(`ELDER BEACON ${this.beacons} of ${BEACONS_TO_WIN} secured aboard the Far Lantern.`, 'good');
            if (this.beacons >= BEACONS_TO_WIN) {
              this.screen = SCREEN_WIN;
              events |= EVENT_WIN;
              this.addLog('The chart is sung complete. The Survey is satisfied.', 'good');
              return events;
            }
          } else if (near.find.kind !== 'empty') {
            this.addLog(`SURVEYED ${near.name}: ${FIND_TEXT[near.find.kind](near.find)}.`, 'good');
          } else {
            this.addLog(`SURVEYED ${near.name}: dust, duly notarised (+5¤).`, 'dim');
          }
        }
      } else {
        this.harvestProgress = Math.max(0, this.harvestProgress - dt * 0.7);
      }
    } else {
      this.scanProgress = 0;
      this.harvestProgress = 0;
    }

    // --- stranded: dry tanks and no drift left is the end of the charter ---
    if (this.fuel <= 0 && !this.scooping && this.speed() < 5) {
      this.strandedTimer += dt;
      if (this.strandedTimer > 2.5) {
        this.screen = SCREEN_OVER;
        events |= EVENT_OVER;
        this.addLog('Tanks dry, drive cold. The Far Lantern drifts on without her crew\u2019s leave.', 'bad');
      }
    } else {
      this.strandedTimer = 0;
    }
    return events;
  }
}
