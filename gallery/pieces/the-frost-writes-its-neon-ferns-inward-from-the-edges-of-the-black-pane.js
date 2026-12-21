// The Frost Writes Its Neon Ferns Inward from the Edges of the Black Pane: an L system that grows over time, read as
// frost on a window, in neon colours on near black. An L system is a string rewritten again and again by fixed
// rules and then read as drawing orders: F draws a step, + and - turn, [ and ] save and restore the place. The
// rule used here, F becomes FF-[-F+F+F]+[+F-F-F], branches every step into a pair of side shoots, and four
// rounds of it make a small tree of about four thousand strokes. Eleven of them are rooted along the edges of
// the window, each pointing inward and each given its own small random turns, so no two are alike. They grow
// as a front: a stroke appears when the growth has travelled far enough along the path from its root,
// so every fern spreads from the glass edge inward, trunk first, then twigs, in neon cyan, magenta, lime and violet.
// Each stroke is drawn twice, a wide faint glow and a fine bright line, as light through ice.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 7878;
  const ROOTS = 11;
  const ITER = 4;
  const GROW = 85; // seconds for the growth front to reach the tips
  const HOLD = 16;
  const NEON = [
    [40, 240, 255],
    [255, 50, 200],
    [160, 255, 70],
    [150, 100, 255],
    [255, 140, 60],
  ];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let bg = null;
  let layerCanvas = null;
  let layerCtx = null;
  let roots = [];
  let clock = 0;
  let str = '';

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
    let s = 'F';
    for (let i = 0; i < ITER; i++) {
      let out = '';
      for (let k = 0; k < s.length; k++) out += s[k] === 'F' ? 'FF-[-F+F+F]+[+F-F-F]' : s[k];
      s = out;
    }
    return s;
  }

  // Reads the string into strokes: x0, y0, x1, y1, depth, distance from the root.
  function build(angle0, turn) {
    const segs = [];
    const stack = [];
    let x = 0;
    let y = 0;
    let a = angle0;
    let depth = 0;
    let dist = 0;
    for (let k = 0; k < str.length; k++) {
      const ch = str[k];
      if (ch === 'F') {
        const len = 0.8 + rng.next() * 0.4;
        const nx = x + Math.cos(a) * len;
        const ny = y + Math.sin(a) * len;
        dist += len;
        segs.push([x, y, nx, ny, depth, dist]);
        x = nx;
        y = ny;
      } else if (ch === '+') a += turn * (0.85 + rng.next() * 0.3);
      else if (ch === '-') a -= turn * (0.85 + rng.next() * 0.3);
      else if (ch === '[') { stack.push([x, y, a, depth, dist]); depth++; }
      else if (ch === ']') { const s = stack.pop(); x = s[0]; y = s[1]; a = s[2]; depth = s[3]; dist = s[4]; }
    }
    return segs;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    clock = 0;
    str = expand();
    roots = [];
    const short = Math.min(w, h);
    // Roots along the four edges, each pointing in.
    const places = [];
    for (let k = 0; k < ROOTS; k++) {
      const edge = k % 4;
      const f = 0.12 + 0.76 * ((Math.floor(k / 4) + rng.next() * 0.8) / 3);
      if (edge === 0) places.push({ x: w * f, y: h + 4, a: -Math.PI / 2 });
      else if (edge === 1) places.push({ x: -4, y: h * f, a: 0 });
      else if (edge === 2) places.push({ x: w * f, y: -4, a: Math.PI / 2 });
      else places.push({ x: w + 4, y: h * f, a: Math.PI });
    }
    for (let k = 0; k < ROOTS; k++) {
      const p = places[k];
      const segs = build(p.a + rng.range(-0.25, 0.25), (rng.range(21, 27) * Math.PI) / 180);
      let rmax = 1;
      let dmax = 1;
      for (let i = 0; i < segs.length; i++) {
        rmax = Math.max(rmax, Math.hypot(segs[i][2], segs[i][3]));
        dmax = Math.max(dmax, segs[i][5]);
      }
      const scale = (short * rng.range(0.55, 0.75)) / rmax;
      const order = segs.map(function (s, i) { return i; }).sort(function (i, j) { return segs[i][5] - segs[j][5]; });
      roots.push({
        x: p.x, y: p.y, segs: segs, order: order, scale: scale, dmax: dmax,
        shown: 0, colour: NEON[k % NEON.length], delay: rng.range(0, 14),
      });
    }
    layerCanvas = document.createElement('canvas');
    layerCanvas.width = ctx.canvas.width;
    layerCanvas.height = ctx.canvas.height;
    layerCtx = layerCanvas.getContext('2d');
    layerCtx.setTransform(ctx.getTransform());
    layerCtx.lineCap = 'round';
    layerCtx.globalCompositeOperation = 'lighter';
    bg = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      g.addColorStop(0, '#0a0d14');
      g.addColorStop(1, '#030407');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
  }

  function draw(ctx, size, dt, time) {
    clock = time;
    for (let r = 0; r < roots.length; r++) {
      const root = roots[r];
      const front = Math.max(0, ((time - root.delay) / GROW)) * root.dmax;
      let upto = root.shown;
      while (upto < root.order.length && root.segs[root.order[upto]][5] <= front) upto++;
      if (upto === root.shown) continue;
      const wide = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
      for (let i = root.shown; i < upto; i++) {
        const s = root.segs[root.order[i]];
        const b = Math.min(3, s[4]);
        wide[b].moveTo(root.x + s[0] * root.scale, root.y + s[1] * root.scale);
        wide[b].lineTo(root.x + s[2] * root.scale, root.y + s[3] * root.scale);
      }
      const c = root.colour;
      for (let b = 0; b < 4; b++) {
        const core = Math.max(0.7, (2.0 - b * 0.4) * unit);
        layerCtx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.1)';
        layerCtx.lineWidth = core * 4.5;
        layerCtx.stroke(wide[b]);
        layerCtx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (0.85 - b * 0.1).toFixed(2) + ')';
        layerCtx.lineWidth = core;
        layerCtx.stroke(wide[b]);
      }
      root.shown = upto;
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);
    ctx.drawImage(layerCanvas, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 200,
    done: function () {
      return clock > GROW + 14 + HOLD;
    },
    setup: setup,
    draw: draw,
  });
})();
