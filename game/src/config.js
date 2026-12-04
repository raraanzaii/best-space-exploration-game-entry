// STARWARD SURVEY — tuning constants. Everything the world, the renderer and the screenshot
// staging share lives here, so a staged frame and a played frame are built from the same numbers.
export const STEP = 1 / 60;

/** The four screens the game can be on; main.js and shots.js agree on these. */
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_WIN = 'win';
export const SCREEN_OVER = 'over';

/** The charted volume: one galaxy map, world units are "kilometres" for flavour text only. */
export const GALAXY = { width: 7200, height: 4800 };

export const SHIP = {
  radius: 11,
  /** Acceleration while the drive burns, units/s^2. */
  accel: 300,
  /** Soft speed cap from drive drag, units/s. */
  maxSpeed: 360,
  /** How fast the nose swings toward the aim point, radians/s. */
  turnRate: 7.5,
  /** Fuel burned per second at full thrust. */
  burnRate: 2.6,
  /** Top speed at which the survey scanner can hold a lock, units/s. */
  scanMaxSpeed: 70,
  /** Seconds of held lock a scan needs. */
  scanSeconds: 2.4,
  /** Extra reach past a planet's rim where its scan/harvest actions work. */
  actionPad: 95,
};

export const FUEL_MAX = 100;
export const HULL_MAX = 100;

/** Mission economics: samples sell at the station, fuel is bought there, scooping is free. */
export const ECONOMY = {
  samplePrice: 14,
  fuelPrice: 0.35, // credits per unit of fuel while docked
  scoopRate: 7, // fuel per second skimmed from a gas giant
  beaconBonus: 150,
  discoveryBonus: 25,
};

export const BEACONS_TO_WIN = 3;

/** Planet kinds: palette + the finds each kind tends to hide (world.js owns the tables). */
export const PLANET_KINDS = ['verdant', 'ocean', 'desert', 'frozen', 'volcanic', 'barren', 'gasgiant'];

export const COLOURS = {
  space: '#05070f',
  ink: '#0a0f1e',
  panel: 'rgba(8, 14, 28, 0.82)',
  panelEdge: 'rgba(94, 234, 212, 0.55)',
  teal: '#5eead4',
  amber: '#fbbf24',
  coral: '#fb7185',
  text: '#dbe7ff',
  dim: '#7d8db0',
  good: '#4ade80',
  bad: '#f87171',
};
