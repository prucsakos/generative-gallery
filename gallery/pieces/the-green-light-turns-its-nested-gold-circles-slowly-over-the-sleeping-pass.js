// The Green Light Turns Its Nested Gold Circles Slowly Over the Sleeping Hills: a spirograph of nested rotating circles, read as the
// northern lights, in muted greens and gold. A spirograph curve is what a point traces when it sits on a circle that turns on a circle
// that turns on a circle: each circle adds its own turning to the last, so a few simple rotations make one looping, symmetrical
// line. Here three nested circles carry the point, and the whole curve is stretched to fill the window. Twenty-four copies of it are drawn
// together, each with the middle circle turned a hair further than the one before, so they fan out into a drifting sheet with
// folded edges, like a curtain of aurora. Every circle turns at its own slow speed, so the sheet changes shape without ever
// repeating. The sheet is muted gold at the top and green below, drawn as a faint wide glow under a fine bright line, over a night
// sky with a few stars and a low line of dark hills.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1919;
  const COPIES = 24;
  const POINTS = 260;
  const CYCLE = 260;
  // How many turns each circle makes for one turn of the curve, and how big it is.
  const TURNS = [1, 6, -11];
  const RADII = [0.5, 0.3, 0.2];
  const SPEEDS = [0.021, -0.034, 0.047]; // radians a second each circle's phase drifts

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let backdrop = null;
  let hills = null;
  let sweep = null;
  let phase = [0, 0, 0];
  let cosT = null;
  let sinT = null;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    phase = [rng.range(0, TAU), rng.range(0, TAU), rng.range(0, TAU)];
    sweep = [0, 0, 0];
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#050a0c');
      g.addColorStop(0.7, '#0a1614');
      g.addColorStop(1, '#101e1a');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 110; i++) {
        c.fillStyle = 'rgba(220, 230, 220,' + rng.range(0.08, 0.5) + ')';
        const s = rng.range(0.5, 1.3) * unit;
        c.fillRect(rng.next() * w, rng.next() * h * 0.75, s, s);
      }
    });
    hills = Gallery.layer(ctx, function (c) {
      const ph = rng.range(0, TAU);
      c.fillStyle = '#030605';
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w; x += 4) c.lineTo(x, h * (0.9 - 0.035 * Math.sin(x / w * 4.5 + ph) - 0.02 * Math.sin(x / w * 13 + ph * 2)));
      c.lineTo(w, h);
      c.closePath();
      c.fill();
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
    cosT = new Float32Array(POINTS + 1);
    sinT = new Float32Array(POINTS + 1);
    for (let i = 0; i <= POINTS; i++) { cosT[i] = 0; sinT[i] = 0; }
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);

    const total = RADII[0] + RADII[1] + RADII[2];
    const sx = (w * 0.47) / total;
    const sy = (h * 0.4) / total;
    const cx = w / 2;
    const cy = h * 0.46;
    const p = new Path2D();
    const fade = 1 - 0.0;
    for (let j = 0; j < COPIES; j++) {
      const off = (j / COPIES - 0.5) * 0.7; // the middle circle turned a hair further for each copy
      const a0 = phase[0] + SPEEDS[0] * time;
      const a1 = phase[1] + SPEEDS[1] * time + off;
      const a2 = phase[2] + SPEEDS[2] * time + off * 0.4;
      for (let i = 0; i <= POINTS; i++) {
        const th = (i / POINTS) * TAU;
        const x = RADII[0] * Math.cos(TURNS[0] * th + a0) + RADII[1] * Math.cos(TURNS[1] * th + a1) + RADII[2] * Math.cos(TURNS[2] * th + a2);
        const y = RADII[0] * Math.sin(TURNS[0] * th + a0) + RADII[1] * Math.sin(TURNS[1] * th + a1) + RADII[2] * Math.sin(TURNS[2] * th + a2);
        if (i === 0) p.moveTo(cx + x * sx, cy + y * sy);
        else p.lineTo(cx + x * sx, cy + y * sy);
      }
    }
    const g = ctx.createLinearGradient(0, cy - sy * total, 0, cy + sy * total);
    g.addColorStop(0, 'rgba(214, 182, 96,' + fade + ')');
    g.addColorStop(0.45, 'rgba(120, 178, 118,' + fade + ')');
    g.addColorStop(1, 'rgba(52, 118, 92,' + fade + ')');
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = g;
    ctx.globalAlpha = 0.08;
    ctx.lineWidth = 6 * unit;
    ctx.stroke(p);
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = Math.max(0.8, 1 * unit);
    ctx.stroke(p);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(hills, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
