// The Silk Lifts One Grey Thread from Every Peg and the Slow Air Folds It Again: string art of straight chords around a circle with a
// slowly changing multiplier, read as a silk scarf in slow air, in monochrome with fine grain. String art pins a ring of pegs and
// stretches a thread between pairs of them; here peg n is joined to peg n times m, counted round the ring, so the multiplier m decides the
// whole figure: at 2 the chords wrap a single heart-shaped curve, at 3 a two-lobed one, and between whole numbers the chords sweep through
// folded curtains that look like silk caught in moving air. The multiplier drifts slowly and without a pause, so the figure is never
// still. Eleven hundred pegs sit on the circle and each chord is a fine grey line, drawn many times over so that the cloth builds up in
// soft light where the threads pile together and falls to black where they do not.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 4242;
  const PEGS = 1100;
  const CYCLE = 280;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cx = 0;
  let cy = 0;
  let R = 1;
  let cosT = null;
  let sinT = null;
  let backdrop = null;
  let front = null;
  let phase = 0;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    cx = w / 2;
    cy = h / 2;
    R = Math.min(w, h) * 0.46;
    phase = rng.range(0, TAU);
    cosT = new Float32Array(PEGS);
    sinT = new Float32Array(PEGS);
    for (let i = 0; i < PEGS; i++) {
      cosT[i] = Math.cos((i / PEGS) * TAU - Math.PI / 2);
      sinT[i] = Math.sin((i / PEGS) * TAU - Math.PI / 2);
    }
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(w, h) * 0.55);
      g.addColorStop(0, '#15161a');
      g.addColorStop(1, '#050506');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (c) {
      const k = Math.round(Gallery.clamp((w * h) / 20, 8000, 50000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 255, 255,' + rng.range(0.02, 0.07) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.2) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    // The multiplier wanders between about 2 and 9, slowly and never still.
    const m = 5.5 + 3.1 * Math.sin(time * 0.021 + phase) + 0.45 * Math.sin(time * 0.057 + phase * 2);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = Math.max(0.6, 0.75 * unit);
    // Three passes with a slight offset in the multiplier, so the silk has a soft halo.
    const passes = [[0, 0.5], [0.012, 0.26], [-0.012, 0.26]];
    for (let p = 0; p < passes.length; p++) {
      const mm = m + passes[p][0];
      ctx.strokeStyle = 'rgba(214, 216, 222,' + (passes[p][1] * 0.45).toFixed(3) + ')';
      ctx.beginPath();
      for (let i = 0; i < PEGS; i++) {
        let j = Math.round(i * mm) % PEGS;
        if (j < 0) j += PEGS;
        ctx.moveTo(cx + cosT[i] * R, cy + sinT[i] * R);
        ctx.lineTo(cx + cosT[j] * R, cy + sinT[j] * R);
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    // The ring of pegs.
    ctx.fillStyle = 'rgba(236, 238, 242, 0.5)';
    ctx.beginPath();
    for (let i = 0; i < PEGS; i += 5) {
      ctx.moveTo(cx + cosT[i] * R + 1.1 * unit, cy + sinT[i] * R);
      ctx.arc(cx + cosT[i] * R, cy + sinT[i] * R, 1.1 * unit, 0, TAU);
    }
    ctx.fill();
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
