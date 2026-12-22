// The Stars Drift Into Slow Flocks and the Old Chart Joins Them in Ochre Lines: a boids flocking simulation, read as an old star chart, in warm
// earth tones. Boids are the classic model of a flock: each bird steers by three rules that look only at its neighbours, to match their heading,
// to move toward their middle, and to keep a little apart from any that are too close. No bird leads, yet the whole flock moves as one. Here the
// birds are stars on a faded chart of rings, meridians and tick marks. Stars that come near each other are joined by thin ochre lines, as the old
// charts join stars into constellations, so as the flocks form, turn, pass through one another and come apart, the constellations are drawn,
// bent and unpicked all the time. Each star trails a faint short line behind it, like the track of a star on a long exposure.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 2323;
  const CYCLE = 280;
  const STARS = 170;
  const LINK = 68; // stars closer than this are joined, in pixels
  const TRAIL = 26; // positions remembered behind each star
  const COLOURS = ['244, 226, 186', '232, 190, 120', '214, 148, 92', '196, 112, 72', '250, 240, 214'];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  let rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let birds = [];
  let rules = null;
  let history = null; // x, y pairs for each star, oldest first
  let head = 0;
  let filled = 0;
  let sample = 0;
  let back = null;
  let front = null;

  function setup(ctx, size) {
    rng = Gallery.createRandom(seed);
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const speed = 36 * unit;
    birds = Gallery.createBoids(rng, size, {
      count: STARS,
      minSpeed: speed * 0.7,
      maxSpeed: speed * 1.25,
      colourOf: function (r) { return (r.next() * COLOURS.length) | 0; },
    });
    for (const b of birds) b.size = (0.8 + 1.6 * rng.next() * rng.next()) * unit;
    rules = {
      neighbourRange: 105 * unit,
      separationRange: 48 * unit,
      align: 0.7,
      cohere: 0.1,
      separate: 130 * unit,
      minSpeed: speed * 0.7,
      maxSpeed: speed * 1.25,
    };
    history = new Float32Array(STARS * TRAIL * 2);
    head = 0;
    filled = 0;
    sample = 0;
    back = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#150d08');
      g.addColorStop(1, '#2a1a0f');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const glow = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.55);
      glow.addColorStop(0, 'rgba(150, 100, 56, 0.28)');
      glow.addColorStop(1, 'rgba(150, 100, 56, 0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
      // The chart: rings, meridians, and a rim of tick marks, thin and faded.
      const cx = w / 2;
      const cy = h / 2;
      const reach = Math.hypot(w, h) / 2;
      c.strokeStyle = 'rgba(210, 168, 116, 0.15)';
      c.lineWidth = Math.max(1, unit * 0.8);
      for (let r = reach / 8; r < reach; r += reach / 8) {
        c.beginPath();
        c.arc(cx, cy, r, 0, TAU);
        c.stroke();
      }
      for (let a = 0; a < 24; a++) {
        const ang = (a / 24) * TAU;
        c.beginPath();
        c.moveTo(cx + Math.cos(ang) * reach * 0.05, cy + Math.sin(ang) * reach * 0.05);
        c.lineTo(cx + Math.cos(ang) * reach, cy + Math.sin(ang) * reach);
        c.stroke();
      }
      const rim = Math.min(w, h) * 0.46;
      c.strokeStyle = 'rgba(226, 184, 128, 0.3)';
      for (let a = 0; a < 144; a++) {
        const ang = (a / 144) * TAU;
        const len = a % 6 === 0 ? 11 * unit : 5 * unit;
        c.beginPath();
        c.moveTo(cx + Math.cos(ang) * rim, cy + Math.sin(ang) * rim);
        c.lineTo(cx + Math.cos(ang) * (rim + len), cy + Math.sin(ang) * (rim + len));
        c.stroke();
      }
      c.beginPath();
      c.arc(cx, cy, rim, 0, TAU);
      c.stroke();
      // Fixed small stars in the background.
      const r2 = Gallery.createRandom(seed + 3);
      const stars = Math.round(Gallery.clamp((w * h) / 2600, 120, 700));
      for (let i = 0; i < stars; i++) {
        const m = r2.next();
        c.fillStyle = 'rgba(240, 214, 170,' + (0.14 + 0.4 * m * m) + ')';
        c.beginPath();
        c.arc(r2.next() * w, r2.next() * h, (0.4 + 1.1 * m * m * m) * unit, 0, TAU);
        c.fill();
      }
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(10, 5, 2, 0)');
      v.addColorStop(1, 'rgba(10, 5, 2, 0.58)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const r = Gallery.createRandom(seed + 5);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = r.next() < 0.5 ? 'rgba(255, 232, 190,' + r.range(0.02, 0.06) + ')' : 'rgba(0, 0, 0,' + r.range(0.08, 0.18) + ')';
        c.fillRect(r.next() * w, r.next() * h, 1, 1);
      }
    });
  }

  function remember() {
    for (let i = 0; i < birds.length; i++) {
      const k = (i * TRAIL + head) * 2;
      history[k] = birds[i].x;
      history[k + 1] = birds[i].y;
    }
    head = (head + 1) % TRAIL;
    if (filled < TRAIL) filled++;
  }

  function draw(ctx, size, dt, time) {
    const d = Math.min(dt, 0.05);
    Gallery.stepBoids(birds, size, d, rules);
    sample += d;
    if (sample > 0.12) { sample = 0; remember(); }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    ctx.lineCap = 'round';
    // Faint tracks behind the stars. A track is skipped across the window's wrap.
    const tracks = new Path2D();
    for (let i = 0; i < birds.length; i++) {
      let px = 0;
      let py = 0;
      for (let s = 0; s < filled; s++) {
        const idx = (head - filled + s + TRAIL) % TRAIL;
        const k = (i * TRAIL + idx) * 2;
        const x = history[k];
        const y = history[k + 1];
        if (s === 0 || Math.abs(x - px) > 60 * unit || Math.abs(y - py) > 60 * unit) tracks.moveTo(x, y);
        else tracks.lineTo(x, y);
        px = x;
        py = y;
      }
      tracks.lineTo(birds[i].x, birds[i].y);
    }
    ctx.strokeStyle = 'rgba(214, 160, 100, 0.2)';
    ctx.lineWidth = Math.max(0.8, 0.9 * unit);
    ctx.stroke(tracks);
    // Constellation lines between stars that are close.
    const near = new Path2D();
    const far = new Path2D();
    const link = LINK * unit;
    const link2 = link * link;
    for (let i = 0; i < birds.length; i++) {
      for (let j = i + 1; j < birds.length; j++) {
        const dx = birds[i].x - birds[j].x;
        const dy = birds[i].y - birds[j].y;
        const d2 = dx * dx + dy * dy;
        if (d2 > link2) continue;
        const target = d2 < link2 * 0.4 ? near : far;
        target.moveTo(birds[i].x, birds[i].y);
        target.lineTo(birds[j].x, birds[j].y);
      }
    }
    ctx.strokeStyle = 'rgba(232, 188, 124, 0.2)';
    ctx.lineWidth = Math.max(0.8, 0.9 * unit);
    ctx.stroke(far);
    ctx.strokeStyle = 'rgba(244, 208, 150, 0.52)';
    ctx.stroke(near);
    // The stars.
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      const col = COLOURS[b.colour];
      ctx.fillStyle = 'rgba(' + col + ',0.95)';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.size, 0, TAU);
      ctx.fill();
      if (b.size > 1.9 * unit) {
        // The larger stars carry a small four-point glint.
        const g = b.size * 3.2;
        ctx.strokeStyle = 'rgba(' + col + ',0.6)';
        ctx.lineWidth = Math.max(0.7, 0.8 * unit);
        ctx.beginPath();
        ctx.moveTo(b.x - g, b.y); ctx.lineTo(b.x + g, b.y);
        ctx.moveTo(b.x, b.y - g); ctx.lineTo(b.x, b.y + g);
        ctx.stroke();
      }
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
