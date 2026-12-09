// A Hopalong Frost Forgets Its Pattern: a Hopalong attractor drawn point by
// point, in the monochrome of frost on a window. The Hopalong rule takes each
// point to the next with a square root and a sign, which gives the feathered,
// crystalline spread of frost. Its points are laid as tiny grey marks, and the
// constants drift slowly, so the frost keeps forming and melting.
//
// It never restarts. The marks go into a buffer of floating point numbers, one
// per pixel, that fades exponentially with a half-life of HALF_LIFE seconds and
// is shown through a table from frost depth to grey. A faded pixel is exactly
// paper again, so new marks keep appearing while old ones thaw away for good (a
// veil painted on the 8-bit canvas cannot fade the last levels, so the paper
// used to turn grey and the image stalled). A Hopalong walk spreads slowly
// outwards without end, so several walkers each start again near the centre
// after ORBIT_LENGTH steps, at staggered times, and the frost stays in frame.
// The walkers step at a fixed rate, so the frost spreads at the same pace in any
// window; a small window lays a mark on only a share of the steps.
// The figure they make is measured before it is drawn and fitted to the window.
(function () {
  'use strict';

  const DEFAULT_SEED = 6464;
  const PAPER = [236, 238, 237];
  const FROST = [30, 34, 36];
  const MARK_DEPTH = 0.55; // frost depth one mark adds to each of its four pixels
  const INK = 0.3; // average frost depth over the figure once it has settled
  const HALF_LIFE = 25; // seconds for a mark to thaw to half
  const WALKERS = 8;
  const ORBIT_LENGTH = 20000; // steps before a walker starts again near the centre
  const STEPS_PER_SECOND = 3200; // walker steps a second, shared by all walkers: an orbit takes about 50 s
  const TRIAL_STEPS = 400; // unseen steps that test a new start
  const TRAPPED_REACH = 3; // a start that stays this close to the centre is caught in a loop
  const DRIFT_PERIOD = 120; // seconds for the constants to make one slow loop
  const BASE = { a: 2.0, b: 1.0, c: 1.0 };
  const DRIFT = { a: 0.06, b: 0.04, c: 0.05 };
  const FIT = 0.9; // share of the window the frost fills in its limiting direction
  const REFRESH_PER_SECOND = 10; // full repaints of the frost buffer a second, a band of rows at a time
  const SHADES = 2048; // steps of the frost-depth-to-grey table
  const MAX_DEPTH = 8; // frost depth at the last step
  const SHADE_SCALE = SHADES / MAX_DEPTH;

  // Add ?seed=<number> to the URL for a different frost.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // Frost depth to colour: paper at depth 0, then towards the frost grey as 1 - exp(-depth),
  // so a lone mark is a light grey speck and overlapping marks deepen without a hard edge.
  // Each entry is RGBA bytes in memory order.
  const shades = new Int32Array(SHADES);
  for (let i = 0; i < SHADES; i++) {
    const cover = 1 - Math.exp(-i / SHADE_SCALE);
    const r = Math.round(PAPER[0] + (FROST[0] - PAPER[0]) * cover);
    const g = Math.round(PAPER[1] + (FROST[1] - PAPER[1]) * cover);
    const b = Math.round(PAPER[2] + (FROST[2] - PAPER[2]) * cover);
    shades[i] = 0xff000000 | (b << 16) | (g << 8) | r;
  }

  const stepTicker = Gallery.createTicker(60);
  const walkers = [];

  let W = 0; // buffer size: one cell per CSS pixel
  let H = 0;
  let depth = null; // frost depth per pixel
  let rowFrom = null; // the frosted span of each row, so bare paper is not repainted
  let rowTo = null;
  let rowTime = null; // when each row was last faded
  let layer = null; // the offscreen canvas the buffer is shown on
  let packed = null; // its pixels, one 32-bit colour each
  let nextRow = 0;
  let smooth = true; // whether the buffer is smoothed as it is stretched onto the canvas
  let scale = 1; // attractor units to pixels
  let offsetX = 0;
  let offsetY = 0;
  let markChance = 1; // share of the steps that lay a mark
  let markDepth = MARK_DEPTH; // depth of each mark, deeper where a large window needs more frost than one mark a step
  let nextWalker = 0; // the walker that takes the next step, kept across frames so all of them step evenly

  // The constants at a time: each drifts slowly around its base value.
  function constantsAt(time) {
    const phase = (2 * Math.PI * time) / DRIFT_PERIOD;
    return {
      a: BASE.a + DRIFT.a * Math.sin(phase),
      b: BASE.b + DRIFT.b * Math.sin(phase * 0.8 + 1.1),
      c: BASE.c + DRIFT.c * Math.sin(phase * 1.2 + 2.3),
    };
  }

  // One step of the Hopalong rule for a walker.
  function stepRule(s, k) {
    const nx = s.y - Math.sign(s.x) * Math.sqrt(Math.abs(k.b * s.x - k.c));
    s.y = k.a - s.x;
    s.x = nx;
  }

  // A walker starts again from a small random point near the centre. About one start in
  // five is caught in a tiny closed loop that would stamp a black dot, so each start is
  // walked TRIAL_STEPS steps unseen, and one that has not left the middle is tried again.
  function restart(s, k) {
    for (let attempt = 0; attempt < 20; attempt++) {
      s.x = random.range(-0.5, 0.5);
      s.y = random.range(-0.5, 0.5);
      let reach = 0;
      for (let i = 0; i < TRIAL_STEPS; i++) {
        stepRule(s, k);
        reach = Math.max(reach, Math.abs(s.x), Math.abs(s.y));
      }
      if (reach > TRAPPED_REACH) break;
    }
    s.age = TRIAL_STEPS;
  }

  function quantile(sorted, q) {
    return sorted[Math.floor(q * (sorted.length - 1))];
  }

  // Fits the frost to the window. Walks of the same length as the walkers' are
  // sampled across a long stretch of the drift, so the frame holds every shape
  // the frost passes through, and the scale stays fixed for good.
  function fitFigure() {
    const SAMPLES = 32;
    const KEEP_EVERY = 10;
    const xs = new Float32Array((SAMPLES * ORBIT_LENGTH) / KEEP_EVERY);
    const ys = new Float32Array(xs.length);
    const s = { x: 0, y: 0, age: 0 };
    let n = 0;
    for (let i = 0; i < SAMPLES; i++) {
      const k = constantsAt((DRIFT_PERIOD * 5 * i) / SAMPLES);
      restart(s, k);
      for (let step = TRIAL_STEPS; step < ORBIT_LENGTH; step++) {
        stepRule(s, k);
        if (step % KEEP_EVERY === 0) {
          xs[n] = s.x;
          ys[n] = s.y;
          n++;
        }
      }
    }
    const sortedX = xs.subarray(0, n).sort();
    const sortedY = ys.subarray(0, n).sort();
    const left = quantile(sortedX, 0.01);
    const right = quantile(sortedX, 0.99);
    const bottom = quantile(sortedY, 0.01);
    const top = quantile(sortedY, 0.99);
    scale = FIT * Math.min(W / (right - left), H / (top - bottom));
    offsetX = W / 2 - ((left + right) / 2) * scale;
    offsetY = H / 2 - ((bottom + top) / 2) * scale;
    // About half the frame holds frost. Lay enough marks to keep it at INK on average,
    // whatever the window size.
    const frostedArea = 0.5 * (right - left) * (top - bottom) * scale * scale;
    const thawSeconds = HALF_LIFE / Math.LN2;
    const marksPerSecond = (INK * frostedArea) / (4 * MARK_DEPTH * thawSeconds);
    const share = marksPerSecond / STEPS_PER_SECOND;
    markChance = Math.min(1, share);
    markDepth = MARK_DEPTH * Math.max(1, share);
  }

  function setup(ctx, size) {
    W = Math.max(2, Math.round(size.width));
    H = Math.max(2, Math.round(size.height));
    // At a whole-number pixel density each buffer cell covers whole screen pixels, so plain
    // scaling is exact (and far cheaper where the browser scales in software); smoothing is
    // kept for densities such as 1.25, where it hides uneven cells.
    const density = ctx.canvas.width / size.width;
    smooth = Math.abs(density - Math.round(density)) > 0.01;
    depth = new Float32Array(W * H);
    rowFrom = new Int32Array(H).fill(W);
    rowTo = new Int32Array(H);
    rowTime = new Float64Array(H);
    layer = Gallery.createPixelBuffer(W, H);
    packed = new Int32Array(layer.image.data.buffer);
    packed.fill(shades[0]);
    layer.ctx.putImageData(layer.image, 0, 0);
    nextRow = 0;
    stepTicker.reset();
    nextWalker = 0;
    fitFigure();
    walkers.length = 0;
    for (let i = 0; i < WALKERS; i++) {
      const s = { x: 0, y: 0, age: 0 };
      restart(s, constantsAt(0));
      s.age = Math.floor((i * ORBIT_LENGTH) / WALKERS); // staggered, so they never all start at once
      walkers.push(s);
    }
    Gallery.drawStretched(ctx, layer.canvas, size, smooth);
  }

  // A mark: frost added to a 2 by 2 block of pixels.
  function addMark(px, py) {
    const ix = px | 0;
    const iy = py | 0;
    if (ix < 0 || iy < 0 || ix >= W - 1 || iy >= H - 1) return;
    const i = iy * W + ix;
    depth[i] += markDepth;
    depth[i + 1] += markDepth;
    depth[i + W] += markDepth;
    depth[i + W + 1] += markDepth;
    if (ix < rowFrom[iy]) rowFrom[iy] = ix;
    if (ix < rowFrom[iy + 1]) rowFrom[iy + 1] = ix;
    if (ix + 2 > rowTo[iy]) rowTo[iy] = ix + 2;
    if (ix + 2 > rowTo[iy + 1]) rowTo[iy + 1] = ix + 2;
  }

  // Thaws the rows from `from` to `to` for the time since they were last faded,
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
        let v = depth[i];
        if (v === 0) continue; // bare paper, already painted
        v *= fade;
        // Below the first step of the table a pixel is paper again: zero it, so it stays exact.
        if (v < bare) v = 0;
        depth[i] = v;
        packed[i] = shades[Math.min(last, (v * SHADE_SCALE) | 0)];
      }
    }
    layer.ctx.putImageData(layer.image, 0, 0, 0, from, W, to - from);
  }

  function draw(ctx, size, dt, time) {
    const k = constantsAt(time);
    const count = stepTicker.count(STEPS_PER_SECOND, dt);
    for (let n = 0; n < count; n++) {
      const s = walkers[nextWalker];
      nextWalker = (nextWalker + 1) % WALKERS;
      if (s.age >= ORBIT_LENGTH) restart(s, k);
      stepRule(s, k);
      s.age++;
      if (markChance >= 1 || random.next() < markChance) addMark(offsetX + s.x * scale, offsetY + s.y * scale);
    }

    // A band of rows is thawed and repainted each frame, so the whole buffer is
    // repainted REFRESH_PER_SECOND times a second whatever the refresh rate.
    const rows = Math.min(H, Math.max(1, Math.ceil(H * Math.min(1, dt * REFRESH_PER_SECOND))));
    const end = Math.min(H, nextRow + rows);
    repaintRows(nextRow, end, time);
    nextRow = end >= H ? 0 : end;

    Gallery.drawStretched(ctx, layer.canvas, size, smooth);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 0, // it never restarts: the frost keeps forming and thawing for good
    setup: setup,
    draw: draw,
  });
})();
