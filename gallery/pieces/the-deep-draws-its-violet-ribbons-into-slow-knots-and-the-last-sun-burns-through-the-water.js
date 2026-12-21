// The Deep Draws Its Violet Ribbons into Slow Knots and the Last Sun Burns Through the Water: Lissajous curves with drifting phases,
// read as the deep ocean, in a sunset gradient from violet to orange. A Lissajous curve is the path of a point that swings
// left and right at one steady rate while it swings up and down at another, so that the pair of rates, such as three to four,
// decides how many loops the path makes before it closes. Its shape also depends on the phase, how far through its own
// swing each motion is when the drawing starts. Here sixty curves are laid one on top of the other, each with its phase a
// little different from the last, so together they sweep out a ribbon that twists into knots, and all the phases drift slowly,
// so the knots turn and loosen and tighten again. The curves are coloured along a sunset from violet at one end of the ribbon
// to orange at the other, drawn as thin additive lines of light on near-black water, and a few specks of marine snow sink slowly.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 3535;
  const CURVES = 60;
  const POINTS = 480;
  const SNOW = 60;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);
  const TABLE = Gallery.paletteTable(Gallery.palettes.sunset, 64);

  // Pairs of swing rates; the seed picks one for the great ribbon and another for the smaller one inside it.
  const PAIRS = [[3, 4], [5, 4], [2, 3], [5, 6], [3, 5]];

  let w = 0;
  let h = 0;
  let unit = 1;
  let backdrop = null;
  let snow = [];
  let big = null;
  let small = null;

  function family(pair, scale, spreadX, spreadY, driftX, driftY, p0x, p0y) {
    return { a: pair[0], b: pair[1], scale: scale, spreadX: spreadX, spreadY: spreadY, driftX: driftX, driftY: driftY, p0x: p0x, p0y: p0y };
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const i1 = Math.floor(rng.next() * PAIRS.length);
    let i2 = Math.floor(rng.next() * PAIRS.length);
    if (i2 === i1) i2 = (i2 + 2) % PAIRS.length;
    big = family(PAIRS[i1], 1, rng.range(0.035, 0.06), rng.range(0.05, 0.09), rng.range(0.03, 0.055), rng.range(0.02, 0.04), rng.range(0, TAU), rng.range(0, TAU));
    small = family(PAIRS[i2], 0.56, rng.range(0.045, 0.07), rng.range(0.04, 0.08), -rng.range(0.025, 0.045), rng.range(0.025, 0.045), rng.range(0, TAU), rng.range(0, TAU));
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#050a1c');
      g.addColorStop(0.55, '#030716');
      g.addColorStop(1, '#02040c');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // A faint violet glow high up, where the last light reaches.
      const r = c.createRadialGradient(w * 0.5, h * -0.1, 0, w * 0.5, h * -0.1, h * 0.9);
      r.addColorStop(0, 'rgba(70, 40, 130, 0.22)');
      r.addColorStop(1, 'rgba(70, 40, 130, 0)');
      c.fillStyle = r;
      c.fillRect(0, 0, w, h);
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 4, 0)');
      v.addColorStop(1, 'rgba(0, 0, 4, 0.5)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    snow = [];
    for (let k = 0; k < SNOW; k++) snow.push({ x: rng.range(0, w), y: rng.range(0, h), v: rng.range(3, 9), s: rng.range(0.5, 1.3), ph: rng.range(0, TAU) });
  }

  function ribbon(ctx, fam, time, reverse, alpha) {
    const ax = w * 0.43 * fam.scale;
    const ay = h * 0.41 * fam.scale;
    const cx = w / 2;
    const cy = h / 2;
    ctx.lineWidth = 1.05 * unit;
    for (let k = 0; k < CURVES; k++) {
      const f = k / (CURVES - 1);
      // Each curve is a little further along in phase than the one before, and all the phases drift with time.
      const phx = fam.p0x + time * fam.driftX + k * fam.spreadX;
      const phy = fam.p0y + time * fam.driftY + k * fam.spreadY;
      const shrink = 1 - 0.1 * f;
      const path = new Path2D();
      for (let i = 0; i <= POINTS; i++) {
        const t = (i / POINTS) * TAU;
        const x = cx + ax * shrink * Math.sin(fam.a * t + phx);
        const y = cy + ay * shrink * Math.sin(fam.b * t + phy);
        if (i === 0) path.moveTo(x, y); else path.lineTo(x, y);
      }
      const c = TABLE[Math.round((reverse ? 1 - f : f) * (TABLE.length - 1))];
      ctx.strokeStyle = 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + alpha + ')';
      ctx.stroke(path);
    }
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    ribbon(ctx, big, time, false, 0.42);
    ribbon(ctx, small, time, true, 0.5);
    ctx.globalCompositeOperation = 'source-over';
    // Marine snow.
    const stepT = Math.min(dt, 0.05);
    ctx.fillStyle = 'rgba(200, 190, 230, 0.35)';
    ctx.beginPath();
    for (let k = 0; k < snow.length; k++) {
      const s = snow[k];
      s.y += s.v * stepT * unit;
      s.x += Math.sin(time * 0.25 + s.ph) * 2.5 * stepT * unit;
      if (s.y > h + 4) { s.y = -4; s.x = rng.range(0, w); }
      ctx.moveTo(s.x + s.s * unit, s.y);
      ctx.arc(s.x, s.y, s.s * unit, 0, TAU);
    }
    ctx.fill();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
