// The Ink Drops Bloom Through the Clay Tiles and the Slashes Turn to Follow: Truchet tiles that rotate in ripples,
// read as ink dropped in water, in warm earth tones. This is the diagonal form of the Truchet tile: a square
// holding one stroke from corner to corner, leaning either way, so that neighbouring strokes join into a
// maze of long slashes and diamonds. Every few seconds a drop of ink falls at a point on the sheet, in umber,
// burnt sienna, ochre or terracotta, and a ring spreads from it. As the front of the ring reaches a tile the
// tile swings a quarter turn, which flips its slash from one diagonal to the other, so the maze is rewritten
// behind every ring, and the tile takes up the ink: dark and full at the front, thinning to a soft stain behind
// as the ink spreads and cools. Slowly the old ink fades to a pale sand stain on the cream sheet, ready for
// the next drop.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1881;
  const TILE = 0.04; // tile size, in shorter sides
  const SPEED = 0.07; // ring speed, shorter sides a second
  const BLEED = 0.1; // how far behind the front the ink stays thick, in shorter sides
  const DROP_EVERY = 6.5;
  const LEVELS = 6;

  const INKS = [
    [78, 44, 30], // umber
    [150, 64, 34], // burnt sienna
    [194, 132, 40], // ochre
    [182, 84, 58], // terracotta
  ];
  const STAIN = [206, 184, 150];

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
  let level = null;
  let ink = null;
  let lastRing = null;
  let rings = [];
  let nextDrop = 0;
  let ringId = 0;
  let bg = null;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function addRing(time) {
    rings.push({ x: rng.range(0.08, 0.92) * w, y: rng.range(0.08, 0.92) * h, t0: time, id: ++ringId, ink: Math.floor(rng.next() * INKS.length), r: 0 });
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
    level = new Float32Array(N);
    ink = new Uint8Array(N);
    lastRing = new Int32Array(N);
    for (let k = 0; k < N; k++) {
      const o = rng.next() < 0.5 ? 0 : 1;
      rot[k] = target[k] = o;
      ink[k] = Math.floor(rng.next() * INKS.length);
    }
    rings = [];
    ringId = 0;
    addRing(0);
    addRing(-3);
    nextDrop = DROP_EVERY;
    bg = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      g.addColorStop(0, '#f3e8d4');
      g.addColorStop(1, '#e4d3b8');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
  }

  function draw(ctx, size, dt, time) {
    const step = Math.min(dt, 0.05);
    if (time >= nextDrop) { addRing(time); nextDrop = time + DROP_EVERY * rng.range(0.75, 1.25); }
    const maxR = Math.hypot(w, h);
    for (let r = rings.length - 1; r >= 0; r--) {
      const ring = rings[r];
      ring.r = (time - ring.t0) * SPEED * short;
      if (ring.r > maxR + BLEED * short * 3) rings.splice(r, 1);
    }
    const bleed = BLEED * short;
    const decay = Math.exp(-step * 0.05);
    const ease = 1 - Math.exp(-step * 2.2);
    const N = cols * rows;
    const paths = [];
    for (let k = 0; k < INKS.length * LEVELS; k++) paths.push(new Path2D());
    const half = T * 0.68;
    for (let k = 0; k < N; k++) {
      const i = k % cols;
      const j = (k / cols) | 0;
      const cx = i * T + T / 2;
      const cy = j * T + T / 2;
      let lv = level[k] * decay;
      for (let r = 0; r < rings.length; r++) {
        const ring = rings[r];
        const dx = cx - ring.x;
        const dy = cy - ring.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > ring.r) continue;
        if (lastRing[k] !== ring.id) { lastRing[k] = ring.id; target[k] += 1; }
        const v = Math.exp(-(ring.r - d) / bleed);
        if (v > lv) { lv = v; ink[k] = ring.ink; }
      }
      level[k] = lv;
      rot[k] += (target[k] - rot[k]) * ease;
      const theta = Math.PI / 4 + rot[k] * (Math.PI / 2);
      const ex = Math.cos(theta) * half;
      const ey = Math.sin(theta) * half;
      const lvl = Math.min(LEVELS - 1, Math.floor(lv * LEVELS));
      const p = paths[ink[k] * LEVELS + lvl];
      p.moveTo(cx - ex, cy - ey);
      p.lineTo(cx + ex, cy + ey);
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);
    ctx.lineCap = 'round';
    for (let c = 0; c < INKS.length; c++) {
      for (let l = 0; l < LEVELS; l++) {
        const f = l / (LEVELS - 1);
        const mixf = Math.pow(f, 0.8);
        const col = INKS[c];
        const r = STAIN[0] + (col[0] - STAIN[0]) * mixf;
        const g = STAIN[1] + (col[1] - STAIN[1]) * mixf;
        const b = STAIN[2] + (col[2] - STAIN[2]) * mixf;
        ctx.strokeStyle = 'rgba(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ',' + (0.55 + 0.4 * f).toFixed(2) + ')';
        ctx.lineWidth = T * (0.2 + 0.14 * f);
        ctx.stroke(paths[c * LEVELS + l]);
      }
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 200,
    setup: setup,
    draw: draw,
  });
})();
