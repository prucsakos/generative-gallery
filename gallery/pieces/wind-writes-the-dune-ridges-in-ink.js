// Wind Writes the Dune Ridges in Ink: differential growth of a closed line,
// drawn as the ridges of desert dunes, in monochrome. A small loop grows as each
// edge lengthens and splits, and its points push one another apart, so the line
// folds. A steady wind shears the loop sideways, so it stretches into a crescent
// like a dune. Every few seconds the loop's outline is kept as a faint ridge, and
// the kept ridges drift on with the wind, so the window fills with nested
// crescents like the ridge lines of a dune field. Ink on pale paper, with a fine
// grain.
(function () {
  'use strict';

  const DEFAULT_SEED = 4141;
  const PAPER_TOP = '#efeeea';
  const PAPER_BOTTOM = '#e0ded8';
  const INK = '#1f1f1f';
  const START_COUNT = 24;
  const STEPS_PER_FRAME = 2; // two fixed steps per frame keep the growth slow and stable
  const CYCLE = 110; // seconds from the start loop to the full dune field, then it begins again
  const SHEAR = 90; // strength of the wind's shear, in pixels per second per shorter-side unit
  const SHEAR_GUST = 0.4; // how much the wind swells and eases, as a fraction
  const RIDGE_EVERY = 5; // seconds between kept ridges
  const MAX_RIDGES = 9; // oldest ridges are dropped past this many; more makes every frame too slow
  const RIDGE_STEP = 3; // a kept ridge stores every third point of the outline
  const RIDGE_DRIFT = 5; // pixels per second the kept ridges drift with the wind

  // Add ?seed=<number> to the URL for a different field of dunes.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const loop = Gallery.createGrowingLoop({
    startRadius: 0.035,
    edgeRest: 0.012,
    edgeSplit: 0.018,
    repelRange: 0.03,
    repelPush: 0.9,
    spring: 2.2,
    growth: 0.00004,
    damping: 0.92,
    maxPoints: 420,
  });

  let cycleStart = 0;
  let lastRidge = 0;
  let ridges = []; // kept outlines: { xs, ys, born }
  let short = 1;

  function reset(size, time) {
    loop.reset(size, START_COUNT);
    cycleStart = time;
    lastRidge = time;
    ridges = [];
  }

  function setup(ctx, size) {
    short = Math.min(size.width, size.height);
    reset(size, 0);
  }

  function windAt(time) {
    return SHEAR * (1 + SHEAR_GUST * Math.sin(time * 0.25));
  }

  // The wind shears the loop: points above its centre are carried one way and
  // points below the other, so it bends into a crescent. The loop is then
  // re-centred, so the crescent stays in view.
  function blowPoints(points, size, dt, time) {
    const n = points.length;
    let cy = 0;
    for (const p of points) cy += p.y;
    cy /= n;

    const shear = (windAt(time) * dt) / short;
    for (const p of points) p.x += shear * (p.y - cy);

    let mx = 0;
    let my = 0;
    for (const p of points) {
      mx += p.x;
      my += p.y;
    }
    mx = mx / n - size.width / 2;
    my = my / n - size.height / 2;
    for (const p of points) {
      p.x -= mx;
      p.y -= my;
    }
  }

  // Keeps the loop's outline as a ridge.
  function keepRidge(points, time) {
    const count = Math.ceil(points.length / RIDGE_STEP);
    const xs = new Float32Array(count);
    const ys = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      xs[i] = points[i * RIDGE_STEP].x;
      ys[i] = points[i * RIDGE_STEP].y;
    }
    ridges.push({ xs: xs, ys: ys, born: time });
    if (ridges.length > MAX_RIDGES) ridges.shift();
  }

  function strokeOutline(ctx, xs, ys, dx) {
    ctx.beginPath();
    for (let i = 0; i < xs.length; i++) {
      if (i === 0) {
        ctx.moveTo(xs[i] + dx, ys[i]);
      } else {
        ctx.lineTo(xs[i] + dx, ys[i]);
      }
    }
    ctx.closePath();
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, PAPER_TOP, PAPER_BOTTOM);

    if (time - cycleStart > CYCLE + 10) {
      reset(size, time);
    }
    for (let s = 0; s < STEPS_PER_FRAME; s++) {
      loop.step();
    }
    const points = loop.points;
    blowPoints(points, size, dt, time);

    if (time - lastRidge > RIDGE_EVERY) {
      keepRidge(points, time);
      lastRidge = time;
    }

    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;

    // The kept ridges, fainter the older they are, drifting with the wind.
    ctx.lineWidth = 0.9;
    for (let r = 0; r < ridges.length; r++) {
      const ridge = ridges[r];
      const age = (time - ridge.born) / (MAX_RIDGES * RIDGE_EVERY);
      ctx.globalAlpha = Math.max(0.06, 0.5 * (1 - age));
      strokeOutline(ctx, ridge.xs, ridge.ys, RIDGE_DRIFT * (time - ridge.born));
    }

    // The living loop, in full ink.
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    points.forEach(function (p, i) {
      if (i === 0) {
        ctx.moveTo(p.x, p.y);
      } else {
        ctx.lineTo(p.x, p.y);
      }
    });
    ctx.closePath();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
