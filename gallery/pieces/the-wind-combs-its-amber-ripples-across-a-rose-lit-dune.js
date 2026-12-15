// The Wind Combs Its Amber Ripples Across a Rose-Lit Dune: a spirograph of nested rotating
// circles, read as desert dunes in the wind. The pen sits at the end of a chain of three
// circles, each turning inside the last, at whole-number speeds 1, -6 and 11, so every curve
// closes into a looping rosette. One curve alone is just that. Here the curve is drawn again and
// again, and between one drawing and the next the inner circles are turned a hair further and the
// whole machine is nudged round, as if a wind kept shifting the sand under the pen. The
// hundreds of fine lines that result slide against one another into long, combed ripples and
// swelling ridges. The lines run from amber at the heart to rose, then fade into black at the
// edge of the window.
//
// Each curve is drawn once, into a layer that keeps it, and the layer is copied every frame, so
// the cost does not grow with the number of curves. New curves arrive at a steady rate until
// the sheet is full; it holds, then fades and begins again.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 5821;
  const CURVES = 280; // curves drawn in a run
  const CURVES_PER_SECOND = 3;
  const POINTS = 2400; // points per curve
  const HOLD_SECONDS = 24;
  const FREQ = [1, -6, 11]; // turns of each circle per turn of the pen's cycle
  const RADII = [0.5, 0.3, 0.17]; // each circle's share of the whole reach (they sum to 0.97)
  const STEP_INNER = 0.043; // radians the third circle is turned between curves
  const STEP_MIDDLE = 0.0105; // radians the second circle is turned
  const STEP_WHOLE = 0.0042; // radians the whole machine is turned
  const LINE_ALPHA = 0.2;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const phase0 = [random.range(0, TAU), random.range(0, TAU), random.range(0, TAU)];

  let w = 0;
  let h = 0;
  let reachX = 1;
  let reachY = 1;
  let sheet = null;
  let sheetCtx = null;
  let sky = null;
  let veil = null;
  let strokeStyle = null;
  let drawn = 0;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    if (paint) paint(c);
    return canvas;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    // The machine's reach is wider than tall, so the rosettes fill the window; the circles are
    // turned on a slightly stretched plate.
    reachY = h * 0.5;
    reachX = clamp(w * 0.5, reachY, reachY * 1.7);
    drawn = 0;

    sheet = layer(ctx);
    sheetCtx = sheet.getContext('2d');
    sheetCtx.setTransform(ctx.getTransform());

    // Amber at the heart, through rose, to black at the edge, for every line.
    const radius = Math.hypot(reachX, reachY) * 1.02;
    strokeStyle = sheetCtx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, radius);
    strokeStyle.addColorStop(0, 'rgba(255, 190, 92, ' + LINE_ALPHA * 1.2 + ')');
    strokeStyle.addColorStop(0.34, 'rgba(244, 142, 96, ' + LINE_ALPHA + ')');
    strokeStyle.addColorStop(0.62, 'rgba(214, 92, 120, ' + LINE_ALPHA * 0.8 + ')');
    strokeStyle.addColorStop(0.9, 'rgba(120, 36, 70, ' + LINE_ALPHA * 0.4 + ')');
    strokeStyle.addColorStop(1, 'rgba(0, 0, 0, 0)');

    sky = layer(ctx, function (c) {
      c.fillStyle = '#050205';
      c.fillRect(0, 0, w, h);
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.5);
      g.addColorStop(0, 'rgba(120, 44, 56, 0.45)');
      g.addColorStop(0.5, 'rgba(58, 18, 34, 0.3)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(2, 0, 3, 0.8)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  // Draws curve number k onto the sheet.
  function drawCurve(k) {
    const turnWhole = STEP_WHOLE * k;
    const a0 = phase0[0] + turnWhole;
    const a1 = phase0[1] + STEP_MIDDLE * k + turnWhole;
    const a2 = phase0[2] + STEP_INNER * k + turnWhole;
    const cx = w / 2;
    const cy = h / 2;
    // A little drift of the whole figure, like a dune creeping downwind.
    const driftX = Math.sin(k * 0.021) * w * 0.012;
    const driftY = Math.cos(k * 0.017) * h * 0.012;
    sheetCtx.beginPath();
    for (let i = 0; i <= POINTS; i++) {
      const t = (i / POINTS) * TAU;
      const x = RADII[0] * Math.cos(FREQ[0] * t + a0) + RADII[1] * Math.cos(FREQ[1] * t + a1) + RADII[2] * Math.cos(FREQ[2] * t + a2);
      const y = RADII[0] * Math.sin(FREQ[0] * t + a0) + RADII[1] * Math.sin(FREQ[1] * t + a1) + RADII[2] * Math.sin(FREQ[2] * t + a2);
      const px = cx + driftX + x * reachX;
      const py = cy + driftY + y * reachY;
      if (i === 0) sheetCtx.moveTo(px, py);
      else sheetCtx.lineTo(px, py);
    }
    sheetCtx.closePath();
    sheetCtx.stroke();
  }

  function draw(ctx, size, dt, time) {
    const target = Math.min(CURVES, Math.floor(time * CURVES_PER_SECOND));
    if (drawn < target) {
      sheetCtx.globalCompositeOperation = 'lighter';
      sheetCtx.lineWidth = 0.85;
      sheetCtx.lineJoin = 'round';
      sheetCtx.strokeStyle = strokeStyle;
      while (drawn < target) drawCurve(drawn++);
      sheetCtx.globalCompositeOperation = 'source-over';
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sky, 0, 0, size.width, size.height);
    ctx.drawImage(sheet, 0, 0, size.width, size.height);
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: CURVES / CURVES_PER_SECOND + HOLD_SECONDS, // the sheet fills, holds, then fades and begins again
  });
})();
