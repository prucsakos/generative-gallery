// A Constellation Is Drawn Branch by Branch: an L-system that grows over time,
// read as an old star chart, in monochrome with a fine grain. An L-system is a rule
// that rewrites a short string again and again; read as turtle moves, the string
// becomes a branching shape. Here one arm is grown and copied around the centre
// seven times, like the spokes of a celestial chart. The arms grow outward one
// level of branching at a time, drawn as fine ink lines, and a small star appears
// at each branch point as the line reaches it. A ring of degree ticks frames the
// chart. When the chart is full it holds, fades, and is drawn again.
(function () {
  'use strict';

  const DEFAULT_SEED = 1543;
  const PAPER_TOP = '#eeebe2';
  const PAPER_BOTTOM = '#dfdbcf';
  const INK = [36, 35, 31];
  const ITERATIONS = 3;
  const ANGLE = (27 * Math.PI) / 180; // the angle at each branching
  const SHRINK = 0.7; // each level of branching is this fraction of the one before
  const ARMS = 7; // arms around the centre
  const CYCLE = 90; // seconds from empty to full, hold, fade, and begin again
  const GROW = 55; // seconds for the chart to be drawn
  const FADE = 12; // seconds at the end of the cycle when everything fades
  const REACH_FRACTION = 0.43; // the chart's radius, as a fraction of the shorter side
  const RING_FRACTION = 0.47;
  const STAR_SIZE = 2.6; // pixels, the radius of the largest star

  // Add ?seed=<number> to the URL for a different chart.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const startTurn = random.range(0, Math.PI * 2);

  // One arm, in unit space, branching again and again.
  const levels = Gallery.buildLSystemLevels({
    axiom: 'F',
    rule: 'F[+F]F[-F]F',
    iterations: ITERATIONS,
    angle: ANGLE,
    shrink: SHRINK,
    startAngle: -Math.PI / 2,
  });

  // The farthest any segment reaches from the centre, so the chart can be scaled to fit.
  let unitReach = 1;
  for (const level of levels) {
    for (const s of level) {
      unitReach = Math.max(unitReach, Math.hypot(s.x1, s.y1), Math.hypot(s.x2, s.y2));
    }
  }

  let chart = []; // levels of segments for every arm, interleaved arm by arm
  let cx = 0;
  let cy = 0;
  let ring = 1;

  // Scales the arm to the window and copies it, turned, around the centre.
  function setup(ctx, size) {
    const short = Math.min(size.width, size.height);
    cx = size.width / 2;
    cy = size.height / 2;
    ring = short * RING_FRACTION;
    const scale = (short * REACH_FRACTION) / unitReach;
    chart = levels.map(function (level) {
      const segments = [];
      for (const s of level) {
        for (let k = 0; k < ARMS; k++) {
          const turn = startTurn + (k / ARMS) * Math.PI * 2;
          const tc = Math.cos(turn);
          const ts = Math.sin(turn);
          segments.push({
            x1: cx + (s.x1 * tc - s.y1 * ts) * scale,
            y1: cy + (s.x1 * ts + s.y1 * tc) * scale,
            x2: cx + (s.x2 * tc - s.y2 * ts) * scale,
            y2: cy + (s.x2 * ts + s.y2 * tc) * scale,
          });
        }
      }
      return segments;
    });
  }

  // The chart's frame: a ring with degree ticks outside it, and a faint inner ring.
  function drawFrame(ctx, alpha) {
    const c = 'rgba(' + INK[0] + ', ' + INK[1] + ', ' + INK[2] + ', ';
    ctx.lineWidth = 1;
    ctx.strokeStyle = c + 0.5 * alpha + ')';
    ctx.beginPath();
    ctx.arc(cx, cy, ring, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = c + 0.16 * alpha + ')';
    ctx.beginPath();
    ctx.arc(cx, cy, ring * 0.62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = c + 0.5 * alpha + ')';
    ctx.beginPath();
    for (let deg = 0; deg < 360; deg += 5) {
      const a = (deg * Math.PI) / 180;
      const long = deg % 15 === 0;
      const r0 = ring + 3;
      const r1 = ring + (long ? 13 : 7);
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    }
    ctx.stroke();
  }

  // A small star at the end of every segment the growing line has reached.
  function drawStars(ctx, reach, alpha) {
    ctx.fillStyle = 'rgb(' + INK[0] + ', ' + INK[1] + ', ' + INK[2] + ')';
    for (let d = 0; d < chart.length; d++) {
      const amount = Math.min(1, Math.max(0, reach - d));
      if (amount <= 0) continue;
      const segments = chart[d];
      const visible = Math.floor(amount * segments.length);
      const radius = STAR_SIZE * (1 - 0.18 * d);
      ctx.globalAlpha = 0.85 * alpha;
      for (let i = 0; i < visible; i++) {
        ctx.beginPath();
        ctx.arc(segments[i].x2, segments[i].y2, Math.max(0.9, radius), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, PAPER_TOP, PAPER_BOTTOM);

    const t = time % CYCLE;
    const fade = Math.min(1, Math.max(0, (CYCLE - t) / FADE));
    const progress = Math.min(1, t / GROW);
    const reach = progress * levels.length;

    drawFrame(ctx, fade);

    ctx.strokeStyle = 'rgb(' + INK[0] + ', ' + INK[1] + ', ' + INK[2] + ')';
    ctx.lineCap = 'round';
    Gallery.drawLSystemGrowth(ctx, chart, reach, {
      widthAt: function (depth) {
        return Math.max(0.6, 1.5 - depth * 0.3);
      },
      alphaAt: function (depth) {
        return fade * (0.85 - 0.14 * depth);
      },
    });

    drawStars(ctx, reach, fade);
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
