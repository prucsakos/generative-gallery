// Dark Ink Synapses: high-contrast variation of #24 (A Plume of Colour in Still Water).
// Dense concentric loops and chords iterated three times through the Clifford attractor
// build a rich, dark, velvety fountain-pen ink body in five separated category hues on
// warm paper, while six tiny, subtle pale-light synapse motes glide quietly along the
// dark ink lines.
(function () {
  'use strict';

  const DEFAULT_SEED = 5050;
  const BACKGROUND = '#f4f2ee';
  // Five deep, high-contrast fountain-pen inks matching #24's dense accumulated hues:
  // pine green, antique bronze/ochre, deep oxblood/rust, dark petrol/slate, deep aubergine.
  const WASH_PALETTE = ['#467242', '#946d24', '#8b3a30', '#2e5b6a', '#533875'];
  const INK_PALETTE = ['#224e22', '#764f11', '#6b1f18', '#153f4d', '#361e55'];
  const DEEP_PALETTE = ['#102711', '#452b06', '#3c0f0b', '#0a212b', '#1c0e30'];

  const EXTENT = 2.48;
  const DRIFT_SPEED = 0.019;
  const ITERATIONS = 3;
  const RING_COUNT = 44;
  const RING_SAMPLES = 250;
  const CHORD_COUNT = 12;
  const CHORD_SAMPLES = 220;
  const SYNAPSE_COUNT = 6;
  const INK_REFRESH_EVERY = 3; // rebuild slow-drifting ink buffer every 3rd frame

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const phaseA = seed === DEFAULT_SEED ? 0 : random.range(0, Math.PI * 2);
  const phaseB = seed === DEFAULT_SEED ? 1.0 : random.range(0, Math.PI * 2);
  const phaseC = seed === DEFAULT_SEED ? 2.0 : random.range(0, Math.PI * 2);
  const phaseD = seed === DEFAULT_SEED ? 3.0 : random.range(0, Math.PI * 2);

  function constantsAt(time) {
    return {
      a: -1.4 + 0.08 * Math.sin(DRIFT_SPEED * time + phaseA),
      b: 1.6 + 0.068 * Math.sin(DRIFT_SPEED * 0.7 * time + phaseB),
      c: 1.0 + 0.08 * Math.sin(DRIFT_SPEED * 0.5 * time + phaseC),
      d: 0.7 + 0.08 * Math.sin(DRIFT_SPEED * 0.9 * time + phaseD),
    };
  }

  function colourIndexFor(px, py) {
    const turn = (Math.atan2(py, px) + Math.PI) / (Math.PI * 2);
    return Math.floor(turn * INK_PALETTE.length) % INK_PALETTE.length;
  }

  const curves = [];

  for (let ri = 0; ri < RING_COUNT; ri++) {
    const frac = (ri + 0.45) / RING_COUNT;
    const radius = 0.16 + frac * 1.98;
    const count = RING_SAMPLES + 1;
    const u0 = new Float32Array(count);
    const v0 = new Float32Array(count);
    for (let s = 0; s < count; s++) {
      const ang = (Math.PI * 2 * s) / RING_SAMPLES;
      u0[s] = Math.cos(ang) * radius;
      v0[s] = Math.sin(ang) * radius;
    }
    curves.push({
      closed: true,
      count: count,
      u0: u0,
      v0: v0,
      sx: new Float32Array(count),
      sy: new Float32Array(count),
      col: new Uint8Array(count),
    });
  }

  for (let ci = 0; ci < CHORD_COUNT; ci++) {
    const frac = (ci + 0.5) / CHORD_COUNT;
    const offset = -1.75 + frac * 3.5;
    const horizontal = ci % 2 === 0;
    const count = CHORD_SAMPLES + 1;
    const u0 = new Float32Array(count);
    const v0 = new Float32Array(count);
    for (let s = 0; s < count; s++) {
      const t = -2.05 + (4.1 * s) / CHORD_SAMPLES;
      u0[s] = horizontal ? t : offset;
      v0[s] = horizontal ? offset : t;
    }
    curves.push({
      closed: false,
      count: count,
      u0: u0,
      v0: v0,
      sx: new Float32Array(count),
      sy: new Float32Array(count),
      col: new Uint8Array(count),
    });
  }

  // Sparse, tiny, subtle light-coloured synapse motes gliding quietly along the dark ink lines.
  const synapses = [];
  for (let i = 0; i < SYNAPSE_COUNT; i++) {
    const curveIdx = Math.floor(((i + 0.35) / SYNAPSE_COUNT) * curves.length) % curves.length;
    synapses.push({
      curveIdx: curveIdx,
      pos: random.range(0, curves[curveIdx].count - 2),
      dir: i % 2 === 0 ? 1 : -1,
      speedRel: random.range(0.065, 0.12),
      radiusRel: random.range(0.0019, 0.0025),
      tailSteps: 10,
      phase: random.range(0, Math.PI * 2),
    });
  }

  let inkCanvas = null;
  let inkCtx = null;
  let grain = null;
  let frameIndex = 0;

  function setup(ctx, size) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    inkCanvas = document.createElement('canvas');
    inkCanvas.width = Math.max(1, Math.round(size.width * dpr));
    inkCanvas.height = Math.max(1, Math.round(size.height * dpr));
    inkCtx = inkCanvas.getContext('2d');
    inkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    grain = Gallery.createGrainPattern(inkCtx, seed + 17, 160);
    frameIndex = 0;
    Gallery.fillBackground(ctx, size, BACKGROUND);
  }

  function updateCurves(k, cx, cy, scale) {
    const a = k.a;
    const b = k.b;
    const c = k.c;
    const d = k.d;

    for (let ci = 0; ci < curves.length; ci++) {
      const curve = curves[ci];
      const u0 = curve.u0;
      const v0 = curve.v0;
      const sx = curve.sx;
      const sy = curve.sy;
      const col = curve.col;
      const n = curve.count;
      for (let s = 0; s < n; s++) {
        let x = u0[s];
        let y = v0[s];
        for (let it = 0; it < ITERATIONS; it++) {
          const nx = Math.sin(a * y) + c * Math.cos(a * x);
          const ny = Math.sin(b * x) + d * Math.cos(b * y);
          x = nx;
          y = ny;
        }
        sx[s] = cx + x * scale;
        sy[s] = cy - y * scale;
        col[s] = colourIndexFor(x, y);
      }
    }
  }

  function strokeColourPass(targetCtx, palette, lineWidth, alpha, maxSegSq, maxPoolSq) {
    targetCtx.lineWidth = lineWidth;
    targetCtx.globalAlpha = alpha;
    for (let colIdx = 0; colIdx < palette.length; colIdx++) {
      targetCtx.strokeStyle = palette[colIdx];
      targetCtx.beginPath();
      for (let ci = 0; ci < curves.length; ci++) {
        const curve = curves[ci];
        const sx = curve.sx;
        const sy = curve.sy;
        const col = curve.col;
        const n = curve.count;
        let inRun = false;
        for (let s = 1; s < n; s++) {
          if (col[s] === colIdx) {
            const dx = sx[s] - sx[s - 1];
            const dy = sy[s] - sy[s - 1];
            const d2 = dx * dx + dy * dy;
            if (d2 <= maxSegSq && (maxPoolSq === 0 || d2 <= maxPoolSq)) {
              if (!inRun) {
                targetCtx.moveTo(sx[s - 1], sy[s - 1]);
                inRun = true;
              }
              targetCtx.lineTo(sx[s], sy[s]);
              continue;
            }
          }
          inRun = false;
        }
      }
      targetCtx.stroke();
    }
  }

  function renderInkBuffer(size, shortSide) {
    if (!inkCtx) return;
    Gallery.fillBackground(inkCtx, size, BACKGROUND);

    const maxSegSq = Math.pow(shortSide * 0.095, 2);
    const poolSegSq = Math.pow(shortSide * 0.0085, 2);

    inkCtx.save();
    inkCtx.globalCompositeOperation = 'multiply';
    inkCtx.lineCap = 'butt';
    inkCtx.lineJoin = 'bevel';

    // Pass 1: rich fountain-pen tint wash for deep dark chromatic body.
    strokeColourPass(inkCtx, WASH_PALETTE, Math.max(1.6, shortSide * 0.003), 0.17, maxSegSq, 0);
    // Pass 2: crisp dark fountain-pen nib lines.
    strokeColourPass(inkCtx, INK_PALETTE, Math.max(0.68, shortSide * 0.00112), 0.48, maxSegSq, 0);
    // Pass 3: near-black chromatic ink pooling along compressed caustic ridges.
    strokeColourPass(inkCtx, DEEP_PALETTE, Math.max(1.05, shortSide * 0.0017), 0.62, maxSegSq, poolSegSq);

    inkCtx.restore();

    if (grain) {
      inkCtx.save();
      inkCtx.globalAlpha = 0.015;
      inkCtx.fillStyle = grain;
      inkCtx.fillRect(0, 0, size.width, size.height);
      inkCtx.restore();
    }
  }

  function stepAndDrawSynapses(ctx, dt, time, shortSide) {
    const maxSeg = shortSide * 0.095;
    const minSeg = Math.max(0.6, shortSide * 0.0018);

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineCap = 'round';

    for (let i = 0; i < synapses.length; i++) {
      const syn = synapses[i];
      let curve = curves[syn.curveIdx];
      let maxIndex = curve.count - 1;
      const radius = Math.max(1.1, shortSide * syn.radiusRel);

      let budget = syn.speedRel * shortSide * dt;
      let guard = 0;
      while (budget > 0 && guard < 18) {
        guard++;
        const i0 = Math.max(0, Math.min(maxIndex - 1, Math.floor(syn.pos)));
        const segLen = Math.hypot(
          curve.sx[i0 + 1] - curve.sx[i0],
          curve.sy[i0 + 1] - curve.sy[i0]
        );
        const effLen = Math.max(minSeg, Math.min(maxSeg, segLen));
        const stepFrac = Math.min(1, budget / effLen);
        syn.pos += syn.dir * stepFrac;
        budget -= stepFrac * effLen;

        if (syn.pos >= maxIndex) {
          if (curve.closed) {
            syn.pos -= maxIndex;
          } else {
            syn.curveIdx = Math.floor(random.next() * curves.length);
            curve = curves[syn.curveIdx];
            maxIndex = curve.count - 1;
            syn.pos = syn.dir > 0 ? 0 : maxIndex - 0.01;
          }
        } else if (syn.pos < 0) {
          if (curve.closed) {
            syn.pos += maxIndex;
          } else {
            syn.curveIdx = Math.floor(random.next() * curves.length);
            curve = curves[syn.curveIdx];
            maxIndex = curve.count - 1;
            syn.pos = syn.dir > 0 ? 0 : maxIndex - 0.01;
          }
        }
      }

      const idx = Math.max(0, Math.min(maxIndex - 1, Math.floor(syn.pos)));
      const frac = syn.pos - idx;
      const hx = curve.sx[idx] + (curve.sx[idx + 1] - curve.sx[idx]) * frac;
      const hy = curve.sy[idx] + (curve.sy[idx + 1] - curve.sy[idx]) * frac;
      const breathe = 0.84 + 0.16 * Math.sin(time * 2.4 + syn.phase);

      // Subtle, hair-thin warm-champagne light wake along the dark ink line.
      let tx = hx;
      let ty = hy;
      for (let t = 1; t <= syn.tailSteps; t++) {
        let pIdx = idx - syn.dir * t;
        if (curve.closed) {
          pIdx = ((pIdx % maxIndex) + maxIndex) % maxIndex;
        } else if (pIdx < 0 || pIdx > maxIndex) {
          break;
        }
        const nx = curve.sx[pIdx];
        const ny = curve.sy[pIdx];
        if (Math.hypot(nx - tx, ny - ty) > maxSeg) break;

        const fade = 1 - t / syn.tailSteps;
        ctx.strokeStyle = 'rgba(232, 202, 130, ' + (fade * fade * 0.62 * breathe) + ')';
        ctx.lineWidth = Math.max(0.7, radius * (0.42 + 0.65 * fade));
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        tx = nx;
        ty = ny;
      }

      // Subtle pale champagne halo + tiny luminous warm-ivory mote.
      const haloR = radius * 3.1;
      const halo = ctx.createRadialGradient(hx, hy, 0, hx, hy, haloR);
      halo.addColorStop(0, 'rgba(255, 251, 232, ' + (0.94 * breathe) + ')');
      halo.addColorStop(0.38, 'rgba(232, 202, 130, ' + (0.48 * breathe) + ')');
      halo.addColorStop(1, 'rgba(232, 202, 130, 0)');

      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(hx, hy, haloR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 252, 240, ' + (0.96 * breathe) + ')';
      ctx.beginPath();
      ctx.arc(hx, hy, radius * 0.78, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function draw(ctx, size, dt, time) {
    const shortSide = Math.min(size.width, size.height);
    if (frameIndex % INK_REFRESH_EVERY === 0) {
      const scale = (shortSide / 2) / EXTENT;
      const k = constantsAt(time);
      updateCurves(k, size.width / 2, size.height / 2, scale);
      renderInkBuffer(size, shortSide);
    }
    frameIndex++;

    if (inkCanvas) {
      ctx.drawImage(inkCanvas, 0, 0, size.width, size.height);
    } else {
      Gallery.fillBackground(ctx, size, BACKGROUND);
    }

    stepAndDrawSynapses(ctx, dt, time, shortSide);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: 300,
  });
})();
