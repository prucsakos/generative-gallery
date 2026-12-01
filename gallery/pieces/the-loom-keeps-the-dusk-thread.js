// The Loom Keeps the Dusk Thread: Truchet tiles woven as cloth. Each tile
// turns a quarter as a ring passes under it, and rings spread slowly from
// three points, as if the loom were moving a shuttle across the warp.
// Tile colour follows a sunset gradient from violet at the top to orange at
// the bottom. Faint vertical warp threads run over everything.
(function () {
  'use strict';

  const DEFAULT_SEED = 5151;
  const TILE_FRACTION = 0.08; // tile size as a fraction of the shorter side
  const CENTRE_COUNT = 3;
  const PERIOD_MIN = 12; // seconds between one centre's rings
  const PERIOD_MAX = 18;
  const RING_SPEED = 26; // pixels per second
  const RING_WIDTH_TILES = 0.9; // width of a ring's band, in tile widths
  const WARP_SPACING = 9; // pixels between warp threads
  const WARP_COLOR = 'rgba(255, 236, 222, 0.05)';
  const SKY_TOP = '#1a0f2e';
  const SKY_BOTTOM = '#2b1420';

  // Gradient stops from top to bottom, as [r, g, b].
  const SUNSET = [
    [88, 52, 150], // violet
    [150, 62, 140], // plum
    [214, 84, 110], // rose
    [246, 128, 84], // coral
    [255, 170, 80], // orange
  ];

  // Add ?seed=<number> to the URL for a different arrangement.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const centres = Gallery.createRingCentres(Gallery.createRandom(seed), CENTRE_COUNT, PERIOD_MIN, PERIOD_MAX);

  let tiles = [];
  let tileSize = 0;

  // The sunset colour at a fraction from 0 (top) to 1 (bottom), as an rgb()
  // string.
  function sunsetAt(fraction) {
    const position = Math.min(1, Math.max(0, fraction)) * (SUNSET.length - 1);
    const index = Math.min(SUNSET.length - 2, Math.floor(position));
    const t = position - index;
    const a = SUNSET[index];
    const b = SUNSET[index + 1];
    const r = Math.round(a[0] + (b[0] - a[0]) * t);
    const g = Math.round(a[1] + (b[1] - a[1]) * t);
    const bl = Math.round(a[2] + (b[2] - a[2]) * t);
    return 'rgb(' + r + ', ' + g + ', ' + bl + ')';
  }

  function setup(ctx, size) {
    const layout = Gallery.createTruchetTiles(seed, size, TILE_FRACTION);
    tiles = layout.tiles;
    tileSize = layout.tileSize;
    for (const tile of tiles) {
      tile.colour = sunsetAt(tile.cy / size.height);
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, SKY_TOP, SKY_BOTTOM);

    const rings = Gallery.ringsAt(centres, time, size, RING_SPEED);
    const ringWidth = tileSize * RING_WIDTH_TILES;
    const half = tileSize / 2;

    ctx.lineWidth = tileSize * 0.07;
    ctx.lineCap = 'round';
    for (const tile of tiles) {
      const wave = Gallery.ringWave(tile, rings, ringWidth);

      ctx.save();
      ctx.translate(tile.cx, tile.cy);
      ctx.rotate((tile.base + wave) * (Math.PI / 2));
      ctx.globalAlpha = 0.35 + 0.65 * wave;
      ctx.strokeStyle = tile.colour;
      Gallery.strokeTruchetArcs(ctx, half);
      ctx.restore();
    }

    // Warp threads run over the cloth, as in a woven piece.
    ctx.globalAlpha = 1;
    ctx.strokeStyle = WARP_COLOR;
    ctx.lineWidth = 1;
    for (let x = 0; x < size.width; x += WARP_SPACING) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, size.height);
      ctx.stroke();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
