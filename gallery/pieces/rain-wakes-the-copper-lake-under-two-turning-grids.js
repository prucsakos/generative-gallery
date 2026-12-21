// Rain Wakes the Copper Lake Under Two Turning Grids: moire patterns from two fine line grids that
// rotate slowly against each other. One grid of burgundy lines and one of brushed-copper lines lie
// over a plum ground. Where two grids of lines lie almost parallel, broad fringes appear that are
// in neither grid (moire); the fringes are wide where the angle between the grids is small and
// tight where it is large, and they swing as the angle slowly drifts. Rain adds ripples: each
// raindrop sends a ring across the pane that pushes every line sideways by a small, travelling,
// fading amount, and because the moire magnifies any bend in the lines, each ring is seen as a
// wide, bright wake on the lake.
//
// The two grids are drawn once each, as a sheet of straight lines, and turned each frame. Only where a ring is
// passing, inside a circle around each live drop, the pane is repainted and the lines are drawn again bent, so the
// cost of a frame follows the rain and not the number of lines. Every frame is a pure function of `time`, so a
// resize only rebuilds the layout.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 4417;
  const PITCH = 5.6; // line spacing in css px, times `unit`
  const SWING = 240; // seconds for the angle between the grids to swing once
  const STEP = 7; // px between sample points along a line, inside a ring
  const COARSE = 56; // px between sample points where no ring reaches: the line is straight there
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
  let sheetA = null;
  let sheetB = null;
  let sheetSize = 0;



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

    ground = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#12050f');
      g.addColorStop(0.55, '#0d030b');
      g.addColorStop(1, '#080208');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });

    // The brushed look: fine horizontal streaks of light and dark laid over the whole pane, plus
    // the soft vignette that fades the corners.
    brush = Gallery.layer(ctx, function (c) {
      const n = Math.round(Gallery.clamp((w * h) / 900, 500, 2200));
      for (let i = 0; i < n; i++) {
        const y = rng.next() * h;
        const x = rng.next() * w;
        const len = rng.range(40, 260);
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 200, 150,' + rng.range(0.012, 0.05) + ')' : 'rgba(0, 0, 0,' + rng.range(0.04, 0.12) + ')';
        c.fillRect(x, y, len, 1);
      }
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(8, 0, 6, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });

    burgundyStroke = 'rgba(128, 22, 60, 0.97)';
    copperStroke = 'rgba(214, 138, 86, 0.9)';
    // The two sheets of straight lines, big enough to cover the window at any turn.
    const pitch = PITCH * unit;
    sheetSize = Math.hypot(w, h) + 40;
    sheetA = makeSheet(ctx, pitch, pitch * 0.62, burgundyStroke);
    sheetB = makeSheet(ctx, pitch * 1.012, pitch * 0.34, copperStroke);
  }

  // A square sheet of parallel horizontal lines, `pitch` apart and `width` thick, centred on the middle line.
  function makeSheet(ctx, pitch, width, colour) {
    const scale = ctx.canvas.width / w;
    const sheet = document.createElement('canvas');
    sheet.width = Math.ceil(sheetSize * scale);
    sheet.height = Math.ceil(sheetSize * scale);
    const c = sheet.getContext('2d');
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.fillStyle = colour;
    const lines = Math.ceil(sheetSize / 2 / pitch);
    for (let k = -lines; k <= lines; k++) c.fillRect(0, sheetSize / 2 + k * pitch - width / 2, sheetSize, width);
    return sheet;
  }

  function placeSheet(ctx, sheet, ang) {
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(ang);
    ctx.drawImage(sheet, -sheetSize / 2, -sheetSize / 2, sheetSize, sheetSize);
    ctx.restore();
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
    ctx.beginPath();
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
      let pen = false;
      let s = s0;
      for (;;) {
        const ss = s > s1 ? s1 : s;
        let x = bx + dxn * ss;
        let y = by + dyn * ss;
        // Only the stretches near a ring are drawn here; the rest of the line is in the sheet below.
        let near = false;
        for (let k = 0; k < live.length; k++) {
          const p = live[k];
          const m = p.reach + COARSE;
          if (x > p.x - m && x < p.x + m && y > p.y - m && y < p.y + m) { near = true; break; }
        }
        if (near) {
          const d = ripple(x, y, time, live);
          x += nx * d;
          y += ny * d;
          if (!pen) { ctx.moveTo(x, y); pen = true; } else ctx.lineTo(x, y);
        } else if (pen) {
          ctx.lineTo(x, y);
          pen = false;
        }
        if (s >= s1) break;
        s += near ? STEP : COARSE;
      }
    }
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(ground, 0, 0, size.width, size.height);

    const live = [];
    for (const p of drops) {
      const age = time - p.t;
      if (age >= 0 && age < DROP_LIFE) {
        p.reach = WAVE_SPEED * unit * age + BAND * unit * 2;
        live.push(p);
      }
    }

    // The angle between the grids swings slowly; both also turn together a little.
    const delta = 0.1 + 0.055 * Math.sin((TAU * time) / SWING + 0.6);
    const common = theta0 + 0.0028 * time;
    const pitch = PITCH * unit;

    // Burgundy first, then copper on top: the copper hides the burgundy where they cross, and
    // that occlusion is what makes the fringes.
    const a1 = common + delta / 2;
    const a2 = common - delta / 2;
    placeSheet(ctx, sheetA, a1);
    placeSheet(ctx, sheetB, a2);
    if (live.length) {
      // Inside a circle around each live drop, repaint the pane and draw both grids again, bent by the rain.
      ctx.save();
      ctx.beginPath();
      for (const p of live) {
        ctx.moveTo(p.x + p.reach, p.y);
        ctx.arc(p.x, p.y, p.reach, 0, TAU);
      }
      ctx.clip();
      ctx.drawImage(ground, 0, 0, size.width, size.height);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'butt';
      ctx.strokeStyle = burgundyStroke;
      ctx.lineWidth = pitch * 0.62;
      traceGrid(ctx, a1, pitch, 0, time, live);
      ctx.strokeStyle = copperStroke;
      ctx.lineWidth = pitch * 0.34;
      traceGrid(ctx, a2, pitch * 1.012, 0, time, live);
      ctx.restore();
    }

    // A faint pale-copper light on the lake, high and to one side.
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
