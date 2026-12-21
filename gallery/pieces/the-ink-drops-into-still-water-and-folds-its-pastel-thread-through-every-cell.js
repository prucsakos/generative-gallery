// The Ink Drops Into Still Water and Folds Its Pastel Thread Through Every Cell: a space filling Hilbert curve traced slowly with
// colour shifting along its length, read as ink dropped in water, in pastel colours on a pale background. A Hilbert curve is one
// unbroken line that folds back and forth until it has visited every cell of a square grid exactly once, each step to a
// neighbouring cell. Here two squares of 64 by 64 cells are set side by side, so the one line runs on from the first into the
// second and covers the whole window. The line is laid slowly from its start, and its colour drifts through pastel coral,
// peach, butter, sage, aqua, sky and lilac along its length. Each stretch is drawn three times, as a fine bright core inside a
// wider, fainter stain, so that the ink seems to bleed into the water, and where the folds lie close the stains overlap and
// pool into a soft wash. At the head of the line, where the ink falls, a few rings spread out and fade.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1717;
  const ORDER = 6;
  const SIDE = 1 << ORDER; // cells on a side of one square
  const GROW_SECONDS = 160; // time to lay the whole line
  const HOLD = 16; // seconds the finished wash is held before it fades
  const CYCLES = 1.75; // how many times the colour runs round the palette along the line

  // Pastel stops, round and round: coral, peach, butter, sage, aqua, sky, lilac.
  const STOPS = [
    [240, 158, 156],
    [248, 198, 150],
    [243, 226, 148],
    [168, 212, 168],
    [146, 210, 212],
    [158, 184, 232],
    [198, 168, 228],
  ];
  const TABLE = [];
  for (let i = 0; i < 512; i++) {
    const f = (i / 512) * STOPS.length;
    const k = Math.floor(f);
    const u = f - k;
    const e = u * u * (3 - 2 * u);
    const a = STOPS[k % STOPS.length];
    const b = STOPS[(k + 1) % STOPS.length];
    TABLE.push([a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e]);
  }

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  // The cell of the Hilbert curve at step d: from (0, 0) at the start to (SIDE - 1, 0) at the end.
  function hilbert(d) {
    let x = 0;
    let y = 0;
    let t = d;
    for (let s = 1; s < SIDE; s *= 2) {
      const rx = 1 & (t >> 1);
      const ry = 1 & (t ^ rx);
      if (ry === 0) {
        if (rx === 1) { x = s - 1 - x; y = s - 1 - y; }
        const tmp = x; x = y; y = tmp;
      }
      x += s * rx;
      y += s * ry;
      t >>= 2;
    }
    return [x, y];
  }
  const PER = SIDE * SIDE;
  const CX = new Int16Array(PER);
  const CY = new Int16Array(PER);
  for (let d = 0; d < PER; d++) { const p = hilbert(d); CX[d] = p[0]; CY[d] = p[1]; }

  let w = 0;
  let h = 0;
  let unit = 1;
  let n = 0;
  let px = null;
  let py = null;
  let cell = 1;
  let ink = null;
  let paper = null;
  let laid = 0;
  let head = 0;
  let clock = 0;
  let doneAt = -1;
  let drop = 0;

  function colourAt(i) {
    const f = ((i / n) * CYCLES) % 1;
    return TABLE[Math.floor(f * 512) % 512];
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const portrait = h > w;
    const along = portrait ? h : w;
    const across = portrait ? w : h;
    const count = Math.max(1, Math.ceil(along / across - 0.12));
    cell = across / SIDE;
    n = count * PER;
    px = new Float32Array(n);
    py = new Float32Array(n);
    const start = (along - count * across) / 2;
    let o = 0;
    for (let k = 0; k < count; k++) {
      for (let d = 0; d < PER; d++) {
        const a = start + (CX[d] + k * SIDE + 0.5) * cell;
        const b = across - (CY[d] + 0.5) * cell; // the curve starts at the bottom left of its square
        px[o] = portrait ? b : a;
        py[o] = portrait ? a : b;
        o++;
      }
    }
    laid = 0;
    head = 4;
    clock = 0;
    doneAt = -1;
    drop = rng.range(0, 3);
    paper = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#fbf8f1');
      g.addColorStop(1, '#f4efe5');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    ink = Gallery.layer(ctx, function () {});
    const ic = ink.getContext('2d');
    ic.lineCap = 'round';
    ic.lineJoin = 'round';
  }

  function strokeSteps(c, from, to, width, alpha) {
    // One stretch of the line in the colour of its middle step.
    const col = colourAt((from + to) >> 1);
    c.strokeStyle = 'rgba(' + (col[0] | 0) + ',' + (col[1] | 0) + ',' + (col[2] | 0) + ',' + alpha + ')';
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(px[from], py[from]);
    for (let i = from + 1; i <= to; i++) c.lineTo(px[i], py[i]);
    c.stroke();
  }

  function draw(ctx, size, dt, time) {
    clock = time;
    const last = n - 1;
    const stepT = Math.min(dt, 0.05);
    if (head < last) head = Math.min(last, head + (n / GROW_SECONDS) * stepT);
    else if (doneAt < 0) doneAt = time + HOLD;
    const upTo = Math.floor(head);
    // Lay new steps into the ink layer in short runs: a wide faint stain, a narrower one, and a fine bright core.
    const ic = ink.getContext('2d');
    while (laid < upTo) {
      const to = Math.min(upTo, laid + 6);
      strokeSteps(ic, laid, to, cell * 3.4, 0.045);
      strokeSteps(ic, laid, to, cell * 1.7, 0.08);
      strokeSteps(ic, laid, to, cell * 0.62, 0.62);
      laid = to;
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(paper, 0, 0, size.width, size.height);
    ctx.drawImage(ink, 0, 0, size.width, size.height);

    // Where the ink falls: a bright bead and a few rings spreading and fading.
    if (head < last) {
      const col = colourAt(upTo);
      const rgb = (col[0] | 0) + ',' + (col[1] | 0) + ',' + (col[2] | 0);
      const x = px[upTo];
      const y = py[upTo];
      for (let k = 0; k < 3; k++) {
        const u = ((time + drop + k * 1.1) % 3.3) / 3.3;
        ctx.strokeStyle = 'rgba(' + rgb + ',' + (0.5 * (1 - u) * (1 - u)).toFixed(3) + ')';
        ctx.lineWidth = Math.max(0.8, 1.3 * unit);
        ctx.beginPath();
        ctx.arc(x, y, cell * (1 + u * 9), 0, TAU);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(' + rgb + ',0.9)';
      ctx.beginPath();
      ctx.arc(x, y, cell * 0.8, 0, TAU);
      ctx.fill();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 250,
    setup: setup,
    draw: draw,
    done: function () { return doneAt >= 0 && clock > doneAt; },
  });
})();
