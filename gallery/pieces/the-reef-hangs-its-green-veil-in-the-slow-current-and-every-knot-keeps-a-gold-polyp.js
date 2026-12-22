// The Reef Hangs Its Green Veil in the Slow Current and Every Knot Keeps a Gold Polyp: a hanging cloth of points and springs that sways in a soft
// wind, read as a coral reef, in muted greens and gold. The cloth is a grid of points, each joined to its neighbours by springs that hold them a
// fixed distance apart (the stiff, simple kind used in Verlet physics: each point remembers where it was and is simply pushed on from there).
// Points along the top edge are pinned, so the veil hangs from them like a net of kelp; gravity pulls the rest down, and a current that swells and
// fades, and differs from place to place, pushes it sideways. Each cell of the cloth is tinted by how far it has been stretched or crowded, from
// deep sea green where it is slack to pale gold where it is pulled tight, and every knot is a small gold polyp. Behind it stand dim coral
// silhouettes and slow shafts of light from the surface.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6161;
  const CYCLE = 300;
  const COLS = 42;
  const ROWS = 26;
  const PIN_EVERY = 4;
  const GRAVITY = 420;
  const DAMPING = 0.9965;
  const ITERATIONS = 6;
  const STEP = 1 / 60;
  const TONES = 6;
  const RAMP = Gallery.createRamp([[16, 40, 32], [38, 78, 58], [84, 124, 78], [138, 150, 84], [196, 170, 86], [232, 196, 112]]);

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
  let polyp = null;
  let restX = 0;
  let restY = 0;
  let clock = 0;
  let carry = 0;
  let back = null;
  let front = null;

  function drawCoral(c, r, bx, by, len, ang, depth) {
    c.lineWidth = Math.max(1, len * 0.12);
    const ex = bx + Math.cos(ang) * len;
    const ey = by + Math.sin(ang) * len;
    c.beginPath();
    c.moveTo(bx, by);
    c.lineTo(ex, ey);
    c.stroke();
    if (depth <= 0) return;
    const spread = r.range(0.35, 0.65);
    drawCoral(c, r, ex, ey, len * r.range(0.68, 0.8), ang - spread, depth - 1);
    drawCoral(c, r, ex, ey, len * r.range(0.68, 0.8), ang + spread, depth - 1);
    if (r.next() < 0.3) drawCoral(c, r, ex, ey, len * 0.6, ang + r.range(-0.15, 0.15), depth - 1);
  }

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
    polyp = new Float32Array(count);
    const clothW = w * 0.9;
    const clothH = h * 0.78;
    restX = clothW / (COLS - 1);
    restY = clothH / (ROWS - 1);
    const left = (w - clothW) / 2;
    const top = h * 0.07;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        x[i] = ox[i] = left + c * restX;
        y[i] = oy[i] = top + r * restY;
        const m = rng.next();
        polyp[i] = (0.8 + 2.4 * m * m * m) * unit;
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
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0d2a24');
      g.addColorStop(0.55, '#07160f');
      g.addColorStop(1, '#030806');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Shafts of light from the surface.
      c.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 6; k++) {
        const sx = w * (0.1 + 0.16 * k) + rng.range(-20, 20) * unit;
        const sg = c.createLinearGradient(sx, 0, sx + w * 0.12, h);
        sg.addColorStop(0, 'rgba(150, 190, 120, 0.09)');
        sg.addColorStop(1, 'rgba(150, 190, 120, 0)');
        c.fillStyle = sg;
        c.beginPath();
        c.moveTo(sx - w * 0.025, 0);
        c.lineTo(sx + w * 0.025, 0);
        c.lineTo(sx + w * 0.2, h);
        c.lineTo(sx + w * 0.1, h);
        c.closePath();
        c.fill();
      }
      c.globalCompositeOperation = 'source-over';
      // Dim coral silhouettes standing on the seabed.
      c.strokeStyle = 'rgba(40, 84, 56, 0.5)';
      c.lineCap = 'round';
      const colonies = Math.max(5, Math.round(w / 170));
      for (let k = 0; k < colonies; k++) {
        const bx = ((k + 0.5) / colonies) * w + rng.range(-30, 30) * unit;
        drawCoral(c, rng, bx, h * 1.01, h * rng.range(0.1, 0.17), -Math.PI / 2 + rng.range(-0.2, 0.2), 5);
      }
      c.fillStyle = '#030806';
      c.beginPath();
      c.moveTo(0, h);
      for (let px = 0; px <= w; px += 8) c.lineTo(px, h * 0.965 + Math.sin(px * 0.007 + 2) * h * 0.012);
      c.lineTo(w, h);
      c.closePath();
      c.fill();
    });
    front = Gallery.layer(ctx, function (c) {
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.42, Math.hypot(w, h) * 0.62, 'rgba(0, 4, 2, 0)', 'rgba(0, 4, 2, 0.6)', w, h);
      Gallery.scatterGrain(c, rng, w, h, { divisor: 24, min: 6000, max: 40000, light: '220, 240, 200', lightAlpha: [0.02, 0.06], dark: '0, 0, 0', darkAlpha: [0.08, 0.18] });
    });
  }

  // A soft current: a small steady push, with slow swells that differ from place to place.
  function wind(px, py, t) {
    return 0.1 + 0.55 * Math.sin(t * 0.36 + py * 0.004 + px * 0.002) + 0.3 * Math.sin(t * 0.17 + px * 0.005 - py * 0.002 + 1.3);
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
    const ax = 320 * unit;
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

  function draw(ctx, size, dt) {
    carry += Math.min(dt, 0.05);
    while (carry >= STEP) { step(); carry -= STEP; }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    // Cells, tinted by their area against rest: slack is deep green, pulled tight is gold.
    const cells = [];
    for (let k = 0; k < TONES; k++) cells.push(new Path2D());
    const restArea = restX * restY;
    for (let r = 0; r + 1 < ROWS; r++) {
      for (let c = 0; c + 1 < COLS; c++) {
        const a = r * COLS + c;
        const b = a + 1;
        const d = a + COLS;
        const e = d + 1;
        // Area of the quad from its two diagonals.
        const area = Math.abs((x[e] - x[a]) * (y[d] - y[b]) - (y[e] - y[a]) * (x[d] - x[b])) / 2;
        const f = Gallery.clamp((area / restArea - 0.7) / 0.7, 0, 0.999) * 0.55 + 0.45 * (r / ROWS);
        const p = cells[Math.floor(Gallery.clamp(f, 0, 0.999) * TONES)];
        p.moveTo(x[a], y[a]);
        p.lineTo(x[b], y[b]);
        p.lineTo(x[e], y[e]);
        p.lineTo(x[d], y[d]);
        p.closePath();
      }
    }
    for (let k = 0; k < TONES; k++) {
      const ci = Math.round(((k + 0.5) / TONES) * 255) * 3;
      ctx.fillStyle = 'rgba(' + RAMP[ci] + ',' + RAMP[ci + 1] + ',' + RAMP[ci + 2] + ',0.34)';
      ctx.fill(cells[k]);
    }
    // The springs, as fine lines, one polyline per row and per column.
    const lines = new Path2D();
    for (let r = 0; r < ROWS; r++) {
      lines.moveTo(x[r * COLS], y[r * COLS]);
      for (let c = 1; c < COLS; c++) lines.lineTo(x[r * COLS + c], y[r * COLS + c]);
    }
    for (let c = 0; c < COLS; c++) {
      lines.moveTo(x[c], y[c]);
      for (let r = 1; r < ROWS; r++) lines.lineTo(x[r * COLS + c], y[r * COLS + c]);
    }
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(150, 190, 110, 0.5)';
    ctx.lineWidth = Math.max(0.8, 0.9 * unit);
    ctx.stroke(lines);
    // Every knot is a gold polyp, with a soft halo.
    const dots = new Path2D();
    const halos = new Path2D();
    for (let i = 0; i < x.length; i++) {
      const s = polyp[i];
      dots.moveTo(x[i] + s, y[i]);
      dots.arc(x[i], y[i], s, 0, TAU);
      if (s > 1.8 * unit) {
        halos.moveTo(x[i] + s * 3, y[i]);
        halos.arc(x[i], y[i], s * 3, 0, TAU);
      }
    }
    ctx.fillStyle = 'rgba(214, 178, 90, 0.1)';
    ctx.fill(halos);
    ctx.fillStyle = 'rgba(232, 196, 112, 0.92)';
    ctx.fill(dots);
    ctx.fillStyle = 'rgba(240, 236, 200, 0.95)';
    for (let c = 0; c < COLS; c++) {
      if (!pinned[c]) continue;
      ctx.beginPath(); ctx.arc(x[c], y[c], 2.4 * unit, 0, TAU); ctx.fill();
    }
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
