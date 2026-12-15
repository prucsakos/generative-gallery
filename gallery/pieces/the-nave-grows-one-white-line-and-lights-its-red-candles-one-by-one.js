// The Nave Grows One White Line and Lights Its Red Candles One by One: differential growth of a closed
// line, read as a cathedral lit by candles, in off white and one vivid red on near black. A ring of
// points starts as a small circle. Each point is pulled toward the midpoint of its two neighbours,
// which keeps the line smooth, and pushed away from every point that is close but not next to it
// along the line, which keeps the line from touching itself. Now and then a long edge splits and a
// new point is born, more often where a slow noise field says "grow". The line has nowhere to go
// but into folds, so it ruffles outward into lacework, like the tracery of a rose window. Every
// moment the line is also pressed, faintly, onto the stone behind it, so its older shapes remain as
// pale rings, like the courses of a vault. As the line grows, candles are lit on it one by one:
// each is a small vivid red flame that rides a point of the line, and flickers, and moves as the
// line folds. Faint pointed arches stand behind it all. When the nave is full of tracery, the piece
// fades and begins again.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 5252;
  const STEPS_PER_FRAME = 2;
  const PRE_ROLL = 300;
  const SPLIT_RATE = 0.0007; // chance per step that a long edge splits, times the growth field
  const SMOOTH = 0.28; // pull toward the midpoint of the neighbours
  const REPEL = 0.55; // push from close, non-adjacent points
  const SWIRL = 0.02; // sideways push about the centre, like a slow draught
  const MAX_MOVE = 1.6; // pixels a point may move in one step
  const RING_EVERY = 70; // steps between pressings of the line onto the stone
  const MAX_POINTS = 2600;
  // Shares of the point cap at which candles are lit, three at a time.
  const CANDLE_AT = [0.03, 0.08, 0.15, 0.25, 0.38, 0.52, 0.7, 0.88];
  const OFF_WHITE = '238, 232, 218';
  const RED = '255, 24, 44';

  // Add ?seed=<number> to the URL for a different nave.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let spacing = 10;
  let radius = 52;
  let cap = 2000;
  let n = 0;
  let X;
  let Y;
  let X2;
  let Y2;
  let FX;
  let FY;
  let C; // 1 where a candle burns on the point
  let C2;
  let gridHead;
  let gridNext;
  let gridW;
  let gridH;
  let rng;
  let phases;
  let stone = null;
  let rings = null;
  let ringsCtx = null;
  let veil = null;
  let candleInfo = [];
  let info2 = [];
  let lit = 0;
  let stepNo = 0;
  let full = false;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function layer(ctx) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    return { canvas: canvas, ctx: c };
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    spacing = 10 * unit;
    radius = 52 * unit;
    cap = Math.round(clamp((w * h) / (unit * unit * 300), 1200, MAX_POINTS));
    rng = Gallery.createRandom(seed);
    phases = [];
    for (let k = 0; k < 4; k++) {
      phases.push({ fx: rng.range(1.2, 3.2) / Math.min(w, h), fy: rng.range(1.2, 3.2) / Math.min(w, h), px: rng.range(0, TAU), py: rng.range(0, TAU), s: rng.range(0.02, 0.05) });
    }

    const room = cap + 400;
    X = new Float32Array(room);
    Y = new Float32Array(room);
    X2 = new Float32Array(room);
    Y2 = new Float32Array(room);
    FX = new Float32Array(room);
    FY = new Float32Array(room);
    C = new Uint8Array(room);
    C2 = new Uint8Array(room);
    candleInfo = new Array(room).fill(null);
    info2 = new Array(room).fill(null);
    lit = 0;
    full = false;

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

    // The stone: near black, with faint pointed arches standing in a row, like lancet windows.
    const s = layer(ctx);
    stone = s.canvas;
    const c = s.ctx;
    const bg = c.createRadialGradient(w / 2, h * 0.55, 0, w / 2, h * 0.55, Math.hypot(w, h) * 0.6);
    bg.addColorStop(0, '#0b0a0c');
    bg.addColorStop(1, '#030304');
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(' + OFF_WHITE + ', 0.08)';
    c.lineWidth = Math.max(1, unit);
    const arches = 7;
    const aw = w / arches;
    for (let i = 0; i < arches; i++) {
      const x0 = i * aw + aw * 0.12;
      const x1 = (i + 1) * aw - aw * 0.12;
      const mid = (x0 + x1) / 2;
      const base = h * 0.96;
      const spring = h * 0.5;
      const apex = h * 0.1 + Math.abs(i - (arches - 1) / 2) * h * 0.035;
      c.beginPath();
      c.moveTo(x0, base);
      c.lineTo(x0, spring);
      c.quadraticCurveTo(x0, (spring + apex) / 2, mid, apex);
      c.quadraticCurveTo(x1, (spring + apex) / 2, x1, spring);
      c.lineTo(x1, base);
      c.stroke();
    }

    const r = layer(ctx);
    rings = r.canvas;
    ringsCtx = r.ctx;
    ringsCtx.lineJoin = 'round';

    const v = layer(ctx);
    const g = v.ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(1, 'rgba(1, 1, 2, 0.72)');
    v.ctx.fillStyle = g;
    v.ctx.fillRect(0, 0, w, h);
    veil = v.canvas;

    stepNo = 0;
    for (let i = 0; i < PRE_ROLL; i++) step();
  }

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

    gridHead.fill(-1);
    for (let i = 0; i < n; i++) {
      const gx = clamp((X[i] / R) | 0, 0, gridW - 1);
      const gy = clamp((Y[i] / R) | 0, 0, gridH - 1);
      const cell = gy * gridW + gx;
      gridNext[i] = gridHead[cell];
      gridHead[cell] = i;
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
            const k = ((1 - d / R) * REPEL) / d;
            fx += dx * k * R * 0.12;
            fy += dy * k * R * 0.12;
          }
        }
      }

      // The window's edge: a soft wall, so the line fills the window and folds back on itself.
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const sEdge = Math.pow(Math.abs(nx), 3) + Math.pow(Math.abs(ny), 3);
      if (sEdge > 0.8) {
        const push = (sEdge - 0.8) * 7;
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

    if (n >= cap) {
      full = true;
      return;
    }
    const minLen = spacing * 0.75;
    let m = 0;
    for (let i = 0; i < n; i++) {
      X2[m] = X[i];
      Y2[m] = Y[i];
      C2[m] = C[i];
      info2[m] = candleInfo[i];
      m++;
      const q = i === n - 1 ? 0 : i + 1;
      const dx = X[q] - X[i];
      const dy = Y[q] - Y[i];
      const d2 = dx * dx + dy * dy;
      if (m < cap && d2 > minLen * minLen && rng.next() < (SPLIT_RATE * growth(X[i], Y[i], t) * 40 * (d2 > spacing * spacing * 2.2 ? 4 : 1)) / (1 + n / 800)) {
        X2[m] = (X[i] + X[q]) * 0.5 + rng.range(-0.3, 0.3);
        Y2[m] = (Y[i] + Y[q]) * 0.5 + rng.range(-0.3, 0.3);
        C2[m] = 0;
        info2[m] = null;
        m++;
      }
    }
    let sw = X;
    X = X2;
    X2 = sw;
    sw = Y;
    Y = Y2;
    Y2 = sw;
    const sc = C;
    C = C2;
    C2 = sc;
    const si = candleInfo;
    candleInfo = info2;
    info2 = si;
    n = m;
  }

  // The loop as a smooth closed path: curves through the midpoints of its edges.
  function tracePath(c) {
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const q = i === n - 1 ? 0 : i + 1;
      const mx = (X[i] + X[q]) / 2;
      const my = (Y[i] + Y[q]) / 2;
      if (i === 0) {
        const p = n - 1;
        c.moveTo((X[p] + X[0]) / 2, (Y[p] + Y[0]) / 2);
      }
      c.quadraticCurveTo(X[i], Y[i], mx, my);
    }
    c.closePath();
  }

  // Lights three candles on points spread round the line each time it passes a milestone.
  function lightCandles() {
    while (lit < CANDLE_AT.length && n >= CANDLE_AT[lit] * cap) {
      const base = Math.floor(rng.next() * n);
      for (let k = 0; k < 3; k++) {
        const i = (base + Math.floor((k * n) / 3)) % n;
        if (!C[i]) {
          C[i] = 1;
          candleInfo[i] = { phase: rng.range(0, TAU), size: rng.range(0.8, 1.25) };
        }
      }
      lit++;
    }
  }

  function drawCandle(ctx, x, y, info, time) {
    const flick = 0.82 + 0.18 * Math.sin(time * 7.3 + info.phase) * Math.sin(time * 3.1 + info.phase * 1.7);
    const s = info.size * unit * flick;
    const glow = ctx.createRadialGradient(x, y - 4 * s, 0, x, y - 4 * s, 46 * s);
    glow.addColorStop(0, 'rgba(' + RED + ', 0.34)');
    glow.addColorStop(1, 'rgba(' + RED + ', 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 50 * s, y - 54 * s, 100 * s, 100 * s);
    // The flame: a teardrop with a pale core, leaning a little with the draught.
    const lean = Math.sin(time * 1.3 + info.phase) * 1.6 * s;
    ctx.fillStyle = 'rgb(' + RED + ')';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - 3.4 * s, y - 4.5 * s, x + lean, y - 11 * s);
    ctx.quadraticCurveTo(x + 3.4 * s, y - 4.5 * s, x, y);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 235, 225, 0.9)';
    ctx.beginPath();
    ctx.ellipse(x + lean * 0.2, y - 3.2 * s, 0.9 * s, 1.8 * s, 0, 0, TAU);
    ctx.fill();
  }

  function draw(ctx, size, dt, time) {
    for (let s = 0; s < STEPS_PER_FRAME; s++) {
      step();
      if (stepNo % RING_EVERY === 0) {
        ringsCtx.strokeStyle = 'rgba(' + OFF_WHITE + ', 0.07)';
        ringsCtx.lineWidth = Math.max(1, 0.9 * unit);
        tracePath(ringsCtx);
        ringsCtx.stroke();
      }
    }
    lightCandles();

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(stone, 0, 0, size.width, size.height);
    ctx.drawImage(rings, 0, 0, size.width, size.height);

    // The living line: a soft halo and a fine bright edge.
    ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(' + OFF_WHITE + ', 0.1)';
    ctx.lineWidth = 5 * unit;
    tracePath(ctx);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(' + OFF_WHITE + ', 0.92)';
    ctx.lineWidth = Math.max(1, 1.3 * unit);
    tracePath(ctx);
    ctx.stroke();

    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) if (C[i]) drawCandle(ctx, X[i], Y[i], candleInfo[i], time);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    done: function () {
      return full;
    },
    cycle: 220,
    setup: setup,
    draw: draw,
  });
})();
