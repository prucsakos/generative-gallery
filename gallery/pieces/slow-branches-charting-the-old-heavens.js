// Slow Branches Charting the Old Heavens: a forest of L-system plants that grow from
// the trunk outward, one bracket level at a time, then hold and fade.
// The plants stand in rows: far rows are small, thin and faint, as if seen
// through haze, near rows are large and bright. Each plant has its own size,
// lean, branching angle and moment to start. Faint rings and stars recall an
// old star chart, centred on one plant near the middle, and one red dot marks
// that plant's growing tip.
// Grown segments never move, so they are drawn once into an offscreen layer
// with the sky; each frame shows that layer and draws only the newest
// stretch of each growing plant.
(function () {
  'use strict';

  const DEFAULT_SEED = 1687;
  const BACKGROUND = '#0b0b0c';
  const INK = '#ece9e1';
  const RED = '#d7261e';
  const ITERATIONS = 5;
  const LEVELS = ITERATIONS + 1;
  const SHRINK = 0.85; // each bracket level is this fraction of the one outside it
  const ANGLES = [22, 25, 28]; // branching angles in degrees; each plant takes one
  const TRUNK_WIDTH = 2.4; // stroke width in pixels at the base of a near plant
  const MIN_WIDTH = 0.6;
  const CYCLE = 50; // seconds for one growth, hold and fade; divides the 300 s restart
  const GROW = 38; // seconds of growth; the charted plant takes all of it
  const HOLD = 8; // seconds the full forest stays before fading
  const START_SPREAD = 12; // other plants start within this many seconds
  const GROW_MIN = 22; // and take at least this long to grow
  const STAR_COUNT = 140;
  const ROWS = 4;
  const HORIZON = 0.64; // the far row's base, as a fraction of the window height
  const NEAR_BASE = 0.93; // the near row's base
  const CHUNK = 32; // growing segments are moved into the layer this many at a time
  const FAR_ALPHA = 0.22; // the far row's strength, against 1 for the near row

  // Add ?seed=<number> to the URL for different stars and a different forest.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const stars = [];
  for (let i = 0; i < STAR_COUNT; i++) {
    stars.push({
      u: random.next(),
      v: random.next(),
      size: random.range(0.6, 1.6),
      brightness: random.range(0.2, 0.7),
    });
  }

  // One plant per branching angle, in unit lengths, pointing up from the origin,
  // with its height and middle so it can be scaled and centred.
  const variants = ANGLES.map(function (degrees) {
    const levels = Gallery.buildLSystemLevels({
      axiom: 'F',
      rule: 'F[+F]F[-F]',
      iterations: ITERATIONS,
      angle: (degrees * Math.PI) / 180,
      shrink: SHRINK,
      startAngle: -Math.PI / 2,
    });
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = 0;
    for (const level of levels) {
      for (const s of level) {
        minX = Math.min(minX, s.x1, s.x2);
        maxX = Math.max(maxX, s.x1, s.x2);
        minY = Math.min(minY, s.y1, s.y2);
      }
    }
    return { levels: levels, height: -minY, mid: (minX + maxX) / 2, width: maxX - minX };
  });

  let trees = [];
  let hero = null;
  let rings = [];
  let layer = null; // the sky, rings, stars and every grown segment
  let layerCtx = null;
  let layerCycle = -1; // which cycle the layer holds

  // Plants the forest in rows, far to near, each row wide enough to cross the window.
  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed + 1);
    const unit = Math.min(size.height, size.width * 1.2);
    trees = [];
    for (let row = 0; row < ROWS; row++) {
      const near = row / (ROWS - 1); // 0 for the far row, 1 for the near row
      const height = unit * (0.14 + 0.32 * Math.pow(near, 1.5));
      const spacing = height * (0.7 + 0.2 * near);
      const count = Math.max(2, Math.ceil(size.width / spacing) + 1);
      const step = (size.width + spacing) / count;
      const offset = rng.range(-0.5, 0) * step;
      const baseY = size.height * (HORIZON + (NEAR_BASE - HORIZON) * Math.pow(near, 1.4));
      for (let i = 0; i < count; i++) {
        const start = rng.range(0, START_SPREAD);
        trees.push(plant(rng, {
          row: row,
          near: near,
          x: offset + (i + 0.5 + rng.range(-0.3, 0.3)) * step,
          y: baseY + rng.range(-0.012, 0.012) * size.height * (1 - near * 0.5),
          height: height * rng.range(0.78, 1.18),
          start: start,
          grow: rng.range(GROW_MIN, GROW - start),
        }));
      }
    }

    // The charted plant: the near row's plant closest to the middle, moved to the
    // middle, a little taller, and growing for the whole of GROW like the old single plant.
    let best = null;
    for (const tree of trees) {
      if (tree.row !== ROWS - 1) continue;
      if (!best || Math.abs(tree.x - size.width / 2) < Math.abs(best.x - size.width / 2)) best = tree;
    }
    const index = trees.indexOf(best);
    hero = plant(rng, {
      row: ROWS - 1,
      near: 1,
      x: size.width / 2,
      y: size.height * NEAR_BASE,
      height: unit * 0.66,
      start: 0,
      grow: GROW,
      lean: 0,
      variant: 1,
    });
    trees[index] = hero;

    rings = [0.2, 0.36, 0.52].map(function (f) {
      return f * size.height;
    });

    // The layer matches the canvas pixel for pixel, and is reused across resizes.
    if (!layer) {
      layer = document.createElement('canvas');
      layerCtx = layer.getContext('2d');
    }
    layer.width = ctx.canvas.width;
    layer.height = ctx.canvas.height;
    const density = ctx.canvas.width / size.width;
    layerCtx.setTransform(density, 0, 0, density, 0, 0);
    layerCycle = -1;
  }

  // One plant: a scaled, leaned and maybe mirrored copy of a variant, with its
  // stroke widths and strength set by how near its row is.
  function plant(rng, o) {
    const variant = variants[o.variant !== undefined ? o.variant : Math.floor(rng.range(0, variants.length))];
    const scale = o.height / variant.height;
    const mirror = rng.next() < 0.5 ? -1 : 1;
    const lean = o.lean !== undefined ? o.lean : rng.range(-0.07, 0.07);
    const cos = Math.cos(lean);
    const sin = Math.sin(lean);
    const strength = FAR_ALPHA + (1 - FAR_ALPHA) * o.near;
    const thin = 0.35 + 0.65 * o.near;
    const widths = [];
    const alphas = [];
    for (let d = 0; d < LEVELS; d++) {
      widths.push(Math.max(o.near < 0.5 ? 0.5 : MIN_WIDTH, TRUNK_WIDTH * thin * Math.pow(SHRINK, d * 1.5)));
      alphas.push(strength * (0.55 + 0.45 * (1 - d / LEVELS)));
    }
    return {
      row: o.row,
      x: o.x,
      y: o.y,
      start: o.start,
      grow: o.grow,
      levels: variant.levels,
      // Unit point (u, v) to window: centre, mirror, scale, lean, then stand on the base.
      a: cos * scale * mirror,
      b: sin * scale * mirror,
      c: -sin * scale,
      d: cos * scale,
      tx: o.x - cos * scale * mirror * variant.mid,
      ty: o.y - sin * scale * mirror * variant.mid,
      widths: widths,
      alphas: alphas,
      baked: new Int32Array(LEVELS),
    };
  }

  // Full strength through growth and hold, then fades out.
  function alphaAt(t) {
    if (t < GROW + HOLD) return 1;
    return 1 - (t - GROW - HOLD) / (CYCLE - GROW - HOLD);
  }

  // Starts the layer of a new cycle: the empty sky, its rings and stars.
  function resetLayer(size) {
    const c = layerCtx;
    c.globalAlpha = 1;
    c.fillStyle = BACKGROUND;
    c.fillRect(0, 0, size.width, size.height);

    // A faint haze along the far rows, so they sit in air rather than on black.
    const top = size.height * (HORIZON - 0.12);
    const bottom = size.height * (HORIZON + 0.1);
    const haze = c.createLinearGradient(0, top, 0, bottom);
    haze.addColorStop(0, 'rgba(236, 233, 225, 0)');
    haze.addColorStop(0.6, 'rgba(236, 233, 225, 0.05)');
    haze.addColorStop(1, 'rgba(236, 233, 225, 0)');
    c.fillStyle = haze;
    c.fillRect(0, top, size.width, bottom - top);

    c.strokeStyle = INK;
    c.lineWidth = 1;
    c.globalAlpha = 0.12;
    for (const r of rings) {
      c.beginPath();
      c.arc(hero.x, hero.y, r, 0, Math.PI * 2);
      c.stroke();
    }

    c.fillStyle = INK;
    for (const star of stars) {
      c.globalAlpha = star.brightness;
      c.beginPath();
      c.arc(star.u * size.width, star.v * size.height, star.size, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    c.lineCap = 'round';
    for (const tree of trees) tree.baked.fill(0);
  }

  // Adds segments [from, to) of one level of a tree to the current path.
  function addSegments(c, tree, segments, from, to) {
    for (let i = from; i < to; i++) {
      const s = segments[i];
      c.moveTo(tree.tx + tree.a * s.x1 + tree.c * s.y1, tree.ty + tree.b * s.x1 + tree.d * s.y1);
      c.lineTo(tree.tx + tree.a * s.x2 + tree.c * s.y2, tree.ty + tree.b * s.x2 + tree.d * s.y2);
    }
  }

  // Grows one tree to time t. Whole segments go into the layer in fixed chunks
  // of CHUNK, so the layer is the same at any frame rate; the rest of the
  // growing level, and the part-grown segment, are drawn on ctx. With no ctx it
  // only fills the layer, which is done before the layer is shown, so that no
  // chunk is missing from a frame. Returns the growing tip, or null.
  function growTree(ctx, tree, t, fade) {
    const progress = Math.min(1, Math.max(0, (t - tree.start) / tree.grow));
    if (progress <= 0) return null;
    const reach = progress * LEVELS;
    let tip = null;
    for (let depth = 0; depth < LEVELS; depth++) {
      const amount = Math.min(1, Math.max(0, reach - depth));
      if (amount <= 0) break;
      const segments = tree.levels[depth];
      const visible = amount * segments.length;
      const whole = Math.floor(visible);
      const bakeTo = whole >= segments.length ? segments.length : whole - (whole % CHUNK);
      if (bakeTo > tree.baked[depth]) {
        layerCtx.globalAlpha = tree.alphas[depth];
        layerCtx.lineWidth = tree.widths[depth];
        layerCtx.beginPath();
        addSegments(layerCtx, tree, segments, tree.baked[depth], bakeTo);
        layerCtx.stroke();
        tree.baked[depth] = bakeTo;
      }
      if (!ctx || tree.baked[depth] >= segments.length) continue;

      ctx.globalAlpha = fade * tree.alphas[depth];
      ctx.lineWidth = tree.widths[depth];
      ctx.beginPath();
      addSegments(ctx, tree, segments, tree.baked[depth], whole);
      const partial = visible - whole;
      if (partial > 0 && whole < segments.length) {
        const s = segments[whole];
        const x1 = tree.tx + tree.a * s.x1 + tree.c * s.y1;
        const y1 = tree.ty + tree.b * s.x1 + tree.d * s.y1;
        const x2 = tree.tx + tree.a * s.x2 + tree.c * s.y2;
        const y2 = tree.ty + tree.b * s.x2 + tree.d * s.y2;
        const ex = x1 + (x2 - x1) * partial;
        const ey = y1 + (y2 - y1) * partial;
        ctx.moveTo(x1, y1);
        ctx.lineTo(ex, ey);
        if (amount < 1) tip = { x: ex, y: ey };
      }
      ctx.stroke();
    }
    return tip;
  }

  function draw(ctx, size, dt, time) {
    const cycle = Math.floor(time / CYCLE);
    if (cycle !== layerCycle) {
      resetLayer(size);
      layerCycle = cycle;
    }
    const t = time - cycle * CYCLE;
    const alpha = alphaAt(t);

    // Every plant is drawn in the same ink with only its strength changing, so
    // plants can be laid down in any order and still overlap the same way.
    layerCtx.strokeStyle = INK;
    for (const tree of trees) {
      growTree(null, tree, t, alpha);
    }

    // The layer is opaque, so it replaces the background; while fading it is laid
    // over the bare background at the fade's strength.
    if (alpha < 1) Gallery.fillBackground(ctx, size, BACKGROUND);
    ctx.globalAlpha = alpha;
    ctx.drawImage(layer, 0, 0, size.width, size.height);

    ctx.strokeStyle = INK;
    ctx.lineCap = 'round';
    let tip = null;
    for (const tree of trees) {
      const growing = growTree(ctx, tree, t, alpha);
      if (tree === hero) tip = growing;
    }

    if (tip && t < GROW) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = RED;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
