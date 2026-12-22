// Rain Wakes the Copper Lake Under Two Turning Grids: moire patterns from two fine line grids that
// rotate slowly against each other. One grid of burgundy lines and one of brushed-copper lines lie
// over a plum ground. Where two grids of lines lie almost parallel, broad fringes appear that are
// in neither grid (moire); the fringes are wide where the angle between the grids is small and
// tight where it is large, and they swing as the angle slowly drifts. Rain adds ripples: each
// raindrop sends a ring across the pane that pushes every line sideways by a small, travelling,
// fading amount, and because the moire magnifies any bend in the lines, each ring is seen as a
// wide, bright wake on the lake.
//
// Every frame is a pure function of `time`, so a resize only rebuilds the layout.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 4417;
  const PITCH = 5.6; // line spacing in css px, times `unit`
  const SWING = 240; // seconds for the angle between the grids to swing once
  const STEP = 8; // px between sample points along a line
  const RAIN_RATE = 0.8; // drops per second
  const DROP_LIFE = 9; // seconds a ripple lives
  const WAVE_SPEED = 62; // px per second the ring travels, times `unit`
  const WAVE_LENGTH = 21; // px between crests, times `unit`
  const BAND = 58; // px width of the ring, times `unit`
  const BEND = 4.6; // px a crest pushes a line, times `unit`

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const thumb = document.documentElement.classList.contains('is-thumb');

  let w = 0;
  let h = 0;
  let unit = 1;
  let theta0 = 0;
  let drops = [];
  let ground = null;
  let brush = null;
  let burgundyStroke = null;
  let copperStroke = null;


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
    unit = Gallery.clamp(Math.min(w, h) / 900, 0.8, 1.5);
    const rng = Gallery.createRandom(seed);
    theta0 = rng.range(0.2, 1.2);

    // The rain: drops at fixed times and places, a few already falling when the page opens.
    drops = [];
    let t = -DROP_LIFE * 0.8;
    while (t < 330) {
      drops.push({ t: t, x: rng.range(0.05, 0.95) * w, y: rng.range(0.05, 0.95) * h, a: rng.range(0.7, 1.25) });
      t += rng.range(0.4, 2.1) / RAIN_RATE;
    }

    ground = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#12050f');
      g.addColorStop(0.55, '#0d030b');
      g.addColorStop(1, '#080208');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });

    // The brushed look: fine horizontal streaks of light and dark laid over the whole pane, plus
    // the soft vignette that fades the corners.
    brush = layer(ctx, function (c) {
      const n = Math.round(Gallery.clamp((w * h) / 900, 500, 2200));
      for (let i = 0; i < n; i++) {
        const y = rng.next() * h;
        const x = rng.next() * w;
        const len = rng.range(40, 260);
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 200, 150,' + rng.range(0.012, 0.05) + ')' : 'rgba(0, 0, 0,' + rng.range(0.04, 0.12) + ')';
        c.fillRect(x, y, len, 1);
      }
      Gallery.fillRadialFade(c, w / 2, h / 2, Math.min(w, h) * 0.3, Math.hypot(w, h) * 0.62, 'rgba(0, 0, 0, 0)', 'rgba(8, 0, 6, 0.7)', w, h);
    });

    burgundyStroke = ctx.createLinearGradient(0, 0, w, h);
    burgundyStroke.addColorStop(0, 'rgba(150, 26, 58, 0.97)');
    burgundyStroke.addColorStop(1, 'rgba(104, 18, 62, 0.97)');
    copperStroke = ctx.createLinearGradient(0, h, w, 0);
    copperStroke.addColorStop(0, 'rgba(142, 78, 44, 0.85)');
    copperStroke.addColorStop(0.45, 'rgba(228, 154, 94, 0.9)');
    copperStroke.addColorStop(1, 'rgba(168, 98, 56, 0.82)');
  }

  // The ripple field: how far the rain has pushed a point sideways at `time`.
  function ripple(x, y, time, live) {
    let d = 0;
    for (let k = 0; k < live.length; k++) {
      const p = live[k];
      const age = time - p.t;
      const front = WAVE_SPEED * unit * age;
      const dx = x - p.x;
      const dy = y - p.y;
      const reach = front + BAND * unit * 2;
      if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
      const r = Math.sqrt(dx * dx + dy * dy);
      const off = (r - front) / (BAND * unit);
      if (off > 2.2 || off < -2.2) continue;
      const fade = Math.exp(-age / 3.2) * Math.min(1, age / 0.6);
      d += p.a * fade * Math.exp(-off * off) * Math.sin(((r - front) * TAU) / (WAVE_LENGTH * unit));
    }
    return d * BEND * unit;
  }

  // One grid: parallel lines at angle `ang`, `pitch` apart, each bent sideways by the ripples.
  function traceGrid(ctx, ang, pitch, offset, time, live) {
    const cx = w / 2;
    const cy = h / 2;
    const dxn = Math.cos(ang);
    const dyn = Math.sin(ang); // along the line
    const nx = -dyn;
    const ny = dxn; // across the line
    const half = Math.hypot(w, h) / 2 + 20;
    const margin = 12;
    const lines = Math.ceil(half / pitch);
    for (let k = -lines; k <= lines; k++) {
      const o = k * pitch + offset;
      const bx = cx + nx * o;
      const by = cy + ny * o;
      // The stretch of this line that lies inside the window, by slab clipping.
      let s0 = -half;
      let s1 = half;
      if (Math.abs(dxn) > 1e-6) {
        const a = (-margin - bx) / dxn;
        const b = (w + margin - bx) / dxn;
        s0 = Math.max(s0, Math.min(a, b));
        s1 = Math.min(s1, Math.max(a, b));
      } else if (bx < -margin || bx > w + margin) continue;
      if (Math.abs(dyn) > 1e-6) {
        const a = (-margin - by) / dyn;
        const b = (h + margin - by) / dyn;
        s0 = Math.max(s0, Math.min(a, b));
        s1 = Math.min(s1, Math.max(a, b));
      } else if (by < -margin || by > h + margin) continue;
      if (s1 <= s0) continue;
      // Points the ripples do not touch lie on a straight line, so only the ends of such a run
      // are emitted; the drawn line is identical.
      // One stroke per line (they never overlap): a single stroke of the whole path is far
      // slower to rasterise.
      ctx.beginPath();
      let first = true;
      let prevBent = false;
      let pend = false;
      let px = 0;
      let py = 0;
      for (let s = s0; s <= s1 + STEP; s += STEP) {
        const ss = Math.min(s, s1);
        let x = bx + dxn * ss;
        let y = by + dyn * ss;
        const d = live.length ? ripple(x, y, time, live) : 0;
        if (d !== 0) {
          x += nx * d;
          y += ny * d;
          if (pend) {
            ctx.lineTo(px, py);
            pend = false;
          }
          if (first) {
            ctx.moveTo(x, y);
            first = false;
          } else ctx.lineTo(x, y);
          prevBent = true;
        } else if (first) {
          ctx.moveTo(x, y);
          first = false;
          prevBent = false;
        } else if (prevBent) {
          ctx.lineTo(x, y);
          prevBent = false;
        } else {
          pend = true;
          px = x;
          py = y;
        }
      }
      if (pend) ctx.lineTo(px, py);
      ctx.stroke();
    }
  }

  function draw(ctx, size, dt, time) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(ground, 0, 0, size.width, size.height);

    const live = [];
    for (const p of drops) {
      const age = time - p.t;
      if (age >= 0 && age < DROP_LIFE) live.push(p);
    }

    // The angle between the grids swings slowly; both also turn together a little.
    const delta = 0.1 + 0.055 * Math.sin((TAU * time) / SWING + 0.6);
    const common = theta0 + 0.0028 * time;
    const pitch = PITCH * unit;

    ctx.lineJoin = 'bevel';
    ctx.lineCap = 'butt';
    // Burgundy first, then copper on top: the copper hides the burgundy where they cross, and
    // that occlusion is what makes the fringes.
    ctx.strokeStyle = burgundyStroke;
    ctx.lineWidth = pitch * 0.62;
    traceGrid(ctx, common + delta / 2, pitch, 0, time, live);
    ctx.strokeStyle = copperStroke;
    ctx.lineWidth = pitch * 0.34;
    traceGrid(ctx, common - delta / 2, pitch * 1.012, 0, time, live);

    // A faint pale-copper light on the lake, high and to one side.
    ctx.globalCompositeOperation = 'lighter';
    const gl = ctx.createRadialGradient(size.width * 0.62, size.height * 0.18, 0, size.width * 0.62, size.height * 0.18, Math.max(size.width, size.height) * 0.6);
    gl.addColorStop(0, 'rgba(255, 170, 110, 0.1)');
    gl.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = gl;
    ctx.fillRect(0, 0, size.width, size.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(brush, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: 300,
  });
})();
