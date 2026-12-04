// STARWARD SURVEY — boot and the frame loop. This file owns the canvas, turns the
// player's hands into world input, answers world events with sound, and stages the
// screenshot scenes when the page is opened with ?shot=start|play|scan|end — the maker's
// own way of taking the pictures in screenshots/, since the scenes are real games played
// forward by shots.js's autopilot rather than posed stills.
//
// Everything mutable about the running page — the current world, the step accumulator,
// the view size — lives in the one `session` object below, and the loop functions close
// over it, so there is exactly one place to look for the state of a run.
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, STEP } from './config.js';
import { World, EVENT_BEACON, EVENT_DOCK, EVENT_HARVEST, EVENT_HIT, EVENT_OVER, EVENT_SCAN, EVENT_WIN } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { stageShot } from './shots.js';

const query = new URLSearchParams(location.search);
const homeSeed = Number.parseInt(query.get('seed') || '7', 10) || 7;
const shotScene = query.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const renderer = new Renderer();
const input = new Input(canvas);
const sfx = new Sfx();

const session = {
  world: new World(homeSeed),
  galaxiesFlown: 0,
  viewWidth: 0,
  viewHeight: 0,
  accumulator: 0,
  lastTimestamp: performance.now(),
  statusCountdown: 0,
  pressPending: false,
};

function fitCanvas() {
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  session.viewWidth = window.innerWidth;
  session.viewHeight = window.innerHeight;
  canvas.width = Math.round(session.viewWidth * ratio);
  canvas.height = Math.round(session.viewHeight * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

/** A fresh galaxy, seeded on from the last: R and the end-screen click both land here. */
function chartNewGalaxy() {
  session.galaxiesFlown += 1;
  session.world = new World(homeSeed + session.galaxiesFlown * 101);
  session.world.screen = SCREEN_PLAY;
}

/** Answer a step's event bits with the sounds they deserve. */
function playEvents(events) {
  const sounds = [
    [EVENT_SCAN, () => sfx.scanDone()],
    [EVENT_HARVEST, () => sfx.harvest()],
    [EVENT_BEACON, () => sfx.beacon()],
    [EVENT_DOCK, () => sfx.dock()],
    [EVENT_HIT, () => sfx.hit()],
    [EVENT_WIN, () => sfx.sting(true)],
    [EVENT_OVER, () => sfx.sting(false)],
  ];
  for (const [bit, play] of sounds) {
    if (events & bit) play();
  }
}

/** The mouse position in world units, through the camera the renderer last used. */
function mouseInWorld() {
  return { x: input.mouseX + (renderer.camX || 0), y: input.mouseY + (renderer.camY || 0) };
}

function advanceOneStep() {
  const world = session.world;
  if (input.takeClick() || input.takeEnter()) {
    sfx.ensure();
    if (world.screen === SCREEN_TITLE) {
      world.screen = SCREEN_PLAY;
    } else if (world.screen === SCREEN_WIN || world.screen === SCREEN_OVER) {
      chartNewGalaxy();
      return;
    }
    // A click during play means a course, not a confirmation; applyPress reads it below.
  }
  if (input.takeRestart() && world.screen !== SCREEN_TITLE) {
    chartNewGalaxy();
    return;
  }
  if (input.takeHelp() && world.screen === SCREEN_PLAY) {
    world.helpOpen = !world.helpOpen;
  }
  if (world.screen === SCREEN_PLAY) {
    const aim = mouseInWorld();
    playEvents(world.step(STEP, {
      aimX: aim.x,
      aimY: aim.y,
      thrust: input.thrust,
      brake: input.brake,
      interact: input.interact,
    }));
  } else {
    world.step(STEP, { aimX: null, aimY: null, thrust: 0, brake: false, interact: false });
  }
}

// Course-setting clicks are presses, not holds: watch the raw edge on its own channel.
canvas.addEventListener('mousedown', () => { session.pressPending = true; });

function applyPress() {
  if (!session.pressPending) return;
  session.pressPending = false;
  const world = session.world;
  if (world.screen !== SCREEN_PLAY || shotScene) return;
  const point = mouseInWorld();
  let chosen = null;
  let chosenDistance = Infinity;
  for (const planet of world.planets) {
    const d = Math.hypot(planet.x - point.x, planet.y - point.y);
    if (d < planet.radius + 40 && d < chosenDistance) {
      chosenDistance = d;
      chosen = planet;
    }
  }
  world.navTargetId = chosen ? chosen.id : null;
}

/** The accessible status line, refreshed twice a second while a run is live. */
function refreshStatus(elapsed) {
  session.statusCountdown += elapsed;
  if (session.statusCountdown <= 0.5) return;
  session.statusCountdown = 0;
  const world = session.world;
  statusLine.textContent = world.screen === SCREEN_PLAY
    ? 'Fuel ' + Math.round(world.fuel) + ', hull ' + Math.round(world.hull) + ', credits ' + Math.round(world.credits) + ', beacons ' + world.beacons + ' of 3.'
    : 'Starward Survey — ' + world.screen + ' screen.';
}

if (shotScene) {
  // A staged frame: play the scene out, then hold it, advancing only the cosmetics.
  stageShot(shotScene, session.world);
  window.__staged = shotScene;
  const holdFrame = (now) => {
    requestAnimationFrame(holdFrame);
    const elapsed = Math.min(0.05, (now - session.lastTimestamp) / 1000);
    session.lastTimestamp = now;
    session.world.time += elapsed; // twinkle, pulses, the station's slow turn — nothing that plays
    renderer.draw(ctx, session.world, session.viewWidth, session.viewHeight);
  };
  requestAnimationFrame(holdFrame);
} else {
  const liveFrame = (now) => {
    requestAnimationFrame(liveFrame);
    let elapsed = (now - session.lastTimestamp) / 1000;
    session.lastTimestamp = now;
    if (elapsed > 0.25) elapsed = 0.25;
    session.accumulator += elapsed;
    while (session.accumulator >= STEP) {
      applyPress();
      advanceOneStep();
      session.accumulator -= STEP;
    }
    sfx.setThrust(session.world.screen === SCREEN_PLAY ? input.thrust : 0);
    renderer.draw(ctx, session.world, session.viewWidth, session.viewHeight);
    refreshStatus(elapsed);
  };
  requestAnimationFrame(liveFrame);
}
