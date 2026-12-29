// js/input.js — Mouse & keyboard input handler (plain script)
class InputHandler {
  constructor(canvas) {
    this.canvas = canvas;
    this.mouse = { x: 0, y: 0, down: false };
    this.dragStart = null;
    this.isAiming = false;

    this.onShoot = null;       // callback(vx, vy)
    this.onAction = null;      // callback() for title / next level / retry
    this.onRestart = null;     // callback() for 'R' key

    this._bindEvents();
  }

  _getCanvasPos(e) {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return { x: 0, y: 0 };
    }
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    const x = Math.max(0, Math.min(this.canvas.width, (e.clientX - rect.left) * scaleX));
    const y = Math.max(0, Math.min(this.canvas.height, (e.clientY - rect.top) * scaleY));
    return { x, y };
  }

  _bindEvents() {
    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 2) {
        // Right-click cancels aiming
        this.cancelAim();
        return;
      }
      if (e.button !== 0) return;

      const pos = this._getCanvasPos(e);
      this.mouse.x = pos.x;
      this.mouse.y = pos.y;
      this.mouse.down = true;
      this.dragStart = { x: pos.x, y: pos.y };
      this.isAiming = true;

      if (this.onAction) {
        this.onAction();
      }
    });

    window.addEventListener('mousemove', (e) => {
      const pos = this._getCanvasPos(e);
      this.mouse.x = pos.x;
      this.mouse.y = pos.y;
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button !== 0) return;
      if (this.isAiming && this.dragStart && this.onShoot) {
        const dx = this.dragStart.x - this.mouse.x;
        const dy = this.dragStart.y - this.mouse.y;
        const dist = Math.hypot(dx, dy);

        if (dist >= CONFIG.PHYSICS.MIN_DRAG_DIST) {
          const clamped = Math.min(dist, CONFIG.PHYSICS.MAX_DRAG_DIST);
          const power = (clamped / CONFIG.PHYSICS.MAX_DRAG_DIST) * CONFIG.PHYSICS.MAX_SHOT_POWER;
          const angle = Math.atan2(dy, dx);
          this.onShoot(Math.cos(angle) * power, Math.sin(angle) * power);
        }
      }
      this.mouse.down = false;
      this.isAiming = false;
      this.dragStart = null;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.cancelAim();
      } else if (e.key === 'r' || e.key === 'R') {
        if (this.onRestart) this.onRestart();
      } else if (e.key === ' ' || e.key === 'Enter') {
        if (this.onAction) this.onAction();
      }
    });
  }

  cancelAim() {
    this.isAiming = false;
    this.dragStart = null;
    this.mouse.down = false;
  }

  getAimVector() {
    if (!this.isAiming || !this.dragStart) return null;
    const dx = this.dragStart.x - this.mouse.x;
    const dy = this.dragStart.y - this.mouse.y;
    const dist = Math.hypot(dx, dy);
    if (dist < CONFIG.PHYSICS.MIN_DRAG_DIST) return null;
    const clamped = Math.min(dist, CONFIG.PHYSICS.MAX_DRAG_DIST);
    return {
      dx,
      dy,
      dist: clamped,
      powerRatio: clamped / CONFIG.PHYSICS.MAX_DRAG_DIST,
      angle: Math.atan2(dy, dx)
    };
  }
}
