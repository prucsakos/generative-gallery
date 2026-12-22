// The Clockmaker Turns Two Copper Gratings Against Each Other in the Plum Dark: moire patterns from two fine line grids that rotate slowly
// against each other, read as a clockmaker at work, in burgundy and plum with brushed copper. A moire pattern is the broad, slow banding
// that appears when two fine, regular sets of lines overlap at a slight angle or spacing: the bands are not drawn, they come from the
// lines crossing, and they sweep and swirl as one grating turns against the other. Here the window is packed with clock dials, large to
// small. Each dial holds two gratings, one of copper lines and one of burgundy-rose lines, with slightly different spacings, turning
// slowly against each other, a few hundredths of a radian apart and drifting wider, which is what raises the broad bands. A ring of toothed copper turns round each dial like an escapement wheel, and a
// small hub marks its centre. The ground is plum, brushed with fine copper streaks.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6262;
  const CYCLE = 260;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let dials = [];
  let ground = null;
  let front = null;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const rng = Gallery.createRandom(seed);
    const packed = Gallery.packCirclesDescending(rng, size, {
      attempts: 900,
      biggest: 0.2,
      smallest: 0.075,
      power: 1.6,
      gap: 16 * unit,
    });
    dials = packed.map(function (c) {
      const dir = rng.next() < 0.5 ? -1 : 1;
      const rim = Math.max(5 * unit, c.r * 0.07);
      return {
        x: c.x, y: c.y, r: c.r - rim * 0.2,
        rim: rim,
        a0: rng.range(0, TAU),
        rel: rng.range(0.02, 0.07),
        wr: rng.range(0.0006, 0.0014),
        w0: dir * rng.range(0.018, 0.05),
        p0: rng.range(5, 7) * unit,
        teeth: Math.max(18, Math.round(c.r / (5 * unit))),
        tw: dir * rng.range(0.03, 0.08),
        tilt: rng.range(0, TAU),
      };
    });
    ground = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#2a0e22');
      g.addColorStop(1, '#14060f');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Brushed copper streaks.
      const n = Math.round(Gallery.clamp((w * h) / 900, 400, 1600));
      for (let i = 0; i < n; i++) {
        const y = rng.next() * h;
        const x = rng.next() * w;
        const len = rng.range(40, 260) * unit;
        c.fillStyle = 'rgba(200, 120, 74,' + rng.range(0.012, 0.05).toFixed(3) + ')';
        c.fillRect(x, y, len, 1);
      }
      // Dial faces: burgundy, deeper at the edge, with a copper bezel.
      for (let i = 0; i < dials.length; i++) {
        const d = dials[i];
        const f = c.createRadialGradient(d.x - d.r * 0.25, d.y - d.r * 0.3, d.r * 0.1, d.x, d.y, d.r);
        f.addColorStop(0, '#5a1430');
        f.addColorStop(1, '#2a0a1c');
        c.fillStyle = f;
        c.beginPath();
        c.arc(d.x, d.y, d.r, 0, TAU);
        c.fill();
        const bz = c.createLinearGradient(d.x - d.r, d.y - d.r, d.x + d.r, d.y + d.r);
        bz.addColorStop(0, '#f0b27e');
        bz.addColorStop(0.5, '#a9602f');
        bz.addColorStop(1, '#e0996a');
        c.strokeStyle = bz;
        c.lineWidth = Math.max(1.4, 2.4 * unit);
        c.beginPath();
        c.arc(d.x, d.y, d.r + 1.5 * unit, 0, TAU);
        c.stroke();
      }
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(10,2,8,0)');
      v.addColorStop(1, 'rgba(10,2,8,0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(255, 210, 170,' + rng.range(0.02, 0.06) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  // Adds one grating of parallel lines, chord by chord, to a path: no clipping is needed, since each line stops at the dial's edge.
  function grating(path, d, angle, spacing) {
    const nx = Math.cos(angle);
    const ny = Math.sin(angle);
    const dx = -ny;
    const dy = nx;
    const n = Math.floor(d.r / spacing);
    for (let k = -n; k <= n; k++) {
      const off = k * spacing;
      const half = Math.sqrt(Math.max(0, d.r * d.r - off * off));
      const cx = d.x + nx * off;
      const cy = d.y + ny * off;
      path.moveTo(cx - dx * half, cy - dy * half);
      path.lineTo(cx + dx * half, cy + dy * half);
    }
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(ground, 0, 0, size.width, size.height);
    const lw = Math.max(1, 1.35 * unit);
    ctx.lineWidth = lw;
    const pa = new Path2D();
    const pb = new Path2D();
    const teeth = new Path2D();
    const hubs = new Path2D();
    for (let i = 0; i < dials.length; i++) {
      const d = dials[i];
      grating(pa, d, d.a0 + d.w0 * time, d.p0);
      grating(pb, d, d.a0 + d.w0 * time + d.rel + d.wr * time, d.p0 * 1.02);
      // The escapement ring: short teeth just outside the dial, turning.
      const ro = d.r + 2.5 * unit;
      const th = d.rim * 0.8;
      for (let k = 0; k < d.teeth; k++) {
        const a = d.tilt + d.tw * time + (k / d.teeth) * TAU;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        teeth.moveTo(d.x + ca * ro, d.y + sa * ro);
        teeth.lineTo(d.x + ca * (ro + th), d.y + sa * (ro + th));
      }
      hubs.moveTo(d.x + 3.2 * unit, d.y);
      hubs.arc(d.x, d.y, 3.2 * unit, 0, TAU);
    }
    ctx.strokeStyle = 'rgba(216, 138, 86, 0.85)';
    ctx.stroke(pa);
    ctx.strokeStyle = 'rgba(190, 56, 92, 0.8)';
    ctx.stroke(pb);
    ctx.lineWidth = Math.max(1.4, 2 * unit);
    ctx.strokeStyle = 'rgba(224, 150, 96, 0.9)';
    ctx.stroke(teeth);
    ctx.fillStyle = '#f0b884';
    ctx.fill(hubs);
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
