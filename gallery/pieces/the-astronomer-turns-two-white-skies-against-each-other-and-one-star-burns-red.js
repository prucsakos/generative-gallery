// The Astronomer Turns Two White Skies Against Each Other and One Star Burns Red: moire patterns from two
// fine line grids that rotate slowly against each other, read as an old star chart, in black, white and a
// single red. A moire pattern is the broad, slow fringe that appears where two fine patterns of lines lie
// over one another and do not quite match. Here two grids of white hairlines, ruled 5 px apart, lie over the
// whole window. One turns slowly one way and the other the other way, so the angle between them swells and
// shrinks, and the fringes between them widen into long bands and tighten again, as the fringe spacing is
// the line spacing over twice the sine of half that angle. A chart disc is cut out of the middle: inside
// it the lines burn brighter, and round it run a degree scale of 360 ticks, a ring of constellations drawn as
// dots and thin joins, and an ecliptic ellipse. The ecliptic and one star on it are the only red.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 7007;
  const SPACING = 5; // distance between neighbouring lines of a grid, in px
  const STARS = 150;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let reach = 0;
  let cx = 0;
  let cy = 0;
  let radius = 0;
  let backdrop = null;
  let stars = [];
  let joins = [];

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
    reach = Math.hypot(w, h) / 2 + 4;
    cx = w / 2;
    cy = h / 2;
    radius = Math.min(w, h) * 0.4;

    // Stars lie inside the disc; near neighbours are joined, so they read as constellations.
    stars = [];
    for (let i = 0; i < STARS; i++) {
      const a = rng.range(0, TAU);
      const r = Math.sqrt(rng.next()) * radius * 0.94;
      stars.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, s: rng.range(0.8, 2.6) * unit, big: rng.next() < 0.12 });
    }
    joins = [];
    for (let i = 0; i < STARS; i++) {
      if (!stars[i].big) continue;
      let best = -1;
      let bestD = 1e9;
      for (let j = 0; j < STARS; j++) {
        if (j === i) continue;
        const d = Math.hypot(stars[i].x - stars[j].x, stars[i].y - stars[j].y);
        if (d < bestD && d > 14 * unit) {
          bestD = d;
          best = j;
        }
      }
      if (best >= 0 && bestD < radius * 0.3) joins.push([i, best]);
    }

    backdrop = layer(ctx, function (c) {
      c.fillStyle = '#030303';
      c.fillRect(0, 0, w, h);
      const v = c.createRadialGradient(cx, cy, radius * 0.9, cx, cy, Math.hypot(w, h) * 0.6);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.65)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  // One grid of parallel hairlines, turned by an angle about the centre of the chart.
  function grid(ctx, angle, rgba, width) {
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    ctx.beginPath();
    for (let o = -reach; o <= reach; o += SPACING * unit) {
      // The line runs along (ca, sa) and sits o from the centre along the normal.
      const px = cx - sa * o;
      const py = cy + ca * o;
      ctx.moveTo(px - ca * reach, py - sa * reach);
      ctx.lineTo(px + ca * reach, py + sa * reach);
    }
    ctx.strokeStyle = rgba;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);

    // The two grids turn in opposite directions; the angle between them swells and shrinks slowly.
    const spread = 0.05 + 0.1 * (0.5 - 0.5 * Math.cos(time * 0.035));
    const mean = time * 0.006;
    const aA = mean + spread / 2;
    const aB = mean - spread / 2;
    const lw = Math.max(0.55, 0.7 * unit);

    ctx.globalCompositeOperation = 'lighter';
    // Over the whole window the grids are dim.
    grid(ctx, aA, 'rgba(255, 255, 255, 0.13)', lw);
    grid(ctx, aB, 'rgba(255, 255, 255, 0.13)', lw);
    // Inside the chart disc they burn brighter.
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TAU);
    ctx.clip();
    grid(ctx, aA, 'rgba(255, 255, 255, 0.34)', lw);
    grid(ctx, aB, 'rgba(255, 255, 255, 0.34)', lw);
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';

    // The disc is kept clear of the dim outer lines by a dark ring that carries the degree scale.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = Math.max(1, 1.3 * unit);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TAU);
    ctx.stroke();
    ctx.lineWidth = Math.max(0.8, 0.9 * unit);
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 18 * unit, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    for (let k = 0; k < 360; k++) {
      const a = (k / 360) * TAU;
      const len = k % 10 === 0 ? 18 * unit : k % 5 === 0 ? 12 * unit : 6 * unit;
      ctx.moveTo(cx + Math.cos(a) * (radius + 18 * unit), cy + Math.sin(a) * (radius + 18 * unit));
      ctx.lineTo(cx + Math.cos(a) * (radius + 18 * unit - len), cy + Math.sin(a) * (radius + 18 * unit - len));
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.stroke();

    // The constellations: thin joins, then the stars, the large ones with a small cross.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = Math.max(0.8, 0.9 * unit);
    ctx.beginPath();
    for (let k = 0; k < joins.length; k++) {
      const p = stars[joins[k][0]];
      const q = stars[joins[k][1]];
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const tw = 0.75 + 0.25 * Math.sin(time * 0.8 + i * 1.7);
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.9 * tw).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.s, 0, TAU);
      ctx.fill();
      if (s.big) {
        ctx.beginPath();
        ctx.moveTo(s.x - s.s * 3.6, s.y);
        ctx.lineTo(s.x + s.s * 3.6, s.y);
        ctx.moveTo(s.x, s.y - s.s * 3.6);
        ctx.lineTo(s.x, s.y + s.s * 3.6);
        ctx.stroke();
      }
    }

    // The ecliptic, tilted and breathing a little, in red, with one red star travelling along it.
    const tilt = -0.42 + 0.03 * Math.sin(time * 0.05);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    ctx.strokeStyle = 'rgba(224, 24, 32, 0.9)';
    ctx.lineWidth = Math.max(1.2, 1.6 * unit);
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 0.97, radius * 0.3, 0, 0, TAU);
    ctx.stroke();
    const u = time * 0.025;
    const sx = Math.cos(u) * radius * 0.97;
    const sy = Math.sin(u) * radius * 0.3;
    const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, 26 * unit);
    halo.addColorStop(0, 'rgba(255, 40, 48, 0.75)');
    halo.addColorStop(1, 'rgba(255, 40, 48, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sx, sy, 26 * unit, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ff2a32';
    ctx.beginPath();
    ctx.arc(sx, sy, 4.2 * unit, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    setup: setup,
    draw: draw,
  });
})();
