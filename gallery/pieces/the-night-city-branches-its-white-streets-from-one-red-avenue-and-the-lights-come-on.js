// The Night City Branches Its White Streets From One Red Avenue and the Lights Come On: recursive fractal branching, read as a city seen
// from above at night, in off white and one vivid red on near black. Fractal branching is a rule that repeats at every size: a line
// sends out side lines, each side line sends out smaller side lines of its own, and so on, so that each part looks like a smaller
// copy of the whole. Here one red avenue crosses the window, and sends off side streets at close to right angles; each of those
// sends off smaller streets, down to alleys six levels deep, each level shorter and thinner than the last, and every street stops
// when it would run into another, as streets do. The city grows slowly from the red avenue outward, street by street. Where each
// stretch is laid a light comes on, and a small red car drives up and down the avenue. The streets are off white, brighter the
// larger they are, on a near black ground with a fine grain.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 8686;
  const MAX_DEPTH = 6;
  const CYCLE = 230;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let segs = [];
  let cursor = 0;
  let active = [];
  let city = null;
  let cityCtx = null;
  let backdrop = null;
  let trunk = [];
  let trunkLen = 0;

  function widthFor(depth) { return Math.max(0.7, (2.4 - depth * 0.33)) * unit; }
  function alphaFor(depth) { return Math.max(0.35, 0.95 - depth * 0.1); }

  // Grow the whole city at once in memory, giving every piece of street the time it is to be laid.
  function build() {
    segs = [];
    const cell = 7 * unit;
    const gw = Math.ceil(w / cell) + 2;
    const gh = Math.ceil(h / cell) + 2;
    const grid = new Int32Array(gw * gh).fill(-1);
    const SPEED = 46 * unit; // pixels of street laid a second
    const step = 13 * unit;
    let nextId = 0;
    const queue = [];

    function free(x, y, id, parent) {
      if (x < 4 || y < 4 || x > w - 4 || y > h - 4) return false;
      const gx = Math.floor(x / cell);
      const gy = Math.floor(y / cell);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const v = grid[(gy + dy) * gw + gx + dx];
          if (v !== -1 && v !== id && v !== parent) return false;
        }
      }
      return true;
    }
    function mark(x, y, id) { grid[Math.floor(y / cell) * gw + Math.floor(x / cell)] = id; }

    // The red avenue: from the left edge, across the window, with a slight bend.
    const a0 = rng.range(-0.18, 0.18);
    queue.push({ x: -2, y: h * rng.range(0.4, 0.6), angle: a0, len: w * 1.15, depth: 0, t: 0, id: nextId++, parent: -2, red: true, bend: rng.range(-0.0016, 0.0016) });

    while (queue.length) {
      // Take the street due soonest.
      let bi = 0;
      for (let i = 1; i < queue.length; i++) if (queue[i].t < queue[bi].t) bi = i;
      const st = queue.splice(bi, 1)[0];
      let x = st.x;
      let y = st.y;
      let angle = st.angle;
      let t = st.t;
      let walked = 0;
      let count = 0;
      const every = 3 + st.depth * 1; // steps between side streets
      let flip = rng.next() < 0.5 ? 1 : -1;
      while (walked < st.len) {
        angle += st.bend || 0;
        const nx = x + Math.cos(angle) * step;
        const ny = y + Math.sin(angle) * step;
        if (st.depth > 0 && count < 1) { /* the first step leaves the parent freely */ }
        if (!(count < 1 && st.depth > 0) && !free(nx, ny, st.id, st.parent)) break;
        if (st.depth === 0 && (nx > w + 20)) break;
        const t1 = t + step / SPEED;
        segs.push({ x0: x, y0: y, x1: nx, y1: ny, t0: t, t1: t1, depth: st.depth, red: st.red, light: rng.next() < 0.55 });
        if (nx > 0 && ny > 0 && nx < w && ny < h) mark(nx, ny, st.id);
        x = nx;
        y = ny;
        t = t1;
        walked += step;
        count++;
        if (st.depth < MAX_DEPTH && count % every === 0 && walked > step * 2) {
          // A side street, close to a right angle, on alternating sides, shorter by a fixed share at each level.
          const turn = (Math.PI / 2) * flip + rng.range(-0.12, 0.12);
          flip = -flip;
          const scale = Math.pow(0.6, st.depth + 1);
          queue.push({ x: x, y: y, angle: angle + turn, len: Math.max(step * 2, h * 0.62 * scale * rng.range(0.7, 1.2)), depth: st.depth + 1, t: t, id: nextId++, parent: st.id, red: false, bend: 0 });
          if (rng.next() < 0.55) queue.push({ x: x, y: y, angle: angle - turn, len: Math.max(step * 2, h * 0.62 * scale * rng.range(0.5, 1.0)), depth: st.depth + 1, t: t, id: nextId++, parent: st.id, red: false, bend: 0 });
        }
      }
    }
    segs.sort(function (a, b) { return a.t0 - b.t0; });
    trunk = segs.filter(function (s) { return s.red; });
    trunkLen = trunk.length;
  }

  function strokeSeg(c, s, frac) {
    const x1 = s.x0 + (s.x1 - s.x0) * frac;
    const y1 = s.y0 + (s.y1 - s.y0) * frac;
    c.beginPath();
    c.moveTo(s.x0, s.y0);
    c.lineTo(x1, y1);
    if (s.red) {
      c.strokeStyle = 'rgba(255, 32, 48, 0.18)';
      c.lineWidth = 8 * unit;
      c.stroke();
      c.strokeStyle = '#ff2030';
      c.lineWidth = 2.6 * unit;
    } else {
      c.strokeStyle = 'rgba(238, 234, 224,' + alphaFor(s.depth).toFixed(2) + ')';
      c.lineWidth = widthFor(s.depth);
    }
    c.stroke();
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    build();
    cursor = 0;
    active = [];
    backdrop = Gallery.layer(ctx, function (c) {
      c.fillStyle = '#050507';
      c.fillRect(0, 0, w, h);
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.55);
      g.addColorStop(0, 'rgba(40, 38, 46, 0.28)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    city = Gallery.layer(ctx, function () {});
    cityCtx = city.getContext('2d');
    cityCtx.lineCap = 'round';
  }

  function finish(s) {
    strokeSeg(cityCtx, s, 1);
    if (s.light && !s.red) {
      cityCtx.fillStyle = 'rgba(255, 244, 214,' + (0.5 + 0.3 * (1 - s.depth / MAX_DEPTH)).toFixed(2) + ')';
      cityCtx.beginPath();
      cityCtx.arc(s.x1, s.y1, Math.max(0.8, 1.15 * unit), 0, TAU);
      cityCtx.fill();
    }
  }

  function draw(ctx, size, dt, time) {
    while (cursor < segs.length && segs[cursor].t0 <= time) { active.push(segs[cursor]); cursor++; }
    const still = [];
    for (let i = 0; i < active.length; i++) {
      if (active[i].t1 <= time) finish(active[i]); else still.push(active[i]);
    }
    active = still;

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.drawImage(city, 0, 0, size.width, size.height);
    ctx.lineCap = 'round';
    for (let i = 0; i < active.length; i++) {
      const s = active[i];
      strokeSeg(ctx, s, Math.max(0, Math.min(1, (time - s.t0) / (s.t1 - s.t0))));
    }

    // The red car, back and forth along the part of the avenue already laid.
    const laid = Math.min(trunkLen, Math.floor(time * 46 * unit / (13 * unit)));
    if (laid > 4) {
      const ph = (time * 0.07) % 2;
      const u = ph < 1 ? ph : 2 - ph;
      const k = Math.min(laid - 1, Math.floor(u * laid));
      const s = trunk[k];
      const x = s.x0;
      const y = s.y0;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 20 * unit);
      g.addColorStop(0, 'rgba(255, 60, 70, 0.7)');
      g.addColorStop(1, 'rgba(255, 30, 45, 0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.fillRect(x - 20 * unit, y - 20 * unit, 40 * unit, 40 * unit);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#ffb0b4';
      ctx.beginPath();
      ctx.arc(x, y, 2.2 * unit, 0, TAU);
      ctx.fill();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
