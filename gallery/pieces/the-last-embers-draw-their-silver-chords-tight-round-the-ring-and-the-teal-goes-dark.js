// The Last Embers Draw Their Silver Chords Tight Round the Ring and the Teal Goes Dark: string art of straight chords around a circle
// with a slowly changing multiplier, read as embers in a dying fire, in charcoal with teal and pale silver. String art is made by
// putting pegs round a frame and joining each peg to another with a straight thread. Here three hundred and sixty pegs sit round a
// circle, and peg number i is joined to the peg at i times a multiplier m, counting round the ring, so the multiplier decides the
// whole figure. As m creeps slowly upward the threads gather into cardioids, nephroids and finer and finer rosettes, drawn as
// translucent teal and silver light that adds where threads cross, so the crowded places glow like coals. Each peg is an ember
// that flickers. Over the piece the fire dies: the threads dim, the pegs go out one by one in a random order, the teal glow
// at the heart of the ring fades into charcoal, and in the end only a few pale silver pegs still hold a spark.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 7171;
  const PEGS = 360;
  const M_START = 2;
  const M_RATE = 0.017;
  const CYCLE = 250;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cx = 0;
  let cy = 0;
  let radius = 1;
  let backdrop = null;
  let glow = null;
  let pegX = null;
  let pegY = null;
  let life = null; // for each peg, how far into the piece it goes out, 0 to 1
  let flick = null;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    cx = w / 2;
    cy = h / 2;
    radius = Math.min(w, h) * 0.47;
    pegX = new Float32Array(PEGS);
    pegY = new Float32Array(PEGS);
    life = new Float32Array(PEGS);
    flick = new Float32Array(PEGS * 2);
    const start = rng.range(0, TAU);
    for (let i = 0; i < PEGS; i++) {
      const a = start + (i / PEGS) * TAU;
      pegX[i] = cx + Math.cos(a) * radius;
      pegY[i] = cy + Math.sin(a) * radius;
      life[i] = rng.next();
      flick[i * 2] = rng.range(0.4, 1.4);
      flick[i * 2 + 1] = rng.range(0, TAU);
    }
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0d1113');
      g.addColorStop(1, '#16191b');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const v = c.createRadialGradient(cx, cy, radius * 0.9, cx, cy, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.6)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    glow = Gallery.layer(ctx, function (c) {
      const r = c.createRadialGradient(cx, cy, 0, cx, cy, radius * 1.05);
      r.addColorStop(0, 'rgba(60, 160, 170, 0.34)');
      r.addColorStop(0.6, 'rgba(30, 90, 100, 0.14)');
      r.addColorStop(1, 'rgba(20, 60, 70, 0)');
      c.fillStyle = r;
      c.fillRect(0, 0, w, h);
    });
  }

  function draw(ctx, size, dt, time) {
    const k = Math.min(1, time / (CYCLE - 30));
    const ease = k * k * (3 - 2 * k);
    const heat = 1 - 0.86 * ease; // the light dies over the piece

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = heat * heat;
    ctx.drawImage(glow, 0, 0, size.width, size.height);

    const m = M_START + M_RATE * time;
    const teal = new Path2D();
    const silver = new Path2D();
    for (let i = 0; i < PEGS; i++) {
      const jf = (((i * m) % PEGS) + PEGS) % PEGS;
      const j0 = Math.floor(jf);
      const f = jf - j0;
      const j1 = (j0 + 1) % PEGS;
      const ex = pegX[j0] + (pegX[j1] - pegX[j0]) * f;
      const ey = pegY[j0] + (pegY[j1] - pegY[j0]) * f;
      const p = i % 5 === 0 ? silver : teal;
      p.moveTo(pegX[i], pegY[i]);
      p.lineTo(ex, ey);
    }
    ctx.lineWidth = Math.max(0.7, 0.9 * unit);
    ctx.globalAlpha = 0.2 + 0.8 * heat;
    ctx.strokeStyle = 'rgba(40, 150, 160, 0.3)';
    ctx.stroke(teal);
    ctx.strokeStyle = 'rgba(214, 226, 232, 0.3)';
    ctx.stroke(silver);

    // The pegs: each an ember that flickers, and goes out when the fire has died past its share.
    const bright = new Path2D();
    const faint = new Path2D();
    for (let i = 0; i < PEGS; i++) {
      if (life[i] < ease * 0.97) continue;
      const fl = 0.5 + 0.5 * Math.sin(time * flick[i * 2] + flick[i * 2 + 1]);
      const r = (1.1 + 1.8 * fl) * unit;
      const p = fl > 0.6 ? bright : faint;
      p.moveTo(pegX[i] + r, pegY[i]);
      p.arc(pegX[i], pegY[i], r, 0, TAU);
    }
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = 'rgba(226, 236, 240, 0.95)';
    ctx.fill(bright);
    ctx.fillStyle = 'rgba(70, 170, 180, 0.6)';
    ctx.fill(faint);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
