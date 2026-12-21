// The Silk Scarf Lifts Its Violet Seeds on the Slow Air and the Folds Catch the Last Orange: a phyllotaxis spiral, read as a silk scarf in
// slow air, in a sunset gradient from violet to orange. Phyllotaxis is the arrangement of seeds in a sunflower head and scales in a pine
// cone: each new seed is set a fixed angle round from the last, the golden angle of about 137.5 degrees, and a little further from
// the centre, and the result is a packing so even that it shows both clockwise and anticlockwise spirals at once. Here forty-five
// hundred seeds fill the window as small discs, coloured from violet at the centre to orange at the rim. The whole sheet is then moved
// by two slow waves that pass through it in different directions, as a scarf is moved by the air: the seeds ride up and down the
// folds, the folds that face the light catch pale rose highlights and those that turn away fall into shadow, and the golden angle
// itself breathes by a few thousandths of a degree, so the spirals slowly slip into one another and back.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));
  const DEFAULT_SEED = 5858;
  const N = 4500;
  const CYCLE = 260;
  const BUCKETS = 14;
  const TABLE = Gallery.paletteTable(Gallery.palettes.sunset, BUCKETS);

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let c = 8;
  let cx = 0;
  let cy = 0;
  let backdrop = null;
  let front = null;
  let phase = [0, 0, 0, 0];
  let bucket = null;
  let radii = null;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    cx = w / 2;
    cy = h / 2;
    const R = Math.hypot(w, h) * 0.53;
    c = R / Math.sqrt(N);
    phase = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)];
    bucket = new Uint8Array(N);
    radii = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const t = Math.sqrt(i / N);
      radii[i] = c * Math.sqrt(i);
      bucket[i] = Math.min(BUCKETS - 1, Math.floor(t * BUCKETS));
    }
    backdrop = Gallery.layer(ctx, function (g) {
      const l = g.createLinearGradient(0, 0, w, h);
      l.addColorStop(0, '#150b2a');
      l.addColorStop(1, '#25102a');
      g.fillStyle = l;
      g.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (g) {
      const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.38, w / 2, h / 2, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(8, 2, 18, 0)');
      v.addColorStop(1, 'rgba(8, 2, 18, 0.6)');
      g.fillStyle = v;
      g.fillRect(0, 0, w, h);
    });
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);

    const angle = GOLDEN + 0.0006 * Math.sin(time * 0.045 + phase[3]);
    const A = Math.min(w, h) * 0.07;
    const k1 = 0.0055 / unit;
    const k2 = 0.0048 / unit;
    const paths = [];
    for (let b = 0; b < BUCKETS; b++) paths.push(new Path2D());
    const lit = new Path2D();
    const shade = new Path2D();
    const spin = time * 0.012;
    for (let i = 1; i < N; i++) {
      const r = radii[i];
      const a = i * angle + spin;
      const bx = cx + Math.cos(a) * r;
      const by = cy + Math.sin(a) * r;
      // Two slow waves pass through the sheet, one folding it across and one along.
      const u = by * k1 + time * 0.2 + 1.4 * Math.sin(bx * k2 - time * 0.12 + phase[0]) + phase[1];
      const v = bx * k2 - time * 0.16 + 1.2 * Math.sin(by * k1 + time * 0.1 + phase[2]);
      const x = bx + A * Math.sin(u);
      const y = by + A * 0.75 * Math.sin(v);
      if (x < -12 || y < -12 || x > w + 12 || y > h + 12) continue;
      const fold = Math.cos(u) * 0.8 + Math.cos(v) * 0.5; // how the cloth faces the light here, about -1.3 to 1.3
      const rad = c * (0.5 + 0.06 * fold) * 1.0;
      const p = paths[bucket[i]];
      p.moveTo(x + rad, y);
      p.arc(x, y, rad, 0, TAU);
      if (fold > 0.55) { lit.moveTo(x + rad * 0.55, y); lit.arc(x, y, rad * 0.55, 0, TAU); }
      else if (fold < -0.5) { shade.moveTo(x + rad, y); shade.arc(x, y, rad, 0, TAU); }
    }
    for (let b = 0; b < BUCKETS; b++) {
      const col = TABLE[b];
      ctx.fillStyle = 'rgb(' + col[0] + ',' + col[1] + ',' + col[2] + ')';
      ctx.fill(paths[b]);
    }
    ctx.fillStyle = 'rgba(6, 0, 14, 0.38)';
    ctx.fill(shade);
    ctx.fillStyle = 'rgba(255, 214, 214, 0.5)';
    ctx.fill(lit);
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
