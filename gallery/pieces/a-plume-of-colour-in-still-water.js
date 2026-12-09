// A Plume of Colour in Still Water: a Clifford attractor drawn point by point,
// in pastel. Each point follows from the last through two sine-cosine
// formulas, so the sequence wanders without repeating. The colour depends on
// where each point lies around the centre, so the points gather into plumes,
// like ink released into still water.
//
// The ink is a long exposure. Every point adds a little ink to a buffer of
// floating point numbers, one per pixel and colour channel, and the buffer is
// shown as pigment on paper, the way multiply blending darkens: where plumes
// overlap the colours deepen. The ink fades with a half-life of minutes, so the
// image builds slowly over a cycle of a quarter of an hour, and fades fully back
// to paper where the plumes have moved on (an 8-bit canvas veil cannot do that:
// it leaves a grey stain). The constants drift slowly, so the plumes keep
// spreading. The figure is measured before it is drawn and fitted to the window.
// This frame's newest points glint on top, so the water never looks still.
(function () {
  'use strict';

  const DEFAULT_SEED = 5050;
  const BACKGROUND = '#f5f2ec';
  const PAPER = [245, 242, 236];
  const PALETTE = Gallery.palettes.pastel;
  const POINTS_PER_SECOND = 1500 * 60; // the rate the piece was tuned at: 1500 points a frame at 60 Hz
  const CYCLE = 900; // seconds of slow build before the piece fades and starts again
  const HALF_LIFE = 150; // seconds for the ink to fade to half
  const INK = 1.4; // average ink depth the figure settles at; larger is darker
  const INK_ALPHA = 0.58; // the strength of one point, as the alpha of a multiply-blended square
  const GLINT_SIZE = 1.6; // side of each newest point's small square
  const GLINT_ALPHA = 0.3;
  const DRIFT_SPEED = 0.008; // how fast the constants change, per second
  const FIT = 0.9; // share of the window the figure fills in its limiting direction
  const REFRESH_PER_SECOND = 8; // full repaints of the ink buffer a second, a band of rows at a time
  const SHADES = 2048; // steps of the ink-depth-to-colour tables
  const MAX_DEPTH = 8; // ink depth at the last step
  const SHADE_SCALE = SHADES / MAX_DEPTH;

  // Add ?seed=<number> to the URL for a different starting point.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // The walker's state, kept between frames.
  let x = random.range(-0.5, 0.5);
  let y = random.range(-0.5, 0.5);

  // The constants of the map at a time, each drifting around a chaotic value.
  function constantsAt(time) {
    return {
      a: -1.4 + 0.1 * Math.sin(DRIFT_SPEED * time),
      b: 1.6 + 0.08 * Math.sin(DRIFT_SPEED * 0.7 * time + 1),
      c: 1.0 + 0.1 * Math.sin(DRIFT_SPEED * 0.5 * time + 2),
      d: 0.7 + 0.1 * Math.sin(DRIFT_SPEED * 0.9 * time + 3),
    };
  }

  // Which palette colour a point has, from its angle around the centre.
  function colourIndexFor(px, py) {
    const turn = (Math.atan2(py, px) + Math.PI) / (Math.PI * 2);
    return Math.floor(turn * PALETTE.length) % PALETTE.length;
  }

  // How much each colour darkens each channel of the paper per point, as optical depth:
  // a multiply-blended point keeps 1 - alpha * (1 - colour) of the light, and depths add.
  const inkDepth = PALETTE.map(function (hex) {
    return Gallery.paletteRgb([hex, hex], 0).map(function (channel) {
      return -Math.log(1 - INK_ALPHA * (1 - channel / 255));
    });
  });

  // Ink depth to channel value, one table per channel: the paper times exp(-depth).
  const shadeTables = PAPER.map(function (paper) {
    const table = new Uint8Array(SHADES);
    for (let i = 0; i < SHADES; i++) table[i] = Math.round(paper * Math.exp(-i / SHADE_SCALE));
    return table;
  });

  const pointTicker = Gallery.createTicker(60);

  // The newest points, sorted into one list per colour, so the colour is set once per list.
  const maxPerFrame = Math.ceil(POINTS_PER_SECOND * 0.1) + 1;
  const batches = PALETTE.map(function () {
    return new Float32Array(maxPerFrame * 2);
  });
  const batchLengths = new Int32Array(PALETTE.length);

  let W = 0; // buffer size: one cell per CSS pixel
  let H = 0;
  let depth = null; // ink depth per pixel, three channels side by side
  let rowFrom = null; // the inked span of each row, so blank paper is not repainted
  let rowTo = null;
  let rowTime = null; // when each row was last faded
  let layer = null; // the offscreen canvas the buffer is shown on
  let packed = null; // its pixels, one 32-bit colour each (signed, so the values stay small integers)
  let nextRow = 0;
  let smooth = true; // whether the buffer is smoothed as it is stretched onto the canvas
  let scale = 1; // attractor units to pixels
  let offsetX = 0;
  let offsetY = 0;
  let deposit = 1; // ink added per point, so the figure settles at INK whatever the window size

  // The quantile of a sorted list.
  function quantile(sorted, q) {
    return sorted[Math.floor(q * (sorted.length - 1))];
  }

  // Fits the figure to the window. The constants drift, so the walk is sampled
  // across the whole cycle and the frame holds every shape the cycle passes
  // through; the scale then stays fixed and the long exposure never smears.
  function fitFigure() {
    const SAMPLES = 90;
    const STEPS = 600;
    const xs = new Float32Array(SAMPLES * STEPS);
    const ys = new Float32Array(SAMPLES * STEPS);
    let px = 0.1;
    let py = 0.1;
    let n = 0;
    for (let s = 0; s < SAMPLES; s++) {
      const k = constantsAt((CYCLE * s) / (SAMPLES - 1));
      for (let i = 0; i < STEPS + 50; i++) {
        const nextX = Math.sin(k.a * py) + k.c * Math.cos(k.a * px);
        const nextY = Math.sin(k.b * px) + k.d * Math.cos(k.b * py);
        px = nextX;
        py = nextY;
        if (i >= 50) {
          xs[n] = px;
          ys[n] = py;
          n++;
        }
      }
    }
    xs.sort();
    ys.sort();
    const left = quantile(xs, 0.001);
    const right = quantile(xs, 0.999);
    const bottom = quantile(ys, 0.001);
    const top = quantile(ys, 0.999);
    scale = FIT * Math.min(W / (right - left), H / (top - bottom));
    offsetX = W / 2 - ((left + right) / 2) * scale;
    offsetY = H / 2 + ((bottom + top) / 2) * scale; // y grows upwards in the attractor
    // About a third of the frame holds ink; spread the points of one fade time over it.
    const inkedArea = 0.35 * (right - left) * (top - bottom) * scale * scale;
    const fadeSeconds = HALF_LIFE / Math.LN2;
    deposit = (INK * inkedArea) / (POINTS_PER_SECOND * fadeSeconds);
  }

  function setup(ctx, size) {
    W = Math.max(1, Math.round(size.width));
    H = Math.max(1, Math.round(size.height));
    // At a whole-number pixel density each buffer cell covers whole screen pixels, so plain
    // scaling is exact (and far cheaper where the browser scales in software); smoothing is
    // kept for densities such as 1.25, where it hides uneven cells.
    const density = ctx.canvas.width / size.width;
    smooth = Math.abs(density - Math.round(density)) > 0.01;
    depth = new Float32Array(W * H * 3);
    rowFrom = new Int32Array(H).fill(W);
    rowTo = new Int32Array(H);
    rowTime = new Float64Array(H);
    layer = Gallery.createPixelBuffer(W, H);
    packed = new Int32Array(layer.image.data.buffer);
    packed.fill(packColour(0, 0, 0));
    layer.ctx.putImageData(layer.image, 0, 0);
    nextRow = 0;
    pointTicker.reset();
    fitFigure();
    Gallery.fillBackground(ctx, size, BACKGROUND);
  }

  // One pixel's colour, from its ink depth table indexes, as RGBA bytes in memory order.
  function packColour(ir, ig, ib) {
    return 0xff000000 | (shadeTables[2][ib] << 16) | (shadeTables[1][ig] << 8) | shadeTables[0][ir];
  }

  // Fades the rows from `from` to `to` for the time since they were last faded,
  // and writes their colours.
  function repaintRows(from, to, time) {
    const last = SHADES - 1;
    const bare = 1 / SHADE_SCALE;
    const reds = shadeTables[0];
    const greens = shadeTables[1];
    const blues = shadeTables[2];
    for (let row = from; row < to; row++) {
      const fade = Math.pow(0.5, (time - rowTime[row]) / HALF_LIFE);
      rowTime[row] = time;
      const start = row * W;
      const end = start + rowTo[row];
      for (let i = start + rowFrom[row]; i < end; i++) {
        const j = i * 3;
        let r = depth[j];
        let g = depth[j + 1];
        let b = depth[j + 2];
        if (r === 0 && g === 0 && b === 0) continue; // bare paper, already painted
        r *= fade;
        g *= fade;
        b *= fade;
        // Below the first step of the tables a channel is paper again: zero it, so it stays exact.
        if (r < bare) r = 0;
        if (g < bare) g = 0;
        if (b < bare) b = 0;
        depth[j] = r;
        depth[j + 1] = g;
        depth[j + 2] = b;
        let ir = (r * SHADE_SCALE) | 0;
        let ig = (g * SHADE_SCALE) | 0;
        let ib = (b * SHADE_SCALE) | 0;
        if (ir > last) ir = last;
        if (ig > last) ig = last;
        if (ib > last) ib = last;
        packed[i] = 0xff000000 | (blues[ib] << 16) | (greens[ig] << 8) | reds[ir];
      }
    }
    layer.ctx.putImageData(layer.image, 0, 0, 0, from, W, to - from);
  }

  function draw(ctx, size, dt, time) {
    const k = constantsAt(time);
    const count = pointTicker.count(POINTS_PER_SECOND, dt);

    batchLengths.fill(0);
    for (let n = 0; n < count; n++) {
      const nextX = Math.sin(k.a * y) + k.c * Math.cos(k.a * x);
      const nextY = Math.sin(k.b * x) + k.d * Math.cos(k.b * y);
      x = nextX;
      y = nextY;

      const sx = offsetX + x * scale;
      const sy = offsetY - y * scale;
      const c = colourIndexFor(x, y);
      const list = batches[c];
      list[batchLengths[c]++] = sx;
      list[batchLengths[c]++] = sy;

      const ix = sx | 0;
      const iy = sy | 0;
      if (ix < 0 || iy < 0 || ix >= W || iy >= H) continue;
      const i = iy * W + ix;
      const ink = inkDepth[c];
      depth[i * 3] += ink[0] * deposit;
      depth[i * 3 + 1] += ink[1] * deposit;
      depth[i * 3 + 2] += ink[2] * deposit;
      if (ix < rowFrom[iy]) rowFrom[iy] = ix;
      if (ix >= rowTo[iy]) rowTo[iy] = ix + 1;
    }

    // A band of rows is faded and repainted each frame, so the whole buffer is
    // repainted REFRESH_PER_SECOND times a second whatever the refresh rate.
    const rows = Math.min(H, Math.max(1, Math.ceil(H * Math.min(1, dt * REFRESH_PER_SECOND))));
    const end = Math.min(H, nextRow + rows);
    repaintRows(nextRow, end, time);
    nextRow = end >= H ? 0 : end;

    ctx.globalCompositeOperation = 'source-over';
    Gallery.drawStretched(ctx, layer.canvas, size, smooth);

    // The newest points glint on top, multiply-blended like ink. Each colour's glints are one
    // path filled once: a multiply blend on a graphics card reads back what lies beneath every
    // separate fill, so thousands of single squares ran at 15 frames a second at 2560x1440.
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = GLINT_ALPHA;
    const half = GLINT_SIZE / 2;
    for (let c = 0; c < PALETTE.length; c++) {
      const list = batches[c];
      if (batchLengths[c] === 0) continue;
      ctx.fillStyle = PALETTE[c];
      ctx.beginPath();
      for (let n = 0; n < batchLengths[c]; n += 2) {
        ctx.rect(list[n] - half, list[n + 1] - half, GLINT_SIZE, GLINT_SIZE);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
