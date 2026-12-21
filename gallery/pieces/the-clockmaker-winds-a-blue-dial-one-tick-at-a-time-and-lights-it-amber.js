// The Clockmaker Winds a Blue Dial One Tick at a Time and Lights It Amber: a cellular automaton, read as a
// clockmaker at work, in deep blues with one warm accent. A cellular automaton is a row of cells, each on or
// off, that is rewritten all at once by a fixed rule: each new cell depends only on the old cell and its two
// neighbours. Here the row is bent into a ring of 240 cells and the rule is Wolfram's rule 30, and every tick of
// an escapement a new ring is laid just outside the last, so the history of the automaton grows outward like
// the rings of a dial. The cells are blues that go from pale steel near the hub to deep navy at the rim. An amber
// hand sweeps one turn for every ring it lights, and the newest ring is warm amber that cools slowly into
// blue as the dial fills the window. Fine minute ticks mark the rim.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3030;
  const CELLS = 240;
  const RINGS = 96;
  const PER_SECOND = 1.15; // rings laid each second
  const HOLD = 12;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cx = 0;
  let cy = 0;
  let r0 = 0;
  let dr = 1;
  let bg = null;
  let dial = null;
  let dialCtx = null;
  let row = new Uint8Array(CELLS);
  let laid = 0;
  let clock = 0;
  let lastLaidAt = 0;
  const history = [];

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function blue(i) {
    const u = i / RINGS;
    return [Math.round(150 - 118 * u), Math.round(190 - 138 * u), Math.round(232 - 92 * u)];
  }

  function paintRing(c, index, cells, rgb, alpha) {
    const r = r0 + index * dr;
    c.strokeStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha + ')';
    c.lineWidth = dr * 0.86;
    c.beginPath();
    let s = 0;
    while (s < CELLS) {
      if (!cells[s]) { s++; continue; }
      let e = s;
      while (e + 1 < CELLS && cells[e + 1]) e++;
      const a0 = (s / CELLS) * TAU - Math.PI / 2;
      const a1 = ((e + 1) / CELLS) * TAU - Math.PI / 2 - 0.004;
      c.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
      c.arc(cx, cy, r, a0, a1);
      s = e + 1;
    }
    c.stroke();
  }

  function nextRow() {
    const out = new Uint8Array(CELLS);
    for (let i = 0; i < CELLS; i++) {
      const l = row[(i + CELLS - 1) % CELLS];
      const m = row[i];
      const r = row[(i + 1) % CELLS];
      out[i] = (30 >> ((l << 2) | (m << 1) | r)) & 1;
    }
    row = out;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    cx = w / 2;
    cy = h / 2;
    r0 = 26 * unit;
    dr = (Math.hypot(w, h) * 0.5 - r0) / RINGS;
    clock = 0;
    laid = 0;
    lastLaidAt = 0;
    history.length = 0;
    row = new Uint8Array(CELLS);
    row[Math.floor(rng.range(0, CELLS))] = 1;
    for (let k = 0; k < 3; k++) row[Math.floor(rng.range(0, CELLS))] = 1;

    dial = document.createElement('canvas');
    dial.width = ctx.canvas.width;
    dial.height = ctx.canvas.height;
    dialCtx = dial.getContext('2d');
    dialCtx.setTransform(ctx.getTransform());
    dialCtx.lineCap = 'butt';

    bg = layer(ctx, function (c) {
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(w, h) * 0.5);
      g.addColorStop(0, '#0f2038');
      g.addColorStop(1, '#040912');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Minute ticks around the rim of the visible dial.
      const R = Math.min(w, h) * 0.5 - 14 * unit;
      c.strokeStyle = 'rgba(150, 190, 232, 0.35)';
      c.lineWidth = Math.max(0.8, unit);
      c.beginPath();
      for (let k = 0; k < 60; k++) {
        const a = (k / 60) * TAU;
        const len = (k % 5 === 0 ? 14 : 6) * unit;
        c.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
        c.lineTo(cx + Math.cos(a) * (R - len), cy + Math.sin(a) * (R - len));
      }
      c.stroke();
    });
  }

  function draw(ctx, size, dt, time) {
    clock = time;
    const target = Math.min(RINGS, Math.floor(time * PER_SECOND));
    while (laid < target) {
      // The previous newest ring cools to its blue, then the new one is laid in amber.
      if (history.length) {
        const prev = history[history.length - 1];
        paintRing(dialCtx, prev.i, prev.cells, blue(prev.i), 0.9);
      }
      const cells = row.slice();
      history.push({ i: laid, cells: cells });
      // Only the last few rings are kept warm; the rest are already painted.
      if (history.length > 1) history.splice(0, history.length - 1);
      paintRing(dialCtx, laid, cells, [255, 168, 64], 0.95);
      nextRow();
      laid++;
      lastLaidAt = time;
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);
    ctx.drawImage(dial, 0, 0, size.width, size.height);

    // The amber hand: one turn per ring laid, ticking in small steps like an escapement.
    const phase = (time * PER_SECOND) % 1;
    const step = Math.floor(time * PER_SECOND);
    const turn = ((step % 60) + Math.min(1, phase * 5)) / 60 * TAU - Math.PI / 2;
    const reach = Math.min(laid, RINGS) * dr + r0;
    ctx.strokeStyle = 'rgba(255, 190, 90, 0.9)';
    ctx.lineWidth = Math.max(1.2, 1.6 * unit);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(turn) * 12 * unit, cy - Math.sin(turn) * 12 * unit);
    ctx.lineTo(cx + Math.cos(turn) * Math.max(reach, 40 * unit), cy + Math.sin(turn) * Math.max(reach, 40 * unit));
    ctx.stroke();
    ctx.fillStyle = '#ffbe5a';
    ctx.beginPath();
    ctx.arc(cx, cy, 5 * unit, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#0a1426';
    ctx.beginPath();
    ctx.arc(cx, cy, 2 * unit, 0, TAU);
    ctx.fill();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 200,
    done: function () {
      return laid >= RINGS && clock - lastLaidAt > HOLD;
    },
    setup: setup,
    draw: draw,
  });
})();
