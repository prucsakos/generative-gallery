// The Starlings Gather Their Gold Before the Green Storm: a boids flocking simulation. A boid is
// one bird that follows three rules about the birds near it: steer away from any that is too
// close (separation), steer to match their heading (alignment), steer toward their middle
// (cohesion). Nothing leads, yet the flock moves as one. Here about 1,500 birds start spread over
// the whole sky. A slow swell then pulls them toward a drifting storm-eye until they wheel in a
// dense, turning ring, and it relaxes again before the piece fades and restarts. Birds in thin
// company are muted green; birds in a crowd are gold. Short fading trails show the wheeling.
//
// The sky is a green-black storm with a thin band of gold light at the horizon, over a dark field.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 2718;
  const CYCLE = 160; // seconds: the gathering swells to a peak at half this and relaxes
  const BUCKETS = 7;
  const ALIGN = 0.035;
  const COHERE = 0.0003;
  const SEPARATE = 0.2;
  const STIR = 0.02; // strength of the slow stirring field that keeps the flock from clumping
  const FADE = 0.07; // how much of the trail is wiped each frame

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const thumb = document.documentElement.classList.contains('is-thumb');

  let w = 0;
  let h = 0;
  let unit = 1;
  let n = 0;
  let PX, PY, VX, VY, CNT, NEXT;
  let head, gridW, gridH;
  let perception;
  let sepRadius;
  let sky = null;
  let ground = null;
  let trail = null;
  let trailCtx = null;
  let clouds = [];
  let rng;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function mix(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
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

  const SPARSE = [118, 152, 112]; // muted green
  const DENSE = [224, 184, 84]; // gold
  const COLOURS = [];
  for (let b = 0; b < BUCKETS; b++) COLOURS.push(mix(SPARSE, DENSE, b / (BUCKETS - 1)));

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    rng = Gallery.createRandom(seed);
    perception = 40 * unit;
    sepRadius = 22 * unit;
    n = thumb ? 400 : Math.round(clamp((w * h) / 700, 500, 1700));

    PX = new Float32Array(n);
    PY = new Float32Array(n);
    VX = new Float32Array(n);
    VY = new Float32Array(n);
    CNT = new Uint8Array(n);
    NEXT = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      PX[i] = rng.next() * w;
      PY[i] = rng.next() * h;
      const a = rng.range(0, TAU);
      const s = rng.range(0.9, 1.4) * unit;
      VX[i] = Math.cos(a) * s;
      VY[i] = Math.sin(a) * s;
    }
    gridW = Math.ceil(w / perception) + 1;
    gridH = Math.ceil(h / perception) + 1;
    head = new Int32Array(gridW * gridH);

    clouds = [];
    for (let k = 0; k < 6; k++) {
      clouds.push({ x: rng.range(0.1, 0.9), y: rng.range(0.05, 0.55), r: rng.range(0.25, 0.45), sx: rng.range(0.012, 0.03), sy: rng.range(0.01, 0.02), p: rng.range(0, TAU) });
    }

    sky = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#060b09');
      g.addColorStop(0.4, '#152019');
      g.addColorStop(0.66, '#33412c');
      g.addColorStop(0.77, '#9a8236');
      g.addColorStop(0.82, '#3a3f22');
      g.addColorStop(1, '#0a0f0b');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const glow = c.createRadialGradient(w * 0.68, h * 0.78, 0, w * 0.68, h * 0.78, Math.max(w, h) * 0.5);
      glow.addColorStop(0, 'rgba(236, 196, 100, 0.5)');
      glow.addColorStop(0.3, 'rgba(170, 150, 70, 0.2)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
    });

    ground = layer(ctx, function (c) {
      // A low dark field with a rolling edge, and a faint gold rim where the light touches it.
      const waves = [];
      for (let k = 0; k < 4; k++) waves.push({ f: 1.2 * Math.pow(1.9, k), p: rng.range(0, TAU), a: Math.pow(0.5, k) });
      const edge = function (x) {
        let v = 0;
        for (const q of waves) v += q.a * Math.sin(x * q.f * Math.PI + q.p);
        return h * (0.86 + 0.025 * v);
      };
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w + 3; x += 3) c.lineTo(x, edge(x / w));
      c.lineTo(w + 3, h);
      c.closePath();
      c.fillStyle = '#050805';
      c.fill();
      c.beginPath();
      for (let x = 0; x <= w + 3; x += 3) {
        if (x === 0) c.moveTo(x, edge(x / w));
        else c.lineTo(x, edge(x / w));
      }
      c.strokeStyle = 'rgba(214, 180, 90, 0.28)';
      c.lineWidth = 1.2;
      c.stroke();
      const v = c.createRadialGradient(w / 2, h * 0.5, Math.min(w, h) * 0.35, w / 2, h * 0.5, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.7)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });

    trail = document.createElement('canvas');
    trail.width = ctx.canvas.width;
    trail.height = ctx.canvas.height;
    trailCtx = trail.getContext('2d');
    trailCtx.setTransform(ctx.getTransform());

    for (let s = 0; s < 140; s++) step(s / 60);
  }

  // The swell: 0 at the start and end of a cycle, 1 at the middle.
  function gather(time) {
    return 0.5 - 0.5 * Math.cos((TAU * (time % CYCLE)) / CYCLE);
  }

  function step(time) {
    const g = gather(time);
    const R = perception;
    const sx = w * (0.5 + 0.1 * Math.sin(time * 0.05));
    const sy = h * (0.46 + 0.07 * Math.sin(time * 0.037 + 1));
    const short = Math.min(w, h);
    const ringR = short * (0.5 - 0.31 * g);
    const maxSpeed = 1.55 * unit;
    const minSpeed = 0.85 * unit;

    head.fill(-1);
    for (let i = 0; i < n; i++) {
      const c = clamp((PY[i] / R) | 0, 0, gridH - 1) * gridW + clamp((PX[i] / R) | 0, 0, gridW - 1);
      NEXT[i] = head[c];
      head[c] = i;
    }

    const R2 = R * R;
    for (let i = 0; i < n; i++) {
      const x = PX[i];
      const y = PY[i];
      const gx = clamp((x / R) | 0, 0, gridW - 1);
      const gy = clamp((y / R) | 0, 0, gridH - 1);
      let cnt = 0;
      let avx = 0;
      let avy = 0;
      let acx = 0;
      let acy = 0;
      let ax = 0;
      let ay = 0;
      for (let oy = -1; oy <= 1; oy++) {
        const yy = gy + oy;
        if (yy < 0 || yy >= gridH) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const xx = gx + ox;
          if (xx < 0 || xx >= gridW) continue;
          for (let j = head[yy * gridW + xx]; j !== -1; j = NEXT[j]) {
            if (j === i) continue;
            const dx = PX[j] - x;
            const dy = PY[j] - y;
            const d2 = dx * dx + dy * dy;
            if (d2 >= R2) continue;
            cnt++;
            avx += VX[j];
            avy += VY[j];
            acx += dx;
            acy += dy;
            if (d2 < sepRadius * sepRadius && d2 > 0.01) {
              const d = Math.sqrt(d2);
              const k = ((1 - d / sepRadius) * SEPARATE) / d;
              ax -= dx * k * sepRadius * 0.12;
              ay -= dy * k * sepRadius * 0.12;
            }
          }
        }
      }
      CNT[i] = cnt > 255 ? 255 : cnt;
      if (cnt > 0) {
        ax += (avx / cnt - VX[i]) * ALIGN + (acx / cnt) * COHERE;
        ay += (avy / cnt - VY[i]) * ALIGN + (acy / cnt) * COHERE;
      }

      // A slow stirring field of wind, strongest when the flock is loose.
      const wa = Math.sin(x * 0.006 + time * 0.11) * 3 + Math.cos(y * 0.007 - time * 0.09) * 3;
      ax += Math.cos(wa) * STIR * (1 - 0.7 * g);
      ay += Math.sin(wa) * STIR * (1 - 0.7 * g);

      // The storm-eye: draw the flock toward a ring about it, and turn it.
      if (g > 0.001) {
        const ex = x - sx;
        const ey = y - sy;
        const d = Math.sqrt(ex * ex + ey * ey) + 1;
        const pull = ((d - ringR) / short) * 0.07 * g;
        ax -= (ex / d) * pull;
        ay -= (ey / d) * pull;
        ax += (-ey / d) * 0.018 * g;
        ay += (ex / d) * 0.018 * g;
      }

      let vx = VX[i] + ax;
      let vy = VY[i] + ay;
      const sp = Math.sqrt(vx * vx + vy * vy);
      if (sp > maxSpeed) {
        vx *= maxSpeed / sp;
        vy *= maxSpeed / sp;
      } else if (sp < minSpeed) {
        const k = sp < 0.0001 ? 0 : minSpeed / sp;
        vx = sp < 0.0001 ? minSpeed : vx * k;
        vy *= k;
      }
      VX[i] = vx;
      VY[i] = vy;
    }
    for (let i = 0; i < n; i++) {
      let x = PX[i] + VX[i];
      let y = PY[i] + VY[i];
      if (x < 0) x += w;
      else if (x >= w) x -= w;
      if (y < 0) y += h;
      else if (y >= h) y -= h;
      PX[i] = x;
      PY[i] = y;
    }
  }

  function draw(ctx, size, dt, time) {
    step(time);

    // Fade the old trail, then lay this frame's birds on it.
    trailCtx.globalCompositeOperation = 'destination-out';
    trailCtx.fillStyle = 'rgba(0, 0, 0,' + FADE + ')';
    trailCtx.fillRect(0, 0, size.width, size.height);
    trailCtx.globalCompositeOperation = 'source-over';

    const paths = [];
    for (let b = 0; b < BUCKETS; b++) paths.push(new Path2D());
    const tail = 2.4;
    for (let i = 0; i < n; i++) {
      const b = clamp(((CNT[i] / 24) * (BUCKETS - 1)) | 0, 0, BUCKETS - 1);
      paths[b].moveTo(PX[i] - VX[i] * tail, PY[i] - VY[i] * tail);
      paths[b].lineTo(PX[i], PY[i]);
    }
    trailCtx.lineCap = 'round';
    trailCtx.lineWidth = 1.7 * unit;
    for (let b = 0; b < BUCKETS; b++) {
      const c = COLOURS[b];
      trailCtx.strokeStyle = 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',0.85)';
      trailCtx.stroke(paths[b]);
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(sky, 0, 0, size.width, size.height);

    // Slow storm clouds: big dark-green blooms drifting across the sky.
    for (const k of clouds) {
      const x = size.width * (k.x + 0.08 * Math.sin(time * k.sx + k.p));
      const y = size.height * (k.y + 0.05 * Math.sin(time * k.sy + k.p * 2));
      const r = Math.max(size.width, size.height) * k.r;
      const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(6, 12, 9, 0.42)');
      gr.addColorStop(1, 'rgba(6, 12, 9, 0)');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, size.width, size.height);
    }

    ctx.drawImage(trail, 0, 0, size.width, size.height);
    ctx.drawImage(ground, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: CYCLE,
  });
})();
