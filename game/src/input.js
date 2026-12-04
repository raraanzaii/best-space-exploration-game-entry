// Keyboard and mouse state, kept as plain data main.js reads each step. Nothing here knows
// the rules; it only reports what the player's hands are doing.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseDown = false;
    this.clicked = false; // an edge: true for the one frame after a press
    this.enterPressed = false;
    this.restartPressed = false;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (e.code === 'Enter') this.enterPressed = true;
      if (e.code === 'KeyR') this.restartPressed = true;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('mousemove', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });
    canvas.addEventListener('mousedown', (e) => {
      this.mouseDown = true;
      this.clicked = true;
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });
    window.addEventListener('mouseup', () => {
      this.mouseDown = false;
    });
  }

  get thrust() {
    return this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
  }

  get brake() {
    return this.keys.has('KeyS') || this.keys.has('ArrowDown');
  }

  get interact() {
    return this.keys.has('KeyE') || this.keys.has('Space');
  }

  /** Read-and-clear the click edge, so one press is one command. */
  takeClick() {
    const was = this.clicked;
    this.clicked = false;
    return was;
  }

  takeEnter() {
    const was = this.enterPressed;
    this.enterPressed = false;
    return was;
  }

  takeRestart() {
    const was = this.restartPressed;
    this.restartPressed = false;
    return was;
  }
}
