// The Clockmaker Ticks Two Neon Wheels Against Each Other in the Dark: moire patterns from two fine line
// grids that rotate slowly against each other, read as a clockmaker at work, in neon colours on near black.
// A moire pattern is the broad, slow ripple that appears where two fine patterns of lines lie over one
// another and their gaps do not quite match. Each grid here is a wheel of 240 hairline spokes fanning out
// from its own hub, one in cyan and one in magenta, the hubs set a little apart. Where the spokes of one wheel
// cross the spokes of the other at a shallow angle, they weave arcs and fans of light that neither wheel
// has alone, and the lines add together, so the crossings burn white. The wheels do not turn smoothly. Like
// an escapement they advance in small ticks, twice a second, each tick a quick snap that settles, in
// opposite directions, and the fringes slide a little with each. Round them runs a dial of amber ticks, with a
// single amber hand that steps once a second, and the whole piece rests on near black.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 5151;
  const SPOKES = 240;
  const TICK = 2; // ticks per second
  const STEP = 0.0023; // how far a wheel turns at each tick, in radians

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);
  // The seed sets how fast the second wheel turns against the first, and where the hubs start in their slow drift,
  // so each seed draws a different set of fringes.
  const RATIO = rng.range(0.8, 0.92);
  const GAP_PHASE = rng.range(0, TAU);

  let w = 0;
  let h = 0;
  let unit = 1;
  let reach = 0;
  let backdrop = null;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    reach = Math.hypot(w, h);
    backdrop = layer(ctx, function (c) {
      c.fillStyle = '#04040a';
      c.fillRect(0, 0, w, h);
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 4, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  // The escapement: the angle moves in ticks, each a quick snap that settles.
  function ticked(time) {
    const x = time * TICK;
    const n = Math.floor(x);
    const f = x - n;
    const snap = 1 - Math.pow(1 - f, 4);
    return n + snap;
  }

  function wheel(ctx, hx, hy, turn, rgba, width) {
    ctx.beginPath();
    for (let i = 0; i < SPOKES; i++) {
      const a = (i / SPOKES) * TAU + turn;
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx + Math.cos(a) * reach, hy + Math.sin(a) * reach);
    }
    ctx.strokeStyle = rgba;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);

    const t = ticked(time);
    const turnA = t * STEP;
    const turnB = -t * STEP * RATIO;
    // The hubs drift very slowly apart and together, so the fringes keep changing shape.
    const gap = w * (0.17 + 0.05 * Math.sin(time * 0.03 + GAP_PHASE));
    const ax = w / 2 - gap;
    const bx = w / 2 + gap;
    const cy = h / 2;

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'butt';
    // A faint wide pass for the glow, then the hairlines themselves.
    wheel(ctx, ax, cy, turnA, 'rgba(0, 255, 220, 0.035)', 3.2 * unit);
    wheel(ctx, bx, cy, turnB, 'rgba(255, 30, 170, 0.035)', 3.2 * unit);
    wheel(ctx, ax, cy, turnA, 'rgba(0, 255, 224, 0.4)', Math.max(0.6, 0.75 * unit));
    wheel(ctx, bx, cy, turnB, 'rgba(255, 40, 176, 0.4)', Math.max(0.6, 0.75 * unit));

    // The dial: sixty amber ticks, twelve of them long, and one hand that steps each second.
    const dx = w / 2;
    const dy = cy;
    const rad = Math.min(w, h) * 0.43;
    ctx.strokeStyle = 'rgba(255, 190, 40, 0.8)';
    ctx.beginPath();
    for (let k = 0; k < 60; k++) {
      const a = (k / 60) * TAU - Math.PI / 2;
      const len = k % 5 === 0 ? 20 * unit : 8 * unit;
      ctx.moveTo(dx + Math.cos(a) * rad, dy + Math.sin(a) * rad);
      ctx.lineTo(dx + Math.cos(a) * (rad - len), dy + Math.sin(a) * (rad - len));
    }
    ctx.lineWidth = Math.max(1, 1.3 * unit);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(dx, dy, rad, 0, TAU);
    ctx.strokeStyle = 'rgba(255, 190, 40, 0.28)';
    ctx.stroke();

    // The hand steps once a second, with the same quick snap as the wheels.
    const s = Math.floor(time);
    const f = time - s;
    const hand = ((s + (1 - Math.pow(1 - Math.min(1, f * 6), 3))) / 60) * TAU - Math.PI / 2;
    ctx.strokeStyle = 'rgba(255, 210, 90, 0.95)';
    ctx.lineWidth = Math.max(1.2, 1.8 * unit);
    ctx.beginPath();
    ctx.moveTo(dx - Math.cos(hand) * 26 * unit, dy - Math.sin(hand) * 26 * unit);
    ctx.lineTo(dx + Math.cos(hand) * (rad - 6 * unit), dy + Math.sin(hand) * (rad - 6 * unit));
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 210, 90, 0.95)';
    ctx.beginPath();
    ctx.arc(dx, dy, 4 * unit, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
