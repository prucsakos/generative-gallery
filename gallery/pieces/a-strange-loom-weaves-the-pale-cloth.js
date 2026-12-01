// A Strange Loom Weaves the Pale Cloth: a De Jong attractor drawn point by
// point, read as a loom weaving cloth. Each point is the next step of a simple
// two-line rule, and the points gather into a dense, cloth-like pattern. The
// colour changes in bands across the weave, like threads changed on a loom,
// and the rule's constants drift slowly, so the cloth keeps re-weaving itself.
// The palette is pastel on a pale ground.
(function () {
  'use strict';

  const DEFAULT_SEED = 1212;
  const GROUND_TOP = '#f8f4ec';
  const GROUND_BOTTOM = '#ede4d3';
  const THREADS = ['#f2b8b5', '#f7d9a8', '#bfe3d0', '#b9d4f0', '#d6c4ec', '#f5e7a1'];
  const POINTS_PER_FRAME = 450; // attractor points plotted each frame
  const BURN_IN = 120; // steps taken before plotting, so the rule settles onto its shape
  const POINT_RADIUS = 1.2; // pixels
  const BAND_LENGTH = 900; // points per colour band, so the colour changes like a thread change
  const VEIL = 'rgba(248, 244, 236, 0.012)'; // painted over each frame, so old points slowly fade
  const DRIFT_PERIOD = 110; // seconds for the rule's constants to make one slow loop
  // Constants in the chaotic range: the rule's values spread across [-2, 2].
  // Other constants can collapse to a single point, so these are kept fixed in
  // range by the small drift below.
  const BASE = { a: 1.4, b: -2.3, c: 2.4, d: -2.1 };
  const DRIFT = { a: 0.12, b: 0.12, c: 0.12, d: 0.12 }; // how far each constant drifts
  const SCALE_FRACTION = 0.38; // the attractor's size as a fraction of the shorter side

  // Add ?seed=<number> to the URL for a different weave.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  let x = 0;
  let y = 0;
  let plotted = 0;
  let lastTime = 0;
  let centreX = 0;
  let centreY = 0;
  let scale = 1;

  // The constants at a time: each drifts slowly around its base value.
  function constantsAt(time) {
    const phase = (2 * Math.PI * time) / DRIFT_PERIOD;
    return {
      a: BASE.a + DRIFT.a * Math.sin(phase),
      b: BASE.b + DRIFT.b * Math.sin(phase * 0.7 + 1.3),
      c: BASE.c + DRIFT.c * Math.sin(phase * 1.3 + 2.1),
      d: BASE.d + DRIFT.d * Math.sin(phase * 0.9 + 0.4),
    };
  }

  // One step of the De Jong rule.
  function stepRule(k) {
    const nx = Math.sin(k.a * y) - Math.cos(k.b * x);
    const ny = Math.sin(k.c * x) - Math.cos(k.d * y);
    x = nx;
    y = ny;
  }

  function setup(ctx, size) {
    centreX = size.width / 2;
    centreY = size.height / 2;
    scale = Math.min(size.width, size.height) * SCALE_FRACTION;
    x = random.range(-0.5, 0.5);
    y = random.range(-0.5, 0.5);
    const k = constantsAt(0);
    for (let i = 0; i < BURN_IN; i++) {
      stepRule(k);
    }
    plotted = 0;
    lastTime = 0;
    Gallery.fillLinearSky(ctx, size, GROUND_TOP, GROUND_BOTTOM);
  }

  function draw(ctx, size, dt, time) {
    // The faint veil lets earlier points fade, so the weave keeps renewing.
    ctx.fillStyle = VEIL;
    ctx.fillRect(0, 0, size.width, size.height);

    const k = constantsAt(time);
    for (let i = 0; i < POINTS_PER_FRAME; i++) {
      stepRule(k);
      const band = Math.floor(plotted / BAND_LENGTH) % THREADS.length;
      ctx.fillStyle = THREADS[band];
      ctx.beginPath();
      ctx.arc(centreX + x * scale, centreY + y * scale, POINT_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      plotted++;
    }
    lastTime = time;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
