// The Rain Turns Every Tile of the Lake to Rose and the Ripples Carry the Amber Away: truchet tiles that rotate in ripples, read as rain on
// a lake, in amber and rose fading into black. A Truchet tile is a square with two quarter-circle arcs joining the midpoints of its
// sides; turned a quarter, the same tile joins the other pair of midpoints, so a field of them forms winding curves whose course is
// decided by how each tile is turned. Here the whole window is tiled, and a raindrop falls now and then at a random place and sends a
// ring outward across the water. Every tile the ring reaches turns a quarter, smoothly, and flares amber as it goes, then cools to rose
// and sinks into black, so each ripple rewrites the curves behind it and the pattern is never the same twice. Near the edges the
// lake fades into dark.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 7373;
  const CYCLE = 280;
  const RAMP = Gallery.createRamp([[0, 0, 0], [70, 18, 38], [168, 52, 88], [236, 104, 112], [255, 168, 84], [255, 224, 172]]);
  const LEVELS = 14;
  const SPEED = 120; // ripple speed, in css pixels per second
  const MAX_DROPS = 8;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let s = 30;
  let cols = 0;
  let rows = 0;
  let ang = null;
  let target = null;
  let glow = null;
  let vign = null;
  let drops = [];
  let nextDrop = 0;
  let prevTime = 0;
  let backdrop = null;
  let front = null;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    s = 34 * unit;
    cols = Math.ceil(w / s) + 1;
    rows = Math.ceil(h / s) + 1;
    const n = cols * rows;
    ang = new Float32Array(n);
    target = new Float32Array(n);
    glow = new Float32Array(n);
    vign = new Float32Array(n);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        target[k] = ang[k] = rng.next() < 0.5 ? 0 : Math.PI / 2;
        const dx = ((i + 0.5) * s - w / 2) / (w / 2);
        const dy = ((j + 0.5) * s - h / 2) / (h / 2);
        vign[k] = Gallery.clamp(1.12 - 0.7 * (dx * dx + dy * dy), 0.05, 1);
        glow[k] = 0.05;
      }
    }
    drops = [];
    prevTime = 0;
    nextDrop = 0.3;
    backdrop = Gallery.layer(ctx, function (c) {
      c.fillStyle = '#040203';
      c.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (c) {
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 200, 170,' + rng.range(0.02, 0.06) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function draw(ctx, size, dt, time) {
    const d = Math.min(dt, 0.05);
    // New raindrops.
    if (time >= nextDrop && drops.length < MAX_DROPS) {
      drops.push({ x: rng.range(0.1, 0.9) * w, y: rng.range(0.1, 0.9) * h, r: 0, prev: 0, power: rng.range(0.7, 1) });
      nextDrop = time + rng.range(2.2, 4.4);
    }
    const reach = Math.hypot(w, h);
    for (let q = drops.length - 1; q >= 0; q--) {
      const p = drops[q];
      p.prev = p.r;
      p.r += SPEED * unit * d;
      if (p.r > reach * 0.8) drops.splice(q, 1);
    }
    // Tiles turn a quarter as a ring passes over them.
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        const cx = (i + 0.5) * s;
        const cy = (j + 0.5) * s;
        for (let q = 0; q < drops.length; q++) {
          const p = drops[q];
          const dist = Math.hypot(cx - p.x, cy - p.y);
          if (dist > p.prev && dist <= p.r) {
            target[k] += Math.PI / 2;
            glow[k] = Math.max(glow[k], p.power * (1 - dist / (reach * 0.85)));
          }
        }
        ang[k] += (target[k] - ang[k]) * Math.min(1, d * 3.2);
        glow[k] = Math.max(0.05, glow[k] - d * 0.32);
      }
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.4, 2.1 * unit);
    const paths = [];
    for (let b = 0; b < LEVELS; b++) paths.push(new Path2D());
    const r = s / 2;
    const half = s / 2;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        const level = Gallery.clamp(vign[k] * (0.3 + 0.9 * glow[k]), 0, 0.999);
        const b = Math.floor(level * LEVELS);
        const a = ang[k];
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const cx = (i + 0.5) * s;
        const cy = (j + 0.5) * s;
        const path = paths[b];
        // Corner (-half, -half) rotated by a, arc from a to a + 90 degrees; and the opposite corner.
        const ax = cx + (-half) * ca - (-half) * sa;
        const ay = cy + (-half) * sa + (-half) * ca;
        path.moveTo(ax + Math.cos(a) * r, ay + Math.sin(a) * r);
        path.arc(ax, ay, r, a, a + Math.PI / 2);
        const bx = cx - (-half) * ca + (-half) * sa;
        const by = cy - (-half) * sa - (-half) * ca;
        path.moveTo(bx + Math.cos(a + Math.PI) * r, by + Math.sin(a + Math.PI) * r);
        path.arc(bx, by, r, a + Math.PI, a + Math.PI * 1.5);
      }
    }
    for (let b = 0; b < LEVELS; b++) {
      const ci = Math.round(((b + 0.5) / LEVELS) * 255) * 3;
      ctx.strokeStyle = 'rgb(' + RAMP[ci] + ',' + RAMP[ci + 1] + ',' + RAMP[ci + 2] + ')';
      ctx.stroke(paths[b]);
    }
    // The rings themselves, faint on the water.
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = Math.max(1, 1.2 * unit);
    for (let q = 0; q < drops.length; q++) {
      const p = drops[q];
      const fade = Gallery.clamp(1 - p.r / (reach * 0.6), 0, 1);
      ctx.strokeStyle = 'rgba(255, 150, 120,' + (0.28 * fade * p.power).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
