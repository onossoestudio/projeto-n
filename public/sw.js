const GUARDA = "sem-conexao-1";
self.addEventListener("install", (e) => e.waitUntil(caches.open(GUARDA).then((c) => c.addAll(["/sem-conexao.html", "/icone.svg"])).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== GUARDA).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => { if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(() => caches.match("/sem-conexao.html"))); });
// Aviso no celular: texto curto, sem nome e sem dado de saúde. Só abre endereço do próprio espaço.
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data.json(); } catch { /* vale o texto geral */ }
  const rota = /^\/app(\/[a-z0-9-]+)*$/.test(d.r) ? d.r : "/app";
  e.waitUntil(self.registration.showNotification("Seu espaço", { body: typeof d.t === "string" ? d.t.slice(0, 160) : "Há uma novidade para você.", icon: "/icone-192.png", badge: "/icone-192.png", tag: String(d.g || "geral"), data: { rota } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const rota = e.notification.data?.rota ?? "/app";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((l) => { const j = l.find((c) => new URL(c.url).pathname.startsWith("/app")); return j ? j.focus().then((c) => c.navigate(rota)) : self.clients.openWindow(rota); }));
});
