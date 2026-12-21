// The Forest Turns Its Mossy Boughs in Slow Rings as the Last Gold Leaves the Sky: Truchet tiles that rotate in
// ripples, read as a forest at dusk, in muted greens and gold. A Truchet tile is a square holding two quarter-circle
// arcs; set side by side, the arcs of neighbouring tiles run on into winding boughs and loops. Here the arcs are
// drawn as thick mossy strokes with a fine gold vein along each, and every so often a ring, like a breath of wind,
// starts at a point and spreads across the forest. When its front passes a tile the tile swings a quarter turn,
// so the boughs rearrange behind every ring, and the tile glows gold at the crest and cools to green. A low sun
// below the edge of the window warms the lower tiles to olive and gold, the upper forest stays dark green,
// and a few fireflies drift between the boughs.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 9090;
  const TILE = 0.046; // tile size, in shorter sides
  const SPEED = 0.085; // ring speed, shorter sides a second
  const BAND = 0.012; // half thickness of a ring front, shorter sides
  const DROP_EVERY = 7;
  const HEAT_LEVELS = 5;
  const WARM_LEVELS = 3;
  const FLIES = 36;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let short = 1;
  let unit = 1;
  let T = 20;
  let cols = 0;
  let rows = 0;
  let rot = null;
  let target = null;
  let heat = null;
  let lastRing = null;
  let warm = null;
  let rings = [];
  let nextDrop = 0;
  let ringId = 0;
  let flies = [];
  let bg = null;
  let palette = [];

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function mix(a, b, f) {
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  }

  function addRing() {
    rings.push({ x: rng.range(0.1, 0.9) * w, y: rng.range(0.1, 0.9) * h, t0: null, id: ++ringId });
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    short = Math.min(w, h);
    unit = Math.max(0.8, short / 800);
    T = short * TILE;
    cols = Math.ceil(w / T) + 1;
    rows = Math.ceil(h / T) + 1;
    const N = cols * rows;
    rot = new Float32Array(N);
    target = new Float32Array(N);
    heat = new Float32Array(N);
    lastRing = new Int32Array(N);
    warm = new Uint8Array(N);
    for (let k = 0; k < N; k++) {
      const o = rng.next() < 0.5 ? 0 : 1;
      rot[k] = target[k] = o;
      const j = (k / cols) | 0;
      const low = Math.pow((j * T) / h, 1.6);
      warm[k] = Math.min(WARM_LEVELS - 1, Math.floor(low * WARM_LEVELS * 1.25));
    }
    rings = [];
    ringId = 0;
    addRing();
    addRing();
    nextDrop = DROP_EVERY;
    flies = [];
    for (let k = 0; k < FLIES; k++) flies.push({ x: rng.range(0, w), y: rng.range(h * 0.2, h), ph: rng.range(0, TAU), s: rng.range(0.8, 1.8) });

    // One colour per heat and warmth level: moss, olive toward the low sun, and gold at the crest.
    const moss = [52, 84, 56];
    const olive = [104, 118, 58];
    const gold = [240, 200, 100];
    palette = [];
    for (let wm = 0; wm < WARM_LEVELS; wm++) {
      const base = mix(moss, olive, wm / (WARM_LEVELS - 1));
      for (let hl = 0; hl < HEAT_LEVELS; hl++) {
        const c = mix(base, gold, Math.pow(hl / (HEAT_LEVELS - 1), 1.3));
        palette.push({ rgb: c, vein: 0.25 + 0.7 * (hl / (HEAT_LEVELS - 1)) });
      }
    }

    bg = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#040806');
      g.addColorStop(0.7, '#0b130b');
      g.addColorStop(1, '#262612');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const sun = c.createRadialGradient(w * 0.5, h * 1.05, 0, w * 0.5, h * 1.05, Math.max(w, h) * 0.6);
      sun.addColorStop(0, 'rgba(230, 170, 70, 0.35)');
      sun.addColorStop(1, 'rgba(230, 170, 70, 0)');
      c.fillStyle = sun;
      c.fillRect(0, 0, w, h);
    });
  }

  function draw(ctx, size, dt, time) {
    const step = Math.min(dt, 0.05);
    if (time >= nextDrop) { addRing(); nextDrop = time + DROP_EVERY * rng.range(0.7, 1.3); }
    const maxR = Math.hypot(w, h);
    for (let r = rings.length - 1; r >= 0; r--) {
      const ring = rings[r];
      if (ring.t0 === null) ring.t0 = time;
      ring.r = (time - ring.t0) * SPEED * short;
      if (ring.r > maxR + 80) rings.splice(r, 1);
    }
    const band = BAND * short;
    const decay = Math.exp(-step * 0.45);
    const ease = 1 - Math.exp(-step * 2.4);
    const N = cols * rows;
    const levelsPaths = [];
    for (let k = 0; k < WARM_LEVELS * HEAT_LEVELS; k++) levelsPaths.push(new Path2D());
    const half = T / 2;
    const rad = half;
    for (let k = 0; k < N; k++) {
      const i = k % cols;
      const j = (k / cols) | 0;
      const cx = i * T + half;
      const cy = j * T + half;
      for (let r = 0; r < rings.length; r++) {
        const ring = rings[r];
        if (lastRing[k] === ring.id) continue;
        const dx = cx - ring.x;
        const dy = cy - ring.y;
        if (Math.abs(Math.sqrt(dx * dx + dy * dy) - ring.r) < band) {
          lastRing[k] = ring.id;
          target[k] += 1;
          heat[k] = 1;
        }
      }
      rot[k] += (target[k] - rot[k]) * ease;
      heat[k] *= decay;
      const theta = rot[k] * (Math.PI / 2);
      const ct = Math.cos(theta);
      const st = Math.sin(theta);
      // Arc centres at the top-left and bottom-right corners, turned with the tile about its middle.
      const ax = -half * ct + half * st;
      const ay = -half * st - half * ct;
      const level = warm[k] * HEAT_LEVELS + Math.min(HEAT_LEVELS - 1, Math.floor(heat[k] * (HEAT_LEVELS - 0.01)));
      const p = levelsPaths[level];
      p.moveTo(cx + ax + Math.cos(theta) * rad, cy + ay + Math.sin(theta) * rad);
      p.arc(cx + ax, cy + ay, rad, theta, theta + Math.PI / 2);
      p.moveTo(cx - ax + Math.cos(theta + Math.PI) * rad, cy - ay + Math.sin(theta + Math.PI) * rad);
      p.arc(cx - ax, cy - ay, rad, theta + Math.PI, theta + Math.PI * 1.5);
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);
    ctx.lineCap = 'butt';
    for (let k = 0; k < levelsPaths.length; k++) {
      const c = palette[k];
      ctx.strokeStyle = 'rgba(' + (c.rgb[0] * 0.62 | 0) + ',' + (c.rgb[1] * 0.62 | 0) + ',' + (c.rgb[2] * 0.62 | 0) + ',0.95)';
      ctx.lineWidth = T * 0.24;
      ctx.stroke(levelsPaths[k]);
    }
    for (let k = 0; k < levelsPaths.length; k++) {
      const c = palette[k];
      ctx.strokeStyle = 'rgba(' + (c.rgb[0] | 0) + ',' + (c.rgb[1] | 0) + ',' + (c.rgb[2] | 0) + ',' + c.vein.toFixed(2) + ')';
      ctx.lineWidth = Math.max(0.8, T * 0.045);
      ctx.stroke(levelsPaths[k]);
    }

    // Fireflies.
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < flies.length; k++) {
      const f = flies[k];
      f.x += Math.sin(time * 0.3 + f.ph) * 6 * step * unit;
      f.y += Math.cos(time * 0.23 + f.ph * 1.7) * 5 * step * unit;
      const a = 0.25 + 0.75 * Math.max(0, Math.sin(time * 0.8 + f.ph * 3));
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 9 * unit * f.s);
      g.addColorStop(0, 'rgba(255, 224, 130,' + (0.8 * a).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255, 200, 90, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 9 * unit * f.s, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 220,
    setup: setup,
    draw: draw,
  });
})();
