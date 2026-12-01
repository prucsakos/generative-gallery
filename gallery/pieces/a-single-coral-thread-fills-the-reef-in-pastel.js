// A Single Coral Thread Fills the Reef in Pastel: a space-filling Hilbert curve traced slowly with colour
// shifting along its length, read as a coral reef, in pastel colours on a pale ground. A Hilbert curve
// is a single unbroken line that folds back on itself until it has visited every cell of the window
// exactly once, a maze of winding passages with no crossing. Here a small bright polyp grows the
// line from its first cell to its last, slowly, and the line it leaves is drawn as a soft tube of
// coral with a pale highlight along its length. The colour shifts along the curve through pink,
// apricot, butter, mint, sky and lilac and back, and the whole run of colour slides slowly along it
// as the piece goes on, so no part keeps its shade. A few pale bubbles rise through the reef. When the
// thread has filled the window it rests, then fades and begins again.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const ORDER = 6; // the curve folds this many times: 4^6 = 4096 cells
  const WALK = 100; // seconds the thread takes to grow over the whole curve
  const HOLD = 18; // seconds the full curve rests before it fades and starts again
  const GROUND = '#f6f1e8';
  const PASTELS = ['#ee9a9a', '#f4b982', '#ecd878', '#86cfae', '#86b6ea', '#b99ae4', '#ee9a9a'];
  const SHIFT = 0.02; // how fast the colours slide along the curve, in curve lengths per second
  const CYCLES = 2.2; // how many times the run of colours repeats along the whole curve
  const BANDS = 160; // the curve is drawn in this many bands, each one colour
  const BUBBLES = 34;

  // Add ?seed=<number> to the URL for a different scatter of bubbles.
  const seed = Gallery.seedFromUrl(8244);

  const curve = Gallery.hilbertCells(ORDER);
  const N = curve.n;
  const POINTS = curve.count;
  const px = new Float32Array(POINTS);
  const py = new Float32Array(POINTS);
  let bubbles = [];
  let now = 0;

  function setup(ctx, size) {
    // The grid is stretched over the whole window, so the curve fills it.
    for (let d = 0; d < POINTS; d++) {
      px[d] = ((curve.xs[d] + 0.5) / N) * size.width;
      py[d] = ((curve.ys[d] + 0.5) / N) * size.height;
    }
    const rng = Gallery.createRandom(seed);
    bubbles = [];
    for (let i = 0; i < BUBBLES; i++) {
      bubbles.push({ x: rng.range(0, size.width), y: rng.range(0, size.height), rise: rng.range(6, 18), size: rng.range(2, 6), sway: rng.range(0, TAU) });
    }
  }

  function draw(ctx, size, dt, time) {
    now = time;
    Gallery.fillBackground(ctx, size, GROUND);

    const progress = Math.min(1, time / WALK);
    const head = Math.floor(progress * (POINTS - 1));
    const per = Math.ceil(POINTS / BANDS);
    const tube = Math.max(3, Math.min(size.width, size.height) * 0.0075);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // The coral: each band is a soft tube, a darker rim under the colour, and a pale highlight on top.
    for (let pass = 0; pass < 3; pass++) {
      for (let b = 0; b * per < head; b++) {
        const from = b * per;
        const to = Math.min(head, (b + 1) * per + 1);
        const along = (from + to) / 2 / POINTS;
        const hue = Gallery.paletteAt(PASTELS, (((along * CYCLES + time * SHIFT) % 1) + 1) % 1);
        if (pass === 0) {
          ctx.strokeStyle = 'rgba(120, 100, 96, 0.3)';
          ctx.lineWidth = tube * 1.5;
        } else if (pass === 1) {
          ctx.strokeStyle = hue;
          ctx.lineWidth = tube;
        } else {
          ctx.strokeStyle = 'rgba(255, 252, 246, 0.7)';
          ctx.lineWidth = Math.max(1, tube * 0.26);
        }
        ctx.beginPath();
        ctx.moveTo(px[from], py[from]);
        for (let i = from + 1; i <= to; i++) ctx.lineTo(px[i], py[i]);
        ctx.stroke();
      }
    }

    // The polyp at the growing end.
    if (progress < 1) {
      ctx.fillStyle = 'rgba(255, 252, 246, 0.95)';
      ctx.beginPath();
      ctx.arc(px[head], py[head], tube * 1.1, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(238, 154, 154, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px[head], py[head], tube * 1.1, 0, TAU);
      ctx.stroke();
    }

    // Pale bubbles rising through the reef.
    ctx.strokeStyle = 'rgba(255, 252, 246, 0.9)';
    ctx.fillStyle = 'rgba(255, 252, 246, 0.35)';
    ctx.lineWidth = 1;
    for (const q of bubbles) {
      q.y -= q.rise * dt;
      if (q.y < -8) q.y = size.height + 8;
      const x = q.x + Math.sin(time * 0.5 + q.sway) * 8;
      ctx.beginPath();
      ctx.arc(x, q.y, q.size, 0, TAU);
      ctx.fill();
      ctx.stroke();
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
