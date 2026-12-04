// STARWARD SURVEY — the tuning sheet. Every number the world, the renderer and the
// screenshot staging agree on lives in this one file, so a staged frame and a frame from
// real play are built out of the same constants and can never drift apart.
export const STEP = 1 / 60;

/** The four screens the game moves between; main.js and shots.js both speak these names. */
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_WIN = 'win';
export const SCREEN_OVER = 'over';

/** The charted volume. World units are "kilometres" in the flavour text and nothing else. */
export const GALAXY = { width: 7200, height: 4800 };

export const SHIP = {
  radius: 11,
  /** Drive acceleration while the key is held, units/s^2. */
  accel: 300,
  /** Soft ceiling on speed, imposed by drive drag. */
  maxSpeed: 360,
  /** How quickly the nose swings toward the aim point, radians/s. */
  turnRate: 7.5,
  /** Fuel burned per second of full thrust. */
  burnRate: 2.6,
  /** The fastest the ship may move while the survey scanner holds a lock, units/s. */
  scanMaxSpeed: 70,
  /** Seconds of unbroken lock one scan takes. */
  scanSeconds: 2.4,
  /** Reach beyond a planet's rim inside which its scan and harvest actions work. */
  actionPad: 95,
};

export const FUEL_MAX = 100;
export const HULL_MAX = 100;

/** The survey's economics: samples and finds sell, station fuel costs, scooping is free. */
export const ECONOMY = {
  samplePrice: 14,
  fuelPrice: 0.35, // credits for one unit of fuel, bought docked at the station
  scoopRate: 7, // units of fuel per second skimmed off a gas giant's upper winds
  beaconBonus: 150,
  discoveryBonus: 25,
};

export const BEACONS_TO_WIN = 3;

/** The planet kinds a world can be rolled as; world.js owns what each kind tends to hide. */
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
