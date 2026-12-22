// The Flock Leaves Its Wake as Ivory Contours and the Dusk Reads It as a Map: two techniques from the gallery, joined. From the boids pieces,
// a flock: each bird steers by three rules that look only at its neighbours, to match their heading, to move toward their middle, and to keep a
// little apart. From the contour pieces, marching squares: a way to draw the line where a smooth field crosses a chosen level, by looking at one
// small square of the grid at a time. Here the birds do not get drawn at all, apart from a small ivory mark at each. Each one leaves a trace in
// a coarse grid of heights, the grid slowly spreads and sinks, and marching squares draws the contour lines of that grid at six levels. So the
// flock builds a landscape: the places it keeps crossing rise into hills with closing rings, the lanes it has left fade to flat ground, and the
// map is redrawn from the birds every moment. A flock alone leaves no history, and a contour map alone has no one to climb its hills.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 2727;
  const CYCLE = 260;
  const BIRDS = 230;
  const CELL = 13; // grid cell in pixels, scaled with the window
  const LEVELS = [0.12, 0.26, 0.45, 0.7, 1.0, 1.4];
  const LEVEL_COLOURS = [
    'rgba(70, 120, 118, 0.55)', 'rgba(96, 156, 146, 0.65)', 'rgba(150, 196, 176, 0.72)',
    'rgba(214, 220, 186, 0.8)', 'rgba(244, 232, 176, 0.9)', 'rgba(255, 206, 110, 0.95)',
  ];
  const SINK = 0.16; // how fast the heights fall, per second
  const SPREAD = 0.35; // how much of each cell leaks to its neighbours, per second
  const DEPOSIT = 2.4; // height a bird adds per second

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  let rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cell = CELL;
  let cols = 0;
  let rows = 0;
  let height = null;
  let scratch = null;
  let birds = [];
  let rules = null;
  let back = null;
  let front = null;

  function setup(ctx, size) {
    rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    cell = CELL * unit;
    cols = Math.ceil(w / cell) + 1;
    rows = Math.ceil(h / cell) + 1;
    height = new Float32Array((cols + 1) * (rows + 1));
    scratch = new Float32Array(height.length);
    const speed = 70 * unit;
    birds = Gallery.createBoids(rng, size, { count: BIRDS, minSpeed: speed * 0.7, maxSpeed: speed * 1.2, colourOf: function () { return 0; } });
    rules = {
      neighbourRange: 90 * unit,
      separationRange: 24 * unit,
      align: 2.2,
      cohere: 0.7,
      separate: 90 * unit,
      minSpeed: speed * 0.7,
      maxSpeed: speed * 1.2,
    };
    back = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#07110f');
      g.addColorStop(1, '#0d1c19');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(2, 6, 5, 0)');
      v.addColorStop(1, 'rgba(2, 6, 5, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(240, 232, 200,' + rng.range(0.02, 0.06) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  // A bird adds height to the four grid points around it, more to the nearer ones.
  function deposit(x, y, amount) {
    const gx = x / cell;
    const gy = y / cell;
    const i = Math.floor(gx);
    const j = Math.floor(gy);
    if (i < 0 || j < 0 || i >= cols || j >= rows) return;
    const fx = gx - i;
    const fy = gy - j;
    const stride = cols + 1;
    const k = j * stride + i;
    height[k] += amount * (1 - fx) * (1 - fy);
    height[k + 1] += amount * fx * (1 - fy);
    height[k + stride] += amount * (1 - fx) * fy;
    height[k + stride + 1] += amount * fx * fy;
  }

  function relax(dt) {
    const stride = cols + 1;
    const leak = Math.min(0.5, SPREAD * dt);
    const keep = Math.exp(-SINK * dt);
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const k = j * stride + i;
        const l = i > 0 ? height[k - 1] : height[k];
        const r = i < cols ? height[k + 1] : height[k];
        const u = j > 0 ? height[k - stride] : height[k];
        const d = j < rows ? height[k + stride] : height[k];
        scratch[k] = ((1 - leak) * height[k] + (leak / 4) * (l + r + u + d)) * keep;
      }
    }
    const t = height; height = scratch; scratch = t;
  }

  function draw(ctx, size, dt, time) {
    const d = Math.min(dt, 0.05);
    Gallery.stepBoids(birds, size, d, rules);
    for (let i = 0; i < birds.length; i++) deposit(birds[i].x, birds[i].y, DEPOSIT * d);
    relax(d);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let k = 0; k < LEVELS.length; k++) {
      ctx.strokeStyle = LEVEL_COLOURS[k];
      ctx.lineWidth = (0.9 + k * 0.28) * unit;
      Gallery.strokeContourLevel(ctx, height, cols, rows, cell, LEVELS[k]);
    }
    // Each bird is only a small ivory mark.
    ctx.fillStyle = 'rgba(250, 242, 214, 0.92)';
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      Gallery.drawChevron(ctx, b.x, b.y, Math.atan2(b.vy, b.vx), 4.5 * unit);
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
