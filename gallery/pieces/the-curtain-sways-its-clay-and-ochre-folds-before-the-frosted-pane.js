// The Curtain Sways Its Clay and Ochre Folds Before the Frosted Pane: a cloth simulation, read as
// frost on a window. A cloth is a grid of points joined by springs. Each point moves under gravity
// and wind; then every spring is pulled back toward its rest length, a few times over, and the
// pull settles the cloth into folds. This is Verlet integration: a point's speed is not stored but
// read from where it was a moment ago, and the springs are solved by moving points directly, so the
// cloth stays stable however it is pushed. Here 80 by 44 points hang from pins along the top,
// closer together than the cloth is wide, so the cloth is gathered and falls into deep folds. A soft
// wind, a slow gust under a drifting wave, leans the whole curtain and sets the folds swaying in
// and out of the page. Each small square of cloth is lit by how it faces the window behind, so the
// folds read as light and shade; the cloth is woven in stripes of clay, ochre, rust, sand and umber.
// Behind it, the glass is frosted: pale ferns of ice grow in from the frame, in four waves.
//
// The ferns come in over about a minute and the curtain sways on; the piece fades and begins again.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 4408;
  const COLS = 80;
  const ROWS = 44;
  const SUBSTEPS = 2;
  const ITERATIONS = 7;
  const GRAVITY = 950; // pixels per second squared
  const DAMP = 0.996;
  const WIND = 360;
  const GATHER = 1.8; // cloth width as a multiple of the span of its pins
  const FROST_WAVES = 4;
  const FROST_SECONDS = 60;
  const CYCLE_SECONDS = 240;
  const PALETTE = [
    [178, 96, 54], // clay
    [208, 152, 80], // ochre
    [128, 70, 42], // rust
    [226, 196, 142], // sand
    [96, 56, 36], // umber
    [164, 112, 70], // fired earth
  ];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let n = 0;
  let X, Y, Z, OX, OY, OZ, PIN, PINX, PINY;
  let CA, CB, CL; // constraints: point a, point b, rest length
  let quadOrder = [];
  let colColour = [];
  let backdrop = null;
  let frostLayers = [];
  let veil = null;
  let wavePhase = 0;
  const LIGHT = (function () {
    const v = [-0.45, -0.5, 0.74];
    const m = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / m, v[1] / m, v[2] / m];
  })();

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  // One fern of frost: a stem with paired side branches, each of which branches again.
  function fern(c, x, y, ang, len, depth) {
    const ex = x + Math.cos(ang) * len;
    const ey = y + Math.sin(ang) * len;
    c.moveTo(x, y);
    c.lineTo(ex, ey);
    if (depth <= 0 || len < 4) return;
    const count = Math.max(3, Math.floor(len / 15));
    for (let i = 1; i <= count; i++) {
      const t = i / (count + 1);
      const bx = x + (ex - x) * t;
      const by = y + (ey - y) * t;
      const bl = len * 0.4 * (1 - 0.7 * t);
      fern(c, bx, by, ang + 0.72, bl, depth - 1);
      fern(c, bx, by, ang - 0.72, bl, depth - 1);
    }
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    const rng = Gallery.createRandom(seed);

    // The points. The pins run along the top, closer together than the cloth is wide.
    n = COLS * ROWS;
    X = new Float32Array(n);
    Y = new Float32Array(n);
    Z = new Float32Array(n);
    OX = new Float32Array(n);
    OY = new Float32Array(n);
    OZ = new Float32Array(n);
    PIN = new Uint8Array(n);
    PINX = new Float32Array(COLS);
    PINY = new Float32Array(COLS);
    const span = w * 0.6;
    const x0 = (w - span) / 2;
    const y0 = h * 0.07;
    const pinGap = span / (COLS - 1);
    const restH = pinGap * GATHER;
    const restV = (h * 0.86) / (ROWS - 1);
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const k = j * COLS + i;
        X[k] = x0 + i * pinGap;
        Y[k] = y0 + j * restV;
        Z[k] = 46 * Math.sin(i * 0.66) * Math.min(1, j * 0.25 + 0.2) + rng.range(-3, 3);
        OX[k] = X[k];
        OY[k] = Y[k];
        OZ[k] = Z[k];
        if (j === 0) {
          PIN[k] = 1;
          PINX[i] = X[k];
          PINY[i] = Y[k];
        }
      }
    }

    // The springs: along the rows and columns, across the diagonals, and across every second point
    // so the cloth bends in soft curves rather than sharp creases.
    const a = [];
    const b = [];
    const l = [];
    function link(i1, j1, i2, j2, rest) {
      a.push(j1 * COLS + i1);
      b.push(j2 * COLS + i2);
      l.push(rest);
    }
    const diag = Math.hypot(restH, restV);
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        if (i + 1 < COLS) link(i, j, i + 1, j, restH);
        if (j + 1 < ROWS) link(i, j, i, j + 1, restV);
        if (i + 1 < COLS && j + 1 < ROWS) {
          link(i, j, i + 1, j + 1, diag);
          link(i + 1, j, i, j + 1, diag);
        }
        if (i + 2 < COLS) link(i, j, i + 2, j, restH * 2);
        if (j + 2 < ROWS) link(i, j, i, j + 2, restV * 2);
      }
    }
    CA = Int32Array.from(a);
    CB = Int32Array.from(b);
    CL = Float32Array.from(l);

    // Stripes of woven colour, each two to five columns wide.
    colColour = [];
    let ci = rng.next() * PALETTE.length | 0;
    let run = 0;
    for (let i = 0; i < COLS - 1; i++) {
      if (run <= 0) {
        ci = (ci + 1 + (rng.next() * (PALETTE.length - 1) | 0)) % PALETTE.length;
        run = 4 + (rng.next() * 7 | 0);
      }
      colColour.push(PALETTE[ci]);
      run--;
    }
    quadOrder = [];
    for (let k = 0; k < (COLS - 1) * (ROWS - 1); k++) quadOrder.push(k);
    wavePhase = rng.range(0, TAU);

    // The frosted window: a warm light behind pale glass, a dark frame with a cross of bars.
    backdrop = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#3a2819');
      g.addColorStop(1, '#170e08');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const glow = c.createRadialGradient(w * 0.5, h * 0.38, 0, w * 0.5, h * 0.4, Math.hypot(w, h) * 0.55);
      glow.addColorStop(0, 'rgba(255, 226, 170, 0.62)');
      glow.addColorStop(0.5, 'rgba(214, 160, 96, 0.26)');
      glow.addColorStop(1, 'rgba(120, 70, 36, 0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
      // The bars of the window.
      c.fillStyle = 'rgba(22, 12, 6, 0.9)';
      const bar = 7 * unit;
      c.fillRect(w / 2 - bar / 2, 0, bar, h);
      c.fillRect(0, h * 0.46 - bar / 2, w, bar);
      const frame = 12 * unit;
      c.fillRect(0, 0, w, frame);
      c.fillRect(0, h - frame, w, frame);
      c.fillRect(0, 0, frame, h);
      c.fillRect(w - frame, 0, frame, h);
    });

    // Frost: ferns of ice growing in from the frame, baked in waves that fade in one after another.
    frostLayers = [];
    const ferns = [];
    const count = 76;
    const short = Math.min(w, h);
    for (let i = 0; i < count; i++) {
      const side = rng.next() * 4 | 0;
      let x;
      let y;
      let ang;
      if (side === 0) { x = rng.range(0, w); y = 0; ang = Math.PI / 2; }
      else if (side === 1) { x = rng.range(0, w); y = h; ang = -Math.PI / 2; }
      else if (side === 2) { x = 0; y = rng.range(0, h); ang = 0; }
      else { x = w; y = rng.range(0, h); ang = Math.PI; }
      ang += rng.range(-0.55, 0.55);
      ferns.push({ x: x, y: y, ang: ang, len: short * rng.range(0.1, 0.3), wave: rng.next() * FROST_WAVES | 0 });
    }
    // The bars grow ferns too, so the cross is frosted over.
    for (let i = 0; i < 18; i++) {
      const vertical = rng.next() < 0.5;
      ferns.push({
        x: vertical ? w / 2 : rng.range(0, w),
        y: vertical ? rng.range(0, h) : h * 0.46,
        ang: (vertical ? 0 : Math.PI / 2) + (rng.next() < 0.5 ? 0 : Math.PI) + rng.range(-0.5, 0.5),
        len: short * rng.range(0.07, 0.18),
        wave: rng.next() * FROST_WAVES | 0,
      });
    }
    for (let wv = 0; wv < FROST_WAVES; wv++) {
      frostLayers.push(layer(ctx, function (c) {
        c.lineCap = 'round';
        c.lineWidth = 0.9 * unit;
        c.strokeStyle = 'rgba(246, 232, 206, 0.55)';
        c.beginPath();
        for (const f of ferns) if (f.wave === wv) fern(c, f.x, f.y, f.ang, f.len, 2);
        c.stroke();
        // A faint frosted haze along the same edges.
        c.strokeStyle = 'rgba(246, 232, 206, 0.12)';
        c.lineWidth = 3 * unit;
        c.beginPath();
        for (const f of ferns) if (f.wave === wv) {
          c.moveTo(f.x, f.y);
          c.lineTo(f.x + Math.cos(f.ang) * f.len, f.y + Math.sin(f.ang) * f.len);
        }
        c.stroke();
      }));
    }
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(8, 4, 2, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });

    // Let the cloth settle before it is shown.
    for (let s = 0; s < 240; s++) step(1 / 60, s / 60 - 4);
  }

  // The wind: a slow gust, under a wave that drifts across the cloth, leaning it and setting it swaying.
  function windAt(x, y, t) {
    const gust = 0.6 + 0.4 * Math.sin(t * 0.21 + wavePhase);
    const wave = 0.65 * Math.sin(x * 0.0042 + y * 0.0021 + t * 0.55 + wavePhase) + 0.35 * Math.sin(x * 0.011 - t * 0.9 + 1.7);
    return gust * (0.55 + wave);
  }

  function step(dtFull, t) {
    const dt = dtFull / SUBSTEPS;
    const dt2 = dt * dt;
    for (let s = 0; s < SUBSTEPS; s++) {
      for (let k = 0; k < n; k++) {
        if (PIN[k]) continue;
        const wnd = windAt(X[k], Y[k], t);
        const ax = WIND * 0.3 * wnd;
        const ay = GRAVITY;
        const az = WIND * wnd;
        const vx = (X[k] - OX[k]) * DAMP;
        const vy = (Y[k] - OY[k]) * DAMP;
        const vz = (Z[k] - OZ[k]) * DAMP;
        OX[k] = X[k];
        OY[k] = Y[k];
        OZ[k] = Z[k];
        X[k] += vx + ax * dt2;
        Y[k] += vy + ay * dt2;
        Z[k] += vz + az * dt2;
      }
      for (let it = 0; it < ITERATIONS; it++) {
        for (let c = 0; c < CA.length; c++) {
          const a = CA[c];
          const b = CB[c];
          const dx = X[b] - X[a];
          const dy = Y[b] - Y[a];
          const dz = Z[b] - Z[a];
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6;
          const diff = (d - CL[c]) / d;
          const wa = PIN[a] ? 0 : 0.5;
          const wb = PIN[b] ? 0 : 0.5;
          const tot = wa + wb;
          if (tot === 0) continue;
          const fa = wa / tot;
          const fb = wb / tot;
          X[a] += dx * diff * fa;
          Y[a] += dy * diff * fa;
          Z[a] += dz * diff * fa;
          X[b] -= dx * diff * fb;
          Y[b] -= dy * diff * fb;
          Z[b] -= dz * diff * fb;
        }
        // Keep the cloth from going through the glass behind it, or too far out.
        for (let k = COLS; k < n; k++) {
          if (Z[k] > 190) Z[k] = 190;
          else if (Z[k] < -190) Z[k] = -190;
        }
      }
    }
    // The pins hold.
    for (let i = 0; i < COLS; i++) {
      X[i] = PINX[i];
      Y[i] = PINY[i];
      Z[i] = 0;
    }
  }

  function draw(ctx, size, dt, time) {
    step(Math.min(dt, 1 / 30), time);

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    for (let wv = 0; wv < FROST_WAVES; wv++) {
      const f = clamp((time - 1 - (wv * FROST_SECONDS) / FROST_WAVES) / (FROST_SECONDS / FROST_WAVES), 0, 1);
      if (f <= 0) continue;
      ctx.globalAlpha = f * f * (3 - 2 * f);
      ctx.drawImage(frostLayers[wv], 0, 0, size.width, size.height);
    }
    ctx.globalAlpha = 1;

    // The cloth, back to front by depth. Each square is lit by the way it faces the window.
    const px = new Float32Array(n);
    for (let k = 0; k < n; k++) px[k] = X[k] + Z[k] * 0.16;
    const depth = new Float32Array((COLS - 1) * (ROWS - 1));
    for (let j = 0; j < ROWS - 1; j++) {
      for (let i = 0; i < COLS - 1; i++) {
        const k = j * COLS + i;
        depth[j * (COLS - 1) + i] = Z[k] + Z[k + 1] + Z[k + COLS] + Z[k + COLS + 1];
      }
    }
    // How each square faces the window, then averaged over the points so the lighting is smooth.
    const F = new Float32Array((COLS - 1) * (ROWS - 1));
    const V = new Float32Array(n);
    const VC = new Float32Array(n);
    for (let j = 0; j < ROWS - 1; j++) {
      for (let i = 0; i < COLS - 1; i++) {
        const k00 = j * COLS + i;
        const ux = X[k00 + 1] - X[k00];
        const uy = Y[k00 + 1] - Y[k00];
        const uz = Z[k00 + 1] - Z[k00];
        const vx = X[k00 + COLS] - X[k00];
        const vy = Y[k00 + COLS] - Y[k00];
        const vz = Z[k00 + COLS] - Z[k00];
        let nx = uy * vz - uz * vy;
        let ny = uz * vx - ux * vz;
        let nz = ux * vy - uy * vx;
        const nm = Math.hypot(nx, ny, nz) + 1e-6;
        const f = Math.abs((nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / nm);
        F[j * (COLS - 1) + i] = f;
        V[k00] += f;
        V[k00 + 1] += f;
        V[k00 + COLS] += f;
        V[k00 + COLS + 1] += f;
        VC[k00]++;
        VC[k00 + 1]++;
        VC[k00 + COLS]++;
        VC[k00 + COLS + 1]++;
      }
    }
    for (let k = 0; k < n; k++) V[k] /= VC[k] || 1;
    quadOrder.sort(function (p, q) {
      return depth[p] - depth[q];
    });
    ctx.lineJoin = 'round';
    ctx.lineWidth = 0.8;
    for (let m = 0; m < quadOrder.length; m++) {
      const q = quadOrder[m];
      const i = q % (COLS - 1);
      const j = (q / (COLS - 1)) | 0;
      const k00 = j * COLS + i;
      const k10 = k00 + 1;
      const k01 = k00 + COLS;
      const k11 = k01 + 1;
      const facing = (V[k00] + V[k10] + V[k01] + V[k11]) * 0.25;
      const top = 1 - 0.25 * (j / ROWS); // lighter near the top, where the window is brightest
      const weave = 0.95 + 0.05 * Math.sin(j * 2.1 + i * 0.35);
      const shade = (0.18 + 1.05 * Math.pow(facing, 1.25)) * top * weave;
      const col = colColour[i];
      const r = Math.min(255, col[0] * shade);
      const g = Math.min(255, col[1] * shade);
      const b = Math.min(255, col[2] * shade);
      const style = 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
      ctx.fillStyle = style;
      ctx.strokeStyle = style;
      ctx.beginPath();
      ctx.moveTo(px[k00], Y[k00]);
      ctx.lineTo(px[k10], Y[k10]);
      ctx.lineTo(px[k11], Y[k11]);
      ctx.lineTo(px[k01], Y[k01]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // The threads: a faint dark line along every row of the weave.
    ctx.strokeStyle = 'rgba(30, 14, 6, 0.16)';
    ctx.lineWidth = 0.7 * unit;
    ctx.beginPath();
    for (let j = 1; j < ROWS; j += 1) {
      ctx.moveTo(px[j * COLS], Y[j * COLS]);
      for (let i = 1; i < COLS; i++) ctx.lineTo(px[j * COLS + i], Y[j * COLS + i]);
    }
    ctx.stroke();

    // The curtain rail and its pins.
    ctx.fillStyle = 'rgba(40, 22, 10, 0.95)';
    ctx.fillRect(PINX[0] - 12 * unit, PINY[0] - 7 * unit, PINX[COLS - 1] - PINX[0] + 24 * unit, 6 * unit);

    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: CYCLE_SECONDS,
  });
})();
