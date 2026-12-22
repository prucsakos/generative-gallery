// The Silk Folds One Red Thread Through Its White Rings and the Slow Air Turns Them: a spirograph of nested rotating circles, read as a silk scarf
// in slow air, in black, white and a single red. A spirograph curve is the path of a pen at the end of a chain of turning arms: one circle turns,
// carrying a second that turns at its own rate, carrying a third, and the pen at the end of the chain draws a closed rosette. Here thirty-six such
// curves are drawn at once. Each has the same three arms, but the second and third are turned a little further than the last one's, so the
// curves lie one beside the next like threads of a cloth, and where they cross they fold. The arms turn very slowly all the time, so the cloth
// ripples as if lifted by slow air. The threads are fine and white on black; one thread, a little thicker, is red.
(function () {
  'use strict';

  const TAU = Gallery.TAU;
  const DEFAULT_SEED = 1717;
  const CYCLE = 240;
  const THREADS = 36;
  const SAMPLES = 260;
  const RED_THREAD = 13; // which of the threads is the red one
  const ARMS = [
    { radius: 0.5, turns: 1 },
    { radius: 0.3, turns: -7 },
    { radius: 0.13, turns: 17 },
  ];

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const rng = Gallery.createRandom(seed);
  const twist = rng.range(0, TAU);
  const lean = rng.range(0.6, 1.4);

  let w = 0;
  let h = 0;
  let unit = 1;
  let back = null;
  let front = null;

  function setup(ctx, size) {
    w = size.width;
    h = size.height;
    unit = Math.max(0.8, Math.min(w, h) / 800);
    back = Gallery.layer(ctx, function (c) {
      c.fillStyle = '#050505';
      c.fillRect(0, 0, w, h);
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.5);
      g.addColorStop(0, 'rgba(36, 36, 38, 0.55)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    });
    front = Gallery.layer(ctx, function (c) {
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, w, h);
      const r = Gallery.createRandom(seed + 9);
      const k = Math.round(Gallery.clamp((w * h) / 20, 8000, 60000));
      for (let i = 0; i < k; i++) {
        c.fillStyle = r.next() < 0.5 ? 'rgba(255, 255, 255,' + r.range(0.02, 0.07) + ')' : 'rgba(0, 0, 0,' + r.range(0.1, 0.2) + ')';
        c.fillRect(r.next() * w, r.next() * h, 1, 1);
      }
    });
  }

  // One closed curve of the cloth: the pen at the end of three turning arms. `s` is the thread's place across the cloth, from 0 to 1.
  function threadPath(s, time, scaleX, scaleY, path) {
    const slow = time * 0.045;
    const a2 = s * 1.15 + Math.sin(time * 0.05 + s * 2.2) * 0.35 + slow * 0.8;
    const a3 = s * 2.6 - Math.sin(time * 0.037 + s * 1.7 + twist) * 0.5 - slow * 1.1;
    const spin = twist + time * 0.012 + s * 0.22 * lean;
    const r1 = ARMS[0].radius;
    const r2 = ARMS[1].radius * (0.9 + 0.2 * Math.sin(s * 3 + time * 0.03));
    const r3 = ARMS[2].radius;
    const cs = Math.cos(spin);
    const sn = Math.sin(spin);
    for (let j = 0; j <= SAMPLES; j++) {
      const u = (j / SAMPLES) * TAU;
      const x = r1 * Math.cos(ARMS[0].turns * u) + r2 * Math.cos(ARMS[1].turns * u + a2) + r3 * Math.cos(ARMS[2].turns * u + a3);
      const y = r1 * Math.sin(ARMS[0].turns * u) + r2 * Math.sin(ARMS[1].turns * u + a2) + r3 * Math.sin(ARMS[2].turns * u + a3);
      const px = (x * cs - y * sn) * scaleX + w / 2;
      const py = (x * sn + y * cs) * scaleY + h / 2;
      if (j === 0) path.moveTo(px, py); else path.lineTo(px, py);
    }
  }

  function draw(ctx, size, dt, time) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(back, 0, 0, size.width, size.height);
    // The figure fills the window: its widest reach is 0.93 of the arms' total radius.
    const reach = 0.93;
    const scaleY = (Math.min(h, w * 0.9) * 0.5) / reach * 1.03;
    const scaleX = (Math.min(w, h * 1.7) * 0.5) / reach * 1.03;
    ctx.lineJoin = 'round';
    // Three bands of white threads, so the cloth has depth: faint, middle and bright.
    const bands = [new Path2D(), new Path2D(), new Path2D()];
    const red = new Path2D();
    for (let i = 0; i < THREADS; i++) {
      const s = i / (THREADS - 1);
      if (i === RED_THREAD) threadPath(s, time, scaleX, scaleY, red);
      else threadPath(s, time, scaleX, scaleY, bands[i % 3]);
    }
    const widths = [0.7, 0.8, 0.9];
    const alphas = [0.22, 0.32, 0.46];
    for (let b = 0; b < 3; b++) {
      ctx.strokeStyle = 'rgba(244, 242, 236,' + alphas[b] + ')';
      ctx.lineWidth = widths[b] * unit;
      ctx.stroke(bands[b]);
    }
    ctx.strokeStyle = 'rgba(226, 18, 36, 0.28)';
    ctx.lineWidth = 5 * unit;
    ctx.stroke(red);
    ctx.strokeStyle = 'rgba(236, 24, 40, 0.95)';
    ctx.lineWidth = 1.7 * unit;
    ctx.stroke(red);
    ctx.drawImage(front, 0, 0, size.width, size.height);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    cycle: CYCLE,
    setup: setup,
    draw: draw,
  });
})();
