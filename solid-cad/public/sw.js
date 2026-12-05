// SolidCAD offline: guarda tudo o que a aplicação carrega (incluindo o kernel WASM) na primeira
// utilização; depois abre sem internet. Uma versão nova substitui a cache anterior.
const VERSION = new URL(self.location.href).searchParams.get("v") || "dev";
const CACHE = "solidcad-" + VERSION;

self.addEventListener("install", (e) => {
  // ficheiros base + todos os da versão compilada (precache.json, gerado pelo vite.config.ts)
  const base = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg", "./icon-192.png", "./icon-512.png"];
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) =>
        fetch("./precache.json", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : []))
          .catch(() => [])
          .then((list) => c.addAll([...new Set([...base, ...list.filter((f) => f !== "index.html").map((f) => "./" + f)])])),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("solidcad-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.includes("/api/")) return;
  if (req.mode === "navigate") {
    // página: rede primeiro (para apanhar versões novas), cache sem internet
    e.respondWith(
      fetch(req)
        .then((r) => {
          const copy = r.clone();
          caches.open(CACHE).then((c) => c.put("./index.html", copy));
          return r;
        })
        .catch(() => caches.match("./index.html", { ignoreVary: true }).then((r) => r || caches.match("./", { ignoreVary: true }))),
    );
    return;
  }
  // ficheiros com hash no nome: cache primeiro
  e.respondWith(
    caches.match(req, { ignoreVary: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((r) => {
          if (r.ok) {
            const copy = r.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return r;
        }),
    ),
  );
});
