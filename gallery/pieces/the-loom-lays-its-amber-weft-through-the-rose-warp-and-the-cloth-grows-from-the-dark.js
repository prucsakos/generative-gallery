// The Loom Lays Its Amber Weft Through the Rose Warp and the Cloth Grows From the Dark: a Gray-Scott reaction-diffusion simulation, read as a loom
// weaving cloth, in amber and rose fading into black. Two chemicals spread over a grid. One is fed in everywhere, the other eats the first and
// turns it into more of itself, and both drift at different speeds. At these settings a few seeds of the second chemical grow into long,
// winding stripes that fork and fill the grid like the lines of a labyrinth, or the swirls of a figured silk. The stripes are coloured from
// black through rose to amber by how much of the second chemical they hold, and the picture is seen through a fine plain weave, thread over
// and under thread, so the growth reads as cloth coming off the loom. The corners fall away into black.
(function () {
  'use strict';

  const DEFAULT_SEED = 4747;
  const CYCLE = 260;
  const FEED = 0.029; // the settings that give long winding stripes
  const KILL = 0.057;
  const BUDGET = 52000;
  const STEPS_PER_SECOND = 150;
  const MAX_STEPS_PER_FRAME = 12;
  const SEEDS = 34;
  const THREAD = 4.5; // px per thread at unit 1
  const RAMP = Gallery.createRamp([[3, 1, 4], [58, 10, 36], [160, 36, 76], [232, 106, 96], [250, 176, 96], [255, 226, 166]]);

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const ticker = Gallery.createTicker(STEPS_PER_SECOND);
  const sim = Gallery.createGrayScott({ feed: FEED, kill: KILL, seedRadiusMin: 2, seedRadiusMax: 4 });

  let w = 0;
  let h = 0;
  let gw = 0;
  let gh = 0;
  let buffer = null;
  let back = null;
  let front = null;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    const unit = Gallery.unitOf(w, h);
    const grid = Gallery.gridForBudget(BUDGET, size, 60);
    gw = grid.width;
    gh = grid.height;
    sim.reset(gw, gh, Gallery.createRandom(seed), SEEDS);
    ticker.reset();
    buffer = Gallery.createPixelBuffer(gw, gh);
    back = Gallery.layer(ctx, function (c) {
      c.fillStyle = '#030104';
      c.fillRect(0, 0, w, h);
    });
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
          g.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
          g.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
          g.addColorStop(1, 'rgba(0, 0, 0, 0.62)');
          t.fillStyle = g;
          t.fillRect(x0, y0, half, half);
        }
      }
      const pattern = c.createPattern(tile, 'repeat');
      pattern.setTransform(new DOMMatrix().scale(1 / d, 1 / d));
      c.fillStyle = pattern;
      c.fillRect(0, 0, w, h);
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.3, Math.hypot(w, h) * 0.55, 'rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.92)', w, h);
      const rng = Gallery.createRandom(seed + 1);
      Gallery.scatterGrain(c, rng, w, h, { divisor: 24, min: 6000, max: 40000, light: '255, 230, 210', lightAlpha: [0.02, 0.06], dark: '0, 0, 0', darkAlpha: [0.08, 0.18] });
    });
  }

  function paint() {
    const v = sim.v;
    const data = buffer.image.data;
    const n = gw * gh;
    let p = 0;
    for (let i = 0; i < n; i++) {
      // The second chemical sits between 0 and about 0.4 in the stripes; stretch it over the ramp.
      let tone = v[i] * 2.7;
      tone = tone < 0 ? 0 : tone > 1 ? 1 : tone;
      const k = Math.floor(tone * 255) * 3;
      data[p] = RAMP[k];
      data[p + 1] = RAMP[k + 1];
      data[p + 2] = RAMP[k + 2];
      data[p + 3] = 255;
      p += 4;
    }
    buffer.ctx.putImageData(buffer.image, 0, 0);
  }

  function draw(ctx, size, dt) {
    const steps = Math.min(MAX_STEPS_PER_FRAME, ticker.ticks(Math.min(dt, 0.1)));
    for (let s = 0; s < steps; s++) sim.step();
    paint();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    Gallery.drawStretched(ctx, buffer.canvas, size, true);
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
