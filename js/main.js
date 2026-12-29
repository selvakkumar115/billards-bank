// js/main.js — Application entry point (plain script)

window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('gameCanvas');
  if (!canvas) {
    console.error('Canvas element #gameCanvas not found.');
    return;
  }

  const game = new Game(canvas);

  function loop() {
    game.update();
    game.render();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
});
