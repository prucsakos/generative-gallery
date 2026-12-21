// The Ink Drops Unfurl Their Ivory Flocks Through the Indigo Deep: a boids flocking simulation, read as ink
// dropped in water, in ivory lines on deep indigo. Boids are birds, or here specks of ink, that follow three
// plain rules: steer toward the average heading of the neighbours, steer toward their middle, and keep a
// little apart. Nothing else is told to them, yet they move as one body. Every fourteen seconds a new drop
// lands at a random place as a tight cloud of 120 specks thrown outward. Each drop is its own flock, and the
// specks only follow their own flock, so each drop pulls itself out into curling, branching ribbons as it
// sinks, carried by a slow swirl of the water. Every speck leaves a fine ivory line that fades over about
// ten seconds, so the ribbons are drawn as a skein of hairlines, and six drops are alive at once, the oldest
// dissolving as the newest lands.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6161;
  const GROUPS = 6;
  const PER_GROUP = 120;
  const DROP_EVERY = 14; // seconds between drops
  const IVORY = '244, 236, 214';
  const FADE_PER_SECOND = 0.09; // share of the trail that fades each second

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let boids = [];
  let nextDrop = 0;
  let dropIndex = 0;
  let trail = null;
  let trailCtx = null;
  let bg = null;
  let veil = null;
  let fadeDebt = 0;
  let cellSize = 1;
  let cols = 1;
  let rows = 1;
  let heads = null;
  let links = null;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  // A drop: a tight cloud thrown outward from one place, as a flock of its own.
  function drop(group, time) {
    const x = rng.range(w * 0.12, w * 0.88);
    const y = rng.range(h * 0.12, h * 0.88);
    for (let i = 0; i < PER_GROUP; i++) {
      const b = boids[group * PER_GROUP + i];
      const a = rng.range(0, TAU);
      const r = Math.sqrt(rng.next()) * 14 * unit;
      const speed = rng.range(55, 105) * unit;
      b.x = x + Math.cos(a) * r;
      b.y = y + Math.sin(a) * r;
      b.vx = Math.cos(a) * speed;
      b.vy = Math.sin(a) * speed;
      b.fresh = true;
    }
    for (let i = 0; i < PER_GROUP; i++) boids[group * PER_GROUP + i].born = time;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    boids = [];
    for (let i = 0; i < GROUPS * PER_GROUP; i++) {
      boids.push({ x: -1e4, y: -1e4, vx: 0, vy: 0, group: Math.floor(i / PER_GROUP), fresh: false, live: false, born: 0 });
    }
    nextDrop = 0;
    dropIndex = 0;
    fadeDebt = 0;

    cellSize = 52 * unit;
    cols = Math.ceil(w / cellSize) + 1;
    rows = Math.ceil(h / cellSize) + 1;
    heads = new Int32Array(cols * rows);
    links = new Int32Array(boids.length);

    trail = document.createElement('canvas');
    trail.width = ctx.canvas.width;
    trail.height = ctx.canvas.height;
    trailCtx = trail.getContext('2d');
    trailCtx.setTransform(ctx.getTransform());
    trailCtx.lineCap = 'round';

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

  // The slow swirl of the water: the heading it pushes a speck toward at a point.
  function swirl(x, y, t) {
    return Math.sin(x * 0.0042 + t * 0.07) * 2.2 + Math.cos(y * 0.0051 - t * 0.05) * 2.2 + Math.sin((x + y) * 0.0027 + t * 0.03) * 1.3;
  }

  function step(dt, time) {
    heads.fill(-1);
    for (let i = 0; i < boids.length; i++) {
      const b = boids[i];
      if (!b.live) continue;
      const cx = Math.max(0, Math.min(cols - 1, Math.floor(b.x / cellSize)));
      const cy = Math.max(0, Math.min(rows - 1, Math.floor(b.y / cellSize)));
      const c = cy * cols + cx;
      links[i] = heads[c];
      heads[c] = i;
    }
    const range = 48 * unit;
    const rangeSq = range * range;
    const apart = 13 * unit;
    const minSpeed = 26 * unit;
    const maxSpeed = 92 * unit;
    for (let i = 0; i < boids.length; i++) {
      const b = boids[i];
      if (!b.live) continue;
      const cx = Math.max(0, Math.min(cols - 1, Math.floor(b.x / cellSize)));
      const cy = Math.max(0, Math.min(rows - 1, Math.floor(b.y / cellSize)));
      let n = 0;
      let avx = 0;
      let avy = 0;
      let ax = 0;
      let ay = 0;
      let px = 0;
      let py = 0;
      for (let gy = Math.max(0, cy - 1); gy <= Math.min(rows - 1, cy + 1); gy++) {
        for (let gx = Math.max(0, cx - 1); gx <= Math.min(cols - 1, cx + 1); gx++) {
          for (let j = heads[gy * cols + gx]; j >= 0; j = links[j]) {
            if (j === i) continue;
            const o = boids[j];
            if (o.group !== b.group) continue;
            const dx = o.x - b.x;
            const dy = o.y - b.y;
            const d2 = dx * dx + dy * dy;
            if (d2 > rangeSq) continue;
            n++;
            avx += o.vx;
            avy += o.vy;
            ax += o.x;
            ay += o.y;
            if (d2 < apart * apart && d2 > 0.01) {
              const d = Math.sqrt(d2);
              const k = (1 - d / apart) * 260 * unit;
              px -= (dx / d) * k;
              py -= (dy / d) * k;
            }
          }
        }
      }
      if (n > 0) {
        b.vx += (avx / n - b.vx) * 2.2 * dt; // alignment
        b.vy += (avy / n - b.vy) * 2.2 * dt;
        b.vx += (ax / n - b.x) * 0.9 * dt; // cohesion
        b.vy += (ay / n - b.y) * 0.9 * dt;
      }
      b.vx += px * dt; // separation
      b.vy += py * dt;
      // The water's slow swirl, and a soft turn back from the edges.
      const a = swirl(b.x, b.y, time);
      b.vx += Math.cos(a) * 34 * unit * dt;
      b.vy += Math.sin(a) * 34 * unit * dt;
      const m = 70 * unit;
      if (b.x < m) b.vx += (m - b.x) * 2.4 * dt;
      if (b.x > w - m) b.vx -= (b.x - (w - m)) * 2.4 * dt;
      if (b.y < m) b.vy += (m - b.y) * 2.4 * dt;
      if (b.y > h - m) b.vy -= (b.y - (h - m)) * 2.4 * dt;
      const sp = Math.hypot(b.vx, b.vy) || 1;
      const clamped = Math.max(minSpeed, Math.min(maxSpeed, sp));
      b.vx *= clamped / sp;
      b.vy *= clamped / sp;
    }
  }

  function draw(ctx, size, dt, time) {
    const step_dt = Math.min(dt, 0.05);

    if (time >= nextDrop) {
      drop(dropIndex % GROUPS, time);
      for (let i = 0; i < PER_GROUP; i++) boids[(dropIndex % GROUPS) * PER_GROUP + i].live = true;
      dropIndex++;
      nextDrop = time + DROP_EVERY;
    }

    step(step_dt, time);

    // The trail fades in steps big enough to survive 8-bit rounding, or a grey haze is left behind.
    fadeDebt += FADE_PER_SECOND * step_dt;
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

    for (let i = 0; i < boids.length; i++) {
      const b = boids[i];
      if (!b.live) continue;
      const x0 = b.x;
      const y0 = b.y;
      b.x += b.vx * step_dt;
      b.y += b.vy * step_dt;
      if (b.fresh) {
        b.fresh = false;
        continue;
      }
      const young = Math.min(1, (time - b.born) / 3);
      trailCtx.strokeStyle = 'rgba(' + IVORY + ',' + (0.16 * young).toFixed(3) + ')';
      trailCtx.lineWidth = Math.max(0.6, 0.8 * unit);
      trailCtx.beginPath();
      trailCtx.moveTo(x0, y0);
      trailCtx.lineTo(b.x, b.y);
      trailCtx.stroke();
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);
    ctx.drawImage(trail, 0, 0, size.width, size.height);

    // The specks themselves, tiny and ivory.
    ctx.fillStyle = 'rgba(' + IVORY + ',0.8)';
    const r = Math.max(0.8, 1.05 * unit);
    for (let i = 0; i < boids.length; i++) {
      const b = boids[i];
      if (!b.live) continue;
      ctx.fillRect(b.x - r, b.y - r, r * 2, r * 2);
    }
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
