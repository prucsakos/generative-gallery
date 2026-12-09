// Snow Falls Through the Gold of the Pass: a Lorenz strange attractor drawn point by
// point, read as snow falling on a mountain pass, in muted greens and gold. A
// strange attractor is a rule that is simple to state but whose points never
// settle into a repeating pattern. The Lorenz rule moves a point through three
// dimensions, and its path loops around two lobes like a butterfly. The shape
// turns very slowly about its upright axis, and its points settle as flakes, in
// pale gold and green. Two ridges of dark green mountains fill the bottom of the
// window.
//
// The snow is a long exposure. Every flake adds snow to a buffer of floating
// point numbers, one per pixel, painted over the sky's colours through a table
// from snow depth to colour and cover, so the drift of snow builds up slowly over a cycle
// of a quarter of an hour. The snow melts with a half-life of a minute, fully
// back to the sky where the turning shape has moved on (a veil painted on the
// 8-bit canvas cannot fade the last levels and leaves a haze). The shape is
// measured before it is drawn and fitted, at its true proportions, to the sky
// above the mountains. This frame's newest flakes glint on top.
(function () {
  'use strict';

  const DEFAULT_SEED = 3232;
  const SKY_TOP = '#16281f';
  const SKY_BOTTOM = '#2c4332';
  const RIDGE_FAR = '#1f3a2b';
  const RIDGE_NEAR = '#132619';
  const FLAKES = ['#e6c86a', '#cfe0b8', '#b9d19a', '#f1dc9a'];
  const THIN_SNOW = [214, 214, 150]; // the colour of a light dusting: the flakes' colours mixed
  const DEEP_SNOW = [246, 238, 200]; // the colour where the snow lies deep
  const SIGMA = 10;
  const RHO = 28;
  const BETA = 8 / 3;
  const STEP = 0.004; // time step of the rule, small enough to stay smooth
  const SUBSTEPS = 3; // steps taken between drawn points
  const FLAKES_PER_SECOND = 120 * 60; // the rate the piece was tuned at: 120 flakes a frame at 60 Hz
  const CYCLE = 900; // seconds of slow build before the piece fades and starts again
  const HALF_LIFE = 60; // seconds for the snow of a flake to melt to half
  const SNOW = 0.65; // average snow depth over the shape once it has settled; larger is whiter
  const TURN_SPEED = 0.005; // radians per second the shape turns about its upright axis
  const BAND_LENGTH = 6000; // flakes per colour band
  const FLAKE_RADIUS = 1.1; // pixels
  const GLINT_ALPHA = 0.85;
  const SKY_FROM = 0.03; // the shape is fitted between these shares of the height,
  const SKY_TO = 0.86; // so its foot passes behind the far ridge as before
  const FIT = 0.9; // share of the window's width the shape may fill
  const REFRESH_PER_SECOND = 8; // full repaints of the snow buffer a second, a band of rows at a time
  const SHADES = 2048; // steps of the snow-depth-to-colour table
  const MAX_DEPTH = 8; // snow depth at the last step
  const SHADE_SCALE = SHADES / MAX_DEPTH;

  // Add ?seed=<number> to the URL for a different drift of snow.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, 3);

  // Snow depth to colour and cover: clear sky at 0, then a dusting that thickens towards
  // deep pale snow as 1 - exp(-depth). The buffer is painted over the sky's own colours,
  // row by row, so the canvas needs no gradient fill or see-through layer each frame.
  const snowCover = new Float32Array(SHADES);
  const snowColour = new Float32Array(SHADES * 3);
  for (let i = 0; i < SHADES; i++) {
    const cover = 1 - Math.exp(-i / SHADE_SCALE);
    snowCover[i] = cover;
    for (let c = 0; c < 3; c++) snowColour[i * 3 + c] = THIN_SNOW[c] + (DEEP_SNOW[c] - THIN_SNOW[c]) * cover;
  }
  const skyTop = Gallery.paletteRgb([SKY_TOP, SKY_TOP], 0);
  const skyBottom = Gallery.paletteRgb([SKY_BOTTOM, SKY_BOTTOM], 0);

  const flakeTicker = Gallery.createTicker(60);

  // The newest flakes, as x, y pairs, drawn as glints after the buffer.
  const glints = new Float32Array((Math.ceil(FLAKES_PER_SECOND * 0.1) + 1) * 2);

  // The rule's state: a point in three dimensions.
  let px = 1;
  let py = 1;
  let pz = 1;
  let plotted = 0;
  let W = 0; // buffer size: one cell per CSS pixel
  let H = 0;
  let snow = null; // snow depth per pixel
  let rowFrom = null; // the snowy span of each row, so clear sky is not repainted
  let rowTo = null;
  let rowTime = null; // when each row was last melted
  let layer = null; // the offscreen canvas the buffer is shown on
  let packed = null; // its pixels, one 32-bit colour each
  let nextRow = 0;
  let smooth = true; // whether the buffer is smoothed as it is stretched onto the canvas
  let scale = 1; // rule units to pixels, the same across and down
  let cx = 0;
  let top = 0; // where the top of the shape's height range lands
  let zTop = 48; // the shape's highest and lowest heights, in rule units
  let deposit = 1; // snow added per flake, so the shape settles at SNOW whatever the window size
  let farRidge = [];
  let nearRidge = [];
  let skyRgb = null; // the sky's colour on each row, three channels side by side
  let skyPacked = null; // and as one 32-bit colour, RGBA bytes in memory order

  // One small step of the Lorenz rule.
  function stepRule() {
    const dx = SIGMA * (py - px);
    const dy = px * (RHO - pz) - py;
    const dz = px * py - BETA * pz;
    px += dx * STEP;
    py += dy * STEP;
    pz += dz * STEP;
  }

  // The ridge lines: a row of heights across the window, from slow noise.
  function buildRidge(size, baseline, amplitude, scaleX, offset) {
    const points = [];
    for (let x = 0; x <= size.width + 8; x += 8) {
      points.push({ x: x, y: size.height * baseline - amplitude * noise(x * scaleX + offset, offset) });
    }
    return points;
  }

  function quantile(sorted, q) {
    return sorted[Math.floor(q * (sorted.length - 1))];
  }

  // Fits the shape to the sky. It turns about its upright axis, so its reach across
  // is measured at every angle; the scale then stays fixed for the whole cycle.
  function fitFigure() {
    const STEPS = 20000;
    const ANGLES = 8;
    const reach = new Float32Array(STEPS * ANGLES);
    const zs = new Float32Array(STEPS);
    for (let i = 0; i < STEPS; i++) {
      for (let s = 0; s < SUBSTEPS; s++) stepRule();
      for (let a = 0; a < ANGLES; a++) {
        const angle = (Math.PI * a) / ANGLES;
        reach[i * ANGLES + a] = Math.abs(px * Math.cos(angle) + py * Math.sin(angle));
      }
      zs[i] = pz;
    }
    reach.sort();
    zs.sort();
    const across = quantile(reach, 0.999);
    const low = quantile(zs, 0.001);
    zTop = quantile(zs, 0.999);
    const room = (SKY_TO - SKY_FROM) * H;
    scale = Math.min((FIT * W) / (2 * across), room / (zTop - low));
    cx = W / 2;
    top = SKY_FROM * H + (room - (zTop - low) * scale) / 2;
    // About a third of the frame holds snow; spread the flakes of one melt time over it.
    const snowyArea = 0.35 * 2 * across * (zTop - low) * scale * scale;
    const meltSeconds = HALF_LIFE / Math.LN2;
    deposit = (SNOW * snowyArea) / (4 * FLAKES_PER_SECOND * meltSeconds);
  }

  function setup(ctx, size) {
    W = Math.max(2, Math.round(size.width));
    H = Math.max(2, Math.round(size.height));
    // At a whole-number pixel density each buffer cell covers whole screen pixels, so plain
    // scaling is exact (and far cheaper where the browser scales in software); smoothing is
    // kept for densities such as 1.25, where it hides uneven cells.
    const density = ctx.canvas.width / size.width;
    smooth = Math.abs(density - Math.round(density)) > 0.01;
    snow = new Float32Array(W * H);
    rowFrom = new Int32Array(H).fill(W);
    rowTo = new Int32Array(H);
    rowTime = new Float64Array(H);
    layer = Gallery.createPixelBuffer(W, H);
    packed = new Int32Array(layer.image.data.buffer);
    // The sky: a gradient from top to bottom, as the canvas would draw it.
    skyRgb = new Float32Array(H * 3);
    skyPacked = new Int32Array(H);
    for (let row = 0; row < H; row++) {
      const t = (row + 0.5) / H;
      const colour = Gallery.mix(skyTop, skyBottom, t);
      skyRgb[row * 3] = colour[0];
      skyRgb[row * 3 + 1] = colour[1];
      skyRgb[row * 3 + 2] = colour[2];
      skyPacked[row] = 0xff000000 | (Math.round(colour[2]) << 16) | (Math.round(colour[1]) << 8) | Math.round(colour[0]);
      packed.fill(skyPacked[row], row * W, (row + 1) * W);
    }
    layer.ctx.putImageData(layer.image, 0, 0);
    nextRow = 0;
    flakeTicker.reset();
    px = 1;
    py = 1;
    pz = 1;
    for (let i = 0; i < 300; i++) stepRule();
    fitFigure();
    plotted = 0;
    farRidge = buildRidge(size, 0.86, size.height * 0.18, 0.004, 3);
    nearRidge = buildRidge(size, 0.95, size.height * 0.14, 0.006, 11);
    Gallery.drawStretched(ctx, layer.canvas, size, smooth);
  }

  // A flake's snow: added to a 2 by 2 block of pixels.
  function addSnow(x, y) {
    const ix = x | 0;
    const iy = y | 0;
    if (ix < 0 || iy < 0 || ix >= W - 1 || iy >= H - 1) return;
    const i = iy * W + ix;
    snow[i] += deposit;
    snow[i + 1] += deposit;
    snow[i + W] += deposit;
    snow[i + W + 1] += deposit;
    if (ix < rowFrom[iy]) rowFrom[iy] = ix;
    if (ix < rowFrom[iy + 1]) rowFrom[iy + 1] = ix;
    if (ix + 2 > rowTo[iy]) rowTo[iy] = ix + 2;
    if (ix + 2 > rowTo[iy + 1]) rowTo[iy + 1] = ix + 2;
  }

  // Melts the rows from `from` to `to` for the time since they were last melted,
  // and writes their colours.
  function repaintRows(from, to, time) {
    const last = SHADES - 1;
    const clear = 1 / SHADE_SCALE;
    for (let row = from; row < to; row++) {
      const fade = Math.pow(0.5, (time - rowTime[row]) / HALF_LIFE);
      rowTime[row] = time;
      const skyR = skyRgb[row * 3];
      const skyG = skyRgb[row * 3 + 1];
      const skyB = skyRgb[row * 3 + 2];
      const start = row * W;
      const end = start + rowTo[row];
      for (let i = start + rowFrom[row]; i < end; i++) {
        let v = snow[i];
        if (v === 0) continue; // clear sky, already painted
        v *= fade;
        if (v < clear) {
          // Below the first step of the table a pixel is clear sky again: zero it, so it stays exact.
          snow[i] = 0;
          packed[i] = skyPacked[row];
          continue;
        }
        snow[i] = v;
        let index = (v * SHADE_SCALE) | 0;
        if (index > last) index = last;
        const cover = snowCover[index];
        const r = skyR + (snowColour[index * 3] - skyR) * cover;
        const g = skyG + (snowColour[index * 3 + 1] - skyG) * cover;
        const b = skyB + (snowColour[index * 3 + 2] - skyB) * cover;
        packed[i] = 0xff000000 | ((b + 0.5) << 16) | ((g + 0.5) << 8) | (r + 0.5);
      }
    }
    layer.ctx.putImageData(layer.image, 0, 0, 0, from, W, to - from);
  }

  // A ridge of mountains, filled down to the bottom of the window.
  function drawRidge(ctx, size, points, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, size.height);
    for (const p of points) ctx.lineTo(p.x, p.y);
    ctx.lineTo(size.width, size.height);
    ctx.closePath();
    ctx.fill();
  }

  function draw(ctx, size, dt, time) {
    const angle = time * TURN_SPEED;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const count = flakeTicker.count(FLAKES_PER_SECOND, dt);
    const colour = FLAKES[Math.floor(plotted / BAND_LENGTH) % FLAKES.length];
    for (let n = 0; n < count; n++) {
      for (let s = 0; s < SUBSTEPS; s++) stepRule();
      // Turn the point about the upright axis, then drop its depth: the
      // horizontal reach is x and y mixed, and the height is z.
      const x = cx + (px * cos + py * sin) * scale;
      const y = top + (zTop - pz) * scale;
      glints[n * 2] = x;
      glints[n * 2 + 1] = y;
      addSnow(x, y);
      plotted++;
    }

    // A band of rows is melted and repainted each frame, so the whole buffer is
    // repainted REFRESH_PER_SECOND times a second whatever the refresh rate.
    const rows = Math.min(H, Math.max(1, Math.ceil(H * Math.min(1, dt * REFRESH_PER_SECOND))));
    const end = Math.min(H, nextRow + rows);
    repaintRows(nextRow, end, time);
    nextRow = end >= H ? 0 : end;

    Gallery.drawStretched(ctx, layer.canvas, size, smooth);

    // The newest flakes glint on top, in their band's colour, as one path.
    ctx.globalAlpha = GLINT_ALPHA;
    ctx.fillStyle = colour;
    ctx.beginPath();
    for (let n = 0; n < count; n++) {
      const x = glints[n * 2];
      const y = glints[n * 2 + 1];
      ctx.moveTo(x + FLAKE_RADIUS, y);
      ctx.arc(x, y, FLAKE_RADIUS, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.globalAlpha = 1;

    // The mountains stay in front, drawn over the flakes.
    drawRidge(ctx, size, farRidge, RIDGE_FAR);
    drawRidge(ctx, size, nearRidge, RIDGE_NEAR);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
