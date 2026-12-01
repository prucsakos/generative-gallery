// Grey Lichen Creeps Along the Currents of the Stone: a flow field driven by layered noise, read as
// moss and lichen on stone, in monochrome with fine grain. A scatter of colonies is seeded on a
// speckled grey stone, some pale and some dark. Each colony sends out thousands of tiny growing
// tips, and every tip creeps along a field of directions built from three layers of noise, a
// broad one that carries it across the stone and finer ones that make it curl, leaving a faint
// mark that never fades. The marks pile up, so each colony spreads outward as a ring of fine
// winding tendrils, thickening behind its edge, and neighbouring colonies grow toward one another.
// When the stone is crowded the piece fades and the colonies start again on bare rock.
(function () {
  'use strict';

  const DEFAULT_SEED = 5380;
  const OCTAVES = 3; // layers of noise: broad drift, then finer curl
  const NOISE_SCALE = 0.0034;
  const NOISE_DRIFT = 0.012; // how fast the field itself changes, per second
  const TURNS = 2; // how many full turns the noise can give a heading
  const COLONIES = 13;
  const TIPS = 1500; // growing tips at once
  const SPEED = 15; // pixels per second a tip creeps
  const OUTWARD = 5; // pixels per second a tip is also carried away from its colony's centre
  const LIFE_MIN = 5; // seconds a tip lives before it is set down again at its colony's edge
  const LIFE_MAX = 12;
  const GROW_FROM = 0.02; // a colony's radius at the start, as a fraction of the shorter side
  const GROW_SPEED = 0.0026; // how fast it widens, as a fraction of the shorter side per second
  const RIM = 0.3; // tips are set down in the outer part of a colony, this share of its radius
  const RUN = 110; // seconds before the stone is crowded and the piece fades and starts again
  const STONE_TOP = '#44484a';
  const STONE_BOTTOM = '#2c2f31';

  // Add ?seed=<number> to the URL for a different stone.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const noise = Gallery.createLayeredNoise(random, OCTAVES);

  let colonies = [];
  let tips = [];
  let short = 1;
  let now = 0;

  function setup(ctx, size) {
    short = Math.min(size.width, size.height);
    const rng = Gallery.createRandom(seed + 1);

    // The stone: a grey gradient, with fine pale and dark specks scattered over it.
    Gallery.fillLinearSky(ctx, size, STONE_TOP, STONE_BOTTOM);
    const specks = Math.round((size.width * size.height) / 90);
    for (let i = 0; i < specks; i++) {
      const light = rng.next() < 0.5;
      ctx.fillStyle = light ? 'rgba(235, 235, 232, ' + rng.range(0.03, 0.1) + ')' : 'rgba(8, 8, 8, ' + rng.range(0.05, 0.16) + ')';
      ctx.fillRect(rng.range(0, size.width), rng.range(0, size.height), rng.range(0.6, 1.8), rng.range(0.6, 1.8));
    }

    colonies = [];
    for (let i = 0; i < COLONIES; i++) {
      colonies.push({
        x: rng.range(0.06, 0.94) * size.width,
        y: rng.range(0.08, 0.92) * size.height,
        // Pale, dark or mid grey, so the lichens differ.
        tone: i % 3 === 0 ? [236, 236, 230] : i % 3 === 1 ? [14, 14, 14] : [150, 152, 150],
        alpha: i % 3 === 2 ? 0.16 : 0.2,
      });
    }
    tips = [];
    for (let i = 0; i < TIPS; i++) {
      tips.push({ colony: i % COLONIES, x: 0, y: 0, age: 1, life: 0 });
    }
  }

  // Sets a tip down at the rim of its colony, which widens as the piece goes on.
  function plant(tip, time) {
    const colony = colonies[tip.colony];
    const radius = (GROW_FROM + GROW_SPEED * time) * short;
    const a = random.range(0, Gallery.TAU);
    const r = radius * (1 - RIM * random.next());
    tip.x = colony.x + Math.cos(a) * r;
    tip.y = colony.y + Math.sin(a) * r;
    tip.age = 0;
    tip.life = random.range(LIFE_MIN, LIFE_MAX);
  }

  function draw(ctx, size, dt, time) {
    now = time;
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.9;
    for (const tip of tips) {
      if (tip.age >= tip.life) {
        plant(tip, time);
        continue;
      }
      const colony = colonies[tip.colony];
      const turn = noise(tip.x * NOISE_SCALE, tip.y * NOISE_SCALE + time * NOISE_DRIFT) * Gallery.TAU * TURNS;
      // Away from the colony's centre, as well as along the current.
      const ox = tip.x - colony.x;
      const oy = tip.y - colony.y;
      const od = Math.hypot(ox, oy) + 1;
      const vx = Math.cos(turn) * SPEED + (ox / od) * OUTWARD;
      const vy = Math.sin(turn) * SPEED + (oy / od) * OUTWARD;
      const fromX = tip.x;
      const fromY = tip.y;
      tip.x += vx * dt;
      tip.y += vy * dt;
      tip.age += dt;
      if (tip.x < -5 || tip.x > size.width + 5 || tip.y < -5 || tip.y > size.height + 5) {
        tip.age = tip.life;
        continue;
      }
      ctx.strokeStyle = 'rgba(' + colony.tone[0] + ', ' + colony.tone[1] + ', ' + colony.tone[2] + ', ' + colony.alpha * Math.sin((Math.PI * tip.age) / tip.life) + ')';
      ctx.beginPath();
      ctx.moveTo(fromX, fromY);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
    }
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    done: function () {
      return now >= RUN;
    },
    setup: setup,
    draw: draw,
  });
})();
