// The Loom Spins Its Burgundy Warp Out of a Golden Spiral of Copper Thread: a phyllotaxis spiral, read as a
// loom weaving cloth, in burgundy and plum with brushed copper. Phyllotaxis is the way a sunflower packs its
// seeds: seed n sits at a distance proportional to the square root of n from the centre, and at n times the
// golden angle, about 137.5 degrees, round it. Seen on the page, the seeds fall into two families of curving
// rows, 34 turning one way and 21 the other, and here every seed is joined along both: a burgundy thread
// joins each seed to the one 34 places on, a plum thread to the one 21 places on. Crossing, the two
// families make a woven cloth, a plain weave bent into a disc. The cloth is woven outward from the centre, a
// seed at a time, and the edge where the weaving is being done is lit with copper, with five spirals of
// copper thread laid through the weave like a shuttle's picks. The golden angle drifts by a hair
// as the minutes pass, so the whole weave very slowly turns on itself.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // the golden angle, in radians
  const DEFAULT_SEED = 1618;
  const SEEDS = 3400;
  const WARP = 34; // each seed is joined to the one this far on, one family of rows
  const WEFT = 21; // and to the one this far on, the other family
  const PICK = 55; // the spiral of copper thread
  const GROW = 34; // seeds woven per second
  const FRONT = 140; // how many seeds from the edge of the weaving are lit with copper

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);
  // The seed sets how the weave is turned on the window and where its slow drift of the golden angle begins.
  const SPIN = rng.range(0, TAU);
  const DRIFT = rng.range(0, TAU);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cx = 0;
  let cy = 0;
  let scale = 1;
  let backdrop = null;
  const sx = new Float32Array(SEEDS);
  const sy = new Float32Array(SEEDS);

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
    unit = Math.max(0.8, Math.min(w, h) / 800);
    cx = w / 2;
    cy = h / 2;
    clock = 0;
    // The outermost seed lies out past the corners, so the cloth fills the window.
    scale = (Math.hypot(w, h) * 0.5) / Math.sqrt(SEEDS);
    backdrop = layer(ctx, function (c) {
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(w, h) * 0.55);
      g.addColorStop(0, '#2a0f22');
      g.addColorStop(0.6, '#150812');
      g.addColorStop(1, '#070308');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
  }

  let clock = 0;

  function draw(ctx, size, dt, time) {
    clock = time;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);

    // The golden angle drifts a hair, so the weave slowly turns on itself.
    const angle = GOLDEN + 0.00012 * Math.sin(time * 0.045 + DRIFT);
    const turn = time * 0.012 + SPIN;
    const woven = Math.min(SEEDS, Math.floor(time * GROW) + 30);
    for (let n = 0; n < woven; n++) {
      const r = scale * Math.sqrt(n + 0.5);
      const a = n * angle + turn;
      sx[n] = cx + Math.cos(a) * r;
      sy[n] = cy + Math.sin(a) * r;
    }

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    // The warp: burgundy, each seed to the one 34 on.
    ctx.beginPath();
    for (let n = 0; n + WARP < woven; n++) {
      ctx.moveTo(sx[n], sy[n]);
      ctx.lineTo(sx[n + WARP], sy[n + WARP]);
    }
    ctx.strokeStyle = 'rgba(176, 36, 74, 0.42)';
    ctx.lineWidth = Math.max(0.8, 1.15 * unit);
    ctx.stroke();

    // The weft: plum, each seed to the one 21 on.
    ctx.beginPath();
    for (let n = 0; n + WEFT < woven; n++) {
      ctx.moveTo(sx[n], sy[n]);
      ctx.lineTo(sx[n + WEFT], sy[n + WEFT]);
    }
    ctx.strokeStyle = 'rgba(138, 62, 150, 0.4)';
    ctx.lineWidth = Math.max(0.8, 1.15 * unit);
    ctx.stroke();

    // Five spirals of copper thread, laid through the weave like a shuttle's picks.
    ctx.beginPath();
    for (let arm = 0; arm < 5; arm++) {
      let n = arm * 11;
      ctx.moveTo(sx[n], sy[n]);
      while (n + PICK < woven) {
        n += PICK;
        ctx.lineTo(sx[n], sy[n]);
      }
    }
    ctx.strokeStyle = 'rgba(214, 138, 82, 0.62)';
    ctx.lineWidth = Math.max(1, 1.6 * unit);
    ctx.stroke();

    // The edge where the weaving is being done is lit with copper.
    const lo = Math.max(0, woven - FRONT);
    ctx.beginPath();
    for (let n = lo; n + WEFT < woven; n++) {
      ctx.moveTo(sx[n], sy[n]);
      ctx.lineTo(sx[n + WEFT], sy[n + WEFT]);
    }
    ctx.strokeStyle = 'rgba(232, 160, 100, 0.75)';
    ctx.lineWidth = Math.max(1, 1.8 * unit);
    ctx.stroke();

    // A bead of copper at every seed, small in the middle and larger and warmer toward the edge.
    for (let n = 0; n < woven; n += 1) {
      const t = n / SEEDS;
      ctx.fillStyle = 'rgba(' + ((150 + 80 * t) | 0) + ',' + ((60 + 70 * t) | 0) + ',' + ((70 + 14 * t) | 0) + ',0.55)';
      ctx.fillRect(sx[n] - 0.9 * unit, sy[n] - 0.9 * unit, 1.8 * unit, 1.8 * unit);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 210,
    // The weave is finished once every seed is placed; it rests for a few seconds, then fades and restarts.
    done: function () {
      return clock > (SEEDS - 30) / GROW + 16;
    },
    setup: setup,
    draw: draw,
  });
})();
