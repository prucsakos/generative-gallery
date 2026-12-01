// A Teal Curtain Sways in the Falling Snow: a hanging cloth of points and springs
// that sways in a soft wind, read as snow falling on a mountain pass, in charcoal
// with teal and pale silver. The cloth is a grid of points joined by springs that
// keep each neighbouring pair at its rest distance. It hangs from pins spaced
// along the top edge, so it drapes in scallops, and a slow wind that swells and
// eases, and differs from place to place, sets it swaying. Where the cloth folds
// and bunches it catches light: each cell is shaded from charcoal through teal to
// pale silver by how compressed it is. Snow drifts down in front, and a charcoal
// ridge of mountains stands behind.
(function () {
  'use strict';

  const DEFAULT_SEED = 2511;
  const SKY_TOP = '#1b2023';
  const SKY_BOTTOM = '#2a3236';
  const RIDGE = '#212a2e';
  const COLS = 38;
  const ROWS = 24;
  const PIN_EVERY = 6; // every this many points along the top edge is pinned
  const HANG = 0.9; // the cloth's rest height, as a fraction of the window's height
  const GRAVITY = 520; // pixels per second squared
  const WIND = 330; // strength of the wind, in pixels per second squared
  const DAMPING = 0.992; // share of velocity kept each step
  const STEP = 1 / 60; // seconds per simulation step
  const RELAX = 6; // rounds of the spring rule per step
  const SNOW_COUNT = 110;
  const POINTER_RADIUS = 0.13; // how far the pointer reaches, as a fraction of the shorter side
  const POINTER_PUSH = 1500; // push at the pointer's centre, in pixels per second squared
  const CHARCOAL = [35, 42, 46];
  const TEAL = [44, 128, 134];
  const SILVER = [214, 224, 228];

  // Add ?seed=<number> to the URL for a different drift of snow and wind.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const windPhase = random.range(0, Math.PI * 2);

  let x = null;
  let y = null;
  let prevX = null;
  let prevY = null;
  let pinned = null;
  let restH = 1;
  let restV = 1;
  let flakes = [];
  let ridge = [];
  let reach = 1; // the pointer's reach in pixels
  let pointer = null; // { x, y } in pixels while a mouse or finger is over the canvas

  const noise = Gallery.createLayeredNoise(random, 3);

  // Pointer events cover both mouse and touch, and the canvas keeps touch-action: none,
  // so a finger drags the cloth instead of scrolling the page.
  const canvas = document.querySelector('.piece-canvas');
  function pointerFrom(event) {
    const box = canvas.getBoundingClientRect();
    pointer = { x: event.clientX - box.left, y: event.clientY - box.top };
  }
  canvas.addEventListener('pointerdown', pointerFrom);
  canvas.addEventListener('pointermove', pointerFrom);
  canvas.addEventListener('pointerleave', function () {
    pointer = null;
  });
  canvas.addEventListener('pointercancel', function () {
    pointer = null;
  });

  function setup(ctx, size) {
    const count = COLS * ROWS;
    x = new Float32Array(count);
    y = new Float32Array(count);
    prevX = new Float32Array(count);
    prevY = new Float32Array(count);
    pinned = new Uint8Array(count);
    restH = size.width / (COLS - 1);
    restV = (size.height * HANG) / (ROWS - 1);
    reach = Math.min(size.width, size.height) * POINTER_RADIUS;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        x[i] = c * restH;
        y[i] = r * restV;
        prevX[i] = x[i];
        prevY[i] = y[i];
        if (r === 0 && (c % PIN_EVERY === 0 || c === COLS - 1)) pinned[i] = 1;
      }
    }

    flakes = [];
    for (let i = 0; i < SNOW_COUNT; i++) {
      flakes.push({
        x: random.range(0, size.width),
        y: random.range(0, size.height),
        fall: random.range(14, 34),
        drift: random.range(-6, 6),
        size: random.range(0.8, 2.1),
        phase: random.range(0, Math.PI * 2),
      });
    }

    ridge = [];
    for (let px = 0; px <= size.width + 10; px += 10) {
      ridge.push({ x: px, y: size.height * 0.78 - size.height * 0.2 * noise(px * 0.003 + 4, 2) });
    }
  }

  // The wind at a place and time: it swells and eases, and differs across the cloth.
  // It swings both ways, with a slight lean to the right, so the cloth sways to and fro.
  function windAt(px, py, time) {
    return WIND * (0.2 + 0.8 * Math.sin(time * 0.33 + windPhase + py * 0.006 + px * 0.0025));
  }

  // One step of the cloth: every free point moves on, pushed by gravity and wind,
  // and the springs then pull each neighbouring pair back toward its rest distance.
  function simulate(time) {
    for (let i = 0; i < x.length; i++) {
      if (pinned[i]) continue;
      const vx = (x[i] - prevX[i]) * DAMPING;
      const vy = (y[i] - prevY[i]) * DAMPING;
      prevX[i] = x[i];
      prevY[i] = y[i];
      x[i] += vx + windAt(x[i], y[i], time) * STEP * STEP;
      y[i] += vy + GRAVITY * STEP * STEP;

      // A pointer or finger pushes the cloth away, most at its centre, so the cloth
      // bulges around it and settles back when it leaves.
      if (pointer) {
        const dx = x[i] - pointer.x;
        const dy = y[i] - pointer.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < reach && d > 0.001) {
          const falloff = (1 - d / reach) * (1 - d / reach);
          x[i] += (dx / d) * POINTER_PUSH * falloff * STEP * STEP;
          y[i] += (dy / d) * POINTER_PUSH * falloff * STEP * STEP;
        }
      }
    }
    for (let k = 0; k < RELAX; k++) {
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const i = r * COLS + c;
          if (c < COLS - 1) pull(i, i + 1, restH);
          if (r < ROWS - 1) pull(i, i + COLS, restV);
        }
      }
    }
  }

  // Moves two joined points toward their rest distance, sharing the move between
  // them, unless one is pinned.
  function pull(a, b, rest) {
    const dx = x[b] - x[a];
    const dy = y[b] - y[a];
    const d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
    const diff = (d - rest) / d;
    const wa = pinned[a] ? 0 : pinned[b] ? 1 : 0.5;
    const wb = pinned[b] ? 0 : pinned[a] ? 1 : 0.5;
    x[a] += dx * diff * wa;
    y[a] += dy * diff * wa;
    x[b] -= dx * diff * wb;
    y[b] -= dy * diff * wb;
  }

  // Colour for a cell: charcoal where it is stretched, teal at rest, and pale silver
  // where the cloth is folded and bunched.
  function shade(compress, lift) {
    const t = Math.min(1, Math.max(0, 0.32 + compress * 1.9 + lift));
    let from;
    let to;
    let f;
    if (t < 0.5) {
      from = CHARCOAL;
      to = TEAL;
      f = t / 0.5;
    } else {
      from = TEAL;
      to = SILVER;
      f = (t - 0.5) / 0.5;
    }
    return 'rgb(' + Math.round(from[0] + (to[0] - from[0]) * f) + ', ' +
      Math.round(from[1] + (to[1] - from[1]) * f) + ', ' +
      Math.round(from[2] + (to[2] - from[2]) * f) + ')';
  }

  function drawCloth(ctx) {
    for (let r = 0; r < ROWS - 1; r++) {
      for (let c = 0; c < COLS - 1; c++) {
        const a = r * COLS + c;
        const b = a + 1;
        const d = a + COLS;
        const e = d + 1;
        // How much the cell's area has shrunk from its rest area: folds and bunching
        // squeeze it, and the shrink is what makes it catch the light.
        const area = Math.abs((x[b] - x[a]) * (y[d] - y[a]) - (x[d] - x[a]) * (y[b] - y[a]));
        const compress = 1 - area / (restH * restV);
        ctx.fillStyle = shade(compress * 1.4, (1 - r / ROWS) * 0.06);
        ctx.beginPath();
        ctx.moveTo(x[a], y[a]);
        ctx.lineTo(x[b], y[b]);
        ctx.lineTo(x[e], y[e]);
        ctx.lineTo(x[d], y[d]);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawRidge(ctx, size) {
    ctx.fillStyle = RIDGE;
    ctx.beginPath();
    ctx.moveTo(0, size.height);
    for (const p of ridge) ctx.lineTo(p.x, p.y);
    ctx.lineTo(size.width, size.height);
    ctx.closePath();
    ctx.fill();
  }

  function drawSnow(ctx, size, dt, time) {
    ctx.fillStyle = 'rgb(' + SILVER[0] + ', ' + SILVER[1] + ', ' + SILVER[2] + ')';
    for (const f of flakes) {
      f.y += f.fall * dt;
      f.x += (f.drift + 6 * Math.sin(time * 0.4 + f.phase)) * dt;
      if (f.y > size.height + 4) {
        f.y = -4;
        f.x = random.range(0, size.width);
      }
      if (f.x < -4) f.x = size.width + 4;
      if (f.x > size.width + 4) f.x = -4;
      ctx.globalAlpha = 0.45 + 0.4 * (f.size / 2.1);
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw(ctx, size, dt, time) {
    Gallery.fillLinearSky(ctx, size, SKY_TOP, SKY_BOTTOM);
    drawRidge(ctx, size);

    simulate(time);
    drawCloth(ctx);

    drawSnow(ctx, size, dt, time);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
