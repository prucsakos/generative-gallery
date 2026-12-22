// The Wind Combs the Pale Dunes Into Long Contours and the Ridges Walk Slowly East: marching squares over a noise field, read as desert
// dunes in the wind, in monochrome with fine grain. A noise field is a smooth, random-looking height across the window. Marching squares
// is the way to draw its contour lines: the window is cut into small squares, and in each one a short line is drawn where the height
// crosses a chosen level, so the lines join into the outlines of the hills. The field here is stretched long across the window, like dunes,
// and slides east over time, so the ridges walk slowly and their contours bend and merge. Every fourth line is drawn heavier, as on a map.
(function () {
  'use strict';

  const DEFAULT_SEED = 3030;
  const CYCLE = 300;
  const LEVELS = 14;
  const LOW = 0.25;
  const HIGH = 0.75;
  const SPEED = 0.012; // how far the field slides each second, in noise units

  const TAU = Gallery.TAU;
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cols = 0;
  let rows = 0;
  let cell = 8;
  let corners = null;
  let noise = null;
  let warp = null;
  let back = null;
  let front = null;

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Gallery.unitOf(w, h);
    noise = Gallery.createLayeredNoise(rng, 4);
    warp = Gallery.createLayeredNoise(rng, 2);
    cell = Gallery.clamp(Math.sqrt((w * h) / 6500), 7, 16);
    cols = Math.ceil(w / cell);
    rows = Math.ceil(h / cell);
    corners = new Float32Array((cols + 1) * (rows + 1));
    back = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#ecebe6');
      g.addColorStop(1, '#dcdad3');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (c) {
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.45, Math.hypot(w, h) * 0.62, 'rgba(40, 38, 34, 0)', 'rgba(40, 38, 34, 0.2)', w, h);
      Gallery.scatterGrain(c, rng, w, h, { divisor: 20, min: 8000, max: 60000, light: '255, 255, 255', lightAlpha: [0.1, 0.25], dark: '30, 28, 24', darkAlpha: [0.05, 0.14] });
    });
  }

  function fillField(t) {
    // Long, wind-stretched dunes: the field varies slowly along x and quickly along y,
    // is bent a little by a second slow field, and slides east with time.
    const slide = t * SPEED;
    let k = 0;
    for (let j = 0; j <= rows; j++) {
      const y = j * cell;
      for (let i = 0; i <= cols; i++) {
        const x = i * cell;
        const u = x * 0.0016 - slide;
        const v = y * 0.0042;
        const bend = (warp(u * 1.1 + 7, v * 0.5 - slide * 0.3) - 0.5) * 1.6;
        // Long crests: a wave across the wind, tilted a little and bent by the second field, broken up by the first.
        const crest = 0.5 + 0.5 * Math.sin((y * 0.0044 + x * 0.0011 - slide * 3) * TAU + bend * 5);
        corners[k++] = 0.55 * noise(u + bend * 0.3, v) + 0.45 * crest;
      }
    }
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    fillField(time);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let l = 0; l < LEVELS; l++) {
      const f = l / (LEVELS - 1);
      const level = LOW + (HIGH - LOW) * f;
      const major = l % 4 === 0;
      // Higher ground is drawn darker, so the crests read as the weight of the picture.
      const shade = 0.5 + 0.5 * f;
      ctx.strokeStyle = 'rgba(28, 26, 24,' + ((major ? 0.85 : 0.5) * shade) + ')';
      ctx.lineWidth = (major ? 1.7 : 0.9) * unit;
      Gallery.strokeContourLevel(ctx, corners, cols, rows, cell, level);
    }
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
