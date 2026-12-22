// The Unread Books Turn Their Pastel Spines on the Golden Angle and the Dust Keeps the Count: a phyllotaxis spiral, read as a library of
// unread books, in pastel colours on a pale background. Phyllotaxis is the arrangement of seeds in a sunflower head or of scales in a
// pine cone: each new seed is placed a fixed turn of about 137.5 degrees, the golden angle, from the one before, a little farther
// from the centre, and the seeds fall into interlocking spirals of 21, 34 and 55 arms without anyone drawing them. Here each seed is
// a book standing on its end with its spine turned outward, so the shelves of an imagined library fan out from the middle in a rose
// of spines. Each book is a pale pastel, sage, rose, butter, powder blue, lilac, peach or mint, chosen by its place in the sequence so
// that coloured arms wind through the pattern. A soft shadow lies under every book, none has been opened, and the golden angle itself
// drifts by a hair, so the whole rose slowly turns and its arms sway.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1919;
  const CYCLE = 280;
  const BOOKS = 2900;
  const GROW_SECONDS = 70; // time for the shelves to fill
  const GOLDEN = 2.399963229728653; // the golden angle in radians
  const PASTELS = [
    [190, 214, 188], [240, 184, 196], [248, 228, 166], [168, 202, 228],
    [208, 190, 232], [248, 200, 170], [176, 224, 208], [244, 238, 226],
  ];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let c = 10;
  let tone = null;
  let back = null;
  let front = null;
  let phase = 0;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const R = Math.hypot(w, h) / 2 * 1.03;
    c = R / Math.sqrt(BOOKS);
    phase = rng.range(0, TAU);
    tone = new Float32Array(BOOKS);
    for (let i = 0; i < BOOKS; i++) tone[i] = rng.range(0.9, 1.06);
    back = Gallery.layer(ctx, function (g) {
      const bg = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      bg.addColorStop(0, '#f8f3ea');
      bg.addColorStop(1, '#ebe2d4');
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (g) {
      const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(120, 100, 110, 0)');
      v.addColorStop(1, 'rgba(120, 100, 110, 0.2)');
      g.fillStyle = v;
      g.fillRect(0, 0, w, h);
      // Dust on everything.
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        g.fillStyle = rng.next() < 0.5 ? 'rgba(255, 255, 255,' + rng.range(0.05, 0.14) + ')' : 'rgba(90, 76, 82,' + rng.range(0.03, 0.08) + ')';
        g.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    const count = Math.min(BOOKS, Math.floor((time / GROW_SECONDS) * BOOKS) + 1);
    // The golden angle drifts by a hair, so the arms of the rose sway; the whole rose also turns slowly.
    const angle = GOLDEN + 0.00022 * Math.sin(time * 0.045 + phase);
    const turn = time * 0.006 + phase;
    const cx = w / 2;
    const cy = h / 2;
    const bw = c * 0.52; // half the width of a spine
    const bl = c * 0.98; // half the height
    const shadow = new Path2D();
    const groups = [];
    for (let g = 0; g < PASTELS.length; g++) groups.push(new Path2D());
    const spines = new Path2D();
    const off = 1.4 * unit;
    for (let i = 0; i < count; i++) {
      const r = c * Math.sqrt(i + 0.5);
      const th = i * angle + turn;
      const x = cx + Math.cos(th) * r;
      const y = cy + Math.sin(th) * r;
      // A new book grows into its place.
      const s = Math.min(1, (count - i) / 18) * (i < 6 ? 0.9 : 1);
      const ca = Math.cos(th) * s;
      const sa = Math.sin(th) * s;
      // The book's long axis runs outward along (ca, sa); its width across it.
      const ax = ca * bl;
      const ay = sa * bl;
      const bx = -sa * bw;
      const by = ca * bw;
      const p = groups[i % PASTELS.length];
      p.moveTo(x - ax - bx, y - ay - by);
      p.lineTo(x + ax - bx, y + ay - by);
      p.lineTo(x + ax + bx, y + ay + by);
      p.lineTo(x - ax + bx, y - ay + by);
      p.closePath();
      shadow.moveTo(x - ax - bx + off, y - ay - by + off * 1.3);
      shadow.lineTo(x + ax - bx + off, y + ay - by + off * 1.3);
      shadow.lineTo(x + ax + bx + off, y + ay + by + off * 1.3);
      shadow.lineTo(x - ax + bx + off, y - ay + by + off * 1.3);
      shadow.closePath();
      // A band near the outer end of the spine, like a gilt title strip.
      spines.moveTo(x + ax * 0.55 - bx * 0.8, y + ay * 0.55 - by * 0.8);
      spines.lineTo(x + ax * 0.55 + bx * 0.8, y + ay * 0.55 + by * 0.8);
      spines.moveTo(x + ax * 0.3 - bx * 0.8, y + ay * 0.3 - by * 0.8);
      spines.lineTo(x + ax * 0.3 + bx * 0.8, y + ay * 0.3 + by * 0.8);
    }
    ctx.fillStyle = 'rgba(110, 92, 100, 0.16)';
    ctx.fill(shadow);
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(0.8, 0.9 * unit);
    for (let g = 0; g < PASTELS.length; g++) {
      const col = PASTELS[g];
      ctx.fillStyle = 'rgb(' + col[0] + ',' + col[1] + ',' + col[2] + ')';
      ctx.fill(groups[g]);
      ctx.strokeStyle = 'rgba(' + Math.round(col[0] * 0.66) + ',' + Math.round(col[1] * 0.62) + ',' + Math.round(col[2] * 0.66) + ',0.7)';
      ctx.stroke(groups[g]);
    }
    ctx.strokeStyle = 'rgba(255, 252, 244, 0.75)';
    ctx.lineWidth = Math.max(0.7, 0.8 * unit);
    ctx.stroke(spines);
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
