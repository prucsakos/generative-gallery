// The Scarf Folds Its Copper Light in Slow Air: marching squares over a noise field, read
// as a silk scarf in slow air, in burgundy and plum with brushed copper. The field is
// sampled on a grid and marching squares traces the lines where it crosses each of many
// levels, so the lines lie close together like the folds of cloth. The coordinates are
// stretched and turned along a slow diagonal and warped by a second noise, so the folds
// run in long drapes, and the field drifts so the drapes slide and ripple. The low
// folds are broad plum and burgundy lines, and the high folds are fine brushed copper.
(function () {
  'use strict';

  const DEFAULT_SEED = 3318;
  const GROUND_TOP = '#2a0f22';
  const GROUND_BOTTOM = '#140812';
  const CELLS_ACROSS = 80; // grid cells across the shorter side of the window
  const LEVELS = 16; // contour lines
  const LOW = 0.2; // the field's range that carries the lines
  const HIGH = 0.8;
  const STRETCH_ALONG = 1 / 640; // noise per pixel along the drape: long folds
  const STRETCH_ACROSS = 1 / 175; // noise per pixel across the drape: folds close together
  const TURN = (-24 * Math.PI) / 180; // the direction of the drape
  const WARP_SCALE = 1 / 520;
  const WARP_STRENGTH = 0.9; // how far the second noise bends the folds, in noise units
  const DRIFT = 0.012; // how fast the field moves, per second
  const OCTAVES = 3;
  // From the low folds to the high ones: burgundy, plum, rose, then copper.
  const SILK = ['#4a0f27', '#6d1a3a', '#7b2c63', '#9a4366', '#c0745a', '#e0a06a', '#f2c68c'];
  const COPPER_FROM = 0.62; // levels above this share are drawn as fine copper

  // Add ?seed=<number> to the URL for a different scarf.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, OCTAVES);
  const warp = Gallery.createLayeredNoise(random, 2);
  const turnCos = Math.cos(TURN);
  const turnSin = Math.sin(TURN);

  let cell = 1;
  let cols = 0;
  let rows = 0;
  let corners = null;
  let colours = [];

  function setup(ctx, size) {
    cell = Math.min(size.width, size.height) / CELLS_ACROSS;
    cols = Math.ceil(size.width / cell);
    rows = Math.ceil(size.height / cell);
    corners = new Float32Array((cols + 1) * (rows + 1));
    colours = [];
    for (let k = 0; k < LEVELS; k++) {
      colours.push(Gallery.paletteAt(SILK, k / (LEVELS - 1)));
    }
  }

  // Samples the field: the position is turned and stretched along the drape, bent by a
  // second noise, and moved slowly through the noise by the time.
  function sampleField(time) {
    const drift = time * DRIFT;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const px = i * cell;
        const py = j * cell;
        const along = (px * turnCos - py * turnSin) * STRETCH_ALONG;
        const across = (px * turnSin + py * turnCos) * STRETCH_ACROSS;
        const bend = (warp(px * WARP_SCALE + drift * 1.7, py * WARP_SCALE) - 0.5) * WARP_STRENGTH;
        corners[j * (cols + 1) + i] = noise(along + drift, across + bend + drift * 0.6);
      }
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, GROUND_TOP, GROUND_BOTTOM);
    sampleField(time);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let k = 0; k < LEVELS; k++) {
      const share = k / (LEVELS - 1);
      const level = LOW + (HIGH - LOW) * share;
      const copper = share >= COPPER_FROM;
      ctx.strokeStyle = colours[k];
      if (copper) {
        // Brushed copper: a soft warm glow under a fine bright line. Every other line
        // has the glow, which keeps the cost down.
        if (k % 2 === 0) {
          ctx.globalAlpha = 0.14;
          ctx.lineWidth = 4.5;
          Gallery.strokeContourLevel(ctx, corners, cols, rows, cell, level);
        }
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 0.9;
      } else {
        // Silk: a broad soft line with a darker shadow beside it.
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2.2 - 0.8 * share;
      }
      Gallery.strokeContourLevel(ctx, corners, cols, rows, cell, level);
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
