// The Night Wind Lifts a Plum Cloth Sewn with Copper Blossom Above the Sleeping Orchard: a hanging cloth of
// points and springs that sways in a soft wind, read as an orchard in bloom at night, in burgundy and plum with
// brushed copper. The cloth is a grid of 44 by 30 points joined to their neighbours by springs, with the top row
// pinned and the rest left to hang; gravity pulls it down, and a soft wind that comes in slow waves pushes it
// toward and away from the viewer. The grid is a little wider than its pins, so the cloth falls into pleats.
// Each cell is filled by how squarely it faces the light, from deep plum in the folds to burgundy and, on the
// brightest folds, a brushed copper sheen. Copper thread runs along every third row, a five-petalled blossom
// is sewn at every fourth point, and loose petals drift across on the same wind.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 5151;
  const COLS = 44;
  const ROWS = 30;
  const GRAVITY = 520;
  const STEP = 1 / 60;
  const ITER = 4;
  const SHADES = 16;
  const PETALS = 110;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  const N = COLS * ROWS;
  const x = new Float32Array(N);
  const y = new Float32Array(N);
  const z = new Float32Array(N);
  const ox = new Float32Array(N);
  const oy = new Float32Array(N);
  const oz = new Float32Array(N);
  let SA = null;
  let SB = null;
  let SR = null;
  let SS = null;
  let SN = 0;
  let w = 0;
  let h = 0;
  let unit = 1;
  let bg = null;
  let acc = 0;
  let simTime = 0;
  let petals = [];
  let cellW = 1;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const pin = (w * 1.04) / (COLS - 1);
    const rx = pin * 1.12; // the cloth is wider than its pins, so it pleats
    const ry = (h * 1.0) / (ROWS - 1) * 0.98;
    cellW = pin;
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const k = j * COLS + i;
        const pleat = 130 * unit * Math.sin(i * 0.52 + 0.4) * (1 - 0.4 * (j / ROWS));
        x[k] = ox[k] = -w * 0.02 + i * pin;
        y[k] = oy[k] = j * ry;
        z[k] = oz[k] = pleat;
      }
    }
    const list = [];
    const add = function (a, b, rest, s) { list.push([a, b, rest, s]); };
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const k = j * COLS + i;
        if (i + 1 < COLS) add(k, k + 1, rx, 1);
        if (j + 1 < ROWS) add(k, k + COLS, ry, 1);
        if (i + 1 < COLS && j + 1 < ROWS) {
          const d = Math.hypot(rx, ry);
          add(k, k + COLS + 1, d, 0.5);
          add(k + 1, k + COLS, d, 0.5);
        }
        if (i + 2 < COLS) add(k, k + 2, rx * 2, 0.12);
        if (j + 2 < ROWS) add(k, k + 2 * COLS, ry * 2, 0.12);
      }
    }
    SN = list.length;
    SA = new Int32Array(SN); SB = new Int32Array(SN); SR = new Float32Array(SN); SS = new Float32Array(SN);
    for (let q = 0; q < SN; q++) { SA[q] = list[q][0]; SB[q] = list[q][1]; SR[q] = list[q][2]; SS[q] = list[q][3]; }
    acc = 0;
    simTime = 0;
    petals = [];
    for (let p = 0; p < PETALS; p++) petals.push({ x: rng.range(0, w), y: rng.range(0, h), s: rng.range(2, 4.5), v: rng.range(14, 40), ph: rng.range(0, TAU) });
    bg = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#120712');
      g.addColorStop(1, '#1d0a1a');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
  }

  function simulate() {
    simTime += STEP;
    const t = simTime;
    for (let k = 0; k < N; k++) {
      if (k < COLS) continue; // the top row is pinned
      const i = k % COLS;
      const j = (k / COLS) | 0;
      const vx = (x[k] - ox[k]) * 0.992;
      const vy = (y[k] - oy[k]) * 0.992;
      const vz = (z[k] - oz[k]) * 0.985;
      ox[k] = x[k];
      oy[k] = y[k];
      oz[k] = z[k];
      const gust = 0.6 + 0.4 * Math.sin(t * 0.21);
      const wind = (Math.sin(i * 0.2 - t * 0.9 + j * 0.1) + 0.5 * Math.sin(i * 0.07 - t * 0.45 + 1.3)) * 190 * unit * gust * (0.35 + j / ROWS);
      const ax = 26 * Math.sin(t * 0.33 + j * 0.05) * unit;
      const ay = GRAVITY * unit;
      const az = wind - 0.5 * z[k];
      x[k] += vx + ax * STEP * STEP;
      y[k] += vy + ay * STEP * STEP;
      z[k] += vz + az * STEP * STEP;
    }
    for (let it = 0; it < ITER; it++) {
      for (let s = 0; s < SN; s++) {
        const a = SA[s];
        const b = SB[s];
        const dx = x[b] - x[a];
        const dy = y[b] - y[a];
        const dz = z[b] - z[a];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const diff = ((d - SR[s]) / d) * 0.5 * SS[s];
        const fa = a < COLS ? 0 : 1;
        const fb = b < COLS ? 0 : 1;
        const tot = fa + fb;
        if (!tot) continue;
        const wa = fa / tot * 2;
        const wb = fb / tot * 2;
        x[a] += dx * diff * wa;
        y[a] += dy * diff * wa;
        z[a] += dz * diff * wa;
        x[b] -= dx * diff * wb;
        y[b] -= dy * diff * wb;
        z[b] -= dz * diff * wb;
      }
    }
  }

  const sxOf = function (k) { return x[k] + z[k] * 0.55; };

  function shadeAt(i, j) {
    const l = j * COLS + Math.max(0, i - 1);
    const r = j * COLS + Math.min(COLS - 1, i + 1);
    const u = Math.max(0, j - 1) * COLS + i;
    const d = Math.min(ROWS - 1, j + 1) * COLS + i;
    const ax = x[r] - x[l], ay = y[r] - y[l], az = z[r] - z[l];
    const bx = x[d] - x[u], by = y[d] - y[u], bz = z[d] - z[u];
    let nx = ay * bz - az * by;
    let ny = az * bx - ax * bz;
    let nz = ax * by - ay * bx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    // light from the upper left and toward the viewer
    const dot = Math.abs(-0.45 * nx - 0.5 * ny + 0.74 * nz);
    return Math.max(0, Math.min(1, (dot - 0.3) / 0.7));
  }

  function draw(ctx, size, dt, time) {
    acc += Math.min(dt, 0.05);
    let n = 0;
    while (acc >= STEP && n < 3) { simulate(); acc -= STEP; n++; }
    if (acc > STEP * 3) acc = 0;

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);

    const shade = new Float32Array(N);
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) shade[j * COLS + i] = shadeAt(i, j);

    // Cells, in shade buckets.
    const buckets = [];
    for (let b = 0; b < SHADES; b++) buckets.push(new Path2D());
    for (let j = 0; j + 1 < ROWS; j++) {
      for (let i = 0; i + 1 < COLS; i++) {
        const a = j * COLS + i;
        const s = (shade[a] + shade[a + 1] + shade[a + COLS] + shade[a + COLS + 1]) * 0.25;
        const p = buckets[Math.min(SHADES - 1, Math.floor(s * SHADES))];
        p.moveTo(sxOf(a), y[a]);
        p.lineTo(sxOf(a + 1), y[a + 1]);
        p.lineTo(sxOf(a + COLS + 1), y[a + COLS + 1]);
        p.lineTo(sxOf(a + COLS), y[a + COLS]);
        p.closePath();
      }
    }
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1, unit);
    for (let b = 0; b < SHADES; b++) {
      const u = b / (SHADES - 1);
      const copper = Math.pow(Math.max(0, (u - 0.78) / 0.22), 1.5);
      const body = Math.pow(u, 1.5);
      const r = 30 + 100 * body + 110 * copper;
      const g = 10 + 14 * body + 84 * copper;
      const bl = 38 + 16 * body + 34 * copper;
      const col = 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (bl | 0) + ')';
      ctx.fillStyle = col;
      ctx.strokeStyle = col;
      ctx.fill(buckets[b]);
    }

    // Copper thread along every third row.
    ctx.lineWidth = Math.max(0.8, 1.1 * unit);
    for (let j = 1; j < ROWS; j += 3) {
      for (let q = 0; q < 3; q++) {
        ctx.strokeStyle = 'rgba(' + (150 + q * 30) + ',' + (84 + q * 22) + ',' + (60 + q * 10) + ',' + (0.35 + q * 0.2) + ')';
        ctx.beginPath();
        let open = false;
        for (let i = 0; i < COLS; i++) {
          const k = j * COLS + i;
          const bucket = Math.min(2, Math.floor(shade[k] * 3));
          if (bucket !== q) { open = false; continue; }
          if (!open) { ctx.moveTo(sxOf(k), y[k]); open = true; } else ctx.lineTo(sxOf(k), y[k]);
        }
        ctx.stroke();
      }
    }

    // Blossoms sewn at every fourth point.
    const rBase = cellW * 0.55;
    const petalPaths = [new Path2D(), new Path2D(), new Path2D()];
    const hearts = new Path2D();
    for (let j = 2; j < ROWS; j += 4) {
      for (let i = (j / 4 | 0) % 2 === 0 ? 1 : 3; i < COLS; i += 4) {
        const k = j * COLS + i;
        const sh = shade[k];
        const level = Math.min(2, Math.floor(sh * 3));
        const r = rBase * (0.75 + 0.5 * sh);
        const cx = sxOf(k);
        const cy = y[k];
        const pr = r * 0.5;
        for (let q = 0; q < 5; q++) {
          const a = (q / 5) * TAU + i * 0.7;
          const px = cx + Math.cos(a) * r * 0.55;
          const py = cy + Math.sin(a) * r * 0.55;
          petalPaths[level].moveTo(px + pr, py);
          petalPaths[level].arc(px, py, pr, 0, TAU);
        }
        hearts.moveTo(cx + r * 0.2, cy);
        hearts.arc(cx, cy, r * 0.2, 0, TAU);
      }
    }
    const petalCols = ['rgba(196, 110, 120, 0.78)', 'rgba(232, 160, 150, 0.88)', 'rgba(250, 206, 178, 0.95)'];
    for (let l = 0; l < 3; l++) {
      ctx.fillStyle = petalCols[l];
      ctx.fill(petalPaths[l]);
    }
    ctx.fillStyle = 'rgba(255, 220, 150, 0.95)';
    ctx.fill(hearts);

    // Loose petals drift on the same wind.
    const step = Math.min(dt, 0.05);
    ctx.fillStyle = 'rgba(240, 180, 168, 0.7)';
    ctx.beginPath();
    for (let p = 0; p < petals.length; p++) {
      const o = petals[p];
      o.x += (22 + 10 * Math.sin(time * 0.4 + o.ph)) * step * unit;
      o.y += o.v * step * unit * 0.6;
      if (o.x > w + 10 || o.y > h + 10) { o.x = rng.range(-40, w * 0.3); o.y = rng.range(-20, h * 0.8); }
      ctx.moveTo(o.x + o.s * unit, o.y);
      ctx.ellipse(o.x, o.y, o.s * unit, o.s * unit * 0.5, o.ph + time * 0.5, 0, TAU);
    }
    ctx.fill();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
