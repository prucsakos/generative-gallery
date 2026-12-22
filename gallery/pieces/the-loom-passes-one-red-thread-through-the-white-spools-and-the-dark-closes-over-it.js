// The Loom Passes One Red Thread Through the White Spools and the Dark Closes Over It: circle packing, read as a loom weaving cloth,
// in black, white and a single red. Circle packing fills a space with circles that never overlap: here they are placed from large to
// small, so the big ones settle first and smaller ones fill the gaps. Each circle is a spool of woven cloth: a plain weave of white
// threads, warp over weft and weft over warp in a checkerboard, on black. About one in four is a negative, with grey threads on black.
// One red weft thread sways slowly up and down the window; where it crosses a spool it takes over the weft rows, red over the white,
// and the red fades from the threads as the thread moves on. The red is used nowhere else.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3131;
  const RED = [214, 22, 34];
  const SWAY = 0.045; // radians per second
  const TRAVEL = 0.84; // fraction of the height the thread sweeps

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let discs = [];
  let cloth = null;
  let front = null;
  let band = 60;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    band = 70 * unit;
    const rng = Gallery.createRandom(seed);
    const packed = Gallery.packCirclesDescending(rng, size, {
      attempts: 9000,
      biggest: 0.1,
      smallest: 0.012,
      power: 2.1,
      gap: 3.2 * unit,
    });
    discs = packed.map(function (c) {
      return {
        x: c.x, y: c.y, r: c.r,
        p: Gallery.clamp(c.r / 9, 2.6 * unit, 6 * unit),
        neg: rng.next() < 0.25,
        tone: rng.range(0.72, 1),
      };
    });

    cloth = Gallery.layer(ctx, function (c) {
      c.fillStyle = '#050505';
      c.fillRect(0, 0, w, h);
      for (let d = 0; d < discs.length; d++) {
        const k = discs[d];
        c.save();
        c.beginPath();
        c.arc(k.x, k.y, k.r, 0, TAU);
        c.clip();
        c.fillStyle = k.neg ? '#0b0b0b' : '#141414';
        c.fillRect(k.x - k.r, k.y - k.r, k.r * 2, k.r * 2);
        const p = k.p;
        const x0 = k.x - k.r;
        const y0 = k.y - k.r;
        const n = Math.ceil((k.r * 2) / p);
        const tone = k.neg ? 78 * k.tone : 236 * k.tone;
        c.fillStyle = 'rgb(' + (tone | 0) + ',' + (tone | 0) + ',' + (tone | 0) + ')';
        const gap = Math.max(0.7, p * 0.16);
        for (let j = 0; j < n; j++) {
          for (let i = 0; i < n; i++) {
            if ((i + j) & 1) c.fillRect(x0 + i * p + gap, y0 + j * p, p - gap * 2, p); // warp thread, vertical
            else c.fillRect(x0 + i * p, y0 + j * p + gap, p, p - gap * 2); // weft thread, horizontal
          }
        }
        // Roundness: dark towards the edge, a soft light high on the left.
        const g = c.createRadialGradient(k.x - k.r * 0.3, k.y - k.r * 0.35, k.r * 0.1, k.x, k.y, k.r * 1.05);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.7, 'rgba(0,0,0,0.18)');
        g.addColorStop(1, 'rgba(0,0,0,0.78)');
        c.fillStyle = g;
        c.fillRect(x0, y0, k.r * 2, k.r * 2);
        c.restore();
        c.strokeStyle = k.neg ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.8)';
        c.lineWidth = Math.max(0.8, unit);
        c.beginPath();
        c.arc(k.x, k.y, k.r, 0, TAU);
        c.stroke();
      }
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 30, 5000, 30000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255,255,255,' + rng.range(0.02, 0.06) + ')' : 'rgba(0,0,0,' + rng.range(0.08, 0.2) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function lineY(x, base, time) {
    return base + 9 * unit * Math.sin(x * 0.012 + time * 0.6) + 4 * unit * Math.sin(x * 0.03 - time * 0.35);
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.drawImage(cloth, 0, 0, size.width, size.height);
    const base = h * (0.5 + (TRAVEL / 2) * Math.sin(SWAY * time));

    // Where the thread crosses a spool, the weft rows turn red, strongest at the thread and fading away from it.
    for (let d = 0; d < discs.length; d++) {
      const k = discs[d];
      const cy = lineY(k.x, base, time);
      if (Math.abs(k.y - cy) > k.r + band) continue;
      ctx.save();
      ctx.beginPath();
      ctx.arc(k.x, k.y, k.r, 0, TAU);
      ctx.clip();
      const p = k.p;
      const x0 = k.x - k.r;
      const y0 = k.y - k.r;
      const n = Math.ceil((k.r * 2) / p);
      const gap = Math.max(0.7, p * 0.16);
      for (let j = 0; j < n; j++) {
        const ry = y0 + j * p + p / 2;
        const a = 1 - Math.abs(ry - lineY(k.x, base, time)) / band;
        if (a <= 0.04) continue;
        ctx.fillStyle = 'rgba(' + RED[0] + ',' + RED[1] + ',' + RED[2] + ',' + (a * a * 0.95).toFixed(3) + ')';
        for (let i = 0; i < n; i++) {
          if (((i + j) & 1) === 0) ctx.fillRect(x0 + i * p, y0 + j * p + gap, p, p - gap * 2);
        }
      }
      ctx.restore();
    }

    // The red thread itself, running through the gaps and over the dark.
    const path = new Path2D();
    for (let x = 0; x <= w; x += 6) {
      const y = lineY(x, base, time);
      if (x === 0) path.moveTo(x, y); else path.lineTo(x, y);
    }
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 5 * unit;
    ctx.stroke(path);
    ctx.strokeStyle = 'rgb(' + RED[0] + ',' + RED[1] + ',' + RED[2] + ')';
    ctx.lineWidth = 2.6 * unit;
    ctx.stroke(path);
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
