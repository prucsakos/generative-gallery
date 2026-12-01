// The Ochre Orchard Sways Its Looping Blossom by Night: Lissajous curves with drifting phases, read as
// an orchard in bloom at night, in warm earth tones. A Lissajous curve is the path of a point whose
// sideways and upward motions each swing like a pendulum at their own rate. Each tree in this
// orchard wears a canopy of ten such curves drawn together, every curve's phase a little ahead
// of the last, so they fan into a single looping crown of blossom. The phases of every canopy drift
// slowly and at different paces, so the crowns open, fold and sway, as blossom does in a night
// breeze. The curves are terracotta, ochre and sienna on a ground of deep umber, and a small
// bright bloom travels round each crown. A pale moon hangs above, and petals fall.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 2415;
  const GROUND_TOP = '#150d08';
  const GROUND_BOTTOM = '#2b1b10';
  const SOIL = '#0e0805';
  const EARTH = ['#8a3f22', '#b8582e', '#d98a3c', '#e8b866']; // sienna, terracotta, ochre, pale gold
  const TRUNK = 'rgba(96, 64, 40, 0.8)';
  const TREES = [
    { x: 0.14, y: 0.55, radius: 0.12, fx: 3, fy: 2, drift: 0.05 },
    { x: 0.38, y: 0.46, radius: 0.15, fx: 5, fy: 4, drift: -0.04 },
    { x: 0.64, y: 0.5, radius: 0.14, fx: 4, fy: 3, drift: 0.06 },
    { x: 0.87, y: 0.56, radius: 0.11, fx: 5, fy: 3, drift: -0.05 },
  ];
  const CURVES = 10; // curves in each canopy
  const POINTS = 220; // points along each curve
  const SPREAD = 0.13; // how far each curve's phase is ahead of the last, in radians
  const SWAY = 0.11; // how far each canopy sways sideways, as a fraction of its radius
  const PETALS = 80;
  const POINTER_REACH = 0.32; // how far a mouse or finger reaches, as a fraction of the shorter side
  const POINTER_LEAN = 0.3; // how far a crown leans toward it, as a share of the crown's radius
  const LEAN_EASE = 2; // how quickly a crown follows the pointer, per second

  // Add ?seed=<number> to the URL for a different orchard.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const phases = TREES.map(function () {
    return random.range(0, TAU);
  });

  // A mouse or finger over the canvas draws the nearby crowns gently toward it, and brightens their
  // blooms. The canvas keeps touch-action: none, so a finger does not scroll the page.
  const pointerState = Gallery.trackCanvasPointer(document.querySelector('.piece-canvas'));
  const lean = TREES.map(function () {
    return 0;
  });
  const warmth = TREES.map(function () {
    return 0;
  });
  let petals = [];
  let moon = { x: 0, y: 0, r: 0 };
  let colours = [];

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed + 5);
    moon = { x: size.width * rng.range(0.7, 0.82), y: size.height * 0.16, r: Math.min(size.width, size.height) * 0.045 };
    petals = [];
    for (let i = 0; i < PETALS; i++) {
      petals.push({ x: rng.range(0, size.width), y: rng.range(0, size.height), fall: rng.range(5, 15), sway: rng.range(0, TAU), size: rng.range(0.8, 2) });
    }
    colours = [];
    for (let k = 0; k < CURVES; k++) colours.push(Gallery.paletteAt(EARTH, k / (CURVES - 1)));
  }

  function drawTree(ctx, size, tree, index, time, dt) {
    const short = Math.min(size.width, size.height);
    const radius = tree.radius * short;
    // How far the pointer draws this crown, easing in and out as the pointer comes and goes.
    const pointer = pointerState.position;
    let pullTarget = 0;
    let nearness = 0;
    if (pointer) {
      const dx = pointer.x - tree.x * size.width;
      const dy = pointer.y - tree.y * size.height;
      const d = Math.hypot(dx, dy) / (POINTER_REACH * short);
      nearness = Math.exp(-d * d);
      pullTarget = Math.max(-1, Math.min(1, dx / (radius * 2))) * nearness * radius * POINTER_LEAN;
    }
    const ease = Math.min(1, LEAN_EASE * dt);
    lean[index] += (pullTarget - lean[index]) * ease;
    warmth[index] += (nearness - warmth[index]) * ease;
    const cx = tree.x * size.width + Math.sin(0.2 * time + phases[index]) * radius * SWAY + lean[index];
    const cy = tree.y * size.height;
    const ground = size.height * 0.93;

    // The trunk and its two lowest branches.
    ctx.strokeStyle = TRUNK;
    ctx.lineCap = 'round';
    ctx.lineWidth = 2 + radius * 0.05;
    ctx.beginPath();
    ctx.moveTo(tree.x * size.width, ground);
    ctx.lineTo(cx, cy + radius * 0.7);
    ctx.stroke();
    ctx.lineWidth = 1.5 + radius * 0.025;
    ctx.beginPath();
    ctx.moveTo(cx, cy + radius * 0.95);
    ctx.lineTo(cx - radius * 0.35, cy + radius * 0.5);
    ctx.moveTo(cx, cy + radius * 0.95);
    ctx.lineTo(cx + radius * 0.35, cy + radius * 0.5);
    ctx.stroke();

    // The canopy: ten Lissajous curves, each a little ahead in phase, the phases drifting.
    const drift = tree.drift * time + phases[index];
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.15;
    for (let k = 0; k < CURVES; k++) {
      const px = drift + k * SPREAD;
      const py = drift * 0.7 + k * SPREAD * 0.5;
      // The curves swell and shrink along the canopy, so the crown has a waist and is not a box.
      const swell = 0.5 + 0.5 * Math.pow(Math.sin((Math.PI * (k + 0.5)) / CURVES), 0.8);
      ctx.strokeStyle = colours[k];
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      for (let i = 0; i <= POINTS; i++) {
        const t = (i / POINTS) * TAU;
        const x = cx + Math.sin(tree.fx * t + px) * radius * swell;
        const y = cy + Math.sin(tree.fy * t + py) * radius * 0.82 * swell;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // A bloom travelling round the crown on the middle curve.
    const t = (time * 0.18 + phases[index]) % TAU;
    const k = CURVES / 2;
    const bx = cx + Math.sin(tree.fx * t + drift + k * SPREAD) * radius;
    const by = cy + Math.sin(tree.fy * t + drift * 0.7 + k * SPREAD * 0.5) * radius * 0.82;
    ctx.fillStyle = 'rgba(232, 184, 102, ' + (0.22 + 0.25 * warmth[index]) + ')';
    ctx.beginPath();
    ctx.arc(bx, by, 9 + 6 * warmth[index], 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 232, 170, 0.95)';
    ctx.beginPath();
    ctx.arc(bx, by, 2.6, 0, TAU);
    ctx.fill();
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, GROUND_TOP, GROUND_BOTTOM);

    // The moon, with a soft glow.
    const glow = ctx.createRadialGradient(moon.x, moon.y, moon.r * 0.8, moon.x, moon.y, moon.r * 4.2);
    glow.addColorStop(0, 'rgba(240, 214, 160, 0.22)');
    glow.addColorStop(1, 'rgba(240, 214, 160, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(moon.x - moon.r * 4.2, moon.y - moon.r * 4.2, moon.r * 8.4, moon.r * 8.4);
    ctx.fillStyle = 'rgba(244, 226, 190, 0.92)';
    ctx.beginPath();
    ctx.arc(moon.x, moon.y, moon.r, 0, TAU);
    ctx.fill();

    // The soil.
    ctx.fillStyle = SOIL;
    ctx.fillRect(0, size.height * 0.93, size.width, size.height * 0.07);

    ctx.globalCompositeOperation = 'lighter';
    TREES.forEach(function (tree, i) {
      drawTree(ctx, size, tree, i, time, dt);
    });
    ctx.globalCompositeOperation = 'source-over';

    // Petals falling through the dark.
    ctx.fillStyle = 'rgba(232, 184, 102, 0.4)';
    for (const q of petals) {
      q.y += q.fall * dt;
      if (q.y > size.height * 0.95) q.y = -4;
      const x = q.x + Math.sin(time * 0.3 + q.sway) * 9;
      ctx.beginPath();
      ctx.arc(x, q.y, q.size, 0, TAU);
      ctx.fill();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
