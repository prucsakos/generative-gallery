// The Last Embers Trace Their Gold Loops Through the Moss-Green Dark: Lissajous curves with drifting phases, read
// as embers in a dying fire, in muted greens and gold. A Lissajous curve is the path of a point that swings
// left and right at one rate and up and down at another; the ratio of the two rates sets the shape of the loops,
// and the phase, the head start of one swing over the other, turns a closed knot into a slowly opening and
// closing ribbon. Here seven curves with different ratios (3:2, 4:3, 5:4, 5:3, 7:4, 7:5, 3:1) are drawn as
// fine lines, each with its phase drifting at a slow rate of its own, so every knot breathes. Each curve is
// sampled as a thread of points; the line is gold at its hot places and moss green where it cools, and the
// curve leaves a faint after-glow that fades like a cooling coal. A few sparks lift off the curves and rise.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6161;
  const SAMPLES = 900;
  const RATIOS = [[3, 2], [4, 3], [5, 4], [5, 3], [7, 4], [7, 5], [3, 1]];
  const SPARKS = 90;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let bg = null;
  let curves = [];
  let sparks = [];
  let trail = null;
  let trailCtx = null;
  let debt = 0;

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
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    curves = RATIOS.map(function (r, i) {
      return {
        a: r[0], b: r[1],
        rate: rng.range(0.012, 0.03) * (rng.next() < 0.5 ? -1 : 1),
        phase: rng.range(0, TAU),
        cx: w * (0.5 + rng.range(-0.1, 0.1)),
        cy: h * (0.5 + rng.range(-0.08, 0.08)),
        sx: w * rng.range(0.3, 0.44),
        sy: h * rng.range(0.3, 0.42),
        hue: i / RATIOS.length,
      };
    });
    sparks = [];
    for (let k = 0; k < SPARKS; k++) sparks.push(newSpark(true));
    trail = document.createElement('canvas');
    trail.width = ctx.canvas.width;
    trail.height = ctx.canvas.height;
    trailCtx = trail.getContext('2d');
    trailCtx.setTransform(ctx.getTransform());
    debt = 0;
    bg = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h * 0.6, 0, w / 2, h * 0.6, Math.hypot(w, h) * 0.6);
      g.addColorStop(0, '#1c1a0c');
      g.addColorStop(0.55, '#0e1209');
      g.addColorStop(1, '#050704');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
  }

  function newSpark(anywhere) {
    return {
      x: rng.range(0, 1) * w,
      y: anywhere ? rng.range(0, 1) * h : h * rng.range(0.5, 1),
      vx: rng.range(-4, 4),
      vy: -rng.range(6, 18),
      life: rng.range(0.3, 1),
      s: rng.range(0.8, 2.2),
    };
  }

  function draw(ctx, size, dt, time) {
    const step = Math.min(dt, 0.05);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = Math.max(0.8, 1 * unit);
    for (let i = 0; i < curves.length; i++) {
      const c = curves[i];
      const ph = c.phase + time * c.rate * TAU;
      const runs = 6;
      const per = SAMPLES / runs;
      for (let r = 0; r < runs; r++) {
        const heat = 0.5 + 0.5 * Math.sin(time * 0.15 + c.hue * TAU + r * 1.3);
        const red = 60 + 150 * heat;
        const grn = 120 + 40 * heat;
        const blu = 50 - 20 * heat;
        ctx.strokeStyle = 'rgba(' + (red | 0) + ',' + (grn | 0) + ',' + (blu | 0) + ',' + (0.3 + 0.35 * heat).toFixed(2) + ')';
        ctx.beginPath();
        for (let s = r * per; s <= (r + 1) * per; s++) {
          const t = (s / SAMPLES) * TAU;
          const x = c.cx + Math.sin(c.a * t + ph) * c.sx;
          const y = c.cy + Math.sin(c.b * t) * c.sy;
          if (s === r * per) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }

    // Sparks rise from the embers and go out.
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < sparks.length; k++) {
      const s = sparks[k];
      s.x += (s.vx + Math.sin(time + k) * 3) * step * unit;
      s.y += s.vy * step * unit;
      s.life -= step * 0.08;
      if (s.life <= 0 || s.y < -10) { sparks[k] = newSpark(false); continue; }
      ctx.fillStyle = 'rgba(240, 190, 90,' + (0.7 * Math.min(1, s.life * 2)).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.s * unit, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 220,
    setup: setup,
    draw: draw,
  });
})();
