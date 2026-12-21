// The City Lays Two Webs of White Streets and One Red Avenue Slips Between Them: moire patterns from two fine line
// grids that rotate slowly against each other, read as a city seen from above at night, in off white and one vivid
// red on near black. A moire pattern is the broad, slow shimmer that appears when two fine, regular patterns are laid
// over one another and one is turned a little: where the lines of the two grids nearly coincide they merge into
// bright bands, and where they fall between each other they leave dark ones. Here the two grids are street plans of
// fine off-white lines on a black ground. One is held still, and the other turns slowly about the centre,
// sweeping its angle back and forth between about one and five degrees, so wide fringes of light open, slide
// across the window like districts lit and dark, and close again. One line of the turning grid is a vivid red
// avenue, and a few red lights travel along it, the only red in the picture.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 5656;
  const SPACING = 6.4; // distance between street lines, in pixels at the base size
  const LIGHTS = 9;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let reach = 1;
  let bg = null;
  let webA = null;
  let webB = null;
  let veil = null;
  let lights = [];
  let phase = 0;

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
    unit = Math.max(0.8, Math.min(w, h) / 800);
    reach = Math.hypot(w, h) / 2 + 20;
    phase = rng.range(0, TAU);
    lights = [];
    for (let k = 0; k < LIGHTS; k++) lights.push({ u: rng.range(-1, 1), v: rng.range(0.04, 0.12) * (rng.next() < 0.5 ? -1 : 1), s: rng.range(0.8, 1.6) });
    bg = layer(ctx, function (c) {
      c.fillStyle = '#050507';
      c.fillRect(0, 0, w, h);
    });
    // The fixed web never moves, so it is drawn once.
    webA = layer(ctx, function (c) {
      c.fillStyle = '#050507';
      c.fillRect(0, 0, w, h);
      c.lineWidth = Math.max(1.2, 1.8 * unit);
      c.strokeStyle = 'rgba(238, 232, 218, 0.34)';
      c.stroke(gridPath(0, SPACING * unit, null));
    });
    // The turning web is drawn once on a square sheet and turned each frame.
    const dpr = ctx.canvas.width / w;
    const side = Math.ceil(reach * 2);
    webB = document.createElement('canvas');
    webB.width = Math.ceil(side * dpr);
    webB.height = Math.ceil(side * dpr);
    const bc = webB.getContext('2d');
    bc.scale(dpr, dpr);
    bc.lineWidth = Math.max(1.2, 1.8 * unit);
    bc.strokeStyle = 'rgba(238, 232, 218, 0.34)';
    bc.stroke(gridPath(0, SPACING * unit, 0, side / 2, side / 2));
    veil = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.38, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      g.addColorStop(0, 'rgba(3, 3, 5, 0)');
      g.addColorStop(1, 'rgba(3, 3, 5, 0.7)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
  }

  // Adds the lines of a square grid, turned by an angle about the centre, to a path.
  function gridPath(angle, spacing, skip, cx, cy) {
    cx = cx === undefined ? w / 2 : cx;
    cy = cy === undefined ? h / 2 : cy;
    const p = new Path2D();
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const n = Math.ceil(reach / spacing);
    for (let i = -n; i <= n; i++) {
      if (i === skip) continue;
      const o = i * spacing;
      // a line along the grid's x axis, offset o along its y axis
      p.moveTo(cx + (-reach) * c - o * s, cy + (-reach) * s + o * c);
      p.lineTo(cx + reach * c - o * s, cy + reach * s + o * c);
      // a line along the grid's y axis, offset o along its x axis
      p.moveTo(cx + o * c + reach * s, cy + o * s - reach * c);
      p.lineTo(cx + o * c - reach * s, cy + o * s + reach * c);
    }
    return p;
  }

  function draw(ctx, size, dt, time) {
    const spacing = SPACING * unit;
    // The fixed web barely sways; the turning web sweeps its angle slowly.
    const angleB = 0.05 + 0.032 * Math.sin(time * 0.028 + phase * 0.5);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(webA, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'butt';
    ctx.lineWidth = Math.max(1.2, 1.8 * unit);
    ctx.strokeStyle = 'rgba(238, 232, 218, 0.34)';
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(angleB);
    ctx.drawImage(webB, -reach, -reach, reach * 2, reach * 2);
    ctx.restore();

    // The red avenue: the grid's own centre line, drawn in red with a faint glow, and lights moving on it.
    const c = Math.cos(angleB);
    const s = Math.sin(angleB);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(230, 20, 40, 0.22)';
    ctx.lineWidth = 7 * unit;
    ctx.beginPath();
    ctx.moveTo(w / 2 - reach * c, h / 2 - reach * s);
    ctx.lineTo(w / 2 + reach * c, h / 2 + reach * s);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240, 24, 44, 0.95)';
    ctx.lineWidth = Math.max(1.4, 2.2 * unit);
    ctx.stroke();
    for (let k = 0; k < lights.length; k++) {
      const l = lights[k];
      const u = ((l.u + time * l.v + 1) % 2 + 2) % 2 - 1;
      const x = w / 2 + u * reach * c;
      const y = h / 2 + u * reach * s;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 10 * unit * l.s);
      g.addColorStop(0, 'rgba(255, 70, 80, 0.9)');
      g.addColorStop(1, 'rgba(240, 24, 44, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 10 * unit * l.s, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 220,
    setup: setup,
    draw: draw,
  });
})();
