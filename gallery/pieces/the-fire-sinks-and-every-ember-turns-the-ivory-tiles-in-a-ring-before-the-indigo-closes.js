// The Fire Sinks and Every Ember Turns the Ivory Tiles in a Ring Before the Indigo Closes: truchet tiles that rotate in ripples, read as embers
// in a dying fire, in ivory lines on deep indigo. A Truchet tile is a square with two quarter-circle arcs joining the midpoints of its
// sides; turned a quarter, the same tile joins the other pair of midpoints, so a field of them forms winding curves whose course depends on
// how each tile is turned. The whole window is tiled. Low in the window, where a hearth would be, an ember wakes now and then and sends a
// ring outward: every tile the ring reaches turns a quarter, smoothly, and flares ivory, then cools back to indigo, so each ring rewrites the
// curves behind it. A few small sparks rise from each ember. The fire is dying: embers wake further and further apart and send weaker
// rings, so the lines cool and the indigo slowly closes over the tiles. The run ends in that quiet, then fades and begins again.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 8484;
  const CYCLE = 200;
  const RAMP = Gallery.createRamp([[9, 12, 44], [22, 30, 86], [50, 64, 142], [118, 126, 192], [214, 208, 198], [255, 248, 228]]);
  const LEVELS = 14;
  const SPEED = 130; // ring speed, in css pixels per second
  const MAX_DROPS = 7;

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
  let sparks = [];
  let nextDrop = 0;
  let backdrop = null;
  let front = null;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    s = 32 * unit;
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
        const dy = ((j + 0.5) * s - h * 0.78) / h;
        vign[k] = Gallery.clamp(1.15 - 0.55 * dx * dx - 0.9 * dy * dy, 0.12, 1);
        glow[k] = 0.1;
      }
    }
    drops = [];
    sparks = [];
    nextDrop = 0.4;
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#05071c');
      g.addColorStop(1, '#0d1238');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h * 0.7, Math.min(w, h) * 0.4, w / 2, h * 0.7, Math.hypot(w, h) * 0.7);
      v.addColorStop(0, 'rgba(2,3,14,0)');
      v.addColorStop(1, 'rgba(2,3,14,0.6)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 246, 224,' + rng.range(0.02, 0.06) + ')' : 'rgba(0, 0, 10,' + rng.range(0.08, 0.2) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function draw(ctx, size, dt, time) {
    const d = Math.min(dt, 0.05);
    const life = Gallery.clamp(time / (CYCLE * 0.85), 0, 1); // 0 = the fire is high, 1 = dying
    const power = 1 - 0.85 * life;
    // A new ember wakes, further apart as the fire dies.
    if (time >= nextDrop && drops.length < MAX_DROPS && life < 1) {
      const x = w * Gallery.clamp(0.5 + 0.3 * (rng.next() + rng.next() + rng.next() - 1.5), 0.08, 0.92);
      const y = h * rng.range(0.55, 0.92);
      drops.push({ x: x, y: y, r: 0, prev: 0, power: power * rng.range(0.75, 1) });
      for (let q = 0; q < 9; q++) {
        sparks.push({ x: x + rng.range(-8, 8) * unit, y: y, vx: rng.range(-9, 9) * unit, vy: -rng.range(14, 46) * unit, age: 0, life: rng.range(2.5, 6) });
      }
      nextDrop = time + rng.range(1.4, 2.6) * (1 + 3.2 * life);
    }
    const reach = Math.hypot(w, h);
    for (let q = drops.length - 1; q >= 0; q--) {
      const p = drops[q];
      p.prev = p.r;
      p.r += SPEED * unit * d;
      if (p.r > reach * 0.8) drops.splice(q, 1);
    }
    for (let q = sparks.length - 1; q >= 0; q--) {
      const p = sparks[q];
      p.age += d;
      p.x += (p.vx + 6 * unit * Math.sin(time * 1.3 + q)) * d;
      p.y += p.vy * d;
      if (p.age > p.life) sparks.splice(q, 1);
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
            glow[k] = Math.max(glow[k], p.power * (1 - dist / (reach * 0.9)));
          }
        }
        ang[k] += (target[k] - ang[k]) * Math.min(1, d * 3.2);
        glow[k] = Math.max(0.1, glow[k] - d * 0.3);
      }
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    // The hearth's own glow, low in the window, weaker as the fire dies.
    const hg = ctx.createRadialGradient(w / 2, h * 0.9, 0, w / 2, h * 0.9, h * 0.8);
    hg.addColorStop(0, 'rgba(120,124,200,' + (0.16 * power).toFixed(3) + ')');
    hg.addColorStop(1, 'rgba(120,124,200,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, 0, w, h);

    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.4, 2.2 * unit);
    const paths = [];
    for (let b = 0; b < LEVELS; b++) paths.push(new Path2D());
    const r = s / 2;
    const half = s / 2;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        const level = Gallery.clamp(vign[k] * (0.22 + 0.95 * glow[k] + 0.2 * power), 0, 0.999);
        const b = Math.floor(level * LEVELS);
        const a = ang[k];
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const cx = (i + 0.5) * s;
        const cy = (j + 0.5) * s;
        const path = paths[b];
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
    ctx.globalCompositeOperation = 'lighter';
    // The rings, faint on the tiles.
    ctx.lineWidth = Math.max(1, 1.2 * unit);
    for (let q = 0; q < drops.length; q++) {
      const p = drops[q];
      const fade = Gallery.clamp(1 - p.r / (reach * 0.6), 0, 1);
      ctx.strokeStyle = 'rgba(236, 232, 214,' + (0.22 * fade * p.power).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.stroke();
    }
    // The embers: a glow at each ring's heart, and the rising sparks.
    for (let q = 0; q < drops.length; q++) {
      const p = drops[q];
      const a = p.power * Gallery.clamp(1 - p.r / (180 * unit), 0, 1);
      if (a <= 0.01) continue;
      const rr = 34 * unit;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rr);
      g.addColorStop(0, 'rgba(255,248,228,' + (0.8 * a).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,248,228,0)');
      ctx.fillStyle = g;
      ctx.fillRect(p.x - rr, p.y - rr, rr * 2, rr * 2);
    }
    for (let q = 0; q < sparks.length; q++) {
      const p = sparks[q];
      const a = Math.sin((p.age / p.life) * Math.PI) * (0.25 + 0.75 * power);
      ctx.fillStyle = 'rgba(255,246,222,' + a.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.9, 1.5 * unit), 0, TAU);
      ctx.fill();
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
