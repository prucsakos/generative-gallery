// The Ivory Chords Weave a Moon Above the Indigo Pines: string art, straight chords around a circle with
// a slowly changing multiplier, read as a forest at dusk, in ivory lines on deep indigo. Three hundred and
// sixty points sit evenly round a circle, and from point n a straight thread is drawn to the point
// at n times m round the circle, where m is the multiplier. At m of 2 the threads wrap into a cardioid, at 3
// into a nephroid, at 4 a three-cusped curve, and between those whole numbers the figure turns from one
// into the next. Here m rises very slowly, so the pale knot of threads keeps opening into new shapes, and
// it hangs in the sky like a moon. Three rows of pines, each darker and nearer than the one behind, stand
// across the bottom and cut off the lower part of the circle, and a few stars come out as dusk deepens.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 4141;
  const POINTS = 360;
  const M_START = 2.0;
  const M_RATE = 0.011; // how fast the multiplier rises, per second

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cx = 0;
  let cy = 0;
  let radius = 0;
  let sky = null;
  let forest = null;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  // A pine: stacked triangles, each wider than the one above.
  function pine(c, x, base, height) {
    const tiers = 5;
    const half = height * 0.19;
    c.beginPath();
    for (let t = 0; t < tiers; t++) {
      const top = base - height + (t * height * 0.8) / tiers;
      const wide = half * (0.45 + (0.55 * (t + 1)) / tiers);
      const yb = Math.min(base - height * 0.1, base - height + ((t + 1.35) * height * 0.8) / tiers);
      c.moveTo(x, top);
      c.lineTo(x + wide, yb);
      c.lineTo(x - wide, yb);
      c.closePath();
    }
    c.rect(x - height * 0.018, base - height * 0.16, height * 0.036, height * 0.2);
    c.fill();
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    cx = w / 2;
    cy = h * 0.4;
    radius = Math.min(h * 0.36, w * 0.44);

    sky = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#05072a');
      g.addColorStop(0.6, '#11134a');
      g.addColorStop(1, '#2a1f5c');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // A soft halo behind the circle.
      const halo = c.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius * 1.35);
      halo.addColorStop(0, 'rgba(120, 120, 220, 0.22)');
      halo.addColorStop(1, 'rgba(120, 120, 220, 0)');
      c.fillStyle = halo;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 120; i++) {
        const x = rng.next() * w;
        const y = rng.next() * h * 0.7;
        if (Math.hypot(x - cx, y - cy) < radius * 1.05) continue;
        c.fillStyle = 'rgba(245, 240, 225,' + rng.range(0.15, 0.7).toFixed(2) + ')';
        c.beginPath();
        c.arc(x, y, rng.range(0.4, 1.2) * Math.max(1, unit), 0, TAU);
        c.fill();
      }
    });

    forest = layer(ctx, function (c) {
      const rows = [
        { base: h * 0.78, fill: '#1b1b58', size: 0.2, gap: 0.028 },
        { base: h * 0.86, fill: '#0f0f38', size: 0.26, gap: 0.034 },
        { base: h * 0.97, fill: '#06061c', size: 0.34, gap: 0.046 },
      ];
      for (const row of rows) {
        c.fillStyle = row.fill;
        c.fillRect(0, row.base - 2, w, h - row.base + 4);
        for (let x = -0.02 * w; x < 1.03 * w; x += row.gap * w * rng.range(0.7, 1.3)) {
          pine(c, x, row.base, h * row.size * rng.range(0.6, 1.15));
        }
      }
    });
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sky, 0, 0, size.width, size.height);

    // The multiplier rises slowly, so the threads keep turning into new figures.
    const m = M_START + time * M_RATE;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = Math.max(0.7, 0.85 * unit);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(244, 238, 220, 0.3)';
    ctx.beginPath();
    for (let i = 0; i < POINTS; i++) {
      const a = (i / POINTS) * TAU - Math.PI / 2;
      const b = a * m + (Math.PI / 2) * (m - 1); // the far end, at m times the angle, so the figure stays upright
      ctx.moveTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
      ctx.lineTo(cx + Math.cos(b) * radius, cy + Math.sin(b) * radius);
    }
    ctx.stroke();
    // The rim of the circle, very faint.
    ctx.strokeStyle = 'rgba(244, 238, 220, 0.12)';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TAU);
    ctx.stroke();

    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(forest, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
