// The Snow Drifts Its White Loops Down the Grey Pass and the Ridges Keep Still: Lissajous curves with drifting phases, read as snow falling on a
// mountain pass, in monochrome with fine grain. A Lissajous curve is the path of a point that swings sideways at one rate and up and down at
// another: x = sin(a t + phase), y = sin(b t). Here every flake does exactly that around a centre that itself falls at a steady pace, so it
// does not drop straight but loops and weaves down the air, and the loops are the Lissajous figure stretched out in time. Each flake has its own
// small whole-number ratio, a to b, such as 2 to 3 or 3 to 4, and its phase drifts slowly, so the loop of one flake opens and folds flat and
// opens again as it falls. A short tail behind each flake draws the curve it has just made. Three layers of snow, far, middle and near, give the
// pass its depth: the near flakes are large, quick and wide in their loops, the far ones small and faint. Behind them stand three grey ridges.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3535;
  const CYCLE = 260;
  const RATIOS = [[2, 3], [3, 2], [3, 4], [1, 2], [2, 1], [4, 5], [5, 4]];
  const TAIL = 12; // samples in a flake's tail
  const LAYERS = [
    { count: 150, fall: 16, loop: 14, rate: 0.55, width: 0.8, alpha: 0.42, tail: 1.5, size: 0.9 },
    { count: 110, fall: 28, loop: 26, rate: 0.7, width: 1.1, alpha: 0.62, tail: 1.3, size: 1.3 },
    { count: 70, fall: 46, loop: 46, rate: 0.85, width: 1.6, alpha: 0.85, tail: 1.1, size: 2.0 },
  ];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  let rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let flakes = [];
  let back = null;
  let front = null;

  function ridge(c, base, amp, shift, fill, edge) {
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(0, h);
    const pts = [];
    for (let x = 0; x <= w; x += 4) {
      const u = x / w;
      const e = Math.abs(u - 0.5) * 2; // high at both sides, a low pass in the middle
      const y = h * (base - amp * Math.pow(e, 1.1)) - h * amp * 0.12 * Math.sin(u * 15 + shift) - h * amp * 0.05 * Math.sin(u * 39 + shift * 1.7) - h * amp * 0.022 * Math.sin(u * 93 + shift * 2.9);
      pts.push(y);
      c.lineTo(x, y);
    }
    c.lineTo(w, h);
    c.closePath();
    c.fill();
    c.strokeStyle = edge;
    c.lineWidth = Math.max(1, unit);
    c.beginPath();
    for (let i = 0; i < pts.length; i++) { if (i === 0) c.moveTo(0, pts[0]); else c.lineTo(i * 4, pts[i]); }
    c.stroke();
  }

  function setup(ctx, size) {
    rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    flakes = [];
    for (let k = 0; k < LAYERS.length; k++) {
      const L = LAYERS[k];
      const list = [];
      for (let i = 0; i < L.count; i++) {
        const r = RATIOS[(rng.next() * RATIOS.length) | 0];
        list.push({
          x0: rng.range(-0.05, 1.05) * w,
          y0: rng.range(0, 1) * (h + 60 * unit),
          a: r[0],
          b: r[1],
          ph1: rng.range(0, TAU),
          ph2: rng.range(0, TAU),
          drift: rng.range(0.04, 0.12) * (rng.next() < 0.5 ? -1 : 1),
          ax: L.loop * unit * rng.range(0.6, 1.3),
          ay: L.loop * unit * rng.range(0.4, 0.9),
          speed: L.fall * unit * rng.range(0.8, 1.2),
          rate: L.rate * rng.range(0.7, 1.3),
        });
      }
      flakes.push(list);
    }
    back = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#090909');
      g.addColorStop(0.6, '#1a1a1b');
      g.addColorStop(1, '#2c2c2d');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const glow = c.createRadialGradient(w / 2, h * 0.64, 0, w / 2, h * 0.64, h * 0.7);
      glow.addColorStop(0, 'rgba(210, 210, 210, 0.2)');
      glow.addColorStop(1, 'rgba(210, 210, 210, 0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
      ridge(c, 0.62, 0.3, 1.1, 'rgba(70, 70, 72, 0.92)', 'rgba(220, 220, 220, 0.34)');
      ridge(c, 0.76, 0.3, 3.9, 'rgba(42, 42, 44, 0.96)', 'rgba(210, 210, 210, 0.24)');
      ridge(c, 0.9, 0.26, 2.3, 'rgba(18, 18, 19, 1)', 'rgba(200, 200, 200, 0.16)');
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const r = Gallery.createRandom(seed + 4);
      const k = Math.round(Gallery.clamp((w * h) / 14, 8000, 70000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = r.next() < 0.5 ? 'rgba(255, 255, 255,' + r.range(0.03, 0.08) + ')' : 'rgba(0, 0, 0,' + r.range(0.1, 0.22) + ')';
        c.fillRect(r.next() * w, r.next() * h, 1, 1);
      }
    });
  }

  // The flake's place at time tt: a Lissajous loop around a centre that falls at a steady pace.
  function place(f, tt, span, out) {
    const t = tt * f.rate;
    out.x = f.x0 + Math.sin(f.a * t + f.ph1 + tt * f.drift) * f.ax;
    const fall = f.y0 + f.speed * tt + Math.sin(f.b * t + f.ph2) * f.ay;
    out.y = ((fall % span) + span) % span - 30 * unit;
  }

  const spot = { x: 0, y: 0 };

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const span = h + 60 * unit;
    for (let k = 0; k < LAYERS.length; k++) {
      const L = LAYERS[k];
      const tail = new Path2D();
      const heads = new Path2D();
      for (let i = 0; i < flakes[k].length; i++) {
        const f = flakes[k][i];
        let py = 0;
        for (let s = 0; s <= TAIL; s++) {
          place(f, time - (s / TAIL) * L.tail, span, spot);
          if (s === 0) {
            heads.moveTo(spot.x + L.size * unit, spot.y);
            heads.arc(spot.x, spot.y, L.size * unit, 0, TAU);
            tail.moveTo(spot.x, spot.y);
          } else if (Math.abs(spot.y - py) > 80 * unit) {
            tail.moveTo(spot.x, spot.y);
          } else {
            tail.lineTo(spot.x, spot.y);
          }
          py = spot.y;
        }
      }
      ctx.strokeStyle = 'rgba(240, 240, 240,' + (L.alpha * 0.55) + ')';
      ctx.lineWidth = L.width * unit * 0.8;
      ctx.stroke(tail);
      ctx.fillStyle = 'rgba(255, 255, 255,' + L.alpha + ')';
      ctx.fill(heads);
    }
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
