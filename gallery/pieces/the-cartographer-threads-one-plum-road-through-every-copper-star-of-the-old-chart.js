// The Cartographer Threads One Plum Road Through Every Copper Star of the Old Chart: a space filling Hilbert
// curve traced slowly with colour shifting along its length, read as an old star chart, in burgundy and
// plum with brushed copper. The Hilbert curve is one unbroken line that folds itself, by repeating a single
// turn at smaller and smaller scales, until it has passed through every cell of a 32 by 32 grid, and it never
// crosses itself. Here the line is traced from one end, and a copper head draws it across the window a
// stretch at a time. Its colour runs along its length, plum, burgundy, brushed copper, and back, and the
// colours slowly slide along the road, so the same bend is plum one minute and copper the next. A fine
// graticule of plum lines and a scale of ticks round the edge make the window a chart, copper stars are
// set at points along the road and lit as the head passes, with a glint of a cross, and thin dashed joins draw
// small constellations between neighbouring stars.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 8181;
  const ORDER = 5;
  const SIDE = 1 << ORDER; // 32 cells a side
  const TOTAL = SIDE * SIDE; // 1024 points
  const SPEED = 11.5; // points traced each second
  const BANDS = 64;
  const PER_BAND = TOTAL / BANDS;
  const SHIFT = 0.012; // how far the colours slide along the road each second, as a share of its length
  const HOLD = 40; // seconds the finished chart is kept, with its colours still sliding, before it restarts

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  const xs = new Float32Array(TOTAL);
  const ys = new Float32Array(TOTAL);

  // The classic conversion from a distance d along the curve to a cell x, y.
  function d2xy(d) {
    let t = d;
    let x = 0;
    let y = 0;
    for (let s = 1; s < SIDE; s *= 2) {
      const rx = 1 & (t / 2);
      const ry = 1 & (t ^ rx);
      if (ry === 0) {
        if (rx === 1) {
          x = s - 1 - x;
          y = s - 1 - y;
        }
        const tmp = x;
        x = y;
        y = tmp;
      }
      x += s * rx;
      y += s * ry;
      t = Math.floor(t / 4);
    }
    return [x, y];
  }
  for (let d = 0; d < TOTAL; d++) {
    const p = d2xy(d);
    xs[d] = p[0];
    ys[d] = p[1];
  }

  // The colours along the road: plum, burgundy, copper, then back.
  const STOPS = [
    [92, 38, 104],
    [152, 32, 64],
    [214, 134, 84],
    [152, 32, 64],
    [92, 38, 104],
  ];
  function colourAt(u) {
    const t = (((u % 1) + 1) % 1) * (STOPS.length - 1);
    const i = Math.min(STOPS.length - 2, Math.floor(t));
    const f = t - i;
    const a = STOPS[i];
    const b = STOPS[i + 1];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  }

  let w = 0;
  let h = 0;
  let unit = 1;
  let mx = 0;
  let my = 0;
  let bg = null;
  let chart = null;
  let stars = [];
  let joins = [];
  let clock = 0;
  const px = new Float32Array(TOTAL);
  const py = new Float32Array(TOTAL);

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
    unit = Math.max(0.8, Math.min(w, h) / 800);
    clock = 0;
    mx = Math.max(34 * unit, w * 0.045);
    my = Math.max(34 * unit, h * 0.075);
    for (let d = 0; d < TOTAL; d++) {
      px[d] = mx + ((xs[d] + 0.5) / SIDE) * (w - 2 * mx);
      py[d] = my + ((ys[d] + 0.5) / SIDE) * (h - 2 * my);
    }

    // Stars at points along the road, and dashed joins that draw them into small constellations.
    stars = [];
    for (let k = 0, i = 9; i < TOTAL - 4; k++, i += 24 + Math.floor(rng.next() * 12)) {
      stars.push({ at: i, s: rng.range(1.6, 3.6) * unit, ph: rng.range(0, TAU), big: rng.next() < 0.25 });
    }
    joins = [];
    for (let k = 0; k + 1 < stars.length; k++) if (k % 5 !== 4) joins.push([k, k + 1]);

    bg = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#12060f');
      g.addColorStop(1, '#1f0b1d');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(6, 1, 8, 0.6)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
    });

    // The chart: a fine graticule, a double frame and a scale of ticks, drawn once.
    chart = layer(ctx, function (c) {
      const x0 = mx;
      const y0 = my;
      const x1 = w - mx;
      const y1 = h - my;
      c.strokeStyle = 'rgba(176, 84, 140, 0.2)';
      c.lineWidth = Math.max(0.8, 0.9 * unit);
      c.beginPath();
      for (let k = 0; k <= SIDE; k += 4) {
        const x = x0 + (k / SIDE) * (x1 - x0);
        const y = y0 + (k / SIDE) * (y1 - y0);
        c.moveTo(x, y0);
        c.lineTo(x, y1);
        c.moveTo(x0, y);
        c.lineTo(x1, y);
      }
      c.stroke();
      c.strokeStyle = 'rgba(214, 134, 84, 0.7)';
      c.lineWidth = Math.max(1, 1.2 * unit);
      c.strokeRect(x0, y0, x1 - x0, y1 - y0);
      const gap = 9 * unit;
      c.lineWidth = Math.max(0.8, 0.8 * unit);
      c.strokeStyle = 'rgba(214, 134, 84, 0.4)';
      c.strokeRect(x0 - gap, y0 - gap, x1 - x0 + 2 * gap, y1 - y0 + 2 * gap);
      c.strokeStyle = 'rgba(214, 134, 84, 0.6)';
      c.beginPath();
      for (let k = 0; k <= SIDE * 2; k++) {
        const x = x0 + (k / (SIDE * 2)) * (x1 - x0);
        const y = y0 + (k / (SIDE * 2)) * (y1 - y0);
        const len = (k % 8 === 0 ? 8 : k % 2 === 0 ? 5 : 3) * unit;
        c.moveTo(x, y0 - gap);
        c.lineTo(x, y0 - gap + len);
        c.moveTo(x, y1 + gap);
        c.lineTo(x, y1 + gap - len);
        c.moveTo(x0 - gap, y);
        c.lineTo(x0 - gap + len, y);
        c.moveTo(x1 + gap, y);
        c.lineTo(x1 + gap - len, y);
      }
      c.stroke();
    });
  }

  function draw(ctx, size, dt, time) {
    clock = time;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(bg, 0, 0, size.width, size.height);
    ctx.drawImage(chart, 0, 0, size.width, size.height);

    const traced = Math.min(TOTAL - 1, time * SPEED);
    const slide = time * SHIFT;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // The road, band by band, each band one colour that slides along the length.
    const bandPaths = [];
    for (let b = 0; b < BANDS; b++) {
      const i0 = b * PER_BAND;
      if (i0 > traced) break;
      const i1 = Math.min(Math.floor(traced), (b + 1) * PER_BAND);
      ctx.beginPath();
      ctx.moveTo(px[i0], py[i0]);
      for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(px[i], py[i]);
      const col = colourAt((b + 0.5) / BANDS + slide);
      bandPaths.push([col, i0, i1]);
      // The soft glow, then the line itself.
      ctx.strokeStyle = 'rgba(' + (col[0] | 0) + ',' + (col[1] | 0) + ',' + (col[2] | 0) + ',0.22)';
      ctx.lineWidth = Math.max(3, 5.5 * unit);
      ctx.stroke();
    }
    for (let k = 0; k < bandPaths.length; k++) {
      const col = bandPaths[k][0];
      ctx.beginPath();
      ctx.moveTo(px[bandPaths[k][1]], py[bandPaths[k][1]]);
      for (let i = bandPaths[k][1] + 1; i <= bandPaths[k][2]; i++) ctx.lineTo(px[i], py[i]);
      ctx.strokeStyle = 'rgba(' + (col[0] | 0) + ',' + (col[1] | 0) + ',' + (col[2] | 0) + ',0.95)';
      ctx.lineWidth = Math.max(1.3, 2 * unit);
      ctx.stroke();
    }

    // Constellation joins, dashed, between stars the road has reached.
    ctx.setLineDash([4 * unit, 5 * unit]);
    ctx.strokeStyle = 'rgba(224, 160, 110, 0.5)';
    ctx.lineWidth = Math.max(0.8, 0.9 * unit);
    ctx.beginPath();
    for (let k = 0; k < joins.length; k++) {
      const a = stars[joins[k][0]];
      const b = stars[joins[k][1]];
      if (a.at > traced || b.at > traced) continue;
      ctx.moveTo(px[a.at], py[a.at]);
      ctx.lineTo(px[b.at], py[b.at]);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Stars: lit once the head has passed, brightest just after, twinkling a little, the large ones with a cross.
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < stars.length; k++) {
      const s = stars[k];
      if (s.at > traced) continue;
      const since = (traced - s.at) / SPEED; // seconds since the head passed
      const flash = 1 + 1.6 * Math.exp(-since * 0.9);
      const tw = 0.78 + 0.22 * Math.sin(time * 1.4 + s.ph);
      const r = s.s * flash;
      const g = ctx.createRadialGradient(px[s.at], py[s.at], 0, px[s.at], py[s.at], r * 4.5);
      g.addColorStop(0, 'rgba(255, 214, 160,' + (0.85 * tw).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(214, 120, 70, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px[s.at], py[s.at], r * 4.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 238, 208,' + (0.95 * tw).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(px[s.at], py[s.at], r * 0.8, 0, TAU);
      ctx.fill();
      if (s.big) {
        ctx.strokeStyle = 'rgba(255, 224, 180,' + (0.6 * tw).toFixed(3) + ')';
        ctx.lineWidth = Math.max(0.8, 0.9 * unit);
        ctx.beginPath();
        ctx.moveTo(px[s.at] - r * 5, py[s.at]);
        ctx.lineTo(px[s.at] + r * 5, py[s.at]);
        ctx.moveTo(px[s.at], py[s.at] - r * 5);
        ctx.lineTo(px[s.at], py[s.at] + r * 5);
        ctx.stroke();
      }
    }

    // The head: a bright copper point at the end of the traced road, until the road is finished.
    if (traced < TOTAL - 1) {
      const i = Math.floor(traced);
      const g = ctx.createRadialGradient(px[i], py[i], 0, px[i], py[i], 22 * unit);
      g.addColorStop(0, 'rgba(255, 220, 170, 0.95)');
      g.addColorStop(1, 'rgba(230, 130, 70, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px[i], py[i], 22 * unit, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 240,
    // The road is finished when its last point is traced; the chart is held while its colours go on sliding,
    // then it fades and restarts.
    done: function () {
      return clock > TOTAL / SPEED + HOLD;
    },
    setup: setup,
    draw: draw,
  });
})();
