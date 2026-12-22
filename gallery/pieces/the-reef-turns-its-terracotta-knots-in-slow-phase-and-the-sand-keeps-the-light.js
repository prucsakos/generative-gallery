// The Reef Turns Its Terracotta Knots in Slow Phase and the Sand Keeps the Light: Lissajous curves with drifting phases, read as a coral reef in
// warm earth tones. A Lissajous curve is the path of a point that swings left and right at one rate while it swings up and down at another;
// x = sin(a t + phase), y = sin(b t). With a and b in a small whole-number ratio such as 3 to 2 it closes into a knot, and the phase decides how
// the knot is turned: as the phase drifts the knot slowly opens, folds flat to a line, and opens again. Each coral head here is a bundle of
// such knots, with slightly different phases, so the bundle looks like a ruffled colony with many fine ridges. The heads stand on a bed of sand
// in terracotta, sienna, ochre and rose; the near ones are larger and brighter, the far ones small and dim, and all of them turn at their own pace.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3939;
  const CYCLE = 240;
  const RATIOS = [[3, 2], [5, 4], [4, 3], [5, 3], [3, 1]];
  const TONES = ['196, 92, 58', '170, 70, 46', '222, 140, 78', '208, 112, 84', '232, 176, 106', '150, 62, 50', '240, 200, 140'];
  const STRANDS = 4; // curves in one coral head
  const SAMPLES = 120;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  let rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let heads = [];
  let back = null;
  let front = null;

  function setup(ctx, size) {
    rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const count = Math.round(Gallery.clamp((w * h) / 20000, 20, 42));
    heads = [];
    for (let i = 0; i < count; i++) {
      const depth = Math.pow(rng.next(), 0.8); // 0 far, 1 near
      const y = h * (0.3 + 0.62 * depth);
      const radius = (22 + 70 * depth) * unit * rng.range(0.7, 1.25);
      const r = RATIOS[(rng.next() * RATIOS.length) | 0];
      heads.push({
        x: rng.range(-0.02, 1.02) * w,
        y: y,
        radius: radius,
        a: r[0],
        b: r[1],
        phase: rng.range(0, TAU),
        drift: rng.range(0.05, 0.13) * (rng.next() < 0.5 ? -1 : 1),
        spread: rng.range(0.1, 0.22),
        tone: TONES[(rng.next() * TONES.length) | 0],
        alpha: 0.28 + 0.5 * depth,
        width: (0.8 + 1.1 * depth) * unit,
        sway: rng.range(0, TAU),
        flat: rng.range(0.9, 1.25),
        tilt: rng.range(-0.35, 0.35),
        taper: rng.range(0.35, 0.65),
        depth: depth,
      });
    }
    heads.sort(function (p, q) { return p.y - q.y; });
    back = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#2a1710');
      g.addColorStop(0.55, '#3d2216');
      g.addColorStop(1, '#7a5030');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const light = c.createRadialGradient(w * 0.55, -h * 0.1, 0, w * 0.55, -h * 0.1, h * 1.05);
      light.addColorStop(0, 'rgba(240, 190, 120, 0.42)');
      light.addColorStop(1, 'rgba(240, 190, 120, 0)');
      c.fillStyle = light;
      c.fillRect(0, 0, w, h);
      // Sand bed with soft ripples.
      c.fillStyle = 'rgba(212, 168, 112, 0.2)';
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 6) {
        c.lineTo(x, h * 0.9 + Math.sin(x * 0.011) * h * 0.012 + Math.sin(x * 0.031 + 1) * h * 0.005);
      }
      c.lineTo(w, h);
      c.closePath();
      c.fill();
      // A soft shadow under each head.
      for (let i = 0; i < heads.length; i++) {
        const k = heads[i];
        const s = c.createRadialGradient(k.x, k.y + k.radius * 0.5, 0, k.x, k.y + k.radius * 0.5, k.radius * 1.5);
        s.addColorStop(0, 'rgba(20, 8, 4, ' + (0.18 + 0.2 * k.depth) + ')');
        s.addColorStop(1, 'rgba(20, 8, 4, 0)');
        c.fillStyle = s;
        c.fillRect(k.x - k.radius * 1.6, k.y - k.radius, k.radius * 3.2, k.radius * 3);
      }
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(14, 6, 3, 0)');
      v.addColorStop(1, 'rgba(14, 6, 3, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(250, 226, 180,' + rng.range(0.02, 0.06) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    ctx.lineJoin = 'round';
    for (let i = 0; i < heads.length; i++) {
      const k = heads[i];
      const path = new Path2D();
      const cx = k.x + Math.sin(time * 0.18 + k.sway) * 4 * unit * (0.4 + k.depth);
      const base = k.phase + time * k.drift;
      const ct = Math.cos(k.tilt);
      const st = Math.sin(k.tilt);
      for (let s = 0; s < STRANDS; s++) {
        const ph = base + (s - (STRANDS - 1) / 2) * k.spread;
        for (let j = 0; j <= SAMPLES; j++) {
          const u = (j / SAMPLES) * TAU;
          // The knot, widened toward its top like a sea fan, then tilted and stood on the sand.
          const lx = Math.sin(k.a * u + ph);
          const ly = Math.sin(k.b * u);
          const widen = 1 - k.taper * 0.5 * (1 - ly);
          const px = lx * widen * k.radius;
          const py = -(ly + 1) * 0.5 * k.radius * k.flat * 2;
          const x = cx + px * ct - py * st * 0.5;
          const y = k.y + py * ct + px * st * 0.25 + k.radius * 0.2;
          if (j === 0) path.moveTo(x, y); else path.lineTo(x, y);
        }
      }
      ctx.strokeStyle = 'rgba(' + k.tone + ',' + k.alpha + ')';
      ctx.lineWidth = k.width;
      ctx.stroke(path);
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
