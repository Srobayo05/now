// Copia de seguridad: un archivo que el usuario guarda donde quiera.
(function () {
  const texto = $("#copia-texto");
  const guardarBoton = $("#copia-guardar");
  const restaurarBoton = $("#copia-restaurar");
  const archivo = $("#copia-archivo");
  const normal = texto.textContent;
  let pendiente = null; // copia leída que espera confirmación

  function esperar(nuevas) {
    pendiente = nuevas;
    guardarBoton.textContent = nuevas ? "Cancelar" : "Guardar copia";
    restaurarBoton.textContent = nuevas ? "Reemplazar" : "Restaurar";
    restaurarBoton.classList.toggle("confirmar", Boolean(nuevas));
  }

  async function guardarCopia() {
    const contenido = JSON.stringify({ app: "now", version: 1, actividades }, null, 1);
    const f = new File([contenido], `now-copia-${fechaLocal(0)}.json`, { type: "application/json" });
    // En iPhone abre el menú Compartir, donde está "Guardar en Archivos".
    if (navigator.maxTouchPoints && navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] });
    else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(f);
      a.download = f.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
    texto.textContent = "Listo. Guarda ese archivo en un lugar seguro.";
  }

  guardarBoton.addEventListener("click", async () => {
    if (pendiente) {
      esperar(null);
      texto.textContent = normal;
      return;
    }
    if (!actividades.length) return (texto.textContent = "Todavía no hay actividades para guardar.");
    try {
      await guardarCopia();
    } catch (e) {
      if (e.name !== "AbortError") texto.textContent = "No se pudo guardar la copia. " + e.message;
    }
  });

  restaurarBoton.addEventListener("click", () => {
    if (!pendiente) return archivo.click();
    actividades = pendiente;
    esperar(null);
    guardar();
    for (const el of document.querySelectorAll("[data-ids]")) delete el.dataset.ids;
    pintar();
    texto.textContent = "Copia restaurada.";
  });

  archivo.addEventListener("change", async () => {
    const f = archivo.files[0];
    archivo.value = "";
    if (!f) return;
    try {
      const datos = JSON.parse(await f.text());
      if (datos?.app !== "now" || !Array.isArray(datos.actividades)) throw 0;
      const nuevas = datos.actividades.map(Motor.restaurar);
      if (new Set(nuevas.map((a) => a.id)).size !== nuevas.length) throw 0;
      esperar(nuevas);
      texto.textContent = `Actividades en la copia: ${nuevas.length}. Reemplazarán todo lo que tienes ahora (${actividades.length}).`;
    } catch {
      texto.textContent = "Ese archivo no es una copia de Now o está dañado. No se cambió nada.";
    }
  });
})();
