// The Weaver Lays One Unbroken Thread Through Every Cell and the Earth Colours Run: a space filling Hilbert curve traced slowly with its
// colour shifting along its length, read as a loom weaving cloth, in warm earth tones. A Hilbert curve is one unbroken line that visits
// every cell of a square grid exactly once, folding back on itself at every scale, so that cells close together along the line are
// close together on the grid. Here the grid is thirty-two cells on a side, stretched to fill the window, and the line is the weaver's
// thread: it is drawn as yarn, a dark edge under a body of colour under a pale twist of light, and laid down a cell at a time from
// one corner as a small shuttle moves along it. Its colour changes along its length through terracotta, ochre, sand, olive and umber,
// and the colours themselves slowly run along the thread as it is woven, so the whole cloth shifts as if the dye were moving. Behind
// it lie the faint vertical threads of the warp on a dark umber ground.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1717;
  const ORDER = 5;
  const SIDE = 1 << ORDER;
  const CELLS = SIDE * SIDE;
  const TRACE_SECONDS = 150;
  const CYCLE = 230;
  const BUCKETS = 28;
  const RAMP = Gallery.createRamp([[96, 44, 32], [172, 80, 48], [214, 146, 66], [232, 204, 140], [134, 126, 72], [92, 64, 44], [172, 80, 48]]);

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let px = null;
  let py = null;
  let backdrop = null;
  let front = null;
  let phase = 0;
  let thick = 6;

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

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    phase = rng.range(0, 1);
    const pt = [0, 0];
    px = new Float32Array(CELLS);
    py = new Float32Array(CELLS);
    const mx = w * 0.05;
    const my = h * 0.07;
    const cw = (w - mx * 2) / SIDE;
    const ch = (h - my * 2) / SIDE;
    for (let d = 0; d < CELLS; d++) {
      hilbertPoint(d, SIDE, pt);
      px[d] = mx + (pt[0] + 0.5) * cw;
      py[d] = my + (pt[1] + 0.5) * ch;
    }
    thick = Math.max(3.5, Math.min(cw, ch) * 0.62);
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#1c120d');
      g.addColorStop(1, '#0f0906');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // The warp: faint vertical threads.
      for (let x = 2; x < w; x += 5 * unit) {
        c.fillStyle = 'rgba(214, 170, 120,' + (0.025 + 0.03 * rng.next()).toFixed(3) + ')';
        c.fillRect(x, 0, 1, h);
      }
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(8, 4, 2, 0)');
      v.addColorStop(1, 'rgba(8, 4, 2, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      // A fine grain.
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 220, 170,' + rng.range(0.02, 0.07) + ')' : 'rgba(0, 0, 0,' + rng.range(0.07, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    const drawn = Math.min(CELLS - 1, Math.floor((time / TRACE_SECONDS) * CELLS));

    // Sort the laid segments into colour buckets; the colour runs along the thread and slowly moves.
    const paths = [];
    for (let b = 0; b < BUCKETS; b++) paths.push(new Path2D());
    for (let i = 0; i < drawn; i++) {
      const u = (i + 0.5) / CELLS;
      let f = (u * 1.3 - time * 0.011 + phase) % 1;
      if (f < 0) f += 1;
      const b = Math.min(BUCKETS - 1, Math.floor(f * BUCKETS));
      paths[b].moveTo(px[i], py[i]);
      paths[b].lineTo(px[i + 1], py[i + 1]);
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // The dark edge of the yarn, then its colour, then the twist of light.
    ctx.strokeStyle = 'rgba(10, 5, 3, 0.9)';
    ctx.lineWidth = thick + 2.6 * unit;
    for (let b = 0; b < BUCKETS; b++) ctx.stroke(paths[b]);
    for (let b = 0; b < BUCKETS; b++) {
      const c = ((b + 0.5) / BUCKETS) * 255 | 0;
      ctx.strokeStyle = 'rgb(' + RAMP[c * 3] + ',' + RAMP[c * 3 + 1] + ',' + RAMP[c * 3 + 2] + ')';
      ctx.lineWidth = thick;
      ctx.stroke(paths[b]);
    }
    ctx.save();
    ctx.translate(-0.5 * unit, -0.6 * unit);
    ctx.lineWidth = Math.max(1, thick * 0.26);
    ctx.strokeStyle = 'rgba(255, 236, 200, 0.34)';
    for (let b = 0; b < BUCKETS; b++) ctx.stroke(paths[b]);
    ctx.restore();

    // The shuttle at the end of the thread.
    const hx = px[drawn];
    const hy = py[drawn];
    const r = 22 * unit;
    const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, r);
    g.addColorStop(0, 'rgba(255, 214, 140, 0.8)');
    g.addColorStop(1, 'rgba(240, 150, 60, 0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(hx - r, hy - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ffe6b4';
    ctx.beginPath();
    ctx.arc(hx, hy, Math.max(2, thick * 0.32), 0, TAU);
    ctx.fill();
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
