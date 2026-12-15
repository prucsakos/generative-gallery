// The Aurora Folds Its Amber Curtains in Slow Turning Rings: a spirograph of nested rotating
// circles, read as northern lights in warm earth tones. A spirograph pen sits at the end of a
// chain of circles: the first turns about a fixed centre, the second about a point on the first,
// the third about a point on the second. Its path is a closed, looping curve. Here four such
// curves hang in the sky, each with its circles turning at a slightly different, very slow rate,
// so the curves breathe and fold. From every point of every curve a ray of light rises, bright at
// its base and fading upward, so each curve becomes a curtain: ochre, rust, cream and umber-gold
// on a brown-black sky above a dark ridge.
//
// Every frame is a pure function of `time`.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 6420;
  const SAMPLES = 900; // points on each curve, one ray each
  const THUMB_SAMPLES = 320;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const thumb = document.documentElement.classList.contains('is-thumb');

  let w = 0;
  let h = 0;
  let unit = 1;
  let layers = [];
  let stars = [];
  let sky = null;
  let ridge = null;
  let veil = null;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function layerCanvas(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  // A one-pixel-wide ray, 256 px tall: clear at the top, brightest at the foot.
  function raySprite(rgb) {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 256);
    const col = function (a) { return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + a + ')'; };
    grad.addColorStop(0, col(0));
    grad.addColorStop(0.55, col(0.12));
    grad.addColorStop(0.88, col(0.5));
    grad.addColorStop(1, col(1));
    g.fillStyle = grad;
    g.fillRect(0, 0, 4, 256);
    return c;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    const rng = Gallery.createRandom(seed);

    // Each layer: three nested circles (radii as a share of the window, turns per lap `m`,
    // slow drift `drift` in radians per second), a vertical offset, a colour and a ray length.
    const spec = [
      { r: [0.27, 0.1, 0.045], m: [1, -4, 9], drift: [0.02, -0.045, 0.07], y: 0.62, rgb: [168, 104, 48], len: 0.3, a: 0.55 },
      { r: [0.3, 0.085, 0.04], m: [1, 5, -11], drift: [-0.015, 0.05, -0.06], y: 0.6, rgb: [206, 92, 44], len: 0.26, a: 0.6 },
      { r: [0.25, 0.115, 0.05], m: [1, -3, 7], drift: [0.025, -0.035, 0.08], y: 0.56, rgb: [244, 168, 72], len: 0.24, a: 0.62 },
      { r: [0.22, 0.08, 0.035], m: [1, 6, -8], drift: [-0.02, 0.04, 0.09], y: 0.5, rgb: [246, 214, 150], len: 0.2, a: 0.5 },
    ];
    layers = spec.map(function (s) {
      return {
        r: s.r,
        m: s.m,
        drift: s.drift,
        ph: [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)],
        y: s.y,
        len: s.len,
        a: s.a,
        sprite: raySprite(s.rgb),
        shimmer: rng.range(0, TAU),
      };
    });
    if (thumb) layers = layers.slice(0, 2);

    stars = [];
    for (let i = 0; i < (thumb ? 40 : 220); i++) {
      stars.push({
        x: rng.next() * w,
        y: Math.pow(rng.next(), 1.4) * h * 0.78,
        r: rng.range(0.4, 1.3) * unit,
        a: rng.range(0.25, 0.8),
        p: rng.range(0, TAU),
        f: rng.range(0.3, 1.1),
      });
    }

    sky = layerCanvas(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0a0706');
      g.addColorStop(0.55, '#170e0a');
      g.addColorStop(1, '#241409');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // A low warm haze where the curtains stand.
      const glow = c.createRadialGradient(w / 2, h * 0.62, 0, w / 2, h * 0.62, Math.max(w, h) * 0.6);
      glow.addColorStop(0, 'rgba(150, 80, 34, 0.26)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
    });
    ridge = layerCanvas(ctx, function (c) {
      // Two ridges: a far one in umber, a near one almost black, with a thin rim of warm light.
      const far = function (x) { return h * 0.88 + Math.sin(x / w * 7 + rng.next() * 0) * h * 0.018 + Math.sin(x / w * 17 + 1) * h * 0.01; };
      const near = function (x) { return h * 0.95 + Math.sin(x / w * 5 + 2) * h * 0.02 + Math.sin(x / w * 23) * h * 0.007; };
      c.fillStyle = '#1a0f09';
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 6) c.lineTo(x, far(x));
      c.lineTo(w, h);
      c.fill();
      c.strokeStyle = 'rgba(214, 130, 60, 0.3)';
      c.lineWidth = 1.2 * unit;
      c.beginPath();
      for (let x = 0; x <= w; x += 6) (x === 0 ? c.moveTo(x, far(x)) : c.lineTo(x, far(x)));
      c.stroke();
      c.fillStyle = '#080504';
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 6) c.lineTo(x, near(x));
      c.lineTo(w, h);
      c.fill();
    });
    veil = layerCanvas(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.36, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(4, 2, 1, 0.64)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function draw(ctx, size, dt, time) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(sky, 0, 0, size.width, size.height);

    // Stars, twinkling a little.
    ctx.fillStyle = '#f2dfc2';
    for (const s of stars) {
      ctx.globalAlpha = s.a * (0.65 + 0.35 * Math.sin(time * s.f + s.p));
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }

    // The curtains: every sample of each spirograph throws a ray upward.
    ctx.globalCompositeOperation = 'lighter';
    const n = thumb ? THUMB_SAMPLES : SAMPLES;
    const rayW = Math.max(1.4, (w / n) * 2.2);
    for (const L of layers) {
      const a1 = L.drift[0] * time + L.ph[0];
      const a2 = L.drift[1] * time + L.ph[1];
      const a3 = L.drift[2] * time + L.ph[2];
      const breath = 0.85 + 0.15 * Math.sin(time * 0.11 + L.shimmer);
      for (let i = 0; i < n; i++) {
        const s = (i / n) * TAU;
        const t1 = L.m[0] * s + a1;
        const t2 = L.m[1] * s + a2;
        const t3 = L.m[2] * s + a3;
        const x = w / 2 + (Math.cos(t1) * L.r[0] + Math.cos(t2) * L.r[1] + Math.cos(t3) * L.r[2]) * w * 1.08;
        const y = h * L.y + (Math.sin(t1) * L.r[0] + Math.sin(t2) * L.r[1] + Math.sin(t3) * L.r[2]) * h * 0.78;
        // Each ray shimmers on its own slow wave along the curve, so the curtain ripples.
        const wave = 0.55 + 0.45 * Math.sin(s * 11 - time * 0.45 + L.shimmer) * Math.sin(s * 5 + time * 0.2);
        const len = h * L.len * breath * (0.45 + 0.75 * wave);
        ctx.globalAlpha = L.a * (0.35 + 0.65 * wave) * (thumb ? 0.55 : 0.3);
        ctx.drawImage(L.sprite, 0, 0, 4, 256, x - rayW / 2, y - len, rayW, len);
      }
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(ridge, 0, 0, size.width, size.height);
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: 300,
  });
})();
