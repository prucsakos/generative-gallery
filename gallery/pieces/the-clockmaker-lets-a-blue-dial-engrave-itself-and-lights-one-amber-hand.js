// The Clockmaker Lets a Blue Dial Engrave Itself and Lights One Amber Hand: a Gray-Scott reaction
// diffusion simulation, read as a clockmaker at work, in deep blues with one warm accent. Two
// chemicals spread across the plate and react, so that fine lines grow, fork and settle into the
// closed, wandering grooves of an engraved dial, with nobody's hand guiding them. The first seeds
// are set where a clockmaker would mark a dial: twelve on the hour ring, twenty-four on an outer
// ring and one at the centre, with scattered others so that the engraving reaches every corner.
// A pale ring and sixty minute ticks frame the plate, and one amber hand sweeps slowly round it,
// warming the grooves it passes to the colour of lamplight on brass. When the engraving is
// finished, the piece fades and begins again.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6428;
  const CELL_BUDGET = 120000;
  const STEPS_PER_SECOND = 240;
  const MAX_STEPS_PER_FRAME = 8;
  const FEED = 0.03;
  const KILL = 0.0585;
  const SCATTER_SEEDS = 26;
  const HAND_SECONDS = 80; // one turn of the amber hand
  const HAND_WIDTH = 0.11; // radians, the spread of the warm light either side of the hand
  // Level of V -> colour, from near black through deep blues to a pale blue.
  const STOPS = [
    [0, 3, 8, 20],
    [0.25, 7, 30, 86],
    [0.55, 26, 82, 184],
    [0.8, 104, 164, 236],
    [1, 206, 230, 255],
  ];

  // Add ?seed=<number> to the URL for a different dial.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const simulation = Gallery.createGrayScott({
    feed: FEED,
    kill: KILL,
    seedRadiusMin: 2,
    seedRadiusMax: 4,
  });
  const ticker = Gallery.createTicker(STEPS_PER_SECOND);

  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let lut = null;
  let angles = null;
  let veil = null;
  let gw = 0;
  let gh = 0;
  let cx = 0;
  let cy = 0;
  let radius = 0;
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

  function buildLut() {
    const table = [];
    for (let i = 0; i < 256; i++) {
      const t = i / 255;
      let k = 0;
      while (k < STOPS.length - 2 && t > STOPS[k + 1][0]) k++;
      const a = STOPS[k];
      const b = STOPS[k + 1];
      const f = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
      table.push([a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f]);
    }
    return table;
  }

  // Stamps a small round cluster of V into the grid, as a mark made on the plate.
  function stamp(gx, gy, r) {
    const v = simulation.v;
    const u = simulation.u;
    for (let y = Math.floor(gy - r); y <= Math.ceil(gy + r); y++) {
      for (let x = Math.floor(gx - r); x <= Math.ceil(gx + r); x++) {
        if (x < 0 || y < 0 || x >= gw || y >= gh) continue;
        const dx = x - gx;
        const dy = y - gy;
        if (dx * dx + dy * dy > r * r) continue;
        v[y * gw + x] = 1;
        u[y * gw + x] = 0.5;
      }
    }
  }

  function setup(ctx, size) {
    const w = size.width;
    const h = size.height;
    unit = Math.min(w, h) / 800;
    const dims = Gallery.gridForBudgetBySides(CELL_BUDGET, size, 2);
    gw = dims.width;
    gh = dims.height;
    const rng = Gallery.createRandom(seed);
    simulation.reset(gw, gh, rng, SCATTER_SEEDS);
    ticker.reset();
    cx = w / 2;
    cy = h / 2;
    radius = Math.min(w, h) * 0.46;

    // The clockmaker's marks: twelve on the hour ring, twenty-four on the outer ring, one at the middle.
    const toX = gw / w;
    const toY = gh / h;
    stamp(cx * toX, cy * toY, 3);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      stamp((cx + Math.cos(a) * radius * 0.62) * toX, (cy + Math.sin(a) * radius * 0.62) * toY, 3);
    }
    for (let i = 0; i < 24; i++) {
      const a = ((i + 0.5) / 24) * TAU;
      stamp((cx + Math.cos(a) * radius * 0.92) * toX, (cy + Math.sin(a) * radius * 0.92) * toY, 2.4);
    }

    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
    lut = buildLut();

    angles = new Float32Array(gw * gh);
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        angles[y * gw + x] = Math.atan2(((y + 0.5) / toY) - cy, ((x + 0.5) / toX) - cx);
      }
    }

    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(cx, cy, Math.min(w, h) * 0.4, cx, cy, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(1, 3, 10, 0.72)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function paint(time) {
    const data = image.data;
    const v = simulation.v;
    const hand = -Math.PI / 2 + (TAU * time) / HAND_SECONDS;
    for (let i = 0; i < v.length; i++) {
      const level = Math.min(1, Math.max(0, v[i] / 0.32));
      const c = lut[Math.floor(level * 255)];
      let r = c[0];
      let g = c[1];
      let b = c[2];
      // Warm light under the hand: it lights the engraved grooves, not the bare plate.
      let d = angles[i] - hand;
      d -= TAU * Math.round(d / TAU);
      if (d < 0.5 && d > -0.5) {
        const wgt = Math.exp(-(d * d) / (2 * HAND_WIDTH * HAND_WIDTH)) * level * level;
        r += (255 - r) * wgt * 0.95;
        g += (168 - g) * wgt * 0.9;
        b += (52 - b) * wgt * 0.9;
      }
      const o = i * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = 255;
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  function drawDial(ctx, time) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(160, 205, 255, 0.5)';
    ctx.lineWidth = Math.max(1, unit);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TAU);
    ctx.moveTo(cx + radius * 1.05, cy);
    ctx.arc(cx, cy, radius * 1.05, 0, TAU);
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU;
      const inner = radius * (i % 5 === 0 ? 1.1 : 1.075);
      ctx.moveTo(cx + Math.cos(a) * radius * 1.05, cy + Math.sin(a) * radius * 1.05);
      ctx.lineTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    }
    ctx.stroke();
    const hand = -Math.PI / 2 + (TAU * time) / HAND_SECONDS;
    ctx.strokeStyle = 'rgba(255, 176, 70, 0.9)';
    ctx.lineWidth = Math.max(1, 1.4 * unit);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(hand) * radius * 1.12, cy + Math.sin(hand) * radius * 1.12);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 190, 90, 0.95)';
    ctx.beginPath();
    ctx.arc(cx, cy, 4 * unit, 0, TAU);
    ctx.fill();
  }

  function draw(ctx, size, dt, time) {
    const steps = Math.min(MAX_STEPS_PER_FRAME, ticker.ticks(dt));
    for (let s = 0; s < steps; s++) simulation.step();
    paint(time);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    Gallery.drawStretched(ctx, offscreen, size, true);
    drawDial(ctx, time);
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 230,
    setup: setup,
    draw: draw,
  });
})();
