// The Reef Breathes Its Amber Out into the Dark: a flow field driven by layered noise,
// read as a coral reef at night. Thousands of particles rise from a black reef along a
// field of directions built from three octaves of noise, bent into fans above each coral
// head. They leave long glowing trails: amber near the reef, rose higher up, then wine
// and black, so every current fades into the dark. The field itself drifts slowly.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6841;
  const BLACK = '#050206';
  const VEIL_HZ = 10; // the veil is laid on a fixed clock, so trails look the same at any refresh rate
  const VEIL = 'rgba(5, 2, 6, 0.055)';
  const OCTAVES = 3;
  const FIELD_SCALE = 0.0019;
  const FIELD_DRIFT = 0.022; // how fast the noise changes, per second
  const SWIRL = 1.5; // how far the noise turns a thread from straight up, in radians
  const SWAY = 0.28; // slow side-to-side sway of the whole current
  const FAN = 1.05; // how far a coral head spreads the currents above it
  const SPEED = 36; // pixels per second
  const RAMP = ['#ffc762', '#ff9d4a', '#f26b78', '#a8456a', '#3a1424', '#14060d'];
  const LEVELS = 48;

  const thumb = document.documentElement.classList.contains('is-thumb');
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, OCTAVES);
  const veil = Gallery.createTicker(VEIL_HZ);

  // 48 stroke colours from amber through rose to black, looked up by height.
  const colours = (function () {
    const stops = RAMP.map(function (h) {
      const n = parseInt(h.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    });
    const out = [];
    for (let i = 0; i < LEVELS; i++) {
      const x = (i / (LEVELS - 1)) * (stops.length - 1);
      const k = Math.min(stops.length - 2, Math.floor(x));
      const t = x - k;
      const a = stops[k];
      const b = stops[k + 1];
      out.push('rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' + Math.round(a[1] + (b[1] - a[1]) * t) + ',' + Math.round(a[2] + (b[2] - a[2]) * t) + ')');
    }
    return out;
  })();

  let heads = [];
  let polyps = [];
  let count = 0;
  let px, py, age, life, jit;
  let frame = 0;
  let spawnRng = null;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function angleAt(x, y, t, size) {
    const turn = noise(x * FIELD_SCALE, y * FIELD_SCALE + t * FIELD_DRIFT) - 0.5;
    let a = -Math.PI / 2 + turn * 2 * SWIRL + SWAY * Math.sin(0.15 * t + y * 0.0035);
    const above = Math.exp(-((size.height - y) / size.height) * 2.2);
    for (let i = 0; i < heads.length; i++) {
      const u = (x - heads[i].x) / heads[i].sigma;
      a += FAN * u * Math.exp(-0.5 * u * u) * above * 1.6;
    }
    return a;
  }

  function spawn(i, size, anywhere) {
    px[i] = spawnRng.next() * size.width;
    py[i] = anywhere || spawnRng.next() < 0.3 ? spawnRng.next() * size.height : size.height * (0.66 + 0.34 * spawnRng.next());
    life[i] = spawnRng.range(11, 19);
    age[i] = 0;
    jit[i] = spawnRng.range(-0.1, 0.1);
  }

  function move(ctx, size, dt, t) {
    const share = Math.min(1, dt * 60);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    frame++;
    for (let i = 0; i < count; i++) {
      if (px[i] < 0 || py[i] < 0 || px[i] > size.width || py[i] > size.height || age[i] >= life[i]) {
        spawn(i, size, false);
        continue;
      }
      const a = angleAt(px[i], py[i], t, size);
      const fx = px[i];
      const fy = py[i];
      px[i] += Math.cos(a) * SPEED * dt;
      py[i] += Math.sin(a) * SPEED * dt;
      age[i] += dt;
      const envelope = Math.sin((Math.PI * age[i]) / life[i]);
      const height = clamp((size.height - py[i]) / (size.height * 0.95), 0, 1);
      ctx.strokeStyle = colours[clamp(Math.round((height + jit[i]) * (LEVELS - 1)), 0, LEVELS - 1)];
      if ((i + frame) % 3 === 0) {
        ctx.globalAlpha = 0.16 * envelope * share;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(px[i], py[i]);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.6 * envelope * share;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(px[i], py[i]);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function layVeil(ctx, size, ticks) {
    ctx.fillStyle = VEIL;
    for (let n = ticks; n > 0; n--) ctx.fillRect(0, 0, size.width, size.height);
  }

  function setup(ctx, size) {
    Gallery.fillBackground(ctx, size, BLACK);
    veil.reset();
    const rng = Gallery.createRandom(seed + 5);
    spawnRng = Gallery.createRandom(seed + 9);

    // Coral heads along the foot of the window: each rounds the reef and fans the currents above it.
    const n = clamp(Math.round(size.width / 240), 4, 11);
    heads = [];
    for (let i = 0; i < n; i++) {
      const slot = size.width / n;
      const x = (i + 0.5) * slot + rng.range(-0.3, 0.3) * slot;
      heads.push({
        x: x,
        sigma: size.width * rng.range(0.06, 0.1),
        h: size.height * rng.range(0.045, 0.13),
        w: slot * rng.range(0.55, 0.9),
        ph: rng.range(0, TAU),
      });
    }
    polyps = [];
    for (let i = 0; i < Math.round(size.width / 14); i++) {
      polyps.push({ x: rng.next() * size.width, ph: rng.range(0, TAU), sp: rng.range(0.3, 0.9), c: rng.next() });
    }

    count = Math.round((size.width * size.height) / (thumb ? 1500 : 760));
    px = new Float32Array(count);
    py = new Float32Array(count);
    age = new Float32Array(count);
    life = new Float32Array(count);
    jit = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      spawn(i, size, true);
      age[i] = spawnRng.next() * life[i] * 0.7;
    }

    // Pre-roll, so the window is already full of currents when it fades in.
    const steps = thumb ? 40 : 90;
    for (let s = 0; s < steps; s++) {
      layVeil(ctx, size, s % 3 === 0 ? 1 : 0);
      move(ctx, size, 1 / 15, s / 15);
    }
  }

  // Height of the reef's top edge at x.
  function reefTop(x, size) {
    let top = 0;
    for (let i = 0; i < heads.length; i++) {
      const u = (x - heads[i].x) / heads[i].w;
      if (Math.abs(u) < 1) top = Math.max(top, heads[i].h * Math.sqrt(1 - u * u) * (1 + 0.07 * Math.sin(x * 0.16 + heads[i].ph)));
    }
    return size.height - size.height * 0.02 - top;
  }

  // The reef is opaque and redrawn each frame, so it never builds up.
  function drawReef(ctx, size, t) {
    ctx.beginPath();
    ctx.moveTo(-10, size.height + 10);
    for (let x = -10; x <= size.width + 10; x += 4) ctx.lineTo(x, reefTop(x, size));
    ctx.lineTo(size.width + 10, size.height + 10);
    ctx.closePath();
    ctx.fillStyle = '#060307';
    ctx.fill();
    ctx.strokeStyle = '#5c2c24';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let x = -10; x <= size.width + 10; x += 4) {
      if (x === -10) ctx.moveTo(x, reefTop(x, size));
      else ctx.lineTo(x, reefTop(x, size));
    }
    ctx.stroke();
    for (let i = 0; i < polyps.length; i++) {
      const p = polyps[i];
      const y = reefTop(p.x, size);
      if (y > size.height - size.height * 0.02 - 2) continue;
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * p.sp + p.ph));
      const r = Math.round(120 + 135 * tw);
      const g = Math.round(40 + 90 * tw * (1 - p.c * 0.6));
      const b = Math.round(40 + 40 * tw * p.c);
      ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      ctx.beginPath();
      ctx.arc(p.x, y + 3 + (p.c * 9), 0.9 + 0.9 * p.c, 0, TAU);
      ctx.fill();
    }
  }

  function draw(ctx, size, dt, time) {
    layVeil(ctx, size, veil.ticks(dt));
    move(ctx, size, dt, time);
    drawReef(ctx, size, time);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: 300,
  });
})();
