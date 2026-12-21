// The Storm Gathers Its Ivory Veins Across the Indigo Sky One Cell at a Time: a reaction diffusion simulation,
// read as a storm gathering, in ivory lines on deep indigo. Reaction diffusion is a pair of chemicals spread
// over a grid: one, V, feeds on the other, U, and makes more of itself, while both drift to their neighbours at
// different speeds. In the Gray-Scott version used here, how fast U is fed in and V is removed decides the
// pattern, from separate spots, through spreading worms and coral, to a tight maze. Here that feed rate is
// raised slowly over two minutes, so the pattern gathers like weather: it begins as a few lonely ivory spots in
// a dark sky, which swell and divide, then stretch into veins that branch, join and crowd until a restless
// web of lines fills the window. New seeds of V fall in from time to time, so fresh cells keep forming at the
// edges of the calm. Ivory is where V is thick, indigo where it is absent.
(function () {
  'use strict';

  const DEFAULT_SEED = 1414;
  const BUDGET = 64000; // cells in the grid
  const STEPS = 9; // simulation steps per frame
  const DU = 1.0;
  const DV = 0.5;
  const K = 0.0625;
  const F_START = 0.029;
  const F_END = 0.056;
  const BUILD = 130; // seconds to go from spots to veins
  const SEEDINGS = [0, 0, 0, 0, 0, 0, 6, 12, 20, 30, 42, 56, 72];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let gw = 0;
  let gh = 0;
  let u = null;
  let v = null;
  let u2 = null;
  let v2 = null;
  let image = null;
  let offscreen = null;
  let offCtx = null;
  let bg = null;
  let seeded = 0;
  let lastF = -1;
  let fMap = null;
  let clock = 0;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function dropSeed() {
    const cx = 4 + Math.floor(rng.next() * (gw - 8));
    const cy = 4 + Math.floor(rng.next() * (gh - 8));
    for (let y = -2; y <= 2; y++) {
      for (let x = -2; x <= 2; x++) {
        const i = (cy + y) * gw + (cx + x);
        u[i] = 0.5;
        v[i] = 0.25;
      }
    }
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    const grid = Gallery.gridForBudget(BUDGET, size, 24);
    gw = grid.width;
    gh = grid.height;
    const n = gw * gh;
    u = new Float32Array(n).fill(1);
    v = new Float32Array(n);
    u2 = new Float32Array(n);
    v2 = new Float32Array(n);
    fMap = new Float32Array(n);
    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;
    seeded = 0;
    lastF = -1;
    for (let k = 0; k < 9; k++) dropSeed();
    bg = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      g.addColorStop(0, 'rgba(0, 0, 0, 0)');
      g.addColorStop(1, 'rgba(4, 3, 24, 0.6)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
  }

  function updateFeed(time) {
    const base = F_START + (F_END - F_START) * Math.min(1, time / BUILD);
    // A slow, broad swell in the feed rate, as pressure rolls across a sky.
    const ex = 0.5 + 0.3 * Math.sin(time * 0.03);
    const ey = 0.5 + 0.25 * Math.sin(time * 0.021 + 1);
    for (let y = 0; y < gh; y++) {
      const dy = y / gh - ey;
      for (let x = 0; x < gw; x++) {
        const dx = x / gw - ex;
        fMap[y * gw + x] = base + 0.004 * Math.exp(-(dx * dx + dy * dy) * 8) - 0.0015;
      }
    }
  }

  function stepOnce() {
    for (let y = 1; y < gh - 1; y++) {
      for (let x = 1; x < gw - 1; x++) {
        const i = y * gw + x;
        const uc = u[i];
        const vc = v[i];
        const lu = 0.2 * (u[i - 1] + u[i + 1] + u[i - gw] + u[i + gw]) + 0.05 * (u[i - gw - 1] + u[i - gw + 1] + u[i + gw - 1] + u[i + gw + 1]) - uc;
        const lv = 0.2 * (v[i - 1] + v[i + 1] + v[i - gw] + v[i + gw]) + 0.05 * (v[i - gw - 1] + v[i - gw + 1] + v[i + gw - 1] + v[i + gw + 1]) - vc;
        const uvv = uc * vc * vc;
        u2[i] = uc + DU * lu - uvv + fMap[i] * (1 - uc);
        v2[i] = vc + DV * lv + uvv - (fMap[i] + K) * vc;
      }
    }
    // Edges copy their neighbours, so nothing is lost at the border.
    for (let x = 0; x < gw; x++) {
      u2[x] = u2[x + gw]; v2[x] = v2[x + gw];
      u2[(gh - 1) * gw + x] = u2[(gh - 2) * gw + x]; v2[(gh - 1) * gw + x] = v2[(gh - 2) * gw + x];
    }
    for (let y = 0; y < gh; y++) {
      u2[y * gw] = u2[y * gw + 1]; v2[y * gw] = v2[y * gw + 1];
      u2[y * gw + gw - 1] = u2[y * gw + gw - 2]; v2[y * gw + gw - 1] = v2[y * gw + gw - 2];
    }
    let t = u; u = u2; u2 = t;
    t = v; v = v2; v2 = t;
  }

  function draw(ctx, size, dt, time) {
    clock = time;
    // New seeds fall in at set times.
    while (seeded < SEEDINGS.length && time >= SEEDINGS[seeded] * 1.0 && SEEDINGS[seeded] > 0) {
      dropSeed();
      seeded++;
    }
    if (seeded < 6) seeded = 6;
    const f = Math.floor(time);
    if (f !== lastF) { updateFeed(time); lastF = f; }
    for (let s = 0; s < STEPS; s++) stepOnce();

    const d = image.data;
    for (let i = 0, o = 0; i < gw * gh; i++, o += 4) {
      let t = (v[i] - 0.08) / 0.2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      t = t * t * (3 - 2 * t);
      d[o] = 16 + 224 * t;
      d[o + 1] = 14 + 216 * t;
      d[o + 2] = 62 + 152 * t;
      d[o + 3] = 255;
    }
    offCtx.putImageData(image, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(offscreen, 0, 0, size.width, size.height);
    ctx.drawImage(bg, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 210,
    // The veins have filled the window by the end of the build; hold them briefly, then fade and restart.
    done: function () {
      return clock > BUILD + 30;
    },
    setup: setup,
    draw: draw,
  });
})();
