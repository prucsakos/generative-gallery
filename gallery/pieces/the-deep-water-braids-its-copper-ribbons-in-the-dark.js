// The Deep Water Braids Its Copper Ribbons in the Dark: Lissajous curves with drifting phases,
// read as the deep ocean, in burgundy and plum with brushed copper. A Lissajous curve is the
// path of a point whose sideways and upward motions each swing like a pendulum at their own
// rate. Here thirty-two of them are drawn together, each with its phase a little ahead of the
// one before, so they fan out into a single twisting ribbon, and every phase drifts slowly, so
// the ribbon folds and unfolds like a current moving through dark water. The curves run from
// deep burgundy through plum, and every sixth one is a fine line of bright brushed copper.
// Faint specks of marine snow sink slowly through the dark.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6178;
  const GROUND_TOP = '#2a0f26';
  const GROUND_BOTTOM = '#07020a';
  const CURVES = 32;
  const POINTS = 240; // points along each curve
  const FREQ_X = 5; // swings sideways per round of the curve
  const FREQ_Y = 4; // swings upward per round of the curve
  const SPREAD = 0.075; // how far each curve's phase is ahead of the last, in radians
  const DRIFT_X = 0.035; // radians per second the sideways phase drifts
  const DRIFT_Y = 0.021; // radians per second the upward phase drifts
  const BODY = ['#4a0f28', '#661838', '#702a5a', '#582366'];
  const COPPER = [226, 150, 98];
  const COPPER_EVERY = 6;
  const SNOW = 110; // specks of marine snow

  // Add ?seed=<number> to the URL for a different starting phase.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const startPhase = random.range(0, TAU);

  let snow = [];
  let colours = [];

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed + 4);
    snow = [];
    for (let i = 0; i < SNOW; i++) {
      snow.push({ x: rng.range(0, size.width), y: rng.range(0, size.height), fall: rng.range(4, 12), size: rng.range(0.6, 1.6), sway: rng.range(0, TAU) });
    }
    colours = [];
    for (let k = 0; k < CURVES; k++) {
      colours.push(Gallery.paletteAt(BODY, k / (CURVES - 1)));
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, GROUND_TOP, GROUND_BOTTOM);

    const cx = size.width / 2;
    const cy = size.height / 2;
    const ax = size.width * 0.4;
    const ay = size.height * 0.36;
    const phaseX = startPhase + DRIFT_X * time;
    const phaseY = DRIFT_Y * time;

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    for (let k = 0; k < CURVES; k++) {
      const copper = k % COPPER_EVERY === 0;
      const px = phaseX + k * SPREAD;
      const py = phaseY + k * SPREAD * 0.6;
      // The curves swell and shrink along the ribbon, so it has a waist and does not fill a box.
      const swell = 0.38 + 0.62 * Math.pow(Math.sin((Math.PI * (k + 0.5)) / CURVES), 0.8);
      ctx.beginPath();
      for (let i = 0; i <= POINTS; i++) {
        const t = (i / POINTS) * TAU;
        const x = cx + Math.sin(FREQ_X * t + px) * ax * swell;
        const y = cy + Math.sin(FREQ_Y * t + py) * ay * swell;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      if (copper) {
        ctx.strokeStyle = 'rgba(' + COPPER[0] + ', ' + COPPER[1] + ', ' + COPPER[2] + ', 0.5)';
        ctx.lineWidth = 0.9;
      } else {
        ctx.strokeStyle = colours[k];
        ctx.globalAlpha = 0.34;
        ctx.lineWidth = 1.3;
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = 'source-over';

    // Marine snow sinking slowly.
    ctx.fillStyle = 'rgba(226, 150, 98, 0.28)';
    for (const s of snow) {
      s.y += s.fall * dt;
      if (s.y > size.height + 4) s.y = -4;
      const x = s.x + Math.sin(time * 0.3 + s.sway) * 6;
      ctx.beginPath();
      ctx.arc(x, s.y, s.size, 0, TAU);
      ctx.fill();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
