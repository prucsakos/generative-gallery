// The Clockmaker Turns Two Copper Wheels Against the Dark: moire patterns from two fine
// line grids that rotate slowly against each other, read as a clockmaker at work, in
// burgundy and plum with brushed copper. One grid is a field of straight copper hairlines,
// the other a dial of fine spokes that fan out from the middle, and they turn slowly in
// opposite directions. Where a straight line crosses a spoke the light adds up, and broad
// curved fringes sweep through the window that neither grid draws alone, like the sheen
// on a polished movement. At the centre a small toothed wheel turns, and a dial of hour
// and minute ticks frames it all.
//
// The straight grid is drawn once, as a small tile of hairlines with a little variation in
// strength, and the tile is repeated over the window under the rotation, because stroking
// every hairline on every frame is too slow at this fineness.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 2290;
  const SPACING = 6; // pixels between neighbouring hairlines in the straight grid
  const TILE_LINES = 20; // hairlines per tile; the brushed variation repeats at this period
  const TURN_LINES = 0.0035; // radians per second the straight grid turns
  const TURN_SPOKES = -0.0055; // radians per second the spoke dial turns the other way
  const SPOKES = 540; // fine spokes round the dial
  const SPOKE_ALPHA = 0.3;
  const ALPHA_MIN = 0.14; // weakest straight hairline in a tile
  const ALPHA_MAX = 0.42; // strongest
  const COPPER = [214, 138, 90];
  const COPPER_LIGHT = [238, 176, 128];
  const GROUND_CENTRE = '#4a1946'; // plum
  const GROUND_EDGE = '#2e0716'; // burgundy
  const WHEEL_RADIUS = 0.085; // the small toothed wheel, as a fraction of the shorter side
  const TEETH = 24;
  const DIAL_RADIUS = 0.44; // the outer dial ring, as a fraction of the shorter side
  const SWAY = 0.06; // how far the spokes' centre wanders, as a fraction of the shorter side

  // Add ?seed=<number> to the URL for a different starting angle between the grids.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const startLines = random.range(0, Math.PI);
  const startSpokes = random.range(0, TAU);
  const sway = { phase: random.range(0, TAU) };

  let tilePattern = null;
  let tileScale = 1;
  let reach = 1;

  function copper(alpha, c) {
    const k = c || COPPER;
    return 'rgba(' + k[0] + ', ' + k[1] + ', ' + k[2] + ', ' + alpha + ')';
  }

  // One tile of the straight grid: horizontal hairlines, each with its own strength, so the
  // copper looks brushed. Made at the screen's pixel density so the lines stay fine.
  function makeLineTile(ctx, rng) {
    const density = Math.min(2, window.devicePixelRatio || 1);
    const side = SPACING * TILE_LINES;
    const tile = document.createElement('canvas');
    tile.width = Math.round(side * density);
    tile.height = Math.round(side * density);
    const t = tile.getContext('2d');
    t.scale(density, density);
    t.lineWidth = 0.8;
    for (let i = 0; i < TILE_LINES; i++) {
      const y = i * SPACING + SPACING / 2;
      t.strokeStyle = copper(ALPHA_MIN + (ALPHA_MAX - ALPHA_MIN) * rng.next(), COPPER_LIGHT);
      t.beginPath();
      t.moveTo(0, y);
      t.lineTo(side, y);
      t.stroke();
    }
    tileScale = density;
    return ctx.createPattern(tile, 'repeat');
  }

  function setup(ctx, size) {
    reach = Math.hypot(size.width, size.height) / 2 + SPACING * 2;
    tilePattern = makeLineTile(ctx, Gallery.createRandom(seed + 3));
  }

  // The toothed wheel: a ring with teeth round it, a hub, and a few spokes, turning slowly.
  function drawWheel(ctx, cx, cy, radius, angle) {
    const inner = radius * 0.84;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = copper(0.85, COPPER_LIGHT);
    ctx.beginPath();
    for (let i = 0; i < TEETH; i++) {
      const a0 = (i / TEETH) * TAU;
      const a1 = a0 + (TAU / TEETH) * 0.5;
      ctx.lineTo(Math.cos(a0) * inner, Math.sin(a0) * inner);
      ctx.lineTo(Math.cos(a0 + 0.02) * radius, Math.sin(a0 + 0.02) * radius);
      ctx.lineTo(Math.cos(a1 - 0.02) * radius, Math.sin(a1 - 0.02) * radius);
      ctx.lineTo(Math.cos(a1) * inner, Math.sin(a1) * inner);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.16, 0, TAU);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      ctx.moveTo(Math.cos(a) * radius * 0.16, Math.sin(a) * radius * 0.16);
      ctx.lineTo(Math.cos(a) * inner * 0.97, Math.sin(a) * inner * 0.97);
    }
    ctx.stroke();
    ctx.restore();
  }

  // The dial: a ring with a long tick every five minutes and a short tick every minute.
  function drawDial(ctx, size) {
    const cx = size.width / 2;
    const cy = size.height / 2;
    const outer = Math.min(size.width, size.height) * DIAL_RADIUS;
    ctx.lineWidth = 1;
    ctx.strokeStyle = copper(0.55);
    ctx.beginPath();
    ctx.arc(cx, cy, outer, 0, TAU);
    for (let m = 0; m < 60; m++) {
      const a = (m / 60) * TAU - Math.PI / 2;
      const long = m % 5 === 0;
      const r0 = outer + 3;
      const r1 = outer + (long ? 16 : 8);
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    }
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    const cx = size.width / 2;
    const cy = size.height / 2;
    const short = Math.min(size.width, size.height);

    const radius = Math.hypot(size.width, size.height) / 2;
    const ground = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    ground.addColorStop(0, GROUND_CENTRE);
    ground.addColorStop(1, GROUND_EDGE);
    Gallery.fillBackground(ctx, size, ground);

    ctx.globalCompositeOperation = 'lighter';

    // The straight grid, turned about the centre.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(startLines + TURN_LINES * time);
    ctx.scale(1 / tileScale, 1 / tileScale);
    ctx.fillStyle = tilePattern;
    const span = reach * tileScale;
    ctx.fillRect(-span, -span, span * 2, span * 2);
    ctx.restore();

    // The spoke dial, its centre wandering a little so the fringes keep moving.
    const hub = {
      x: cx + short * SWAY * Math.cos(time * 0.021 + sway.phase),
      y: cy + short * SWAY * Math.sin(time * 0.017 + sway.phase * 1.3),
    };
    const turn = startSpokes + TURN_SPOKES * time;
    const hubGap = short * 0.07;
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = copper(SPOKE_ALPHA);
    ctx.beginPath();
    for (let i = 0; i < SPOKES; i++) {
      const a = turn + (i / SPOKES) * TAU;
      // The spokes begin a little way from the hub, so they do not pile up into a bright blot.
      ctx.moveTo(hub.x + Math.cos(a) * hubGap, hub.y + Math.sin(a) * hubGap);
      ctx.lineTo(hub.x + Math.cos(a) * reach * 2, hub.y + Math.sin(a) * reach * 2);
    }
    ctx.stroke();

    ctx.globalCompositeOperation = 'source-over';
    drawWheel(ctx, cx, cy, short * WHEEL_RADIUS, time * 0.06);
    drawDial(ctx, size);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
