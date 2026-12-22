// The Sky Draws Its Slow Blue Loops Over the Black Ridge and One Ember Crosses Them: Lissajous curves with drifting phases, read as northern lights,
// in deep blues with one warm accent. A Lissajous curve is the path of a point that swings left and right at one speed while swinging up and
// down at another, here one sweep across for every four ripples up and down. If the starting phase of one swing is shifted a little for each curve,
// a whole family of curves fans out into a curtain, and if the phases drift slowly with time the curtain folds and unfolds like the lights.
// Fourteen curves make the curtain, in deep to bright blue, and one curve in amber crosses them. Beneath, a black ridge and a few stars.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 9191;
  const CYCLE = 300;
  const CURVES = 14;
  const SAMPLES = 360;
  const BANDS = 4;
  const BLUES = [[24, 60, 200], [36, 100, 235], [60, 150, 255], [120, 200, 255]];
  const EMBER = [255, 165, 90];
  const EMBER_AT = 9;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let back = null;
  let front = null;
  let phase = null;

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Gallery.unitOf(w, h);
    phase = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)];
    back = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#020510');
      g.addColorStop(0.6, '#06122b');
      g.addColorStop(1, '#0a1a3a');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const r2 = Gallery.createRandom(seed + 2);
      const stars = Math.round(Gallery.clamp((w * h) / 3000, 100, 600));
      for (let i = 0; i < stars; i++) {
        const m = r2.next();
        c.fillStyle = 'rgba(190, 215, 255,' + (0.15 + 0.6 * m * m) + ')';
        c.beginPath();
        c.arc(r2.next() * w, r2.next() * h * 0.8, (0.4 + 1.1 * m * m * m) * unit, 0, TAU);
        c.fill();
      }
    });
    front = Gallery.layer(ctx, function (c) {
      // The black ridge along the bottom.
      c.fillStyle = '#02030a';
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 5) {
        const y = h * 0.9 - h * 0.05 * (0.5 + 0.5 * Math.sin(x * 0.0035 + 1.2)) - h * 0.025 * Math.sin(x * 0.011 + 0.4) - h * 0.01 * Math.sin(x * 0.037);
        c.lineTo(x, y);
      }
      c.lineTo(w, h);
      c.closePath();
      c.fill();
      Gallery.fillRadialFade(c, w / 2, h * 0.45, Math.min(w, h) * 0.45, Math.hypot(w, h) * 0.6, 'rgba(0, 0, 6, 0)', 'rgba(0, 0, 6, 0.55)', w, h);
      Gallery.scatterGrain(c, rng, w, h, { divisor: 24, min: 6000, max: 40000, light: '200, 220, 255', lightAlpha: [0.02, 0.06], dark: '0, 0, 0', darkAlpha: [0.08, 0.18] });
    });
  }

  // One curve of the curtain at time t: one sweep across, four ripples up and down, plus a smaller seventh ripple for folds.
  function addCurve(path, k, t, rays) {
    const drift = t * 0.045;
    const spread = k * 0.16;
    for (let i = 0; i <= SAMPLES; i++) {
      const s = (i / SAMPLES) * TAU;
      const x = w * (0.5 + 0.48 * Math.sin(s + phase[0] + drift * 0.3));
      const y = h * (0.4 + 0.11 * Math.sin(4 * s + phase[1] + drift + spread) + 0.05 * Math.sin(7 * s + phase[2] - drift * 1.7 + spread * 1.5) + 0.07 * Math.sin(s + phase[1]));
      if (i === 0) path.moveTo(x, y); else path.lineTo(x, y);
      if (rays && i % 2 === 0) {
        // A ray hangs down from the curtain's edge, longer where the curtain is brighter.
        rays.moveTo(x, y);
        rays.lineTo(x, y + h * 0.2 * (0.55 + 0.45 * Math.sin(s * 7 + k)));
      }
    }
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    const paths = [];
    for (let b = 0; b < BANDS; b++) paths.push(new Path2D());
    const ember = new Path2D();
    const rays = new Path2D();
    for (let k = 0; k < CURVES; k++) {
      if (k === EMBER_AT) { addCurve(ember, k, time); continue; }
      addCurve(paths[Math.min(BANDS - 1, Math.floor((k / CURVES) * BANDS))], k, time, k % 2 === 0 ? rays : null);
    }
    ctx.strokeStyle = 'rgba(70, 140, 255, 0.1)';
    ctx.lineWidth = Math.max(1.5, 2.2 * unit);
    ctx.stroke(rays);
    for (let b = 0; b < BANDS; b++) {
      const c = BLUES[b];
      ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.07)';
      ctx.lineWidth = 9 * unit;
      ctx.stroke(paths[b]);
      ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.5)';
      ctx.lineWidth = Math.max(0.8, 1.1 * unit);
      ctx.stroke(paths[b]);
    }
    ctx.strokeStyle = 'rgba(' + EMBER[0] + ',' + EMBER[1] + ',' + EMBER[2] + ',0.14)';
    ctx.lineWidth = 8 * unit;
    ctx.stroke(ember);
    ctx.strokeStyle = 'rgba(' + EMBER[0] + ',' + EMBER[1] + ',' + EMBER[2] + ',0.95)';
    ctx.lineWidth = Math.max(1, 1.6 * unit);
    ctx.stroke(ember);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
