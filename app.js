(function () {
  'use strict';

  const FOCALS = [10, 14, 16, 20, 23, 24, 28, 33, 35, 50, 56, 70, 85, 105, 135, 200];
  const APERTURES = [1.4, 1.8, 2, 2.8, 4, 5.6, 8, 11, 16];
  const BACKGROUNDS = [1, 3, 10, 30, 100];                 // m za postavou
  const MIN_D = 0.5, MAX_D = 30;                            // m
  const PEOPLE = [1, 2, 3];
  const GAP = 500;                                          // mm mezi osobami do hloubky

  const state = {
    compare: false,
    active: 'a',
    bg: 10,
    people: 1,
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
    node.addEventListener('input', function () {
      matchNote.textContent = '';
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
  bgSelect.addEventListener('change', function () { state.bg = +bgSelect.value; schedule(); });

  const modeBtns = document.querySelectorAll('[data-mode]');
  modeBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      const compare = btn.dataset.mode === 'compare';
      if (compare === state.compare) return;
      state.compare = compare;
      state.active = 'a';
      matchNote.textContent = '';
      schedule();
    });
  });

  const peopleSelect = $('#people');
  fill(peopleSelect, PEOPLE, String);
  peopleSelect.addEventListener('change', function () { state.people = +peopleSelect.value; schedule(); });

  // „stejný záběr“: B dostane ohnisko, které zabere na svém čipu totéž co A
  // tlačítko patří k nastavení B, které mění
  $('.controls', views.b.node).appendChild($('#match-tools').content);
  const matchBtn = $('#match');
  const matchNote = $('#match-note');
  matchBtn.addEventListener('click', function () {
    const widthA = DOF.SENSORS[state.a.sensor].w / state.a.f;
    const wB = DOF.SENSORS[state.b.sensor].w;
    // nejbližší z nabízených ohnisek, porovnává se poměrem
    const off = function (f) { return Math.abs(Math.log(wB / f / widthA)); };
    state.b.f = FOCALS.reduce(function (best, f) { return off(f) < off(best) ? f : best; });
    views.b.f.value = state.b.f;
    const diff = Math.round((wB / state.b.f / widthA - 1) * 100);
    matchNote.textContent = 'B nastaveno na ' + state.b.f + '\u00a0mm: ' + (Math.abs(diff) <= 3
      ? 'zabírá prakticky totéž co A.'
      : 'nejbližší ohnisko v nabídce, záběr je o ' + Math.abs(diff) + '\u00a0% ' + (diff > 0 ? 'širší' : 'užší') + ' než u A.');
    schedule();
  });

  document.querySelectorAll('[data-tab]').forEach(function (btn) {
    btn.addEventListener('click', function () { state.active = btn.dataset.tab; schedule(); });
  });

  // o kolik se hloubka ostrosti B liší od A
  function difference(total) {
    const p = state.a;
    const other = DOF.compute(p.sensor, p.f, p.N, state.s * 1000).total;
    if (total === other) return 'stejně jako A';
    if (total === Infinity) return 'B sahá do nekonečna, A ne';
    if (other === Infinity) return 'A sahá do nekonečna, B ne';
    const d = total - other;
    if (Math.abs(d) < 5) return 'prakticky stejně jako A';
    return (d > 0 ? '+' : '−') + dist(Math.abs(d)) + ' oproti A';
  }

  function renderView(id) {
    const view = views[id], p = state[id];
    const s = state.s * 1000, bg = state.bg * 1000;
    const sensor = DOF.SENSORS[p.sensor];
    const r = DOF.compute(p.sensor, p.f, p.N, s);
    const node = view.node;
    const set = function (key, text) { $('[data-out=' + key + ']', node).textContent = text; };

    Scene.render(view.stage, view.layers, {
      sensor: p.sensor, f: p.f, N: p.N, s: s, bg: bg, people: state.people, gap: GAP, far: r.far
    });

    // první osoba je zaostřená, další stojí za ní
    let sharp = 0;
    for (let i = 0; i < state.people; i++) if (s + i * GAP <= r.far) sharp++;
    $('.people-row', node).hidden = state.people === 1;
    $('.focus-key', node).hidden = state.people === 1;
    set('people', sharp + ' ze ' + state.people);
    $('[data-label]', distance).textContent =
      'Vzdálenost od ' + (state.people > 1 ? 'první osoby' : 'postavy');

    set('caption', sensor.name + ' · ' + p.f + ' mm · f/' + num(p.N, 1) + ' · ' + dist(s));
    $('output', distance).textContent = dist(s);
    set('total', dist(r.total));
    set('tag', dist(r.total));
    // v porovnání má řádek s rozdílem i A, ať jsou oba sloupce stejně vysoké
    const diff = $('[data-out=diff]', node);
    diff.hidden = !state.compare;
    diff.textContent = id === 'b' && state.compare ? difference(r.total) : '\u00a0';
    set('near', dist(r.near));
    set('far', dist(r.far));
    set('H', dist(r.H));
    set('eq', num(p.f * sensor.crop, 0) + ' mm');
    const blur = DOF.blurOnSensor(p.f, p.N, s, s + bg) / sensor.w * 100;
    set('blur', blur < 0.1 ? 'téměř žádné'
      : (blur < 1 ? 'mírné' : blur < 3 ? 'výrazné' : 'velmi výrazné') + ' · ' + num(blur, 1) + '\u00a0% šířky');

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
    modeBtns.forEach(function (btn) {
      btn.setAttribute('aria-pressed', (btn.dataset.mode === 'compare') === state.compare);
    });
    document.querySelectorAll('[data-tab]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.dataset.tab === state.active);
    });
    views.b.node.hidden = !state.compare;
    placeDistance();
    renderView('a');
    if (state.compare) renderView('b');
    save();
  }

  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; render(); });
  }

  // nastavení se ukládá do adresy (dá se poslat) a do prohlížeče (pro příští otevření)
  function encode() {
    const pack = function (p) { return [p.sensor, p.f, p.N].join(','); };
    return 's=' + state.s + '&bg=' + state.bg + '&p=' + state.people + '&a=' + pack(state.a) + '&b=' + pack(state.b) +
      (state.compare ? '&ab=1' : '');
  }
  // z cizího odkazu se berou jen hodnoty, které appka sama nabízí
  function decode(text) {
    const q = new URLSearchParams(text);
    const s = parseFloat(q.get('s'));
    if (s >= MIN_D && s <= MAX_D) state.s = s;
    if (BACKGROUNDS.indexOf(+q.get('bg')) !== -1) state.bg = +q.get('bg');
    state.people = PEOPLE.indexOf(+q.get('p')) !== -1 ? +q.get('p') : 1;
    ['a', 'b'].forEach(function (id) {
      const v = (q.get(id) || '').split(',');
      if (Object.prototype.hasOwnProperty.call(DOF.SENSORS, v[0])) state[id].sensor = v[0];
      if (FOCALS.indexOf(+v[1]) !== -1) state[id].f = +v[1];
      if (APERTURES.indexOf(+v[2]) !== -1) state[id].N = +v[2];
    });
    state.compare = q.get('ab') === '1';
  }
  function syncControls() {
    slider.value = toSlider(state.s);
    bgSelect.value = state.bg;
    peopleSelect.value = state.people;
    ['a', 'b'].forEach(function (id) {
      ['sensor', 'f', 'N'].forEach(function (key) { views[id][key].value = state[id][key]; });
    });
  }
  // se zpožděním: Safari odmítá příliš časté přepisování adresy při tažení posuvníku
  let saveTimer = 0;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      const text = encode();
      try { history.replaceState(null, '', '#' + text); } catch (e) { /* nevadí */ }
      try { localStorage.setItem('state', text); } catch (e) { /* soukromý režim */ }
    }, 300);
  }
  let stored = location.hash.slice(1);
  if (!stored) {
    try { stored = localStorage.getItem('state') || ''; } catch (e) { /* soukromý režim */ }
  }
  if (stored) decode(stored);
  syncControls();
  window.addEventListener('hashchange', function () {
    decode(location.hash.slice(1));
    state.active = 'a';
    matchNote.textContent = '';
    syncControls();
    schedule();
  });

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
