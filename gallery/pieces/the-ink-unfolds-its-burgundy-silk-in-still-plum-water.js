// The Ink Unfolds Its Burgundy Silk in Still Plum Water: differential growth of a closed line,
// read as a drop of ink in water. A ring of nodes starts as a small circle. Each node is pulled
// toward the midpoint of its two neighbours, which keeps the line smooth, and pushed away from
// every node that is close but not next to it along the line, which keeps the line from touching
// itself. Now and then a long edge splits and a new node is inserted, more often where a slow
// noise field says "grow". The line has nowhere to go but into folds, so the loop ruffles and
// frills outward like ink blooming through water. The inside of the loop is filled as the ink
// itself, plum at its dense heart and burgundy toward its edge, with a soft halo of diffusion.
// The edge is a thin brushed-copper line that catches light where it runs sideways.
//
// The window is filled when the loop reaches its node cap; the piece then fades and begins again.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 7712;
  const SHEEN = 8; // copper tones, from dark to bright, by the direction of the edge
  const STEPS_PER_FRAME = 2;
  const PRE_ROLL = 400;
  const SPLIT_RATE = 0.0007; // chance per step that a long edge splits, times the growth field
  const SMOOTH = 0.28; // pull toward the midpoint of the neighbours
  const REPEL = 0.55; // push from close, non-adjacent nodes
  const SWIRL = 0.035; // sideways push about the centre, like a slow current
  const HAZE_STRIDE = 4; // nodes skipped between points of the haze outline
  const MAX_MOVE = 1.6; // pixels a node may move in one step

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const thumb = document.documentElement.classList.contains('is-thumb');

  let w = 0;
  let h = 0;
  let unit = 1;
  let spacing = 7;
  let radius = 26;
  let cap = 8000;
  let n = 0;
  let X, Y, X2, Y2, FX, FY;
  let gridHead, gridNext, gridW, gridH;
  let rng;
  let phases;
  let water = null;
  let veil = null;
  let hazeCanvas = null;
  let hazeCtx = null;
  let inkFill = null;
  let stepNo = 0;



  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Gallery.clamp(Math.min(w, h) / 900, 0.7, 1.6);
    spacing = 10 * unit;
    radius = 52 * unit; // wide repulsion: broad billowing lobes, not a fine maze
    cap = Math.round(Gallery.clamp((w * h) / (unit * unit * 300), 1200, thumb ? 2500 : 6000));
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

    // A small, slightly lumpy circle, a little above centre, where the drop lands.
    n = 70;
    const r0 = Math.min(w, h) * 0.05;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const rr = r0 * (1 + 0.14 * Math.sin(a * 3 + 1) + rng.range(-0.04, 0.04));
      X[i] = w / 2 + Math.cos(a) * rr;
      Y[i] = h * 0.48 + Math.sin(a) * rr * 0.9;
    }

    gridW = Math.ceil(w / radius) + 2;
    gridH = Math.ceil(h / radius) + 2;
    gridHead = new Int32Array(gridW * gridH);
    gridNext = new Int32Array(room);

    water = Gallery.layer(ctx, function (c) {
      // Still water: a lit plum at the centre, falling to near black at the edges, with a few
      // faint horizontal drifts like light on a calm surface.
      const g = c.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h / 2, Math.hypot(w, h) * 0.58);
      g.addColorStop(0, '#3c1a3a');
      g.addColorStop(0.55, '#1d0c20');
      g.addColorStop(1, '#0a0410');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) {
        const y = rng.next() * h;
        const x = rng.next() * w;
        const len = rng.range(0.15, 0.5) * w;
        const gr = c.createLinearGradient(x, 0, x + len, 0);
        gr.addColorStop(0, 'rgba(214, 140, 96, 0)');
        gr.addColorStop(0.5, 'rgba(214, 140, 96, ' + rng.range(0.015, 0.04) + ')');
        gr.addColorStop(1, 'rgba(214, 140, 96, 0)');
        c.fillStyle = gr;
        c.fillRect(x, y, len, rng.range(1, 2.4) * unit);
      }
    });
    // The ink's own colour, laid across the window and clipped to the loop each frame:
    // dense plum at the centre, burgundy toward the edge.
    inkFill = Gallery.layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h * 0.48, 0, w / 2, h * 0.48, Math.hypot(w, h) * 0.46);
      g.addColorStop(0, '#1e0618');
      g.addColorStop(0.4, '#4a0f2c');
      g.addColorStop(0.8, '#7c1c40');
      g.addColorStop(1, '#96294a');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    hazeCanvas = document.createElement('canvas');
    hazeCanvas.width = Math.max(1, Math.round(ctx.canvas.width / 2));
    hazeCanvas.height = Math.max(1, Math.round(ctx.canvas.height / 2));
    hazeCtx = hazeCanvas.getContext('2d');
    hazeCtx.setTransform(hazeCanvas.width / w, 0, 0, hazeCanvas.height / h, 0, 0);
    veil = Gallery.layer(ctx, function (c) {
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.4, Math.hypot(w, h) * 0.62, 'rgba(0, 0, 0, 0)', 'rgba(4, 1, 6, 0.7)', w, h);
    });

    stepNo = 0;
    for (let s = 0; s < PRE_ROLL; s++) step();
  }

  // Slow growth field: where it is high, edges split more readily.
  function growth(x, y, t) {
    let g = 0;
    for (const p of phases) g += Math.sin(x * p.fx + p.px + t * p.s) * Math.sin(y * p.fy + p.py - t * p.s * 0.7);
    return Gallery.clamp(0.55 + 0.45 * g, 0.05, 1.4);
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

    gridHead.fill(-1);
    for (let i = 0; i < n; i++) {
      const gx = Gallery.clamp((X[i] / R) | 0, 0, gridW - 1);
      const gy = Gallery.clamp((Y[i] / R) | 0, 0, gridH - 1);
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

      const gx = Gallery.clamp((x / R) | 0, 0, gridW - 1);
      const gy = Gallery.clamp((y / R) | 0, 0, gridH - 1);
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

      // The window's edge: a soft wall, squarish, so the ink fills the corners too.
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const s = Math.pow(Math.abs(nx), 3) + Math.pow(Math.abs(ny), 3);
      if (s > 0.8) {
        const push = (s - 0.8) * 7;
        fx -= nx * push;
        fy -= ny * push;
      }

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

  // Brushed copper: dark where an edge runs up and down, bright where it runs sideways.
  const COPPER = [];
  for (let k = 0; k < SHEEN; k++) {
    const t = k / (SHEEN - 1);
    COPPER.push([Math.round(112 + 138 * t), Math.round(58 + 114 * t), Math.round(36 + 82 * t)]);
  }

  function draw(ctx, size, dt, time) {
    for (let s = 0; s < STEPS_PER_FRAME; s++) step();

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(water, 0, 0, size.width, size.height);

    // The loop as one path.
    const loop = new Path2D();
    loop.moveTo(X[0], Y[0]);
    for (let i = 1; i < n; i++) loop.lineTo(X[i], Y[i]);
    loop.closePath();

    // Diffusion: a soft burgundy haze round the edge, wide and faint, in three widths.
    // The haze is 12 to 36 px wide, so it is traced from every fourth node: its shape is the same to
    // the eye, and a wide stroke of a path with a quarter of the vertices is far cheaper.
    const haze = new Path2D();
    haze.moveTo(X[0], Y[0]);
    for (let i = HAZE_STRIDE; i < n; i += HAZE_STRIDE) haze.lineTo(X[i], Y[i]);
    haze.closePath();
    // It is laid on a canvas of half the size and stretched over the window, which suits so soft a glow.
    hazeCtx.clearRect(0, 0, size.width, size.height);
    hazeCtx.lineJoin = 'round';
    hazeCtx.lineCap = 'round';
    hazeCtx.strokeStyle = 'rgba(138, 30, 64, 0.07)';
    for (let k = 3; k >= 1; k--) {
      hazeCtx.lineWidth = k * 12 * unit;
      hazeCtx.stroke(haze);
    }
    ctx.drawImage(hazeCanvas, 0, 0, size.width, size.height);

    // The ink: the loop's inside, filled with the ink colour.
    ctx.save();
    ctx.clip(loop);
    ctx.globalAlpha = 0.94;
    ctx.drawImage(inkFill, 0, 0, size.width, size.height);
    // A slow breath of light moving inside the ink, so it never sits flat.
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1;
    const bx = size.width * (0.5 + 0.3 * Math.sin(time * 0.05));
    const by = size.height * (0.48 + 0.26 * Math.sin(time * 0.037 + 1.3));
    const g = ctx.createRadialGradient(bx, by, 0, bx, by, Math.max(size.width, size.height) * 0.32);
    g.addColorStop(0, 'rgba(190, 70, 96, 0.14)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.restore();

    // The edge: a thin brushed-copper line, by direction, with a second pale pass on the brightest.
    const paths = [];
    for (let k = 0; k < SHEEN; k++) paths.push(new Path2D());
    let prevK = -1;
    for (let i = 0; i < n; i++) {
      const q = i === n - 1 ? 0 : i + 1;
      const dx = X[q] - X[i];
      const dy = Y[q] - Y[i];
      const len = Math.sqrt(dx * dx + dy * dy) + 0.0001;
      const k = Gallery.clamp((Math.pow(Math.abs(dx) / len, 1.5) * SHEEN) | 0, 0, SHEEN - 1);
      // Runs of edges in the same tone are one polyline: the same line, half the path commands.
      if (k !== prevK) paths[k].moveTo(X[i], Y[i]);
      paths[k].lineTo(X[q], Y[q]);
      prevK = k;
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineWidth = 1.7 * unit;
    for (let k = 0; k < SHEEN; k++) {
      const c = COPPER[k];
      ctx.strokeStyle = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
      ctx.stroke(paths[k]);
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 0.7 * unit;
    ctx.strokeStyle = 'rgba(255, 214, 170, 0.3)';
    ctx.stroke(paths[SHEEN - 1]);
    ctx.stroke(paths[SHEEN - 2]);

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
