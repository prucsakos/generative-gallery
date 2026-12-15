// The Storm Draws Its Violet Grids Tight Over the Burning Horizon: moire patterns from two fine
// line grids that rotate slowly against each other, read as a storm gathering. Each grid is a
// set of parallel hairlines. Where two such sets lie almost parallel, broad fringes of light and
// shadow appear that neither holds alone, and the fringes widen or tighten as the angle between
// the grids changes. Here that angle opens slowly while the second grid is bent by a drifting
// swell, so the calm, wide fringes of the start close into dense, curling whorls, like a front
// moving in. The lines run from violet at the top of the window to orange at the horizon,
// over a dark sky with a low burning glow, and they add their light where they cross.
//
// Each frame strokes the two grids as two paths, about 25 thousand short segments in all, in
// the colour of the sky. The motion is driven by the time alone, so it keeps its pace at any
// refresh rate. The piece fades and restarts every 210 seconds, back to the calm.
(function () {
  'use strict';

  const DEFAULT_SEED = 3318;
  const SPACING = 6.4; // pixels between neighbouring hairlines in each grid
  const SEGMENT = 26; // pixels per segment of a bent line
  const TURN_A = 0.0035; // radians per second grid A turns
  const TURN_B = -0.0045; // radians per second grid B turns the other way
  const GAP_START = 0.045; // angle between the grids at the start, in radians
  const GAP_END = 0.19; // and when the storm is at its closest
  const WARP_START = 1.5; // pixels the second grid is bent by at the start
  const WARP_END = 34; // and at the storm's height
  const STORM_SECONDS = 170; // time to close from calm to storm
  const CYCLE_SECONDS = 210;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const baseAngle = random.range(-0.5, 0.5);
  const shiftB = random.range(0, SPACING);
  const phase = [random.range(0, 6.28), random.range(0, 6.28), random.range(0, 6.28)];

  let w = 0;
  let h = 0;
  let reach = 1;
  let sky = null;
  let veil = null;
  let lineStyle = null;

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

  // Paints `paint` once into a canvas the size of the window's pixels.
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
    reach = Math.hypot(w, h) / 2 + SPACING * 3;

    // The hairlines' colour: violet at the top of the window, through rose, to orange at the horizon.
    lineStyle = ctx.createLinearGradient(0, 0, 0, h);
    lineStyle.addColorStop(0, 'rgba(150, 112, 238, 0.62)');
    lineStyle.addColorStop(0.45, 'rgba(206, 112, 186, 0.6)');
    lineStyle.addColorStop(0.78, 'rgba(250, 128, 102, 0.62)');
    lineStyle.addColorStop(1, 'rgba(255, 164, 70, 0.7)');

    sky = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#07040f');
      g.addColorStop(0.5, '#150a26');
      g.addColorStop(0.82, '#3a1330');
      g.addColorStop(1, '#6a2616');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // The burning glow low on the horizon.
      const glow = c.createRadialGradient(w * 0.5, h * 1.02, 0, w * 0.5, h * 1.02, Math.max(w, h) * 0.62);
      glow.addColorStop(0, 'rgba(255, 140, 60, 0.5)');
      glow.addColorStop(0.5, 'rgba(210, 70, 70, 0.16)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.38, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(4, 2, 8, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  // Adds the hairlines of one grid, turned by `angle` about the window's centre, to `path`.
  // `warp` is how far the lines are bent by the swell, in pixels; 0 draws them straight.
  function addGrid(path, angle, shift, warp, time) {
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const cx = w / 2;
    const cy = h / 2;
    const first = Math.ceil(-reach / SPACING);
    const last = Math.floor(reach / SPACING);
    for (let k = first; k <= last; k++) {
      const y0 = k * SPACING + shift;
      if (warp <= 0) {
        path.moveTo(cx - reach * ca - y0 * sa, cy - reach * sa + y0 * ca);
        path.lineTo(cx + reach * ca - y0 * sa, cy + reach * sa + y0 * ca);
        continue;
      }
      for (let x = -reach; x <= reach + SEGMENT; x += SEGMENT) {
        // A swell that drifts across the grid: two slow waves, so the bend never repeats at once.
        const dy =
          warp * (Math.sin(x * 0.0042 + y0 * 0.0031 + time * 0.12 + phase[0]) +
          0.6 * Math.sin(x * 0.0023 - y0 * 0.0052 + time * 0.085 + phase[1]));
        const y = y0 + dy;
        const px = cx + x * ca - y * sa;
        const py = cy + x * sa + y * ca;
        if (x === -reach) path.moveTo(px, py);
        else path.lineTo(px, py);
      }
    }
  }

  function draw(ctx, size, dt, time) {
    const storm = smooth(0, STORM_SECONDS, time);
    const gap = mix(GAP_START, GAP_END, storm);
    const warp = mix(WARP_START, WARP_END, storm * storm);
    const a = baseAngle + TURN_A * time;
    const b = baseAngle + gap + TURN_B * time;

    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sky, 0, 0, size.width, size.height);

    const pathA = new Path2D();
    const pathB = new Path2D();
    addGrid(pathA, a, 0, 0, time);
    addGrid(pathB, b, shiftB, warp, time);

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 0.75;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = lineStyle;
    ctx.stroke(pathA);
    ctx.stroke(pathB);
    ctx.globalCompositeOperation = 'source-over';

    // The sky darkens as the storm closes in.
    const dark = ctx.createLinearGradient(0, 0, 0, size.height);
    dark.addColorStop(0, 'rgba(4, 2, 10, ' + 0.5 * storm + ')');
    dark.addColorStop(0.75, 'rgba(4, 2, 10, ' + 0.22 * storm + ')');
    dark.addColorStop(1, 'rgba(4, 2, 10, 0)');
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: CYCLE_SECONDS,
  });
})();
