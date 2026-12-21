// The Frost Counts Its Silver Crystals Onto the Charcoal Pane: a cellular automaton, read as frost on a window,
// in charcoal with teal and pale silver. A cellular automaton is a grid of cells, each updated at every step
// by one fixed local rule. This one is Reiter's snowflake model, on a grid of hexagons. Every cell holds
// an amount of water vapour. A cell that is frozen, or touches a frozen cell, is "receptive": it keeps its
// vapour and freezes once it has enough. Every other cell lets its vapour spread evenly to its six neighbours.
// So vapour streams toward the crystal and is caught at its tips, which grow fastest, and a sixfold
// snowflake sprouts branches of its own accord, with no one telling it where. Six seeds are laid on the pane
// one after another, and their crystals reach out until they meet. Each frozen cell is painted once, in a
// colour set by how long since its crystal began: the old heart of a crystal is deep teal, and the
// newest tips are pale silver. The pane is a dark charcoal glass behind a thin cross of window frame.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 2112;
  const BETA = 0.42; // the vapour in the air at the start, and at the edge of the pane
  const ALPHA = 1.0; // how fast vapour spreads
  const GAMMA = 0.00012; // vapour added to a receptive cell at each step
  const STEPS_PER_SECOND = 16;
  const SEED_TIMES = [0, 5, 11, 18, 26, 35]; // seconds at which the six seeds are laid
  const AGE_SCALE = 55; // seconds a crystal takes to go from teal to silver

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cell = 3; // the spacing of the hexagons, in px
  let gw = 0;
  let gh = 0;
  let s = null;
  let u = null;
  let frozen = null;
  let owner = null; // which seed's crystal a frozen cell belongs to
  let rec = null;
  let nextS = null;
  let seedAt = []; // the time each seed was laid
  let seedCells = [];
  let seedsLaid = 0;
  let bg = null;
  let frost = null;
  let frostCtx = null;
  let frame = null;
  let stepClock = 0;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return { canvas: canvas, ctx: c };
  }

  // The six neighbours of a cell on a hexagonal grid whose odd rows are shifted half a cell right.
  const NB_EVEN = [[-1, 0], [1, 0], [-1, -1], [0, -1], [-1, 1], [0, 1]];
  const NB_ODD = [[-1, 0], [1, 0], [0, -1], [1, -1], [0, 1], [1, 1]];

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    cell = Math.max(2.8, Math.min(w, h) / 190);
    gw = Math.ceil(w / cell) + 3;
    gh = Math.ceil(h / (cell * 0.866)) + 3;
    s = new Float32Array(gw * gh).fill(BETA);
    u = new Float32Array(gw * gh);
    nextS = new Float32Array(gw * gh);
    rec = new Uint8Array(gw * gh);
    frozen = new Uint8Array(gw * gh);
    owner = new Int8Array(gw * gh).fill(-1);
    seedAt = [];
    seedCells = [];
    seedsLaid = 0;
    stepClock = 0;
    clock = 0;
    lastFreeze = 0;

    // Six seeds, one in each part of a loose three by two grid, kept clear of the edges.
    for (let k = 0; k < SEED_TIMES.length; k++) {
      const col = k % 3;
      const row = Math.floor(k / 3);
      const i = Math.round(((col + 0.5) / 3 + rng.range(-0.08, 0.08)) * gw);
      const j = Math.round(((row + 0.5) / 2 + rng.range(-0.1, 0.1)) * gh);
      seedCells.push([Math.max(8, Math.min(gw - 9, i)), Math.max(8, Math.min(gh - 9, j))]);
    }

    bg = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#171c1f');
      g.addColorStop(0.55, '#0f1316');
      g.addColorStop(1, '#090c0e');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    }).canvas;

    const f = layer(ctx, function () {});
    frost = f.canvas;
    frostCtx = f.ctx;

    // The window frame: a thin cross, with a lit edge, drawn over the frost.
    frame = layer(ctx, function (c) {
      const bar = Math.max(6, Math.min(w, h) * 0.014);
      c.fillStyle = '#0a0d0f';
      c.fillRect(w / 2 - bar / 2, 0, bar, h);
      c.fillRect(0, h / 2 - bar / 2, w, bar);
      c.fillStyle = 'rgba(190, 208, 214, 0.16)';
      c.fillRect(w / 2 - bar / 2, 0, Math.max(1, unit), h);
      c.fillRect(0, h / 2 - bar / 2, w, Math.max(1, unit));
    }).canvas;
  }

  function layOutSeed(k, time) {
    const i = seedCells[k][0];
    const j = seedCells[k][1];
    const idx = j * gw + i;
    s[idx] = 1;
    frozen[idx] = 1;
    owner[idx] = k;
    seedAt[k] = time;
    paintCell(i, j, k, time);
  }

  function pos(i, j) {
    return [(i + (j & 1) * 0.5 + 0.5) * cell - cell * 1.5, (j * 0.866 + 0.5) * cell - cell * 1.3];
  }

  // The colour of a cell by the age of its crystal: deep teal at the heart, pale silver at the tips.
  function colourFor(age) {
    const t = Math.max(0, Math.min(1, age / AGE_SCALE));
    const stops = [
      [20, 78, 86],
      [48, 148, 150],
      [150, 204, 206],
      [226, 236, 238],
    ];
    const p = t * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(p));
    const f = p - i;
    const a = stops[i];
    const b = stops[i + 1];
    return 'rgb(' + ((a[0] + (b[0] - a[0]) * f) | 0) + ',' + ((a[1] + (b[1] - a[1]) * f) | 0) + ',' + ((a[2] + (b[2] - a[2]) * f) | 0) + ')';
  }

  const batchCells = [];

  function paintCell(i, j, k, time) {
    const p = pos(i, j);
    batchCells.push(p[0], p[1], k);
  }

  function flush(time) {
    if (!batchCells.length) return;
    // Cells that froze in the same step share a crystal's age, so they are painted one colour at a time.
    const groups = {};
    for (let n = 0; n < batchCells.length; n += 3) {
      const k = batchCells[n + 2];
      (groups[k] = groups[k] || []).push(batchCells[n], batchCells[n + 1]);
    }
    for (const key in groups) {
      const k = Number(key);
      frostCtx.fillStyle = colourFor(time - seedAt[k]);
      frostCtx.beginPath();
      const g = groups[key];
      for (let n = 0; n < g.length; n += 2) {
        frostCtx.moveTo(g[n] + cell * 0.62, g[n + 1]);
        frostCtx.arc(g[n], g[n + 1], cell * 0.62, 0, TAU);
      }
      frostCtx.fill();
    }
    batchCells.length = 0;
  }

  // One step of the model.
  function step(time) {
    // Which cells are receptive, and how much vapour is free to spread.
    for (let j = 1; j < gh - 1; j++) {
      const nb = j & 1 ? NB_ODD : NB_EVEN;
      for (let i = 1; i < gw - 1; i++) {
        const idx = j * gw + i;
        let r = s[idx] >= 1;
        if (!r) {
          for (let n = 0; n < 6; n++) {
            if (s[(j + nb[n][1]) * gw + i + nb[n][0]] >= 1) {
              r = true;
              break;
            }
          }
        }
        rec[idx] = r ? 1 : 0;
        u[idx] = r ? 0 : s[idx];
      }
    }
    // Spread the free vapour, keep the rest, and add a little to the receptive cells.
    for (let j = 1; j < gh - 1; j++) {
      const nb = j & 1 ? NB_ODD : NB_EVEN;
      for (let i = 1; i < gw - 1; i++) {
        const idx = j * gw + i;
        let sum = 0;
        for (let n = 0; n < 6; n++) sum += u[(j + nb[n][1]) * gw + i + nb[n][0]];
        let value;
        if (rec[idx]) value = s[idx] + GAMMA;
        else value = u[idx];
        value += (ALPHA / 2) * (sum / 6 - u[idx]);
        nextS[idx] = value;
      }
    }
    // The edge of the pane stays at the vapour of the air.
    for (let j = 1; j < gh - 1; j++) {
      const nb = j & 1 ? NB_ODD : NB_EVEN;
      for (let i = 1; i < gw - 1; i++) {
        const idx = j * gw + i;
        s[idx] = nextS[idx];
        if (!frozen[idx] && s[idx] >= 1) {
          frozen[idx] = 1;
          // It belongs to the same crystal as a frozen neighbour.
          let o = -1;
          for (let n = 0; n < 6; n++) {
            const q = (j + nb[n][1]) * gw + i + nb[n][0];
            if (frozen[q] && owner[q] >= 0) {
              o = owner[q];
              break;
            }
          }
          owner[idx] = o >= 0 ? o : 0;
          paintCell(i, j, owner[idx], time);
        }
      }
    }
  }

  let clock = 0;
  let lastFreeze = 0; // the time a cell last froze

  function draw(ctx, size, dt, time) {
    clock = time;
    const before = batchCells.length;
    while (seedsLaid < SEED_TIMES.length && time >= SEED_TIMES[seedsLaid]) {
      layOutSeed(seedsLaid, time);
      seedsLaid++;
    }
    stepClock += Math.min(dt, 0.1) * STEPS_PER_SECOND;
    let steps = Math.floor(stepClock);
    stepClock -= steps;
    while (steps-- > 0) step(time);
    if (batchCells.length > before) lastFreeze = time;
    flush(time);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);
    ctx.drawImage(frost, 0, 0, size.width, size.height);
    ctx.drawImage(frame, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 230,
    // Once all six seeds are down and no cell has frozen for ten seconds, the frost has stopped growing:
    // the pane rests a moment, then fades and restarts.
    done: function () {
      return seedsLaid >= SEED_TIMES.length && clock - lastFreeze > 10;
    },
    setup: setup,
    draw: draw,
  });
})();
