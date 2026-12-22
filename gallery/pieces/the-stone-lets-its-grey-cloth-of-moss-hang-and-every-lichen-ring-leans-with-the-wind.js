// The Stone Lets Its Grey Cloth of Moss Hang and Every Lichen Ring Leans With the Wind: a hanging cloth of points and springs that sways in a soft
// wind, read as moss and lichen on stone, in monochrome with fine grain. The cloth is a grid of points, each joined to its neighbours by springs
// that hold them a fixed distance apart (the stiff, simple kind used in Verlet physics: each point remembers where it was and is simply pushed on
// from there). Points along the top edge are pinned, so the cloth hangs from them; gravity pulls the rest down and a soft wind swings it. Each
// cell is shaded grey by how far the folds have squeezed or opened it, so the folds read as light and shadow on a mossy blanket. Every knot
// carries a lichen: a small rosette of pale rings that grows with the knot's size, and a few dark flecks of moss. Behind the cloth is a wall of
// weathered stone, drawn as blotches and cracks in grey.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 4747;
  const CYCLE = 300;
  const COLS = 36;
  const ROWS = 24;
  const PIN_EVERY = 2;
  const GRAVITY = 420;
  const DAMPING = 0.9965;
  const ITERATIONS = 6;
  const STEP = 1 / 60;
  const TONES = 16;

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
    const clothH = h * 0.8;
    restX = clothW / (COLS - 1);
    restY = clothH / (ROWS - 1);
    const left = (w - clothW) / 2;
    const top = h * 0.06;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        x[i] = ox[i] = left + c * restX;
        y[i] = oy[i] = top + r * restY;
        const m = rng.next();
        polyp[i] = m < 0.55 ? 0 : (1.2 + 3.4 * m * m * m) * unit; // only some knots carry a lichen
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
      c.fillStyle = '#161616';
      c.fillRect(0, 0, w, h);
      // Weathered stone: soft blotches, then fine cracks.
      const blots = Math.round(Gallery.clamp((w * h) / 2400, 120, 600));
      for (let i = 0; i < blots; i++) {
        const bx = rng.range(0, w);
        const by = rng.range(0, h);
        const r = rng.range(20, 90) * unit;
        const g = c.createRadialGradient(bx, by, 0, bx, by, r);
        const v = rng.next() < 0.5 ? 255 : 0;
        g.addColorStop(0, 'rgba(' + v + ',' + v + ',' + v + ',' + rng.range(0.025, 0.07).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(' + v + ',' + v + ',' + v + ',0)');
        c.fillStyle = g;
        c.fillRect(bx - r, by - r, r * 2, r * 2);
      }
      c.lineCap = 'round';
      c.strokeStyle = 'rgba(0, 0, 0, 0.5)';
      for (let k = 0; k < 14; k++) {
        let cx = rng.range(0, w);
        let cy = rng.range(0, h);
        let ang = rng.range(0, TAU);
        c.lineWidth = rng.range(0.8, 1.8) * unit;
        c.beginPath();
        c.moveTo(cx, cy);
        for (let s = 0; s < 18; s++) {
          ang += rng.range(-0.6, 0.6);
          cx += Math.cos(ang) * 14 * unit;
          cy += Math.sin(ang) * 14 * unit;
          c.lineTo(cx, cy);
        }
        c.stroke();
      }
    });
    front = Gallery.layer(ctx, function (c) {
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.42, Math.hypot(w, h) * 0.62, 'rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.62)', w, h);
      Gallery.scatterGrain(c, rng, w, h, { divisor: 14, min: 9000, max: 70000, light: '255, 255, 255', lightAlpha: [0.03, 0.1], dark: '0, 0, 0', darkAlpha: [0.1, 0.24] });
    });
  }

  // A soft wind: a small steady push, with slow gusts that differ from place to place.
  function wind(px, py, t) {
    return 0.08 + 0.4 * Math.sin(t * 0.36 + py * 0.004 + px * 0.002) + 0.3 * Math.sin(t * 0.17 + px * 0.005 - py * 0.002 + 1.3);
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
    // The cloth, in grey cells: a cell squeezed sideways is shadow, one opened out is light, as if lit from the left.
    const cells = [];
    for (let k = 0; k < TONES; k++) cells.push(new Path2D());
    for (let r = 0; r + 1 < ROWS; r++) {
      for (let c = 0; c + 1 < COLS; c++) {
        const a = r * COLS + c;
        const b = a + 1;
        const d = a + COLS;
        const e = d + 1;
        const width = ((x[b] - x[a]) + (x[e] - x[d])) / (2 * restX);
        const lean = ((y[b] - y[a]) + (y[e] - y[d])) / restX; // the cell's top edge tilts toward the light or away
        const f = Gallery.clamp(0.5 + (width - 1) * 0.7 - lean * 0.45 + 0.06 * (c / COLS - 0.5), 0, 0.999);
        const p = cells[Math.floor(f * TONES)];
        p.moveTo(x[a], y[a]);
        p.lineTo(x[b], y[b]);
        p.lineTo(x[e], y[e]);
        p.lineTo(x[d], y[d]);
        p.closePath();
      }
    }
    for (let k = 0; k < TONES; k++) {
      const v = Math.round(40 + (k / (TONES - 1)) * 100);
      ctx.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.92)';
      ctx.fill(cells[k]);
    }
    // The threads of the weave, very fine.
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
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.lineWidth = Math.max(0.7, 0.8 * unit);
    ctx.stroke(lines);
    // Lichen rosettes: two or three pale rings at each chosen knot; and dark flecks of moss beside them.
    const ringsA = new Path2D();
    const ringsB = new Path2D();
    const moss = new Path2D();
    for (let i = 0; i < x.length; i++) {
      const s = polyp[i];
      if (s === 0) continue;
      ringsA.moveTo(x[i] + s, y[i]);
      ringsA.arc(x[i], y[i], s, 0, TAU);
      ringsB.moveTo(x[i] + s * 1.7, y[i]);
      ringsB.arc(x[i], y[i], s * 1.7, 0, TAU);
      if (s > 2.6 * unit) {
        ringsB.moveTo(x[i] + s * 2.5, y[i]);
        ringsB.arc(x[i], y[i], s * 2.5, 0, TAU);
      }
      const q = s * 0.9;
      moss.moveTo(x[i] + q * 3 + 1, y[i] + q * 1.6);
      moss.arc(x[i] + q * 3, y[i] + q * 1.6, Math.max(0.8, q * 0.5), 0, TAU);
      moss.moveTo(x[i] - q * 2.2 + 1, y[i] + q * 2.6);
      moss.arc(x[i] - q * 2.2, y[i] + q * 2.6, Math.max(0.7, q * 0.4), 0, TAU);
    }
    ctx.fillStyle = 'rgba(8, 8, 8, 0.8)';
    ctx.fill(moss);
    ctx.lineWidth = Math.max(0.8, 1 * unit);
    ctx.strokeStyle = 'rgba(214, 214, 206, 0.55)';
    ctx.stroke(ringsB);
    ctx.strokeStyle = 'rgba(240, 240, 232, 0.8)';
    ctx.stroke(ringsA);
    ctx.fillStyle = 'rgba(244, 244, 236, 0.9)';
    for (let c = 0; c < COLS; c++) {
      if (!pinned[c]) continue;
      ctx.beginPath(); ctx.arc(x[c], y[c], 2.2 * unit, 0, TAU); ctx.fill();
    }
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
