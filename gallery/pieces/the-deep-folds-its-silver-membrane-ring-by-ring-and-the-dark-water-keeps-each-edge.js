// The Deep Folds Its Silver Membrane Ring by Ring and the Dark Water Keeps Each Edge: differential growth of a closed line, read
// as the deep ocean, in charcoal with teal and pale silver. Differential growth is how a leaf edge ruffles or a brain coral
// folds: a closed line is a ring of points, each joined to its two neighbours by a spring, and each pushed outward a little as it
// grows, while every point also pushes away from any other point that comes close. Where the line has room it grows smooth; once
// it is crowded it has nowhere to go but to buckle, and the buckles fold into more folds. New points are added wherever the line
// stretches, so the ring slowly gains length and complexity. A gentle straightening, easing each point toward the middle of its two
// neighbours, keeps the folds broad and rounded instead of crumpling into scribble. Here the line begins as a small circle in the middle of the dark
// water and grows through the piece, kept inside the window by a soft wall. Every few seconds its outline is left behind as a
// faint ring, like the growth lines in a shell, so the dark keeps the history of every edge. The living line is drawn as a pale
// silver edge with a teal haze, over a faint teal body, and a few specks of marine snow sink past.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 8282;
  const START_COUNT = 28;
  const MAX_POINTS = 640;
  const GROW_SECONDS = 200; // time for the allowance of points to reach its full size
  const STEPS_PER_SECOND = 120;
  const RING_EVERY = 5; // seconds between the rings left behind
  const CYCLE = 250;
  const SNOW = 56;
  const STRAIGHTEN = 0.035; // share of the way each point is eased toward the middle of its neighbours, each step

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  const loopOptions = {
    startRadius: 0.05,
    edgeRest: 0.015,
    edgeSplit: 0.022,
    repelRange: 0.046,
    repelPush: 0.7,
    spring: 2.0,
    growth: 0.00004,
    damping: 0.92,
    maxPoints: START_COUNT,
  };
  const loop = Gallery.createGrowingLoop(loopOptions);
  const ticker = Gallery.createTicker(STEPS_PER_SECOND);

  let w = 0;
  let h = 0;
  let unit = 1;
  let backdrop = null;
  let rings = null;
  let ringCtx = null;
  let nextRing = 0;
  let ringCount = 0;
  let snow = [];
  let clock = 0;
  let doneAt = -1;

  function outline(c, pts) {
    // A smooth closed curve through the middles of the edges.
    const n = pts.length;
    c.beginPath();
    let mx = (pts[n - 1].x + pts[0].x) / 2;
    let my = (pts[n - 1].y + pts[0].y) / 2;
    c.moveTo(mx, my);
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % n];
      c.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
    }
    c.closePath();
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    loopOptions.maxPoints = START_COUNT;
    loop.reset(size, START_COUNT);
    // A little irregularity so the folds are not perfectly symmetric.
    for (const p of loop.points) { p.x += rng.range(-1.2, 1.2) * unit; p.y += rng.range(-1.2, 1.2) * unit; }
    ticker.reset();
    nextRing = 2;
    ringCount = 0;
    clock = 0;
    doneAt = -1;
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0e171c');
      g.addColorStop(0.6, '#0a1115');
      g.addColorStop(1, '#070c0f');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Pale shafts of light slanting down from the surface.
      for (let i = 0; i < 5; i++) {
        const x0 = rng.range(0, 1.1) * w;
        const wd = rng.range(0.04, 0.09) * w;
        const g2 = c.createLinearGradient(x0, 0, x0 + h * 0.4, h);
        g2.addColorStop(0, 'rgba(90, 170, 180, 0.07)');
        g2.addColorStop(1, 'rgba(90, 170, 180, 0)');
        c.fillStyle = g2;
        c.beginPath();
        c.moveTo(x0, 0);
        c.lineTo(x0 + wd, 0);
        c.lineTo(x0 + wd + h * 0.4, h);
        c.lineTo(x0 + h * 0.4 - wd * 0.2, h);
        c.closePath();
        c.fill();
      }
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(2, 5, 7, 0)');
      v.addColorStop(1, 'rgba(2, 5, 7, 0.6)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    rings = Gallery.layer(ctx, function () {});
    ringCtx = rings.getContext('2d');
    ringCtx.lineJoin = 'round';
    snow = [];
    for (let k = 0; k < SNOW; k++) snow.push({ x: rng.range(0, w), y: rng.range(0, h), v: rng.range(3, 9), s: rng.range(0.5, 1.3), ph: rng.range(0, TAU) });
  }

  // Differential growth needs a force that straightens the line again, or it crumples into fine scribble: each point is
  // eased toward the middle of its two neighbours, so the folds stay broad and rounded.
  function straighten() {
    const pts = loop.points;
    const n = pts.length;
    const nx = new Float32Array(n);
    const ny = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = pts[(i + n - 1) % n];
      const b = pts[(i + 1) % n];
      const a2 = pts[(i + n - 2) % n];
      const b2 = pts[(i + 2) % n];
      nx[i] = (a.x + b.x) * 0.3 + (a2.x + b2.x) * 0.2;
      ny[i] = (a.y + b.y) * 0.3 + (a2.y + b2.y) * 0.2;
    }
    for (let i = 0; i < n; i++) {
      pts[i].x += (nx[i] - pts[i].x) * STRAIGHTEN;
      pts[i].y += (ny[i] - pts[i].y) * STRAIGHTEN;
    }
  }

  function keepInside() {
    // A soft wall: points outside an ellipse a little inside the window are eased back, and the whole line is kept centred.
    const pts = loop.points;
    let cx = 0;
    let cy = 0;
    for (const p of pts) { cx += p.x; cy += p.y; }
    cx /= pts.length;
    cy /= pts.length;
    const ex = w * 0.47;
    const ey = h * 0.46;
    const dx0 = (w / 2 - cx) * 0.004;
    const dy0 = (h / 2 - cy) * 0.004;
    for (const p of pts) {
      p.x += dx0;
      p.y += dy0;
      const qx = (p.x - w / 2) / ex;
      const qy = (p.y - h / 2) / ey;
      const q = Math.sqrt(qx * qx + qy * qy);
      if (q > 1) {
        const k = 0.06 * (q - 1);
        p.x -= (p.x - w / 2) * k;
        p.y -= (p.y - h / 2) * k;
      }
    }
  }

  function draw(ctx, size, dt, time) {
    clock = time;
    const g = Math.min(1, time / GROW_SECONDS);
    loopOptions.maxPoints = Math.round(START_COUNT + (MAX_POINTS - START_COUNT) * Math.sqrt(g));
    const steps = ticker.ticks(Math.min(dt, 0.1));
    for (let s = 0; s < steps; s++) { loop.step(); straighten(); keepInside(); }
    if (g >= 1 && doneAt < 0) doneAt = time + 14;

    const pts = loop.points;
    // Leave the outline behind as a faint ring now and then.
    if (time >= nextRing) {
      nextRing = time + RING_EVERY;
      ringCount++;
      outline(ringCtx, pts);
      const bright = ringCount % 4 === 0;
      ringCtx.strokeStyle = bright ? 'rgba(190, 214, 222, 0.3)' : 'rgba(52, 150, 162, 0.2)';
      ringCtx.lineWidth = Math.max(0.8, (bright ? 1.1 : 0.9) * unit);
      ringCtx.stroke();
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.drawImage(rings, 0, 0, size.width, size.height);

    // The living line: a faint teal body, a teal haze and a pale silver edge.
    outline(ctx, pts);
    ctx.fillStyle = 'rgba(30, 90, 100, 0.16)';
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(48, 150, 162, 0.14)';
    ctx.lineWidth = 7 * unit;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(70, 180, 190, 0.35)';
    ctx.lineWidth = 2.6 * unit;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(224, 236, 240, 0.9)';
    ctx.lineWidth = Math.max(1, 1.2 * unit);
    ctx.stroke();

    const stepT = Math.min(dt, 0.05);
    ctx.fillStyle = 'rgba(200, 218, 224, 0.35)';
    ctx.beginPath();
    for (let k = 0; k < snow.length; k++) {
      const s = snow[k];
      s.y += s.v * stepT * unit;
      s.x += Math.sin(time * 0.25 + s.ph) * 2.5 * stepT * unit;
      if (s.y > h + 4) { s.y = -4; s.x = rng.range(0, w); }
      ctx.moveTo(s.x + s.s * unit, s.y);
      ctx.arc(s.x, s.y, s.s * unit, 0, TAU);
    }
    ctx.fill();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
    done: function () { return doneAt >= 0 && clock > doneAt; },
  });
})();
