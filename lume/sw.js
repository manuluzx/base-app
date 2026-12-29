// Guarda a "casca" do app para abrir sem internet. Os dados pessoais não passam por aqui.
const V = "lume-5", A = ["./", "index.html", "app.js", "../config.js", "manifest.webmanifest", "icone-180.png", "icone-192.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(V).then(c => c.addAll(A)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("lume-") && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => {
    if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(V).then(x => x.put(e.request, c))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
self.addEventListener("push", e => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.t || "Lume Planner", { body: d.c || "", tag: d.g, icon: "icone-192.png", badge: "icone-192.png", lang: "pt-BR", data: { g: d.g } }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(l => (l = l.filter(x => x.url.includes("/lume/"))).length ? l[0].focus().then(c => c.postMessage({ g: (e.notification.data || {}).g })) : clients.openWindow(String((e.notification.data || {}).g).startsWith("semana") ? "./#sem" : "./")));
});
