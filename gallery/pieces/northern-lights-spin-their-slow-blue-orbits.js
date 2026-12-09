// Northern Lights Spin Their Slow Blue Orbits: a spirograph of nested rotating
// circles, read as the northern lights, in deep blues with one warm accent. Three
// circles ride on one another, each turning at its own rate, and a pen at the end
// of the last one traces a curve across the window. The turning rates drift very
// slowly, so the curve never settles but keeps folding into new curtains. The
// pen's recent path is kept and drawn again every frame, the oldest stretch faintest
// and the newest brightest, in glowing blues that add their light where they cross.
// The pen itself is the single warm point of light. Points are added at a fixed rate
// rather than a fixed number per frame, and the pen is drawn between points, so it
// travels at the same pace and glides smoothly at any refresh rate.
(function () {
  'use strict';

  const DEFAULT_SEED = 6611;
  const SKY_TOP = '#050a22';
  const SKY_BOTTOM = '#0e1f4c';
  const BLUES = ['#1f4a9a', '#2f7fd0', '#4fb4e8', '#8fdcf0'];
  const WARM = '#ffb25c';
  const RADII = [0.46, 0.32, 0.22]; // the three circles' radii, as shares of the whole reach
  const RATES = [1, 3.4, -5.6]; // how many turns each circle makes while the first makes one
  const RATE_DRIFT = [0, 0.6, 0.9]; // how far each rate drifts, in turns
  const DRIFT_SPEED = 0.04; // radians per second the rates drift
  const POINTS_PER_SECOND = 6 * 60; // points added to the path: six per frame at 60 Hz, as tuned
  const STEP = 0.006; // how far the pen's angle moves per point, in radians
  const HISTORY = 5400; // points of the path that are kept and drawn
  const BUCKETS = 9; // the path is drawn in this many stretches, from faintest to brightest
  const FILL = 0.46; // the curve's reach, as a fraction of each half-side

  // Add ?seed=<number> to the URL for a different start.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const startAngle = random.range(0, Math.PI * 2);

  let xs = null; // the path, as a ring of recent points
  let ys = null;
  let head = 0; // where the next point goes
  let filled = 0; // how many points are held
  let angle = 0; // how far the first circle has turned
  let cx = 0;
  let cy = 0;
  let sx = 1;
  let sy = 1;
  const pointTicker = Gallery.createTicker(POINTS_PER_SECOND);
  let sky = null; // the night sky, painted once per size

  // Where the pen is for a given angle and time: the three circles stacked, each
  // turning at its own, slowly drifting rate.
  function penAt(a, time) {
    let x = 0;
    let y = 0;
    for (let i = 0; i < RADII.length; i++) {
      const rate = RATES[i] + RATE_DRIFT[i] * Math.sin(time * DRIFT_SPEED + i * 1.7);
      x += RADII[i] * Math.cos(rate * a + startAngle * (i + 1));
      y += RADII[i] * Math.sin(rate * a + startAngle * (i + 1));
    }
    return { x: cx + x * sx, y: cy + y * sy };
  }

  // Paints `paint` once into a canvas the size of the window's pixels. Copying that canvas
  // each frame costs far less than filling a gradient over the whole window every frame.
  function paintOnce(ctx, size, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c, size);
    return canvas;
  }

  function setup(ctx, size) {
    cx = size.width / 2;
    cy = size.height / 2;
    // Each axis spans its own side of the window, so the curve fills it.
    sx = size.width * FILL;
    sy = size.height * FILL;
    xs = new Float32Array(HISTORY);
    ys = new Float32Array(HISTORY);
    head = 0;
    filled = 0;
    angle = 0;
    pointTicker.reset();
    sky = paintOnce(ctx, size, function (c) {
      Gallery.fillLinearSky(c, size, SKY_TOP, SKY_BOTTOM);
    });
  }

  // Strokes one stretch of the kept path: points from `from` to `to`, counted from
  // the oldest point held.
  function strokeStretch(ctx, from, to, oldest) {
    ctx.beginPath();
    for (let i = from; i <= to; i++) {
      const k = (oldest + i) % HISTORY;
      if (i === from) {
        ctx.moveTo(xs[k], ys[k]);
      } else {
        ctx.lineTo(xs[k], ys[k]);
      }
    }
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    // New points on the path.
    const due = pointTicker.ticks(dt);
    for (let s = 0; s < due; s++) {
      angle += STEP;
      const q = penAt(angle, time);
      xs[head] = q.x;
      ys[head] = q.y;
      head = (head + 1) % HISTORY;
      if (filled < HISTORY) filled++;
    }

    ctx.drawImage(sky, 0, 0, size.width, size.height);

    // The path, oldest stretch faintest, each stretch joined to the next.
    const oldest = filled < HISTORY ? 0 : head;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let b = 0; b < BUCKETS; b++) {
      const from = Math.floor((b / BUCKETS) * (filled - 1));
      const to = Math.min(filled - 1, Math.floor(((b + 1) / BUCKETS) * (filled - 1)) + 1);
      if (to <= from) continue;
      const age = (b + 1) / BUCKETS; // 1 for the newest stretch
      ctx.strokeStyle = BLUES[Math.min(BLUES.length - 1, Math.floor(age * BLUES.length))];
      // A wide, faint glow under a sharper line.
      ctx.globalAlpha = 0.1 * age;
      ctx.lineWidth = 6;
      strokeStretch(ctx, from, to, oldest);
      ctx.globalAlpha = 0.15 + 0.7 * age * age;
      ctx.lineWidth = 1.5;
      strokeStretch(ctx, from, to, oldest);
    }

    // The pen sits between the last point and the next one due, so it moves on every
    // frame rather than in jumps. The newest line is drawn on to meet it.
    const lead = pointTicker.fraction();
    const pen = penAt(angle + lead * STEP, time);
    const px = pen.x;
    const py = pen.y;
    if (lead > 0 && filled > 0) {
      const last = (head - 1 + HISTORY) % HISTORY;
      ctx.strokeStyle = BLUES[BLUES.length - 1];
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(xs[last], ys[last]);
      ctx.lineTo(px, py);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    // The pen: the one warm point of light, with a soft halo.
    ctx.fillStyle = WARM;
    ctx.globalAlpha = 0.18;
    ctx.beginPath();
    ctx.arc(px, py, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.arc(px, py, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
