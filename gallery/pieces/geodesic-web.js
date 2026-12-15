// Geodesic Web: divergent variation of #24 (A Plume of Colour in Still Water).
// Fibonacci-seeded nodes carried through three iterations of a Clifford strange attractor
// and linked live into a breathing proximity lattice of tension filaments across five hues.
// Press D (or open with ?theme=dark) to toggle light/dark mode.
(function () {
  'use strict';

  const DEFAULT_SEED = 5050;
  const COUNT = 280;
  const EXTENT = 2.38;

  const THEMES = {
    light: {
      bg: '#f4f2ee',
      bgEdge: '#eae6de',
      ink: ['#1d471d', '#6f490c', '#661a14', '#113a48', '#311a4f'],
      deep: ['#0a1d0b', '#382003', '#300906', '#061820', '#140824'],
      spark: '#fff8de',
      halo: 'rgba(232, 200, 124, ',
    },
    dark: {
      bg: '#0a0d14',
      bgEdge: '#05060b',
      ink: ['#72cca0', '#ebb663', '#eb7c70', '#69c8e3', '#b091eb'],
      deep: ['#d4faea', '#ffebc2', '#ffd1c9', '#ccf3ff', '#eadcff'],
      spark: '#fffbe8',
      halo: 'rgba(255, 208, 125, ',
    },
  };

  const urlParams = new URLSearchParams(window.location.search);
  let isDark = urlParams.get('theme') === 'dark';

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
  const random = Gallery.createRandom(seed + 707);
  const phaseA = seed === DEFAULT_SEED ? 1.1 : random.range(0, Math.PI * 2);
  const phaseB = seed === DEFAULT_SEED ? 2.7 : random.range(0, Math.PI * 2);

  const u0 = new Float32Array(COUNT);
  const v0 = new Float32Array(COUNT);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < COUNT; i++) {
    const r = 1.85 * Math.sqrt((i + 0.5) / COUNT);
    const ang = i * golden;
    u0[i] = Math.cos(ang) * r;
    v0[i] = Math.sin(ang) * r;
  }

  const sx = new Float32Array(COUNT);
  const sy = new Float32Array(COUNT);
  const bin = new Uint8Array(COUNT);
  let grain = null;

  function hueBin(x, y) {
    return Math.floor(((Math.atan2(y, x) + Math.PI) / (Math.PI * 2)) * 5) % 5;
  }

  function setup(ctx, size) {
    grain = Gallery.createGrainPattern(ctx, seed + 79, 140);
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

    const a = -1.52 + 0.11 * Math.sin(time * 0.025 + phaseA);
    const b = 1.62 + 0.10 * Math.cos(time * 0.020 + phaseB);
    const c = 1.12 + 0.10 * Math.sin(time * 0.017 + phaseA + 1.1);
    const d = 0.82 + 0.10 * Math.cos(time * 0.023 + phaseB + 2.2);

    for (let i = 0; i < COUNT; i++) {
      let x = u0[i];
      let y = v0[i];
      for (let it = 0; it < 3; it++) {
        const nx = Math.sin(a * y) + c * Math.cos(a * x);
        const ny = Math.sin(b * x) + d * Math.cos(b * y);
        x = nx;
        y = ny;
      }
      sx[i] = cx + x * scale;
      sy[i] = cy - y * scale;
      bin[i] = hueBin(x, y);
    }

    const maxD = short * 0.115;
    const maxD2 = maxD * maxD;
    const tightD2 = maxD2 * 0.34;

    ctx.save();
    ctx.globalCompositeOperation = isDark ? 'screen' : 'multiply';
    ctx.lineCap = 'round';
    for (let col = 0; col < 5; col++) {
      ctx.strokeStyle = pal.ink[col];
      ctx.lineWidth = Math.max(0.45, short * 0.00105);
      ctx.globalAlpha = isDark ? 0.34 : 0.38;
      ctx.beginPath();
      for (let i = 0; i < COUNT; i++) {
        if (bin[i] !== col) continue;
        const xi = sx[i];
        const yi = sy[i];
        for (let j = i + 1; j < COUNT; j++) {
          const dx = sx[j] - xi;
          const dy = sy[j] - yi;
          const d2 = dx * dx + dy * dy;
          if (d2 <= maxD2 && d2 > tightD2) {
            ctx.moveTo(xi, yi);
            ctx.lineTo(sx[j], sy[j]);
          }
        }
      }
      ctx.stroke();

      ctx.strokeStyle = pal.deep[col];
      ctx.lineWidth = Math.max(0.75, short * 0.00165);
      ctx.globalAlpha = isDark ? 0.68 : 0.72;
      ctx.beginPath();
      for (let i = 0; i < COUNT; i++) {
        if (bin[i] !== col) continue;
        const xi = sx[i];
        const yi = sy[i];
        for (let j = i + 1; j < COUNT; j++) {
          const dx = sx[j] - xi;
          const dy = sy[j] - yi;
          if (dx * dx + dy * dy <= tightD2) {
            ctx.moveTo(xi, yi);
            ctx.lineTo(sx[j], sy[j]);
          }
        }
      }
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = isDark ? 'lighter' : 'source-over';
    const r = Math.max(1.0, short * 0.0020);
    const haloR = r * (isDark ? 4.4 : 3.2);
    for (let i = 0; i < COUNT; i += 14) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.2 + i * 0.7);
      if (pulse <= 0.35) continue;
      const halo = ctx.createRadialGradient(sx[i], sy[i], 0, sx[i], sy[i], haloR);
      halo.addColorStop(0, pal.halo + (0.82 * pulse).toFixed(3) + ')');
      halo.addColorStop(0.36, pal.halo + (0.38 * pulse).toFixed(3) + ')');
      halo.addColorStop(1, pal.halo + '0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sx[i], sy[i], haloR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.spark;
      ctx.beginPath();
      ctx.arc(sx[i], sy[i], r * 0.72, 0, Math.PI * 2);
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
