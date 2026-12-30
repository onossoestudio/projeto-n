const GUARDA = "sem-conexao-2", PLANO = "plano-1", VALE = 30 * 864e5;
self.addEventListener("install", (e) => e.waitUntil(caches.open(GUARDA).then((c) => c.addAll(["/sem-conexao.html", "/icone.svg"])).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== GUARDA && x !== PLANO && x !== "rascunho-1").map((x) => caches.delete(x)))).then(() => self.clients.claim())));
// O paciente guarda no aparelho o plano atual e a lista de compras. Só serve quando a internet falha, e por até 30 dias.
async function guardado(url) {
  if (!(await caches.has(PLANO))) return;
  const c = await caches.open(PLANO), m = await c.match("/app/guardado"), em = m ? (await m.json()).em : 0;
  if (Date.now() - em > VALE) { await caches.delete(PLANO); return; }
  return c.match(url, { ignoreVary: true });
}
// Avisa a tela de que a página veio do aparelho: há Wi-Fi conectado e sem internet, e nele o navegador se diz ligado.
const marcado = async (r) => new Response((await r.text()).replace("<html ", '<html data-guardado="sim" '), { headers: r.headers });
async function semRede(url) {
  if (url.pathname === "/app" || url.pathname.startsWith("/app/")) {
    const r = await guardado(url.href); if (r) return marcado(r);
    if (await guardado("/app/plano")) return Response.redirect("/app/plano", 302);
  }
  return caches.match("/sem-conexao.html");
}
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(() => semRede(url)));
  else if (url.origin === location.origin && /^\/(_next\/static|api\/app\/(logo|arquivo))(\/|$)/.test(url.pathname)) e.respondWith(fetch(e.request).catch(async (falha) => { const r = await guardado(url.href); if (r) return r; throw falha; }));
});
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
