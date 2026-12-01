// The Round Loom Strings Its Copper Pins with Plum Thread: string art of straight chords around a
// circle with a slowly changing multiplier, read as a loom weaving cloth, in burgundy and plum
// with brushed copper. A round loom has pins set evenly round its rim, and a straight thread
// is strung from the pin at angle A to the pin at angle A times a multiplier. The threads are
// laid one after another, a shuttle of copper running ahead of them round the rim, and as they
// gather they weave a cloth of crossing lines whose pattern depends on the multiplier. The
// multiplier itself creeps slowly upward the whole time, so the weave changes as it is made,
// from a few broad petals into a dense rosette. Burgundy and plum threads are laid in turn, and
// every sixth is brushed copper. When the loom is full, the piece fades and begins again empty.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 7340;
  const GROUND_CENTRE = '#3b0f2b';
  const GROUND_EDGE = '#12030d';
  const BURGUNDY = [150, 30, 62];
  const PLUM = [128, 70, 150];
  const COPPER = [228, 150, 96];
  const PINS = 300; // pins round the rim
  const COPPER_EVERY = 6;
  const MULTIPLIER_START = 2;
  const MULTIPLIER_END = 7.5;
  const WEAVE_TIME = 75; // seconds the threads take to be laid
  const HOLD = 30; // seconds the full loom rests before it fades and starts again
  const RADIUS = 0.43; // of the shorter side

  // Add ?seed=<number> to the URL for a different starting turn of the loom.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const turn = Gallery.createRandom(seed).range(0, TAU);

  function rgba(c, alpha) {
    return 'rgba(' + c[0] + ', ' + c[1] + ', ' + c[2] + ', ' + alpha + ')';
  }

  function draw(ctx, size, dt, time) {
    const cx = size.width / 2;
    const cy = size.height / 2;
    const r = Math.min(size.width, size.height) * RADIUS;

    const ground = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(cx, cy));
    ground.addColorStop(0, GROUND_CENTRE);
    ground.addColorStop(1, GROUND_EDGE);
    Gallery.fillBackground(ctx, size, ground);

    // The multiplier creeps up over the whole life of the piece; the threads are laid one by one.
    const life = WEAVE_TIME + HOLD;
    const m = MULTIPLIER_START + (MULTIPLIER_END - MULTIPLIER_START) * Math.min(1, time / life);
    const progress = Math.min(1, time / WEAVE_TIME);
    const laid = Math.floor(PINS * progress);

    const point = function (a, radius) {
      return [cx + Math.cos(a + turn) * radius, cy + Math.sin(a + turn) * radius];
    };

    // The threads, in three batches by colour, laid additively so crossings glow.
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 0.9;
    const batches = [
      { colour: rgba(BURGUNDY, 0.3), test: function (i) { return i % COPPER_EVERY !== 0 && i % 2 === 0; } },
      { colour: rgba(PLUM, 0.24), test: function (i) { return i % COPPER_EVERY !== 0 && i % 2 === 1; } },
      { colour: rgba(COPPER, 0.5), test: function (i) { return i % COPPER_EVERY === 0; } },
    ];
    for (const batch of batches) {
      ctx.strokeStyle = batch.colour;
      ctx.beginPath();
      for (let i = 0; i < laid; i++) {
        if (!batch.test(i)) continue;
        const a = (i / PINS) * TAU;
        const from = point(a, r);
        const to = point(a * m, r);
        ctx.moveTo(from[0], from[1]);
        ctx.lineTo(to[0], to[1]);
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';

    // The pins: small copper heads round the rim.
    ctx.fillStyle = rgba(COPPER, 0.85);
    ctx.beginPath();
    for (let i = 0; i < PINS; i++) {
      const p = point((i / PINS) * TAU, r + 6);
      ctx.moveTo(p[0] + 1.6, p[1]);
      ctx.arc(p[0], p[1], 1.6, 0, TAU);
    }
    ctx.fill();

    // The shuttle: a bright copper bead at the pin the next thread will start from.
    if (laid < PINS) {
      const s = point((laid / PINS) * TAU, r + 6);
      ctx.fillStyle = rgba(COPPER, 0.25);
      ctx.beginPath();
      ctx.arc(s[0], s[1], 11, 0, TAU);
      ctx.fill();
      ctx.fillStyle = rgba([255, 214, 170], 1);
      ctx.beginPath();
      ctx.arc(s[0], s[1], 3.4, 0, TAU);
      ctx.fill();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: WEAVE_TIME + HOLD,
    setup: function () {},
    draw: draw,
  });
})();
