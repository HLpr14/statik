// Startet immer sofort aus dem Speicher. Eine neue Fassung lädt der Browser im Hintergrund als Ganzes,
// sie gilt ab dem nächsten Start. Auslöser ist ein neuer STAND, test/sw.test.mjs nennt den richtigen.
const PRAEFIX = "statik-";
const STAND = "a44fde6145";
const CACHE = PRAEFIX + STAND;
const HUELLE = ["./", "index.html", "app.js", "regeln.js", "speicher.js", "freunde.js", "inhalt.js", "einrichtung.js", "github.js", "liste.js", "manifest.webmanifest",
  "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-512-maskable.png", "icons/start.png"];

self.addEventListener("install", e => {
  // "reload" und STAND in der Adresse: sonst landen veraltete Dateien aus dem HTTP-Cache oder von GitHub Pages in der neuen Hülle.
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(HUELLE.map(pfad => new Request(pfad + "?" + STAND, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  // Nur eigene Caches: der Host kann weitere Seiten mit derselben Herkunft ausliefern.
  e.waitUntil(caches.keys()
    .then(namen => Promise.all(namen.filter(n => n.startsWith(PRAEFIX) && n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const { request } = e;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return await cache.match(request.url, { ignoreSearch: true })
      ?? (request.mode === "navigate" ? await cache.match("./", { ignoreSearch: true }) : undefined)
      ?? fetch(request);
  })());
});
