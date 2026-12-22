// The Aurora Lets Down Its White Curtain and One Red Hem Burns Along the Edge: a hanging cloth of points and springs that sways in a
// soft wind, read as northern lights, in off white and one vivid red on near black. The cloth is a grid of points, each joined to its neighbours by
// springs that hold them a fixed distance apart (the stiff, simple kind used in Verlet physics: each point remembers where it was and is simply
// pushed on from there). Points along the top edge are pinned, so the cloth hangs from them like a curtain; gravity pulls the rest down and a soft
// wind that swells and fades, and differs from place to place, sways it in long folds. The cloth is drawn the way an aurora looks: as many fine
// vertical rays, off white and faint high up, brightening toward the hem, with a pale haze between the rays where the folds overlap. Only the hem
// is red: one vivid line along the lower edge, with a glow, as the red fringe at the foot of a real curtain of light.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3030;
  const CYCLE = 300;
  const COLS = 64;
  const ROWS = 16;
  const PIN_EVERY = 4;
  const GRAVITY = 360;
  const DAMPING = 0.9965;
  const ITERATIONS = 14;
  const STEP = 1 / 60;
  const BANDS = 9; // the curtain is drawn in this many bands from its top edge to its hem

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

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
  let strength = null;
  let restX = 0;
  let restY = 0;
  let clock = 0;
  let carry = 0;
  let back = null;
  let front = null;

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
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
    strength = new Float32Array(COLS); // how bright each ray is
    const clothW = w * 0.96;
    const clothH = h * 0.78;
    restX = clothW / (COLS - 1);
    restY = clothH / (ROWS - 1);
    const left = (w - clothW) / 2;
    const top = h * 0.04;
    for (let c = 0; c < COLS; c++) {
      const m = rng.next();
      strength[c] = 0.25 + 0.75 * m * m;
    }
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        x[i] = ox[i] = left + c * restX;
        y[i] = oy[i] = top + r * restY;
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
      c.fillStyle = '#020204';
      c.fillRect(0, 0, w, h);
      Gallery.fillRadialFade(c, w * 0.5, h * 0.85, 0, Math.hypot(w, h) * 0.55, 'rgba(70, 70, 80, 0.22)', 'rgba(70, 70, 80, 0)', w, h);
      const stars = Math.round(Gallery.clamp((w * h) / 2600, 120, 600));
      for (let i = 0; i < stars; i++) {
        const m = rng.next();
        c.fillStyle = 'rgba(240, 238, 230,' + (0.1 + 0.4 * m * m).toFixed(3) + ')';
        c.beginPath();
        c.arc(rng.next() * w, rng.next() * h, (0.4 + 1.0 * m * m * m) * unit, 0, TAU);
        c.fill();
      }
      // A low, dark ridge along the bottom.
      c.fillStyle = '#010102';
      c.beginPath();
      c.moveTo(0, h);
      for (let px = 0; px <= w; px += 8) c.lineTo(px, h * 0.94 + Math.sin(px * 0.004 + 1) * h * 0.02 + Math.sin(px * 0.017) * h * 0.006);
      c.lineTo(w, h);
      c.closePath();
      c.fill();
    });
    front = Gallery.layer(ctx, function (c) {
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.42, Math.hypot(w, h) * 0.62, 'rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.6)', w, h);
      Gallery.scatterGrain(c, rng, w, h, { divisor: 24, min: 6000, max: 40000, light: '255, 252, 240', lightAlpha: [0.02, 0.06], dark: '0, 0, 0', darkAlpha: [0.08, 0.18] });
    });
  }

  // A soft wind: a small steady push, with slow gusts that differ from place to place.
  function wind(px, py, t) {
    return 0.1 + 0.6 * Math.sin(t * 0.3 + px * 0.007) + 0.3 * Math.sin(t * 0.17 + px * 0.005 - py * 0.002 + 1.3);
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
    const ax = 420 * unit;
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
          // Bending springs: each point also holds its second neighbour, so the cloth folds in broad curves, not in a crush.
          if (c + 2 < COLS) pull(i, i + 2, restX * 2);
          if (r + 2 < ROWS) pull(i, i + 2 * COLS, restY * 2);
        }
      }
      for (let i = 0; i < COLS; i++) {
        if (pinned[i]) { x[i] = pinX[i]; y[i] = pinY[i]; }
      }
    }
    clock += STEP;
  }

  function draw(ctx, size, dt) {
    carry += Math.min(dt, 0.05);
    while (carry >= STEP) { step(); carry -= STEP; }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'butt';
    // The haze: each cell between two neighbouring rays, filled faintly, stronger toward the hem.
    const haze = [];
    const rays = [];
    for (let b = 0; b < BANDS; b++) { haze.push(new Path2D()); rays.push(new Path2D()); }
    for (let r = 0; r + 1 < ROWS; r++) {
      const band = Math.min(BANDS - 1, Math.floor((r / (ROWS - 1)) * BANDS));
      for (let c = 0; c + 1 < COLS; c++) {
        const a = r * COLS + c;
        const d = a + COLS;
        const e = d + 1;
        const b = a + 1;
        if (c % 2 === 0) {
          haze[band].moveTo(x[a], y[a]);
          haze[band].lineTo(x[b], y[b]);
          haze[band].lineTo(x[e], y[e]);
          haze[band].lineTo(x[d], y[d]);
          haze[band].closePath();
        }
      }
    }
    // The rays: one fine vertical line per column, in segments by band, so each fades in as it nears the hem.
    for (let c = 0; c < COLS; c++) {
      if (strength[c] < 0.4 && c % 2) continue;
      for (let r = 0; r + 1 < ROWS; r++) {
        const band = Math.min(BANDS - 1, Math.floor((r / (ROWS - 1)) * BANDS));
        const i = r * COLS + c;
        rays[band].moveTo(x[i], y[i]);
        rays[band].lineTo(x[i + COLS], y[i + COLS]);
      }
    }
    for (let b = 0; b < BANDS; b++) {
      const f = Math.pow((b + 1) / BANDS, 1.8);
      ctx.fillStyle = 'rgba(236, 232, 222,' + (0.012 + 0.07 * f).toFixed(3) + ')';
      ctx.fill(haze[b]);
      ctx.strokeStyle = 'rgba(244, 240, 230,' + (0.05 + 0.5 * f).toFixed(3) + ')';
      ctx.lineWidth = Math.max(0.8, (0.7 + 0.8 * f) * unit);
      ctx.stroke(rays[b]);
    }
    // The hem: one vivid red line along the lowest row, with a wide glow and a fine white core.
    const hem = new Path2D();
    const last = (ROWS - 1) * COLS;
    hem.moveTo(x[last], y[last]);
    for (let c = 1; c < COLS; c++) hem.lineTo(x[last + c], y[last + c]);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255, 24, 40, 0.1)';
    ctx.lineWidth = 16 * unit;
    ctx.stroke(hem);
    ctx.strokeStyle = 'rgba(255, 24, 40, 0.28)';
    ctx.lineWidth = 6 * unit;
    ctx.stroke(hem);
    ctx.strokeStyle = 'rgba(255, 40, 52, 0.95)';
    ctx.lineWidth = Math.max(1.4, 2.2 * unit);
    ctx.stroke(hem);
    ctx.strokeStyle = 'rgba(255, 190, 190, 0.5)';
    ctx.lineWidth = Math.max(0.6, 0.7 * unit);
    ctx.stroke(hem);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(244, 240, 230, 0.9)';
    for (let c = 0; c < COLS; c++) {
      if (!pinned[c]) continue;
      ctx.beginPath(); ctx.arc(x[c], y[c], 1.6 * unit, 0, TAU); ctx.fill();
    }
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
