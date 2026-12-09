// Candle Heat Lifts the Dust into Arches: a particle system pulled by moving gravity
// wells, read as a cathedral lit by candles, on a sunset gradient from violet to
// orange. A row of candle flames stands along the floor, each one swaying slowly from
// side to side. Each flame is a gravity well that pulls the dust toward it, and its
// heat lifts the dust upward, so the particles stream up from the flames in soft
// arches, like light climbing the ribs of a vault. Each particle leaves a short streak
// coloured by its height in the sunset, and a faint veil lets the streaks linger.
// The veil is laid on a fixed 60 Hz clock and each streak's strength follows the
// frame's share of a 60 Hz frame, so the streaks keep their length and brightness at
// any refresh rate.
(function () {
  'use strict';

  const DEFAULT_SEED = 7733;
  const SUNSET = ['#3a1a63', '#7a3a8c', '#d65a7a', '#ff9a4c'];
  const CREAM = [255, 236, 214];
  const LIGHTEN = 0.35; // how far a streak's colour is mixed toward cream
  const PARTICLE_DENSITY = 1 / 2000; // dust per square pixel
  const CANDLES = 7;
  const FLOOR = 0.92; // where the flames stand, as a fraction of the height
  const SWAY = 0.045; // how far a flame sways sideways, as a fraction of the width
  const SWAY_SPEED = 0.16; // radians per second a flame sways
  const WELL_PULL = 2400; // pull toward a flame, in pixels per second squared, at unit distance
  const WELL_SOFTNESS = 40; // distance below which the pull stops growing
  const LIFT = 70; // upward push right above a flame, in pixels per second squared
  const LIFT_WIDTH = 0.09; // how wide a flame's updraft is, as a fraction of the width
  const DAMPING = 0.5; // share of velocity kept each second
  const MAX_SPEED = 50; // pixels per second
  const VEIL_ALPHA = 0.045; // laid 60 times a second, as tuned

  // Add ?seed=<number> to the URL for a different arrangement of candles and dust.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const flames = [];
  for (let i = 0; i < CANDLES; i++) {
    flames.push({ u: (i + 0.5) / CANDLES, phase: random.range(0, Math.PI * 2), rate: random.range(0.7, 1.3) });
  }

  let dust = [];
  let streakColours = [];
  let veil = null; // the sky's gradient, made once per size
  const veilTicker = Gallery.createTicker(60);

  // Where a flame is at a time, in pixels.
  function flameAt(f, size, time) {
    return {
      x: (f.u + SWAY * Math.sin(time * SWAY_SPEED * f.rate + f.phase)) * size.width,
      y: size.height * FLOOR,
    };
  }

  function sunsetAt(t) {
    return Gallery.paletteRgb(SUNSET, t);
  }

  function setup(ctx, size) {
    Gallery.fillLinearSky(ctx, size, SUNSET[0], SUNSET[3]);
    const count = Math.round(size.width * size.height * PARTICLE_DENSITY);
    dust = [];
    for (let i = 0; i < count; i++) {
      const x = random.range(0, size.width);
      const y = random.range(0, size.height);
      dust.push({ x: x, y: y, px: x, py: y, vx: 0, vy: 0 });
    }
    // The veil is the sky's own gradient at low strength, so streaks fade into it.
    // It is filled as a gradient each time rather than copied from a painted canvas: the
    // two round the faint veil differently, which changes how much of the streaks lingers.
    veil = ctx.createLinearGradient(0, 0, 0, size.height);
    veil.addColorStop(0, SUNSET[0]);
    veil.addColorStop(0.45, SUNSET[1]);
    veil.addColorStop(0.75, SUNSET[2]);
    veil.addColorStop(1, SUNSET[3]);
    veilTicker.reset();

    // A streak colour for each row of the window, so drawing does no colour maths.
    streakColours = [];
    for (let row = 0; row <= 100; row++) {
      const base = sunsetAt(row / 100);
      streakColours.push([
        Math.round(base[0] + (CREAM[0] - base[0]) * LIGHTEN),
        Math.round(base[1] + (CREAM[1] - base[1]) * LIGHTEN),
        Math.round(base[2] + (CREAM[2] - base[2]) * LIGHTEN),
      ]);
    }
  }

  // Moves every grain: each flame pulls it in and lifts it, and it wraps at the edges.
  function step(size, dt, time) {
    const centres = flames.map(function (f) {
      return flameAt(f, size, time);
    });
    const keep = Math.pow(DAMPING, dt);
    const liftWidth = LIFT_WIDTH * size.width;

    for (const d of dust) {
      for (let i = 0; i < centres.length; i++) {
        const dx = centres[i].x - d.x;
        const dy = centres[i].y - d.y;
        const distance = Math.sqrt(dx * dx + dy * dy) + WELL_SOFTNESS;
        const pull = WELL_PULL / distance;
        d.vx += (dx / distance) * pull * dt;
        d.vy += (dy / distance) * pull * dt;
        // The flame's heat lifts dust that is close to its column.
        const across = dx / liftWidth;
        d.vy -= LIFT * Math.exp(-across * across) * dt;
      }
      d.vx *= keep;
      d.vy *= keep;
      const speed = Math.hypot(d.vx, d.vy);
      if (speed > MAX_SPEED) {
        d.vx = (d.vx / speed) * MAX_SPEED;
        d.vy = (d.vy / speed) * MAX_SPEED;
      }

      const fromX = d.x;
      const fromY = d.y;
      d.x = Gallery.wrap((d.x + d.vx * dt), size.width);
      d.y = Gallery.wrap((d.y + d.vy * dt), size.height);
      // Where the grain was, unless it wrapped, so no streak crosses the window.
      const wrapped = Math.abs(d.x - fromX) > size.width / 2 || Math.abs(d.y - fromY) > size.height / 2;
      d.px = wrapped ? d.x : fromX;
      d.py = wrapped ? d.y : fromY;
    }
  }

  // `share` is the frame's share of a 60 Hz frame: the faint halo builds up under the veil,
  // so it is laid more weakly on a faster screen to settle at the same glow.
  function drawFlames(ctx, size, time, share) {
    ctx.fillStyle = 'rgb(' + CREAM[0] + ', ' + CREAM[1] + ', ' + CREAM[2] + ')';
    for (let i = 0; i < flames.length; i++) {
      const c = flameAt(flames[i], size, time);
      const flicker = 0.75 + 0.25 * Math.sin(time * 1.6 + flames[i].phase * 3);
      ctx.globalAlpha = 0.12 * flicker * share;
      ctx.beginPath();
      ctx.arc(c.x, c.y - 6, 20 * flicker, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y - 6, 2.4, 6.5 * flicker, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    // The veil, on a 60 Hz clock: the same alpha each time, since a weaker veil laid
    // more often would leave a haze on the 8-bit canvas.
    ctx.globalAlpha = VEIL_ALPHA;
    ctx.fillStyle = veil;
    for (let n = veilTicker.ticks(dt); n > 0; n--) ctx.fillRect(0, 0, size.width, size.height);
    ctx.globalAlpha = 1;

    step(size, dt, time);

    ctx.lineCap = 'round';
    ctx.lineWidth = 1.3;
    // This frame's share of a 60 Hz frame: shorter streaks laid more often build up the same light.
    const share = Math.min(1, dt * 60);
    for (const d of dust) {
      const speed = Math.min(1, Math.hypot(d.vx, d.vy) / MAX_SPEED);
      const row = Math.max(0, Math.min(100, Math.round((d.y / size.height) * 100)));
      const c = streakColours[row];
      ctx.strokeStyle = 'rgba(' + c[0] + ', ' + c[1] + ', ' + c[2] + ', ' + (0.3 + 0.6 * speed) * share + ')';
      ctx.beginPath();
      ctx.moveTo(d.px, d.py);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    }

    drawFlames(ctx, size, time, share);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
