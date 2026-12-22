// The Frost Turns One Slow Spiral Across the Black Glass and Every Crystal Keeps Its Place: a phyllotaxis spiral, read as frost on a window, in
// monochrome with fine grain. Phyllotaxis is the way seeds sit in a sunflower: each new seed is placed a fixed golden angle, about 137.5
// degrees, round from the last and a little farther from the centre, which packs them evenly into spirals that run both ways. Here each seed
// is an ice crystal, a six-armed frost star with small side branches, turned to follow the spiral it sits on, and the crystals open one after
// another from the centre outward over about two minutes, each unfolding its arms over a few seconds. Nothing moves once it has grown, as
// frost does not. Then the glass rests, fades and begins to freeze again.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // the golden angle, about 137.5 degrees
  const DEFAULT_SEED = 2024;
  const COUNT = 2400;
  const GROW_SECONDS = 125; // time for all the crystals to appear
  const OPEN_SECONDS = 3; // time one crystal takes to unfold
  const HOLD = 25;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let cx = 0;
  let cy = 0;
  let size = 12;
  let crystals = [];
  let baked = 0;
  let paint = null;
  let paintCtx = null;
  let back = null;
  let front = null;
  let now = 0;

  function setup(ctx, dims) {
    const rng = Gallery.createRandom(seed);
    w = dims.width;
    h = dims.height;
    unit = Gallery.unitOf(w, h);
    cx = w / 2;
    cy = h / 2;
    const c = Math.hypot(w, h) * 0.5 / Math.sqrt(COUNT);
    size = c * 1.2;
    crystals = [];
    for (let i = 0; i < COUNT; i++) {
      const r = c * Math.sqrt(i + 0.5);
      const a = i * GOLDEN;
      crystals.push({
        x: cx + Math.cos(a) * r,
        y: cy + Math.sin(a) * r,
        rot: a + rng.range(-0.12, 0.12),
        s: size * rng.range(0.8, 1.15),
        alpha: rng.range(0.3, 0.8),
        born: (i / COUNT) * GROW_SECONDS * (0.85 + 0.15 * (i / COUNT)) + rng.range(0, 1.5),
      });
    }
    baked = 0;
    now = 0;
    paint = Gallery.layer(ctx, function () {});
    paintCtx = paint.getContext('2d');
    back = Gallery.layer(ctx, function (b) {
      const g = b.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#0b0d10');
      g.addColorStop(0.5, '#15181d');
      g.addColorStop(1, '#0c0e11');
      b.fillStyle = g;
      b.fillRect(0, 0, w, h);
      // A faint cold glow at the centre, like light on a pane.
      const glow = b.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(w, h) * 0.5);
      glow.addColorStop(0, 'rgba(120, 130, 145, 0.16)');
      glow.addColorStop(1, 'rgba(120, 130, 145, 0)');
      b.fillStyle = glow;
      b.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (f) {
      Gallery.fillRadialFade(f, cx, cy, Math.min(w, h) * 0.45, Math.hypot(w, h) * 0.62, 'rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.55)', w, h);
      Gallery.scatterGrain(f, rng, w, h, { divisor: 12, min: 10000, max: 90000, light: '235, 240, 248', lightAlpha: [0.03, 0.1], dark: '0, 0, 0', darkAlpha: [0.1, 0.24] });
    });
  }

  // One frost star: six arms, each with two pairs of side branches pointing outward, all at `grow` (0 to 1) of full size.
  function addCrystal(c, k, grow) {
    const s = k.s * grow;
    for (let m = 0; m < 6; m++) {
      const a = k.rot + (m * Math.PI) / 3;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      c.moveTo(k.x, k.y);
      c.lineTo(k.x + ca * s, k.y + sa * s);
      for (let b = 0; b < 2; b++) {
        const at = b === 0 ? 0.45 : 0.75;
        const len = s * (b === 0 ? 0.42 : 0.28);
        const bx = k.x + ca * s * at;
        const by = k.y + sa * s * at;
        for (let side = -1; side <= 1; side += 2) {
          const ba = a + side * 1.05;
          c.moveTo(bx, by);
          c.lineTo(bx + Math.cos(ba) * len, by + Math.sin(ba) * len);
        }
      }
    }
  }

  function strokeCrystal(c, k, grow) {
    c.strokeStyle = 'rgba(232, 238, 246,' + (k.alpha * (0.35 + 0.65 * grow)) + ')';
    c.beginPath();
    addCrystal(c, k, grow);
    c.stroke();
  }

  function draw(ctx, dims, dt, time) {
    now = time;
    // Crystals that have finished opening are drawn once into the frost layer and never again.
    paintCtx.lineCap = 'round';
    paintCtx.lineWidth = Math.max(0.7, 0.95 * unit);
    while (baked < COUNT && time - crystals[baked].born >= OPEN_SECONDS) {
      strokeCrystal(paintCtx, crystals[baked], 1);
      baked++;
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, dims.width, dims.height);
    ctx.drawImage(paint, 0, 0, dims.width, dims.height);
    // The crystals still opening, drawn live at part size.
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(0.7, 0.95 * unit);
    for (let i = baked; i < COUNT && crystals[i].born <= time; i++) {
      const u = (time - crystals[i].born) / OPEN_SECONDS;
      const e = u * u * (3 - 2 * u);
      strokeCrystal(ctx, crystals[i], e);
    }
    ctx.drawImage(front, 0, 0, dims.width, dims.height);
  }

  Gallery.animate({
    setup: setup,
    draw: draw,
    done: function () { return now >= GROW_SECONDS + OPEN_SECONDS + 3 + HOLD; },
  });
})();
