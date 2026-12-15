// The Snow Lays Amber Contours Over a Rose Dusk Above the Pass: wave interference from several moving
// sources, read as snow falling on a mountain pass, in amber and rose fading into black. Five sources
// drift on slow paths and each sends out long circular waves. At every point of the sky the waves are
// added, and the sum is drawn as contour lines, the lines along which the sum has the same value, like
// the height lines of a map, over a soft glow of its crests. As the sources move the contours slide,
// split and join. The light is amber low at the horizon, rose above it, and fades into black toward the
// top of the window. Two ranges of black ridges close in a pass below, and snow falls slowly over it all.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 9191;
  const SOURCES = 5;
  const GRID_LONG = 340;
  const LEVELS = 1.25; // contour lines per unit of the summed field
  const FLAKES = 240;
  const HORIZON = 0.8; // share of the height where the light is strongest

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let gw = 0;
  let gh = 0;
  let unit = 1;
  let sky = null;
  let sctx = null;
  let image = null;
  let pixels = null;
  let sources = [];
  let ridges = null;
  let flakes = [];

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function ridge(c, base, height, rough, fill, rim) {
    const p1 = rng.range(0, TAU);
    const p2 = rng.range(0, TAU);
    const pts = [];
    for (let px = 0; px <= w; px += 6) {
      const u = px / w;
      const pass = 0.3 + 0.7 * Math.pow(Math.abs(u - 0.5) * 2, 1.3); // low at the middle
      const wob = 0.6 * Math.sin(u * 7 + p1) + 0.3 * Math.sin(u * 17 + p2) + 0.12 * Math.sin(u * 43 + p1 * 2);
      pts.push([px, base - height * pass * (0.7 + rough * wob)]);
    }
    c.beginPath();
    c.moveTo(0, h);
    for (const p of pts) c.lineTo(p[0], p[1]);
    c.lineTo(w, h);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    // A thin rose rim of snow light along the crest.
    c.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) c.moveTo(pts[i][0], pts[i][1]);
      else c.lineTo(pts[i][0], pts[i][1]);
    }
    c.strokeStyle = rim;
    c.lineWidth = Math.max(1, unit);
    c.stroke();
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const long = Math.max(w, h);
    gw = Math.round((w / long) * GRID_LONG);
    gh = Math.round((h / long) * GRID_LONG);
    sky = document.createElement('canvas');
    sky.width = gw;
    sky.height = gh;
    sctx = sky.getContext('2d');
    image = sctx.createImageData(gw, gh);
    pixels = new Uint32Array(image.data.buffer);

    sources = [];
    for (let i = 0; i < SOURCES; i++) {
      sources.push({
        hx: gw * rng.range(0.1, 0.9),
        hy: gh * rng.range(0.15, 0.8),
        ax: gw * rng.range(0.12, 0.3),
        ay: gh * rng.range(0.1, 0.25),
        fx: rng.range(0.008, 0.02),
        fy: rng.range(0.008, 0.02),
        px: rng.range(0, TAU),
        py: rng.range(0, TAU),
        k: rng.range(0.07, 0.12), // wave number, radians per cell: long waves
        w: rng.range(0.6, 1.2),
        ph: rng.range(0, TAU),
      });
    }

    ridges = layer(ctx, function (c) {
      ridge(c, h * 0.8, h * 0.28, 0.5, 'rgba(14, 8, 12, 0.96)', 'rgba(232, 120, 120, 0.35)');
      ridge(c, h * 0.92, h * 0.28, 0.45, 'rgba(6, 3, 6, 0.98)', 'rgba(236, 160, 100, 0.25)');
      ridge(c, h * 1.04, h * 0.24, 0.4, 'rgb(2, 1, 3)', 'rgba(0,0,0,0)');
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(2, 1, 3, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });

    flakes = [];
    for (let i = 0; i < FLAKES; i++) flakes.push({ x: rng.next() * w, y: rng.next() * h, d: rng.next(), ph: rng.range(0, TAU) });
  }

  function drawSky(time) {
    const n = sources.length;
    const sx = new Float32Array(n);
    const sy = new Float32Array(n);
    const sp = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const s = sources[i];
      sx[i] = s.hx + s.ax * Math.sin(time * s.fx * TAU + s.px);
      sy[i] = s.hy + s.ay * Math.sin(time * s.fy * TAU * 1.3 + s.py);
      sp[i] = time * s.w * 0.7 + s.ph;
    }
    const hz = HORIZON * gh;
    for (let y = 0; y < gh; y++) {
      const row = y * gw;
      // Light is strongest at the horizon, and fades into black toward the top.
      const up = clamp((hz - y) / hz, 0, 1);
      const fade = y > hz ? 1 : Math.pow(1 - up, 1.5) * 0.95 + 0.05;
      const warm = clamp(1 - up * 1.3, 0, 1); // 1 amber at the horizon, 0 rose higher up
      const r0 = 236 + 19 * warm;
      const g0 = 96 + 78 * warm;
      const b0 = 120 - 54 * warm;
      for (let x = 0; x < gw; x++) {
        let v = 0;
        for (let i = 0; i < n; i++) {
          const dx = x - sx[i];
          const dy = y - sy[i];
          v += Math.cos(sources[i].k * Math.sqrt(dx * dx + dy * dy) - sp[i]);
        }
        v /= n;
        const phase = v * LEVELS * n * 0.5;
        const f = phase - Math.floor(phase);
        const m = Math.abs(f - 0.5) * 2; // 0 on a contour line
        const line = Math.exp(-m * m * 70);
        const glow = 0.5 + 0.5 * v;
        const k = clamp((line * 0.85 + glow * glow * 0.3) * fade, 0, 1);
        pixels[row + x] = 0xff000000 |
          ((clamp((b0 * k) | 0, 0, 255)) << 16) |
          ((clamp((g0 * k) | 0, 0, 255)) << 8) |
          clamp((r0 * k) | 0, 0, 255);
      }
    }
    sctx.putImageData(image, 0, 0);
  }

  function drawSnow(ctx, dt, time) {
    ctx.fillStyle = 'rgb(255, 226, 214)';
    for (const f of flakes) {
      f.y += (12 + 24 * f.d) * dt;
      f.x += Math.sin(time * 0.5 + f.ph) * 8 * dt + 3 * dt;
      if (f.y > h + 4) {
        f.y = -4;
        f.x = rng.next() * w;
      }
      if (f.x > w + 4) f.x = -4;
      ctx.globalAlpha = 0.25 + 0.5 * f.d;
      ctx.beginPath();
      ctx.arc(f.x, f.y, (0.7 + 1.5 * f.d) * unit, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    drawSky(time);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sky, 0, 0, size.width, size.height);
    ctx.drawImage(ridges, 0, 0, size.width, size.height);
    drawSnow(ctx, Math.min(dt, 0.05), time);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
