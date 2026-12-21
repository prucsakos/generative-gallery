// The Storm Gathers Its Red Eye in the Pale Veins of the Dark: a reaction diffusion simulation,
// read as a storm gathering, in off white and one vivid red on near black. Two chemicals, U and V,
// spread over a grid. U is fed in at a steady rate, V eats U and turns it into more V, and V is
// slowly removed, which is the Gray-Scott model. Out of that come veins, mazes and spots that grow and
// divide on their own. Here the feed rate rises toward the middle of the pane, so the pattern thickens
// from slow spots at the edges into churning veins at the centre, like cloud walls closing round
// an eye. The veins are off white. Inside a circle that widens through the first minutes, the same
// veins burn red, and the circle drifts slowly: the storm gathers, and is only ever one colour.
(function () {
  'use strict';

  const DEFAULT_SEED = 7272;
  const CELLS = 90000; // grid cells, in the shape of the window
  const STEPS_PER_SECOND = 130; // simulation steps per second, at any refresh rate
  const DU = 1.0;
  const DV = 0.5;
  const FEED_EDGE = 0.03; // feed rate at the rim of the pane: spots and short worms
  const FEED_MID = 0.042; // feed rate at the middle: long churning veins
  const KILL = 0.0605;
  const GATHER = 170; // seconds for the red eye to reach its full size
  const SEEDS = 22;

  const OFFWHITE = [240, 236, 226];
  const BLACK = [8, 8, 10];
  const RED = [222, 22, 30];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let gw = 0;
  let gh = 0;
  let u = null;
  let v = null;
  let u2 = null;
  let v2 = null;
  let feed = null;
  let xm = null;
  let xp = null;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let steps = 0;

  function setup(ctx, size) {
    const grid = Gallery.gridForBudget(CELLS, size, 8);
    gw = grid.width;
    gh = grid.height;
    const n = gw * gh;
    u = new Float32Array(n).fill(1);
    v = new Float32Array(n);
    u2 = new Float32Array(n);
    v2 = new Float32Array(n);
    feed = new Float32Array(n);
    xm = new Int32Array(gw);
    xp = new Int32Array(gw);
    for (let x = 0; x < gw; x++) {
      xm[x] = (x + gw - 1) % gw;
      xp[x] = (x + 1) % gw;
    }
    // The feed rate rises from the rim to the middle of the pane.
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const dx = (x / gw - 0.5) * 2;
        const dy = (y / gh - 0.5) * 2;
        const d = Math.min(1, Math.hypot(dx, dy) / 1.1);
        const s = 1 - d * d * (3 - 2 * d);
        feed[y * gw + x] = FEED_EDGE + (FEED_MID - FEED_EDGE) * s;
      }
    }
    // A few small seeds of V, scattered about the pane.
    for (let k = 0; k < SEEDS; k++) {
      const sx = Math.floor(rng.range(0.1, 0.9) * gw);
      const sy = Math.floor(rng.range(0.1, 0.9) * gh);
      for (let y = -2; y <= 2; y++) {
        for (let x = -2; x <= 2; x++) {
          const i = ((sy + y + gh) % gh) * gw + ((sx + x + gw) % gw);
          u[i] = 0.5;
          v[i] = 0.25 + 0.1 * rng.next();
        }
      }
    }
    steps = 0;
    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
  }

  function step() {
    for (let y = 0; y < gh; y++) {
      const row = y * gw;
      const up = ((y + gh - 1) % gh) * gw;
      const down = ((y + 1) % gh) * gw;
      for (let x = 0; x < gw; x++) {
        const i = row + x;
        const a = u[i];
        const b = v[i];
        const lapU = u[row + xm[x]] + u[row + xp[x]] + u[up + x] + u[down + x] - 4 * a;
        const lapV = v[row + xm[x]] + v[row + xp[x]] + v[up + x] + v[down + x] - 4 * b;
        const reaction = a * b * b;
        // The 0.2 is the size of one diffusion step; it keeps the update stable.
        u2[i] = a + DU * 0.2 * lapU - reaction + feed[i] * (1 - a);
        v2[i] = b + DV * 0.2 * lapV + reaction - (KILL + feed[i]) * b;
      }
    }
    let t = u;
    u = u2;
    u2 = t;
    t = v;
    v = v2;
    v2 = t;
  }

  function smooth(t) {
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return t * t * (3 - 2 * t);
  }

  function paint(size, time) {
    const data = image.data;
    // The red eye: a circle that widens as the storm gathers, and wanders a little.
    const grow = smooth(time / GATHER);
    const cxg = (0.5 + 0.07 * Math.sin(time * 0.031)) * gw;
    const cyg = (0.46 + 0.06 * Math.cos(time * 0.027)) * gh;
    const radius = (0.06 + 0.4 * grow) * Math.min(gw, gh);
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        const ink = smooth((v[i] - 0.06) / 0.2);
        const d = Math.hypot(x - cxg, y - cyg);
        const m = smooth(1 - d / radius);
        const r = OFFWHITE[0] + (RED[0] - OFFWHITE[0]) * m;
        const g = OFFWHITE[1] + (RED[1] - OFFWHITE[1]) * m;
        const b = OFFWHITE[2] + (RED[2] - OFFWHITE[2]) * m;
        const o = i * 4;
        data[o] = BLACK[0] + (r - BLACK[0]) * ink;
        data[o + 1] = BLACK[1] + (g - BLACK[1]) * ink;
        data[o + 2] = BLACK[2] + (b - BLACK[2]) * ink;
        data[o + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  let owed = 0;
  function draw(ctx, size, dt, time) {
    owed += Math.min(dt, 0.1) * STEPS_PER_SECOND;
    while (owed >= 1) {
      step();
      owed -= 1;
      steps++;
    }
    paint(size, time);
    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 260,
    setup: setup,
    draw: draw,
  });
})();
