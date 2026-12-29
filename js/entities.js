// js/entities.js — Ball, Pocket, and Bumper entities (plain script)

class Ball {
  constructor(x, y, color, isCue = false, number = null) {
    this.startX = x;
    this.startY = y;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.radius = CONFIG.PHYSICS.BALL_RADIUS;
    this.color = color;
    this.isCue = isCue;
    this.number = number;
    this.pocketed = false;
  }

  resetToStart() {
    this.x = this.startX;
    this.y = this.startY;
    this.vx = 0;
    this.vy = 0;
    this.pocketed = false;
  }

  isMoving() {
    return Math.abs(this.vx) > CONFIG.PHYSICS.MIN_SPEED || Math.abs(this.vy) > CONFIG.PHYSICS.MIN_SPEED;
  }

  update(substeps = 1) {
    if (this.pocketed) return false;

    const dt = 1 / substeps;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Cushion / wall collisions
    const t = CONFIG.TABLE;
    const minX = t.X + this.radius;
    const maxX = t.X + t.WIDTH - this.radius;
    const minY = t.Y + this.radius;
    const maxY = t.Y + t.HEIGHT - this.radius;
    const e = CONFIG.PHYSICS.RESTITUTION_WALL;
    let hitCushion = false;

    if (this.x < minX) {
      this.x = minX;
      this.vx = Math.abs(this.vx) * e;
      hitCushion = true;
    } else if (this.x > maxX) {
      this.x = maxX;
      this.vx = -Math.abs(this.vx) * e;
      hitCushion = true;
    }

    if (this.y < minY) {
      this.y = minY;
      this.vy = Math.abs(this.vy) * e;
      hitCushion = true;
    } else if (this.y > maxY) {
      this.y = maxY;
      this.vy = -Math.abs(this.vy) * e;
      hitCushion = true;
    }

    return hitCushion;
  }

  applyFriction() {
    if (this.pocketed) return;
    this.vx *= CONFIG.PHYSICS.FRICTION;
    this.vy *= CONFIG.PHYSICS.FRICTION;

    if (Math.hypot(this.vx, this.vy) < CONFIG.PHYSICS.MIN_SPEED) {
      this.vx = 0;
      this.vy = 0;
    }
  }

  draw(ctx) {
    if (this.pocketed) return;

    // Subtle drop shadow
    ctx.beginPath();
    ctx.arc(this.x + 2, this.y + 3, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fill();

    // Ball body
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = this.color;
    ctx.fill();

    // Specular highlight
    ctx.beginPath();
    ctx.arc(this.x - this.radius * 0.3, this.y - this.radius * 0.3, this.radius * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.fill();

    // Optional number badge
    if (this.number !== null) {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      ctx.fillStyle = '#111827';
      ctx.font = 'bold 9px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(this.number), this.x, this.y + 0.5);
    }
  }
}

class Pocket {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = CONFIG.PHYSICS.POCKET_RADIUS;
  }

  contains(ball) {
    if (ball.pocketed) return false;
    const dist = Math.hypot(ball.x - this.x, ball.y - this.y);
    return dist < this.radius - ball.radius * 0.25;
  }

  draw(ctx) {
    // Outer rim
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius + 3, 0, Math.PI * 2);
    ctx.fillStyle = CONFIG.COLORS.POCKET_RIM;
    ctx.fill();

    // Inner hole
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = CONFIG.COLORS.POCKET;
    ctx.fill();
  }
}

class Bumper {
  constructor(x, y, w, h, moveY = 0, speed = 0) {
    this.baseX = x;
    this.baseY = y;
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
    this.moveY = moveY;
    this.speed = speed;
    this.phase = 0;
  }

  update(dt) {
    if (this.moveY !== 0 && this.speed !== 0) {
      this.phase += dt * this.speed;
      this.y = this.baseY + Math.sin(this.phase) * this.moveY;
    }
  }

  collideBall(ball) {
    if (ball.pocketed) return;
    const closestX = Math.max(this.x, Math.min(ball.x, this.x + this.w));
    const closestY = Math.max(this.y, Math.min(ball.y, this.y + this.h));
    const dx = ball.x - closestX;
    const dy = ball.y - closestY;
    const dist = Math.hypot(dx, dy);

    if (dist < ball.radius && dist > 0.0001) {
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = ball.radius - dist;
      ball.x += nx * overlap;
      ball.y += ny * overlap;

      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        const e = CONFIG.PHYSICS.RESTITUTION_WALL;
        ball.vx -= (1 + e) * dot * nx;
        ball.vy -= (1 + e) * dot * ny;
      }
    }
  }

  draw(ctx) {
    ctx.fillStyle = CONFIG.COLORS.RAIL_INNER;
    ctx.fillRect(this.x, this.y, this.w, this.h);
    ctx.strokeStyle = '#7c4d2b';
    ctx.lineWidth = 2;
    ctx.strokeRect(this.x, this.y, this.w, this.h);
  }
}
