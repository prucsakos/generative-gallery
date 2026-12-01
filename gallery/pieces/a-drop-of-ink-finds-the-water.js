// A Drop of Ink Finds the Water: circle packing, with each circle blooming
// like ink dropped into still water. The circles are packed so none overlap.
// Each one starts as a point and spreads outward, soft at the edge, starting
// with the circles nearest the centre. Where they overlap, the colours
// multiply, as ink does in water. After a while the picture fades, and the
// bloom begins again.
(function () {
  'use strict';

  const DEFAULT_SEED = 1010;
  const BACKGROUND = '#f5f2ec';
  const PALETTE = Gallery.palettes.pastel;
  const ATTEMPTS = 4000;
  const GAP = 4; // pixels of space between neighbouring circles
  const MIN_RADIUS = 0.03; // fractions of the shorter side
  const MAX_RADIUS = 0.1;
  const CYCLE = 80; // seconds from one bloom to the next
  const SPREAD = 45; // seconds over which the drops start, nearest first
  const BLOOM = 12; // seconds one drop takes to spread fully
  const FADE = 10; // seconds at the end of the cycle when the picture fades
  const SWELL = 0.03; // how much each drop breathes once spread
  const REACH = 170; // pixels from the pointer within which a drop swells
  const SWELL_BY_POINTER = 0.18; // extra radius, as a fraction, at the pointer
  const EASE = 2; // how quickly the swelling follows the pointer, per second

  // The pointer's place and how much it is felt. Presence eases in while the
  // pointer is on the window and out when it leaves or lifts.
  let pointer = null;
  let presence = 0;

  function trackPointer(event) {
    pointer = { x: event.clientX, y: event.clientY };
  }

  function forgetPointer() {
    pointer = null;
  }

  window.addEventListener('pointermove', trackPointer);
  window.addEventListener('pointerdown', trackPointer);
  window.addEventListener('pointerup', forgetPointer);
  window.addEventListener('pointercancel', forgetPointer);
  document.documentElement.addEventListener('pointerleave', forgetPointer);

  // Add ?seed=<number> to the URL for a different arrangement.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let drops = [];

  // Packs the circles, then gives each one its start time: the nearest to the
  // centre begin first.
  function setup(ctx, size) {
    drops = Gallery.packCircles(Gallery.createRandom(seed), size, {
      attempts: ATTEMPTS,
      minRadius: MIN_RADIUS,
      maxRadius: MAX_RADIUS,
      gap: GAP,
      extra: function (rng) {
        return { colour: rng.pick(PALETTE), phase: rng.range(0, Math.PI * 2) };
      },
    });

    const cx = size.width / 2;
    const cy = size.height / 2;
    const byDistance = drops.slice().sort(function (a, b) {
      return Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy);
    });
    byDistance.forEach(function (drop, rank) {
      drop.start = (rank / byDistance.length) * SPREAD;
    });
  }

  // The colour as r, g, b, so it can be given an alpha for the gradient.
  function rgbOf(hex) {
    const n = parseInt(hex.slice(1), 16);
    return ((n >> 16) & 255) + ', ' + ((n >> 8) & 255) + ', ' + (n & 255);
  }

  // Each drop spreads with a smooth ease-out, then breathes very slightly.
  // Near the pointer, a drop swells a little more, in proportion to how close
  // the pointer is and how strongly it is felt.
  function radiusAt(drop, t, pointerReach) {
    const progress = Math.min(1, Math.max(0, (t - drop.start) / BLOOM));
    const eased = 1 - Math.pow(1 - progress, 3);
    const breath = 1 + SWELL * Math.sin(0.25 * t + drop.phase);
    return drop.r * eased * breath * (1 + SWELL_BY_POINTER * pointerReach(drop));
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, BACKGROUND);

    const target = pointer ? 1 : 0;
    presence += (target - presence) * (1 - Math.exp(-EASE * dt));

    // How strongly the pointer reaches a drop: 1 at the pointer, 0 beyond REACH.
    const pointerReach = function (drop) {
      if (!pointer || presence <= 0) return 0;
      const distance = Math.hypot(drop.x - pointer.x, drop.y - pointer.y);
      return presence * Math.max(0, 1 - distance / REACH);
    };

    const t = time % CYCLE;
    const fade = Math.min(1, Math.max(0, (CYCLE - t) / FADE));

    // Overlapping drops multiply, as ink does where it meets.
    ctx.globalCompositeOperation = 'multiply';
    for (const drop of drops) {
      const r = radiusAt(drop, t, pointerReach);
      if (r <= 0) continue;

      const rgb = rgbOf(drop.colour);
      const ink = ctx.createRadialGradient(drop.x, drop.y, 0, drop.x, drop.y, r);
      ink.addColorStop(0, 'rgba(' + rgb + ', 0.9)');
      ink.addColorStop(0.6, 'rgba(' + rgb + ', 0.7)');
      ink.addColorStop(1, 'rgba(' + rgb + ', 0)');

      ctx.globalAlpha = fade;
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(drop.x, drop.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
