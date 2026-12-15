// The Sand Draws the Rings of an Old Sky in Terracotta and Ochre: a sand drawing where grains fall and
// pile up, read as an old star chart, in warm earth tones. The window is a grid of cells, and in it
// are set the rings of an armillary sphere, the brass skeleton of the sky that old astronomers
// used: a wide outer ring, two tilted rings for the ecliptic and the equator, and a tall meridian.
// The lower half of each ring is stone, a bowl open at the top. Five hidden hoppers sway slowly across the top and let fall grains of
// terracotta, ochre, sienna, clay and pale sand. Each grain drops, slides off any slope that is too
// steep, and comes to rest, so the sand pours into the bowls the rings make, fills them in soft layers of colour, and spills
// over their rims onto the bowls below. The rings are also engraved in
// fine ink over the sand, with degree ticks round the outer ring and four-pointed stars scattered
// over the chart, so the drawing stays a chart even where the sand has buried its stone. When the
// sand has crowded the chart, the piece fades and begins again.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 5870;
  const COLUMNS = 270; // grid cells across the window
  const FALL_CHANCE = 0.6; // chance per frame that a grain moves, so the sand falls softly
  const SPAWN_CHANCE = 0.42; // chance per frame that a hopper lets fall a grain
  const SWAY = 0.4; // how far a hopper sways, as a fraction of the width
  const SWAY_SPEED = 0.045; // radians per second
  const FULL_SHARE = 0.3; // the piece is complete when sand fills this share of the free cells
  const STAR_COUNT = 34;
  const PEGS = 9;
  const GRAINS = [
    [178, 92, 52], // terracotta
    [212, 152, 78], // ochre
    [126, 70, 42], // sienna
    [160, 108, 84], // clay
    [230, 202, 150], // pale sand
  ];
  const GROUND = [13, 8, 5];
  const STONE = [74, 48, 30];
  const INK = [232, 204, 150];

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
  let rings = []; // in cells: cx, cy, rx, ry, rot
  let stars = []; // in fractions of the window
  let veil = null;
  let full = false;
  let grains = 0;
  let freeCells = 1;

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
      hoppers.push({ centre: rng.range(0.34, 0.66), phase: rng.range(0, TAU), rate: rng.range(0.7, 1.4), colour: i });
    }
    grains = 0;
    layChart(rng);
    freeCells = 0;
    for (let i = 0; i < kind.length; i++) if (kind[i] === 0) freeCells++;

    stars = [];
    for (let i = 0; i < STAR_COUNT; i++) {
      stars.push({ x: rng.range(0.05, 0.95), y: rng.range(0.06, 0.94), r: rng.range(2.5, 6.5), tw: rng.range(0, TAU) });
    }
    const w = size.width;
    const h = size.height;
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(6, 3, 1, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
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

  // The lower half of one ring of the armillary sphere, three cells thick so no sand slips through
  // it: a bowl, open at the top, for the sand to fill. (The whole ring is engraved in ink over it.)
  function stoneRing(r, rng) {
    const n = 700;
    let px = 0;
    let py = 0;
    const cr = Math.cos(r.rot);
    const sr = Math.sin(r.rot);
    for (let k = 0; k <= n; k++) {
      const t = (k / n) * Math.PI;
      const ex = r.rx * Math.cos(t);
      const ey = r.ry * Math.sin(t);
      const x = Math.round(r.cx + ex * cr - ey * sr);
      const y = Math.round(r.cy + ex * sr + ey * cr);
      if (k > 0) {
        stoneLine(px, py, x, y, rng);
        stoneLine(px + 1, py, x + 1, y, rng);
        stoneLine(px, py + 1, x, y + 1, rng);
      }
      px = x;
      py = y;
    }
  }

  // The chart's stone: a floor, the four rings, and a few small pegs for the sand to bank against.
  function layChart(rng) {
    for (let x = 0; x < cols; x++) {
      const top = rows - 2 - Math.round(rng.range(0, 2));
      for (let y = top; y < rows; y++) setStone(x, y, rng);
    }
    const cx = cols / 2;
    const cy = rows * 0.5;
    rings = [
      { cx: cx, cy: cy, rx: cols * 0.45, ry: rows * 0.43, rot: 0 }, // the outer ring
      { cx: cx, cy: cy, rx: cols * 0.4, ry: rows * 0.15, rot: 0.4 }, // the ecliptic
      { cx: cx, cy: cy, rx: cols * 0.37, ry: rows * 0.14, rot: -0.46 }, // the equator
      { cx: cx, cy: cy, rx: cols * 0.1, ry: rows * 0.39, rot: 0.05 }, // the meridian
    ];
    for (const r of rings) stoneRing(r, rng);
    for (let i = 0; i < PEGS; i++) {
      const sx = Math.round(rng.range(0.1, 0.9) * cols);
      const sy = Math.round(rng.range(0.2, 0.8) * rows);
      const rr = rng.range(1.4, 2.6);
      for (let y = -3; y <= 3; y++) {
        for (let x = -3; x <= 3; x++) if (x * x + y * y <= rr * rr) setStone(sx + x, sy + y, rng);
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
        f = 0.6 + (tone[i] / 255) * 0.5;
      } else if (k >= 2) {
        c = GRAINS[k - 2];
        f = 0.62 + (tone[i] / 255) * 0.4;
      }
      data[o] = c[0] * f;
      data[o + 1] = c[1] * f;
      data[o + 2] = c[2] * f;
      data[o + 3] = 255;
    }
    offscreenCtx.putImageData(image, 0, 0);
  }

  // The chart's ink: the rings engraved fine, degree ticks round the outer ring, and four-pointed stars.
  function drawInk(ctx, size, time) {
    const sx = size.width / cols;
    const sy = size.height / rows;
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(' + INK[0] + ', ' + INK[1] + ', ' + INK[2] + ', 0.5)';
    ctx.beginPath();
    for (const r of rings) {
      const cr = Math.cos(r.rot);
      const sr = Math.sin(r.rot);
      for (let k = 0; k <= 240; k++) {
        const t = (k / 240) * TAU;
        const ex = r.rx * Math.cos(t);
        const ey = r.ry * Math.sin(t);
        const x = (r.cx + 0.5 + ex * cr - ey * sr) * sx;
        const y = (r.cy + 0.5 + ex * sr + ey * cr) * sy;
        if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    // Degree ticks along the outer ring, every five degrees, longer every fifteen.
    const o = rings[0];
    ctx.strokeStyle = 'rgba(' + INK[0] + ', ' + INK[1] + ', ' + INK[2] + ', 0.55)';
    ctx.beginPath();
    for (let deg = 0; deg < 360; deg += 5) {
      const t = (deg / 360) * TAU;
      const len = deg % 15 === 0 ? 10 : 5;
      const ca = Math.cos(t);
      const sa = Math.sin(t);
      const x = (o.cx + 0.5 + o.rx * ca) * sx;
      const y = (o.cy + 0.5 + o.ry * sa) * sy;
      const nx = ca / o.rx;
      const ny = sa / o.ry;
      const nl = Math.hypot(nx * sx, ny * sy) || 1;
      ctx.moveTo(x, y);
      ctx.lineTo(x + ((nx * sx) / nl) * len, y + ((ny * sy) / nl) * len);
    }
    ctx.stroke();
    // Stars: little four-pointed crosses that breathe.
    ctx.strokeStyle = 'rgba(244, 224, 176, 0.85)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const s of stars) {
      const x = s.x * size.width;
      const y = s.y * size.height;
      const r = s.r * (0.8 + 0.2 * Math.sin(time * 0.8 + s.tw));
      ctx.moveTo(x - r, y);
      ctx.lineTo(x + r, y);
      ctx.moveTo(x, y - r);
      ctx.lineTo(x, y + r);
    }
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    feed(time);
    sand.step();
    if (grains > freeCells * FULL_SHARE) full = true;
    paint();
    ctx.globalAlpha = 1;
    Gallery.drawStretched(ctx, offscreen, size, true);
    drawInk(ctx, size, time);
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    done: function () {
      return full;
    },
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
