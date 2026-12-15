// Snow Keeps Its Slow Lissajous Over the Amber Pass: Lissajous curves with drifting phases,
// read as snow falling in a mountain pass at dusk. A Lissajous curve is the path of a point
// whose x and y each swing back and forth as a sine wave, with their own frequencies, say 3 to 2;
// the ratio fixes the shape, and the phase between them turns it. Here the phases never stop
// drifting, so every curve slowly unfolds into the next. Two layers use them:
//   - five big closed curves of glowing beads hang between the ridges, like wind-blown snow;
//   - every falling flake sways on its own small Lissajous loop as it comes down.
// Dusk glows amber and rose through the notch of the pass; the ridges, the snow and the
// edges fade into black.
//
// Every frame is a pure function of `time`, so a resize only rebuilds the layout.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 5019;
  const RATIOS = [[3, 2], [5, 4], [3, 4], [2, 3], [5, 6], [4, 3], [1, 2]];
  const AMBER = [255, 178, 84];
  const ROSE = [255, 112, 138];
  const EMBER = [236, 86, 72];
  const PALE = [255, 226, 190];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const thumb = document.documentElement.classList.contains('is-thumb');

  let back = null;
  let front = null;
  let veil = null;
  let ribbons = [];
  let flakes = [];
  let unit = 1;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function mix(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function css(c, a) {
    return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + a + ')';
  }

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  // A ridgeline: a sum of sharp ridged waves, so it comes out as peaks and saddles. `dip` cuts
  // the notch of the pass out of the middle.
  function makeRidge(rng, base, amp, dip) {
    const waves = [];
    for (let k = 0; k < 6; k++) {
      waves.push({ f: 1.1 * Math.pow(1.85, k) + rng.range(-0.2, 0.2), p: rng.range(0, TAU), a: Math.pow(0.52, k) });
    }
    const norm = waves.reduce(function (s, w) { return s + w.a; }, 0);
    return function (x) {
      let n = 0;
      for (const w of waves) n += w.a * (1 - Math.abs(Math.sin(x * w.f * Math.PI + w.p)));
      let y = base - amp * (n / norm);
      if (dip) y += dip * Math.exp(-Math.pow((x - 0.5) / 0.13, 2));
      return y;
    };
  }

  function paintRidge(c, w, h, fn, fill, rim, rimWidth) {
    const step = Math.max(2, w / 700);
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w + step; x += step) c.lineTo(x, fn(x / w) * h);
    c.lineTo(w + step, h);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    if (rim) {
      c.beginPath();
      for (let x = 0; x <= w + step; x += step) {
        if (x === 0) c.moveTo(x, fn(x / w) * h);
        else c.lineTo(x, fn(x / w) * h);
      }
      c.strokeStyle = rim;
      c.lineWidth = rimWidth;
      c.stroke();
    }
  }

  function setup(ctx, size) {
    const w = size.width;
    const h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    const rng = Gallery.createRandom(seed);

    const far = makeRidge(rng, 0.7, 0.2, 0.17);
    const mid = makeRidge(rng, 0.82, 0.17, 0.08);
    const near = makeRidge(rng, 0.97, 0.15, 0);

    back = layer(ctx, function (c) {
      const sky = c.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#040203');
      sky.addColorStop(0.35, '#1b0a10');
      sky.addColorStop(0.62, '#5a1f26');
      sky.addColorStop(0.76, '#c0602e');
      sky.addColorStop(1, '#2a0c0c');
      c.fillStyle = sky;
      c.fillRect(0, 0, w, h);
      const glow = c.createRadialGradient(w * 0.5, h * 0.66, 0, w * 0.5, h * 0.66, Math.max(w, h) * 0.5);
      glow.addColorStop(0, 'rgba(255, 196, 110, 0.55)');
      glow.addColorStop(0.25, 'rgba(240, 120, 90, 0.28)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
      paintRidge(c, w, h, far, '#220d12', 'rgba(255, 140, 120, 0.5)', 1.4);
    });
    front = layer(ctx, function (c) {
      paintRidge(c, w, h, mid, '#0e0508', 'rgba(255, 120, 130, 0.22)', 1.2);
      paintRidge(c, w, h, near, '#030102', 'rgba(255, 150, 120, 0.1)', 1);
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h * 0.55, Math.min(w, h) * 0.3, w / 2, h * 0.55, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.78)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });

    // Five big curves, each its own ratio, colour and slow phase drift.
    const colours = [AMBER, ROSE, mix(AMBER, PALE, 0.4), EMBER, mix(ROSE, PALE, 0.35)];
    const used = RATIOS.slice();
    ribbons = colours.map(function (col, i) {
      const pick = used.splice(Math.floor(rng.range(0, used.length)), 1)[0];
      return {
        a: pick[0],
        b: pick[1],
        colour: col,
        px: rng.range(0, TAU),
        py: rng.range(0, TAU),
        dx: rng.range(0.012, 0.03) * (i % 2 ? 1 : -1),
        dy: rng.range(0.008, 0.022),
        ax: w * rng.range(0.36, 0.48),
        ay: h * rng.range(0.22, 0.32),
        cx: w * rng.range(0.46, 0.54),
        cy: h * rng.range(0.4, 0.5),
        beads: rng.range(5, 9),
        flow: rng.range(0.25, 0.5) * (i % 2 ? -1 : 1),
      };
    });

    // Falling flakes, each with its own small Lissajous sway and drifting phase.
    const count = thumb ? 260 : Math.round(clamp((w * h) / 1500, 450, 1300));
    flakes = [];
    for (let i = 0; i < count; i++) {
      const z = Math.pow(rng.next(), 0.8); // 0 far, 1 near
      const pair = RATIOS[Math.floor(rng.range(0, RATIOS.length))];
      const base = rng.range(0.22, 0.5);
      flakes.push({
        x: rng.next() * w,
        y: rng.next(),
        speed: (0.012 + 0.04 * z) * h,
        r: (0.5 + 1.7 * z) * unit,
        ax: (10 + 34 * z) * unit,
        ay: (3 + 9 * z) * unit,
        fx: base * pair[0],
        fy: base * pair[1],
        px: rng.range(0, TAU),
        py: rng.range(0, TAU),
        dp: rng.range(-0.06, 0.06),
        tw: rng.range(0.3, 1.1),
        tp: rng.range(0, TAU),
        alpha: 0.25 + 0.6 * z,
        cls: rng.next() < 0.55 ? 0 : rng.next() < 0.6 ? 1 : 2,
      });
    }
  }

  function drawRibbon(ctx, r, time) {
    const N = thumb ? 260 : 620;
    const phx = r.px + r.dx * time;
    const phy = r.py + r.dy * time;
    // The curve itself, very faint.
    ctx.lineWidth = 1;
    ctx.strokeStyle = css(r.colour, 0.07);
    ctx.beginPath();
    for (let k = 0; k <= N; k++) {
      const s = (k / N) * TAU;
      const x = r.cx + r.ax * Math.sin(r.a * s + phx);
      const y = r.cy + r.ay * Math.sin(r.b * s + phy);
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // Beads along it: three sizes, brightest where the swell passes. The swell runs along the
    // curve, so the strand seems to flow.
    const sizes = [0.8, 1.3, 2.0];
    const alphas = [0.2, 0.45, 0.8];
    for (let band = 0; band < 3; band++) {
      ctx.fillStyle = css(r.colour, alphas[band]);
      const rad = sizes[band] * unit;
      ctx.beginPath();
      for (let k = 0; k < N; k++) {
        const s = (k / N) * TAU;
        const swell = 0.5 + 0.5 * Math.sin(r.beads * s - r.flow * time * 2);
        const b = swell < 0.55 ? 0 : swell < 0.88 ? 1 : 2;
        if (b !== band) continue;
        const x = r.cx + r.ax * Math.sin(r.a * s + phx);
        const y = r.cy + r.ay * Math.sin(r.b * s + phy);
        ctx.moveTo(x + rad, y);
        ctx.arc(x, y, rad, 0, TAU);
      }
      ctx.fill();
    }
  }

  const FLAKE_COLOURS = [mix(PALE, AMBER, 0.2), mix(PALE, ROSE, 0.3), mix(AMBER, ROSE, 0.5)];

  function draw(ctx, size, dt, time) {
    const w = size.width;
    const h = size.height;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(back, 0, 0, w, h);

    ctx.globalCompositeOperation = 'lighter';
    for (const r of ribbons) drawRibbon(ctx, r, time);
    ctx.globalCompositeOperation = 'source-over';

    ctx.drawImage(front, 0, 0, w, h);

    const span = h + 24;
    for (let cls = 0; cls < 3; cls++) {
      ctx.fillStyle = css(FLAKE_COLOURS[cls], 1);
      for (const f of flakes) {
        if (f.cls !== cls) continue;
        const y = ((f.y * span + f.speed * time) % span) - 12 + f.ay * Math.sin(f.fy * time + f.py + f.dp * time);
        const x = f.x + f.ax * Math.sin(f.fx * time + f.px + f.dp * time * 0.7);
        const tw = 0.7 + 0.3 * Math.sin(time * f.tw + f.tp);
        ctx.globalAlpha = f.alpha * tw;
        ctx.beginPath();
        ctx.arc(x, y, f.r, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(veil, 0, 0, w, h);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
