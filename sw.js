/* Nejdřív síť, ať se nové verze projeví hned; bez signálu se bere uložená kopie. */
'use strict';

const CACHE = 'lens-v1';
const FILES = [
  './', 'index.html', 'style.css', 'dof.js', 'scene.js', 'app.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  // na github.io sdílí všechny projekty jednu doménu, mažeme jen vlastní mezipaměti
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys
      .filter(function (k) { return k.indexOf('lens-') === 0 && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(function (res) {
      if (res.ok) {
        const copy = res.clone();
        e.waitUntil(caches.open(CACHE).then(function (c) { return c.put(e.request, copy); }));
      }
      return res;
    }).catch(function () {
      return caches.match(e.request, { cacheName: CACHE, ignoreSearch: true }).then(function (hit) {
        return hit || Response.error();
      });
    })
  );
});
