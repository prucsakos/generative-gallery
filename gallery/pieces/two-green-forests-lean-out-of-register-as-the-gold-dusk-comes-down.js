// Two Green Forests Lean Out of Register as the Gold Dusk Comes Down: moire patterns from two
// fine line grids that rotate slowly against each other, read as a forest at dusk. Each grid is
// a field of fine, nearly vertical lines, like trunks: one in muted green, one in gold. Both
// turn about the same point on the forest floor, but at slightly different rates, so the gap
// between their angles changes. Where the lines of the two grids almost coincide they pile up
// into bright fringes, and where they fall between one another the fringes go dark. Because
// the two grids differ by a turn about a point, not by a shift, the fringes fan out from the
// floor like shafts of low sun through trunks, and as the gap opens the shafts narrow and
// multiply. The gap opens, the golden glow behind sinks and dims, and the sky deepens from
// golden hour to green dusk. A treeline of conifers stands along the foot of the window.
//
// Each frame strokes the two grids as two paths of a few hundred long lines each, in a colour
// that fades towards the top, so the trunks seem to rise out of the gloom. The motion is driven
// by the time alone, so it keeps its pace at any refresh rate. The piece fades and restarts
// every 200 seconds, back to golden hour.
(function () {
  'use strict';

  const DEFAULT_SEED = 7731;
  const SPACING = 4.8; // pixels between neighbouring lines in each grid
  const TURN_A = 0.0022; // radians per second grid A turns
  const TURN_B = -0.0031; // radians per second grid B turns the other way
  const GAP_START = 0.022; // the angle between the grids at the start, in radians
  const GAP_END = 0.052; // and at full dusk; wider than this the fringes shrink into a mesh
  const DUSK_SECONDS = 160;
  const CYCLE_SECONDS = 200;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const baseAngle = random.range(-0.04, 0.04);
  const shiftB = random.range(0, SPACING);

  let w = 0;
  let h = 0;
  let unit = 1;
  let reach = 1;
  let pivotX = 0;
  let pivotY = 0;
  let sky = null;
  let trees = null;
  let veil = null;
  let styleA = null;
  let styleB = null;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function mix(a, b, f) {
    return a + (b - a) * f;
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

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    reach = Math.hypot(w, h) * 0.75;
    pivotX = w / 2;
    pivotY = h * 0.93;

    // Lines fade towards the top, so the trunks rise out of the gloom.
    function fade(rgb, peak) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(' + rgb + ', 0)');
      g.addColorStop(0.3, 'rgba(' + rgb + ', ' + peak * 0.45 + ')');
      g.addColorStop(0.7, 'rgba(' + rgb + ', ' + peak + ')');
      g.addColorStop(1, 'rgba(' + rgb + ', ' + peak * 0.7 + ')');
      return g;
    }
    styleA = fade('122, 164, 118', 0.62); // muted green
    styleB = fade('222, 184, 102', 0.62); // gold

    sky = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#040a07');
      g.addColorStop(0.6, '#0b1a12');
      g.addColorStop(1, '#16291b');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });

    // The treeline: two ranks of conifer silhouettes along the foot of the window.
    trees = layer(ctx, function (c) {
      const rng = Gallery.createRandom(seed + 9);
      const ranks = [
        { base: 0.9, tall: 0.1, width: 34, col: '#0a150f' },
        { base: 0.96, tall: 0.085, width: 44, col: '#040806' },
      ];
      for (const rk of ranks) {
        c.fillStyle = rk.col;
        c.beginPath();
        c.moveTo(0, h);
        let x = -10;
        while (x < w + 20) {
          const tw = rk.width * unit * rng.range(0.6, 1.3);
          const th = h * rk.tall * rng.range(0.55, 1.4);
          const by = h * rk.base;
          // One conifer: a tall, narrow spire with stepped boughs.
          c.lineTo(x, by);
          c.lineTo(x + tw * 0.18, by - th * 0.35);
          c.lineTo(x + tw * 0.08, by - th * 0.35);
          c.lineTo(x + tw * 0.3, by - th * 0.7);
          c.lineTo(x + tw * 0.2, by - th * 0.7);
          c.lineTo(x + tw * 0.5, by - th);
          c.lineTo(x + tw * 0.8, by - th * 0.7);
          c.lineTo(x + tw * 0.7, by - th * 0.7);
          c.lineTo(x + tw * 0.92, by - th * 0.35);
          c.lineTo(x + tw * 0.82, by - th * 0.35);
          c.lineTo(x + tw, by);
          x += tw * rng.range(0.7, 1);
        }
        c.lineTo(w, h);
        c.fill();
      }
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(1, 4, 2, 0.72)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  // Adds one grid's lines to `path`, turned by `angle` about the pivot on the forest floor.
  function addGrid(path, angle, shift) {
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const first = Math.ceil(-reach / SPACING);
    const last = Math.floor(reach / SPACING);
    for (let k = first; k <= last; k++) {
      const x0 = k * SPACING + shift;
      // A vertical line in the grid's own frame, from far below to far above the pivot.
      path.moveTo(pivotX + x0 * ca + reach * sa, pivotY + x0 * sa - reach * ca);
      path.lineTo(pivotX + x0 * ca - reach * sa, pivotY + x0 * sa + reach * ca);
    }
  }

  function draw(ctx, size, dt, time) {
    const dusk = smooth(0, DUSK_SECONDS, time);
    const gap = mix(GAP_START, GAP_END, dusk);
    const a = baseAngle + TURN_A * time;
    const b = baseAngle + gap + TURN_B * time;

    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sky, 0, 0, size.width, size.height);

    // The low gold glow behind the trunks, sinking and dimming as the dusk comes down.
    const gy = mix(0.78, 0.96, dusk) * size.height;
    const gr = Math.max(size.width, size.height) * mix(0.62, 0.42, dusk);
    const glow = ctx.createRadialGradient(size.width / 2, gy, 0, size.width / 2, gy, gr);
    glow.addColorStop(0, 'rgba(236, 190, 100, ' + mix(0.5, 0.2, dusk) + ')');
    glow.addColorStop(0.5, 'rgba(120, 140, 70, ' + mix(0.16, 0.06, dusk) + ')');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size.width, size.height);

    const pathA = new Path2D();
    const pathB = new Path2D();
    addGrid(pathA, a, 0);
    addGrid(pathB, b, shiftB);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 0.72 * unit;
    ctx.lineCap = 'butt';
    ctx.strokeStyle = styleA;
    ctx.stroke(pathA);
    ctx.strokeStyle = styleB;
    ctx.stroke(pathB);
    ctx.globalCompositeOperation = 'source-over';

    ctx.drawImage(trees, 0, 0, size.width, size.height);
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: CYCLE_SECONDS,
  });
})();
