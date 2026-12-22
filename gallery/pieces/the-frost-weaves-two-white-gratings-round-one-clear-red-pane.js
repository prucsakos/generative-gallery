// The Frost Weaves Two White Gratings Round One Clear Red Pane: moire patterns from two fine line grids
// that rotate slowly against each other, read as frost on a window, in off white and one vivid red on
// near black. Each grid is thousands of hairlines a few pixels apart, drawn a little wavy like the grain
// of ice. Where the lines of one grid fall between the lines of the other the light cancels, and where
// they coincide it adds, so broad slow fringes appear that neither grid contains, and as the grids turn
// against each other the fringes sweep, fold and bloom like frost spreading over glass. A clear pane,
// a disc that drifts across the window, shows the same two grids in red instead of white.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 8484;
  const OFF_WHITE = '238, 232, 218';
  const RED = '255, 24, 44';

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let veil = null;
  let bg = null;
  let wobble = [];


  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Gallery.unitOf(w, h);
    wobble = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)];
    bg = Gallery.layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.55);
      g.addColorStop(0, '#0b0a0d');
      g.addColorStop(1, '#030304');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    veil = Gallery.layer(ctx, function (c) {
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.42, Math.hypot(w, h) * 0.62, 'rgba(0, 0, 0, 0)', 'rgba(1, 1, 2, 0.75)', w, h);
    });
  }

  // One grid of hairlines, turned by angle about the middle. Each line is a gentle wave.
  function grid(ctx, angle, spacing, warp, phase, color, lineWidth, area) {
    const reach = Math.hypot(w, h) / 2 + 20;
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(angle);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    // With `area` ({ x, y, r }, a disc in window pixels), only the hairlines and the stretches of
    // them that can reach the disc are traced: the rest would be clipped away.
    let cx = 0;
    let cy = 0;
    let rad = Infinity;
    if (area) {
      const ddx = area.x - w / 2;
      const ddy = area.y - h / 2;
      cx = Math.cos(angle) * ddx + Math.sin(angle) * ddy;
      cy = -Math.sin(angle) * ddx + Math.cos(angle) * ddy;
      rad = area.r + warp * 2 + lineWidth + 2;
    }
    // One stroke per hairline: they never overlap, and a single stroke of the whole path is far
    // slower to rasterise than the same lines stroked one by one.
    for (let x = -reach; x <= reach; x += spacing) {
      if (x < cx - rad || x > cx + rad) continue;
      let pen = false;
      ctx.beginPath();
      for (let y = -reach; y <= reach; y += 48) {
        if (y < cy - rad - 48 || y > cy + rad + 48) {
          pen = false;
          continue;
        }
        const dx = warp * Math.sin(y * 0.006 + x * 0.004 + phase) + warp * 0.5 * Math.sin(y * 0.017 - x * 0.002 + phase * 1.7);
        if (!pen) {
          ctx.moveTo(x + dx, y);
          pen = true;
        } else ctx.lineTo(x + dx, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);

    const spacing = 4.6 * unit;
    const lw = 1.6 * unit; // a third of the spacing: interleaved lines fill more of the gaps than aligned ones, so fringes show, on a dark ground
    const a1 = time * 0.0035 + 0.05 * Math.sin(time * 0.05 + wobble[0]);
    // The grids turn against each other through a few degrees, which sets the width of the fringes.
    const a2 = a1 - time * 0.002 + 0.075 + 0.045 * Math.sin(time * 0.03 + wobble[1]);
    const warp1 = 3.2 * unit;
    const warp2 = 3.8 * unit;
    const p1 = time * 0.05 + wobble[2];
    const p2 = -time * 0.04 + wobble[3];

    grid(ctx, a1, spacing, warp1, p1, 'rgba(' + OFF_WHITE + ', 0.62)', lw);
    grid(ctx, a2, spacing * 1.012, warp2, p2, 'rgba(' + OFF_WHITE + ', 0.62)', lw);

    // The clear pane: a disc drifting slowly, where the same two grids are red on black.
    const pr = Math.min(w, h) * 0.2;
    const px = w / 2 + Math.sin(time * 0.05 + 1) * w * 0.26;
    const py = h / 2 + Math.sin(time * 0.037 + 4) * h * 0.2;
    const disc = { x: px, y: py, r: pr };
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, TAU);
    ctx.clip();
    ctx.fillStyle = '#060305';
    ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    grid(ctx, a1, spacing, warp1, p1, 'rgba(' + RED + ', 0.95)', lw, disc);
    grid(ctx, a2, spacing * 1.012, warp2, p2, 'rgba(' + RED + ', 0.95)', lw, disc);
    ctx.restore();

    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(' + RED + ', 0.55)';
    ctx.lineWidth = Math.max(1, 1.4 * unit);
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, TAU);
    ctx.stroke();

    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
