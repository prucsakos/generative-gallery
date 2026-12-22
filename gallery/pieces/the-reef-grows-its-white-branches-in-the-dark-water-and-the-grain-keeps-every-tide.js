// The Reef Grows Its White Branches in the Dark Water and the Grain Keeps Every Tide: a Gray-Scott reaction-diffusion simulation, read as a coral
// reef, in monochrome with fine grain. Two chemicals spread over a grid. One is fed in everywhere, the other eats the first and turns it into
// more of itself, and both drift at different speeds. Where the settings sit between steady and runaway, a few seeds of the second chemical
// grow into branching, forking, maze-like growth that never quite closes up: coral. The grid is shaded as a relief, lit from the upper left, so
// the white branches stand out of a near-black ground like carved ivory. Fine grain is laid over everything. Add ?seed=<number> to start the
// reef from different seeds.
(function () {
  'use strict';

  const DEFAULT_SEED = 8181;
  const CYCLE = 170;
  const FEED = 0.0545; // the settings that give coral-like growth
  const KILL = 0.062;
  const BUDGET = 46000; // cells in the grid
  const STEPS_PER_SECOND = 170;
  const MAX_STEPS_PER_FRAME = 14;
  const SEEDS = 16;
  const RAMP = Gallery.createRamp([[3, 3, 5], [22, 22, 24], [84, 84, 84], [190, 189, 183], [244, 242, 234], [255, 254, 250]]);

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
    const grid = Gallery.gridForBudget(BUDGET, size, 60);
    gw = grid.width;
    gh = grid.height;
    sim.reset(gw, gh, Gallery.createRandom(seed), SEEDS);
    ticker.reset();
    buffer = Gallery.createPixelBuffer(gw, gh);
    back = Gallery.layer(ctx, function (c) {
      c.fillStyle = '#030305';
      c.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.6)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const rng = Gallery.createRandom(seed + 1);
      const k = Math.round(Gallery.clamp((w * h) / 12, 10000, 90000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 255, 255,' + rng.range(0.03, 0.09) + ')' : 'rgba(0, 0, 0,' + rng.range(0.1, 0.22) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function paint() {
    const v = sim.v;
    const data = buffer.image.data;
    let p = 0;
    for (let y = 0; y < gh; y++) {
      const ym = Gallery.wrap(y - 1, gh) * gw;
      const yp = Gallery.wrap(y + 1, gh) * gw;
      const row = y * gw;
      for (let x = 0; x < gw; x++) {
        const xm = Gallery.wrap(x - 1, gw);
        const xp = Gallery.wrap(x + 1, gw);
        const here = v[row + x];
        // A relief light from the upper left: the slope toward the light brightens, the far side dims.
        const slope = (v[ym + xm] - v[yp + xp]) + 0.5 * (v[row + xm] - v[row + xp] + v[ym + x] - v[yp + x]);
        const body = here * 3.2 > 1 ? 1 : here * 3.2;
        let tone = body * body * body * 0.9 + slope * 2.4;
        tone = tone < 0 ? 0 : tone > 1 ? 1 : tone;
        const k = Math.floor(tone * 255) * 3;
        data[p] = RAMP[k];
        data[p + 1] = RAMP[k + 1];
        data[p + 2] = RAMP[k + 2];
        data[p + 3] = 255;
        p += 4;
      }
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
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
