// A Candle Walks the Hilbert Aisles of the Nave: a space-filling Hilbert curve traced slowly with colour
// shifting along its length, read as a cathedral lit by candles, in deep blues with one warm accent.
// A Hilbert curve is a single unbroken line that folds back on itself again and again, visiting
// every cell of a square grid exactly once, so that it fills the whole window with a maze of
// aisles. Here a small flame walks the line from its first cell to its last, slowly, and the path
// it has walked stays drawn behind it. The colour of the line shifts along its length through
// the deep blues of a nave, and the stretch just behind the flame glows amber, the one warm colour,
// cooling into blue as the flame moves on. When the flame has walked the whole curve, the piece
// fades and the flame sets out again from the start.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const ORDER = 6; // the curve folds this many times: 4^6 = 4096 cells
  const WALK = 95; // seconds the flame takes to walk the whole curve
  const HOLD = 14; // seconds the full curve rests before it fades and starts again
  const GROUND = '#04081a';
  const BLUES = ['#0b1c52', '#1a3a8a', '#2c5cc4', '#5486e6', '#8db4f2', '#2c5cc4', '#13306e'];
  const AMBER = [255, 176, 84];
  const WARM_LENGTH = 0.045; // the warm stretch behind the flame, as a share of the whole curve
  const SHIFT = 0.012; // how fast the colours slide along the curve, in curve lengths per second
  const BANDS = 128; // the curve is drawn in this many bands, each one colour

  // Add ?seed=<number> for another nave: the curve is flipped or turned (one of eight ways) and
  // the blues start at a different place along it. The default seed is the original.
  const DEFAULT_SEED = 1;
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const turn = seed === DEFAULT_SEED ? 0 : Math.floor(random.range(0, 8));
  const colourStart = seed === DEFAULT_SEED ? 0 : random.next();

  const curve = Gallery.hilbertCells(ORDER);
  const N = curve.n;
  const POINTS = curve.count;
  const xs = curve.xs; // each cell's column and row along the curve
  const ys = curve.ys;
  const px = new Float32Array(POINTS); // and its place in the window
  const py = new Float32Array(POINTS);
  let now = 0;

  function setup(ctx, size) {
    // The grid is stretched over the whole window, so the curve fills it.
    for (let d = 0; d < POINTS; d++) {
      let x = xs[d];
      let y = ys[d];
      if (turn & 4) {
        const swap = x;
        x = y;
        y = swap;
      }
      if (turn & 1) x = N - 1 - x;
      if (turn & 2) y = N - 1 - y;
      px[d] = ((x + 0.5) / N) * size.width;
      py[d] = ((y + 0.5) / N) * size.height;
    }
  }

  function amber(alpha) {
    return 'rgba(' + AMBER[0] + ', ' + AMBER[1] + ', ' + AMBER[2] + ', ' + alpha + ')';
  }

  function draw(ctx, size, dt, time) {
    now = time;
    Gallery.fillBackground(ctx, size, GROUND);

    const progress = Math.min(1, time / WALK);
    const head = Math.floor(progress * (POINTS - 1));
    const per = Math.ceil(POINTS / BANDS);
    const warm = WARM_LENGTH * POINTS;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.5;
    // The walked path, in bands, each coloured by where it lies along the curve.
    for (let b = 0; b * per < head; b++) {
      const from = b * per;
      const to = Math.min(head, (b + 1) * per);
      const along = (from + to) / 2 / POINTS;
      ctx.strokeStyle = Gallery.paletteAt(BLUES, (along + colourStart + SHIFT * time) % 1);
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(px[from], py[from]);
      for (let i = from + 1; i <= to; i++) ctx.lineTo(px[i], py[i]);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // The warm stretch just behind the flame, brightest at the flame and cooling away from it.
    if (head > 1 && progress < 1) {
      const from = Math.max(0, Math.floor(head - warm));
      const steps = 6;
      for (let s = 0; s < steps; s++) {
        const a = from + Math.floor(((head - from) * s) / steps);
        const z = from + Math.floor(((head - from) * (s + 1)) / steps);
        ctx.strokeStyle = amber(0.12 + 0.8 * Math.pow((s + 1) / steps, 2));
        ctx.lineWidth = 1.8 + 1.2 * ((s + 1) / steps);
        ctx.beginPath();
        ctx.moveTo(px[a], py[a]);
        for (let i = a + 1; i <= z; i++) ctx.lineTo(px[i], py[i]);
        ctx.stroke();
      }
    }

    // The flame itself: a soft glow, then a small bright point.
    if (progress < 1) {
      const fx = px[head];
      const fy = py[head];
      const flicker = 0.85 + 0.15 * Math.sin(time * 7.3) * Math.sin(time * 3.1);
      const halo = ctx.createRadialGradient(fx, fy, 0, fx, fy, 46 * flicker);
      halo.addColorStop(0, amber(0.55));
      halo.addColorStop(1, amber(0));
      ctx.fillStyle = halo;
      ctx.fillRect(fx - 50, fy - 50, 100, 100);
      ctx.fillStyle = 'rgb(255, 232, 178)';
      ctx.beginPath();
      ctx.arc(fx, fy, 3.2, 0, TAU);
      ctx.fill();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    done: function () {
      return now >= WALK + HOLD;
    },
    setup: setup,
    draw: draw,
  });
})();
