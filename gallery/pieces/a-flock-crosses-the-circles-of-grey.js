// A Flock Crosses the Circles of Grey: circle packing with migrating birds. A
// field of circles is packed at random, with no two overlapping. Each circle
// is a soft grey disc with a fine outline. A flock of birds, boids that keep
// close together and share a heading, migrates across them, wrapping at the
// edges. The birds are drawn as ink chevrons that point along their travel.
// The palette is monochrome, with a fine grain.
(function () {
  'use strict';

  const DEFAULT_SEED = 2026;
  const PAPER = '#efeeea';
  const INK = '#262626';
  const DISC_FILL = [42, 42, 42];
  const DISC_ALPHA_MIN = 0.05;
  const DISC_ALPHA_MAX = 0.14;
  const ATTEMPTS = 500;
  const MIN_RADIUS = 0.03; // fraction of the shorter side
  const MAX_RADIUS = 0.09;
  const GAP = 6; // pixels between circles
  const BIRD_COUNT_MIN = 40;
  const BIRD_COUNT_MAX = 90;
  const BIRDS_PER_AREA = 9000; // pixels of window per bird, before the count is clamped
  const BIRD_SIZE = 4.5; // pixels, the length of each wing
  const MIN_SPEED = 14; // pixels per second; the flock migrates slowly
  const MAX_SPEED = 22;
  const RULES = {
    neighbourRange: 160, // pixels within which birds notice each other
    separationRange: 24, // pixels within which birds push apart
    align: 1.4, // how strongly birds share a heading, so the flock moves together
    cohere: 0.2, // pull toward the neighbours' centre
    separate: 30, // push strength, in pixels per second squared
    minSpeed: MIN_SPEED,
    maxSpeed: MAX_SPEED,
  };

  // Add ?seed=<number> to the URL for a different field and flock.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let circles = [];
  let birds = [];

  // Packs the circles and places the flock, both from the same seed on each resize.
  function setup(ctx, size) {
    circles = Gallery.packCircles(Gallery.createRandom(seed), size, {
      attempts: ATTEMPTS,
      minRadius: MIN_RADIUS,
      maxRadius: MAX_RADIUS,
      gap: GAP,
      extra: function (rng) {
        return { alpha: rng.range(DISC_ALPHA_MIN, DISC_ALPHA_MAX) };
      },
    });

    const count = Math.min(
      BIRD_COUNT_MAX,
      Math.max(BIRD_COUNT_MIN, Math.round((size.width * size.height) / BIRDS_PER_AREA))
    );
    birds = Gallery.createBoids(Gallery.createRandom(seed + 1), size, {
      count: count,
      minSpeed: MIN_SPEED,
      maxSpeed: MAX_SPEED,
      colourOf: function () {
        return INK;
      },
    });
  }

  function drawCircles(ctx) {
    for (const c of circles) {
      ctx.fillStyle = 'rgba(' + DISC_FILL[0] + ', ' + DISC_FILL[1] + ', ' + DISC_FILL[2] + ', ' + c.alpha + ')';
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(38, 38, 38, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, PAPER);
    drawCircles(ctx);

    Gallery.stepBoids(birds, size, dt, RULES);

    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    for (const bird of birds) {
      const heading = Math.atan2(bird.vy, bird.vx);
      Gallery.drawChevron(ctx, bird.x, bird.y, heading, BIRD_SIZE);
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
