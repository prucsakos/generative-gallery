// The Old Chart Grows One Violet Crystal Star by Star Until the Dusk Burns Orange: diffusion-limited aggregation, read as an old star chart, in a
// sunset gradient from violet to orange. Diffusion-limited aggregation is how a crystal, a frost fern or a lightning scar can grow from random
// motion alone. A few seeds sit on a grid. Particles are released at random and wander, one step at a time, in random directions; the moment a
// wandering particle touches the cluster it sticks and becomes part of it. A particle is far more likely to touch a tip that reaches out than a
// place deep in a hollow, so tips grow faster and the cluster forks into thin branching arms. Here every particle that sticks is a star, and a
// line joins it to the star it stuck to, so the crystal reads as a constellation. The stars take their colour from when they arrived, violet
// for the first and orange for the last, over a faint chart of rings, meridians and tiny background stars. The newest stars burn brightest.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 9191;
  const CYCLE = 260;
  const FILL = 0.2; // the crystal is done when this share of the grid is stars
  const WALKERS = 420;
  const STEPS_PER_FRAME = 22000; // walker steps, shared out among the walkers
  const RAMP = Gallery.createRamp([[116, 70, 226], [168, 78, 214], [226, 98, 160], [250, 132, 92], [255, 168, 64], [255, 206, 120]]);
  const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  let rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let pitch = 7; // distance between neighbouring grid points, in pixels
  let cols = 0;
  let rows = 0;
  let occ = null; // for each grid point, the index of the star there, or -1
  let sx = null; // the stars' places and parents
  let sy = null;
  let parent = null;
  let count = 0;
  let target = 0;
  let wx = null;
  let wy = null;
  let back = null;
  let front = null;
  let crystal = null;
  let crystalCtx = null;
  let finishedAt = null;

  function px(i) { return (sx[i] + 0.5) * pitch; }
  function py(i) { return (sy[i] + 0.5) * pitch; }

  function colourOf(i, alpha) {
    const f = Math.min(1, i / (target * 0.92));
    const k = Math.floor(f * 255) * 3;
    return 'rgba(' + RAMP[k] + ',' + RAMP[k + 1] + ',' + RAMP[k + 2] + ',' + alpha + ')';
  }

  function plant(x, y, from) {
    const i = count++;
    sx[i] = x;
    sy[i] = y;
    parent[i] = from;
    occ[y * cols + x] = i;
    if (from >= 0) {
      crystalCtx.strokeStyle = colourOf(i, 0.75);
      crystalCtx.lineWidth = Math.max(1, 1.1 * unit);
      crystalCtx.beginPath();
      crystalCtx.moveTo(px(from), py(from));
      crystalCtx.lineTo(px(i), py(i));
      crystalCtx.stroke();
    }
    crystalCtx.fillStyle = colourOf(i, 0.95);
    crystalCtx.beginPath();
    crystalCtx.arc(px(i), py(i), (1.1 + 0.9 * rng.next()) * unit, 0, TAU);
    crystalCtx.fill();
  }

  function respawn(k) {
    for (let tries = 0; tries < 12; tries++) {
      const x = (rng.next() * cols) | 0;
      const y = (rng.next() * rows) | 0;
      if (occ[y * cols + x] < 0) { wx[k] = x; wy[k] = y; return; }
    }
    wx[k] = 0;
    wy[k] = 0;
  }

  function setup(ctx, size) {
    rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    pitch = 7 * unit;
    cols = Math.ceil(w / pitch);
    rows = Math.ceil(h / pitch);
    occ = new Int32Array(cols * rows).fill(-1);
    target = Math.round(cols * rows * FILL);
    sx = new Int16Array(target + 64);
    sy = new Int16Array(target + 64);
    parent = new Int32Array(target + 64);
    count = 0;
    finishedAt = null;
    wx = new Int16Array(WALKERS);
    wy = new Int16Array(WALKERS);
    back = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0a0818');
      g.addColorStop(0.65, '#150d24');
      g.addColorStop(1, '#2a1328');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // The chart: rings and meridians around the middle, faint and thin.
      const cx = w / 2;
      const cy = h / 2;
      const reach = Math.hypot(w, h) / 2;
      c.strokeStyle = 'rgba(190, 170, 230, 0.13)';
      c.lineWidth = Math.max(1, unit * 0.8);
      for (let r = reach / 8; r < reach; r += reach / 8) {
        c.beginPath();
        c.arc(cx, cy, r, 0, TAU);
        c.stroke();
      }
      for (let a = 0; a < 24; a++) {
        const ang = (a / 24) * TAU;
        c.beginPath();
        c.moveTo(cx + Math.cos(ang) * reach * 0.06, cy + Math.sin(ang) * reach * 0.06);
        c.lineTo(cx + Math.cos(ang) * reach, cy + Math.sin(ang) * reach);
        c.stroke();
      }
      // Tick marks on one ring, like the rim of a chart.
      const rim = Math.min(w, h) * 0.46;
      c.strokeStyle = 'rgba(220, 190, 200, 0.28)';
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
      // Small background stars.
      const r2 = Gallery.createRandom(seed + 3);
      const stars = Math.round(Gallery.clamp((w * h) / 2600, 120, 700));
      for (let i = 0; i < stars; i++) {
        const m = r2.next();
        c.fillStyle = 'rgba(' + (200 + (m * 55) | 0) + ',' + (190 + (m * 40) | 0) + ',255,' + (0.18 + 0.5 * m * m) + ')';
        c.beginPath();
        c.arc(r2.next() * w, r2.next() * h, (0.4 + 1.2 * m * m * m) * unit, 0, TAU);
        c.fill();
      }
    });
    crystal = Gallery.layer(ctx, function () {});
    crystalCtx = crystal.getContext('2d');
    crystalCtx.lineCap = 'round';
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(4, 2, 10, 0)');
      v.addColorStop(1, 'rgba(4, 2, 10, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const r = Gallery.createRandom(seed + 5);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = r.next() < 0.5 ? 'rgba(240, 226, 255,' + r.range(0.02, 0.06) + ')' : 'rgba(0, 0, 0,' + r.range(0.08, 0.18) + ')';
        c.fillRect(r.next() * w, r.next() * h, 1, 1);
      }
    });
    // Seeds: one in the middle, and a ring of others, so the crystal reaches across the whole window.
    plant(cols >> 1, rows >> 1, -1);
    const around = 6;
    for (let k = 0; k < around; k++) {
      const a = (k / around) * TAU + rng.range(-0.3, 0.3);
      const x = Math.round(cols / 2 + Math.cos(a) * cols * 0.34);
      const y = Math.round(rows / 2 + Math.sin(a) * rows * 0.34);
      if (x > 1 && y > 1 && x < cols - 2 && y < rows - 2 && occ[y * cols + x] < 0) plant(x, y, -1);
    }
    for (let k = 0; k < WALKERS; k++) respawn(k);
  }

  function grow(dt) {
    const per = Math.max(1, Math.round((STEPS_PER_FRAME * Math.min(dt, 0.05) * 60) / WALKERS));
    for (let k = 0; k < WALKERS; k++) {
      let x = wx[k];
      let y = wy[k];
      for (let s = 0; s < per; s++) {
        const r = rng.next() * 4;
        if (r < 1) x++; else if (r < 2) x--; else if (r < 3) y++; else y--;
        if (x < 0) x = 0; else if (x >= cols) x = cols - 1;
        if (y < 0) y = 0; else if (y >= rows) y = rows - 1;
        const here = occ[y * cols + x];
        if (here >= 0) {
          // Landed on a star: step back out instead of overlapping.
          x = wx[k]; y = wy[k];
          continue;
        }
        let stuck = -1;
        for (let d = 0; d < 8; d++) {
          const nx = x + NEIGHBOURS[d][0];
          const ny = y + NEIGHBOURS[d][1];
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          const o = occ[ny * cols + nx];
          if (o >= 0) { stuck = o; break; }
        }
        wx[k] = x;
        wy[k] = y;
        if (stuck >= 0) {
          if (count < target) plant(x, y, stuck);
          respawn(k);
          x = wx[k];
          y = wy[k];
        }
      }
      wx[k] = x;
      wy[k] = y;
    }
  }

  function draw(ctx, size, dt, time) {
    if (count < target) grow(dt);
    else if (finishedAt === null) finishedAt = time;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    ctx.drawImage(crystal, 0, 0, size.width, size.height);
    // The newest stars burn brightest.
    ctx.globalCompositeOperation = 'lighter';
    const recent = Math.min(count, 40);
    for (let k = 0; k < recent; k++) {
      const i = count - 1 - k;
      const a = (1 - k / recent) * 0.55;
      const r = (7 - 4 * (k / recent)) * unit;
      const g = ctx.createRadialGradient(px(i), py(i), 0, px(i), py(i), r);
      g.addColorStop(0, colourOf(i, a));
      g.addColorStop(1, colourOf(i, 0));
      ctx.fillStyle = g;
      ctx.fillRect(px(i) - r, py(i) - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
    done: function (time) { return finishedAt !== null && time - finishedAt > 12; },
  });
})();
