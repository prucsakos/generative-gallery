// Where the Light Forgets Its Way: Lissajous curves whose phases drift
// slowly apart, like currents moving through deep water. Each curve is
// drawn as a wide, faint glow and a thin bright core, added together so
// crossings brighten. A dark veil each frame lets old curves fade.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 4242;
  const BACKGROUND = '#05060a';
  const VEIL = 'rgba(5, 6, 10, 0.06)';
  const CURVE_COUNT = 7;
  const SAMPLES = 720;
  const PHASE_SPEED = 0.04; // radians per second, at most
  const BREATH_SPEED = 0.05; // how fast each curve swells and shrinks
  const RATIOS = [[3, 2], [5, 4], [4, 3], [5, 6], [7, 4], [6, 5], [9, 8]];
  const PALETTE = Gallery.palettes.neon;
  const REACH = 0.6; // radians the phases shift toward the pointer, at most
  const EASE = 1.5; // how quickly the curves follow the pointer, per second

  // Add ?seed=<number> to the URL for a different set of curves.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // Each curve has fixed frequencies and colour. Its phases move linearly
  // with time, so the motion is continuous and never accumulates error.
  const curves = [];
  for (let i = 0; i < CURVE_COUNT; i++) {
    const ratio = random.pick(RATIOS);
    curves.push({
      a: ratio[0],
      b: ratio[1],
      phaseX0: random.range(0, TAU),
      phaseY0: random.range(0, TAU),
      phaseXSpeed: random.range(-PHASE_SPEED, PHASE_SPEED),
      phaseYSpeed: random.range(-PHASE_SPEED, PHASE_SPEED),
      breath: random.range(0, TAU),
      scale: random.range(0.7, 1),
      color: random.pick(PALETTE),
    });
  }

  // The pointer's position, mapped to -REACH..REACH on each axis. The shift
  // eases toward it, and eases back to zero when the pointer leaves or lifts.
  let targetX = 0;
  let targetY = 0;
  let shiftX = 0;
  let shiftY = 0;

  function pointAt(event) {
    targetX = (event.clientX / window.innerWidth) * 2 - 1;
    targetY = (event.clientY / window.innerHeight) * 2 - 1;
    targetX *= REACH;
    targetY *= REACH;
  }

  function rest() {
    targetX = 0;
    targetY = 0;
  }

  window.addEventListener('pointermove', pointAt);
  window.addEventListener('pointerdown', pointAt);
  window.addEventListener('pointerup', rest);
  window.addEventListener('pointercancel', rest);
  document.documentElement.addEventListener('pointerleave', rest);

  function setup(ctx, size) {
    Gallery.fillBackground(ctx, size, BACKGROUND);
  }

  // Traces x = sin(a t + px), y = sin(b t + py) for one full period.
  function strokeCurve(ctx, curve, cx, cy, radius, phaseX, phaseY, lineWidth, alpha) {
    ctx.globalAlpha = alpha;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    for (let i = 0; i <= SAMPLES; i++) {
      const t = (TAU * i) / SAMPLES;
      const x = cx + radius * Math.sin(curve.a * t + phaseX);
      const y = cy + radius * Math.sin(curve.b * t + phaseY);
      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    const follow = 1 - Math.exp(-EASE * dt);
    shiftX += (targetX - shiftX) * follow;
    shiftY += (targetY - shiftY) * follow;

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = VEIL;
    ctx.fillRect(0, 0, size.width, size.height);

    const cx = size.width / 2;
    const cy = size.height / 2;
    const maxRadius = Math.min(size.width, size.height) * 0.42;

    // Adding colours keeps the dark background dark and brightens crossings.
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const curve of curves) {
      const phaseX = curve.phaseX0 + curve.phaseXSpeed * time + shiftX;
      const phaseY = curve.phaseY0 + curve.phaseYSpeed * time + shiftY;
      const breath = 0.9 + 0.1 * Math.sin(BREATH_SPEED * time + curve.breath);
      const radius = maxRadius * curve.scale * breath;

      ctx.strokeStyle = curve.color;
      strokeCurve(ctx, curve, cx, cy, radius, phaseX, phaseY, 7, 0.07);
      strokeCurve(ctx, curve, cx, cy, radius, phaseX, phaseY, 1.2, 0.75);
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
