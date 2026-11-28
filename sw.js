// Offline: the app's files and Python (from the CDN) are kept in the cache. The CDN files are
// versioned and never change -> cache first. The app's own files -> the network if it answers
// within 3 s (a new version arrives at once), else the cached copy (offline, weak signal).
const VERSION = "2a365f0c5d";
const CACHE = "coach-phone-" + VERSION;
const PRECACHE = ["version.txt", "wheels/list.txt?v=2a365f0c5d", "app.zip?v=2a365f0c5d", "wheels/fastapi-0.115.12-py3-none-any.whl", "wheels/python_multipart-0.0.20-py3-none-any.whl", "wheels/starlette-0.46.2-py3-none-any.whl"];
const CDN = "https://cdn.jsdelivr.net/pyodide/";
const FONTS = ["https://fonts.googleapis.com/", "https://fonts.gstatic.com/"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["./", "index.html", "shell.js?v=" + VERSION,
    "static/style.css?v=" + VERSION, "static/icon.svg", "static/icon-192.png", "manifest.webmanifest", ...PRECACHE])));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keep = new Set([CACHE, "coach-phone-cdn", "coach-phone-fonts"]);
    for (const k of await caches.keys()) if (!keep.has(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (req.url.startsWith(CDN)) {
    e.respondWith(caches.open("coach-phone-cdn").then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
  } else if (FONTS.some((p) => req.url.startsWith(p))) {
    e.respondWith(caches.open("coach-phone-fonts").then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res.ok || res.type === "opaque") c.put(req, res.clone());
        return res;
      } catch (err) {
        return hit || Response.error();
      }
    }));
  } else if (url.origin === location.origin) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const key = url.pathname.endsWith("/") ? new Request(url.origin + url.pathname) : req;
      const net = fetch(req, { cache: "no-cache" }).then((res) => { if (res.ok) c.put(key, res.clone()); return res; });
      const late = new Promise((ok) => setTimeout(ok, 3000));
      const first = await Promise.race([net.catch(() => null), late]);
      if (first) return first;
      const hit = await c.match(key, { ignoreSearch: url.pathname.endsWith("version.txt") });
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      return net;
    }));
  }
});
