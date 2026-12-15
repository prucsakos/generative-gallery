// The Neon Chart Plots One Wandering Star at a Time in the Black: a strange attractor drawn point by
// point, read as an old star chart, in neon colours on near black. Each new point follows from the
// last by x' = sin(a y) + c cos(a x), y' = sin(b x) + d cos(b y), so the sequence wanders for ever
// without repeating, and thousands of points are plotted every frame as tiny stars. Where the points
// keep returning, the stars pile up and burn bright, so the attractor builds as drifting filaments of
// light; the four constants drift very slowly, so the figure turns like a sky seen over a long night.
// A star chart is drawn round it: a ring of degrees with numbered ticks, an inner ring, a faint cross
// of axes and a scatter of four-pointed fixed stars that breathe. Each point is tinted by how fast it
// was moving, from cyan through violet to magenta, rose and amber.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 4417;
  const POINTS_PER_FRAME = 9000;
  const FADE = 0.012; // share of the plotted light that fades each frame
  const HUES = [186, 232, 276, 322, 350, 36]; // cyan, blue, violet, magenta, rose, amber
  const EXTENT = 2.1; // how far the figure reaches from the middle
  const FIXED_STARS = 46;

  // Add ?seed=<number> to the URL for a different chart.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let trail = null;
  let trailCtx = null;
  let frame = null;
  let stars = [];
  let x = 0.1;
  let y = 0.1;
  let time = 0;
  let fadeDebt = 0;
  let unit = 1;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function constants(t) {
    return {
      a: -1.4 + 0.12 * Math.sin(t * 0.031),
      b: 1.6 + 0.09 * Math.sin(t * 0.023 + 1),
      c: 1.0 + 0.07 * Math.sin(t * 0.017 + 2),
      d: 0.7 + 0.11 * Math.sin(t * 0.027 + 4),
    };
  }

  function setup(ctx, size) {
    const w = size.width;
    const h = size.height;
    unit = Math.min(w, h) / 800;
    const rng = Gallery.createRandom(seed);
    trail = document.createElement('canvas');
    trail.width = ctx.canvas.width;
    trail.height = ctx.canvas.height;
    trailCtx = trail.getContext('2d');
    trailCtx.setTransform(ctx.getTransform());
    time = 0;
    x = 0.1;
    y = 0.1;

    stars = [];
    for (let i = 0; i < FIXED_STARS; i++) {
      stars.push({ x: rng.range(0.04, 0.96) * w, y: rng.range(0.05, 0.95) * h, r: rng.range(2, 6.5) * unit, tw: rng.range(0, TAU) });
    }

    const cx = w / 2;
    const cy = h / 2;
    const rx = w * 0.47;
    const ry = h * 0.46;
    frame = layer(ctx, function (c) {
      const bg = c.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(w, h) * 0.55);
      bg.addColorStop(0, '#0a0916');
      bg.addColorStop(1, '#030308');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      c.strokeStyle = 'rgba(150, 200, 255, 0.5)';
      c.lineWidth = Math.max(1, unit);
      c.beginPath();
      c.ellipse(cx, cy, rx, ry, 0, 0, TAU);
      c.moveTo(cx + rx * 0.93, cy);
      c.ellipse(cx, cy, rx * 0.93, ry * 0.93, 0, 0, TAU);
      c.stroke();
      c.strokeStyle = 'rgba(150, 200, 255, 0.14)';
      c.beginPath();
      c.moveTo(cx + rx * 0.66, cy);
      c.ellipse(cx, cy, rx * 0.66, ry * 0.66, 0, 0, TAU);
      c.moveTo(cx + rx * 0.33, cy);
      c.ellipse(cx, cy, rx * 0.33, ry * 0.33, 0, 0, TAU);
      c.moveTo(cx - rx, cy);
      c.lineTo(cx + rx, cy);
      c.moveTo(cx, cy - ry);
      c.lineTo(cx, cy + ry);
      c.stroke();

      // Degree ticks every 2.5 degrees, longer at 5 and longest at 15, between the two outer rings.
      c.strokeStyle = 'rgba(170, 215, 255, 0.55)';
      c.beginPath();
      for (let deg = 0; deg < 360; deg += 2.5) {
        const t = (deg / 360) * TAU;
        const f = deg % 15 === 0 ? 0.93 : deg % 5 === 0 ? 0.955 : 0.97;
        c.moveTo(cx + Math.cos(t) * rx * f, cy + Math.sin(t) * ry * f);
        c.lineTo(cx + Math.cos(t) * rx, cy + Math.sin(t) * ry);
      }
      c.stroke();

      // Numbers every 30 degrees, just outside the ring.
      c.fillStyle = 'rgba(190, 225, 255, 0.6)';
      c.font = Math.round(11 * Math.max(1, unit)) + 'px Georgia, serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (let deg = 0; deg < 360; deg += 30) {
        const t = (deg / 360) * TAU;
        c.fillText(String(deg), cx + Math.cos(t) * (rx + 16 * unit), cy + Math.sin(t) * (ry + 12 * unit));
      }
    });
    for (let i = 0; i < 200; i++) plot(1 / 30, size);
  }

  function plot(dt, size) {
    time += dt;
    const c = trailCtx;
    // Fade in steps big enough to survive 8-bit rounding, or a grey haze is left behind.
    fadeDebt += FADE * dt * 60;
    if (fadeDebt >= 0.06) {
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'destination-out';
      c.globalAlpha = Math.min(0.6, fadeDebt);
      c.fillStyle = '#000';
      c.fillRect(0, 0, trail.width, trail.height);
      c.restore();
      fadeDebt = 0;
    }

    const k = constants(time);
    const cx = size.width / 2;
    const cy = size.height / 2;
    const sx = (size.width * 0.44) / EXTENT;
    const sy = (size.height * 0.43) / EXTENT;
    const dot = Math.max(1, 1.1 * unit);
    const buckets = HUES.map(function () {
      return [];
    });
    for (let i = 0; i < POINTS_PER_FRAME; i++) {
      const nx = Math.sin(k.a * y) + k.c * Math.cos(k.a * x);
      const ny = Math.sin(k.b * x) + k.d * Math.cos(k.b * y);
      const speed = Math.abs(nx - x) + Math.abs(ny - y);
      x = nx;
      y = ny;
      const bucket = Math.min(HUES.length - 1, Math.floor(speed * 1.7));
      buckets[bucket].push(cx + x * sx, cy - y * sy);
    }
    c.globalCompositeOperation = 'lighter';
    for (let b = 0; b < HUES.length; b++) {
      const pts = buckets[b];
      if (!pts.length) continue;
      c.fillStyle = 'hsla(' + HUES[b] + ', 100%, 62%, 0.16)';
      c.beginPath();
      for (let j = 0; j < pts.length; j += 2) c.rect(pts[j], pts[j + 1], dot, dot);
      c.fill();
    }
    c.globalCompositeOperation = 'source-over';
  }

  function drawFixedStars(ctx) {
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(230, 240, 255, 0.8)';
    ctx.beginPath();
    for (const s of stars) {
      const r = s.r * (0.75 + 0.25 * Math.sin(time * 0.9 + s.tw));
      ctx.moveTo(s.x - r, s.y);
      ctx.lineTo(s.x + r, s.y);
      ctx.moveTo(s.x, s.y - r);
      ctx.lineTo(s.x, s.y + r);
    }
    ctx.stroke();
  }

  function draw(ctx, size, dt) {
    plot(Math.min(dt, 0.05), size);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(frame, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(trail, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'source-over';
    drawFixedStars(ctx);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 260,
    setup: setup,
    draw: draw,
  });
})();
