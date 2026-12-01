// The Forest Turns at Dusk: nested spirographs over a forest at evening. Each
// curve is a hypotrochoid, the path of a pen on a circle rolling inside a
// larger one, and the curves share a centre and turn at their own speeds.
// Beneath them, a line of distant trees stands against a sky that glows ochre
// at the horizon and darkens above. The palette is warm earth tones.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 1717;
  const SKY_TOP = '#2a2418';
  const SKY_HORIZON = '#8a5a2b';
  const GLOW = [224, 164, 107];
  const EARTH = ['#e0a46b', '#c8674a', '#d9b88f', '#b5793f', '#8c4a32'];
  const CURVE_COUNT = 5;
  const SAMPLES = 1000;
  const TURNS = 8 * Math.PI; // parameter range; covers the full pattern
  const RADIUS_FRACTION = 0.36; // outer radius as a fraction of the shorter side
  const TURN_SPEED = 0.025; // radians per second, at most
  const TREE_COUNT = 46;
  const TREE_LINE = 0.82; // where the treeline sits, as a fraction of the height

  // Add ?seed=<number> to the URL for different curves and trees.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // Unit-free proportions: the outer circle has radius 1.
  const curves = [];
  for (let i = 0; i < CURVE_COUNT; i++) {
    const outer = 1 - i * 0.16;
    const rolling = outer * random.range(0.35, 0.5);
    curves.push({
      outer: outer,
      rolling: rolling,
      pen: rolling * random.range(0.5, 1.05),
      speed: random.range(0.6, 1.1) * TURN_SPEED * (i % 2 === 0 ? 1 : -1),
      phase: random.range(0, TAU),
      colour: EARTH[i % EARTH.length],
    });
  }

  // Trees along the treeline, each a sharp pine-like silhouette of random height.
  const trees = [];
  for (let i = 0; i < TREE_COUNT; i++) {
    trees.push({
      u: (i + random.range(0.2, 0.8)) / TREE_COUNT,
      height: random.range(0.08, 0.22),
      width: random.range(0.012, 0.024),
    });
  }

  function drawSky(ctx, size) {
    const sky = ctx.createLinearGradient(0, 0, 0, size.height);
    sky.addColorStop(0, SKY_TOP);
    sky.addColorStop(1, SKY_HORIZON);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, size.width, size.height);
  }

  // A soft low glow at the horizon, where the last light is.
  function drawHorizonGlow(ctx, size) {
    const glow = ctx.createRadialGradient(
      size.width / 2, size.height * TREE_LINE, 0,
      size.width / 2, size.height * TREE_LINE, size.width * 0.5
    );
    glow.addColorStop(0, 'rgba(' + GLOW.join(', ') + ', 0.45)');
    glow.addColorStop(1, 'rgba(' + GLOW.join(', ') + ', 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size.width, size.height);
  }

  function drawTrees(ctx, size) {
    const base = size.height * TREE_LINE;
    ctx.fillStyle = '#1a140e';
    for (const tree of trees) {
      const x = tree.u * size.width;
      const h = tree.height * size.height;
      const w = tree.width * size.width;
      ctx.beginPath();
      ctx.moveTo(x, base - h);
      ctx.lineTo(x + w, base);
      ctx.lineTo(x - w, base);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillRect(0, base, size.width, size.height - base);
  }

  function strokeCurve(ctx, curve, scale) {
    Gallery.strokeHypotrochoid(ctx, curve, scale, SAMPLES, TURNS);
  }

  function draw(ctx, size, dt, time) {
    drawSky(ctx, size);
    drawHorizonGlow(ctx, size);

    const scale = Math.min(size.width, size.height) * RADIUS_FRACTION;
    ctx.save();
    ctx.translate(size.width / 2, size.height * 0.45);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const curve of curves) {
      ctx.save();
      ctx.rotate(curve.phase + curve.speed * time);
      ctx.strokeStyle = curve.colour;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 1.4;
      strokeCurve(ctx, curve, scale);
      ctx.restore();
    }
    ctx.restore();

    drawTrees(ctx, size);
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: function () {},
    draw: draw,
  });
})();
