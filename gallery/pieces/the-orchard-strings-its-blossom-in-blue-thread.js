// The Orchard Strings Its Blossom in Blue Thread: string art of straight chords around a
// circle with a slowly changing multiplier, read as an orchard in bloom at night, in
// deep blues with one warm accent. Each tree's crown is a circle with points set
// round it, and a straight thread joins each point at angle A to the point at angle A
// times a multiplier. As the multiplier drifts, the threads sweep through shapes like
// blossom opening and closing. Rows of trees stand one behind another under a deep
// blue night, from a far row of small crowns fading into the haze to a near row of
// large bright ones. Each tree has its own size, lean and multiplier, drifting at its
// own pace out of step with the others, and one tree glows warm.
// The threads used to be added onto the sky ('lighter'), which is slow to draw for
// this many crowns. They are now laid over the sky in a colour that already
// includes the sky behind their row, which looks the same. On dense screens a
// thread is one screen pixel wide and laid stronger, rather than two pixels wide:
// a wide stroke that crosses itself many times is slow to draw.
(function () {
  'use strict';

  const DEFAULT_SEED = 3377;
  const SKY_TOP = '#050a22';
  const SKY_BOTTOM = '#10234f';
  const SKY_TOP_RGB = [5, 10, 34];
  const SKY_BOTTOM_RGB = [16, 35, 79];
  const GROUND = '#08122e';
  const THREAD = [88, 150, 226]; // laid at 0.5 strength in the near row
  const RING = [88, 150, 226]; // at 0.3 strength
  const TRUNK = [40, 74, 140]; // at 0.85 strength in the near row
  const WARM_THREAD = [255, 182, 104]; // at 0.62 strength
  const WARM_RING = [255, 182, 104]; // at 0.4 strength
  const CHORDS = 96; // threads per tree
  const MULTIPLIER_MIN = 0.7; // each multiplier drifts slowly between these
  const MULTIPLIER_MAX = 5.6;
  const PERIOD = 300; // seconds for a multiplier to make one slow round, on average
  const ROWS = 4;
  const RADIUS_NEAR = 0.14; // the near row's crown radius, as a fraction of the window's size
  const RADIUS_FAR = 0.03; // the far row's
  const HORIZON = 0.52; // the far row's base, as a fraction of the height
  const NEAR_BASE = 0.95; // the near row's base
  const FAR_STRENGTH = 0.3; // the far row's threads, against 1 for the near row
  const HAZE = 0.6; // how far the far row's colours fade toward the sky

  // Add ?seed=<number> to the URL for a different orchard.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  // The points round a unit circle, the same for every crown.
  const pointX = new Float64Array(CHORDS);
  const pointY = new Float64Array(CHORDS);
  for (let i = 0; i < CHORDS; i++) {
    pointX[i] = Math.cos((i / CHORDS) * Math.PI * 2);
    pointY[i] = Math.sin((i / CHORDS) * Math.PI * 2);
  }

  let trees = []; // far rows first
  let background = null; // sky, ground and mist, drawn once
  let threadWidth = 1; // one screen pixel

  // The sky's colour at a height, as [r, g, b].
  function skyAt(y, size) {
    const f = Math.min(1, Math.max(0, y / size.height));
    return SKY_TOP_RGB.map(function (v, k) {
      return v + (SKY_BOTTOM_RGB[k] - v) * f;
    });
  }

  // A colour faded toward the sky by `haze`, then with the sky added, as 'rgba()'.
  // Laid over that sky at `alpha`, it shows as the colour added onto the sky.
  function threadColour(rgb, sky, haze, alpha) {
    return 'rgba(' + rgb.map(function (v, k) {
      const faded = v + (sky[k] - v) * haze;
      return Math.min(255, Math.round(faded + sky[k]));
    }).join(', ') + ', ' + Math.min(1, alpha).toFixed(3) + ')';
  }

  // Sets the trees in rows from far to near, each row wide enough to cross the
  // window. Each tree gets its own start and pace in the multiplier's slow round,
  // and one near the middle of a near row is chosen to glow warm.
  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    const unit = Math.min(size.height, size.width * 1.2);
    const density = ctx.canvas.width / size.width;
    threadWidth = 1 / density;
    // A thinner thread is laid stronger to keep its light; by half the thinning, since
    // a fine bright line already reads brighter than a wide faint one.
    const boost = 1 + (density - 1) / 2;
    trees = [];
    for (let row = 0; row < ROWS; row++) {
      const near = row / (ROWS - 1); // 0 for the far row, 1 for the near row
      const radius = unit * (RADIUS_FAR + (RADIUS_NEAR - RADIUS_FAR) * Math.pow(near, 1.3));
      const spacing = radius * (2.9 - 0.5 * near);
      const count = Math.max(2, Math.ceil(size.width / spacing) + 1);
      const step = (size.width + spacing) / count;
      const offset = rng.range(-0.5, 0) * step;
      const baseY = size.height * (HORIZON + (NEAR_BASE - HORIZON) * Math.pow(near, 1.2));
      const haze = HAZE * (1 - near);
      const strength = FAR_STRENGTH + (1 - FAR_STRENGTH) * near;
      const sky = skyAt(baseY - radius * 1.75, size);
      const thread = threadColour(THREAD, sky, haze, 0.5 * strength * boost);
      const warmThread = threadColour(WARM_THREAD, sky, haze, 0.62 * strength * boost);
      const trunk = 'rgba(' + TRUNK.map(function (v, k) {
        return Math.round(v + (sky[k] - v) * haze);
      }).join(', ') + ', ' + (0.85 * strength).toFixed(3) + ')';
      for (let i = 0; i < count; i++) {
        const r = radius * rng.range(0.82, 1.18);
        const stem = r * rng.range(0.6, 0.9);
        const lean = rng.range(-0.12, 0.12);
        const x = offset + (i + 0.5 + rng.range(-0.25, 0.25)) * step;
        const y = baseY + rng.range(-0.008, 0.008) * size.height;
        trees.push({
          row: row,
          baseX: x,
          baseY: y,
          x: x + lean * stem, // the crown's centre, over the leaning trunk's top
          y: y - stem - r,
          r: r,
          phase: rng.range(0, Math.PI * 2),
          pace: rng.range(0.85, 1.15), // this tree's speed round the multiplier's round
          warm: false,
          thread: thread,
          warmThread: warmThread,
          trunk: trunk,
          ring: 'rgba(' + RING.join(', ') + ', ' + Math.min(1, 0.3 * strength * boost).toFixed(3) + ')',
          warmRing: 'rgba(' + WARM_RING.join(', ') + ', ' + Math.min(1, 0.4 * strength * boost).toFixed(3) + ')',
        });
      }
    }

    // The warm tree: in the row before the near one, the crown nearest the middle.
    let best = null;
    for (const tree of trees) {
      if (tree.row !== ROWS - 2) continue;
      if (!best || Math.abs(tree.x - size.width / 2) < Math.abs(best.x - size.width / 2)) best = tree;
    }
    best.warm = true;

    background = background || document.createElement('canvas');
    background.width = ctx.canvas.width;
    background.height = ctx.canvas.height;
    const c = background.getContext('2d');
    c.setTransform(density, 0, 0, density, 0, 0);
    paintBackground(c, size);
  }

  // The night sky, the ground from the far row's base down, and a soft mist along
  // the far rows.
  function paintBackground(c, size) {
    const horizon = size.height * (HORIZON - 0.01);
    Gallery.fillLinearSky(c, size, SKY_TOP, SKY_BOTTOM);
    const ground = c.createLinearGradient(0, horizon, 0, size.height);
    ground.addColorStop(0, 'rgba(8, 18, 46, 0.4)');
    ground.addColorStop(0.5, GROUND);
    ground.addColorStop(1, GROUND);
    c.fillStyle = ground;
    c.fillRect(0, horizon, size.width, size.height - horizon);
    const top = horizon - size.height * 0.12;
    const bottom = horizon + size.height * 0.08;
    const mist = c.createLinearGradient(0, top, 0, bottom);
    mist.addColorStop(0, 'rgba(40, 70, 130, 0)');
    mist.addColorStop(0.6, 'rgba(40, 70, 130, 0.2)');
    mist.addColorStop(1, 'rgba(40, 70, 130, 0)');
    c.fillStyle = mist;
    c.fillRect(0, top, size.width, bottom - top);
  }

  // The multiplier of a tree at a time: it swings slowly between its limits.
  function multiplierAt(tree, time) {
    const swing = 0.5 - 0.5 * Math.cos((2 * Math.PI * time * tree.pace) / PERIOD + tree.phase);
    return MULTIPLIER_MIN + (MULTIPLIER_MAX - MULTIPLIER_MIN) * swing;
  }

  function drawTree(ctx, tree, time) {
    const m = multiplierAt(tree, time);

    // The trunk, below the crown.
    ctx.strokeStyle = tree.trunk;
    ctx.lineWidth = Math.max(1, tree.r * 0.09);
    ctx.beginPath();
    ctx.moveTo(tree.baseX, tree.baseY);
    ctx.lineTo(tree.x, tree.y + tree.r);
    ctx.stroke();

    // The crown's ring, then its threads.
    ctx.lineWidth = threadWidth;
    ctx.strokeStyle = tree.warm ? tree.warmRing : tree.ring;
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = tree.warm ? tree.warmThread : tree.thread;
    ctx.lineWidth = threadWidth;
    ctx.beginPath();
    for (let i = 0; i < CHORDS; i++) {
      const b = (i / CHORDS) * Math.PI * 2 * m;
      ctx.moveTo(tree.x + pointX[i] * tree.r, tree.y + pointY[i] * tree.r);
      ctx.lineTo(tree.x + Math.cos(b) * tree.r, tree.y + Math.sin(b) * tree.r);
    }
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    ctx.drawImage(background, 0, 0, size.width, size.height);
    ctx.lineCap = 'round';
    for (const tree of trees) {
      drawTree(ctx, tree, time);
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
