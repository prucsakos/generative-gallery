// A Plume of Colour in Still Water: a Clifford attractor drawn point by point,
// in pastel. Each point follows from the last through two sine-cosine
// formulas, so the sequence wanders without repeating. The colour depends on
// where each point lies around the centre, so the points gather into plumes,
// like ink released into still water. Points are drawn with multiply
// blending over a pale ground, so colours deepen where they overlap.
(function () {
  'use strict';

  const DEFAULT_SEED = 5050;
  const BACKGROUND = '#f5f2ec';
  const VEIL = 'rgba(245, 242, 236, 0.012)'; // slow fade, so plumes linger
  const PALETTE = Gallery.palettes.pastel;
  const POINTS_PER_FRAME = 1500; // fewer, darker points than the first version, which ran too slowly
  const POINT_SIZE = 1.6; // side of each point's small square, close to the area of a 0.9 pixel circle
  const POINT_ALPHA = 0.58;
  const EXTENT = 2.6; // the attractor's values lie roughly in [-EXTENT, EXTENT]
  const DRIFT_SPEED = 0.025; // how fast the constants change, per second

  // Add ?seed=<number> to the URL for a different starting point.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // The walker's state, kept between frames.
  let x = random.range(-0.5, 0.5);
  let y = random.range(-0.5, 0.5);

  // The constants of the map at a time, each drifting around a chaotic value.
  function constantsAt(time) {
    return {
      a: -1.4 + 0.1 * Math.sin(DRIFT_SPEED * time),
      b: 1.6 + 0.08 * Math.sin(DRIFT_SPEED * 0.7 * time + 1),
      c: 1.0 + 0.1 * Math.sin(DRIFT_SPEED * 0.5 * time + 2),
      d: 0.7 + 0.1 * Math.sin(DRIFT_SPEED * 0.9 * time + 3),
    };
  }

  // Which palette colour a point has, from its angle around the centre.
  function colourIndexFor(px, py) {
    const turn = (Math.atan2(py, px) + Math.PI) / (Math.PI * 2);
    return Math.floor(turn * PALETTE.length) % PALETTE.length;
  }

  // The points of one frame, sorted into one list per colour, so the colour is set once
  // for each list and every point is a single small rectangle.
  const batches = PALETTE.map(function () {
    return new Float32Array(POINTS_PER_FRAME * 2);
  });
  const batchLengths = new Int32Array(PALETTE.length);

  function setup(ctx, size) {
    Gallery.fillBackground(ctx, size, BACKGROUND);
  }

  function draw(ctx, size, dt, time) {
    ctx.globalCompositeOperation = 'source-over';
    Gallery.fillBackground(ctx, size, VEIL);

    const k = constantsAt(time);
    const scale = (Math.min(size.width, size.height) / 2) / EXTENT;
    const cx = size.width / 2;
    const cy = size.height / 2;

    batchLengths.fill(0);
    for (let i = 0; i < POINTS_PER_FRAME; i++) {
      const nextX = Math.sin(k.a * y) + k.c * Math.cos(k.a * x);
      const nextY = Math.sin(k.b * x) + k.d * Math.cos(k.b * y);
      x = nextX;
      y = nextY;

      const c = colourIndexFor(x, y);
      const list = batches[c];
      list[batchLengths[c]++] = cx + x * scale - POINT_SIZE / 2;
      list[batchLengths[c]++] = cy - y * scale - POINT_SIZE / 2;
    }

    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = POINT_ALPHA;
    for (let c = 0; c < PALETTE.length; c++) {
      const list = batches[c];
      ctx.fillStyle = PALETTE[c];
      for (let n = 0; n < batchLengths[c]; n += 2) {
        ctx.fillRect(list[n], list[n + 1], POINT_SIZE, POINT_SIZE);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
