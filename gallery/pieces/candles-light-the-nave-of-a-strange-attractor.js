// Candles Light the Nave of a Strange Attractor: a Svensson strange attractor drawn
// point by point, in neon on near-black, read as a cathedral lit by candles. A
// strange attractor is a rule that is simple to state but whose points never
// settle into a repeating pattern. The Svensson rule takes each point to the next
// with sines and cosines, and its points gather into a wide, lace-like shape. The
// shape is mirrored left to right, like the symmetry of a nave. A row of candle
// flames flickers along the bottom of the window. The rule's constants drift slowly.
//
// The nave is a long exposure. Every point adds light to a buffer of floating
// point numbers, one per pixel and colour channel, so the lace builds up slowly
// over a cycle of a quarter of an hour. The light fades with a half-life of
// minutes, fully back to the dark where the shape has moved on (a veil painted
// on the 8-bit canvas cannot fade the last levels and leaves a haze). The neon
// colour moves on to the next one every BAND_SECONDS, so the newest lace is
// drawn in a new colour over the fading old one. The figure is measured before
// it is drawn and fitted to the window at its true proportions. This frame's
// newest points glint on top.
(function () {
  'use strict';

  const DEFAULT_SEED = 7007;
  const DARK = [7, 8, 12];
  const NEON = ['#ff2e88', '#00f0ff', '#b6ff3b', '#9d4dff', '#ffb000', '#00ff9c'];
  const FLAME = '#ffb000';
  const POINTS_PER_SECOND = 420 * 60; // the rate the piece was tuned at: 420 points a frame at 60 Hz
  const STEPS_PER_POINT = 3; // rule steps that add light per drawn point, for a finer grain in the exposure
  const BURN_IN = 200; // steps taken before drawing, so the rule settles onto its shape
  const CYCLE = 900; // seconds of slow build before the piece fades and starts again
  const HALF_LIFE = 60; // seconds for the light of a point to fade to half
  const EXPOSURE = 1.2; // average light over the lace once it has settled; larger is brighter
  const BAND_SECONDS = 150; // seconds each neon colour lasts, long against the fade, so each one reads as neon
  const BLEND_SECONDS = 30; // seconds over which one colour turns into the next
  const GLINT_SIZE = 1.6; // side of each newest point's small square
  const GLINT_ALPHA = 0.3;
  const DRIFT_PERIOD = 600; // seconds for the constants to make one slow loop
  const BASE = { a: 1.4, b: 1.56, c: 1.4, d: -6.56 };
  const DRIFT = { a: 0.05, b: 0.05, c: 0.04, d: 0.1 };
  const FIT = 0.9; // share of the space above the candles the nave fills in its limiting direction
  const NAVE_BOTTOM = 0.86; // the nave stays above this share of the height, clear of the candles
  const CANDLE_COUNT = 11;
  const REFRESH_PER_SECOND = 8; // full repaints of the light buffer a second, a band of rows at a time
  const SHADES = 2048; // steps of the light-to-colour tables
  const MAX_LIGHT = 8; // light at the last step
  const SHADE_SCALE = SHADES / MAX_LIGHT;

  // Add ?seed=<number> to the URL for a different cathedral.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const candles = [];
  for (let i = 0; i < CANDLE_COUNT; i++) {
    candles.push({ u: (i + 0.5) / CANDLE_COUNT, phase: random.range(0, Math.PI * 2), rate: random.range(1.2, 2.4) });
  }

  const neonRgb = NEON.map(function (hex) {
    return Gallery.paletteRgb([hex, hex], 0);
  });

  // Light to channel value, one table per channel: the dark at 0, then towards full
  // brightness as 1 - exp(-light), the soft version of adding light until it clips.
  const shadeTables = DARK.map(function (dark) {
    const table = new Uint8Array(SHADES);
    for (let i = 0; i < SHADES; i++) table[i] = Math.round(dark + (255 - dark) * (1 - Math.exp(-i / SHADE_SCALE)));
    return table;
  });
  const darkColour = 0xff000000 | (DARK[2] << 16) | (DARK[1] << 8) | DARK[0];

  const pointTicker = Gallery.createTicker(60);

  // The newest points, as x, y pairs (the mirror is drawn from them), drawn as glints.
  const glints = new Float32Array((Math.ceil(POINTS_PER_SECOND * 0.1) + 1) * 2);

  let x = 0;
  let y = 0;
  let W = 0; // buffer size: one cell per CSS pixel
  let H = 0;
  let light = null; // light per pixel, three channels side by side
  let rowFrom = null; // the lit span of each row, so the dark is not repainted
  let rowTo = null;
  let rowTime = null; // when each row was last faded
  let layer = null; // the offscreen canvas the buffer is shown on
  let packed = null; // its pixels, one 32-bit colour each
  let nextRow = 0;
  let smooth = true; // whether the buffer is smoothed as it is stretched onto the canvas
  let scale = 1; // rule units to pixels, the same across and down
  let cx = 0;
  let cy = 0;
  let deposit = 1; // light added per point, so the lace settles at EXPOSURE whatever the window size

  // The constants at a time: each drifts slowly around its base value.
  function constantsAt(time) {
    const phase = (2 * Math.PI * time) / DRIFT_PERIOD;
    return {
      a: BASE.a + DRIFT.a * Math.sin(phase),
      b: BASE.b + DRIFT.b * Math.sin(phase * 0.8 + 1.1),
      c: BASE.c + DRIFT.c * Math.sin(phase * 1.2 + 2.3),
      d: BASE.d + DRIFT.d * Math.sin(phase * 0.6 + 0.5),
    };
  }

  // One step of the Svensson rule.
  function stepRule(k) {
    const nx = k.d * Math.sin(k.a * x) - Math.sin(k.b * y);
    y = k.c * Math.cos(k.a * x) + Math.cos(k.b * y);
    x = nx;
  }

  // The neon colour at a time: each lasts BAND_SECONDS and turns into the next over
  // the last BLEND_SECONDS of its band.
  function neonAt(time) {
    const band = Math.floor(time / BAND_SECONDS);
    const into = time - band * BAND_SECONDS;
    const from = neonRgb[band % NEON.length];
    const to = neonRgb[(band + 1) % NEON.length];
    const t = Math.max(0, (into - (BAND_SECONDS - BLEND_SECONDS)) / BLEND_SECONDS);
    const s = t * t * (3 - 2 * t);
    return Gallery.mix(from, to, s);
  }

  function quantile(sorted, q) {
    return sorted[Math.floor(q * (sorted.length - 1))];
  }

  // Fits the nave to the space above the candles, at its true proportions. The
  // constants drift, so the rule is sampled across the whole cycle and the frame
  // holds every shape the cycle passes through; the scale then stays fixed.
  function fitFigure() {
    const SAMPLES = 90;
    const STEPS = 600;
    const reach = new Float32Array(SAMPLES * STEPS);
    const ys = new Float32Array(SAMPLES * STEPS);
    let n = 0;
    for (let s = 0; s < SAMPLES; s++) {
      const k = constantsAt((CYCLE * s) / (SAMPLES - 1));
      for (let i = 0; i < STEPS + 50; i++) {
        stepRule(k);
        if (i >= 50) {
          reach[n] = Math.abs(x); // the shape is mirrored, so only the reach from the centre counts
          ys[n] = y;
          n++;
        }
      }
    }
    reach.sort();
    ys.sort();
    const across = quantile(reach, 0.999);
    const top = quantile(ys, 0.001);
    const bottom = quantile(ys, 0.999);
    const room = H * NAVE_BOTTOM;
    scale = FIT * Math.min(W / (2 * across), room / (bottom - top));
    cx = W / 2;
    cy = room / 2 - ((top + bottom) / 2) * scale;
    // About a third of the frame holds lace; spread the points of one fade time over it.
    const litArea = 0.35 * 2 * across * (bottom - top) * scale * scale;
    const fadeSeconds = HALF_LIFE / Math.LN2;
    deposit = (EXPOSURE * litArea) / (2 * STEPS_PER_POINT * POINTS_PER_SECOND * fadeSeconds);
  }

  function setup(ctx, size) {
    W = Math.max(1, Math.round(size.width));
    H = Math.max(1, Math.round(size.height));
    // At a whole-number pixel density each buffer cell covers whole screen pixels, so plain
    // scaling is exact (and far cheaper where the browser scales in software); smoothing is
    // kept for densities such as 1.25, where it hides uneven cells.
    const density = ctx.canvas.width / size.width;
    smooth = Math.abs(density - Math.round(density)) > 0.01;
    light = new Float32Array(W * H * 3);
    rowFrom = new Int32Array(H).fill(W);
    rowTo = new Int32Array(H);
    rowTime = new Float64Array(H);
    layer = Gallery.createPixelBuffer(W, H);
    packed = new Int32Array(layer.image.data.buffer);
    packed.fill(darkColour);
    layer.ctx.putImageData(layer.image, 0, 0);
    nextRow = 0;
    pointTicker.reset();
    x = random.range(-0.5, 0.5);
    y = random.range(-0.5, 0.5);
    fitFigure();
    x = random.range(-0.5, 0.5);
    y = random.range(-0.5, 0.5);
    const k = constantsAt(0);
    for (let i = 0; i < BURN_IN; i++) {
      stepRule(k);
    }
    Gallery.drawStretched(ctx, layer.canvas, size, smooth);
  }

  // Adds light of colour (r, g, b) to one pixel.
  function addLight(px, py, r, g, b) {
    const ix = px | 0;
    const iy = py | 0;
    if (ix < 0 || iy < 0 || ix >= W || iy >= H) return;
    const j = (iy * W + ix) * 3;
    light[j] += r;
    light[j + 1] += g;
    light[j + 2] += b;
    if (ix < rowFrom[iy]) rowFrom[iy] = ix;
    if (ix >= rowTo[iy]) rowTo[iy] = ix + 1;
  }

  // Fades the rows from `from` to `to` for the time since they were last faded,
  // and writes their colours.
  function repaintRows(from, to, time) {
    const last = SHADES - 1;
    const dark = 1 / SHADE_SCALE;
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
        let r = light[j];
        let g = light[j + 1];
        let b = light[j + 2];
        if (r === 0 && g === 0 && b === 0) continue; // dark, already painted
        r *= fade;
        g *= fade;
        b *= fade;
        // Below the first step of the tables a channel is dark again: zero it, so it stays exact.
        if (r < dark) r = 0;
        if (g < dark) g = 0;
        if (b < dark) b = 0;
        light[j] = r;
        light[j + 1] = g;
        light[j + 2] = b;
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

  // A row of candle flames along the bottom: a warm glow and a small bright core,
  // each flickering on its own rhythm. Drawn fresh each frame over the nave.
  function drawCandles(ctx, size, time) {
    const baseY = size.height * 0.94;
    ctx.fillStyle = FLAME;
    for (const c of candles) {
      const flicker = 0.7 + 0.3 * Math.sin(time * c.rate + c.phase) * Math.sin(time * c.rate * 0.37 + c.phase * 2);
      const fx = c.u * size.width;
      // The glow once built up under the old per-frame veil to about 0.6; it is set directly now.
      ctx.globalAlpha = 0.6 * flicker;
      ctx.beginPath();
      ctx.arc(fx, baseY - 8, 18 * flicker, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.85 * flicker;
      ctx.beginPath();
      ctx.ellipse(fx, baseY - 8, 2.2, 5.5 * flicker, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    const k = constantsAt(time);
    const colour = neonAt(time);
    const r = (colour[0] / 255) * deposit;
    const g = (colour[1] / 255) * deposit;
    const b = (colour[2] / 255) * deposit;
    const count = pointTicker.count(POINTS_PER_SECOND, dt);
    for (let n = 0; n < count; n++) {
      for (let s = 0; s < STEPS_PER_POINT; s++) {
        stepRule(k);
        // The point, and its mirror across the vertical centre line.
        addLight(cx + x * scale, cy + y * scale, r, g, b);
        addLight(cx - x * scale, cy + y * scale, r, g, b);
      }
      glints[n * 2] = x * scale;
      glints[n * 2 + 1] = cy + y * scale;
    }

    // A band of rows is faded and repainted each frame, so the whole buffer is
    // repainted REFRESH_PER_SECOND times a second whatever the refresh rate.
    const rows = Math.min(H, Math.max(1, Math.ceil(H * Math.min(1, dt * REFRESH_PER_SECOND))));
    const end = Math.min(H, nextRow + rows);
    repaintRows(nextRow, end, time);
    nextRow = end >= H ? 0 : end;

    Gallery.drawStretched(ctx, layer.canvas, size, smooth);

    // The newest points glint on top, adding light like the neon they are.
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = GLINT_ALPHA;
    ctx.fillStyle = 'rgb(' + Math.round(colour[0]) + ', ' + Math.round(colour[1]) + ', ' + Math.round(colour[2]) + ')';
    const half = GLINT_SIZE / 2;
    for (let n = 0; n < count; n++) {
      const sx = glints[n * 2];
      const sy = glints[n * 2 + 1] - half;
      ctx.fillRect(cx + sx - half, sy, GLINT_SIZE, GLINT_SIZE);
      ctx.fillRect(cx - sx - half, sy, GLINT_SIZE, GLINT_SIZE);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    drawCandles(ctx, size, time);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
