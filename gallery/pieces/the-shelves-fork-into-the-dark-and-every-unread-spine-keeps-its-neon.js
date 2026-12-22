// The Shelves Fork Into the Dark and Every Unread Spine Keeps Its Neon: recursive fractal branching, read as a library of unread books,
// in neon colours on near black. Recursive branching means one rule applied to its own result: a stem grows, splits in two, and each
// half is a smaller copy of the whole, down to a fixed depth. Here the stems are shelves of light that fork again and again, and every
// last twig carries a closed book, a small neon spine nobody has opened. The trees grow level by level, slowly, trunk first, and sway a
// little afterwards; the books fade in as their twigs finish. Then the piece rests, fades and grows again.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 4141;
  const MAX_DEPTH = 8;
  const PER_DEPTH = 10; // seconds each level of branching takes to grow
  const HOLD = 30;
  const RAMP = ['#22f5e0', '#3a9bff', '#8a5cff', '#ff4fd8', '#ff6a8a'];
  const BOOKS = ['34, 245, 224', '90, 170, 255', '160, 110, 255', '255, 90, 220', '255, 120, 140', '170, 255, 120', '255, 200, 90'];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  let rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let trees = [];
  let endTime = 1;
  let now = 0;
  let back = null;
  let front = null;
  const depthColour = [];
  for (let d = 0; d <= MAX_DEPTH; d++) depthColour.push(Gallery.paletteRgb(RAMP, d / MAX_DEPTH).join(', '));

  function buildTree(r, x, baseY, len0) {
    const nodes = [];
    nodes.push({ p: -1, d: 0, da: 0, len: len0, ph: r.range(0, TAU), delay: 0, book: null, kids: 0 });
    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i];
      if (nd.d >= MAX_DEPTH) continue;
      if (nd.d >= 5 && r.next() < 0.1) continue;
      const spread = r.range(0.26, 0.5);
      const lean = r.range(-0.1, 0.1);
      for (let k = 0; k < 2; k++) {
        nodes.push({
          p: i, d: nd.d + 1, da: (k ? spread : -spread) + lean, len: nd.len * r.range(0.74, 0.83),
          ph: r.range(0, TAU), delay: r.range(0, 3.5), book: null, kids: 0,
        });
        nd.kids++;
      }
    }
    for (const nd of nodes) {
      if (nd.kids === 0) {
        nd.book = { colour: BOOKS[(r.next() * BOOKS.length) | 0], bw: r.range(0.7, 1.3), bh: r.range(0.8, 1.5), tilt: r.range(-0.5, 0.5) };
      }
      nd.start = nd.d * PER_DEPTH + nd.delay;
      nd.x1 = nd.y1 = nd.x2 = nd.y2 = nd.ang = 0;
    }
    return { nodes: nodes, x: x, y: baseY };
  }

  function setup(ctx, size) {
    rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Gallery.unitOf(w, h);
    const count = Math.max(2, Math.min(4, Math.round((w / h) * 1.5)));
    trees = [];
    endTime = 0;
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.5) / count) * w + rng.range(-0.03, 0.03) * w;
      const len0 = Math.min(h * 0.22, (w / count) * 0.32) * rng.range(0.9, 1.08);
      const tr = buildTree(rng, x, h * 1.0, len0);
      trees.push(tr);
      for (const nd of tr.nodes) endTime = Math.max(endTime, nd.start + PER_DEPTH * 1.1);
    }
    endTime += HOLD;
    back = Gallery.layer(ctx, function (c) {
      c.fillStyle = '#04040a';
      c.fillRect(0, 0, w, h);
      // Faint shelves: horizontal lines with a gap, as if the dark were a wall of shelving.
      const r2 = Gallery.createRandom(seed + 1);
      const rows = 9;
      for (let i = 1; i < rows; i++) {
        const y = (i / rows) * h;
        c.strokeStyle = 'rgba(' + BOOKS[i % BOOKS.length] + ',0.07)';
        c.lineWidth = Math.max(1, unit);
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(w, y);
        c.stroke();
        // Rows of tiny dim spines along each shelf.
        let x = 0;
        while (x < w) {
          const bw = (3 + 5 * r2.next()) * unit;
          const bh = (10 + 18 * r2.next()) * unit;
          c.fillStyle = 'rgba(' + BOOKS[(r2.next() * BOOKS.length) | 0] + ',' + (0.025 + 0.04 * r2.next()) + ')';
          c.fillRect(x, y - bh, bw, bh);
          x += bw + (r2.next() < 0.2 ? 6 * unit : 0.5 * unit);
        }
      }
    });
    front = Gallery.layer(ctx, function (c) {
      Gallery.fillRadialFade(c, w / 2, h * 0.55, Math.min(w, h) * 0.4, Math.hypot(w, h) * 0.6, 'rgba(0, 0, 4, 0)', 'rgba(0, 0, 4, 0.6)', w, h);
      Gallery.scatterGrain(c, rng, w, h, { divisor: 24, min: 6000, max: 40000, light: '220, 230, 255', lightAlpha: [0.02, 0.06], dark: '0, 0, 0', darkAlpha: [0.08, 0.18] });
    });
  }

  function layoutTree(tr, t) {
    const nodes = tr.nodes;
    const sway = Math.min(1, t / 30);
    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i];
      const dd = nd.d;
      if (nd.p < 0) {
        nd.x1 = tr.x; nd.y1 = tr.y;
        nd.ang = -Math.PI / 2 + Math.sin(t * 0.17 + nd.ph) * 0.01 * sway;
      } else {
        const par = nodes[nd.p];
        nd.x1 = par.x2; nd.y1 = par.y2;
        nd.ang = par.ang + nd.da + Math.sin(t * 0.23 + nd.ph + dd * 0.7) * 0.014 * dd * sway;
      }
      nd.x2 = nd.x1 + Math.cos(nd.ang) * nd.len;
      nd.y2 = nd.y1 + Math.sin(nd.ang) * nd.len;
    }
  }

  function draw(ctx, size, dt, time) {
    now = time;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const paths = [];
    for (let d = 0; d <= MAX_DEPTH; d++) paths.push(new Path2D());
    const books = {};
    for (const tr of trees) {
      layoutTree(tr, time);
      for (const nd of tr.nodes) {
        const p = Math.min(1, Math.max(0, (time - nd.start) / (PER_DEPTH * 1.1)));
        if (p <= 0) continue;
        const e = p * p * (3 - 2 * p);
        paths[nd.d].moveTo(nd.x1, nd.y1);
        paths[nd.d].lineTo(nd.x1 + (nd.x2 - nd.x1) * e, nd.y1 + (nd.y2 - nd.y1) * e);
        if (nd.book && p >= 1) {
          const open = Math.min(1, (time - nd.start - PER_DEPTH * 1.1) / 4);
          if (open > 0) {
            const b = nd.book;
            const bw = 4.2 * b.bw * unit * open;
            const bh = 12 * b.bh * unit * open;
            const a = nd.ang + Math.PI / 2 + b.tilt * 0.5;
            const ca = Math.cos(a);
            const sa = Math.sin(a);
            // The book stands on the twig tip: a thin rectangle along the twig's direction.
            const ox = nd.x2;
            const oy = nd.y2;
            const px = function (u, v) { return ox + u * ca - v * sa; };
            const py = function (u, v) { return oy + u * sa + v * ca; };
            let path = books[b.colour];
            if (!path) path = books[b.colour] = new Path2D();
            path.moveTo(px(-bw / 2, 0), py(-bw / 2, 0));
            path.lineTo(px(bw / 2, 0), py(bw / 2, 0));
            path.lineTo(px(bw / 2, -bh), py(bw / 2, -bh));
            path.lineTo(px(-bw / 2, -bh), py(-bw / 2, -bh));
            path.closePath();
          }
        }
      }
    }
    for (let d = 0; d <= MAX_DEPTH; d++) {
      const wd = Math.max(0.9, (5.2 - d * 0.5) * unit);
      ctx.strokeStyle = 'rgba(' + depthColour[d] + ',0.1)';
      ctx.lineWidth = wd * 3.2;
      ctx.stroke(paths[d]);
      ctx.strokeStyle = 'rgba(' + depthColour[d] + ',0.85)';
      ctx.lineWidth = wd;
      ctx.stroke(paths[d]);
    }
    ctx.lineWidth = Math.max(0.8, unit * 0.9);
    for (const colour in books) {
      ctx.fillStyle = 'rgba(' + colour + ',0.28)';
      ctx.fill(books[colour]);
      ctx.strokeStyle = 'rgba(' + colour + ',0.95)';
      ctx.stroke(books[colour]);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    done: function () { return now >= endTime; },
  });
})();
