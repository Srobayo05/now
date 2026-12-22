// Instalación en el celular y avisos. Al servidor solo viajan las horas, nunca los nombres.
(function () {
  const caja = document.querySelector("#avisos");
  const boton = caja.querySelector("button");
  const DIAS = 30; // se programan los próximos 30 días cada vez que abres la app
  if (!("serviceWorker" in navigator) || !window.isSecureContext || location.protocol === "file:") return;

  let ultimo = "";
  let turno = Promise.resolve();
  const registro = navigator.serviceWorker.register("sw.js").then(() => navigator.serviceWorker.ready);

  function dispositivo() {
    let id = localStorage.getItem("now.dispositivo");
    if (!id) localStorage.setItem("now.dispositivo", (id = crypto.randomUUID()));
    return id;
  }
  async function api(metodo, datos) {
    const r = await fetch("/api/avisos/" + dispositivo(), { method: metodo, body: datos && JSON.stringify(datos) });
    if (!r.ok) throw new Error("El servidor respondió " + r.status);
    return r.json();
  }
  const suscripcion = async () => (await registro).pushManager?.getSubscription();

  async function sincronizar() {
    // Copia para sw.js, que no puede leer localStorage.
    await (await caches.open("datos")).put("/actividades", new Response(JSON.stringify(actividades)));
    const sub = await suscripcion();
    if (!sub) return;
    const ahora = Date.now();
    const horas = actividades.flatMap((a) => Avisos.eventos(a, ahora, ahora + DIAS * 86400000)).map((e) => Math.round(e.cuando));
    const avisos = [...new Set(horas)].sort((a, b) => a - b).slice(0, 500);
    const firma = sub.endpoint + avisos;
    if (firma === ultimo) return;
    await api("PUT", { endpoint: sub.endpoint, avisos });
    ultimo = firma;
  }
  // De uno en uno, para que un envío viejo no pise a uno nuevo.
  const pedirSincronizar = () => (turno = turno.then(sincronizar).catch((e) => console.warn("Avisos sin sincronizar:", e.message)));

  function decir(texto, accion) {
    caja.hidden = !texto;
    caja.querySelector("p").textContent = texto || "";
    boton.hidden = !accion;
    boton.textContent = accion || "";
  }

  async function revisar() {
    const instalada = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
    const iphone = /iPhone|iPad/.test(navigator.userAgent);
    if (iphone && !instalada) return decir("Para recibir avisos: toca Compartir, luego “Agregar a inicio”, y abre Now desde ese icono.");
    if (!("PushManager" in window) || !("Notification" in window)) return decir("");
    if (Notification.permission === "denied") return decir("Los avisos están bloqueados. Actívalos en Ajustes → Notificaciones → Now.");
    if (Notification.permission === "granted" && (await suscripcion())) return decir("");
    decir("Now puede avisarte cuando se abra una ventana y cuando esté por cerrarse.", "Activar avisos");
  }

  boton.addEventListener("click", async () => {
    // iPhone solo muestra la pregunta si se pide justo al tocar.
    const permiso = Notification.requestPermission();
    boton.disabled = true;
    try {
      if ((await permiso) !== "granted") return await revisar();
      const { clave } = await api("GET");
      const reg = await registro;
      const vieja = await reg.pushManager.getSubscription();
      if (vieja) await vieja.unsubscribe();
      await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: clave });
      ultimo = "";
      await sincronizar();
      await api("POST"); // aviso de prueba
      await revisar();
    } catch (e) {
      decir("No se pudieron activar los avisos. " + e.message, "Reintentar");
    } finally {
      boton.disabled = false;
    }
  });

  addEventListener("guardado", pedirSincronizar);
  addEventListener("online", pedirSincronizar);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    pedirSincronizar();
    revisar();
  });
  navigator.storage?.persist?.();
  pedirSincronizar();
  revisar();
})();
