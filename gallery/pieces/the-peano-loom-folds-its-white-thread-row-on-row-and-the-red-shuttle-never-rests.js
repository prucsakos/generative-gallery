// The Peano Loom Folds Its White Thread Row on Row and the Red Shuttle Never Rests: an L system that grows over time, read as a
// loom weaving cloth, in black, white and a single red. An L system is a way of writing a shape as a string of letters that
// is rewritten again and again by fixed rules, and then read as drawing instructions: F means go forward one step, and
// plus and minus mean turn left or right. This one is the Peano curve, with two letters, X and Y, that each rewrite into nine
// smaller copies of X and Y turned and mirrored so that they link end to end. After four rewrites a single unbroken
// thread of 6,561 steps folds back and forth through a square, row on row, like cloth woven from one thread. Squares are laid
// side by side, every other one mirrored so that the thread runs on from one into the next, to cover the window. The thread
// is laid slowly from its start. Its newest stretch, the shuttle, is red, and behind it the thread turns white on the black
// warp, and a fine weave of dark lines over everything gives it the grain of cloth.
(function () {
  'use strict';

  const DEFAULT_SEED = 9393;
  const LEVELS = 4;
  const GROW_SECONDS = 150; // time to lay the whole thread
  const TAIL = 420; // length of the red shuttle, in steps
  const HOLD = 16; // seconds the finished cloth is held before it fades

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  // The Peano curve as a list of lattice points, by rewriting the string and reading it as drawing instructions.
  function peano(levels) {
    let text = 'X';
    for (let i = 0; i < levels; i++) {
      let next = '';
      for (let k = 0; k < text.length; k++) {
        const c = text[k];
        if (c === 'X') next += 'XFYFX+F+YFXFY-F-XFYFX';
        else if (c === 'Y') next += 'YFXFY-F-XFYFX+F+YFXFY';
        else next += c;
      }
      text = next;
    }
    const xs = [0];
    const ys = [0];
    let x = 0;
    let y = 0;
    let dx = 1;
    let dy = 0;
    for (let k = 0; k < text.length; k++) {
      const c = text[k];
      if (c === 'F') {
        x += dx;
        y += dy;
        xs.push(x);
        ys.push(y);
      } else if (c === '+') {
        const t = dx; dx = -dy; dy = t;
      } else if (c === '-') {
        const t = dx; dx = dy; dy = -t;
      }
    }
    return { xs: xs, ys: ys };
  }

  const CURVE = peano(LEVELS);
  const SIDE = Math.pow(3, LEVELS) - 1; // the curve runs from (0, 0) to (SIDE, SIDE)

  let w = 0;
  let h = 0;
  let unit = 1;
  let n = 0;
  let px = null;
  let py = null;
  let cell = 1;
  let thread = null; // layer of the white thread laid so far
  let backdrop = null;
  let weave = null;
  let laid = 0; // steps already drawn white on the layer
  let head = 0; // how far the thread has been laid, in steps
  let clock = 0;
  let doneAt = -1;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const portrait = h > w;
    const along = portrait ? h : w; // the long side of the window, along which the squares are laid
    const across = portrait ? w : h;
    // Squares as tall as the short side, as many as it takes to cover the long side.
    const count = Math.max(1, Math.ceil(along / across - 0.12));
    const sq = across;
    cell = sq / (SIDE + 1);
    const total = count * CURVE.xs.length;
    n = total;
    px = new Float32Array(total);
    py = new Float32Array(total);
    const start = (along - count * sq) / 2;
    let o = 0;
    for (let k = 0; k < count; k++) {
      const flip = k % 2 === 1;
      for (let i = 0; i < CURVE.xs.length; i++) {
        const lx = CURVE.xs[i] + k * (SIDE + 1);
        const ly = flip ? SIDE - CURVE.ys[i] : CURVE.ys[i];
        const a = start + (lx + 0.5) * cell;
        const b = (ly + 0.5) * cell;
        px[o] = portrait ? b : a;
        py[o] = portrait ? a : b;
        o++;
      }
    }
    laid = 0;
    head = 0;
    clock = 0;
    doneAt = -1;

    backdrop = Gallery.layer(ctx, function (c) {
      c.fillStyle = '#050505';
      c.fillRect(0, 0, w, h);
    });
    thread = Gallery.layer(ctx, function () {});
    const tc = thread.getContext('2d');
    tc.lineCap = 'square';
    tc.lineJoin = 'miter';
    tc.lineWidth = cell * 0.66;
    // The fine weave over everything: dark hair lines across and down, and a soft vignette.
    weave = Gallery.layer(ctx, function (c) {
      c.fillStyle = 'rgba(0, 0, 0, 0.22)';
      const step = Math.max(2, Math.round(2.6 * unit));
      for (let x = 0; x < w; x += step) c.fillRect(x, 0, Math.max(0.6, 0.7 * unit), h);
      for (let y = 0; y < h; y += step) c.fillRect(0, y, w, Math.max(0.6, 0.7 * unit));
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    // The thread starts a little in: seed a few steps so the first frame is not empty.
    head = 6;
  }

  function strokeRange(ctx, from, to) {
    // Draws steps from..to as one path.
    ctx.beginPath();
    ctx.moveTo(px[from], py[from]);
    for (let i = from + 1; i <= to; i++) ctx.lineTo(px[i], py[i]);
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    clock = time;
    const last = n - 1;
    const stepT = Math.min(dt, 0.05);
    if (head < last) head = Math.min(last, head + (n / GROW_SECONDS) * stepT);
    else if (doneAt < 0) doneAt = time + HOLD;
    const h0 = Math.floor(head);
    // Steps that have left the red shuttle turn white on the layer, in runs that alternate a little in tone like twisted yarn.
    const whiteTo = Math.max(0, h0 - TAIL);
    if (whiteTo > laid) {
      const tc = thread.getContext('2d');
      let from = laid;
      while (from < whiteTo) {
        const run = Math.min(whiteTo, from + 3);
        tc.strokeStyle = Math.floor(from / 3) % 2 ? '#d9d9d6' : '#f3f3f0';
        strokeRange(tc, from, run);
        from = run;
      }
      laid = whiteTo;
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.drawImage(thread, 0, 0, size.width, size.height);
    // The red shuttle: the newest stretch of thread, brighter toward its tip.
    const rFrom = Math.max(0, h0 - TAIL);
    if (h0 > rFrom) {
      ctx.lineCap = 'square';
      ctx.lineJoin = 'miter';
      ctx.lineWidth = cell * 0.66;
      ctx.strokeStyle = '#c0121f';
      strokeRange(ctx, rFrom, h0);
      ctx.strokeStyle = '#e3202e';
      strokeRange(ctx, Math.max(rFrom, h0 - Math.floor(TAIL * 0.25)), h0);
    }
    ctx.drawImage(weave, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 260,
    setup: setup,
    draw: draw,
    done: function () { return doneAt >= 0 && clock > doneAt; },
  });
})();
