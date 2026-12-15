// The Northern Curtain Sways Its Violet Folds Down to an Orange Hem: a hanging cloth of points and
// springs that sways in a soft wind, read as northern lights, in a sunset gradient from violet to
// orange. A grid of points hangs from a rod along the top, each joined to its neighbours by springs
// that keep their distance, and every step gravity pulls the points down while a slow wind pushes
// them sideways and in and out of the picture. The rod is gathered into pleats, so the cloth hangs
// in deep folds. It is drawn the way the lights themselves look: nothing but light, brightest
// where a fold turns edge-on to the eye and the strands crowd together, brightest again at the
// hem, and fading to nothing at the top. The colour runs from violet at the rod through magenta and
// coral to orange at the hem, and a second, fainter curtain hangs far behind the first. When the
// piece has swayed long enough, it fades and begins again.
(function () {
  'use strict';

  const DEFAULT_SEED = 7305;
  const GRAVITY = 0.16;
  const DAMPING = 0.994;
  const ITERATIONS = 5;
  const STOPS = [
    [0, 92, 38, 210], // violet
    [0.35, 196, 52, 178], // magenta
    [0.68, 255, 104, 96], // coral
    [1, 255, 164, 54], // orange
  ];

  // Add ?seed=<number> to the URL for a different sky.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let front = null;
  let back = null;
  let sky = null;
  let veil = null;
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
      width: width / (cols - 1),
    };
    // Each strand has its own length, so the hem hangs ragged, like light and not like hemmed cloth.
    for (let j = 0; j < cols; j++) {
      const hf = 1 + 0.16 * Math.sin(j * 0.31 + phase) + 0.09 * Math.sin(j * 0.97 + phase * 2.1) + 0.05 * Math.sin(j * 2.3);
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
        // A soft wind: slow swells that travel along the cloth, with a gentler cross-current.
        const gust = Math.sin(time * 0.42 + u + c.phase) * 0.6 + Math.sin(time * 0.23 - u * 0.6 + down * 1.5) * 0.4;
        const wx = strength * gust * (0.25 + down);
        const wz = strength * 1.4 * Math.sin(time * 0.31 + u * 1.3 + down * 0.9 + c.phase * 0.7) * (0.2 + down);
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
          // Down the cloth.
          if (i < rows - 1) {
            const m = k + cols;
            relax(c, k, m, c.restV[j], i === 0);
          }
          // Across the cloth.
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

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.min(w, h) / 800;
    const rng = Gallery.createRandom(seed);
    clock = 0;
    front = makeCloth(76, 44, -w * 0.03, w * 1.06, -h * 0.04, h * 0.8, 95 * unit, 8, rng.range(0, 6));
    back = makeCloth(56, 34, -w * 0.05, w * 1.1, -h * 0.04, h * 0.62, 70 * unit, 5, rng.range(0, 6));
    // Settle the cloth under gravity before it is shown.
    for (let s = 0; s < 260; s++) {
      clock += 1 / 60;
      stepCloth(back, clock, 0.022 * unit);
      stepCloth(front, clock, 0.03 * unit);
    }

    sky = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#02030c');
      g.addColorStop(0.7, '#090622');
      g.addColorStop(1, '#1b0a24');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // The last of the sunset, low on the horizon.
      const glow = c.createRadialGradient(w / 2, h * 1.02, 0, w / 2, h * 1.02, w * 0.6);
      glow.addColorStop(0, 'rgba(255, 130, 60, 0.28)');
      glow.addColorStop(1, 'rgba(255, 130, 60, 0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 130; i++) {
        const a = rng.range(0.15, 0.8);
        c.fillStyle = 'rgba(235, 225, 255,' + a.toFixed(2) + ')';
        const r = rng.range(0.4, 1.3) * Math.max(1, unit);
        c.beginPath();
        c.arc(rng.range(0, w), rng.range(0, h * 0.8), r, 0, Math.PI * 2);
        c.fill();
      }
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(2, 1, 8, 0.6)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  // Draws a cloth as light. Each cell is a quad whose brightness follows how closely its two
  // vertical strands crowd together on screen: a fold seen edge-on is brightest.
  function drawCloth(ctx, c, strength) {
    const { cols, rows, x, y, z } = c;
    const sx = new Float32Array(cols * rows);
    const sy = new Float32Array(cols * rows);
    const parallax = 0.62;
    for (let k = 0; k < sx.length; k++) {
      sx[k] = x[k] + z[k] * parallax;
      sy[k] = y[k];
    }
    const rest = c.width;
    for (let i = 0; i < rows - 1; i++) {
      const rowFrac = (i + 0.5) / (rows - 1);
      // Dark at the rod, rising to a bright hem.
      const rowLight = Math.pow(rowFrac, 1.45) * 0.95 + 0.05 * Math.sin(rowFrac * Math.PI);
      for (let j = 0; j < cols - 1; j++) {
        const a = i * cols + j;
        const b = a + 1;
        const d = a + cols;
        const e = d + 1;
        const wid = (Math.abs(sx[b] - sx[a]) + Math.abs(sx[e] - sx[d])) * 0.5;
        const crowd = Math.min(3.2, Math.max(0.25, rest / (wid + rest * 0.12)));
        const t = 0.62 * rowFrac + 0.38 * (j / (cols - 1));
        const col = colour(t);
        // The light gathers near the hem, then thins away over the last few rows.
        const tail = Math.min(1, (1 - rowFrac) / 0.1);
        const alpha = Math.min(0.62, 0.16 * strength * rowLight * crowd * crowd * (0.3 + 0.7 * tail));
        ctx.fillStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + alpha.toFixed(3) + ')';
        ctx.beginPath();
        ctx.moveTo(sx[a], sy[a]);
        ctx.lineTo(sx[b], sy[b]);
        ctx.lineTo(sx[e], sy[e]);
        ctx.lineTo(sx[d], sy[d]);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function draw(ctx, size, dt) {
    const steps = Math.min(3, Math.max(1, Math.round(dt * 60)));
    for (let s = 0; s < steps; s++) {
      clock += 1 / 60;
      stepCloth(back, clock, 0.022 * unit);
      stepCloth(front, clock, 0.03 * unit);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sky, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    drawCloth(ctx, back, 0.6);
    drawCloth(ctx, front, 1);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 220,
    setup: setup,
    draw: draw,
  });
})();
