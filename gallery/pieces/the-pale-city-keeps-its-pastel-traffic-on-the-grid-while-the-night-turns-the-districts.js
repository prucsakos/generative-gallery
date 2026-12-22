// The Pale City Keeps Its Pastel Traffic on the Grid While the Night Turns the Districts: a flow field driven by layered noise, read as a city
// seen from above at night, in pastel colours on a pale background. A flow field gives every point of the window a direction; thousands of
// particles drift along those directions and each leaves a thin trail, so the invisible field shows as lines. Here the field is made of two
// layers of noise, a broad one that cuts the window into districts and a finer one that bends their edges, and the direction is then snapped
// to the four directions of a street grid, each district turned a little from its neighbours. The particles are the traffic: they run straight
// along a street until they cross into the next district, where the grid turns and they turn with it. The noise drifts, so over minutes the
// districts slowly swell and shift. The trails fade on a fixed clock, so they keep their length at any refresh rate.
(function () {
  'use strict';

  const DEFAULT_SEED = 2323;
  const DISTRICTS = 7; // how many steps the broad noise is cut into
  const FIELD_SCALE = 0.0011;
  const FIELD_DRIFT = 0.006;

  const seed = Gallery.seedFromUrl(DEFAULT_SEED);
  const random = Gallery.createRandom(seed);
  const broad = Gallery.createLayeredNoise(random, 2);
  const fine = Gallery.createLayeredNoise(random, 3);

  const field = Gallery.createTrailField({
    rng: random,
    background: '#f2eee6',
    veil: 'rgba(242, 238, 230, 0.03)',
    veilEvery: 6,
    palette: ['#f2a0b6', '#f6bf98', '#9fd8bf', '#b4a2ea', '#96c4f0', '#f0d684', '#f2a0b6', '#b4a2ea'],
    density: 1 / 520,
    speed: 46,
    lifeMin: 14,
    lifeMax: 30,
    alpha: 0.7,
    lineWidth: 1.5,
    glowWidth: 0,
    glowAlpha: 0,
    angleAt: function (x, y, time) {
      const drift = time * FIELD_DRIFT;
      // The district: broad noise, bent at its edges by the fine noise, cut into steps.
      const n = broad(x * FIELD_SCALE + drift, y * FIELD_SCALE) + (fine(x * 0.004, y * 0.004 - drift) - 0.5) * 0.12;
      const k = Math.floor(n * DISTRICTS);
      // The street grid: one of four directions, with each district turned a little from the next.
      return k * Math.PI * 0.5 + (k % 3 - 1) * 0.16;
    },
  });

  Gallery.animate({
    setup: field.setup,
    draw: field.draw,
  });
})();
