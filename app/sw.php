<?php
// Service worker, served by PHP so the cache name follows the app version.
header('Content-Type: application/javascript; charset=utf-8');
header('Cache-Control: no-cache');
$v = is_file(__DIR__ . '/VERSION') ? trim((string) file_get_contents(__DIR__ . '/VERSION')) : 'dev';
?>
/* Packliste service worker: offline app shell.
   Static assets: cache-first (they are versioned via ?v=). Pages: network-first with cached fallback.
   API, uploads, PDFs and auth are never cached (always live, always behind login). */
const VERSION = 'packliste-<?= preg_replace('/[^0-9A-Za-z.\-]/', '', $v) ?>';
const SHELL = ['assets/app-icons/icon-192.png', 'assets/favicon.svg', 'assets/icons/sprite.svg', 'offline.html'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const p = url.pathname;
  if (/\/(api|files|pdf|login|logout|setup|sw|join|pin|wifi)\.php$/.test(p) || p.includes('/uploads/')) return;

  if (p.includes('/assets/')) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('offline.html')));
  }
});
