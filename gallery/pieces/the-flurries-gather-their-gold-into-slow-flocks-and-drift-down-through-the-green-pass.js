// The Flurries Gather Their Gold Into Slow Flocks and Drift Down Through the Green Pass: a boids flocking simulation, read as snow falling on a
// mountain pass, in muted greens and gold. Boids are the classic model of a flock: each bird steers by three rules that look only at its
// neighbours, to match their heading, to move toward their middle, and to keep a little apart from any that are too close. No bird leads, yet
// the whole flock moves as one. Here the birds are flakes. Each is pulled down at its own slow speed and blown sideways by a wind that drifts and
// gusts, and on top of that it follows the three rules, so the flakes do not fall as a curtain but gather into loose flurries that swirl, stream
// down the pass and come apart again. There are three flocks, far, middle and near, that never meet: the near flakes are larger, faster and
// brighter, which gives the fall its depth. Behind them stand three ridges in muted greens, lit gold at the horizon; before them, the dark pines.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 5757;
  const CYCLE = 260;
  const LAYERS = [
    { count: 380, fall: 22, wind: 10, size: 1.0, alpha: 0.5, trail: 0.12, colour: '214, 196, 128' },
    { count: 330, fall: 38, wind: 16, size: 1.5, alpha: 0.7, trail: 0.12, colour: '232, 212, 140' },
    { count: 240, fall: 62, wind: 24, size: 2.3, alpha: 0.9, trail: 0.1, colour: '250, 232, 168' },
  ];
  const RANGE = 78; // how far a flake looks for neighbours, in pixels
  const CLOSE = 15; // how close is too close
  const ALIGN = 2.2;
  const COHERE = 0.7;
  const SEPARATE = 7;
  const RELAX = 0.35; // how fast a flake returns to its own fall and the wind

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);

  let w = 0;
  let h = 0;
  let unit = 1;
  let flocks = [];
  let back = null;
  let front = null;
  let rng = Gallery.createRandom(seed);

  function makeFlock(L) {
    const x = new Float32Array(L.count);
    const y = new Float32Array(L.count);
    const vx = new Float32Array(L.count);
    const vy = new Float32Array(L.count);
    for (let i = 0; i < L.count; i++) {
      x[i] = rng.next() * w;
      y[i] = rng.next() * h;
      vx[i] = rng.range(-8, 8) * unit;
      vy[i] = L.fall * unit * rng.range(0.8, 1.2);
    }
    return { L: L, x: x, y: y, vx: vx, vy: vy, cols: 0, rows: 0, head: null, next: null };
  }

  function ridgePath(c, base, amp, seedShift, col, edge) {
    const a1 = seedShift;
    const a2 = seedShift * 1.7;
    const a3 = seedShift * 2.9;
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(0, h);
    const pts = [];
    for (let x = 0; x <= w; x += 4) {
      const u = x / w;
      // High at both sides, a low pass in the middle.
      const e = Math.abs(u - 0.5) * 2;
      const y = h * (base - amp * Math.pow(e, 1.15)) - h * amp * 0.12 * Math.sin(u * 17 + a1) - h * amp * 0.05 * Math.sin(u * 41 + a2) - h * amp * 0.025 * Math.sin(u * 97 + a3);
      pts.push([x, y]);
      c.lineTo(x, y);
    }
    c.lineTo(w, h);
    c.closePath();
    c.fill();
    c.strokeStyle = edge;
    c.lineWidth = Math.max(1, unit);
    c.beginPath();
    for (let i = 0; i < pts.length; i++) { if (i === 0) c.moveTo(pts[i][0], pts[i][1]); else c.lineTo(pts[i][0], pts[i][1]); }
    c.stroke();
    return pts;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Gallery.unitOf ? Gallery.unitOf(w, h) : Math.max(0.8, Math.min(w, h) / 800);
    rng = Gallery.createRandom(seed);
    flocks = LAYERS.map(makeFlock);
    back = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0b1610');
      g.addColorStop(0.55, '#1f2e1e');
      g.addColorStop(1, '#6a6a3a');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // A low gold light at the middle of the pass.
      const glow = c.createRadialGradient(w / 2, h * 0.62, 0, w / 2, h * 0.62, h * 0.7);
      glow.addColorStop(0, 'rgba(222, 190, 96, 0.4)');
      glow.addColorStop(1, 'rgba(222, 190, 96, 0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
      ridgePath(c, 0.6, 0.3, 1.3, 'rgba(64, 84, 56, 0.92)', 'rgba(222, 200, 120, 0.4)');
      ridgePath(c, 0.74, 0.3, 4.1, 'rgba(40, 58, 40, 0.96)', 'rgba(214, 190, 110, 0.28)');
      ridgePath(c, 0.88, 0.26, 2.2, 'rgba(24, 38, 28, 1)', 'rgba(200, 180, 104, 0.2)');
    });
    front = Gallery.layer(ctx, function (c) {
      // Dark pines along the bottom.
      c.fillStyle = '#08110b';
      c.beginPath();
      c.moveTo(0, h);
      c.lineTo(0, h * 0.95);
      c.lineTo(w, h * 0.95);
      c.lineTo(w, h);
      c.closePath();
      c.fill();
      const pines = Math.round(w / (26 * unit));
      for (let i = 0; i < pines; i++) {
        const px = (i + rng.range(0.1, 0.9)) * (w / pines);
        const ph = h * rng.range(0.08, 0.2) * (0.6 + 0.9 * Math.abs(px / w - 0.5));
        const pw = ph * rng.range(0.3, 0.42);
        const base = h * 0.965;
        c.fillStyle = rng.next() < 0.5 ? '#0a150d' : '#0c1a10';
        for (let tier = 0; tier < 4; tier++) {
          const f0 = tier / 4;
          const f1 = (tier + 1.35) / 4;
          const ty = base - ph * (1 - f0);
          const by = base - ph * (1 - Math.min(1, f1));
          const half = pw * (0.35 + 0.65 * f1);
          c.beginPath();
          c.moveTo(px, ty - ph * 0.03);
          c.lineTo(px - half, by);
          c.lineTo(px + half, by);
          c.closePath();
          c.fill();
        }
      }
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(2, 6, 3, 0)');
      v.addColorStop(1, 'rgba(2, 6, 3, 0.5)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const k = Math.round(Gallery.clamp((w * h) / 24, 6000, 40000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = rng.next() < 0.5 ? 'rgba(240, 226, 170,' + rng.range(0.02, 0.06) + ')' : 'rgba(0, 0, 0,' + rng.range(0.08, 0.18) + ')';
        c.fillRect(rng.next() * w, rng.next() * h, 1, 1);
      }
    });
  }

  function stepFlock(f, dt, time) {
    const L = f.L;
    const n = L.count;
    const range = RANGE * unit;
    const close = CLOSE * unit;
    const cols = Math.max(1, Math.ceil(w / range));
    const rows = Math.max(1, Math.ceil(h / range));
    if (!f.head || f.cols !== cols || f.rows !== rows) {
      f.cols = cols;
      f.rows = rows;
      f.head = new Int32Array(cols * rows);
      f.next = new Int32Array(n);
    }
    f.head.fill(-1);
    for (let i = 0; i < n; i++) {
      const cx = Math.min(cols - 1, Math.max(0, (f.x[i] / range) | 0));
      const cy = Math.min(rows - 1, Math.max(0, (f.y[i] / range) | 0));
      const k = cy * cols + cx;
      f.next[i] = f.head[k];
      f.head[k] = i;
    }
    const r2 = range * range;
    const c2 = close * close;
    for (let i = 0; i < n; i++) {
      const xi = f.x[i];
      const yi = f.y[i];
      const cx = Math.min(cols - 1, Math.max(0, (xi / range) | 0));
      const cy = Math.min(rows - 1, Math.max(0, (yi / range) | 0));
      let cnt = 0;
      let svx = 0;
      let svy = 0;
      let sx = 0;
      let sy = 0;
      let px = 0;
      let py = 0;
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        if (gy < 0 || gy >= rows) continue;
        for (let gx = cx - 1; gx <= cx + 1; gx++) {
          if (gx < 0 || gx >= cols) continue;
          for (let j = f.head[gy * cols + gx]; j !== -1; j = f.next[j]) {
            if (j === i) continue;
            const dx = f.x[j] - xi;
            const dy = f.y[j] - yi;
            const d2 = dx * dx + dy * dy;
            if (d2 > r2) continue;
            cnt++;
            svx += f.vx[j];
            svy += f.vy[j];
            sx += dx;
            sy += dy;
            if (d2 < c2 && d2 > 0) {
              const d = Math.sqrt(d2);
              px -= (dx / d) * (close - d);
              py -= (dy / d) * (close - d);
            }
          }
        }
      }
      // The wind and the flake's own fall.
      const wind = L.wind * unit * (Math.sin(time * 0.11 + yi * 0.004) + 0.6 * Math.sin(time * 0.23 + xi * 0.003 + 1.7));
      const tx = wind;
      const ty = L.fall * unit;
      let ax = (tx - f.vx[i]) * RELAX;
      let ay = (ty - f.vy[i]) * RELAX;
      if (cnt > 0) {
        ax += ALIGN * (svx / cnt - f.vx[i]) + COHERE * (sx / cnt);
        ay += ALIGN * (svy / cnt - f.vy[i]) + COHERE * (sy / cnt);
        ax += SEPARATE * px;
        ay += SEPARATE * py;
      }
      f.vx[i] += ax * dt;
      f.vy[i] += ay * dt;
      // Keep a flake from running away: flakes fall, and never faster than twice their own speed.
      const vmax = L.fall * unit * 2;
      const sp = Math.hypot(f.vx[i], f.vy[i]);
      if (sp > vmax) { f.vx[i] *= vmax / sp; f.vy[i] *= vmax / sp; }
      if (f.vy[i] < L.fall * unit * 0.25) f.vy[i] = L.fall * unit * 0.25;
    }
    for (let i = 0; i < n; i++) {
      f.x[i] += f.vx[i] * dt;
      f.y[i] += f.vy[i] * dt;
      if (f.x[i] < -10) f.x[i] += w + 20;
      else if (f.x[i] > w + 10) f.x[i] -= w + 20;
      if (f.y[i] > h * 0.97) {
        f.y[i] = -8;
        f.x[i] = rng.next() * w;
        f.vx[i] = rng.range(-8, 8) * unit;
        f.vy[i] = L.fall * unit;
      }
    }
  }

  function draw(ctx, size, dt, time) {
    const d = Math.min(dt, 0.05);
    for (let k = 0; k < flocks.length; k++) stepFlock(flocks[k], d, time);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    ctx.lineCap = 'round';
    for (let k = 0; k < flocks.length; k++) {
      const f = flocks[k];
      const L = f.L;
      const path = new Path2D();
      for (let i = 0; i < L.count; i++) {
        path.moveTo(f.x[i], f.y[i]);
        path.lineTo(f.x[i] - f.vx[i] * L.trail, f.y[i] - f.vy[i] * L.trail);
      }
      ctx.strokeStyle = 'rgba(' + L.colour + ',' + L.alpha + ')';
      ctx.lineWidth = Math.max(1, L.size * unit);
      ctx.stroke(path);
    }
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
