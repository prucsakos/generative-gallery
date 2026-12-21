// The Chart Keeper Counts the Pale Rings of the Sky and Marks One Red Meridian: a cellular automaton, read as an
// old star chart, in off white and one vivid red on near black. A cellular automaton is a row of cells, each
// on or off, that is rewritten again and again by one fixed rule: the new state of a cell depends only
// on its own state and its two neighbours' above it. Here the row is bent into a ring of 540 cells, and
// each new generation is drawn as a larger ring outside the last, so the automaton grows outward from the
// middle of the window like the circles of an astrolabe. The rule is Rule 110, whose triangles and
// drifting lanes are neither orderly nor random, and each ring is set down an arc at a time as the sky
// is counted. A narrow sector turns slowly through the rings, and its cells are the only red, so
// a single red meridian spirals out through the pale field. A degree scale and a few cross-marked stars
// frame the chart.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1530;
  const RULE = 110;
  const CELLS = 540; // cells in the ring
  const GENERATIONS = 320;
  const PER_SECOND = 3.4; // generations drawn each second
  const MERIDIAN = 11; // cells wide
  const DRIFT = 0.8; // cells the meridian moves round at each generation
  const OFF_WHITE = '238, 232, 216';
  const RED = '232, 18, 36';

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cx = 0;
  let cy = 0;
  let inner = 0;
  let step = 1;
  let row = null;
  let next = null;
  let generation = 0;
  let rings = null;
  let ringsCtx = null;
  let frame = null;
  let bg = null;
  let stars = [];

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return { canvas: canvas, ctx: c };
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    cx = w / 2;
    cy = h / 2;
    inner = Math.min(w, h) * 0.035;
    const outer = Math.hypot(w, h) * 0.5 + 6;
    step = (outer - inner) / GENERATIONS;
    row = new Uint8Array(CELLS);
    next = new Uint8Array(CELLS);
    for (let i = 0; i < CELLS; i++) row[i] = rng.next() < 0.3 ? 1 : 0;
    generation = 0;
    clock = 0;

    const l = layer(ctx, function () {});
    rings = l.canvas;
    ringsCtx = l.ctx;

    bg = layer(ctx, function (c) {
      c.fillStyle = '#040405';
      c.fillRect(0, 0, w, h);
    }).canvas;

    // A few stars, each a dot with a small cross, scattered through the chart.
    stars = [];
    for (let i = 0; i < 26; i++) {
      stars.push({ x: rng.range(0.04, 0.96) * w, y: rng.range(0.08, 0.96) * h, s: rng.range(0.8, 1.9) * unit });
    }

    // The frame: the degree scale and a few thin circles, drawn once.
    const R = Math.min(w, h) * 0.46;
    frame = layer(ctx, function (c) {
      c.strokeStyle = 'rgba(' + OFF_WHITE + ', 0.85)';
      c.lineWidth = Math.max(1, 1.2 * unit);
      c.beginPath();
      c.arc(cx, cy, R, 0, TAU);
      c.stroke();
      c.beginPath();
      c.arc(cx, cy, R + 16 * unit, 0, TAU);
      c.stroke();
      c.lineWidth = Math.max(0.8, 0.9 * unit);
      c.beginPath();
      for (let k = 0; k < 360; k++) {
        const a = (k / 360) * TAU;
        const len = k % 10 === 0 ? 16 * unit : k % 5 === 0 ? 10 * unit : 5 * unit;
        c.moveTo(cx + Math.cos(a) * (R + 16 * unit), cy + Math.sin(a) * (R + 16 * unit));
        c.lineTo(cx + Math.cos(a) * (R + 16 * unit - len), cy + Math.sin(a) * (R + 16 * unit - len));
      }
      c.stroke();
      // Small crosses for the stars.
      c.strokeStyle = 'rgba(' + OFF_WHITE + ', 0.75)';
      c.fillStyle = 'rgba(' + OFF_WHITE + ', 0.9)';
      for (const s of stars) {
        c.beginPath();
        c.arc(s.x, s.y, s.s, 0, TAU);
        c.fill();
        c.beginPath();
        c.moveTo(s.x - s.s * 4, s.y);
        c.lineTo(s.x + s.s * 4, s.y);
        c.moveTo(s.x, s.y - s.s * 4);
        c.lineTo(s.x, s.y + s.s * 4);
        c.stroke();
      }
      // The vignette keeps the far corners dark.
      const g = c.createRadialGradient(cx, cy, Math.min(w, h) * 0.5, cx, cy, Math.hypot(w, h) * 0.6);
      g.addColorStop(0, 'rgba(0, 0, 0, 0)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0.6)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }).canvas;
  }

  // Draws one generation as a ring, in runs of cells, the off-white runs first and then the meridian.
  function drawRing(g) {
    const r = inner + (g + 0.5) * step;
    const arc = TAU / CELLS;
    const centre = (g * DRIFT + 30) % CELLS;
    ringsCtx.lineWidth = step * 1.02;
    ringsCtx.lineCap = 'butt';

    const redAt = function (i) {
      let d = Math.abs(i - centre);
      d = Math.min(d, CELLS - d);
      return d <= MERIDIAN / 2;
    };

    ringsCtx.strokeStyle = 'rgba(' + OFF_WHITE + ', 0.8)';
    ringsCtx.beginPath();
    for (let i = 0; i < CELLS; i++) {
      if (!row[i] || redAt(i)) continue;
      ringsCtx.moveTo(cx + Math.cos(i * arc) * r, cy + Math.sin(i * arc) * r);
      ringsCtx.arc(cx, cy, r, i * arc, (i + 1) * arc + 0.002);
    }
    ringsCtx.stroke();

    // The meridian: dead cells faint red, live cells vivid red.
    for (let pass = 0; pass < 2; pass++) {
      ringsCtx.strokeStyle = pass === 0 ? 'rgba(' + RED + ', 0.28)' : 'rgba(' + RED + ', 1)';
      ringsCtx.beginPath();
      for (let i = 0; i < CELLS; i++) {
        if (!redAt(i) || (row[i] ? 1 : 0) !== pass) continue;
        ringsCtx.moveTo(cx + Math.cos(i * arc) * r, cy + Math.sin(i * arc) * r);
        ringsCtx.arc(cx, cy, r, i * arc, (i + 1) * arc + 0.002);
      }
      ringsCtx.stroke();
    }
  }

  function evolve() {
    for (let i = 0; i < CELLS; i++) {
      const l = row[(i + CELLS - 1) % CELLS];
      const c = row[i];
      const r = row[(i + 1) % CELLS];
      next[i] = (RULE >> ((l << 2) | (c << 1) | r)) & 1;
    }
    const t = row;
    row = next;
    next = t;
  }

  let clock = 0;

  function draw(ctx, size, dt, time) {
    clock = time;
    const due = Math.min(GENERATIONS, Math.floor(time * PER_SECOND) + 1);
    while (generation < due) {
      drawRing(generation);
      evolve();
      generation++;
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);
    ctx.drawImage(rings, 0, 0, size.width, size.height);
    ctx.drawImage(frame, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 170,
    // Every ring is down once the last generation is drawn; the chart rests a few seconds, then fades and restarts.
    done: function () {
      return clock > GENERATIONS / PER_SECOND + 14;
    },
    setup: setup,
    draw: draw,
  });
})();
