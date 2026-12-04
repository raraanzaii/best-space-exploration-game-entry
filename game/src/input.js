// Keyboard and mouse state as plain data that main.js reads once per step. This file knows
// nothing about the game's rules; it only reports what the player's hands are doing, and
// turns held keys and one-off presses into the edges the frame loop consumes.

const SWALLOWED = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];

export class Input {
  constructor(canvas) {
    this.held = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseDown = false;
    this.clicked = false; // an edge: true only for the frame after a press lands
    this.enterPressed = false;
    this.restartPressed = false;
    this.helpPressed = false;

    window.addEventListener('keydown', (event) => {
      if (SWALLOWED.includes(event.code)) event.preventDefault();
      this.held.add(event.code);
      if (event.code === 'Enter') this.enterPressed = true;
      if (event.code === 'KeyR') this.restartPressed = true;
      if (event.code === 'KeyH') this.helpPressed = true;
    });
    window.addEventListener('keyup', (event) => this.held.delete(event.code));
    window.addEventListener('blur', () => this.held.clear());

    canvas.addEventListener('mousemove', (event) => {
      this.mouseX = event.clientX;
      this.mouseY = event.clientY;
    });
    canvas.addEventListener('mousedown', (event) => {
      this.mouseDown = true;
      this.clicked = true;
      this.mouseX = event.clientX;
      this.mouseY = event.clientY;
    });
    window.addEventListener('mouseup', () => {
      this.mouseDown = false;
    });
  }

  /** Thrust is a level, not a boolean: 1 while W or Up is held, otherwise 0. */
  get thrust() {
    return this.held.has('KeyW') || this.held.has('ArrowUp') ? 1 : 0;
  }

  get brake() {
    return this.held.has('KeyS') || this.held.has('ArrowDown');
  }

  get interact() {
    return this.held.has('KeyE') || this.held.has('Space');
  }

  /** Read-and-clear the click edge, so a single press is a single command. */
  takeClick() {
    const wasClicked = this.clicked;
    this.clicked = false;
    return wasClicked;
  }

  takeEnter() {
    const wasPressed = this.enterPressed;
    this.enterPressed = false;
    return wasPressed;
  }

  takeRestart() {
    const wasPressed = this.restartPressed;
    this.restartPressed = false;
    return wasPressed;
  }

  takeHelp() {
    const wasPressed = this.helpPressed;
    this.helpPressed = false;
    return wasPressed;
  }
}
