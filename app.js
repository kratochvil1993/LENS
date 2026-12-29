(function () {
  'use strict';

  const FOCALS = [14, 20, 24, 28, 35, 50, 70, 85, 105, 135, 200];
  const APERTURES = [1.4, 1.8, 2, 2.8, 4, 5.6, 8, 11, 16];
  const BACKGROUNDS = [1, 3, 10, 30, 100];                 // m za postavou
  const MIN_D = 0.5, MAX_D = 30;                            // m

  const state = {
    compare: false,
    active: 'a',
    bg: 10,
    s: 2,                       // vzdálenost od postavy, společná pro A i B
    a: { sensor: 'ff', f: 50, N: 1.8 },
    b: { sensor: 'apsc', f: 35, N: 1.8 }
  };

  const $ = function (sel, el) { return (el || document).querySelector(sel); };
  const app = $('#app');
  const views = {};

  const num = function (v, digits) {
    return v.toLocaleString('cs-CZ', { maximumFractionDigits: digits });
  };
  // nezlomitelná mezera, ať se číslo neoddělí od jednotky
  const dist = function (mm) {
    if (mm === Infinity) return '∞';
    if (mm < 1000) return num(mm / 10, mm < 100 ? 1 : 0) + '\u00a0cm';
    const m = mm / 1000;
    return num(m, m < 10 ? 2 : m < 100 ? 1 : 0) + '\u00a0m';
  };

  // posuvník 0–1000 ↔ vzdálenost v metrech (logaritmicky)
  const toDistance = function (v) {
    const d = MIN_D * Math.pow(MAX_D / MIN_D, v / 1000);
    const step = d < 3 ? 0.05 : d < 10 ? 0.1 : 0.5;
    return +(Math.round(d / step) * step).toFixed(2);
  };
  const toSlider = function (d) {
    return Math.round(1000 * Math.log(d / MIN_D) / Math.log(MAX_D / MIN_D));
  };

  function fill(select, values, label) {
    values.forEach(function (v) { select.add(new Option(label(v), v)); });
  }

  ['a', 'b'].forEach(function (id) {
    const node = $('#variant').content.firstElementChild.cloneNode(true);
    node.dataset.id = id;
    $('#variants').appendChild(node);
    const view = {
      node: node,
      stage: $('.stage', node),
      sensor: $('[name=sensor]', node),
      f: $('[name=f]', node),
      N: $('[name=N]', node)
    };
    view.layers = Scene.create(view.stage);
    $('.badge', node).textContent = id.toUpperCase();
    fill(view.f, FOCALS, function (v) { return v + ' mm'; });
    fill(view.N, APERTURES, function (v) { return 'f/' + num(v, 1); });
    view.sensor.value = state[id].sensor;
    view.f.value = state[id].f;
    view.N.value = state[id].N;

    node.addEventListener('input', function () {
      state[id].sensor = view.sensor.value;
      state[id].f = +view.f.value;
      state[id].N = +view.N.value;
      schedule();
    });
    views[id] = view;
  });

  // jeden posuvník vzdálenosti: v porovnání stojí mimo nastavení A a B
  const distance = $('#distance');
  const slider = $('input', distance);
  slider.value = toSlider(state.s);
  slider.addEventListener('input', function (e) {
    e.stopPropagation();
    state.s = toDistance(+slider.value);
    schedule();
  });
  function placeDistance() {
    const parent = state.compare ? $('#variants') : $('.controls', views.a.node);
    if (distance.parentNode !== parent) parent.appendChild(distance);
  }

  const bgSelect = $('#bg');
  fill(bgSelect, BACKGROUNDS, function (v) { return v + ' m za postavou'; });
  bgSelect.value = state.bg;
  bgSelect.addEventListener('change', function () { state.bg = +bgSelect.value; schedule(); });

  const compareBtn = $('#compare');
  compareBtn.addEventListener('click', function () {
    state.compare = !state.compare;
    state.active = 'a';
    schedule();
  });

  document.querySelectorAll('[data-tab]').forEach(function (btn) {
    btn.addEventListener('click', function () { state.active = btn.dataset.tab; schedule(); });
  });

  function renderView(id) {
    const view = views[id], p = state[id];
    const s = state.s * 1000, bg = state.bg * 1000;
    const sensor = DOF.SENSORS[p.sensor];
    const r = DOF.compute(p.sensor, p.f, p.N, s);
    const node = view.node;
    const set = function (key, text) { $('[data-out=' + key + ']', node).textContent = text; };

    Scene.render(view.stage, view.layers, { sensor: p.sensor, f: p.f, N: p.N, s: s, bg: bg });

    set('caption', sensor.name + ' · ' + p.f + ' mm · f/' + num(p.N, 1) + ' · ' + dist(s));
    $('output', distance).textContent = dist(s);
    set('total', dist(r.total));
    set('near', dist(r.near));
    set('far', dist(r.far));
    set('H', dist(r.H));
    set('eq', num(p.f * sensor.crop, 0) + ' mm');
    const blur = DOF.blurOnSensor(p.f, p.N, s, s + bg) / sensor.w * 100;
    set('blur', blur < 0.1 ? 'téměř žádné' : num(blur, 1) + ' % šířky');

    // osa vzdáleností, logaritmická
    const lo = 300, hi = 200000;
    const pos = function (mm) {
      const c = Math.min(Math.max(mm, lo), hi);
      return (100 * Math.log(c / lo)) / Math.log(hi / lo);
    };
    const zone = $('.zone', node);
    zone.style.left = Math.min(pos(r.near), pos(s) - 1.25) + '%';
    zone.style.width = Math.max(pos(r.far) - pos(r.near), 2.5) + '%';
    $('.mark.subject', node).style.left = pos(s) + '%';
    $('.mark.back', node).style.left = pos(s + bg) + '%';
  }

  function render() {
    app.classList.toggle('compare', state.compare);
    app.dataset.active = state.active;
    compareBtn.setAttribute('aria-pressed', state.compare);
    document.querySelectorAll('[data-tab]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.dataset.tab === state.active);
    });
    views.b.node.hidden = !state.compare;
    placeDistance();
    renderView('a');
    if (state.compare) renderView('b');
  }

  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; render(); });
  }

  // motiv: auto / světlý / tmavý
  const themeBtns = document.querySelectorAll('[data-theme-set]');
  function setTheme(theme) {
    if (theme === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    themeBtns.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.themeSet === theme); });
    try { localStorage.setItem('theme', theme); } catch (e) { /* soukromý režim */ }
  }
  themeBtns.forEach(function (b) {
    b.addEventListener('click', function () { setTheme(b.dataset.themeSet); });
  });
  let saved = 'auto';
  try { saved = localStorage.getItem('theme') || 'auto'; } catch (e) { /* soukromý režim */ }
  setTheme(saved);

  // offline režim; při otevření přímo ze souboru se nezapíná
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(function () { /* appka funguje i bez něj */ });
  }

  // barva horní lišty v nainstalované appce podle zvoleného motivu
  function paintBar() {
    const color = getComputedStyle(document.body).backgroundColor;
    document.querySelectorAll('meta[name=theme-color]').forEach(function (m) { m.content = color; });
  }
  themeBtns.forEach(function (b) { b.addEventListener('click', paintBar); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintBar);
  paintBar();

  new ResizeObserver(schedule).observe($('#variants'));
  render();
})();
