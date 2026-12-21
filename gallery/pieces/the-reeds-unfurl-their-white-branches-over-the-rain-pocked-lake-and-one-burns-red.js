// The Reeds Unfurl Their White Branches Over the Rain-Pocked Lake and One Burns Red: an L system that grows
// over time, read as rain on a lake, in off white and one vivid red on near black. An L system is a
// string of symbols rewritten again and again by fixed rules, then read as drawing orders: F draws a step, + and -
// turn, [ and ] save and restore the position. The rule here, X becomes F+[[X]-X]-F[-FX]+X and F becomes FF, grows
// a branching weed, and seven of them, each turned a little differently, stand on a far shore. They are drawn in
// the order the string makes them, so each grows from its root out to its finest twigs, slowly. One is vivid
// red. The lake below holds their faint upside-down reflections, and rain falls in thin streaks, each drop
// opening a pair of off-white ellipses on the water that widen and fade.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 2112;
  const PLANTS = 7;
  const ITER = 5;
  const GROW_SECONDS = 75;
  const HOLD = 22;
  const OFF_WHITE = '236, 232, 220';
  const RED = '232, 33, 46';
  const RAIN = 110;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let shore = 0;
  let bg = null;
  let plantLayer = null;
  let plantCtx = null;
  let plants = [];
  let ripples = [];
  let drops = [];
  let spawn = 0;
  let clock = 0;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function expand() {
    let s = 'X';
    for (let i = 0; i < ITER; i++) {
      let out = '';
      for (let k = 0; k < s.length; k++) {
        const ch = s[k];
        out += ch === 'X' ? 'F+[[X]-X]-F[-FX]+X' : ch === 'F' ? 'FF' : ch;
      }
      s = out;
    }
    return s;
  }

  // Reads the string as turtle orders and returns segments: x0, y0, x1, y1, depth.
  function build(str, angle) {
    const segs = [];
    const stack = [];
    let x = 0;
    let y = 0;
    let a = -Math.PI / 2;
    let depth = 0;
    for (let k = 0; k < str.length; k++) {
      const ch = str[k];
      if (ch === 'F') {
        const nx = x + Math.cos(a);
        const ny = y + Math.sin(a);
        segs.push(x, y, nx, ny, depth);
        x = nx;
        y = ny;
      } else if (ch === '+') a += angle;
      else if (ch === '-') a -= angle;
      else if (ch === '[') { stack.push(x, y, a, depth); depth++; }
      else if (ch === ']') { depth = stack.pop(); a = stack.pop(); y = stack.pop(); x = stack.pop(); }
    }
    return segs;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    shore = h * 0.6;
    clock = 0;
    spawn = 0;
    const str = expand();
    plants = [];
    const redIndex = 3;
    for (let p = 0; p < PLANTS; p++) {
      const segs = build(str, (rng.range(19, 29) * Math.PI) / 180);
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      for (let i = 0; i < segs.length; i += 5) {
        minX = Math.min(minX, segs[i], segs[i + 2]);
        maxX = Math.max(maxX, segs[i], segs[i + 2]);
        minY = Math.min(minY, segs[i + 1], segs[i + 3]);
      }
      const target = shore * rng.range(0.55, 0.92);
      const scale = target / -minY;
      const cx = w * (0.08 + (p + rng.range(0.1, 0.9)) / PLANTS * 0.84);
      const mid = (minX + maxX) / 2;
      const count = segs.length / 5;
      const xs = new Float32Array(segs.length);
      for (let i = 0; i < segs.length; i += 5) {
        xs[i] = cx + (segs[i] - mid) * scale;
        xs[i + 1] = shore + segs[i + 1] * scale;
        xs[i + 2] = cx + (segs[i + 2] - mid) * scale;
        xs[i + 3] = shore + segs[i + 3] * scale;
        xs[i + 4] = segs[i + 4];
      }
      plants.push({ s: xs, count: count, drawn: 0, red: p === redIndex, delay: rng.range(0, 10), width: scale });
    }
    plantLayer = document.createElement('canvas');
    plantLayer.width = ctx.canvas.width;
    plantLayer.height = ctx.canvas.height;
    plantCtx = plantLayer.getContext('2d');
    plantCtx.setTransform(ctx.getTransform());
    plantCtx.lineCap = 'round';
    ripples = [];
    drops = [];
    for (let k = 0; k < RAIN; k++) drops.push({ x: rng.range(0, w), y: rng.range(0, shore), v: rng.range(380, 620), l: rng.range(10, 26) });

    bg = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#08090c');
      g.addColorStop(0.6, '#0e1014');
      g.addColorStop(0.6, '#07080b');
      g.addColorStop(1, '#030405');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(' + OFF_WHITE + ', 0.28)';
      c.lineWidth = Math.max(0.8, unit);
      c.beginPath();
      c.moveTo(0, shore);
      c.lineTo(w, shore);
      c.stroke();
    });
  }

  function draw(ctx, size, dt, time) {
    clock = time;
    const step = Math.min(dt, 0.05);

    // Grow each plant by drawing the next segments of its string.
    for (let p = 0; p < plants.length; p++) {
      const pl = plants[p];
      const want = Math.min(pl.count, Math.floor(Math.max(0, time - pl.delay) / GROW_SECONDS * pl.count));
      if (want > pl.drawn) {
        plantCtx.strokeStyle = 'rgba(' + (pl.red ? RED : OFF_WHITE) + ',' + (pl.red ? 0.95 : 0.8) + ')';
        let lastW = -1;
        plantCtx.beginPath();
        for (let i = pl.drawn; i < want; i++) {
          const o = i * 5;
          const lw = Math.max(0.7, 2.4 - pl.s[o + 4] * 0.4) * unit;
          if (lw !== lastW) {
            if (lastW > 0) plantCtx.stroke();
            plantCtx.beginPath();
            plantCtx.lineWidth = lw;
            lastW = lw;
          }
          plantCtx.moveTo(pl.s[o], pl.s[o + 1]);
          plantCtx.lineTo(pl.s[o + 2], pl.s[o + 3]);
        }
        plantCtx.stroke();
        pl.drawn = want;
      }
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);
    ctx.drawImage(plantLayer, 0, 0, size.width, size.height);

    // The reflection: the plants upside down in the lake, faint.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, shore, w, h - shore);
    ctx.clip();
    ctx.translate(0, shore * 2);
    ctx.scale(1, -1);
    ctx.globalAlpha = 0.2;
    ctx.drawImage(plantLayer, 0, 0, size.width, size.height);
    ctx.restore();

    // Rain falls in thin streaks, and each drop that reaches the lake opens ripples.
    ctx.strokeStyle = 'rgba(' + OFF_WHITE + ', 0.22)';
    ctx.lineWidth = Math.max(0.7, 0.8 * unit);
    ctx.beginPath();
    for (let k = 0; k < drops.length; k++) {
      const d = drops[k];
      d.y += d.v * step * unit;
      d.x -= d.v * 0.08 * step * unit;
      if (d.y > shore) {
        d.y = rng.range(-40, 0);
        d.x = rng.range(0, w * 1.05);
      }
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x + d.l * 0.08 * unit, d.y - d.l * unit);
    }
    ctx.stroke();
    spawn += step * 2.6;
    while (spawn >= 1) {
      spawn -= 1;
      const depth = Math.pow(rng.next(), 0.8);
      const y = shore + 12 * unit + depth * (h - shore - 20 * unit);
      ripples.push({ x: rng.range(0, w), y: y, age: 0, scale: 0.4 + depth, life: rng.range(4, 6.5) });
    }
    ctx.lineWidth = Math.max(0.8, unit);
    for (let k = ripples.length - 1; k >= 0; k--) {
      const r = ripples[k];
      r.age += step;
      if (r.age >= r.life) { ripples.splice(k, 1); continue; }
      const u = r.age / r.life;
      for (let ring = 0; ring < 2; ring++) {
        const uu = u - ring * 0.12;
        if (uu <= 0) continue;
        const rx = (6 + uu * 90) * unit * r.scale;
        ctx.strokeStyle = 'rgba(' + OFF_WHITE + ',' + (0.55 * (1 - uu) * (1 - uu)).toFixed(3) + ')';
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, rx, rx * 0.26, 0, 0, TAU);
        ctx.stroke();
      }
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 200,
    done: function () {
      return clock > GROW_SECONDS + 10 + HOLD;
    },
    setup: setup,
    draw: draw,
  });
})();
