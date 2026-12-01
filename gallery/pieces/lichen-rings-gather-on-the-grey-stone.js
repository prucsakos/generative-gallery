// Lichen Rings Gather on the Grey Stone: marching squares over a noise field, read
// as moss and lichen on stone, in monochrome with a fine grain. Marching squares
// traces the lines where a noise field crosses a set of levels. Here the field is a
// fine, busy noise that is switched on only inside broad patches of a second, slow
// noise. Outside the patches the stone is bare. Inside them the fine noise draws
// many small rings, like the crusts of lichen. The patches drift slowly, so the
// colonies swell, shrink and move over the stone.
(function () {
  'use strict';

  const DEFAULT_SEED = 7413;
  const STONE_TOP = '#ecebe6';
  const STONE_BOTTOM = '#dddbd4';
  const INK = [38, 38, 36];
  const CELLS_ACROSS = 60; // grid cells across the shorter side; finer is too slow with two noise fields
  const LEVELS = [0.4, 0.5, 0.6, 0.7];
  const LEVEL_ALPHA = [0.28, 0.4, 0.55, 0.7]; // higher levels are darker, like thicker crust
  const FINE_SCALE = 0.012; // the fine noise: small rings
  const PATCH_SCALE = 0.0021; // the patch noise: broad colonies
  const PATCH_EDGE = 0.46; // the patch noise above this level carries lichen
  const PATCH_SOFT = 0.1; // how softly a colony fades out at its edge
  const PATCH_DRIFT = 0.012; // how fast the patches move, per second
  const FINE_DRIFT = 0.008;
  const OCTAVES = 1;

  // Add ?seed=<number> to the URL for a different stone.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const fine = Gallery.createLayeredNoise(random, OCTAVES);
  const patches = Gallery.createLayeredNoise(random, 2);

  let cell = 1;
  let cols = 0;
  let rows = 0;
  let corners = null;

  function setup(ctx, size) {
    cell = Math.min(size.width, size.height) / CELLS_ACROSS;
    cols = Math.ceil(size.width / cell);
    rows = Math.ceil(size.height / cell);
    corners = new Float32Array((cols + 1) * (rows + 1));
  }

  // Samples the field at every grid point: the fine noise, scaled down to nothing
  // wherever the patch noise says the stone is bare.
  function sampleField(time) {
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const x = i * cell;
        const y = j * cell;
        const patch = patches(x * PATCH_SCALE + time * PATCH_DRIFT, y * PATCH_SCALE);
        const strength = Math.min(1, Math.max(0, (patch - PATCH_EDGE) / PATCH_SOFT));
        const rings = fine(x * FINE_SCALE, y * FINE_SCALE + time * FINE_DRIFT);
        corners[j * (cols + 1) + i] = rings * strength;
      }
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, STONE_TOP, STONE_BOTTOM);
    sampleField(time);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.1;
    for (let k = 0; k < LEVELS.length; k++) {
      ctx.strokeStyle = 'rgba(' + INK[0] + ', ' + INK[1] + ', ' + INK[2] + ', ' + LEVEL_ALPHA[k] + ')';
      Gallery.strokeContourLevel(ctx, corners, cols, rows, cell, LEVELS[k]);
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
