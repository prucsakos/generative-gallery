// A Scarf of Neon Silk Slips Through Slow Wells of Air: a particle system pulled by moving
// gravity wells. Thousands of particles enter from the left edge in coloured bands, like the
// threads of a scarf, and drift on a faint wind. Four invisible wells move slowly across the
// window on their own looping paths, each pulling every particle toward it with a softened
// inverse-square force and a little sideways push. The bands bend round the wells, wind into
// spirals, and shear into ribbons. Each particle leaves a long fading trail, so the ribbons
// read as folds of silk. Neon colours on near black.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 3141;
  const BUCKETS = 14;
  const NEON = [
    [255, 46, 196], // magenta
    [150, 90, 255], // violet
    [48, 214, 255], // cyan
    [80, 255, 176], // mint
    [255, 90, 150], // hot pink
  ];
  const DRAG = 0.992;
  const FADE = 0.032; // share of the trail wiped each frame
  const PRE_ROLL = 260;

  // Add ?seed=<number> to the URL for a different scarf.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const thumb = document.documentElement.classList.contains('is-thumb');

  let w = 0;
  let h = 0;
  let unit = 1;
  let n = 0;
  let X, Y, PX, PY, VX, VY, ROW, BUCKET;
  let wells = [];
  let trail = null;
  let trailCtx = null;
  let ground = null;
  let veil = null;
  let rng;
  let frameNo = 0;
  const COLOURS = [];

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function neonAt(t) {
    const k = ((t % 1) + 1) % 1 * NEON.length;
    const i = Math.floor(k);
    const f = k - i;
    const a = NEON[i % NEON.length];
    const b = NEON[(i + 1) % NEON.length];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  }
  for (let b = 0; b < BUCKETS; b++) COLOURS.push(neonAt((b + 0.5) / BUCKETS));

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function respawn(i, anywhere) {
    const u = ROW[i];
    X[i] = anywhere ? rng.next() * w : -rng.range(4, 30);
    // The scarf's threads: a gentle wave, so the bands are not ruler straight.
    Y[i] = h * (0.06 + 0.88 * u) + Math.sin(u * 17 + X[i] * 0.004) * 0.02 * h + rng.range(-2, 2);
    PX[i] = X[i];
    PY[i] = Y[i];
    VX[i] = (0.7 + 0.5 * rng.next()) * unit;
    VY[i] = rng.range(-0.15, 0.15) * unit;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    rng = Gallery.createRandom(seed);
    n = thumb ? 1800 : Math.round(clamp((w * h) / 140, 3000, 9000));
    X = new Float32Array(n);
    Y = new Float32Array(n);
    PX = new Float32Array(n);
    PY = new Float32Array(n);
    VX = new Float32Array(n);
    VY = new Float32Array(n);
    ROW = new Float32Array(n);
    BUCKET = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      ROW[i] = rng.next();
      BUCKET[i] = clamp((ROW[i] * BUCKETS) | 0, 0, BUCKETS - 1);
      respawn(i, true);
    }

    // The wells: each loops across the window on its own slow Lissajous path.
    wells = [];
    for (let k = 0; k < 4; k++) {
      wells.push({
        cx: w * rng.range(0.38, 0.62),
        cy: h * rng.range(0.4, 0.6),
        ax: w * rng.range(0.22, 0.34),
        ay: h * rng.range(0.2, 0.3),
        fx: rng.range(0.028, 0.055),
        fy: rng.range(0.022, 0.05),
        px: rng.range(0, TAU),
        py: rng.range(0, TAU),
        g: rng.range(0.8, 1.3),
        spin: rng.range(0.25, 0.5) * (k % 2 ? 1 : -1),
        x: 0,
        y: 0,
      });
    }

    ground = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      g.addColorStop(0, '#0b0714');
      g.addColorStop(1, '#030207');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 4, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    trail = document.createElement('canvas');
    trail.width = ctx.canvas.width;
    trail.height = ctx.canvas.height;
    trailCtx = trail.getContext('2d');
    trailCtx.setTransform(ctx.getTransform());

    frameNo = 0;
    for (let s = 0; s < PRE_ROLL; s++) {
      step();
      if (s > PRE_ROLL - 70) drawTrail(false);
    }
  }

  function moveWells(t) {
    for (const k of wells) {
      k.x = k.cx + Math.sin(t * k.fx + k.px) * k.ax;
      k.y = k.cy + Math.sin(t * k.fy + k.py) * k.ay;
    }
  }

  function step() {
    frameNo++;
    const t = frameNo / 60;
    moveWells(t);
    const eps = 46 * unit;
    const eps2 = eps * eps;
    const G = 150 * unit * unit * unit;
    const wind = 0.013 * unit;
    const maxV = 2.3 * unit;
    for (let i = 0; i < n; i++) {
      let x = X[i];
      let y = Y[i];
      let ax = wind;
      let ay = Math.sin(x * 0.004 + t * 0.2) * wind * 0.5;
      let dead = false;
      for (let k = 0; k < wells.length; k++) {
        const q = wells[k];
        const dx = q.x - x;
        const dy = q.y - y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 36 * unit * unit) dead = true;
        const inv = q.g * G / Math.pow(d2 + eps2, 1.5);
        ax += dx * inv - dy * inv * q.spin;
        ay += dy * inv + dx * inv * q.spin;
      }
      let vx = (VX[i] + ax) * DRAG;
      let vy = (VY[i] + ay) * DRAG;
      const sp = Math.sqrt(vx * vx + vy * vy);
      if (sp > maxV) {
        vx *= maxV / sp;
        vy *= maxV / sp;
      }
      VX[i] = vx;
      VY[i] = vy;
      PX[i] = x;
      PY[i] = y;
      x += vx;
      y += vy;
      X[i] = x;
      Y[i] = y;
      if (dead || x < -40 || x > w + 40 || y < -40 || y > h + 40) respawn(i, false);
    }
  }

  function drawTrail(fade) {
    if (fade) {
      trailCtx.globalCompositeOperation = 'destination-out';
      trailCtx.fillStyle = 'rgba(0, 0, 0,' + FADE + ')';
      trailCtx.fillRect(0, 0, w, h);
    }
    trailCtx.globalCompositeOperation = 'lighter';
    trailCtx.lineCap = 'round';
    trailCtx.lineWidth = 1.25 * unit;
    const paths = [];
    for (let b = 0; b < BUCKETS; b++) paths.push(new Path2D());
    for (let i = 0; i < n; i++) {
      if (Math.abs(X[i] - PX[i]) > 60 || Math.abs(Y[i] - PY[i]) > 60) continue; // a respawn, not a stroke
      const p = paths[BUCKET[i]];
      p.moveTo(PX[i], PY[i]);
      p.lineTo(X[i], Y[i]);
    }
    for (let b = 0; b < BUCKETS; b++) {
      const c = COLOURS[b];
      trailCtx.strokeStyle = 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',0.36)';
      trailCtx.stroke(paths[b]);
    }
  }

  function draw(ctx, size) {
    step();
    drawTrail(true);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(ground, 0, 0, size.width, size.height);

    // Each well: the faintest pulse of light, so the eye can find what is bending the silk.
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < wells.length; k++) {
      const q = wells[k];
      const r = 90 * unit;
      const col = COLOURS[(k * 3 + 2) % BUCKETS];
      const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
      g.addColorStop(0, 'rgba(' + (col[0] | 0) + ',' + (col[1] | 0) + ',' + (col[2] | 0) + ',0.08)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(q.x - r, q.y - r, r * 2, r * 2);
    }
    ctx.drawImage(trail, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: 240,
  });
})();
