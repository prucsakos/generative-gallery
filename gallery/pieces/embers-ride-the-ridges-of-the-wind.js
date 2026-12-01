// Embers Ride the Ridges of the Wind: two techniques from the gallery, joined.
// From "A Flock of Embers Unrolls the Northern Light", boids: birds that keep
// close, share a heading, and leave streaks behind them. From "The Dunes Are
// Written by the Wind", marching squares over a sideways-stretched noise field,
// drawn as faint neon ridges. Here the flock is steered by the same field that
// draws the ridges, so each bird turns along the dunes' grain, and the flock
// rides the ridges as the wind moves them. Neither technique does this alone.
(function () {
  'use strict';

  const DEFAULT_SEED = 8787;
  const BACKGROUND = '#07080c';
  const RIDGE_NEON = ['#ff2e88', '#00f0ff', '#b6ff3b', '#9d4dff', '#ffb000'];
  const EMBER = ['#ffb000', '#ff2e88', '#00f0ff', '#b6ff3b'];
  const CELLS_ACROSS = 90; // grid cells across the shorter side for the ridges
  const LEVEL_START = 0.35;
  const LEVEL_STEP = 0.07;
  const LEVEL_COUNT = 6;
  const OCTAVES = 3;
  const STRETCH_X = 0.0022; // sideways stretch of the field, as in the dunes
  const STRETCH_Y = 0.0075;
  const WIND_SPEED = 0.012; // how fast the field drifts, per second
  const STEER = 0.035; // how strongly each bird turns toward the field's heading, per frame
  const FIELD_HEADING_TURNS = 4; // the field's value is scaled to several full turns of heading
  const BIRD_COUNT_MIN = 50;
  const BIRD_COUNT_MAX = 110;
  const BIRDS_PER_AREA = 8000; // pixels of window per bird, before the count is clamped
  const MIN_SPEED = 12; // pixels per second
  const MAX_SPEED = 20;
  const TAIL = 0.9; // length of each bird's streak, in seconds of travel
  const RULES = {
    neighbourRange: 120,
    separationRange: 22,
    align: 1.2,
    cohere: 0.1,
    separate: 30,
    minSpeed: MIN_SPEED,
    maxSpeed: MAX_SPEED,
  };

  // Add ?seed=<number> to the URL for a different sea and flock.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const field = Gallery.createLayeredNoise(random, OCTAVES);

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

    const count = Math.min(
      BIRD_COUNT_MAX,
      Math.max(BIRD_COUNT_MIN, Math.round((size.width * size.height) / BIRDS_PER_AREA))
    );
    birds = Gallery.createBoids(Gallery.createRandom(seed + 1), size, {
      count: count,
      minSpeed: MIN_SPEED,
      maxSpeed: MAX_SPEED,
      colourOf: function (rng) {
        return rng.pick(EMBER);
      },
    });
  }

  // Samples the field at every grid point, as the dunes do, drifting with the wind.
  function sampleField(time) {
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        corners[j * (cols + 1) + i] = field(
          i * cell * STRETCH_X + time * WIND_SPEED,
          j * cell * STRETCH_Y
        );
      }
    }
  }

  // The direction the field points at a place: where the flock is steered to.
  function fieldHeadingAt(x, y, time) {
    const value = field(x * STRETCH_X + time * WIND_SPEED, y * STRETCH_Y);
    return value * Math.PI * 2 * FIELD_HEADING_TURNS;
  }

  // Turns each bird's velocity a little toward the field's heading, so the flock
  // follows the grain of the dunes while still keeping its own speed.
  function steerAlongField(size, time) {
    for (const bird of birds) {
      const target = fieldHeadingAt(bird.x, bird.y, time);
      const tx = Math.cos(target) * MAX_SPEED * 0.5;
      const ty = Math.sin(target) * MAX_SPEED * 0.5;
      bird.vx += (tx - bird.vx) * STEER;
      bird.vy += (ty - bird.vy) * STEER;
    }
  }

  function drawRidges(ctx, size) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let k = 0; k < LEVEL_COUNT; k++) {
      const level = LEVEL_START + k * LEVEL_STEP;
      ctx.strokeStyle = RIDGE_NEON[k % RIDGE_NEON.length];
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 1;
      Gallery.strokeContourLevel(ctx, corners, cols, rows, cell, level);
    }
    ctx.globalAlpha = 1;
  }

  function drawBirds(ctx) {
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

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);
    sampleField(time);
    drawRidges(ctx, size);

    Gallery.stepBoids(birds, size, dt, RULES);
    steerAlongField(size, time);

    drawBirds(ctx);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
