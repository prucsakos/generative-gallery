// The Blue Knot Turns Its Slow Phases Above the Snowed Pass and One Ember: Lissajous curves with
// drifting phases, read as snow falling on a mountain pass, in deep blues with one warm accent. A
// Lissajous curve is the path of a point that swings across by sin(3t + p) and up and down by
// sin(2t + q), a knot that closes after one turn of t. Here the phase p drifts slowly, so the knot turns
// itself inside out, and twenty-six copies of it, each with a phase a little behind the last, are drawn
// in a gradient from deep blue to ice, so the knot sweeps out a ribbon of silk-thin lines. One curve of
// another phase is amber. It is the only warm thing in the piece, and it passes through the blue knot
// and out of it again. Two dark blue ranges of ridges close in a pass below, and the snow falls slowly.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3030;
  const COPIES = 26;
  const POINTS = 720;
  const FLAKES = 240;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let bg = null;
  let ridges = null;
  let flakes = [];
  let blues = [];

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function ridge(c, base, height, rough, fill, rim) {
    const p1 = rng.range(0, TAU);
    const p2 = rng.range(0, TAU);
    const pts = [];
    for (let px = 0; px <= w; px += 6) {
      const u = px / w;
      const pass = 0.3 + 0.7 * Math.pow(Math.abs(u - 0.5) * 2, 1.3);
      const wob = 0.6 * Math.sin(u * 7 + p1) + 0.3 * Math.sin(u * 17 + p2) + 0.12 * Math.sin(u * 43 + p1 * 2);
      pts.push([px, base - height * pass * (0.7 + rough * wob)]);
    }
    c.beginPath();
    c.moveTo(0, h);
    for (const p of pts) c.lineTo(p[0], p[1]);
    c.lineTo(w, h);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    c.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) c.moveTo(pts[i][0], pts[i][1]);
      else c.lineTo(pts[i][0], pts[i][1]);
    }
    c.strokeStyle = rim;
    c.lineWidth = Math.max(1, unit);
    c.stroke();
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    // Deep blue at the old end of the ribbon, brightening to ice at the new end.
    blues = [];
    for (let i = 0; i < COPIES; i++) {
      const t = i / (COPIES - 1);
      const r = Math.round(30 + 150 * t * t);
      const g = Math.round(60 + 150 * t * t);
      const b = Math.round(150 + 90 * t);
      blues.push('rgba(' + r + ',' + g + ',' + b + ',' + (0.1 + 0.34 * t).toFixed(3) + ')');
    }
    bg = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#040719');
      g.addColorStop(0.6, '#0a1236');
      g.addColorStop(1, '#16224f');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    ridges = layer(ctx, function (c) {
      ridge(c, h * 0.84, h * 0.26, 0.5, 'rgba(14, 24, 62, 0.95)', 'rgba(150, 190, 255, 0.28)');
      ridge(c, h * 0.94, h * 0.26, 0.45, 'rgba(8, 14, 40, 0.97)', 'rgba(120, 160, 240, 0.2)');
      ridge(c, h * 1.05, h * 0.22, 0.4, 'rgb(4, 7, 22)', 'rgba(0,0,0,0)');
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(2, 3, 14, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    flakes = [];
    for (let i = 0; i < FLAKES; i++) flakes.push({ x: rng.next() * w, y: rng.next() * h, d: rng.next(), ph: rng.range(0, TAU) });
  }

  // One Lissajous curve, 3 swings across to 2 up and down, with the phase p of the horizontal swing.
  function curve(ctx, cx, cy, rx, ry, p, q) {
    ctx.beginPath();
    for (let i = 0; i <= POINTS; i++) {
      const t = (i / POINTS) * TAU;
      const x = cx + Math.sin(3 * t + p) * rx;
      const y = cy + Math.sin(2 * t + q) * ry;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawSnow(ctx, dt, time) {
    ctx.fillStyle = 'rgb(214, 228, 255)';
    for (const f of flakes) {
      f.y += (12 + 24 * f.d) * dt;
      f.x += Math.sin(time * 0.5 + f.ph) * 8 * dt + 3 * dt;
      if (f.y > h + 4) {
        f.y = -4;
        f.x = rng.next() * w;
      }
      if (f.x > w + 4) f.x = -4;
      ctx.globalAlpha = 0.3 + 0.55 * f.d;
      ctx.beginPath();
      ctx.arc(f.x, f.y, (0.7 + 1.6 * f.d) * unit, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);

    const cx = w / 2;
    const cy = h * 0.44;
    const rx = Math.min(w * 0.4, h * 0.62);
    const ry = h * 0.36;
    // The leading phase drifts slowly, and the other swing drifts a little against it.
    const p0 = time * 0.06;
    const q0 = 0.7 + 0.35 * Math.sin(time * 0.021);

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1, 1 * unit);
    for (let i = 0; i < COPIES; i++) {
      // Each copy trails the last by a little phase, so the knot sweeps out a ribbon.
      const lag = (COPIES - 1 - i) * 0.075;
      ctx.strokeStyle = blues[i];
      curve(ctx, cx, cy, rx, ry, p0 - lag, q0 - lag * 0.4);
      ctx.stroke();
    }

    // The one warm accent: a single curve of another phase, in amber, with a soft glow.
    const pa = time * 0.043 + 2.2;
    curve(ctx, cx, cy, rx * 0.97, ry * 0.97, pa, q0 + 0.9);
    ctx.strokeStyle = 'rgba(255, 150, 60, 0.16)';
    ctx.lineWidth = 7 * unit;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 190, 110, 0.9)';
    ctx.lineWidth = Math.max(1.2, 1.5 * unit);
    ctx.stroke();

    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(ridges, 0, 0, size.width, size.height);
    drawSnow(ctx, Math.min(dt, 0.05), time);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
