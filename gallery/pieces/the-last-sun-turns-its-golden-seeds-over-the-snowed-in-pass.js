// The Last Sun Turns Its Golden Seeds Over the Snowed-In Pass: a phyllotaxis spiral, read as snow
// falling on a mountain pass, in warm earth tones. Seed number n is set down at distance c times the
// square root of n from the middle and at n times the golden angle round it, the arrangement of a
// sunflower's seeds, so every seed finds its own room and the disc fills evenly, with spirals running
// both ways through it. The disc is a low sun above two ranges of dark ridges that close in a pass: pale
// sand at its heart, then ochre, terracotta and sienna, and the seeds grow larger toward the rim.
// The seeds are laid down one by one at first. Then the divergence angle drifts, by a hair, and the arms
// of the spiral slowly turn and change their count. Over it all the first snow falls.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1618;
  const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // the golden angle, about 137.5 degrees
  const SEEDS = 2600;
  const LAY_RATE = 55; // seeds laid down each second at first
  const FLAKES = 240;
  // Warm earth tones from the heart of the disc outward: sand, gold, ochre, terracotta, sienna, umber.
  const TONES = [
    [240, 214, 168],
    [226, 178, 98],
    [206, 138, 62],
    [184, 94, 52],
    [140, 62, 40],
    [92, 44, 32],
  ];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let sky = null;
  let ridges = null;
  let flakes = [];

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  // A ridge across the width: a sum of sines, lowest in the middle so the ridges close in a pass.
  function ridge(c, base, height, rough, fill, rim) {
    const p1 = rng.range(0, TAU);
    const p2 = rng.range(0, TAU);
    const pts = [];
    for (let px = 0; px <= w; px += 6) {
      const u = px / w;
      const pass = 0.3 + 0.7 * Math.pow(Math.abs(u - 0.5) * 2, 1.3);
      const wob = 0.6 * Math.sin(u * 7 + p1) + 0.3 * Math.sin(u * 17 + p2) + 0.12 * Math.sin(u * 43 + p1 * 2);
      pts.push([px, base - height * pass * (0.7 + rough * wob)]);
    }
    c.beginPath();
    c.moveTo(0, h);
    for (const p of pts) c.lineTo(p[0], p[1]);
    c.lineTo(w, h);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    c.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) c.moveTo(pts[i][0], pts[i][1]);
      else c.lineTo(pts[i][0], pts[i][1]);
    }
    c.strokeStyle = rim;
    c.lineWidth = Math.max(1, unit);
    c.stroke();
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    sky = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0b0705');
      g.addColorStop(0.6, '#1a100a');
      g.addColorStop(1, '#33201a');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    ridges = layer(ctx, function (c) {
      ridge(c, h * 0.84, h * 0.28, 0.5, 'rgba(52, 32, 22, 0.94)', 'rgba(226, 170, 110, 0.3)');
      ridge(c, h * 0.94, h * 0.26, 0.45, 'rgba(26, 15, 10, 0.97)', 'rgba(206, 140, 90, 0.2)');
      ridge(c, h * 1.05, h * 0.22, 0.4, 'rgb(10, 6, 4)', 'rgba(0,0,0,0)');
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(4, 2, 1, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    flakes = [];
    for (let i = 0; i < FLAKES; i++) flakes.push({ x: rng.next() * w, y: rng.next() * h, d: rng.next(), ph: rng.range(0, TAU) });
  }

  function drawDisc(ctx, time) {
    const count = Math.min(SEEDS, Math.floor(time * LAY_RATE) + 1);
    const cx = w / 2;
    const cy = h * 0.5;
    const R = Math.min(w, h) * 0.4;
    const c = R / Math.sqrt(SEEDS);
    // The divergence angle drifts by a hair, so the arms turn slowly and change.
    const angle = GOLDEN + 0.00011 * Math.sin(time * 0.04) + 0.00004 * Math.sin(time * 0.013 + 1);
    const buckets = TONES.map(function () {
      return [];
    });
    for (let n = 0; n < count; n++) {
      const r = c * Math.sqrt(n);
      const a = n * angle;
      const t = r / R;
      const tone = Math.min(TONES.length - 1, Math.floor(t * TONES.length));
      buckets[tone].push(cx + r * Math.cos(a), cy + r * Math.sin(a), (0.7 + 2.8 * Math.pow(t, 0.9)) * unit);
    }
    // A soft warm halo behind the disc.
    const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.5);
    halo.addColorStop(0, 'rgba(214, 140, 70, 0.22)');
    halo.addColorStop(1, 'rgba(214, 140, 70, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(cx - R * 1.5, cy - R * 1.5, R * 3, R * 3);
    for (let b = 0; b < TONES.length; b++) {
      const t = TONES[b];
      const pts = buckets[b];
      if (!pts.length) continue;
      ctx.fillStyle = 'rgb(' + t[0] + ',' + t[1] + ',' + t[2] + ')';
      ctx.beginPath();
      for (let j = 0; j < pts.length; j += 3) {
        ctx.moveTo(pts[j] + pts[j + 2], pts[j + 1]);
        ctx.arc(pts[j], pts[j + 1], pts[j + 2], 0, TAU);
      }
      ctx.fill();
    }
  }

  function drawSnow(ctx, dt, time) {
    ctx.fillStyle = 'rgb(246, 236, 220)';
    for (const f of flakes) {
      f.y += (12 + 24 * f.d) * dt;
      f.x += Math.sin(time * 0.5 + f.ph) * 8 * dt + 3 * dt;
      if (f.y > h + 4) {
        f.y = -4;
        f.x = rng.next() * w;
      }
      if (f.x > w + 4) f.x = -4;
      ctx.globalAlpha = 0.3 + 0.55 * f.d;
      ctx.beginPath();
      ctx.arc(f.x, f.y, (0.7 + 1.6 * f.d) * unit, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sky, 0, 0, size.width, size.height);
    drawDisc(ctx, time);
    ctx.drawImage(ridges, 0, 0, size.width, size.height);
    drawSnow(ctx, Math.min(dt, 0.05), time);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
