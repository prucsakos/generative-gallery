// A Flock of Embers Unrolls the Northern Light: boids, a flocking simulation,
// leaving long warm streaks across a dark night sky. Each bird steers by three
// local rules: keep apart from close neighbours, match the average heading of
// nearby birds, and drift toward their average position. Each bird's streak
// fades slowly, because the sky is painted over with a faint veil on every
// frame, so the flock's paths build into soft curtains of light.
(function () {
  'use strict';

  const DEFAULT_SEED = 9090;
  const SKY_TOP = '#1a1410';
  const SKY_BOTTOM = '#2b1f17';
  const VEIL = 'rgba(26, 20, 16, 0.02)'; // painted over each frame, so streaks fade slowly into long curtains
  const EMBERS = ['#f0a35a', '#c8793a', '#a9c08e', '#ffd27f', '#e0b87a'];
  const BIRD_COUNT_MIN = 70;
  const BIRD_COUNT_MAX = 150;
  const BIRDS_PER_AREA = 6000; // pixels of window per bird, before the count is clamped

  const MIN_SPEED = 8; // pixels per second, kept low so the light moves slowly
  const MAX_SPEED = 16;
  const RULES = {
    neighbourRange: 220, // pixels within which birds notice each other
    separationRange: 30, // pixels within which birds push apart
    align: 1.1, // how quickly a bird matches its neighbours' heading
    cohere: 0.04, // pull toward the neighbours' centre, kept very weak so the flock spreads
    separate: 36, // push strength, in pixels per second squared
    minSpeed: MIN_SPEED,
    maxSpeed: MAX_SPEED,
  };
  const TAIL = 0.9; // how long each streak is, in seconds of travel

  // Add ?seed=<number> to the URL for a different flock.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let birds = [];

  // Places the flock at random. The count grows with the window's area, within a
  // fixed range, and the seed is recreated here so each size starts the same.
  function setup(ctx, size) {
    const count = Math.min(
      BIRD_COUNT_MAX,
      Math.max(BIRD_COUNT_MIN, Math.round((size.width * size.height) / BIRDS_PER_AREA))
    );
    birds = Gallery.createBoids(Gallery.createRandom(seed), size, {
      count: count,
      minSpeed: MIN_SPEED,
      maxSpeed: MAX_SPEED,
      colourOf: function (rng) {
        return rng.pick(EMBERS);
      },
    });
    ctx.fillStyle = SKY_BOTTOM;
    ctx.fillRect(0, 0, size.width, size.height);
  }

  function draw(ctx, size, dt, time) {
    // The veil is painted over the whole window each frame, so old streaks fade
    // and the new ones stand out.
    ctx.fillStyle = VEIL;
    ctx.fillRect(0, 0, size.width, size.height);

    Gallery.stepBoids(birds, size, dt, RULES);

    ctx.lineCap = 'round';
    ctx.lineWidth = 2;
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
