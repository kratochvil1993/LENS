/* Výpočty hloubky ostrosti. Všechny délky v milimetrech. */
(function (root) {
  'use strict';

  // coc = největší rozptylový kroužek, který ještě vypadá ostře
  const SENSORS = {
    ff:   { name: 'Full frame', w: 36,   h: 24,   coc: 0.030, crop: 1 },
    apsc: { name: 'APS-C',      w: 23.5, h: 15.7, coc: 0.020, crop: 1.5 }
  };

  function compute(sensor, f, N, s) {
    const c = SENSORS[sensor].coc;
    const H = (f * f) / (N * c) + f;            // hyperfokální vzdálenost
    const near = (s * (H - f)) / (H + s - 2 * f);
    const far = s < H ? (s * (H - f)) / (H - s) : Infinity;
    return { H: H, near: near, far: far, total: far - near };
  }

  // Průměr rozostřeného bodu na čipu pro předmět ve vzdálenosti d (zaostřeno na s)
  function blurOnSensor(f, N, s, d) {
    const k = (f * f) / (N * (s - f));
    return d === Infinity ? k : (k * Math.abs(d - s)) / d;
  }

  const api = { SENSORS: SENSORS, compute: compute, blurOnSensor: blurOnSensor };
  if (typeof module !== 'undefined') module.exports = api;
  else root.DOF = api;
})(this);
