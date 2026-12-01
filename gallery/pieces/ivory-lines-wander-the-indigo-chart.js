// Ivory Lines Wander the Indigo Chart: a Gray-Scott reaction-diffusion simulation,
// read as an old star chart, in ivory lines on deep indigo. Two chemicals, U and V,
// spread across a grid and react: V feeds on U, and U is replenished. At these rates
// V does not make spots but long, thin, winding lines that grow from a few seeds,
// meet, turn and fill the sky like the engraved paths on a chart. Where V is strong
// the line is drawn in ivory, and elsewhere the ground is deep indigo. Over it lie
// the faint ivory marks of a chart: rings round the middle and a ring of degree ticks.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 8421;
  const CELL_BUDGET = 80000; // grid cells, shared across the window's shape
  const STEPS_PER_FRAME = 3; // steps of the simulation per frame
  const SEED_COUNT = 50; // starting clusters of V
  const SEED_RADIUS_MIN = 2;
  const SEED_RADIUS_MAX = 4;
  const FEED = 0.03; // these rates make long winding lines
  const KILL = 0.0575;
  const THRESHOLD = 0.24; // V below this is ground
  const SOFT = 0.05; // how wide the soft edge of a line is, in V
  const INDIGO = [16, 12, 52];
  const DEEPER = [8, 6, 30];
  const IVORY = [244, 236, 214];

  // Add ?seed=<number> to the URL for a different chart.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const simulation = Gallery.createGrayScott({
    feed: FEED,
    kill: KILL,
    seedRadiusMin: SEED_RADIUS_MIN,
    seedRadiusMax: SEED_RADIUS_MAX,
  });

  let offscreen = null;
  let offscreenCtx = null;
  let image = null;

  function setup(ctx, size) {
    const { width, height } = Gallery.gridForBudgetBySides(CELL_BUDGET, size, 2);
    simulation.reset(width, height, Gallery.createRandom(seed), SEED_COUNT);
    const pixels = Gallery.createPixelBuffer(width, height);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
  }

  // Colours each cell: indigo where V is absent, ivory where a line runs. The ground
  // is a little deeper toward the edges of the window, like the dark rim of a chart.
  function paint(width, height) {
    const v = simulation.v;
    const data = image.data;
    for (let gy = 0; gy < height; gy++) {
      const ny = (gy / height - 0.5) * 2;
      for (let gx = 0; gx < width; gx++) {
        const nx = (gx / width - 0.5) * 2;
        const rim = Math.min(1, (nx * nx + ny * ny) * 0.5);
        const i = gy * width + gx;
        let t = (v[i] - THRESHOLD) / SOFT;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        t = t * t * (3 - 2 * t);
        const o = i * 4;
        for (let k = 0; k < 3; k++) {
          const ground = INDIGO[k] + (DEEPER[k] - INDIGO[k]) * rim;
          data[o + k] = ground + (IVORY[k] - ground) * t;
        }
        data[o + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  // The chart's marks over the lines: faint rings and a ring of degree ticks.
  function drawChart(ctx, size) {
    const cx = size.width / 2;
    const cy = size.height / 2;
    const short = Math.min(size.width, size.height);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(244, 236, 214, 0.3)';
    ctx.beginPath();
    for (let r = short * 0.2; r < Math.hypot(cx, cy); r += short * 0.2) {
      ctx.moveTo(cx + r, cy);
      ctx.arc(cx, cy, r, 0, TAU);
    }
    ctx.stroke();
    const ring = short * 0.46;
    ctx.strokeStyle = 'rgba(244, 236, 214, 0.5)';
    ctx.beginPath();
    ctx.moveTo(cx + ring, cy);
    ctx.arc(cx, cy, ring, 0, TAU);
    for (let i = 0; i < 360; i += 2) {
      const a = (i / 360) * TAU;
      const len = i % 10 === 0 ? 10 : 4;
      ctx.moveTo(cx + Math.cos(a) * ring, cy + Math.sin(a) * ring);
      ctx.lineTo(cx + Math.cos(a) * (ring + len), cy + Math.sin(a) * (ring + len));
    }
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    for (let s = 0; s < STEPS_PER_FRAME; s++) {
      simulation.step();
    }
    const dims = simulation.size();
    paint(dims.width, dims.height);
    Gallery.drawStretched(ctx, offscreen, size, true);
    drawChart(ctx, size);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 150, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
