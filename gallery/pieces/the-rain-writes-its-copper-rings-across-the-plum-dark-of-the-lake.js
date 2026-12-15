// The Rain Writes Its Copper Rings Across the Plum Dark of the Lake: wave interference from several
// moving sources, read as rain on a lake. Every raindrop is a source. It strikes at a random place and
// sends out a ring of ripples that spreads at a steady speed, weakens as it goes, and is carried a
// little by the wind, so the source itself moves. At every point of the lake the ripples of all the
// drops still alive are added: crest on crest rises, crest on trough cancels, and where rings cross
// they draw lattices of bright points. The height of the water is read as colour: troughs are near
// black plum, the calm surface is plum and burgundy, and the crests catch a brushed copper light,
// with a fine horizontal grain in the copper. The rain is slow, a drop or two a second.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 7373;
  const GRID_LONG = 300; // cells along the longer side of the water
  const SPEED = 13; // cells a second the rings spread
  const LIFE = 15; // seconds a drop's ripples last
  const RATE = 2.6; // drops a second
  const MAX_DROPS = 40;
  const WIDTH = 15; // half-width, in cells, of a ring's band of ripples
  const K = 0.46; // ripple wave number, radians per cell

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let gw = 0;
  let gh = 0;
  let water = null;
  let wctx = null;
  let image = null;
  let pixels = null;
  let height = null;
  let drops = [];
  let nextDrop = 0;
  let grain = null;
  let veil = null;
  let lut = null;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  // Water height 0..1 to colour: near black, plum, burgundy, copper, bright copper.
  const STOPS = [
    [0.0, [5, 2, 8]],
    [0.25, [28, 9, 36]],
    [0.46, [66, 16, 54]],
    [0.6, [112, 22, 50]],
    [0.74, [160, 52, 46]],
    [0.88, [206, 116, 62]],
    [1.0, [250, 190, 130]],
  ];
  function buildLut() {
    const out = new Uint32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const t = i / 1023;
      let k = 0;
      while (k < STOPS.length - 2 && t > STOPS[k + 1][0]) k++;
      const a = STOPS[k];
      const b = STOPS[k + 1];
      const f = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
      out[i] = 0xff000000 |
        (Math.round(a[1][2] + (b[1][2] - a[1][2]) * f) << 16) |
        (Math.round(a[1][1] + (b[1][1] - a[1][1]) * f) << 8) |
        Math.round(a[1][0] + (b[1][0] - a[1][0]) * f);
    }
    return out;
  }

  function layer(ctx) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    return { canvas: canvas, ctx: c };
  }

  function newDrop(born) {
    return {
      x: rng.range(-0.05, 1.05) * gw,
      y: rng.range(-0.05, 1.05) * gh,
      vx: rng.range(-2.5, 2.5) + 1.2, // the wind carries every source a little to one side
      vy: rng.range(-1.5, 1.5),
      born: born,
      amp: rng.range(0.7, 1.15),
      phase: rng.range(0, TAU),
    };
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    const long = Math.max(w, h);
    gw = Math.round((w / long) * GRID_LONG);
    gh = Math.round((h / long) * GRID_LONG);
    water = document.createElement('canvas');
    water.width = gw;
    water.height = gh;
    wctx = water.getContext('2d');
    image = wctx.createImageData(gw, gh);
    pixels = new Uint32Array(image.data.buffer);
    height = new Float32Array(gw * gh);
    lut = buildLut();

    // Rain has already been falling: start with drops of every age.
    drops = [];
    for (let age = LIFE; age > 0; age -= 1 / RATE) drops.push(newDrop(-age));
    nextDrop = 0;

    grain = new Float32Array(gh);
    let g = 0;
    for (let y = 0; y < gh; y++) {
      g = g * 0.55 + rng.range(-1, 1) * 0.45;
      grain[y] = 1 + g * 0.1;
    }

    const v = layer(ctx);
    const grad = v.ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, 'rgba(3, 1, 4, 0.72)');
    v.ctx.fillStyle = grad;
    v.ctx.fillRect(0, 0, w, h);
    veil = v.canvas;
  }

  function draw(ctx, size, dt, time) {
    // New drops arrive at a slow, uneven rate; old ones are forgotten.
    while (nextDrop <= time) {
      drops.push(newDrop(nextDrop));
      nextDrop += (1 / RATE) * rng.range(0.4, 1.6);
    }
    drops = drops.filter(function (d) {
      return time - d.born < LIFE;
    });
    while (drops.length > MAX_DROPS) drops.shift();

    height.fill(0);
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      const age = time - d.born;
      const dx0 = d.x + d.vx * age;
      const dy0 = d.y + d.vy * age;
      const R = SPEED * age;
      const reach = R + WIDTH * 2;
      const fade = Math.exp(-age / 9) * d.amp * (1 - age / LIFE);
      const x0 = Math.max(0, Math.floor(dx0 - reach));
      const x1 = Math.min(gw - 1, Math.ceil(dx0 + reach));
      const y0 = Math.max(0, Math.floor(dy0 - reach));
      const y1 = Math.min(gh - 1, Math.ceil(dy0 + reach));
      const inv = 1 / (WIDTH * WIDTH);
      for (let y = y0; y <= y1; y++) {
        const dy = y - dy0;
        const row = y * gw;
        for (let x = x0; x <= x1; x++) {
          const dx = x - dx0;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const off = dist - R;
          if (off > WIDTH * 2 || off < -WIDTH * 2) continue;
          // A band of ripples riding the front; its strength also falls with the ring's length.
          const env = Math.exp(-off * off * inv);
          height[row + x] += (Math.cos(K * off + d.phase) * env * fade) / (1 + R * 0.16);
        }
      }
    }

    for (let y = 0; y < gh; y++) {
      const row = y * gw;
      const gr = grain[y];
      for (let x = 0; x < gw; x++) {
        const s = height[row + x];
        let a = clamp(0.36 + s * 1.9, 0, 1);
        // The grain shows in the lit crests only.
        a *= 1 + (gr - 1) * clamp((a - 0.6) * 3, 0, 1);
        pixels[row + x] = lut[clamp((a * 1023) | 0, 0, 1023)];
      }
    }
    wctx.putImageData(image, 0, 0);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(water, 0, 0, size.width, size.height);
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
