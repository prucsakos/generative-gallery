// The Nave Grows One White Line and Lights Its Red Candles One by One: differential growth of a closed
// line, read as a cathedral lit by candles, in off white and one vivid red on near black. A ring of
// points starts as a small circle. Each point is held to its neighbours by a spring and pushed away
// by every point that comes close but is not next to it along the line, and now and then a long
// edge splits and a new point is born. The line has nowhere to go but into folds, so it ruffles
// outward into lacework, like the tracery of a rose window. Every moment the line is also pressed,
// faintly, onto the stone behind it, so its older shapes remain as pale rings, like the courses of
// a vault. As the line grows, candles are lit on it one by one: each is a small vivid red flame
// that rides a point of the line, and flickers, and moves as the line folds. Faint pointed arches
// stand behind it all. When the nave is full of tracery, the piece fades and begins again.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 5252;
  const START_POINTS = 24;
  const FULL_POINTS = 760; // the most points the line may have at the end
  const GROW_SECONDS = 160; // seconds the allowance of points takes to rise to FULL_POINTS
  const SMOOTHING = 0.2; // pull of each point towards the midpoint of its neighbours, each step
  const STEPS_PER_SECOND = 100;
  const MAX_STEPS_PER_FRAME = 6;
  const RING_EVERY = 90; // steps between pressings of the line onto the stone
  const CENTRING = 0.15; // share per second by which the line is drawn back to the middle
  const CANDLE_MILESTONES = [80, 140, 220, 320, 430, 550, 660, 740]; // point counts at which candles are lit
  const OFF_WHITE = '238, 232, 218';
  const RED = '255, 24, 44';

  // Add ?seed=<number> to the URL for a different nave.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const loopOptions = {
    startRadius: 0.035,
    edgeRest: 0.012,
    edgeSplit: 0.018,
    repelRange: 0.03,
    repelPush: 0.9,
    spring: 2.2,
    growth: 0.00004,
    damping: 0.92,
    maxPoints: START_POINTS,
  };
  const loop = Gallery.createGrowingLoop(loopOptions);
  const ticker = Gallery.createTicker(STEPS_PER_SECOND);

  let stone = null;
  let rings = null;
  let ringsCtx = null;
  let veil = null;
  let candles = [];
  let lit = 0;
  let stepCount = 0;
  let unit = 1;
  let w = 0;
  let h = 0;

  function layer(ctx) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    return { canvas: canvas, ctx: c };
  }

  // The loop as a smooth closed path: curves through the midpoints of its edges.
  function tracePath(c, pts) {
    const n = pts.length;
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      if (i === 0) {
        const p = pts[n - 1];
        c.moveTo((p.x + a.x) / 2, (p.y + a.y) / 2);
      }
      c.quadraticCurveTo(a.x, a.y, mx, my);
    }
    c.closePath();
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.min(w, h) / 800;
    loopOptions.maxPoints = START_POINTS;
    loop.reset(size, START_POINTS);
    ticker.reset();
    candles = [];
    lit = 0;
    stepCount = 0;

    // The stone: near black, with faint pointed arches standing in a row, like lancet windows.
    const s = layer(ctx);
    stone = s.canvas;
    const c = s.ctx;
    const bg = c.createRadialGradient(w / 2, h * 0.55, 0, w / 2, h * 0.55, Math.hypot(w, h) * 0.6);
    bg.addColorStop(0, '#0b0a0c');
    bg.addColorStop(1, '#030304');
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(' + OFF_WHITE + ', 0.07)';
    c.lineWidth = Math.max(1, unit);
    const arches = 7;
    const aw = w / arches;
    for (let i = 0; i < arches; i++) {
      const x0 = i * aw + aw * 0.12;
      const x1 = (i + 1) * aw - aw * 0.12;
      const mid = (x0 + x1) / 2;
      const base = h * 0.96;
      const spring = h * 0.5;
      const apex = h * 0.1 + Math.abs(i - (arches - 1) / 2) * h * 0.035;
      // A pointed arch: two arcs meeting at the apex.
      c.beginPath();
      c.moveTo(x0, base);
      c.lineTo(x0, spring);
      c.quadraticCurveTo(x0, (spring + apex) / 2, mid, apex);
      c.quadraticCurveTo(x1, (spring + apex) / 2, x1, spring);
      c.lineTo(x1, base);
      c.stroke();
    }

    const r = layer(ctx);
    rings = r.canvas;
    ringsCtx = r.ctx;
    ringsCtx.lineJoin = 'round';

    const v = layer(ctx);
    const g = v.ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    g.addColorStop(0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(1, 'rgba(1, 1, 2, 0.72)');
    v.ctx.fillStyle = g;
    v.ctx.fillRect(0, 0, w, h);
    veil = v.canvas;
  }

  function lightCandles() {
    const pts = loop.points;
    while (lit < CANDLE_MILESTONES.length && pts.length >= CANDLE_MILESTONES[lit]) {
      // Three candles at each milestone, on points far apart along the line.
      const base = Math.floor(random.next() * pts.length);
      for (let k = 0; k < 3; k++) {
        const p = pts[(base + Math.floor((k * pts.length) / 3)) % pts.length];
        if (!p.candle) {
          p.candle = true;
          candles.push({ p: p, phase: random.range(0, TAU), size: random.range(0.8, 1.25) });
        }
      }
      lit++;
    }
  }

  // Draws each point a little towards the midpoint of its two neighbours, so the line stays a
  // smooth curve and folds rather than shivers.
  function smooth() {
    const pts = loop.points;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[(i + n - 1) % n];
      const b = pts[(i + 1) % n];
      const p = pts[i];
      p.vx += ((a.x + b.x) / 2 - p.x) * SMOOTHING;
      p.vy += ((a.y + b.y) / 2 - p.y) * SMOOTHING;
    }
  }

  function advance(dt) {
    const steps = Math.min(MAX_STEPS_PER_FRAME, ticker.ticks(dt));
    for (let s = 0; s < steps; s++) {
      loop.step();
      smooth();
      stepCount++;
      if (stepCount % RING_EVERY === 0) {
        ringsCtx.strokeStyle = 'rgba(' + OFF_WHITE + ', 0.075)';
        ringsCtx.lineWidth = Math.max(1, 0.9 * unit);
        tracePath(ringsCtx, loop.points);
        ringsCtx.stroke();
      }
    }
    lightCandles();
    // The loop drifts as it grows; draw it back to the middle.
    const pts = loop.points;
    let cx = 0;
    let cy = 0;
    for (const p of pts) {
      cx += p.x;
      cy += p.y;
    }
    cx /= pts.length;
    cy /= pts.length;
    const pull = Math.min(1, CENTRING * dt);
    const dx = (w / 2 - cx) * pull;
    const dy = (h / 2 - cy) * pull;
    for (const p of pts) {
      p.x += dx;
      p.y += dy;
    }
    ringsCtx.save();
    ringsCtx.restore();
  }

  function drawCandle(ctx, cdl, time) {
    const p = cdl.p;
    const flick = 0.82 + 0.18 * Math.sin(time * 7.3 + cdl.phase) * Math.sin(time * 3.1 + cdl.phase * 1.7);
    const s = cdl.size * unit * flick;
    const glow = ctx.createRadialGradient(p.x, p.y - 4 * s, 0, p.x, p.y - 4 * s, 46 * s);
    glow.addColorStop(0, 'rgba(' + RED + ', 0.34)');
    glow.addColorStop(1, 'rgba(' + RED + ', 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(p.x - 50 * s, p.y - 54 * s, 100 * s, 100 * s);
    // The flame: a teardrop with a pale core, leaning a little with the draught.
    const lean = Math.sin(time * 1.3 + cdl.phase) * 1.6 * s;
    ctx.fillStyle = 'rgb(' + RED + ')';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.quadraticCurveTo(p.x - 3.4 * s, p.y - 4.5 * s, p.x + lean, p.y - 11 * s);
    ctx.quadraticCurveTo(p.x + 3.4 * s, p.y - 4.5 * s, p.x, p.y);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 235, 225, 0.9)';
    ctx.beginPath();
    ctx.ellipse(p.x + lean * 0.2, p.y - 3.2 * s, 0.9 * s, 1.8 * s, 0, 0, TAU);
    ctx.fill();
  }

  function draw(ctx, size, dt, time) {
    // The points the line may have rise slowly, so it grows steadily and fills the window.
    const t = Math.min(1, time / GROW_SECONDS);
    loopOptions.maxPoints = Math.round(START_POINTS + (FULL_POINTS - START_POINTS) * Math.sqrt(t));
    advance(Math.min(dt, 0.05));

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(stone, 0, 0, size.width, size.height);
    ctx.drawImage(rings, 0, 0, size.width, size.height);

    // The living line: a soft halo and a fine bright edge.
    const pts = loop.points;
    ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(' + OFF_WHITE + ', 0.1)';
    ctx.lineWidth = 5 * unit;
    tracePath(ctx, pts);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(' + OFF_WHITE + ', 0.92)';
    ctx.lineWidth = Math.max(1, 1.3 * unit);
    tracePath(ctx, pts);
    ctx.stroke();

    ctx.globalCompositeOperation = 'lighter';
    for (const cdl of candles) drawCandle(ctx, cdl, time);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 200,
    setup: setup,
    draw: draw,
  });
})();
