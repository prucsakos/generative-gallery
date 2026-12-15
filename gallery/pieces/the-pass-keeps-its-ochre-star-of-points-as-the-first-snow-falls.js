// The Pass Keeps Its Ochre Star of Points as the First Snow Falls: a strange attractor drawn point by
// point, read as snow falling on a mountain pass, in warm earth tones. Each new point follows from the
// last by x' = sin(a y) - cos(b x), y' = sin(c x) - cos(d y) (the Peter de Jong map), so the sequence
// wanders for ever without repeating, and thousands of points are plotted every frame. Where the points
// keep returning they pile up and glow, so the figure builds as drifting filaments of ember colour,
// tinted by how fast each point was moving, from sienna and terracotta through ochre to pale sand. The
// four constants drift very slowly, so the figure turns like a thing seen through weather. It hangs in a
// dusk sky behind two ranges of dark ridges that close in a pass, and over it all the first snow falls,
// slowly, in thin ivory flakes that drift on a breeze.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 2718;
  const POINTS_PER_FRAME = 9000;
  const FADE = 0.012; // share of the plotted light that fades each frame
  const HUES = [
    [10, 70, 42], // dark sienna
    [16, 78, 46], // terracotta
    [26, 82, 48], // burnt orange
    [36, 85, 50], // ochre
    [42, 70, 58], // pale sand
  ];
  const EXTENT = 2.1;
  const FLAKES = 260;

  // Add ?seed=<number> to the URL for a different pass.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let trail = null;
  let trailCtx = null;
  let sky = null;
  let ridges = null;
  let flakes = [];
  let x = 0.1;
  let y = 0.1;
  let time = 0;
  let fadeDebt = 0;
  let unit = 1;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function constants(t) {
    return {
      a: 1.641 + 0.07 * Math.sin(t * 0.031),
      b: 1.902 + 0.06 * Math.sin(t * 0.023 + 1),
      c: 0.316 + 0.05 * Math.sin(t * 0.017 + 2),
      d: 1.525 + 0.07 * Math.sin(t * 0.027 + 4),
    };
  }

  // A ridge line across the width: a sum of sines, lowest in the middle so the ridges close in a pass.
  function ridge(c, w, h, base, height, rough, color, rng) {
    const p1 = rng.range(0, TAU);
    const p2 = rng.range(0, TAU);
    c.beginPath();
    c.moveTo(0, h);
    for (let px = 0; px <= w; px += 6) {
      const u = px / w;
      const pass = 0.35 + 0.65 * Math.pow(Math.abs(u - 0.5) * 2, 1.3); // low at the middle
      const wob = 0.6 * Math.sin(u * 7 + p1) + 0.3 * Math.sin(u * 17 + p2) + 0.12 * Math.sin(u * 43 + p1 * 2);
      c.lineTo(px, base - height * pass * (0.7 + rough * wob));
    }
    c.lineTo(w, h);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }

  function setup(ctx, size) {
    const w = size.width;
    const h = size.height;
    unit = Math.min(w, h) / 800;
    const rng = Gallery.createRandom(seed);
    trail = document.createElement('canvas');
    trail.width = ctx.canvas.width;
    trail.height = ctx.canvas.height;
    trailCtx = trail.getContext('2d');
    trailCtx.setTransform(ctx.getTransform());
    time = 0;
    x = 0.1;
    y = 0.1;

    sky = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0c0806');
      g.addColorStop(0.55, '#1c120c');
      g.addColorStop(1, '#3a2316');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    ridges = layer(ctx, function (c) {
      ridge(c, w, h, h * 0.78, h * 0.3, 0.5, 'rgba(58, 36, 24, 0.9)', rng);
      ridge(c, w, h, h * 0.9, h * 0.3, 0.45, 'rgba(30, 18, 12, 0.96)', rng);
      ridge(c, w, h, h * 1.02, h * 0.25, 0.4, 'rgba(12, 7, 5, 1)', rng);
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(6, 3, 2, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });

    flakes = [];
    for (let i = 0; i < FLAKES; i++) {
      flakes.push({ x: rng.next() * w, y: rng.next() * h, d: rng.next(), ph: rng.range(0, TAU) });
    }
    for (let i = 0; i < 200; i++) plot(1 / 30, size);
  }

  function plot(dt, size) {
    time += dt;
    const c = trailCtx;
    // Fade in steps big enough to survive 8-bit rounding, or a grey haze is left behind.
    fadeDebt += FADE * dt * 60;
    if (fadeDebt >= 0.06) {
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'destination-out';
      c.globalAlpha = Math.min(0.6, fadeDebt);
      c.fillStyle = '#000';
      c.fillRect(0, 0, trail.width, trail.height);
      c.restore();
      fadeDebt = 0;
    }

    const k = constants(time);
    const cx = size.width / 2;
    const cy = size.height * 0.42;
    const sx = (size.width * 0.3) / EXTENT;
    const sy = (size.height * 0.4) / EXTENT;
    const dot = Math.max(1, 1.1 * unit);
    const buckets = HUES.map(function () {
      return [];
    });
    for (let i = 0; i < POINTS_PER_FRAME; i++) {
      const nx = Math.sin(k.a * y) - Math.cos(k.b * x);
      const ny = Math.sin(k.c * x) - Math.cos(k.d * y);
      const speed = Math.abs(nx - x) + Math.abs(ny - y);
      x = nx;
      y = ny;
      const bucket = Math.min(HUES.length - 1, Math.floor(speed * 1.2));
      buckets[bucket].push(cx + x * sx, cy - y * sy);
    }
    c.globalCompositeOperation = 'lighter';
    for (let b = 0; b < HUES.length; b++) {
      const pts = buckets[b];
      if (!pts.length) continue;
      const hc = HUES[b];
      c.fillStyle = 'hsla(' + hc[0] + ', ' + hc[1] + '%, ' + hc[2] + '%, 0.035)';
      c.beginPath();
      for (let j = 0; j < pts.length; j += 2) c.rect(pts[j], pts[j + 1], dot, dot);
      c.fill();
    }
    c.globalCompositeOperation = 'source-over';
  }

  function drawSnow(ctx, size, dt) {
    ctx.fillStyle = 'rgb(240, 230, 214)';
    for (const f of flakes) {
      const fall = (14 + 26 * f.d) * dt;
      f.y += fall;
      f.x += Math.sin(time * 0.5 + f.ph) * 9 * dt + 4 * dt;
      if (f.y > size.height + 4) {
        f.y = -4;
        f.x = Math.random() * size.width;
      }
      if (f.x > size.width + 4) f.x = -4;
      ctx.globalAlpha = 0.25 + 0.5 * f.d;
      const r = (0.7 + 1.5 * f.d) * unit;
      ctx.beginPath();
      ctx.arc(f.x, f.y, r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt) {
    const d = Math.min(dt, 0.05);
    plot(d, size);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sky, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(trail, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(ridges, 0, 0, size.width, size.height);
    drawSnow(ctx, size, d);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 260,
    setup: setup,
    draw: draw,
  });
})();
