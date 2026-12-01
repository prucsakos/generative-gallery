// The Loom Turns Its Teal Thread in Ripples: Truchet tiles that rotate in ripples, read as
// a loom weaving cloth, in charcoal with teal and pale silver. Every tile holds two
// quarter-circle arcs, drawn as a broad band of thread with a dark edge, so where the
// arcs of neighbouring tiles meet they run on as winding threads of cloth. Slow rings
// spread from four points across the weave. As a ring passes under a tile, the tile
// turns a quarter and its thread brightens from teal toward pale silver, so the cloth
// seems to be moved by a shuttle crossing the warp. Fine weft lines run over the
// charcoal ground between the threads.
(function () {
  'use strict';

  const DEFAULT_SEED = 7216;
  const TILE_FRACTION = 0.07; // tile size as a fraction of the shorter side
  const CENTRE_COUNT = 4;
  const PERIOD_MIN = 14; // seconds between one centre's rings
  const PERIOD_MAX = 22;
  const RING_SPEED = 24; // pixels per second
  const RING_WIDTH_TILES = 1.1; // width of a ring's band, in tile widths
  const THREAD = 0.2; // thread width, as a fraction of the tile
  const EDGE = 0.07; // extra width of the dark edge on each side, as a fraction of the tile
  const WEFT_SPACING = 7; // pixels between weft lines
  const CHARCOAL = '#15191b';
  const EDGE_COLOUR = 'rgba(15, 18, 20, 0.9)';
  const WEFT_COLOUR = 'rgba(190, 208, 212, 0.045)';
  const TEAL = [38, 128, 134];
  const TEAL_DEEP = [24, 82, 90];
  const SILVER = [212, 224, 228];

  // Add ?seed=<number> to the URL for a different weave.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const centres = Gallery.createRingCentres(Gallery.createRandom(seed), CENTRE_COUNT, PERIOD_MIN, PERIOD_MAX);

  let tiles = [];
  let tileSize = 0;

  function setup(ctx, size) {
    const layout = Gallery.createTruchetTiles(seed, size, TILE_FRACTION);
    tiles = layout.tiles;
    tileSize = layout.tileSize;
    // Each tile's thread has its own resting shade, so the cloth is not flat.
    const rng = Gallery.createRandom(seed + 1);
    for (const tile of tiles) {
      tile.shade = rng.next();
    }
  }

  function rgb(c) {
    return 'rgb(' + Math.round(c[0]) + ', ' + Math.round(c[1]) + ', ' + Math.round(c[2]) + ')';
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, CHARCOAL);

    // Weft lines first, under the threads.
    ctx.strokeStyle = WEFT_COLOUR;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = 0; y < size.height; y += WEFT_SPACING) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(size.width, y + 0.5);
    }
    ctx.stroke();

    const rings = Gallery.ringsAt(centres, time, size, RING_SPEED);
    const ringWidth = tileSize * RING_WIDTH_TILES;
    const half = tileSize / 2;
    ctx.lineCap = 'butt';

    for (const tile of tiles) {
      const wave = Gallery.ringWave(tile, rings, ringWidth);
      const resting = Gallery.mix(TEAL_DEEP, TEAL, tile.shade);
      const colour = rgb(Gallery.mix(resting, SILVER, wave * 0.85));

      ctx.save();
      ctx.translate(tile.cx, tile.cy);
      ctx.rotate((tile.base + wave) * (Math.PI / 2));
      // The dark edge, then the thread on top of it.
      ctx.strokeStyle = EDGE_COLOUR;
      ctx.lineWidth = tileSize * (THREAD + EDGE);
      Gallery.strokeTruchetArcs(ctx, half);
      ctx.strokeStyle = colour;
      ctx.lineWidth = tileSize * THREAD;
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
