// The Candles Set Their One Gold Flame Among the Blue Roundels and the Lancets Keep the Light: circle packing, read as a cathedral lit by
// candles, in deep blues with one warm accent. Circle packing fills a shape with circles that never overlap, big ones placed first and
// ever smaller ones fitted into the gaps, until little room is left. Here three tall pointed windows, lancets, stand side by side in
// dark stone, and each is packed with roundels of stained glass in cobalt, ultramarine and midnight, with a dark line of lead between
// them. Here and there a roundel is amber, and these are the candle-lit panes: each flickers on its own slow rhythm and warms the blue
// glass around it, so the light seems to travel through the window from pane to pane. At the foot of the stone, a row of small
// candles burns in the same gold. Gold is the only warm colour in the whole piece.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 2020;
  const CYCLE = 280;
  const BLUES = [[12, 24, 70], [20, 44, 108], [30, 62, 138], [16, 36, 92], [40, 80, 158], [8, 16, 50], [52, 96, 170]];
  const GOLD = [255, 176, 72];
  const WARM_SHARE = 0.075;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let arches = [];
  let circles = [];
  let warm = [];
  let candles = [];
  let stone = null;

  function insideArch(a, x, y, r) {
    const m = a.margin + r;
    if (y > a.yb - m) return false;
    if (y >= a.ys) return x >= a.x0 + m && x <= a.x1 - m;
    const R = a.W - m;
    if (R <= 0) return false;
    return Math.hypot(x - a.x1, y - a.ys) <= R && Math.hypot(x - a.x0, y - a.ys) <= R;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const short = Math.min(w, h);
    const yb = h * 1.01;
    // Three lancets: a taller, wider one in the middle.
    const spec = [[0.075, 0.25, 0.14], [0.375, 0.25, 0.035], [0.675, 0.25, 0.14]];
    // x start, width (as fractions of w), apex top (as fraction of h)
    spec[1][1] = 0.25;
    arches = spec.map(function (s) {
      const W = s[1] * w;
      const x0 = s[0] * w;
      const x1 = x0 + W;
      const ht = yb - s[2] * h;
      const ys = yb - ht + W * Math.sqrt(3) / 2;
      return { x0: x0, x1: x1, W: W, ys: ys, yb: yb, margin: 3 * unit };
    });
    circles = [];
    arches.forEach(function (a, ai) {
      const placed = [];
      const attempts = 5200;
      for (let i = 0; i < attempts; i++) {
        const t = i / attempts;
        const r = short * (0.0075 + (0.062 - 0.0075) * Math.pow(1 - t, 2.4)) * rng.range(0.82, 1);
        const x = rng.range(a.x0, a.x1);
        const y = rng.range(a.ys - a.W * 0.87, a.yb);
        if (!insideArch(a, x, y, r)) continue;
        let fits = true;
        for (let k = 0; k < placed.length; k++) {
          const dx = x - placed[k].x;
          const dy = y - placed[k].y;
          const cl = r + placed[k].r + 2.6 * unit;
          if (dx * dx + dy * dy < cl * cl) { fits = false; break; }
        }
        if (fits) placed.push({ x: x, y: y, r: r });
      }
      placed.forEach(function (p) {
        const isWarm = rng.next() < WARM_SHARE && p.r > 5 * unit;
        const col = BLUES[(rng.next() * BLUES.length) | 0];
        circles.push({ x: p.x, y: p.y, r: p.r, col: col, warm: isWarm, ph: rng.range(0, TAU), f: rng.range(0.5, 1.3), arch: ai });
      });
    });
    warm = circles.filter(function (c) { return c.warm; });
    candles = [];
    const nC = 13;
    for (let i = 0; i < nC; i++) candles.push({ x: ((i + 0.5) / nC) * w, ph: rng.range(0, TAU), s: rng.range(0.8, 1.15) });
    stone = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#05081a');
      g.addColorStop(1, '#0a1230');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Faint courses of stone in the dark.
      c.strokeStyle = 'rgba(70, 90, 150, 0.1)';
      c.lineWidth = 1;
      for (let y = 20 * unit; y < h; y += 34 * unit) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(w, y);
        c.stroke();
      }
      // The window openings: dark glass behind the roundels, and a pale frame.
      arches.forEach(function (a) {
        const p = new Path2D();
        p.moveTo(a.x0, a.yb);
        p.lineTo(a.x0, a.ys);
        p.arc(a.x1, a.ys, a.x1 - a.x0, Math.PI, Math.PI + Math.PI / 3, false);
        p.arc(a.x0, a.ys, a.x1 - a.x0, Math.PI * 2 - Math.PI / 3, Math.PI * 2, false);
        p.lineTo(a.x1, a.yb);
        p.closePath();
        c.fillStyle = '#02040e';
        c.fill(p);
        c.strokeStyle = 'rgba(120, 150, 220, 0.5)';
        c.lineWidth = 2.4 * unit;
        c.stroke(p);
        c.strokeStyle = 'rgba(120, 150, 220, 0.18)';
        c.lineWidth = 1;
        c.save();
        c.translate(0, 0);
        c.stroke(p);
        c.restore();
      });
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(2, 3, 10, 0)');
      v.addColorStop(1, 'rgba(2, 3, 10, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(stone, 0, 0, size.width, size.height);

    // Each candle-lit pane flickers on its own rhythm.
    for (let i = 0; i < warm.length; i++) {
      const c = warm[i];
      c.glow = 0.7 + 0.3 * Math.sin(time * c.f + c.ph) * Math.sin(time * c.f * 0.37 + c.ph * 2) + 0.1 * Math.sin(time * 3.1 + c.ph);
    }
    for (let i = 0; i < circles.length; i++) {
      const c = circles[i];
      let lit = 0;
      if (!c.warm) {
        for (let k = 0; k < warm.length; k++) {
          const o = warm[k];
          const dx = c.x - o.x;
          const dy = c.y - o.y;
          const d2 = dx * dx + dy * dy;
          const reach = o.r * 4.5;
          if (d2 < reach * reach) lit += (1 - Math.sqrt(d2) / reach) * o.glow;
        }
        lit = Math.min(0.55, lit * 0.55);
      }
      let r;
      let g;
      let b;
      if (c.warm) {
        const f = c.glow;
        r = GOLD[0] * (0.7 + 0.3 * f);
        g = GOLD[1] * (0.62 + 0.38 * f);
        b = GOLD[2] * (0.5 + 0.5 * f);
      } else {
        r = c.col[0] + (GOLD[0] - c.col[0]) * lit * 0.35;
        g = c.col[1] + (GOLD[1] - c.col[1]) * lit * 0.3;
        b = c.col[2] + (GOLD[2] - c.col[2]) * lit * 0.12 + 20 * lit;
      }
      ctx.fillStyle = 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, TAU);
      ctx.fill();
      // A gloss on the glass, upper left.
      if (c.r > 5 * unit) {
        ctx.fillStyle = c.warm ? 'rgba(255, 244, 210,' + (0.18 + 0.25 * c.glow).toFixed(2) + ')' : 'rgba(170, 200, 255,' + (0.1 + 0.2 * lit).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(c.x - c.r * 0.28, c.y - c.r * 0.3, c.r * 0.46, 0, TAU);
        ctx.fill();
      }
      // The lead.
      ctx.strokeStyle = 'rgba(2, 4, 14, 0.9)';
      ctx.lineWidth = Math.max(1, 1.7 * unit);
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, TAU);
      ctx.stroke();
    }
    // The glow of the lit panes, added to the glass.
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < warm.length; i++) {
      const c = warm[i];
      const rad = c.r * 3.2;
      const gr = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, rad);
      gr.addColorStop(0, 'rgba(255, 170, 70,' + (0.3 * c.glow).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255, 170, 70, 0)');
      ctx.fillStyle = gr;
      ctx.fillRect(c.x - rad, c.y - rad, rad * 2, rad * 2);
    }
    // The candles at the foot of the stone.
    for (let i = 0; i < candles.length; i++) {
      const cd = candles[i];
      const fl = 0.85 + 0.15 * Math.sin(time * 2.7 + cd.ph) * Math.sin(time * 1.2 + cd.ph * 2);
      const x = cd.x;
      const y = h * 0.965;
      const rad = 34 * unit * cd.s * fl;
      const gr = ctx.createRadialGradient(x, y - 6 * unit, 0, x, y - 6 * unit, rad);
      gr.addColorStop(0, 'rgba(255, 176, 72, 0.6)');
      gr.addColorStop(1, 'rgba(255, 176, 72, 0)');
      ctx.fillStyle = gr;
      ctx.fillRect(x - rad, y - 6 * unit - rad, rad * 2, rad * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < candles.length; i++) {
      const cd = candles[i];
      const fl = 0.85 + 0.15 * Math.sin(time * 2.7 + cd.ph) * Math.sin(time * 1.2 + cd.ph * 2);
      ctx.fillStyle = 'rgba(196, 210, 240, 0.9)';
      ctx.fillRect(cd.x - 2.2 * unit, h * 0.965, 4.4 * unit, 16 * unit);
      ctx.fillStyle = 'rgb(255, 190, 90)';
      ctx.beginPath();
      ctx.ellipse(cd.x, h * 0.965 - 3.5 * unit, 2.2 * unit * fl, 5.8 * unit * fl, 0, 0, TAU);
      ctx.fill();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
