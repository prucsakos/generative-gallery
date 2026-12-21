// The Candles Grow Their Blue Crystal Up the Vaults of the Night Nave: diffusion limited aggregation,
// where wandering particles stick and grow a branching crystal, read as a cathedral lit by candles, in deep
// blues with one warm accent. Particles are released high in the nave and wander at random, one step
// at a time, until they touch the crystal, and there they stick. A tip sticks more often than a hollow,
// because wandering particles reach it first, so the crystal can only grow in thin, branching, tree-like
// arms. Here seven candles on the stone floor are the seeds, and from each flame a blue crystal climbs,
// branches, and meets its neighbours. A grain is amber on the moment it sticks, as if the flame had
// just reached it, and cools through pale blue to deep blue as it ages, so the growing tips glow warm
// and the old crystal rests in the dark. Behind them, faint ribs and a rose window suggest the vaults.
(function () {
  'use strict';

  const DEFAULT_SEED = 8686;
  const CELLS = 80000; // grid cells, in the shape of the window
  const CANDLES = 7;
  const STICKS_PER_SECOND = 70;
  const STEP_BUDGET = 26000; // random-walk steps per frame at most
  const WALK_LIMIT = 3000; // a walker that wanders this long without sticking is released again
  const FLOOR = 0.93; // where the stone floor lies, as a share of the height
  const ARRIVE = 1.6; // seconds a new grain stays warm
  const COOL = 9; // seconds it takes to cool to pale blue
  const REST = 45; // seconds it takes to settle to deep blue

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let gw = 0;
  let gh = 0;
  let floorRow = 0;
  let occupied = null; // 1 where the crystal is
  let stuckAt = null; // the time each cell stuck
  let list = null; // the occupied cells, in order
  let count = 0;
  let top = 0;
  let pending = 0;
  let walker = { x: 0, y: 0, ax: 0, ay: 0, k: 0, steps: 0 };
  let lists = [];
  let counts = null;
  let seedState = 1;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let glow = null;
  let glowCtx = null;
  let backdrop = null;
  let candlesX = [];
  let flare = [];
  let clock = 0;

  // A small fast random generator for the walkers.
  function rand() {
    seedState = (seedState + 0x6d2b79f5) | 0;
    let t = seedState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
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

  // A walker is released on a ring round a grain of the crystal, picked at random, and is let go if it
  // wanders too far from there. That is the same random walk, with the long empty journeys cut away.
  function spawn() {
    const ring = 13;
    for (let tries = 0; tries < 20; tries++) {
      // A candle at random, then mostly a recent grain of its own crystal, which lies out at a branch tip,
      // so growth keeps to the ends of the arms and every candle's crystal grows.
      const k = Math.floor(rand() * CANDLES);
      const mine = lists[k];
      const n = counts[k];
      const back = Math.floor(rand() * rand() * Math.min(n, 400));
      const i = mine[n - 1 - back];
      const ax = i % gw;
      const ay = Math.floor(i / gw);
      const a = rand() * Math.PI * 2;
      const x = Math.round(ax + Math.cos(a) * ring);
      const y = Math.round(ay + Math.sin(a) * ring);
      if (x < 1 || x >= gw - 1 || y < 2 || y >= floorRow - 2 || occupied[y * gw + x]) continue;
      walker.ax = ax;
      walker.ay = ay;
      walker.x = x;
      walker.y = y;
      walker.k = k;
      walker.steps = 0;
      return;
    }
    walker.k = 0;
    walker.ax = candlesX[0];
    walker.ay = floorRow - 2;
    walker.x = candlesX[0];
    walker.y = floorRow - 16;
    walker.steps = 0;
  }

  function stick(x, y, time, k) {
    const i = y * gw + x;
    occupied[i] = 1;
    stuckAt[i] = time;
    list[count++] = i;
    lists[k][counts[k]++] = i;
    if (y < top) top = y;
  }

  function touches(x, y) {
    const l = (x + gw - 1) % gw;
    const r = (x + 1) % gw;
    return occupied[y * gw + l] || occupied[y * gw + r] || occupied[(y - 1) * gw + x] || occupied[(y + 1) * gw + x];
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const grid = Gallery.gridForBudget(CELLS, size, 24);
    gw = grid.width;
    gh = grid.height;
    floorRow = Math.floor(gh * FLOOR);
    occupied = new Uint8Array(gw * gh);
    stuckAt = new Float32Array(gw * gh);
    list = new Int32Array(Math.floor(gw * gh * 0.5));
    count = 0;
    // Each candle keeps its own list of grains, so each crystal can be grown on its own.
    lists = [];
    counts = new Int32Array(CANDLES);
    for (let k = 0; k < CANDLES; k++) lists.push(new Int32Array(Math.floor((gw * gh * 0.5) / CANDLES) + 64));
    top = floorRow;
    pending = 0;
    clock = 0;
    seedState = (seed * 2654435761) | 0 || 1;
    candlesX = [];
    flare = [];
    for (let k = 0; k < CANDLES; k++) {
      const x = Math.floor(((k + 0.5) / CANDLES) * gw);
      candlesX.push(x);
      flare.push(rng.range(0, 6.28));
      stick(x, floorRow - 1, -100, k);
      stick(x, floorRow - 2, -100, k);
    }
    spawn();

    const pixels = Gallery.createPixelBuffer(gw, gh);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;
    const gs = Gallery.createPixelBuffer(Math.max(8, Math.floor(gw / 4)), Math.max(8, Math.floor(gh / 4)));
    glow = gs.canvas;
    glowCtx = gs.ctx;

    backdrop = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#02030c');
      g.addColorStop(0.65, '#070b24');
      g.addColorStop(1, '#0c1236');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // The vaults: faint pointed arches between the candles' columns, and a rose window high up.
      const fy = h * FLOOR;
      c.strokeStyle = 'rgba(110, 140, 255, 0.11)';
      c.lineWidth = Math.max(1, unit);
      const span = w / CANDLES;
      for (let k = 0; k <= CANDLES; k++) {
        const x = k * span;
        c.beginPath();
        c.moveTo(x, fy);
        c.lineTo(x, fy - h * 0.38);
        c.stroke();
        if (k < CANDLES) {
          // A pointed arch is two arcs that meet at a point above the middle of the bay.
          const apex = fy - h * 0.38 - span * 0.62;
          c.beginPath();
          c.moveTo(x, fy - h * 0.38);
          c.quadraticCurveTo(x + span * 0.04, apex + span * 0.3, x + span / 2, apex);
          c.quadraticCurveTo(x + span * 0.96, apex + span * 0.3, x + span, fy - h * 0.38);
          c.stroke();
        }
      }
      const rx = w / 2;
      const ry = h * 0.17;
      const rr = Math.min(w, h) * 0.1;
      c.beginPath();
      c.arc(rx, ry, rr, 0, Math.PI * 2);
      c.stroke();
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        c.beginPath();
        c.moveTo(rx + Math.cos(a) * rr * 0.2, ry + Math.sin(a) * rr * 0.2);
        c.lineTo(rx + Math.cos(a) * rr, ry + Math.sin(a) * rr);
        c.stroke();
      }
      // The floor: dark stone below the candles.
      const fg = c.createLinearGradient(0, fy, 0, h);
      fg.addColorStop(0, '#0a0e2a');
      fg.addColorStop(1, '#02030a');
      c.fillStyle = fg;
      c.fillRect(0, fy, w, h - fy);
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(1, 2, 10, 0.6)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  // Lets the walkers wander, and sticks them where they touch the crystal.
  function grow(dt, time) {
    pending += dt * STICKS_PER_SECOND;
    let steps = 0;
    while (pending >= 1 && steps < STEP_BUDGET) {
      for (;;) {
        const r = rand();
        let x = walker.x;
        let y = walker.y;
        if (r < 0.25) x += 1;
        else if (r < 0.5) x -= 1;
        else if (r < 0.75) y -= 1;
        else y += 1;
        steps++;
        walker.steps++;
        if (y >= floorRow - 1) y = floorRow - 2; // the floor turns a walker back
        const dx = x - walker.ax;
        const dy = y - walker.ay;
        if (x < 1 || x >= gw - 1 || y < 2 || dx * dx + dy * dy > 30 * 30 || walker.steps > WALK_LIMIT) {
          spawn();
          if (steps >= STEP_BUDGET) break;
          continue;
        }
        if (!occupied[y * gw + x] && touches(x, y)) {
          stick(x, y, time, walker.k);
          pending -= 1;
          spawn();
          break;
        }
        if (!occupied[y * gw + x]) {
          walker.x = x;
          walker.y = y;
        }
        if (steps >= STEP_BUDGET) break;
      }
      if (count >= list.length - 4 || counts[walker.k] >= lists[walker.k].length - 4) break;
    }
  }

  function paint(time) {
    const d = image.data;
    for (let n = 0; n < count; n++) {
      const i = list[n];
      const age = time - stuckAt[i];
      let r;
      let g;
      let b;
      let a = 255;
      if (age < ARRIVE) {
        // Warm as it sticks: the colour of the flame that reached it.
        r = 255;
        g = 196 - age * 8;
        b = 108 - age * 10;
      } else if (age < ARRIVE + COOL) {
        const t = (age - ARRIVE) / COOL;
        r = 255 + (150 - 255) * Math.min(1, t * 1.6);
        g = 180 + (188 - 180) * t;
        b = 90 + (255 - 90) * Math.min(1, t * 1.5);
      } else {
        const t = Math.min(1, (age - ARRIVE - COOL) / REST);
        r = 150 + (62 - 150) * t;
        g = 188 + (98 - 188) * t;
        b = 255 + (206 - 255) * t;
      }
      const o = i * 4;
      d[o] = r;
      d[o + 1] = g;
      d[o + 2] = b;
      d[o + 3] = a;
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  function drawCandles(ctx, time) {
    const fy = h * FLOOR;
    for (let k = 0; k < candlesX.length; k++) {
      const x = ((candlesX[k] + 0.5) / gw) * w;
      const flick = 0.82 + 0.18 * Math.sin(time * 5.1 + flare[k]) * Math.sin(time * 2.3 + flare[k] * 1.7);
      // The wax, a pale column that stands in the floor.
      ctx.fillStyle = 'rgba(200, 205, 230, 0.55)';
      ctx.fillRect(x - 3.2 * unit, fy, 6.4 * unit, h * 0.05);
      // The halo and the flame.
      const rad = 46 * unit * flick;
      const g = ctx.createRadialGradient(x, fy, 0, x, fy, rad);
      g.addColorStop(0, 'rgba(255, 190, 100, 0.55)');
      g.addColorStop(1, 'rgba(255, 150, 60, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, fy, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 226, 160, 0.95)';
      ctx.beginPath();
      ctx.ellipse(x, fy - 4 * unit * flick, 2.4 * unit, 6.5 * unit * flick, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function draw(ctx, size, dt, time) {
    clock = time;
    grow(Math.min(dt, 0.1), time);
    paint(time);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(offscreen, 0, 0, size.width, size.height);
    // A soft glow: the crystal, shrunk and stretched back, added to itself.
    glowCtx.clearRect(0, 0, glow.width, glow.height);
    glowCtx.drawImage(offscreen, 0, 0, glow.width, glow.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.9;
    ctx.drawImage(glow, 0, 0, size.width, size.height);
    ctx.globalAlpha = 1;
    drawCandles(ctx, time);
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 260,
    done: function () {
      return top < gh * 0.1;
    },
    setup: setup,
    draw: draw,
  });
})();
