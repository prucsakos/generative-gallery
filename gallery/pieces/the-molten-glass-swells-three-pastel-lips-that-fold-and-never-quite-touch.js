// The Molten Glass Swells Three Pastel Lips That Fold and Never Quite Touch: differential growth of a closed line,
// read as molten glass, in pastel colours on a pale background. Differential growth is a closed line made of
// points joined by springs, in which new points are added all the time while the points push each other apart
// and the springs and smoothing hold the line together. The line cannot lengthen without crowding itself, so it
// buckles into folds and frills, and the folds fold again. Here three closed lines start as tiny circles in
// different places and grow slowly into wide, rounded, rippled shapes; each is filled with a translucent
// pastel (peach, mint, lilac), has a soft tinted rim inside its edge and a pale highlight high on its shoulder, as a
// blob of molten glass would, and where they overlap the colours show through each other. The background is a
// pale warm cream.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6767;
  const START_POINTS = 44;
  const MAX_POINTS = 1500;
  const GROWTH = 0.05; // share of its points each line adds every second
  const STEP = 1 / 60;
  const HOLD = 14;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  const TINTS = [
    { fill: [250, 196, 172], edge: [226, 140, 120], shine: [255, 246, 236] },
    { fill: [178, 226, 204], edge: [110, 176, 158], shine: [244, 255, 250] },
    { fill: [204, 192, 242], edge: [150, 134, 206], shine: [250, 246, 255] },
  ];

  let w = 0;
  let h = 0;
  let unit = 1;
  let rings = [];
  let bg = null;
  let acc = 0;
  let clock = 0;
  let fullAt = null;
  let sim = 0;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function makeRing(cx, cy, r, tint, phase) {
    const x = [];
    const y = [];
    for (let i = 0; i < START_POINTS; i++) {
      const a = (i / START_POINTS) * TAU;
      const rr = r * (1 + 0.04 * Math.sin(a * 3 + phase));
      x.push(cx + Math.cos(a) * rr);
      y.push(cy + Math.sin(a) * rr);
    }
    return { x: x, y: y, tint: tint, phase: phase, owed: 0 };
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    clock = 0;
    fullAt = null;
    acc = 0;
    sim = 0;
    rings = [
      makeRing(w * rng.range(0.3, 0.4), h * rng.range(0.42, 0.55), 26 * unit, TINTS[0], rng.range(0, TAU)),
      makeRing(w * rng.range(0.58, 0.68), h * rng.range(0.38, 0.5), 26 * unit, TINTS[1], rng.range(0, TAU)),
      makeRing(w * rng.range(0.46, 0.54), h * rng.range(0.58, 0.7), 26 * unit, TINTS[2], rng.range(0, TAU)),
    ];
    bg = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#f8f3ec');
      g.addColorStop(1, '#efe8df');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
  }

  function stepRing(ring) {
    const x = ring.x;
    const y = ring.y;
    const n = x.length;
    const rest = 5.2 * unit;
    const rep = 17 * unit;
    const rep2 = rep * rep;
    const fx = new Float32Array(n);
    const fy = new Float32Array(n);

    // A grid, so each point only meets its near neighbours.
    const cols = Math.ceil((w + 400) / rep) + 1;
    const rows = Math.ceil((h + 400) / rep) + 1;
    const head = new Int32Array(cols * rows).fill(-1);
    const next = new Int32Array(n);
    const cell = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const cx = Math.max(0, Math.min(cols - 1, Math.floor((x[i] + 200) / rep)));
      const cy = Math.max(0, Math.min(rows - 1, Math.floor((y[i] + 200) / rep)));
      const c = cy * cols + cx;
      cell[i] = c;
      next[i] = head[c];
      head[c] = i;
    }

    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n;
      const b = (i + 1) % n;
      // Springs to the two neighbours along the line, and smoothing toward their midpoint.
      let dx = x[a] - x[i];
      let dy = y[a] - y[i];
      let d = Math.hypot(dx, dy) || 1e-6;
      fx[i] += (dx / d) * (d - rest) * 14;
      fy[i] += (dy / d) * (d - rest) * 14;
      dx = x[b] - x[i];
      dy = y[b] - y[i];
      d = Math.hypot(dx, dy) || 1e-6;
      fx[i] += (dx / d) * (d - rest) * 14;
      fy[i] += (dy / d) * (d - rest) * 14;
      fx[i] += ((x[a] + x[b]) * 0.5 - x[i]) * 7;
      fy[i] += ((y[a] + y[b]) * 0.5 - y[i]) * 7;
      // A slight outward breath along the normal keeps the bubble swelling.
      const tx = x[b] - x[a];
      const ty = y[b] - y[a];
      const tl = Math.hypot(tx, ty) || 1;
      fx[i] += (ty / tl) * 5 * unit;
      fy[i] += (-tx / tl) * 5 * unit;
      // Repulsion from near points that are not close along the line.
      const cx = cell[i] % cols;
      const cy = (cell[i] / cols) | 0;
      for (let oy = -1; oy <= 1; oy++) {
        const yy = cy + oy;
        if (yy < 0 || yy >= rows) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const xx = cx + ox;
          if (xx < 0 || xx >= cols) continue;
          for (let j = head[yy * cols + xx]; j !== -1; j = next[j]) {
            if (j === i) continue;
            const gap = Math.abs(j - i);
            if (Math.min(gap, n - gap) < 4) continue;
            const ex = x[i] - x[j];
            const ey = y[i] - y[j];
            const e2 = ex * ex + ey * ey;
            if (e2 >= rep2 || e2 < 1e-6) continue;
            const e = Math.sqrt(e2);
            const push = (1 - e / rep) * 160;
            fx[i] += (ex / e) * push;
            fy[i] += (ey / e) * push;
          }
        }
      }
    }
    for (let i = 0; i < n; i++) {
      x[i] += fx[i] * STEP;
      y[i] += fy[i] * STEP;
    }

    // Growth: new points are added in the middle of an edge, more often along drifting stretches of the line.
    if (n < MAX_POINTS) {
      ring.owed += n * GROWTH * STEP;
      while (ring.owed >= 1 && x.length < MAX_POINTS) {
        ring.owed -= 1;
        for (let tries = 0; tries < 8; tries++) {
          const i = Math.floor(rng.next() * x.length);
          const bias = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin((i / x.length) * TAU * 3 + ring.phase + sim * 0.15));
          if (rng.next() > bias) continue;
          const b = (i + 1) % x.length;
          x.splice(i + 1, 0, (x[i] + x[b]) * 0.5);
          y.splice(i + 1, 0, (y[i] + y[b]) * 0.5);
          break;
        }
      }
    }
  }

  function tracePath(path, ring) {
    const x = ring.x;
    const y = ring.y;
    const n = x.length;
    path.moveTo((x[0] + x[1]) * 0.5, (y[0] + y[1]) * 0.5);
    for (let i = 1; i <= n; i++) {
      const a = i % n;
      const b = (i + 1) % n;
      path.quadraticCurveTo(x[a], y[a], (x[a] + x[b]) * 0.5, (y[a] + y[b]) * 0.5);
    }
    path.closePath();
  }

  function draw(ctx, size, dt, time) {
    clock = time;
    acc += Math.min(dt, 0.05);
    let steps = 0;
    while (acc >= STEP && steps < 2) {
      sim += STEP;
      for (let r = 0; r < rings.length; r++) stepRing(rings[r]);
      acc -= STEP;
      steps++;
    }
    if (acc > STEP * 2) acc = 0;
    if (fullAt === null && rings.every(function (r) { return r.x.length >= MAX_POINTS - 4; })) fullAt = time;

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);
    ctx.lineJoin = 'round';

    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r];
      const t = ring.tint;
      const path = new Path2D();
      tracePath(path, ring);
      // The body of the glass, translucent.
      ctx.fillStyle = 'rgba(' + t.fill.join(',') + ',0.5)';
      ctx.fill(path);
      // A tinted rim inside the edge, and a pale highlight on the upper left shoulder.
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < ring.x.length; i++) {
        if (ring.x[i] < minX) minX = ring.x[i];
        if (ring.x[i] > maxX) maxX = ring.x[i];
        if (ring.y[i] < minY) minY = ring.y[i];
        if (ring.y[i] > maxY) maxY = ring.y[i];
      }
      const mx = (minX + maxX) / 2;
      const my = (minY + maxY) / 2;
      const rad = Math.max(maxX - minX, maxY - minY) * 0.5 + 1;
      ctx.save();
      ctx.clip(path);
      ctx.strokeStyle = 'rgba(' + t.edge.join(',') + ',0.28)';
      ctx.lineWidth = Math.max(10, 24 * unit);
      ctx.stroke(path);
      const g = ctx.createRadialGradient(mx - rad * 0.3, my - rad * 0.34, 0, mx - rad * 0.3, my - rad * 0.34, rad * 0.85);
      g.addColorStop(0, 'rgba(' + t.shine.join(',') + ',0.7)');
      g.addColorStop(1, 'rgba(' + t.shine.join(',') + ',0)');
      ctx.fillStyle = g;
      ctx.fillRect(minX - 4, minY - 4, maxX - minX + 8, maxY - minY + 8);
      ctx.restore();
      ctx.strokeStyle = 'rgba(' + t.edge.join(',') + ',0.75)';
      ctx.lineWidth = Math.max(1, 1.6 * unit);
      ctx.stroke(path);
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 220,
    done: function () {
      return fullAt !== null && clock - fullAt > HOLD;
    },
    setup: setup,
    draw: draw,
  });
})();
