// A Flock Learns the Lake's Rhythm: boids, a flocking simulation. Each bird
// steers by three local rules: keep apart from close neighbours, match the
// average heading of nearby birds, and drift toward their average position.
// The flock wraps around the edges, like a lake with no shore. Rain strikes
// the water at seeded points, and each strike sends a faint gold ring out.
(function () {
  'use strict';

  const DEFAULT_SEED = 7070;
  const BACKGROUND = '#0d1a14';
  const GOLD = '#c9a54a';
  const GREENS = Gallery.palettes.moss;
  const GOLD_ONE_IN = 8; // one bird in this many is gold

  const MIN_SPEED = 10; // pixels per second
  const MAX_SPEED = 22;
  const RULES = {
    neighbourRange: 110, // pixels within which birds notice each other
    separationRange: 22, // pixels within which birds push apart
    align: 1.5, // how quickly a bird matches its neighbours' heading
    cohere: 0.3, // pull toward the neighbours' centre
    separate: 40, // push strength, in pixels per second squared
    minSpeed: MIN_SPEED,
    maxSpeed: MAX_SPEED,
  };
  const TAIL = 0.35; // how long each bird's streak is, in seconds of travel

  const RAIN_PERIOD = 4.2; // seconds between strikes
  const RAIN_LIFE = 5; // seconds a ring stays visible
  const RAIN_SPEED = 18; // pixels per second the ring grows
  const RAIN_SLOTS = 64; // strike positions, reused in a cycle

  // Add ?seed=<number> to the URL for a different flock.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const rainSlots = [];
  for (let i = 0; i < RAIN_SLOTS; i++) {
    rainSlots.push({ u: random.next(), v: random.next() });
  }

  let birds = [];

  // Places birds at random. The count grows with the window's area, within a
  // fixed range. The seed is recreated here, so each window size starts from
  // the same random sequence.
  function setup(ctx, size) {
    const count = Math.min(180, Math.max(60, Math.round((size.width * size.height) / 4500)));
    birds = Gallery.createBoids(Gallery.createRandom(seed), size, {
      count: count,
      minSpeed: MIN_SPEED,
      maxSpeed: MAX_SPEED,
      colourOf: function (rng) {
        return rng.next() < 1 / GOLD_ONE_IN ? GOLD : rng.pick(GREENS);
      },
    });
  }

  // Draws every rain ring that is still visible at this time.
  function drawRain(ctx, size, time) {
    const slot = Math.floor(time / RAIN_PERIOD);
    ctx.lineWidth = 1;
    for (let k = slot - 1; k <= slot; k++) {
      const age = time - k * RAIN_PERIOD;
      if (age < 0 || age > RAIN_LIFE) continue;
      const point = rainSlots[((k % RAIN_SLOTS) + RAIN_SLOTS) % RAIN_SLOTS];
      ctx.globalAlpha = 0.3 * (1 - age / RAIN_LIFE);
      ctx.strokeStyle = GOLD;
      ctx.beginPath();
      ctx.arc(point.u * size.width, point.v * size.height, age * RAIN_SPEED, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);
    drawRain(ctx, size, time);

    Gallery.stepBoids(birds, size, dt, RULES);

    ctx.lineCap = 'round';
    ctx.lineWidth = 1.6;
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
