// Frost Writes What the Breath Forgets: Truchet tiles in pale monochrome.
// Each tile turns a quarter as a ring passes under it. Rings spread slowly
// from three points, as frost forms outward from a breath on cold glass.
// A fixed fine grain lies over everything, like the texture of the pane.
(function () {
  'use strict';

  const DEFAULT_SEED = 4848;
  const BACKGROUND = '#18212a';
  const INK = '#e6edf2';
  const TILE_FRACTION = 0.075; // tile size as a fraction of the shorter side
  const CENTRE_COUNT = 3;
  const PERIOD_MIN = 12; // seconds between one centre's rings
  const PERIOD_MAX = 18;
  const RING_SPEED = 28; // pixels per second
  const RING_WIDTH_TILES = 0.9; // width of a ring's band, in tile widths
  const GRAIN_SIZE = 96; // side of the repeating grain tile, in pixels
  const GRAIN_ALPHA = 0.08;

  // Add ?seed=<number> to the URL for a different pattern of frost.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const centres = Gallery.createRingCentres(Gallery.createRandom(seed), CENTRE_COUNT, PERIOD_MIN, PERIOD_MAX);

  let tiles = [];
  let tileSize = 0;
  let grainPattern = null;

  function setup(ctx, size) {
    const layout = Gallery.createTruchetTiles(seed, size, TILE_FRACTION);
    tiles = layout.tiles;
    tileSize = layout.tileSize;
    grainPattern = Gallery.createGrainPattern(ctx, seed + 1, GRAIN_SIZE);
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);

    const rings = Gallery.ringsAt(centres, time, size, RING_SPEED);
    const ringWidth = tileSize * RING_WIDTH_TILES;
    const half = tileSize / 2;

    ctx.lineWidth = tileSize * 0.06;
    ctx.lineCap = 'round';
    for (const tile of tiles) {
      const wave = Gallery.ringWave(tile, rings, ringWidth);

      // Tiles under a ring are brighter, so the frost reads as a ripple.
      ctx.save();
      ctx.translate(tile.cx, tile.cy);
      ctx.rotate((tile.base + wave) * (Math.PI / 2));
      ctx.globalAlpha = 0.3 + 0.7 * wave;
      ctx.strokeStyle = INK;
      Gallery.strokeTruchetArcs(ctx, half);
      ctx.restore();
    }

    ctx.globalAlpha = GRAIN_ALPHA;
    ctx.fillStyle = grainPattern;
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
