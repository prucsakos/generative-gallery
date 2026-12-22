// The Loom Crosses Six Slow Waves and the Neon Cloth Weaves Itself Where They Meet: wave interference from several moving sources, read as a
// loom weaving cloth, in neon colours on near black. Each source sends out rings, like a stone dropped in water; where two rings meet, crest
// on crest, they add up and shine, and where crest meets trough they cancel and go dark. Six sources drift slowly over the window, each on
// its own looping path, so the bright and dark meeting lines sweep and cross like threads being passed. The picture is then seen through a
// fine plain weave, thread over and under thread, so the light reads as cloth. The colour follows the height of the combined wave.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 5151;
  const CYCLE = 300;
  const SOURCES = 6;
  const WAVELENGTH = 54; // px at unit 1
  const SPEED = 0.8; // radians per second the waves travel
  const BUDGET = 44000; // samples in the wave field
  const THREAD = 5; // px per thread at unit 1
  const RAMP = [[2, 2, 8], [40, 10, 130], [40, 70, 255], [20, 200, 255], [30, 255, 200], [255, 80, 210], [255, 240, 250]];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const ramp = Gallery.createRamp(RAMP);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cols = 0;
  let rows = 0;
  let buffer = null;
  let pixels = null;
  let front = null;
  let src = [];
  let sx = null;
  let sy = null;

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Gallery.unitOf(w, h);
    const grid = Gallery.gridForBudget(BUDGET, size, 40);
    cols = grid.width;
    rows = grid.height;
    buffer = Gallery.createPixelBuffer(cols, rows);
    pixels = new Uint32Array(buffer.image.data.buffer);
    src = [];
    for (let i = 0; i < SOURCES; i++) {
      src.push({
        ax: rng.range(0.025, 0.06), bx: rng.range(0.02, 0.055), px: rng.range(0, TAU), py: rng.range(0, TAU),
        rx: rng.range(0.28, 0.46), ry: rng.range(0.28, 0.46), phase: rng.range(0, TAU),
      });
    }
    sx = new Float32Array(SOURCES);
    sy = new Float32Array(SOURCES);
    front = Gallery.layer(ctx, function (c) {
      // The weave: a two-by-two tile, thread over then under, drawn once and repeated across the window.
      const d = ctx.canvas.width / w;
      const cell = Math.max(3, THREAD * unit);
      const tile = document.createElement('canvas');
      const tp = Math.max(2, Math.round(cell * 2 * d));
      tile.width = tile.height = tp;
      const t = tile.getContext('2d');
      const half = tp / 2;
      for (let j = 0; j < 2; j++) {
        for (let i = 0; i < 2; i++) {
          const horizontal = (i + j) % 2 === 0;
          const x0 = i * half;
          const y0 = j * half;
          const g = horizontal ? t.createLinearGradient(0, y0, 0, y0 + half) : t.createLinearGradient(x0, 0, x0 + half, 0);
          g.addColorStop(0, 'rgba(0, 0, 0, 0.7)');
          g.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
          g.addColorStop(1, 'rgba(0, 0, 0, 0.7)');
          t.fillStyle = g;
          t.fillRect(x0, y0, half, half);
        }
      }
      const pattern = c.createPattern(tile, 'repeat');
      pattern.setTransform(new DOMMatrix().scale(1 / d, 1 / d));
      c.fillStyle = pattern;
      c.fillRect(0, 0, w, h);
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.45, Math.hypot(w, h) * 0.62, 'rgba(0, 0, 4, 0)', 'rgba(0, 0, 4, 0.55)', w, h);
      Gallery.scatterGrain(c, rng, w, h, { divisor: 24, min: 6000, max: 40000, light: '230, 220, 255', lightAlpha: [0.02, 0.06], dark: '0, 0, 0', darkAlpha: [0.08, 0.18] });
    });
  }

  function draw(ctx, size, dt, time) {
    for (let i = 0; i < SOURCES; i++) {
      const s = src[i];
      sx[i] = w * (0.5 + s.rx * Math.sin(s.ax * time * TAU + s.px));
      sy[i] = h * (0.5 + s.ry * Math.sin(s.bx * time * TAU + s.py));
    }
    const k = TAU / (WAVELENGTH * unit);
    const reach = 380 * unit;
    const cw = w / cols;
    const ch = h / rows;
    let idx = 0;
    for (let j = 0; j < rows; j++) {
      const y = (j + 0.5) * ch;
      for (let i = 0; i < cols; i++) {
        const x = (i + 0.5) * cw;
        let sum = 0;
        let norm = 0;
        for (let q = 0; q < SOURCES; q++) {
          const dx = x - sx[q];
          const dy = y - sy[q];
          const dist = Math.sqrt(dx * dx + dy * dy);
          const amp = 1 / (1 + dist / reach);
          sum += amp * Math.sin(k * dist - SPEED * time + src[q].phase);
          norm += amp;
        }
        // The combined height, from -1 to 1, sharpened so the crests are thin bright lines on dark.
        const m = 0.5 + 0.5 * (sum / norm) * 1.0;
        const e = Math.pow(Math.min(1, Math.max(0, (m - 0.36) / 0.58)), 1.5);
        const c = (e * 255) | 0;
        pixels[idx++] = (255 << 24) | (ramp[c * 3 + 2] << 16) | (ramp[c * 3 + 1] << 8) | ramp[c * 3];
      }
    }
    buffer.ctx.putImageData(buffer.image, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    Gallery.drawStretched(ctx, buffer.canvas, size, true);
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
