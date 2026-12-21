// The Rain Unpicks the Silver Boughs in the Teal Lake: recursive fractal branching, read as rain
// on a lake, in charcoal with teal and pale silver. A tree is the simplest recursive fractal: a
// branch ends in two or three smaller branches, each of which ends in smaller ones, and so on to a fine
// twig. This tree stands on the far shore and grows level by level over the first minute and a half,
// each level a little smaller than the one before, and sways very slightly in the wind. Below the
// shore line lies the lake, which holds the tree's reflection. Rain falls on the lake in slow rings, and
// each ring shears the reflection sideways where it passes, so the branches break up and
// mend again as the rings widen and fade. Faint silver rain falls through the charcoal sky. A mouse or a
// finger over the water lets fall a drop of its own, so the lake answers a touch with a ring.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 2929;
  const MAX_DEPTH = 10;
  const LEVEL_SECONDS = 8; // each level of branches takes this long to grow
  const STRIP = 3; // height of a strip of the reflection, in pixels
  const RING_RATE = 2.4; // new rain rings per second
  const RING_LIFE = 6; // seconds a ring lasts
  const DROPS = 140;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  // The tree is built once as nested nodes: a turn from its parent, a length, and its children.
  function makeNode(depth, turn) {
    const node = {
      turn: turn,
      len: depth === 0 ? 1 : rng.range(0.64, 0.8),
      depth: depth,
      phase: rng.range(0, TAU),
      kids: [],
    };
    if (depth < MAX_DEPTH) {
      const three = depth > 1 && depth < MAX_DEPTH - 2 && rng.next() < 0.18;
      const spread = rng.range(0.32, 0.55);
      node.kids.push(makeNode(depth + 1, -spread + rng.range(-0.08, 0.08)));
      node.kids.push(makeNode(depth + 1, spread + rng.range(-0.08, 0.08)));
      if (three) node.kids.push(makeNode(depth + 1, rng.range(-0.1, 0.1)));
    }
    return node;
  }
  const TREE = makeNode(0, 0);

  let w = 0;
  let h = 0;
  let scale = 1;
  let unit = 1;
  let horizon = 0;
  let treeLayer = null;
  let treeCtx = null;
  let mirror = null;
  let mirrorCtx = null;
  let sky = null;
  let water = null;
  let rings = [];
  let drops = [];
  let ringClock = 0;
  let trunk = 0;
  let baseX = 0;

  function makeLayer(ctx) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    return { canvas: canvas, ctx: c };
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    scale = ctx.canvas.width / w;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    horizon = h * 0.56;
    baseX = w * 0.4;
    trunk = h * 0.125;

    const a = makeLayer(ctx);
    treeLayer = a.canvas;
    treeCtx = a.ctx;
    const b = makeLayer(ctx);
    mirror = b.canvas;
    mirrorCtx = b.ctx;

    const s = makeLayer(ctx);
    const g = s.ctx.createLinearGradient(0, 0, 0, horizon);
    g.addColorStop(0, '#0f1214');
    g.addColorStop(0.7, '#1e2528');
    g.addColorStop(1, '#2b3a3d');
    s.ctx.fillStyle = g;
    s.ctx.fillRect(0, 0, w, horizon + 1);
    sky = s.canvas;

    const m = makeLayer(ctx);
    const wg = m.ctx.createLinearGradient(0, horizon, 0, h);
    wg.addColorStop(0, '#16383c');
    wg.addColorStop(0.5, '#0c2428');
    wg.addColorStop(1, '#050f12');
    m.ctx.fillStyle = wg;
    m.ctx.fillRect(0, horizon, w, h - horizon);
    water = m.canvas;

    rings = [];
    ringClock = 0;
    drops = [];
    for (let i = 0; i < DROPS; i++) drops.push({ x: rng.next() * w, y: rng.next() * horizon, v: rng.range(0.6, 1.1) });
  }

  // Draws a branch and, recursively, everything that grows from it.
  function branch(c, node, x, y, angle, length, time) {
    // The level appears at its time and grows in over one level's time.
    const born = node.depth * LEVEL_SECONDS;
    const grow = Math.min(1, Math.max(0, (time - born) / LEVEL_SECONDS));
    if (grow <= 0) return;
    const sway = Math.sin(time * 0.35 + node.phase) * 0.012 * (1 + node.depth * 0.5);
    const a = angle + node.turn + sway;
    const l = length * node.len * grow;
    const x2 = x + Math.cos(a) * l;
    const y2 = y + Math.sin(a) * l;
    c.lineWidth = Math.max(0.5, (4.4 - node.depth * 0.45)) * unit;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x2, y2);
    c.stroke();
    if (grow < 1) return;
    for (const kid of node.kids) branch(c, kid, x2, y2, a, length * node.len, time);
  }

  function drawTree(time) {
    treeCtx.clearRect(0, 0, w, h);
    treeCtx.lineCap = 'round';
    treeCtx.strokeStyle = 'rgba(214, 224, 228, 0.9)';
    branch(treeCtx, TREE, baseX, horizon, -Math.PI / 2, trunk, time);
    mirrorCtx.clearRect(0, 0, w, h);
    mirrorCtx.save();
    mirrorCtx.translate(0, 2 * horizon);
    mirrorCtx.scale(1, -1);
    mirrorCtx.drawImage(treeLayer, 0, 0, w, h);
    mirrorCtx.restore();
  }

  function addRing(x, y) {
    rings.push({
      x: x === undefined ? rng.range(0.05, 0.95) * w : x,
      y: y === undefined ? horizon + Math.pow(rng.next(), 0.8) * (h - horizon) * 0.95 + 6 : y,
      age: 0,
    });
  }

  // A touch or a mouse over the water lets fall a drop of its own: a ring where the pointer lands, and
  // then one more each time it has travelled a little way or rested a moment, never faster than gently.
  const pointer = Gallery.trackCanvasPointer(document.querySelector('.piece-canvas'), true);
  let lastDrop = null; // where and when the last pointer drop fell
  function pointerDrops(time) {
    const p = pointer.position;
    if (!p || p.y < horizon + 4 || p.y > h) {
      lastDrop = p ? lastDrop : null; // leaving the canvas lets the next touch count as a fresh landing
      return;
    }
    const moved = lastDrop ? Math.hypot(p.x - lastDrop.x, p.y - lastDrop.y) : Infinity;
    const waited = lastDrop ? time - lastDrop.t : Infinity;
    if (moved > 70 * unit && waited > 0.35) {
      addRing(p.x, p.y);
      lastDrop = { x: p.x, y: p.y, t: time };
    }
  }

  function shear(y) {
    // How far the rings push the reflection sideways at height y.
    let off = 0;
    for (const r of rings) {
      const k = r.age / RING_LIFE;
      const persp = 0.22 + 0.5 * ((r.y - horizon) / (h - horizon));
      const ry = (14 + k * 0.32 * w) * persp;
      const dy = Math.abs(y - r.y);
      const edge = (dy - ry) / (16 * unit);
      // A broad, slow wobble, so the reflection bends in smooth waves and does not tear into steps.
      if (edge > -3 && edge < 3) off += Math.exp(-edge * edge) * Math.sin(dy * 0.28) * 6 * unit * (1 - k) * (1 - k);
    }
    return off;
  }

  function draw(ctx, size, dt, time) {
    const step = Math.min(dt, 0.1);
    ctx.globalAlpha = 1;
    ctx.drawImage(sky, 0, 0, w, h);
    ctx.drawImage(water, 0, 0, w, h);

    // A pale glow along the shore line.
    const glow = ctx.createLinearGradient(0, horizon - 24 * unit, 0, horizon + 24 * unit);
    glow.addColorStop(0, 'rgba(160, 200, 205, 0)');
    glow.addColorStop(0.5, 'rgba(160, 200, 205, 0.16)');
    glow.addColorStop(1, 'rgba(160, 200, 205, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, horizon - 24 * unit, w, 48 * unit);

    // Rain rings are born, age and die.
    ringClock += step * RING_RATE;
    while (ringClock >= 1) {
      addRing();
      ringClock -= 1;
    }
    pointerDrops(time);
    for (const r of rings) r.age += step;
    rings = rings.filter(function (r) { return r.age < RING_LIFE; });

    drawTree(time);

    // The reflection, in strips, each shifted by the rings, fading with depth.
    const water0 = Math.floor(horizon);
    for (let y = water0; y < h; y += STRIP) {
      const t = (y - horizon) / (h - horizon);
      ctx.globalAlpha = 0.62 * (1 - t * 0.75);
      ctx.drawImage(mirror, 0, y * scale, mirror.width, STRIP * scale, shear(y + STRIP / 2), y, w, STRIP);
    }
    ctx.globalAlpha = 1;

    // The tree itself, over the shore.
    ctx.drawImage(treeLayer, 0, 0, w, h);

    // The rings, as thin silver ellipses.
    ctx.lineWidth = Math.max(0.8, unit);
    for (const r of rings) {
      const k = r.age / RING_LIFE;
      const persp = 0.22 + 0.5 * ((r.y - horizon) / (h - horizon));
      for (let j = 0; j < 3; j++) {
        const rad = 14 + (k - j * 0.07) * 0.32 * w;
        if (rad <= 3) continue;
        ctx.strokeStyle = 'rgba(190, 225, 228, ' + (0.5 * (1 - k) * (1 - k) * (1 - j * 0.3)).toFixed(3) + ')';
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, rad, rad * persp, 0, 0, TAU);
        ctx.stroke();
      }
    }

    // Faint rain falling through the sky, in short silver strokes.
    ctx.strokeStyle = 'rgba(200, 215, 220, 0.16)';
    ctx.lineWidth = Math.max(0.6, 0.8 * unit);
    ctx.beginPath();
    for (const d of drops) {
      d.y += 260 * d.v * step;
      d.x -= 40 * d.v * step;
      if (d.y > horizon) {
        d.y = -10;
        d.x = rng.next() * (w + 60);
      }
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x + 3 * d.v, d.y + 14 * d.v);
    }
    ctx.stroke();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 220,
    setup: setup,
    draw: draw,
  });
})();
