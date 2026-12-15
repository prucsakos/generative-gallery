// Every Branch Ends in a Star the Cartographer Forgot to Name: recursive fractal
// branching drawn as an old star chart on pale vellum. A tall constellation tree
// (built with Gallery.growBranchTree) grows branch by branch, each branch ending
// in a printed star; two lesser trees stand in the corners. Pastel lines shift
// slowly along the palette, the trees sway, and a degree ring turns behind them.
// Every frame is a pure function of `time`, so a resize only rebuilds the layout.
(function () {
  'use strict';

  const DEFAULT_SEED = 2203;
  const TAU = Math.PI * 2;
  const INK = '77, 70, 56';
  const STOPS = ['#8d9be0', '#b690dc', '#e58fb0', '#f3a37f', '#e4b84e', '#8fcf9f', '#6fc6cc']
    .map(function (h) {
      const n = parseInt(h.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    });
  const GREEK = ['α', 'β', 'γ', 'δ', 'ε', 'ζ', 'η', 'θ', 'ι', 'κ'];
  const GROW_BASE = 4.2; // seconds the trunk takes; each level is 0.84 of the last
  const SWAY = 0.05; // radians of sway at the tips of the hero tree
  const COLOUR_PERIOD = 260; // seconds for the palette to travel once round

  const params = new URLSearchParams(location.search);
  const preview = params.has('preview');
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const headStart = preview ? 16 : 3.5; // growth already under way when the page opens

  let trees = [];
  let ground = null;
  let field = [];
  let centre = { x: 0, y: 0 };
  let ringRadius = 0;
  let unit = 1;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function smooth(a, b, v) {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function colourAt(f) {
    const x = (((f % 1) + 1) % 1) * STOPS.length;
    const i = Math.floor(x);
    const t = x - i;
    const a = STOPS[i % STOPS.length];
    const b = STOPS[(i + 1) % STOPS.length];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function rgba(c, a) {
    return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + a + ')';
  }

  // One tree in unit lengths (trunk = 1): structure from growBranchTree plus a
  // growth schedule, sway phases and a resting-pose bounding box.
  function buildTree(rngSeed, maxDepth, halfAngle, thin) {
    const rng = Gallery.createRandom(rngSeed);
    const nodes = Gallery.growBranchTree(rng, {
      maxDepth: maxDepth,
      trunkLength: 1,
      trunkWidth: 1,
      widthRatio: 0.8,
      lengthMin: 0.72,
      lengthMax: 0.86,
      spreadMin: halfAngle * 1.7,
      spreadMax: halfAngle * 2.2,
      threeWayChance: 0.12,
    });
    const n = nodes.length;
    const t = {
      n: n,
      maxD: maxDepth,
      parent: new Int32Array(n),
      depth: new Uint8Array(n),
      rel: new Float32Array(n),
      len: new Float32Array(n),
      bend: new Float32Array(n),
      ph1: new Float32Array(n),
      ph2: new Float32Array(n),
      w1: new Float32Array(n),
      w2: new Float32Array(n),
      start: new Float32Array(n),
      dur: new Float32Array(n),
      bright: new Uint8Array(n),
      dir: new Float32Array(n),
      tx: new Float32Array(n),
      ty: new Float32Array(n),
      g: new Float32Array(n),
      radius: new Float32Array(n),
      byDepth: [],
      label: new Int8Array(n).fill(-1),
      thin: thin,
    };
    const lists = [];
    for (let d = 0; d <= maxDepth; d++) lists.push([]);
    let labelled = 0;
    for (let i = 0; i < n; i++) {
      const nd = nodes[i];
      t.parent[i] = nd.parent;
      t.depth[i] = nd.depth;
      t.rel[i] = nd.angle;
      t.len[i] = nd.length;
      t.bend[i] = (rng.next() - 0.5) * 0.14;
      t.ph1[i] = nd.phase;
      t.ph2[i] = rng.range(0, TAU);
      t.w1[i] = rng.range(0.16, 0.34);
      t.w2[i] = rng.range(0.3, 0.55);
      t.bright[i] = rng.next() < 0.09 ? 1 : 0;
      t.dur[i] = GROW_BASE * Math.pow(0.84, nd.depth);
      const p = nd.parent;
      t.start[i] = p < 0 ? 0 : t.start[p] + t.dur[p] * 0.9 + rng.next() * 0.5 * t.dur[i];
      lists[nd.depth].push(i);
      if (nd.depth <= 3 && labelled < GREEK.length) t.label[i] = labelled++;
    }
    t.byDepth = lists.map(function (l) {
      return Int32Array.from(l);
    });

    // Resting pose, for fitting the tree to the window.
    const x = new Float32Array(n);
    const y = new Float32Array(n);
    const dir = new Float32Array(n);
    let minX = 0, maxX = 0, minY = 0;
    for (let i = 0; i < n; i++) {
      const p = t.parent[i];
      const sx = p < 0 ? 0 : x[p];
      const sy = p < 0 ? 0 : y[p];
      dir[i] = (p < 0 ? -Math.PI / 2 : dir[p]) + t.rel[i];
      x[i] = sx + Math.cos(dir[i]) * t.len[i];
      y[i] = sy + Math.sin(dir[i]) * t.len[i];
      minX = Math.min(minX, x[i]);
      maxX = Math.max(maxX, x[i]);
      minY = Math.min(minY, y[i]);
    }
    t.minX = minX;
    t.maxX = maxX;
    t.height = -minY;
    return t;
  }

  function place(tree, rootX, rootY, scale, alpha, sway) {
    tree.rootX = rootX;
    tree.rootY = rootY;
    tree.scale = scale;
    tree.alpha = alpha;
    tree.sway = sway;
    for (let i = 0; i < tree.n; i++) {
      const d = tree.depth[i];
      tree.radius[i] = Math.max(1, 4.6 * unit * Math.pow(0.78, d)) * (tree.bright[i] ? 1.35 : 1) * (tree.thin ? 0.8 : 1);
    }
  }

  function setup(ctx, size) {
    const w = size.width;
    const h = size.height;
    const aspect = w / h;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    const thumb = document.documentElement.classList.contains('is-thumb');
    const half = (clamp(18 + 7 * aspect, 22, 34) * Math.PI) / 180;

    const hero = buildTree(seed, thumb ? 8 : 9, half, false);
    const hs = Math.min((0.88 * w) / (hero.maxX - hero.minX), (0.88 * h) / hero.height);
    const heroX = w / 2 - ((hero.minX + hero.maxX) / 2) * hs;
    place(hero, heroX, h * 0.965, hs, 1, SWAY);
    hero.isHero = true;
    trees = [];
    if (aspect > 1.15) {
      const side = [buildTree(seed + 11, 7, half * 0.95, true), buildTree(seed + 23, 7, half * 1.05, true)];
      const xs = [0.1, 0.9];
      side.forEach(function (tr, k) {
        const s = Math.min((0.3 * w) / (tr.maxX - tr.minX), (0.5 * h) / tr.height);
        place(tr, w * xs[k] - ((tr.minX + tr.maxX) / 2) * s, h * 0.99, s, 0.5, SWAY * 1.2);
        trees.push(tr);
      });
    }
    trees.push(hero);

    centre = { x: w / 2, y: h * 0.965 - hero.height * hs * 0.55 };
    ringRadius = Math.min(w, h) * 0.52;

    const rng = Gallery.createRandom(seed + 101);
    field = [];
    const nField = Math.round(clamp((w * h) / 4800, 90, 420));
    for (let i = 0; i < nField; i++) {
      field.push({
        x: rng.next() * w,
        y: rng.next() * h,
        r: rng.range(0.5, 1.4),
        a: rng.range(0.15, 0.45),
        plus: rng.next() < 0.06,
        tint: rng.next() < 0.18 ? colourAt(rng.next()) : null,
        tw: rng.next() < 0.14,
        ph: rng.range(0, TAU),
        sp: rng.range(0.2, 0.6),
      });
    }

    // The fixed chart: vellum, pastel washes, graticule, field stars.
    if (!ground) ground = document.createElement('canvas');
    const density = ctx.canvas.width / w;
    ground.width = ctx.canvas.width;
    ground.height = ctx.canvas.height;
    const g = ground.getContext('2d');
    g.setTransform(density, 0, 0, density, 0, 0);
    paintGround(g, w, h);
  }

  function paintGround(g, w, h) {
    const base = g.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, Math.max(w, h) * 0.75);
    base.addColorStop(0, '#f8f3e8');
    base.addColorStop(1, '#ece4d2');
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);

    const washes = [
      [0.12, 0.85, 0.5, 'rgba(243,163,127,0.16)'],
      [0.88, 0.2, 0.5, 'rgba(111,198,204,0.15)'],
      [0.2, 0.15, 0.4, 'rgba(182,144,220,0.12)'],
      [0.8, 0.9, 0.4, 'rgba(229,143,176,0.12)'],
    ];
    washes.forEach(function (s) {
      const r = s[2] * Math.max(w, h);
      const gr = g.createRadialGradient(s[0] * w, s[1] * h, 0, s[0] * w, s[1] * h, r);
      gr.addColorStop(0, s[3]);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    });

    // Graticule: concentric circles and meridians about the chart's centre.
    g.lineWidth = 0.8;
    const far = Math.hypot(w, h);
    const step = ringRadius / 4;
    for (let r = step, k = 1; r < far; r += step, k++) {
      g.strokeStyle = 'rgba(' + INK + ',' + (k % 4 === 0 ? 0.2 : 0.09) + ')';
      g.setLineDash(k % 2 ? [] : [2, 5]);
      g.beginPath();
      g.arc(centre.x, centre.y, r, 0, TAU);
      g.stroke();
    }
    g.setLineDash([]);
    g.strokeStyle = 'rgba(' + INK + ',0.07)';
    g.beginPath();
    for (let a = 0; a < 12; a++) {
      const th = (a * Math.PI) / 12;
      g.moveTo(centre.x - Math.cos(th) * far, centre.y - Math.sin(th) * far);
      g.lineTo(centre.x + Math.cos(th) * far, centre.y + Math.sin(th) * far);
    }
    g.stroke();

    // A great arc across the sheet, the ecliptic, ticked like a ruler.
    const ar = far * 0.9;
    const ax = w * 0.5;
    const ay = h * 0.1 + ar;
    g.strokeStyle = 'rgba(' + INK + ',0.22)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(ax, ay, ar, 0, TAU);
    g.stroke();
    g.lineWidth = 0.8;
    g.beginPath();
    for (let a = -0.5; a <= 0.5; a += 0.01) {
      const th = -Math.PI / 2 + a;
      const px = ax + Math.cos(th) * ar;
      const py = ay + Math.sin(th) * ar;
      const tick = Math.round(a * 100) % 5 === 0 ? 9 : 4;
      g.moveTo(px, py);
      g.lineTo(px + Math.cos(th) * -tick, py + Math.sin(th) * -tick);
    }
    g.stroke();

    // Registration crosses near the four corners.
    g.strokeStyle = 'rgba(' + INK + ',0.3)';
    g.beginPath();
    const m = Math.min(w, h) * 0.05 + 24;
    [[m, m + 40], [w - m, m + 40], [m, h - m], [w - m, h - m]].forEach(function (c) {
      g.moveTo(c[0] - 7, c[1]);
      g.lineTo(c[0] + 7, c[1]);
      g.moveTo(c[0], c[1] - 7);
      g.lineTo(c[0], c[1] + 7);
    });
    g.stroke();

    // Field stars.
    field.forEach(function (s) {
      if (s.tw) return;
      if (s.plus) {
        g.strokeStyle = 'rgba(' + INK + ',' + s.a + ')';
        g.lineWidth = 0.7;
        g.beginPath();
        g.moveTo(s.x - 3, s.y);
        g.lineTo(s.x + 3, s.y);
        g.moveTo(s.x, s.y - 3);
        g.lineTo(s.x, s.y + 3);
        g.stroke();
      } else {
        g.fillStyle = s.tint ? rgba(s.tint, s.a + 0.3) : 'rgba(' + INK + ',' + s.a + ')';
        g.beginPath();
        g.arc(s.x, s.y, s.r, 0, TAU);
        g.fill();
      }
    });
  }

  // Poses a tree at growth-clock `gc` and time `time`.
  function pose(tree, gc, time) {
    const gust = Math.sin(time * 0.11) * 0.4 + Math.sin(time * 0.037 + 1.3) * 0.6;
    for (let i = 0; i < tree.n; i++) {
      const p = tree.parent[i];
      const sx = p < 0 ? tree.rootX : tree.tx[p];
      const sy = p < 0 ? tree.rootY : tree.ty[p];
      const depth = tree.depth[i];
      const amp = tree.sway * (0.15 + depth / tree.maxD);
      const sway = amp * (0.55 * Math.sin(time * tree.w1[i] + tree.ph1[i]) + 0.3 * Math.sin(time * tree.w2[i] + tree.ph2[i]) + 0.5 * gust);
      const d = (p < 0 ? -Math.PI / 2 : tree.dir[p]) + tree.rel[i] + sway * (p < 0 ? 0.3 : 1);
      tree.dir[i] = d;
      const gr = clamp((gc - tree.start[i]) / tree.dur[i], 0, 1);
      const ge = gr * gr * (3 - 2 * gr);
      tree.g[i] = ge;
      const L = tree.len[i] * tree.scale * ge;
      tree.tx[i] = sx + Math.cos(d) * L;
      tree.ty[i] = sy + Math.sin(d) * L;
    }
  }

  function drawTree(ctx, tree, time, shift, showLabels) {
    const D = tree.maxD;
    ctx.lineCap = 'round';
    for (let d = 0; d <= D; d++) {
      const col = colourAt(shift + (d / D) * 0.72);
      const ids = tree.byDepth[d];
      ctx.strokeStyle = rgba(col, tree.alpha * (0.95 - 0.2 * (d / D)));
      ctx.lineWidth = Math.max(0.75, 3.4 * unit * Math.pow(0.8, d) * (tree.thin ? 0.8 : 1));
      ctx.beginPath();
      for (let k = 0; k < ids.length; k++) {
        const i = ids[k];
        const ge = tree.g[i];
        if (ge <= 0.001) continue;
        const p = tree.parent[i];
        const sx = p < 0 ? tree.rootX : tree.tx[p];
        const sy = p < 0 ? tree.rootY : tree.ty[p];
        let ex = tree.tx[i];
        let ey = tree.ty[i];
        const dx = ex - sx;
        const dy = ey - sy;
        const L = Math.hypot(dx, dy);
        if (L < 0.5) continue;
        const ux = dx / L;
        const uy = dy / L;
        const gs = p < 0 ? 0 : tree.radius[p] * 1.4 + 1.2;
        const gend = (tree.radius[i] * 1.4 + 1.2) * smooth(0.85, 1, ge);
        let bx = sx;
        let by = sy;
        if (L > gs + gend + 2) {
          bx += ux * gs;
          by += uy * gs;
          ex -= ux * gend;
          ey -= uy * gend;
        }
        const b = tree.bend[i] * L;
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo((bx + ex) / 2 - uy * b, (by + ey) / 2 + ux * b, ex, ey);
      }
      ctx.stroke();
    }

    // Stars at the ends of branches.
    for (let d = 0; d <= D; d++) {
      const ids = tree.byDepth[d];
      const col = colourAt(shift + (d / D) * 0.72);
      const deep = [col[0] * 0.82, col[1] * 0.82, col[2] * 0.82];
      ctx.fillStyle = rgba(deep, tree.alpha * 0.95);
      ctx.beginPath();
      for (let k = 0; k < ids.length; k++) {
        const i = ids[k];
        const a = smooth(0.7, 1, tree.g[i]);
        if (a <= 0) continue;
        const r = tree.radius[i] * a;
        ctx.moveTo(tree.tx[i] + r, tree.ty[i]);
        ctx.arc(tree.tx[i], tree.ty[i], r, 0, TAU);
      }
      ctx.fill();
      if (d <= D - 3) {
        ctx.strokeStyle = 'rgba(' + INK + ',' + 0.5 * tree.alpha + ')';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
    }

    // Halos and spikes on the bright stars, twinkling slowly.
    ctx.lineWidth = 0.6;
    for (let i = 0; i < tree.n; i++) {
      const dpt = tree.depth[i];
      if (!(tree.bright[i] || dpt <= 3)) continue;
      const a = smooth(0.7, 1, tree.g[i]);
      if (a <= 0) continue;
      const tw = 0.5 + 0.5 * Math.sin(time * tree.w2[i] * 1.6 + tree.ph1[i]);
      const x = tree.tx[i];
      const y = tree.ty[i];
      const r = tree.radius[i];
      const col = colourAt(shift + (dpt / D) * 0.72);
      ctx.fillStyle = rgba(col, tree.alpha * a * (0.14 + 0.14 * tw));
      ctx.beginPath();
      ctx.arc(x, y, r * 2.6, 0, TAU);
      ctx.fill();
      const s = r * (2.8 + 1.2 * tw) * a;
      ctx.strokeStyle = 'rgba(' + INK + ',' + 0.5 * tree.alpha * a + ')';
      ctx.beginPath();
      ctx.moveTo(x - s, y);
      ctx.lineTo(x + s, y);
      ctx.moveTo(x, y - s);
      ctx.lineTo(x, y + s);
      ctx.stroke();
    }

    if (showLabels) {
      ctx.font = 'italic 500 ' + Math.round(14 * unit) + 'px "Cormorant Garamond", Georgia, serif';
      ctx.textBaseline = 'alphabetic';
      for (let i = 0; i < tree.n; i++) {
        if (tree.label[i] < 0) continue;
        const a = smooth(0.8, 1, tree.g[i]);
        if (a <= 0) continue;
        ctx.fillStyle = 'rgba(' + INK + ',' + 0.7 * a + ')';
        ctx.fillText(GREEK[tree.label[i]], tree.tx[i] + tree.radius[i] + 4, tree.ty[i] - tree.radius[i] - 3);
      }
    }
  }

  // The degree ring: ticks and numerals turning once in about twenty minutes.
  function drawRing(ctx, time) {
    ctx.save();
    ctx.translate(centre.x, centre.y);
    ctx.rotate(time * 0.0052);
    ctx.strokeStyle = 'rgba(' + INK + ',0.34)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(0, 0, ringRadius, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    for (let a = 0; a < 360; a += 2) {
      const th = (a * Math.PI) / 180;
      const len = a % 30 === 0 ? 12 : a % 10 === 0 ? 7 : 3.5;
      const c = Math.cos(th);
      const s = Math.sin(th);
      ctx.moveTo(c * ringRadius, s * ringRadius);
      ctx.lineTo(c * (ringRadius + len), s * (ringRadius + len));
    }
    ctx.stroke();
    ctx.font = 'italic 500 ' + Math.round(11 * unit) + 'px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = 'rgba(' + INK + ',0.5)';
    ctx.textAlign = 'center';
    for (let a = 0; a < 360; a += 30) {
      ctx.save();
      ctx.rotate((a * Math.PI) / 180 + Math.PI / 2);
      ctx.fillText(a + '°', 0, -(ringRadius + 17));
      ctx.restore();
    }
    ctx.restore();
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.drawImage(ground, 0, 0, size.width, size.height);
    for (let i = 0; i < field.length; i++) {
      const s = field[i];
      if (!s.tw) continue;
      const a = s.a * (0.4 + 0.9 * (0.5 + 0.5 * Math.sin(time * s.sp + s.ph)));
      ctx.fillStyle = 'rgba(' + INK + ',' + a + ')';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
    }
    drawRing(ctx, time);

    const gc = time + headStart;
    const shift = (time / COLOUR_PERIOD) % 1;
    for (const tree of trees) {
      pose(tree, gc, time);
      drawTree(ctx, tree, time, shift, !!tree.isHero);
    }
    ctx.textAlign = 'start';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: 150, // the tree is grown by about 25 s; it lives on for two more minutes, then fades and grows again
  });
})();
