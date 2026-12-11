// A Plume of Colour in Still Water: a Clifford attractor drawn point by point.
// Each point follows from the last through two sine-cosine formulas, so the
// sequence wanders without repeating. The colour depends on where each point
// lies around the centre, blending from one ink to the next, so the points
// gather into plumes, like ink released into still water.
//
// The points are not painted onto the canvas directly. Each one adds a little
// ink to a buffer of decimal numbers that covers the figure, and the ink fades
// a little every frame. Each frame the buffer is turned into colour as light
// passing through ink: a lone point leaves a pastel tint, and where many
// points gather the colour deepens toward the full ink, but keeps its hue.
// Because the ink fades as decimals, a place the figure has left returns to
// exactly the ground colour. (A faint veil painted over an 8-bit canvas stops
// fading short of the ground and leaves a grey haze.)
(function () {
  'use strict';

  const DEFAULT_SEED = 5050;
  const BACKGROUND = '#f5f2ec';
  // Deep inks with the hues of the pastel palette: green, ochre, rose, teal, violet.
  const INKS = ['#4f8a3c', '#b8892a', '#b4574a', '#2f7584', '#6e4b97'];
  const EXTENT = 2.6; // the attractor's values lie roughly in [-EXTENT, EXTENT]
  const DRIFT_SPEED = 0.025; // how fast the constants change, per second
  const MAX_CELLS = 820000; // the buffer's cell count at most, so the per-frame pass stays cheap
  const POINTS_PER_CELL_SECOND = 0.45; // points drawn per second, per cell of the buffer
  const INK_PER_POINT = 0.11; // ink one point adds; 1 means the full ink colour
  const FADE_SECONDS = 5; // the ink falls to about a third in this time
  const MAX_DEPTH = 1.35; // the deepest the ink can look, in units of the full ink colour
  const LUT_STEPS = 64; // look-up steps per unit of ink
  const LUT_LIMIT = 24; // ink beyond this many units looks the same
  const HUE_STEPS = 512; // angle steps of the ink table
  const BLEND_WIDTH = 0.35; // the part of each ink's sector, at its edges, where it blends into the next

  // Add ?seed=<number> to the URL for a different starting point.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  const ground = rgb(BACKGROUND);
  // How strongly each ink absorbs each channel: one unit of ink over the ground gives the ink colour.
  const absorb = INKS.map(function (hex) {
    const ink = rgb(hex);
    return ink.map(function (value, channel) {
      return Math.log(ground[channel] / Math.max(value, 1));
    });
  });

  // Ink amount (in look-up steps) to channel value, one table per channel. The ink's look is
  // squeezed toward MAX_DEPTH, so the densest cores stay coloured instead of going black.
  const lutSize = LUT_LIMIT * LUT_STEPS + 1;
  const luts = ground.map(function (value) {
    const table = new Uint8ClampedArray(lutSize);
    for (let i = 0; i < lutSize; i++) {
      const depth = MAX_DEPTH * (1 - Math.exp(-(i / LUT_STEPS) / MAX_DEPTH));
      table[i] = Math.round(value * Math.exp(-depth));
    }
    return table;
  });
  const lutR = luts[0];
  const lutG = luts[1];
  const lutB = luts[2];
  const lutMax = lutSize - 1;
  const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

  // The walker's state, kept between frames.
  let x = random.range(-0.5, 0.5);
  let y = random.range(-0.5, 0.5);

  // The buffer: a square of cells over the figure, three ink amounts per cell (one per channel).
  let cells = 0; // cells along a side
  let ink = null;
  let image = null;
  let pixels = null; // the image's pixels, one 32-bit word each
  let surface = null; // a small canvas the image is put on, then drawn scaled onto the page
  let surfaceCtx = null;
  let square = null; // where the buffer lies on the page, in CSS pixels
  let pointCarry = 0; // the fraction of a point left over from the last frame

  // The constants of the map at a time, each drifting around a chaotic value.
  function constantsAt(time) {
    return {
      a: -1.4 + 0.1 * Math.sin(DRIFT_SPEED * time),
      b: 1.6 + 0.08 * Math.sin(DRIFT_SPEED * 0.7 * time + 1),
      c: 1.0 + 0.1 * Math.sin(DRIFT_SPEED * 0.5 * time + 2),
      d: 0.7 + 0.1 * Math.sin(DRIFT_SPEED * 0.9 * time + 3),
    };
  }

  // The ink at each angle around the centre: the five inks in turn, each blending smoothly into
  // the next, so the plumes change colour gradually instead of along straight lines.
  const hueTable = new Float32Array(HUE_STEPS * 3);
  const inkCount = INKS.length;
  for (let i = 0; i < HUE_STEPS; i++) {
    // Each ink fills the middle of its sector. Near a boundary it blends into the ink across it.
    const along = (i / HUE_STEPS) * inkCount;
    const sector = Math.floor(along);
    const boundary = along - sector < 0.5 ? sector : sector + 1;
    const v = Math.min(1, Math.max(0, (along - boundary) / BLEND_WIDTH + 0.5));
    const blend = v * v * (3 - 2 * v);
    const a = absorb[(boundary - 1 + inkCount) % inkCount];
    const b = absorb[boundary % inkCount];
    for (let channel = 0; channel < 3; channel++) {
      hueTable[i * 3 + channel] = (a[channel] + (b[channel] - a[channel]) * blend) * INK_PER_POINT;
    }
  }

  // Where a point's ink is in hueTable, from its angle around the centre.
  function hueAt(px, py) {
    const turn = (Math.atan2(py, px) + Math.PI) / (Math.PI * 2);
    return (Math.floor(turn * HUE_STEPS) % HUE_STEPS) * 3;
  }

  function setup(ctx, size) {
    Gallery.fillBackground(ctx, size, BACKGROUND);
    const side = Math.min(size.width, size.height);
    square = { left: (size.width - side) / 2, top: (size.height - side) / 2, side: side };
    cells = Math.max(16, Math.min(Math.round(side), Math.floor(Math.sqrt(MAX_CELLS))));
    ink = new Float32Array(cells * cells * 3);
    surface = document.createElement('canvas');
    surface.width = cells;
    surface.height = cells;
    surfaceCtx = surface.getContext('2d');
    image = surfaceCtx.createImageData(cells, cells);
    pixels = new Uint32Array(image.data.buffer);
    pointCarry = 0;
  }

  function draw(ctx, size, dt, time) {
    if (!ink) return;
    const k = constantsAt(time);
    const half = cells / 2;
    const toCell = half / EXTENT;

    // New points, as many per second as the buffer has cells times POINTS_PER_CELL_SECOND,
    // so the ink looks the same at every size and frame rate.
    pointCarry += POINTS_PER_CELL_SECOND * cells * cells * dt;
    const count = Math.floor(pointCarry);
    pointCarry -= count;
    for (let i = 0; i < count; i++) {
      const nextX = Math.sin(k.a * y) + k.c * Math.cos(k.a * x);
      const nextY = Math.sin(k.b * x) + k.d * Math.cos(k.b * y);
      x = nextX;
      y = nextY;
      const col = Math.floor(half + x * toCell);
      const row = Math.floor(half - y * toCell);
      if (col < 0 || row < 0 || col >= cells || row >= cells) continue;
      const hue = hueAt(x, y);
      const at = (row * cells + col) * 3;
      ink[at] += hueTable[hue];
      ink[at + 1] += hueTable[hue + 1];
      ink[at + 2] += hueTable[hue + 2];
    }

    // Fade the ink and turn it into colour in one pass.
    const keep = Math.exp(-dt / FADE_SECONDS);
    const total = cells * cells;
    for (let p = 0, at = 0; p < total; p++, at += 3) {
      const r = ink[at] * keep;
      const g = ink[at + 1] * keep;
      const b = ink[at + 2] * keep;
      ink[at] = r;
      ink[at + 1] = g;
      ink[at + 2] = b;
      const ri = Math.min(lutMax, (r * LUT_STEPS) | 0);
      const gi = Math.min(lutMax, (g * LUT_STEPS) | 0);
      const bi = Math.min(lutMax, (b * LUT_STEPS) | 0);
      pixels[p] = littleEndian
        ? (0xff000000 | (lutB[bi] << 16) | (lutG[gi] << 8) | lutR[ri]) >>> 0
        : ((lutR[ri] << 24) | (lutG[gi] << 16) | (lutB[bi] << 8) | 0xff) >>> 0;
    }
    surfaceCtx.putImageData(image, 0, 0);

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(surface, square.left, square.top, square.side, square.side);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
