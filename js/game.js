// js/game.js — Core 2D Canvas game loop, physics, and rendering (plain script)

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = new InputHandler(canvas);

    this.state = 'MENU'; // MENU | PLAYING | PAUSED | WIN | LOSE
    this.levelIndex = 0;
    this.shotsLeft = 0;
    this.shotInProgress = false;
    this.shotHitCushion = false;
    this.shotFeedback = '';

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
    };

    this.input.onAction = () => {
      if (this.state === 'MENU') {
        this.startLevel(0);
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
    this.input.cancelAim();

    this.cueBall = new Ball(level.cue.x, level.cue.y, CONFIG.COLORS.CUE_BALL, true, null);
    this.balls = [
      this.cueBall,
      ...level.balls.map((b) => new Ball(b.x, b.y, b.color, false, b.number))
    ];
    this.bumpers = level.bumpers.map((bm) => new Bumper(bm.x, bm.y, bm.w, bm.h));
    this.state = 'PLAYING';
  }

  fixedUpdate(dt) {
    if (this.state !== 'PLAYING') return;

    // 1/120s fixed step: scale per-60Hz-frame constants by dt * 60
    const stepScale = dt * 60;
    const substeps = CONFIG.PHYSICS.SUBSTEPS;
    for (let s = 0; s < substeps; s++) {
      for (const ball of this.balls) {
        if (ball.update(substeps / stepScale)) {
          this.shotHitCushion = true;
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

    // Apply friction at 120Hz (two steps per 60Hz frame)
    if (Math.random() < 1) {
      for (const ball of this.balls) {
        const friction = Math.pow(CONFIG.PHYSICS.FRICTION, stepScale);
        ball.vx *= friction;
        ball.vy *= friction;
        if (Math.hypot(ball.vx, ball.vy) < CONFIG.PHYSICS.MIN_SPEED) {
          ball.vx = 0;
          ball.vy = 0;
        }
      }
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
          if (!ball.isCue) {
            this.shotFeedback = this.shotHitCushion ? 'BANK!' : 'NOT A BANK';
          }
          break;
        }
      }
    }
  }

  _evaluateTurnEnd() {
    // If cue ball scratched, respawn at start and cost 1 extra shot
    if (this.cueBall.pocketed) {
      this.cueBall.resetToStart();
      this.shotsLeft = Math.max(0, this.shotsLeft - 1);
    }

    const remainingTargets = this.balls.filter((b) => !b.isCue && !b.pocketed).length;
    if (remainingTargets === 0) {
      this.state = 'WIN';
      return;
    }

    if (this.shotsLeft <= 0) {
      this.state = 'LOSE';
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);

    // Background
    ctx.fillStyle = CONFIG.COLORS.BG;
    ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);

    this._drawTable(ctx);

    if (this.state === 'MENU') {
      this._drawTitleOverlay(ctx);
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
        this._drawCenterBanner(ctx, 'YOU WIN!', 'Level Clear — Click or Press Space for Next Level', CONFIG.COLORS.SUCCESS);
      } else {
        this._drawCenterBanner(ctx, 'ALL 5 LEVELS CLEARED!', 'Click or Press Space to Play Again  •  M for Menu', CONFIG.COLORS.ACCENT);
      }
    } else if (this.state === 'LOSE') {
      this._drawCenterBanner(ctx, 'YOU LOSE', 'Out of Shots — Click or Press R / Space to Retry  •  M for Menu', CONFIG.COLORS.DANGER);
    }
  }

  _drawTable(ctx) {
    const t = CONFIG.TABLE;
    const r = t.RAIL_THICKNESS;
    const cushion = 10;

    // Outer wooden rail
    ctx.fillStyle = CONFIG.COLORS.RAIL_OUTER;
    ctx.fillRect(t.X - r, t.Y - r, t.WIDTH + r * 2, t.HEIGHT + r * 2);

    // Outer rail highlight border
    ctx.strokeStyle = CONFIG.COLORS.RAIL_INNER;
    ctx.lineWidth = 3;
    ctx.strokeRect(t.X - r + 1.5, t.Y - r + 1.5, t.WIDTH + r * 2 - 3, t.HEIGHT + r * 2 - 3);

    // Felt surface
    ctx.fillStyle = CONFIG.COLORS.FELT;
    ctx.fillRect(t.X, t.Y, t.WIDTH, t.HEIGHT);

    // Inner cushions (4 beveled green cushion strips along the rails)
    ctx.fillStyle = CONFIG.COLORS.FELT_LIGHT;
    // Top cushion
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

    // Bottom cushion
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

    // Left cushion
    ctx.beginPath();
    ctx.moveTo(t.X, t.Y + 18);
    ctx.lineTo(t.X, t.Y + t.HEIGHT - 18);
    ctx.lineTo(t.X + cushion, t.Y + t.HEIGHT - 24);
    ctx.lineTo(t.X + cushion, t.Y + 24);
    ctx.closePath();
    ctx.fill();

    // Right cushion
    ctx.beginPath();
    ctx.moveTo(t.X + t.WIDTH, t.Y + 18);
    ctx.lineTo(t.X + t.WIDTH, t.Y + t.HEIGHT - 18);
    ctx.lineTo(t.X + t.WIDTH - cushion, t.Y + t.HEIGHT - 24);
    ctx.lineTo(t.X + t.WIDTH - cushion, t.Y + 24);
    ctx.closePath();
    ctx.fill();

    // Rail diamonds (sights)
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

    // Subtle baulk line & D-circle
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

  _drawAimGuide(ctx) {
    const aim = this.input.getAimVector();
    if (!aim || !this.cueBall || this.cueBall.pocketed) return;

    const cx = this.cueBall.x;
    const cy = this.cueBall.y;
    const lineLen = 90 + aim.powerRatio * 140;

    // Aiming dotted line
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = CONFIG.COLORS.AIM_LINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(aim.angle) * lineLen, cy + Math.sin(aim.angle) * lineLen);
    ctx.stroke();
    ctx.restore();

    // Cue stick behind cue ball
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

    // Power bar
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

    ctx.fillStyle = CONFIG.COLORS.TEXT_PRIMARY;
    ctx.font = 'bold 16px Segoe UI, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Level ${level.id}/${LEVELS.length}: ${level.name}`, 70, 26);

    ctx.textAlign = 'center';
    ctx.fillStyle = this.shotsLeft <= 1 ? CONFIG.COLORS.DANGER : CONFIG.COLORS.ACCENT;
    ctx.fillText(`Shots Left: ${this.shotsLeft}`, CONFIG.CANVAS_WIDTH / 2, 26);

    ctx.textAlign = 'right';
    ctx.fillStyle = CONFIG.COLORS.TEXT_MUTED;
    ctx.fillText(`Targets: ${remainingTargets}  |  [R] Restart`, CONFIG.CANVAS_WIDTH - 70, 26);

    if (this.shotFeedback) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 20px Segoe UI, sans-serif';
      ctx.fillStyle = this.shotFeedback === 'BANK!' ? CONFIG.COLORS.SUCCESS : CONFIG.COLORS.DANGER;
      ctx.fillText(this.shotFeedback, CONFIG.CANVAS_WIDTH / 2, 54);
    }
  }

  _drawTitleOverlay(ctx) {
    ctx.fillStyle = 'rgba(7, 10, 13, 0.72)';
    ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = CONFIG.COLORS.ACCENT;
    ctx.font = 'bold 54px Segoe UI, sans-serif';
    ctx.fillText('BILLIARDS BANK', CONFIG.CANVAS_WIDTH / 2, 230);

    ctx.fillStyle = CONFIG.COLORS.TEXT_PRIMARY;
    ctx.font = '20px Segoe UI, sans-serif';
    ctx.fillText('2D Canvas Bank-Shot Puzzle — Phase 1 (5 Levels)', CONFIG.CANVAS_WIDTH / 2, 290);

    ctx.fillStyle = CONFIG.COLORS.TEXT_MUTED;
    ctx.font = '16px Segoe UI, sans-serif';
    ctx.fillText('Drag to aim & shoot  •  Bank off rails & bumpers  •  R to restart', CONFIG.CANVAS_WIDTH / 2, 340);

    ctx.fillStyle = CONFIG.COLORS.SUCCESS;
    ctx.font = 'bold 20px Segoe UI, sans-serif';
    ctx.fillText('Click Anywhere or Press Space to Start', CONFIG.CANVAS_WIDTH / 2, 410);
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
