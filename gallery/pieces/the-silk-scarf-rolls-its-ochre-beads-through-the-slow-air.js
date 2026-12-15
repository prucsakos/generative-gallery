// The Silk Scarf Rolls Its Ochre Beads Through the Slow Air: circle packing, read as a silk scarf in
// slow air, in warm earth tones. The window is packed with circles of every size, largest first, each
// placed where it touches nothing, until the gaps are filled with the smallest ones. Then the whole
// packing is carried by a slow wave, as if each circle were a bead sewn on a cloth the air is lifting: a
// travelling swell moves the circles up and down and a little sideways, and swells and shrinks them with
// the folds. A band of silk light travels across it, and each circle takes its colour from the light,
// from umber in the shadow of a fold through sienna and terracotta to ochre and pale sand on its crest.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 5757;
  const SHADES = 64;
  // Warm earth tones from shadow to light: umber, sienna, terracotta, ochre, pale sand.
  const STOPS = [
    [0.0, [44, 20, 15]],
    [0.25, [112, 52, 34]],
    [0.5, [176, 90, 52]],
    [0.75, [212, 146, 70]],
    [1.0, [240, 212, 160]],
  ];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let circles = [];
  let colors = [];
  let bg = null;
  let veil = null;

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function buildColors() {
    colors = [];
    for (let i = 0; i < SHADES; i++) {
      const t = i / (SHADES - 1);
      let k = 0;
      while (k < STOPS.length - 2 && t > STOPS[k + 1][0]) k++;
      const a = STOPS[k];
      const b = STOPS[k + 1];
      const f = (t - a[0]) / (b[0] - a[0]);
      colors.push('rgb(' + Math.round(a[1][0] + (b[1][0] - a[1][0]) * f) + ',' + Math.round(a[1][1] + (b[1][1] - a[1][1]) * f) + ',' + Math.round(a[1][2] + (b[1][2] - a[1][2]) * f) + ')');
    }
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    buildColors();
    // Pack a little beyond the window so the wave never uncovers an edge.
    const wide = { width: w * 1.12, height: h * 1.12 };
    circles = Gallery.packCirclesDescending(rng, wide, {
      attempts: 16000,
      biggest: 0.075,
      smallest: 0.0045,
      power: 2.2,
      gap: 2.2 * unit,
    });
    for (const c of circles) {
      c.x -= w * 0.06;
      c.y -= h * 0.06;
      c.tint = rng.range(-0.1, 0.1);
    }
    bg = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.55);
      g.addColorStop(0, '#2a150f');
      g.addColorStop(1, '#100805');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    veil = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      g.addColorStop(0, 'rgba(0, 0, 0, 0)');
      g.addColorStop(1, 'rgba(8, 3, 2, 0.7)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);

    const amp = 22 * unit;
    for (const c of circles) {
      const x = c.x;
      const y = c.y;
      // A travelling swell, itself bent by a slower one, like a scarf lifted by the air.
      const swell = Math.sin(x * 0.0052 + y * 0.0016 - time * 0.32 + 0.9 * Math.sin(y * 0.0035 + time * 0.11));
      const sway = Math.sin(y * 0.0062 - time * 0.24 + x * 0.0012);
      const px = x + amp * 0.45 * sway;
      const py = y + amp * swell;
      // The cloth swells where it rises and thins where it falls, so circles breathe with the folds.
      const r = Math.max(0.6, c.r * (1 + 0.1 * swell));
      // The silk light: a band running across the swell, brightest where the cloth faces it.
      const light = 0.5 + 0.5 * Math.sin(x * 0.0042 + y * 0.0026 - time * 0.2 + 2 * swell * 0.5);
      const s = Math.min(1, Math.max(0, 0.18 + 0.72 * light * (0.65 + 0.35 * swell) + c.tint));
      ctx.fillStyle = colors[Math.round(s * (SHADES - 1))];
      ctx.beginPath();
      ctx.arc(px, py, r, 0, TAU);
      ctx.fill();
      // A small high light on the lit side, which makes each circle a bead of silk.
      if (r > 3 * unit) {
        ctx.fillStyle = 'rgba(255, 236, 200,' + (0.16 * s).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(px - r * 0.22, py - r * 0.24, r * 0.42, 0, TAU);
        ctx.fill();
      }
    }
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
