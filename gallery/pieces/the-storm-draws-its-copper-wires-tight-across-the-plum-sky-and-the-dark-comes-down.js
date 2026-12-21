// The Storm Draws Its Copper Wires Tight Across the Plum Sky and the Dark Comes Down: moire patterns from two fine
// line grids that rotate slowly against each other, read as a storm gathering, in burgundy and plum with brushed
// copper. A moire pattern is the broad shimmer that appears when two fine, regular patterns are laid over each other
// and one is turned a little: where the lines of the two nearly coincide they merge into wide bands, and where they
// interleave they leave gaps. Here each grating is a field of fine parallel copper lines, brushed so the copper
// warms and cools along its length. They turn slowly in opposite directions, so the angle between them opens from
// almost nothing, when the whole sky is one wide fringe, to several degrees, when the fringes narrow and crowd
// together like the ribs of a cloud front. Over the cycle a plum and burgundy darkness settles from the top of the
// window and deepens, so the copper brightens against it, as the light does before a storm.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 8484;
  const SPACING_A = 5.2;
  const SPACING_B = 5.2;
  const CYCLE = 220;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let reach = 1;
  let ground = null;
  let sheetA = null;
  let sheetB = null;
  let storm = null;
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

  // A square sheet of parallel lines along x, brushed with a copper gradient along their length.
  function makeSheet(ctx, spacing, tint) {
    const dpr = ctx.canvas.width / w;
    const side = Math.ceil(reach * 2);
    const sheet = document.createElement('canvas');
    sheet.width = Math.ceil(side * dpr);
    sheet.height = Math.ceil(side * dpr);
    const c = sheet.getContext('2d');
    c.scale(dpr, dpr);
    const g = c.createLinearGradient(0, 0, side, 0);
    g.addColorStop(0, 'rgba(150, 70, 56, ' + tint + ')');
    g.addColorStop(0.35, 'rgba(226, 150, 96, ' + tint + ')');
    g.addColorStop(0.65, 'rgba(176, 98, 62, ' + tint + ')');
    g.addColorStop(1, 'rgba(232, 168, 110, ' + tint + ')');
    c.strokeStyle = g;
    c.lineWidth = Math.max(1.8, 2.5 * unit);
    const p = new Path2D();
    for (let y = 0.5; y < side; y += spacing * unit) {
      p.moveTo(0, y);
      p.lineTo(side, y);
    }
    c.stroke(p);
    return sheet;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    reach = Math.hypot(w, h) / 2 + 20;
    phase = rng.range(0, TAU);
    sheetA = makeSheet(ctx, SPACING_A, 0.52);
    sheetB = makeSheet(ctx, SPACING_B * 1.02, 0.52);
    ground = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, w * 0.3, h);
      g.addColorStop(0, '#2a0d1c');
      g.addColorStop(0.55, '#3a1230');
      g.addColorStop(1, '#1b0a14');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    storm = layer(ctx, function (c) {
      // Cloud darkness: plum-black from the top and the corners, left clear in the lower middle.
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(10, 3, 9, 0.95)');
      g.addColorStop(0.55, 'rgba(24, 6, 20, 0.35)');
      g.addColorStop(1, 'rgba(60, 14, 36, 0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const r = c.createRadialGradient(w / 2, h * 0.75, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      r.addColorStop(0, 'rgba(8, 2, 6, 0)');
      r.addColorStop(1, 'rgba(8, 2, 6, 0.7)');
      c.fillStyle = r;
      c.fillRect(0, 0, w, h);
    });
  }

  function draw(ctx, size, dt, time) {
    const k = Math.min(1, time / (CYCLE - 30));
    const ease = k * k * (3 - 2 * k);
    // The gratings turn in opposite directions; the angle between them opens as the storm closes in.
    const open = 0.03 + 0.09 * ease;
    const mid = 0.35 + 0.05 * Math.sin(time * 0.01 + phase);
    const angleA = mid - open / 2;
    const angleB = mid + open / 2;

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(ground, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    const list = [[sheetA, angleA], [sheetB, angleB]];
    for (let i = 0; i < 2; i++) {
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate(list[i][1]);
      ctx.drawImage(list[i][0], -reach, -reach, reach * 2, reach * 2);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.45 + 0.55 * ease;
    ctx.drawImage(storm, 0, 0, size.width, size.height);
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
