// Each Packed Star Draws Its Own Thread: two techniques from the gallery, joined.
// From "A Chart of Packed Stars Keeps Its Gold Rings", circle packing: circles
// placed at random with none overlapping, over a muted green ground. From
// "Unread Threads Wait Along the Dark Shelves", Lissajous curves with drifting
// phases: a point swinging on two axes at different rates. Here each packed
// circle holds its own small Lissajous curve, with its own frequencies and phase,
// drawn in gold and drifting slowly. Every star becomes a small thread that never
// quite repeats. Neither technique does this alone.
(function () {
  'use strict';

  const DEFAULT_SEED = 4040;
  const GROUND_TOP = '#1f3328';
  const GROUND_BOTTOM = '#132219';
  const GOLD = '#c9a54a';
  const THREAD_COLOURS = ['#e6c86a', '#c9a54a', '#9a9a4e', '#bfd3a0'];
  const ATTEMPTS = 460;
  const MIN_RADIUS = 0.022; // fraction of the shorter side
  const MAX_RADIUS = 0.065;
  const GAP = 6; // pixels between circles
  const MAX_FREQUENCY = 5;
  const SAMPLES = 90; // points per thread
  const THREAD_FRACTION = 0.82; // each thread fills this share of its circle
  const PHASE_DRIFT = 0.25; // radians per second each thread's phase moves

  // Add ?seed=<number> to the URL for a different field of threads.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let stars = [];

  // Packs the circles; each gets its own Lissajous frequencies, phase and colour.
  function setup(ctx, size) {
    stars = Gallery.packCircles(Gallery.createRandom(seed), size, {
      attempts: ATTEMPTS,
      minRadius: MIN_RADIUS,
      maxRadius: MAX_RADIUS,
      gap: GAP,
      extra: function (rng) {
        return {
          fx: 1 + Math.floor(rng.range(0, MAX_FREQUENCY)),
          fy: 1 + Math.floor(rng.range(0, MAX_FREQUENCY)),
          phase: rng.range(0, Math.PI * 2),
          drift: PHASE_DRIFT * rng.range(0.5, 1.5) * (rng.next() < 0.5 ? 1 : -1),
          colour: rng.pick(THREAD_COLOURS),
        };
      },
    });
  }

  // Draws one star's thread: a Lissajous curve inside its circle.
  function strokeThread(ctx, s, time) {
    const phase = s.phase + s.drift * time;
    const rx = s.r * THREAD_FRACTION;
    ctx.beginPath();
    for (let k = 0; k <= SAMPLES; k++) {
      const u = (k / SAMPLES) * Math.PI * 2;
      const x = s.x + Math.sin(s.fx * u + phase) * rx;
      const y = s.y + Math.sin(s.fy * u) * rx;
      if (k === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, GROUND_TOP, GROUND_BOTTOM);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of stars) {
      // A faint ring marks the circle, and its thread is drawn inside it.
      ctx.strokeStyle = 'rgba(201, 165, 74, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = s.colour;
      ctx.lineWidth = 1.1;
      ctx.globalAlpha = 0.85;
      strokeThread(ctx, s, time);
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
