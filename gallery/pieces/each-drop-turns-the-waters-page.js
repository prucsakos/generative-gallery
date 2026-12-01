// Each Drop Turns the Water's Page: rain falls on a lake, and each drop sends
// a ring outward. The lake is a Truchet pattern: every square tile holds two
// quarter-circle arcs, and a tile turns a quarter as a ring passes under it.
// The tile at a ring's crest turns red.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 1212;
  const BACKGROUND = '#0c0c0c';
  const INK = '#f4f2ee';
  const RED = '#d7261e';
  const RING_COLOR = 'rgba(244, 242, 238, 0.12)';
  const TILE_FRACTION = 0.1; // tile size as a fraction of the shorter side
  const DROP_COUNT = 5;
  const PERIOD_MIN = 9; // seconds between one drop's rings
  const PERIOD_MAX = 14;
  const RING_SPEED = 45; // pixels per second
  const RING_WIDTH_TILES = 0.6; // width of a ring's band, in tile widths
  const CREST = 0.85; // a tile whose turn exceeds this is drawn red

  // Add ?seed=<number> to the URL for different drops and tile turns.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const drops = Gallery.createRingCentres(Gallery.createRandom(seed), DROP_COUNT, PERIOD_MIN, PERIOD_MAX);

  let tiles = [];
  let tileSize = 0;

  function setup(ctx, size) {
    const layout = Gallery.createTruchetTiles(seed, size, TILE_FRACTION);
    tiles = layout.tiles;
    tileSize = layout.tileSize;
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);

    const rings = Gallery.ringsAt(drops, time, size, RING_SPEED);
    const ringWidth = tileSize * RING_WIDTH_TILES;
    const half = tileSize / 2;

    // Faint circles mark where each ring currently is.
    ctx.strokeStyle = RING_COLOR;
    ctx.lineWidth = 1;
    for (const ring of rings) {
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.radius, 0, TAU);
      ctx.stroke();
    }

    ctx.lineWidth = tileSize * 0.09;
    for (const tile of tiles) {
      const wave = Gallery.ringWave(tile, rings, ringWidth);

      ctx.save();
      ctx.translate(tile.cx, tile.cy);
      ctx.rotate((tile.base + wave) * (Math.PI / 2));
      ctx.strokeStyle = wave > CREST ? RED : INK;
      Gallery.strokeTruchetArcs(ctx, half);
      ctx.restore();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
