// The Willow Lets Down Its Gold Branches into the Rain-Pocked Lake: recursive fractal branching,
// read as rain on a lake. A branch is a function that draws one limb and then calls itself for
// two or three smaller limbs, each shorter, each turned a little to one side, and each pulled a
// little toward the ground by weight; it stops when the limbs are very short. Called eleven
// levels deep, one trunk becomes a willow, a few thousand limbs that arch up and then weep down
// toward the water. Three willows stand on the shore, a large one, a smaller and a far one, and
// they grow one level of branching at a time, from the trunk out to the finest twigs. The
// trunk is dark moss, the middle limbs a muted sage, and the last twigs gold, with a gold bead
// at each tip once the level is drawn. The lake holds their reflection, broken into slow bands,
// and a soft rain falls, each drop opening a thin ring on the water.
//
// When the willows are fully grown they stand a while, then the piece fades and they grow again.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 8123;
  const HORIZON = 0.64; // where the shore meets the water, as a fraction of the height
  const MAX_DEPTH = 11;
  const LEVELS = MAX_DEPTH + 1;
  const GROW = 72; // seconds one willow takes to grow
  const STARTS = [0, 9, 18];
  const HOLD = 30;
  const RAIN_COUNT = 80;
  const RAIN_SPEED = 230;
  const RING_LIFE = 3.8;
  const RING_MAX = 64;
  const RING_SQUASH = 0.26;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let horizonY = 0;
  let trees = [];
  let drops = [];
  let rings = [];
  let scene = null;
  let veil = null;
  let endTime = 1;
  let now = 0;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  // One willow in unit space: segments bucketed by depth. The limb function calls itself.
  function buildWillow(rng) {
    const buckets = [];
    for (let d = 0; d < LEVELS; d++) buckets.push([]);
    function limb(x, y, angle, len, depth) {
      const dx0 = Math.cos(angle);
      // Weight: from the third level on, the direction is pulled down.
      const g = depth < 3 ? 0 : 0.1 + 0.035 * depth;
      let dx = dx0;
      let dy = Math.sin(angle) + g;
      const m = Math.hypot(dx, dy) + 0.0001;
      dx /= m;
      dy /= m;
      const x2 = x + dx * len;
      const y2 = y + dy * len;
      buckets[depth].push({ x1: x, y1: y, x2: x2, y2: y2 });
      if (depth >= MAX_DEPTH) return;
      const a = Math.atan2(dy, dx);
      const kids = depth >= 2 && depth <= 7 && rng.next() < 0.28 ? 3 : 2;
      for (let k = 0; k < kids; k++) {
        const spread = depth < 3 ? 0.62 : 0.5;
        const turn = (k - (kids - 1) / 2) * spread + rng.range(-0.16, 0.16);
        limb(x2, y2, a + turn, len * rng.range(0.7, 0.82), depth + 1);
      }
    }
    limb(0, 0, -Math.PI / 2, 1, 0);
    // Frame: the willow's extent, to scale and place it.
    let minX = 1e9;
    let maxX = -1e9;
    let minY = 1e9;
    let maxY = -1e9;
    for (const b of buckets) {
      for (const s of b) {
        minX = Math.min(minX, s.x1, s.x2);
        maxX = Math.max(maxX, s.x1, s.x2);
        minY = Math.min(minY, s.y1, s.y2);
        maxY = Math.max(maxY, s.y1, s.y2);
      }
    }
    return { buckets: buckets, minX: minX, maxX: maxX, minY: minY, maxY: maxY };
  }

  function tone(depth, near) {
    // Moss at the trunk, sage in the middle, gold at the twigs.
    const t = depth / MAX_DEPTH;
    let r;
    let g;
    let b;
    if (t < 0.6) {
      const k = t / 0.6;
      r = 70 + 70 * k;
      g = 84 + 84 * k;
      b = 56 + 52 * k;
    } else {
      const k = (t - 0.6) / 0.4;
      r = 140 + 84 * k;
      g = 168 + 20 * k;
      b = 108 - 18 * k;
    }
    const f = 0.55 + 0.45 * near;
    return [Math.round(r * f), Math.round(g * f), Math.round(b * f)];
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    horizonY = h * HORIZON;
    const rng = Gallery.createRandom(seed);

    const specs = [
      { x: 0.4, span: 0.62, top: 0.06, near: 1 },
      { x: 0.78, span: 0.36, top: 0.28, near: 0.6 },
      { x: 0.1, span: 0.26, top: 0.36, near: 0.3 },
    ];
    trees = [];
    endTime = 0;
    // Far willows first, so the large one is drawn over them.
    for (let ti = specs.length - 1; ti >= 0; ti--) {
      const sp = specs[ti];
      const model = buildWillow(rng);
      const scale = Math.min((w * sp.span) / (model.maxX - model.minX), (horizonY * (1 - sp.top)) / (-model.minY));
      const cx = (model.minX + model.maxX) / 2;
      const tx = w * sp.x - cx * scale;
      const ty = horizonY;
      const start = STARTS[ti];
      endTime = Math.max(endTime, start + GROW);
      const up = [];
      const down = [];
      const tips = new Path2D();
      for (let d = 0; d < LEVELS; d++) {
        const segs = model.buckets[d].map(function (s) {
          return [tx + s.x1 * scale, ty + s.y1 * scale, tx + s.x2 * scale, ty + s.y2 * scale];
        });
        up.push(segs);
        if (d === MAX_DEPTH) {
          for (const s of segs) {
            tips.moveTo(s[2] + 1.8 * unit, s[3]);
            tips.arc(s[2], s[3], 1.8 * unit * (0.6 + 0.4 * sp.near), 0, TAU);
          }
        }
        down.push(segs);
      }
      const widths = [];
      for (let d = 0; d < LEVELS; d++) widths.push(Math.max(0.55, (6.5 - d * 0.62) * unit * (0.45 + 0.55 * sp.near)));
      trees.push({ start: start, up: up, down: down, tips: tips, near: sp.near, widths: widths, colors: widths.map(function (_, d) { return tone(d, sp.near); }) });
    }
    endTime += HOLD;

    scene = layer(ctx, function (c) {
      const sky = c.createLinearGradient(0, 0, 0, horizonY);
      sky.addColorStop(0, '#070b08');
      sky.addColorStop(0.7, '#1c2720');
      sky.addColorStop(1, '#46513f');
      c.fillStyle = sky;
      c.fillRect(0, 0, w, horizonY);
      // A low, pale gold glow in the haze behind the willows.
      const glow = c.createRadialGradient(w * 0.5, horizonY, 0, w * 0.5, horizonY, w * 0.5);
      glow.addColorStop(0, 'rgba(214, 178, 96, 0.28)');
      glow.addColorStop(1, 'rgba(214, 178, 96, 0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, horizonY);
      const water = c.createLinearGradient(0, horizonY, 0, h);
      water.addColorStop(0, '#2a3429');
      water.addColorStop(1, '#040605');
      c.fillStyle = water;
      c.fillRect(0, horizonY, w, h - horizonY);
      const wglow = c.createRadialGradient(w * 0.5, horizonY, 0, w * 0.5, horizonY, w * 0.45);
      wglow.addColorStop(0, 'rgba(214, 178, 96, 0.12)');
      wglow.addColorStop(1, 'rgba(214, 178, 96, 0)');
      c.fillStyle = wglow;
      c.fillRect(0, horizonY, w, h - horizonY);
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(2, 4, 2, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });

    rings = [];
    drops = [];
    for (let i = 0; i < RAIN_COUNT; i++) drops.push(newDrop(true));
  }

  function newDrop(anywhere) {
    const landing = random.range(horizonY + h * 0.03, h);
    return { x: random.range(0, w), y: anywhere ? random.range(-h * 0.2, landing) : random.range(-40, 0), landing: landing, speed: RAIN_SPEED * random.range(0.8, 1.2) };
  }

  // Strokes one willow, as it is, or flipped about the shore for its reflection.
  function paintWillow(ctx, tree, time, mirrored) {
    const progress = clamp((time - tree.start) / GROW, 0, 1);
    if (progress <= 0) return;
    const reach = progress * LEVELS;
    const full = Math.floor(reach);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let d = 0; d < LEVELS && d <= full; d++) {
      const segs = tree.up[d];
      const count = d < full ? segs.length : Math.floor((reach - full) * segs.length);
      const part = d < full ? 0 : (reach - full) * segs.length - count;
      if (count <= 0 && part <= 0) continue;
      const c = tree.colors[d];
      ctx.strokeStyle = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
      ctx.lineWidth = tree.widths[d];
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const s = segs[i];
        if (mirrored) {
          ctx.moveTo(s[0], 2 * horizonY - s[1]);
          ctx.lineTo(s[2], 2 * horizonY - s[3]);
        } else {
          ctx.moveTo(s[0], s[1]);
          ctx.lineTo(s[2], s[3]);
        }
      }
      if (part > 0 && count < segs.length) {
        const s = segs[count];
        const ex = s[0] + (s[2] - s[0]) * part;
        const ey = s[1] + (s[3] - s[1]) * part;
        if (mirrored) {
          ctx.moveTo(s[0], 2 * horizonY - s[1]);
          ctx.lineTo(ex, 2 * horizonY - ey);
        } else {
          ctx.moveTo(s[0], s[1]);
          ctx.lineTo(ex, ey);
        }
      }
      ctx.stroke();
    }
  }

  function draw(ctx, size, dt, time) {
    now = time;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(scene, 0, 0, size.width, size.height);

    // Reflections, fainter, then the lake's bands over them, then the willows.
    ctx.globalAlpha = 0.3;
    for (const t of trees) paintWillow(ctx, t, time, true);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(6, 9, 7, 0.55)';
    for (let y = horizonY + 3; y < size.height; y += 5) {
      const shimmer = 0.5 + 0.5 * Math.sin(y * 0.19 + time * 0.8 + Math.sin(y * 0.031 + time * 0.3) * 2.2);
      ctx.globalAlpha = 0.25 + 0.6 * shimmer;
      ctx.fillRect(0, y, size.width, 1.5 + 1.5 * shimmer);
    }
    ctx.globalAlpha = 1;
    for (const t of trees) {
      paintWillow(ctx, t, time, false);
      // The gold beads at the tips, once the last level is in.
      const p = (time - t.start) / GROW;
      if (p > 0.9) {
        ctx.globalAlpha = clamp((p - 0.9) / 0.1, 0, 1) * 0.85;
        ctx.fillStyle = '#e2bd62';
        ctx.fill(t.tips);
        ctx.globalAlpha = 1;
      }
    }

    // The shore line.
    ctx.strokeStyle = 'rgba(190, 200, 160, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 0.5);
    ctx.lineTo(size.width, horizonY + 0.5);
    ctx.stroke();

    // Rain: each drop falls as a short streak and opens a ring where it reaches the water.
    ctx.strokeStyle = 'rgba(200, 214, 180, 0.2)';
    ctx.beginPath();
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      d.y += d.speed * dt;
      d.x += d.speed * dt * 0.12;
      if (d.y >= d.landing) {
        rings.push({ x: d.x, y: d.landing, born: time });
        drops[i] = newDrop(false);
        continue;
      }
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - 1.6, d.y - 11);
    }
    ctx.stroke();

    const scale = size.width / 1000;
    rings = rings.filter(function (r) {
      return time - r.born < RING_LIFE;
    });
    for (const r of rings) {
      const age = (time - r.born) / RING_LIFE;
      const radius = RING_MAX * scale * Math.sqrt(age) * (0.5 + (r.x % 7) / 14);
      ctx.strokeStyle = 'rgba(226, 200, 120, ' + 0.5 * (1 - age) * (1 - age) + ')';
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, radius, radius * RING_SQUASH, 0, 0, TAU);
      ctx.stroke();
    }

    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    done: function () {
      return now >= endTime;
    },
    cycle: 200,
  });
})();
