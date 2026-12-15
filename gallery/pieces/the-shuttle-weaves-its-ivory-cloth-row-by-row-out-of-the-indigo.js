// The Shuttle Weaves Its Ivory Cloth Row by Row Out of the Indigo: Lissajous curves with
// drifting phases, read as a loom weaving cloth. A Lissajous curve is the path of a point whose
// x and y swing at two different whole-number rates, x = sin(a t + p), y = sin(b t + q). Here
// every row of the cloth is one such curve with a = 1 and b = 16. Its x sweeps once across the
// window and back, while its y ripples sixteen times, so the outward and the returning passes cross
// one another again and again, like a thread going over and under. Row after row is laid down
// by a bright shuttle, each with its phases a little further along than the row above, so the
// crossings step sideways from row to row into a twill, a diagonal weave. When the cloth is
// finished the phases keep drifting, slowly, so the twill shifts and the cloth shimmers as if
// light were moving across it. Fine blue warp threads run behind it, vertically.
//
// The cloth is a few thousand short segments, redrawn each frame as three merged paths, one
// for each third row so that the weave has a grain. The piece fades and restarts every 160
// seconds, and the loom starts a new cloth.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 4417;
  const POINTS = 900; // samples per row
  const RATIO_X = 1;
  const RATIO_Y = 16;
  const ROWS_PER_SECOND = 1.15;
  const CYCLE_SECONDS = 160;
  const IVORY = '244, 236, 212';

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const phaseY0 = random.range(0, TAU);
  const phaseX0 = random.range(0, TAU);

  let w = 0;
  let h = 0;
  let unit = 1;
  let spacing = 13;
  let rows = 0;
  let sky = null;
  let warp = null;
  let veil = null;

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

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    spacing = 13 * unit;
    rows = Math.ceil((h * 0.94) / spacing);

    sky = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#05071c');
      g.addColorStop(0.55, '#0a1034');
      g.addColorStop(1, '#101748');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    // The warp: fine vertical threads, fainter towards the edges.
    warp = layer(ctx, function (c) {
      c.lineWidth = 1;
      const gap = 6 * unit;
      for (let x = gap / 2; x < w; x += gap) {
        const edge = Math.abs(x / w - 0.5) * 2;
        c.strokeStyle = 'rgba(80, 104, 200, ' + (0.16 * (1 - 0.7 * edge * edge)) + ')';
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x, h);
        c.stroke();
      }
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(1, 2, 12, 0.72)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  // Adds row k to `path`, up to `fraction` (0 to 1) of its length.
  // Returns the last point, where the shuttle is.
  const last = { x: 0, y: 0 };
  function addRow(path, k, time, fraction) {
    const cy = h * 0.03 + (k + 0.5) * spacing;
    const ax = w * 0.49;
    const ay = spacing * 1.15;
    // Each row's phases are a step further than the row above; all of them drift with time.
    const px = phaseX0 + k * 0.045 + time * -0.011;
    const py = phaseY0 + k * 0.31 + time * 0.052;
    const n = Math.max(2, Math.round(POINTS * fraction));
    for (let i = 0; i <= n; i++) {
      const t = (i / POINTS) * TAU;
      const x = w / 2 + ax * Math.sin(RATIO_X * t + px);
      const y = cy + ay * Math.sin(RATIO_Y * t + py);
      if (i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
      last.x = x;
      last.y = y;
    }
  }

  function draw(ctx, size, dt, time) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sky, 0, 0, size.width, size.height);
    ctx.drawImage(warp, 0, 0, size.width, size.height);

    const woven = Math.min(rows, time * ROWS_PER_SECOND);
    const whole = Math.floor(woven);
    const frac = woven - whole;

    // Finished rows, in three grains.
    const paths = [new Path2D(), new Path2D(), new Path2D()];
    for (let k = 0; k < Math.min(whole, rows); k++) addRow(paths[k % 3], k, time, 1);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const alphas = [0.62, 0.5, 0.4];
    for (let g = 0; g < 3; g++) {
      ctx.strokeStyle = 'rgba(' + IVORY + ', ' + alphas[g] * 0.18 + ')';
      ctx.lineWidth = 3.4 * unit;
      ctx.stroke(paths[g]);
      ctx.strokeStyle = 'rgba(' + IVORY + ', ' + alphas[g] + ')';
      ctx.lineWidth = 0.95 * unit;
      ctx.stroke(paths[g]);
    }

    // The row being woven, and the shuttle at its end.
    if (whole < rows && frac > 0) {
      const current = new Path2D();
      addRow(current, whole, time, frac);
      ctx.strokeStyle = 'rgba(' + IVORY + ', 0.85)';
      ctx.lineWidth = 1.1 * unit;
      ctx.stroke(current);
      const sx = last.x;
      const sy = last.y;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 22 * unit);
      g.addColorStop(0, 'rgba(255, 250, 232, 0.9)');
      g.addColorStop(0.3, 'rgba(244, 236, 212, 0.3)');
      g.addColorStop(1, 'rgba(244, 236, 212, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - 22 * unit, sy - 22 * unit, 44 * unit, 44 * unit);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: CYCLE_SECONDS,
  });
})();
