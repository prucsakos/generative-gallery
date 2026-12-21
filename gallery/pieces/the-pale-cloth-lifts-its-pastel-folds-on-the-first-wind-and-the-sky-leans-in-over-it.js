// The Pale Cloth Lifts Its Pastel Folds on the First Wind and the Sky Leans In Over It: a hanging cloth of points and
// springs that sways in a soft wind, read as a storm gathering, in pastel colours on a pale background. The cloth is a
// grid of points joined by springs, pinned along a rail at the top and let fall under gravity. Each frame every point
// moves on from where it was, the wind pushes it sideways, and the springs pull it back toward the length they
// started with, so the whole sheet drapes and billows as one soft body. Its panels are peach, mint, lavender, sky and
// butter, shaded darker where the cloth folds. The wind begins as hardly a breath and builds through the piece, with
// gusts rolling through it, while a grey-lavender cloud mass settles from the top of the window, as the sky does when a
// storm is coming, and the pale ground cools a little under it.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6767;
  const COLS = 46;
  const ROWS = 30;
  const ITERATIONS = 5;
  const CYCLE = 200;

  // Pastel panels, from left to right across the cloth.
  const PANELS = [
    [250, 196, 178], // peach
    [190, 232, 208], // mint
    [208, 192, 238], // lavender
    [182, 214, 244], // sky
    [248, 232, 170], // butter
  ];
  const SHADES = 9;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let short = 1;
  let unit = 1;
  let n = 0;
  let px = null;
  let py = null;
  let ox = null;
  let oy = null;
  let pinned = null;
  let cellW = 0;
  let cellH = 0;
  let pinX = null;
  let pinY = null;
  let sky = null;
  let cloud = null;
  let phase = 0;
  let rails = null;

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
    short = Math.min(w, h);
    unit = Math.max(0.8, short / 800);
    phase = rng.range(0, TAU);
    n = COLS * ROWS;
    px = new Float32Array(n);
    py = new Float32Array(n);
    ox = new Float32Array(n); // previous positions
    oy = new Float32Array(n);
    pinned = new Uint8Array(n);
    pinX = new Float32Array(COLS);
    pinY = new Float32Array(COLS);
    const clothW = Math.min(w * 0.8, h * 1.2); // the cloth is cut wider than the rail it hangs from, so it gathers into folds
    const PLEAT = 0.7;
    const clothH = h * 0.66;
    cellW = clothW / (COLS - 1);
    cellH = clothH / (ROWS - 1);
    const left = (w - clothW) / 2;
    const railLeft = (w - clothW * PLEAT) / 2;
    const top = h * 0.14;
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const k = j * COLS + i;
        px[k] = ox[k] = left + i * cellW;
        py[k] = oy[k] = top + j * cellH;
      }
    }
    // The top row hangs from the rail at every fourth point, so it drapes in soft swags between them (the rail is shorter than the cloth, so the cloth gathers into pleats).
    for (let i = 0; i < COLS; i++) {
      pinX[i] = railLeft + i * cellW * PLEAT;
      pinY[i] = top;
      if (i % 3 === 0 || i === COLS - 1) pinned[i] = 1;
    }
    sky = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#f3f1f6');
      g.addColorStop(0.6, '#f7f4f4');
      g.addColorStop(1, '#f1ece8');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    cloud = layer(ctx, function (c) {
      // The storm mass: grey-lavender from the top, with soft rounded lobes along its lower edge.
      const g = c.createLinearGradient(0, 0, 0, h * 0.7);
      g.addColorStop(0, 'rgba(150, 146, 182, 0.85)');
      g.addColorStop(0.6, 'rgba(180, 176, 206, 0.35)');
      g.addColorStop(1, 'rgba(200, 196, 220, 0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h * 0.7);
      for (let i = 0; i < 16; i++) {
        const x = rng.range(-0.05, 1.05) * w;
        const y = rng.range(0.05, 0.4) * h;
        const r = rng.range(0.1, 0.24) * short;
        const rg = c.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, 'rgba(140, 136, 176, 0.35)');
        rg.addColorStop(1, 'rgba(140, 136, 176, 0)');
        c.fillStyle = rg;
        c.beginPath();
        c.arc(x, y, r, 0, TAU);
        c.fill();
      }
    });
  }

  function simulate(step, time, wind) {
    const g = 1.15 * short; // gravity, in pixels per second squared
    const damp = 0.992;
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const k = j * COLS + i;
        if (pinned[k]) continue;
        const x = px[k];
        const y = py[k];
        const vx = (x - ox[k]) * damp;
        const vy = (y - oy[k]) * damp;
        // Wind: a steady push with a rolling gust that travels along the sheet.
        const gust = 0.55 + 0.45 * Math.sin(time * 0.6 + j * 0.28 - i * 0.12 + phase) + 0.25 * Math.sin(time * 1.3 + i * 0.4 + phase * 2);
        const ax = wind * short * (0.35 + 0.65 * gust) * (0.4 + 0.6 * (j / ROWS));
        const ay = g + wind * short * 0.18 * Math.sin(time * 0.9 + i * 0.35 + j * 0.2);
        ox[k] = x;
        oy[k] = y;
        px[k] = x + vx + ax * step * step;
        py[k] = y + vy + ay * step * step;
      }
    }
    for (let it = 0; it < ITERATIONS; it++) {
      for (let j = 0; j < ROWS; j++) {
        for (let i = 0; i < COLS; i++) {
          const a = j * COLS + i;
          if (i + 1 < COLS) relax(a, a + 1, cellW);
          if (j + 1 < ROWS) relax(a, a + COLS, cellH);
        }
      }
      for (let i = 0; i < COLS; i++) if (pinned[i]) { px[i] = pinX[i]; py[i] = pinY[i]; }
    }
  }

  function relax(a, b, rest) {
    const dx = px[b] - px[a];
    const dy = py[b] - py[a];
    const d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
    const diff = (d - rest) / d;
    const wa = pinned[a] ? 0 : 1;
    const wb = pinned[b] ? 0 : 1;
    const sum = wa + wb;
    if (sum === 0) return;
    const f = 0.5 * 2 * diff / sum;
    px[a] += dx * f * wa;
    py[a] += dy * f * wa;
    px[b] -= dx * f * wb;
    py[b] -= dy * f * wb;
  }

  function draw(ctx, size, dt, time) {
    const k = Math.min(1, time / (CYCLE - 30));
    const ease = k * k * (3 - 2 * k);
    const wind = 0.08 + 0.95 * ease;
    const step = 1 / 60;
    const frames = Math.min(3, Math.max(1, Math.round(dt / step)));
    for (let s = 0; s < frames; s++) simulate(step, time, wind);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sky, 0, 0, size.width, size.height);
    ctx.globalAlpha = 0.3 + 0.7 * ease;
    ctx.drawImage(cloud, 0, 0, size.width, size.height);
    ctx.globalAlpha = 1;

    // Bucket the panels by colour and shade, so the cloth is drawn in a few dozen fills.
    const buckets = new Array(PANELS.length * SHADES);
    const shadow = new Path2D();
    const rest = cellW * cellH;
    for (let j = 0; j < ROWS - 1; j++) {
      for (let i = 0; i < COLS - 1; i++) {
        const a = j * COLS + i;
        const b = a + 1;
        const c = a + COLS + 1;
        const d = a + COLS;
        // Area of the quad by its diagonals: a panel that folds or tilts away shows less area and falls darker.
        const cross = (px[c] - px[a]) * (py[d] - py[b]) - (py[c] - py[a]) * (px[d] - px[b]);
        const area = Math.abs(cross) * 0.5;
        const ratio = Math.min(1.1, area / rest);
        // A light from the upper left: a panel whose lower edge lifts toward the light is brighter.
        const lift = ((py[d] - py[a]) + (py[c] - py[b])) / (2 * cellH);
        const tilt = ((px[b] - px[a]) + (px[c] - px[d])) / (2 * cellW);
        let shade = 0.2 + 0.55 * ratio - 0.15 * (1 - Math.min(1, lift)) + 0.9 * (tilt - 0.8);
        shade = shade < 0 ? 0 : shade > 1 ? 1 : shade;
        const sb = Math.min(SHADES - 1, Math.floor(shade * SHADES));
        const panel = Math.min(PANELS.length - 1, Math.floor(i / (COLS - 1) * PANELS.length));
        const idx = panel * SHADES + sb;
        let p = buckets[idx];
        if (!p) p = buckets[idx] = new Path2D();
        p.moveTo(px[a], py[a]);
        p.lineTo(px[b], py[b]);
        p.lineTo(px[c], py[c]);
        p.lineTo(px[d], py[d]);
        p.closePath();
        shadow.moveTo(px[a], py[a]);
        shadow.lineTo(px[b], py[b]);
        shadow.lineTo(px[c], py[c]);
        shadow.lineTo(px[d], py[d]);
        shadow.closePath();
      }
    }
    // A soft shadow on the pale wall behind.
    ctx.save();
    ctx.translate(18 * unit, 22 * unit);
    ctx.fillStyle = 'rgba(120, 112, 150, 0.12)';
    ctx.fill(shadow);
    ctx.restore();
    for (let idx = 0; idx < buckets.length; idx++) {
      if (!buckets[idx]) continue;
      const panel = Math.floor(idx / SHADES);
      const sb = idx % SHADES;
      const f = 0.68 + 0.36 * (sb / (SHADES - 1));
      const col = PANELS[panel];
      const r = Math.min(255, Math.round(col[0] * f));
      const g = Math.min(255, Math.round(col[1] * f));
      const b = Math.min(255, Math.round(col[2] * f));
      const style = 'rgb(' + r + ', ' + g + ', ' + b + ')';
      ctx.fillStyle = style;
      ctx.strokeStyle = style; // a hairline in the same colour closes the seams between panels
      ctx.lineWidth = 0.8;
      ctx.fill(buckets[idx]);
      ctx.stroke(buckets[idx]);
    }

    // The rail and its pins.
    ctx.strokeStyle = 'rgba(110, 102, 140, 0.55)';
    ctx.lineWidth = Math.max(1.5, 2.2 * unit);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pinX[0] - 22 * unit, pinY[0] - 4 * unit);
    ctx.lineTo(pinX[COLS - 1] + 22 * unit, pinY[0] - 4 * unit);
    ctx.stroke();
    ctx.fillStyle = 'rgba(110, 102, 140, 0.8)';
    ctx.beginPath();
    for (let i = 0; i < COLS; i++) {
      if (!pinned[i]) continue;
      ctx.moveTo(pinX[i] + 3 * unit, pinY[i]);
      ctx.arc(pinX[i], pinY[i], 3 * unit, 0, TAU);
    }
    ctx.fill();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
