// Cuándo avisar y qué decir. Lo usan la app (para programar) y sw.js (para mostrar).
(function (global) {
  const MIN = 60 * 1000;
  const HORA_TODO_EL_DIA = 9; // las de "Todo el día" avisan a las 9:00, no a medianoche

  // Avisos de una actividad entre dos momentos, suponiendo que no se toca la app.
  function eventos(act, desde, hasta) {
    const a = structuredClone(act);
    const lista = [];
    const agregar = (tipo, cuando, cierra) => {
      if (cuando > desde && cuando <= hasta) lista.push({ tipo, cuando, cierra, nombre: a.nombre });
    };
    for (let i = 0; i < 1000 && a.ventana; i++) {
      if (a.corriendoDesde) {
        const fin = a.corriendoDesde + (a.meta - a.progreso) * 1000;
        agregar("cumplida", fin);
        Motor.actualizar(a, fin);
        continue;
      }
      const { abre, cierra } = a.ventana;
      if (abre > hasta) break;
      const dura = cierra - abre;
      const todoElDia = a.duracionMin === 1440 && a.regla.tipo !== "intervalo";
      agregar("abre", todoElDia ? new Date(abre).setHours(HORA_TODO_EL_DIA, 0, 0, 0) : abre, cierra);
      // Último tramo, igual que el pulso: 20 % final, máximo 1 hora.
      if (dura > 10 * MIN) agregar("cierra", cierra - Math.min(dura * 0.2, 60 * MIN), cierra);
      Motor.actualizar(a, cierra);
    }
    return lista;
  }

  const hora = (ms) => new Date(ms).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });

  function texto(e, ahora) {
    if (e.tipo === "cumplida") return { titulo: `¡Cumplida! ${e.nombre}`, cuerpo: "Terminó el cronómetro." };
    if (e.tipo === "cierra")
      return { titulo: `Se te va: ${e.nombre}`, cuerpo: `Cierra en ${Math.max(1, Math.round((e.cierra - ahora) / MIN))} minutos.` };
    return { titulo: `Ahora: ${e.nombre}`, cuerpo: `Tienes hasta las ${hora(e.cierra)}.` };
  }

  // Qué mostrar al llegar un aviso. Siempre devuelve algo: iPhone exige mostrarlo.
  function mensaje(actividades, ahora) {
    const recientes = actividades.flatMap((a) => eventos(a, ahora - 2 * MIN, ahora + 5000));
    if (recientes.length === 1) return texto(recientes[0], ahora);
    if (recientes.length)
      return { titulo: "¿Qué te hace falta por hacer?", cuerpo: recientes.map((e) => texto(e, ahora).titulo).join("\n") };
    // Aviso atrasado (por ejemplo, sin señal): se muestra lo que siga abierto.
    const abiertas = actividades.filter((a) => {
      const copia = structuredClone(a);
      Motor.actualizar(copia, ahora);
      return Motor.estado(copia, ahora) === "abierta";
    });
    return {
      titulo: "¿Qué te hace falta por hacer?",
      cuerpo: abiertas.length ? "Abiertas: " + abiertas.map((a) => a.nombre).join(", ") : "Revisa tus próximas actividades.",
    };
  }

  global.Avisos = { eventos, mensaje };
})(globalThis);
