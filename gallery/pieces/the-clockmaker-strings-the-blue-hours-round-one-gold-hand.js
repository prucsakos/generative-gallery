// The Clockmaker Strings the Blue Hours Round One Gold Hand: string art of straight chords
// around a circle with a slowly changing multiplier, read as a clockmaker at work, in deep
// blues with one warm accent. A great circle carries points set evenly round it, and a
// straight thread joins the point at angle A to the point at angle A times the multiplier.
// As the multiplier creeps up, the threads gather into the cusps and petals of a watch
// movement, one shape melting into the next. A dial of hour and minute ticks rings the
// circle, and a single amber hand, the one warm thing in the piece, turns slowly at its
// centre.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 8085;
  const GROUND_CENTRE = '#0e1d4a';
  const GROUND_EDGE = '#040919';
  const THREAD = 'rgba(92, 148, 236, 0.3)';
  const THREAD_BRIGHT = 'rgba(160, 200, 255, 0.5)';
  const DIAL = 'rgba(118, 166, 240, 0.55)';
  const AMBER = [255, 178, 84];
  const CHORDS = 360; // threads round the circle
  const MULTIPLIER_MIN = 2.0; // the multiplier drifts slowly between these
  const MULTIPLIER_MAX = 9.0;
  const PERIOD = 480; // seconds for the multiplier to make one slow round
  const HAND_PERIOD = 240; // seconds for the amber hand to turn once
  const RADIUS = 0.42; // of the shorter side

  // Add ?seed=<number> to the URL for a different starting point in the drift.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const phase = Gallery.createRandom(seed).range(0, TAU);
  const handStart = Gallery.createRandom(seed + 1).range(0, TAU);

  function amber(alpha) {
    return 'rgba(' + AMBER[0] + ', ' + AMBER[1] + ', ' + AMBER[2] + ', ' + alpha + ')';
  }

  function draw(ctx, size, dt, time) {
    const cx = size.width / 2;
    const cy = size.height / 2;
    const short = Math.min(size.width, size.height);
    const r = short * RADIUS;

    const ground = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(cx, cy));
    ground.addColorStop(0, GROUND_CENTRE);
    ground.addColorStop(1, GROUND_EDGE);
    Gallery.fillBackground(ctx, size, ground);

    // The threads: each joins the point at angle a to the point at angle a times the multiplier.
    const swing = 0.5 - 0.5 * Math.cos((TAU * time) / PERIOD + phase);
    const m = MULTIPLIER_MIN + (MULTIPLIER_MAX - MULTIPLIER_MIN) * swing;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 0.9;
    for (let pass = 0; pass < 2; pass++) {
      const bright = pass === 1;
      ctx.strokeStyle = bright ? THREAD_BRIGHT : THREAD;
      ctx.beginPath();
      for (let i = 0; i < CHORDS; i++) {
        if ((i % 6 === 0) !== bright) continue;
        const a = (i / CHORDS) * TAU - Math.PI / 2;
        const b = a * m;
        ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        ctx.lineTo(cx + Math.cos(b) * r, cy + Math.sin(b) * r);
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';

    // The dial: a ring with a long tick for each hour and a short one for each minute.
    ctx.strokeStyle = DIAL;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    for (let t = 0; t < 60; t++) {
      const a = (t / 60) * TAU - Math.PI / 2;
      const long = t % 5 === 0;
      const r0 = r + 5;
      const r1 = r + (long ? 20 : 10);
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    }
    ctx.stroke();

    // The one warm accent: a slow amber hand with a small hub.
    const hand = handStart + (TAU * time) / HAND_PERIOD;
    ctx.lineCap = 'round';
    ctx.strokeStyle = amber(0.9);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(hand) * r * 0.12, cy - Math.sin(hand) * r * 0.12);
    ctx.lineTo(cx + Math.cos(hand) * r * 0.86, cy + Math.sin(hand) * r * 0.86);
    ctx.stroke();
    ctx.fillStyle = amber(0.22);
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, TAU);
    ctx.fill();
    ctx.fillStyle = amber(1);
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, TAU);
    ctx.fill();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: function () {},
    draw: draw,
  });
})();
