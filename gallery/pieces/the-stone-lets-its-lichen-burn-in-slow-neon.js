// The Stone Lets Its Lichen Burn in Slow Neon: recursive fractal branching, read as lichen and
// moss spreading over a dark stone. Each colony starts from a point and sends out a handful of
// arms; every arm forks, and each fork forks again (built with Gallery.growBranchTree), so a
// colony creeps outward in a wide, curling coral of branches. The colonies are neon, green and
// magenta and cyan and violet, glowing on near-black stone that is flecked and cracked. Every
// branch tip carries a small ring, a lichen's fruiting disc, and a few forks flare and fade.
// The colonies start at different moments and take about a minute to fill the stone, then they
// breathe, and the stone clears and they start again.
//
// Every frame is a pure function of `time`, so a resize only rebuilds the layout.
(function () {
  'use strict';

  const DEFAULT_SEED = 8812;
  const TAU = Math.PI * 2;
  const PAIRS = [
    ['#39ff9c', '#2ee6ff'], // green to cyan
    ['#ff3df0', '#ff8a3d'], // magenta to orange
    ['#2ee6ff', '#b45cff'], // cyan to violet
    ['#b45cff', '#ff3df0'], // violet to magenta
    ['#d6ff3a', '#39ff9c'], // lime to green
    ['#ff8a3d', '#ff3d7a'], // orange to rose
  ].map(function (pair) {
    return pair.map(function (h) {
      const n = parseInt(h.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    });
  });
  const GROW_BASE = 4.6; // seconds the first fork takes; each level is 0.86 of the last
  const STAGGER = 20; // colonies start within this many seconds of each other
  const SWAY = 0.035; // radians of sway at the tips
  const CYCLE = 190; // seconds before the stone clears and the colonies start again

  const params = new URLSearchParams(location.search);
  const preview = params.has('preview');
  const thumb = document.documentElement.classList.contains('is-thumb');
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const headStart = preview ? 40 : 5; // growth already under way when the page opens

  let colonies = [];
  let ground = null;
  let unit = 1;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function smooth(a, b, v) {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function mix(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function rgba(c, a) {
    return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + a + ')';
  }

  // One colony: several arms, each a branching tree, with a growth schedule and a rest pose.
  function buildColony(rng, x, y, radius, pair, start, arms, maxDepth) {
    const n0 = [];
    const offsets = [];
    const armAngle0 = rng.range(0, TAU);
    const lists = [];
    let total = 0;
    for (let a = 0; a < arms; a++) {
      const nodes = Gallery.growBranchTree(rng, {
        maxDepth: maxDepth,
        trunkLength: 1,
        trunkWidth: 1,
        widthRatio: 0.8,
        lengthMin: 0.66,
        lengthMax: 0.84,
        spreadMin: 0.7,
        spreadMax: 1.15,
        threeWayChance: 0.1,
      });
      lists.push(nodes);
      offsets.push(total);
      total += nodes.length;
    }
    const n = total;
    const c = {
      n: n,
      maxD: maxDepth,
      x: x,
      y: y,
      pair: pair,
      parent: new Int32Array(n),
      depth: new Uint8Array(n),
      rel: new Float32Array(n),
      len: new Float32Array(n),
      bend: new Float32Array(n),
      ph1: new Float32Array(n),
      ph2: new Float32Array(n),
      w1: new Float32Array(n),
      w2: new Float32Array(n),
      startAt: new Float32Array(n),
      dur: new Float32Array(n),
      bright: new Uint8Array(n),
      dir: new Float32Array(n),
      tx: new Float32Array(n),
      ty: new Float32Array(n),
      g: new Float32Array(n),
      byDepth: [],
      scale: 1,
      width: Math.max(2, radius * 0.0115),
    };
    const buckets = [];
    for (let d = 0; d <= maxDepth; d++) buckets.push([]);
    for (let a = 0; a < arms; a++) {
      const nodes = lists[a];
      const base = offsets[a];
      const armAngle = armAngle0 + (a / arms) * TAU + rng.range(-0.25, 0.25);
      for (let k = 0; k < nodes.length; k++) {
        const nd = nodes[k];
        const i = base + k;
        c.parent[i] = nd.parent < 0 ? -1 : base + nd.parent;
        c.depth[i] = nd.depth;
        c.rel[i] = nd.parent < 0 ? armAngle : nd.angle;
        c.len[i] = nd.length;
        c.bend[i] = (rng.next() - 0.5) * 0.3;
        c.ph1[i] = nd.phase;
        c.ph2[i] = rng.range(0, TAU);
        c.w1[i] = rng.range(0.12, 0.3);
        c.w2[i] = rng.range(0.25, 0.5);
        c.bright[i] = rng.next() < 0.1 ? 1 : 0;
        c.dur[i] = GROW_BASE * Math.pow(0.86, nd.depth);
        const p = c.parent[i];
        c.startAt[i] = start + (p < 0 ? rng.next() * 2 : c.startAt[p] - start + c.dur[p] * 0.85 + rng.next() * 0.5 * c.dur[i]);
        buckets[nd.depth].push(i);
      }
    }
    c.byDepth = buckets.map(function (b) {
      return Int32Array.from(b);
    });

    // Rest pose, to fit the colony to its radius.
    const x0 = new Float32Array(n);
    const y0 = new Float32Array(n);
    const dir = new Float32Array(n);
    let far = 0;
    for (let i = 0; i < n; i++) {
      const p = c.parent[i];
      const sx = p < 0 ? 0 : x0[p];
      const sy = p < 0 ? 0 : y0[p];
      dir[i] = (p < 0 ? 0 : dir[p]) + c.rel[i];
      x0[i] = sx + Math.cos(dir[i]) * c.len[i];
      y0[i] = sy + Math.sin(dir[i]) * c.len[i];
      far = Math.max(far, Math.hypot(x0[i], y0[i]));
    }
    c.scale = radius / far;
    return c;
  }

  function setup(ctx, size) {
    const w = size.width;
    const h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    const rng = Gallery.createRandom(seed);
    const short = Math.min(w, h);

    // Colonies, largest first, each in the gap furthest from those already placed.
    const wanted = thumb ? 6 : clamp(Math.round((w * h) / (0.075 * short * short)), 10, 17);
    const placed = [];
    for (let i = 0; i < wanted; i++) {
      const radius = short * rng.range(0.27, 0.42) * (1 - 0.35 * (i / wanted));
      let best = null;
      let bestGap = -Infinity;
      for (let tries = 0; tries < 40; tries++) {
        const x = rng.range(-0.02, 1.02) * w;
        const y = rng.range(-0.02, 1.02) * h;
        let gap = Infinity;
        for (const p of placed) gap = Math.min(gap, Math.hypot(p.x - x, p.y - y) - p.r * 0.8 - radius * 0.8);
        if (gap > bestGap) {
          bestGap = gap;
          best = { x: x, y: y };
        }
      }
      placed.push({ x: best.x, y: best.y, r: radius });
    }
    colonies = placed.map(function (p, i) {
      return buildColony(rng, p.x, p.y, p.r, PAIRS[i % PAIRS.length], rng.range(0, STAGGER), 6 + Math.floor(rng.range(0, 3)), thumb ? 5 : p.r > short * 0.19 ? 6 : 5);
    });

    // The stone: near-black, mottled, flecked and cracked. Painted once and copied each frame.
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const g = canvas.getContext('2d');
    g.setTransform(ctx.getTransform());
    paintStone(g, w, h, rng);
    ground = canvas;
  }

  function paintStone(g, w, h, rng) {
    const base = g.createLinearGradient(0, 0, w, h);
    base.addColorStop(0, '#0b0d10');
    base.addColorStop(1, '#06070a');
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      const x = rng.next() * w;
      const y = rng.next() * h;
      const r = rng.range(0.15, 0.4) * Math.min(w, h);
      const b = g.createRadialGradient(x, y, 0, x, y, r);
      const light = rng.next() < 0.5;
      b.addColorStop(0, light ? 'rgba(120, 130, 140, 0.05)' : 'rgba(0, 0, 0, 0.18)');
      b.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.fillStyle = b;
      g.fillRect(0, 0, w, h);
    }
    // Cracks: thin meandering lines with a pale lip.
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (let i = 0; i < 12; i++) {
      let x = rng.next() * w;
      let y = rng.next() * h;
      let a = rng.range(0, TAU);
      const pts = [[x, y]];
      for (let s = 0; s < 26; s++) {
        a += rng.range(-0.5, 0.5);
        x += Math.cos(a) * rng.range(10, 30);
        y += Math.sin(a) * rng.range(10, 30);
        pts.push([x, y]);
      }
      [[0, 'rgba(0, 0, 0, 0.55)', 1.6], [1, 'rgba(150, 160, 170, 0.07)', 0.8]].forEach(function (pass) {
        g.strokeStyle = pass[1];
        g.lineWidth = pass[2];
        g.beginPath();
        pts.forEach(function (p, k) {
          if (k === 0) g.moveTo(p[0] + pass[0], p[1] + pass[0]);
          else g.lineTo(p[0] + pass[0], p[1] + pass[0]);
        });
        g.stroke();
      });
    }
    // Grain.
    const specks = Math.round(clamp((w * h) / 1800, 300, 1400));
    for (let i = 0; i < specks; i++) {
      const light = rng.next() < 0.6;
      g.fillStyle = light ? 'rgba(170, 180, 190,' + rng.range(0.02, 0.1) + ')' : 'rgba(0, 0, 0,' + rng.range(0.2, 0.5) + ')';
      g.beginPath();
      g.arc(rng.next() * w, rng.next() * h, rng.range(0.4, 1.4), 0, TAU);
      g.fill();
    }
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    v.addColorStop(0, 'rgba(0, 0, 0, 0)');
    v.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
    g.fillStyle = v;
    g.fillRect(0, 0, w, h);
  }

  // Poses one colony at growth-clock `gc` and time `time`.
  function pose(c, gc, time) {
    const gust = Math.sin(time * 0.09 + c.x * 0.003) * 0.5;
    for (let i = 0; i < c.n; i++) {
      const p = c.parent[i];
      const sx = p < 0 ? c.x : c.tx[p];
      const sy = p < 0 ? c.y : c.ty[p];
      const depth = c.depth[i];
      const amp = SWAY * (0.1 + depth / c.maxD);
      const sway = amp * (0.6 * Math.sin(time * c.w1[i] + c.ph1[i]) + 0.4 * Math.sin(time * c.w2[i] + c.ph2[i]) + 0.4 * gust);
      const d = (p < 0 ? 0 : c.dir[p]) + c.rel[i] + (p < 0 ? 0 : sway);
      c.dir[i] = d;
      const gr = clamp((gc - c.startAt[i]) / c.dur[i], 0, 1);
      const ge = gr * gr * (3 - 2 * gr);
      c.g[i] = ge;
      const L = c.len[i] * c.scale * ge;
      c.tx[i] = sx + Math.cos(d) * L;
      c.ty[i] = sy + Math.sin(d) * L;
    }
  }

  function drawColony(ctx, c, time, fade) {
    const D = c.maxD;
    ctx.lineCap = 'round';
    for (let d = 0; d <= D; d++) {
      const f = d / D;
      const col = mix(c.pair[0], c.pair[1], clamp(f * 1.05, 0, 1));
      const ids = c.byDepth[d];
      const width = Math.max(0.8, c.width * Math.pow(0.78, d)) * unit;
      // The glow pass is wide and faint, the core pass thin and bright.
      for (let pass = 0; pass < 2; pass++) {
        ctx.globalCompositeOperation = pass === 0 ? 'lighter' : 'source-over';
        ctx.lineWidth = pass === 0 ? width * 5 : width;
        ctx.strokeStyle = rgba(col, (pass === 0 ? 0.12 : 0.92) * fade);
        ctx.beginPath();
        for (let k = 0; k < ids.length; k++) {
          const i = ids[k];
          const ge = c.g[i];
          if (ge <= 0.001) continue;
          const p = c.parent[i];
          const sx = p < 0 ? c.x : c.tx[p];
          const sy = p < 0 ? c.y : c.ty[p];
          const ex = c.tx[i];
          const ey = c.ty[i];
          const dx = ex - sx;
          const dy = ey - sy;
          const b = c.bend[i];
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo((sx + ex) / 2 - dy * b, (sy + ey) / 2 + dx * b, ex, ey);
        }
        ctx.stroke();
      }
    }

    // Fruiting discs at the tips: a ring and a bright centre in the colony's second colour.
    const tips = c.byDepth[D];
    const ring = mix(c.pair[1], [255, 255, 255], 0.35);
    const centre = mix(c.pair[0], [255, 255, 255], 0.6);
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(ring, 0.8 * fade);
    ctx.beginPath();
    for (let k = 0; k < tips.length; k++) {
      const i = tips[k];
      const a = smooth(0.75, 1, c.g[i]);
      if (a <= 0) continue;
      const r = (2.4 + 1.8 * (c.bright[i] ? 1 : 0)) * unit * a;
      ctx.moveTo(c.tx[i] + r, c.ty[i]);
      ctx.arc(c.tx[i], c.ty[i], r, 0, TAU);
    }
    ctx.stroke();
    ctx.fillStyle = rgba(centre, 0.95 * fade);
    ctx.beginPath();
    for (let k = 0; k < tips.length; k++) {
      const i = tips[k];
      const a = smooth(0.75, 1, c.g[i]);
      if (a <= 0) continue;
      const r = 1.1 * unit * a;
      ctx.moveTo(c.tx[i] + r, c.ty[i]);
      ctx.arc(c.tx[i], c.ty[i], r, 0, TAU);
    }
    ctx.fill();

    // A few forks flare and fade, slowly, like sporing lichen.
    for (let i = 0; i < c.n; i++) {
      if (!c.bright[i] || c.depth[i] < 2) continue;
      const a = smooth(0.7, 1, c.g[i]);
      if (a <= 0) continue;
      const pulse = 0.5 + 0.5 * Math.sin(time * c.w2[i] * 1.4 + c.ph1[i]);
      const col = mix(c.pair[0], c.pair[1], c.depth[i] / D);
      const r = (4 + 3 * pulse) * unit;
      ctx.fillStyle = rgba(col, 0.1 * a * fade + 0.16 * pulse * a * fade);
      ctx.beginPath();
      ctx.arc(c.tx[i], c.ty[i], r * 2.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = rgba(mix(col, [255, 255, 255], 0.55), 0.9 * a * fade);
      ctx.beginPath();
      ctx.arc(c.tx[i], c.ty[i], r * 0.45, 0, TAU);
      ctx.fill();
    }
  }

  function draw(ctx, size, dt, time) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(ground, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    const gc = time + headStart;
    for (const c of colonies) {
      pose(c, gc, time);
      drawColony(ctx, c, time, 1);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: CYCLE,
  });
})();
