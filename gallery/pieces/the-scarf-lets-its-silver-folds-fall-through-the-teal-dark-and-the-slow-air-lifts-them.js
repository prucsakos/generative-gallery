// The Scarf Lets Its Silver Folds Fall Through the Teal Dark and the Slow Air Lifts Them: a hanging cloth of points and springs that sways
// in a soft wind, read as a silk scarf in slow air, in charcoal with teal and pale silver. A cloth simulation treats a cloth as a net of
// points joined by springs: gravity pulls every point down, the springs keep each neighbour at its resting distance, and a few points are
// pinned, so the net hangs and moves as cloth does. Here the net lives in three dimensions and is wider than the line it is pinned to, so
// it cannot hang flat and falls into long soft folds. A slow wind blows through it in gusts, mostly toward and away from the viewer,
// so the folds roll and deepen and ease again. Every small square of the cloth is shaded by the way it faces a low light: charcoal
// where it turns away, teal where it catches the light across its face, and a pale silver sheen on the crests, as on silk.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6161;
  const CYCLE = 300;
  const RAMP = Gallery.createRamp([[16, 20, 23], [24, 48, 52], [34, 104, 108], [96, 170, 170], [226, 236, 238]]);

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cols = 0;
  let rows = 0;
  let n = 0;
  let X = null;
  let Y = null;
  let Z = null;
  let PX = null;
  let PY = null;
  let PZ = null;
  let pin = null;
  let rest = 1;
  let phase = [0, 0, 0];
  let acc = 0;
  let quads = 0;
  let order = null;
  let depthKey = null;
  let backdrop = null;
  let front = null;
  let sx = null;
  let sy = null;
  let NX = null;
  let NY = null;
  let NZ = null;
  let tones = null;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    cols = 46;
    // The cloth is wider than the line it hangs from: pins are 0.74 of its resting width apart, so it must fold.
    const pinned = w * 1.12;
    rest = pinned / 0.74 / (cols - 1);
    rows = Math.round((h * 1.08) / rest) + 1;
    n = cols * rows;
    X = new Float32Array(n); Y = new Float32Array(n); Z = new Float32Array(n);
    PX = new Float32Array(n); PY = new Float32Array(n); PZ = new Float32Array(n);
    sx = new Float32Array(n); sy = new Float32Array(n);
    NX = new Float32Array(n); NY = new Float32Array(n); NZ = new Float32Array(n); tones = new Float32Array(n);
    pin = new Uint8Array(n);
    phase = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)];
    const left = -w * 0.06;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        // Start flat and pinned-width wide at the top, hanging straight down with a little ripple to begin the folds.
        const px = left + (i / (cols - 1)) * pinned;
        X[k] = PX[k] = px;
        Y[k] = PY[k] = -h * 0.03 + j * rest * 0.9;
        Z[k] = PZ[k] = Math.sin(i * 0.9 + phase[0]) * rest * 0.8 * Math.min(1, j / 3);
        if (j === 0) pin[k] = 1;
      }
    }
    quads = (cols - 1) * (rows - 1);
    order = new Int32Array(quads);
    depthKey = new Float32Array(quads);
    acc = 0;
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0e1214');
      g.addColorStop(1, '#07090a');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(4, 6, 7, 0)');
      v.addColorStop(1, 'rgba(4, 6, 7, 0.6)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(220, 235, 236,' + rng.range(0.02, 0.06) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function constrain(a, b, len) {
    const dx = X[b] - X[a];
    const dy = Y[b] - Y[a];
    const dz = Z[b] - Z[a];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.0001;
    const f = (d - len) / d * 0.5;
    if (!pin[a]) { X[a] += dx * f; Y[a] += dy * f; Z[a] += dz * f; }
    if (!pin[b]) { X[b] -= dx * f; Y[b] -= dy * f; Z[b] -= dz * f; }
  }

  function step(time) {
    const dt = 1 / 60;
    const g = 330 * unit;
    for (let k = 0; k < n; k++) {
      if (pin[k]) continue;
      const i = k % cols;
      const j = (k / cols) | 0;
      const lower = 0.25 + j / rows;
      // Slow gusts travelling across the cloth, mostly in depth, with a little sideways push.
      const gz = Math.sin(time * 0.42 + i * 0.21 + j * 0.1 + phase[0]) + 0.7 * Math.sin(time * 0.23 - i * 0.13 + j * 0.17 + phase[1]);
      const gx = Math.sin(time * 0.3 + j * 0.15 + phase[2]);
      const wz = (60 + 190 * gz) * unit * lower;
      const wx = 40 * gx * unit * lower;
      const vx = (X[k] - PX[k]) * 0.988;
      const vy = (Y[k] - PY[k]) * 0.988;
      const vz = (Z[k] - PZ[k]) * 0.988;
      PX[k] = X[k]; PY[k] = Y[k]; PZ[k] = Z[k];
      X[k] += vx + wx * dt * dt;
      Y[k] += vy + g * dt * dt;
      Z[k] += vz + wz * dt * dt;
    }
    const diag = rest * Math.SQRT2;
    for (let it = 0; it < 9; it++) {
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const k = j * cols + i;
          if (i < cols - 1) constrain(k, k + 1, rest);
          if (j < rows - 1) constrain(k, k + cols, rest);
          if (i < cols - 1 && j < rows - 1) { constrain(k, k + cols + 1, diag); constrain(k + 1, k + cols, diag); }
        }
      }
    }
  }

  function draw(ctx, size, dt, time) {
    acc += Math.min(dt, 0.05);
    while (acc >= 1 / 60) { step(time); acc -= 1 / 60; }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);

    // Project to the screen: points further away (greater Z) sit a little nearer the centre.
    const f = 1100 * unit;
    const cx = w / 2;
    const cy = h * 0.42;
    for (let k = 0; k < n; k++) {
      const s = f / (f + Z[k]);
      sx[k] = cx + (X[k] - cx) * s;
      sy[k] = cy + (Y[k] - cy) * s;
    }
    // Light from the upper left and the front.
    const lx = -0.42, ly = -0.5, lz = -0.76;
    // Smooth vertex normals: each quad adds its face normal to its four corners, so shading runs softly across the folds.
    NX.fill(0); NY.fill(0); NZ.fill(0);
    let q = 0;
    for (let j = 0; j < rows - 1; j++) {
      for (let i = 0; i < cols - 1; i++) {
        const a = j * cols + i;
        const b = a + 1;
        const c = a + cols + 1;
        const d = a + cols;
        const ux = X[c] - X[a], uy = Y[c] - Y[a], uz = Z[c] - Z[a];
        const vx = X[d] - X[b], vy = Y[d] - Y[b], vz = Z[d] - Z[b];
        let nx = uy * vz - uz * vy;
        let ny = uz * vx - ux * vz;
        let nz = ux * vy - uy * vx;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        // Keep every normal on the viewer's side, since the cloth shows both faces.
        if (nz > 0) { nx = -nx; ny = -ny; nz = -nz; }
        NX[a] += nx; NY[a] += ny; NZ[a] += nz;
        NX[b] += nx; NY[b] += ny; NZ[b] += nz;
        NX[c] += nx; NY[c] += ny; NZ[c] += nz;
        NX[d] += nx; NY[d] += ny; NZ[d] += nz;
        depthKey[q] = -(Z[a] + Z[b] + Z[c] + Z[d]);
        order[q] = q;
        q++;
      }
    }
    for (let k = 0; k < n; k++) {
      const nl = Math.hypot(NX[k], NY[k], NZ[k]) || 1;
      const lam = Math.abs((NX[k] * lx + NY[k] * ly + NZ[k] * lz) / nl);
      let tone = 0.1 + 0.64 * lam + 0.42 * Math.pow(lam, 7);
      const j = (k / cols) | 0;
      tone *= (0.7 + 0.3 * Math.min(1, (j + 2) / 6)) * (1 - 0.4 * (j / rows));
      tones[k] = Gallery.clamp(tone, 0, 1);
    }
    const ord = Array.prototype.slice.call(order);
    ord.sort(function (p, r) { return depthKey[p] - depthKey[r]; });
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1;
    function rgb(t) {
      const ci = (t * 255) | 0;
      return 'rgb(' + RAMP[ci * 3] + ',' + RAMP[ci * 3 + 1] + ',' + RAMP[ci * 3 + 2] + ')';
    }
    for (let m = 0; m < ord.length; m++) {
      const qi = ord[m];
      const j = (qi / (cols - 1)) | 0;
      const i = qi % (cols - 1);
      const a = j * cols + i;
      const b = a + 1;
      const c = a + cols + 1;
      const d = a + cols;
      const tl = (tones[a] + tones[d]) / 2;
      const tr = (tones[b] + tones[c]) / 2;
      const g = ctx.createLinearGradient((sx[a] + sx[d]) / 2, (sy[a] + sy[d]) / 2, (sx[b] + sx[c]) / 2, (sy[b] + sy[c]) / 2);
      g.addColorStop(0, rgb(tl));
      g.addColorStop(1, rgb(tr));
      ctx.fillStyle = g;
      ctx.strokeStyle = rgb((tl + tr) / 2);
      ctx.beginPath();
      ctx.moveTo(sx[a], sy[a]);
      ctx.lineTo(sx[b], sy[b]);
      ctx.lineTo(sx[c], sy[c]);
      ctx.lineTo(sx[d], sy[d]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
