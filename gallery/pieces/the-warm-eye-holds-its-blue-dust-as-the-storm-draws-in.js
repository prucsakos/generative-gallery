// The Warm Eye Holds Its Blue Dust as the Storm Draws In: a particle system pulled by moving
// gravity wells, read as a storm gathering. About 2400 specks of dust drift over a deep blue
// sky. Four invisible wells pull on every speck with a softened inverse-square force, a = G d
// / (d^2 + s^2)^1.5, so a speck far off is nudged slowly and one passing close is whipped
// round. Three of the wells are blue. One, the eye, is warm: any speck near it is lit amber, the
// only warm colour in the piece. The wells move. Each circles the middle of the window on its own
// slow path, and as the storm gathers their orbits tighten, their pull strengthens and a swirl
// is added, so loose drifting dust is drawn into streaming arms that wind in on the eye. A
// speck that falls into a well, or is thrown out of the window, is let go again somewhere else,
// so the sky stays full. Each speck is drawn as a short tail of its last few positions.
//
// Tails are kept as a short history per speck and drawn as four merged paths, one per colour.
// The piece fades and restarts every 200 seconds, back to the calm drift.
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEFAULT_SEED = 8123;
  const COUNT = 2400;
  const TAIL = 14; // positions kept per speck
  const RECORD_EVERY = 0.034; // seconds between recorded positions
  const STORM_SECONDS = 150;
  const CYCLE_SECONDS = 200;
  const SOFT = 95; // softening length, pixels
  const MAX_SPEED = 230; // pixels per second
  const DRAG = 0.22; // per second
  const LIFE_MIN = 7; // seconds a speck lives before it is let go elsewhere
  const LIFE_MAX = 18;

  // Each well: strength, orbit size (a share of the window), angular speed, starting angle.
  const WELLS = [
    { g: 1.0, ring: 0.36, speed: 0.09, warm: true },
    { g: 0.8, ring: 1.0, speed: -0.07 },
    { g: 0.7, ring: 0.82, speed: 0.058 },
    { g: 0.65, ring: 0.95, speed: 0.04 },
  ];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const wellAngle = WELLS.map(function () {
    return random.range(0, TAU);
  });

  let w = 0;
  let h = 0;
  let unit = 1;
  let px, py, vx, vy; // each speck's position and velocity
  let life; // seconds each speck has left
  let hist = null; // TAIL positions per speck, x and y
  let head = 0;
  let sinceRecord = 0;
  let sky = null;
  let veil = null;
  const wells = WELLS.map(function () {
    return { x: 0, y: 0 };
  });

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function mix(a, b, f) {
    return a + (b - a) * f;
  }
  function smooth(a, b, v) {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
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

  function release(i) {
    px[i] = random.next() * w;
    py[i] = random.next() * h;
    vx[i] = random.range(-12, 12);
    vy[i] = random.range(-12, 12);
    life[i] = random.range(LIFE_MIN, LIFE_MAX);
    for (let k = 0; k < TAIL; k++) {
      hist[(i * TAIL + k) * 2] = px[i];
      hist[(i * TAIL + k) * 2 + 1] = py[i];
    }
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = clamp(Math.min(w, h) / 900, 0.7, 1.6);
    px = new Float32Array(COUNT);
    py = new Float32Array(COUNT);
    vx = new Float32Array(COUNT);
    vy = new Float32Array(COUNT);
    life = new Float32Array(COUNT);
    hist = new Float32Array(COUNT * TAIL * 2);
    head = 0;
    sinceRecord = 0;
    for (let i = 0; i < COUNT; i++) release(i);

    sky = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#02040d');
      g.addColorStop(0.55, '#061230');
      g.addColorStop(1, '#0b1e4a');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      // Soft banks of cloud, as broad dim glows.
      const rng = Gallery.createRandom(seed + 5);
      for (let i = 0; i < 9; i++) {
        const x = rng.next() * w;
        const y = rng.next() * h * 0.8;
        const r = Math.max(w, h) * rng.range(0.18, 0.34);
        const cg = c.createRadialGradient(x, y, 0, x, y, r);
        cg.addColorStop(0, 'rgba(34, 64, 130, ' + rng.range(0.1, 0.2) + ')');
        cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        c.fillStyle = cg;
        c.fillRect(0, 0, w, h);
      }
    });
    veil = layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 1, 8, 0.72)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function moveWells(time, storm) {
    const tighten = mix(1, 0.5, storm);
    for (let k = 0; k < WELLS.length; k++) {
      const wl = WELLS[k];
      const a = wellAngle[k] + wl.speed * time * (1 + 0.6 * storm);
      const rx = w * 0.34 * wl.ring * tighten;
      const ry = h * 0.3 * wl.ring * tighten;
      // A slight second wobble, so the paths are not plain circles.
      wells[k].x = w / 2 + rx * Math.cos(a) + w * 0.03 * Math.sin(a * 2.3 + k);
      wells[k].y = h / 2 + ry * Math.sin(a) + h * 0.03 * Math.cos(a * 1.7 + k);
    }
  }

  function step(dt, storm) {
    const strength = mix(1.5e6, 3.6e6, storm) * unit * unit * unit;
    const swirl = mix(0.0, 0.5, storm);
    const damp = Math.max(0, 1 - DRAG * dt);
    const soft2 = SOFT * unit * (SOFT * unit);
    const capture = 24 * unit;
    for (let i = 0; i < COUNT; i++) {
      life[i] -= dt;
      if (life[i] <= 0) {
        release(i);
        continue;
      }
      let ax = 0;
      let ay = 0;
      let captured = false;
      for (let k = 0; k < WELLS.length; k++) {
        const dx = wells[k].x - px[i];
        const dy = wells[k].y - py[i];
        const d2 = dx * dx + dy * dy;
        if (d2 < capture * capture) {
          captured = true;
          break;
        }
        const f = (WELLS[k].g * strength) / Math.pow(d2 + soft2, 1.5);
        ax += dx * f;
        ay += dy * f;
        // The swirl turns the pull a little sideways, so dust winds in rather than falling straight.
        ax += -dy * f * swirl;
        ay += dx * f * swirl;
      }
      if (captured) {
        release(i);
        continue;
      }
      let nx = (vx[i] + ax * dt) * damp;
      let ny = (vy[i] + ay * dt) * damp;
      const sp = Math.hypot(nx, ny);
      const cap = MAX_SPEED * unit;
      if (sp > cap) {
        nx *= cap / sp;
        ny *= cap / sp;
      }
      vx[i] = nx;
      vy[i] = ny;
      px[i] += nx * dt;
      py[i] += ny * dt;
      if (px[i] < -40 || px[i] > w + 40 || py[i] < -40 || py[i] > h + 40) release(i);
    }
  }

  function draw(ctx, size, dt, time) {
    const storm = smooth(0, STORM_SECONDS, time);
    moveWells(time, storm);
    // Two small steps a frame keep the fast specks stable.
    step(dt * 0.5, storm);
    step(dt * 0.5, storm);

    sinceRecord += dt;
    if (sinceRecord >= RECORD_EVERY) {
      sinceRecord = 0;
      head = (head + 1) % TAIL;
      for (let i = 0; i < COUNT; i++) {
        hist[(i * TAIL + head) * 2] = px[i];
        hist[(i * TAIL + head) * 2 + 1] = py[i];
      }
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sky, 0, 0, size.width, size.height);

    // The glows of the wells: the eye warm, the others a faint blue.
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < WELLS.length; k++) {
      const warm = !!WELLS[k].warm;
      const r = (warm ? 150 : 110) * unit * (1 + 0.5 * storm);
      const g = ctx.createRadialGradient(wells[k].x, wells[k].y, 0, wells[k].x, wells[k].y, r);
      g.addColorStop(0, warm ? 'rgba(255, 168, 72, ' + (0.28 + 0.3 * storm) + ')' : 'rgba(70, 120, 255, 0.14)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(wells[k].x - r, wells[k].y - r, r * 2, r * 2);
    }

    // The tails, in four colours: three blues by speed, and amber near the eye.
    const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    const eye = wells[0];
    const eyeR = Math.min(size.width, size.height) * (0.16 + 0.06 * storm);
    for (let i = 0; i < COUNT; i++) {
      const sp = Math.hypot(vx[i], vy[i]) / unit;
      const ex = px[i] - eye.x;
      const ey = py[i] - eye.y;
      let b;
      if (ex * ex + ey * ey < eyeR * eyeR) b = 3;
      else b = sp < 70 ? 0 : sp < 150 ? 1 : 2;
      const path = paths[b];
      let first = true;
      // From the oldest position to the newest.
      for (let k = 1; k <= TAIL; k++) {
        const slot = (head + k) % TAIL;
        const x = hist[(i * TAIL + slot) * 2];
        const y = hist[(i * TAIL + slot) * 2 + 1];
        if (first) {
          path.moveTo(x, y);
          first = false;
        } else {
          path.lineTo(x, y);
        }
      }
      path.lineTo(px[i], py[i]);
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const styles = ['rgba(42, 84, 190, 0.32)', 'rgba(76, 130, 240, 0.36)', 'rgba(150, 190, 255, 0.4)', 'rgba(255, 176, 80, 0.42)'];
    const widths = [0.9, 1.0, 1.1, 1.15];
    for (let b = 0; b < 4; b++) {
      ctx.strokeStyle = styles[b];
      ctx.lineWidth = widths[b] * unit;
      ctx.stroke(paths[b]);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(veil, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: CYCLE_SECONDS,
  });
})();
