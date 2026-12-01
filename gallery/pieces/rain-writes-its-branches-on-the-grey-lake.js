// Rain Writes Its Branches on the Grey Lake: an L-system that grows over time, read as
// rain on a lake, in monochrome with fine grain. An L-system is a rule that rewrites
// a short string again and again; read as turtle moves, the string becomes a
// branching plant. Three bare trees grow one level of branching at a time along the
// far shore, each starting at its own moment, while a soft rain falls. Each drop
// lands on the lake and opens a thin ring, and the trees are reflected in the water,
// the reflection broken into shimmering bands by the rain. When the trees are fully
// grown they stand a while, then the piece fades and the trees grow again.
(function () {
  'use strict';

  const DEFAULT_SEED = 6420;
  const HORIZON = 0.56; // where the shore meets the water, as a fraction of the height
  const SKY_TOP = '#08090a';
  const SKY_HAZE = '#42464a';
  const WATER_TOP = '#2c2f32';
  const WATER_BOTTOM = '#060707';
  const BRANCH = [232, 232, 228];
  const ITERATIONS = 4;
  const ANGLE = (24 * Math.PI) / 180;
  const SHRINK = 0.6;
  const TREES = 3;
  const GROW = 80; // seconds a tree takes to grow fully
  const START_SPREAD = 30; // trees start growing at times spread over this many seconds
  const HOLD = 25; // seconds the grown trees stand before the piece fades and starts again
  const RAIN_COUNT = 90; // drops in the air at once
  const RAIN_SPEED = 240; // pixels per second
  const RING_LIFE = 3.6; // seconds a ring takes to open and fade
  const RING_MAX = 70; // widest a ring grows, in pixels at a window 1000 pixels wide
  const RING_SQUASH = 0.26; // rings are seen at a low angle, so they are flattened

  // Add ?seed=<number> to the URL for a different shore.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // One tree in unit space, growing upward from the origin.
  const levels = Gallery.buildLSystemLevels({
    axiom: 'F',
    rule: 'F[+F]F[-F]F',
    iterations: ITERATIONS,
    angle: ANGLE,
    shrink: SHRINK,
    startAngle: -Math.PI / 2,
  });

  // How tall the unit tree stands, and how far it leans to either side, so a tree can
  // be scaled to a height.
  let unitHeight = 0;
  for (const level of levels) {
    for (const s of level) unitHeight = Math.max(unitHeight, -s.y1, -s.y2);
  }

  let trees = [];
  let drops = [];
  let rings = [];
  let horizonY = 0;
  let endTime = 1;
  let now = 0;

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    horizonY = size.height * HORIZON;
    trees = [];
    endTime = 0;
    for (let i = 0; i < TREES; i++) {
      const x = size.width * (0.2 + 0.3 * i + rng.range(-0.04, 0.04));
      const scale = (size.height * rng.range(0.3, 0.44)) / unitHeight;
      const lean = rng.range(-0.08, 0.08);
      const place = function (px, py, flip) {
        // Lean the tree a little, then stand it on the shore; the reflection flips about the shore.
        const sx = x + (px - py * lean) * scale;
        const sy = horizonY + py * scale;
        return { x: sx, y: flip ? 2 * horizonY - sy : sy };
      };
      const make = function (flip) {
        return levels.map(function (level) {
          return level.map(function (s) {
            const a = place(s.x1, s.y1, flip);
            const b = place(s.x2, s.y2, flip);
            return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
          });
        });
      };
      const start = rng.range(0, START_SPREAD);
      endTime = Math.max(endTime, start + GROW);
      trees.push({ start: start, up: make(false), down: make(true) });
    }
    endTime += HOLD;

    rings = [];
    drops = [];
    for (let i = 0; i < RAIN_COUNT; i++) {
      drops.push(newDrop(size, true));
    }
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

  function draw(ctx, size, dt, time) {
    now = time;

    // Sky, glowing toward the haze at the shore, and the water below.
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
    sky.addColorStop(0, SKY_TOP);
    sky.addColorStop(1, SKY_HAZE);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, size.width, horizonY);
    const water = ctx.createLinearGradient(0, horizonY, 0, size.height);
    water.addColorStop(0, WATER_TOP);
    water.addColorStop(1, WATER_BOTTOM);
    ctx.fillStyle = water;
    ctx.fillRect(0, horizonY, size.width, size.height - horizonY);

    // The trees and then their reflections, both growing together.
    const rgb = 'rgb(' + BRANCH[0] + ', ' + BRANCH[1] + ', ' + BRANCH[2] + ')';
    ctx.strokeStyle = rgb;
    ctx.lineJoin = 'round';
    for (const tree of trees) {
      const progress = Math.min(1, Math.max(0, (time - tree.start) / GROW));
      if (progress <= 0) continue;
      const reach = progress * levels.length;
      Gallery.drawLSystemGrowth(ctx, tree.down, reach, {
        widthAt: function (depth) { return Math.max(0.9, 3 - depth * 0.6); },
        alphaAt: function (depth) { return 0.32 - 0.04 * depth; },
      });
      Gallery.drawLSystemGrowth(ctx, tree.up, reach, {
        widthAt: function (depth) { return Math.max(0.9, 3.4 - depth * 0.7); },
        alphaAt: function (depth) { return 0.95 - 0.12 * depth; },
      });
    }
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
