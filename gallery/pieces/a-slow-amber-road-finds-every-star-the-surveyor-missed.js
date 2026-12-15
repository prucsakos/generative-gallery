// A Slow Amber Road Finds Every Star the Surveyor Missed: a slime mold simulation, read as an
// old star chart in warm earth tones. Tens of thousands of agents crawl over a grid. Each one
// senses the trail ahead of it and to either side, turns toward the strongest, steps forward
// and lays a little more trail, while every trail fades and spreads a little each step. Trails
// that are walked grow stronger and trails that are not walked vanish, so the agents reinforce
// a few roads and abandon the rest. The stars of the chart are the food: each gives off a
// scent the agents are drawn to, so the roads that survive are the ones that join the stars.
// A faint graticule, a ring of degree ticks and small star glyphs with Greek letters sit over
// the slime, and each star glows brighter as the roads reach it.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 7126;
  const CELL_BUDGET = 130000; // grid cells, shared across the window's shape
  const THUMB_BUDGET = 45000;
  const AGENTS_PER_CELL = 0.2;
  const SENSE_ANGLE = 0.65; // radians between the forward sensor and each side sensor
  const SENSE_DIST = 9; // cells ahead that an agent senses
  const TURN = 0.62; // radians an agent turns in one step
  const JITTER = 0.24; // random wobble added to every heading, in radians
  const SPEED = 0.5; // cells an agent moves per step
  const DEPOSIT = 0.4; // trail laid per step
  const TRAIL_MAX = 10;
  const DECAY = 0.93; // share of trail left after each step
  const FOOD_WEIGHT = 5; // how strongly the stars' scent pulls, against trail
  const FOOD_SPREAD = 0.032; // scent's reach, as a fraction of the grid's short side
  const PRE_ROLL = 90; // steps run before the first frame, so the chart is already webbed
  const RAMP = ['#0e0906', '#2a160d', '#5c2d17', '#9a4d22', '#cf7e36', '#e8b563', '#f8e3b0'];
  const INK = '226, 190, 130'; // the chart's lines, a warm gold
  const GREEK = ['α', 'β', 'γ', 'δ', 'ε', 'ζ', 'η', 'θ', 'ι', 'κ', 'λ', 'μ', 'ν', 'ξ', 'ο', 'π', 'ρ', 'σ', 'τ', 'υ', 'φ', 'χ'];

  // Add ?seed=<number> to the URL for a different sky.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const thumb = document.documentElement.classList.contains('is-thumb');

  let gw = 0;
  let gh = 0;
  let count = 0;
  let ax, ay, aa; // agents: position and heading
  let trail, scratch, food;
  let hubs = [];
  let lut = null;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let chart = null; // the fixed graticule and ticks, painted once per size
  let unit = 1;
  let rngState = 1;

  // A small seeded generator for the agents: fast, and the same on every visit.
  function rand() {
    rngState ^= rngState << 13;
    rngState ^= rngState >>> 17;
    rngState ^= rngState << 5;
    return (rngState >>> 0) / 4294967296;
  }

  function smooth(a, b, v) {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  function paintOnce(ctx, size, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c, size);
    return canvas;
  }

  function setup(ctx, size) {
    const grid = Gallery.gridForBudgetBySides(thumb ? THUMB_BUDGET : CELL_BUDGET, size, 2);
    gw = grid.width;
    gh = grid.height;
    unit = Math.min(1.5, Math.max(0.7, Math.min(size.width, size.height) / 900));
    rngState = (seed * 2654435761) >>> 0 || 1;
    const rng = Gallery.createRandom(seed);

    // The stars: spread across the window, kept apart, a little brighter or fainter each.
    const wanted = Math.max(9, Math.min(22, Math.round((size.width * size.height) / 90000)));
    const gap = Math.min(size.width, size.height) * 0.17;
    hubs = [];
    for (let tries = 0; tries < 4000 && hubs.length < wanted; tries++) {
      const x = rng.range(0.07, 0.93) * size.width;
      const y = rng.range(0.1, 0.92) * size.height;
      if (hubs.every(function (h) { return Math.hypot(h.x - x, h.y - y) > gap; })) {
        hubs.push({
          x: x,
          y: y,
          gx: (x / size.width) * gw,
          gy: (y / size.height) * gh,
          mag: rng.range(0.7, 1.25),
          phase: rng.range(0, TAU),
          speed: rng.range(0.25, 0.6),
          glow: 0.4,
        });
      }
    }

    // The scent of the stars, fixed: a soft bump at each.
    food = new Float32Array(gw * gh);
    const sigma = FOOD_SPREAD * Math.min(gw, gh);
    const reach = Math.ceil(sigma * 3.2);
    for (const h of hubs) {
      for (let y = Math.max(0, Math.floor(h.gy - reach)); y <= Math.min(gh - 1, Math.ceil(h.gy + reach)); y++) {
        for (let x = Math.max(0, Math.floor(h.gx - reach)); x <= Math.min(gw - 1, Math.ceil(h.gx + reach)); x++) {
          const d2 = (x - h.gx) * (x - h.gx) + (y - h.gy) * (y - h.gy);
          food[y * gw + x] += h.mag * Math.exp(-d2 / (2 * sigma * sigma));
        }
      }
    }

    trail = new Float32Array(gw * gh);
    scratch = new Float32Array(gw * gh);
    count = Math.round(gw * gh * AGENTS_PER_CELL);
    ax = new Float32Array(count);
    ay = new Float32Array(count);
    aa = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      if (rand() < 0.55) {
        // Born round a star, walking outward.
        const h = hubs[Math.floor(rand() * hubs.length)];
        const r = Math.abs(rand() + rand() + rand() - 1.5) * sigma * 2;
        const th = rand() * TAU;
        ax[i] = Math.min(gw - 2, Math.max(1, h.gx + Math.cos(th) * r));
        ay[i] = Math.min(gh - 2, Math.max(1, h.gy + Math.sin(th) * r));
        aa[i] = th;
      } else {
        ax[i] = 1 + rand() * (gw - 3);
        ay[i] = 1 + rand() * (gh - 3);
        aa[i] = rand() * TAU;
      }
    }

    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
    lut = Gallery.paletteTable(RAMP, 256);

    chart = paintOnce(ctx, size, function (c) {
      paintChart(c, size, rng);
    });

    for (let s = 0; s < PRE_ROLL; s++) step();
  }

  // The fixed part of the chart: graticule, the ring of degree ticks, an arc across the sheet,
  // registration crosses and faint field stars. Drawn over the slime.
  function paintChart(c, size, rng) {
    const w = size.width;
    const h = size.height;
    const cx = w / 2;
    const cy = h / 2;
    const short = Math.min(w, h);
    const far = Math.hypot(w, h);

    c.lineWidth = 0.8;
    const stepR = short / 6;
    for (let r = stepR, k = 1; r < far / 2; r += stepR, k++) {
      c.strokeStyle = 'rgba(' + INK + ',' + (k % 3 === 0 ? 0.2 : 0.1) + ')';
      c.setLineDash(k % 2 ? [] : [2, 5]);
      c.beginPath();
      c.arc(cx, cy, r, 0, TAU);
      c.stroke();
    }
    c.setLineDash([]);
    c.strokeStyle = 'rgba(' + INK + ',0.08)';
    c.beginPath();
    for (let a = 0; a < 12; a++) {
      const th = (a * Math.PI) / 12;
      c.moveTo(cx - Math.cos(th) * far, cy - Math.sin(th) * far);
      c.lineTo(cx + Math.cos(th) * far, cy + Math.sin(th) * far);
    }
    c.stroke();

    // The ring of degrees, with numerals every thirty.
    const ring = short * 0.455;
    c.strokeStyle = 'rgba(' + INK + ',0.42)';
    c.lineWidth = 1;
    c.beginPath();
    c.arc(cx, cy, ring, 0, TAU);
    c.stroke();
    c.beginPath();
    for (let a = 0; a < 360; a += 2) {
      const th = (a * Math.PI) / 180;
      const len = a % 30 === 0 ? 13 : a % 10 === 0 ? 8 : 4;
      c.moveTo(cx + Math.cos(th) * ring, cy + Math.sin(th) * ring);
      c.lineTo(cx + Math.cos(th) * (ring + len), cy + Math.sin(th) * (ring + len));
    }
    c.stroke();
    c.font = 'italic 500 ' + Math.round(11 * unit) + 'px "Cormorant Garamond", Georgia, serif';
    c.fillStyle = 'rgba(' + INK + ',0.55)';
    c.textAlign = 'center';
    for (let a = 0; a < 360; a += 30) {
      c.save();
      c.translate(cx, cy);
      c.rotate((a * Math.PI) / 180 + Math.PI / 2);
      c.fillText(a + '°', 0, -(ring + 19));
      c.restore();
    }
    c.textAlign = 'start';

    // The ecliptic: a great arc ruled like a scale.
    const ar = far * 0.85;
    const ay0 = h * 0.88 + ar;
    c.strokeStyle = 'rgba(' + INK + ',0.26)';
    c.beginPath();
    c.arc(w * 0.5, ay0, ar, 0, TAU);
    c.stroke();
    c.beginPath();
    for (let a = -0.55; a <= 0.55; a += 0.011) {
      const th = -Math.PI / 2 + a;
      const x = w * 0.5 + Math.cos(th) * ar;
      const y = ay0 + Math.sin(th) * ar;
      const tick = Math.round(a * 91) % 5 === 0 ? 9 : 4;
      c.moveTo(x, y);
      c.lineTo(x - Math.cos(th) * tick, y - Math.sin(th) * tick);
    }
    c.stroke();

    // Registration crosses.
    c.strokeStyle = 'rgba(' + INK + ',0.34)';
    c.beginPath();
    const m = short * 0.05 + 22;
    [[m, m + 44], [w - m, m + 44], [m, h - m], [w - m, h - m]].forEach(function (p) {
      c.moveTo(p[0] - 7, p[1]);
      c.lineTo(p[0] + 7, p[1]);
      c.moveTo(p[0], p[1] - 7);
      c.lineTo(p[0], p[1] + 7);
    });
    c.stroke();

    // Faint field stars.
    const n = Math.round(Math.min(380, (w * h) / 5200));
    for (let i = 0; i < n; i++) {
      const x = rng.next() * w;
      const y = rng.next() * h;
      const r = rng.range(0.5, 1.3);
      c.fillStyle = 'rgba(' + INK + ',' + rng.range(0.12, 0.4) + ')';
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.fill();
    }
  }

  // One step of the whole colony: every agent senses, turns, moves and lays trail; then the
  // trail spreads a little and fades.
  function step() {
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
      const fi = (Math.min(maxY, Math.max(1, fy | 0)) * W) + Math.min(maxX, Math.max(1, fx | 0));
      const li = (Math.min(maxY, Math.max(1, ly | 0)) * W) + Math.min(maxX, Math.max(1, lx | 0));
      const ri = (Math.min(maxY, Math.max(1, ry | 0)) * W) + Math.min(maxX, Math.max(1, rx | 0));
      const f = trail[fi] + FOOD_WEIGHT * food[fi];
      const l = trail[li] + FOOD_WEIGHT * food[li];
      const r = trail[ri] + FOOD_WEIGHT * food[ri];

      if (f > l && f > r) {
        // straight on
      } else if (f < l && f < r) {
        a += rand() < 0.5 ? TURN : -TURN;
      } else if (l < r) {
        a += TURN;
      } else if (r < l) {
        a -= TURN;
      }

      a += (rand() - 0.5) * JITTER;
      x += Math.cos(a) * SPEED;
      y += Math.sin(a) * SPEED;
      if (x < 1 || x > maxX || y < 1 || y > maxY) {
        x = Math.min(maxX, Math.max(1, x));
        y = Math.min(maxY, Math.max(1, y));
        a = rand() * TAU;
      }
      ax[i] = x;
      ay[i] = y;
      aa[i] = a;

      const idx = (y | 0) * W + (x | 0);
      const v = trail[idx] + DEPOSIT * (1 + 2.5 * food[idx]);
      trail[idx] = v > TRAIL_MAX ? TRAIL_MAX : v;
    }

    // Spread and fade.
    for (let y = 1; y < H - 1; y++) {
      const row = y * W;
      for (let x = 1; x < W - 1; x++) {
        const i = row + x;
        scratch[i] = (trail[i] * 0.6 + 0.1 * (trail[i - 1] + trail[i + 1] + trail[i - W] + trail[i + W])) * DECAY;
      }
    }
    const swap = trail;
    trail = scratch;
    scratch = swap;
  }

  function paintSlime() {
    const data = image.data;
    for (let i = 0; i < gw * gh; i++) {
      const v = trail[i];
      const s = 1 - Math.exp(-v / 4.5);
      const c = lut[Math.min(255, (s * 255) | 0)];
      const o = i * 4;
      data[o] = c[0];
      data[o + 1] = c[1];
      data[o + 2] = c[2];
      data[o + 3] = 255;
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  // The stars, each glowing more as the roads reach it.
  function drawStars(ctx, size, time) {
    ctx.font = 'italic 500 ' + Math.round(14 * unit) + 'px "Cormorant Garamond", Georgia, serif';
    for (let i = 0; i < hubs.length; i++) {
      const h = hubs[i];
      const cell = Math.min(gw - 2, Math.max(1, h.gx | 0)) + Math.min(gh - 2, Math.max(1, h.gy | 0)) * gw;
      const reached = smooth(2, 22, trail[cell]);
      h.glow += (0.35 + 0.65 * reached - h.glow) * 0.02;
      const tw = 0.5 + 0.5 * Math.sin(time * h.speed + h.phase);
      const k = h.glow * (0.8 + 0.2 * tw);
      const r = (2 + 1.6 * h.mag) * unit;

      ctx.fillStyle = 'rgba(248, 220, 160,' + 0.1 * k + ')';
      ctx.beginPath();
      ctx.arc(h.x, h.y, r * 5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(248, 220, 160,' + 0.2 * k + ')';
      ctx.beginPath();
      ctx.arc(h.x, h.y, r * 2.4, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(' + INK + ',' + 0.65 * k + ')';
      ctx.lineWidth = 0.8;
      const s = r * (3.8 + 1.4 * tw);
      ctx.beginPath();
      ctx.moveTo(h.x - s, h.y);
      ctx.lineTo(h.x + s, h.y);
      ctx.moveTo(h.x, h.y - s);
      ctx.lineTo(h.x, h.y + s);
      ctx.stroke();
      ctx.setLineDash([1.5, 3.5]);
      ctx.beginPath();
      ctx.arc(h.x, h.y, r * 3.2, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgb(255, 240, 205)';
      ctx.globalAlpha = 0.55 + 0.45 * k;
      ctx.beginPath();
      ctx.arc(h.x, h.y, r, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(' + INK + ',' + 0.8 * k + ')';
      ctx.fillText(GREEK[i % GREEK.length], h.x + r * 3.4 + 4, h.y - r * 3.4);
    }
  }

  function draw(ctx, size, dt, time) {
    step();
    paintSlime();
    Gallery.drawStretched(ctx, offscreen, size, true);
    ctx.drawImage(chart, 0, 0, size.width, size.height);
    drawStars(ctx, size, time);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 200, // seconds before the roads fade and the colony starts again
    setup: setup,
    draw: draw,
  });
})();
