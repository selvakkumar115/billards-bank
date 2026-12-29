// js/game.js — Core 2D Canvas game loop, physics, sound, and rendering (plain script)

class SoundFX {
  constructor() {
    this.muted = false;
    this.ctx = null;
  }

  _ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, duration = 0.08, type = 'sine', gainVal = 0.12) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(gainVal, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  shoot() { this.playTone(180, 0.07, 'triangle', 0.16); }
  ballHit() { this.playTone(520, 0.05, 'sine', 0.12); }
  cushion() { this.playTone(130, 0.06, 'square', 0.08); }
  pocket() { this.playTone(320, 0.14, 'sine', 0.15); }
  win() {
    this.playTone(523, 0.12, 'triangle', 0.14);
    setTimeout(() => this.playTone(659, 0.16, 'triangle', 0.14), 100);
  }
  lose() { this.playTone(160, 0.25, 'sawtooth', 0.1); }
}

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = new InputHandler(canvas);

    this.state = 'MENU'; // MENU | PLAYING | PAUSED | WIN | LOSE | HELP
    this.levelIndex = 0;
    this.shotsLeft = 0;
    this.shotInProgress = false;
    this.shotHitCushion = false;
    this.shotFeedback = '';
    this.pendingOutcome = null; // 'WIN' | 'LOSE' | null
    this.outcomeTimer = 0;

    this.clearedLevels = new Set();
    this.unlockedLevel = 0;
    this._loadProgress();

    this.sound = new SoundFX();
    this.prevStateBeforeHelp = 'MENU';

    this.cueBall = null;
    this.balls = [];
    this.pockets = [];
    this.bumpers = [];

    this._initPockets();
    this._bindInput();
  }

  _initPockets() {
    const t = CONFIG.TABLE;
    const inset = 6;
    const left = t.X + inset;
    const right = t.X + t.WIDTH - inset;
    const top = t.Y + inset;
    const bottom = t.Y + t.HEIGHT - inset;
    const midX = t.X + t.WIDTH / 2;

    this.pockets = [
      new Pocket(left, top),
      new Pocket(midX, top - 4),
      new Pocket(right, top),
      new Pocket(left, bottom),
      new Pocket(midX, bottom + 4),
      new Pocket(right, bottom)
    ];
  }

  _bindInput() {
    this.input.onShoot = (vx, vy) => {
      if (this.state !== 'PLAYING') return;
      if (this.shotInProgress || this.shotsLeft <= 0) return;
      if (!this.cueBall || this.cueBall.pocketed) return;

      this.cueBall.vx = vx;
      this.cueBall.vy = vy;
      this.shotsLeft -= 1;
      this.shotInProgress = true;
      this.shotHitCushion = false;
      this.shotFeedback = '';
      this.sound.shoot();
    };

    this.input.onAction = () => {
      if (this.state === 'MENU') {
        const clickedLevel = this._getClickedLevelButton(this.input.mouse.x, this.input.mouse.y);
        if (clickedLevel !== -1 && clickedLevel <= this.unlockedLevel) {
          this.startLevel(clickedLevel);
        } else if (clickedLevel === -1) {
          this.startLevel(Math.min(this.unlockedLevel, LEVELS.length - 1));
        }
      } else if (this.state === 'PAUSED') {
        this.state = 'PLAYING';
      } else if (this.state === 'WIN') {
        if (this.levelIndex + 1 < LEVELS.length) {
          this.startLevel(this.levelIndex + 1);
        } else {
          this.startLevel(0);
        }
      } else if (this.state === 'LOSE') {
        this.startLevel(this.levelIndex);
      } else if (this.state === 'HELP') {
        this.state = this.prevStateBeforeHelp;
      }
    };

    this.input.onRestart = () => {
      if (this.state === 'PLAYING' || this.state === 'PAUSED' || this.state === 'LOSE') {
        this.startLevel(this.levelIndex);
      }
    };

    window.addEventListener('keydown', (e) => {
      if (e.key === 'p' || e.key === 'P') {
        if (this.state === 'PLAYING') {
          this.input.cancelAim();
          this.state = 'PAUSED';
        } else if (this.state === 'PAUSED') {
          this.state = 'PLAYING';
        }
      } else if (e.key === 'm' || e.key === 'M') {
        if (this.state === 'PAUSED' || this.state === 'WIN' || this.state === 'LOSE') {
          this.input.cancelAim();
          this.state = 'MENU';
        }
      } else if (e.key === 'h' || e.key === 'H') {
        if (this.state === 'HELP') {
          this.state = this.prevStateBeforeHelp;
        } else if (this.state === 'MENU' || this.state === 'PLAYING' || this.state === 'PAUSED') {
          this.input.cancelAim();
          this.prevStateBeforeHelp = this.state;
          this.state = 'HELP';
        }
      } else if (e.key === 'v' || e.key === 'V') {
        this.sound.muted = !this.sound.muted;
      }
    });
  }

  startLevel(index) {
    this.levelIndex = index;
    const level = LEVELS[index];
    this.shotsLeft = level.maxShots;
    this.shotInProgress = false;
    this.shotHitCushion = false;
    this.shotFeedback = '';
    this.pendingOutcome = null;
    this.outcomeTimer = 0;
    this.input.cancelAim();

    this.cueBall = new Ball(level.cue.x, level.cue.y, CONFIG.COLORS.CUE_BALL, true, null);
    this.balls = [
      this.cueBall,
      ...level.balls.map((b) => new Ball(b.x, b.y, b.color, false, b.number))
    ];
    this.bumpers = level.bumpers.map((bm) => new Bumper(bm.x, bm.y, bm.w, bm.h, bm.moveY || 0, bm.speed || 0));
    this.state = 'PLAYING';
  }

  fixedUpdate(dt) {
    if (this.state !== 'PLAYING') return;

    for (const bumper of this.bumpers) {
      bumper.update(dt);
    }

    const stepScale = dt * 60;
    const substeps = CONFIG.PHYSICS.SUBSTEPS;
    for (let s = 0; s < substeps; s++) {
      for (const ball of this.balls) {
        if (ball.update(substeps / stepScale)) {
          this.shotHitCushion = true;
          this.sound.cushion();
        }
      }
      this._resolveBallCollisions();
      for (const ball of this.balls) {
        for (const bumper of this.bumpers) {
          bumper.collideBall(ball);
        }
      }
      this._checkPockets();
    }

    for (const ball of this.balls) {
      const friction = Math.pow(CONFIG.PHYSICS.FRICTION, stepScale);
      ball.vx *= friction;
      ball.vy *= friction;
      if (Math.hypot(ball.vx, ball.vy) < CONFIG.PHYSICS.MIN_SPEED) {
        ball.vx = 0;
        ball.vy = 0;
      }
    }

    if (this.pendingOutcome) {
      this.outcomeTimer -= dt;
      if (this.outcomeTimer <= 0) {
        this.state = this.pendingOutcome;
        this.pendingOutcome = null;
        if (this.state === 'WIN') this.sound.win();
        if (this.state === 'LOSE') this.sound.lose();
      }
      return;
    }

    const anyMoving = this.balls.some((b) => !b.pocketed && b.isMoving());
    if (this.shotInProgress && !anyMoving) {
      this.shotInProgress = false;
      this._evaluateTurnEnd();
    }
  }

  _resolveBallCollisions() {
    const e = CONFIG.PHYSICS.RESTITUTION_BALL;
    for (let i = 0; i < this.balls.length; i++) {
      const a = this.balls[i];
      if (a.pocketed) continue;

      for (let j = i + 1; j < this.balls.length; j++) {
        const b = this.balls[j];
        if (b.pocketed) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.radius + b.radius;

        if (dist < minDist && dist > 0.0001) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.5;

          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;

          if (velAlongNormal < 0) {
            const impulse = -(1 + e) * velAlongNormal * 0.5;
            a.vx -= impulse * nx;
            a.vy -= impulse * ny;
            b.vx += impulse * nx;
            b.vy += impulse * ny;
            this.sound.ballHit();
          }
        }
      }
    }
  }

  _checkPockets() {
    for (const ball of this.balls) {
      if (ball.pocketed) continue;
      for (const pocket of this.pockets) {
        if (pocket.contains(ball)) {
          ball.pocketed = true;
          ball.vx = 0;
          ball.vy = 0;
          this.sound.pocket();
          if (!ball.isCue) {
            this.shotFeedback = this.shotHitCushion ? 'BANK!' : 'NOT A BANK';
          }
          break;
        }
      }
    }
  }

  _evaluateTurnEnd() {
    if (this.cueBall.pocketed) {
      this.cueBall.resetToStart();
      this.shotsLeft = Math.max(0, this.shotsLeft - 1);
    }

    const remainingTargets = this.balls.filter((b) => !b.isCue && !b.pocketed).length;
    if (remainingTargets === 0) {
      this.clearedLevels.add(this.levelIndex);
      if (this.levelIndex + 1 > this.unlockedLevel && this.levelIndex + 1 < LEVELS.length) {
        this.unlockedLevel = this.levelIndex + 1;
      }
      this._saveProgress();
      this.pendingOutcome = 'WIN';
      this.outcomeTimer = 0.4;
      return;
    }

    if (this.shotsLeft <= 0) {
      this.pendingOutcome = 'LOSE';
      this.outcomeTimer = 0.4;
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);

    ctx.fillStyle = CONFIG.COLORS.BG;
    ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);

    this._drawTable(ctx);

    if (this.state === 'MENU') {
      this._drawTitleOverlay(ctx);
      return;
    }

    if (this.state === 'HELP') {
      this._drawHelpOverlay(ctx);
      return;
    }

    for (const pocket of this.pockets) {
      pocket.draw(ctx);
    }
    for (const bumper of this.bumpers) {
      bumper.draw(ctx);
    }
    for (const ball of this.balls) {
      ball.draw(ctx);
    }

    if (this.state === 'PLAYING' && !this.shotInProgress) {
      this._drawAimGuide(ctx);
    }

    this._drawHUD(ctx);

    if (this.state === 'PAUSED') {
      this._drawCenterBanner(ctx, 'PAUSED', 'Press P or Click to Resume  •  R to Restart  •  M for Menu', CONFIG.COLORS.ACCENT);
    } else if (this.state === 'WIN') {
      if (this.levelIndex + 1 < LEVELS.length) {
        this._drawCenterBanner(ctx, 'YOU WIN!', 'Level Clear — Click or Press Enter / Space for Next Level', CONFIG.COLORS.SUCCESS);
      } else {
        this._drawCenterBanner(ctx, 'ALL 5 LEVELS CLEARED!', 'Click or Press Enter / Space to Play Again  •  M for Menu', CONFIG.COLORS.ACCENT);
      }
    } else if (this.state === 'LOSE') {
      this._drawCenterBanner(ctx, 'YOU LOSE', 'Out of Shots — Click or Press R / Space to Retry  •  M for Menu', CONFIG.COLORS.DANGER);
    }
  }

  _drawTable(ctx) {
    const t = CONFIG.TABLE;
    const r = t.RAIL_THICKNESS;
    const cushion = 10;

    ctx.fillStyle = CONFIG.COLORS.RAIL_OUTER;
    ctx.fillRect(t.X - r, t.Y - r, t.WIDTH + r * 2, t.HEIGHT + r * 2);

    ctx.strokeStyle = CONFIG.COLORS.RAIL_INNER;
    ctx.lineWidth = 3;
    ctx.strokeRect(t.X - r + 1.5, t.Y - r + 1.5, t.WIDTH + r * 2 - 3, t.HEIGHT + r * 2 - 3);

    ctx.fillStyle = CONFIG.COLORS.FELT;
    ctx.fillRect(t.X, t.Y, t.WIDTH, t.HEIGHT);

    ctx.fillStyle = CONFIG.COLORS.FELT_LIGHT;
    ctx.beginPath();
    ctx.moveTo(t.X + 18, t.Y);
    ctx.lineTo(t.X + t.WIDTH / 2 - 18, t.Y);
    ctx.lineTo(t.X + t.WIDTH / 2 - 24, t.Y + cushion);
    ctx.lineTo(t.X + 24, t.Y + cushion);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(t.X + t.WIDTH / 2 + 18, t.Y);
    ctx.lineTo(t.X + t.WIDTH - 18, t.Y);
    ctx.lineTo(t.X + t.WIDTH - 24, t.Y + cushion);
    ctx.lineTo(t.X + t.WIDTH / 2 + 24, t.Y + cushion);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(t.X + 18, t.Y + t.HEIGHT);
    ctx.lineTo(t.X + t.WIDTH / 2 - 18, t.Y + t.HEIGHT);
    ctx.lineTo(t.X + t.WIDTH / 2 - 24, t.Y + t.HEIGHT - cushion);
    ctx.lineTo(t.X + 24, t.Y + t.HEIGHT - cushion);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(t.X + t.WIDTH / 2 + 18, t.Y + t.HEIGHT);
    ctx.lineTo(t.X + t.WIDTH - 18, t.Y + t.HEIGHT);
    ctx.lineTo(t.X + t.WIDTH - 24, t.Y + t.HEIGHT - cushion);
    ctx.lineTo(t.X + t.WIDTH / 2 + 24, t.Y + t.HEIGHT - cushion);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(t.X, t.Y + 18);
    ctx.lineTo(t.X, t.Y + t.HEIGHT - 18);
    ctx.lineTo(t.X + cushion, t.Y + t.HEIGHT - 24);
    ctx.lineTo(t.X + cushion, t.Y + 24);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(t.X + t.WIDTH, t.Y + 18);
    ctx.lineTo(t.X + t.WIDTH, t.Y + t.HEIGHT - 18);
    ctx.lineTo(t.X + t.WIDTH - cushion, t.Y + t.HEIGHT - 24);
    ctx.lineTo(t.X + t.WIDTH - cushion, t.Y + 24);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#cbd5e1';
    const railMidYTop = t.Y - r / 2;
    const railMidYBot = t.Y + t.HEIGHT + r / 2;
    for (let i = 1; i <= 3; i++) {
      const dx = t.X + (t.WIDTH * i) / 4;
      if (i !== 2) {
        ctx.beginPath();
        ctx.arc(dx, railMidYTop, 3, 0, Math.PI * 2);
        ctx.arc(dx, railMidYBot, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(t.X + t.WIDTH * 0.28, t.Y);
    ctx.lineTo(t.X + t.WIDTH * 0.28, t.Y + t.HEIGHT);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(t.X + t.WIDTH * 0.28, t.Y + t.HEIGHT / 2, 48, 0, Math.PI * 2);
    ctx.stroke();
  }

  _castAimRay(ox, oy, dx, dy, maxDist) {
    const r = CONFIG.PHYSICS.BALL_RADIUS;
    const t = CONFIG.TABLE;
    const minX = t.X + r;
    const maxX = t.X + t.WIDTH - r;
    const minY = t.Y + r;
    const maxY = t.Y + t.HEIGHT - r;

    let bestT = maxDist;
    let hitType = 'none';

    if (dx > 0.0001) {
      const tx = (maxX - ox) / dx;
      if (tx >= 0 && tx < bestT) { bestT = tx; hitType = 'wallX'; }
    } else if (dx < -0.0001) {
      const tx = (minX - ox) / dx;
      if (tx >= 0 && tx < bestT) { bestT = tx; hitType = 'wallX'; }
    }

    if (dy > 0.0001) {
      const ty = (maxY - oy) / dy;
      if (ty >= 0 && ty < bestT) { bestT = ty; hitType = 'wallY'; }
    } else if (dy < -0.0001) {
      const ty = (minY - oy) / dy;
      if (ty >= 0 && ty < bestT) { bestT = ty; hitType = 'wallY'; }
    }

    const hitRadius = r * 2;
    const hitRadiusSq = hitRadius * hitRadius;
    for (const ball of this.balls) {
      if (ball.isCue || ball.pocketed) continue;
      const fx = ox - ball.x;
      const fy = oy - ball.y;
      const b = 2 * (fx * dx + fy * dy);
      const c = fx * fx + fy * fy - hitRadiusSq;
      const disc = b * b - 4 * c;
      if (disc >= 0) {
        const tHit = (-b - Math.sqrt(disc)) * 0.5;
        if (tHit >= 0 && tHit < bestT) {
          bestT = tHit;
          hitType = 'ball';
        }
      }
    }

    return {
      x: ox + dx * bestT,
      y: oy + dy * bestT,
      hitType
    };
  }

  _drawGhostBall(ctx, x, y) {
    const r = CONFIG.PHYSICS.BALL_RADIUS;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fill();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  _drawAimGuide(ctx) {
    const aim = this.input.getAimVector();
    if (!aim || !this.cueBall || this.cueBall.pocketed) return;

    const cx = this.cueBall.x;
    const cy = this.cueBall.y;
    const dx = Math.cos(aim.angle);
    const dy = Math.sin(aim.angle);

    const first = this._castAimRay(cx, cy, dx, dy, 1200);

    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = CONFIG.COLORS.AIM_LINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(first.x, first.y);
    ctx.stroke();

    if (first.hitType === 'ball') {
      this._drawGhostBall(ctx, first.x, first.y);
    } else if (first.hitType === 'wallX' || first.hitType === 'wallY') {
      const rdx = first.hitType === 'wallX' ? -dx : dx;
      const rdy = first.hitType === 'wallY' ? -dy : dy;
      const second = this._castAimRay(first.x + rdx * 0.5, first.y + rdy * 0.5, rdx, rdy, 450);

      ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      ctx.lineTo(second.x, second.y);
      ctx.stroke();

      if (second.hitType === 'ball') {
        this._drawGhostBall(ctx, second.x, second.y);
      }
    }
    ctx.restore();

    const pullBack = 20 + aim.powerRatio * 45;
    const stickLen = 140;
    const sx = cx - Math.cos(aim.angle) * pullBack;
    const sy = cy - Math.sin(aim.angle) * pullBack;
    const ex = sx - Math.cos(aim.angle) * stickLen;
    const ey = sy - Math.sin(aim.angle) * stickLen;

    ctx.strokeStyle = CONFIG.COLORS.CUE_STICK;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    const barW = 200;
    const barH = 14;
    const barX = (CONFIG.CANVAS_WIDTH - barW) / 2;
    const barY = CONFIG.CANVAS_HEIGHT - 32;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(barX - 2, barY - 2, barW + 4, barH + 4);

    const pct = Math.max(0, Math.min(1, aim.powerRatio));
    ctx.fillStyle = pct < 0.5 ? CONFIG.COLORS.SUCCESS : pct < 0.85 ? CONFIG.COLORS.ACCENT : CONFIG.COLORS.DANGER;
    ctx.fillRect(barX, barY, barW * pct, barH);

    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(barX, barY, barW, barH);

    ctx.fillStyle = CONFIG.COLORS.TEXT_PRIMARY;
    ctx.font = 'bold 11px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`POWER ${Math.round(pct * 100)}%`, CONFIG.CANVAS_WIDTH / 2, barY + barH / 2);
  }

  _drawHUD(ctx) {
    const level = LEVELS[this.levelIndex];
    const remainingTargets = this.balls.filter((b) => !b.isCue && !b.pocketed).length;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
    ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, 42);

    ctx.fillStyle = CONFIG.COLORS.TEXT_PRIMARY;
    ctx.font = 'bold 16px Segoe UI, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Level ${level.id}/${LEVELS.length}: ${level.name}`, 70, 22);

    ctx.textAlign = 'center';
    ctx.fillStyle = this.shotsLeft <= 1 ? CONFIG.COLORS.DANGER : CONFIG.COLORS.ACCENT;
    ctx.fillText(`Shots: ${this.shotsLeft} / ${level.maxShots}`, CONFIG.CANVAS_WIDTH / 2, 22);

    ctx.textAlign = 'right';
    ctx.fillStyle = CONFIG.COLORS.TEXT_MUTED;
    ctx.fillText(`Targets: ${remainingTargets}  |  [R] Restart  |  [P] Pause  |  [H] Help`, CONFIG.CANVAS_WIDTH - 70, 22);

    if (this.shotFeedback) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 20px Segoe UI, sans-serif';
      ctx.fillStyle = this.shotFeedback === 'BANK!' ? CONFIG.COLORS.SUCCESS : CONFIG.COLORS.DANGER;
      ctx.fillText(this.shotFeedback, CONFIG.CANVAS_WIDTH / 2, 58);
    }
  }

  _drawTitleOverlay(ctx) {
    ctx.fillStyle = 'rgba(7, 10, 13, 0.72)';
    ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = CONFIG.COLORS.ACCENT;
    ctx.font = 'bold 54px Segoe UI, sans-serif';
    ctx.fillText('BILLIARDS BANK', CONFIG.CANVAS_WIDTH / 2, 210);

    ctx.fillStyle = CONFIG.COLORS.TEXT_PRIMARY;
    ctx.font = '20px Segoe UI, sans-serif';
    ctx.fillText('2D Canvas Bank-Shot Puzzle — Phase 1 (5 Levels)', CONFIG.CANVAS_WIDTH / 2, 270);

    ctx.fillStyle = CONFIG.COLORS.TEXT_MUTED;
    ctx.font = '16px Segoe UI, sans-serif';
    ctx.fillText('Drag to aim & shoot  •  Bank off rails & bumpers  •  R to restart', CONFIG.CANVAS_WIDTH / 2, 320);

    ctx.fillStyle = CONFIG.COLORS.SUCCESS;
    ctx.font = 'bold 20px Segoe UI, sans-serif';
    ctx.fillText('Click a Level Below or Press Space to Start', CONFIG.CANVAS_WIDTH / 2, 385);

    const btnW = 84;
    const btnH = 54;
    const gap = 16;
    const totalW = LEVELS.length * btnW + (LEVELS.length - 1) * gap;
    const startX = (CONFIG.CANVAS_WIDTH - totalW) / 2;
    const startY = 425;

    for (let i = 0; i < LEVELS.length; i++) {
      const bx = startX + i * (btnW + gap);
      const unlocked = i <= this.unlockedLevel;
      const cleared = this.clearedLevels.has(i);

      ctx.fillStyle = cleared ? '#14532d' : unlocked ? '#1e293b' : '#0f172a';
      ctx.fillRect(bx, startY, btnW, btnH);

      ctx.strokeStyle = cleared ? CONFIG.COLORS.SUCCESS : unlocked ? CONFIG.COLORS.ACCENT : '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, startY, btnW, btnH);

      ctx.fillStyle = unlocked ? CONFIG.COLORS.TEXT_PRIMARY : '#475569';
      ctx.font = 'bold 18px Segoe UI, sans-serif';
      ctx.fillText(`${i + 1}`, bx + btnW / 2, startY + 20);

      ctx.font = '11px Segoe UI, sans-serif';
      ctx.fillStyle = cleared ? CONFIG.COLORS.SUCCESS : unlocked ? CONFIG.COLORS.TEXT_MUTED : '#475569';
      ctx.fillText(cleared ? 'CLEARED' : unlocked ? 'PLAY' : 'LOCKED', bx + btnW / 2, startY + 40);
    }

    ctx.fillStyle = CONFIG.COLORS.TEXT_MUTED;
    ctx.font = '14px Segoe UI, sans-serif';
    ctx.fillText('Press [H] for Help & Rules  •  [V] Mute Sound', CONFIG.CANVAS_WIDTH / 2, 515);
  }

  _drawHelpOverlay(ctx) {
    ctx.fillStyle = 'rgba(7, 10, 13, 0.86)';
    ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = CONFIG.COLORS.ACCENT;
    ctx.font = 'bold 36px Segoe UI, sans-serif';
    ctx.fillText('HOW TO PLAY & RULES', CONFIG.CANVAS_WIDTH / 2, 110);

    const lines = [
      '• Drag & Release: Aim and set shot power from the cue ball.',
      '• Bank Shot Rule: Hit a cushion before pocketing a target ball for a BANK!',
      '• Scratch: Pocketing the white cue ball respawns it and costs 1 extra shot.',
      '• Controls: [R] Restart  •  [P] Pause  •  [H] Help  •  [V] Mute Sound',
      '• Progress: Clear all 5 levels to complete Phase 1.'
    ];

    ctx.fillStyle = CONFIG.COLORS.TEXT_PRIMARY;
    ctx.font = '18px Segoe UI, sans-serif';
    lines.forEach((line, idx) => {
      ctx.fillText(line, CONFIG.CANVAS_WIDTH / 2, 200 + idx * 46);
    });

    ctx.fillStyle = CONFIG.COLORS.SUCCESS;
    ctx.font = 'bold 18px Segoe UI, sans-serif';
    ctx.fillText('Click Anywhere or Press [H] / [Space] to Close', CONFIG.CANVAS_WIDTH / 2, 490);
  }

  _getClickedLevelButton(mx, my) {
    const btnW = 84;
    const btnH = 54;
    const gap = 16;
    const totalW = LEVELS.length * btnW + (LEVELS.length - 1) * gap;
    const startX = (CONFIG.CANVAS_WIDTH - totalW) / 2;
    const startY = 425;

    for (let i = 0; i < LEVELS.length; i++) {
      const bx = startX + i * (btnW + gap);
      if (mx >= bx && mx <= bx + btnW && my >= startY && my <= startY + btnH) {
        return i;
      }
    }
    return -1;
  }

  _loadProgress() {
    try {
      const raw = localStorage.getItem('billiards_bank_progress');
      if (!raw) return;
      const data = JSON.parse(raw);
      if (typeof data.unlockedLevel === 'number') {
        this.unlockedLevel = Math.max(0, Math.min(LEVELS.length - 1, data.unlockedLevel));
      }
      if (Array.isArray(data.clearedLevels)) {
        this.clearedLevels = new Set(data.clearedLevels);
      }
    } catch (_) {
      // Ignore storage errors
    }
  }

  _saveProgress() {
    try {
      localStorage.setItem('billiards_bank_progress', JSON.stringify({
        unlockedLevel: this.unlockedLevel,
        clearedLevels: Array.from(this.clearedLevels)
      }));
    } catch (_) {
      // Ignore storage errors
    }
  }

  _drawCenterBanner(ctx, title, subtitle, color) {
    ctx.fillStyle = 'rgba(7, 10, 13, 0.72)';
    ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = color;
    ctx.font = 'bold 42px Segoe UI, sans-serif';
    ctx.fillText(title, CONFIG.CANVAS_WIDTH / 2, 270);

    ctx.fillStyle = CONFIG.COLORS.TEXT_PRIMARY;
    ctx.font = '18px Segoe UI, sans-serif';
    ctx.fillText(subtitle, CONFIG.CANVAS_WIDTH / 2, 330);
  }
}
