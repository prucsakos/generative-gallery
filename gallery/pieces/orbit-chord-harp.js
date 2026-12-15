// Orbit Chord Harp: divergent variation of #24 (A Plume of Colour in Still Water).
// Connects angular-sorted points of a slowly morphing Clifford strange attractor into
// tensioned curved harp-string chords across five separated mineral hues, with subtle
// drifting sparks. Press D (or open with ?theme=light) to toggle dark/light mode.
(function () {
  'use strict';

  const DEFAULT_SEED = 5050;
  const N = 1600;
  const STRIDE = 19;
  const EXTENT = 2.42;

  const THEMES = {
    dark: {
      bg: '#0a0d14',
      bgEdge: '#05060b',
      ink: ['#72cca0', '#ebb663', '#eb7c70', '#69c8e3', '#b091eb'],
      deep: ['#d4faea', '#ffebc2', '#ffd1c9', '#ccf3ff', '#eadcff'],
      spark: '#fffbe8',
      halo: 'rgba(255, 208, 125, ',
    },
    light: {
      bg: '#f4f2ee',
      bgEdge: '#eae6de',
      ink: ['#1d471d', '#6f490c', '#661a14', '#113a48', '#311a4f'],
      deep: ['#0a1d0b', '#382003', '#300906', '#061820', '#140824'],
      spark: '#fff8de',
      halo: 'rgba(232, 200, 124, ',
    },
  };

  const urlParams = new URLSearchParams(window.location.search);
  let isDark = urlParams.get('theme') !== 'light';

  function syncPageTheme() {
    if (!document.body) return;
    document.body.classList.toggle('piece-page--pale', !isDark);
  }
  syncPageTheme();

  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key && e.key.toLowerCase() === 'd') {
      isDark = !isDark;
      syncPageTheme();
    }
  });

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed + 303);
  const phaseA = seed === DEFAULT_SEED ? 0.5 : random.range(0, Math.PI * 2);
  const phaseB = seed === DEFAULT_SEED ? 2.1 : random.range(0, Math.PI * 2);

  const px = new Float32Array(N);
  const py = new Float32Array(N);
  const pbin = new Uint8Array(N);
  const angs = new Float32Array(N);
  const order = new Int32Array(N);
  let grain = null;

  function hueBin(x, y) {
    return Math.floor(((Math.atan2(y, x) + Math.PI) / (Math.PI * 2)) * 5) % 5;
  }

  function setup(ctx, size) {
    grain = Gallery.createGrainPattern(ctx, seed + 37, 140);
    Gallery.fillBackground(ctx, size, (isDark ? THEMES.dark : THEMES.light).bg);
  }

  function draw(ctx, size, dt, time) {
    const pal = isDark ? THEMES.dark : THEMES.light;
    const w = size.width;
    const h = size.height;
    const short = Math.min(w, h);
    const scale = (short * 0.5) / EXTENT;
    const cx = w * 0.5;
    const cy = h * 0.52;

    const bgGrad = ctx.createRadialGradient(cx, cy, short * 0.08, cx, cy, Math.max(w, h) * 0.78);
    bgGrad.addColorStop(0, pal.bg);
    bgGrad.addColorStop(1, pal.bgEdge);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const a = -1.70 + 0.09 * Math.sin(time * 0.024 + phaseA);
    const b = 1.80 + 0.08 * Math.cos(time * 0.019 + phaseB);
    const c = -0.90 + 0.10 * Math.sin(time * 0.015 + phaseA + 1.0);
    const d = -0.40 + 0.10 * Math.cos(time * 0.021 + phaseB + 2.0);

    let x = 0.12;
    let y = -0.15;
    for (let warm = 0; warm < 40; warm++) {
      const nx = Math.sin(a * y) + c * Math.cos(a * x);
      const ny = Math.sin(b * x) + d * Math.cos(b * y);
      x = nx;
      y = ny;
    }

    for (let i = 0; i < N; i++) {
      const nx = Math.sin(a * y) + c * Math.cos(a * x);
      const ny = Math.sin(b * x) + d * Math.cos(b * y);
      x = nx;
      y = ny;
      px[i] = cx + x * scale;
      py[i] = cy - y * scale;
      pbin[i] = hueBin(x, y);
      order[i] = i;
      angs[i] = Math.atan2(py[i] - cy, px[i] - cx);
    }
    order.sort(function (i, j) { return angs[i] - angs[j]; });

    const maxDistSq = Math.pow(short * 0.42, 2);
    const minDistSq = Math.pow(short * 0.02, 2);
    const rimDistSq = Math.pow(short * 0.08, 2);

    ctx.save();
    ctx.globalCompositeOperation = isDark ? 'screen' : 'multiply';
    for (let col = 0; col < 5; col++) {
      ctx.strokeStyle = pal.ink[col];
      ctx.lineWidth = Math.max(0.45, short * 0.00095);
      ctx.globalAlpha = isDark ? 0.28 : 0.30;
      ctx.beginPath();
      for (let k = 0; k < N; k++) {
        const i0 = order[k];
        if (pbin[i0] !== col) continue;
        const i1 = order[(k + STRIDE) % N];
        const dx = px[i1] - px[i0];
        const dy = py[i1] - py[i0];
        const d2 = dx * dx + dy * dy;
        if (d2 >= minDistSq && d2 <= maxDistSq) {
          const mx = (px[i0] + px[i1]) * 0.5;
          const my = (py[i0] + py[i1]) * 0.5;
          const qx = mx + (cx - mx) * 0.14;
          const qy = my + (cy - my) * 0.14;
          ctx.moveTo(px[i0], py[i0]);
          ctx.quadraticCurveTo(qx, qy, px[i1], py[i1]);
        }
      }
      ctx.stroke();

      ctx.strokeStyle = pal.deep[col];
      ctx.lineWidth = Math.max(0.65, short * 0.0014);
      ctx.globalAlpha = isDark ? 0.54 : 0.58;
      ctx.beginPath();
      for (let k = 0; k < N; k++) {
        const i0 = order[k];
        if (pbin[i0] !== col) continue;
        const i1 = order[(k + 1) % N];
        const dx = px[i1] - px[i0];
        const dy = py[i1] - py[i0];
        if (dx * dx + dy * dy <= rimDistSq) {
          ctx.moveTo(px[i0], py[i0]);
          ctx.lineTo(px[i1], py[i1]);
        }
      }
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = isDark ? 'lighter' : 'source-over';
    const r = Math.max(1.2, short * 0.0023);
    const haloR = r * (isDark ? 4.4 : 3.2);
    for (let s = 0; s < 14; s++) {
      const idx = order[Math.floor(((time * 24 + s * (N / 14)) % N + N) % N)];
      const sx = px[idx];
      const sy = py[idx];
      const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, haloR);
      halo.addColorStop(0, pal.halo + '0.78)');
      halo.addColorStop(0.36, pal.halo + '0.36)');
      halo.addColorStop(1, pal.halo + '0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.spark;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (grain) {
      ctx.save();
      ctx.globalAlpha = isDark ? 0.018 : 0.014;
      ctx.fillStyle = grain;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
    cycle: 300,
  });
})();
