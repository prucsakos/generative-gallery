// The Scarf Unwinds Its Violet Orbit Into the Orange Evening Air: a strange attractor drawn point by point, read
// as a silk scarf in slow air, in a sunset gradient from violet to orange. The Aizawa attractor is a path that
// follows three simple formulas, never repeats and never settles, and winds round a centre in a shape like
// a spinning top with a thread through it. A single point moving on it draws only a line, but a whole row of
// points started side by side on a short line is carried by the same formulas into a ribbon, and the ribbon
// folds and twists as the flow pulls its edges apart, so it reads as a silk scarf turning in slow air. Here
// 640 points are started along a short line, each leaves a fine light trail that fades slowly, and the trails
// are added together, so the silk is bright where the ribbon is seen edge on and soft where it lies broad.
// Every eighteen seconds the row is launched again from where the last one was, so there is always a fresh
// ribbon unwinding. The colour goes from violet at one edge of the ribbon, through rose and magenta, to
// orange at the other, and the whole figure turns slowly about its upright axis.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 7373;
  const POINTS = 640;
  const SUBSTEPS = 4; // steps of the formulas taken each frame
  const STEP = 0.0062; // time advanced by each step
  const RELAUNCH = 18; // seconds between launches of the row
  const FADE_PER_SECOND = 0.13; // share of the trail that fades each second

  // The constants of the Aizawa formulas.
  const A = 0.95;
  const B = 0.7;
  const C = 0.6;
  const D = 3.5;
  const E = 0.25;
  const F = 0.1;

  // The colour across the ribbon, from one edge to the other: violet, orchid, rose, orange, gold.
  const STOPS = [
    [112, 52, 214],
    [188, 70, 200],
    [244, 84, 150],
    [255, 140, 70],
    [255, 190, 96],
  ];
  const BUCKETS = 24;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let ex = null; // the points' positions in the formulas' space
  let ey = null;
  let ez = null;
  let sx0 = null; // their screen positions at the start of a frame
  let sy0 = null;
  let trail = null;
  let trailCtx = null;
  let bg = null;
  let veil = null;
  let fadeDebt = 0;
  let nextLaunch = 0;
  let origin = [0.1, 0.0, 0.2];

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function colourAt(u) {
    const t = Math.min(0.9999, Math.max(0, u)) * (STOPS.length - 1);
    const i = Math.floor(t);
    const f = t - i;
    const a = STOPS[i];
    const b = STOPS[i + 1];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  }
  const COLOURS = [];
  for (let k = 0; k < BUCKETS; k++) {
    const c = colourAt((k + 0.5) / BUCKETS);
    COLOURS.push('rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',0.2)');
  }

  // One step of the Aizawa formulas by the midpoint rule.
  function advance(i) {
    const x = ex[i];
    const y = ey[i];
    const z = ez[i];
    const dx = (z - B) * x - D * y;
    const dy = D * x + (z - B) * y;
    const dz = C + A * z - (z * z * z) / 3 - (x * x + y * y) * (1 + E * z) + F * z * x * x * x;
    const mx = x + dx * STEP * 0.5;
    const my = y + dy * STEP * 0.5;
    const mz = z + dz * STEP * 0.5;
    ex[i] = x + ((mz - B) * mx - D * my) * STEP;
    ey[i] = y + (D * mx + (mz - B) * my) * STEP;
    ez[i] = z + (C + A * mz - (mz * mz * mz) / 3 - (mx * mx + my * my) * (1 + E * mz) + F * mz * mx * mx * mx) * STEP;
  }

  // The figure turned about its upright (z) axis, then tipped a little toward the viewer.
  let cosT = 1;
  let sinT = 0;
  let scaleX = 1;
  let scaleY = 1;
  function project(i, out) {
    const x = ex[i] * cosT - ey[i] * sinT;
    const y = ex[i] * sinT + ey[i] * cosT;
    out[0] = w / 2 + x * scaleX;
    out[1] = h * 0.5 - (ez[i] - 0.45) * scaleY + y * scaleY * 0.28;
  }

  // Launches the row of points along a short line, starting from a point near the attractor.
  function launch() {
    const ox = origin[0];
    const oy = origin[1];
    const oz = origin[2];
    const dirx = rng.range(-1, 1);
    const diry = rng.range(-1, 1);
    const dirz = rng.range(-0.6, 0.6);
    const len = Math.hypot(dirx, diry, dirz) || 1;
    for (let i = 0; i < POINTS; i++) {
      const t = (i / (POINTS - 1) - 0.5) * 0.16;
      ex[i] = ox + (dirx / len) * t;
      ey[i] = oy + (diry / len) * t;
      ez[i] = oz + (dirz / len) * t;
    }
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    ex = new Float64Array(POINTS);
    ey = new Float64Array(POINTS);
    ez = new Float64Array(POINTS);
    sx0 = new Float32Array(POINTS);
    sy0 = new Float32Array(POINTS);
    // Settle one point onto the attractor first, so the row starts on it.
    const settle = { x: 0.1, y: 0.0, z: 0.2 };
    ex[0] = settle.x;
    ey[0] = settle.y;
    ez[0] = settle.z;
    for (let k = 0; k < 3000; k++) advance(0);
    origin = [ex[0], ey[0], ez[0]];
    launch();
    nextLaunch = RELAUNCH;
    fadeDebt = 0;
    scaleY = Math.min(h * 0.42, w * 0.34);
    scaleX = Math.min(Math.min(w, h) * 0.52, w * 0.4) * Math.min(1.45, 0.8 + (w / h) * 0.35);

    trail = document.createElement('canvas');
    trail.width = ctx.canvas.width;
    trail.height = ctx.canvas.height;
    trailCtx = trail.getContext('2d');
    trailCtx.setTransform(ctx.getTransform());
    trailCtx.lineCap = 'round';

    bg = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0c0522');
      g.addColorStop(0.7, '#1a0930');
      g.addColorStop(1, '#2b0f2a');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    veil = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      g.addColorStop(0, 'rgba(0, 0, 0, 0)');
      g.addColorStop(1, 'rgba(4, 1, 12, 0.65)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
  }

  function draw(ctx, size, dt, time) {
    const turn = time * 0.035;
    cosT = Math.cos(turn);
    sinT = Math.sin(turn);

    // The trail fades in steps big enough to survive 8-bit rounding, or a grey haze is left behind.
    fadeDebt += FADE_PER_SECOND * Math.min(dt, 0.05);
    if (fadeDebt >= 0.05) {
      trailCtx.save();
      trailCtx.setTransform(1, 0, 0, 1, 0, 0);
      trailCtx.globalCompositeOperation = 'destination-out';
      trailCtx.globalAlpha = Math.min(0.5, fadeDebt);
      trailCtx.fillStyle = '#000';
      trailCtx.fillRect(0, 0, trail.width, trail.height);
      trailCtx.restore();
      fadeDebt = 0;
    }

    // Every so often the row is launched again from where the middle of the last one now is.
    if (time >= nextLaunch) {
      origin = [ex[POINTS >> 1], ey[POINTS >> 1], ez[POINTS >> 1]];
      launch();
      nextLaunch = time + RELAUNCH;
      for (let i = 0; i < POINTS; i++) sx0[i] = NaN;
    }

    // Each point takes a few steps, and a line is drawn from where it was to where it is, one colour at a time.
    const buckets = [];
    for (let k = 0; k < BUCKETS; k++) buckets.push(new Path2D());
    const pos = [0, 0];
    for (let i = 0; i < POINTS; i++) {
      project(i, pos);
      const fromX = Number.isNaN(sx0[i]) ? pos[0] : sx0[i];
      const fromY = Number.isNaN(sx0[i]) ? pos[1] : sy0[i];
      for (let k = 0; k < SUBSTEPS; k++) advance(i);
      project(i, pos);
      sx0[i] = pos[0];
      sy0[i] = pos[1];
      const b = buckets[Math.min(BUCKETS - 1, Math.floor((i / (POINTS - 1)) * BUCKETS))];
      b.moveTo(fromX, fromY);
      b.lineTo(pos[0], pos[1]);
    }
    trailCtx.globalCompositeOperation = 'lighter';
    trailCtx.lineWidth = Math.max(0.8, 1.1 * unit);
    for (let k = 0; k < BUCKETS; k++) {
      trailCtx.strokeStyle = COLOURS[k];
      trailCtx.stroke(buckets[k]);
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);
    ctx.drawImage(trail, 0, 0, size.width, size.height);
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 220,
    setup: setup,
    draw: draw,
  });
})();
