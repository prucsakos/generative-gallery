// The Glass Spins Its Burgundy Drops on the Golden Angle and Brushes Them in Copper: a phyllotaxis spiral, read as molten glass, in burgundy and
// plum with brushed copper. Phyllotaxis is the way seeds sit in a sunflower head: the n-th seed is placed at a distance proportional to the square
// root of n, turned by n times the golden angle, about 137.5 degrees, from the one before. That angle is the one least able to line seeds up in
// rows, so they pack with no gaps and show two families of spirals crossing. Here every seed is a drop of glass, a burgundy or plum body with a
// copper rim and a bright catch of light. The drops appear one after another from the centre outwards, swelling as they are born, and then breathe
// slowly, each on its own phase, like glass that has not quite set. The turn between seeds is not held exactly at the golden angle but drifts a
// few hundredths of a degree either way, which makes the whole field of spirals slowly unscrew and screw back, the outer drops swinging furthest.
// The ground is plum, brushed with fine horizontal streaks of copper.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 7878;
  const CYCLE = 240;
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));
  const BORN_SECONDS = 70; // time for every drop to appear
  const DRIFT = 0.0014; // radians, either side of the golden angle
  const DRIFT_RATE = 0.05; // radians per second
  const BUCKETS = 28;
  const RAMP = Gallery.createRamp([[44, 6, 26], [104, 14, 48], [150, 30, 62], [98, 32, 96], [62, 20, 76], [150, 40, 60], [198, 112, 68], [112, 24, 54]]);

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let count = 0;
  let spacing = 10;
  let colour = null;
  let phase = null;
  let sprites = [];
  let backdrop = null;
  let front = null;
  const SPRITE = 72;

  function makeSprite(r, g, b) {
    const c = document.createElement('canvas');
    c.width = c.height = SPRITE;
    const x = c.getContext('2d');
    const m = SPRITE / 2;
    const rad = m - 3;
    // The body: lit from the upper left, darker and deeper at the lower right.
    const body = x.createRadialGradient(m - rad * 0.3, m - rad * 0.36, rad * 0.08, m, m, rad);
    body.addColorStop(0, 'rgb(' + Math.min(255, r + 70) + ',' + Math.min(255, g + 38) + ',' + Math.min(255, b + 44) + ')');
    body.addColorStop(0.55, 'rgb(' + r + ',' + g + ',' + b + ')');
    body.addColorStop(1, 'rgb(' + ((r * 0.35) | 0) + ',' + ((g * 0.3) | 0) + ',' + ((b * 0.4) | 0) + ')');
    x.fillStyle = body;
    x.beginPath();
    x.arc(m, m, rad, 0, TAU);
    x.fill();
    // A copper rim, brightest on the lit side.
    const rim = x.createLinearGradient(m - rad, m - rad, m + rad, m + rad);
    rim.addColorStop(0, 'rgba(244, 176, 118, 0.95)');
    rim.addColorStop(0.5, 'rgba(176, 100, 56, 0.5)');
    rim.addColorStop(1, 'rgba(90, 40, 26, 0.5)');
    x.strokeStyle = rim;
    x.lineWidth = 3.2;
    x.beginPath();
    x.arc(m, m, rad - 1.2, 0, TAU);
    x.stroke();
    // The catch of light.
    const hl = x.createRadialGradient(m - rad * 0.38, m - rad * 0.42, 0, m - rad * 0.38, m - rad * 0.42, rad * 0.34);
    hl.addColorStop(0, 'rgba(255, 238, 214, 0.9)');
    hl.addColorStop(1, 'rgba(255, 238, 214, 0)');
    x.fillStyle = hl;
    x.fillRect(0, 0, SPRITE, SPRITE);
    return c;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const rng = Gallery.createRandom(seed);
    count = Math.round(Gallery.clamp((w * h) / 330, 1200, 3600));
    const reach = Math.hypot(w, h) / 2 * 1.03;
    spacing = reach / Math.sqrt(count);
    colour = new Uint8Array(count);
    phase = new Float32Array(count);
    for (let n = 0; n < count; n++) {
      // Colour runs through the ramp with distance from the centre, with a little scatter.
      const f = Math.sqrt(n / count);
      colour[n] = Gallery.clamp(Math.round((f * 0.9 + rng.range(-0.06, 0.06)) * (BUCKETS - 1)), 0, BUCKETS - 1);
      phase[n] = rng.range(0, TAU);
    }
    sprites = [];
    for (let k = 0; k < BUCKETS; k++) {
      const i = Math.round((k / (BUCKETS - 1)) * 255) * 3;
      sprites.push(makeSprite(RAMP[i], RAMP[i + 1], RAMP[i + 2]));
    }
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#2a0e22');
      g.addColorStop(1, '#13060f');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const streaks = Math.round(Gallery.clamp((w * h) / 700, 500, 2200));
      for (let i = 0; i < streaks; i++) {
        c.fillStyle = 'rgba(206, 128, 80,' + rng.range(0.012, 0.05).toFixed(3) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, rng.range(40, 280) * unit, 1);
      }
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(10, 2, 8, 0)');
      v.addColorStop(1, 'rgba(10, 2, 8, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 210, 170,' + rng.range(0.02, 0.06) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    const angle = GOLDEN + DRIFT * Math.sin(time * DRIFT_RATE);
    const cx = w / 2;
    const cy = h / 2;
    const born = Math.min(count, Math.floor((time / BORN_SECONDS) * count));
    const base = spacing * 0.6;
    for (let n = born - 1; n >= 0; n--) {
      const r = spacing * Math.sqrt(n);
      const a = n * angle;
      const x = cx + r * Math.cos(a);
      const y = cy + r * Math.sin(a);
      // A drop swells as it is born, then breathes.
      const age = Math.min(1, (time - (n / count) * BORN_SECONDS) / 2.5);
      const ease = age * age * (3 - 2 * age);
      const breathe = 1 + 0.12 * Math.sin(time * 0.5 + phase[n]);
      const rad = base * ease * breathe * (0.92 + 0.14 * Math.sqrt(n / count));
      if (rad < 0.4) continue;
      ctx.drawImage(sprites[colour[n]], x - rad, y - rad, rad * 2, rad * 2);
    }
    // The furnace's heat at the middle.
    ctx.globalCompositeOperation = 'lighter';
    const heat = 0.16 + 0.04 * Math.sin(time * 0.4);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(w, h) * 0.38);
    g.addColorStop(0, 'rgba(230, 128, 70,' + heat.toFixed(3) + ')');
    g.addColorStop(1, 'rgba(230, 128, 70, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
