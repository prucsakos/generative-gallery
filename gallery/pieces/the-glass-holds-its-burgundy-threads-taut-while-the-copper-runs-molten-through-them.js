// The Glass Holds Its Burgundy Threads Taut While the Copper Runs Molten Through Them: string art of straight chords around a
// circle with a slowly changing multiplier, read as molten glass, in burgundy and plum with brushed copper. String art is made by
// putting pegs round a frame and joining each peg to another with a straight thread. Here four hundred and twenty pegs sit round
// an oval that fills the window, and peg number i is joined to the peg at i times a multiplier m, counting round the frame, so the
// multiplier decides the whole figure. As m creeps slowly upward the glassy envelope of the threads folds and unfolds through
// loops and lobes, and because the threads are drawn as translucent light that adds where they cross, the crowded places glow
// like glass held in a furnace. Most threads are burgundy or plum. A second, sparser family of copper threads follows at a
// slightly different multiplier, and runs through the first like a seam of molten metal. A fine brushed grain of light and dark
// streaks is laid over everything, and the corners fall away into plum black. The figure answers a mouse or a finger gently:
// moving across the window leans the multiplier a little and warms the copper, and it eases back when the pointer leaves.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 5656;
  const PEGS = 420;
  const M_START = 2;
  const M_RATE = 0.02; // how much the multiplier grows each second
  const M_COPPER = 0.43; // how far the copper family's multiplier runs ahead
  const CYCLE = 280;
  const BUCKETS = 3;

  // Burgundy, plum and copper threads: colour and strength.
  const BURGUNDY = [176, 36, 70];
  const PLUM = [124, 52, 128];
  const COPPER = [236, 156, 96];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let backdrop = null;
  let brush = null;
  let pegX = null;
  let pegY = null;
  // The pointer, mouse or finger: it nudges the multiplier and warms the copper, easing toward the pointer so the figure only leans.
  let aimX = 0; // where the pointer is across the window, -0.5 to 0.5, eased
  let aimY = 0;
  let goalX = 0;
  let goalY = 0;
  let warm = 0; // 0 to 1: how much the pointer is on the window
  let warmGoal = 0;

  function point(e) {
    goalX = e.clientX / Math.max(1, window.innerWidth) - 0.5;
    goalY = e.clientY / Math.max(1, window.innerHeight) - 0.5;
    warmGoal = 1;
  }
  window.addEventListener('pointermove', point);
  window.addEventListener('pointerdown', point);
  window.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') warmGoal = 0; });
  window.addEventListener('pointercancel', function () { warmGoal = 0; });
  document.addEventListener('pointerleave', function () { warmGoal = 0; });

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    pegX = new Float32Array(PEGS);
    pegY = new Float32Array(PEGS);
    const start = rng.range(0, TAU);
    for (let i = 0; i < PEGS; i++) {
      const a = start + (i / PEGS) * TAU;
      pegX[i] = w / 2 + Math.cos(a) * w * 0.515;
      pegY[i] = h / 2 + Math.sin(a) * h * 0.515;
    }
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#1c0814');
      g.addColorStop(0.55, '#14060f');
      g.addColorStop(1, '#0c030a');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    // The brushed grain, and the vignette that lets the corners fall away.
    brush = Gallery.layer(ctx, function (c) {
      const n = Math.round(Gallery.clamp((w * h) / 900, 500, 2200));
      for (let i = 0; i < n; i++) {
        const y = rng.next() * h;
        const x = rng.next() * w;
        const len = rng.range(40, 260);
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 200, 150,' + rng.range(0.012, 0.045) + ')' : 'rgba(0, 0, 0,' + rng.range(0.04, 0.12) + ')';
        c.fillRect(x, y, len, 1);
      }
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(10, 0, 8, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  // The far end of the thread from peg i for multiplier m: between two pegs when m is not a whole number, so the figure changes smoothly.
  function farEnd(i, m, out) {
    const jf = (((i * m) % PEGS) + PEGS) % PEGS;
    const j0 = Math.floor(jf);
    const f = jf - j0;
    const j1 = (j0 + 1) % PEGS;
    out[0] = pegX[j0] + (pegX[j1] - pegX[j0]) * f;
    out[1] = pegY[j0] + (pegY[j1] - pegY[j0]) * f;
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);

    const ease = 1 - Math.exp(-Math.min(dt, 0.1) * 2.5);
    aimX += (goalX - aimX) * ease;
    aimY += (goalY - aimY) * ease;
    warm += (warmGoal - warm) * ease;
    // Across the window the multiplier leans by up to a tenth; the copper family's lead shifts with height.
    const m = M_START + M_RATE * time + aimX * 0.1 * warm;
    const lead = M_COPPER + aimY * 0.06 * warm;
    const end = [0, 0];
    const paths = [];
    for (let b = 0; b < BUCKETS; b++) paths.push(new Path2D());
    // Burgundy and plum threads alternate along the frame: the first family.
    for (let i = 0; i < PEGS; i++) {
      farEnd(i, m, end);
      const p = paths[i % 2];
      p.moveTo(pegX[i], pegY[i]);
      p.lineTo(end[0], end[1]);
    }
    // The copper seam: every third peg, at a multiplier a little ahead.
    for (let i = 0; i < PEGS; i += 3) {
      farEnd(i, m + lead, end);
      paths[2].moveTo(pegX[i], pegY[i]);
      paths[2].lineTo(end[0], end[1]);
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = Math.max(0.7, 0.9 * unit);
    const cols = [BURGUNDY, PLUM, COPPER];
    const alphas = [0.34, 0.3, 0.3 + 0.14 * warm];
    for (let b = 0; b < BUCKETS; b++) {
      const c = cols[b];
      ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + alphas[b] + ')';
      ctx.stroke(paths[b]);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(brush, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
