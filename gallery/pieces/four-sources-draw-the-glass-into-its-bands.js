// Four Sources Draw the Glass Into Its Bands: wave interference from several
// moving sources, in black, white and one red. Each source sends out ripples,
// and where the ripples meet they add or cancel, so the glass shows bands of
// light and dark. The sources drift slowly on their own paths, so the bands
// shift and pass through one another, like molten glass cooling under pressure.
// Each source is a single red core, the one colour in the piece.
(function () {
  'use strict';

  const DEFAULT_SEED = 4747;
  const SAMPLE_BUDGET = 70000; // grid samples per frame, shared across the window's shape
  const SOURCE_COUNT = 4;
  const WAVELENGTH = 0.075; // of the shorter side
  const SPEED = 0.7; // how fast the ripples travel, in wavelengths per second
  const DRIFT_RADIUS = 0.3; // how far each source wanders from the centre, as a fraction of each side
  const DRIFT_SPEED = 0.05; // how fast each source moves along its path, radians per second
  const CORE_RADIUS = 0.035; // radius of each red core, as a fraction of the shorter side
  const EDGE = 0.7; // how sharply the bands are drawn: higher is harder

  // Add ?seed=<number> to the URL for a different glass.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // Each source: where its path is centred, its path's size, and its phase.
  const sources = [];
  for (let i = 0; i < SOURCE_COUNT; i++) {
    sources.push({
      ax: random.range(0.3, 0.7),
      ay: random.range(0.3, 0.7),
      fx: random.range(0.6, 1.4),
      fy: random.range(0.6, 1.4),
      phase: random.range(0, Math.PI * 2),
    });
  }

  let w = 0;
  let h = 0;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;

  // The grid holds about SAMPLE_BUDGET samples whatever the window's shape, so
  // a tall phone window costs the same as a wide one.
  function setup(ctx, size) {
    const grid = Gallery.gridForBudget(SAMPLE_BUDGET, size, 2);
    w = grid.width;
    h = grid.height;
    const pixels = Gallery.createPixelBuffer(w, h);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
  }

  // Where each source sits at time t, as fractions of the window.
  function sourcePosition(s, time) {
    const a = s.phase + DRIFT_SPEED * time;
    return {
      u: s.ax + DRIFT_RADIUS * 0.5 * Math.sin(a * s.fx),
      v: s.ay + DRIFT_RADIUS * 0.5 * Math.cos(a * s.fy),
    };
  }

  function draw(ctx, size, dt, time) {
    const short = Math.min(size.width, size.height);
    const k = (2 * Math.PI) / (WAVELENGTH * short);
    const phaseNow = SPEED * 2 * Math.PI * time;
    const coreRadius = CORE_RADIUS * short;
    const positions = sources.map(function (s) {
      const p = sourcePosition(s, time);
      return { x: p.u * size.width, y: p.v * size.height };
    });

    const data = image.data;
    for (let gy = 0; gy < h; gy++) {
      for (let gx = 0; gx < w; gx++) {
        const px = ((gx + 0.5) / w) * size.width;
        const py = ((gy + 0.5) / h) * size.height;

        // Sum the ripples of every source, then squash them into light and dark bands.
        let total = 0;
        let core = 0;
        for (let s = 0; s < positions.length; s++) {
          const dx = px - positions[s].x;
          const dy = py - positions[s].y;
          const dist2 = dx * dx + dy * dy;
          const dist = Math.sqrt(dist2) + 1e-6;
          total += Math.cos(k * dist - phaseNow) / Math.sqrt(dist / short + 0.05);
          // A soft red core: bright at the source and falling smoothly away, not a hard disc.
          const q = dist / coreRadius;
          const glow = Math.exp(-q * q * 0.9);
          if (glow > core) core = glow;
        }
        // Light and dark bands with a soft tone between them, and deeper blacks (a gamma above one).
        const lit = 0.5 + 0.5 * Math.tanh(total * EDGE);
        const tone = Math.pow(lit, 1.6) * 0.92;
        // Black glass to warm ivory.
        const br = 7 + 241 * tone;
        const bg = 7 + 236 * tone;
        const bb = 8 + 226 * tone;

        const i = (gy * w + gx) * 4;
        const keep = 1 - core * 0.92;
        data[i] = br * keep + 226 * core;
        data[i + 1] = bg * keep + 22 * core;
        data[i + 2] = bb * keep + 24 * core;
        data[i + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
