// A Tide of Heat Through the Glass: Truchet tiles of molten glass. Each tile
// turns a quarter as a ring of heat passes under it, and rings spread slowly
// from three points. Each arc is drawn with a wide, faint glow under a
// bright core, and tiles under a ring grow hotter. Colour follows a sunset
// from violet at the top to orange at the bottom, over a dark glass ground.
(function () {
  'use strict';

  const DEFAULT_SEED = 8181;
  const BACKGROUND = '#120a1a';
  const SUNSET = Gallery.palettes.sunset;
  const TILE_FRACTION = 0.085; // tile size as a fraction of the shorter side
  const CENTRE_COUNT = 3;
  const PERIOD_MIN = 12; // seconds between one centre's rings
  const PERIOD_MAX = 18;
  const RING_SPEED = 24; // pixels per second
  const RING_WIDTH_TILES = 0.9; // width of a ring's band, in tile widths

  // Add ?seed=<number> to the URL for a different tide.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const centres = Gallery.createRingCentres(Gallery.createRandom(seed), CENTRE_COUNT, PERIOD_MIN, PERIOD_MAX);

  let tiles = [];
  let tileSize = 0;

  function setup(ctx, size) {
    const layout = Gallery.createTruchetTiles(seed, size, TILE_FRACTION);
    tiles = layout.tiles;
    tileSize = layout.tileSize;
    for (const tile of tiles) {
      tile.colour = Gallery.paletteAt(SUNSET, tile.cy / size.height);
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);

    const rings = Gallery.ringsAt(centres, time, size, RING_SPEED);
    const ringWidth = tileSize * RING_WIDTH_TILES;
    const half = tileSize / 2;
    ctx.lineCap = 'round';

    for (const tile of tiles) {
      const wave = Gallery.ringWave(tile, rings, ringWidth);

      ctx.save();
      ctx.translate(tile.cx, tile.cy);
      ctx.rotate((tile.base + wave) * (Math.PI / 2));
      ctx.strokeStyle = tile.colour;

      // Glow, then a hot core. Tiles under a ring burn brighter.
      ctx.globalAlpha = 0.12 + 0.2 * wave;
      ctx.lineWidth = tileSize * 0.26;
      Gallery.strokeTruchetArcs(ctx, half);

      ctx.globalAlpha = 0.35 + 0.65 * wave;
      ctx.lineWidth = tileSize * 0.06;
      Gallery.strokeTruchetArcs(ctx, half);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
