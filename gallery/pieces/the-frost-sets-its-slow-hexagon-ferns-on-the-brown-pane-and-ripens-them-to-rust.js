// The Frost Sets Its Slow Hexagon Ferns on the Brown Pane and Ripens Them to Rust: a cellular automaton, read as frost on a
// window, in warm earth tones. A cellular automaton is a grid of cells that each follow one small rule about their
// neighbours, so that large patterns grow from nothing but that rule. This one is a model of how a snowflake grows
// (Reiter's): the cells sit on a hexagonal grid, each holding some water vapour. A cell beside ice cannot pass its
// vapour on, so it holds it, and when it holds enough it freezes, while cells away from the ice let their vapour spread to
// their neighbours. Ice therefore grows fastest where vapour can reach it, at the tips, and puts out side branches, and
// six-sided ferns spread from every seed. Seeds are dropped across the pane one by one, so the ferns grow into
// each other and fill it. New ice is pale sand, and as it ages it deepens through ochre and terracotta to rust and umber,
// on a dark brown pane.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 8686;
  const CELL = 4.1; // distance between neighbouring cells, in pixels at the base size
  const ALPHA = 1.0; // how fast the vapour spreads
  const BETA = 0.4; // the vapour everywhere to begin with
  const GAMMA = 0.001; // vapour that every cell beside ice adds
  const STEPS_PER_SECOND = 16;
  const SEED_EVERY = 5.5; // seconds between new seeds
  const SEED_COUNT = 16;
  const AGE = 1100; // steps over which the ice ages from pale sand to umber
  const ROW = 0.8660254; // the height of a row of hexagonal cells, as a share of the distance between neighbours

  // Ice colour by age: new sand, ochre, terracotta, rust, umber.
  const STOPS = [
    [252, 238, 208],
    [230, 176, 92],
    [196, 106, 58],
    [136, 62, 38],
    [74, 38, 28],
  ];
  const RAMP = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = (i / 255) * (STOPS.length - 1);
    const k = Math.min(STOPS.length - 2, Math.floor(t));
    const f = t - k;
    const e = f * f * (3 - 2 * f);
    for (let c = 0; c < 3; c++) RAMP[i * 3 + c] = STOPS[k][c] + (STOPS[k + 1][c] - STOPS[k][c]) * e;
  }

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let c = CELL;
  let gw = 0;
  let gh = 0;
  let s = null; // vapour or ice in each cell; 1 or more is ice
  let s2 = null;
  let uu = null;
  let vv = null;
  let born = null; // the step at which each cell froze
  let tick = 0;
  let stepDebt = 0;
  let seeded = 0;
  let nextSeedAt = 0;
  let frozen = 0;
  let image = null;
  let offscreen = null;
  let offCtx = null;
  let veil = null;
  let clock = 0;
  let tx = 0;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    const unit = Math.max(0.8, Math.min(w, h) / 800);
    c = CELL * unit;
    gh = Math.ceil(h / (ROW * c)) + 2;
    gw = Math.ceil(w / c + gh / 2) + 2;
    tx = -0.5 * c * gh;
    s = new Float32Array(gw * gh).fill(BETA);
    s2 = new Float32Array(gw * gh);
    uu = new Float32Array(gw * gh);
    vv = new Float32Array(gw * gh);
    born = new Int32Array(gw * gh).fill(-1);
    tick = 0;
    stepDebt = 0;
    seeded = 0;
    nextSeedAt = 0;
    frozen = 0;
    clock = 0;
    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;
    const cv = document.createElement('canvas');
    cv.width = ctx.canvas.width;
    cv.height = ctx.canvas.height;
    const vc = cv.getContext('2d');
    vc.setTransform(ctx.getTransform());
    const g = vc.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(10, 5, 3, 0)');
    g.addColorStop(1, 'rgba(10, 5, 3, 0.6)');
    vc.fillStyle = g;
    vc.fillRect(0, 0, w, h);
    veil = cv;
  }

  // Puts a seed of ice at a point of the window.
  function plant(px, py) {
    const y = Math.round(py / (ROW * c));
    const x = Math.round(px / c - tx / c - y / 2);
    if (x < 1 || x >= gw - 1 || y < 1 || y >= gh - 1) return;
    const i = y * gw + x;
    if (s[i] >= 1) return;
    s[i] = 1;
    born[i] = tick;
    frozen++;
  }

  // The six neighbours of a cell in axial coordinates: (1,0), (-1,0), (0,1), (0,-1), (1,-1), (-1,1).
  function step() {
    // Cells that are ice, or touch ice, are receptive: they hold their vapour. The rest let it spread.
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        let rec = s[i] >= 1;
        if (!rec) {
          if (x + 1 < gw && s[i + 1] >= 1) rec = true;
          else if (x > 0 && s[i - 1] >= 1) rec = true;
          else if (y + 1 < gh && s[i + gw] >= 1) rec = true;
          else if (y > 0 && s[i - gw] >= 1) rec = true;
          else if (y > 0 && x + 1 < gw && s[i - gw + 1] >= 1) rec = true;
          else if (y + 1 < gh && x > 0 && s[i + gw - 1] >= 1) rec = true;
        }
        if (rec) { vv[i] = s[i] + GAMMA; uu[i] = 0; }
        else { vv[i] = 0; uu[i] = s[i]; }
      }
    }
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        const here = uu[i];
        let sum = 0;
        // A missing neighbour at the edge of the grid counts as the cell itself, so nothing leaks out.
        sum += x + 1 < gw ? uu[i + 1] : here;
        sum += x > 0 ? uu[i - 1] : here;
        sum += y + 1 < gh ? uu[i + gw] : here;
        sum += y > 0 ? uu[i - gw] : here;
        sum += y > 0 && x + 1 < gw ? uu[i - gw + 1] : here;
        sum += y + 1 < gh && x > 0 ? uu[i + gw - 1] : here;
        const v = vv[i] + here + (ALPHA / 2) * (sum / 6 - here);
        s2[i] = v;
        if (v >= 1 && born[i] < 0) { born[i] = tick; frozen++; }
      }
    }
    const t = s; s = s2; s2 = t;
    tick++;
  }

  function draw(ctx, size, dt, time) {
    clock = time;
    // Seeds are dropped across the pane, one every few seconds.
    while (seeded < SEED_COUNT && time >= nextSeedAt) {
      plant(rng.range(0.04, 0.96) * w, rng.range(0.06, 0.94) * h);
      seeded++;
      nextSeedAt = time + SEED_EVERY * rng.range(0.7, 1.3);
    }
    stepDebt += STEPS_PER_SECOND * Math.min(dt, 0.05);
    while (stepDebt >= 1) { stepDebt -= 1; step(); }

    const d = image.data;
    const n = gw * gh;
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      if (born[i] >= 0) {
        const a = Math.min(1, (tick - born[i]) / AGE);
        const idx = (a * 255) | 0;
        d[o] = RAMP[idx * 3];
        d[o + 1] = RAMP[idx * 3 + 1];
        d[o + 2] = RAMP[idx * 3 + 2];
      } else {
        // The pane: dark brown, a little warmer where vapour is still thick.
        let m = (s[i] - 0.2) / 0.6;
        m = m < 0 ? 0 : m > 1 ? 1 : m;
        d[o] = 24 + 24 * m;
        d[o + 1] = 15 + 14 * m;
        d[o + 2] = 11 + 9 * m;
      }
      d[o + 3] = 255;
    }
    offCtx.putImageData(image, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#18100c';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // The grid is laid out in skewed coordinates; this transform turns each row into a row of hexagonal cells.
    ctx.save();
    ctx.setTransform(ctx.getTransform().a * c, 0, ctx.getTransform().a * 0.5 * c, ctx.getTransform().a * ROW * c, ctx.getTransform().a * tx, 0);
    ctx.drawImage(offscreen, 0, 0);
    ctx.restore();
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 220,
    setup: setup,
    draw: draw,
    done: function () { return seeded >= SEED_COUNT && frozen > 0.9 * gw * gh * 0.74 && clock > 40; },
  });
})();
