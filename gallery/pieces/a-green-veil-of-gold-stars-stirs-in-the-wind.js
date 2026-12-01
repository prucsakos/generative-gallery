// A Green Veil of Gold Stars Stirs in the Wind: a hanging cloth of points and springs
// that sways in a soft wind, read as an old star chart, in muted greens and gold. The
// cloth is a grid of points joined by springs that keep each neighbouring pair at its
// rest distance. It hangs from pins along the top edge, so it drapes in scallops, and
// a slow wind that swells and eases, and differs from place to place, sets it swaying.
// The grid lines of the cloth are fine gold, like the graticule of a chart, each cell
// is shaded sage where the cloth folds and bunches, and a few points of the cloth are
// stars, joined by thin gold lines into constellations that ripple with the cloth.
// Behind it, a faint chart of circles and degree ticks stays still.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6139;
  const GROUND_CENTRE = '#1d3027';
  const GROUND_EDGE = '#0b140f';
  const GOLD = [205, 174, 104];
  const DEEP = [24, 44, 34];
  const MID = [62, 92, 70];
  const SAGE = [140, 166, 128];
  const COLS = 34;
  const ROWS = 22;
  const PIN_EVERY = 5; // every this many points along the top edge is pinned
  const HANG = 0.9; // the cloth's rest height, as a fraction of the window's height
  const GRAVITY = 520; // pixels per second squared
  const WIND = 300; // strength of the wind, in pixels per second squared
  const DAMPING = 0.992; // share of velocity kept each step
  const STEP = 1 / 60; // seconds per simulation step
  const RELAX = 6; // rounds of the spring rule per step
  const STAR_COUNT = 16; // points of the cloth that are stars
  const LINK_REACH = 7; // furthest a constellation line joins two stars, in grid steps

  // Add ?seed=<number> to the URL for a different wind and different constellations.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const windPhase = random.range(0, TAU);

  let x = null;
  let y = null;
  let prevX = null;
  let prevY = null;
  let pinned = null;
  let restH = 1;
  let restV = 1;
  let stars = []; // { i: point index, size }
  let links = []; // [a, b] pairs of point indices

  function setup(ctx, size) {
    const count = COLS * ROWS;
    x = new Float32Array(count);
    y = new Float32Array(count);
    prevX = new Float32Array(count);
    prevY = new Float32Array(count);
    pinned = new Uint8Array(count);
    restH = size.width / (COLS - 1);
    restV = (size.height * HANG) / (ROWS - 1);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        x[i] = c * restH;
        y[i] = r * restV;
        prevX[i] = x[i];
        prevY[i] = y[i];
        if (r === 0 && (c % PIN_EVERY === 0 || c === COLS - 1)) pinned[i] = 1;
      }
    }

    // Choose stars among the points that hang free, then join each to its nearest
    // unlinked neighbours by grid distance to make constellations.
    const rng = Gallery.createRandom(seed);
    stars = [];
    const taken = new Set();
    while (stars.length < STAR_COUNT) {
      const r = 2 + Math.floor(rng.range(0, ROWS - 3));
      const c = 1 + Math.floor(rng.range(0, COLS - 2));
      const i = r * COLS + c;
      if (taken.has(i)) continue;
      taken.add(i);
      stars.push({ i: i, r: r, c: c, size: rng.range(1.6, 3.4) });
    }
    links = [];
    for (let s = 0; s < stars.length; s++) {
      const near = [];
      for (let t = 0; t < stars.length; t++) {
        if (t === s) continue;
        const d = Math.hypot(stars[s].r - stars[t].r, stars[s].c - stars[t].c);
        if (d <= LINK_REACH) near.push({ t: t, d: d });
      }
      near.sort(function (a, b) {
        return a.d - b.d;
      });
      for (let n = 0; n < Math.min(2, near.length); n++) {
        const a = Math.min(s, near[n].t);
        const b = Math.max(s, near[n].t);
        if (!links.some(function (l) { return l[0] === a && l[1] === b; })) links.push([a, b]);
      }
    }
  }

  // The wind at a place and time: it swells and eases, and differs across the cloth.
  function windAt(px, py, time) {
    return WIND * (0.2 + 0.8 * Math.sin(time * 0.3 + windPhase + py * 0.006 + px * 0.0025));
  }

  // One step of the cloth: every free point moves on, pushed by gravity and wind, and
  // the springs then pull each neighbouring pair back toward its rest distance.
  function simulate(time) {
    for (let i = 0; i < x.length; i++) {
      if (pinned[i]) continue;
      const vx = (x[i] - prevX[i]) * DAMPING;
      const vy = (y[i] - prevY[i]) * DAMPING;
      prevX[i] = x[i];
      prevY[i] = y[i];
      x[i] += vx + windAt(x[i], y[i], time) * STEP * STEP;
      y[i] += vy + GRAVITY * STEP * STEP;
    }
    for (let k = 0; k < RELAX; k++) {
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const i = r * COLS + c;
          if (c < COLS - 1) pull(i, i + 1, restH);
          if (r < ROWS - 1) pull(i, i + COLS, restV);
        }
      }
    }
  }

  // Moves two joined points toward their rest distance, sharing the move between them,
  // unless one is pinned.
  function pull(a, b, rest) {
    const dx = x[b] - x[a];
    const dy = y[b] - y[a];
    const d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
    const diff = (d - rest) / d;
    const wa = pinned[a] ? 0 : pinned[b] ? 1 : 0.5;
    const wb = pinned[b] ? 0 : pinned[a] ? 1 : 0.5;
    x[a] += dx * diff * wa;
    y[a] += dy * diff * wa;
    x[b] -= dx * diff * wb;
    y[b] -= dy * diff * wb;
  }

  function gold(alpha) {
    return 'rgba(' + GOLD[0] + ', ' + GOLD[1] + ', ' + GOLD[2] + ', ' + alpha + ')';
  }

  // Green for a cell: deep where it is stretched, sage where it is folded and bunched.
  function shade(compress) {
    const t = Math.min(1, Math.max(0, 0.3 + compress * 1.8));
    let from;
    let to;
    let f;
    if (t < 0.5) {
      from = DEEP;
      to = MID;
      f = t / 0.5;
    } else {
      from = MID;
      to = SAGE;
      f = (t - 0.5) / 0.5;
    }
    return 'rgb(' + Math.round(from[0] + (to[0] - from[0]) * f) + ', ' +
      Math.round(from[1] + (to[1] - from[1]) * f) + ', ' +
      Math.round(from[2] + (to[2] - from[2]) * f) + ')';
  }

  // The still chart behind the cloth: rings round the middle with a ring of ticks.
  function drawChart(ctx, size) {
    const cx = size.width / 2;
    const cy = size.height * 0.55;
    const short = Math.min(size.width, size.height);
    ctx.lineWidth = 1;
    ctx.strokeStyle = gold(0.14);
    ctx.beginPath();
    for (let r = short * 0.18; r < short * 0.9; r += short * 0.18) {
      ctx.moveTo(cx + r, cy);
      ctx.arc(cx, cy, r, 0, TAU);
    }
    ctx.stroke();
    const ring = short * 0.54;
    ctx.strokeStyle = gold(0.3);
    ctx.beginPath();
    for (let i = 0; i < 360; i += 3) {
      const a = (i / 360) * TAU;
      const len = i % 15 === 0 ? 9 : 4;
      ctx.moveTo(cx + Math.cos(a) * ring, cy + Math.sin(a) * ring);
      ctx.lineTo(cx + Math.cos(a) * (ring + len), cy + Math.sin(a) * (ring + len));
    }
    ctx.stroke();
  }

  function drawCloth(ctx) {
    // Cells, shaded by how much each has shrunk from its rest area.
    for (let r = 0; r < ROWS - 1; r++) {
      for (let c = 0; c < COLS - 1; c++) {
        const a = r * COLS + c;
        const b = a + 1;
        const d = a + COLS;
        const e = d + 1;
        const area = Math.abs((x[b] - x[a]) * (y[d] - y[a]) - (x[d] - x[a]) * (y[b] - y[a]));
        const compress = 1 - area / (restH * restV);
        ctx.fillStyle = shade(compress * 1.4);
        ctx.beginPath();
        ctx.moveTo(x[a], y[a]);
        ctx.lineTo(x[b], y[b]);
        ctx.lineTo(x[e], y[e]);
        ctx.lineTo(x[d], y[d]);
        ctx.closePath();
        ctx.fill();
      }
    }

    // The graticule: every spring as a fine gold line.
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = gold(0.4);
    ctx.beginPath();
    for (let r = 0; r < ROWS; r++) {
      ctx.moveTo(x[r * COLS], y[r * COLS]);
      for (let c = 1; c < COLS; c++) ctx.lineTo(x[r * COLS + c], y[r * COLS + c]);
    }
    for (let c = 0; c < COLS; c++) {
      ctx.moveTo(x[c], y[c]);
      for (let r = 1; r < ROWS; r++) ctx.lineTo(x[r * COLS + c], y[r * COLS + c]);
    }
    ctx.stroke();

    // Constellation lines, then the stars with a soft glow.
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = gold(0.85);
    ctx.beginPath();
    for (const l of links) {
      ctx.moveTo(x[stars[l[0]].i], y[stars[l[0]].i]);
      ctx.lineTo(x[stars[l[1]].i], y[stars[l[1]].i]);
    }
    ctx.stroke();
    for (const s of stars) {
      ctx.fillStyle = gold(0.16);
      ctx.beginPath();
      ctx.arc(x[s.i], y[s.i], s.size * 4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgb(236, 214, 150)';
      ctx.beginPath();
      ctx.arc(x[s.i], y[s.i], s.size, 0, TAU);
      ctx.fill();
    }
  }

  // Fixed time steps, so the cloth moves the same on any screen.
  let carry = 0;
  let clock = 0;

  function draw(ctx, size, dt, time) {
    const ground = ctx.createRadialGradient(
      size.width / 2, size.height * 0.5, 0,
      size.width / 2, size.height * 0.5, Math.hypot(size.width, size.height) * 0.6
    );
    ground.addColorStop(0, GROUND_CENTRE);
    ground.addColorStop(1, GROUND_EDGE);
    Gallery.fillBackground(ctx, size, ground);
    drawChart(ctx, size);

    carry += Math.min(dt, 0.05);
    while (carry >= STEP) {
      simulate(clock);
      clock += STEP;
      carry -= STEP;
    }
    drawCloth(ctx);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
