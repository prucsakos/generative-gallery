// The Night City Turns Its Lights Around Five Plazas: a particle system pulled by moving
// gravity wells, read as a city seen from above at night, in warm earth tones. Thousands of
// points of light drift over a dark ground of brown, and five wells wander slowly across it,
// like the plazas and roundabouts of a city. Each well pulls the lights toward it and also
// turns them around it, so they settle into glowing ring roads and spiralling avenues that
// shift as the plazas move. A faint grid of streets lies under it all. Each light has its own
// warm tone, from deep terracotta through ochre to pale gold.
(function () {
  'use strict';

  const DEFAULT_SEED = 3366;
  const GROUND = [18, 11, 8];
  const STREET = 'rgba(176, 112, 70, 0.007)'; // laid on every frame, so each pass is almost nothing
  const TERRACOTTA = [168, 84, 56];
  const OCHRE = [220, 150, 78];
  const GOLD = [246, 222, 164];
  const PARTICLE_DENSITY = 1 / 520; // lights per square pixel
  const WELL_COUNT = 5;
  const WELL_PULL = 260; // a light's pull toward the wells that are not its own, at unit distance
  const RING_SPRING = 5.5; // how hard a light is drawn to its ring road, per second squared per pixel
  const RING_TURN = 46; // push along the ring road, which keeps the lights circling
  const RING_STEPS = [1, 1.75, 2.6, 3.6]; // ring roads round a plaza, as multiples of its first radius
  const WELL_SOFTNESS = 34; // distance below which the pull stops growing
  const DAMPING = 0.5; // share of velocity kept each second
  const MAX_SPEED = 56; // pixels per second
  const DRIFT_SPEED = 0.028; // radians per second the wells travel their paths
  const VEIL_EVERY = 5; // the veil is laid on one frame in five, five times as strong
  const VEIL_ALPHA = 0.05;
  const BLOCK = 64; // pixels between streets, at a window 1000 pixels wide

  // Add ?seed=<number> to the URL for a different city.
  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);

  const wells = [];
  for (let i = 0; i < WELL_COUNT; i++) {
    wells.push({
      u: random.range(0.15, 0.85),
      v: random.range(0.2, 0.8),
      swingU: random.range(0.08, 0.2),
      swingV: random.range(0.06, 0.14),
      phase: random.range(0, Math.PI * 2),
      rate: random.range(0.6, 1.2),
      spin: i % 2 === 0 ? 1 : -1, // wells turn the lights in alternating directions
      radius: random.range(0.04, 0.065), // the first ring road, as a fraction of the shorter side
    });
  }

  let lights = [];
  let frame = 0;
  const groundColour = 'rgb(' + GROUND.join(', ') + ')';
  const veilColour = 'rgba(' + GROUND.join(', ') + ', ' + VEIL_ALPHA * VEIL_EVERY + ')';

  function wellAt(well, size, time) {
    const angle = well.phase + DRIFT_SPEED * well.rate * time;
    return {
      x: (well.u + well.swingU * Math.cos(angle)) * size.width,
      y: (well.v + well.swingV * Math.sin(2 * angle)) * size.height,
    };
  }

  function setup(ctx, size) {
    Gallery.fillBackground(ctx, size, groundColour);
    const count = Math.round(size.width * size.height * PARTICLE_DENSITY);
    lights = [];
    for (let i = 0; i < count; i++) {
      const x = random.range(0, size.width);
      const y = random.range(0, size.height);
      const home = Math.floor(random.range(0, WELL_COUNT));
      const ring = RING_STEPS[Math.floor(random.range(0, RING_STEPS.length))] * wells[home].radius * Math.min(size.width, size.height);
      lights.push({ x: x, y: y, px: x, py: y, vx: 0, vy: 0, tone: random.range(0, 1), home: home, ring: ring * random.range(0.94, 1.06) });
    }
    frame = 0;
  }

  // Moves every light: each well pulls it in and turns it around, and it wraps at the edges.
  function step(size, dt, time) {
    const centres = wells.map(function (well) {
      return wellAt(well, size, time);
    });
    const keep = Math.pow(DAMPING, dt);

    for (const d of lights) {
      for (let i = 0; i < centres.length; i++) {
        const dx = centres[i].x - d.x;
        const dy = centres[i].y - d.y;
        const distance = Math.sqrt(dx * dx + dy * dy) + 1e-6;
        if (i === d.home) {
          // The light's own plaza holds it on a ring road and turns it along the ring.
          const toward = RING_SPRING * (distance - d.ring);
          const turn = RING_TURN * wells[i].spin;
          d.vx += ((dx / distance) * toward - (dy / distance) * turn) * dt;
          d.vy += ((dy / distance) * toward + (dx / distance) * turn) * dt;
        } else {
          // The other plazas pull a little, so the rings stretch toward their neighbours.
          const pull = WELL_PULL / (distance + WELL_SOFTNESS);
          d.vx += (dx / distance) * pull * dt;
          d.vy += (dy / distance) * pull * dt;
        }
      }
      d.vx *= keep;
      d.vy *= keep;
      const speed = Math.hypot(d.vx, d.vy);
      if (speed > MAX_SPEED) {
        d.vx = (d.vx / speed) * MAX_SPEED;
        d.vy = (d.vy / speed) * MAX_SPEED;
      }

      const fromX = d.x;
      const fromY = d.y;
      d.x = Gallery.wrap(d.x + d.vx * dt, size.width);
      d.y = Gallery.wrap(d.y + d.vy * dt, size.height);
      const wrapped = Math.abs(d.x - fromX) > size.width / 2 || Math.abs(d.y - fromY) > size.height / 2;
      d.px = wrapped ? d.x : fromX;
      d.py = wrapped ? d.y : fromY;
    }
  }

  // The colour for a tone from 0 to 1: terracotta, then ochre, then pale gold.
  function lightColour(t, alpha) {
    const c = t < 0.55 ? Gallery.mix(TERRACOTTA, OCHRE, t / 0.55) : Gallery.mix(OCHRE, GOLD, (t - 0.55) / 0.45);
    return 'rgba(' + Math.round(c[0]) + ', ' + Math.round(c[1]) + ', ' + Math.round(c[2]) + ', ' + alpha + ')';
  }

  function drawStreets(ctx, size) {
    const block = BLOCK * (size.width / 1000);
    ctx.strokeStyle = STREET;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = block / 2; x < size.width; x += block) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, size.height);
    }
    for (let y = block / 2; y < size.height; y += block) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(size.width, y + 0.5);
    }
    ctx.stroke();
  }

  function draw(ctx, size, dt, time) {
    // A veil on one frame in five, five times as strong: the lights fade the same, but the
    // canvas rounds each colour to a whole number and a veil this faint would leave a haze.
    frame++;
    if (frame % VEIL_EVERY === 0) {
      ctx.fillStyle = veilColour;
      ctx.fillRect(0, 0, size.width, size.height);
    }

    step(size, dt, time);

    ctx.lineCap = 'round';
    ctx.lineWidth = 1.4;
    for (const d of lights) {
      const speed = Math.min(1, Math.hypot(d.vx, d.vy) / MAX_SPEED);
      // Each light keeps its own warm tone; its speed only brightens it.
      ctx.strokeStyle = lightColour(d.tone, 0.35 + 0.55 * speed);
      ctx.beginPath();
      ctx.moveTo(d.px, d.py);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    }

    drawStreets(ctx, size);
  }

  Gallery.animate({
    canvas: document.querySelector('.piece-canvas'),
    setup: setup,
    draw: draw,
  });
})();
