// The Flyway Remembers Every Wing That Warmed It: a slime mold simulation, read as migrating
// birds. Tens of thousands of agents crawl over a grid. Each senses the trail ahead of it and to
// either side, turns toward the strongest, steps forward and lays a little more trail, while every
// trail fades and spreads a little each step. Trails that are walked grow stronger and trails that
// are not walked vanish. Here every agent is also a migrating bird: it is born at one of three
// wetlands in the lower left, leans toward one of three wetlands in the upper right, and when it
// arrives it is born again at the start. The birds share one trail, so their paths gather into a
// few bright flyways that braid and part, and the far wetlands slowly drift so the flyways have to
// move with them. Trails glow amber, then rose, then black; a scatter of the birds themselves
// shows as pale sparks.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 9035;
  const CELL_BUDGET = 100000;
  const THUMB_BUDGET = 45000;
  const AGENTS_PER_CELL = 0.17;
  const SENSE_ANGLE = 0.65; // radians between the forward sensor and each side sensor
  const SENSE_DIST = 9; // cells ahead that an agent senses
  const TURN = 0.55; // radians an agent turns in one step
  const JITTER = 0.26; // random wobble added to every heading, in radians
  const LEAN = 0.07; // how strongly a bird turns toward its destination
  const SHARE = 0.3; // how much a bird feels the trails of the other flocks
  const SPEED = 0.55; // cells an agent moves per step
  const DEPOSIT = 0.4; // trail laid per step
  const TRAIL_MAX = 10;
  const DECAY = 0.93; // share of trail left after each step
  const PRE_ROLL = 150;
  const SPARK_EVERY = 5; // draw one bird in this many
  const RAMP = ['#020101', '#1b060d', '#4a1021', '#8a2a3c', '#d4605a', '#f4a45e', '#ffe2b4'];

  // Add ?seed=<number> to the URL for a different set of wetlands.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const thumb = document.documentElement.classList.contains('is-thumb');

  let gw = 0;
  let gh = 0;
  let count = 0;
  let ax, ay, aa, from, to; // agents: position, heading, start wetland, destination wetland
  let trails, scratches; // one trail per destination wetland, so each flock keeps its own flyway
  let origins = [];
  let dests = [];
  let lut = null;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let glowLayer = null;
  let unit = 1;
  let rngState = 1;
  let stepNo = 0;

  // A small seeded generator for the agents: fast, and the same on every visit.
  function rand() {
    rngState ^= rngState << 13;
    rngState ^= rngState >>> 17;
    rngState ^= rngState << 5;
    return (rngState >>> 0) / 4294967296;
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

  function setup(ctx, size) {
    const grid = Gallery.gridForBudgetBySides(thumb ? THUMB_BUDGET : CELL_BUDGET, size, 2);
    gw = grid.width;
    gh = grid.height;
    unit = Math.min(1.5, Math.max(0.7, Math.min(size.width, size.height) / 900));
    rngState = (seed * 2654435761) >>> 0 || 1;
    const rng = Gallery.createRandom(seed);

    // Wetlands: starts low on the left, ends high on the right, each kept apart from its sisters.
    const spread = function (cx0, cx1, cy0, cy1, k) {
      const out = [];
      for (let tries = 0; tries < 200 && out.length < k; tries++) {
        const x = rng.range(cx0, cx1) * gw;
        const y = rng.range(cy0, cy1) * gh;
        if (out.every(function (p) { return Math.hypot(p.x - x, p.y - y) > gh * 0.15; })) {
          out.push({ x: x, y: y, bx: x, by: y, px: rng.range(0, TAU), py: rng.range(0, TAU), f: rng.range(0.018, 0.034), r: gw * 0.022 });
        }
      }
      return out;
    };
    origins = spread(0.03, 0.12, 0.12, 0.9, 5);
    dests = spread(0.88, 0.97, 0.1, 0.88, 5);

    trails = dests.map(function () { return new Float32Array(gw * gh); });
    scratches = dests.map(function () { return new Float32Array(gw * gh); });
    count = Math.round(gw * gh * AGENTS_PER_CELL);
    ax = new Float32Array(count);
    ay = new Float32Array(count);
    aa = new Float32Array(count);
    from = new Uint8Array(count);
    to = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
      from[i] = Math.floor(rand() * origins.length);
      to[i] = Math.floor(rand() * dests.length);
      // Start mid-migration: somewhere along the line from the start to the destination.
      const o = origins[from[i]];
      const d = dests[to[i]];
      const u = rand();
      ax[i] = Math.min(gw - 2, Math.max(1, o.x + (d.x - o.x) * u + (rand() - 0.5) * gw * 0.08));
      ay[i] = Math.min(gh - 2, Math.max(1, o.y + (d.y - o.y) * u + (rand() - 0.5) * gh * 0.08));
      aa[i] = Math.atan2(d.y - o.y, d.x - o.x) + (rand() - 0.5) * 0.8;
    }

    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
    lut = Gallery.paletteTable(RAMP, 256);

    glowLayer = layer(ctx, function (c) {
      const w = size.width;
      const h = size.height;
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });

    stepNo = 0;
    for (let s = 0; s < PRE_ROLL; s++) step();
  }

  function wrapDelta(a) {
    while (a > Math.PI) a -= TAU;
    while (a < -Math.PI) a += TAU;
    return a;
  }

  // The far wetlands drift slowly, so the flyways must follow them.
  function driftWetlands() {
    const t = stepNo / 60;
    for (const d of dests) {
      d.x = d.bx + Math.sin(t * d.f + d.px) * gw * 0.03;
      d.y = d.by + Math.sin(t * d.f * 0.8 + d.py) * gh * 0.07;
    }
  }

  function step() {
    stepNo++;
    if (stepNo % 8 === 0) driftWetlands();
    const W = gw;
    const H = gh;
    const maxX = W - 2;
    const maxY = H - 2;
    for (let i = 0; i < count; i++) {
      let x = ax[i];
      let y = ay[i];
      let a = aa[i];

      const fx = x + Math.cos(a) * SENSE_DIST;
      const fy = y + Math.sin(a) * SENSE_DIST;
      const lx = x + Math.cos(a - SENSE_ANGLE) * SENSE_DIST;
      const ly = y + Math.sin(a - SENSE_ANGLE) * SENSE_DIST;
      const rx = x + Math.cos(a + SENSE_ANGLE) * SENSE_DIST;
      const ry = y + Math.sin(a + SENSE_ANGLE) * SENSE_DIST;
      // Sense the flock's own trail fully, and the other flocks' trails a little.
      const own = trails[to[i]];
      const fi = (Math.min(maxY, Math.max(1, fy | 0)) * W) + Math.min(maxX, Math.max(1, fx | 0));
      const li = (Math.min(maxY, Math.max(1, ly | 0)) * W) + Math.min(maxX, Math.max(1, lx | 0));
      const ri = (Math.min(maxY, Math.max(1, ry | 0)) * W) + Math.min(maxX, Math.max(1, rx | 0));
      let f = own[fi];
      let l = own[li];
      let r = own[ri];
      for (let c = 0; c < trails.length; c++) {
        if (c === to[i]) continue;
        f += SHARE * trails[c][fi];
        l += SHARE * trails[c][li];
        r += SHARE * trails[c][ri];
      }

      if (f > l && f > r) {
        // straight on
      } else if (f < l && f < r) {
        a += rand() < 0.5 ? TURN : -TURN;
      } else if (l < r) {
        a += TURN;
      } else if (r < l) {
        a -= TURN;
      }

      // The lean toward the destination wetland.
      const d = dests[to[i]];
      const dx = d.x - x;
      const dy = d.y - y;
      a += wrapDelta(Math.atan2(dy, dx) - a) * LEAN;
      a += (rand() - 0.5) * JITTER;

      x += Math.cos(a) * SPEED;
      y += Math.sin(a) * SPEED;

      if (dx * dx + dy * dy < d.r * d.r) {
        // Arrived: born again at a starting wetland.
        const o = origins[from[i]];
        const rr = rand() * o.r;
        const th = rand() * TAU;
        x = Math.min(maxX, Math.max(1, o.x + Math.cos(th) * rr));
        y = Math.min(maxY, Math.max(1, o.y + Math.sin(th) * rr));
        to[i] = Math.floor(rand() * dests.length);
        a = Math.atan2(dests[to[i]].y - y, dests[to[i]].x - x) + (rand() - 0.5) * 0.6;
      } else if (x < 1 || x > maxX || y < 1 || y > maxY) {
        x = Math.min(maxX, Math.max(1, x));
        y = Math.min(maxY, Math.max(1, y));
        a = Math.atan2(dy, dx) + (rand() - 0.5) * 0.8;
      }
      ax[i] = x;
      ay[i] = y;
      aa[i] = a;

      const mine = trails[to[i]];
      const idx = (y | 0) * W + (x | 0);
      const v = mine[idx] + DEPOSIT;
      mine[idx] = v > TRAIL_MAX ? TRAIL_MAX : v;
    }

    // Spread and fade, each trail on its own.
    for (let c = 0; c < trails.length; c++) {
      const trail = trails[c];
      const scratch = scratches[c];
      for (let y = 1; y < H - 1; y++) {
        const row = y * W;
        for (let x = 1; x < W - 1; x++) {
          const i = row + x;
          scratch[i] = (trail[i] * 0.6 + 0.1 * (trail[i - 1] + trail[i + 1] + trail[i - W] + trail[i + W])) * DECAY;
        }
      }
      trails[c] = scratch;
      scratches[c] = trail;
    }
  }

  function paintSlime() {
    const data = image.data;
    const n = gw * gh;
    for (let i = 0; i < n; i++) {
      let t = 0;
      for (let c = 0; c < trails.length; c++) t += trails[c][i];
      const s = 1 - Math.exp(-t / 4.5);
      const c = lut[Math.min(255, (s * 255) | 0)];
      const o = i * 4;
      data[o] = c[0];
      data[o + 1] = c[1];
      data[o + 2] = c[2];
      data[o + 3] = 255;
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  function draw(ctx, size, dt, time) {
    step();
    paintSlime();
    ctx.globalCompositeOperation = 'source-over';
    Gallery.drawStretched(ctx, offscreen, size, true);

    const sx = size.width / gw;
    const sy = size.height / gh;

    // The wetlands, each a soft pulse of light: warm where the birds leave, rose where they land.
    ctx.globalCompositeOperation = 'lighter';
    const wet = function (list, rgb, base) {
      for (let k = 0; k < list.length; k++) {
        const p = list[k];
        const pulse = 0.75 + 0.25 * Math.sin(time * 0.6 + k * 2.1);
        const r = p.r * sx * 2.6;
        const g = ctx.createRadialGradient(p.x * sx, p.y * sy, 0, p.x * sx, p.y * sy, r);
        g.addColorStop(0, 'rgba(' + rgb + ',' + base * pulse + ')');
        g.addColorStop(1, 'rgba(' + rgb + ',0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x * sx, p.y * sy, r, 0, TAU);
        ctx.fill();
      }
    };
    wet(origins, '255, 190, 110', 0.34);
    wet(dests, '255, 120, 140', 0.3);

    // A scatter of the birds themselves.
    ctx.fillStyle = 'rgba(255, 226, 180, 0.8)';
    ctx.beginPath();
    const s = 1.5 * unit;
    for (let i = 0; i < count; i += SPARK_EVERY) ctx.rect(ax[i] * sx - s / 2, ay[i] * sy - s / 2, s, s);
    ctx.fill();

    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(glowLayer, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 220, // seconds before the flyways fade and the migration starts again
    setup: setup,
    draw: draw,
  });
})();
