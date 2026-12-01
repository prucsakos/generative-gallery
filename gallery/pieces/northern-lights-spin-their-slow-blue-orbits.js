// Northern Lights Spin Their Slow Blue Orbits: a spirograph of nested rotating
// circles, read as the northern lights, in deep blues with one warm accent. Three
// circles ride on one another, each turning at its own rate, and a pen at the end
// of the last one traces a curve across the window. The turning rates drift very
// slowly, so the curve never settles but keeps folding into new curtains. The trace
// is drawn in glowing blues that add their light where they cross, and a faint veil
// lets the old trace fade. The pen itself is the single warm point of light.
(function () {
  'use strict';

  const DEFAULT_SEED = 6611;
  const SKY_TOP = '#050a22';
  const SKY_BOTTOM = '#0e1f4c';
  const VEIL = 'rgba(6, 12, 34, 0.012)'; // painted each frame, so the old trace slowly fades
  const BLUES = ['#1f4a9a', '#2f7fd0', '#4fb4e8', '#8fdcf0', '#6aa8f0'];
  const WARM = '#ffb25c';
  const RADII = [0.46, 0.32, 0.22]; // the three circles' radii, as shares of the whole reach
  const RATES = [1, 3.4, -5.6]; // how many turns each circle makes while the first makes one
  const RATE_DRIFT = [0, 0.6, 0.9]; // how far each rate drifts, in turns
  const DRIFT_SPEED = 0.04; // radians per second the rates drift
  const SUBSTEPS = 18; // line segments drawn per frame, so the trace is smooth
  const STEP = 0.002; // how far the pen's angle moves per segment, in radians
  const BAND = 0.35; // how fast the trace's colour moves through the blues, per radian
  const FILL = 0.46; // the curve's reach, as a fraction of each half-side

  // Add ?seed=<number> to the URL for a different start.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const startAngle = random.range(0, Math.PI * 2);

  // The trace is kept on its own canvas, so the pen can be drawn over it each frame
  // without leaving a mark.
  let trace = null;
  let traceCtx = null;
  let angle = 0; // how far the first circle has turned
  let last = null; // the pen's last position, so segments join
  let cx = 0;
  let cy = 0;
  let sx = 1;
  let sy = 1;

  // Where the pen is for a given angle and time: the three circles stacked, each
  // turning at its own, slowly drifting rate.
  function penAt(a, time) {
    let x = 0;
    let y = 0;
    for (let i = 0; i < RADII.length; i++) {
      const rate = RATES[i] + RATE_DRIFT[i] * Math.sin(time * DRIFT_SPEED + i * 1.7);
      x += RADII[i] * Math.cos(rate * a + startAngle * (i + 1));
      y += RADII[i] * Math.sin(rate * a + startAngle * (i + 1));
    }
    return { x: cx + x * sx, y: cy + y * sy };
  }

  function setup(ctx, size) {
    cx = size.width / 2;
    cy = size.height / 2;
    // Each axis spans its own side of the window, so the curve fills it.
    sx = (size.width * FILL) / 1.0;
    sy = (size.height * FILL) / 1.0;
    angle = 0;
    last = null;

    // A canvas for the trace, at the screen's pixel density so the lines stay fine.
    const density = Math.min(2, window.devicePixelRatio || 1);
    trace = document.createElement('canvas');
    trace.width = Math.round(size.width * density);
    trace.height = Math.round(size.height * density);
    traceCtx = trace.getContext('2d');
    traceCtx.scale(density, density);
    Gallery.fillLinearSky(traceCtx, size, SKY_TOP, SKY_BOTTOM);
  }

  function draw(ctx, size, dt, time) {
    // The old trace fades a little, and the new segments are added to it.
    traceCtx.fillStyle = VEIL;
    traceCtx.fillRect(0, 0, size.width, size.height);

    traceCtx.globalCompositeOperation = 'lighter';
    traceCtx.lineCap = 'round';
    let p = last || penAt(angle, time);
    for (let s = 0; s < SUBSTEPS; s++) {
      angle += STEP;
      const q = penAt(angle, time);
      traceCtx.strokeStyle = BLUES[Math.floor(angle * BAND) % BLUES.length];
      // A wide, faint glow under a sharper line.
      traceCtx.globalAlpha = 0.1;
      traceCtx.lineWidth = 7;
      traceCtx.beginPath();
      traceCtx.moveTo(p.x, p.y);
      traceCtx.lineTo(q.x, q.y);
      traceCtx.stroke();
      traceCtx.globalAlpha = 0.8;
      traceCtx.lineWidth = 1.6;
      traceCtx.beginPath();
      traceCtx.moveTo(p.x, p.y);
      traceCtx.lineTo(q.x, q.y);
      traceCtx.stroke();
      p = q;
    }
    last = p;
    traceCtx.globalCompositeOperation = 'source-over';
    traceCtx.globalAlpha = 1;

    // The trace goes on the screen, and the pen is drawn over it.
    ctx.drawImage(trace, 0, 0, size.width, size.height);

    // The pen: the one warm point of light, with a soft halo.
    ctx.fillStyle = WARM;
    ctx.globalAlpha = 0.18;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
