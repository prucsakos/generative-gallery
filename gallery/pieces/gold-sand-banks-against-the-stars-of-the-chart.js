// Gold Sand Banks Against the Stars of the Chart: a sand drawing where grains fall and pile up, read as
// an old star chart, in muted greens and gold. The window is a grid of cells. Sixteen stars are set
// into it as small stones, and fine ridges of stone join them into constellations. Four hidden
// hoppers sway slowly across the top and let fall grains of moss green, sage, gold and pale
// gold. Each grain drops, slides off any slope that is too steep, and comes to rest, so the sand
// banks up against every star and along every constellation line in soft coloured layers, and
// the chart is drawn by the sand itself. A ring of degree ticks frames it, and faint rings round
// the middle mark the sky. When the sand has crowded the chart, the piece fades and begins again.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3355;
  const COLUMNS = 260; // grid cells across the window
  const FALL_CHANCE = 0.6; // chance per frame that a grain moves, so the sand falls softly
  const SPAWN_CHANCE = 0.55; // chance per frame that a hopper lets fall a grain
  const SWAY = 0.36; // how far a hopper sways, as a fraction of the width
  const SWAY_SPEED = 0.05; // radians per second
  const FULL_SHARE = 0.3; // the piece is complete when sand fills this share of the free cells
  const STARS = 16;
  const GRAINS = [
    [112, 150, 104], // moss green
    [164, 184, 120], // sage
    [214, 178, 90], // gold
    [244, 218, 150], // pale gold
  ];
  const GROUND = [8, 13, 10];
  const STONE = [38, 52, 44];
  const INK = [226, 200, 130];

  // Add ?seed=<number> to the URL for a different chart.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const sand = Gallery.createSandGrid(random, FALL_CHANCE);

  let cols = COLUMNS;
  let rows = 0;
  let kind = null;
  let tone = null;
  let offscreen = null;
  let offscreenCtx = null;
  let image = null;
  let hoppers = [];
  let full = false;
  let grains = 0;
  let freeCells = 1;

  function setup(ctx, size) {
    cols = COLUMNS;
    rows = Math.max(8, Math.round((COLUMNS * size.height) / size.width));
    sand.reset(cols, rows);
    kind = sand.kind;
    tone = sand.tone;
    full = false;
    const pixels = Gallery.createPixelBuffer(cols, rows);
    offscreen = pixels.canvas;
    offscreenCtx = pixels.ctx;
    image = pixels.image;

    const rng = Gallery.createRandom(seed);
    hoppers = [];
    for (let i = 0; i < GRAINS.length; i++) {
      hoppers.push({ centre: rng.range(0.38, 0.62), phase: rng.range(0, TAU), rate: rng.range(0.7, 1.4), colour: i });
    }
    grains = 0;
    layChart(rng);
    freeCells = 0;
    for (let i = 0; i < kind.length; i++) if (kind[i] === 0) freeCells++;
  }

  function setStone(x, y, rng) {
    if (x < 0 || x >= cols || y < 0 || y >= rows) return;
    const i = y * cols + x;
    kind[i] = 1;
    tone[i] = Math.round(rng.range(140, 255));
  }

  // A line of stone from one cell to another.
  function stoneLine(x0, y0, x1, y1, rng) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let k = 0; k <= steps; k++) {
      const t = steps === 0 ? 0 : k / steps;
      setStone(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), rng);
    }
  }

  // The chart's stone: a rough floor, sixteen stars as small stones, and a ridge from each star to its
  // nearest neighbour, so the stars join into constellations.
  function layChart(rng) {
    for (let x = 0; x < cols; x++) {
      const top = rows - 2 - Math.round(rng.range(0, 2));
      for (let y = top; y < rows; y++) setStone(x, y, rng);
    }
    const stars = [];
    for (let i = 0; i < STARS; i++) {
      stars.push({ x: Math.round(rng.range(0.1, 0.9) * cols), y: Math.round(rng.range(0.22, 0.78) * rows), r: rng.range(1.5, 3.6) });
    }
    const linked = new Set();
    for (let i = 0; i < stars.length; i++) {
      let best = -1;
      let bestD = Infinity;
      for (let j = 0; j < stars.length; j++) {
        if (j === i) continue;
        const d = Math.hypot(stars[i].x - stars[j].x, stars[i].y - stars[j].y);
        if (d < bestD) {
          bestD = d;
          best = j;
        }
      }
      const key = Math.min(i, best) + '-' + Math.max(i, best);
      if (best >= 0 && !linked.has(key) && bestD < cols * 0.3) {
        linked.add(key);
        stoneLine(stars[i].x, stars[i].y, stars[best].x, stars[best].y, rng);
      }
    }
    for (const st of stars) {
      const r = Math.ceil(st.r);
      for (let y = -r; y <= r; y++) {
        for (let x = -r; x <= r; x++) {
          if (x * x + y * y <= st.r * st.r) setStone(st.x + x, st.y + y, rng);
        }
      }
    }
  }

  // Lets fall a grain from each hopper, swaying slowly across the top.
  function feed(time) {
    for (const h of hoppers) {
      if (random.next() >= SPAWN_CHANCE) continue;
      const position = h.centre + SWAY * Math.sin(SWAY_SPEED * h.rate * time + h.phase);
      const x = Math.min(cols - 1, Math.max(0, Math.round(position * cols + random.range(-1.5, 1.5))));
      if (kind[x] === 0) {
        kind[x] = 2 + h.colour;
        tone[x] = Math.round(random.range(170, 255));
        grains++;
      }
    }
  }

  function paint() {
    const data = image.data;
    for (let i = 0; i < kind.length; i++) {
      const o = i * 4;
      const k = kind[i];
      let c = GROUND;
      let f = 1;
      if (k === 1) {
        c = STONE;
        f = 0.6 + (tone[i] / 255) * 0.6;
      } else if (k >= 2) {
        c = GRAINS[k - 2];
        f = 0.6 + (tone[i] / 255) * 0.4;
      }
      data[o] = c[0] * f;
      data[o + 1] = c[1] * f;
      data[o + 2] = c[2] * f;
      data[o + 3] = 255;
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  // The chart's frame: faint rings round the middle and a ring of degree ticks.
  function drawFrame(ctx, size) {
    const cx = size.width / 2;
    const cy = size.height / 2;
    const short = Math.min(size.width, size.height);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(' + INK[0] + ', ' + INK[1] + ', ' + INK[2] + ', 0.12)';
    ctx.beginPath();
    for (let r = short * 0.16; r < short * 0.48; r += short * 0.16) {
      ctx.moveTo(cx + r, cy);
      ctx.arc(cx, cy, r, 0, TAU);
    }
    ctx.stroke();
    const ring = short * 0.47;
    ctx.strokeStyle = 'rgba(' + INK[0] + ', ' + INK[1] + ', ' + INK[2] + ', 0.5)';
    ctx.beginPath();
    ctx.arc(cx, cy, ring, 0, TAU);
    for (let deg = 0; deg < 360; deg += 5) {
      const a = (deg / 360) * TAU;
      const len = deg % 15 === 0 ? 14 : 7;
      ctx.moveTo(cx + Math.cos(a) * (ring + 3), cy + Math.sin(a) * (ring + 3));
      ctx.lineTo(cx + Math.cos(a) * (ring + 3 + len), cy + Math.sin(a) * (ring + 3 + len));
    }
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    feed(time);
    sand.step();
    if (grains > freeCells * FULL_SHARE) full = true;
    paint();
    Gallery.drawStretched(ctx, offscreen, size, true);
    drawFrame(ctx, size);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    done: function () {
      return full;
    },
    setup: setup,
    draw: draw,
  });
})();
