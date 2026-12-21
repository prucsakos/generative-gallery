// Wind Writes Slowly on Sand: grains carried by a wind whose direction is
// set by layered noise. Three octaves of noise are summed, so broad gusts
// carry fine ripples on top, which is how dune ridges read in the wind.
// The grains leave thin streaks of umber, rust and ochre on pale sand. Over them lies a soft shading of
// dune ridges, each lit on its windward side and falling into shadow on its lee, laid on with
// multiply so the paper-pale sand stays pale where the light falls and deepens where it does not.
(function () {
  'use strict';

  const DEFAULT_SEED = 2024;
  const WIND_FROM_EAST = 0.07 * Math.PI; // the mean direction, slightly downward
  const WIND_SPREAD = 0.5 * Math.PI; // how far the direction can swing
  const GUST_SCALE = 0.0014; // size of the broad gusts
  const GUST_DRIFT = 0.018; // how fast the wind shifts, per second
  const OCTAVES = 3;
  const RIDGES = 6;

  // Add ?seed=<number> to the URL for a different pattern of gusts.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const layeredNoise = Gallery.createLayeredNoise(random, OCTAVES);

  const field = Gallery.createTrailField({
    rng: random,
    background: '#f1e6d2',
    veil: 'rgba(241, 230, 210, 0.01)', // slow fade, so grains leave long streaks
    veilEvery: 8, // laid one frame in eight, eight times as strong, so the pale ground fades back clean
    palette: ['#6e4326', '#a45f2c', '#c9894a', '#58341f', '#b34f2c', '#8c5a30', '#d9a566'],
    density: 1 / 760,
    speed: 18,
    lifeMin: 10,
    lifeMax: 20,
    alpha: 0.5,
    lineWidth: 1.2,
    // The veil is laid on a 60 Hz clock and each stroke's opacity follows the frame's share of a
    // 60 Hz frame, so streaks keep their length and strength at 60, 120 or 144 Hz.
    fluid: true,
    angleAt: function (x, y, time) {
      const gust = layeredNoise(x * GUST_SCALE, y * GUST_SCALE * 1.5 + time * GUST_DRIFT);
      return WIND_FROM_EAST + (gust - 0.5) * WIND_SPREAD;
    },
  });

  let shade = null;

  // The dune shading: white where the light falls, deepening into shadow on the lee of each ridge.
  function buildShade(ctx, size) {
    const w = size.width;
    const h = size.height;
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, w, h);
    const rng = Gallery.createRandom(seed + 7);
    for (let i = 0; i < RIDGES; i++) {
      const base = h * (0.02 + (i / RIDGES) * 1.02);
      const amp = h * rng.range(0.03, 0.07);
      const k = rng.range(0.0035, 0.0065);
      const p = rng.range(0, 6.28);
      const slope = rng.range(-0.18, 0.1); // ridges run a little aslant
      const fall = h * rng.range(0.14, 0.22); // how far the shadow of the lee face reaches
      const crest = function (x) {
        return base + slope * x * 0.3 + amp * Math.sin(x * k + p) + amp * 0.4 * Math.sin(x * k * 2.3 + p * 1.7);
      };
      const g = c.createLinearGradient(0, base - amp, 0, base + fall + amp);
      g.addColorStop(0, 'rgba(120, 76, 46, 0.62)');
      g.addColorStop(0.55, 'rgba(160, 112, 76, 0.22)');
      g.addColorStop(1, 'rgba(200, 160, 120, 0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, crest(0));
      for (let x = 8; x <= w + 8; x += 8) c.lineTo(x, crest(x));
      for (let x = w + 8; x >= 0; x -= 8) c.lineTo(x, crest(x) + fall);
      c.closePath();
      c.fill();
    }
    // A soft vignette, so the edges of the sand fall away a little.
    const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    v.addColorStop(0, 'rgba(255, 255, 255, 0)');
    v.addColorStop(1, 'rgba(110, 80, 56, 0.28)');
    c.fillStyle = v;
    c.fillRect(0, 0, w, h);
    return canvas;
  }

  // The streaks are drawn and faded on a canvas of their own, so the shading can be laid over them each
  // frame without ever being added to the canvas the veil works on.
  let trails = null;
  let trailCtx = null;

  function setup(ctx, size) {
    trails = document.createElement('canvas');
    trails.width = ctx.canvas.width;
    trails.height = ctx.canvas.height;
    trailCtx = trails.getContext('2d');
    trailCtx.setTransform(ctx.getTransform());
    field.setup(trailCtx, size);
    shade = buildShade(ctx, size);
  }

  function draw(ctx, size, dt, time) {
    field.draw(trailCtx, size, dt, time);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(trails, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(shade, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
