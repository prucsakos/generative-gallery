// The Dusk Forest Grows Its Silver Branches Up Through the Teal Mist, One Rule at a Time: an L system that grows over time, read as a
// forest at dusk, in charcoal with teal and pale silver. An L system is a way of growing a shape by rewriting a string of letters:
// start from one letter, replace every letter by a longer string by a fixed rule, and repeat. Here F means "draw a step forward",
// + and - mean "turn left or right", and brackets mean "remember this place, draw a side branch, then come back". The rule is
// F becomes FF+[+F-F-F]-[-F+F+F], and three rounds of it give a whole tree. Seventeen trees of it stand in three ranks across the
// window, the far ones small, faint and teal, the near ones large and silver, and each is grown slowly from its root, branch
// tip by branch tip, in the order the string is read. Every tree turns by a slightly different angle, so no two are alike. A
// teal mist lies along the ground, a pale moon hangs behind the trees, and a few silver motes drift in the dusk.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3535;
  const ITERATIONS = 3;
  const RULE = 'FF+[+F-F-F]-[-F+F+F]';
  const CYCLE = 240;
  const SPEED = 24; // pixels of branch grown a second, at the base size
  // Ranks, far to near: how many trees, how tall (share of the window height), their ground line, and their look.
  const RANKS = [
    { count: 8, tall: 0.34, ground: 0.78, color: [64, 140, 150], alpha: 0.5, width: 0.9, start: 0 },
    { count: 6, tall: 0.5, ground: 0.86, color: [126, 176, 184], alpha: 0.68, width: 1.2, start: 14 },
    { count: 3, tall: 0.78, ground: 0.97, color: [218, 230, 236], alpha: 0.9, width: 1.7, start: 30 },
  ];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let segs = [];
  let cursor = 0;
  let active = [];
  let backdrop = null;
  let front = null;
  let forest = null;
  let forestCtx = null;
  let motes = [];

  function expand() {
    let s = 'F';
    for (let i = 0; i < ITERATIONS; i++) {
      let out = '';
      for (let k = 0; k < s.length; k++) out += s[k] === 'F' ? RULE : s[k];
      s = out;
    }
    return s;
  }
  const PROGRAM = expand();

  // Read the string with a turtle, giving the segments of one tree in its own units.
  function growTree(angleStep) {
    const out = [];
    let x = 0;
    let y = 0;
    let a = -Math.PI / 2;
    let d = 0;
    let cum = 0;
    const stack = [];
    let minY = 0;
    let maxX = 0;
    let minX = 0;
    for (let i = 0; i < PROGRAM.length; i++) {
      const c = PROGRAM[i];
      if (c === 'F') {
        const len = Math.pow(0.9, d);
        const nx = x + Math.cos(a) * len;
        const ny = y + Math.sin(a) * len;
        out.push({ x0: x, y0: y, x1: nx, y1: ny, c0: cum, c1: cum + len, d: d });
        cum += len;
        x = nx;
        y = ny;
        if (y < minY) minY = y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      } else if (c === '+') a += angleStep + rng.range(-0.07, 0.07);
      else if (c === '-') a -= angleStep + rng.range(-0.07, 0.07);
      else if (c === '[') { stack.push([x, y, a, d, cum]); d++; }
      else if (c === ']') { const p = stack.pop(); x = p[0]; y = p[1]; a = p[2]; d = p[3]; cum = p[4]; }
    }
    return { segs: out, height: -minY, minX: minX, maxX: maxX };
  }

  function build() {
    segs = [];
    for (let r = 0; r < RANKS.length; r++) {
      const rank = RANKS[r];
      for (let n = 0; n < rank.count; n++) {
        const tree = growTree(rng.range(0.34, 0.46));
        const s = (h * rank.tall * rng.range(0.82, 1.1)) / tree.height;
        const gx = (-0.03 + 1.06 * ((n + rng.range(0.1, 0.9)) / rank.count)) * w;
        const gy = h * rank.ground + rng.range(-0.012, 0.012) * h;
        const start = rank.start + rng.range(0, 12);
        for (let i = 0; i < tree.segs.length; i++) {
          const q = tree.segs[i];
          segs.push({
            x0: gx + q.x0 * s, y0: gy + q.y0 * s, x1: gx + q.x1 * s, y1: gy + q.y1 * s,
            t0: start + (q.c0 * s) / (SPEED * unit), t1: start + (q.c1 * s) / (SPEED * unit),
            rank: r, d: q.d,
          });
        }
      }
    }
    segs.sort(function (a, b) { return a.t0 - b.t0; });
  }

  function strokeSeg(c, s, frac) {
    const rank = RANKS[s.rank];
    const x1 = s.x0 + (s.x1 - s.x0) * frac;
    const y1 = s.y0 + (s.y1 - s.y0) * frac;
    c.beginPath();
    c.moveTo(s.x0, s.y0);
    c.lineTo(x1, y1);
    c.lineWidth = Math.max(0.6, rank.width * Math.pow(0.8, s.d) * unit * 1.4);
    c.strokeStyle = 'rgba(' + rank.color[0] + ',' + rank.color[1] + ',' + rank.color[2] + ',' + (rank.alpha * (0.6 + 0.4 * Math.pow(0.8, s.d))).toFixed(2) + ')';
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
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0a0f12');
      g.addColorStop(0.6, '#11222a');
      g.addColorStop(0.85, '#1b3a40');
      g.addColorStop(1, '#0a1416');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // The moon, pale silver with a wide halo.
      const mx = w * rng.range(0.62, 0.78);
      const my = h * 0.22;
      const hg = c.createRadialGradient(mx, my, 0, mx, my, h * 0.4);
      hg.addColorStop(0, 'rgba(214, 228, 234, 0.3)');
      hg.addColorStop(1, 'rgba(214, 228, 234, 0)');
      c.fillStyle = hg;
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(226, 236, 240, 0.85)';
      c.beginPath();
      c.arc(mx, my, h * 0.04, 0, TAU);
      c.fill();
    });
    front = Gallery.layer(ctx, function (c) {
      // The mist along the ground, and the vignette.
      const g = c.createLinearGradient(0, h * 0.6, 0, h);
      g.addColorStop(0, 'rgba(60, 140, 150, 0)');
      g.addColorStop(0.6, 'rgba(60, 140, 150, 0.2)');
      g.addColorStop(1, 'rgba(8, 18, 20, 0.85)');
      c.fillStyle = g;
      c.fillRect(0, h * 0.6, w, h * 0.4);
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    forest = Gallery.layer(ctx, function () {});
    forestCtx = forest.getContext('2d');
    forestCtx.lineCap = 'round';
    motes = [];
    for (let i = 0; i < 34; i++) motes.push({ x: rng.range(0, w), y: rng.range(0.2, 0.95) * h, v: rng.range(3, 9), s: rng.range(0.6, 1.5), ph: rng.range(0, TAU) });
  }

  function draw(ctx, size, dt, time) {
    while (cursor < segs.length && segs[cursor].t0 <= time) { active.push(segs[cursor]); cursor++; }
    const still = [];
    for (let i = 0; i < active.length; i++) {
      if (active[i].t1 <= time) strokeSeg(forestCtx, active[i], 1); else still.push(active[i]);
    }
    active = still;

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.drawImage(forest, 0, 0, size.width, size.height);
    ctx.lineCap = 'round';
    for (let i = 0; i < active.length; i++) {
      const s = active[i];
      strokeSeg(ctx, s, Math.max(0, Math.min(1, (time - s.t0) / (s.t1 - s.t0))));
    }
    ctx.drawImage(front, 0, 0, size.width, size.height);

    const stepT = Math.min(dt, 0.05);
    ctx.fillStyle = 'rgba(214, 228, 234, 0.5)';
    ctx.beginPath();
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      m.y -= m.v * stepT * unit;
      m.x += Math.sin(time * 0.3 + m.ph) * 4 * stepT * unit;
      if (m.y < -4) { m.y = h + 4; m.x = rng.range(0, w); }
      ctx.moveTo(m.x + m.s * unit, m.y);
      ctx.arc(m.x, m.y, m.s * unit, 0, TAU);
    }
    ctx.fill();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
