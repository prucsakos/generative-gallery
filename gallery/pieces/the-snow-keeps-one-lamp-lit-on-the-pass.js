// The Snow Keeps One Lamp Lit on the Pass: a flow field driven by layered noise, read as
// snow falling on a mountain pass, in deep blues with one warm accent. Thousands of
// particles drift along a field of directions built from three layers of noise, a broad
// one for the large drifts and finer ones for the eddies within them. The field is
// biased downward, so the flakes fall while they swirl in the wind. Each flake leaves a
// soft blue trail that fades slowly into the night. Two dark ridges of mountains rise
// in front, and one small lamp glows amber on the pass: the single warm point.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3140;
  const NIGHT = '#060c20';
  const OCTAVES = 3; // layers of noise: broad drifts, then finer eddies
  const FIELD_SCALE = 0.0022; // smaller value gives larger swirls
  const FIELD_DRIFT = 0.03; // how fast the field itself changes, per second
  const SWIRL = 1.9; // how far the noise turns a flake from straight down, in radians
  const RIDGE_FAR = '#0c1736';
  const RIDGE_NEAR = '#070f26';
  const LAMP = [255, 178, 96];

  // Add ?seed=<number> to the URL for a different fall of snow.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, OCTAVES);
  const ridgeNoise = Gallery.createLayeredNoise(random, 3);

  const field = Gallery.createTrailField({
    rng: random,
    background: NIGHT,
    // A stronger veil than the dark flow fields use, so trails fade back to the night
    // instead of leaving a haze.
    veil: 'rgba(6, 12, 32, 0.075)',
    palette: ['#e6f1ff', '#b4d2f4', '#86b0e6', '#5a88cc'],
    density: 1 / 900,
    speed: 26,
    lifeMin: 7,
    lifeMax: 14,
    alpha: 0.85,
    lineWidth: 1.8,
    glowWidth: 0,
    glowAlpha: 0,
    // Straight down, turned by the layered noise, so the snow falls and swirls.
    angleAt: function (x, y, time) {
      const turn = noise(x * FIELD_SCALE, y * FIELD_SCALE + time * FIELD_DRIFT) - 0.5;
      return Math.PI / 2 + turn * 2 * SWIRL;
    },
  });

  let ridgeFar = [];
  let ridgeNear = [];
  let lamp = { x: 0, y: 0 };

  function buildRidge(size, baseline, amplitude, scale, shift) {
    const points = [];
    for (let x = 0; x <= size.width + 10; x += 10) {
      points.push({ x: x, y: size.height * baseline - amplitude * ridgeNoise(x * scale + shift, shift) });
    }
    return points;
  }

  function setup(ctx, size) {
    field.setup(ctx, size);
    ridgeFar = buildRidge(size, 0.86, size.height * 0.2, 0.0034, 2);
    ridgeNear = buildRidge(size, 0.97, size.height * 0.15, 0.0058, 9);
    // The lamp stands on the near ridge, about two thirds of the way across.
    const index = Math.floor(ridgeNear.length * 0.64);
    lamp = { x: ridgeNear[index].x, y: ridgeNear[index].y - 4 };
  }

  function drawRidge(ctx, size, points, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, size.height);
    for (const p of points) ctx.lineTo(p.x, p.y);
    ctx.lineTo(size.width, size.height);
    ctx.closePath();
    ctx.fill();
  }

  function draw(ctx, size, dt, time) {
    field.draw(ctx, size, dt, time);
    drawRidge(ctx, size, ridgeFar, RIDGE_FAR);
    drawRidge(ctx, size, ridgeNear, RIDGE_NEAR);

    // The one warm point: a small lamp with a soft halo, flickering a little.
    const flicker = 0.85 + 0.15 * Math.sin(time * 1.3);
    ctx.fillStyle = 'rgb(' + LAMP[0] + ', ' + LAMP[1] + ', ' + LAMP[2] + ')';
    ctx.globalAlpha = 0.14 * flicker;
    ctx.beginPath();
    ctx.arc(lamp.x, lamp.y, 26, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.95 * flicker;
    ctx.beginPath();
    ctx.arc(lamp.x, lamp.y, 3.2, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
