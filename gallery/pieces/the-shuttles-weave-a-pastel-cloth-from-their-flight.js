// The Shuttles Weave a Pastel Cloth from Their Flight: a boids flocking simulation, read as a
// loom weaving cloth, in pastel colours on a pale ground. Each bird is a shuttle that follows
// the flocking rules, steering with its neighbours, keeping clear of them and drawing close to
// them, but the loom keeps it flying across the cloth, to the right or to the left. Each leaves
// a thread behind, and the threads lie across a pale warp of fine vertical lines, passing
// over one warp thread and under the next in the way of plain weave. As the flock keeps
// crossing, the bare warp fills with coloured cloth. When the cloth is full the piece fades and
// begins again on bare warp.
(function () {
  'use strict';

  const DEFAULT_SEED = 6060;
  const GROUND = '#f5f0e7';
  const WARP = '#e3dccf';
  const WARP_SHADE = 'rgba(160, 148, 130, 0.35)';
  const PASTELS = ['#f2b8b5', '#f7d9a8', '#f5e7a1', '#bfe3d0', '#b9d4f0', '#d6c4ec'];
  const SPACING = 7; // pixels between warp threads, and between rows of the weave
  const WARP_WIDTH = 2.6;
  const WEFT_WIDTH = 3.4;
  const SPEED = 38; // pixels per second a shuttle travels
  const RULES = {
    neighbourRange: 90,
    separationRange: 22,
    align: 0.9,
    cohere: 0.12,
    separate: 40,
    minSpeed: SPEED * 0.85,
    maxSpeed: SPEED * 1.15,
  };
  const LEVEL = 0.9; // how firmly the loom turns a bird toward flying straight across, per second
  const CYCLE = 150; // seconds before the piece fades and starts again

  // Add ?seed=<number> to the URL for a different weave.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let birds = [];

  function setup(ctx, size) {
    Gallery.fillBackground(ctx, size, GROUND);
    // The bare warp: fine vertical threads.
    ctx.lineWidth = WARP_WIDTH;
    ctx.strokeStyle = WARP;
    ctx.beginPath();
    for (let x = SPACING / 2; x < size.width; x += SPACING) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size.height);
    }
    ctx.stroke();

    const rng = Gallery.createRandom(seed);
    const count = Math.min(140, Math.max(60, Math.round((size.width * size.height) / 7500)));
    birds = Gallery.createBoids(rng, size, {
      count: count,
      minSpeed: RULES.minSpeed,
      maxSpeed: RULES.maxSpeed,
      colourOf: function (r) {
        return r.pick(PASTELS);
      },
    });
    for (const b of birds) {
      b.dir = rng.next() < 0.5 ? -1 : 1; // the way across the cloth this shuttle flies
      b.px = b.x;
      b.py = b.y;
    }
  }

  // The loom keeps each shuttle flying across, whatever the flock is doing.
  function guide(dt) {
    for (const b of birds) {
      b.vy *= 1 - Math.min(1, LEVEL * dt);
      const side = Math.abs(b.vx) < SPEED * 0.4 ? b.dir * SPEED * 0.4 : b.vx;
      b.vx += (b.dir * SPEED - side) * Math.min(1, LEVEL * dt) * 0.5 + 0;
    }
  }

  function draw(ctx, size, dt, time) {
    for (const b of birds) {
      b.px = b.x;
      b.py = b.y;
    }
    Gallery.stepBoids(birds, size, dt, RULES);
    guide(dt);

    ctx.lineCap = 'butt';
    for (const b of birds) {
      // A bird that wrapped round the window's edge starts a new thread.
      if (Math.abs(b.x - b.px) > size.width / 2 || Math.abs(b.y - b.py) > size.height / 2) continue;

      ctx.strokeStyle = b.colour;
      ctx.lineWidth = WEFT_WIDTH;
      ctx.beginPath();
      ctx.moveTo(b.px, b.py);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // Where the thread crosses a warp thread, plain weave takes it over one and under the next:
      // on the 'under' crossings the warp is laid back on top of the thread.
      const kFrom = Math.floor(b.px / SPACING);
      const kTo = Math.floor(b.x / SPACING);
      if (kFrom !== kTo) {
        const k = Math.max(kFrom, kTo);
        const row = Math.floor(b.y / SPACING);
        if ((k + row) % 2 === 0) {
          const wx = k * SPACING + SPACING / 2;
          ctx.strokeStyle = WARP;
          ctx.lineWidth = WARP_WIDTH;
          ctx.beginPath();
          ctx.moveTo(wx, row * SPACING);
          ctx.lineTo(wx, (row + 1) * SPACING);
          ctx.stroke();
          ctx.strokeStyle = WARP_SHADE;
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.moveTo(wx + WARP_WIDTH / 2, row * SPACING);
          ctx.lineTo(wx + WARP_WIDTH / 2, (row + 1) * SPACING);
          ctx.stroke();
        }
      }
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
