// The Unread Shelves Keep One Grey Thread Folded Through Every Spine and the Dust Keeps the Count: a space filling Hilbert curve
// traced slowly, with its tone shifting along its length, read as a library of unread books, in monochrome with fine grain. A Hilbert
// curve is one unbroken line that visits every cell of a square grid exactly once, folding back on itself at every scale, so that
// cells close together along the line are close together on the grid. Here the grid is thirty-two cells on a side and is stretched
// to fill the window, so the cells are tall narrow shelves, and the line is traced from one corner, a little at a time, over
// minutes. Its tone drifts along its length through slow waves of pale and dark grey, so that the stretches of the line read like
// the spines of books of different ages standing in rows, and each stretch dims a little as the tracing moves on, like dust settling
// on what no one has opened. A fine grain, fixed across the window, runs over everything, and a soft light falls from the top.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6767;
  const ORDER = 5;
  const SIDE = 1 << ORDER;
  const CELLS = SIDE * SIDE;
  const TRACE_SECONDS = 170; // time to trace the whole curve
  const CYCLE = 230;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let backdrop = null;
  let ink = null;
  let inkCtx = null;
  let grain = null;
  let drawn = 0;
  let wave = [0, 0, 0];
  let px = null;
  let py = null;

  // Position of cell number d along a Hilbert curve of the given side: the standard conversion.
  function hilbertPoint(d, side, out) {
    let x = 0;
    let y = 0;
    let t = d;
    for (let s = 1; s < side; s *= 2) {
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
    out[0] = x;
    out[1] = y;
  }

  // The tone of the line at a place along its length, 0 to 1: three slow waves laid over each other.
  function tone(u) {
    const v = 0.5 + 0.28 * Math.sin(u * TAU * 2.0 + wave[0]) + 0.16 * Math.sin(u * TAU * 5.0 + wave[1]) + 0.08 * Math.sin(u * TAU * 11 + wave[2]);
    return Gallery.clamp(v, 0, 1);
  }

  function shade(u, age) {
    const g = Math.round(Gallery.lerp(54, 236, tone(u)) * age);
    return 'rgb(' + g + ',' + g + ',' + g + ')';
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    wave = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)];
    const pt = [0, 0];
    px = new Float32Array(CELLS);
    py = new Float32Array(CELLS);
    const mx = w * 0.06;
    const my = h * 0.08;
    const cw = (w - mx * 2) / SIDE;
    const ch = (h - my * 2) / SIDE;
    for (let d = 0; d < CELLS; d++) {
      hilbertPoint(d, SIDE, pt);
      px[d] = mx + (pt[0] + 0.5) * cw;
      py[d] = my + (pt[1] + 0.5) * ch;
    }
    drawn = 0;
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#1d1d1d');
      g.addColorStop(1, '#0b0b0b');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Faint shelf boards: one between every four rows of cells.
      c.fillStyle = 'rgba(255, 255, 255, 0.035)';
      for (let r = 4; r < SIDE; r += 4) c.fillRect(0, my + r * ch - 1, w, 1.4);
      const L = c.createRadialGradient(w / 2, -h * 0.2, 0, w / 2, -h * 0.2, h * 1.3);
      L.addColorStop(0, 'rgba(255, 255, 255, 0.1)');
      L.addColorStop(1, 'rgba(255, 255, 255, 0)');
      c.fillStyle = L;
      c.fillRect(0, 0, w, h);
    });
    ink = Gallery.layer(ctx, function () {});
    inkCtx = ink.getContext('2d');
    inkCtx.lineCap = 'round';
    inkCtx.lineJoin = 'round';
    // A fixed fine grain, light and dark specks.
    grain = Gallery.layer(ctx, function (c) {
      const n = Math.round(Gallery.clamp((w * h) / 18, 8000, 60000));
      for (let i = 0; i < n; i++) {
        const x = rng.next() * w;
        const y = rng.next() * h;
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 255, 255,' + rng.range(0.02, 0.09) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.22) + ')';
        c.fillRect(x, y, 1, 1);
      }
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function draw(ctx, size, dt, time) {
    const target = Math.min(CELLS - 1, Math.floor((time / TRACE_SECONDS) * CELLS));
    inkCtx.lineWidth = Math.max(1.6, 3.2 * unit);
    while (drawn < target) {
      const a = drawn;
      const b = drawn + 1;
      inkCtx.strokeStyle = shade((a + 0.5) / CELLS, 1);
      inkCtx.beginPath();
      inkCtx.moveTo(px[a], py[a]);
      inkCtx.lineTo(px[b], py[b]);
      inkCtx.stroke();
      drawn++;
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    // The older the line, the dimmer: the whole layer is drawn a little dimmer the further the tracing has gone.
    ctx.globalAlpha = 1 - 0.35 * Math.min(1, time / TRACE_SECONDS);
    ctx.drawImage(ink, 0, 0, size.width, size.height);
    ctx.globalAlpha = 1;

    // The tracing point: a small pale spot with a soft halo.
    const head = Math.min(CELLS - 1, drawn);
    const r = 14 * unit;
    const g = ctx.createRadialGradient(px[head], py[head], 0, px[head], py[head], r);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(px[head] - r, py[head] - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(grain, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
