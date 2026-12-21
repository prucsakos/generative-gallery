// The Flock Hangs Its Amber and Rose Curtains in the Dark and Lets Them Fade: a boids flocking simulation, read as the northern lights,
// in amber and rose fading into black. Boids is a model of flocking in which every bird follows three small rules about its
// near neighbours: steer away from any that is too close, match the heading of those around you, and drift toward their centre.
// No bird leads and nothing is drawn by hand, yet the flock moves as one body, swirling and splitting and joining again. Here
// seven hundred boids are also drawn gently toward a wavering band across the upper window, so the flock stays hung there like an
// aurora, and each leaves a trail that fades slowly to black behind it, with a faint ray falling beneath it, so the whole flock
// weaves a curtain of light. Boids low in the band burn amber and those above shade to rose. Below it a line of dark hills holds
// a little of the glow, and a few stars show above.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1212;
  const BOIDS = 700;
  const CYCLE = 250;
  const FADE_SECONDS = 2.2; // time for a trail to fade by a factor of e

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let px = null;
  let py = null;
  let vx = null;
  let vy = null;
  let tone = null;
  let backdrop = null;
  let hills = null;
  let trail = null;
  let trailCtx = null;
  let debt = 0;
  let phase = [0, 0];
  let head = null;
  let nextIn = null;
  let cols = 0;
  let rowsN = 0;
  let cell = 1;

  function bandY(x, time) {
    return h * (0.34 + 0.1 * Math.sin(x / w * TAU * 1.3 + time * 0.05 + phase[0]) + 0.05 * Math.sin(x / w * TAU * 3.1 - time * 0.08 + phase[1]));
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    phase = [rng.range(0, TAU), rng.range(0, TAU)];
    px = new Float32Array(BOIDS);
    py = new Float32Array(BOIDS);
    vx = new Float32Array(BOIDS);
    vy = new Float32Array(BOIDS);
    tone = new Float32Array(BOIDS);
    for (let i = 0; i < BOIDS; i++) {
      px[i] = rng.range(0, w);
      py[i] = bandY(px[i], 0) + rng.range(-0.08, 0.08) * h;
      const a = rng.range(0, TAU);
      const s = rng.range(30, 60) * unit;
      vx[i] = Math.cos(a) * s;
      vy[i] = Math.sin(a) * s;
      tone[i] = rng.next();
    }
    cell = 70 * unit;
    cols = Math.ceil(w / cell) + 1;
    rowsN = Math.ceil(h / cell) + 1;
    head = new Int32Array(cols * rowsN);
    nextIn = new Int32Array(BOIDS);
    debt = 0;
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#030204');
      g.addColorStop(0.8, '#0a0507');
      g.addColorStop(1, '#14080a');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        c.fillStyle = 'rgba(255, 226, 210,' + rng.range(0.1, 0.55) + ')';
        const s = rng.range(0.5, 1.3) * unit;
        c.fillRect(rng.next() * w, rng.next() * h * 0.7, s, s);
      }
    });
    hills = Gallery.layer(ctx, function (c) {
      const ph = rng.range(0, TAU);
      const g = c.createLinearGradient(0, h * 0.8, 0, h);
      g.addColorStop(0, 'rgba(120, 40, 60, 0.35)');
      g.addColorStop(1, 'rgba(0, 0, 0, 1)');
      c.fillStyle = '#020102';
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 4) c.lineTo(x, h * (0.9 - 0.04 * Math.sin(x / w * 4 + ph) - 0.02 * Math.sin(x / w * 11 + ph * 2)));
      c.lineTo(w, h);
      c.closePath();
      c.fill();
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    trail = Gallery.layer(ctx, function () {});
    trailCtx = trail.getContext('2d');
    trailCtx.lineCap = 'round';
  }

  function step(dt, time) {
    head.fill(-1);
    for (let i = 0; i < BOIDS; i++) {
      const cx = Math.min(cols - 1, Math.max(0, Math.floor(px[i] / cell)));
      const cy = Math.min(rowsN - 1, Math.max(0, Math.floor(py[i] / cell)));
      nextIn[i] = head[cy * cols + cx];
      head[cy * cols + cx] = i;
    }
    const sepR = 30 * unit;
    const nearR = 60 * unit;
    const maxS = 72 * unit;
    const minS = 28 * unit;
    for (let i = 0; i < BOIDS; i++) {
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
        fx += (ax / n - vx[i]) * 0.9 + (qx / n) * 0.05;
        fy += (ay / n - vy[i]) * 0.9 + (qy / n) * 0.05;
      }
      fx += sx * 240 * unit;
      fy += sy * 240 * unit;
      // Hung in a wavering band, with a slow wave pushing along it.
      fy += (bandY(px[i], time) - py[i]) * 0.55;
      fx += Math.sin(px[i] / w * TAU * 2 - time * 0.2 + phase[1]) * 14 * unit;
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

    // Fade the trails to black in whole steps, so their last levels go out too.
    debt += d / FADE_SECONDS;
    if (debt >= 0.08) {
      trailCtx.globalCompositeOperation = 'source-over';
      trailCtx.fillStyle = 'rgba(0, 0, 0,' + (1 - Math.exp(-debt)).toFixed(3) + ')';
      trailCtx.fillRect(0, 0, w, h);
      debt = 0;
    }
    trailCtx.globalCompositeOperation = 'lighter';
    trailCtx.lineWidth = Math.max(1, 1.3 * unit);
    for (let i = 0; i < BOIDS; i++) {
      const x0 = px[i];
      const y0 = py[i];
      px[i] += vx[i] * d;
      py[i] += vy[i] * d;
      if (px[i] < 0) { px[i] += w; continue; }
      if (px[i] >= w) { px[i] -= w; continue; }
      const k = Gallery.clamp((py[i] - bandY(px[i], time)) / (90 * unit) + 0.5 + (tone[i] - 0.5) * 0.4, 0, 1);
      const r = Math.round(Gallery.lerp(238, 255, k));
      const g = Math.round(Gallery.lerp(84, 170, k));
      const b = Math.round(Gallery.lerp(128, 60, k));
      trailCtx.strokeStyle = 'rgba(' + r + ',' + g + ',' + b + ',0.13)';
      trailCtx.beginPath();
      trailCtx.moveTo(x0, y0);
      trailCtx.lineTo(px[i], py[i]);
      trailCtx.stroke();
      // The faint ray beneath the boid.
      trailCtx.strokeStyle = 'rgba(' + r + ',' + g + ',' + b + ',0.02)';
      trailCtx.beginPath();
      trailCtx.moveTo(px[i], py[i]);
      trailCtx.lineTo(px[i], py[i] + 70 * unit);
      trailCtx.stroke();
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(trail, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(hills, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
