// Corre en segundo plano: muestra los avisos y deja abrir la app sin internet.
importScripts("motor.js", "avisos.js");

const COPIA = "app";
const ARCHIVOS = ["/", "estilo.css", "motor.js", "avisos.js", "app.js", "copia.js", "instalar.js", "manifest.webmanifest", "iconos/icono-180.png"];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(COPIA).then((c) => c.addAll(ARCHIVOS)));
});
self.addEventListener("activate", (e) => e.waitUntil(clients.claim()));

// Primero internet, para ver tus cambios de diseño; si no hay, la copia guardada.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  const propia = url.origin === location.origin && !url.pathname.startsWith("/api/");
  const letra = /^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (e.request.method !== "GET" || !(propia || letra)) return;
  e.respondWith((async () => {
    const copia = await caches.open(COPIA);
    try {
      const r = await fetch(e.request, propia ? { cache: "no-cache" } : {});
      if (r.ok || r.type === "opaque") e.waitUntil(copia.put(e.request, r.clone()));
      return r;
    } catch (error) {
      const guardada = await copia.match(e.request, { ignoreSearch: propia });
      if (guardada) return guardada;
      throw error;
    }
  })());
});

self.addEventListener("push", (e) => {
  e.waitUntil((async () => {
    let m = { titulo: "¿Qué te hace falta por hacer?", cuerpo: "Revisa tus actividades." };
    try {
      const r = await (await caches.open("datos")).match("/actividades");
      if (r) m = Avisos.mensaje(await r.json(), Date.now());
    } catch {} // pase lo que pase, hay que mostrar un aviso
    await self.registration.showNotification(m.titulo, { body: m.cuerpo, icon: "iconos/icono-192.png" });
  })());
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const [abierta] = await clients.matchAll({ type: "window", includeUncontrolled: true });
    return abierta ? abierta.focus() : clients.openWindow("/");
  })());
});
