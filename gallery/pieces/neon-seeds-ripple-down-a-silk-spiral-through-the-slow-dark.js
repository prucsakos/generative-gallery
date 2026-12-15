// Neon Seeds Ripple Down a Silk Spiral Through the Slow Dark: a phyllotaxis spiral, read as a
// silk scarf in slow air. Phyllotaxis is the way a sunflower sets its seeds: seed number n
// sits at a distance proportional to the square root of n from the middle, turned by n times
// the golden angle, about 137.5 degrees, from the one before. No two seeds ever line up, so
// the seeds pack evenly and crowd into curving arms, in numbers that follow the Fibonacci
// sequence. Here about 7000 seeds are laid on that spiral and the whole of it is bent by slow,
// overlapping waves, as a cloth is bent by moving air, so the arms ripple and fold. A band of
// sheen travels across the cloth, and where it falls the seeds grow larger and brighter, like
// light on silk. The golden angle itself breathes by a few hundredths of a degree, which
// is enough to make the arms shimmer. The seeds are neon cyan, violet, magenta and lime on
// near black. The spiral unfolds from its centre, and then goes on moving.
//
// A mouse or a finger is a breath of air on the cloth: the seeds near it are eased away and
// catch more light, and the effect fades in and out so it never snaps.
//
// Each seed is one small glowing sprite, drawn with additive light. The piece fades and
// restarts every 240 seconds, back to a single seed.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const GOLDEN = 137.50776405 * (Math.PI / 180);
  const DEFAULT_SEED = 5588;
  const COUNT = 7000;
  const UNFOLD_SECONDS = 75;
  const CYCLE_SECONDS = 240;
  // Neon colours, in the order the seeds take them from the middle outwards.
  const NEON = [
    [40, 236, 255], // cyan
    [120, 140, 255], // periwinkle
    [180, 90, 255], // violet
    [255, 60, 200], // magenta
    [255, 110, 150], // hot pink
    [170, 255, 90], // lime
  ];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const spin0 = random.range(0, TAU);
  const wave = [random.range(0, TAU), random.range(0, TAU), random.range(0, TAU)];

  // The pointer, a mouse or a finger: its position over the canvas, or null while it is away.
  // The canvas keeps touch-action: none, so a finger on the art does not scroll the page.
  const pointer = Gallery.trackCanvasPointer(document.querySelector('.piece-canvas'), true);
  let touch = 0; // how strongly the pointer is felt, eased between 0 and 1
  let px = 0; // the pointer's eased position, so the cloth follows it softly
  let py = 0;

  let w = 0;
  let h = 0;
  let unit = 1;
  let sprites = [];
  let sky = null;
  let veil = null;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function smooth(a, b, v) {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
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

  function makeSprite(rgb) {
    const s = document.createElement('canvas');
    s.width = 32;
    s.height = 32;
    const c = s.getContext('2d');
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255, 255, 255, 1)');
    g.addColorStop(0.18, 'rgba(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ', 0.95)');
    g.addColorStop(0.5, 'rgba(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ', 0.28)');
    g.addColorStop(1, 'rgba(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ', 0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 32, 32);
    return s;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    sprites = NEON.map(makeSprite);
    sky = layer(ctx, function (c) {
      c.fillStyle = '#030309';
      c.fillRect(0, 0, w, h);
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.5);
      g.addColorStop(0, 'rgba(26, 16, 54, 0.5)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(1, 1, 6, 0.68)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function draw(ctx, size, dt, time) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sky, 0, 0, size.width, size.height);

    const shown = Math.max(1, Math.floor(COUNT * smooth(0, UNFOLD_SECONDS, time)));
    const cx = w / 2;
    const cy = h / 2;
    // The spiral is a little wider than tall, so it fills the window; its size follows the count.
    const rxMax = w * 0.74;
    const ryMax = h * 0.74;
    const angle = GOLDEN + 0.00028 * Math.sin(time * 0.05); // the breathing of the golden angle
    const spin = spin0 + time * 0.006;
    const t = time;

    // The pointer is a breath of air: it fades in as it arrives and out as it leaves, and the
    // spot it stirs follows it softly rather than jumping.
    if (pointer.position) {
      if (touch < 0.02) {
        px = pointer.position.x;
        py = pointer.position.y;
      }
      const follow = Math.min(1, dt * 4);
      px += (pointer.position.x - px) * follow;
      py += (pointer.position.y - py) * follow;
      touch = Math.min(1, touch + dt * 2.2);
    } else {
      touch = Math.max(0, touch - dt * 1.4);
    }
    const reach = Math.min(w, h) * 0.26; // how far the breath reaches
    const reach2 = reach * reach;

    ctx.globalCompositeOperation = 'lighter';
    for (let n = 1; n <= shown; n++) {
      const f = Math.sqrt(n / COUNT); // 0 at the middle, 1 at the rim
      const a = n * angle + spin;
      let x = cx + Math.cos(a) * rxMax * f;
      let y = cy + Math.sin(a) * ryMax * f;
      // The air: three slow waves that bend the cloth, stronger towards the rim.
      const sway = 0.35 + 0.65 * f;
      const dx = 46 * unit * sway * Math.sin(y * 0.0062 + t * 0.32 + wave[0] + 1.2 * Math.sin(x * 0.0031 + t * 0.11));
      const dy = 36 * unit * sway * Math.sin(x * 0.0053 - t * 0.27 + wave[1]) + 14 * unit * Math.sin(x * 0.011 + y * 0.008 + t * 0.4 + wave[2]);
      x += dx;
      y += dy;
      // The sheen: a band of light that travels across the cloth.
      const sheen = 0.5 + 0.5 * Math.sin(x * 0.0085 + y * 0.0062 - t * 0.34 + 2.0 * Math.sin(y * 0.003 + t * 0.09));
      let sh = sheen * sheen;
      if (touch > 0) {
        // Seeds near the pointer are eased away from it, and catch more light.
        const ex = x - px;
        const ey = y - py;
        const d2 = ex * ex + ey * ey;
        if (d2 < reach2 * 4) {
          const fall = Math.exp(-d2 / reach2);
          const d = Math.sqrt(d2) + 0.001;
          const push = 46 * unit * fall * touch;
          x += (ex / d) * push;
          y += (ey / d) * push;
          sh = Math.min(1, sh + 0.55 * fall * touch);
        }
      }
      const colour = Math.floor((f * 3.2 + sheen * 0.7 + t * 0.012) * 6) % 6;
      const s = (3.2 + 7.2 * f) * unit * (0.6 + 0.9 * sh);
      ctx.globalAlpha = 0.28 + 0.6 * sh;
      ctx.drawImage(sprites[colour < 0 ? colour + 6 : colour], x - s, y - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: CYCLE_SECONDS,
  });
})();
