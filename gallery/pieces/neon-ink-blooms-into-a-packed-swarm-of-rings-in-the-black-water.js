// Neon Ink Blooms into a Packed Swarm of Rings in the Black Water: circle packing, read as ink
// dropped in water, in neon colours on near black. The window is packed with circles from large
// to small, each one clear of all the others, so no space is left bare. Five drops of ink then
// fall at different moments and different places. From each drop a front spreads slowly
// outwards, and every circle it reaches swells from nothing into its place, flashing bright as
// it opens and settling to a soft glow. Cyan, magenta, lime, violet and amber each stain the
// circles nearest their drop, and the colours blend where two fronts meet. When all the water is
// stained, the piece fades and begins again.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6091;
  const HUES = [186, 322, 96, 268, 38]; // cyan, magenta, lime, violet, amber
  const DROP_TIMES = [0, 6, 13, 21, 30]; // seconds at which each drop falls
  const FRONT_SPEED = 0.011; // window diagonals per second
  const GROW = 7; // seconds a circle takes to swell once the front reaches it

  // Add ?seed=<number> to the URL for a different swarm.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let circles = [];
  let drops = [];
  let veil = null;
  let unit = 1;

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
    const w = size.width;
    const h = size.height;
    unit = Math.min(w, h) / 800;
    const rng = Gallery.createRandom(seed);
    const diagonal = Math.hypot(w, h);

    drops = [];
    for (let i = 0; i < HUES.length; i++) {
      drops.push({
        x: rng.range(0.14, 0.86) * w,
        y: rng.range(0.16, 0.84) * h,
        hue: HUES[i],
        start: DROP_TIMES[i],
      });
    }

    circles = Gallery.packCirclesDescending(rng, size, {
      attempts: 15000,
      biggest: 0.085,
      smallest: 0.0042,
      power: 2.3,
      gap: 3 * unit,
    });

    for (const c of circles) {
      // The drop that stains this circle is the one whose front reaches it first.
      let best = 0;
      let bestAt = Infinity;
      let second = 0;
      let secondAt = Infinity;
      for (let i = 0; i < drops.length; i++) {
        const at = drops[i].start + Math.hypot(c.x - drops[i].x, c.y - drops[i].y) / (FRONT_SPEED * diagonal);
        if (at < bestAt) {
          second = best;
          secondAt = bestAt;
          best = i;
          bestAt = at;
        } else if (at < secondAt) {
          second = i;
          secondAt = at;
        }
      }
      // Where two fronts arrive close together the colours blend.
      const blend = Math.max(0, 1 - (secondAt - bestAt) / 14);
      let hue = drops[best].hue;
      const other = drops[second].hue;
      let delta = other - hue;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      hue += delta * blend * 0.5 + rng.range(-9, 9);
      c.hue = (hue + 360) % 360;
      c.at = bestAt + rng.range(0, 3);
      c.phase = rng.range(0, TAU);
      c.small = Math.min(1, Math.max(0, 1 - c.r / (Math.min(w, h) * 0.05)));
    }

    veil = layer(ctx, function (v) {
      const g = v.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      g.addColorStop(0, 'rgba(0, 0, 0, 0)');
      g.addColorStop(1, 'rgba(2, 3, 8, 0.72)');
      v.fillStyle = g;
      v.fillRect(0, 0, w, h);
    });
  }

  function ease(t) {
    return t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3);
  }

  function draw(ctx, size, dt, time) {
    const w = size.width;
    const h = size.height;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#04060d');
    bg.addColorStop(1, '#070510');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = Math.max(1, 1.1 * unit);
    for (let i = 0; i < circles.length; i++) {
      const c = circles[i];
      const age = (time - c.at) / GROW;
      if (age <= 0) continue;
      const grow = ease(age);
      // A bright flash as the circle opens, settling to a soft glow.
      const flash = age < 1 ? Math.sin(Math.min(1, age) * Math.PI) : 0;
      const breathe = 0.88 + 0.12 * Math.sin(time * 0.5 + c.phase);
      const r = c.r * grow * (0.97 + 0.03 * Math.sin(time * 0.4 + c.phase));
      if (r < 0.4) continue;
      const light = 56 + 14 * c.small + 20 * flash;
      const sat = 100 - 22 * flash;
      ctx.fillStyle = 'hsla(' + c.hue.toFixed(0) + ',' + sat + '%,' + light.toFixed(0) + '%,' + (0.3 * breathe + 0.25 * flash).toFixed(3) + ')';
      ctx.strokeStyle = 'hsla(' + c.hue.toFixed(0) + ',100%,' + (light + 8).toFixed(0) + '%,' + ((0.8 + 0.2 * c.small) * breathe + 0.3 * flash).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, w, h);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 220,
    setup: setup,
    draw: draw,
  });
})();
