// STARWARD SURVEY — boot and the frame loop. This file owns the canvas, turns the
// player's hands into world input, answers world events with sound, and stages the
// screenshot scenes when the page is opened with ?shot=start|play|scan|end — the maker's
// own way of taking the pictures in screenshots/, since the scenes are real games played
// forward by shots.js's autopilot rather than posed stills.
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, STEP } from './config.js';
import { World, EVENT_BEACON, EVENT_DOCK, EVENT_HARVEST, EVENT_HIT, EVENT_OVER, EVENT_SCAN, EVENT_WIN } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const baseSeed = Number.parseInt(params.get('seed') || '7', 10) || 7;
const shotName = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const renderer = new Renderer();
const input = new Input(canvas);
const sfx = new Sfx();

let viewW = 0;
let viewH = 0;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

let runIndex = 0;
let world = new World(baseSeed);
let accumulator = 0;
let last = performance.now();
let statusTimer = 0;

function restart() {
  runIndex += 1;
  world = new World(baseSeed + runIndex * 101);
  world.screen = SCREEN_PLAY;
}

function react(events) {
  if (events & EVENT_SCAN) sfx.scanDone();
  if (events & EVENT_HARVEST) sfx.harvest();
  if (events & EVENT_BEACON) sfx.beacon();
  if (events & EVENT_DOCK) sfx.dock();
  if (events & EVENT_HIT) sfx.hit();
  if (events & EVENT_WIN) sfx.sting(true);
  if (events & EVENT_OVER) sfx.sting(false);
}

/** The mouse position in world units, through the camera the renderer last used. */
function mouseWorld() {
  return { x: input.mouseX + (renderer.camX || 0), y: input.mouseY + (renderer.camY || 0) };
}

function stepOnce() {
  if (input.takeClick() || input.takeEnter()) {
    sfx.ensure();
    if (world.screen === SCREEN_TITLE) {
      world.screen = SCREEN_PLAY;
    } else if (world.screen === SCREEN_WIN || world.screen === SCREEN_OVER) {
      restart();
      return;
    }
    // A click during play lays in a course instead; handlePress (below) reads the raw press.
  }
  if (input.takeRestart() && world.screen !== SCREEN_TITLE) {
    restart();
    return;
  }
  if (world.screen === SCREEN_PLAY) {
    const aim = mouseWorld();
    const events = world.step(STEP, {
      aimX: aim.x,
      aimY: aim.y,
      thrust: input.thrust,
      brake: input.brake,
      interact: input.interact,
    });
    react(events);
  } else {
    world.step(STEP, { aimX: null, aimY: null, thrust: 0, brake: false, interact: false });
  }
}

// Course-setting clicks are presses, not holds: watch the raw edge separately.
let pressEdge = false;
canvas.addEventListener('mousedown', () => { pressEdge = true; });

function handlePress() {
  if (!pressEdge) return;
  pressEdge = false;
  if (world.screen !== SCREEN_PLAY || shotName) return;
  const p = mouseWorld();
  let best = null;
  let bestD = Infinity;
  for (const planet of world.planets) {
    const d = Math.hypot(planet.x - p.x, planet.y - p.y);
    if (d < planet.radius + 40 && d < bestD) { bestD = d; best = planet; }
  }
  world.navTargetId = best ? best.id : null;
}

if (shotName) {
  stageShot(shotName, world);
  window.__staged = shotName;
  const frozenFrame = (now) => {
    requestAnimationFrame(frozenFrame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    world.time += dt; // cosmetics only: twinkle, pulses, the station's slow turn
    renderer.draw(ctx, world, viewW, viewH);
  };
  requestAnimationFrame(frozenFrame);
} else {
  const frame = (now) => {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;
    accumulator += dt;
    while (accumulator >= STEP) {
      handlePress();
      stepOnce();
      accumulator -= STEP;
    }
    sfx.setThrust(world.screen === SCREEN_PLAY ? input.thrust : 0);
    renderer.draw(ctx, world, viewW, viewH);
    statusTimer += dt;
    if (statusTimer > 0.5) {
      statusTimer = 0;
      status.textContent = world.screen === SCREEN_PLAY
        ? 'Fuel ' + Math.round(world.fuel) + ', hull ' + Math.round(world.hull) + ', credits ' + Math.round(world.credits) + ', beacons ' + world.beacons + ' of 3.'
        : 'Starward Survey — ' + world.screen + ' screen.';
    }
  };
  requestAnimationFrame(frame);
}
