// The Ivory Flocks Hang Their Slow Curtains Across the Indigo Night: a boids flocking
// simulation, read as northern lights. Boids are small agents that each follow three
// rules about their neighbours: steer away from any that are too close (separation), turn
// to match their heading (alignment), and drift towards their middle (cohesion). From
// nothing more than that a crowd moves as a flock. Here 960 boids make three flocks, each held
// to a sinuous band of the sky by a gentle spring, and each flock keeps to its own
// kind: the upper and lower bands stream rightwards, the middle one leftwards. Every boid
// hangs a faint ivory ray upward from where it is, brightest at the bottom, like the lower
// edge of an aurora curtain. A flock's motion therefore folds and ripples its curtain
// as the boids bunch, spread and turn, and where many rays overlap the light builds up. Stars
// and a dark ridge complete the night.
//
// Neighbours are found with a grid, only within a flock, and the sky wraps at its sides. The
// rays are one small gradient sprite, drawn a boid at a time. The piece fades and restarts
// every 220 seconds.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 9276;
  const FLOCKS = 3;
  const PER_FLOCK = 320;
  const VIEW = 78; // how far a boid sees, pixels
  const CROWD = 24; // closer than this and a boid steers away
  const ALIGN = 1.3; // per second
  const COHERE = 0.2;
  const SEPARATE = 70;
  const SPRING = 0.55; // pull towards the flock's band, per second squared
  const CRUISE = 0.4; // pull towards the flock's own direction of travel, per second
  const SPEED = 46; // pixels per second a boid cruises at
  const CYCLE_SECONDS = 220;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  // Each flock: where its band sits (share of the height), its swell, its direction, its ray length.
  const BANDS = [
    { y: 0.36, amp: 0.07, dir: 1, ray: 0.28, k: 2.3, phase: random.range(0, TAU) },
    { y: 0.5, amp: 0.06, dir: -1, ray: 0.24, k: 3.1, phase: random.range(0, TAU) },
    { y: 0.62, amp: 0.05, dir: 1, ray: 0.18, k: 2.7, phase: random.range(0, TAU) },
  ];

  let w = 0;
  let h = 0;
  let unit = 1;
  let n = 0;
  let px, py, vx, vy, flock, lenMul;
  let gridCols = 0;
  let gridRows = 0;
  let cellOf = null;
  let cellHead = null;
  let cellNext = null;
  let sky = null;
  let ridge = null;
  let veil = null;
  let sprite = null;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  function bandY(f, x, time) {
    const b = BANDS[f];
    // A swell that drifts along the band, so the curtain's hem is never still.
    return h * (b.y + b.amp * Math.sin((x / w) * TAU * b.k * 0.5 + time * 0.07 * b.dir + b.phase) + 0.4 * b.amp * Math.sin((x / w) * TAU * 1.3 - time * 0.04 + b.phase * 2));
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    n = FLOCKS * PER_FLOCK;
    px = new Float32Array(n);
    py = new Float32Array(n);
    vx = new Float32Array(n);
    vy = new Float32Array(n);
    flock = new Uint8Array(n);
    lenMul = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const f = Math.floor(i / PER_FLOCK);
      flock[i] = f;
      px[i] = random.next() * w;
      py[i] = bandY(f, px[i], 0) + random.range(-30, 30) * unit;
      vx[i] = BANDS[f].dir * SPEED * unit * random.range(0.7, 1.2);
      vy[i] = random.range(-8, 8);
      lenMul[i] = random.range(0.55, 1.25);
    }
    gridCols = Math.ceil(w / VIEW);
    gridRows = Math.ceil(h / VIEW);
    cellOf = new Int32Array(n);
    cellHead = new Int32Array(gridCols * gridRows);
    cellNext = new Int32Array(n);

    // The ray: bright at the bottom, fading to nothing at the top.
    sprite = document.createElement('canvas');
    sprite.width = 4;
    sprite.height = 128;
    const sc = sprite.getContext('2d');
    const g = sc.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(244, 238, 215, 0)');
    g.addColorStop(0.7, 'rgba(244, 238, 215, 0.35)');
    g.addColorStop(1, 'rgba(244, 238, 215, 1)');
    sc.fillStyle = g;
    sc.fillRect(1, 0, 2, 128);

    sky = layer(ctx, function (c) {
      const gr = c.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#04061a');
      gr.addColorStop(0.55, '#0a1033');
      gr.addColorStop(1, '#121a50');
      c.fillStyle = gr;
      c.fillRect(0, 0, w, h);
      const rng = Gallery.createRandom(seed + 3);
      for (let i = 0; i < 320; i++) {
        c.fillStyle = 'rgba(244, 238, 215, ' + (0.1 + 0.5 * rng.next()) + ')';
        const s = rng.next() < 0.06 ? 1.8 : 1;
        c.fillRect(rng.next() * w, rng.next() * h * 0.85, s, s);
      }
    });
    ridge = layer(ctx, function (c) {
      for (let k = 0; k < 2; k++) {
        c.fillStyle = k === 0 ? '#0a0f30' : '#03041a';
        c.beginPath();
        c.moveTo(0, h);
        for (let x = 0; x <= w; x += 6) {
          const u = x / w;
          const y = h * (k === 0 ? 0.87 : 0.93) - h * (k === 0 ? 0.05 : 0.035) * (Math.sin(u * 7 + k * 3) * 0.6 + Math.sin(u * 17 + k) * 0.25 + Math.abs(Math.sin(u * 3.1)) * 0.5);
          c.lineTo(x, y);
        }
        c.lineTo(w, h);
        c.fill();
      }
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(1, 2, 14, 0.66)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function wrapDelta(d) {
    if (d > w / 2) return d - w;
    if (d < -w / 2) return d + w;
    return d;
  }

  function step(dt, time) {
    // Sort the boids into grid cells.
    cellHead.fill(-1);
    for (let i = 0; i < n; i++) {
      const cx = clamp(Math.floor(px[i] / VIEW), 0, gridCols - 1);
      const cy = clamp(Math.floor(py[i] / VIEW), 0, gridRows - 1);
      const c = cy * gridCols + cx;
      cellOf[i] = c;
      cellNext[i] = cellHead[c];
      cellHead[c] = i;
    }
    const view2 = VIEW * unit * (VIEW * unit);
    const crowd2 = CROWD * unit * (CROWD * unit);
    for (let i = 0; i < n; i++) {
      const f = flock[i];
      const cx = cellOf[i] % gridCols;
      const cy = (cellOf[i] / gridCols) | 0;
      let cnt = 0;
      let mx = 0;
      let my = 0;
      let mvx = 0;
      let mvy = 0;
      let sx = 0;
      let sy = 0;
      for (let oy = -1; oy <= 1; oy++) {
        const gy = cy + oy;
        if (gy < 0 || gy >= gridRows) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const gx = (cx + ox + gridCols) % gridCols;
          for (let j = cellHead[gy * gridCols + gx]; j !== -1; j = cellNext[j]) {
            if (j === i || flock[j] !== f) continue;
            const dx = wrapDelta(px[j] - px[i]);
            const dy = py[j] - py[i];
            const d2 = dx * dx + dy * dy;
            if (d2 > view2) continue;
            cnt++;
            mx += dx;
            my += dy;
            mvx += vx[j];
            mvy += vy[j];
            if (d2 < crowd2 && d2 > 0.01) {
              sx -= dx / d2;
              sy -= dy / d2;
            }
          }
        }
      }
      let ax = 0;
      let ay = 0;
      if (cnt > 0) {
        ax += (mvx / cnt - vx[i]) * ALIGN + (mx / cnt) * COHERE + sx * SEPARATE * unit * unit;
        ay += (mvy / cnt - vy[i]) * ALIGN + (my / cnt) * COHERE + sy * SEPARATE * unit * unit;
      }
      // Keep to the band, and keep to the flock's way.
      ay += (bandY(f, px[i], time) - py[i]) * SPRING;
      ax += (BANDS[f].dir * SPEED * unit - vx[i]) * CRUISE;
      vx[i] += ax * dt;
      vy[i] += ay * dt;
      const sp = Math.hypot(vx[i], vy[i]);
      const maxS = SPEED * unit * 1.5;
      const minS = SPEED * unit * 0.45;
      if (sp > maxS) {
        vx[i] *= maxS / sp;
        vy[i] *= maxS / sp;
      } else if (sp < minS && sp > 0.001) {
        vx[i] *= minS / sp;
        vy[i] *= minS / sp;
      }
    }
    for (let i = 0; i < n; i++) {
      px[i] += vx[i] * dt;
      py[i] += vy[i] * dt;
      if (px[i] < 0) px[i] += w;
      else if (px[i] >= w) px[i] -= w;
    }
  }

  function draw(ctx, size, dt, time) {
    // Two small steps a frame keep the flocks steady.
    step(dt * 0.5, time);
    step(dt * 0.5, time);

    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sky, 0, 0, size.width, size.height);

    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const b = BANDS[flock[i]];
      const len = b.ray * size.height * lenMul[i];
      // A ray brightens where the boid is moving more briskly.
      const sp = Math.hypot(vx[i], vy[i]) / (SPEED * unit);
      ctx.globalAlpha = clamp(0.17 + 0.1 * sp, 0.14, 0.34);
      ctx.drawImage(sprite, px[i] - 2 * unit, py[i] - len, 4 * unit, len);
    }
    // A bright point at each boid's foot, drawn as one path.
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = 'rgb(244, 238, 215)';
    ctx.beginPath();
    for (let i = 0; i < n; i++) ctx.rect(px[i] - 0.6, py[i] - 0.6, 1.4 * unit, 1.4 * unit);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(ridge, 0, 0, size.width, size.height);
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: CYCLE_SECONDS,
  });
})();
