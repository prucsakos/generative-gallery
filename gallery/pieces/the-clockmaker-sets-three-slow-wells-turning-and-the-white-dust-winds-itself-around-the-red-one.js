// The Clockmaker Sets Three Slow Wells Turning and the White Dust Winds Around the Red One: a particle system pulled by moving gravity wells,
// read as a clockmaker at work, in off white and one vivid red on near black. A gravity well is a point that pulls every particle toward it,
// harder the closer the particle is; a particle with some sideways speed does not fall in but circles it. Here eleven hundred grains of
// dust circle three wells, and the wells themselves go round the dial like clock hands, each at its own slow rate, so the orbits are dragged
// along, stretched and handed from one well to another. The grains near the red well turn red. Behind them lie a clock dial and fine grain.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6060;
  const CYCLE = 300;
  const COUNT = 1100;
  const PULL = 330000; // strength of each well, in px^3 per second^2 at unit 1
  const SOFT = 16; // softening, so a close pass is a swing and not a collision
  const RED = '255, 36, 52';
  const WHITE = '238, 234, 224';
  // Each well: distance from the centre as a fraction of the short side, turning rate (rad/s), start angle.
  const WELLS = [
    { r: 0.3, rate: 0.055, start: 0.4, red: true },
    { r: 0.4, rate: -0.036, start: 2.5, red: false },
    { r: 0.2, rate: 0.083, start: 4.4, red: false },
  ];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let rng = Gallery.createRandom(seed);
  let px = null;
  let py = null;
  let vx = null;
  let vy = null;
  let owner = null;
  let wells = [];
  let back = null;
  let front = null;
  let trails = null;
  let trailCtx = null;
  let clock = 0;

  function wellPosition(k, t) {
    const d = WELLS[k];
    const a = d.start + d.rate * t;
    return [w / 2 + Math.cos(a) * d.r * w * 0.95, h / 2 + Math.sin(a) * d.r * h * 1.05];
  }

  // A grain on a circular orbit around a chosen well, at a random radius, going either way round.
  function place(i, t) {
    const k = rng.next() < 0.4 ? 0 : 1 + ((rng.next() * 2) | 0);
    owner[i] = k;
    const wp = wellPosition(k, t);
    const radius = (24 + 260 * rng.next() * rng.next()) * unit;
    const a = rng.range(0, TAU);
    const speed = Math.sqrt((PULL * unit * unit) / (radius + SOFT)) * rng.range(0.8, 1.05);
    const dir = rng.next() < 0.85 ? 1 : -1;
    px[i] = wp[0] + Math.cos(a) * radius;
    py[i] = wp[1] + Math.sin(a) * radius;
    vx[i] = -Math.sin(a) * speed * dir;
    vy[i] = Math.cos(a) * speed * dir;
  }

  function setup(ctx, size) {
    rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Gallery.unitOf(w, h);
    px = new Float32Array(COUNT);
    py = new Float32Array(COUNT);
    vx = new Float32Array(COUNT);
    vy = new Float32Array(COUNT);
    owner = new Uint8Array(COUNT);
    clock = 0;
    for (let i = 0; i < COUNT; i++) place(i, 0);
    trails = Gallery.layer(ctx, function () {});
    trailCtx = trails.getContext('2d');
    trailCtx.setTransform(ctx.canvas.width / w, 0, 0, ctx.canvas.height / h, 0, 0);
    trailCtx.lineCap = 'round';
    back = Gallery.layer(ctx, function (c) {
      c.fillStyle = '#050507';
      c.fillRect(0, 0, w, h);
      // The dial: two rings, sixty ticks, twelve heavier.
      const cx = w / 2;
      const cy = h / 2;
      const rim = Math.min(w, h) * 0.46;
      c.strokeStyle = 'rgba(' + WHITE + ',0.22)';
      c.lineWidth = Math.max(1, unit);
      c.beginPath(); c.arc(cx, cy, rim, 0, TAU); c.stroke();
      c.beginPath(); c.arc(cx, cy, rim * 0.78, 0, TAU); c.stroke();
      for (let a = 0; a < 60; a++) {
        const ang = (a / 60) * TAU;
        const major = a % 5 === 0;
        const r0 = rim * (major ? 0.9 : 0.95);
        c.strokeStyle = 'rgba(' + WHITE + ',' + (major ? 0.4 : 0.18) + ')';
        c.lineWidth = (major ? 2 : 1) * unit;
        c.beginPath();
        c.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0 * 1);
        c.lineTo(cx + Math.cos(ang) * rim, cy + Math.sin(ang) * rim);
        c.stroke();
      }
    });
    front = Gallery.layer(ctx, function (c) {
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.42, Math.hypot(w, h) * 0.6, 'rgba(0, 0, 4, 0)', 'rgba(0, 0, 4, 0.6)', w, h);
      Gallery.scatterGrain(c, rng, w, h, { divisor: 24, min: 6000, max: 40000, light: '238, 234, 224', lightAlpha: [0.02, 0.06], dark: '0, 0, 0', darkAlpha: [0.08, 0.18] });
    });
  }

  function draw(ctx, size, dt, time) {
    const step = Math.min(dt, 0.05);
    const sub = 2;
    const d = step / sub;
    // Fade the old trails a little, then lay down this frame's short strokes.
    trailCtx.globalCompositeOperation = 'destination-out';
    trailCtx.fillStyle = 'rgba(0, 0, 0, 0.045)';
    trailCtx.fillRect(0, 0, w, h);
    trailCtx.globalCompositeOperation = 'source-over';
    const whitePath = new Path2D();
    const redPath = new Path2D();
    const redNear = [];
    for (let s = 0; s < sub; s++) {
      clock += d;
      const wp = [wellPosition(0, clock), wellPosition(1, clock), wellPosition(2, clock)];
      const lastSub = s === sub - 1;
      for (let i = 0; i < COUNT; i++) {
        const x0 = px[i];
        const y0 = py[i];
        let ax = 0;
        let ay = 0;
        for (let k = 0; k < 3; k++) {
          const dx = wp[k][0] - x0;
          const dy = wp[k][1] - y0;
          const r2 = dx * dx + dy * dy + SOFT * SOFT;
          const inv = (PULL * unit * unit) / (r2 * Math.sqrt(r2));
          ax += dx * inv;
          ay += dy * inv;
        }
        vx[i] += ax * d;
        vy[i] += ay * d;
        px[i] = x0 + vx[i] * d;
        py[i] = y0 + vy[i] * d;
        if (px[i] < -60 || px[i] > w + 60 || py[i] < -60 || py[i] > h + 60) { place(i, clock); continue; }
        if (lastSub) {
          const path = owner[i] === 0 ? redPath : whitePath;
          path.moveTo(x0, y0);
          path.lineTo(px[i], py[i]);
        }
      }
    }
    trailCtx.lineWidth = Math.max(0.9, 1.15 * unit);
    trailCtx.strokeStyle = 'rgba(' + WHITE + ',0.5)';
    trailCtx.stroke(whitePath);
    trailCtx.strokeStyle = 'rgba(' + RED + ',0.85)';
    trailCtx.stroke(redPath);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    ctx.drawImage(trails, 0, 0, size.width, size.height);
    // The wells turn round the dial like clock hands: a thin line from the centre to each, and a small pivot.
    const cx = w / 2;
    const cy = h / 2;
    for (let k = 0; k < 3; k++) {
      const p = wellPosition(k, clock);
      const col = WELLS[k].red ? RED : WHITE;
      ctx.strokeStyle = 'rgba(' + col + ',' + (WELLS[k].red ? 0.65 : 0.22) + ')';
      ctx.lineWidth = Math.max(1, (WELLS[k].red ? 1.8 : 1) * unit);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(p[0], p[1]);
      ctx.stroke();
      ctx.fillStyle = 'rgba(' + col + ',0.95)';
      ctx.beginPath();
      ctx.arc(p[0], p[1], (WELLS[k].red ? 4.5 : 3) * unit, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(' + WHITE + ',0.9)';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.2 * unit, 0, TAU);
    ctx.fill();
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
