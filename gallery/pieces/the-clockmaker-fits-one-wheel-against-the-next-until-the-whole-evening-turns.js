// The Clockmaker Fits One Wheel Against the Next Until the Whole Evening Turns: circle packing, read as a clockmaker at work, in a
// sunset gradient from violet to orange. Circle packing fills a space with circles of different sizes so that each one touches
// its neighbours without overlapping them. Here the circles are found by trying random places in the window one after another and
// giving each place the largest circle that fits there, so the biggest circles come first and ever smaller ones fill the gaps.
// Every circle is then made a toothed wheel, with the same size of tooth on all of them, so a big wheel has many teeth and a small
// one few. The wheels are set turning slowly: touching wheels turn in opposite directions, and a small wheel turns faster than
// a large one, in the ratio of their teeth, as in a real train of gears. They appear one by one, the large first, as if fitted
// into the movement, and are coloured by where they stand, violet at the upper left through rose to orange at the lower right.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 4747;
  const ATTEMPTS = 14000;
  const CYCLE = 240;
  const REVEAL_SECONDS = 0.55; // seconds between one wheel appearing and the next
  const TABLE = Gallery.paletteTable(Gallery.palettes.sunset, 256);

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  let w = 0;
  let h = 0;
  let unit = 1;
  let gears = [];
  let backdrop = null;
  let front = null;

  function tone(t, k) {
    const c = TABLE[Math.max(0, Math.min(255, Math.round(t * 255)))];
    return [Math.min(255, Math.round(c[0] * k)), Math.min(255, Math.round(c[1] * k)), Math.min(255, Math.round(c[2] * k))];
  }
  function rgb(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a === undefined ? 1 : a) + ')'; }

  function pack() {
    const list = [];
    const gap = 0.6 * unit;
    const rmax = h * 0.17;
    const rmin = 11 * unit;
    for (let a = 0; a < ATTEMPTS; a++) {
      const x = rng.range(0, w);
      const y = rng.range(0, h);
      let r = Math.min(rmax, x, y, w - x, h - y);
      for (let i = 0; i < list.length && r >= rmin; i++) {
        const d = Math.hypot(list[i].x - x, list[i].y - y) - list[i].r - gap;
        if (d < r) r = d;
      }
      if (r >= rmin) list.push({ x: x, y: y, r: r });
    }
    list.sort(function (a, b) { return b.r - a.r; });
    return list;
  }

  function toothPath(g) {
    const N = g.n;
    const step = TAU / N;
    const pitch = TAU * g.r / N;
    const ht = 0.34 * pitch;
    const rt = g.r + 0.4 * ht;
    const rr = g.r - 0.6 * ht;
    g.rt = rt;
    g.rr = rr;
    const p = new Path2D();
    for (let k = 0; k < N; k++) {
      const a = k * step;
      const pts = [[rr, a - 0.3 * step], [rt, a - 0.15 * step], [rt, a + 0.15 * step], [rr, a + 0.3 * step]];
      for (let m = 0; m < 4; m++) {
        const x = Math.cos(pts[m][1]) * pts[m][0];
        const y = Math.sin(pts[m][1]) * pts[m][0];
        if (k === 0 && m === 0) p.moveTo(x, y); else p.lineTo(x, y);
      }
    }
    p.closePath();
    return p;
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const circles = pack();
    const PITCH = 8.5 * unit;
    gears = circles.map(function (c, i) {
      const g = { x: c.x, y: c.y, r: c.r, n: Math.max(7, Math.round(TAU * c.r / PITCH)), index: i, sign: 1, theta0: rng.range(0, TAU), omega: 0, parent: -1, start: i * REVEAL_SECONDS };
      g.t = Gallery.clamp(0.62 * (g.x / w) + 0.38 * (1 - g.y / h), 0, 1);
      g.path = toothPath(g);
      return g;
    });
    // Turning: the largest wheel of each connected group is the root, neighbours turn the opposite way in the ratio of their teeth.
    const BASE = 11 * unit; // pixels a second at the pitch circle
    const seen = new Array(gears.length).fill(false);
    for (let s = 0; s < gears.length; s++) {
      if (seen[s]) continue;
      seen[s] = true;
      gears[s].omega = BASE / gears[s].r;
      const queue = [s];
      while (queue.length) {
        const p = gears[queue.shift()];
        for (let j = 0; j < gears.length; j++) {
          if (seen[j]) continue;
          const c = gears[j];
          const d = Math.hypot(c.x - p.x, c.y - p.y);
          if (d > p.r + c.r + 2.5 * unit) continue;
          seen[j] = true;
          c.parent = p.index;
          c.sign = -p.sign;
          c.omega = p.omega * p.n / c.n;
          // Set the phase so a tooth of the parent meets a gap of this wheel at the point they touch.
          const phi = Math.atan2(c.y - p.y, c.x - p.x);
          const f = (((phi - p.theta0) * p.n) / TAU % 1 + 1) % 1;
          c.theta0 = phi + Math.PI - (TAU * ((f + 0.5) % 1)) / c.n;
          queue.push(j);
        }
      }
    }
    backdrop = Gallery.layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#0f0820');
      g.addColorStop(1, '#1d0d22');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (c) {
      // A warm lamp glow low on the right, and the vignette.
      const l = c.createRadialGradient(w * 0.8, h * 0.92, 0, w * 0.8, h * 0.92, Math.hypot(w, h) * 0.55);
      l.addColorStop(0, 'rgba(255, 150, 60, 0.18)');
      l.addColorStop(1, 'rgba(255, 150, 60, 0)');
      c.fillStyle = l;
      c.fillRect(0, 0, w, h);
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(4, 0, 10, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });
  }

  function drawGear(ctx, g, time) {
    const appear = Gallery.clamp((time - g.start) / 1.6, 0, 1);
    if (appear <= 0) return;
    const k = 1 - Math.pow(1 - appear, 3);
    const body = tone(g.t, 0.5);
    const edge = tone(g.t, 1.1);
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.scale(k, k);
    ctx.rotate(g.theta0 + g.sign * g.omega * time);
    ctx.globalAlpha = appear;
    ctx.fillStyle = rgb(body);
    ctx.fill(g.path);
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(0.7, 1.1 * unit);
    ctx.strokeStyle = rgb(edge, 0.9);
    ctx.stroke(g.path);
    if (g.r > 20 * unit) {
      // The body of the wheel: a dark cut-out ring held by spokes, and a hub with a bright jewel.
      const ri = g.rr * 0.78;
      ctx.fillStyle = 'rgba(14, 6, 26, 0.88)';
      ctx.beginPath();
      ctx.arc(0, 0, ri, 0, TAU);
      ctx.fill();
      const hub = Math.max(3 * unit, g.r * 0.2);
      const spokes = g.r > 50 * unit ? 6 : 4;
      ctx.strokeStyle = rgb(tone(g.t, 0.8), 0.95);
      ctx.lineWidth = Math.max(1.4, g.r * 0.07);
      ctx.beginPath();
      for (let s = 0; s < spokes; s++) {
        const a = (s / spokes) * TAU;
        ctx.moveTo(Math.cos(a) * hub, Math.sin(a) * hub);
        ctx.lineTo(Math.cos(a) * ri, Math.sin(a) * ri);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, ri, 0, TAU);
      ctx.strokeStyle = rgb(edge, 0.55);
      ctx.lineWidth = Math.max(0.8, 1.2 * unit);
      ctx.stroke();
      ctx.fillStyle = rgb(tone(g.t, 1.0));
      ctx.beginPath();
      ctx.arc(0, 0, hub, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 226, 170, 0.9)';
      ctx.beginPath();
      ctx.arc(0, 0, hub * 0.38, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(14, 6, 26, 0.8)';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1.5 * unit, g.r * 0.28), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(backdrop, 0, 0, size.width, size.height);
    for (let i = 0; i < gears.length; i++) drawGear(ctx, gears[i], time);
    ctx.globalAlpha = 1;
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
