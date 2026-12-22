// The Old Chart Hangs Its Neon Net in the Slow Wind and Every Knot Keeps a Star: a hanging cloth of points and springs that sways in a soft wind,
// read as an old star chart, in neon colours on near black. The cloth is a grid of points, each joined to its neighbours by springs that hold
// them a fixed distance apart (the stiff, simple kind used in Verlet physics: each point remembers where it was and is simply pushed on from
// there). Some points along the top edge are pinned, so the net hangs from them; gravity pulls the rest down, and a wind that rises and falls,
// and differs from place to place, pushes it sideways. The springs are drawn as thin glowing lines, like the lines that join stars on a chart,
// and every point is a small star. Behind the net, faint rings, meridians and tick marks draw the chart it hangs in front of. Where the wind
// bunches the net the lines crowd and glow brighter; where it is stretched the lines open out.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 8484;
  const CYCLE = 280;
  const COLS = 48;
  const ROWS = 30;
  const PIN_EVERY = 3;
  const GRAVITY = 460;
  const DAMPING = 0.9965;
  const ITERATIONS = 6;
  const STEP = 1 / 60;
  const BANDS = 6; // the net is drawn in this many colour bands across its width
  const NEON = [[40, 255, 230], [70, 200, 255], [120, 110, 255], [200, 70, 255], [255, 60, 200], [255, 90, 140]];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  let rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let x = null;
  let y = null;
  let ox = null;
  let oy = null;
  let pinned = null;
  let pinX = null;
  let pinY = null;
  let restX = 0;
  let restY = 0;
  let clock = 0;
  let carry = 0;
  let starSize = null;
  let back = null;
  const bandOf = [];
  for (let c = 0; c < COLS; c++) bandOf.push(Math.min(BANDS - 1, Math.floor((c / (COLS - 1)) * BANDS)));
  let front = null;

  function setup(ctx, size) {
    rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Gallery.unitOf(w, h);
    const count = COLS * ROWS;
    x = new Float32Array(count);
    y = new Float32Array(count);
    ox = new Float32Array(count);
    oy = new Float32Array(count);
    pinned = new Uint8Array(count);
    pinX = new Float32Array(count);
    pinY = new Float32Array(count);
    starSize = new Float32Array(count);
    const clothW = w * 0.94;
    const clothH = h * 0.86;
    restX = clothW / (COLS - 1);
    restY = clothH / (ROWS - 1);
    const left = (w - clothW) / 2;
    const top = h * 0.05;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        x[i] = ox[i] = left + c * restX;
        y[i] = oy[i] = top + r * restY;
        const m = rng.next();
        starSize[i] = (0.7 + 1.9 * m * m * m) * unit;
        if (r === 0 && (c % PIN_EVERY === 0 || c === COLS - 1)) {
          pinned[i] = 1;
          pinX[i] = x[i];
          pinY[i] = y[i];
        }
      }
    }
    clock = 0;
    carry = 0;
    back = Gallery.layer(ctx, function (c) {
      c.fillStyle = '#04040a';
      c.fillRect(0, 0, w, h);
      Gallery.fillRadialFade(c, w / 2, h / 2, 0, Math.hypot(w, h) * 0.5, 'rgba(40, 20, 80, 0.4)', 'rgba(0, 0, 0, 0)', w, h);
      // The chart: rings, meridians, and a rim of tick marks in dim neon.
      const cx = w / 2;
      const cy = h / 2;
      const reach = Math.hypot(w, h) / 2;
      c.strokeStyle = 'rgba(80, 200, 255, 0.13)';
      c.lineWidth = Math.max(1, unit * 0.8);
      for (let r = reach / 8; r < reach; r += reach / 8) {
        c.beginPath();
        c.arc(cx, cy, r, 0, TAU);
        c.stroke();
      }
      for (let a = 0; a < 24; a++) {
        const ang = (a / 24) * TAU;
        c.beginPath();
        c.moveTo(cx + Math.cos(ang) * reach * 0.05, cy + Math.sin(ang) * reach * 0.05);
        c.lineTo(cx + Math.cos(ang) * reach, cy + Math.sin(ang) * reach);
        c.stroke();
      }
      const rim = Math.min(w, h) * 0.46;
      c.strokeStyle = 'rgba(200, 120, 255, 0.3)';
      for (let a = 0; a < 144; a++) {
        const ang = (a / 144) * TAU;
        const len = a % 6 === 0 ? 11 * unit : 5 * unit;
        c.beginPath();
        c.moveTo(cx + Math.cos(ang) * rim, cy + Math.sin(ang) * rim);
        c.lineTo(cx + Math.cos(ang) * (rim + len), cy + Math.sin(ang) * (rim + len));
        c.stroke();
      }
      c.beginPath();
      c.arc(cx, cy, rim, 0, TAU);
      c.stroke();
      const r2 = Gallery.createRandom(seed + 3);
      const stars = Math.round(Gallery.clamp((w * h) / 2600, 120, 700));
      for (let i = 0; i < stars; i++) {
        const m = r2.next();
        c.fillStyle = 'rgba(' + (170 + (m * 85) | 0) + ',' + (200 + (m * 55) | 0) + ',255,' + (0.14 + 0.42 * m * m) + ')';
        c.beginPath();
        c.arc(r2.next() * w, r2.next() * h, (0.4 + 1.1 * m * m * m) * unit, 0, TAU);
        c.fill();
      }
    });
    front = Gallery.layer(ctx, function (c) {
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.42, Math.hypot(w, h) * 0.62, 'rgba(0, 0, 4, 0)', 'rgba(0, 0, 4, 0.58)', w, h);
      const r = Gallery.createRandom(seed + 5);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = r.next() < 0.5 ? 'rgba(220, 230, 255,' + r.range(0.02, 0.06) + ')' : 'rgba(0, 0, 0,' + r.range(0.08, 0.18) + ')';
        c.fillRect(r.next() * w, r.next() * h, 1, 1);
      }
    });
  }

  // A soft wind: a small steady push, with slow gusts that differ from place to place.
  function wind(px, py, t) {
    return 0.05 + 0.6 * Math.sin(t * 0.42 + py * 0.004 + px * 0.0022) + 0.35 * Math.sin(t * 0.2 + px * 0.005 - py * 0.002 + 1.7);
  }

  function pull(a, b, rest) {
    const dx = x[b] - x[a];
    const dy = y[b] - y[a];
    const d = Math.sqrt(dx * dx + dy * dy) || 0.0001;
    const diff = (d - rest) / d;
    const pa = pinned[a];
    const pb = pinned[b];
    if (pa && pb) return;
    const fa = pa ? 0 : pb ? 1 : 0.5;
    const fb = pb ? 0 : pa ? 1 : 0.5;
    x[a] += dx * diff * fa;
    y[a] += dy * diff * fa;
    x[b] -= dx * diff * fb;
    y[b] -= dy * diff * fb;
  }

  function step() {
    const t = clock;
    const ax = 330 * unit;
    for (let i = 0; i < x.length; i++) {
      if (pinned[i]) continue;
      const vx = (x[i] - ox[i]) * DAMPING;
      const vy = (y[i] - oy[i]) * DAMPING;
      ox[i] = x[i];
      oy[i] = y[i];
      x[i] += vx + wind(x[i], y[i], t) * ax * STEP * STEP;
      y[i] += vy + GRAVITY * unit * STEP * STEP;
    }
    for (let k = 0; k < ITERATIONS; k++) {
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const i = r * COLS + c;
          if (c + 1 < COLS) pull(i, i + 1, restX);
          if (r + 1 < ROWS) pull(i, i + COLS, restY);
        }
      }
      for (let i = 0; i < COLS; i++) {
        if (pinned[i]) { x[i] = pinX[i]; y[i] = pinY[i]; }
      }
    }
    clock += STEP;
  }

  function draw(ctx, size, dt, time) {
    carry += Math.min(dt, 0.05);
    while (carry >= STEP) { step(); carry -= STEP; }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    // The springs, in colour bands across the net, each drawn twice: a wide faint glow, then a thin bright line.
    const paths = [];
    for (let b = 0; b < BANDS; b++) paths.push(new Path2D());
    // Each row's springs within a band, and each column's springs, are laid as one polyline rather than
    // as a separate piece per spring: the same lines (the joins are round, like the caps), far fewer pieces.
    ctx.lineJoin = 'round';
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c + 1 < COLS; c++) {
        const i = r * COLS + c;
        const p = paths[bandOf[c]];
        if (c === 0 || bandOf[c] !== bandOf[c - 1]) p.moveTo(x[i], y[i]);
        p.lineTo(x[i + 1], y[i + 1]);
      }
    }
    for (let c = 0; c < COLS; c++) {
      const p = paths[bandOf[c]];
      p.moveTo(x[c], y[c]);
      for (let r = 1; r < ROWS; r++) p.lineTo(x[r * COLS + c], y[r * COLS + c]);
    }
    for (let b = 0; b < BANDS; b++) {
      const col = NEON[b];
      ctx.strokeStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0.1)';
      ctx.lineWidth = 4.5 * unit;
      ctx.stroke(paths[b]);
      ctx.strokeStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0.62)';
      ctx.lineWidth = Math.max(0.8, 0.85 * unit);
      ctx.stroke(paths[b]);
    }
    // Every knot is a star, batched by colour band; the larger ones also carry a small four-point glint.
    const dots = [];
    const glints = [];
    for (let b = 0; b < BANDS; b++) { dots.push(new Path2D()); glints.push(new Path2D()); }
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        const band = Math.min(BANDS - 1, Math.floor((c / (COLS - 1)) * BANDS));
        const s = starSize[i];
        dots[band].moveTo(x[i] + s, y[i]);
        dots[band].arc(x[i], y[i], s, 0, TAU);
        if (s > 2.1 * unit) {
          const g = s * 3.4;
          glints[band].moveTo(x[i] - g, y[i]); glints[band].lineTo(x[i] + g, y[i]);
          glints[band].moveTo(x[i], y[i] - g); glints[band].lineTo(x[i], y[i] + g);
        }
      }
    }
    ctx.lineWidth = Math.max(0.7, 0.8 * unit);
    for (let b = 0; b < BANDS; b++) {
      const col = NEON[b];
      ctx.fillStyle = 'rgba(' + Math.min(255, col[0] + 90) + ',' + Math.min(255, col[1] + 90) + ',' + Math.min(255, col[2] + 90) + ',0.95)';
      ctx.fill(dots[b]);
      ctx.strokeStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0.7)';
      ctx.stroke(glints[b]);
    }
    // The pins: small bright white points along the top.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    for (let c = 0; c < COLS; c++) {
      if (!pinned[c]) continue;
      ctx.beginPath(); ctx.arc(x[c], y[c], 2.4 * unit, 0, TAU); ctx.fill();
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
