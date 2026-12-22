// The City Hangs Its White Streets from the Night and One Red Avenue Sways in the Wind: a hanging cloth of points and springs that sways
// in a soft wind, read as a city seen from above at night, in black, white and a single red. A cloth simulation treats a cloth as a net of
// points joined by springs: gravity pulls every point down, the springs hold each neighbour at its resting distance, and a few points along
// the top are pinned, so the net hangs and moves as a cloth does. Here the net is the street plan of a city. Its rows and columns are the
// streets, drawn as fine white lines, and every sixth one is a broad white boulevard; one column is the single red avenue. Lit windows
// glow at some crossings, and a few are red. A soft wind blows across the cloth in slow gusts, so the whole plan billows and settles,
// and where the cloth folds the streets crowd together and grow brighter, as if the city were lit more densely there.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 5151;
  const CYCLE = 300;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cols = 0;
  let rows = 0;
  let n = 0;
  let x = null;
  let y = null;
  let ox = null;
  let oy = null;
  let pin = null;
  let restX = 1;
  let restY = 1;
  let lit = null;
  let phase = [0, 0, 0];
  let avenue = 0;
  let backdrop = null;
  let front = null;
  let acc = 0;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    cols = Math.max(30, Math.round(w / (24 * unit)));
    rows = Math.max(20, Math.round(h / (24 * unit)));
    n = cols * rows;
    x = new Float32Array(n);
    y = new Float32Array(n);
    ox = new Float32Array(n);
    oy = new Float32Array(n);
    pin = new Uint8Array(n);
    lit = new Float32Array(n);
    phase = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)];
    avenue = Math.round(cols * rng.range(0.55, 0.68));
    // The cloth is a little wider than the window and its resting height is about 0.9 of it, so it hangs full.
    const left = -w * 0.04;
    restX = (w * 1.08) / (cols - 1);
    restY = (h * 1.04) / (rows - 1);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        x[k] = ox[k] = left + i * restX;
        y[k] = oy[k] = -h * 0.02 + j * restY;
        if (j === 0) pin[k] = 1;
        lit[k] = rng.next() < 0.22 ? rng.range(0.4, 1) : 0;
      }
    }
    acc = 0;
    backdrop = Gallery.layer(ctx, function (c) {
      c.fillStyle = '#030304';
      c.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 30, 6000, 36000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 255, 255,' + rng.range(0.02, 0.06) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function constrain(a, b, rest) {
    const dx = x[b] - x[a];
    const dy = y[b] - y[a];
    const d = Math.hypot(dx, dy) || 0.0001;
    const f = (d - rest) / d * 0.5;
    const fx = dx * f;
    const fy = dy * f;
    if (!pin[a]) { x[a] += fx; y[a] += fy; }
    if (!pin[b]) { x[b] -= fx; y[b] -= fy; }
  }

  function step(time) {
    const g = 200 * unit;
    const dt = 1 / 60;
    for (let k = 0; k < n; k++) {
      if (pin[k]) continue;
      const i = k % cols;
      const j = (k / cols) | 0;
      // A soft wind: slow gusts moving across the cloth, mostly sideways, with a little push out of the plane read as lift.
      const gust = Math.sin(time * 0.35 + i * 0.16 + j * 0.05 + phase[0]) + 0.6 * Math.sin(time * 0.17 - i * 0.07 + j * 0.11 + phase[1]);
      const wx = (30 + 80 * gust) * unit * (0.3 + j / rows);
      const wy = -30 * unit * Math.max(0, Math.sin(time * 0.23 + j * 0.2 + phase[2])) * (j / rows);
      const vx = (x[k] - ox[k]) * 0.985;
      const vy = (y[k] - oy[k]) * 0.985;
      ox[k] = x[k];
      oy[k] = y[k];
      x[k] += vx + wx * dt * dt;
      y[k] += vy + (g + wy) * dt * dt;
    }
    for (let it = 0; it < 10; it++) {
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const k = j * cols + i;
          if (i < cols - 1) constrain(k, k + 1, restX);
          if (j < rows - 1) constrain(k, k + cols, restY);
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
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Local crowding: how far the cloth has folded in on itself around each point, from the spacing of its neighbours.
    const crowd = new Float32Array(n);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        const a = i < cols - 1 ? Math.abs(x[k + 1] - x[k]) : restX;
        const b = j < rows - 1 ? Math.abs(y[k + cols] - y[k]) : restY;
        crowd[k] = Gallery.clamp(1.25 - (a / restX) * 0.5 - (b / restY) * 0.5 + 0.55, 0, 1.4);
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    // Streets running across (rows), then down (columns); every sixth is a boulevard.
    for (let pass = 0; pass < 2; pass++) {
      const lines = pass === 0 ? rows : cols;
      for (let L = 0; L < lines; L++) {
        const red = pass === 1 && L === avenue;
        const big = L % 6 === 0;
        let sum = 0;
        const len = pass === 0 ? cols : rows;
        ctx.beginPath();
        for (let m = 0; m < len; m++) {
          const k = pass === 0 ? L * cols + m : m * cols + L;
          sum += crowd[k];
          if (m === 0) ctx.moveTo(x[k], y[k]); else ctx.lineTo(x[k], y[k]);
        }
        const bright = Gallery.clamp(sum / len, 0.15, 1);
        if (red) {
          ctx.strokeStyle = 'rgba(255, 36, 52,' + (0.7 + 0.3 * bright).toFixed(3) + ')';
          ctx.lineWidth = 3 * unit;
        } else {
          ctx.strokeStyle = 'rgba(240, 240, 244,' + ((big ? 0.55 : 0.26) * (0.45 + bright)).toFixed(3) + ')';
          ctx.lineWidth = (big ? 1.9 : 0.9) * unit;
        }
        ctx.stroke();
      }
    }
    // Lit windows at some crossings; a few are red.
    ctx.globalCompositeOperation = 'source-over';
    for (let k = 0; k < n; k++) {
      if (lit[k] === 0) continue;
      const i = k % cols;
      const tw = 0.7 + 0.3 * Math.sin(time * 0.8 + k);
      const isRed = (k * 7919) % 41 === 0 || i === avenue;
      ctx.fillStyle = isRed ? 'rgba(255, 70, 84,' + (lit[k] * tw).toFixed(3) + ')' : 'rgba(255, 255, 255,' + (lit[k] * tw * (0.5 + crowd[k] * 0.5)).toFixed(3) + ')';
      const s = (1.1 + 1.5 * lit[k]) * unit;
      ctx.fillRect(x[k] - s / 2, y[k] - s / 2, s, s);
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
