// Two Sunset Skies Drift out of Register: moire patterns from two fine line grids that
// rotate slowly against each other, read as an old star chart, on a sunset gradient from
// violet to orange. Each grid is a crosshatch of hairlines. Laid one over the other, the
// lines cross at changing spacings, and broad fringes of light and shadow appear that
// neither grid holds alone. As the grids turn the fringes sweep and fold across the
// window. A ring of degree ticks frames the centre, like the edge of an old star chart.
// The grid lines are cream and rose, and they add their light where they cross.
//
// Each grid is drawn once, as a small tile of hairlines with a little variation in
// strength, and the tile is repeated over the window under a slow rotation. Stroking
// every hairline on every frame is far too slow at this fineness. The sky is painted
// once per size and copied each frame, which costs far less than filling its gradient.
// The motion is driven by the time alone, so it keeps its pace at any refresh rate.
(function () {
  'use strict';

  const DEFAULT_SEED = 1744;
  const SPACING = 7; // pixels between neighbouring hairlines in each grid
  const TILE_LINES = 16; // hairlines per tile; the variation repeats at this period
  const TURN_A = 0.004; // radians per second grid A turns
  const TURN_B = -0.006; // radians per second grid B turns the other way
  const START_OFFSET_MIN = 0.06; // starting angle between the grids, in radians
  const START_OFFSET_MAX = 0.3;
  const LINE_A = [255, 226, 196]; // cream
  const LINE_B = [255, 160, 150]; // rose
  const ALPHA_MIN = 0.12; // weakest hairline in a tile
  const ALPHA_MAX = 0.4; // strongest hairline in a tile
  const SKY = ['#3d1a6b', '#8a3a96', '#d8566e', '#ff9a4c']; // violet at the top to orange at the bottom
  const RING = 'rgba(255, 232, 205, 0.6)';
  const RING_FAINT = 'rgba(255, 232, 205, 0.24)';
  const RING_RADIUS = 0.44; // outer ring, as a fraction of the shorter side
  const INNER_RING_RADIUS = 0.3;

  // Add ?seed=<number> to the URL for a different pair of grids.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const startOffset = random.range(START_OFFSET_MIN, START_OFFSET_MAX);
  const startAngle = random.range(0, Math.PI / 2);
  const shiftB = random.range(0, SPACING);

  let patternA = null;
  let patternB = null;
  let patternScale = 1; // tile pixels per unit, so the tile can be drawn at one pixel per pixel
  let reach = 1;
  let sky = null; // the sunset, painted once per size

  // Draws one grid's tile: a horizontal and a vertical family of hairlines, each with its
  // own strength. The tile is made at the screen's pixel density so the hairlines stay
  // fine on dense displays.
  function makePattern(ctx, rng, colour) {
    const density = Math.min(2, window.devicePixelRatio || 1);
    const side = SPACING * TILE_LINES;
    const tile = document.createElement('canvas');
    tile.width = Math.round(side * density);
    tile.height = Math.round(side * density);
    const t = tile.getContext('2d');
    t.scale(density, density);
    t.lineWidth = 0.8;
    for (let i = 0; i < TILE_LINES; i++) {
      const pos = i * SPACING + SPACING / 2;
      const ah = ALPHA_MIN + (ALPHA_MAX - ALPHA_MIN) * rng.next();
      const av = ALPHA_MIN + (ALPHA_MAX - ALPHA_MIN) * rng.next();
      t.strokeStyle = 'rgba(' + colour[0] + ', ' + colour[1] + ', ' + colour[2] + ', ' + ah + ')';
      t.beginPath();
      t.moveTo(0, pos);
      t.lineTo(side, pos);
      t.stroke();
      t.strokeStyle = 'rgba(' + colour[0] + ', ' + colour[1] + ', ' + colour[2] + ', ' + av + ')';
      t.beginPath();
      t.moveTo(pos, 0);
      t.lineTo(pos, side);
      t.stroke();
    }
    patternScale = density;
    return ctx.createPattern(tile, 'repeat');
  }

  // Paints `paint` once into a canvas the size of the window's pixels. Copying that canvas
  // each frame costs far less than filling a gradient over the whole window every frame.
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
    reach = Math.hypot(size.width, size.height) / 2 + SPACING * 2;
    const rng = Gallery.createRandom(seed + 7);
    patternA = makePattern(ctx, rng, LINE_A);
    patternB = makePattern(ctx, rng, LINE_B);
    // The sky: violet at the top, through plum and rose, to orange at the bottom.
    sky = paintOnce(ctx, size, function (c) {
      const gradient = c.createLinearGradient(0, 0, 0, size.height);
      gradient.addColorStop(0, SKY[0]);
      gradient.addColorStop(0.4, SKY[1]);
      gradient.addColorStop(0.75, SKY[2]);
      gradient.addColorStop(1, SKY[3]);
      Gallery.fillBackground(c, size, gradient);
    });
  }

  // Fills the window with one grid, turned by `angle` about the window's centre.
  function fillGrid(ctx, size, pattern, angle, shift) {
    ctx.save();
    ctx.translate(size.width / 2, size.height / 2);
    ctx.rotate(angle);
    ctx.translate(shift, shift);
    // The tile holds `patternScale` pixels per unit. Shrinking the space by that factor
    // makes one tile pixel one device pixel, and the area is widened to match.
    ctx.scale(1 / patternScale, 1 / patternScale);
    ctx.fillStyle = pattern;
    const span = reach * patternScale;
    ctx.fillRect(-span, -span, span * 2, span * 2);
    ctx.restore();
  }

  // The star chart's frame: two rings, with degree ticks around the outer one.
  function drawChartFrame(ctx, size) {
    const cx = size.width / 2;
    const cy = size.height / 2;
    const short = Math.min(size.width, size.height);
    const outer = short * RING_RADIUS;

    ctx.lineWidth = 1;
    ctx.strokeStyle = RING;
    ctx.beginPath();
    ctx.arc(cx, cy, outer, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = RING_FAINT;
    ctx.beginPath();
    ctx.arc(cx, cy, short * INNER_RING_RADIUS, 0, Math.PI * 2);
    ctx.stroke();

    // A tick every 5 degrees, longer every 15, outside the outer ring.
    ctx.strokeStyle = RING;
    ctx.beginPath();
    for (let deg = 0; deg < 360; deg += 5) {
      const a = (deg * Math.PI) / 180;
      const long = deg % 15 === 0;
      const r0 = outer + 3;
      const r1 = outer + (long ? 14 : 8);
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    }
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    ctx.drawImage(sky, 0, 0, size.width, size.height);

    // The two grids add their light where they cross, which makes the moire.
    ctx.globalCompositeOperation = 'lighter';
    fillGrid(ctx, size, patternA, startAngle + TURN_A * time, 0);
    fillGrid(ctx, size, patternB, startAngle + startOffset + TURN_B * time, shiftB);
    ctx.globalCompositeOperation = 'source-over';

    drawChartFrame(ctx, size);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
