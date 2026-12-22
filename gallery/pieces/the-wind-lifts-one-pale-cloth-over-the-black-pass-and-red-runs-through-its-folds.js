// The Wind Lifts One Pale Cloth Over the Black Pass and Red Runs Through Its Folds: a hanging cloth of points and springs that sways in a soft
// wind, read as snow falling on a mountain pass, in off white and one vivid red on near black. The cloth is a grid of points, each joined to its
// neighbours by springs that hold them a fixed distance apart (the stiff, simple kind used in Verlet physics: each point remembers where it was
// and is simply pushed on from there). Some points along the top edge are pinned, so the cloth hangs from them in soft swags; gravity pulls the
// rest down, and a wind that rises and falls, and differs from place to place, pushes it sideways. Every quad of the cloth is shaded by how much
// it is squeezed: where the wind bunches it into a fold it goes dark, where it is stretched flat it is pale. One band of the cloth is red.
// Behind it, thin lines draw the ridges of a pass, and the snow falls past, blown by the same wind.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 4545;
  const CYCLE = 280;
  const COLS = 46;
  const ROWS = 30;
  const PIN_EVERY = 4; // every fourth point along the top edge is pinned
  const RED_ROWS = [12, 13]; // the quads in these rows are red
  const GRAVITY = 520;
  const DAMPING = 0.9965;
  const ITERATIONS = 6;
  const STEP = 1 / 60;
  const FLAKES = 190;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  let rng = Gallery.createRandom(seed);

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
  let restX = 0;
  let restY = 0;
  let clock = 0;
  let carry = 0;
  let snow = [];
  let back = null;
  let front = null;

  function ridgeLine(c, base, amp, shift, alpha) {
    c.strokeStyle = 'rgba(232, 228, 216,' + alpha + ')';
    c.lineWidth = Math.max(1, unit);
    c.beginPath();
    for (let px = 0; px <= w; px += 4) {
      const u = px / w;
      const e = Math.abs(u - 0.5) * 2;
      const py = h * (base - amp * Math.pow(e, 1.1)) - h * amp * 0.12 * Math.sin(u * 15 + shift) - h * amp * 0.05 * Math.sin(u * 39 + shift * 1.7) - h * amp * 0.022 * Math.sin(u * 93 + shift * 2.9);
      if (px === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.stroke();
  }

  function setup(ctx, size) {
    rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const count = COLS * ROWS;
    x = new Float32Array(count);
    y = new Float32Array(count);
    ox = new Float32Array(count);
    oy = new Float32Array(count);
    pinned = new Uint8Array(count);
    pinX = new Float32Array(count);
    pinY = new Float32Array(count);
    const clothW = w * 0.84;
    const clothH = h * 0.8;
    restX = clothW / (COLS - 1);
    restY = clothH / (ROWS - 1);
    const left = (w - clothW) / 2;
    const top = h * 0.07;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        x[i] = ox[i] = left + c * restX;
        y[i] = oy[i] = top + r * restY * 0.78;
        if (r === 0 && (c % PIN_EVERY === 0 || c === COLS - 1)) {
          pinned[i] = 1;
          pinX[i] = x[i];
          pinY[i] = y[i] - 0;
        }
      }
    }
    clock = 0;
    carry = 0;
    snow = [];
    for (let i = 0; i < FLAKES; i++) {
      const depth = rng.next();
      snow.push({ x: rng.range(0, w), y: rng.range(0, h), v: (14 + 38 * depth) * unit, r: (0.7 + 1.5 * depth) * unit, a: 0.3 + 0.6 * depth, ph: rng.range(0, TAU), front: depth > 0.55 });
    }
    back = Gallery.layer(ctx, function (c) {
      c.fillStyle = '#060606';
      c.fillRect(0, 0, w, h);
      const g = c.createRadialGradient(w / 2, h * 0.7, 0, w / 2, h * 0.7, h * 0.8);
      g.addColorStop(0, 'rgba(60, 58, 54, 0.4)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      ridgeLine(c, 0.64, 0.3, 1.2, 0.2);
      ridgeLine(c, 0.78, 0.3, 4.0, 0.15);
      ridgeLine(c, 0.92, 0.26, 2.4, 0.1);
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const r = Gallery.createRandom(seed + 6);
      const k = Math.round(Gallery.clamp((w * h) / 22, 7000, 50000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = r.next() < 0.5 ? 'rgba(244, 240, 228,' + r.range(0.02, 0.06) + ')' : 'rgba(0, 0, 0,' + r.range(0.1, 0.2) + ')';
        c.fillRect(r.next() * w, r.next() * h, 1, 1);
      }
    });
  }

  // A soft wind: a steady push, with slow gusts that differ from place to place.
  function wind(px, py, t) {
    return 0.05 + 0.6 * Math.sin(t * 0.45 + py * 0.004 + px * 0.0025) + 0.35 * Math.sin(t * 0.21 + px * 0.006 - py * 0.002 + 1.7);
  }

  function step() {
    const t = clock;
    const ax = 400 * unit;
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
          if (r + 1 < ROWS) pull(i, i + COLS, restY * 0.78);
        }
      }
      for (let i = 0; i < COLS; i++) {
        if (pinned[i]) { x[i] = pinX[i]; y[i] = pinY[i]; }
      }
    }
    clock += STEP;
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

  function draw(ctx, size, dt, time) {
    carry += Math.min(dt, 0.05);
    while (carry >= STEP) { step(); carry -= STEP; }
    for (let i = 0; i < snow.length; i++) {
      const f = snow[i];
      const d = Math.min(dt, 0.05);
      f.y += f.v * d;
      f.x += (wind(f.x, f.y, time) * 34 * unit + Math.sin(time * 0.8 + f.ph) * 10 * unit) * d * (f.r / (2 * unit) + 0.3);
      if (f.y > h + 6) { f.y = -6; f.x = rng.next() * w; }
      if (f.x < -10) f.x += w + 20; else if (f.x > w + 10) f.x -= w + 20;
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    for (let i = 0; i < snow.length; i++) {
      const f = snow[i];
      if (f.front) continue;
      ctx.fillStyle = 'rgba(240, 236, 224,' + f.a * 0.8 + ')';
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.fill();
    }
    // The cloth: each quad shaded by how squeezed it is.
    const restArea = restX * restY * 0.78;
    for (let r = 0; r < ROWS - 1; r++) {
      const red = RED_ROWS.indexOf(r) >= 0;
      for (let c = 0; c < COLS - 1; c++) {
        const a = r * COLS + c;
        const b = a + 1;
        const d = a + COLS;
        const e = d + 1;
        const area = Math.abs((x[b] - x[a]) * (y[d] - y[a]) - (x[d] - x[a]) * (y[b] - y[a]));
        const squeeze = Gallery.clamp(area / restArea, 0.2, 1.4);
        // Squeezed quads go dark; a light from the left also brightens quads whose top edge tilts up to the right.
        const tilt = (y[a] - y[b]) / restX;
        const shade = Gallery.clamp(0.3 + 0.7 * Math.min(1, squeeze) + tilt * 0.5, 0.2, 1);
        if (red) {
          const k = 0.45 + 0.55 * shade;
          ctx.fillStyle = 'rgb(' + Math.round(230 * k) + ',' + Math.round(14 * k) + ',' + Math.round(30 * k) + ')';
        } else {
          const v = Math.round(238 * shade);
          ctx.fillStyle = 'rgb(' + v + ',' + Math.round(v * 0.975) + ',' + Math.round(v * 0.93) + ')';
        }
        ctx.beginPath();
        ctx.moveTo(x[a], y[a]);
        ctx.lineTo(x[b], y[b]);
        ctx.lineTo(x[e], y[e]);
        ctx.lineTo(x[d], y[d]);
        ctx.closePath();
        ctx.fill();
      }
    }
    // Fine threads over the cloth: every other row and column.
    ctx.strokeStyle = 'rgba(8, 8, 8, 0.2)';
    ctx.lineWidth = Math.max(0.6, 0.7 * unit);
    ctx.beginPath();
    for (let r = 0; r < ROWS; r += 2) {
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        if (c === 0) ctx.moveTo(x[i], y[i]); else ctx.lineTo(x[i], y[i]);
      }
    }
    for (let c = 0; c < COLS; c += 2) {
      for (let r = 0; r < ROWS; r++) {
        const i = r * COLS + c;
        if (r === 0) ctx.moveTo(x[i], y[i]); else ctx.lineTo(x[i], y[i]);
      }
    }
    ctx.stroke();
    // The pins: small bright points along the top.
    ctx.fillStyle = 'rgba(244, 240, 228, 0.9)';
    for (let c = 0; c < COLS; c++) {
      if (!pinned[c]) continue;
      ctx.beginPath(); ctx.arc(x[c], y[c], 2.2 * unit, 0, TAU); ctx.fill();
    }
    for (let i = 0; i < snow.length; i++) {
      const f = snow[i];
      if (!f.front) continue;
      ctx.fillStyle = 'rgba(248, 244, 232,' + f.a + ')';
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.fill();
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
