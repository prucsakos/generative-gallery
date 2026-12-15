// The Window Keeps One Red Ember Under Its Slow Frost: a cellular automaton, read as frost
// growing on a cold black windowpane. Reiter's snowflake automaton runs on a hexagonal grid.
// Each cell holds an amount of water. A cell is frozen when it holds 1 or more. A cell that is
// frozen, or touches a frozen cell, keeps its water and takes on a little more; every other cell
// shares its water evenly with its six neighbours. So vapour drifts toward the ice and sticks to
// it, and the ice grows into branching, six-armed ferns. Many crystals start at different
// moments along the edges and across the glass and grow until they meet. One crystal is red.
//
// Palette: black glass, white ice, a single red. Slow: a pane takes about a minute and a half
// to fill, and then the frost fades and the glass starts again.
(function () {
  'use strict';

  const DEFAULT_SEED = 3301;
  const CELL_BUDGET = 95000;
  const THUMB_BUDGET = 30000;
  const ROW = 0.8660254; // a hexagonal row is this tall, against a cell width of 1
  const ALPHA = 1.0; // how fast vapour spreads
  const BETA = 0.38; // vapour the glass starts with
  const GAMMA = 0.00004; // water the frozen edge takes from the air each step
  const STEPS_PER_FRAME = 1;
  const STAGGER_STEPS = 1000; // new crystals start up to this many steps in
  const PRE_ROLL = 120;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const thumb = document.documentElement.classList.contains('is-thumb');

  let gw = 0;
  let gh = 0;
  let cur, next, rec, lab;
  let seeds = [];
  let stepNo = 0;
  let offscreen, offscreenCtx, image;
  let evenOff, oddOff;
  let unit = 1;

  function setup(ctx, size) {
    const budget = thumb ? THUMB_BUDGET : CELL_BUDGET;
    const cell = Math.sqrt((size.width * size.height) / (budget * ROW));
    gw = Math.ceil(size.width / cell) + 1;
    gh = Math.ceil(size.height / (cell * ROW)) + 1;
    unit = Math.min(1.5, Math.max(0.7, Math.min(size.width, size.height) / 900));
    const n = gw * gh;
    cur = new Float32Array(n).fill(BETA);
    next = new Float32Array(n);
    rec = new Uint8Array(n);
    lab = new Uint8Array(n);
    evenOff = [-1, 1, -gw - 1, -gw, gw - 1, gw];
    oddOff = [-1, 1, -gw, -gw + 1, gw, gw + 1];

    // Where crystals start: ring the edges, scatter a few over the glass, one of them red.
    const rng = Gallery.createRandom(seed);
    seeds = [];
    const edge = Math.max(3, Math.round(gw * 0.012));
    const perSide = thumb ? 3 : Math.max(3, Math.round(gw / 70));
    const place = function (x, y, when, label) {
      seeds.push({ i: Math.round(y) * gw + Math.round(x), when: when, label: label, done: false });
    };
    for (let k = 0; k < perSide; k++) {
      place(rng.range(0.06, 0.94) * gw, edge, rng.range(0, STAGGER_STEPS), 2);
      place(rng.range(0.06, 0.94) * gw, gh - 1 - edge, rng.range(0, STAGGER_STEPS), 2);
    }
    const sides = Math.max(2, Math.round(perSide * 0.6));
    for (let k = 0; k < sides; k++) {
      place(edge, rng.range(0.08, 0.92) * gh, rng.range(0, STAGGER_STEPS), 2);
      place(gw - 1 - edge, rng.range(0.08, 0.92) * gh, rng.range(0, STAGGER_STEPS), 2);
    }
    const inner = thumb ? 2 : 5;
    for (let k = 0; k < inner; k++) {
      place(rng.range(0.15, 0.85) * gw, rng.range(0.15, 0.85) * gh, rng.range(0, STAGGER_STEPS), 2);
    }
    // The red crystal: one nucleus a little off-centre, and the first to start.
    place(rng.range(0.55, 0.72) * gw, rng.range(0.38, 0.55) * gh, 0, 1);

    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;

    stepNo = 0;
    for (let s = 0; s < PRE_ROLL; s++) step();
  }

  function activateSeeds() {
    for (const s of seeds) {
      if (!s.done && stepNo >= s.when) {
        s.done = true;
        cur[s.i] = 1;
        lab[s.i] = s.label;
      }
    }
  }

  function step() {
    activateSeeds();
    stepNo++;
    const W = gw;
    const H = gh;
    const a2 = ALPHA / 2;

    // Which cells are receptive (frozen, or next to frozen), and the water that stays put.
    for (let y = 1; y < H - 1; y++) {
      const off = y & 1 ? oddOff : evenOff;
      const row = y * W;
      for (let x = 1; x < W - 1; x++) {
        const i = row + x;
        let r = cur[i] >= 1;
        if (!r) {
          for (let k = 0; k < 6; k++) {
            if (cur[i + off[k]] >= 1) {
              r = true;
              break;
            }
          }
        }
        rec[i] = r ? 1 : 0;
      }
    }

    // Spread the non-receptive water; receptive cells keep theirs and gain GAMMA.
    for (let y = 1; y < H - 1; y++) {
      const off = y & 1 ? oddOff : evenOff;
      const row = y * W;
      for (let x = 1; x < W - 1; x++) {
        const i = row + x;
        let sum = 0;
        for (let k = 0; k < 6; k++) {
          const j = i + off[k];
          sum += rec[j] ? 0 : cur[j];
        }
        const own = rec[i] ? 0 : cur[i];
        let v = (rec[i] ? cur[i] + GAMMA : 0) + own + a2 * (sum / 6 - own);
        next[i] = v;
        if (v >= 1 && lab[i] === 0) {
          for (let k = 0; k < 6; k++) {
            const l = lab[i + off[k]];
            if (l) {
              lab[i] = l;
              break;
            }
          }
        }
      }
    }
    // The pane's border holds the background vapour.
    for (let x = 0; x < W; x++) {
      next[x] = BETA;
      next[(H - 1) * W + x] = BETA;
    }
    for (let y = 0; y < H; y++) {
      next[y * W] = BETA;
      next[y * W + W - 1] = BETA;
    }
    const swap = cur;
    cur = next;
    next = swap;
  }

  function paint() {
    const data = image.data;
    const n = gw * gh;
    for (let i = 0; i < n; i++) {
      const s = cur[i];
      const o = i * 4;
      let r;
      let g;
      let b;
      if (s >= 1) {
        const t = Math.min(1, 0.8 + 0.2 * (s - 1));
        if (lab[i] === 1) {
          r = 214 * t + 26 * (1 - t);
          g = 28 * t;
          b = 30 * t;
        } else {
          r = g = b = 242 * t + 10;
        }
      } else {
        // Vapour: a faint cold glow close to the ice.
        const h = Math.max(0, (s - BETA) / (1 - BETA));
        const v = h * h * 70;
        r = g = b = 7 + v;
      }
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = 255;
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  // The window itself: a dark vignette and, very faintly, the cross of the sash.
  function drawGlass(ctx, size) {
    const w = size.width;
    const h = size.height;
    const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    v.addColorStop(0, 'rgba(0, 0, 0, 0)');
    v.addColorStop(1, 'rgba(0, 0, 0, 0.6)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
    const bar = Math.max(6, Math.min(w, h) * 0.012);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(w / 2 - bar / 2, 0, bar, h);
    ctx.fillRect(0, h / 2 - bar / 2, w, bar);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.fillRect(w / 2 + bar / 2, 0, 1, h);
    ctx.fillRect(0, h / 2 + bar / 2, w, 1);
  }

  function draw(ctx, size) {
    for (let s = 0; s < STEPS_PER_FRAME; s++) step();
    paint();
    Gallery.drawStretched(ctx, offscreen, size, true);
    drawGlass(ctx, size);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 120, // seconds before the frost fades and the glass starts again
    setup: setup,
    draw: draw,
  });
})();
