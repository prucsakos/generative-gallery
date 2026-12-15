// A Single Red Thread Drifts Through the White Silk of Slow Chords: string art, read as a silk scarf in
// slow air. String art is the old craft of stretching straight threads between pins set round a circle.
// Here 480 pins sit round an ellipse that fills the window, and pin number i is joined by a straight chord
// to pin number i times m, wrapped round the ring. With m equal to 2 the chords wrap into a heart-shaped
// curve, the cardioid; at 3 they make a nephroid, a kidney with two cusps; higher multipliers add more
// cusps and more folds. The envelope of all those straight lines is a curve nobody drew. Here m is not
// held at a whole number: it drifts slowly from 2 upward, so the curve folds into each new shape and
// out of it like cloth turned over in slow air. The chords are drawn in fine white light on black,
// twice, the second set a hair out of step with the first, which gives the silk its shimmer; the ring
// itself ripples gently. A single red thread, a short run of consecutive chords, travels slowly round
// the pins and picks out the folds as it passes.
//
// The multiplier runs from 2 to about 4.3 over a hundred and fifty seconds; then the piece fades and begins again.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 6121;
  const PINS = 480;
  const START_M = 2;
  const END_M = 4.3;
  const DRIFT_SECONDS = 150;
  const RED_RUN = 14; // chords in the red thread
  const CYCLE_SECONDS = 170;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let phase = 0;
  let veil = null;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    phase = Gallery.createRandom(seed).range(0, TAU);
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.75)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  // Where a point at angle a (in turns of the ring, any real number) lies: on an ellipse that fills
  // the window, its edge rippling slowly like the hem of cloth.
  function ringX(a, time, cx, rx) {
    const t = a * TAU + phase;
    const r = 1 + 0.018 * Math.sin(3 * t + time * 0.3) + 0.01 * Math.sin(5 * t - time * 0.21);
    return cx + Math.cos(t + 0.05 * Math.sin(time * 0.07)) * rx * r;
  }
  function ringY(a, time, cy, ry) {
    const t = a * TAU + phase;
    const r = 1 + 0.018 * Math.sin(3 * t + time * 0.3) + 0.01 * Math.sin(5 * t - time * 0.21);
    return cy + Math.sin(t + 0.05 * Math.sin(time * 0.07)) * ry * r;
  }

  function strokeChords(ctx, m, time, from, to) {
    const cx = w / 2;
    const cy = h / 2;
    const rx = w * 0.465;
    const ry = h * 0.46;
    ctx.beginPath();
    for (let i = from; i < to; i++) {
      const a = i / PINS;
      const b = (i * m) / PINS;
      ctx.moveTo(ringX(a, time, cx, rx), ringY(a, time, cy, ry));
      ctx.lineTo(ringX(b, time, cx, rx), ringY(b, time, cy, ry));
    }
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#030303';
    ctx.fillRect(0, 0, size.width, size.height);

    const f = clamp(time / DRIFT_SECONDS, 0, 1);
    const eased = f * f * (3 - 2 * f);
    const m = START_M + (END_M - START_M) * eased + 0.03 * Math.sin(time * 0.11);

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    // The silk: a wide faint set, then two fine crisp sets a hair out of step.
    ctx.lineWidth = 2.4 * unit;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.022)';
    strokeChords(ctx, m, time, 0, PINS);
    ctx.lineWidth = 0.8 * unit;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
    strokeChords(ctx, m, time, 0, PINS);
    ctx.strokeStyle = 'rgba(236, 240, 255, 0.07)';
    strokeChords(ctx, m + 0.006, time, 0, PINS);

    // The single red thread, a run of chords travelling slowly round the pins.
    const start = Math.floor((time * 6 + 40) % PINS);
    ctx.lineWidth = 5 * unit;
    ctx.strokeStyle = 'rgba(214, 20, 32, 0.12)';
    redRun(ctx, m, time, start);
    ctx.lineWidth = 1.3 * unit;
    ctx.strokeStyle = 'rgba(236, 30, 44, 0.9)';
    redRun(ctx, m, time, start);

    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  function redRun(ctx, m, time, start) {
    const cx = w / 2;
    const cy = h / 2;
    const rx = w * 0.465;
    const ry = h * 0.46;
    ctx.beginPath();
    for (let k = 0; k < RED_RUN; k++) {
      const i = (start + k) % PINS;
      const a = i / PINS;
      const b = (i * m) / PINS;
      ctx.moveTo(ringX(a, time, cx, rx), ringY(a, time, cy, ry));
      ctx.lineTo(ringX(b, time, cx, rx), ringY(b, time, cy, ry));
    }
    ctx.stroke();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: CYCLE_SECONDS,
  });
})();
