// The Kelp Writes Its Ivory Grammar Up From the Indigo Floor: an L system that grows over time,
// read as the deep ocean. An L system is a string rewritten by rules. Here the axiom is X and
// the rules are F -> FF (a branch doubles in length) and X -> F[+X][-X]FX (a growing tip makes
// a stem, two side shoots, and a tip of its own). After five rewrites the string is read by a
// turtle: F draws a stem, + and - turn, [ and ] save and restore the turtle at a fork. The
// result is a branching sea-fan. Each fan here keeps its tree of stems, and the picture is the
// fan being grown: every tip advances at one speed from the seabed, so the trunk lengthens and
// the side shoots follow, until the whole fan stands, swaying a little in the current. Ivory
// lines on deep indigo, with light falling from above and marine snow sinking.
//
// A tree's shape is fixed by its seed; each frame is a pure function of `time`.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 5918;
  const GROW_SECONDS = 105; // time for the fans to stand fully grown
  const ITERATIONS = 6;
  const SHRINK = 0.84; // each fork makes its stems this much shorter
  const DEPTHS = 7; // line widths, trunk to twig

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const thumb = document.documentElement.classList.contains('is-thumb');

  let w = 0;
  let h = 0;
  let unit = 1;
  let trees = [];
  let snow = [];
  let sky = null;
  let shafts = null;
  let floor = null;
  let veil = null;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  // Rewrites the axiom `iters` times.
  function rewrite(rule, iters) {
    let s = 'X';
    for (let i = 0; i < iters; i++) {
      let out = '';
      for (let k = 0; k < s.length; k++) {
        const ch = s[k];
        out += ch === 'X' ? rule : ch;
      }
      s = out;
    }
    return s;
  }

  // Reads the string with a turtle and returns the tree as runs of stem: each with a parent,
  // a turn relative to that parent, a length, and a depth in forks.
  function build(rng, rule, angle, targetHeight) {
    const str = rewrite(rule, ITERATIONS);
    const parent = [];
    const rel = [];
    const len = [];
    const depth = [];
    const heading = [];
    let st = { h: -Math.PI / 2, parent: -1, run: -1, depth: 0 };
    const stack = [];
    for (let k = 0; k < str.length; k++) {
      const ch = str[k];
      if (ch === 'F') {
        if (st.run === -1) {
          parent.push(st.parent);
          rel.push(st.h - (st.parent >= 0 ? heading[st.parent] : 0));
          len.push(Math.pow(SHRINK, st.depth));
          depth.push(st.depth);
          heading.push(st.h);
          st.run = parent.length - 1;
        } else {
          len[st.run] += Math.pow(SHRINK, st.depth);
        }
      } else {
        if (st.run !== -1) {
          st.parent = st.run;
          st.run = -1;
        }
        if (ch === '+') st.h += angle * (1 + rng.range(-0.25, 0.25));
        else if (ch === '-') st.h -= angle * (1 + rng.range(-0.25, 0.25));
        else if (ch === '[') {
          stack.push({ h: st.h, parent: st.parent, run: -1, depth: st.depth });
          st.depth += 1;
        } else if (ch === ']') {
          st = stack.pop();
        }
      }
    }
    const n = parent.length;

    // Measure the tree at rest, to scale it to the height asked for.
    const ax = new Float32Array(n);
    const ex = new Float32Array(n);
    const ey = new Float32Array(n);
    let minY = 0;
    for (let i = 0; i < n; i++) {
      const p = parent[i];
      const a = (p >= 0 ? ax[p] : 0) + rel[i];
      ax[i] = a;
      const sx = p >= 0 ? ex[p] : 0;
      const sy = p >= 0 ? ey[p] : 0;
      ex[i] = sx + Math.cos(a) * len[i];
      ey[i] = sy + Math.sin(a) * len[i];
      if (ey[i] < minY) minY = ey[i];
    }
    const scale = targetHeight / -minY;
    const dist0 = new Float32Array(n);
    const leaf = new Uint8Array(n).fill(1);
    let maxDist = 0;
    const L = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      L[i] = len[i] * scale;
      const p = parent[i];
      if (p >= 0) leaf[p] = 0;
      dist0[i] = p >= 0 ? dist0[p] + L[p] : 0;
      if (dist0[i] + L[i] > maxDist) maxDist = dist0[i] + L[i];
    }
    return {
      n: n,
      parent: Int32Array.from(parent),
      rel: Float32Array.from(rel),
      len: L,
      depth: Uint8Array.from(depth),
      dist0: dist0,
      leaf: leaf,
      maxDist: maxDist,
      AA: new Float32Array(n),
      SX: new Float32Array(n),
      SY: new Float32Array(n),
      EX: new Float32Array(n),
      EY: new Float32Array(n),
    };
  }

  const RULES = ['F[+X][-X]FX', 'F[+X]F[-X]X', 'F[+X][-X]F[+X]X'];

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    const rng = Gallery.createRandom(seed);

    // Near fans, big and bright, across the floor; far fans behind them, small and faint.
    const spec = [];
    const nNear = thumb ? 3 : 7;
    for (let i = 0; i < nNear; i++) {
      const x = ((i + 0.5) / nNear) * w + rng.range(-0.04, 0.04) * w;
      spec.push({ x: x, hgt: h * rng.range(0.62, 0.9), far: false });
    }
    const nFar = thumb ? 0 : 6;
    for (let i = 0; i < nFar; i++) {
      spec.push({ x: ((i + 0.3) / nFar) * w + rng.range(-0.05, 0.05) * w, hgt: h * rng.range(0.3, 0.5), far: true });
    }
    trees = spec.map(function (s, k) {
      const t = build(rng, RULES[k % RULES.length], rng.range(0.4, 0.58), s.hgt);
      t.x = s.x;
      t.y = h * (s.far ? 0.9 : 0.95);
      t.far = s.far;
      t.ph = rng.range(0, TAU);
      t.delay = rng.range(0, 14); // seconds before this fan begins to grow
      t.speed = rng.range(0.85, 1.15);
      return t;
    });
    // Far fans are drawn first.
    trees.sort(function (a, b) { return (b.far ? 1 : 0) - (a.far ? 1 : 0); });

    snow = [];
    for (let i = 0; i < (thumb ? 30 : 140); i++) {
      snow.push({
        x: rng.next(),
        y: rng.next(),
        v: rng.range(0.004, 0.012),
        sway: rng.range(0.004, 0.014),
        f: rng.range(0.2, 0.6),
        p: rng.range(0, TAU),
        r: rng.range(0.5, 1.5) * unit,
        a: rng.range(0.2, 0.55),
      });
    }

    sky = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#16215a');
      g.addColorStop(0.45, '#0d1642');
      g.addColorStop(1, '#050920');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    shafts = layer(ctx, function (c) {
      // Slanted columns of light falling from the surface.
      for (let i = 0; i < 6; i++) {
        const x0 = ((i + 0.4) / 6) * w + rng.range(-0.05, 0.05) * w;
        const top = rng.range(0.05, 0.14) * w;
        const bot = rng.range(0.14, 0.26) * w;
        const slant = h * 0.35;
        const g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(150, 170, 240, ' + rng.range(0.07, 0.12) + ')');
        g.addColorStop(0.7, 'rgba(150, 170, 240, 0.01)');
        g.addColorStop(1, 'rgba(150, 170, 240, 0)');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(x0 - top / 2, 0);
        c.lineTo(x0 + top / 2, 0);
        c.lineTo(x0 + slant + bot / 2, h);
        c.lineTo(x0 + slant - bot / 2, h);
        c.closePath();
        c.fill();
      }
    });
    floor = layer(ctx, function (c) {
      c.fillStyle = '#04071a';
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) {
        c.lineTo(x, h * 0.955 + Math.sin(x / w * 6 + 1) * h * 0.012 + Math.sin(x / w * 19) * h * 0.004);
      }
      c.lineTo(w, h);
      c.fill();
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(1, 2, 12, 0.66)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  // Poses a tree at `time` (sway) and draws it grown to `time` (growth).
  function drawTree(ctx, t, time) {
    const g = clamp((time - t.delay) / GROW_SECONDS, 0, 1);
    if (g <= 0) return;
    // Growth distance: all tips advance together, easing as the fan nears full height.
    const G = t.maxDist * Math.pow(g, 0.9) * t.speed * 1.02;
    const far = t.far;
    const widthK = (far ? 0.55 : 1) * unit;
    const alpha = far ? 0.4 : 1;
    const paths = [];
    for (let d = 0; d < DEPTHS; d++) paths.push(new Path2D());
    const tips = new Path2D();
    const leaves = new Path2D();
    let anyTip = false;
    const sway = 0.03 * (far ? 0.7 : 1);
    for (let i = 0; i < t.n; i++) {
      const p = t.parent[i];
      const sx = p >= 0 ? t.EX[p] : t.x;
      const sy = p >= 0 ? t.EY[p] : t.y;
      const a = (p >= 0 ? t.AA[p] : 0) + t.rel[i] + Math.sin(time * 0.33 + t.ph + t.dist0[i] * 0.006) * sway * (0.35 + 0.22 * t.depth[i]);
      t.AA[i] = a;
      const ex = sx + Math.cos(a) * t.len[i];
      const ey = sy + Math.sin(a) * t.len[i];
      t.EX[i] = ex;
      t.EY[i] = ey;
      const f = clamp((G - t.dist0[i]) / t.len[i], 0, 1);
      if (f <= 0) continue;
      const px = sx + (ex - sx) * f;
      const py = sy + (ey - sy) * f;
      const d = Math.min(t.depth[i], DEPTHS - 1);
      paths[d].moveTo(sx, sy);
      paths[d].lineTo(px, py);
      if (f < 1) {
        tips.moveTo(px + 2.2 * widthK, py);
        tips.arc(px, py, 2.2 * widthK, 0, TAU);
        anyTip = true;
      } else if (t.leaf[i]) {
        leaves.moveTo(ex + 1.5 * widthK, ey);
        leaves.arc(ex, ey, 1.5 * widthK, 0, TAU);
      }
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Glow, then lines, trunk first.
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(190, 200, 255,' + 0.05 * alpha + ')';
    for (let d = 0; d < DEPTHS; d++) {
      ctx.lineWidth = (7 - d * 0.6) * widthK;
      ctx.stroke(paths[d]);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (let d = 0; d < DEPTHS; d++) {
      ctx.lineWidth = Math.max(0.7, 3.6 - d * 0.5) * widthK;
      ctx.strokeStyle = 'rgba(242, 234, 214,' + (0.95 - d * 0.06) * alpha + ')';
      ctx.stroke(paths[d]);
    }
    ctx.fillStyle = 'rgba(252, 246, 228,' + 0.85 * alpha + ')';
    ctx.fill(leaves);
    if (anyTip) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255, 250, 235, 0.9)';
      ctx.fill(tips);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function draw(ctx, size, dt, time) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(sky, 0, 0, size.width, size.height);
    // The light shafts drift very slowly sideways.
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(time * 0.12);
    ctx.drawImage(shafts, Math.sin(time * 0.03) * size.width * 0.03, 0, size.width, size.height);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    for (const t of trees) drawTree(ctx, t, time);

    ctx.drawImage(floor, 0, 0, size.width, size.height);

    // Marine snow.
    ctx.fillStyle = 'rgb(236, 232, 244)';
    for (const p of snow) {
      const y = ((p.y + p.v * time) % 1.06) - 0.03;
      const x = p.x + p.sway * Math.sin(time * p.f + p.p);
      ctx.globalAlpha = p.a * (0.6 + 0.4 * Math.sin(time * 0.8 + p.p));
      ctx.beginPath();
      ctx.arc(x * size.width, y * size.height, p.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: GROW_SECONDS + 75, // the fans stand and sway for a while, then the water clears and they grow again
  });
})();
