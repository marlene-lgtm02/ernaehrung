// Service Worker: hält die App-Dateien bereit, Daten kommen immer frisch aus der Datenbank.
const CACHE = 'ernaehrung-v10';
const FILES = ['./', './index.html', './css/app.css', './js/app.js', './js/ui.js', './js/calc.js', './js/store.js', './js/supabase.js', './js/off.js', './js/basics.js', './js/cycle.js', './js/views/tracker.js', './js/views/training.js',
  './js/views/auth.js', './js/views/today.js', './js/views/add.js', './js/views/foodpicker.js', './js/views/recipes.js', './js/views/history.js', './js/views/profile.js',
  './manifest.webmanifest', './icons/icon-180.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Eigene Dateien: erst Netz (damit Updates sofort ankommen), ohne Netz aus dem Speicher.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      const copy = r.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request))
  );
});
