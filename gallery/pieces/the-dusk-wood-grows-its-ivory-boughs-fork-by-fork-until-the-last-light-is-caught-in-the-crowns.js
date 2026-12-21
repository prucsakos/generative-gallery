// The Dusk Wood Grows Its Ivory Boughs Fork by Fork Toward the Last Light: recursive fractal branching,
// read as a forest at dusk, in ivory lines on deep indigo. A fractal tree is drawn by one simple rule applied again and
// again: a bough splits into two or three smaller boughs, each a little shorter and thinner and turned a little to
// one side, and each of those splits the same way. Eleven trees stand in three rows, one behind another, each with its
// own random spread and lengths. They grow from the ground up, trunk first and fine twigs last, so every bough
// appears at the tip of the one before it, and when they are full a slow wind sways the crowns, the thin twigs more than
// the trunks. The far rows are faint and small and lost in the haze of the hills, the near row is bright, and a
// pale band of last light lies low on the horizon.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 2929;
  const MAX_DEPTH = 10;
  const GROW = 92; // seconds the growth of one tree takes
  const HOLD = 26; // seconds the full wood stands before it fades
  const STAR_COUNT = 40;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let sky = null;
  let hills = [];
  let trees = [];
  let stars = [];
  let clock = 0;
  let lastBirth = 0;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  // The recursive rule: one bough makes two or three smaller ones.
  function buildTree(x, baseY, trunk, row, delay) {
    const segs = [];
    const dd = GROW / (MAX_DEPTH + 1);
    function add(parent, depth, len, rel) {
      const idx = segs.length;
      segs.push({
        p: parent, d: depth, l: len, a: rel,
        birth: delay + depth * dd * rng.range(0.85, 1.1),
        dur: dd * 1.2,
        ph: rng.range(0, TAU),
      });
      if (depth >= MAX_DEPTH) return;
      const count = depth > 1 && rng.next() < 0.22 ? 3 : 2;
      const spread = rng.range(0.3, 0.56);
      for (let k = 0; k < count; k++) {
        let off;
        if (count === 2) off = (k === 0 ? -1 : 1) * spread * rng.range(0.7, 1.2);
        else off = (k - 1) * spread * rng.range(0.9, 1.2);
        add(idx, depth + 1, len * rng.range(0.7, 0.82), off + rng.range(-0.06, 0.06));
      }
    }
    add(-1, 0, trunk, rng.range(-0.08, 0.08));
    return { x: x, y: baseY, row: row, segs: segs, ax: new Float32Array(segs.length), ex: new Float32Array(segs.length), ey: new Float32Array(segs.length) };
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    clock = 0;
    sky = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#060524');
      g.addColorStop(0.55, '#14104a');
      g.addColorStop(0.82, '#2c2272');
      g.addColorStop(1, '#3a2c80');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // The last light, low on the horizon.
      const r = c.createRadialGradient(w * 0.55, h * 0.8, 0, w * 0.55, h * 0.8, w * 0.5);
      r.addColorStop(0, 'rgba(240, 226, 196, 0.3)');
      r.addColorStop(0.4, 'rgba(210, 190, 190, 0.1)');
      r.addColorStop(1, 'rgba(210, 190, 190, 0)');
      c.fillStyle = r;
      c.fillRect(0, 0, w, h);
    });
    // Three rows of hills, each laid over the trees behind it like haze.
    hills = [];
    const rows = [
      { base: 0.80, amp: 0.035, col: 'rgba(36, 28, 98, 0.78)' },
      { base: 0.88, amp: 0.04, col: 'rgba(22, 17, 68, 0.88)' },
      { base: 0.96, amp: 0.03, col: 'rgba(11, 9, 38, 1)' },
    ];
    for (let r = 0; r < rows.length; r++) {
      const ph = rng.range(0, TAU);
      const ph2 = rng.range(0, TAU);
      hills.push(layer(ctx, function (c) {
        c.fillStyle = rows[r].col;
        c.beginPath();
        c.moveTo(0, h);
        for (let x = 0; x <= w; x += 8) {
          const y = h * (rows[r].base + rows[r].amp * (Math.sin(x / w * 5 + ph) * 0.6 + Math.sin(x / w * 11 + ph2) * 0.4));
          c.lineTo(x, y);
        }
        c.lineTo(w, h);
        c.closePath();
        c.fill();
      }));
    }
    // Eleven trees in three rows: far, middle, near. Each row stands a little lower on the page.
    trees = [];
    const plan = [
      { row: 0, n: 4, base: 0.82, height: 0.34, delay: 14 },
      { row: 1, n: 4, base: 0.9, height: 0.5, delay: 7 },
      { row: 2, n: 3, base: 0.98, height: 0.72, delay: 0 },
    ];
    for (let p = 0; p < plan.length; p++) {
      const o = plan[p];
      for (let i = 0; i < o.n; i++) {
        const x = (i + 0.5 + rng.range(-0.3, 0.3)) / o.n * w;
        // A trunk of length L gives a tree about L * (1 / (1 - 0.76)) tall in the limit; scale it to the wanted height.
        const trunk = o.height * h * 0.2 * rng.range(0.9, 1.1);
        trees.push(buildTree(x, o.base * h, trunk, o.row === undefined ? p : o.row, o.delay + rng.range(0, 10)));
      }
    }
    lastBirth = 0;
    for (const tr of trees) for (const s of tr.segs) lastBirth = Math.max(lastBirth, s.birth + s.dur);
    stars = [];
    for (let i = 0; i < STAR_COUNT; i++) stars.push({ x: rng.range(0, w), y: rng.range(0, h * 0.55), r: rng.range(0.5, 1.3), ph: rng.range(0, TAU) });
  }

  function drawTree(ctx, tr, time) {
    const segs = tr.segs;
    const buckets = new Array(MAX_DEPTH + 1);
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const g = (time - s.birth) / s.dur;
      if (g <= 0) { tr.ex[i] = -1e6; continue; }
      const grow = g >= 1 ? 1 : g * g * (3 - 2 * g);
      let sx;
      let sy;
      let base;
      if (s.p < 0) { sx = tr.x; sy = tr.y; base = -Math.PI / 2; }
      else { sx = tr.ex[s.p]; sy = tr.ey[s.p]; base = tr.ax[s.p]; }
      if (sx < -1e5) { tr.ex[i] = -1e6; continue; }
      const sway = 0.018 * Math.pow(s.d / MAX_DEPTH, 1.1) * Math.sin(time * 0.42 + s.ph * 0.15 + tr.x * 0.004 + s.d * 0.35);
      const a = base + s.a + sway;
      tr.ax[i] = a;
      const L = s.l * grow;
      const ex = sx + Math.cos(a) * L;
      const ey = sy + Math.sin(a) * L;
      tr.ex[i] = ex;
      tr.ey[i] = ey;
      let b = buckets[s.d];
      if (!b) b = buckets[s.d] = new Path2D();
      b.moveTo(sx, sy);
      b.lineTo(ex, ey);
    }
    const rowAlpha = [0.3, 0.5, 0.9][tr.row];
    const rowWidth = [0.55, 0.8, 1.0][tr.row];
    const trunkW = [3.2, 5, 8][tr.row] * unit;
    ctx.lineCap = 'round';
    for (let d = 0; d <= MAX_DEPTH; d++) {
      if (!buckets[d]) continue;
      ctx.lineWidth = Math.max(0.6 * unit * rowWidth, trunkW * Math.pow(0.7, d) * rowWidth);
      const thin = d / MAX_DEPTH;
      ctx.strokeStyle = 'rgba(244, 236, 214, ' + (rowAlpha * (0.62 + 0.38 * thin)).toFixed(3) + ')';
      ctx.stroke(buckets[d]);
    }
  }

  function draw(ctx, size, dt, time) {
    clock = time;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sky, 0, 0, size.width, size.height);
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      ctx.fillStyle = 'rgba(244, 236, 214, ' + (0.25 + 0.3 * (0.5 + 0.5 * Math.sin(time * 0.5 + s.ph))).toFixed(2) + ')';
      ctx.fillRect(s.x, s.y, s.r * unit * 1.5, s.r * unit * 1.5);
    }
    // Row by row, back to front, with a hill laid over each row.
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < trees.length; i++) if (trees[i].row === row) drawTree(ctx, trees[i], time);
      ctx.drawImage(hills[row], 0, 0, size.width, size.height);
    }
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(4, 3, 20, 0)');
    g.addColorStop(1, 'rgba(4, 3, 20, 0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    done: function () { return clock > lastBirth + HOLD; },
  });
})();
