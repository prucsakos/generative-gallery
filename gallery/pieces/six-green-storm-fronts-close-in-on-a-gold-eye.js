// Six Green Storm Fronts Close In on a Gold Eye: wave interference from several moving sources, read as a
// storm gathering, in muted greens and gold. Six sources send out ripples. At the start they lie far
// apart near the edges of the window, and their ripples cross in a loose, faint pattern. Slowly the
// sources drift inward, toward one place near the middle, and as they close in their ripples grow
// stronger and cross more often, so the bands of the sum crowd together. Where the ripples add up
// the water is gold, where they cancel it is deep green, and between lie moss and sage. By the end the
// sources circle a single point and a bright, tight eye of gold has formed. Then the piece fades and the
// storm gathers again from the edges.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 4909;
  const SAMPLE_BUDGET = 6800; // grid samples per frame, shared across the window's shape
  const SOURCES = 6;
  const WAVELENGTH = 0.09; // of the shorter side
  const SPEED = 0.32; // how fast the ripples travel, in wavelengths per second
  const GATHER_TIME = 85; // seconds the sources take to close in
  const HOLD = 22; // seconds the full storm rests before it fades and starts again
  const CLOSE_TO = 0.18; // how far from the eye the sources end, as a share of how far they began
  const EDGE = 1.5; // how sharply the bands are drawn
  const PALETTE = ['#0a130d', '#18291d', '#2b4a33', '#4f7a47', '#8aa458', '#cdb25a', '#f1dc96'];

  // Add ?seed=<number> to the URL for a different storm.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const sources = [];
  for (let i = 0; i < SOURCES; i++) {
    const a = (i / SOURCES) * TAU + random.range(-0.3, 0.3);
    sources.push({ angle: a, reach: random.range(0.82, 1.02), swirl: random.range(0.3, 0.7) * (i % 2 === 0 ? 1 : -1), phase: random.range(0, TAU) });
  }

  let w = 0;
  let h = 0;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let lut = null;
  let now = 0;

  function setup(ctx, size) {
    const grid = Gallery.gridForBudget(SAMPLE_BUDGET, size, 2);
    w = grid.width;
    h = grid.height;
    const pixels = Gallery.createPixelBuffer(w, h);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
    lut = Gallery.paletteTable(PALETTE, 256);
  }

  function draw(ctx, size, dt, time) {
    now = time;
    const gather = Math.min(1, time / GATHER_TIME);
    const eased = gather * gather * (3 - 2 * gather);
    const short = Math.min(w, h);
    const k = TAU / (WAVELENGTH * short);
    const phase = SPEED * TAU * time;
    // The ripples grow stronger as the storm closes in.
    const strength = 0.55 + 0.45 * eased;

    // Where each source is: it begins out near the edge, and spirals in toward the middle.
    const pos = sources.map(function (s) {
      const radius = s.reach * 0.5 * (1 - eased * (1 - CLOSE_TO));
      const a = s.angle + s.swirl * eased * 2 + 0.05 * Math.sin(0.3 * time + s.phase);
      return { x: w / 2 + Math.cos(a) * radius * w, y: h / 2 + Math.sin(a) * radius * h };
    });

    const data = image.data;
    for (let gy = 0; gy < h; gy++) {
      for (let gx = 0; gx < w; gx++) {
        let total = 0;
        for (let s = 0; s < pos.length; s++) {
          const dx = gx - pos[s].x;
          const dy = gy - pos[s].y;
          const dist = Math.sqrt(dx * dx + dy * dy) + 1e-6;
          total += Math.cos(k * dist - phase) / Math.sqrt(dist / short + 0.1);
        }
        const level = 0.5 + 0.5 * Math.tanh((total / SOURCES) * EDGE * 2.2 * strength);
        const c = lut[Math.floor(level * 255)];
        const i = (gy * w + gx) * 4;
        data[i] = c[0];
        data[i + 1] = c[1];
        data[i + 2] = c[2];
        data[i + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    done: function () {
      return now >= GATHER_TIME + HOLD;
    },
    setup: setup,
    draw: draw,
  });
})();
