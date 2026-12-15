// The Flock Draws Its Ivory Migration Through the Indigo Dusk: a strange attractor drawn point by
// point, read as migrating birds, in ivory lines on deep indigo. The Halvorsen attractor is a path that
// follows three simple formulas, never repeats and never settles, and loops three times round a centre.
// Here three hundred birds all follow it. They start in a small cloud, and the formulas pull them apart
// into a long stream that folds back through itself, as a flock does in the sky. Each bird leaves a fine
// ivory trail, which fades slowly, so the stream is drawn point by point as a skein of lines, and each
// bird itself is a small ivory chevron whose wings beat. The whole figure turns slowly about its upright
// axis, and the birds nearer the eye are larger and brighter.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 4040;
  const A = 1.89; // the constant of the Halvorsen formulas
  const BIRDS = 300;
  const STEP = 0.0042; // time advanced by each step of the formulas
  const SUBSTEPS = 3; // steps taken each frame
  const FADE = 0.01; // share of the trail that fades each frame
  const TURN = 0.03; // radians a second the figure turns
  const IVORY = '244, 236, 214';

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let birds = [];
  let trail = null;
  let trailCtx = null;
  let bg = null;
  let veil = null;
  let fadeDebt = 0;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  // One step of the Halvorsen formulas by the midpoint rule.
  function advance(b) {
    const dx = -A * b.x - 4 * b.y - 4 * b.z - b.y * b.y;
    const dy = -A * b.y - 4 * b.z - 4 * b.x - b.z * b.z;
    const dz = -A * b.z - 4 * b.x - 4 * b.y - b.x * b.x;
    const mx = b.x + dx * STEP * 0.5;
    const my = b.y + dy * STEP * 0.5;
    const mz = b.z + dz * STEP * 0.5;
    b.x += (-A * mx - 4 * my - 4 * mz - my * my) * STEP;
    b.y += (-A * my - 4 * mz - 4 * mx - mz * mz) * STEP;
    b.z += (-A * mz - 4 * mx - 4 * my - mx * mx) * STEP;
  }

  // The figure turned about the upright (z) axis, as screen x, screen y and depth.
  function project(x, y, z, cos, sin, scale) {
    const rx = x * cos - y * sin;
    const ry = x * sin + y * cos;
    const depth = ry; // toward or away from the eye
    const persp = 1 + depth * 0.045;
    return [w / 2 + (rx * scale) * persp, h * 0.5 - z * scale * persp * 0.92 + 0 * depth, depth];
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const rng = Gallery.createRandom(seed);
    birds = [];
    // The birds start in a small cloud near one point of the attractor, then the formulas pull them apart.
    const sx = rng.range(-3, -1);
    const sy = rng.range(-1, 1);
    const sz = rng.range(0, 2);
    for (let i = 0; i < BIRDS; i++) {
      const b = {
        x: sx + rng.range(-0.25, 0.25),
        y: sy + rng.range(-0.25, 0.25),
        z: sz + rng.range(-0.25, 0.25),
        px: 0,
        py: 0,
        vx: 1,
        vy: 0,
        phase: rng.range(0, TAU),
      };
      for (let k = 0; k < 200; k++) advance(b); // settle onto the attractor
      birds.push(b);
    }
    trail = document.createElement('canvas');
    trail.width = ctx.canvas.width;
    trail.height = ctx.canvas.height;
    trailCtx = trail.getContext('2d');
    trailCtx.setTransform(ctx.getTransform());
    trailCtx.lineCap = 'round';
    fadeDebt = 0;

    bg = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#171049');
      g.addColorStop(1, '#080530');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    veil = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      g.addColorStop(0, 'rgba(0, 0, 0, 0)');
      g.addColorStop(1, 'rgba(3, 2, 20, 0.7)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
  }

  function draw(ctx, size, dt, time) {
    const turn = time * TURN;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const scale = Math.min(w, h) / 12.5;

    // The trail fades in steps big enough to survive 8-bit rounding, or a grey haze is left behind.
    fadeDebt += FADE * Math.min(dt, 0.05) * 60;
    if (fadeDebt >= 0.06) {
      trailCtx.save();
      trailCtx.setTransform(1, 0, 0, 1, 0, 0);
      trailCtx.globalCompositeOperation = 'destination-out';
      trailCtx.globalAlpha = Math.min(0.6, fadeDebt);
      trailCtx.fillStyle = '#000';
      trailCtx.fillRect(0, 0, trail.width, trail.height);
      trailCtx.restore();
      fadeDebt = 0;
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);

    for (const b of birds) {
      const before = project(b.x, b.y, b.z, cos, sin, scale);
      for (let k = 0; k < SUBSTEPS; k++) advance(b);
      const after = project(b.x, b.y, b.z, cos, sin, scale);
      const near = Math.min(1, Math.max(0, 0.5 + after[2] * 0.09));
      trailCtx.strokeStyle = 'rgba(' + IVORY + ',' + (0.1 + 0.22 * near).toFixed(3) + ')';
      trailCtx.lineWidth = (0.6 + 0.7 * near) * unit;
      trailCtx.beginPath();
      trailCtx.moveTo(before[0], before[1]);
      trailCtx.lineTo(after[0], after[1]);
      trailCtx.stroke();
      b.px = after[0];
      b.py = after[1];
      b.vx = after[0] - before[0];
      b.vy = after[1] - before[1];
      b.near = near;
    }
    ctx.drawImage(trail, 0, 0, size.width, size.height);

    // Each bird: a small chevron pointing along its flight, the wings beating.
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const b of birds) {
      const len = Math.hypot(b.vx, b.vy) || 1;
      const bx = -b.vx / len;
      const by = -b.vy / len;
      const flap = 0.62 + 0.28 * Math.sin(time * 2.6 + b.phase);
      const s = (3.2 + 4.2 * b.near) * unit;
      const ca = Math.cos(flap);
      const sa = Math.sin(flap);
      ctx.strokeStyle = 'rgba(' + IVORY + ',' + (0.4 + 0.55 * b.near).toFixed(3) + ')';
      ctx.lineWidth = (0.9 + 0.7 * b.near) * unit;
      ctx.beginPath();
      ctx.moveTo(b.px + (bx * ca - by * sa) * s, b.py + (bx * sa + by * ca) * s);
      ctx.lineTo(b.px, b.py);
      ctx.lineTo(b.px + (bx * ca + by * sa) * s, b.py + (-bx * sa + by * ca) * s);
      ctx.stroke();
    }
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 260,
    setup: setup,
    draw: draw,
  });
})();
