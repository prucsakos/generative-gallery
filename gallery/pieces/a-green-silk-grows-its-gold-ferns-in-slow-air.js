// A Green Silk Grows Its Gold Ferns in Slow Air: an L-system that grows over time, read as
// a silk scarf in slow air, in muted greens and gold. An L-system is a rule that rewrites a
// short string again and again; read as turtle moves, the string becomes a branching
// frond. Fronds are printed across a deep green silk in staggered rows, each one growing a
// level of branching at a time, the first in one corner and the rest following across the
// cloth like a pattern being woven. The whole cloth is bent by slow waves, so the fronds
// ripple as silk does in a faint draught, and each frond catches more or less light as the
// folds pass under it. The finest twigs are gold, and a thin gold hem runs along the top
// and bottom edges.
(function () {
  'use strict';

  const DEFAULT_SEED = 5911;
  const GROUND_TOP = '#1d2c24';
  const GROUND_BOTTOM = '#101a15';
  const GREENS = ['#4f6f58', '#6a8a68', '#8aa27a', '#a9b98e'];
  const GOLD = [214, 182, 104];
  const ITERATIONS = 4;
  const ANGLE = (30 * Math.PI) / 180;
  const SHRINK = 0.78;
  const COLS = 7; // fronds across the cloth
  const ROWS = 4; // rows of fronds
  const LEAN = (-14 * Math.PI) / 180; // every frond leans a little, like a printed motif
  const START_SPREAD = 40; // fronds start growing at times spread over this many seconds
  const GROW = 40; // seconds a frond takes to grow fully
  const HOLD = 24; // seconds the grown cloth rests before it fades and starts again
  const WAVE = 15; // how far the folds bend the cloth, in pixels at a window 1000 pixels wide
  const WAVE_SPEED = 0.22; // radians per second

  // Add ?seed=<number> to the URL for a different cloth.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  // One frond in unit space, growing upward from the origin.
  const levels = Gallery.buildLSystemLevels({
    axiom: 'F',
    rule: 'F[+F][-F]',
    iterations: ITERATIONS,
    angle: ANGLE,
    shrink: SHRINK,
    startAngle: -Math.PI / 2,
  });
  let unitHeight = 0;
  for (const level of levels) {
    for (const s of level) unitHeight = Math.max(unitHeight, -s.y1, -s.y2);
  }

  let fronds = [];
  let hemY = [0, 0];
  let scale = 1;
  let endTime = 1;
  let now = 0;

  function setup(ctx, size) {
    const rng = Gallery.createRandom(seed);
    scale = size.width / 1000;
    const cellW = size.width / COLS;
    const top = size.height * 0.1;
    const rowH = (size.height * 0.8) / ROWS;
    hemY = [size.height * 0.07, size.height * 0.93];
    fronds = [];
    endTime = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        // Alternate rows are shifted half a cell and mirrored, like a half-drop repeat.
        const mirrored = r % 2 === 1;
        const baseX = (c + (mirrored ? 1 : 0.5)) * cellW;
        const baseY = top + (r + 0.95) * rowH;
        const k = (rowH * 1.05) / unitHeight;
        const lean = mirrored ? -LEAN : LEAN;
        const cos = Math.cos(lean);
        const sin = Math.sin(lean);
        const place = function (x, y) {
          const mx = mirrored ? -x : x;
          return { x: baseX + (mx * cos - y * sin) * k, y: baseY + (mx * sin + y * cos) * k };
        };
        const start = ((c / COLS + r / ROWS) / 2) * START_SPREAD + rng.range(0, 4);
        endTime = Math.max(endTime, start + GROW);
        fronds.push({
          start: start,
          colour: rng.pick(GREENS),
          x: baseX,
          y: baseY - rowH * 0.5,
          levels: levels.map(function (level) {
            return level.map(function (s) {
              const a = place(s.x1, s.y1);
              const b = place(s.x2, s.y2);
              return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
            });
          }),
        });
      }
    }
    endTime += HOLD;
  }

  function gold(alpha) {
    return 'rgba(' + GOLD[0] + ', ' + GOLD[1] + ', ' + GOLD[2] + ', ' + alpha + ')';
  }

  // The silk's slow waves: a point is carried sideways and up and down by folds that drift.
  let waveX = 0;
  let waveY = 0;
  function warp(x, y, time) {
    waveX = x + WAVE * scale * Math.sin(y * 0.011 + time * WAVE_SPEED + x * 0.0035);
    waveY = y + WAVE * 0.7 * scale * Math.sin(x * 0.0075 - time * WAVE_SPEED * 0.8 + y * 0.003);
  }

  function drawFrond(ctx, f, time, progress) {
    // The light on this frond changes as the folds pass under it.
    warp(f.x, f.y, time);
    const sheen = 0.5 + 0.5 * Math.sin(waveX * 0.01 + waveY * 0.014 - time * 0.3);
    const reach = progress * levels.length;
    for (let depth = 0; depth < levels.length; depth++) {
      const amount = Math.min(1, Math.max(0, reach - depth));
      if (amount <= 0) break;
      const segments = f.levels[depth];
      const visible = amount * segments.length;
      const whole = Math.floor(visible);
      const partial = visible - whole;
      const tip = depth === levels.length - 1;
      ctx.strokeStyle = tip ? gold(0.55 + 0.4 * sheen) : f.colour;
      ctx.globalAlpha = tip ? 1 : 0.45 + 0.5 * sheen;
      ctx.lineWidth = Math.max(0.9, (3.2 - depth * 0.7) * scale + 0.4);
      ctx.beginPath();
      for (let i = 0; i < whole; i++) {
        const s = segments[i];
        warp(s.x1, s.y1, time);
        const ax = waveX;
        const ay = waveY;
        warp(s.x2, s.y2, time);
        ctx.moveTo(ax, ay);
        ctx.lineTo(waveX, waveY);
      }
      if (partial > 0 && whole < segments.length) {
        const s = segments[whole];
        warp(s.x1, s.y1, time);
        const ax = waveX;
        const ay = waveY;
        warp(s.x1 + (s.x2 - s.x1) * partial, s.y1 + (s.y2 - s.y1) * partial, time);
        ctx.moveTo(ax, ay);
        ctx.lineTo(waveX, waveY);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // A thin gold hem along an edge, bent by the same waves.
  function drawHem(ctx, size, y, time) {
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = gold(0.75);
    ctx.beginPath();
    for (let x = -10; x <= size.width + 10; x += 12) {
      warp(x, y, time);
      if (x === -10) ctx.moveTo(waveX, waveY);
      else ctx.lineTo(waveX, waveY);
    }
    ctx.stroke();
    ctx.strokeStyle = gold(0.3);
    ctx.beginPath();
    const inner = y + (y < size.height / 2 ? 9 : -9);
    for (let x = -10; x <= size.width + 10; x += 12) {
      warp(x, inner, time);
      if (x === -10) ctx.moveTo(waveX, waveY);
      else ctx.lineTo(waveX, waveY);
    }
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    now = time;
    Gallery.fillLinearSky(ctx, size, GROUND_TOP, GROUND_BOTTOM);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const f of fronds) {
      const progress = Math.min(1, Math.max(0, (time - f.start) / GROW));
      if (progress > 0) drawFrond(ctx, f, time, progress);
    }
    drawHem(ctx, size, hemY[0], time);
    drawHem(ctx, size, hemY[1], time);

    // A broad soft band of light slides slowly across the silk.
    const slide = (Math.sin(time * 0.05) * 0.5 + 0.5) * (size.width + size.height) - size.height;
    const sheen = ctx.createLinearGradient(slide, 0, slide + size.height * 0.9, size.height);
    sheen.addColorStop(0, 'rgba(214, 182, 104, 0)');
    sheen.addColorStop(0.5, 'rgba(214, 182, 104, 0.07)');
    sheen.addColorStop(1, 'rgba(214, 182, 104, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, size.width, size.height);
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
