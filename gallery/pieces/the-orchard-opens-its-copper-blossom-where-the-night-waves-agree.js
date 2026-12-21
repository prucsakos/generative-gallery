// The Orchard Opens Its Copper Blossom Where the Night Waves Agree: wave interference from several moving
// sources, read as an orchard in bloom at night, in burgundy and plum with brushed copper. Wave interference
// is what happens where rings of waves from several sources overlap: they add, so the water rises where
// crests meet, falls where troughs meet, and stays flat on the lines where a crest meets a trough. Here
// five sources drift slowly about the window on loops of their own, and each sends out circular waves. The
// sum of the five is drawn as a soft field of plum and burgundy, with the flat lines where the waves cancel
// picked out in brushed copper. An orchard is planted across the window in staggered rows, and every tree
// reads the sum of the waves where it stands: where the waves reinforce each other its blossom opens, slowly,
// five petals in copper and pale rose, and where they cancel the blossom closes back to a bud. So the
// blossoms open and close in broad drifting bands, following the interference pattern as it moves.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 4747;
  const SOURCES = 5;
  const WAVELENGTH = 0.24; // in shorter sides
  const SPEED = 0.03; // how fast the waves travel, in shorter sides a second
  const ROWS = 17; // rows of trees across the shorter side
  const FIELD_CELLS = 42000; // the resolution of the soft field behind the trees
  const OPEN_RATE = 1.1; // how fast a blossom opens or closes, per second
  const LEVELS = 6;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let short = 1;
  let fw = 0;
  let fh = 0;
  let image = null;
  let offscreen = null;
  let offCtx = null;
  let veil = null;
  let trees = [];
  const sources = [];
  const sx = new Float64Array(SOURCES);
  const sy = new Float64Array(SOURCES);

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

    const grid = Gallery.gridForBudget(FIELD_CELLS, size, 24);
    fw = grid.width;
    fh = grid.height;
    const pixels = Gallery.createPixelBuffer(fw, fh);
    offscreen = pixels.canvas;
    offCtx = pixels.ctx;
    image = pixels.image;

    sources.length = 0;
    for (let k = 0; k < SOURCES; k++) {
      sources.push({
        cx: rng.range(0.25, 0.75),
        cy: rng.range(0.28, 0.72),
        ax: rng.range(0.14, 0.32),
        ay: rng.range(0.12, 0.28),
        fx: rng.range(0.011, 0.026),
        fy: rng.range(0.011, 0.026),
        px: rng.range(0, TAU),
        py: rng.range(0, TAU),
        phase: rng.range(0, TAU),
      });
    }

    // The orchard: trees in staggered rows, each a little off its place, as planted trees are.
    trees = [];
    const spacing = short / ROWS;
    const rows = Math.ceil(h / (spacing * 0.9)) + 1;
    const cols = Math.ceil(w / spacing) + 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = (c + (r % 2) * 0.5) * spacing + rng.range(-0.1, 0.1) * spacing - spacing * 0.25;
        const y = r * spacing * 0.9 + rng.range(-0.1, 0.1) * spacing - spacing * 0.1;
        trees.push({ x: x, y: y, open: 0, turn: rng.range(0, TAU), size: rng.range(0.85, 1.1) });
      }
    }
    trees.spacing = spacing;

    veil = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, short * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      g.addColorStop(0, 'rgba(0, 0, 0, 0)');
      g.addColorStop(1, 'rgba(8, 2, 12, 0.62)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
  }

  // The sum of the waves at a point, between -1 and 1.
  const K = function () {
    return TAU / (WAVELENGTH * short);
  };
  function field(x, y, time, k, omega) {
    let sum = 0;
    for (let s = 0; s < SOURCES; s++) {
      const d = Math.hypot(x - sx[s], y - sy[s]);
      sum += Math.cos(k * d - omega * time - sources[s].phase);
    }
    return sum / SOURCES;
  }

  function paintField(time, k, omega) {
    const d = image.data;
    const cellW = w / fw;
    const cellH = h / fh;
    let i = 0;
    for (let y = 0; y < fh; y++) {
      const py = (y + 0.5) * cellH;
      for (let x = 0; x < fw; x++) {
        const px = (x + 0.5) * cellW;
        const f = field(px, py, time, k, omega);
        const v = (f + 1) * 0.5;
        // Plum in the troughs, burgundy on the crests.
        const t = Math.pow(v, 1.3);
        let r = 16 + t * 150;
        let g = 6 + t * 34;
        let b = 26 + t * 54;
        // Brushed copper along the flat lines where the waves cancel.
        const line = Math.exp(-(f * f) / 0.0035);
        r += line * 120;
        g += line * 64;
        b += line * 30;
        const o = i * 4;
        d[o] = r;
        d[o + 1] = g;
        d[o + 2] = b;
        d[o + 3] = 255;
        i++;
      }
    }
    offCtx.putImageData(image, 0, 0);
  }

  function draw(ctx, size, dt, time) {
    const k = K();
    const omega = TAU * (SPEED / WAVELENGTH);
    for (let s = 0; s < SOURCES; s++) {
      const o = sources[s];
      sx[s] = (o.cx + o.ax * Math.sin(time * o.fx * TAU + o.px)) * w;
      sy[s] = (o.cy + o.ay * Math.sin(time * o.fy * TAU + o.py)) * h;
    }

    paintField(time, k, omega);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(offscreen, 0, 0, size.width, size.height);

    // Each tree reads the waves where it stands, and its blossom follows slowly: open on a crest, shut in a trough.
    const step = Math.min(dt, 0.05) * OPEN_RATE;
    const spacing = trees.spacing;
    const buds = new Path2D();
    const petals = [];
    const centres = [];
    for (let l = 0; l < LEVELS; l++) {
      petals.push(new Path2D());
      centres.push(new Path2D());
    }
    for (let n = 0; n < trees.length; n++) {
      const t = trees[n];
      if (t.x < -spacing || t.x > w + spacing || t.y < -spacing || t.y > h + spacing) continue;
      const f = field(t.x, t.y, time, k, omega);
      const target = Math.max(0, Math.min(1, (f - 0.05) / 0.8));
      t.open += Math.max(-step, Math.min(step, target - t.open));
      if (t.open < 0.06) {
        buds.moveTo(t.x + 1.7 * unit, t.y);
        buds.arc(t.x, t.y, 1.7 * unit, 0, TAU);
        continue;
      }
      const level = Math.min(LEVELS - 1, Math.floor(t.open * LEVELS));
      const r = spacing * 0.5 * t.size * (0.25 + 0.75 * t.open);
      const pr = r * 0.5; // the radius of a petal
      const p = petals[level];
      for (let q = 0; q < 5; q++) {
        const a = t.turn + (q / 5) * TAU;
        const cx = t.x + Math.cos(a) * r * 0.55;
        const cy = t.y + Math.sin(a) * r * 0.55;
        p.moveTo(cx + pr, cy);
        p.arc(cx, cy, pr, 0, TAU);
      }
      const c = centres[level];
      c.moveTo(t.x + r * 0.2, t.y);
      c.arc(t.x, t.y, r * 0.2, 0, TAU);
    }

    // Buds: small, dim copper points.
    ctx.fillStyle = 'rgba(190, 110, 80, 0.5)';
    ctx.fill(buds);
    // Petals, deeper rose when only half open and brushed copper to pale when open, and a gold heart.
    ctx.globalCompositeOperation = 'lighter';
    for (let l = 0; l < LEVELS; l++) {
      const u = l / (LEVELS - 1);
      const red = 150 + 100 * u;
      const grn = 46 + 120 * u;
      const blu = 80 + 90 * u;
      ctx.fillStyle = 'rgba(' + (red | 0) + ',' + (grn | 0) + ',' + (blu | 0) + ',' + (0.3 + 0.3 * u).toFixed(3) + ')';
      ctx.fill(petals[l]);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (let l = 0; l < LEVELS; l++) {
      ctx.fillStyle = 'rgba(255, 226, 170,' + (0.5 + 0.5 * (l / (LEVELS - 1))).toFixed(3) + ')';
      ctx.fill(centres[l]);
    }
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
