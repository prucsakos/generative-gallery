// The Lichen Burns Its Copper Rims Into the Plum Stone: a reaction diffusion simulation, read as
// moss and lichen on stone, in burgundy and plum with brushed copper. Two chemicals, U and V, spread
// over a grid: U is fed in steadily, V eats U and turns it into more V, and V is slowly removed
// (the Gray-Scott model). Seeded in a few small patches, V spreads as colonies that grow outward,
// swell into rounded crusts, divide, and press against one another, as lichen does on a rock. The
// grid is lit from the upper left, so the crusts stand up from the stone: burgundy in the hollows,
// brushed copper on the raised rims, with fine horizontal brush lines through the metal. The stone
// itself is dark plum with a fine grain. The simulation runs at a fixed slow rate, so growth is gradual.
(function () {
  'use strict';

  const DEFAULT_SEED = 3535;
  const CELLS = 52000; // grid cells, in the shape of the window
  const STEPS_PER_SECOND = 70; // simulation steps per second, at any refresh rate
  const DU = 1.0;
  const DV = 0.5;
  const FEED = 0.0375;
  const KILL = 0.0625;
  const COLONIES = 26;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let gw = 0;
  let gh = 0;
  let u = null;
  let v = null;
  let u2 = null;
  let v2 = null;
  let feed = null;
  let grain = null;
  let brush = null;
  let xm = null;
  let xp = null;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let owed = 0;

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
    grain = new Float32Array(n);
    brush = new Float32Array(gh);
    xm = new Int32Array(gw);
    xp = new Int32Array(gw);
    for (let x = 0; x < gw; x++) {
      xm[x] = (x + gw - 1) % gw;
      xp[x] = (x + 1) % gw;
    }
    const p1 = rng.range(0, 6.28);
    const p2 = rng.range(0, 6.28);
    for (let y = 0; y < gh; y++) {
      brush[y] = rng.next();
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        // The feed rate wanders slowly over the stone: some places grow round crusts, others fingers.
        feed[i] = FEED + 0.004 * Math.sin((x / gw) * 7 + p1) * Math.sin((y / gh) * 6 + p2);
        grain[i] = rng.next();
      }
    }
    for (let k = 0; k < COLONIES; k++) {
      const sx = Math.floor(rng.range(0.04, 0.96) * gw);
      const sy = Math.floor(rng.range(0.04, 0.96) * gh);
      const r = 2 + Math.floor(rng.next() * 2);
      for (let y = -r; y <= r; y++) {
        for (let x = -r; x <= r; x++) {
          if (x * x + y * y > r * r) continue;
          const i = ((sy + y + gh) % gh) * gw + ((sx + x + gw) % gw);
          u[i] = 0.5;
          v[i] = 0.25;
        }
      }
    }
    owed = 0;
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
        // 0.2 is the size of one diffusion step; it keeps the update stable.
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

  function paint() {
    const data = image.data;
    for (let y = 0; y < gh; y++) {
      const row = y * gw;
      const up = ((y + gh - 1) % gh) * gw;
      const down = ((y + 1) % gh) * gw;
      for (let x = 0; x < gw; x++) {
        const i = row + x;
        const b = v[i];
        // The stone: dark plum, with a fine grain.
        const gr = grain[i];
        let r = 30 + 14 * gr;
        let g = 15 + 7 * gr;
        let bl = 30 + 12 * gr;

        const cover = smooth((b - 0.04) / 0.1);
        if (cover > 0) {
          // The height of the crust is V; its slope, lit from the upper left, makes the relief.
          const sx = v[row + xp[x]] - v[row + xm[x]];
          const sy = v[down + x] - v[up + x];
          const lit = -(sx + sy) * 6; // positive on slopes that face the light
          // Burgundy where the crust is low, brushed copper toward its raised rim.
          // Copper shows only on the rims that face the light; the rest of the crust stays burgundy.
          const hi = smooth(lit * 0.9 + (b - 0.2) * 1.2);
          const streak = 0.9 + 0.18 * brush[y] + 0.1 * (grain[i] - 0.5);
          const shade = Math.max(0.55, Math.min(1.35, 0.9 + lit * 0.8)) * streak;
          const cr = (128 + (206 - 128) * hi) * shade;
          const cg = (26 + (122 - 26) * hi) * shade;
          const cb = (52 + (76 - 52) * hi) * shade;
          r += (cr - r) * cover;
          g += (cg - g) * cover;
          bl += (cb - bl) * cover;
        }
        const o = i * 4;
        data[o] = r > 255 ? 255 : r;
        data[o + 1] = g > 255 ? 255 : g;
        data[o + 2] = bl > 255 ? 255 : bl;
        data[o + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  function draw(ctx, size, dt) {
    owed += Math.min(dt, 0.1) * STEPS_PER_SECOND;
    while (owed >= 1) {
      step();
      owed -= 1;
    }
    paint();
    Gallery.drawStretched(ctx, offscreen, size, true);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 280,
    setup: setup,
    draw: draw,
  });
})();
