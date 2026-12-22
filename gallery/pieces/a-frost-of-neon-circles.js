// A Frost of Neon Circles: circle packing with the look of frost on a window.
// Circles are packed from large to small, so each big one settles first and ever smaller ones fill
// the gaps, and no two overlap. Each is a frozen pane: a dark centre that grows faintly tinted
// toward its edge, a fine inner ring like a growth line in the ice, and a neon rim with a soft bloom
// where the light is caught. A small bright crescent sits on the upper left of every pane, as if a
// lamp stood just outside. Colours drift in patches across the window, like crystal grains, and a
// slow diagonal shimmer passes over the glass, waking the rims and crescents it reaches.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 7070;
  const NEON = Gallery.palettes.neon;
  const SHIMMER_SECONDS = 38; // time for the shimmer to cross the window
  const BREATH = 0.012; // how much each rim breathes

  // Add ?seed=<number> to the URL for a different frost.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const COLOURS = NEON.map(rgb);

  let circles = [];
  let pane = null;
  let w = 0;
  let h = 0;
  let unit = 1;
  let phase = 0;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    phase = rng.range(0, TAU);
    const packed = Gallery.packCirclesDescending(rng, size, {
      attempts: 9000,
      biggest: 0.085,
      smallest: 0.008,
      power: 2.2,
      gap: 3 * unit,
    });
    circles = packed.map(function (c) {
      // Colours run in patches, like crystal grains, with some scatter.
      const field = Math.sin(c.x * 0.0042 + phase) + Math.sin(c.y * 0.0056 - phase * 0.7) + 0.6 * Math.sin((c.x + c.y) * 0.003);
      let idx = Math.floor(((field / 2.6 + 1) / 2) * COLOURS.length);
      if (rng.next() < 0.22) idx = Math.floor(rng.next() * COLOURS.length);
      idx = Gallery.clamp(idx, 0, COLOURS.length - 1);
      return { x: c.x, y: c.y, r: c.r, col: COLOURS[idx], ph: rng.range(0, TAU) };
    });

    // The frozen panes never move, so they are painted once.
    pane = Gallery.layer(ctx, function (c) {
      const bg = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      bg.addColorStop(0, '#0d1018');
      bg.addColorStop(1, '#04050a');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < circles.length; i++) {
        const k = circles[i];
        const g = c.createRadialGradient(k.x - k.r * 0.25, k.y - k.r * 0.3, k.r * 0.05, k.x, k.y, k.r);
        g.addColorStop(0, 'rgba(18, 22, 34, 0.96)');
        g.addColorStop(0.7, 'rgba(10, 13, 22, 0.96)');
        g.addColorStop(1, 'rgba(' + k.col[0] + ',' + k.col[1] + ',' + k.col[2] + ',0.2)');
        c.fillStyle = g;
        c.beginPath();
        c.arc(k.x, k.y, k.r, 0, TAU);
        c.fill();
        // A fine inner ring, like a growth line in the ice.
        if (k.r > 9 * unit) {
          c.strokeStyle = 'rgba(' + k.col[0] + ',' + k.col[1] + ',' + k.col[2] + ',0.13)';
          c.lineWidth = 0.8;
          c.beginPath();
          c.arc(k.x, k.y, k.r * 0.72, 0, TAU);
          c.stroke();
        }
      }
      // Frost speckle over the glass.
      const specks = Math.round(Gallery.clamp((w * h) / 90, 3000, 16000));
      for (let i = 0; i < specks; i++) {
        c.fillStyle = 'rgba(200, 220, 255,' + rng.range(0.02, 0.07).toFixed(3) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(pane, 0, 0, size.width, size.height);

    // The shimmer: a soft diagonal band that crosses the window.
    const span = w + h * 0.35;
    const pos = ((time / SHIMMER_SECONDS) % 1.3) * span * 1.3 - span * 0.15;
    const band = span * 0.16;

    for (let pass = 0; pass < 2; pass++) {
      // Pass 0 lays a soft bloom, added to what is beneath; pass 1 draws the crisp rim.
      ctx.globalCompositeOperation = pass === 0 ? 'lighter' : 'source-over';
      for (let i = 0; i < circles.length; i++) {
        const k = circles[i];
        const near = Math.max(0, 1 - Math.abs(k.x + k.y * 0.35 - pos) / band);
        const r = k.r * (1 + BREATH * Math.sin(0.35 * time + k.ph));
        const c = k.col;
        if (pass === 0) {
          const a = 0.06 + 0.3 * near * near;
          ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')';
          ctx.lineWidth = (3.4 + 4 * near) * unit;
        } else {
          const a = 0.5 + 0.5 * near;
          ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')';
          ctx.lineWidth = Math.max(0.9, (1.1 + 1.2 * near) * unit);
        }
        ctx.beginPath();
        ctx.arc(k.x, k.y, r, 0, TAU);
        ctx.stroke();
      }
    }
    // The crescent of lamplight on the upper left of each pane.
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < circles.length; i++) {
      const k = circles[i];
      if (k.r < 7 * unit) continue;
      const near = Math.max(0, 1 - Math.abs(k.x + k.y * 0.35 - pos) / band);
      const a = 0.16 + 0.55 * near;
      ctx.strokeStyle = 'rgba(235, 242, 255,' + a.toFixed(3) + ')';
      ctx.lineWidth = Math.max(1, 1.5 * unit);
      ctx.beginPath();
      ctx.arc(k.x, k.y, k.r * 0.86, Math.PI * 1.08, Math.PI * 1.45);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
