// The Golden Angle Sends Its Ivory Flock South Across the Indigo Night: a phyllotaxis spiral, read as
// migrating birds, in ivory lines on deep indigo. Phyllotaxis is the way a sunflower packs its seeds: seed n
// sits at a distance proportional to the square root of n from the centre, and at n times the golden angle,
// about 137.5 degrees, round it. The seeds fall into two families of curving rows, 21 turning one way and 34
// the other. Here every seed is a bird, drawn as a small ivory chevron, and every bird points the same
// way, south-east, as a flock does on migration, while the whole spiral turns slowly about its centre, so the
// birds keep their heading and the curving rows of the pattern sweep past them. The birds beat their
// wings in a wave that runs along the seeds' numbering, so the beat travels round the spiral arms as a slow ripple.
// The flock unfurls from the middle outward, a bird at a time, until it fills the window, and its centre
// drifts gently, as if the flock were carried south.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // the golden angle, in radians
  const DEFAULT_SEED = 5995;
  const BIRDS = 2700;
  const UNFURL = 55; // birds placed each second
  const HEADING = 0.62; // radians, south-east: where every bird points
  const IVORY = '244, 236, 214';
  const ALPHA = [0.3, 0.5, 0.74, 0.96];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);
  // The seed sets the flock's heading a little either side of south-east, where its spiral starts, and where its centre drifts from.
  const HEAD = HEADING + rng.range(-0.22, 0.22);
  const SPIN = rng.range(0, TAU);
  const DRIFT = rng.range(0, TAU);

  let w = 0;
  let h = 0;
  let unit = 1;
  let spacing = 1;
  let radius = 1;
  let bg = null;
  let veil = null;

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
    // The outermost bird lies out past the corners, so the flock fills the window.
    radius = Math.hypot(w, h) * 0.56;
    spacing = radius / Math.sqrt(BIRDS);
    bg = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#171049');
      g.addColorStop(1, '#080530');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    veil = layer(ctx, function (c) {
      const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      g.addColorStop(0, 'rgba(0, 0, 0, 0)');
      g.addColorStop(1, 'rgba(3, 2, 20, 0.7)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);

    // The flock's centre drifts, and the spiral turns slowly about it.
    const cx = w / 2 + Math.sin(time * 0.05 + DRIFT) * w * 0.06 + time * 0.0;
    const cy = h / 2 + Math.sin(time * 0.037 + 1.0) * h * 0.05;
    const turn = time * 0.022 + SPIN;
    const placed = Math.min(BIRDS, Math.floor(time * UNFURL) + 20);

    const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    const margin = 24 * unit;
    for (let n = 0; n < placed; n++) {
      const r = spacing * Math.sqrt(n + 0.5);
      const a = n * GOLDEN + turn;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (x < -margin || x > w + margin || y < -margin || y > h + margin) continue;

      // The wing beat: a wave along the seeds' numbering, which runs round the spiral arms.
      const phase = time * 2.3 - n * 0.21;
      const beat = Math.sin(phase);
      let level = Math.min(3, Math.floor((beat + 1) * 1.99));
      if (placed - n < 70) level = Math.min(level, 0); // the newest birds are faint
      // Heading: south-east, with a slow sway across the flock.
      const head = HEAD + 0.16 * Math.sin(a + time * 0.12);
      // Wing length grows a little toward the edge of the flock, as nearer birds do.
      const s = spacing * (0.62 + 0.5 * (r / radius)) * 0.9;
      const spread = 0.62 + 0.42 * beat; // the angle of each wing back from the body
      const back = head + Math.PI;
      const p = paths[level];
      p.moveTo(x + Math.cos(back + spread) * s, y + Math.sin(back + spread) * s);
      p.lineTo(x, y);
      p.lineTo(x + Math.cos(back - spread) * s, y + Math.sin(back - spread) * s);
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let level = 0; level < 4; level++) {
      ctx.strokeStyle = 'rgba(' + IVORY + ',' + ALPHA[level] + ')';
      ctx.lineWidth = Math.max(0.8, (0.9 + 0.25 * level) * unit);
      ctx.stroke(paths[level]);
    }
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 200,
    setup: setup,
    draw: draw,
  });
})();
