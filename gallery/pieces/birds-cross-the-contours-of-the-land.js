// Birds Cross the Contours of the Land: marching squares over a drifting noise
// field, read as the contours of a land seen from above, with birds migrating
// across it. The contour lines are warm earth tones. A flock of small birds
// glides over the land, each steered by the field itself, so the flock follows
// the grain of the terrain as it travels.
(function () {
  'use strict';

  const DEFAULT_SEED = 3030;
  const BACKGROUND = '#f1e7d2';
  const EARTH = ['#8c4a32', '#b5793f', '#c8674a', '#e0a46b', '#6b5a3a'];
  const BIRD = '#3f3328';
  const CELLS_ACROSS = 72;
  const LEVELS = [0.36, 0.44, 0.52, 0.6, 0.68];
  const NOISE_SCALE = 1 / 240;
  const DRIFT_SPEED = 0.02; // how fast the land changes, per second
  const OCTAVES = 3;
  const BIRD_COUNT = 40;
  const BIRD_SPEED = 26; // pixels per second
  const BIRD_SIZE = 4.5;

  // Add ?seed=<number> to the URL for a different land and flock.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, OCTAVES);

  let cell = 1;
  let cols = 0;
  let rows = 0;
  let corners = null;
  let birds = [];

  function setup(ctx, size) {
    cell = Math.min(size.width, size.height) / CELLS_ACROSS;
    cols = Math.ceil(size.width / cell);
    rows = Math.ceil(size.height / cell);
    corners = new Float32Array((cols + 1) * (rows + 1));
    birds = [];
    for (let i = 0; i < BIRD_COUNT; i++) {
      birds.push({
        u: random.next(),
        v: random.next(),
        size: BIRD_SIZE * random.range(0.8, 1.2),
      });
    }
  }

  // Samples the land at every grid point, drifting slowly over time.
  function sampleField(time) {
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        corners[j * (cols + 1) + i] = noise(
          i * cell * NOISE_SCALE,
          j * cell * NOISE_SCALE + time * DRIFT_SPEED
        );
      }
    }
  }

  // The direction a bird travels at a point: along the land's contours, which
  // the field's own value sets.
  function headingAt(x, y, time) {
    return noise(x * NOISE_SCALE, y * NOISE_SCALE + time * DRIFT_SPEED) * Math.PI * 4;
  }

  const drawBird = (ctx, x, y, heading, size) => Gallery.drawChevron(ctx, x, y, heading, size);

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);
    sampleField(time);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let k = 0; k < LEVELS.length; k++) {
      ctx.strokeStyle = EARTH[k % EARTH.length];
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 4;
      Gallery.strokeContourLevel(ctx, corners, cols, rows, cell, LEVELS[k]);
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 1.2;
      Gallery.strokeContourLevel(ctx, corners, cols, rows, cell, LEVELS[k]);
    }

    // The birds fly along the land, and wrap at the edges of the window.
    ctx.strokeStyle = BIRD;
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = 0.9;
    for (const bird of birds) {
      const x = bird.u * size.width;
      const y = bird.v * size.height;
      const heading = headingAt(x, y, time);
      bird.u = (bird.u + (Math.cos(heading) * BIRD_SPEED * dt) / size.width + 1) % 1;
      bird.v = (bird.v + (Math.sin(heading) * BIRD_SPEED * dt) / size.height + 1) % 1;
      drawBird(ctx, x, y, heading, bird.size);
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
