// The City Turns Its Amber Blocks in Slow Rings and the Night Streets Remember the Light: truchet tiles that rotate in ripples, read as a city
// seen from above at night, in warm earth tones. A Truchet tile is a square holding two quarter-circle arcs; turned a quarter, the same tile
// joins the other pair of midpoints, so a field of them makes winding streets. Here each tile is a city block: the two quarter-discs inside the
// arcs are the blocks, filled in umber, and the arcs between them are the streets, edged in ochre. A district wakes now and then somewhere in
// the window and sends a ring of light outward, like a wave of lamps coming on. Every tile the ring reaches turns a quarter, smoothly, so the
// streets are rerouted behind it, and its blocks and streets flare from terracotta to amber to sand, then sink back to umber. The city never
// settles into the same plan twice. The edges fall away into the dark.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 9191;
  const CYCLE = 240;
  const RAMP = Gallery.createRamp([[12, 7, 5], [46, 25, 15], [96, 52, 28], [158, 88, 44], [208, 140, 66], [238, 192, 120], [252, 228, 176]]);
  const LEVELS = 14;
  const SPEED = 105; // ring speed, in css pixels per second
  const MAX_DROPS = 8;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let s = 40;
  let cols = 0;
  let rows = 0;
  let ang = null;
  let target = null;
  let glow = null;
  let vign = null;
  let drops = [];
  let nextDrop = 0;
  let backdrop = null;
  let front = null;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    s = 40 * unit;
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
        vign[k] = Gallery.clamp(1.1 - 0.6 * (dx * dx + dy * dy), 0.18, 1);
        glow[k] = 0.08 + 0.1 * rng.next();
      }
    }
    drops = [];
    nextDrop = 0.3;
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#120a06');
      g.addColorStop(1, '#0a0503');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(6,3,2,0)');
      v.addColorStop(1, 'rgba(6,3,2,0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 214, 160,' + rng.range(0.02, 0.06) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function draw(ctx, size, dt, time) {
    const d = Math.min(dt, 0.05);
    if (time >= nextDrop && drops.length < MAX_DROPS) {
      drops.push({ x: rng.range(0.08, 0.92) * w, y: rng.range(0.1, 0.9) * h, r: 0, prev: 0, power: rng.range(0.75, 1) });
      nextDrop = time + rng.range(2, 3.8);
    }
    const reach = Math.hypot(w, h);
    for (let q = drops.length - 1; q >= 0; q--) {
      const p = drops[q];
      p.prev = p.r;
      p.r += SPEED * unit * d;
      if (p.r > reach * 0.75) drops.splice(q, 1);
    }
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
            glow[k] = Math.max(glow[k], p.power * (1 - dist / (reach * 0.8)));
          }
        }
        ang[k] += (target[k] - ang[k]) * Math.min(1, d * 3);
        glow[k] = Math.max(0.12, glow[k] - d * 0.28);
      }
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    const blocks = [];
    const streets = [];
    for (let b = 0; b < LEVELS; b++) {
      blocks.push(new Path2D());
      streets.push(new Path2D());
    }
    const r = s / 2;
    const half = s / 2;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        const level = Gallery.clamp(vign[k] * (0.36 + 0.85 * glow[k]), 0, 0.999);
        const b = Math.floor(level * LEVELS);
        const a = ang[k];
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const cx = (i + 0.5) * s;
        const cy = (j + 0.5) * s;
        const ax = cx + (-half) * ca - (-half) * sa;
        const ay = cy + (-half) * sa + (-half) * ca;
        const bx = cx - (-half) * ca + (-half) * sa;
        const by = cy - (-half) * sa - (-half) * ca;
        const bp = blocks[b];
        // The two blocks: quarter-discs at opposite corners, a little smaller than the arcs.
        const rb = r * 0.78;
        bp.moveTo(ax, ay);
        bp.arc(ax, ay, rb, a, a + Math.PI / 2);
        bp.closePath();
        bp.moveTo(bx, by);
        bp.arc(bx, by, rb, a + Math.PI, a + Math.PI * 1.5);
        bp.closePath();
        const sp = streets[b];
        sp.moveTo(ax + Math.cos(a) * r, ay + Math.sin(a) * r);
        sp.arc(ax, ay, r, a, a + Math.PI / 2);
        sp.moveTo(bx + Math.cos(a + Math.PI) * r, by + Math.sin(a + Math.PI) * r);
        sp.arc(bx, by, r, a + Math.PI, a + Math.PI * 1.5);
      }
    }
    for (let b = 0; b < LEVELS; b++) {
      const ci = Math.round(((b + 0.5) / LEVELS) * 255) * 3;
      const cb = Math.max(0, ci - 3 * 36);
      ctx.fillStyle = 'rgb(' + RAMP[cb] + ',' + RAMP[cb + 1] + ',' + RAMP[cb + 2] + ')';
      ctx.fill(blocks[b]);
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.4, 2.4 * unit);
    for (let b = 0; b < LEVELS; b++) {
      const ci = Math.round(((b + 0.5) / LEVELS) * 255) * 3;
      ctx.strokeStyle = 'rgb(' + RAMP[ci] + ',' + RAMP[ci + 1] + ',' + RAMP[ci + 2] + ')';
      ctx.stroke(streets[b]);
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = Math.max(1, 1.2 * unit);
    for (let q = 0; q < drops.length; q++) {
      const p = drops[q];
      const fade = Gallery.clamp(1 - p.r / (reach * 0.55), 0, 1);
      ctx.strokeStyle = 'rgba(255, 190, 110,' + (0.2 * fade * p.power).toFixed(3) + ')';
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
