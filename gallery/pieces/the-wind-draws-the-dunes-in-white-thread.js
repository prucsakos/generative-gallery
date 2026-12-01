// The Wind Draws the Dunes in White Thread: string art of straight chords around a
// circle with a slowly changing multiplier, read as desert dunes in the wind, in black,
// white and a single red. One circle is larger than the window, with points set round
// it, and a straight thread joins the point at angle A to the point at angle A times a
// multiplier. As the multiplier drifts, the crossing threads form long curved ridges,
// like wind-combed dunes, and the whole figure turns very slowly. One family of threads
// is red, the single colour in the piece.
(function () {
  'use strict';

  const DEFAULT_SEED = 5206;
  const BLACK = '#050505';
  const THREAD = 'rgba(244, 240, 232, 0.3)';
  const RED_THREAD = 'rgba(214, 28, 36, 0.75)';
  const CHORDS = 360; // threads round the circle
  const RED_EVERY = 30; // one thread in this many is red
  const MULTIPLIER_MIN = 1.6; // the multiplier drifts slowly between these
  const MULTIPLIER_MAX = 4.4;
  const PERIOD = 400; // seconds for the multiplier to make one slow round
  const TURN = 0.004; // radians per second the circle turns, like wind

  // Add ?seed=<number> to the URL for a different starting point in the drift.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const phase = Gallery.createRandom(seed).range(0, Math.PI * 2);

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BLACK);

    // A circle about as wide as the window, so the curved ridges of its threads fill it.
    const cx = size.width / 2;
    const cy = size.height / 2;
    const r = Math.max(size.width, size.height) * 0.52;
    const swing = 0.5 - 0.5 * Math.cos((2 * Math.PI * time) / PERIOD + phase);
    const m = MULTIPLIER_MIN + (MULTIPLIER_MAX - MULTIPLIER_MIN) * swing;
    const turn = time * TURN;

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 1;
    for (let pass = 0; pass < 2; pass++) {
      const red = pass === 1;
      ctx.strokeStyle = red ? RED_THREAD : THREAD;
      ctx.beginPath();
      for (let i = 0; i < CHORDS; i++) {
        if ((i % RED_EVERY === 0) !== red) continue;
        const a = (i / CHORDS) * Math.PI * 2;
        const b = a * m;
        ctx.moveTo(cx + Math.cos(a + turn) * r, cy + Math.sin(a + turn) * r);
        ctx.lineTo(cx + Math.cos(b + turn) * r, cy + Math.sin(b + turn) * r);
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: function () {},
    draw: draw,
  });
})();
