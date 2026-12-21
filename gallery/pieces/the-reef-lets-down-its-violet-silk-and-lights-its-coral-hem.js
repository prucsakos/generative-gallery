// The Reef Lets Down Its Violet Silk and Lights Its Coral Hem: a hanging cloth of points and springs
// that sways in a soft wind, read as a coral reef, in a sunset gradient from violet to orange. A grid
// of points hangs from a rod along the top, each joined to its neighbours by springs that keep their
// distance. Every step gravity pulls the points down while a slow current pushes them sideways and in
// and out of the picture, and the rod is gathered into pleats, so the cloth hangs in deep folds like a
// reef wall. Unlike a flat sheet it is lit: each cell takes its brightness from the way the fold faces a
// light high on the left, so the pleats stand out as ridges and hollows. Its colour runs from violet at
// the rod through magenta and coral to orange at the hem, and a small bright polyp sits at every
// second knot of the weave. A second, darker cloth hangs far behind the first, in the blue of deep water.
(function () {
  'use strict';

  const DEFAULT_SEED = 9191;
  const GRAVITY = 0.16;
  const DAMPING = 0.994;
  const ITERATIONS = 5;
  const STOPS = [
    [0, 104, 44, 196], // violet
    [0.35, 190, 56, 164], // magenta
    [0.68, 250, 104, 92], // coral
    [1, 255, 168, 58], // orange
  ];
  const LIGHT = [-0.42, -0.5, 0.76]; // the direction to the light: left, above, towards the eye

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let front = null;
  let back = null;
  let sea = null;
  let veil = null;
  let plankton = [];
  let unit = 1;
  let w = 0;
  let h = 0;
  let clock = 0;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function colour(t) {
    t = Math.min(1, Math.max(0, t));
    let k = 0;
    while (k < STOPS.length - 2 && t > STOPS[k + 1][0]) k++;
    const a = STOPS[k];
    const b = STOPS[k + 1];
    const f = (t - a[0]) / (b[0] - a[0]);
    return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f];
  }

  // A cloth: points and springs. Positions are x, y (screen) and z (towards the eye).
  function makeCloth(cols, rows, left, width, top, height, pleatDepth, pleatCount, phase) {
    const n = cols * rows;
    const cloth = {
      cols: cols,
      rows: rows,
      x: new Float32Array(n),
      y: new Float32Array(n),
      z: new Float32Array(n),
      px: new Float32Array(n),
      py: new Float32Array(n),
      pz: new Float32Array(n),
      z0: new Float32Array(n),
      restH: new Float32Array(cols - 1),
      restV: new Float32Array(cols),
      phase: phase,
    };
    // Each strand has its own length, so the hem hangs in a soft, uneven line.
    for (let j = 0; j < cols; j++) {
      const hf = 1 + 0.07 * Math.sin(j * 0.27 + phase) + 0.04 * Math.sin(j * 0.83 + phase * 2.1);
      cloth.restV[j] = (height * hf) / (rows - 1);
    }
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const k = i * cols + j;
        const pleat = Math.sin((j / (cols - 1)) * pleatCount * Math.PI * 2 + phase) * pleatDepth;
        cloth.x[k] = left + (j / (cols - 1)) * width;
        cloth.y[k] = top + i * cloth.restV[j];
        cloth.z[k] = pleat;
        cloth.px[k] = cloth.x[k];
        cloth.py[k] = cloth.y[k];
        cloth.pz[k] = cloth.z[k];
        cloth.z0[k] = pleat;
      }
    }
    for (let j = 0; j < cols - 1; j++) {
      const dx = cloth.x[j + 1] - cloth.x[j];
      const dz = cloth.z[j + 1] - cloth.z[j];
      cloth.restH[j] = Math.hypot(dx, dz);
    }
    return cloth;
  }

  function stepCloth(c, time, strength) {
    const { cols, rows, x, y, z, px, py, pz } = c;
    for (let i = 1; i < rows; i++) {
      const down = i / (rows - 1); // the hem moves most
      for (let j = 0; j < cols; j++) {
        const k = i * cols + j;
        const u = j * 0.13;
        // A soft current: slow swells that travel along the cloth, with a gentler cross-current.
        const gust = Math.sin(time * 0.4 + u + c.phase) * 0.6 + Math.sin(time * 0.21 - u * 0.6 + down * 1.5) * 0.4;
        const wx = strength * gust * (0.25 + down);
        const wz = strength * 1.4 * Math.sin(time * 0.29 + u * 1.3 + down * 0.9 + c.phase * 0.7) * (0.2 + down);
        const vx = (x[k] - px[k]) * DAMPING;
        const vy = (y[k] - py[k]) * DAMPING;
        const vz = (z[k] - pz[k]) * DAMPING;
        px[k] = x[k];
        py[k] = y[k];
        pz[k] = z[k];
        // The fabric remembers its pleats: a weak pull of each point back towards its folded place.
        const memory = (c.z0[k] - z[k]) * 0.012;
        x[k] += vx + wx;
        y[k] += vy + GRAVITY * unit;
        z[k] += vz + wz + memory;
      }
    }
    for (let it = 0; it < ITERATIONS; it++) {
      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < cols; j++) {
          const k = i * cols + j;
          if (i < rows - 1) relax(c, k, k + cols, c.restV[j], i === 0);
          if (j < cols - 1) relax(c, k, k + 1, c.restH[j], i === 0);
        }
      }
    }
  }

  // Moves two joined points so they are the rest distance apart; the top row is pinned to its rod.
  function relax(c, a, b, rest, pinA) {
    const dx = c.x[b] - c.x[a];
    const dy = c.y[b] - c.y[a];
    const dz = c.z[b] - c.z[a];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
    const diff = (d - rest) / d;
    const pinB = Math.floor(b / c.cols) === 0;
    const wa = pinA ? 0 : pinB ? 1 : 0.5;
    const wb = pinB ? 0 : pinA ? 1 : 0.5;
    c.x[a] += dx * diff * wa;
    c.y[a] += dy * diff * wa;
    c.z[a] += dz * diff * wa;
    c.x[b] -= dx * diff * wb;
    c.y[b] -= dy * diff * wb;
    c.z[b] -= dz * diff * wb;
  }

  function stepBoth() {
    clock += 1 / 60;
    stepCloth(back, clock, 0.02 * unit);
    stepCloth(front, clock, 0.03 * unit);
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.min(w, h) / 800;
    const rng = Gallery.createRandom(seed);
    clock = 0;
    back = makeCloth(34, 22, -w * 0.05, w * 1.1, -h * 0.04, h * 0.66, 34 * unit, 6, rng.range(0, 6));
    front = makeCloth(54, 30, -w * 0.03, w * 1.06, -h * 0.04, h * 0.78, 40 * unit, 9, rng.range(0, 6));
    for (let s = 0; s < 260; s++) stepBoth(); // settle under gravity before it is shown

    sea = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0a0620');
      g.addColorStop(0.55, '#1a0f3c');
      g.addColorStop(1, '#2e1238');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Slanting shafts of light from the surface.
      for (let i = 0; i < 9; i++) {
        const x0 = rng.range(-0.1, 1.1) * w;
        const sh = rng.range(0.04, 0.1) * w;
        const grad = c.createLinearGradient(x0, 0, x0 + h * 0.35, h);
        grad.addColorStop(0, 'rgba(255, 190, 150, 0.09)');
        grad.addColorStop(1, 'rgba(255, 190, 150, 0)');
        c.fillStyle = grad;
        c.beginPath();
        c.moveTo(x0, 0);
        c.lineTo(x0 + sh, 0);
        c.lineTo(x0 + sh + h * 0.35, h);
        c.lineTo(x0 + h * 0.35 - sh * 0.4, h);
        c.closePath();
        c.fill();
      }
      const glow = c.createRadialGradient(w / 2, h * 1.05, 0, w / 2, h * 1.05, w * 0.6);
      glow.addColorStop(0, 'rgba(255, 140, 70, 0.22)');
      glow.addColorStop(1, 'rgba(255, 140, 70, 0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(4, 1, 12, 0.6)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    plankton = [];
    for (let i = 0; i < 90; i++) plankton.push({ x: rng.next() * w, y: rng.next() * h, v: rng.range(2, 9), s: rng.range(0.5, 1.6), ph: rng.range(0, 6.28) });
  }

  // Draws a cloth as lit silk: every cell takes its brightness from the way it faces the light,
  // and a small polyp sits at every second knot.
  function drawCloth(ctx, c, mix, tint, seams) {
    const { cols, rows, x, y, z } = c;
    const parallax = 0.62;
    const sx = new Float32Array(cols * rows);
    for (let k = 0; k < sx.length; k++) sx[k] = x[k] + z[k] * parallax;
    for (let i = 0; i < rows - 1; i++) {
      const rowFrac = (i + 0.5) / (rows - 1);
      for (let j = 0; j < cols - 1; j++) {
        const a = i * cols + j;
        const b = a + 1;
        const d = a + cols;
        const e = d + 1;
        // The cell's normal, from its two edges in three dimensions.
        const ux = x[b] - x[a];
        const uy = y[b] - y[a];
        const uz = z[b] - z[a];
        const vx = x[d] - x[a];
        const vy = y[d] - y[a];
        const vz = z[d] - z[a];
        let nx = uy * vz - uz * vy;
        let ny = uz * vx - ux * vz;
        let nz = ux * vy - uy * vx;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl;
        ny /= nl;
        nz /= nl;
        if (nz < 0) {
          nx = -nx;
          ny = -ny;
          nz = -nz;
        }
        const lam = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
        const shade = 0.28 + 0.95 * lam;
        const col = colour(0.6 * rowFrac + 0.4 * (j / (cols - 1)));
        const r = Math.min(255, col[0] * shade * mix + tint[0]);
        const g = Math.min(255, col[1] * shade * mix + tint[1]);
        const bl = Math.min(255, col[2] * shade * mix + tint[2]);
        const css = 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (bl | 0) + ')';
        ctx.fillStyle = css;
        ctx.beginPath();
        ctx.moveTo(sx[a], y[a]);
        ctx.lineTo(sx[b], y[b]);
        ctx.lineTo(sx[e], y[e]);
        ctx.lineTo(sx[d], y[d]);
        ctx.closePath();
        ctx.fill();
        if (seams) {
          ctx.strokeStyle = css; // a hairline of the same colour hides the seams between cells
          ctx.stroke();
        }
      }
    }
    // The polyps.
    ctx.fillStyle = 'rgba(255, 232, 200, ' + (0.85 * mix).toFixed(2) + ')';
    for (let i = 1; i < rows; i += 2) {
      for (let j = 1; j < cols; j += 2) {
        const k = i * cols + j;
        ctx.beginPath();
        ctx.arc(sx[k], y[k], (1.6 + 1.6 * Math.sin(k * 1.7) * Math.sin(k * 1.7)) * Math.max(1, unit) * (0.5 + 0.7 * mix), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function draw(ctx, size, dt, time) {
    const steps = Math.min(3, Math.max(1, Math.round(dt * 60)));
    for (let s = 0; s < steps; s++) stepBoth();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineWidth = 0.8;
    ctx.drawImage(sea, 0, 0, size.width, size.height);
    // The far cloth: dim, and blue with distance.
    drawCloth(ctx, back, 0.42, [6, 8, 30], false);
    // Plankton drifting up through the water.
    ctx.fillStyle = 'rgba(255, 220, 200, 0.35)';
    for (const p of plankton) {
      p.y -= p.v * dt;
      if (p.y < -4) {
        p.y = size.height + 4;
        p.x = Math.random() * size.width;
      }
      ctx.beginPath();
      ctx.arc(p.x + Math.sin(time * 0.4 + p.ph) * 6, p.y, p.s * Math.max(1, unit), 0, Math.PI * 2);
      ctx.fill();
    }
    drawCloth(ctx, front, 1, [0, 0, 0], true);
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 220,
    setup: setup,
    draw: draw,
  });
})();
