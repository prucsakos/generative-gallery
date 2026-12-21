// The Storm Gathers Behind the Charcoal Cloth and Silver Runs Along Its Teal Folds: a hanging cloth of points and springs that
// sways in a soft wind, read as a storm gathering, in charcoal with teal and pale silver. The cloth is a grid of points joined
// by springs, pinned along a rail at the top, cut wider than the rail so that it gathers into pleats, and let fall under
// gravity. Each frame every point moves on from where it was, the wind pushes it sideways, and the springs pull it back toward
// the length they started with, so the whole sheet drapes and billows as one soft body. Each small panel of the cloth is shaded
// by how it faces the light, from charcoal in the hollows of the folds, through teal, to pale silver along the ridges that catch
// the light, like satin. The wind begins as hardly a breath and builds through the piece, with gusts rolling through it, while
// a dark cloud mass gathers behind the cloth, with now and then a faint flicker of sheet lightning in it.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3131;
  const COLS = 40;
  const ROWS = 26;
  const ITERATIONS = 5;
  const CYCLE = 210;
  const SHADES = 16;
  const PLEAT = 0.8; // the rail is this much as wide as the cloth, so the cloth gathers into pleats

  // From the hollows of the folds to the ridges that catch the light: charcoal, deep teal, teal, pale teal, silver.
  const RAMP = Gallery.createRamp([
    [16, 20, 25],
    [26, 44, 52],
    [38, 104, 114],
    [138, 186, 192],
    [228, 236, 240],
  ]);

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
  let flashes = [];

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    short = Math.min(w, h);
    unit = Math.max(0.8, short / 800);
    phase = rng.range(0, TAU);
    n = COLS * ROWS;
    px = new Float32Array(n);
    py = new Float32Array(n);
    ox = new Float32Array(n);
    oy = new Float32Array(n);
    pinned = new Uint8Array(n);
    pinX = new Float32Array(COLS);
    pinY = new Float32Array(COLS);
    const clothW = Math.min(w * 0.94, h * 1.9);
    const clothH = h * 0.7;
    cellW = clothW / (COLS - 1);
    cellH = clothH / (ROWS - 1);
    const left = (w - clothW) / 2;
    const railLeft = (w - clothW * PLEAT) / 2;
    const top = h * 0.12;
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const k = j * COLS + i;
        px[k] = ox[k] = left + i * cellW;
        py[k] = oy[k] = top + j * cellH;
      }
    }
    for (let i = 0; i < COLS; i++) {
      pinX[i] = railLeft + i * cellW * PLEAT;
      pinY[i] = top;
      if (i % 3 === 0 || i === COLS - 1) pinned[i] = 1;
    }
    // Moments of sheet lightning, at fixed times through the piece, later ones more often.
    flashes = [];
    let tf = 70;
    while (tf < CYCLE + 20) { flashes.push(tf); tf += rng.range(14, 30) * (1 - 0.35 * (tf / CYCLE)); }

    sky = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0a0f13');
      g.addColorStop(0.65, '#10171c');
      g.addColorStop(1, '#141d22');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // A cold teal glow low on the horizon.
      const r = c.createRadialGradient(w * 0.5, h * 1.05, 0, w * 0.5, h * 1.05, Math.max(w, h) * 0.75);
      r.addColorStop(0, 'rgba(40, 112, 120, 0.3)');
      r.addColorStop(1, 'rgba(40, 112, 120, 0)');
      c.fillStyle = r;
      c.fillRect(0, 0, w, h);
    });
    cloud = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h * 0.75);
      g.addColorStop(0, 'rgba(58, 74, 84, 0.9)');
      g.addColorStop(0.6, 'rgba(40, 54, 62, 0.45)');
      g.addColorStop(1, 'rgba(30, 40, 46, 0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h * 0.75);
      for (let i = 0; i < 20; i++) {
        const x = rng.range(-0.05, 1.05) * w;
        const y = rng.range(0.04, 0.46) * h;
        const r = rng.range(0.1, 0.26) * short;
        const rg = c.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, 'rgba(84, 108, 118, 0.3)');
        rg.addColorStop(1, 'rgba(84, 108, 118, 0)');
        c.fillStyle = rg;
        c.beginPath();
        c.arc(x, y, r, 0, TAU);
        c.fill();
      }
      const v = c.createRadialGradient(w / 2, h / 2, short * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function simulate(step, time, wind) {
    const g = 1.15 * short;
    const damp = 0.992;
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const k = j * COLS + i;
        if (pinned[k]) continue;
        const x = px[k];
        const y = py[k];
        const vx = (x - ox[k]) * damp;
        const vy = (y - oy[k]) * damp;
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
    const f = diff / sum;
    px[a] += dx * f * wa;
    py[a] += dy * f * wa;
    px[b] -= dx * f * wb;
    py[b] -= dy * f * wb;
  }

  // The brightness of a sheet of lightning at a time: a quick rise and a slower fall, twice in a row.
  function flashAt(time) {
    let f = 0;
    for (let k = 0; k < flashes.length; k++) {
      const d = time - flashes[k];
      if (d < 0 || d > 1.6) continue;
      f = Math.max(f, Math.exp(-d * 4) * (0.6 + 0.4 * Math.sin(d * 22)));
    }
    return f;
  }

  function draw(ctx, size, dt, time) {
    const k = Math.min(1, time / (CYCLE - 40));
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
    const flash = flashAt(time) * (0.4 + 0.6 * ease);
    if (flash > 0.01) {
      ctx.fillStyle = 'rgba(176, 214, 222,' + (0.16 * flash).toFixed(3) + ')';
      ctx.fillRect(0, 0, w, h * 0.62);
    }

    const buckets = new Array(SHADES);
    const shadow = new Path2D();
    const rest = cellW * cellH;
    for (let j = 0; j < ROWS - 1; j++) {
      for (let i = 0; i < COLS - 1; i++) {
        const a = j * COLS + i;
        const b = a + 1;
        const c = a + COLS + 1;
        const d = a + COLS;
        const cross = (px[c] - px[a]) * (py[d] - py[b]) - (py[c] - py[a]) * (px[d] - px[b]);
        const ratio = Math.min(1.1, Math.abs(cross) * 0.5 / rest);
        const lift = ((py[d] - py[a]) + (py[c] - py[b])) / (2 * cellH);
        const tilt = ((px[b] - px[a]) + (px[c] - px[d])) / (2 * cellW);
        // A light from the upper left, picking out the ridges: panels that face it are bright, the hollows fall to charcoal.
        const stripe = (Math.floor(i / 4) % 2) * 0.05; // faint bands of weave across the cloth
        let shade = 0.2 + 0.3 * ratio - 0.08 * (1 - Math.min(1, lift)) + 0.62 * (tilt - 0.86) + stripe;
        shade = shade < 0 ? 0 : shade > 1 ? 1 : shade;
        const sb = Math.min(SHADES - 1, Math.floor(shade * SHADES));
        let p = buckets[sb];
        if (!p) p = buckets[sb] = new Path2D();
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
    ctx.save();
    ctx.translate(16 * unit, 20 * unit);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fill(shadow);
    ctx.restore();
    for (let sb = 0; sb < SHADES; sb++) {
      if (!buckets[sb]) continue;
      const idx = Math.round((sb + 0.5) / SHADES * 255);
      const style = 'rgb(' + RAMP[idx * 3] + ', ' + RAMP[idx * 3 + 1] + ', ' + RAMP[idx * 3 + 2] + ')';
      ctx.fillStyle = style;
      ctx.strokeStyle = style; // a hairline in the same colour closes the seams between panels
      ctx.lineWidth = 0.8;
      ctx.fill(buckets[sb]);
      ctx.stroke(buckets[sb]);
    }

    // The rail and its pins, in pale silver.
    ctx.strokeStyle = 'rgba(200, 214, 220, 0.6)';
    ctx.lineWidth = Math.max(1.5, 2.2 * unit);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pinX[0] - 22 * unit, pinY[0] - 4 * unit);
    ctx.lineTo(pinX[COLS - 1] + 22 * unit, pinY[0] - 4 * unit);
    ctx.stroke();
    ctx.fillStyle = 'rgba(220, 232, 236, 0.85)';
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
