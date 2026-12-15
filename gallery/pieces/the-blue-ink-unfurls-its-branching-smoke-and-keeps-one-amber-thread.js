// The Blue Ink Unfurls Its Branching Smoke and Keeps One Amber Thread: an L system that grows over time,
// read as ink dropped in water, in deep blues with one warm accent. An L system is a short sentence
// rewritten again and again: here every F becomes a longer, branching F, and a turtle reads the
// result, drawing a line for each F, turning for + and -, and saving or restoring its place for [ and
// ]. Four such sentences are read from four drops at the foot of the window, each rewritten with a
// different random choice of rule and angle, and nudged upward at every step so the branches billow
// like smoke in still water. Growth is timed by the distance along each branch from its drop, so
// every tip advances together and the whole plume unfurls at once. Each segment is laid down in
// thin glowing blue, deep at the root and pale at the tips; on one plume only, the youngest twigs
// burn amber. When the water is full of ink, the piece fades and begins again.
(function () {
  'use strict';

  const DEFAULT_SEED = 9136;
  const ITERATIONS = 4;
  const GROW_SECONDS = 105; // time a plume takes to unfold fully
  const PLUMES = [
    { x: 0.17, height: 0.82, delay: 0, warm: false },
    { x: 0.4, height: 0.96, delay: 7, warm: false },
    { x: 0.64, height: 0.88, delay: 14, warm: true },
    { x: 0.87, height: 0.74, delay: 21, warm: false },
  ];
  // Variants of the rule for F; one is chosen at random each time F is rewritten.
  const RULES = ['FF+[+F-F-F]-[-F+F+F]', 'FF-[-F+F]+[+F-F-F]', 'F[+FF][-FF]F[-F][+F]'];

  // Add ?seed=<number> to the URL for a different smoke.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let ink = null;
  let inkCtx = null;
  let plumes = [];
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

  function rewrite(rng) {
    let text = 'F';
    for (let i = 0; i < ITERATIONS; i++) {
      let next = '';
      for (const c of text) next += c === 'F' ? RULES[Math.floor(rng.next() * RULES.length)] : c;
      text = next;
    }
    return text;
  }

  // Reads the sentence with a turtle. Returns the segments with the distance along the branch at which
  // each begins (its birth), in unit coordinates with the root at the origin and y pointing up.
  function read(text, rng) {
    const segs = [];
    const saved = [];
    let x = 0;
    let y = 0;
    let heading = Math.PI / 2;
    let depth = 0;
    let travelled = 0;
    const base = (29 * Math.PI) / 180;
    for (const c of text) {
      if (c === 'F') {
        const length = Math.pow(0.78, depth);
        const nx = x + Math.cos(heading) * length;
        const ny = y + Math.sin(heading) * length;
        segs.push({ x1: x, y1: y, x2: nx, y2: ny, depth: depth, birth: travelled, length: length });
        x = nx;
        y = ny;
        travelled += length;
        // The smoke drifts upward: the heading eases towards straight up.
        heading += (Math.PI / 2 - heading) * 0.025 + rng.range(-0.07, 0.07);
      } else if (c === '+') {
        heading += base * rng.range(0.7, 1.35);
      } else if (c === '-') {
        heading -= base * rng.range(0.7, 1.35);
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
    return segs;
  }

  function setup(ctx, size) {
    const w = size.width;
    const h = size.height;
    unit = Math.min(w, h) / 800;
    const rng = Gallery.createRandom(seed);
    const l = layer(ctx);
    ink = l.canvas;
    inkCtx = l.ctx;
    plumes = [];
    for (const spec of PLUMES) {
      const segs = read(rewrite(rng), rng);
      let top = 0;
      let wide = 0;
      let last = 0;
      for (const s of segs) {
        top = Math.max(top, s.y2);
        wide = Math.max(wide, Math.abs(s.x2));
        last = Math.max(last, s.birth + s.length);
      }
      const scale = Math.min((spec.height * h) / top, (w * 0.4) / wide);
      for (const s of segs) {
        s.x1 = spec.x * w + s.x1 * scale;
        s.y1 = h * 1.02 - s.y1 * scale;
        s.x2 = spec.x * w + s.x2 * scale;
        s.y2 = h * 1.02 - s.y2 * scale;
        s.birth /= last;
      }
      segs.sort(function (a, b) {
        return a.birth - b.birth;
      });
      plumes.push({ segs: segs, next: 0, spec: spec });
    }
  }

  function lay(s, spec) {
    const c = inkCtx;
    const t = Math.min(1, s.depth / 4);
    const width = Math.max(0.7, 2.9 * unit * Math.pow(0.66, s.depth));
    let hue = 226 - 22 * t;
    let light = 36 + 30 * t;
    let sat = 88;
    if (spec.warm && s.depth >= 3) {
      hue = 34;
      light = 58;
      sat = 100;
    }
    c.globalCompositeOperation = 'lighter';
    c.lineWidth = width * 4.5;
    c.strokeStyle = 'hsla(' + hue + ',' + sat + '%,' + light + '%,0.05)';
    c.beginPath();
    c.moveTo(s.x1, s.y1);
    c.lineTo(s.x2, s.y2);
    c.stroke();
    c.lineWidth = width;
    c.strokeStyle = 'hsla(' + hue + ',' + sat + '%,' + (light + 8) + '%,0.6)';
    c.beginPath();
    c.moveTo(s.x1, s.y1);
    c.lineTo(s.x2, s.y2);
    c.stroke();
  }

  function draw(ctx, size, dt, time) {
    for (const p of plumes) {
      const reach = Math.min(1, Math.max(0, (time - p.spec.delay) / GROW_SECONDS));
      // Growth eases: a quick first burst, then a slow unfurling.
      const front = 1 - Math.pow(1 - reach, 1.7);
      while (p.next < p.segs.length && p.segs[p.next].birth <= front) {
        lay(p.segs[p.next], p.spec);
        p.next++;
      }
    }
    const w = size.width;
    const h = size.height;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#02040e');
    bg.addColorStop(1, '#071231');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(ink, 0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 190,
    setup: setup,
    draw: draw,
  });
})();
