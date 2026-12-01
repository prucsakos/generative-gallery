// Circles Gather Their Light from the Nave Candles: circle packing, read as a
// cathedral lit by candles, in monochrome with a fine grain. Circles are packed
// across the window at random, none overlapping, like the rings of a great stone
// window. A row of candle flames flickers along the floor, and each circle is lit
// by the flames: those near the candles glow white, and those high in the nave
// fade into the dark. As the flames flicker, the light slides over the circles.
(function () {
  'use strict';

  const DEFAULT_SEED = 1248;
  const WALL = '#08080a';
  const STONE = [236, 236, 232];
  const ATTEMPTS = 700;
  const MIN_RADIUS = 0.016; // fraction of the shorter side
  const MAX_RADIUS = 0.07;
  const GAP = 6; // pixels between circles
  const CANDLE_COUNT = 9;
  const REACH = 0.55; // how far a flame's light reaches, as a fraction of the shorter side
  const MAX_LIGHT = 1.0;

  // Add ?seed=<number> to the URL for a different window.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const candles = [];
  for (let i = 0; i < CANDLE_COUNT; i++) {
    candles.push({ u: (i + 0.5) / CANDLE_COUNT, phase: random.range(0, Math.PI * 2), rate: random.range(1.0, 2.2) });
  }

  let circles = [];
  let short = 1;

  function setup(ctx, size) {
    short = Math.min(size.width, size.height);
    circles = Gallery.packCircles(Gallery.createRandom(seed), size, {
      attempts: ATTEMPTS,
      minRadius: MIN_RADIUS,
      maxRadius: MAX_RADIUS,
      gap: GAP,
    });
  }

  // How brightly a flame burns at a time, between about 0.5 and 1.
  function flameAt(c, time) {
    return 0.75 + 0.25 * Math.sin(time * c.rate + c.phase) * Math.sin(time * c.rate * 0.41 + c.phase * 2);
  }

  // The light a circle receives: each flame lights it, less with distance.
  function lightAt(x, y, size, flames) {
    const baseY = size.height * 0.95;
    const reach = REACH * short;
    let total = 0;
    for (let i = 0; i < candles.length; i++) {
      const dx = x - candles[i].u * size.width;
      const dy = y - baseY;
      const d2 = (dx * dx + dy * dy) / (reach * reach);
      total += flames[i] * Math.exp(-d2 * 2.2);
    }
    return Math.min(MAX_LIGHT, total);
  }

  function drawCandles(ctx, size, flames) {
    const baseY = size.height * 0.95;
    ctx.fillStyle = 'rgb(' + STONE[0] + ', ' + STONE[1] + ', ' + STONE[2] + ')';
    for (let i = 0; i < candles.length; i++) {
      const fx = candles[i].u * size.width;
      ctx.globalAlpha = 0.07 * flames[i];
      ctx.beginPath();
      ctx.arc(fx, baseY - 7, 20 * flames[i], 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.9 * flames[i];
      ctx.beginPath();
      ctx.ellipse(fx, baseY - 7, 2.2, 5.5 * flames[i], 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, WALL);
    const flames = candles.map(function (c) {
      return flameAt(c, time);
    });

    ctx.lineWidth = 1.1;
    for (const c of circles) {
      const light = lightAt(c.x, c.y, size, flames);
      if (light < 0.02) continue;
      // A soft fill that brightens with the light, and a fine ring.
      ctx.globalAlpha = 0.18 * light;
      ctx.fillStyle = 'rgb(' + STONE[0] + ', ' + STONE[1] + ', ' + STONE[2] + ')';
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.15 + 0.7 * light;
      ctx.strokeStyle = 'rgb(' + STONE[0] + ', ' + STONE[1] + ', ' + STONE[2] + ')';
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    drawCandles(ctx, size, flames);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
