// A Thousand Wings in a Strange Current: a Clifford attractor, drawn point
// by point. Each point is the previous one passed through two sine-cosine
// formulas, so the sequence wanders without repeating, and the points gather
// into bands, like a flock turning over the same ground. The attractor's
// constants drift slowly, so the flock never settles into one shape.
//
// The flock is a long exposure. Every point adds light to a buffer of floating
// point numbers, one per pixel, shown through a table from light to colour, so
// the bands build up slowly over a cycle of a quarter of an hour and the light
// fades with a half-life of minutes, fully back to the dark ground where the
// flock has moved on (a veil painted on the 8-bit canvas cannot fade the last
// levels and leaves a haze). The figure is measured before it is drawn and
// fitted to the window. This frame's newest points glint on top, so the flock
// is always moving.
(function () {
  'use strict';

  const DEFAULT_SEED = 8800;
  const GROUND = [14, 15, 17];
  const INK = '#e9e7e1';
  const LIGHT = [233, 231, 225];
  const POINTS_PER_SECOND = 3000 * 60; // the rate the piece was tuned at: 3000 points a frame at 60 Hz
  const CYCLE = 900; // seconds of slow build before the piece fades and starts again
  const HALF_LIFE = 120; // seconds for the light of a point to fade to half
  const EXPOSURE = 1.1; // average light over the figure once it has settled; larger is brighter
  const GLINT_ALPHA = 0.35;
  const DRIFT_SPEED = 0.01; // how fast the constants change, per second
  const FIT = 0.9; // share of the window the figure fills in its limiting direction
  const REFRESH_PER_SECOND = 8; // full repaints of the light buffer a second, a band of rows at a time
  const SHADES = 2048; // steps of the light-to-colour table
  const MAX_LIGHT = 8; // light at the last step
  const SHADE_SCALE = SHADES / MAX_LIGHT;

  // Add ?seed=<number> to the URL for a different starting point.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // The walker's state and the starting point are kept between frames.
  let x = random.range(-0.5, 0.5);
  let y = random.range(-0.5, 0.5);

  // The constants of the map at a time. Each one drifts around a value
  // inside the chaotic range.
  function constantsAt(time) {
    return {
      a: -1.4 + 0.1 * Math.sin(DRIFT_SPEED * time),
      b: 1.6 + 0.08 * Math.sin(DRIFT_SPEED * 0.7 * time + 1),
      c: 1.0 + 0.1 * Math.sin(DRIFT_SPEED * 0.5 * time + 2),
      d: 0.7 + 0.1 * Math.sin(DRIFT_SPEED * 0.9 * time + 3),
    };
  }

  // Light to colour: the ground at 0, then towards the ink as 1 - exp(-light), so the
  // densest bands shine without a hard edge. RGBA bytes in memory order.
  const shades = new Int32Array(SHADES);
  for (let i = 0; i < SHADES; i++) {
    const glow = 1 - Math.exp(-i / SHADE_SCALE);
    const r = Math.round(GROUND[0] + (LIGHT[0] - GROUND[0]) * glow);
    const g = Math.round(GROUND[1] + (LIGHT[1] - GROUND[1]) * glow);
    const b = Math.round(GROUND[2] + (LIGHT[2] - GROUND[2]) * glow);
    shades[i] = 0xff000000 | (b << 16) | (g << 8) | r;
  }

  const pointTicker = Gallery.createTicker(60);

  // The newest points, as x, y pairs, drawn as glints after the buffer.
  const glints = new Float32Array((Math.ceil(POINTS_PER_SECOND * 0.1) + 1) * 2);

  let W = 0; // buffer size: one cell per CSS pixel
  let H = 0;
  let light = null; // light per pixel
  let rowFrom = null; // the lit span of each row, so dark ground is not repainted
  let rowTo = null;
  let rowTime = null; // when each row was last faded
  let layer = null; // the offscreen canvas the buffer is shown on
  let packed = null; // its pixels, one 32-bit colour each
  let nextRow = 0;
  let smooth = true; // whether the buffer is smoothed as it is stretched onto the canvas
  let scale = 1; // attractor units to pixels
  let offsetX = 0;
  let offsetY = 0;
  let deposit = 1; // light added per point, so the figure settles at EXPOSURE whatever the window size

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
    // About a third of the frame holds the flock; spread the points of one fade time over it.
    const litArea = 0.35 * (right - left) * (top - bottom) * scale * scale;
    const fadeSeconds = HALF_LIFE / Math.LN2;
    deposit = (EXPOSURE * litArea) / (POINTS_PER_SECOND * fadeSeconds);
  }

  function setup(ctx, size) {
    W = Math.max(1, Math.round(size.width));
    H = Math.max(1, Math.round(size.height));
    // At a whole-number pixel density each buffer cell covers whole screen pixels, so plain
    // scaling is exact (and far cheaper where the browser scales in software); smoothing is
    // kept for densities such as 1.25, where it hides uneven cells.
    const density = ctx.canvas.width / size.width;
    smooth = Math.abs(density - Math.round(density)) > 0.01;
    light = new Float32Array(W * H);
    rowFrom = new Int32Array(H).fill(W);
    rowTo = new Int32Array(H);
    rowTime = new Float64Array(H);
    layer = Gallery.createPixelBuffer(W, H);
    packed = new Int32Array(layer.image.data.buffer);
    packed.fill(shades[0]);
    layer.ctx.putImageData(layer.image, 0, 0);
    nextRow = 0;
    pointTicker.reset();
    fitFigure();
    Gallery.drawStretched(ctx, layer.canvas, size, smooth);
  }

  // Fades the rows from `from` to `to` for the time since they were last faded,
  // and writes their colours.
  function repaintRows(from, to, time) {
    const last = SHADES - 1;
    const dark = 1 / SHADE_SCALE;
    for (let row = from; row < to; row++) {
      const fade = Math.pow(0.5, (time - rowTime[row]) / HALF_LIFE);
      rowTime[row] = time;
      const start = row * W;
      const end = start + rowTo[row];
      for (let i = start + rowFrom[row]; i < end; i++) {
        let v = light[i];
        if (v === 0) continue; // dark ground, already painted
        v *= fade;
        // Below the first step of the table a pixel is ground again: zero it, so it stays exact.
        if (v < dark) v = 0;
        light[i] = v;
        let index = (v * SHADE_SCALE) | 0;
        if (index > last) index = last;
        packed[i] = shades[index];
      }
    }
    layer.ctx.putImageData(layer.image, 0, 0, 0, from, W, to - from);
  }

  function draw(ctx, size, dt, time) {
    const k = constantsAt(time);
    const count = pointTicker.count(POINTS_PER_SECOND, dt);
    for (let n = 0; n < count; n++) {
      const nextX = Math.sin(k.a * y) + k.c * Math.cos(k.a * x);
      const nextY = Math.sin(k.b * x) + k.d * Math.cos(k.b * y);
      x = nextX;
      y = nextY;
      const sx = offsetX + x * scale;
      const sy = offsetY - y * scale;
      glints[n * 2] = sx;
      glints[n * 2 + 1] = sy;
      const ix = sx | 0;
      const iy = sy | 0;
      if (ix < 0 || iy < 0 || ix >= W || iy >= H) continue;
      light[iy * W + ix] += deposit;
      if (ix < rowFrom[iy]) rowFrom[iy] = ix;
      if (ix >= rowTo[iy]) rowTo[iy] = ix + 1;
    }

    // A band of rows is faded and repainted each frame, so the whole buffer is
    // repainted REFRESH_PER_SECOND times a second whatever the refresh rate.
    const rows = Math.min(H, Math.max(1, Math.ceil(H * Math.min(1, dt * REFRESH_PER_SECOND))));
    const end = Math.min(H, nextRow + rows);
    repaintRows(nextRow, end, time);
    nextRow = end >= H ? 0 : end;

    Gallery.drawStretched(ctx, layer.canvas, size, smooth);

    // The newest points glint on top.
    ctx.fillStyle = INK;
    ctx.globalAlpha = GLINT_ALPHA;
    for (let n = 0; n < count; n++) {
      ctx.fillRect(glints[n * 2], glints[n * 2 + 1], 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
