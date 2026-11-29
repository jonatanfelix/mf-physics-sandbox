// Keyboard and mouse plumbing: pointer positions in world pixels (the canvas is a fixed 1280 by
// 720 stage scaled by CSS), held keys for driving, and the one-shot actions the game reacts to.
export class Input {
  constructor(canvas, handlers) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.keys = new Set();
    this.left = false;
    this.right = false;
    this.up = false;
    this.pointer = { x: 0, y: 0, inside: false };
    this.dragging = false;
    this.bind();
  }

  worldPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  bind() {
    const canvas = this.canvas;
    const h = this.handlers;
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener('pointerdown', (event) => {
      canvas.setPointerCapture(event.pointerId);
      const p = this.worldPoint(event);
      this.pointer = { ...p, inside: true };
      h.audio.unlock();
      if (event.button === 2) {
        h.onErase(p.x, p.y);
        return;
      }
      this.dragging = true;
      h.onDown(p.x, p.y);
    });
    canvas.addEventListener('pointermove', (event) => {
      const p = this.worldPoint(event);
      this.pointer = { ...p, inside: true };
      h.onMove(p.x, p.y);
    });
    canvas.addEventListener('pointerup', (event) => {
      if (!this.dragging) return;
      this.dragging = false;
      const p = this.worldPoint(event);
      h.onUp(p.x, p.y);
    });
    canvas.addEventListener('pointercancel', () => {
      this.dragging = false;
      h.onCancel();
    });
    canvas.addEventListener('pointerleave', () => {
      this.pointer.inside = false;
      h.onLeave();
    });
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      h.onRotate(event.deltaY > 0 ? 1 : -1);
    }, { passive: false });

    window.addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      if ([' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(key)) event.preventDefault();
      if (event.repeat) return;
      this.keys.add(key);
      this.syncDrive();
      h.audio.unlock();
      h.onKey(key, event);
    });
    window.addEventListener('keyup', (event) => {
      const key = event.key.toLowerCase();
      this.keys.delete(key);
      this.syncDrive();
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.syncDrive();
    });
  }

  syncDrive() {
    this.left = this.keys.has('arrowleft') || this.keys.has('a');
    this.right = this.keys.has('arrowright') || this.keys.has('d');
    this.up = this.keys.has('arrowup') || this.keys.has('w');
  }
}
