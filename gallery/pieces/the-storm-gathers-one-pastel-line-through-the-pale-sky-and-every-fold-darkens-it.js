// The Storm Gathers One Pastel Line Through the Pale Sky and Every Fold Darkens It: a space-filling Hilbert curve traced slowly, with its colour
// shifting along its length, read as a storm gathering, in pastel colours on a pale background. A Hilbert curve is one unbroken line that visits
// every cell of a square grid exactly once, each step to a neighbouring cell, and it folds on itself at every scale, so a single stroke ends by
// covering the whole window. The pen walks along it at a steady pace. Its colour depends on how far along the line it is: the first stretch is
// the pale yellow and peach of a calm morning, then rose, lilac, and at last a heavy slate blue. As the line fills in, a cool shadow settles
// down from the top of the window, so by the end the whole pale sky has gone to storm. Each stretch also lays a soft halo of the same colour
// that slowly spreads and thins, so the folds have a haze round them.
(function () {
  'use strict';

  const DEFAULT_SEED = 3838;
  const ORDER = 7; // a grid of 128 by 128 cells
  const TRACE_SECONDS = 175; // time to draw the whole line
  const HOLD_SECONDS = 16; // the finished figure stays this long, then fades and restarts
  const RAMP = Gallery.createRamp([
    [250, 222, 170], [246, 190, 150], [240, 160, 160], [214, 150, 196], [160, 150, 214], [116, 140, 200], [84, 112, 170], [70, 86, 140],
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
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#f4efe6');
      g.addColorStop(1, '#ebe7ea');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    crisp = Gallery.layer(ctx, function () {});
    bloom = Gallery.layer(ctx, function () {});
    crispCtx = crisp.getContext('2d');
    bloomCtx = bloom.getContext('2d');
    front = Gallery.layer(ctx, function (c) {
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.45, Math.hypot(w, h) * 0.62, 'rgba(70, 60, 90, 0)', 'rgba(70, 60, 90, 0.2)', w, h);
      const rng = Gallery.createRandom(seed);
      Gallery.scatterGrain(c, rng, w, h, { divisor: 20, min: 8000, max: 60000, light: '255, 255, 255', lightAlpha: [0.08, 0.2], dark: '70, 60, 90', darkAlpha: [0.04, 0.11] });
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
    bloomCtx.strokeStyle = 'rgba(' + col + ',0.03)';
    bloomCtx.lineWidth = cell * 3;
    bloomCtx.beginPath();
    bloomCtx.moveTo(x0, y0);
    bloomCtx.lineTo(x1, y1);
    bloomCtx.stroke();
    crispCtx.lineCap = 'round';
    crispCtx.strokeStyle = 'rgba(' + col + ',0.95)';
    crispCtx.lineWidth = Math.max(1.2, cell * 0.3);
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
    // The halo spreads and thins, like a haze.
    smearClock += d;
    if (smearClock > 0.25) {
      smearClock = 0;
      bloomCtx.save();
      bloomCtx.globalAlpha = 0.05;
      bloomCtx.translate(w / 2, h / 2);
      bloomCtx.scale(1.006, 1.006);
      bloomCtx.translate(-w / 2, -h / 2);
      bloomCtx.drawImage(bloom, 0, 0, w, h);
      bloomCtx.restore();
      bloomCtx.save();
      bloomCtx.globalCompositeOperation = 'destination-out';
      bloomCtx.globalAlpha = 0.03;
      bloomCtx.fillStyle = '#000';
      bloomCtx.fillRect(0, 0, w, h);
      bloomCtx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    // The storm: a cool shadow settling down from the top as the line fills in.
    const progress = path.length ? at / path.length : 0;
    const shade = ctx.createLinearGradient(0, 0, 0, h * 0.85);
    shade.addColorStop(0, 'rgba(92, 100, 138,' + (0.34 * progress) + ')');
    shade.addColorStop(1, 'rgba(92, 100, 138, 0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
    ctx.filter = 'blur(' + Math.max(4, cell * 1.2).toFixed(1) + 'px)';
    ctx.drawImage(bloom, 0, 0, size.width, size.height);
    ctx.filter = 'none';
    ctx.drawImage(crisp, 0, 0, size.width, size.height);
    // The pen: a small bead at the head of the line.
    if (at > 0 && at < path.length) {
      const i = path[at - 1];
      ctx.fillStyle = 'rgba(' + colourAt(i) + ', 0.35)';
      ctx.beginPath();
      ctx.arc(px(i), py(i), cell * 2.6, 0, Gallery.TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.beginPath();
      ctx.arc(px(i), py(i), cell * 0.9, 0, Gallery.TAU);
      ctx.fill();
    }
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    setup: setup,
    draw: draw,
    done: function (time) { return finishedAt !== null && time - finishedAt > HOLD_SECONDS; },
  });
})();
