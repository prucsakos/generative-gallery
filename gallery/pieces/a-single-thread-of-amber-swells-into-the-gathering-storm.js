// A Single Thread of Amber Swells Into the Gathering Storm: differential growth of a closed
// line. A ring of nodes starts as a small circle. Each node is pulled toward the midpoint of its
// two neighbours, which keeps the line smooth, and pushed away from every node that is close but
// not next to it along the line, which keeps the line from touching itself. Now and then a long
// edge splits and a new node is inserted, more often where a slow noise field says "grow". The
// line has nowhere to go but into folds, so it ruffles and frills outward, filling the window as
// one unbroken loop, with a faint swirl about the centre that makes the whole mass turn like
// weather. Amber at the heart, rose in the middle, wine and then black at the edges. Now and
// then a soft sheet of amber light flashes behind it.
//
// The window is filled when the loop reaches its node cap; the piece then fades and begins again.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 6404;
  const BUCKETS = 16;
  const STEPS_PER_FRAME = 3;
  const PRE_ROLL = 500;
  const SPLIT_RATE = 0.0007; // chance per step that a long edge splits, times the growth field
  const SMOOTH = 0.28; // pull toward the midpoint of the neighbours
  const REPEL = 0.55; // push from close, non-adjacent nodes
  const SWIRL = 0.05; // sideways push about the centre
  const MAX_MOVE = 1.6; // pixels a node may move in one step

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const thumb = document.documentElement.classList.contains('is-thumb');

  let w = 0;
  let h = 0;
  let unit = 1;
  let spacing = 7;
  let radius = 26; // how far a node repels
  let cap = 8000;
  let n = 0;
  let X, Y, X2, Y2, FX, FY;
  let gridHead, gridNext, gridW, gridH;
  let rng;
  let phases;
  let glowLayer = null;
  let veil = null;
  let stepNo = 0;
  let flashes = [];

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    spacing = 7 * unit;
    radius = 26 * unit;
    cap = Math.round(clamp((w * h) / (18 * unit * 7 * unit), 1500, thumb ? 3500 : 9500));
    rng = Gallery.createRandom(seed);
    phases = [];
    for (let k = 0; k < 4; k++) phases.push({ fx: rng.range(1.2, 3.2) / Math.min(w, h), fy: rng.range(1.2, 3.2) / Math.min(w, h), px: rng.range(0, TAU), py: rng.range(0, TAU), s: rng.range(0.02, 0.05) });

    const room = cap + 400;
    X = new Float32Array(room);
    Y = new Float32Array(room);
    X2 = new Float32Array(room);
    Y2 = new Float32Array(room);
    FX = new Float32Array(room);
    FY = new Float32Array(room);

    // A small, slightly lumpy circle at the centre.
    n = 70;
    const r0 = Math.min(w, h) * 0.055;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const rr = r0 * (1 + 0.12 * Math.sin(a * 3 + 1) + rng.range(-0.04, 0.04));
      X[i] = w / 2 + Math.cos(a) * rr;
      Y[i] = h / 2 + Math.sin(a) * rr * 0.9;
    }

    gridW = Math.ceil(w / radius) + 2;
    gridH = Math.ceil(h / radius) + 2;
    gridHead = new Int32Array(gridW * gridH);
    gridNext = new Int32Array(room);

    // Flashes of sheet light, at fixed odd intervals.
    flashes = [];
    let t = rng.range(6, 12);
    for (let i = 0; i < 40; i++) {
      flashes.push({ t: t, x: rng.range(0.25, 0.75), y: rng.range(0.2, 0.7), s: rng.range(0.5, 1) });
      t += rng.range(9, 20);
    }

    glowLayer = document.createElement('canvas');
    glowLayer.width = ctx.canvas.width;
    glowLayer.height = ctx.canvas.height;
    const g = glowLayer.getContext('2d');
    g.setTransform(ctx.getTransform());
    const base = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.55);
    base.addColorStop(0, '#1d0c0a');
    base.addColorStop(0.5, '#0b0507');
    base.addColorStop(1, '#030102');
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);

    veil = document.createElement('canvas');
    veil.width = ctx.canvas.width;
    veil.height = ctx.canvas.height;
    const v = veil.getContext('2d');
    v.setTransform(ctx.getTransform());
    const vg = v.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.38, w / 2, h / 2, Math.hypot(w, h) * 0.6);
    vg.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vg.addColorStop(1, 'rgba(0, 0, 0, 0.82)');
    v.fillStyle = vg;
    v.fillRect(0, 0, w, h);

    stepNo = 0;
    for (let s = 0; s < PRE_ROLL; s++) step();
  }

  // Slow growth field: where it is high, edges split more readily.
  function growth(x, y, t) {
    let g = 0;
    for (const p of phases) g += Math.sin(x * p.fx + p.px + t * p.s) * Math.sin(y * p.fy + p.py - t * p.s * 0.7);
    return clamp(0.55 + 0.45 * g, 0.05, 1.4);
  }

  function step() {
    stepNo++;
    const t = stepNo / 60;
    const R = radius;
    const R2 = R * R;
    const cx = w / 2;
    const cy = h / 2;
    const rx = w * 0.5;
    const ry = h * 0.5;

    // Hash the nodes into a grid, so near neighbours are cheap to find.
    gridHead.fill(-1);
    for (let i = 0; i < n; i++) {
      const gx = clamp((X[i] / R) | 0, 0, gridW - 1);
      const gy = clamp((Y[i] / R) | 0, 0, gridH - 1);
      const c = gy * gridW + gx;
      gridNext[i] = gridHead[c];
      gridHead[c] = i;
    }

    for (let i = 0; i < n; i++) {
      const p = i === 0 ? n - 1 : i - 1;
      const q = i === n - 1 ? 0 : i + 1;
      const x = X[i];
      const y = Y[i];
      let fx = ((X[p] + X[q]) * 0.5 - x) * SMOOTH;
      let fy = ((Y[p] + Y[q]) * 0.5 - y) * SMOOTH;

      const gx = clamp((x / R) | 0, 0, gridW - 1);
      const gy = clamp((y / R) | 0, 0, gridH - 1);
      for (let oy = -1; oy <= 1; oy++) {
        const yy = gy + oy;
        if (yy < 0 || yy >= gridH) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const xx = gx + ox;
          if (xx < 0 || xx >= gridW) continue;
          for (let j = gridHead[yy * gridW + xx]; j !== -1; j = gridNext[j]) {
            if (j === i) continue;
            let gap = i > j ? i - j : j - i;
            if (gap > n - gap) gap = n - gap;
            if (gap < 3) continue;
            const dx = x - X[j];
            const dy = y - Y[j];
            const d2 = dx * dx + dy * dy;
            if (d2 >= R2 || d2 < 0.0001) continue;
            const d = Math.sqrt(d2);
            const k = (1 - d / R) * REPEL / d;
            fx += dx * k * R * 0.12;
            fy += dy * k * R * 0.12;
          }
        }
      }

      // The window's edge: a soft wall, squarish, so the loop fills the corners too.
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const s = Math.pow(Math.abs(nx), 3) + Math.pow(Math.abs(ny), 3);
      if (s > 0.8) {
        const push = (s - 0.8) * 7;
        fx -= nx * push;
        fy -= ny * push;
      }

      // A slow swirl about the centre.
      const ddx = x - cx;
      const ddy = y - cy;
      const dd = Math.sqrt(ddx * ddx + ddy * ddy) + 40;
      fx += (-ddy / dd) * SWIRL;
      fy += (ddx / dd) * SWIRL;

      const m = Math.sqrt(fx * fx + fy * fy);
      if (m > MAX_MOVE) {
        fx *= MAX_MOVE / m;
        fy *= MAX_MOVE / m;
      }
      FX[i] = fx;
      FY[i] = fy;
    }
    for (let i = 0; i < n; i++) {
      X[i] += FX[i];
      Y[i] += FY[i];
    }

    // Growth: some long-enough edges split in two, more where the field is high.
    if (n >= cap) return;
    const minLen = spacing * 0.75;
    let m = 0;
    for (let i = 0; i < n; i++) {
      X2[m] = X[i];
      Y2[m] = Y[i];
      m++;
      const q = i === n - 1 ? 0 : i + 1;
      const dx = X[q] - X[i];
      const dy = Y[q] - Y[i];
      const d2 = dx * dx + dy * dy;
      if (m < cap && d2 > minLen * minLen && rng.next() < SPLIT_RATE * growth(X[i], Y[i], t) * 40 * (d2 > spacing * spacing * 2.2 ? 4 : 1) / (1 + n / 800)) {
        X2[m] = (X[i] + X[q]) * 0.5 + rng.range(-0.3, 0.3);
        Y2[m] = (Y[i] + Y[q]) * 0.5 + rng.range(-0.3, 0.3);
        m++;
      }
    }
    let sw = X;
    X = X2;
    X2 = sw;
    sw = Y;
    Y = Y2;
    Y2 = sw;
    n = m;
  }

  // Colour by distance from the centre: amber, rose, wine, then black at the window's edge.
  const RAMP = [
    [0.0, [255, 205, 120]],
    [0.3, [255, 170, 92]],
    [0.55, [255, 112, 138]],
    [0.8, [166, 48, 84]],
    [1.0, [60, 14, 30]],
  ];
  function rampColour(t) {
    for (let i = 1; i < RAMP.length; i++) {
      if (t <= RAMP[i][0]) {
        const a = RAMP[i - 1];
        const b = RAMP[i];
        const u = (t - a[0]) / (b[0] - a[0]);
        return [a[1][0] + (b[1][0] - a[1][0]) * u, a[1][1] + (b[1][1] - a[1][1]) * u, a[1][2] + (b[1][2] - a[1][2]) * u];
      }
    }
    return RAMP[RAMP.length - 1][1];
  }
  const COLOURS = [];
  for (let b = 0; b < BUCKETS; b++) COLOURS.push(rampColour((b + 0.5) / BUCKETS));

  function draw(ctx, size, dt, time) {
    for (let s = 0; s < STEPS_PER_FRAME; s++) step();

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(glowLayer, 0, 0, size.width, size.height);

    // Cloud-light: a few big soft blooms of amber and rose drifting slowly behind the line.
    ctx.globalCompositeOperation = 'lighter';
    const reach = Math.max(size.width, size.height);
    for (let k = 0; k < 5; k++) {
      const bx = size.width * (0.5 + 0.34 * Math.sin(time * (0.021 + k * 0.007) + k * 1.9));
      const by = size.height * (0.5 + 0.3 * Math.sin(time * (0.017 + k * 0.005) + k * 2.7));
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, reach * 0.34);
      const warm = k % 2 === 0 ? '255, 150, 80' : '255, 100, 130';
      g.addColorStop(0, 'rgba(' + warm + ', 0.07)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size.width, size.height);
    }

    // Sheet light: a soft amber flash, rare and quiet.
    for (const f of flashes) {
      const age = time - f.t;
      if (age < 0 || age > 3) continue;
      const k = Math.exp(-age * 2.2) * (age < 0.15 ? age / 0.15 : 1) * 0.13 * f.s;
      const r = Math.max(size.width, size.height) * 0.6;
      const g = ctx.createRadialGradient(f.x * size.width, f.y * size.height, 0, f.x * size.width, f.y * size.height, r);
      g.addColorStop(0, 'rgba(255, 170, 90,' + k + ')');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size.width, size.height);
    }

    // The line, in colour buckets by distance from the centre.
    const cx = size.width / 2;
    const cy = size.height / 2;
    const rx = size.width * 0.5;
    const ry = size.height * 0.5;
    const paths = [];
    for (let b = 0; b < BUCKETS; b++) paths.push(new Path2D());
    for (let i = 0; i < n; i++) {
      const q = i === n - 1 ? 0 : i + 1;
      const nx = (X[i] - cx) / rx;
      const ny = (Y[i] - cy) / ry;
      const r = Math.pow(Math.pow(Math.abs(nx), 3) + Math.pow(Math.abs(ny), 3), 1 / 3);
      const b = clamp((r * BUCKETS) | 0, 0, BUCKETS - 1);
      paths[b].moveTo(X[i], Y[i]);
      paths[b].lineTo(X[q], Y[q]);
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let pass = 0; pass < 2; pass++) {
      ctx.globalCompositeOperation = pass === 0 ? 'lighter' : 'source-over';
      ctx.lineWidth = (pass === 0 ? 11 : 2.2) * unit;
      for (let b = 0; b < BUCKETS; b++) {
        const c = COLOURS[b];
        ctx.strokeStyle = 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (pass === 0 ? 0.11 : 0.95) + ')';
        ctx.stroke(paths[b]);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    done: function () {
      return n >= cap * 0.97;
    },
    cycle: 240, // seconds, in case the loop never reaches its cap
  });
})();
