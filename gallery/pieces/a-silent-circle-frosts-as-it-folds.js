// A Silent Circle Frosts as It Folds: two techniques from the gallery, joined.
// From "The Old Sky Folds Its Silent Circle", differential growth: a closed line
// that grows and folds as its points push apart. From "A Hopalong Frost Forgets
// Its Pattern", a Hopalong attractor drawn as grey frost marks. Here every point
// of the growing line keeps its own Hopalong state, and each step adds a frost
// mark around that point, so frost crystals bloom along the outline as it folds.
// The attractor's constants follow the line's centre, so the crystals change
// shape as the line grows. Neither technique does this alone.
//
// The line grows slowly, over a cycle of a quarter of an hour: the number of points
// it may have rises with the square root of time, so its area grows at a steady
// pace until it spans most of the window's shorter side, and its frost is left
// behind as it grows. It is kept centred, since it drifts as it grows. The frost is a long
// exposure in a buffer of floating point numbers, one per pixel, that thaws with
// a half-life of HALF_LIFE seconds fully back to paper (a veil painted on the
// 8-bit canvas cannot fade the last levels and leaves a grey stain). The line's
// own trail is kept on a canvas of its own with the old quick veil, and lifted by
// one level at a time so that it too fades fully; only the part of it the line
// has reached is veiled. Each crystal starts again every CRYSTAL_STEPS steps, since
// a Hopalong walk spreads outwards without end over a long cycle.
(function () {
  'use strict';

  const DEFAULT_SEED = 3131;
  const PAPER = [236, 238, 237];
  const FROST = [30, 34, 36];
  const INK = 'rgba(38, 38, 38, 0.9)';
  const TRAIL_VEIL = 'rgba(255, 255, 255, 0.02)'; // laid at 60 Hz, so the line's trail fades as it always did
  const TRAIL_LIFT = 'rgb(1, 1, 1)'; // added LIFTS_PER_SECOND times a second, so the trail's last levels fade too
  const LIFTS_PER_SECOND = 4;
  const START_COUNT = 24;
  const STEPS_PER_SECOND = 120; // fixed steps of the line, the rate it was tuned at (two a frame at 60 Hz)
  const CYCLE = 840; // seconds of slow growth before the piece fades out and begins again
  const GROWN = 0.86; // the line stops growing when it spans this share of the shorter side
  const GROW_SECONDS = 720; // seconds for the line's allowance of points to reach FULL_POINTS
  const FULL_POINTS = 520;
  const CENTRING = 0.2; // share per second by which the line is drawn back to the window's centre
  const CRYSTAL_RADIUS = 0.035; // how far a point's frost reaches, as a fraction of the shorter side
  const MARKS_PER_SECOND = 60; // marks each point adds a second (one a frame at 60 Hz)
  const MARK_DEPTH = 0.22; // frost depth one mark adds to its pixel
  const CRYSTAL_STEPS = 5400; // Hopalong steps before a point's crystal starts again (90 s, the old cycle):
  // a Hopalong walk spreads outwards without end, so this keeps the crystals the size they always were
  const HALF_LIFE = 45; // seconds for frost to thaw to half
  const REFRESH_PER_SECOND = 8; // full repaints of the frost buffer a second, a band of rows at a time
  const SHADES = 2048; // steps of the frost-depth-to-grey table
  const MAX_DEPTH = 8; // frost depth at the last step
  const SHADE_SCALE = SHADES / MAX_DEPTH;

  // Add ?seed=<number> to the URL for a different fold.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // The loop reads maxPoints live, so raising it lets the line grow.
  const loopOptions = {
    startRadius: 0.04,
    edgeRest: 0.012,
    edgeSplit: 0.018,
    repelRange: 0.03,
    repelPush: 0.9,
    spring: 2.2,
    growth: 0.00004,
    damping: 0.92,
    maxPoints: START_COUNT,
  };
  const loop = Gallery.createGrowingLoop(loopOptions);

  // Frost depth to colour: paper at 0, then towards the frost grey as 1 - exp(-depth).
  // RGBA bytes in memory order.
  const shades = new Int32Array(SHADES);
  for (let i = 0; i < SHADES; i++) {
    const cover = 1 - Math.exp(-i / SHADE_SCALE);
    const r = Math.round(PAPER[0] + (FROST[0] - PAPER[0]) * cover);
    const g = Math.round(PAPER[1] + (FROST[1] - PAPER[1]) * cover);
    const b = Math.round(PAPER[2] + (FROST[2] - PAPER[2]) * cover);
    shades[i] = 0xff000000 | (b << 16) | (g << 8) | r;
  }

  const stepTicker = Gallery.createTicker(STEPS_PER_SECOND);
  const markTicker = Gallery.createTicker(60);
  const veilTicker = Gallery.createTicker(60);
  const liftTicker = Gallery.createTicker(LIFTS_PER_SECOND);

  // Each loop point's own Hopalong state, grown as the loop grows.
  let hop = [];
  let short = 1;
  let grown = false;
  let W = 0; // frost buffer size: one cell per CSS pixel
  let H = 0;
  let frost = null; // frost depth per pixel
  let rowFrom = null; // the frosted span of each row, so bare paper is not repainted
  let rowTo = null;
  let rowTime = null; // when each row was last thawed
  let layer = null; // the offscreen canvas the frost buffer is shown on
  let packed = null; // its pixels, one 32-bit colour each
  let nextRow = 0;
  let smooth = true; // whether the buffer is smoothed as it is stretched onto the canvas
  let trail = null; // the line's trail: white paper with the line on it, laid over the frost by multiplying
  let trailDensity = 1; // trail canvas pixels per CSS pixel
  let trailBox = null; // the part of the window the line has reached, in CSS pixels; the rest of the trail is blank

  function setup(ctx, size) {
    W = Math.max(1, Math.round(size.width));
    H = Math.max(1, Math.round(size.height));
    // At a whole-number pixel density each buffer cell covers whole screen pixels, so plain
    // scaling is exact (and far cheaper where the browser scales in software); smoothing is
    // kept for densities such as 1.25, where it hides uneven cells.
    const density = ctx.canvas.width / size.width;
    smooth = Math.abs(density - Math.round(density)) > 0.01;
    short = Math.min(size.width, size.height);
    frost = new Float32Array(W * H);
    rowFrom = new Int32Array(H).fill(W);
    rowTo = new Int32Array(H);
    rowTime = new Float64Array(H);
    layer = Gallery.createPixelBuffer(W, H);
    packed = new Int32Array(layer.image.data.buffer);
    packed.fill(shades[0]);
    layer.ctx.putImageData(layer.image, 0, 0);
    nextRow = 0;
    // The trail canvas has the main canvas's pixels, so the line stays sharp.
    trail = document.createElement('canvas');
    trail.width = ctx.canvas.width;
    trail.height = ctx.canvas.height;
    const trailCtx = trail.getContext('2d');
    trailCtx.setTransform(density, 0, 0, density, 0, 0);
    Gallery.fillBackground(trailCtx, size, '#ffffff');
    trailDensity = density;
    trailBox = { left: size.width / 2, top: size.height / 2, right: size.width / 2, bottom: size.height / 2 };

    loopOptions.maxPoints = START_COUNT;
    grown = false;
    loop.reset(size, START_COUNT);
    hop = [];
    for (let i = 0; i < START_COUNT; i++) {
      hop.push(newCrystal());
    }
    stepTicker.reset();
    markTicker.reset();
    veilTicker.reset();
    liftTicker.reset();
    Gallery.drawStretched(ctx, layer.canvas, size, smooth);
  }

  // A point's Hopalong state, from a small random start, at a random age so the
  // crystals do not all start again at once.
  function newCrystal() {
    return { x: random.range(-0.5, 0.5), y: random.range(-0.5, 0.5), age: Math.floor(random.range(0, CRYSTAL_STEPS)) };
  }

  // One Hopalong step for a state, with constants a, b, c.
  function stepHopalong(s, k) {
    const nx = s.y - Math.sign(s.x) * Math.sqrt(Math.abs(k.b * s.x - k.c));
    s.y = k.a - s.x;
    s.x = nx;
  }

  // The constants follow the centre of the line, so the crystals shift as it grows.
  function constantsFrom(points) {
    let cx = 0;
    let cy = 0;
    for (const p of points) {
      cx += p.x;
      cy += p.y;
    }
    cx /= points.length;
    cy /= points.length;
    const nx = (cx / short) * 2;
    const ny = (cy / short) * 2;
    return { a: 2 + 0.4 * Math.sin(nx), b: 1 + 0.3 * Math.cos(ny), c: 1 + 0.3 * Math.sin(nx + ny) };
  }

  // Widens the trail's box to hold the line and its fur, rounded out to whole trail pixels.
  function growTrailBox(points, size) {
    const MARGIN = 40;
    for (const p of points) {
      if (p.x - MARGIN < trailBox.left) trailBox.left = Math.max(0, Math.floor(p.x - MARGIN));
      if (p.y - MARGIN < trailBox.top) trailBox.top = Math.max(0, Math.floor(p.y - MARGIN));
      if (p.x + MARGIN > trailBox.right) trailBox.right = Math.min(size.width, Math.ceil(p.x + MARGIN));
      if (p.y + MARGIN > trailBox.bottom) trailBox.bottom = Math.min(size.height, Math.ceil(p.y + MARGIN));
    }
  }

  // The line's widest span, across or down, in pixels.
  function spanOf(points) {
    let left = Infinity;
    let right = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    for (const p of points) {
      if (p.x < left) left = p.x;
      if (p.x > right) right = p.x;
      if (p.y < top) top = p.y;
      if (p.y > bottom) bottom = p.y;
    }
    return Math.max(right - left, bottom - top);
  }

  // Thaws the rows from `from` to `to` for the time since they were last thawed,
  // and writes their colours.
  function repaintRows(from, to, time) {
    const last = SHADES - 1;
    const bare = 1 / SHADE_SCALE;
    for (let row = from; row < to; row++) {
      const fade = Math.pow(0.5, (time - rowTime[row]) / HALF_LIFE);
      rowTime[row] = time;
      const start = row * W;
      const end = start + rowTo[row];
      for (let i = start + rowFrom[row]; i < end; i++) {
        let v = frost[i];
        if (v === 0) continue; // bare paper, already painted
        v *= fade;
        // Below the first step of the table a pixel is paper again: zero it, so it stays exact.
        if (v < bare) v = 0;
        frost[i] = v;
        let index = (v * SHADE_SCALE) | 0;
        if (index > last) index = last;
        packed[i] = shades[index];
      }
    }
    layer.ctx.putImageData(layer.image, 0, 0, 0, from, W, to - from);
  }

  function draw(ctx, size, dt, time) {
    // The line may gain points, its area growing steadily, until it spans GROWN of the shorter side.
    if (!grown) {
      const share = Math.sqrt(Math.min(1, time / GROW_SECONDS));
      loopOptions.maxPoints = START_COUNT + Math.floor((FULL_POINTS - START_COUNT) * share);
      grown = spanOf(loop.points) >= GROWN * short;
    }

    // Fixed steps at the tuned rate. Each point remembers where it was before the
    // last step, so the line is drawn between the two and moves smoothly at any refresh rate.
    const steps = Math.min(stepTicker.ticks(dt), 8);
    for (let s = 0; s < steps; s++) {
      for (const p of loop.points) {
        p.lastX = p.x;
        p.lastY = p.y;
      }
      loop.step();
    }
    const t = stepTicker.fraction();

    // The line wanders as it grows. Moving all of it at once changes none of its forces,
    // so it is drawn gently back to the centre of the window.
    let sumX = 0;
    let sumY = 0;
    for (const p of loop.points) {
      sumX += p.x;
      sumY += p.y;
    }
    const pull = Math.min(1, dt * CENTRING);
    const shiftX = (size.width / 2 - sumX / loop.points.length) * pull;
    const shiftY = (size.height / 2 - sumY / loop.points.length) * pull;
    for (const p of loop.points) {
      p.x += shiftX;
      p.y += shiftY;
      if (p.lastX !== undefined) {
        p.lastX += shiftX;
        p.lastY += shiftY;
      }
    }

    const points = loop.points;
    while (hop.length < points.length) {
      hop.push(newCrystal());
    }

    // Each point adds frost marks around itself, from its own Hopalong state.
    const k = constantsFrom(points);
    const reach = CRYSTAL_RADIUS * short * 0.2;
    const marks = markTicker.count(MARKS_PER_SECOND, dt);
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const s = hop[i];
      for (let m = 0; m < marks; m++) {
        if (++s.age > CRYSTAL_STEPS) {
          s.x = random.range(-0.5, 0.5);
          s.y = random.range(-0.5, 0.5);
          s.age = 0;
        }
        stepHopalong(s, k);
        const ix = (p.x + s.x * reach) | 0;
        const iy = (p.y + s.y * reach) | 0;
        if (ix < 0 || iy < 0 || ix >= W || iy >= H) continue;
        frost[iy * W + ix] += MARK_DEPTH;
        if (ix < rowFrom[iy]) rowFrom[iy] = ix;
        if (ix >= rowTo[iy]) rowTo[iy] = ix + 1;
      }
    }

    // A band of rows is thawed and repainted each frame, so the whole buffer is
    // repainted REFRESH_PER_SECOND times a second whatever the refresh rate.
    const rows = Math.min(H, Math.max(1, Math.ceil(H * Math.min(1, dt * REFRESH_PER_SECOND))));
    const end = Math.min(H, nextRow + rows);
    repaintRows(nextRow, end, time);
    nextRow = end >= H ? 0 : end;
    Gallery.drawStretched(ctx, layer.canvas, size, smooth);

    // The line's trail: the old veil on a 60 Hz clock, the lift that clears its last levels,
    // then this frame's line, its alpha scaled so the trail builds at the same pace at any rate.
    // Only the box the line has reached is touched, which saves most of the window early on.
    const trailCtx = trail.getContext('2d');
    growTrailBox(points, size);
    const boxW = trailBox.right - trailBox.left;
    const boxH = trailBox.bottom - trailBox.top;
    trailCtx.fillStyle = TRAIL_VEIL;
    for (let n = veilTicker.ticks(dt); n > 0; n--) trailCtx.fillRect(trailBox.left, trailBox.top, boxW, boxH);
    const lifts = liftTicker.ticks(dt);
    if (lifts > 0) {
      trailCtx.globalCompositeOperation = 'lighter';
      trailCtx.fillStyle = TRAIL_LIFT;
      for (let n = lifts; n > 0; n--) trailCtx.fillRect(trailBox.left, trailBox.top, boxW, boxH);
      trailCtx.globalCompositeOperation = 'source-over';
    }
    trailCtx.globalAlpha = Math.min(1, dt * 60);
    trailCtx.lineJoin = 'round';
    trailCtx.strokeStyle = INK;
    trailCtx.lineWidth = 1.1;
    trailCtx.beginPath();
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const fromX = p.lastX === undefined ? p.x : p.lastX;
      const fromY = p.lastY === undefined ? p.y : p.lastY;
      const x = fromX + (p.x - fromX) * t;
      const y = fromY + (p.y - fromY) * t;
      if (i === 0) {
        trailCtx.moveTo(x, y);
      } else {
        trailCtx.lineTo(x, y);
      }
    }
    trailCtx.closePath();
    trailCtx.stroke();
    trailCtx.globalAlpha = 1;

    ctx.globalCompositeOperation = 'multiply';
    const d = trailDensity;
    ctx.drawImage(trail, trailBox.left * d, trailBox.top * d, boxW * d, boxH * d, trailBox.left, trailBox.top, boxW, boxH);
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE, // seconds before the piece fades out and starts again
    setup: setup,
    draw: draw,
  });
})();
