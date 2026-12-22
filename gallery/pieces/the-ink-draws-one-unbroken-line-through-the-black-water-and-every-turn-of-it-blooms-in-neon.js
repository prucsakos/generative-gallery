// The Ink Draws One Line Through the Black Water and Every Fold Blooms in Neon: a space-filling Hilbert curve traced slowly, with
// its colour shifting along its length, read as ink dropped in water, in neon on near black. A Hilbert curve is one unbroken line that visits
// every cell of a square grid exactly once, each step to a neighbouring cell, and it folds on itself at every scale, so a single stroke ends by
// covering the whole window. The pen walks along it at a steady pace. Its colour is a function of how far along the line it is, so the hue
// runs through pink, violet, blue, cyan, green and gold from the first cell to the last. The line is crisp, but each stretch of it also lays a
// wide faint halo of the same colour onto a second layer, and that layer slowly spreads and thins, as ink does in water: the folds glow, and
// the glow drifts out past the lines that made it.
(function () {
  'use strict';

  const DEFAULT_SEED = 4141;
  const ORDER = 7; // a grid of 128 by 128 cells
  const TRACE_SECONDS = 170; // time to draw the whole line
  const HOLD_SECONDS = 14; // the finished figure stays this long, then fades and restarts
  const RAMP = Gallery.createRamp([
    [255, 60, 170], [200, 70, 255], [70, 110, 255], [40, 220, 255], [60, 255, 170], [200, 255, 80], [255, 200, 60], [255, 80, 140],
  ]);

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const cells = Gallery.hilbertCells(ORDER);

  let w = 0;
  let h = 0;
  let cell = 10;
  let ox = 0;
  let oy = 0;
  let path = []; // indices of the cells that lie inside the window, in order along the curve
  let at = 0; // how many of them have been drawn
  let carry = 0;
  let back = null;
  let front = null;
  let crisp = null;
  let bloom = null;
  let crispCtx = null;
  let bloomCtx = null;
  let finishedAt = null;
  let smearClock = 0;

  function px(i) { return ox + (cells.xs[i] + 0.5) * cell; }
  function py(i) { return oy + (cells.ys[i] + 0.5) * cell; }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    // The square grid covers the window, so the longer side decides its size.
    const side = Math.max(w, h) * 1.02;
    cell = side / cells.n;
    ox = (w - side) / 2;
    oy = (h - side) / 2;
    path = [];
    for (let i = 0; i < cells.count; i++) {
      const x = px(i);
      const y = py(i);
      if (x > -cell && x < w + cell && y > -cell && y < h + cell) path.push(i);
    }
    at = 0;
    carry = 0;
    finishedAt = null;
    smearClock = 0;
    back = Gallery.layer(ctx, function (c) {
      c.fillStyle = '#030309';
      c.fillRect(0, 0, w, h);
    });
    crisp = Gallery.layer(ctx, function () {});
    bloom = Gallery.layer(ctx, function () {});
    crispCtx = crisp.getContext('2d');
    bloomCtx = bloom.getContext('2d');
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 4, 0)');
      v.addColorStop(1, 'rgba(0, 0, 4, 0.6)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const rng = Gallery.createRandom(seed);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(230, 230, 255,' + rng.range(0.015, 0.05) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function colourAt(i) {
    const f = (i / cells.count) * 0.999;
    const k = Math.floor(f * 255) * 3;
    return RAMP[k] + ',' + RAMP[k + 1] + ',' + RAMP[k + 2];
  }

  function laySegment(a, b) {
    const x0 = px(a);
    const y0 = py(a);
    const x1 = px(b);
    const y1 = py(b);
    const col = colourAt(b);
    bloomCtx.lineCap = 'round';
    bloomCtx.strokeStyle = 'rgba(' + col + ',0.09)';
    bloomCtx.lineWidth = cell * 4;
    bloomCtx.beginPath();
    bloomCtx.moveTo(x0, y0);
    bloomCtx.lineTo(x1, y1);
    bloomCtx.stroke();
    crispCtx.lineCap = 'round';
    crispCtx.strokeStyle = 'rgba(' + col + ',0.95)';
    crispCtx.lineWidth = Math.max(1.1, cell * 0.26);
    crispCtx.beginPath();
    crispCtx.moveTo(x0, y0);
    crispCtx.lineTo(x1, y1);
    crispCtx.stroke();
  }

  function draw(ctx, size, dt, time) {
    const d = Math.min(dt, 0.1);
    if (at < path.length) {
      carry += (d * path.length) / TRACE_SECONDS;
      const steps = Math.floor(carry);
      carry -= steps;
      for (let s = 0; s < steps && at < path.length; s++) {
        if (at > 0) {
          const a = path[at - 1];
          const b = path[at];
          // Only draw a step between neighbouring cells, so the pen does not jump across a gap.
          if (Math.abs(cells.xs[a] - cells.xs[b]) + Math.abs(cells.ys[a] - cells.ys[b]) === 1) laySegment(a, b);
        }
        at++;
      }
      if (at >= path.length) finishedAt = time;
    }
    // The halo spreads and thins, like ink in still water.
    smearClock += d;
    if (smearClock > 0.25) {
      smearClock = 0;
      const grow = 1.006;
      bloomCtx.save();
      bloomCtx.globalAlpha = 0.07;
      bloomCtx.translate(w / 2, h / 2);
      bloomCtx.scale(grow, grow);
      bloomCtx.translate(-w / 2, -h / 2);
      bloomCtx.drawImage(bloom, 0, 0, w, h);
      bloomCtx.restore();
      bloomCtx.save();
      bloomCtx.globalCompositeOperation = 'destination-out';
      bloomCtx.globalAlpha = 0.012;
      bloomCtx.fillStyle = '#000';
      bloomCtx.fillRect(0, 0, w, h);
      bloomCtx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.filter = 'blur(' + Math.max(4, cell * 1.2).toFixed(1) + 'px)';
    ctx.drawImage(bloom, 0, 0, size.width, size.height);
    ctx.filter = 'none';
    ctx.drawImage(crisp, 0, 0, size.width, size.height);
    // The pen: a small bright bead at the head of the line.
    if (at > 0 && at < path.length) {
      const i = path[at - 1];
      const g = ctx.createRadialGradient(px(i), py(i), 0, px(i), py(i), cell * 4);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
      g.addColorStop(0.25, 'rgba(' + colourAt(i) + ', 0.5)');
      g.addColorStop(1, 'rgba(' + colourAt(i) + ', 0)');
      ctx.fillStyle = g;
      ctx.fillRect(px(i) - cell * 4, py(i) - cell * 4, cell * 8, cell * 8);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    done: function (time) { return finishedAt !== null && time - finishedAt > HOLD_SECONDS; },
  });
})();
