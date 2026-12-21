// The Sunflower Bends Its Golden Seeds Toward Three Drifting Wells of Amber Light: a combination of two pieces
// already in the gallery, the phyllotaxis spirals (the loom piece) and the particle system pulled by moving
// gravity wells (the ink piece). Phyllotaxis places seed n at a distance proportional to the square root of n
// and at n times the golden angle, about 137.5 degrees, round the centre, which makes two families of curving
// rows, 21 turning one way and 34 the other. A gravity well pulls what is near it toward itself. Alone, the first
// gives a perfect still lattice and the second gives loose dust with no order. Together, three wells drift slowly
// across the sunflower and each draws the seeds near it in, so the perfect lattice is bent as if by a lens:
// the rows crowd and swirl into dense amber cores, thin out in a halo around each one, and ease back to their
// true places as the well moves on. The seeds are teal where they rest and amber where they are pulled, and
// the two families of rows are drawn as fine lines so the bending of the order can be seen.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));
  const DEFAULT_SEED = 3535;
  const SEEDS = 3000;
  const WELLS = 3;
  const UNFURL = 28; // seconds the seeds take to be laid
  const LEVELS = 6;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let short = 1;
  let radius = 1;
  let spacing = 1;
  let bg = null;
  let wells = [];
  let touchX = 0;
  let touchY = 0;
  let touchA = 0;
  const pointer = Gallery.trackCanvasPointer(document.querySelector('.piece-canvas'), true);
  const sx = new Float32Array(SEEDS);
  const sy = new Float32Array(SEEDS);
  const pull = new Float32Array(SEEDS);
  const colours = [];

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    short = Math.min(w, h);
    unit = Math.max(0.8, short / 800);
    radius = Math.hypot(w, h) * 0.52;
    spacing = radius / Math.sqrt(SEEDS);
    wells = [];
    for (let k = 0; k < WELLS; k++) {
      wells.push({
        ax: rng.range(0.2, 0.38), ay: rng.range(0.18, 0.34),
        fx: rng.range(0.03, 0.06) * (rng.next() < 0.5 ? -1 : 1), fy: rng.range(0.03, 0.06),
        px: rng.range(0, TAU), py: rng.range(0, TAU),
        pulse: rng.range(0, TAU),
        x: 0, y: 0, a: 0,
      });
    }
    colours.length = 0;
    for (let l = 0; l < LEVELS; l++) {
      const f = l / (LEVELS - 1);
      const r = 60 + 195 * Math.pow(f, 1.4);
      const g = 150 + 45 * f - 70 * Math.pow(f, 2);
      const b = 140 - 80 * f;
      colours.push('rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')');
    }
    bg = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.55);
      g.addColorStop(0, '#0d1816');
      g.addColorStop(1, '#030706');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
  }

  function draw(ctx, size, dt, time) {
    for (let k = 0; k < WELLS; k++) {
      const o = wells[k];
      o.x = w * (0.5 + o.ax * Math.sin(time * o.fx + o.px));
      o.y = h * (0.5 + o.ay * Math.sin(time * o.fy + o.py));
      o.a = 0.72 + 0.2 * Math.sin(time * 0.11 + o.pulse); // how strongly it bends the seeds now
    }
    const sigma = short * 0.24;
    const sig2 = sigma * sigma;
    const placed = Math.min(SEEDS, Math.floor((time / UNFURL) * SEEDS) + 1);
    const turn = time * 0.012;

    // The pointer acts as a fourth, gentle well: it fades in under the pointer and out when it leaves or lifts.
    const step = Math.min(dt, 0.05);
    const at = pointer.position;
    if (at) {
      if (touchA < 0.02) { touchX = at.x; touchY = at.y; }
      touchX += (at.x - touchX) * (1 - Math.exp(-step * 6));
      touchY += (at.y - touchY) * (1 - Math.exp(-step * 6));
      touchA += (1 - touchA) * (1 - Math.exp(-step * 3));
    } else {
      touchA *= Math.exp(-step * 2);
    }
    const sigT2 = (short * 0.16) * (short * 0.16);
    const strengthT = 0.55 * touchA;

    for (let n = 0; n < placed; n++) {
      const r = spacing * Math.sqrt(n + 0.5);
      const a = n * GOLDEN + turn;
      let x = w / 2 + Math.cos(a) * r;
      let y = h / 2 + Math.sin(a) * r;
      let total = 0;
      for (let k = 0; k < WELLS; k++) {
        const o = wells[k];
        const dx = o.x - x;
        const dy = o.y - y;
        const f = o.a * Math.exp(-(dx * dx + dy * dy) / sig2);
        x += dx * f;
        y += dy * f;
        total += f;
      }
      if (touchA > 0.01) {
        const dx = touchX - x;
        const dy = touchY - y;
        const f = strengthT * Math.exp(-(dx * dx + dy * dy) / sigT2);
        x += dx * f;
        y += dy * f;
        total += f;
      }
      sx[n] = x;
      sy[n] = y;
      pull[n] = total;
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);

    // The two families of rows, 21 and 34 seeds apart, as fine lines.
    const margin = 30 * unit;
    ctx.lineWidth = Math.max(0.6, 0.7 * unit);
    for (let fam = 0; fam < 2; fam++) {
      const gap = fam === 0 ? 21 : 34;
      ctx.strokeStyle = fam === 0 ? 'rgba(90, 170, 160, 0.16)' : 'rgba(230, 180, 100, 0.12)';
      ctx.beginPath();
      for (let n = 0; n + gap < placed; n++) {
        const x0 = sx[n], y0 = sy[n], x1 = sx[n + gap], y1 = sy[n + gap];
        if ((x0 < -margin && x1 < -margin) || (x0 > w + margin && x1 > w + margin) || (y0 < -margin && y1 < -margin) || (y0 > h + margin && y1 > h + margin)) continue;
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
      }
      ctx.stroke();
    }

    // The seeds, teal at rest and amber where pulled, smaller in the crowded cores.
    const paths = [];
    for (let l = 0; l < LEVELS; l++) paths.push(new Path2D());
    for (let n = 0; n < placed; n++) {
      const x = sx[n], y = sy[n];
      if (x < -margin || x > w + margin || y < -margin || y > h + margin) continue;
      const f = Math.min(1, pull[n] * 0.9);
      const level = Math.min(LEVELS - 1, Math.floor(f * LEVELS));
      const r0 = spacing * 0.34 * (0.6 + 0.8 * Math.sqrt(n / SEEDS)) * (1 - 0.35 * f);
      const p = paths[level];
      p.moveTo(x + r0, y);
      p.arc(x, y, r0, 0, TAU);
    }
    for (let l = 0; l < LEVELS; l++) {
      ctx.fillStyle = colours[l];
      ctx.fill(paths[l]);
    }

    // A soft amber glow at each well.
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < WELLS; k++) {
      const o = wells[k];
      const g = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, 90 * unit);
      g.addColorStop(0, 'rgba(255, 176, 80,' + (0.22 * o.a).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255, 150, 60, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(o.x, o.y, 90 * unit, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 200,
    setup: setup,
    draw: draw,
  });
})();
