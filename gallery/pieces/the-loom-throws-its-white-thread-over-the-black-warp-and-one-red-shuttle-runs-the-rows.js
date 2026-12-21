// The Loom Throws Its White Thread Over the Black Warp and One Red Shuttle Runs the Rows: Truchet tiles that rotate in
// ripples, read as a loom weaving cloth, in black, white and a single red. The cloth is a floor of square tiles,
// each holding two quarter-circle arcs, so the arcs of neighbouring tiles run on into winding white threads over
// black. Now and then a shuttle passes and sends a ring outward. As the ring crosses a tile, the tile turns a quarter
// and keeps its new turn, and it flares red at the crest, then cools through dark red back to white, so every ring
// leaves a long wake of red thread across the weave. A fine black warp and weft is laid over the whole window like the
// grain of cloth, so the arcs read as thread and not as line.
(function () {
  'use strict';

  const DEFAULT_SEED = 8123;
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  const ripples = Gallery.createTruchetRipples({
    seed: seed,
    rng: Gallery.createRandom(seed),
    tileFraction: 0.045, // tile size as a fraction of the shorter side
    dropEvery: 4.5, // seconds between shuttle passes, on average
    maxDrops: 8,
    ringSpeed: 0.08, // the ring's speed, in shorter sides per second
    ringLife: 16,
    cool: 0.3,
    turnTime: 1.7,
    ground: '#050506',
    floor: [226, 222, 212], // the colour of a tile at rest, white thread
    warm: [170, 28, 40], // dark red
    hot: [244, 26, 46], // vivid red
  });

  let weave = null;

  function setup(ctx, size) {
    ripples.setup(ctx, size);
    const w = size.width;
    const h = size.height;
    const unit = Math.max(0.8, Math.min(w, h) / 800);
    const step = 3.6 * unit;
    const c = document.createElement('canvas');
    c.width = ctx.canvas.width;
    c.height = ctx.canvas.height;
    const wc = c.getContext('2d');
    wc.setTransform(ctx.getTransform());
    wc.strokeStyle = 'rgba(0, 0, 0, 0.42)';
    wc.lineWidth = Math.max(0.8, 1.2 * unit);
    const p = new Path2D();
    for (let x = 0.5; x < w; x += step) { p.moveTo(x, 0); p.lineTo(x, h); }
    for (let y = 0.5; y < h; y += step) { p.moveTo(0, y); p.lineTo(w, y); }
    wc.stroke(p);
    const g = wc.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(3, 3, 4, 0)');
    g.addColorStop(1, 'rgba(3, 3, 4, 0.6)');
    wc.fillStyle = g;
    wc.fillRect(0, 0, w, h);
    weave = c;
  }

  function draw(ctx, size, dt, time) {
    ripples.draw(ctx, size, dt, time);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(weave, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
