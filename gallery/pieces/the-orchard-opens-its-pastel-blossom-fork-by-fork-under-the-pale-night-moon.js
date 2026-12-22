// The Orchard Opens Its Pastel Blossom Fork by Fork Under the Pale Night Moon: an L-system that grows over time, read as an orchard in bloom at
// night, in pastel colours on a pale background. An L-system is a rule that rewrites a short string again and again; read as turtle moves
// (F draw forward, + and - turn, [ and ] start and end a side branch) the string becomes a branching plant. The rule here, F[+F]F[-F]F, turns one
// stem into a trunk with a pair of branches, and each of those into the same again, four times over. The trees grow one level of branching at a
// time, each starting at its own moment: first the trunk and the great limbs, then the boughs, then the fine twigs. When the twigs are done, a
// blossom opens at the tip of each, in pink, lilac, mint, peach and butter, a little apart in time, so the crowns come into flower slowly.
// Petals begin to drift down through the night. A pale moon stands over the orchard and a soft mist lies at its feet.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 7777;
  const ITERATIONS = 4;
  const LEVELS = ITERATIONS + 1;
  const ANGLES = [30, 34, 38];
  const SHRINK = 0.6;
  const GROW_MIN = 48; // seconds a tree takes to grow its branches, at least
  const GROW_MAX = 64;
  const START_SPREAD = 26; // trees start at times spread over this long
  const BLOOM_SECONDS = 30; // blossoms open over this long once a tree is grown
  const HOLD = 22; // the finished orchard stands this long, then fades and begins again
  const BRANCH = 'rgba(118, 98, 122,'; // plum grey
  const BLOSSOM = ['244, 184, 200', '208, 188, 240', '184, 226, 208', '246, 208, 170', '244, 228, 160', '250, 214, 228'];
  const PETALS = 60;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  let rng = Gallery.createRandom(seed);

  const variants = ANGLES.map(function (degrees) {
    const levels = Gallery.buildLSystemLevels({
      axiom: 'F',
      rule: 'F[+F]F[-F]F',
      iterations: ITERATIONS,
      angle: (degrees * Math.PI) / 180,
      shrink: SHRINK,
      startAngle: -Math.PI / 2,
    });
    let top = 0;
    for (const level of levels) for (const s of level) top = Math.max(top, -s.y1, -s.y2);
    return { levels: levels, height: top };
  });

  let w = 0;
  let h = 0;
  let unit = 1;
  let trees = [];
  let petals = [];
  let endTime = 1;
  let now = 0;
  let back = null;
  let front = null;

  function setup(ctx, size) {
    rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Gallery.unitOf(w, h);
    const ground = h * 0.84;
    trees = [];
    endTime = 0;
    const rows = [
      { y: ground - h * 0.07, height: h * 0.36, count: Math.max(4, Math.round(w / (h * 0.36))), alpha: 0.4, wide: 0.7 },
      { y: ground - h * 0.01, height: h * 0.5, count: Math.max(3, Math.round(w / (h * 0.5))), alpha: 0.65, wide: 0.85 },
      { y: ground + h * 0.07, height: h * 0.7, count: Math.max(2, Math.round(w / (h * 0.7))), alpha: 0.95, wide: 1.0 },
    ];
    for (const row of rows) {
      const step = w / row.count;
      for (let i = 0; i < row.count; i++) {
        const v = variants[(rng.next() * variants.length) | 0];
        const scale = (row.height * rng.range(0.82, 1.15)) / v.height;
        const x = (i + 0.5 + rng.range(-0.28, 0.28)) * step;
        const mirror = rng.next() < 0.5 ? -1 : 1;
        const lean = rng.range(-0.07, 0.07);
        const start = rng.range(0, START_SPREAD);
        const grow = rng.range(GROW_MIN, GROW_MAX);
        endTime = Math.max(endTime, start + grow + BLOOM_SECONDS);
        // The blossoms: one at the end of every twig, each with its own colour, size and moment to open.
        const blooms = [];
        const twigs = v.levels[LEVELS - 1];
        for (let k = 0; k < twigs.length; k++) {
          blooms.push({ k: k, colour: BLOSSOM[(rng.next() * BLOSSOM.length) | 0], size: rng.range(0.7, 1.5), delay: rng.next() });
        }
        // Spare blossoms on the boughs a level up, for fuller crowns.
        const boughs = v.levels[LEVELS - 2];
        const spare = [];
        for (let k = 0; k < boughs.length; k += 2) {
          spare.push({ k: k, colour: BLOSSOM[(rng.next() * BLOSSOM.length) | 0], size: rng.range(0.6, 1.2), delay: rng.next() });
        }
        trees.push({ v: v, scale: scale, x: x, y: row.y, mirror: mirror, lean: lean, start: start, grow: grow, alpha: row.alpha, blooms: blooms, spare: spare, widthK: row.wide });
      }
    }
    endTime += HOLD;
    petals = [];
    for (let i = 0; i < PETALS; i++) {
      petals.push({ x: rng.range(0, w), y: rng.range(0, h), v: rng.range(8, 20) * unit, sway: rng.range(0, TAU), size: rng.range(1.6, 3.4) * unit, colour: BLOSSOM[(rng.next() * BLOSSOM.length) | 0] });
    }
    back = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#dcd6ee');
      g.addColorStop(0.55, '#ece6f2');
      g.addColorStop(1, '#f4ece8');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // The moon, with a wide soft halo.
      const mx = w * 0.76;
      const my = h * 0.2;
      const halo = c.createRadialGradient(mx, my, 0, mx, my, h * 0.34);
      halo.addColorStop(0, 'rgba(255, 252, 244, 0.85)');
      halo.addColorStop(0.3, 'rgba(255, 250, 240, 0.35)');
      halo.addColorStop(1, 'rgba(255, 250, 240, 0)');
      c.fillStyle = halo;
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255, 253, 248, 0.98)';
      c.beginPath();
      c.arc(mx, my, h * 0.045, 0, TAU);
      c.fill();
      // A few pale stars.
      const r2 = Gallery.createRandom(seed + 2);
      for (let i = 0; i < 70; i++) {
        c.fillStyle = 'rgba(255, 255, 255,' + (0.4 + 0.5 * r2.next()) + ')';
        c.beginPath();
        c.arc(r2.next() * w, r2.next() * h * 0.5, (0.6 + 1.3 * r2.next()) * unit, 0, TAU);
        c.fill();
      }
      // Soft rolling ground and a low mist.
      c.fillStyle = 'rgba(206, 196, 220, 0.75)';
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 6) c.lineTo(x, h * 0.84 + Math.sin(x * 0.004 + 1) * h * 0.018 + Math.sin(x * 0.011) * h * 0.006);
      c.lineTo(w, h);
      c.closePath();
      c.fill();
      const mist = c.createLinearGradient(0, h * 0.7, 0, h);
      mist.addColorStop(0, 'rgba(255, 255, 255, 0)');
      mist.addColorStop(1, 'rgba(255, 255, 255, 0.55)');
      c.fillStyle = mist;
      c.fillRect(0, h * 0.7, w, h * 0.3);
    });
    front = Gallery.layer(ctx, function (c) {
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.45, Math.hypot(w, h) * 0.62, 'rgba(60, 40, 80, 0)', 'rgba(60, 40, 80, 0.22)', w, h);
      Gallery.scatterGrain(c, rng, w, h, { divisor: 24, min: 6000, max: 40000, light: '255, 255, 255', lightAlpha: [0.03, 0.08], dark: '90, 70, 110', darkAlpha: [0.03, 0.08] });
    });
  }

  function ease(t) { return t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t); }

  function drawTree(ctx, tr, time) {
    const progress = Math.min(1, Math.max(0, (time - tr.start) / tr.grow));
    if (progress <= 0) return;
    const reach = progress * LEVELS;
    const sx = tr.scale * tr.mirror;
    const px = function (s, which) { return tr.x + sx * (which ? s.x2 : s.x1) - tr.lean * tr.scale * (which ? s.y2 : s.y1); };
    const py = function (s, which) { return tr.y + tr.scale * (which ? s.y2 : s.y1); };
    ctx.lineCap = 'round';
    for (let depth = 0; depth < LEVELS; depth++) {
      const amount = Math.min(1, Math.max(0, reach - depth));
      if (amount <= 0) break;
      const segs = tr.v.levels[depth];
      const visible = amount * segs.length;
      const whole = Math.floor(visible);
      const part = visible - whole;
      ctx.strokeStyle = BRANCH + (tr.alpha * (0.95 - 0.1 * depth)) + ')';
      ctx.lineWidth = Math.max(0.7, (4.2 - depth * 0.85) * unit * tr.widthK);
      ctx.beginPath();
      for (let i = 0; i < whole; i++) {
        const s = segs[i];
        ctx.moveTo(px(s, 0), py(s, 0));
        ctx.lineTo(px(s, 1), py(s, 1));
      }
      if (part > 0 && whole < segs.length) {
        const s = segs[whole];
        const x1 = px(s, 0);
        const y1 = py(s, 0);
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 + (px(s, 1) - x1) * part, y1 + (py(s, 1) - y1) * part);
      }
      ctx.stroke();
    }
    // Blossoms, once the twigs are grown.
    const bloomT = (time - tr.start - tr.grow * 0.92) / BLOOM_SECONDS;
    if (bloomT <= 0) return;
    const twigs = tr.v.levels[LEVELS - 1];
    const boughs = tr.v.levels[LEVELS - 2];
    const buckets = {};
    const add = function (list, segs) {
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        const open = ease((bloomT - b.delay * 0.7) / 0.3);
        if (open <= 0) continue;
        const s = segs[b.k];
        const r = (2.6 + 3.2 * b.size) * unit * tr.widthK * open * (tr.scale / 110 + 0.6);
        let path = buckets[b.colour];
        if (!path) path = buckets[b.colour] = new Path2D();
        const x = px(s, 1);
        const y = py(s, 1);
        path.moveTo(x + r, y);
        path.arc(x, y, r, 0, TAU);
      }
    };
    add(tr.blooms, twigs);
    add(tr.spare, boughs);
    for (const colour in buckets) {
      ctx.fillStyle = 'rgba(' + colour + ',' + (0.6 * tr.alpha + 0.2) + ')';
      ctx.fill(buckets[colour]);
    }
  }

  function draw(ctx, size, dt, time) {
    now = time;
    const d = Math.min(dt, 0.05);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    for (let i = 0; i < trees.length; i++) drawTree(ctx, trees[i], time);
    // Petals begin to drift once the first trees flower.
    const bloomAt = trees.reduce(function (m, t) { return Math.min(m, t.start + t.grow); }, 1e9);
    const fall = Math.min(1, Math.max(0, (time - bloomAt) / 10));
    if (fall > 0) {
      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];
        p.y += p.v * d * fall;
        p.x += Math.sin(time * 0.5 + p.sway) * 12 * unit * d * fall;
        if (p.y > h + 6) { p.y = -6; p.x = rng.next() * w; }
        ctx.fillStyle = 'rgba(' + p.colour + ',' + (0.75 * fall) + ')';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.size, p.size * 0.6, p.sway + time * 0.3, 0, TAU);
        ctx.fill();
      }
    }
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    done: function () { return now >= endTime; },
  });
})();
