// js/main.js — Application entry point with fixed-step 1/120s accumulator loop (plain script)

window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('gameCanvas');
  if (!canvas) {
    console.error('Canvas element #gameCanvas not found.');
    return;
  }

  const game = new Game(canvas);
  const FIXED_DT = 1 / 120;
  let accumulator = 0;
  let lastTime = performance.now();

  function loop(now) {
    const frameDt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;
    accumulator += frameDt;

    while (accumulator >= FIXED_DT) {
      game.fixedUpdate(FIXED_DT);
      accumulator -= FIXED_DT;
    }

    game.render();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
});
