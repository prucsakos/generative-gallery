// The Dying Fire Fans Its Teal Spokes Across the Silver Lines and the Dark Closes In: moire patterns from two fine line grids that
// rotate slowly against each other, read as embers in a dying fire, in charcoal with teal and pale silver. A moire pattern is the
// broad shimmer that appears when two fine, regular patterns are laid over each other and one is turned a little: where the
// lines of the two nearly coincide they merge into wide bands, and where they cross at a steep angle they only make a close
// hatching. Here one grid is a fan of fine teal spokes rising from the bed of the fire at the foot of the window, and turning
// slowly, and the other is a field of fine pale silver vertical lines, tilting slowly the other way. Where the spokes run
// almost along the silver lines, straight up the middle, the two merge into a tall, curving plume of light, like flame, that
// sways as the angle between them changes, and to either side they only hatch. Over the piece the light dies: the lines dim,
// the glow at the foot fades, and the dark closes in from the corners, until only a few pale sparks still rise.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 4545;
  const SPOKES = 320;
  const SPACING = 4.8; // distance between the silver lines, in pixels at the base size
  const CYCLE = 210;
  const SPARKS = 46;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let reach = 1;
  let ground = null;
  let sheet = null;
  let glow = null;
  let dark = null;
  let phase = 0;
  let sparks = [];
  let bedX = 0;
  let bedY = 0;
  let spokeReach = 1;

  // A square sheet of fine vertical silver lines, drawn once and turned each frame.
  function makeSheet(ctx) {
    const dpr = ctx.canvas.width / w;
    const side = Math.ceil(reach * 2);
    const c0 = document.createElement('canvas');
    c0.width = Math.ceil(side * dpr);
    c0.height = Math.ceil(side * dpr);
    const c = c0.getContext('2d');
    c.scale(dpr, dpr);
    c.strokeStyle = 'rgba(214, 226, 232, 0.27)';
    c.lineWidth = Math.max(1.2, 1.6 * unit);
    const p = new Path2D();
    for (let x = 0.5; x < side; x += SPACING * unit) {
      p.moveTo(x, 0);
      p.lineTo(x, side);
    }
    c.stroke(p);
    return c0;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    reach = Math.hypot(w, h) / 2 + 20;
    phase = rng.range(0, TAU);
    bedX = w * (0.5 + rng.range(-0.04, 0.04));
    bedY = h * 1.1;
    spokeReach = Math.hypot(Math.max(bedX, w - bedX), bedY) + 20;
    sheet = makeSheet(ctx);
    ground = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0a0e11');
      g.addColorStop(0.7, '#10161a');
      g.addColorStop(1, '#162026');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    glow = Gallery.layer(ctx, function (c) {
      // The bed of the fire: a cold teal glow low in the window.
      const r = c.createRadialGradient(bedX, h * 1.02, 0, bedX, h * 1.02, Math.max(w, h) * 0.62);
      r.addColorStop(0, 'rgba(60, 170, 180, 0.3)');
      r.addColorStop(0.4, 'rgba(30, 100, 112, 0.14)');
      r.addColorStop(1, 'rgba(20, 60, 70, 0)');
      c.fillStyle = r;
      c.fillRect(0, 0, w, h);
    });
    dark = Gallery.layer(ctx, function (c) {
      // The dark that closes in from the top and the corners.
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(2, 4, 6, 0.95)');
      g.addColorStop(0.6, 'rgba(4, 8, 10, 0.4)');
      g.addColorStop(1, 'rgba(6, 12, 14, 0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const v = c.createRadialGradient(w / 2, h * 0.7, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(2, 4, 6, 0)');
      v.addColorStop(1, 'rgba(2, 4, 6, 0.75)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    sparks = [];
    for (let k = 0; k < SPARKS; k++) sparks.push({ x: bedX + rng.range(-0.18, 0.18) * w, y: rng.range(0.2, 1.05) * h, v: rng.range(10, 30), s: rng.range(0.6, 1.5), ph: rng.range(0, TAU) });
  }

  function draw(ctx, size, dt, time) {
    const k = Math.min(1, time / (CYCLE - 30));
    const ease = k * k * (3 - 2 * k);
    const heat = 1 - 0.82 * ease; // the light dies over the piece

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(ground, 0, 0, size.width, size.height);
    ctx.globalAlpha = 0.25 + 0.75 * heat;
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(glow, 0, 0, size.width, size.height);

    // The silver lines tilt slowly, to and fro, and drift a little.
    const tilt = 0.075 * Math.sin(time * 0.045 + phase) + 0.01 * Math.sin(time * 0.013 + phase * 2);
    ctx.globalAlpha = 0.35 + 0.65 * heat;
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(tilt);
    ctx.drawImage(sheet, -reach, -reach, reach * 2, reach * 2);
    ctx.restore();

    // The fan of teal spokes, turning slowly the other way. Only the spokes that point up into the window are drawn.
    const turn = -0.05 * Math.sin(time * 0.045 + phase + 0.9) - 0.0016 * time;
    const span = Math.PI * 0.62; // half the angle of the fan, either side of straight up
    const inner = h * 0.1;
    const p = new Path2D();
    for (let i = 0; i < SPOKES; i++) {
      const a = -Math.PI / 2 + turn + ((i / (SPOKES - 1)) * 2 - 1) * span;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      p.moveTo(bedX + ca * inner, bedY + sa * inner);
      p.lineTo(bedX + ca * spokeReach, bedY + sa * spokeReach);
    }
    ctx.lineWidth = Math.max(1.2, 1.5 * unit);
    ctx.strokeStyle = 'rgba(52, 164, 176, ' + (0.34).toFixed(2) + ')';
    ctx.globalAlpha = 0.35 + 0.65 * heat;
    ctx.stroke(p);

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.35 + 0.65 * ease;
    ctx.drawImage(dark, 0, 0, size.width, size.height);

    // Sparks rising from the bed, fewer and fainter as the fire dies.
    const stepT = Math.min(dt, 0.05);
    ctx.fillStyle = 'rgb(222, 234, 238)';
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      s.y -= s.v * stepT * unit;
      s.x += Math.sin(time * 0.5 + s.ph) * 6 * stepT * unit;
      if (s.y < -4) { s.y = h * rng.range(0.96, 1.04); s.x = bedX + rng.range(-0.2, 0.2) * w; }
      const lifeShare = i / sparks.length;
      const a = Math.max(0, Math.min(1, s.y / h)) * 0.8 * heat * (lifeShare < heat ? 1 : 0);
      if (a < 0.03) continue;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.s * unit, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
