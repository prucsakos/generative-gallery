// The High Pass Folds Its Ochre Line as the Snow Comes Down: differential growth of a closed
// line, read as snow falling on a mountain pass. A ring of nodes starts as a small circle. Each
// node is pulled toward the midpoint of its two neighbours, which keeps the line smooth, and
// pushed away from every node that is close but not next to it along the line, which keeps the
// line from touching itself. Now and then a long edge splits and a new node is inserted, more
// often where a slow noise field says "grow". The line has nowhere to go but into folds, so the
// loop ruffles outward like a range of ridges and spurs seen from above. The inside of the loop
// is filled as warm earth, umber at its heart, sienna and ochre toward its edge, and the edge
// is a thin line of sand that catches light. Over it all, snow falls slowly and drifts on a
// breeze, thin ivory flakes that settle on nothing and are gone.
//
// The window is filled when the loop reaches its node cap; the piece then fades and begins again.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 3141;
  const SHEEN = 8; // sand tones, from dark to bright, by the direction of the edge
  const STEPS_PER_FRAME = 2;
  const PRE_ROLL = 400;
  const SPLIT_RATE = 0.0007; // chance per step that a long edge splits, times the growth field
  const SMOOTH = 0.28; // pull toward the midpoint of the neighbours
  const REPEL = 0.55; // push from close, non-adjacent nodes
  const SWIRL = 0.025; // sideways push about the centre, like a slow wind
  const HAZE_STRIDE = 4; // nodes skipped between points of the haze outline
  const MAX_MOVE = 1.6; // pixels a node may move in one step
  const FLAKES = 320;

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
  let sky = null;
  let veil = null;
  let hazeCanvas = null;
  let hazeCtx = null;
  let earthFill = null;
  let flakes = [];
  let stepNo = 0;



  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Gallery.clamp(Math.min(w, h) / 900, 0.7, 1.6);
    spacing = 10 * unit;
    radius = 52 * unit;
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

    n = 70;
    const r0 = Math.min(w, h) * 0.05;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const rr = r0 * (1 + 0.14 * Math.sin(a * 3 + 1) + rng.range(-0.04, 0.04));
      X[i] = w / 2 + Math.cos(a) * rr;
      Y[i] = h * 0.52 + Math.sin(a) * rr * 0.9;
    }

    gridW = Math.ceil(w / radius) + 2;
    gridH = Math.ceil(h / radius) + 2;
    gridHead = new Int32Array(gridW * gridH);
    gridNext = new Int32Array(room);

    sky = Gallery.layer(ctx, function (c) {
      // A dusk sky over the pass: warm umber low, near black above, with faint far ridges.
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0d0907');
      g.addColorStop(0.6, '#241711');
      g.addColorStop(1, '#3a2418');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      for (let r = 0; r < 3; r++) {
        const base = h * (0.62 + r * 0.1);
        c.beginPath();
        c.moveTo(0, h);
        for (let x = 0; x <= w; x += 8) {
          const y = base - (0.04 + 0.02 * (2 - r)) * h * (0.6 + 0.4 * Math.sin(x * 0.004 * (r + 1) + rng.range(0, 0.01) + r * 2.1)) - 18 * Math.sin(x * 0.013 + r);
          c.lineTo(x, y);
        }
        c.lineTo(w, h);
        c.closePath();
        c.fillStyle = 'rgba(' + (70 - r * 14) + ', ' + (44 - r * 8) + ', ' + (30 - r * 5) + ', 0.35)';
        c.fill();
      }
    });
    // The earth's own colour, laid across the window and clipped to the loop each frame.
    earthFill = Gallery.layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h * 0.52, 0, w / 2, h * 0.52, Math.hypot(w, h) * 0.46);
      g.addColorStop(0, '#2e1a10');
      g.addColorStop(0.4, '#6b3b21');
      g.addColorStop(0.8, '#a6642f');
      g.addColorStop(1, '#c58a45');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    hazeCanvas = document.createElement('canvas');
    hazeCanvas.width = Math.max(1, Math.round(ctx.canvas.width / 2));
    hazeCanvas.height = Math.max(1, Math.round(ctx.canvas.height / 2));
    hazeCtx = hazeCanvas.getContext('2d');
    hazeCtx.setTransform(hazeCanvas.width / w, 0, 0, hazeCanvas.height / h, 0, 0);
    veil = Gallery.layer(ctx, function (c) {
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.4, Math.hypot(w, h) * 0.62, 'rgba(0, 0, 0, 0)', 'rgba(8, 4, 2, 0.7)', w, h);
    });

    flakes = [];
    for (let i = 0; i < FLAKES; i++) {
      const depth = rng.next();
      flakes.push({ x: rng.next() * w, y: rng.next() * h, d: depth, ph: rng.range(0, TAU) });
    }

    stepNo = 0;
    for (let s = 0; s < PRE_ROLL; s++) step();
  }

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

  // Sand: dark where an edge runs up and down, bright where it runs sideways.
  const SAND = [];
  for (let k = 0; k < SHEEN; k++) {
    const t = k / (SHEEN - 1);
    SAND.push([Math.round(120 + 126 * t), Math.round(78 + 118 * t), Math.round(44 + 88 * t)]);
  }

  function draw(ctx, size, dt, time) {
    for (let s = 0; s < STEPS_PER_FRAME; s++) step();

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(sky, 0, 0, size.width, size.height);

    const loop = new Path2D();
    loop.moveTo(X[0], Y[0]);
    for (let i = 1; i < n; i++) loop.lineTo(X[i], Y[i]);
    loop.closePath();

    // A soft warm haze round the edge, wide and faint, in three widths.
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
    hazeCtx.strokeStyle = 'rgba(176, 104, 52, 0.07)';
    for (let k = 3; k >= 1; k--) {
      hazeCtx.lineWidth = k * 12 * unit;
      hazeCtx.stroke(haze);
    }
    ctx.drawImage(hazeCanvas, 0, 0, size.width, size.height);

    // The earth: the loop's inside, with a slow breath of light moving across it.
    ctx.save();
    ctx.clip(loop);
    ctx.globalAlpha = 0.95;
    ctx.drawImage(earthFill, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1;
    const bx = size.width * (0.5 + 0.3 * Math.sin(time * 0.05));
    const by = size.height * (0.5 + 0.26 * Math.sin(time * 0.037 + 1.3));
    const g = ctx.createRadialGradient(bx, by, 0, bx, by, Math.max(size.width, size.height) * 0.32);
    g.addColorStop(0, 'rgba(230, 160, 84, 0.13)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.restore();

    // The edge: a thin sand line, by direction, with a second pale pass on the brightest.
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
      const c = SAND[k];
      ctx.strokeStyle = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
      ctx.stroke(paths[k]);
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 0.7 * unit;
    ctx.strokeStyle = 'rgba(255, 226, 184, 0.3)';
    ctx.stroke(paths[SHEEN - 1]);
    ctx.stroke(paths[SHEEN - 2]);

    // The snow: slow flakes drifting down on a breeze, nearer ones larger and faster.
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      const speed = (14 + 30 * f.d) * unit;
      f.y += speed * dt;
      f.x += (Math.sin(time * 0.35 + f.ph) * 9 + 6) * (0.4 + f.d) * dt * unit;
      if (f.y > size.height + 6) {
        f.y = -6;
        f.x = rng.next() * size.width;
      }
      if (f.x > size.width + 6) f.x = -6;
      const r = (0.8 + 2.0 * f.d) * unit;
      ctx.globalAlpha = 0.3 + 0.55 * f.d;
      ctx.fillStyle = '#fbf3e4';
      ctx.beginPath();
      ctx.arc(f.x, f.y, r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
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
