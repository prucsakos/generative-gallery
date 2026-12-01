// Three Pale Circles Draw the Old Chart Star: a spirograph of nested rotating circles, read as an old
// star chart, in pastel colours on a pale ground. Three circles are nested one inside the next: the
// first turns about the centre of the chart, the second is carried round the rim of the first
// while turning at its own rate, and the third is carried round the rim of the second. A pen at
// the edge of the third circle draws a star of looping points as they all turn. The circles
// and the arms between them are drawn faintly, so the machine can be seen at work. The newest
// stretch of the star is darkest, and the line shades through pastel colours as it ages and
// fades away. Around it lie the marks of the chart: a graticule of rings, a ring of degree
// ticks, small stars, and dashed constellation lines.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 8206;
  const GROUND = '#f6f1e6';
  const INK = [84, 96, 134]; // the chart's ink, a grey blue
  const PASTELS = ['#e88f9a', '#f0b27a', '#e8d070', '#86c8a8', '#7eaee6', '#b394e0'];
  const R1 = 0.23; // radius of the first circle, as a fraction of the shorter side
  const R2 = 0.11;
  const R3 = 0.055;
  const K2 = 6; // turns of the second circle for each turn of the first
  const K3 = -11; // and of the third; a negative number turns the other way
  const TURN_SPEED = 0.11; // radians per second
  const BREATH = 0.07; // how much the smaller circles swell and shrink, as a share
  const BREATH_SPEED = 0.05; // radians per second
  const TRAIL = 3300; // positions kept along the star, about one full closing of the curve
  const BANDS = 17; // the trail is drawn in this many bands, from old to new
  const STARS = 46;

  // Add ?seed=<number> to the URL for a different chart.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let trail = new Float32Array(TRAIL * 2);
  let count = 0;
  let head = 0;
  let stars = [];
  let links = [];

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    trail = new Float32Array(TRAIL * 2);
    count = 0;
    head = 0;
    stars = [];
    for (let i = 0; i < STARS; i++) {
      stars.push({ x: rng.range(0.04, 0.96) * size.width, y: rng.range(0.06, 0.94) * size.height, size: rng.range(1.4, 3.8), cross: rng.next() < 0.4, colour: rng.pick(PASTELS) });
    }
    // Constellation lines between the nearest of the larger stars.
    links = [];
    const big = stars.filter(function (s) {
      return s.size > 2.4;
    });
    for (const a of big) {
      let best = null;
      let bestD = Infinity;
      for (const b of big) {
        if (b === a) continue;
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < bestD) {
          bestD = d;
          best = b;
        }
      }
      if (best && bestD < Math.min(size.width, size.height) * 0.4) {
        if (!links.some(function (l) { return (l[0] === a && l[1] === best) || (l[0] === best && l[1] === a); })) links.push([a, best]);
      }
    }
  }

  function ink(alpha) {
    return 'rgba(' + INK[0] + ', ' + INK[1] + ', ' + INK[2] + ', ' + alpha + ')';
  }

  // The chart's fixed marks: graticule rings, a ring of degree ticks, constellation lines and stars.
  function drawChart(ctx, size) {
    const cx = size.width / 2;
    const cy = size.height / 2;
    const short = Math.min(size.width, size.height);
    ctx.lineWidth = 1;
    ctx.strokeStyle = ink(0.1);
    ctx.beginPath();
    for (let r = short * 0.1; r < Math.hypot(cx, cy); r += short * 0.1) {
      ctx.moveTo(cx + r, cy);
      ctx.arc(cx, cy, r, 0, TAU);
    }
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * TAU;
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * Math.hypot(cx, cy), cy + Math.sin(a) * Math.hypot(cx, cy));
    }
    ctx.stroke();

    const ring = short * 0.46;
    ctx.strokeStyle = ink(0.5);
    ctx.beginPath();
    ctx.arc(cx, cy, ring, 0, TAU);
    for (let deg = 0; deg < 360; deg += 5) {
      const a = (deg / 360) * TAU;
      const len = deg % 15 === 0 ? 14 : 7;
      ctx.moveTo(cx + Math.cos(a) * (ring + 3), cy + Math.sin(a) * (ring + 3));
      ctx.lineTo(cx + Math.cos(a) * (ring + 3 + len), cy + Math.sin(a) * (ring + 3 + len));
    }
    ctx.stroke();

    ctx.setLineDash([2, 5]);
    ctx.strokeStyle = ink(0.4);
    ctx.beginPath();
    for (const l of links) {
      ctx.moveTo(l[0].x, l[0].y);
      ctx.lineTo(l[1].x, l[1].y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    for (const s of stars) {
      ctx.fillStyle = s.colour;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, TAU);
      ctx.fill();
      if (s.cross) {
        ctx.strokeStyle = ink(0.55);
        ctx.beginPath();
        ctx.moveTo(s.x - s.size * 2.2, s.y);
        ctx.lineTo(s.x + s.size * 2.2, s.y);
        ctx.moveTo(s.x, s.y - s.size * 2.2);
        ctx.lineTo(s.x, s.y + s.size * 2.2);
        ctx.stroke();
      }
    }
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillBackground(ctx, size, GROUND);
    drawChart(ctx, size);

    const short = Math.min(size.width, size.height);
    const cx = size.width / 2;
    const cy = size.height / 2;
    const swell = 1 + BREATH * Math.sin(BREATH_SPEED * time);
    const r1 = R1 * short;
    const r2 = R2 * short * swell;
    const r3 = R3 * short * (2 - swell);
    const t = TURN_SPEED * time;

    // The three nested circles' centres, and the pen at the edge of the third.
    const p1x = cx + Math.cos(t) * r1;
    const p1y = cy + Math.sin(t) * r1;
    const p2x = p1x + Math.cos(K2 * t) * r2;
    const p2y = p1y + Math.sin(K2 * t) * r2;
    const penX = p2x + Math.cos(K3 * t) * r3;
    const penY = p2y + Math.sin(K3 * t) * r3;

    trail[head * 2] = penX;
    trail[head * 2 + 1] = penY;
    head = (head + 1) % TRAIL;
    if (count < TRAIL) count++;

    // The star, in bands from the oldest to the newest: pastel colours, fading with age.
    const first = (head - count + TRAIL) % TRAIL;
    const per = Math.ceil(count / BANDS);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let b = 0; b < BANDS; b++) {
      const from = b * per;
      const to = Math.min(count - 1, (b + 1) * per);
      if (from >= to) break;
      const age = (b + 1) / BANDS; // 0 oldest, 1 newest
      // Pastel hues, deepened a little with the chart's ink so they read on the pale ground.
      const hue = Gallery.paletteRgb(PASTELS, ((time * 0.03 + (1 - age) * 0.6) % 1 + 1) % 1);
      const deep = Gallery.mix(hue, INK, 0.28);
      ctx.strokeStyle = 'rgb(' + Math.round(deep[0]) + ', ' + Math.round(deep[1]) + ', ' + Math.round(deep[2]) + ')';
      ctx.globalAlpha = 0.25 + 0.7 * age;
      ctx.lineWidth = 1 + 1.3 * age;
      ctx.beginPath();
      for (let i = from; i <= to; i++) {
        const j = ((first + i) % TRAIL) * 2;
        if (i === from) ctx.moveTo(trail[j], trail[j + 1]);
        else ctx.lineTo(trail[j], trail[j + 1]);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // The machine: the three circles, with arms between their centres, drawn faintly.
    ctx.lineWidth = 1;
    ctx.strokeStyle = ink(0.28);
    ctx.beginPath();
    ctx.arc(cx, cy, r1, 0, TAU);
    ctx.moveTo(p1x + r2, p1y);
    ctx.arc(p1x, p1y, r2, 0, TAU);
    ctx.moveTo(p2x + r3, p2y);
    ctx.arc(p2x, p2y, r3, 0, TAU);
    ctx.moveTo(cx, cy);
    ctx.lineTo(p1x, p1y);
    ctx.lineTo(p2x, p2y);
    ctx.lineTo(penX, penY);
    ctx.stroke();

    // The pen.
    ctx.fillStyle = ink(0.9);
    ctx.beginPath();
    ctx.arc(penX, penY, 3, 0, TAU);
    ctx.fill();
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
