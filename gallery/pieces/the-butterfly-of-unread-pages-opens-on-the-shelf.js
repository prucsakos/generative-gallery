// The Butterfly of Unread Pages Opens on the Shelf: a strange attractor drawn point by point, read
// as a library of unread books, in ivory lines on deep indigo. The Lorenz attractor is a
// path that follows three simple formulas, never repeats and never settles, and it winds round
// two lobes like a pair of open books. Thirty paths start almost together, and each is drawn
// point by point as an ivory line, the newest end bright and the older stretch fading, so the
// paths cling together at first and then part and wander differently. The whole figure turns
// slowly about its upright axis, as if it were a pair of books on a lectern. Behind it, faint
// shelves hold rows of book spines that nobody has taken down.
(function () {
  'use strict';

  const DEFAULT_SEED = 3921;
  const SIGMA = 10; // the three constants of the Lorenz formulas
  const RHO = 28;
  const BETA = 8 / 3;
  const PATHS = 30;
  const TRAIL = 900; // points kept in each path
  const STEPS_PER_FRAME = 3;
  const STEP = 0.0042; // time advanced by each step of the formulas
  const TURN_SPEED = 0.045; // radians per second the figure turns
  const INDIGO_TOP = '#181049';
  const INDIGO_BOTTOM = '#090531';
  const IVORY = [244, 236, 214];
  const SHELVES = 7;
  const BANDS = 8; // slices of each trail, from faint old to bright new

  // Add ?seed=<number> to the URL for a different set of starting points.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let paths = [];
  let spines = []; // for each shelf, a list of [x, width, height] as fractions
  let shelfEdges = [];

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    paths = [];
    // Start every path within a hair of the same point, then let the formulas pull them apart.
    const sx = rng.range(-5, 5);
    const sy = rng.range(-5, 5);
    const sz = rng.range(15, 25);
    for (let i = 0; i < PATHS; i++) {
      const p = { x: sx + i * 0.0012, y: sy, z: sz, trail: new Float32Array(TRAIL * 3), count: 0, head: 0 };
      // Run each path a while first, so it already lies on the attractor.
      for (let k = 0; k < 800; k++) advance(p);
      paths.push(p);
    }

    spines = [];
    shelfEdges = [];
    for (let s = 0; s < SHELVES; s++) {
      const row = [];
      let x = 0;
      while (x < 1) {
        const width = rng.range(0.006, 0.016);
        row.push([x, width, rng.range(0.55, 0.92)]);
        x += width + rng.range(0, 0.002);
      }
      spines.push(row);
      shelfEdges.push(s);
    }
  }

  // One step of the Lorenz formulas by the midpoint rule.
  function advance(p) {
    const dx = SIGMA * (p.y - p.x);
    const dy = p.x * (RHO - p.z) - p.y;
    const dz = p.x * p.y - BETA * p.z;
    const mx = p.x + dx * STEP * 0.5;
    const my = p.y + dy * STEP * 0.5;
    const mz = p.z + dz * STEP * 0.5;
    p.x += SIGMA * (my - mx) * STEP;
    p.y += (mx * (RHO - mz) - my) * STEP;
    p.z += (mx * my - BETA * mz) * STEP;
  }

  function record(p) {
    const i = p.head * 3;
    p.trail[i] = p.x;
    p.trail[i + 1] = p.y;
    p.trail[i + 2] = p.z;
    p.head = (p.head + 1) % TRAIL;
    if (p.count < TRAIL) p.count++;
  }

  function ivory(alpha) {
    return 'rgba(' + IVORY[0] + ', ' + IVORY[1] + ', ' + IVORY[2] + ', ' + alpha + ')';
  }

  // The faint shelves with their rows of spines.
  function drawShelves(ctx, size) {
    const top = size.height * 0.06;
    const gap = (size.height * 0.9) / SHELVES;
    ctx.lineWidth = 1;
    ctx.strokeStyle = ivory(0.1);
    ctx.beginPath();
    for (let s = 0; s < SHELVES; s++) {
      const floor = top + (s + 1) * gap;
      ctx.moveTo(0, floor);
      ctx.lineTo(size.width, floor);
      for (const sp of spines[s]) {
        const x = sp[0] * size.width;
        const wd = sp[1] * size.width;
        const ht = sp[2] * gap * 0.9;
        ctx.rect(x, floor - ht, wd, ht);
      }
    }
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, INDIGO_TOP, INDIGO_BOTTOM);
    drawShelves(ctx, size);

    for (const p of paths) {
      for (let k = 0; k < STEPS_PER_FRAME; k++) {
        advance(p);
        record(p);
      }
    }

    // The figure turns about its upright axis. Heights run up the screen, and the sideways
    // spread is stretched a little, since the attractor is narrow.
    const turn = time * TURN_SPEED;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const sy = (size.height * 0.9) / 50;
    const sx = sy * 1.9;
    const cx = size.width / 2;
    const cy = size.height * 0.52;

    // The paths add their light, so where they cling together the figure glows, and where they part it thins.
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const p of paths) {
      if (p.count < 2) continue;
      const first = (p.head - p.count + TRAIL) % TRAIL;
      const per = Math.ceil(p.count / BANDS);
      for (let b = 0; b < BANDS; b++) {
        const from = b * per;
        const to = Math.min(p.count - 1, (b + 1) * per);
        if (from >= to) break;
        const age = (b + 1) / BANDS;
        ctx.strokeStyle = ivory(0.012 + 0.2 * age * age * age);
        // The newest slices also get a soft wide halo.
        ctx.lineWidth = b >= BANDS - 2 ? 1.5 : 1.1;
        ctx.beginPath();
        for (let i = from; i <= to; i++) {
          const j = ((first + i) % TRAIL) * 3;
          const x = p.trail[j];
          const y = p.trail[j + 1];
          const z = p.trail[j + 2];
          const px = cx + (x * cos - y * sin) * sx;
          const py = cy - (z - 25) * sy;
          if (i === from) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        if (b >= BANDS - 2) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 214, 150, ' + (0.035 * age).toFixed(3) + ')';
          ctx.lineWidth = 6;
          ctx.stroke();
          ctx.restore();
        }
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
