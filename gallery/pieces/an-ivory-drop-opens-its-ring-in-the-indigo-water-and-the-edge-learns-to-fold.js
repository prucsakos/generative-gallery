// An Ivory Drop Opens Its Ring in the Indigo Water and the Edge Learns to Fold: differential growth of a closed line, read as ink dropped in
// water, in ivory lines on deep indigo. Differential growth is how a leaf edge ruffles or a brain coral folds: a closed line is a ring of points,
// each joined to its two neighbours by a spring and each pushed outward a little as it grows, while every point also pushes away from any other
// point that comes close. Where the line has room it grows smooth; once it is crowded it has nowhere to go but to buckle, and the buckles fold
// into more folds, as a drop of ink opens into the water. New points are added wherever the line stretches, and a gentle straightening keeps the
// folds broad and rounded. Three drops fall, one after another, at different places, and each opens its own ring; the rings overlap freely, like
// inks of the same colour laid over one another. Every few seconds each ring leaves its outline behind as a faint contour, so the water keeps the
// history of every edge. The living line is drawn as a pale ivory edge with a soft haze, over a faint ivory body.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3535;
  const CYCLE = 250;
  const START_COUNT = 24;
  const MAX_POINTS = 460;
  const GROW_SECONDS = 150; // time for each drop's allowance of points to reach its full size
  const STEPS_PER_SECOND = 120;
  const RING_EVERY = 4; // seconds between the contours left behind
  const STRAIGHTEN = 0.035; // share of the way each point is eased toward the middle of its neighbours, each step

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  // Where each drop falls (as fractions of the window), when, and how far it may spread.
  const DROPS = [
    { fx: 0.34, fy: 0.5, at: 0, rx: 0.3, ry: 0.47 },
    { fx: 0.7, fy: 0.42, at: 14, rx: 0.28, ry: 0.46 },
    { fx: 0.52, fy: 0.64, at: 30, rx: 0.26, ry: 0.4 },
  ];

  const ticker = Gallery.createTicker(STEPS_PER_SECOND);
  let blooms = [];
  let w = 0;
  let h = 0;
  let unit = 1;
  let backdrop = null;
  let front = null;
  let rings = null;
  let ringCtx = null;
  let clock = 0;
  let doneAt = -1;

  function makeBloom(d) {
    const options = {
      startRadius: 0.03,
      edgeRest: 0.015,
      edgeSplit: 0.0165,
      repelRange: 0.046,
      repelPush: 0.7,
      spring: 2.0,
      growth: 0.00005,
      damping: 0.92,
      maxPoints: START_COUNT,
    };
    return { d: d, options: options, loop: Gallery.createGrowingLoop(options), nextRing: 0, count: 0 };
  }

  function outline(c, pts) {
    // A smooth closed curve through the middles of the edges.
    const n = pts.length;
    c.beginPath();
    c.moveTo((pts[n - 1].x + pts[0].x) / 2, (pts[n - 1].y + pts[0].y) / 2);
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
    unit = Gallery.unitOf(w, h);
    blooms = DROPS.map(makeBloom);
    for (const b of blooms) {
      b.options.maxPoints = START_COUNT;
      b.loop.reset(size, START_COUNT);
      const ox = b.d.fx * w - w / 2;
      const oy = b.d.fy * h - h / 2;
      for (const p of b.loop.points) {
        p.x += ox + rng.range(-1.2, 1.2) * unit;
        p.y += oy + rng.range(-1.2, 1.2) * unit;
      }
      b.nextRing = b.d.at + 2;
      b.count = 0;
    }
    ticker.reset();
    clock = 0;
    doneAt = -1;
    backdrop = Gallery.layer(ctx, function (c) {
      Gallery.fillLinearSky(c, { width: w, height: h }, '#0c1038', '#070a26');
      Gallery.fillRadialFade(c, w * 0.5, h * 0.5, 0, Math.hypot(w, h) * 0.5, 'rgba(60, 70, 170, 0.22)', 'rgba(60, 70, 170, 0)', w, h);
    });
    front = Gallery.layer(ctx, function (c) {
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.42, Math.hypot(w, h) * 0.62, 'rgba(3, 4, 16, 0)', 'rgba(3, 4, 16, 0.6)', w, h);
      Gallery.scatterGrain(c, rng, w, h, { divisor: 24, min: 6000, max: 40000, light: '255, 246, 224', lightAlpha: [0.02, 0.06], dark: '0, 0, 10', darkAlpha: [0.08, 0.2] });
    });
    rings = Gallery.layer(ctx, function () {});
    ringCtx = rings.getContext('2d');
    ringCtx.lineJoin = 'round';
  }

  // Differential growth needs a force that straightens the line again, or it crumples into fine scribble.
  function straighten(pts) {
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

  // A soft wall: points outside an ellipse round the drop's own centre are eased back, and the line is kept centred on the drop.
  function keepInside(pts, d) {
    let cx = 0;
    let cy = 0;
    for (const p of pts) { cx += p.x; cy += p.y; }
    cx /= pts.length;
    cy /= pts.length;
    const mx = d.fx * w;
    const my = d.fy * h;
    const ex = w * d.rx;
    const ey = h * d.ry;
    const dx0 = (mx - cx) * 0.004;
    const dy0 = (my - cy) * 0.004;
    for (const p of pts) {
      p.x += dx0;
      p.y += dy0;
      const qx = (p.x - mx) / ex;
      const qy = (p.y - my) / ey;
      const q = Math.sqrt(qx * qx + qy * qy);
      if (q > 1) {
        const k = 0.06 * (q - 1);
        p.x -= (p.x - mx) * k;
        p.y -= (p.y - my) * k;
      }
    }
  }

  function draw(ctx, size, dt, time) {
    clock = time;
    const steps = ticker.ticks(Math.min(dt, 0.1));
    let allFull = true;
    for (const b of blooms) {
      const g = Gallery.clamp((time - b.d.at) / GROW_SECONDS, 0, 1);
      if (g < 1) allFull = false;
      if (time < b.d.at) continue;
      b.options.maxPoints = Math.round(START_COUNT + (MAX_POINTS - START_COUNT) * Math.pow(g, 0.8));
      for (let s = 0; s < steps; s++) {
        b.loop.step();
        straighten(b.loop.points);
        keepInside(b.loop.points, b.d);
      }
      if (time >= b.nextRing) {
        b.nextRing = time + RING_EVERY;
        b.count++;
        outline(ringCtx, b.loop.points);
        ringCtx.strokeStyle = b.count % 4 === 0 ? 'rgba(240, 232, 212, 0.26)' : 'rgba(214, 208, 232, 0.14)';
        ringCtx.lineWidth = Math.max(0.8, (b.count % 4 === 0 ? 1.1 : 0.9) * unit);
        ringCtx.stroke();
      }
    }
    if (allFull && doneAt < 0) doneAt = time + 14;

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.drawImage(rings, 0, 0, size.width, size.height);
    ctx.lineJoin = 'round';
    for (const b of blooms) {
      if (time < b.d.at) continue;
      const fade = Gallery.clamp((time - b.d.at) / 3, 0, 1);
      outline(ctx, b.loop.points);
      ctx.fillStyle = 'rgba(214, 214, 245, ' + (0.07 * fade).toFixed(3) + ')';
      ctx.fill();
      ctx.strokeStyle = 'rgba(190, 192, 245, ' + (0.12 * fade).toFixed(3) + ')';
      ctx.lineWidth = 7 * unit;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(238, 230, 212, ' + (0.9 * fade).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1, 1.3 * unit);
      ctx.stroke();
    }
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
    done: function () { return doneAt >= 0 && clock > doneAt; },
  });
})();
