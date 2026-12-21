// The Reef Grows Its Terracotta Branches Grain by Grain from the Sand Toward the Light: diffusion limited aggregation, where
// wandering particles stick and grow a branching crystal, read as a coral reef, in warm earth tones. Over a thousand
// particles are released at the top of the window and each wanders at random, with a very slight drift downward,
// until it touches the growing body, where it sticks and becomes part of it. The tips of the body stick far more of the
// wanderers than its sheltered inner corners, so they grow faster, put out side branches, and the whole forms the thin, forked,
// frayed shapes of coral. Eight colonies start on the sand, and are drawn grain by grain in the order in which the
// grains stuck: the oldest, at the base, is umber and rust, then terracotta and ochre, and the newest grains at the tips
// are pale sand. Light shafts slant down through the dim water, and a few motes drift upward.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 4141;
  const CELL = 3.2; // size of a grid cell, in pixels at the base size
  const WALKERS = 1200;
  const STEPS = 9; // wandering steps each particle takes per frame
  const STICK = 0.65; // chance a particle touching the body sticks to it
  const COLONIES = 8;
  const AGE_GRAINS = 20000; // grains over which the colour runs from umber to pale sand

  // Colour by order of sticking: umber, rust, terracotta, ochre, pale sand.
  const STOPS = [
    [78, 40, 28],
    [146, 66, 40],
    [200, 112, 62],
    [232, 172, 96],
    [252, 232, 196],
  ];
  const RAMP = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = (i / 255) * (STOPS.length - 1);
    const k = Math.min(STOPS.length - 2, Math.floor(t));
    const f = t - k;
    const e = f * f * (3 - 2 * f);
    for (let c = 0; c < 3; c++) RAMP[i * 3 + c] = STOPS[k][c] + (STOPS[k + 1][c] - STOPS[k][c]) * e;
  }

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let gw = 0;
  let gh = 0;
  let occ = null; // 1 where the body is
  let order = null; // the number of the grain that stuck there
  let grains = 0;
  let topRow = 0; // the highest row the body has reached
  let wx = null;
  let wy = null;
  let image = null;
  let offscreen = null;
  let offCtx = null;
  let backdrop = null;
  let floor = null;
  let motes = [];
  let clock = 0;
  let doneAt = -1;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function release(i) {
    wx[i] = Math.floor(rng.next() * gw);
    wy[i] = Math.floor(rng.next() * Math.max(2, topRow * 0.4));
  }

  function stickAt(x, y) {
    const i = y * gw + x;
    occ[i] = 1;
    order[i] = grains++;
    if (y < topRow) topRow = y;
    const a = Math.min(1, order[i] / AGE_GRAINS);
    const idx = (a * 255) | 0;
    const o = i * 4;
    // The colour is set when the grain sticks, from the order in which it came.
    image.data[o] = RAMP[idx * 3];
    image.data[o + 1] = RAMP[idx * 3 + 1];
    image.data[o + 2] = RAMP[idx * 3 + 2];
    image.data[o + 3] = 255;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const cs = CELL * unit;
    gw = Math.ceil(w / cs);
    gh = Math.ceil(h / cs);
    occ = new Uint8Array(gw * gh);
    order = new Int32Array(gw * gh);
    grains = 0;
    topRow = gh - 3;
    clock = 0;
    doneAt = -1;
    wx = new Int16Array(WALKERS);
    wy = new Int16Array(WALKERS);
    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;
    image.data.fill(0);
    // Eight colonies along the sand, each a short foot of grains to grow from.
    for (let k = 0; k < COLONIES; k++) {
      const x = Math.floor((k + 0.5 + rng.range(-0.3, 0.3)) / COLONIES * gw);
      for (let dx = -2; dx <= 2; dx++) {
        const xx = Math.max(0, Math.min(gw - 1, x + dx));
        stickAt(xx, gh - 3);
      }
      stickAt(Math.max(0, Math.min(gw - 1, x)), gh - 4);
    }
    topRow = gh - 4;
    for (let i = 0; i < WALKERS; i++) release(i);

    backdrop = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#1a100c');
      g.addColorStop(0.7, '#2e1c14');
      g.addColorStop(1, '#46281a');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Light shafts slanting down through the water.
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const x0 = rng.range(-0.1, 1.0) * w;
        const wd = rng.range(0.04, 0.1) * w;
        const g2 = c.createLinearGradient(x0, 0, x0 + h * 0.5, h);
        g2.addColorStop(0, 'rgba(255, 214, 160, 0.09)');
        g2.addColorStop(1, 'rgba(255, 214, 160, 0)');
        c.fillStyle = g2;
        c.beginPath();
        c.moveTo(x0, 0);
        c.lineTo(x0 + wd, 0);
        c.lineTo(x0 + wd + h * 0.5, h);
        c.lineTo(x0 + h * 0.5 - wd * 0.2, h);
        c.closePath();
        c.fill();
      }
      c.restore();
    });
    floor = layer(ctx, function (c) {
      // The sand, with a soft crest, and the vignette over everything.
      const fy = h * (1 - 2.5 / gh);
      c.fillStyle = '#6a4630';
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 6) c.lineTo(x, fy + Math.sin(x * 0.012) * 3 * unit);
      c.lineTo(w, h);
      c.closePath();
      c.fill();
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(8, 4, 3, 0)');
      v.addColorStop(1, 'rgba(8, 4, 3, 0.6)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    motes = [];
    for (let k = 0; k < 50; k++) motes.push({ x: rng.range(0, w), y: rng.range(0, h), v: rng.range(4, 11), s: rng.range(0.6, 1.4), ph: rng.range(0, TAU) });
  }

  function wander() {
    for (let i = 0; i < WALKERS; i++) {
      let x = wx[i];
      let y = wy[i];
      for (let s = 0; s < STEPS; s++) {
        const r = rng.next();
        if (r < 0.25) x--;
        else if (r < 0.5) x++;
        else if (r < 0.82) y++; // a very slight drift downward
        else y--;
        if (x < 0) x = gw - 1; else if (x >= gw) x = 0;
        if (y < 0) y = 0;
        if (y >= gh - 3) { y = 0; x = Math.floor(rng.next() * gw); continue; }
        // Touching the body: stick with some chance, otherwise carry on.
        const i0 = y * gw + x;
        if (occ[i0]) { y--; continue; }
        const touch = occ[i0 - gw] | occ[i0 + gw] | occ[i0 + 1] | occ[i0 - 1];
        if (touch && rng.next() < STICK) {
          stickAt(x, y);
          x = Math.floor(rng.next() * gw);
          y = 0;
        }
      }
      wx[i] = x;
      wy[i] = y;
    }
  }

  function draw(ctx, size, dt, time) {
    clock = time;
    wander();
    offCtx.putImageData(image, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // A soft shadow under the body, then the body itself.
    ctx.globalAlpha = 0.35;
    ctx.drawImage(offscreen, 2 * unit, 3 * unit, w, h);
    ctx.globalAlpha = 1;
    ctx.drawImage(offscreen, 0, 0, size.width, size.height);
    ctx.drawImage(floor, 0, 0, size.width, size.height);

    const stepT = Math.min(dt, 0.05);
    ctx.fillStyle = 'rgba(255, 220, 180, 0.28)';
    ctx.beginPath();
    for (let k = 0; k < motes.length; k++) {
      const m = motes[k];
      m.y -= m.v * stepT * unit;
      m.x += Math.sin(time * 0.3 + m.ph) * 3 * stepT * unit;
      if (m.y < -4) { m.y = h + 4; m.x = rng.range(0, w); }
      ctx.moveTo(m.x + m.s * unit, m.y);
      ctx.arc(m.x, m.y, m.s * unit, 0, TAU);
    }
    ctx.fill();
    if (doneAt < 0 && topRow < gh * 0.16) doneAt = time + 12;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 230,
    setup: setup,
    draw: draw,
    done: function () { return doneAt >= 0 && clock > doneAt; },
  });
})();
