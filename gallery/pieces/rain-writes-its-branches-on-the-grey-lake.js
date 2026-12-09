// Rain Writes Its Branches on the Grey Lake: an L-system that grows over time, read as
// rain on a lake, in monochrome with fine grain. An L-system is a rule that rewrites
// a short string again and again; read as turtle moves, the string becomes a
// branching plant. A forest of bare trees grows one level of branching at a time
// along the far shore, each starting at its own moment, while a soft rain falls.
// The trees stand in rows: the far rows are small and pale in the haze over a misty
// bank, the near row stands tall at the water's edge. Each drop lands on the lake
// and opens a thin ring, and the trees are reflected in the water, the reflection
// broken into shimmering bands by the rain. When the trees are fully grown they
// stand a while, then the piece fades and the trees grow again.
// Grown segments never move, so they are drawn once into an offscreen layer with
// the sky and water; each frame shows that layer and draws only the newest
// stretch of each growing tree, then the bands, rain and rings.
(function () {
  'use strict';

  const DEFAULT_SEED = 6420;
  const HORIZON = 0.56; // where the shore meets the water, as a fraction of the height
  const SKY_TOP = '#08090a';
  const SKY_HAZE = '#42464a';
  const WATER_TOP = '#2c2f32';
  const WATER_BOTTOM = '#060707';
  const BANK_TOP = 'rgba(66, 70, 74, 0)'; // the far bank fades up into the haze
  const BANK_FOOT = '#1d1f21'; // and darkens toward the shore
  const BRANCH = 'rgb(232, 232, 228)';
  const ITERATIONS = 4;
  const LEVELS = ITERATIONS + 1;
  const ANGLES = [21, 24, 27]; // branching angles in degrees; each tree takes one
  const SHRINK = 0.6;
  const ROWS = 4;
  const BANK = 0.05; // how far the far row stands above the shore, as a fraction of the height
  const FAR_STRENGTH = 0.3; // the far row's strength, against 1 for the near row
  const GROW_MIN = 60; // seconds a tree takes to grow fully, at least
  const GROW = 80; // and at most
  const START_SPREAD = 30; // trees start growing at times spread over this many seconds
  const HOLD = 25; // seconds the grown trees stand before the piece fades and starts again
  const CHUNK = 8; // growing segments are moved into the layer this many at a time
  const RAIN_COUNT = 90; // drops in the air at once
  const RAIN_SPEED = 240; // pixels per second
  const RING_LIFE = 3.6; // seconds a ring takes to open and fade
  const RING_MAX = 70; // widest a ring grows, in pixels at a window 1000 pixels wide
  const RING_SQUASH = 0.26; // rings are seen at a low angle, so they are flattened

  // Add ?seed=<number> to the URL for a different shore.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // One tree per branching angle in unit space, growing upward from the origin,
  // with its height and width so it can be scaled and spaced.
  const variants = ANGLES.map(function (degrees) {
    const levels = Gallery.buildLSystemLevels({
      axiom: 'F',
      rule: 'F[+F]F[-F]F',
      iterations: ITERATIONS,
      angle: (degrees * Math.PI) / 180,
      shrink: SHRINK,
      startAngle: -Math.PI / 2,
    });
    let height = 0;
    let minX = 0;
    let maxX = 0;
    for (const level of levels) {
      for (const s of level) {
        height = Math.max(height, -s.y1, -s.y2);
        minX = Math.min(minX, s.x1, s.x2);
        maxX = Math.max(maxX, s.x1, s.x2);
      }
    }
    return { levels: levels, height: height, width: maxX - minX };
  });

  let trees = [];
  let drops = [];
  let rings = [];
  let horizonY = 0;
  let endTime = 1;
  let now = 0;
  let layer = null; // sky, bank, water and every grown segment
  let layerCtx = null;
  let layerFresh = false; // false until the layer holds the empty scene
  let rowStarts = []; // index of each row's first tree in trees, and the count at the end

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    horizonY = size.height * HORIZON;
    const unit = Math.min(size.height, size.width * 1.2);
    trees = [];
    endTime = 0;
    rowStarts = [];
    for (let row = 0; row < ROWS; row++) {
      rowStarts.push(trees.length);
      const near = row / (ROWS - 1); // 0 for the far row, 1 for the near row
      const height = unit * (0.1 + 0.26 * Math.pow(near, 1.6));
      const spacing = height * (0.85 + 0.4 * near);
      const count = Math.max(2, Math.ceil(size.width / spacing) + 1);
      const step = (size.width + spacing) / count;
      const offset = rng.range(-0.5, 0) * step;
      const baseY = horizonY - size.height * BANK * Math.pow(1 - near, 1.3);
      for (let i = 0; i < count; i++) {
        const variant = variants[Math.floor(rng.range(0, variants.length))];
        const x = offset + (i + 0.5 + rng.range(-0.3, 0.3)) * step;
        const scale = (height * rng.range(0.75, 1.25)) / variant.height;
        const lean = rng.range(-0.08, 0.08);
        const mirror = rng.next() < 0.5 ? -1 : 1;
        const strength = FAR_STRENGTH + (1 - FAR_STRENGTH) * near;
        const thin = 0.45 + 0.55 * near;
        const start = rng.range(0, START_SPREAD);
        const grow = rng.range(GROW_MIN, GROW);
        endTime = Math.max(endTime, start + grow);
        const widthsUp = [];
        const widthsDown = [];
        const alphasUp = [];
        const alphasDown = [];
        for (let d = 0; d < LEVELS; d++) {
          widthsUp.push(Math.max(0.6 + 0.3 * near, (3.4 - d * 0.7) * thin));
          widthsDown.push(Math.max(0.6 + 0.3 * near, (3 - d * 0.6) * thin));
          alphasUp.push(strength * (0.95 - 0.12 * d));
          alphasDown.push(strength * (0.32 - 0.04 * d));
        }
        // Unit point (u, v) to window: mirror, scale, lean the tree a little, then
        // stand it on its base; the reflection flips about the shore.
        trees.push({
          start: start,
          grow: grow,
          levels: variant.levels,
          baked: new Int32Array(LEVELS),
          live: -1,
          liveTo: 0,
          livePartial: 0,
          up: { a: scale * mirror, c: -lean * scale, d: scale, tx: x, ty: baseY, widths: widthsUp, alphas: alphasUp },
          down: { a: scale * mirror, c: -lean * scale, d: -scale, tx: x, ty: 2 * horizonY - baseY, widths: widthsDown, alphas: alphasDown },
        });
      }
    }
    rowStarts.push(trees.length);
    endTime += HOLD;

    // The layer matches the canvas pixel for pixel, and is reused across resizes.
    if (!layer) {
      layer = document.createElement('canvas');
      layerCtx = layer.getContext('2d');
    }
    layer.width = ctx.canvas.width;
    layer.height = ctx.canvas.height;
    const density = ctx.canvas.width / size.width;
    layerCtx.setTransform(density, 0, 0, density, 0, 0);
    layerFresh = false;

    rings = [];
    drops = [];
    for (let i = 0; i < RAIN_COUNT; i++) {
      drops.push(newDrop(size, true));
    }
  }

  // The empty scene: sky glowing toward the haze at the shore, a misty bank under
  // the far rows, and the water below with the bank's darker reflection.
  function paintScene(size) {
    const c = layerCtx;
    const bankTop = horizonY - size.height * BANK * 1.6;
    const sky = c.createLinearGradient(0, 0, 0, horizonY);
    sky.addColorStop(0, SKY_TOP);
    sky.addColorStop(1, SKY_HAZE);
    c.fillStyle = sky;
    c.fillRect(0, 0, size.width, horizonY);
    const bank = c.createLinearGradient(0, bankTop, 0, horizonY);
    bank.addColorStop(0, BANK_TOP);
    bank.addColorStop(1, BANK_FOOT);
    c.fillStyle = bank;
    c.fillRect(0, bankTop, size.width, horizonY - bankTop);

    const water = c.createLinearGradient(0, horizonY, 0, size.height);
    water.addColorStop(0, WATER_TOP);
    water.addColorStop(1, WATER_BOTTOM);
    c.fillStyle = water;
    c.fillRect(0, horizonY, size.width, size.height - horizonY);
    const mirrored = c.createLinearGradient(0, horizonY, 0, 2 * horizonY - bankTop);
    mirrored.addColorStop(0, 'rgba(14, 15, 16, 0.5)');
    mirrored.addColorStop(1, 'rgba(14, 15, 16, 0)');
    c.fillStyle = mirrored;
    c.fillRect(0, horizonY, size.width, horizonY - bankTop);

    c.strokeStyle = BRANCH;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.globalAlpha = 1;
    for (const tree of trees) tree.baked.fill(0);
    layerFresh = true;
  }

  // A raindrop that will land at a random place on the water.
  function newDrop(size, anywhere) {
    const landing = random.range(horizonY + size.height * 0.03, size.height);
    return {
      x: random.range(0, size.width),
      y: anywhere ? random.range(-size.height * 0.2, landing) : random.range(-40, 0),
      landing: landing,
      speed: RAIN_SPEED * random.range(0.8, 1.2),
    };
  }

  // Adds segments [from, to) of a level to the current path, plus the first
  // `partial` of segment `to`, placed by view (the tree or its reflection).
  function addSegments(c, view, segments, from, to, partial) {
    for (let i = from; i < to; i++) {
      const s = segments[i];
      c.moveTo(view.tx + view.a * s.x1 + view.c * s.y1, view.ty + view.d * s.y1);
      c.lineTo(view.tx + view.a * s.x2 + view.c * s.y2, view.ty + view.d * s.y2);
    }
    if (partial > 0) {
      const s = segments[to];
      const x1 = view.tx + view.a * s.x1 + view.c * s.y1;
      const y1 = view.ty + view.d * s.y1;
      c.moveTo(x1, y1);
      c.lineTo(
        x1 + (view.tx + view.a * s.x2 + view.c * s.y2 - x1) * partial,
        y1 + (view.ty + view.d * s.y2 - y1) * partial
      );
    }
  }

  // Strokes segments [from, to) of a level for one view into the layer.
  function bakeLevel(view, depth, segments, from, to) {
    layerCtx.globalAlpha = view.alphas[depth];
    layerCtx.lineWidth = view.widths[depth];
    layerCtx.beginPath();
    addSegments(layerCtx, view, segments, from, to, 0);
    layerCtx.stroke();
  }

  // Grows one tree and its reflection to time t. Whole segments go into the layer
  // in fixed chunks of CHUNK, so the layer is the same at any frame rate. Only one
  // level grows at a time; what of it is not in the layer yet is noted on the tree
  // (live, liveTo, livePartial) to be drawn on the canvas.
  function growTree(tree, time) {
    tree.live = -1;
    const progress = Math.min(1, Math.max(0, (time - tree.start) / tree.grow));
    if (progress <= 0) return;
    const reach = progress * LEVELS;
    for (let depth = 0; depth < LEVELS; depth++) {
      const amount = Math.min(1, Math.max(0, reach - depth));
      if (amount <= 0) break;
      const segments = tree.levels[depth];
      const baked = tree.baked[depth];
      if (baked >= segments.length) continue;
      const visible = amount * segments.length;
      const whole = Math.floor(visible);
      const bakeTo = whole >= segments.length ? segments.length : whole - (whole % CHUNK);
      if (bakeTo > baked) {
        bakeLevel(tree.down, depth, segments, baked, bakeTo);
        bakeLevel(tree.up, depth, segments, baked, bakeTo);
        tree.baked[depth] = bakeTo;
        if (bakeTo >= segments.length) continue;
      }
      tree.live = depth;
      tree.liveTo = whole;
      tree.livePartial = visible - whole;
      return;
    }
  }

  // Draws the growing levels not yet in the layer: one path per row, level and
  // view, since a row shares its widths and strengths.
  function drawLive(ctx, viewName) {
    for (let r = 0; r < rowStarts.length - 1; r++) {
      for (let depth = 0; depth < LEVELS; depth++) {
        let any = null;
        for (let i = rowStarts[r]; i < rowStarts[r + 1]; i++) {
          const tree = trees[i];
          if (tree.live !== depth) continue;
          const view = tree[viewName];
          if (!any) {
            any = view;
            ctx.globalAlpha = view.alphas[depth];
            ctx.lineWidth = view.widths[depth];
            ctx.beginPath();
          }
          addSegments(ctx, view, tree.levels[depth], tree.baked[depth], tree.liveTo, tree.livePartial);
        }
        if (any) ctx.stroke();
      }
    }
  }

  function draw(ctx, size, dt, time) {
    now = time;
    if (!layerFresh) paintScene(size);
    for (const tree of trees) {
      growTree(tree, time);
    }
    ctx.drawImage(layer, 0, 0, size.width, size.height);

    // The trees and then their reflections, both growing together. All are drawn in
    // one colour with only their strength changing, so trees can be laid down in any
    // order and still overlap the same way.
    ctx.strokeStyle = BRANCH;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    drawLive(ctx, 'down');
    drawLive(ctx, 'up');
    ctx.globalAlpha = 1;

    // The lake breaks the reflection into thin bands, moving slowly with the rain.
    ctx.fillStyle = 'rgba(8, 9, 10, 0.55)';
    for (let y = horizonY + 3; y < size.height; y += 5) {
      const shimmer = 0.5 + 0.5 * Math.sin(y * 0.19 + time * 0.8 + Math.sin(y * 0.031 + time * 0.3) * 2.2);
      ctx.globalAlpha = 0.25 + 0.6 * shimmer;
      ctx.fillRect(0, y, size.width, 1.5 + 1.5 * shimmer);
    }
    ctx.globalAlpha = 1;

    // The shore line.
    ctx.strokeStyle = 'rgba(232, 232, 228, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 0.5);
    ctx.lineTo(size.width, horizonY + 0.5);
    ctx.stroke();

    // Rain: each drop falls as a short streak, and where it reaches the water it opens a ring.
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(232, 232, 228, 0.22)';
    ctx.beginPath();
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      d.y += d.speed * dt;
      d.x += d.speed * dt * 0.12;
      if (d.y >= d.landing) {
        rings.push({ x: d.x, y: d.landing, born: time });
        drops[i] = newDrop(size, false);
        continue;
      }
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - 1.6, d.y - 11);
    }
    ctx.stroke();

    const scale = size.width / 1000;
    ctx.lineWidth = 1;
    rings = rings.filter(function (r) {
      return time - r.born < RING_LIFE;
    });
    for (const r of rings) {
      const age = (time - r.born) / RING_LIFE;
      const radius = RING_MAX * scale * Math.sqrt(age) * (0.5 + r.x % 7 / 14);
      ctx.strokeStyle = 'rgba(232, 232, 228, ' + (0.5 * (1 - age) * (1 - age)) + ')';
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, radius, radius * RING_SQUASH, 0, 0, Gallery.TAU);
      ctx.stroke();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    done: function () {
      return now >= endTime;
    },
    setup: setup,
    draw: draw,
  });
})();
