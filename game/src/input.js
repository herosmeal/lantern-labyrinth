// Lantern Labyrinth — keyboard and pointer input.
// Held movement keys are polled each simulation step; one-shot actions
// (pause, restart, mute, confirm) and clicks are queued for the main loop.

const MOVE_KEYS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
};

const ACTION_KEYS = {
  KeyP: 'pause',
  Escape: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
  Enter: 'confirm',
  Space: 'confirm',
  KeyN: 'next',
};

export class Input {
  /**
   * @param canvas  the game canvas (pointer events land here)
   * @param toLogical  converts client coords to logical 1280x720 coords
   */
  constructor(canvas, toLogical) {
    this.held = new Set();
    this.actions = [];
    this.clicks = [];
    this.toLogical = toLogical;

    window.addEventListener('keydown', (event) => {
      if (MOVE_KEYS[event.code] || event.code === 'Space') event.preventDefault();
      if (event.repeat) return;
      if (MOVE_KEYS[event.code]) this.held.add(event.code);
      const action = ACTION_KEYS[event.code];
      if (action) this.actions.push(action);
    });
    window.addEventListener('keyup', (event) => {
      this.held.delete(event.code);
    });
    window.addEventListener('blur', () => this.held.clear());

    canvas.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      const point = toLogical(event.clientX, event.clientY);
      this.clicks.push(point);
    });
  }

  /** Current movement vector from held keys, components in [-1, 1]. */
  vector() {
    let x = 0;
    let y = 0;
    for (const code of this.held) {
      const dir = MOVE_KEYS[code];
      if (dir) {
        x += dir[0];
        y += dir[1];
      }
    }
    return { x, y };
  }

  /** Drain queued one-shot actions. */
  takeActions() {
    const taken = this.actions;
    this.actions = [];
    return taken;
  }

  /** Drain queued clicks (logical coordinates). */
  takeClicks() {
    const taken = this.clicks;
    this.clicks = [];
    return taken;
  }
}
