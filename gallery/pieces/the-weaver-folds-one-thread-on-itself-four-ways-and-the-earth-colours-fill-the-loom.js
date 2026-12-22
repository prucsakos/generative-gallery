// The Weaver Folds One Thread on Itself Four Ways and the Earth Colours Fill the Loom: an L system that grows over time, read as a loom
// weaving cloth, in warm earth tones. An L system is a way of growing a shape by rewriting: start with a short string of symbols and
// replace each symbol by a longer string, over and over. Here the string describes a path, F meaning go forward, + and - meaning turn
// a quarter, and the rules X -> X+YF+ and Y -> -FX-Y, applied twelve times, turn a single short line into the dragon curve, a thread of
// 4,096 steps that folds back on itself at every scale without ever crossing itself. Four copies of the thread start at the centre, each
// turned a quarter from the last, and they are laid down together, step by step, as a shuttle would, until the four dragons interlock
// into one woven field. The thread is drawn as yarn, with a dark edge and a pale twist of light, and its colour runs along its length
// through terracotta, ochre, sand, olive and umber over a dark brown ground with the faint vertical threads of the warp.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 2121;
  const CYCLE = 240;
  const DEPTH = 12;
  const LAY_SECONDS = 130; // time to lay the whole thread
  const RAMP = Gallery.createRamp([[168, 74, 44], [214, 142, 62], [232, 202, 140], [128, 124, 66], [92, 60, 40], [168, 74, 44]]);

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  // Grow the string by rewriting, then walk it to get the thread's corner points.
  function dragonPoints() {
    let s = 'FX';
    for (let i = 0; i < DEPTH; i++) {
      let out = '';
      for (let k = 0; k < s.length; k++) {
        const ch = s[k];
        if (ch === 'X') out += 'X+YF+';
        else if (ch === 'Y') out += '-FX-Y';
        else out += ch;
      }
      s = out;
    }
    const pts = [0, 0];
    let x = 0;
    let y = 0;
    let dir = 0; // 0 east, 1 south, 2 west, 3 north
    const dx = [1, 0, -1, 0];
    const dy = [0, 1, 0, -1];
    for (let k = 0; k < s.length; k++) {
      const ch = s[k];
      if (ch === 'F') { x += dx[dir]; y += dy[dir]; pts.push(x, y); }
      else if (ch === '+') dir = (dir + 1) & 3;
      else if (ch === '-') dir = (dir + 3) & 3;
    }
    return pts;
  }
  const BASE = dragonPoints();
  const SEGMENTS = BASE.length / 2 - 1;

  let w = 0;
  let h = 0;
  let unit = 1;
  let px = [];
  let py = [];
  let backdrop = null;
  let trace = null;
  let tctx = null;
  let front = null;
  let thick = 4;
  let lastIdx = 0;
  let shift = 0;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    shift = rng.range(0, 1);
    // Four copies, each turned a quarter about the start.
    const all = [];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let q = 0; q < 4; q++) {
      const xs = new Float32Array(BASE.length / 2);
      const ys = new Float32Array(BASE.length / 2);
      for (let i = 0; i < xs.length; i++) {
        const bx = BASE[i * 2];
        const by = BASE[i * 2 + 1];
        let rx = bx;
        let ry = by;
        for (let r = 0; r < q; r++) { const t = rx; rx = -ry; ry = t; }
        xs[i] = rx;
        ys[i] = ry;
        if (rx < minX) minX = rx;
        if (rx > maxX) maxX = rx;
        if (ry < minY) minY = ry;
        if (ry > maxY) maxY = ry;
      }
      all.push([xs, ys]);
    }
    const bw = maxX - minX;
    const bh = maxY - minY;
    // Fill the window: scale to fit, then stretch the short side by up to nearly twice, since every step is axis-aligned.
    let sx = (w * 0.95) / bw;
    let sy = (h * 0.95) / bh;
    const s = Math.min(sx, sy);
    sx = Math.min(sx, s * 1.9);
    sy = Math.min(sy, s * 1.9);
    const ox = w / 2 - ((minX + maxX) / 2) * sx;
    const oy = h / 2 - ((minY + maxY) / 2) * sy;
    px = [];
    py = [];
    for (let q = 0; q < 4; q++) {
      const X = new Float32Array(all[q][0].length);
      const Y = new Float32Array(all[q][0].length);
      for (let i = 0; i < X.length; i++) { X[i] = ox + all[q][0][i] * sx; Y[i] = oy + all[q][1][i] * sy; }
      px.push(X);
      py.push(Y);
    }
    thick = Math.max(2.6, Math.min(sx, sy) * 0.62);
    lastIdx = 0;
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#1d120c');
      g.addColorStop(1, '#100a06');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      for (let x = 2; x < w; x += 5 * unit) {
        c.fillStyle = 'rgba(214, 170, 120,' + (0.025 + 0.03 * rng.next()).toFixed(3) + ')';
        c.fillRect(x, 0, 1, h);
      }
    });
    trace = Gallery.layer(ctx, function () {});
    tctx = trace.getContext('2d');
    tctx.lineCap = 'round';
    tctx.lineJoin = 'round';
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(8, 4, 2, 0)');
      v.addColorStop(1, 'rgba(8, 4, 2, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 220, 170,' + rng.range(0.02, 0.06) + ')' : 'rgba(0, 0, 0,' + rng.range(0.07, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  // Lay segments [a, b) of all four threads, in bands of colour along the length.
  function lay(a, b) {
    const BAND = 24;
    for (let from = a; from < b; from += BAND) {
      const to = Math.min(b, from + BAND);
      const u = (from + 0.5) / SEGMENTS;
      let f = (u * 1.4 + shift) % 1;
      const ci = ((f * 255) | 0) * 3;
      const colour = 'rgb(' + RAMP[ci] + ',' + RAMP[ci + 1] + ',' + RAMP[ci + 2] + ')';
      const edge = new Path2D();
      for (let q = 0; q < 4; q++) {
        const X = px[q];
        const Y = py[q];
        edge.moveTo(X[from], Y[from]);
        for (let i = from + 1; i <= to; i++) edge.lineTo(X[i], Y[i]);
      }
      tctx.strokeStyle = 'rgba(12, 6, 3, 0.92)';
      tctx.lineWidth = thick + 2.4 * unit;
      tctx.stroke(edge);
      tctx.strokeStyle = colour;
      tctx.lineWidth = thick;
      tctx.stroke(edge);
      tctx.strokeStyle = 'rgba(255, 236, 200, 0.3)';
      tctx.lineWidth = Math.max(1, thick * 0.24);
      tctx.save();
      tctx.translate(-0.4 * unit, -0.5 * unit);
      tctx.stroke(edge);
      tctx.restore();
    }
  }

  function draw(ctx, size, dt, time) {
    const idx = Math.min(SEGMENTS, Math.floor((time / LAY_SECONDS) * SEGMENTS));
    if (idx > lastIdx) { lay(lastIdx, idx); lastIdx = idx; }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.drawImage(trace, 0, 0, size.width, size.height);
    // The four shuttles at the ends of the threads.
    ctx.globalCompositeOperation = 'lighter';
    const r = 20 * unit;
    for (let q = 0; q < 4; q++) {
      const x = px[q][idx];
      const y = py[q][idx];
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255, 214, 140, 0.75)');
      g.addColorStop(1, 'rgba(240, 150, 60, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
