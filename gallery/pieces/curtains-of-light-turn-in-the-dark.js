// Curtains of Light Turn in the Dark: Truchet tiles drawn as the northern
// lights. Instead of rings from points, the ripples are bands that drift
// slowly across the window, so the tiles turn in the shape of curtains of
// light. Each tile's colour follows the neon palette along the band, and the
// tiles at a band's crest burn brightest, over a near-black sky.
(function () {
  'use strict';

  const DEFAULT_SEED = 2727;
  const BACKGROUND = '#05060c';
  const NEON = Gallery.palettes.neon;
  const TILE_FRACTION = 0.07; // tile size as a fraction of the shorter side
  const BAND_SPACING = 0.0075; // how close together the bands are, per pixel
  const BAND_SPEED = 0.18; // radians per second the bands drift
  const SWAY_SPACING = 0.0035; // how much each band bends across the window

  // Add ?seed=<number> to the URL for a different pattern of light.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let tiles = [];
  let tileSize = 0;

  function setup(ctx, size) {
    const layout = Gallery.createTruchetTiles(seed, size, TILE_FRACTION);
    tiles = layout.tiles;
    tileSize = layout.tileSize;
  }

  // How much a tile is turned by the bands, from 0 to 1. Each band is a sine
  // ridge that bends with the window's horizontal position, so the curtains
  // are not straight.
  function bandAt(tile, time) {
    const ridge = Math.sin(tile.cy * BAND_SPACING - tile.cx * SWAY_SPACING - time * BAND_SPEED);
    return 0.5 + 0.5 * ridge;
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);

    const half = tileSize / 2;
    ctx.lineCap = 'round';
    for (const tile of tiles) {
      const wave = bandAt(tile, time);
      // The neon colour depends on where the tile sits along the band.
      const colour = Gallery.paletteAt(NEON, (wave + tile.cx / size.width) / 2);

      ctx.save();
      ctx.translate(tile.cx, tile.cy);
      ctx.rotate((tile.base + wave) * (Math.PI / 2));
      ctx.strokeStyle = colour;

      // A soft glow, then the bright core. Crests burn brighter.
      ctx.globalAlpha = 0.1 + 0.25 * wave;
      ctx.lineWidth = tileSize * 0.24;
      Gallery.strokeTruchetArcs(ctx, half);

      ctx.globalAlpha = 0.3 + 0.7 * wave;
      ctx.lineWidth = tileSize * 0.05;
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
