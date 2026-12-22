// The Reef Forks Its Neon Fingers Up Through the Dark Water and Every Tip Wakes a Polyp: recursive fractal branching, read as a coral reef, in
// neon colours on near black. Recursive branching means one rule applied to its own result: a stem grows, splits into two or three, and each
// piece is a smaller, thinner copy of the whole, down to a fixed depth. Here a row of coral colonies stands on the seabed, each in its own
// neon colour, thick at the base and fine at the fingertips. They grow level by level, slowly, trunk first, and at every last tip a small
// polyp opens and then pulses. Afterward the colonies sway a little in the current while bubbles rise. Then the reef rests, fades and regrows.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 9393;
  const MAX_DEPTH = 6;
  const PER_DEPTH = 8; // seconds each level of branching takes to grow
  const HOLD = 28;
  const COLOURS = [
    [255, 60, 170], [40, 240, 220], [255, 130, 60], [150, 110, 255], [120, 255, 120], [255, 70, 90], [60, 170, 255],
  ];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let colonies = [];
  let bubbles = [];
  let endTime = 1;
  let now = 0;
  let back = null;
  let front = null;

  function buildColony(r, x, baseY, len0, colour) {
    const nodes = [{ p: -1, d: 0, da: 0, len: len0, ph: r.range(0, TAU), delay: 0, kids: 0 }];
    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i];
      if (nd.d >= MAX_DEPTH) continue;
      if (nd.d >= 3 && r.next() < 0.1) continue;
      const count = nd.d >= 1 && nd.d <= 4 && r.next() < 0.3 ? 3 : 2;
      const spread = r.range(0.42, 0.74);
      for (let k = 0; k < count; k++) {
        const da = count === 3 ? (k - 1) * spread : (k ? 1 : -1) * spread * r.range(0.6, 1.1);
        nodes.push({ p: i, d: nd.d + 1, da: da + r.range(-0.08, 0.08), len: nd.len * r.range(0.72, 0.82), ph: r.range(0, TAU), delay: r.range(0, 4), kids: 0 });
        nd.kids++;
      }
    }
    for (const nd of nodes) {
      nd.start = nd.d * PER_DEPTH + nd.delay;
      nd.x1 = nd.y1 = nd.x2 = nd.y2 = nd.ang = 0;
      nd.tip = nd.kids === 0;
      nd.size = r.range(0.7, 1.4);
    }
    return { nodes: nodes, x: x, y: baseY, colour: colour };
  }

  function setup(ctx, dims) {
    const rng = Gallery.createRandom(seed);
    w = dims.width;
    h = dims.height;
    unit = Gallery.unitOf(w, h);
    const count = Math.max(4, Math.min(8, Math.round((w / h) * 3.4)));
    colonies = [];
    endTime = 0;
    const order = [];
    for (let i = 0; i < count; i++) order.push(COLOURS[i % COLOURS.length]);
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.5) / count) * w + rng.range(-0.04, 0.04) * w;
      const tall = rng.range(0.12, 0.19) * h;
      const col = buildColony(rng, x, h * 0.97, tall, order[i % order.length]);
      colonies.push(col);
      for (const nd of col.nodes) endTime = Math.max(endTime, nd.start + PER_DEPTH * 1.1 + 6);
    }
    endTime += HOLD;
    bubbles = [];
    const nb = Math.round(Gallery.clamp((w * h) / 9000, 30, 120));
    for (let i = 0; i < nb; i++) {
      bubbles.push({ x: rng.range(0, w), y: rng.range(0, h), v: rng.range(6, 16), r: rng.range(0.8, 2.6), sway: rng.range(0, TAU) });
    }
    back = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#02030a');
      g.addColorStop(0.7, '#050816');
      g.addColorStop(1, '#0a0b1c');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // The seabed: a low dim mound.
      c.fillStyle = 'rgba(30, 24, 60, 0.7)';
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 6) c.lineTo(x, h * 0.965 + Math.sin(x * 0.006 + 1) * h * 0.012 + Math.sin(x * 0.019) * h * 0.005);
      c.lineTo(w, h);
      c.closePath();
      c.fill();
    });
    front = Gallery.layer(ctx, function (c) {
      Gallery.fillRadialFade(c, w / 2, h * 0.6, Math.min(w, h) * 0.45, Math.hypot(w, h) * 0.62, 'rgba(0, 0, 6, 0)', 'rgba(0, 0, 6, 0.55)', w, h);
      Gallery.scatterGrain(c, rng, w, h, { divisor: 24, min: 6000, max: 40000, light: '220, 230, 255', lightAlpha: [0.02, 0.06], dark: '0, 0, 0', darkAlpha: [0.08, 0.18] });
    });
  }

  function layout(col, t) {
    const nodes = col.nodes;
    const sway = Math.min(1, t / 40);
    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i];
      if (nd.p < 0) {
        nd.x1 = col.x; nd.y1 = col.y;
        nd.ang = -Math.PI / 2 + Math.sin(t * 0.21 + nd.ph) * 0.02 * sway;
      } else {
        const par = nodes[nd.p];
        nd.x1 = par.x2; nd.y1 = par.y2;
        nd.ang = par.ang + nd.da + Math.sin(t * 0.3 + nd.ph + col.x * 0.004) * 0.018 * nd.d * sway;
      }
      nd.x2 = nd.x1 + Math.cos(nd.ang) * nd.len;
      nd.y2 = nd.y1 + Math.sin(nd.ang) * nd.len;
    }
  }

  function draw(ctx, dims, dt, time) {
    now = time;
    const d = Math.min(dt, 0.05);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, dims.width, dims.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const col of colonies) {
      layout(col, time);
      const paths = [];
      for (let k = 0; k <= MAX_DEPTH; k++) paths.push(new Path2D());
      const polyps = new Path2D();
      for (const nd of col.nodes) {
        const p = Math.min(1, Math.max(0, (time - nd.start) / (PER_DEPTH * 1.1)));
        if (p <= 0) continue;
        const e = p * p * (3 - 2 * p);
        paths[nd.d].moveTo(nd.x1, nd.y1);
        paths[nd.d].lineTo(nd.x1 + (nd.x2 - nd.x1) * e, nd.y1 + (nd.y2 - nd.y1) * e);
        if (nd.tip && p >= 1) {
          const open = Math.min(1, (time - nd.start - PER_DEPTH * 1.1) / 5);
          if (open > 0) {
            const pulse = 1 + 0.18 * Math.sin(time * 1.3 + nd.ph);
            const r = (2.2 + 2.6 * nd.size) * unit * open * pulse;
            polyps.moveTo(nd.x2 + r, nd.y2);
            polyps.arc(nd.x2, nd.y2, r, 0, TAU);
          }
        }
      }
      const c = col.colour;
      for (let k = 0; k <= MAX_DEPTH; k++) {
        const wd = Math.max(1.1, (12 - k * 1.8) * unit);
        ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.09)';
        ctx.lineWidth = wd * 2.8;
        ctx.stroke(paths[k]);
        ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.8)';
        ctx.lineWidth = wd;
        ctx.stroke(paths[k]);
      }
      ctx.fillStyle = 'rgba(' + Math.min(255, c[0] + 90) + ',' + Math.min(255, c[1] + 90) + ',' + Math.min(255, c[2] + 90) + ',0.95)';
      ctx.fill(polyps);
    }
    // Bubbles rising once the reef has begun to grow.
    const rise = Math.min(1, time / 20);
    ctx.fillStyle = 'rgba(150, 190, 255, 0.35)';
    ctx.beginPath();
    for (const b of bubbles) {
      b.y -= b.v * d * rise;
      b.x += Math.sin(time * 0.5 + b.sway) * 5 * unit * d;
      if (b.y < -4) { b.y = h + 4; }
      ctx.moveTo(b.x + b.r * unit, b.y);
      ctx.arc(b.x, b.y, b.r * unit, 0, TAU);
    }
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(front, 0, 0, dims.width, dims.height);
  }

  Gallery.animate({
    setup: setup,
    draw: draw,
    done: function () { return now >= endTime; },
  });
})();
