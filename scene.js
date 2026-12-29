/* Kreslená scéna: každá hloubka má vlastní canvas, rozostření dělá CSS filtr
   (ctx.filter neumí Safari na iPhonu). */
(function (root) {
  'use strict';

  const BLEED = 0.2;          // přesah vrstev přes okraj, aby rozmazání nesvítilo na krajích
  const LAYERS = ['sky', 'back', 'lights', 'person3', 'person2', 'person', 'front', 'marks'];
  // druhá a třetí osoba: posun do strany (m), svetr, rukávy
  const EXTRAS = [
    { layer: 'person2', x: 0.7, top: '#3f7fb5', arm: '#356d9c' },
    { layer: 'person3', x: -0.75, top: '#d9a13b', arm: '#bd8a2e' }
  ];
  const TILE_M = 2;           // jedna dlaždice listí = 2 m ve skutečnosti
  const TILE_PX = 512;

  function rng(seed) {
    return function () {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
  }

  function leafTile(colors, seed) {
    const c = document.createElement('canvas');
    c.width = c.height = TILE_PX;
    const g = c.getContext('2d');
    const r = rng(seed);
    g.fillStyle = colors[0];
    g.fillRect(0, 0, TILE_PX, TILE_PX);
    for (let i = 0; i < 1500; i++) {
      const x = r() * TILE_PX, y = r() * TILE_PX;
      const a = r() * Math.PI, len = 8 + r() * 11;
      g.fillStyle = colors[1 + Math.floor(r() * (colors.length - 1))];
      // kreslí se i přes hranu, aby dlaždice navazovala
      [-TILE_PX, 0, TILE_PX].forEach(function (dx) {
        [-TILE_PX, 0, TILE_PX].forEach(function (dy) {
          g.beginPath();
          g.ellipse(x + dx, y + dy, len, len * 0.45, a, 0, Math.PI * 2);
          g.fill();
        });
      });
    }
    return c;
  }

  let tiles = null;

  function create(stage) {
    const layers = {};
    LAYERS.forEach(function (name) {
      const c = document.createElement('canvas');
      c.className = 'layer';
      stage.appendChild(c);
      layers[name] = c;
    });
    return layers;
  }

  // p: { sensor, f, N, s (mm), bg (mm za postavou), people (1–3), gap (mm mezi osobami),
  //      far (mm, zadní mez ostrosti) }
  function render(stage, layers, p) {
    const W = stage.clientWidth, Hh = stage.clientHeight;
    if (!W) return;
    if (!tiles) {
      tiles = {
        hedge: leafTile(['#1f3d2c', '#2c5a3a', '#3f7a46', '#17301f', '#6a9a4e'], 11),
        tree: leafTile(['#162c25', '#224235', '#2f5741', '#10221c'], 23)
      };
    }

    const sensor = root.DOF.SENSORS[p.sensor];
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const s = p.s / 1000;                      // m
    const back = s + p.bg / 1000;
    const frameH = (sensor.h * s) / p.f;       // výška záběru v rovině postavy (m)
    // zblízka míříme na obličej, z dálky na celou postavu
    const t = Math.min(Math.max((frameH - 0.6) / 2, 0), 1);
    const aimY = 1.56 - 0.6 * t;

    const ctx = {};
    LAYERS.forEach(function (name) {
      const c = layers[name];
      const cw = W * (1 + 2 * BLEED), ch = Hh * (1 + 2 * BLEED);
      const pw = Math.round(cw * dpr), ph = Math.round(ch * dpr);
      if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }
      const g = c.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, cw, ch);
      g.translate(W * BLEED, Hh * BLEED);
      ctx[name] = g;
    });

    // px na metr ve vzdálenosti z; y je výška nad zemí
    const ppm = function (z) { return (p.f / sensor.w) * W / z; };
    const sx = function (x, z) { return W / 2 + x * ppm(z); };
    const sy = function (y, z) { return Hh / 2 - (y - aimY) * ppm(z); };

    const blurPx = function (d) {
      return (root.DOF.blurOnSensor(p.f, p.N, p.s, d) / sensor.w) * W;
    };
    // rozmazaný kotouč o průměru b odpovídá zhruba gaussovskému sigma b/4
    const setBlur = function (name, b) {
      const sigma = Math.min(b / 4, W * 0.09);
      layers[name].style.filter = sigma > 0.25 ? 'blur(' + sigma.toFixed(2) + 'px)' : 'none';
    };

    drawSky(ctx.sky, W, Hh, sy(aimY, 1), ppm);
    drawBackground(ctx.back, W, Hh, back, ppm, sx, sy);
    drawLights(ctx.lights, W, Hh, back, blurPx(back * 1000), ppm, sx, sy);
    drawPerson(ctx.person, sx(0, s), sy(0, s), ppm(s), '#d8564a', '#c4473a');
    EXTRAS.forEach(function (e, i) {
      if (i + 2 > p.people) return;
      const d = p.s + (i + 1) * p.gap, z = d / 1000;
      drawPerson(ctx[e.layer], sx(e.x, z), sy(0, z), ppm(z), e.top, e.arm);
      setBlur(e.layer, blurPx(d));
    });
    // zaostřovací rámeček kolem obličeje každé ostré osoby; u jediné není co rozlišovat
    if (p.people > 1) {
      [0].concat(EXTRAS.map(function (e) { return e.x; })).slice(0, p.people).forEach(function (x, i) {
        const d = p.s + i * p.gap, z = d / 1000;
        if (d <= p.far) drawMark(ctx.marks, sx(x, z), sy(1.56, z), ppm(z));
      });
    }
    const frontD = p.s * 0.6;
    drawFront(ctx.front, W, Hh);

    setBlur('sky', blurPx(Infinity));
    setBlur('back', blurPx(back * 1000));
    setBlur('front', blurPx(frontD));
    layers.lights.style.filter = 'none';
    layers.person.style.filter = 'none';
  }

  function drawSky(g, W, H, horizon) {
    const m = Math.max(W, H) * BLEED;
    const grad = g.createLinearGradient(0, -m, 0, horizon);
    grad.addColorStop(0, '#243a63');
    grad.addColorStop(0.6, '#8a6a8f');
    grad.addColorStop(1, '#f2a971');
    g.fillStyle = grad;
    g.fillRect(-m, -m, W + 2 * m, H + 2 * m);
    // vzdálené kopce v nekonečnu
    [['#5b5378', 0.16, 0], ['#3d4263', 0.09, 2]].forEach(function (hill) {
      g.fillStyle = hill[0];
      g.beginPath();
      g.moveTo(-m, H + m);
      for (let x = -m; x <= W + m; x += 6) {
        const u = x / W;
        g.lineTo(x, horizon - H * hill[1] * (0.7 + 0.3 * Math.sin(u * 7 + hill[2]) + 0.15 * Math.sin(u * 19)));
      }
      g.lineTo(W + m, H + m);
      g.fill();
    });
  }

  function drawBackground(g, W, H, z, ppm, sx, sy) {
    const k = ppm(z);
    const halfW = (W * (0.5 + BLEED)) / k;       // viditelná polovina šířky (m)
    const ground = sy(0, z);

    const fillLeaves = function (tile) {
      const pattern = g.createPattern(tile, 'repeat');
      const scale = (k * TILE_M) / TILE_PX;
      pattern.setTransform(new DOMMatrix([scale, 0, 0, scale, sx(0, z), ground]));
      g.fillStyle = pattern;
      g.fill();
    };

    // stromy, na pevných místech po 3,2 m
    const step = 3.2;
    for (let i = Math.floor(-halfW / step) - 1; i <= halfW / step + 1; i++) {
      const r = rng(1000 + ((i % 500) + 500) * 97);
      r(); r();
      const x = i * step + r() * 1.6;
      const h = 2.6 + r() * 2.2;
      g.fillStyle = '#2a2320';
      g.fillRect(sx(x - 0.1, z), sy(h * 0.6, z), 0.2 * k, h * 0.6 * k);
      g.beginPath();
      [[0, h, 1.0], [-0.7, h - 0.6, 0.8], [0.7, h - 0.5, 0.85], [0, h - 0.9, 0.9]].forEach(function (b) {
        g.moveTo(sx(x + b[0] + b[2], z), sy(b[1], z));
        g.arc(sx(x + b[0], z), sy(b[1], z), b[2] * k, 0, Math.PI * 2);
      });
      fillLeaves(tiles.tree);
    }

    // živý plot
    g.beginPath();
    g.moveTo(-W * BLEED, H * (1 + BLEED));
    for (let px = -W * BLEED; px <= W * (1 + BLEED) + 4; px += 4) {
      const x = (px - W / 2) / k;
      g.lineTo(px, sy(1.55 + 0.12 * Math.sin(x * 4.1) + 0.08 * Math.sin(x * 11.3), z));
    }
    g.lineTo(W * (1 + BLEED), H * (1 + BLEED));
    g.closePath();
    fillLeaves(tiles.hedge);

    // trávník
    if (ground < H * (1 + BLEED)) {
      const grass = g.createLinearGradient(0, ground, 0, H * (1 + BLEED));
      grass.addColorStop(0, '#31492f');
      grass.addColorStop(1, '#5c7a3c');
      g.fillStyle = grass;
      g.fillRect(-W * BLEED, ground, W * (1 + 2 * BLEED), H * (1 + BLEED) - ground);
    }
  }

  // světýlka se kreslí jako kotouče — tak vypadá skutečný bokeh
  function drawLights(g, W, H, z, blur, ppm, sx, sy) {
    const k = ppm(z);
    const halfW = (W * (0.5 + BLEED)) / k;
    const step = 0.34;
    const own = Math.max(0.028 * k, 0.6);       // poloměr žárovky
    const radius = own + Math.min(blur / 2, W * 0.14);
    const alpha = Math.max(0.3, Math.min(1, Math.pow((own * 2.5) / radius, 0.8)));
    const colors = ['255,214,130', '255,176,104', '255,240,200', '255,150,120'];
    const wire = function (x) { return 1.95 - 0.22 * Math.abs(Math.sin((x * Math.PI) / 2.4)); };

    g.strokeStyle = 'rgba(20,20,25,' + (blur > 3 ? 0.15 : 0.8) + ')';
    g.lineWidth = Math.max(0.008 * k, 0.5);
    g.beginPath();
    for (let px = -W * BLEED; px <= W * (1 + BLEED); px += 3) {
      const y = sy(wire((px - W / 2) / k), z);
      if (px === -W * BLEED) g.moveTo(px, y); else g.lineTo(px, y);
    }
    g.stroke();

    let from = Math.floor(-halfW / step), to = Math.ceil(halfW / step);
    const skip = Math.max(1, Math.ceil((to - from) / 500));
    from = Math.floor(from / skip) * skip;
    for (let i = from; i <= to; i += skip) {
      const x = i * step;
      const n = ((i % 4) + 4) % 4;
      g.fillStyle = 'rgba(' + colors[n] + ',' + alpha + ')';
      g.beginPath();
      g.arc(sx(x, z), sy(wire(x) - 0.04, z), radius, 0, Math.PI * 2);
      g.fill();
    }
  }

  // čtyři rohy jako při potvrzení zaostření ve foťáku; k je px na metr
  function drawMark(g, x, y, k) {
    const a = Math.max(0.19 * k, 7);            // polovina strany
    const arm = a * 0.45;
    g.beginPath();
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) {
      const cx = x + c[0] * a, cy = y + c[1] * a;
      g.moveTo(cx - c[0] * arm, cy);
      g.lineTo(cx, cy);
      g.lineTo(cx, cy - c[1] * arm);
    });
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(0,0,0,.55)';
    g.stroke();
    g.lineWidth = 2;
    g.strokeStyle = '#4ade80';
    g.stroke();
  }

  // souřadnice v metrech, počátek u nohou, y roste nahoru
  function drawPerson(g, x0, y0, k, top, arm) {
    g.save();
    g.translate(x0, y0);
    g.scale(k, -k);

    const shape = function (color, pts) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
      g.closePath();
      g.fill();
    };
    const oval = function (color, x, y, rx, ry) {
      g.fillStyle = color;
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    };
    const line = function (color, width, pts) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(pts[0], pts[1]);
      g.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]);
      g.stroke();
    };

    // vlasy vzadu
    oval('#4a2b1c', 0, 1.56, 0.155, 0.19);
    // nohy a boty
    shape('#2b3447', [-0.15, 0.92, -0.01, 0.92, -0.03, 0.06, -0.13, 0.06]);
    shape('#2b3447', [0.01, 0.92, 0.15, 0.92, 0.13, 0.06, 0.03, 0.06]);
    oval('#17171c', -0.09, 0.04, 0.085, 0.04);
    oval('#17171c', 0.09, 0.04, 0.085, 0.04);
    // ruce
    line(arm, 0.085, [-0.19, 1.34, -0.3, 1.12, -0.26, 0.86]);
    line(arm, 0.085, [0.19, 1.34, 0.3, 1.12, 0.26, 0.86]);
    oval('#e8b594', -0.26, 0.81, 0.038, 0.055);
    oval('#e8b594', 0.26, 0.81, 0.038, 0.055);
    // svetr s proužky (detail pro posouzení ostrosti)
    shape(top, [-0.07, 1.42, -0.2, 1.38, -0.22, 1.2, -0.17, 0.88, 0.17, 0.88, 0.22, 1.2, 0.2, 1.38, 0.07, 1.42]);
    g.strokeStyle = '#f4d9b8';
    g.lineWidth = 0.009;
    for (let y = 0.95; y < 1.3; y += 0.055) {
      g.beginPath();
      g.moveTo(-0.17, y);
      g.lineTo(0.17, y);
      g.stroke();
    }
    // krk a hlava
    shape('#dca684', [-0.042, 1.47, 0.042, 1.47, 0.045, 1.39, 0, 1.36, -0.045, 1.39]);
    oval('#e8b594', -0.108, 1.555, 0.018, 0.028);
    oval('#e8b594', 0.108, 1.555, 0.018, 0.028);
    oval('#f0c2a0', 0, 1.56, 0.108, 0.135);
    // ofina
    g.fillStyle = '#5a3522';
    g.beginPath();
    g.moveTo(-0.115, 1.58);
    g.bezierCurveTo(-0.14, 1.75, 0.14, 1.75, 0.115, 1.58);
    g.bezierCurveTo(0.08, 1.65, 0.0, 1.66, -0.02, 1.645);
    g.bezierCurveTo(-0.05, 1.62, -0.09, 1.61, -0.115, 1.58);
    g.fill();
    for (let i = 0; i < 14; i++) {
      const x = -0.1 + i * 0.015;
      line('#8a5a38', 0.0022, [x, 1.66 + 0.02 * Math.sin(i), x - 0.035, 1.7, x * 1.15, 1.6 + 0.04 * (1 - Math.abs(x) * 8)]);
    }
    // oči, obočí, pusa
    [-0.042, 0.042].forEach(function (x) {
      oval('#fdf8f2', x, 1.565, 0.022, 0.012);
      oval('#3d6b63', x, 1.565, 0.0105, 0.0105);
      oval('#111', x, 1.565, 0.0055, 0.0055);
      oval('#fff', x + 0.004, 1.569, 0.0026, 0.0026);
      line('#2c1a10', 0.0045, [x - 0.025, 1.572, x, 1.585, x + 0.025, 1.572]);
      line('#5a3522', 0.008, [x - 0.026, 1.595, x, 1.608, x + 0.024, 1.598]);
    });
    line('#c98f70', 0.005, [0.004, 1.55, 0.016, 1.515, -0.006, 1.512]);
    line('#a9443f', 0.011, [-0.035, 1.48, 0, 1.458, 0.035, 1.48]);
    g.restore();
  }

  // větev s listy v popředí, v rohu záběru
  function drawFront(g, W, H) {
    const r = rng(77);
    const colors = ['#2e6b3f', '#46894a', '#6fa552', '#1f4a30'];
    const u = W / 100;
    [[-2, H + 2 * u, 26, 46], [W + 2 * u, -2 * u, 22, 30]].forEach(function (c) {
      for (let i = 0; i < c[3]; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * c[2] * u;
        const x = c[0] + Math.cos(a) * d, y = c[1] + Math.sin(a) * d * 0.7;
        const rot = r() * Math.PI, len = (3 + r() * 3) * u;
        g.fillStyle = colors[i % colors.length];
        g.beginPath();
        g.ellipse(x, y, len, len * 0.45, rot, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = 'rgba(255,255,220,.35)';
        g.lineWidth = 0.25 * u;
        g.beginPath();
        g.moveTo(x - Math.cos(rot) * len, y - Math.sin(rot) * len);
        g.lineTo(x + Math.cos(rot) * len, y + Math.sin(rot) * len);
        g.stroke();
      }
    });
  }

  root.Scene = { create: create, render: render };
})(this);
