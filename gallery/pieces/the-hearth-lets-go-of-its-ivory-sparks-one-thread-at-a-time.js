// The Hearth Lets Go of Its Ivory Sparks One Thread at a Time: a flow field driven by layered
// noise, read as embers in a dying fire. A flow field gives every point of the window a direction
// of travel. Here the direction comes from three layers of smooth noise, a broad swell, a middle
// ripple and a fine flicker, each drifting through time at its own pace, plus a steady lift, because
// heat rises. Sparks leave the hearth at the foot of the window and ride the field upward. Each
// remembers where it has just been and draws that path as a thin ivory thread, brightest at the
// spark and fading away behind it, so the threads together trace the field itself. The fire is
// dying: the rate of new sparks falls away over the run, from a crowd to a few stragglers, and the
// hearth's glow sinks with it. When the last sparks are gone the night fades and a new fire is lit.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 2813;
  const FIRE_SECONDS = 150; // time for the fire to burn down
  const TAIL_SECONDS = 16; // time the last sparks have to themselves
  const POOL = 1800;
  const TAIL = 44; // points of path remembered for each spark
  const KEEP_EVERY = 2; // a point is kept every this many frames
  const BUCKETS = 7;
  const IVORY = [246, 240, 222];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const thumb = document.documentElement.classList.contains('is-thumb');

  let w = 0;
  let h = 0;
  let unit = 1;
  let perm = null;
  let vals = null;
  let rng = null;
  let px, py, age, life, spd, live;
  let hx, hy, head, kept;
  let sky = null;
  let veil = null;
  let spawnDebt = 0;
  let clock = 0;
  let frameNo = 0;
  let pool = POOL;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function mix(a, b, f) {
    return a + (b - a) * f;
  }

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function lattice(x, y, z) {
    return vals[perm[(perm[(perm[x & 255] + y) & 255] + z) & 255]];
  }
  function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }
  function noise(x, y, z) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const u = fade(x - xi);
    const v = fade(y - yi);
    const t = fade(z - zi);
    const a = mix(mix(lattice(xi, yi, zi), lattice(xi + 1, yi, zi), u), mix(lattice(xi, yi + 1, zi), lattice(xi + 1, yi + 1, zi), u), v);
    const b = mix(mix(lattice(xi, yi, zi + 1), lattice(xi + 1, yi, zi + 1), u), mix(lattice(xi, yi + 1, zi + 1), lattice(xi + 1, yi + 1, zi + 1), u), v);
    return mix(a, b, t);
  }

  // The flow angle at a point: three noise layers, each drifting at its own pace.
  function flowAngle(x, y, t) {
    const s = 1 / Math.min(w, h);
    const swell = noise(x * s * 2.2, y * s * 2.2, t * 0.04);
    const ripple = noise(x * s * 4.6 + 40, y * s * 4.6 + 9, t * 0.08);
    const flicker = noise(x * s * 9.5 + 13, y * s * 9.5 + 77, t * 0.17);
    return (swell * 0.5 + ripple * 0.38 + flicker * 0.16) * TAU * 1.6;
  }

  function fire(time) {
    const f = clamp(1 - time / FIRE_SECONDS, 0, 1);
    return Math.pow(f, 1.5);
  }

  function spawn(i) {
    // Sparks leave a broad hearth at the foot of the window, mostly near its middle.
    const spread = (rng.next() + rng.next() + rng.next() - 1.5) / 1.5; // roughly -1..1, bell-shaped
    px[i] = w * (0.5 + spread * 0.5);
    py[i] = h * rng.range(0.9, 1.0);
    age[i] = 0;
    life[i] = rng.range(7, 16);
    spd[i] = rng.range(0.7, 1.25);
    live[i] = 1;
    head[i] = 0;
    kept[i] = 1;
    hx[i * TAIL] = px[i];
    hy[i * TAIL] = py[i];
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    rng = Gallery.createRandom(seed);
    perm = new Uint8Array(256);
    for (let i = 0; i < 256; i++) perm[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      const t = perm[i];
      perm[i] = perm[j];
      perm[j] = t;
    }
    vals = new Float32Array(256);
    for (let i = 0; i < 256; i++) vals[i] = rng.next() * 2 - 1;

    pool = thumb ? 500 : POOL;
    px = new Float32Array(pool);
    py = new Float32Array(pool);
    age = new Float32Array(pool);
    life = new Float32Array(pool);
    spd = new Float32Array(pool);
    live = new Uint8Array(pool);
    hx = new Float32Array(pool * TAIL);
    hy = new Float32Array(pool * TAIL);
    head = new Uint8Array(pool);
    kept = new Uint8Array(pool);
    spawnDebt = 0;
    frameNo = 0;

    sky = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0a0f30');
      g.addColorStop(0.6, '#0c1340');
      g.addColorStop(1, '#141a55');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(2, 3, 14, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });

    // A few seconds of fire already burning, so the first frame has threads in it.
    for (let t = 0; t < 9; t += 1 / 30) advance(1 / 30, t);
    clock = 9;
  }

  // Moves every spark on by `dt` and spawns new ones.
  function advance(dt, time) {
    frameNo++;
    // New sparks: a crowd at first, thinning as the fire dies.
    const rate = (thumb ? 60 : 170) * fire(time) + 3;
    spawnDebt += rate * dt;
    while (spawnDebt >= 1) {
      spawnDebt -= 1;
      for (let i = 0; i < pool; i++) {
        if (!live[i]) {
          spawn(i);
          break;
        }
      }
    }

    const speed = 62 * unit;
    const lift = 0.7;
    const keep = frameNo % KEEP_EVERY === 0;
    for (let i = 0; i < pool; i++) {
      if (!live[i]) continue;
      age[i] += dt;
      const k = age[i] / life[i];
      if (k >= 1 || px[i] < -40 || px[i] > w + 40 || py[i] < -40) {
        live[i] = 0;
        continue;
      }
      const a = flowAngle(px[i], py[i], time);
      // The field's direction plus a steady rise, easing off as the spark cools.
      const vx = Math.cos(a) * 0.9;
      const vy = Math.sin(a) * 0.9 - lift * (1 - 0.5 * k);
      px[i] += vx * speed * spd[i] * dt;
      py[i] += vy * speed * spd[i] * dt;
      if (keep) {
        const hd = (head[i] + 1) % TAIL;
        head[i] = hd;
        hx[i * TAIL + hd] = px[i];
        hy[i * TAIL + hd] = py[i];
        if (kept[i] < TAIL) kept[i]++;
      }
    }
  }

  function draw(ctx, size, dt, time) {
    const step = clamp(time - clock, 0, 0.1);
    clock = time;
    advance(step, time);

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(sky, 0, 0, size.width, size.height);

    // The hearth's glow, sinking as the fire dies.
    const f = fire(time);
    const flick = 0.92 + 0.08 * Math.sin(time * 1.7) * Math.sin(time * 0.53 + 1);
    ctx.globalCompositeOperation = 'lighter';
    const glowR = Math.max(size.width, size.height) * (0.24 + 0.3 * f);
    const g = ctx.createRadialGradient(size.width / 2, size.height * 1.02, 0, size.width / 2, size.height * 1.02, glowR);
    g.addColorStop(0, 'rgba(210, 214, 255,' + (0.04 + 0.22 * f) * flick + ')');
    g.addColorStop(0.5, 'rgba(120, 132, 220,' + (0.015 + 0.08 * f) * flick + ')');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size.width, size.height);

    // The threads: each spark's remembered path, bright at the spark and fading behind it.
    // Segments are gathered into brightness buckets, so a frame is a handful of strokes.
    const paths = [];
    for (let b = 0; b < BUCKETS; b++) paths.push(new Path2D());
    for (let i = 0; i < pool; i++) {
      if (!live[i]) continue;
      const k = age[i] / life[i];
      const warm = Math.pow(1 - k, 1.2) * Math.min(1, age[i] * 3);
      const n = kept[i];
      let hd = head[i];
      let x1 = hx[i * TAIL + hd];
      let y1 = hy[i * TAIL + hd];
      for (let s = 1; s < n; s++) {
        hd = (hd + TAIL - 1) % TAIL;
        const x0 = hx[i * TAIL + hd];
        const y0 = hy[i * TAIL + hd];
        const fall = 1 - s / TAIL;
        const b = clamp((warm * fall * fall * BUCKETS) | 0, 0, BUCKETS - 1);
        paths[b].moveTo(x0, y0);
        paths[b].lineTo(x1, y1);
        x1 = x0;
        y1 = y0;
      }
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.05 * unit;
    for (let b = 0; b < BUCKETS; b++) {
      ctx.strokeStyle = 'rgba(' + IVORY[0] + ',' + IVORY[1] + ',' + IVORY[2] + ',' + (0.07 + 0.13 * b) + ')';
      ctx.stroke(paths[b]);
    }

    // The sparks themselves: small bright heads, brightest when young.
    ctx.fillStyle = 'rgb(255, 250, 232)';
    for (let i = 0; i < pool; i++) {
      if (!live[i]) continue;
      const k = age[i] / life[i];
      ctx.globalAlpha = clamp(Math.pow(1 - k, 1.4) * Math.min(1, age[i] * 3), 0, 1) * 0.9;
      const r = (0.8 + 0.9 * (1 - k)) * unit;
      ctx.fillRect(px[i] - r, py[i] - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: FIRE_SECONDS + TAIL_SECONDS, // the fire has burned down; the night clears and a new fire is lit
  });
})();
