// A Flock of Threads on the Loom: boids drawn as threads passing across a
// pale cloth. Each bird steers by the flocking rules, so the threads gather
// into currents and part again, as weft moves across the warp. Faint vertical
// warp threads run beneath, and each bird leaves a short pastel streak.
(function () {
  'use strict';

  const DEFAULT_SEED = 4242;
  const BACKGROUND = '#f3efe6';
  const WARP_COLOR = 'rgba(120, 110, 96, 0.12)';
  const WARP_SPACING = 10; // pixels between the warp threads
  const PALETTE = Gallery.palettes.pastel;
  const MIN_SPEED = 12;
  const MAX_SPEED = 24;
  const RULES = {
    neighbourRange: 100,
    separationRange: 20,
    align: 1.2,
    cohere: 0.25,
    separate: 36,
    minSpeed: MIN_SPEED,
    maxSpeed: MAX_SPEED,
  };
  const TAIL = 0.6; // how long each thread is, in seconds of travel

  // Add ?seed=<number> to the URL for a different weave.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let birds = [];

  // Places threads at random. The count grows with the window's area. The
  // seed is recreated here, so each window size starts from the same sequence.
  function setup(ctx, size) {
    const count = Math.min(170, Math.max(60, Math.round((size.width * size.height) / 5000)));
    birds = Gallery.createBoids(Gallery.createRandom(seed), size, {
      count: count,
      minSpeed: MIN_SPEED,
      maxSpeed: MAX_SPEED,
      colourOf: function (rng) {
        return rng.pick(PALETTE);
      },
    });
  }

  // Faint vertical warp threads beneath the flock.
  function drawWarp(ctx, size) {
    ctx.strokeStyle = WARP_COLOR;
    ctx.lineWidth = 1;
    for (let x = 0; x < size.width; x += WARP_SPACING) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, size.height);
      ctx.stroke();
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);
    drawWarp(ctx, size);

    Gallery.stepBoids(birds, size, dt, RULES);

    ctx.lineCap = 'round';
    ctx.lineWidth = 2.2;
    for (const bird of birds) {
      ctx.strokeStyle = bird.colour;
      ctx.beginPath();
      ctx.moveTo(bird.x - bird.vx * TAIL, bird.y - bird.vy * TAIL);
      ctx.lineTo(bird.x, bird.y);
      ctx.stroke();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
