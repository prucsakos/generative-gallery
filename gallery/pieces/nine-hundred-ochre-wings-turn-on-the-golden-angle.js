// Nine Hundred Ochre Wings Turn on the Golden Angle: a phyllotaxis spiral, read as migrating birds, in warm
// earth tones. Phyllotaxis places each new point a golden angle of about 137.5 degrees round from the
// last and a little farther out, the way seeds are set in a sunflower, so the points fall into
// interlocking spirals. Here every point is a small bird, drawn as two wings meeting at a point, and
// every bird flies the same way, to the north and east. The birds join the spiral one after another from
// the centre outward until nine hundred fill the window. A slow ripple of wingbeat and heading passes
// along the spiral from one bird to the next, so the whole flock seems to breathe and bank together,
// and the spiral itself turns very slowly. The birds shade from pale sand at the middle through ochre and
// terracotta to deep umber at the rim, on a dark warm ground. When the flock is complete the piece fades
// and the birds gather again.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 4612;
  const GROUND_TOP = '#160e09';
  const GROUND_BOTTOM = '#2a1c11';
  const EARTH = ['#f0dcb4', '#e2b66c', '#c97c3c', '#a2492a', '#6e2e1e']; // sand, ochre, terracotta, sienna, umber
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
  const BIRDS = 900;
  const APPEAR_RATE = 12; // birds joining per second
  const FADE = 3; // seconds a bird takes to fade in
  const HEADING = -0.62; // the way every bird flies, in radians: north and a little east
  const BANK = 0.38; // how far the ripple turns a bird from its heading, in radians
  const FLAP = 0.42; // how far the wings swing either side of their rest, in radians
  const RIPPLE_SPEED = 0.7; // radians per second the ripple travels along the spiral
  const RIPPLE_LENGTH = 0.045; // radians of ripple per bird along the spiral
  const SPIN = 0.008; // radians per second the whole spiral turns
  const HOLD = 22; // seconds the full flock rests before it fades and starts again

  // Add ?seed=<number> to the URL for a different starting turn of the spiral.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const start = Gallery.createRandom(seed).range(0, TAU);

  let spacing = 1;
  let endTime = 1;
  let now = 0;
  const batches = EARTH.map(function () {
    return [];
  });

  function setup(ctx, size) {
    const reach = Math.hypot(size.width, size.height) * 0.52;
    spacing = reach / Math.sqrt(BIRDS);
    endTime = BIRDS / APPEAR_RATE + FADE + HOLD;
  }

  function draw(ctx, size, dt, time) {
    now = time;
    Gallery.fillLinearSky(ctx, size, GROUND_TOP, GROUND_BOTTOM);

    const cx = size.width / 2;
    const cy = size.height / 2;
    const turn = start + SPIN * time;
    const wing = spacing * 0.62; // a wing's length
    const visible = Math.min(BIRDS, Math.floor(time * APPEAR_RATE) + 1);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Sort the birds into one list per colour, so each colour is stroked once.
    for (const b of batches) b.length = 0;
    for (let i = 0; i < visible; i++) {
      const born = i / APPEAR_RATE;
      const fade = Math.min(1, (time - born) / FADE);
      if (fade <= 0) continue;
      const dist = spacing * Math.sqrt(i + 0.5);
      const a = i * GOLDEN_ANGLE + turn;
      const x = cx + Math.cos(a) * dist;
      const y = cy + Math.sin(a) * dist;
      const wave = time * RIPPLE_SPEED - i * RIPPLE_LENGTH;
      const heading = HEADING + BANK * Math.sin(wave);
      const spread = 0.55 + FLAP * Math.sin(wave * 2.2);
      const tone = Math.min(1, dist / (spacing * Math.sqrt(BIRDS)));
      const band = Math.min(EARTH.length - 1, Math.floor(tone * EARTH.length));
      batches[band].push(x, y, heading, spread, fade);
    }

    for (let c = 0; c < EARTH.length; c++) {
      const list = batches[c];
      ctx.strokeStyle = EARTH[c];
      ctx.lineWidth = Math.max(1.2, spacing * 0.13);
      // Birds fade in, so draw them in two passes of strength: new ones lighter, settled ones full.
      for (let pass = 0; pass < 2; pass++) {
        ctx.globalAlpha = pass === 0 ? 0.45 : 0.95;
        ctx.beginPath();
        for (let k = 0; k < list.length; k += 5) {
          const settled = list[k + 4] >= 1;
          if ((pass === 1) !== settled) continue;
          const bx = list[k];
          const by = list[k + 1];
          const h = list[k + 2];
          const s = list[k + 3];
          // Two wings trail behind the tip, one either side of the heading.
          ctx.moveTo(bx + Math.cos(h + Math.PI - s) * wing, by + Math.sin(h + Math.PI - s) * wing);
          ctx.lineTo(bx, by);
          ctx.lineTo(bx + Math.cos(h + Math.PI + s) * wing, by + Math.sin(h + Math.PI + s) * wing);
        }
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    done: function () {
      return now >= endTime;
    },
    setup: setup,
    draw: draw,
  });
})();
