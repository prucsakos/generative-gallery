// The Loom Hums as Two Warps Drift Out of Step: moire patterns from two fine line grids
// that rotate slowly against each other, read as cloth on a loom. One grid is a warp of
// muted green threads, the other a warp of gold threads; laid almost parallel they beat
// against each other, and broad ribbed fringes like shot silk sweep and fold across the
// window as the angle between them breathes in and out. A faint fixed weft crosses both,
// woven selvedges run down the edges, and a bar of light passes slowly up the cloth.
//
// Each grid is drawn once, as a small tile of round-shaded threads, and the tile is
// repeated over the window under a rotation; stroking every thread each frame would be
// far too slow at this fineness. The ground is painted once per size. Every frame is a
// pure function of `time`, so the motion keeps its pace at any refresh rate.
(function () {
  'use strict';

  const DEFAULT_SEED = 5821;
  const TAU = Math.PI * 2;
  const SPACING = 6; // pixels between neighbouring threads in each grid
  const THREADS = 12; // threads per tile; the variation in strength repeats at this period
  const THREAD_WIDTH = 0.62; // as a fraction of the spacing; the gaps are where the other grid shows
  const COMMON_TURN = 0.0016; // radians per second both grids turn together
  const REL_MEAN = 0.075; // mean angle between the grids, in radians
  const REL_SWING = 0.068; // how far it swings, so it stays between 0.007 and 0.143
  const REL_PERIOD = 240; // seconds for the angle between the grids to swing once
  const PITCH = 1.012; // the gold grid is very slightly coarser, which curves the fringes
  const SHEEN_PERIOD = 80; // seconds for the bar of light to pass up the cloth
  const GREENS = [[122, 156, 118], [96, 134, 108], [150, 172, 120]];
  const GOLDS = [[212, 172, 82], [190, 150, 70]];
  const GROUND_TOP = '#16231c';
  const GROUND_BOTTOM = '#0f1813';

  // Add ?seed=<number> to the URL for a different weave.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const startAngle = Gallery.createRandom(seed).range(-0.3, 0.3);
  const phase = Gallery.createRandom(seed + 1).range(0, TAU);

  let warpA = null;
  let warpB = null;
  let weft = null;
  let ground = null;
  let vignette = null;
  let sheen = null;
  let density = 1;
  let reach = 1;
  let unit = 1;

  // One grid's tile: vertical threads, each shaded across its width so it reads as round,
  // each with its own strength and colour from `tones`.
  function makeWarp(ctx, rng, tones) {
    const side = SPACING * THREADS;
    const rows = 8;
    const tile = document.createElement('canvas');
    tile.width = Math.round(side * density);
    tile.height = Math.round(rows * density);
    const t = tile.getContext('2d');
    t.scale(density, density);
    const half = (SPACING * THREAD_WIDTH) / 2;
    for (let i = 0; i < THREADS; i++) {
      const c = tones[Math.floor(rng.next() * tones.length)];
      const a = 0.6 + 0.3 * rng.next();
      const x = i * SPACING + SPACING / 2;
      const g = t.createLinearGradient(x - half, 0, x + half, 0);
      g.addColorStop(0, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0)');
      g.addColorStop(0.5, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')');
      g.addColorStop(1, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0)');
      t.fillStyle = g;
      t.fillRect(x - half, 0, half * 2, rows);
    }
    return ctx.createPattern(tile, 'repeat');
  }

  // The fixed weft: very faint horizontal threads, a little uneven.
  function makeWeft(ctx, rng) {
    const step = 5;
    const rows = 24;
    const tile = document.createElement('canvas');
    tile.width = Math.round(8 * density);
    tile.height = Math.round(step * rows * density);
    const t = tile.getContext('2d');
    t.scale(density, density);
    for (let i = 0; i < rows; i++) {
      t.fillStyle = 'rgba(214, 190, 120,' + (0.03 + 0.06 * rng.next()) + ')';
      t.fillRect(0, i * step + 1.5, 8, 1);
    }
    return ctx.createPattern(tile, 'repeat');
  }

  // Paints once into a canvas of the window's pixels; copying it is far cheaper than repainting.
  function paintOnce(ctx, size, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c, size);
    return canvas;
  }

  function setup(ctx, size) {
    density = Math.min(2, window.devicePixelRatio || 1);
    unit = Math.min(1.5, Math.max(0.7, Math.min(size.width, size.height) / 900));
    reach = Math.hypot(size.width, size.height) / 2 + SPACING * 3;
    const rng = Gallery.createRandom(seed + 7);
    warpA = makeWarp(ctx, rng, GREENS);
    warpB = makeWarp(ctx, rng, GOLDS);
    weft = makeWeft(ctx, rng);

    ground = paintOnce(ctx, size, function (c) {
      const g = c.createLinearGradient(0, 0, 0, size.height);
      g.addColorStop(0, GROUND_TOP);
      g.addColorStop(1, GROUND_BOTTOM);
      c.fillStyle = g;
      c.fillRect(0, 0, size.width, size.height);

      // The woven selvedges: bands of close gold threads down both edges.
      const band = Math.max(18, size.width * 0.022);
      c.fillStyle = 'rgba(8, 12, 9, 0.55)';
      c.fillRect(0, 0, band, size.height);
      c.fillRect(size.width - band, 0, band, size.height);
      c.fillStyle = 'rgba(212, 172, 82, 0.5)';
      for (let x = 2; x < band - 1; x += 3) {
        c.fillRect(x, 0, 1.2, size.height);
        c.fillRect(size.width - x - 1.2, 0, 1.2, size.height);
      }
      c.fillStyle = 'rgba(224, 190, 110, 0.85)';
      c.fillRect(band, 0, 1.5, size.height);
      c.fillRect(size.width - band - 1.5, 0, 1.5, size.height);

      // The hems: a pair of gold rules across the top and the foot of the cloth.
      c.fillStyle = 'rgba(224, 190, 110, 0.55)';
      [18, 25].forEach(function (y) {
        c.fillRect(band, y, size.width - band * 2, 1);
        c.fillRect(band, size.height - y, size.width - band * 2, 1);
      });
    });

    vignette = ctx.createRadialGradient(size.width / 2, size.height / 2, Math.min(size.width, size.height) * 0.35, size.width / 2, size.height / 2, Math.hypot(size.width, size.height) * 0.62);
    vignette.addColorStop(0, 'rgba(6, 10, 7, 0)');
    vignette.addColorStop(1, 'rgba(6, 10, 7, 0.62)');

    const bar = size.height * 0.3;
    sheen = ctx.createLinearGradient(0, 0, 0, bar);
    sheen.addColorStop(0, 'rgba(230, 200, 120, 0)');
    sheen.addColorStop(0.5, 'rgba(230, 200, 120, 0.13)');
    sheen.addColorStop(1, 'rgba(230, 200, 120, 0)');
  }

  // Fills the window with one repeated tile, turned by `angle` about the window's centre.
  function fillTile(ctx, size, pattern, angle, stretch) {
    ctx.save();
    ctx.translate(size.width / 2, size.height / 2);
    ctx.rotate(angle);
    ctx.scale(stretch / density, 1 / density);
    ctx.fillStyle = pattern;
    const span = reach * density * 1.1;
    ctx.fillRect(-span, -span, span * 2, span * 2);
    ctx.restore();
  }

  function draw(ctx, size, dt, time) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(ground, 0, 0, size.width, size.height);

    // The gold threads lie over the green, hiding them where the two line up and leaving both
    // showing where they interleave: that beat between cover and gap is the moire. (Adding
    // light instead would be linear and show no beat.)
    const common = startAngle + COMMON_TURN * time;
    const relative = REL_MEAN + REL_SWING * Math.sin((TAU * time) / REL_PERIOD + phase);
    fillTile(ctx, size, warpA, common, 1);
    fillTile(ctx, size, warpB, common + relative, PITCH);
    ctx.globalCompositeOperation = 'lighter';
    fillTile(ctx, size, weft, 0, 1);

    // A bar of light passing slowly up the cloth, like a shuttle's lamp.
    const travel = size.height * 1.3;
    const y = size.height - (((time / SHEEN_PERIOD) % 1) * travel) + size.height * 0.15 - size.height * 0.3;
    ctx.save();
    ctx.translate(0, y);
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, size.width, size.height * 0.3);
    ctx.restore();

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: 300,
  });
})();
