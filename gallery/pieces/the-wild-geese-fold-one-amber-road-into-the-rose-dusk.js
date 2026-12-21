// The Wild Geese Fold One Amber Road Into the Rose Dusk: a space filling Hilbert curve traced slowly,
// with colour shifting along its length, read as migrating birds, in amber and rose fading into black. The
// Hilbert curve is a single unbroken line that folds itself, by repeating one simple turn at smaller and
// smaller scales, until it has passed through every cell of a 64 by 64 grid and so fills the whole picture.
// Here the line is stretched to the window and traced very slowly from one end. Its colour runs along its
// length from amber through rose to a deep wine, and the newest stretch burns brightest while the stretch
// behind it cools back into the dark. A small flock of birds flies at the head of the line in a loose V,
// each turning with the curve and beating its wings, so the road seems to be laid down by the flock itself.
// When the whole curve is drawn the bright wave keeps travelling round it, and the piece rests in that glow.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 6464;
  const ORDER = 5;
  const SIDE = 1 << ORDER; // 32 cells a side
  const TOTAL = SIDE * SIDE; // 1024 points
  const SPEED = 13; // how many points are traced each second
  const BANDS = 64;
  const PER_BAND = TOTAL / BANDS;
  const TAIL = 90; // how far behind the head the light takes to cool, in points
  const FLOOR = 0.38; // the dimmest a drawn stretch ever gets
  const BIRDS = 9;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);

  const xs = new Float32Array(TOTAL);
  const ys = new Float32Array(TOTAL);

  // The classic conversion from a distance d along the curve to a cell x, y.
  function d2xy(d) {
    let rx;
    let ry;
    let t = d;
    let x = 0;
    let y = 0;
    for (let s = 1; s < SIDE; s *= 2) {
      rx = 1 & (t / 2);
      ry = 1 & (t ^ rx);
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

  let w = 0;
  let h = 0;
  let unit = 1;
  let px = new Float32Array(TOTAL);
  let py = new Float32Array(TOTAL);
  let sky = null;
  let birds = [];

  function layer(ctx, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext('2d');
    c.setTransform(ctx.getTransform());
    paint(c);
    return canvas;
  }

  // Amber at the start of the line, rose in the middle, wine at the end.
  function hue(t) {
    const stops = [
      [0, 255, 178, 56],
      [0.5, 244, 98, 120],
      [1, 168, 44, 104],
    ];
    const k = t < 0.5 ? 0 : 1;
    const a = stops[k];
    const b = stops[k + 1];
    const f = (t - a[0]) / (b[0] - a[0]);
    return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f];
  }

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    const mx = w * 0.06;
    const my = h * 0.08;
    for (let d = 0; d < TOTAL; d++) {
      px[d] = mx + ((xs[d] + 0.5) / SIDE) * (w - 2 * mx);
      py[d] = my + ((ys[d] + 0.5) / SIDE) * (h - 2 * my);
    }
    sky = layer(ctx, function (c) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#030203');
      g.addColorStop(0.7, '#0a0407');
      g.addColorStop(1, '#1a0a0c');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const glow = c.createRadialGradient(w / 2, h * 1.05, 0, w / 2, h * 1.05, w * 0.7);
      glow.addColorStop(0, 'rgba(255, 130, 70, 0.14)');
      glow.addColorStop(1, 'rgba(255, 130, 70, 0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, h);
    });
    birds = [];
    for (let k = 0; k < BIRDS; k++) {
      // A loose V: the leader at the front, the others behind, alternately left and right.
      birds.push({
        back: k === 0 ? 0 : 1.6 + k * 1.9,
        side: k === 0 ? 0 : (k % 2 ? 1 : -1) * (8 + k * 3.6) * unit,
        phase: rng.range(0, TAU),
        size: (k === 0 ? 1.15 : 0.7 + rng.next() * 0.3),
      });
    }
  }

  function pointAt(s) {
    const i = Math.max(0, Math.min(TOTAL - 1, Math.floor(s)));
    const j = Math.min(TOTAL - 1, i + 1);
    const f = Math.max(0, Math.min(1, s - i));
    return [px[i] + (px[j] - px[i]) * f, py[i] + (py[j] - py[i]) * f];
  }

  function drawBird(ctx, x, y, angle, size, flap) {
    const span = 11 * unit * size;
    const lift = flap * span * 0.8; // the wing tips rise and fall
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(-span * 0.9, -span * 0.9 - lift);
    ctx.quadraticCurveTo(-span * 0.3, -span * 0.25, span * 0.55, 0);
    ctx.quadraticCurveTo(-span * 0.3, span * 0.25, -span * 0.9, span * 0.9 + lift);
    ctx.stroke();
    ctx.restore();
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sky, 0, 0, size.width, size.height);

    const traced = Math.min(TOTAL - 1, time * SPEED); // how far the line has been drawn
    const head = (time * SPEED) % TOTAL; // where the bright wave is
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (let b = 0; b < BANDS; b++) {
      const i0 = b * PER_BAND;
      if (i0 > traced) break;
      const i1 = Math.min(Math.floor(traced), (b + 1) * PER_BAND); // the band's last drawn point, shared with the next
      // How bright the band is, from its distance behind the wave head.
      const mid = i0 + PER_BAND / 2;
      const behind = (head - mid + TOTAL) % TOTAL;
      const light = FLOOR + (1 - FLOOR) * Math.exp(-behind / TAIL);
      const col = hue((b + 0.5) / BANDS);
      ctx.beginPath();
      ctx.moveTo(px[i0], py[i0]);
      for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(px[i], py[i]);
      ctx.strokeStyle = 'rgba(' + (col[0] | 0) + ',' + (col[1] | 0) + ',' + (col[2] | 0) + ',' + (0.16 * light).toFixed(3) + ')';
      ctx.lineWidth = 11 * unit;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(' + (col[0] | 0) + ',' + (col[1] | 0) + ',' + (col[2] | 0) + ',' + (0.95 * light).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.5, 3 * unit);
      ctx.stroke();
    }

    // The flock, flying at the head of the line.
    ctx.strokeStyle = 'rgba(255, 226, 190, 0.92)';
    ctx.lineWidth = Math.max(1.2, 1.7 * unit);
    for (const bird of birds) {
      const s = head + 1 - bird.back;
      const p = pointAt(s);
      // Heading from a smoothed look at the curve a little ahead and behind.
      const a = pointAt(s - 1.5);
      const c = pointAt(s + 1.5);
      const ang = Math.atan2(c[1] - a[1], c[0] - a[0]);
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);
      const flap = Math.sin(time * 3.2 + bird.phase);
      drawBird(ctx, p[0] + nx * bird.side * 0.4, p[1] + ny * bird.side * 0.4, ang, bird.size, flap);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: 230,
    setup: setup,
    draw: draw,
  });
})();
