// Ivory Dunes Ripple Across the Indigo Night: Lissajous curves with drifting phases,
// read as desert dunes in the wind, in ivory lines on deep indigo. A Lissajous curve
// is the path a point traces when it swings along two axes at different rates. With
// the horizontal rate one and the vertical rate two or three, each curve is a long,
// flat ripple stretched across the whole window. Twenty-four of them are stacked
// down the window like rows of dunes, each a little out of step with the one above.
// The wind drifts every curve's phase, so the ripples slide along their rows and the
// ridges swell and fold like sand blown across a dune field.
(function () {
  'use strict';

  const DEFAULT_SEED = 9712;
  const SKY_TOP = '#0b0f2c';
  const SKY_BOTTOM = '#1d2358';
  const IVORY = [246, 240, 222];
  const ROWS = 24; // curves stacked down the window
  const SAMPLES = 240; // points per curve
  const TOP = 0.12; // where the first row sits, as a fraction of the height
  const BOTTOM = 0.94; // where the last row sits
  const AMPLITUDE = 0.05; // a row's ripple height, as a fraction of the height, before perspective
  const ROW_STEP = 0.2; // radians of phase between neighbouring rows
  const WIND_DRIFT = 0.07; // radians per second the phases drift
  const SWELL_SPEED = 0.12; // how fast the ridges swell and ease, radians per second

  // Add ?seed=<number> to the URL for a different dune field.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // Each row: its vertical rate, its starting phase, and how fast the wind moves it.
  const rows = [];
  for (let k = 0; k < ROWS; k++) {
    rows.push({
      rate: k % 3 === 0 ? 3 : 2,
      phase: k * ROW_STEP + random.range(-0.08, 0.08),
      drift: WIND_DRIFT * random.range(0.7, 1.3),
      swell: random.range(0, Math.PI * 2),
    });
  }

  // Draws one row's curve: x runs once across the window, y ripples at the row's rate.
  function strokeRow(ctx, size, row, k, time) {
    const depth = k / (ROWS - 1); // 0 at the far ridge, 1 at the near one
    const baseY = size.height * (TOP + (BOTTOM - TOP) * depth);
    // Nearer rows ripple higher, as nearer dunes do, and swell and ease slowly.
    const amp = size.height * AMPLITUDE * (0.45 + 1.0 * depth) * (0.8 + 0.2 * Math.sin(time * SWELL_SPEED + row.swell));
    const phase = row.phase + row.drift * time;

    ctx.beginPath();
    for (let s = 0; s <= SAMPLES; s++) {
      const u = (s / SAMPLES) * Math.PI * 2;
      const x = size.width * (0.5 + 0.54 * Math.sin(u + phase));
      const y = baseY + amp * Math.sin(row.rate * u + phase * 0.5);
      if (s === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, SKY_TOP, SKY_BOTTOM);

    ctx.lineJoin = 'round';
    ctx.lineWidth = 1;
    for (let k = 0; k < ROWS; k++) {
      // Nearer rows are brighter, so the field recedes into the dark.
      const depth = k / (ROWS - 1);
      ctx.strokeStyle = 'rgba(' + IVORY[0] + ', ' + IVORY[1] + ', ' + IVORY[2] + ', ' + (0.18 + 0.62 * depth) + ')';
      strokeRow(ctx, size, rows[k], k, time);
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: function () {},
    draw: draw,
  });
})();
