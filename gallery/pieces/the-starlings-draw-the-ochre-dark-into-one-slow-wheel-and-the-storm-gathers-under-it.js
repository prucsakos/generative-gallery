// The Starlings Draw the Ochre Dark into One Slow Wheel and the Storm Gathers Under It: a boids flocking simulation, read as a storm
// gathering, in warm earth tones. Boids is a model of flocking in which every bird follows three small rules about its near
// neighbours: steer away from any that is too close, match the heading of those around you, and drift toward their centre. No bird
// leads and nothing is drawn by hand, yet the flock moves as one body. Here a thousand birds wheel under a low umber sky. A faint
// pull toward a wandering centre gives the flock a ring to fly round, and as the storm gathers over a long minute the ring tightens
// and the turning quickens, so the loose scatter of birds closes into a dense, dark wheel, and then slackens and scatters again.
// Each bird is a small dart in sand, ochre or terracotta, leaving a short fading trail, against a sky that burns umber and ochre
// along the horizon under heavy cloud.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 9393;
  const BIRDS = 1000;
  const CYCLE = 240;
  const GATHER_SECONDS = 120; // one full gathering and release
  const FADE_SECONDS = 1.0;
  const RAMP = Gallery.createRamp([[96, 52, 34], [196, 98, 58], [226, 160, 84], [240, 214, 160]]);

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let px = null;
  let py = null;
  let vx = null;
  let vy = null;
  let tint = null;
  let head = null;
  let nextIn = null;
  let cols = 0;
  let rowsN = 0;
  let cell = 1;
  let backdrop = null;
  let trail = null;
  let trailCtx = null;
  let debt = 0;
  let phase = [0, 0, 0, 0];
  const BUCKETS = 6;

  // The pointer, mouse or finger, is a slow hand moving through the flock: birds near it are gently pushed aside, and the centre of
  // the wheel leans a little toward it. Both ease in when it arrives and ease out when it leaves.
  const pointer = { x: 0, y: 0, down: false, on: false, level: 0 };
  const canvasEl = document.querySelector('.piece-canvas');
  canvasEl.style.touchAction = 'none';
  function place(e) {
    const r = canvasEl.getBoundingClientRect();
    pointer.x = e.clientX - r.left;
    pointer.y = e.clientY - r.top;
    pointer.on = true;
  }
  canvasEl.addEventListener('pointermove', place);
  canvasEl.addEventListener('pointerdown', function (e) { place(e); pointer.down = true; });
  canvasEl.addEventListener('pointerup', function (e) {
    pointer.down = false;
    if (e.pointerType !== 'mouse') pointer.on = false;
  });
  canvasEl.addEventListener('pointercancel', function () { pointer.down = false; pointer.on = false; });
  canvasEl.addEventListener('pointerleave', function () { pointer.down = false; pointer.on = false; });

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    phase = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)];
    px = new Float32Array(BIRDS);
    py = new Float32Array(BIRDS);
    vx = new Float32Array(BIRDS);
    vy = new Float32Array(BIRDS);
    tint = new Uint8Array(BIRDS);
    for (let i = 0; i < BIRDS; i++) {
      px[i] = rng.range(0, w);
      py[i] = rng.range(0, h);
      const a = rng.range(0, TAU);
      const s = rng.range(40, 70) * unit;
      vx[i] = Math.cos(a) * s;
      vy[i] = Math.sin(a) * s;
      tint[i] = Math.min(BUCKETS - 1, Math.floor(rng.next() * BUCKETS));
    }
    cell = 50 * unit;
    cols = Math.ceil(w / cell) + 1;
    rowsN = Math.ceil(h / cell) + 1;
    head = new Int32Array(cols * rowsN);
    nextIn = new Int32Array(BIRDS);
    debt = 0;
    backdrop = Gallery.layer(ctx, function (c) {
      // A low, burning horizon under heavy cloud.
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#130a07');
      g.addColorStop(0.55, '#2a1710');
      g.addColorStop(0.85, '#6a3a1e');
      g.addColorStop(1, '#8a5226');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Cloud masses.
      for (let i = 0; i < 26; i++) {
        const x = rng.range(-0.05, 1.05) * w;
        const y = rng.range(0, 0.55) * h;
        const r = rng.range(0.12, 0.3) * Math.min(w, h) * 1.4;
        const rg = c.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, 'rgba(10, 5, 3, 0.35)');
        rg.addColorStop(1, 'rgba(10, 5, 3, 0)');
        c.fillStyle = rg;
        c.fillRect(x - r, y - r, r * 2, r * 2);
      }
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    trail = Gallery.layer(ctx, function () {});
    trailCtx = trail.getContext('2d');
    trailCtx.lineCap = 'round';
  }

  function centre(time, out) {
    out[0] = w * (0.5 + 0.12 * Math.sin(time * 0.045 + phase[0]));
    out[1] = h * (0.5 + 0.1 * Math.sin(time * 0.037 + phase[1]));
  }

  const ctr = [0, 0];

  function step(dt, time) {
    head.fill(-1);
    for (let i = 0; i < BIRDS; i++) {
      const cx = Math.min(cols - 1, Math.max(0, Math.floor(px[i] / cell)));
      const cy = Math.min(rowsN - 1, Math.max(0, Math.floor(py[i] / cell)));
      nextIn[i] = head[cy * cols + cx];
      head[cy * cols + cx] = i;
    }
    centre(time, ctr);
    pointer.level += ((pointer.on ? (pointer.down ? 1 : 0.65) : 0) - pointer.level) * Math.min(1, dt * 2.5);
    if (pointer.level > 0.01) {
      ctr[0] += (pointer.x - ctr[0]) * 0.14 * pointer.level;
      ctr[1] += (pointer.y - ctr[1]) * 0.14 * pointer.level;
    }
    const hand = 130 * unit;
    // The storm gathers and slackens over GATHER_SECONDS.
    const gather = 0.5 - 0.5 * Math.cos((time / GATHER_SECONDS) * TAU);
    const ringR = Math.min(w, h) * (0.44 - 0.26 * gather);
    const spin = (26 + 54 * gather) * unit;
    const sepR = 12 * unit;
    const nearR = 52 * unit;
    const maxS = (70 + 36 * gather) * unit;
    const minS = 32 * unit;
    for (let i = 0; i < BIRDS; i++) {
      const cx = Math.floor(px[i] / cell);
      const cy = Math.floor(py[i] / cell);
      let sx = 0, sy = 0, ax = 0, ay = 0, qx = 0, qy = 0, n = 0;
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        if (gy < 0 || gy >= rowsN) continue;
        for (let gx = cx - 1; gx <= cx + 1; gx++) {
          if (gx < 0 || gx >= cols) continue;
          for (let j = head[gy * cols + gx]; j !== -1; j = nextIn[j]) {
            if (j === i) continue;
            const dx = px[j] - px[i];
            const dy = py[j] - py[i];
            const d2 = dx * dx + dy * dy;
            if (d2 > nearR * nearR) continue;
            n++;
            ax += vx[j]; ay += vy[j];
            qx += dx; qy += dy;
            if (d2 < sepR * sepR && d2 > 0.01) { const d = Math.sqrt(d2); sx -= dx / d * (sepR - d) / sepR; sy -= dy / d * (sepR - d) / sepR; }
          }
        }
      }
      let fx = 0;
      let fy = 0;
      if (n > 0) {
        fx += (ax / n - vx[i]) * 0.8 + (qx / n) * 0.25;
        fy += (ay / n - vy[i]) * 0.8 + (qy / n) * 0.25;
      }
      fx += sx * 140 * unit;
      fy += sy * 140 * unit;
      // The ring: pulled toward the circle round the centre, and turned along it.
      const rx = px[i] - ctr[0];
      const ry = py[i] - ctr[1];
      const rd = Math.hypot(rx, ry) || 1;
      const radial = (ringR - rd) * (0.55 + 0.6 * gather);
      fx += (rx / rd) * radial;
      fy += (ry / rd) * radial;
      fx += (-ry / rd) * spin * 0.6;
      fy += (rx / rd) * spin * 0.6;
      if (pointer.level > 0.01) {
        const hx = px[i] - pointer.x;
        const hy = py[i] - pointer.y;
        const hd = Math.hypot(hx, hy);
        if (hd < hand) {
          const k = 1 - hd / hand;
          const push = k * k * 420 * unit * pointer.level / (hd || 1);
          fx += hx * push;
          fy += hy * push;
        }
      }
      vx[i] += fx * dt;
      vy[i] += fy * dt;
      const s = Math.hypot(vx[i], vy[i]) || 1;
      const c = Gallery.clamp(s, minS, maxS) / s;
      vx[i] *= c;
      vy[i] *= c;
    }
  }

  function draw(ctx, size, dt, time) {
    const d = Math.min(dt, 0.05);
    step(d, time);
    debt += d / FADE_SECONDS;
    if (debt >= 0.08) {
      trailCtx.globalCompositeOperation = 'source-over';
      trailCtx.fillStyle = 'rgba(0, 0, 0,' + (1 - Math.exp(-debt)).toFixed(3) + ')';
      trailCtx.fillRect(0, 0, w, h);
      debt = 0;
    }
    trailCtx.globalCompositeOperation = 'lighter';
    trailCtx.lineWidth = Math.max(0.8, unit);
    trailCtx.strokeStyle = 'rgba(214, 150, 84, 0.13)';
    trailCtx.beginPath();
    const darts = [];
    for (let b = 0; b < BUCKETS; b++) darts.push(new Path2D());
    for (let i = 0; i < BIRDS; i++) {
      const x0 = px[i];
      const y0 = py[i];
      px[i] = Gallery.clamp(px[i] + vx[i] * d, 1, w - 1);
      py[i] = Gallery.clamp(py[i] + vy[i] * d, 1, h - 1);
      trailCtx.moveTo(x0, y0);
      trailCtx.lineTo(px[i], py[i]);
      const a = Math.atan2(vy[i], vx[i]);
      const len = 5.2 * unit;
      const wid = len * 0.36;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const p = darts[tint[i]];
      p.moveTo(px[i] + ca * len, py[i] + sa * len);
      p.lineTo(px[i] - ca * len * 0.6 - sa * wid, py[i] - sa * len * 0.6 + ca * wid);
      p.lineTo(px[i] - ca * len * 0.6 + sa * wid, py[i] - sa * len * 0.6 - ca * wid);
      p.closePath();
    }
    trailCtx.stroke();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(trail, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'source-over';
    for (let b = 0; b < BUCKETS; b++) {
      const ci = Math.round((b / (BUCKETS - 1)) * 255) * 3;
      ctx.fillStyle = 'rgb(' + RAMP[ci] + ',' + RAMP[ci + 1] + ',' + RAMP[ci + 2] + ')';
      ctx.fill(darts[b]);
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
