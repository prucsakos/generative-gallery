// The Copper Firs Climb the Plum Ridges as the Snow Comes Down: an L system that grows over time, read
// as snow falling on a mountain pass, in burgundy and plum with brushed copper. An L system is a short
// sentence rewritten again and again: here every F becomes F[+F]F[-F]F, a stem with a bough on either
// side, and a turtle reads the result, drawing a line for each F, turning for + and -, and saving or
// restoring its place for [ and ]. Three fir shapes are grown from it, each rewritten four times with
// small random changes of angle, and are planted on three ridges of a pass at dusk. Each tree grows by
// distance along its branches, so every bough lengthens at once from the trunk outwards. A stem is
// burgundy, its boughs turn plum towards the tips, and a thin line of brushed copper runs beside
// every one. Snow falls through all of it, tinted by the last warm light. When the pass is wooded,
// the piece fades and begins again.
(function () {
  'use strict';

  const DEFAULT_SEED = 2284;
  const ITERATIONS = 3;
  const GROW_SECONDS = 60; // time a tree takes to grow fully
  const START_SPREAD = 48; // trees begin at random moments within this many seconds
  const SNOWFLAKES = 460;
  const RULE = 'F[+F]F[-F]F';
  const LAYERS = [
    // base height of the ridge, its roughness, its colour, how many trees stand on it, tree height
    { base: 0.5, amp: 0.15, top: '#5b2a5e', bottom: '#2a1030', trees: 0, tall: 0 },
    { base: 0.6, amp: 0.12, top: '#4a2050', bottom: '#220c2a', trees: 11, tall: 0.1 },
    { base: 0.72, amp: 0.09, top: '#341440', bottom: '#150720', trees: 13, tall: 0.17 },
    { base: 0.86, amp: 0.07, top: '#1d0a28', bottom: '#0b0410', trees: 15, tall: 0.27 },
  ];

  // Add ?seed=<number> to the URL for a different pass.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let scenery = null;
  let treeLayer = null;
  let treeCtx = null;
  let veil = null;
  let shapes = [];
  let trees = [];
  let flakes = [];
  let unit = 1;

  function layer(ctx) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    c.lineCap = 'round';
    return { canvas: canvas, ctx: c };
  }

  function rewrite() {
    let text = 'F';
    for (let i = 0; i < ITERATIONS; i++) {
      let next = '';
      for (const c of text) next += c === 'F' ? RULE : c;
      text = next;
    }
    return text;
  }

  // Reads the sentence into segments, each with its depth and the distance along the branch at which it
  // begins. Unit coordinates: the root is the origin, y points up, and the tree is scaled to height 1.
  function read(text, rng) {
    const segs = [];
    const saved = [];
    let x = 0;
    let y = 0;
    let heading = Math.PI / 2;
    let depth = 0;
    let travelled = 0;
    const base = (50 * Math.PI) / 180;
    for (const c of text) {
      if (c === 'F') {
        const length = Math.pow(0.92, depth);
        const nx = x + Math.cos(heading) * length;
        const ny = y + Math.sin(heading) * length;
        segs.push({ x1: x, y1: y, x2: nx, y2: ny, depth: depth, birth: travelled, length: length });
        x = nx;
        y = ny;
        travelled += length;
      } else if (c === '+') {
        heading += base * rng.range(0.8, 1.25);
      } else if (c === '-') {
        heading -= base * rng.range(0.8, 1.25);
      } else if (c === '[') {
        saved.push({ x: x, y: y, heading: heading, travelled: travelled });
        depth++;
      } else if (c === ']') {
        const s = saved.pop();
        x = s.x;
        y = s.y;
        heading = s.heading;
        travelled = s.travelled;
        depth--;
      }
    }
    let top = 0;
    let last = 0;
    for (const s of segs) {
      top = Math.max(top, s.y2);
      last = Math.max(last, s.birth + s.length);
    }
    for (const s of segs) {
      s.x1 /= top;
      s.y1 /= top;
      s.x2 /= top;
      s.y2 /= top;
      s.birth /= last;
    }
    segs.sort(function (a, b) {
      return a.birth - b.birth;
    });
    return segs;
  }

  let drawRng = null; // a second stream of the seed for what is drawn each frame

  function setup(ctx, size) {
    const w = size.width;
    const h = size.height;
    unit = Math.min(w, h) / 800;
    const rng = Gallery.createRandom(seed);
    drawRng = Gallery.createRandom(seed + 31);
    const noise = Gallery.createNoise(Gallery.createRandom(seed + 7));

    function ridgeY(i, fx) {
      const L = LAYERS[i];
      const n = noise(fx * 3.1 + i * 17, i * 5.3) * 0.65 + noise(fx * 8 + i * 9, 2.2) * 0.35;
      // The pass: every ridge dips in a broad notch near the middle.
      const dip = Math.exp(-Math.pow((fx - 0.5) / 0.2, 2)) * (0.1 - i * 0.02);
      return (L.base + (n - 0.5) * 2 * L.amp + dip) * h;
    }

    const s = layer(ctx);
    scenery = s.canvas;
    const c = s.ctx;
    const sky = c.createLinearGradient(0, 0, 0, h * 0.8);
    sky.addColorStop(0, '#12071a');
    sky.addColorStop(0.5, '#3a1334');
    sky.addColorStop(0.85, '#7a2c3a');
    sky.addColorStop(1, '#a8603c');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    // The last copper light low in the pass.
    const glow = c.createRadialGradient(w / 2, h * 0.62, 0, w / 2, h * 0.62, w * 0.34);
    glow.addColorStop(0, 'rgba(225, 140, 80, 0.55)');
    glow.addColorStop(1, 'rgba(225, 140, 80, 0)');
    c.fillStyle = glow;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < LAYERS.length; i++) {
      const L = LAYERS[i];
      const g = c.createLinearGradient(0, (L.base - L.amp) * h, 0, h);
      g.addColorStop(0, L.top);
      g.addColorStop(1, L.bottom);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 4) c.lineTo(x, ridgeY(i, x / w));
      c.lineTo(w, h);
      c.closePath();
      c.fill();
      // A thin brushed copper edge catching the last light along each crest.
      c.strokeStyle = 'rgba(214, 140, 84, ' + (0.38 - i * 0.08).toFixed(2) + ')';
      c.lineWidth = Math.max(1, unit);
      c.beginPath();
      for (let x = 0; x <= w; x += 4) {
        if (x === 0) c.moveTo(x, ridgeY(i, 0));
        else c.lineTo(x, ridgeY(i, x / w));
      }
      c.stroke();
    }

    const t = layer(ctx);
    treeLayer = t.canvas;
    treeCtx = t.ctx;

    shapes = [];
    for (let i = 0; i < 3; i++) shapes.push(read(rewrite(), rng));

    trees = [];
    for (let i = 1; i < LAYERS.length; i++) {
      const L = LAYERS[i];
      for (let k = 0; k < L.trees; k++) {
        const fx = rng.range(0.03, 0.97);
        trees.push({
          shape: shapes[Math.floor(rng.next() * shapes.length)],
          x: fx * w,
          y: ridgeY(i, fx) + 3 * unit,
          height: L.tall * h * rng.range(0.7, 1.25),
          flip: rng.next() < 0.5 ? -1 : 1,
          start: rng.range(0, START_SPREAD),
          layer: i,
          next: 0,
        });
      }
    }
    // Trees on a farther ridge are drawn first, so nearer ones overlap them.
    trees.sort(function (a, b) {
      return a.layer - b.layer;
    });

    flakes = [];
    for (let i = 0; i < SNOWFLAKES; i++) {
      flakes.push({
        x: rng.range(0, w),
        y: rng.range(0, h),
        speed: rng.range(14, 38) * unit,
        size: rng.range(0.8, 2.6) * Math.max(1, unit),
        sway: rng.range(8, 26) * unit,
        phase: rng.range(0, Math.PI * 2),
      });
    }

    const v = layer(ctx);
    const vg = v.ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    vg.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vg.addColorStop(1, 'rgba(8, 2, 10, 0.6)');
    v.ctx.fillStyle = vg;
    v.ctx.fillRect(0, 0, w, h);
    veil = v.canvas;
  }

  function lay(seg, tree) {
    const c = treeCtx;
    const f = tree.flip;
    const x1 = tree.x + f * seg.x1 * tree.height;
    const y1 = tree.y - seg.y1 * tree.height;
    const x2 = tree.x + f * seg.x2 * tree.height;
    const y2 = tree.y - seg.y2 * tree.height;
    const t = Math.min(1, seg.depth / 3);
    const dim = 0.6 + 0.2 * tree.layer;
    const width = Math.max(0.7, (tree.height / 220) * 2.4 * unit * Math.pow(0.62, seg.depth) * 3);
    // Burgundy at the trunk, plum towards the tips.
    const hue = 340 - 38 * t;
    const light = (24 + 16 * t) * dim + 8;
    c.lineWidth = width;
    c.strokeStyle = 'hsl(' + hue.toFixed(0) + ',52%,' + light.toFixed(0) + '%)';
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
    // A thin line of brushed copper along the lit side of the stem.
    c.lineWidth = Math.max(0.5, width * 0.32);
    c.strokeStyle = 'rgba(222, 146, 88, ' + (0.7 * dim).toFixed(2) + ')';
    c.beginPath();
    c.moveTo(x1 + f * width * 0.28, y1);
    c.lineTo(x2 + f * width * 0.28, y2);
    c.stroke();
  }

  function draw(ctx, size, dt, time) {
    for (const tree of trees) {
      const reach = Math.min(1, Math.max(0, (time - tree.start) / GROW_SECONDS));
      const front = 1 - Math.pow(1 - reach, 1.6);
      const segs = tree.shape;
      while (tree.next < segs.length && segs[tree.next].birth <= front) {
        lay(segs[tree.next], tree);
        tree.next++;
      }
    }
    const w = size.width;
    const h = size.height;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(scenery, 0, 0, w, h);
    ctx.drawImage(treeLayer, 0, 0, w, h);

    ctx.fillStyle = 'rgba(255, 228, 210, 0.78)';
    ctx.beginPath();
    const step = Math.min(dt, 0.05);
    for (const f of flakes) {
      f.y += f.speed * step;
      if (f.y > h + 4) {
        f.y = -4;
        f.x = drawRng.next() * w;
      }
      const x = f.x + Math.sin(time * 0.5 + f.phase) * f.sway;
      ctx.moveTo(x + f.size, f.y);
      ctx.arc(x, f.y, f.size, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.drawImage(veil, 0, 0, w, h);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 170,
    setup: setup,
    draw: draw,
  });
})();
