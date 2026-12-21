// The School Parts Round One Red Light in the Deep and Closes Again Behind It: a boids flocking simulation, read as the deep ocean, in off
// white and one vivid red on near black. Boids is a model of flocking in which every fish follows three small rules about its near
// neighbours: steer away from any that is too close, match the heading of those around you, and drift toward their centre. No fish
// leads and nothing is drawn by hand, yet the school moves as one body, rolling and splitting and joining again. Here nine hundred
// off-white fish make up the school, each drawn as a small dart, brighter and larger when it is near and dimmer when it is far, with a
// short fading trail behind it. One light, a single vivid red lure, drifts slowly through the dark on a long wandering path, and
// every fish gives way to it, so the school opens round the red light like water round a stone and closes again in its wake. A fine
// fall of marine snow sinks through the water, and pale shafts of light reach down from far above.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 2828;
  const FISH = 900;
  const CYCLE = 260;
  const FADE_SECONDS = 1.1;
  const SNOW = 70;
  const TAIL = 140; // positions kept for the red lure's trail

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let px = null;
  let py = null;
  let vx = null;
  let vy = null;
  let depth = null;
  let backdrop = null;
  let trail = null;
  let trailCtx = null;
  let debt = 0;
  let phase = [0, 0, 0, 0];
  let snow = [];
  let head = null;
  let nextIn = null;
  let cols = 0;
  let rowsN = 0;
  let cell = 1;
  let lure = [0, 0];
  let tail = [];

  function lurePath(time, out) {
    out[0] = w * (0.5 + 0.36 * Math.sin(time * 0.05 + phase[0]) + 0.06 * Math.sin(time * 0.13 + phase[1]));
    out[1] = h * (0.5 + 0.3 * Math.sin(time * 0.037 + phase[2]) + 0.05 * Math.sin(time * 0.11 + phase[3]));
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    phase = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)];
    px = new Float32Array(FISH);
    py = new Float32Array(FISH);
    vx = new Float32Array(FISH);
    vy = new Float32Array(FISH);
    depth = new Float32Array(FISH);
    for (let i = 0; i < FISH; i++) {
      px[i] = rng.range(0, w);
      py[i] = rng.range(0, h);
      const a = rng.range(0, TAU);
      const s = rng.range(40, 70) * unit;
      vx[i] = Math.cos(a) * s;
      vy[i] = Math.sin(a) * s;
      depth[i] = rng.next();
    }
    cell = 60 * unit;
    cols = Math.ceil(w / cell) + 1;
    rowsN = Math.ceil(h / cell) + 1;
    head = new Int32Array(cols * rowsN);
    nextIn = new Int32Array(FISH);
    debt = 0;
    tail = [];
    lurePath(0, lure);
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#07090d');
      g.addColorStop(0.55, '#040508');
      g.addColorStop(1, '#020203');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Pale shafts of light from far above.
      for (let i = 0; i < 5; i++) {
        const x0 = rng.range(0, 1.1) * w;
        const wd = rng.range(0.04, 0.1) * w;
        const g2 = c.createLinearGradient(x0, 0, x0 + h * 0.35, h);
        g2.addColorStop(0, 'rgba(230, 226, 216, 0.06)');
        g2.addColorStop(1, 'rgba(230, 226, 216, 0)');
        c.fillStyle = g2;
        c.beginPath();
        c.moveTo(x0, 0);
        c.lineTo(x0 + wd, 0);
        c.lineTo(x0 + wd + h * 0.35, h);
        c.lineTo(x0 + h * 0.35 - wd * 0.2, h);
        c.closePath();
        c.fill();
      }
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.6)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    trail = Gallery.layer(ctx, function () {});
    trailCtx = trail.getContext('2d');
    trailCtx.lineCap = 'round';
    snow = [];
    for (let k = 0; k < SNOW; k++) snow.push({ x: rng.range(0, w), y: rng.range(0, h), v: rng.range(4, 12), s: rng.range(0.5, 1.4), ph: rng.range(0, TAU) });
  }

  function step(dt, time) {
    head.fill(-1);
    for (let i = 0; i < FISH; i++) {
      const cx = Math.min(cols - 1, Math.max(0, Math.floor(px[i] / cell)));
      const cy = Math.min(rowsN - 1, Math.max(0, Math.floor(py[i] / cell)));
      nextIn[i] = head[cy * cols + cx];
      head[cy * cols + cx] = i;
    }
    const sepR = 13 * unit;
    const nearR = 56 * unit;
    const maxS = 82 * unit;
    const minS = 34 * unit;
    const fearR = 85 * unit;
    const margin = Math.min(w, h) * 0.08;
    for (let i = 0; i < FISH; i++) {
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
        fx += (ax / n - vx[i]) * 0.9 + (qx / n) * 0.5;
        fy += (ay / n - vy[i]) * 0.9 + (qy / n) * 0.5;
      }
      fx += sx * 150 * unit;
      fy += sy * 150 * unit;
      // Every fish gives way to the red light.
      const lx = px[i] - lure[0];
      const ly = py[i] - lure[1];
      const ld = Math.hypot(lx, ly) || 1;
      if (ld < fearR) {
        const k = 1 - ld / fearR;
        fx += (lx / ld) * k * k * 520 * unit;
        fy += (ly / ld) * k * k * 520 * unit;
      }
      if (px[i] < margin) fx += (margin - px[i]) * 1.8;
      if (px[i] > w - margin) fx -= (px[i] - (w - margin)) * 1.8;
      if (py[i] < margin) fy += (margin - py[i]) * 1.8;
      if (py[i] > h - margin) fy -= (py[i] - (h - margin)) * 1.8;
      // A faint pull toward the middle keeps the school from hugging the edges.
      fx += (w / 2 - px[i]) * 0.12;
      fy += (h / 2 - py[i]) * 0.12;
      // A slow current pushes the whole school round.
      fx += Math.sin(py[i] / h * TAU + time * 0.08 + phase[0]) * 10 * unit;
      fy += Math.cos(px[i] / w * TAU - time * 0.07 + phase[1]) * 8 * unit;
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
    lurePath(time, lure);
    step(d, time);
    tail.push(lure[0], lure[1]);
    if (tail.length > TAIL * 2) tail.splice(0, 2);

    debt += d / FADE_SECONDS;
    if (debt >= 0.08) {
      trailCtx.globalCompositeOperation = 'source-over';
      trailCtx.fillStyle = 'rgba(0, 0, 0,' + (1 - Math.exp(-debt)).toFixed(3) + ')';
      trailCtx.fillRect(0, 0, w, h);
      debt = 0;
    }
    trailCtx.globalCompositeOperation = 'lighter';
    trailCtx.lineWidth = Math.max(0.8, 1 * unit);
    trailCtx.strokeStyle = 'rgba(236, 232, 222, 0.16)';
    trailCtx.beginPath();
    const dart = new Path2D();
    const dartNear = new Path2D();
    for (let i = 0; i < FISH; i++) {
      const x0 = px[i];
      const y0 = py[i];
      px[i] += vx[i] * d;
      py[i] += vy[i] * d;
      px[i] = Gallery.clamp(px[i], 1, w - 1);
      py[i] = Gallery.clamp(py[i], 1, h - 1);
      trailCtx.moveTo(x0, y0);
      trailCtx.lineTo(px[i], py[i]);
      // The fish: a small dart pointing along its heading, larger when it is near.
      const a = Math.atan2(vy[i], vx[i]);
      const z = depth[i];
      const len = (3.2 + 4.2 * z) * unit;
      const wid = len * 0.34;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const p = z > 0.55 ? dartNear : dart;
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
    ctx.fillStyle = 'rgba(214, 210, 200, 0.42)';
    ctx.fill(dart);
    ctx.fillStyle = 'rgba(244, 240, 230, 0.85)';
    ctx.fill(dartNear);

    // Marine snow.
    ctx.fillStyle = 'rgba(226, 222, 212, 0.4)';
    ctx.beginPath();
    for (let k = 0; k < snow.length; k++) {
      const s = snow[k];
      s.y += s.v * d * unit;
      s.x += Math.sin(time * 0.25 + s.ph) * 3 * d * unit;
      if (s.y > h + 4) { s.y = -4; s.x = rng.range(0, w); }
      ctx.moveTo(s.x + s.s * unit, s.y);
      ctx.arc(s.x, s.y, s.s * unit, 0, TAU);
    }
    ctx.fill();

    // The red light, with its fading wake.
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const n = tail.length / 2;
    const chunks = 14;
    for (let q = 0; q < chunks; q++) {
      const from = Math.floor((q / chunks) * (n - 1));
      const to = Math.floor(((q + 1) / chunks) * (n - 1));
      if (to <= from) continue;
      ctx.beginPath();
      ctx.moveTo(tail[from * 2], tail[from * 2 + 1]);
      for (let m = from + 1; m <= to; m++) ctx.lineTo(tail[m * 2], tail[m * 2 + 1]);
      const f = (q + 1) / chunks;
      ctx.strokeStyle = 'rgba(255, 30, 46,' + (0.03 + 0.55 * f * f).toFixed(3) + ')';
      ctx.lineWidth = Math.max(0.8, (0.6 + 1.8 * f) * unit);
      ctx.stroke();
    }
    const pulse = 0.8 + 0.2 * Math.sin(time * 2.4);
    const r = 34 * unit * pulse;
    const g = ctx.createRadialGradient(lure[0], lure[1], 0, lure[0], lure[1], r);
    g.addColorStop(0, 'rgba(255, 50, 66, 0.9)');
    g.addColorStop(0.3, 'rgba(255, 30, 46, 0.35)');
    g.addColorStop(1, 'rgba(255, 20, 40, 0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(lure[0] - r, lure[1] - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ff4a5c';
    ctx.beginPath();
    ctx.arc(lure[0], lure[1], 3.4 * unit, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffc2c8';
    ctx.beginPath();
    ctx.arc(lure[0], lure[1], 1.4 * unit, 0, TAU);
    ctx.fill();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
