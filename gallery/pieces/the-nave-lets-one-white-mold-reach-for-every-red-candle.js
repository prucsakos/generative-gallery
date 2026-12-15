// The Nave Lets One White Mold Reach for Every Red Candle: a slime mold simulation, read as a
// cathedral lit by candles. The slime mold, Physarum, is a single cell that finds short
// paths between food. A simulation of it needs two things: a great many small agents, and a
// map of trail. Each agent senses the trail ahead, to its left and to its right, turns
// towards the strongest, steps forward and lays down more trail; the trail slowly spreads
// and fades. An agent therefore follows the trails of others and reinforces them, so
// busy paths grow stronger and unused ones fade away, and a web of veins appears.
// Here seventeen candles stand in perspective down the aisle of a nave, and each gives off a
// faint pull that the agents can sense. An agent that reaches a candle is let go again
// at another candle, so traffic runs between candles and the veins knit them together, as
// the mold would find the shortest roads between sources of food. The veins are white on
// black; only the candle flames are red. Faint pointed arches, drawn once, stand behind.
//
// The trail map is a coarse grid, drawn up to the window with smoothing. The piece
// fades and restarts every 240 seconds, back to a scatter of agents.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 3951;
  const CELLS = 130000; // grid cells
  const AGENTS = 7000;
  const SENSE_CAP = 3; // a trail attracts no more strongly than this, so no single road swallows the rest
  const SENSE_ANGLE = 0.55; // radians to either side
  const SENSE_DIST = 6; // cells ahead
  const TURN = 0.42; // radians a step
  const SPEED = 1.05; // cells a step
  const DEPOSIT = 0.3;
  const DECAY = 0.925;
  const FOOD_WEIGHT = 2.6; // how strongly a candle's pull counts against trail
  const FOOD_SIGMA = 20; // cells over which a candle's pull spreads
  const CYCLE_SECONDS = 240;
  const RED = '232, 28, 36';

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let gw = 0;
  let gh = 0;
  let trail = null;
  let scratch = null;
  let food = null;
  let ax, ay, aa;
  let candles = []; // in cells: x, y, and the size of the flame
  let pix = null;
  let backdrop = null;
  let veil = null;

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

  // Candle positions in the window as fractions: two rows converging on the altar.
  function candleSites() {
    const sites = [];
    for (let i = 0; i < 7; i++) {
      const d = i / 6;
      const y = 0.9 - 0.4 * Math.pow(d, 0.8);
      const off = 0.04 + 0.4 * Math.pow(1 - d, 1.25);
      sites.push([0.5 - off, y, 1 - 0.55 * d]);
      sites.push([0.5 + off, y, 1 - 0.55 * d]);
    }
    // The altar: three candles at the far end.
    sites.push([0.5, 0.47, 0.5]);
    sites.push([0.475, 0.5, 0.4]);
    sites.push([0.525, 0.5, 0.4]);
    return sites;
  }

  function releaseAt(i, c) {
    const a = random.next() * TAU;
    const r = 3 + random.next() * 4;
    ax[i] = clamp(c.x + Math.cos(a) * r, 1, gw - 2);
    ay[i] = clamp(c.y + Math.sin(a) * r, 1, gh - 2);
    aa[i] = a;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    const cell = Math.sqrt((w * h) / CELLS);
    gw = Math.max(80, Math.round(w / cell));
    gh = Math.max(60, Math.round(h / cell));
    trail = new Float32Array(gw * gh);
    scratch = new Float32Array(gw * gh);
    food = new Float32Array(gw * gh);

    candles = candleSites().map(function (s) {
      return { x: s[0] * gw, y: s[1] * gh, size: s[2], phase: random.range(0, TAU) };
    });
    // The pull of the candles: a smooth bump around each, the largest wins where they overlap.
    const sig2 = 2 * FOOD_SIGMA * FOOD_SIGMA * (gw / 480) * (gw / 480);
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        let f = 0;
        for (const c of candles) {
          const dx = x - c.x;
          const dy = y - c.y;
          const v = Math.exp(-(dx * dx + dy * dy) / sig2);
          if (v > f) f = v;
        }
        food[y * gw + x] = f;
      }
    }

    ax = new Float32Array(AGENTS);
    ay = new Float32Array(AGENTS);
    aa = new Float32Array(AGENTS);
    for (let i = 0; i < AGENTS; i++) {
      ax[i] = random.next() * gw;
      ay[i] = random.next() * gh;
      aa[i] = random.next() * TAU;
    }

    pix = Gallery.createPixelBuffer(gw, gh);

    backdrop = layer(ctx, function (c) {
      c.fillStyle = '#000';
      c.fillRect(0, 0, w, h);
      // Pointed arches: four across the nave's far wall, and a smaller rank within.
      c.strokeStyle = 'rgba(255, 255, 255, 0.11)';
      c.lineWidth = 1.2;
      const count = 4;
      const span = w / count;
      for (let k = 0; k < count; k++) {
        for (let rank = 0; rank < 2; rank++) {
          const inset = rank * span * 0.11;
          const x0 = k * span + inset + 8;
          const x1 = (k + 1) * span - inset - 8;
          const s = x1 - x0;
          const ys = h * 0.42 + rank * h * 0.02;
          c.beginPath();
          c.moveTo(x0, h);
          c.lineTo(x0, ys);
          c.arc(x1, ys, s, Math.PI, (5 * Math.PI) / 3);
          c.arc(x0, ys, s, (5 * Math.PI) / 3, TAU);
          c.lineTo(x1, h);
          c.stroke();
        }
      }
      // A floor line, and a faint glow above the altar.
      c.strokeStyle = 'rgba(255, 255, 255, 0.07)';
      c.beginPath();
      c.moveTo(0, h * 0.5);
      c.lineTo(w, h * 0.5);
      c.stroke();
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h * 0.6, Math.min(w, h) * 0.3, w / 2, h * 0.6, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.82)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function sample(x, y) {
    const ix = x | 0;
    const iy = y | 0;
    if (ix < 0 || iy < 0 || ix >= gw || iy >= gh) return 0;
    const i = iy * gw + ix;
    return Math.min(trail[i], SENSE_CAP) + FOOD_WEIGHT * food[i];
  }

  function stepAgents() {
    const rng = random;
    const dist = SENSE_DIST * (gw / 480);
    for (let i = 0; i < AGENTS; i++) {
      let a = aa[i];
      const x = ax[i];
      const y = ay[i];
      const f = sample(x + Math.cos(a) * dist, y + Math.sin(a) * dist);
      const l = sample(x + Math.cos(a - SENSE_ANGLE) * dist, y + Math.sin(a - SENSE_ANGLE) * dist);
      const r = sample(x + Math.cos(a + SENSE_ANGLE) * dist, y + Math.sin(a + SENSE_ANGLE) * dist);
      if (f > l && f > r) {
        // straight on
      } else if (f < l && f < r) {
        a += (rng.next() < 0.5 ? -1 : 1) * TURN;
      } else if (l > r) {
        a -= TURN;
      } else if (r > l) {
        a += TURN;
      }
      let nx = x + Math.cos(a) * SPEED;
      let ny = y + Math.sin(a) * SPEED;
      if (nx < 1 || nx >= gw - 1 || ny < 1 || ny >= gh - 1) {
        nx = clamp(nx, 1, gw - 2);
        ny = clamp(ny, 1, gh - 2);
        a = rng.next() * TAU;
      }
      // An agent that reaches a candle is let go again at another.
      for (let k = 0; k < candles.length; k++) {
        const dx = nx - candles[k].x;
        const dy = ny - candles[k].y;
        if (dx * dx + dy * dy < 9) {
          releaseAt(i, candles[(k + 1 + ((rng.next() * (candles.length - 1)) | 0)) % candles.length]);
          nx = ax[i];
          ny = ay[i];
          a = aa[i];
          break;
        }
      }
      ax[i] = nx;
      ay[i] = ny;
      aa[i] = a;
      trail[(ny | 0) * gw + (nx | 0)] += DEPOSIT;
    }
  }

  // The trail spreads a little and fades.
  function diffuse() {
    for (let y = 1; y < gh - 1; y++) {
      for (let x = 1; x < gw - 1; x++) {
        const i = y * gw + x;
        const s =
          trail[i - gw - 1] + trail[i - gw] + trail[i - gw + 1] +
          trail[i - 1] + trail[i] + trail[i + 1] +
          trail[i + gw - 1] + trail[i + gw] + trail[i + gw + 1];
        scratch[i] = (trail[i] * 0.7 + (s / 9) * 0.3) * DECAY;
      }
    }
    const t = trail;
    trail = scratch;
    scratch = t;
  }

  function draw(ctx, size, dt, time) {
    stepAgents();
    diffuse();

    const data = pix.image.data;
    for (let i = 0; i < gw * gh; i++) {
      const v = 1 - Math.exp(-trail[i] * 1.0);
      const g = v * 255;
      const o = i * 4;
      data[o] = g;
      data[o + 1] = g;
      data[o + 2] = g;
      data[o + 3] = 255;
    }
    pix.ctx.putImageData(pix.image, 0, 0);

    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(pix.canvas, 0, 0, size.width, size.height);

    // The candle flames: red glows that breathe a little.
    const sx = size.width / gw;
    const sy = size.height / gh;
    for (const c of candles) {
      const flick = 0.85 + 0.15 * Math.sin(time * 5.1 + c.phase) * Math.sin(time * 2.3 + c.phase * 1.7);
      const x = c.x * sx;
      const y = c.y * sy;
      const r = (26 + 34 * c.size) * unit * flick;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(' + RED + ', 0.8)');
      g.addColorStop(0.25, 'rgba(' + RED + ', 0.32)');
      g.addColorStop(1, 'rgba(' + RED + ', 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // The flames themselves, small red teardrops drawn over the veins so they stay red.
    ctx.globalCompositeOperation = 'source-over';
    for (const c of candles) {
      const flick = 0.85 + 0.15 * Math.sin(time * 5.1 + c.phase) * Math.sin(time * 2.3 + c.phase * 1.7);
      ctx.fillStyle = 'rgb(' + RED + ')';
      ctx.beginPath();
      ctx.ellipse(c.x * sx, c.y * sy - 3 * unit, 2.6 * unit * (0.5 + c.size), 7 * unit * (0.5 + c.size) * flick, 0, 0, TAU);
      ctx.fill();
    }
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: CYCLE_SECONDS,
  });
})();
