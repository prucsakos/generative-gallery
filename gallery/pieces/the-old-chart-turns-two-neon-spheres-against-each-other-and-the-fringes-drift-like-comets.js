// The Old Chart Turns Two Neon Spheres Against Each Other and the Fringes Drift Like Comets: moire patterns from two fine
// line grids that rotate slowly against each other, read as old star charts, in neon colours on near black. A moire
// pattern is the broad shimmer that appears when two fine, regular patterns are laid over each other and one is
// moved or turned a little: where the lines nearly coincide they merge into wide bands, and where they interleave they
// leave gaps. Each grid here is a polar chart, the kind drawn on an old celestial map: fine concentric rings, like
// circles of declination, crossed by fine meridians that run out from the pole. One chart is cyan and the other
// magenta. They turn slowly in opposite directions while their poles circle each other, so great curved fringes
// open, sweep and fold across the window as lines of overlap, glowing white where the two colours meet, and a few
// small neon stars glint where the old chart might name them.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6464;
  const RING_GAP = 6.5; // pixels between rings at the base size
  const MERIDIANS = 120;
  const STARS = 46;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let reach = 1;
  let ground = null;
  let sheetA = null;
  let sheetB = null;
  let stars = [];
  let phase = 0;

  // A square sheet holding a polar chart centred in it: rings and meridians.
  function makeSheet(ctx, rgb, gap) {
    const dpr = ctx.canvas.width / w;
    const side = Math.ceil(reach * 2.6);
    const sheet = document.createElement('canvas');
    sheet.width = Math.ceil(side * dpr);
    sheet.height = Math.ceil(side * dpr);
    const c = sheet.getContext('2d');
    c.scale(dpr, dpr);
    const m = side / 2;
    c.strokeStyle = 'rgba(' + rgb + ', 0.5)';
    c.lineWidth = Math.max(1, 1.4 * unit);
    const p = new Path2D();
    for (let r = gap; r < side * 0.71; r += gap) {
      p.moveTo(m + r, m);
      p.arc(m, m, r, 0, TAU);
    }
    for (let k = 0; k < MERIDIANS; k++) {
      const a = (k / MERIDIANS) * TAU;
      p.moveTo(m, m);
      p.lineTo(m + Math.cos(a) * side, m + Math.sin(a) * side);
    }
    c.stroke(p);
    return { canvas: sheet, side: side };
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    reach = Math.hypot(w, h) / 2 + 20;
    phase = rng.range(0, TAU);
    sheetA = makeSheet(ctx, '40, 240, 232', RING_GAP * unit);
    sheetB = makeSheet(ctx, '255, 56, 190', RING_GAP * unit * 1.0);
    stars = [];
    const colours = ['255, 240, 120', '150, 255, 120', '120, 220, 255', '255, 140, 220'];
    for (let i = 0; i < STARS; i++) {
      stars.push({ x: rng.range(0, w), y: rng.range(0, h), r: rng.range(1.2, 2.8), c: colours[Math.floor(rng.next() * colours.length)], ph: rng.range(0, TAU), sp: rng.range(0.4, 1.2) });
    }
    const c = document.createElement('canvas');
    c.width = ctx.canvas.width;
    c.height = ctx.canvas.height;
    const gc = c.getContext('2d');
    gc.setTransform(ctx.getTransform());
    gc.fillStyle = '#04040a';
    gc.fillRect(0, 0, w, h);
    ground = c;
  }

  function placeSheet(ctx, sheet, cx, cy, angle) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.drawImage(sheet.canvas, -sheet.side / 2, -sheet.side / 2, sheet.side, sheet.side);
    ctx.restore();
  }

  function draw(ctx, size, dt, time) {
    const short = Math.min(w, h);
    // The two poles circle each other slowly; the charts turn in opposite directions.
    const sep = short * (0.1 + 0.035 * Math.sin(time * 0.017 + phase));
    const th = time * 0.021 + phase;
    const dx = Math.cos(th) * sep;
    const dy = Math.sin(th) * sep;

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(ground, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    placeSheet(ctx, sheetA, w / 2 - dx, h / 2 - dy, -time * 0.0042);
    placeSheet(ctx, sheetB, w / 2 + dx, h / 2 + dy, time * 0.0051 + 0.3);

    ctx.fillStyle = 'rgba(255, 255, 255, 1)';
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const tw = 0.45 + 0.55 * Math.sin(time * s.sp + s.ph) * Math.sin(time * s.sp * 0.6 + s.ph * 2);
      const a = Math.max(0.15, tw);
      const rr = s.r * unit;
      ctx.fillStyle = 'rgba(' + s.c + ', ' + a.toFixed(2) + ')';
      ctx.fillRect(s.x - rr, s.y - rr, rr * 2, rr * 2);
      ctx.fillRect(s.x - rr * 3, s.y - 0.4 * unit, rr * 6, 0.8 * unit);
      ctx.fillRect(s.x - 0.4 * unit, s.y - rr * 3, 0.8 * unit, rr * 6);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 230,
    setup: setup,
    draw: draw,
  });
})();
