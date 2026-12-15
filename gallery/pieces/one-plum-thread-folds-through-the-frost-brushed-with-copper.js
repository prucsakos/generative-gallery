// One Plum Thread Folds Through the Frost, Brushed with Copper: a Hilbert curve traced slowly across
// a frosted window. A Hilbert curve is one unbroken line that folds back on itself until it has
// visited every cell of a square grid exactly once, each step moving to a neighbouring cell; it is
// a space-filling curve, the limit of which would touch every point of the square. Here the grid
// is 64 by 64, so the thread is 4096 cells long, stretched to fill the window, and a head moves
// along it very slowly, laying the thread down behind it. Its colour shifts along its length from
// burgundy to plum and back, and the shift itself drifts, so the colours slide along the line while
// it rests. Each straight stretch is also brushed with three fine strands of copper, brighter where
// the line runs across the window and darker where it runs up and down, like a metal brushed in one
// direction. Over the glass, frost creeps in from the frame, a pale haze with specks of ice and short
// needles, thickening as the thread fills the pane.
//
// The thread is finished in about a hundred seconds, rests a while, and the piece fades and begins again.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 7219;
  const ORDER = 6;
  const TRACE_SECONDS = 100;
  const HOLD_SECONDS = 28;
  const CHUNK = 64; // cells per colour chunk
  const BURGUNDY = [138, 28, 56];
  const PLUM = [104, 44, 116];
  const COPPER_BRIGHT = [236, 156, 94];
  const COPPER_DARK = [122, 66, 36];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const curve = Gallery.hilbertCells(ORDER);

  let w = 0;
  let h = 0;
  let unit = 1;
  let PX, PY;
  let chunks = [];
  let backdrop = null;
  let frost = null;
  let veil = null;
  let now = 0;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  // The thread from cell `from` to cell `to` (which may be fractional) as three paths: the whole
  // line, and its brushed copper strands for the sideways stretches and the up-and-down ones.
  function build(from, to) {
    const core = new Path2D();
    const across = new Path2D();
    const upright = new Path2D();
    const last = Math.min(Math.floor(to), curve.count - 1);
    const spread = 1.15 * unit;
    for (let i = from; i < last + (to > last ? 1 : 0) && i < curve.count - 1; i++) {
      const x1 = PX[i];
      const y1 = PY[i];
      let x2 = PX[i + 1];
      let y2 = PY[i + 1];
      if (i + 1 > to) {
        const f = to - i;
        x2 = x1 + (x2 - x1) * f;
        y2 = y1 + (y2 - y1) * f;
      }
      core.moveTo(x1, y1);
      core.lineTo(x2, y2);
      const sideways = Math.abs(y2 - y1) < 0.01;
      const dest = sideways ? across : upright;
      for (let s = -1; s <= 1; s++) {
        if (sideways) {
          dest.moveTo(x1, y1 + s * spread);
          dest.lineTo(x2, y2 + s * spread);
        } else {
          dest.moveTo(x1 + s * spread, y1);
          dest.lineTo(x2 + s * spread, y2);
        }
      }
    }
    return { core: core, across: across, upright: upright };
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    const rng = Gallery.createRandom(seed);

    // The cells are stretched to the window, with a small margin.
    const mx = w * 0.035;
    const my = h * 0.045;
    const cw = (w - 2 * mx) / curve.n;
    const ch = (h - 2 * my) / curve.n;
    PX = new Float32Array(curve.count);
    PY = new Float32Array(curve.count);
    for (let i = 0; i < curve.count; i++) {
      PX[i] = mx + (curve.xs[i] + 0.5) * cw;
      PY[i] = my + (curve.ys[i] + 0.5) * ch;
    }
    chunks = [];
    for (let c = 0; c * CHUNK < curve.count - 1; c++) {
      chunks.push(build(c * CHUNK, Math.min(curve.count - 1, (c + 1) * CHUNK)));
    }

    backdrop = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#190a16');
      g.addColorStop(1, '#09040a');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const glow = c.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.5);
      glow.addColorStop(0, 'rgba(120, 44, 92, 0.32)');
      glow.addColorStop(1, 'rgba(120, 44, 92, 0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
    });

    // Frost over the glass: a pale haze toward the frame, specks of ice, and short needles.
    frost = layer(ctx, function (c) {
      const haze = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.55);
      haze.addColorStop(0, 'rgba(226, 204, 222, 0)');
      haze.addColorStop(1, 'rgba(226, 204, 222, 0.4)');
      c.fillStyle = haze;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 16000; i++) {
        const x = rng.next() * w;
        const y = rng.next() * h;
        const dx = (x - w / 2) / (w / 2);
        const dy = (y - h / 2) / (h / 2);
        const edge = clamp((Math.max(Math.abs(dx), Math.abs(dy)) - 0.3) / 0.7, 0, 1);
        if (rng.next() > Math.pow(edge, 1.5)) continue;
        const r = rng.range(0.4, 1.3) * unit;
        c.fillStyle = 'rgba(240, 222, 236, ' + rng.range(0.1, 0.5) + ')';
        c.fillRect(x, y, r, r);
      }
      c.lineCap = 'round';
      c.strokeStyle = 'rgba(240, 222, 236, 0.4)';
      c.lineWidth = 0.9 * unit;
      c.beginPath();
      for (let i = 0; i < 220; i++) {
        const side = rng.next() * 4 | 0;
        let x;
        let y;
        let a;
        if (side === 0) { x = rng.range(0, w); y = 0; a = Math.PI / 2; }
        else if (side === 1) { x = rng.range(0, w); y = h; a = -Math.PI / 2; }
        else if (side === 2) { x = 0; y = rng.range(0, h); a = 0; }
        else { x = w; y = rng.range(0, h); a = Math.PI; }
        a += rng.range(-0.6, 0.6);
        const len = rng.range(14, 64) * unit;
        c.moveTo(x, y);
        c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
        const bx = x + Math.cos(a) * len * 0.55;
        const by = y + Math.sin(a) * len * 0.55;
        c.moveTo(bx, by);
        c.lineTo(bx + Math.cos(a + 0.8) * len * 0.35, by + Math.sin(a + 0.8) * len * 0.35);
        c.moveTo(bx, by);
        c.lineTo(bx + Math.cos(a - 0.8) * len * 0.35, by + Math.sin(a - 0.8) * len * 0.35);
      }
      c.stroke();
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(6, 2, 6, 0.6)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function mix(a, b, f) {
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  }

  function rgba(c, a) {
    return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')';
  }

  function strokeThread(ctx, p, tone, bright) {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = 7.5 * unit;
    ctx.strokeStyle = rgba(tone, 0.12);
    ctx.stroke(p.core);
    ctx.lineWidth = 3.4 * unit;
    ctx.strokeStyle = rgba(tone, 0.4);
    ctx.stroke(p.core);
    ctx.lineWidth = 1.6 * unit;
    ctx.strokeStyle = rgba(mix(tone, [255, 220, 230], 0.18 * bright), 0.95);
    ctx.stroke(p.core);
  }

  function draw(ctx, size, dt, time) {
    now = time;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);

    const headF = clamp((time - 1.5) / TRACE_SECONDS, 0, 1) * (curve.count - 1);
    const full = Math.min(chunks.length, Math.floor(headF / CHUNK));
    const shift = time * 0.018; // the colour slides along the thread while it rests
    const hot = [];
    const items = [];
    for (let c = 0; c < full; c++) items.push([c, chunks[c]]);
    if (full < chunks.length) items.push([full, build(full * CHUNK, headF)]);
    for (const it of items) {
      const c = it[0];
      const p = it[1];
      const f = 0.5 + 0.5 * Math.sin(TAU * ((c / chunks.length) * 2.2 - shift));
      const tone = mix(BURGUNDY, PLUM, f);
      strokeThread(ctx, p, tone, f);
      hot.push(p);
    }
    // The brushed copper, across and up and down, over the coloured line.
    ctx.lineWidth = 0.7 * unit;
    ctx.strokeStyle = rgba(COPPER_BRIGHT, 0.62);
    for (const p of hot) ctx.stroke(p.across);
    ctx.strokeStyle = rgba(COPPER_DARK, 0.62);
    for (const p of hot) ctx.stroke(p.upright);

    // The head: a small warm point where the thread is being laid.
    if (headF < curve.count - 1) {
      const i = Math.floor(headF);
      const f = headF - i;
      const hx = PX[i] + (PX[i + 1] - PX[i]) * f;
      const hy = PY[i] + (PY[i + 1] - PY[i]) * f;
      const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, 22 * unit);
      g.addColorStop(0, 'rgba(255, 226, 190, 0.9)');
      g.addColorStop(0.3, 'rgba(236, 156, 94, 0.4)');
      g.addColorStop(1, 'rgba(236, 156, 94, 0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.fillRect(hx - 24 * unit, hy - 24 * unit, 48 * unit, 48 * unit);
      ctx.globalCompositeOperation = 'source-over';
    }

    // The frost thickens over the glass as the thread fills the pane.
    const creep = clamp(time / (TRACE_SECONDS * 0.9), 0, 1);
    ctx.globalAlpha = 0.25 + 0.75 * creep * creep * (3 - 2 * creep);
    ctx.drawImage(frost, 0, 0, size.width, size.height);
    ctx.globalAlpha = 1;
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    done: function () {
      return now >= TRACE_SECONDS + HOLD_SECONDS;
    },
    cycle: 200,
  });
})();
