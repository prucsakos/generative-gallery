// What the Shuttle Carries Across: circles packed so that none overlap, the way threads fill a cloth.
// Circles are packed from large to small, so big ones settle first and smaller ones fill the gaps, and
// each is a spool of indigo thread, wound in fine rings with a soft sheen. Behind them stand the faint
// vertical threads of the warp. A warm shuttle line sways slowly over the packing, passing over one
// spool and under the next, as a weft thread does, and as it crosses each circle it lights it amber;
// the glow cools slowly behind it, so the shuttle leaves a long warm wake. A small bobbin rides
// along the thread.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 606;
  const PALETTE = Gallery.palettes.indigo;
  const ACCENT = [236, 138, 78]; // the one warm colour
  const SHUTTLE_SPEED = 0.06; // radians per second of the sway
  const SHUTTLE_TRAVEL = 0.8; // fraction of the height the line sweeps
  const COOL = 0.34; // how quickly a lit circle cools, per second

  // Add ?seed=<number> to the URL for a different packing.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const BLUES = PALETTE.map(rgb);

  let circles = [];
  let cloth = null;
  let w = 0;
  let h = 0;
  let unit = 1;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const rng = Gallery.createRandom(seed);
    const packed = Gallery.packCirclesDescending(rng, size, {
      attempts: 8000,
      biggest: 0.085,
      smallest: 0.014,
      power: 2.1,
      gap: 3 * unit,
    });
    circles = packed.map(function (c) {
      return { x: c.x, y: c.y, r: c.r, col: BLUES[(rng.next() * BLUES.length) | 0], heat: 0, over: rng.next() < 0.5 };
    });

    // The cloth: the warp and the wound spools never move, so they are painted once.
    cloth = Gallery.layer(ctx, function (c) {
      const bg = c.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0d1c33');
      bg.addColorStop(1, '#07111f');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      const spacing = 6 * unit;
      for (let x = 0, i = 0; x < w; x += spacing, i++) {
        c.fillStyle = i % 6 === 0 ? 'rgba(130, 170, 225, 0.11)' : 'rgba(120, 160, 210, 0.05)';
        c.fillRect(x, 0, 1, h);
      }
      for (let i = 0; i < circles.length; i++) {
        const k = circles[i];
        const g = c.createRadialGradient(k.x - k.r * 0.3, k.y - k.r * 0.34, k.r * 0.1, k.x, k.y, k.r);
        g.addColorStop(0, 'rgb(' + Math.min(255, k.col[0] + 46) + ',' + Math.min(255, k.col[1] + 50) + ',' + Math.min(255, k.col[2] + 54) + ')');
        g.addColorStop(1, 'rgb(' + (k.col[0] * 0.55 | 0) + ',' + (k.col[1] * 0.55 | 0) + ',' + (k.col[2] * 0.6 | 0) + ')');
        c.fillStyle = g;
        c.beginPath();
        c.arc(k.x, k.y, k.r, 0, TAU);
        c.fill();
        // Thread wound in fine rings.
        const step = 2.6 * unit;
        if (k.r > 6 * unit) {
          c.lineWidth = 1;
          for (let rr = k.r - step * 0.7, j = 0; rr > k.r * 0.12; rr -= step, j++) {
            c.strokeStyle = j % 2 ? 'rgba(180, 205, 255, 0.13)' : 'rgba(2, 8, 24, 0.22)';
            c.beginPath();
            c.arc(k.x, k.y, rr, 0, TAU);
            c.stroke();
          }
        }
        // A dark edge to the spool.
        c.strokeStyle = 'rgba(2, 6, 18, 0.85)';
        c.lineWidth = Math.max(1, 1.5 * unit);
        c.beginPath();
        c.arc(k.x, k.y, k.r, 0, TAU);
        c.stroke();
      }
    });
  }

  // The height of the weft thread at a given x: it sways slowly and ripples a little along its length.
  function lineY(x, base, time) {
    return base + 12 * unit * Math.sin(x * 0.011 + time * 0.7) + 5 * unit * Math.sin(x * 0.027 - time * 0.4);
  }

  function draw(ctx, size, dt, time) {
    const d = Math.min(dt, 0.05);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(cloth, 0, 0, size.width, size.height);
    const base = h * (0.5 + (SHUTTLE_TRAVEL / 2) * Math.sin(SHUTTLE_SPEED * time));

    // Heat: circles the line crosses light up, then cool.
    const lit = [];
    for (let i = 0; i < circles.length; i++) {
      const c = circles[i];
      const dist = Math.abs(c.y - lineY(c.x, base, time));
      if (dist < c.r) c.heat = Math.max(c.heat, 1 - dist / c.r);
      else c.heat = Math.max(0, c.heat - COOL * d);
      if (c.heat > 0.02) lit.push(c);
    }
    // The warm glow of lit spools.
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < lit.length; i++) {
      const c = lit[i];
      const a = 0.5 * c.heat * c.heat + 0.12 * c.heat;
      const g = ctx.createRadialGradient(c.x - c.r * 0.2, c.y - c.r * 0.2, 0, c.x, c.y, c.r);
      g.addColorStop(0, 'rgba(' + ACCENT[0] + ',' + ACCENT[1] + ',' + ACCENT[2] + ',' + a.toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + ACCENT[0] + ',' + ACCENT[1] + ',' + ACCENT[2] + ',' + (a * 0.35).toFixed(3) + ')');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(' + ACCENT[0] + ',' + ACCENT[1] + ',' + ACCENT[2] + ',' + (0.8 * c.heat).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1, 1.4 * unit);
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, TAU);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';

    // The weft thread.
    const path = new Path2D();
    for (let x = 0; x <= w; x += 6) {
      const y = lineY(x, base, time);
      if (x === 0) path.moveTo(x, y); else path.lineTo(x, y);
    }
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(24, 12, 6, 0.55)';
    ctx.lineWidth = 4.6 * unit;
    ctx.stroke(path);
    ctx.strokeStyle = 'rgb(' + ACCENT[0] + ',' + ACCENT[1] + ',' + ACCENT[2] + ')';
    ctx.lineWidth = 2.6 * unit;
    ctx.stroke(path);

    // The thread passes under some spools: they are painted back over it.
    for (let i = 0; i < circles.length; i++) {
      const c = circles[i];
      if (c.over) continue;
      const dist = Math.abs(c.y - lineY(c.x, base, time));
      if (dist > c.r + 4 * unit) continue;
      ctx.save();
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, TAU);
      ctx.clip();
      ctx.drawImage(cloth, 0, 0, size.width, size.height);
      if (c.heat > 0.02) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(' + ACCENT[0] + ',' + ACCENT[1] + ',' + ACCENT[2] + ',' + (0.4 * c.heat * c.heat + 0.1 * c.heat).toFixed(3) + ')';
        ctx.fillRect(c.x - c.r, c.y - c.r, c.r * 2, c.r * 2);
      }
      ctx.restore();
    }

    // The shuttle itself, riding the thread.
    const sx = w * (0.5 + 0.44 * Math.sin(time * 0.32));
    const sy = lineY(sx, base, time);
    const gl = ctx.createRadialGradient(sx, sy, 0, sx, sy, 46 * unit);
    gl.addColorStop(0, 'rgba(255, 190, 110, 0.55)');
    gl.addColorStop(1, 'rgba(255, 190, 110, 0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = gl;
    ctx.fillRect(sx - 46 * unit, sy - 46 * unit, 92 * unit, 92 * unit);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ffd9a8';
    ctx.beginPath();
    ctx.ellipse(sx, sy, 11 * unit, 3.6 * unit, Math.atan2(lineY(sx + 3, base, time) - sy, 3), 0, TAU);
    ctx.fill();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
