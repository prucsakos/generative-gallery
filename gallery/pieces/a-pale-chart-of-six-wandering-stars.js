// A Pale Chart of Six Wandering Stars: wave interference from several moving sources,
// read as an old star chart, in pastel on a pale ground. Six stars drift slowly along
// their own looping paths, and each sends out ripples. Where ripples meet they add or
// cancel, and the strength of the sum is shaded through soft pastels, so bands of
// colour curve between the stars. Over the bands lie the marks of a chart in faint
// ink: a grid of circles and meridians, a ring of degree ticks, fine lines joining
// the stars into constellations, and a small cross on every star.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 2468;
  const SAMPLE_BUDGET = 5200; // grid samples per frame, shared across the window's shape
  const STARS = 6;
  const WAVELENGTH = 0.24; // of the shorter side
  const SPEED = 0.18; // how fast the ripples travel, in wavelengths per second
  const WANDER = 0.3; // how far a star roams from its home, as a fraction of the window
  const WANDER_SPEED = 0.05; // radians per second along its path
  const EDGE = 1.1; // how sharply the bands are drawn: higher is harder
  const PALE = [248, 244, 236];
  const PASTELS = ['#f4bfc0', '#f8dcb0', '#f6ecb0', '#c4e6d4', '#bcd6f2', '#d9c8ee'];
  const WASH = 0.5; // how much pale ground is mixed into the colour
  const INK = [86, 94, 128]; // the chart's faint ink
  const PULL = 0.22; // how far a star leans toward the pointer, as a share of its distance
  const PULL_REACH = 0.35; // how far the pointer's influence reaches, of the shorter side
  const EASE = 2.5; // how quickly the pointer's influence fades in and out, per second

  // Add ?seed=<number> to the URL for a different sky.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const stars = [];
  for (let i = 0; i < STARS; i++) {
    stars.push({
      hx: random.range(0.15, 0.85),
      hy: random.range(0.2, 0.8),
      ax: random.range(0.5, 1) * WANDER,
      ay: random.range(0.5, 1) * WANDER,
      fx: random.range(0.7, 1.3),
      fy: random.range(0.7, 1.3),
      px: random.range(0, TAU),
      py: random.range(0, TAU),
    });
  }

  // The stars lean gently toward a mouse or finger over the art.
  const pointerState = Gallery.trackCanvasPointer(document.querySelector('.piece-canvas'), true);
  let near = { x: 0, y: 0 }; // the pointer's last place, kept while its influence fades
  let presence = 0; // 0 when the pointer is away, easing to 1 while it is over the art
  let w = 0;
  let h = 0;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let lut = null;

  function setup(ctx, size) {
    const grid = Gallery.gridForBudget(SAMPLE_BUDGET, size, 2);
    w = grid.width;
    h = grid.height;
    const pixels = Gallery.createPixelBuffer(w, h);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
    lut = [];
    for (let i = 0; i <= 255; i++) {
      const c = Gallery.paletteRgb(PASTELS, i / 255);
      lut.push([
        c[0] + (PALE[0] - c[0]) * WASH,
        c[1] + (PALE[1] - c[1]) * WASH,
        c[2] + (PALE[2] - c[2]) * WASH,
      ]);
    }
  }

  // Where each star is: on its slow path, leaning toward the pointer when it is near.
  function starPositions(size, time) {
    const short = Math.min(size.width, size.height);
    return stars.map(function (s) {
      let x = (s.hx + s.ax * Math.sin(time * WANDER_SPEED * s.fx + s.px)) * size.width;
      let y = (s.hy + s.ay * Math.sin(time * WANDER_SPEED * s.fy + s.py)) * size.height;
      if (presence > 0.001) {
        const dx = near.x - x;
        const dy = near.y - y;
        const d = Math.hypot(dx, dy) / (PULL_REACH * short);
        const lean = PULL * presence * Math.exp(-d * d);
        x += dx * lean;
        y += dy * lean;
      }
      return { x: x, y: y };
    });
  }

  function ink(alpha) {
    return 'rgba(' + INK[0] + ', ' + INK[1] + ', ' + INK[2] + ', ' + alpha + ')';
  }

  // The chart: circles and meridians round the middle, a ring of degree ticks, dashed
  // lines joining the stars, and a small cross on each.
  function drawChart(ctx, size, pos) {
    const cx = size.width / 2;
    const cy = size.height / 2;
    const short = Math.min(size.width, size.height);
    const reach = Math.hypot(size.width, size.height) / 2;

    ctx.lineWidth = 1;
    ctx.strokeStyle = ink(0.16);
    ctx.beginPath();
    for (let r = short * 0.2; r < reach; r += short * 0.2) {
      ctx.moveTo(cx + r, cy);
      ctx.arc(cx, cy, r, 0, TAU);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * reach, cy + Math.sin(a) * reach);
    }
    ctx.stroke();

    const ring = short * 0.46;
    ctx.strokeStyle = ink(0.4);
    ctx.beginPath();
    ctx.moveTo(cx + ring, cy);
    ctx.arc(cx, cy, ring, 0, TAU);
    for (let i = 0; i < 360; i += 2) {
      const a = (i / 360) * TAU;
      const len = i % 10 === 0 ? 10 : 4;
      ctx.moveTo(cx + Math.cos(a) * ring, cy + Math.sin(a) * ring);
      ctx.lineTo(cx + Math.cos(a) * (ring + len), cy + Math.sin(a) * (ring + len));
    }
    ctx.stroke();

    // Constellation lines: each star to the next, in a loop, fine and dashed.
    ctx.setLineDash([2, 5]);
    ctx.strokeStyle = ink(0.55);
    ctx.beginPath();
    for (let i = 0; i < pos.length; i++) {
      const a = pos[i];
      const b = pos[(i + 1) % pos.length];
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = ink(0.8);
    ctx.fillStyle = ink(0.9);
    ctx.beginPath();
    for (const p of pos) {
      ctx.moveTo(p.x - 9, p.y);
      ctx.lineTo(p.x + 9, p.y);
      ctx.moveTo(p.x, p.y - 9);
      ctx.lineTo(p.x, p.y + 9);
    }
    ctx.stroke();
    for (const p of pos) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.4, 0, TAU);
      ctx.fill();
    }
  }

  function draw(ctx, size, dt, time) {
    const short = Math.min(size.width, size.height);
    const k = TAU / (WAVELENGTH * short);
    const phaseNow = SPEED * TAU * time;
    const pointer = pointerState.position;
    if (pointer) near = pointer;
    presence += ((pointer ? 1 : 0) - presence) * Math.min(1, EASE * dt);
    const pos = starPositions(size, time);

    const data = image.data;
    for (let gy = 0; gy < h; gy++) {
      for (let gx = 0; gx < w; gx++) {
        const px = ((gx + 0.5) / w) * size.width;
        const py = ((gy + 0.5) / h) * size.height;
        let total = 0;
        for (let s = 0; s < pos.length; s++) {
          const dx = px - pos[s].x;
          const dy = py - pos[s].y;
          const dist = Math.sqrt(dx * dx + dy * dy) + 1e-6;
          total += Math.cos(k * dist - phaseNow) / Math.sqrt(dist / short + 0.1);
        }
        const strength = 0.5 + 0.5 * Math.tanh((total / STARS) * EDGE * 2.2);
        const c = lut[Math.floor(strength * 255)];
        const i = (gy * w + gx) * 4;
        data[i] = c[0];
        data[i + 1] = c[1];
        data[i + 2] = c[2];
        data[i + 3] = 255;
      }
    }
    offscreenCtx.putImageData(image, 0, 0);
    Gallery.drawStretched(ctx, offscreen, size, true);
    drawChart(ctx, size, pos);

    // A faint ring marks the pointer while it is on the art.
    if (presence > 0.01) {
      ctx.strokeStyle = ink(0.5 * presence);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(near.x, near.y, 14 + 6 * presence, 0, TAU);
      ctx.stroke();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
