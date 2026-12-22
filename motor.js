// Motor de ventanas: solo reglas, sin pantalla ni guardado.
// Todas las funciones reciben "ahora" en milisegundos.
(function (global) {
  const MIN = 60 * 1000;
  const HORA = 60 * MIN;

  // Números para ajustar a tu gusto.
  const REGLAS = {
    nivelMax: 4,
    cumplidasParaSubir: 5, // seguidas
    perdidasParaBajar: 3, // seguidas
    maxHistorial: 200,
  };

  // Mismo reloj, n días después (respeta cambios de horario).
  function sumarDias(ms, n) {
    const d = new Date(ms);
    d.setDate(d.getDate() + n);
    return d.getTime();
  }

  function validar(datos) {
    const errores = [];
    const r = datos.regla || {};
    if (!datos.nombre || !datos.nombre.trim()) errores.push("Falta el nombre.");
    if (!(datos.duracionMin >= 1 && datos.duracionMin <= 1440))
      errores.push("La ventana debe durar entre 1 minuto y 24 horas.");
    if (!(datos.meta >= 1)) errores.push("La meta debe ser 1 o más.");
    if (r.tipo === "fija") {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.hora || "")) errores.push("Falta la hora.");
      if (!Array.isArray(r.dias) || !r.dias.some((d) => [0, 1, 2, 3, 4, 5, 6].includes(d))) errores.push("Elige al menos un día.");
    } else if (r.tipo === "intervalo") {
      if (!(r.cadaHoras >= 1)) errores.push("El intervalo debe ser de 1 hora o más.");
    } else if (r.tipo === "unica") {
      if (!Number.isFinite(r.fecha)) errores.push("Falta la fecha y hora.");
    } else {
      errores.push("Tipo de actividad desconocido.");
    }
    return errores;
  }

  // Primera ventana fija que abre después de "abreDespuesDe" y sigue vigente en "desde".
  function buscarFija(act, desde, abreDespuesDe) {
    const [h, m] = act.regla.hora.split(":").map(Number);
    const base = new Date(desde);
    for (let i = -1; i <= 8; i++) {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, h, m);
      const abre = d.getTime();
      const cierra = abre + act.duracionMin * MIN;
      if (act.regla.dias.includes(d.getDay()) && abre > abreDespuesDe && cierra > desde)
        return { abre, cierra };
    }
    return null;
  }

  function ventanaDesde(act, abre) {
    return { abre, cierra: abre + act.duracionMin * MIN };
  }

  function crear(datos, ahora) {
    const errores = validar(datos);
    if (errores.length) throw new Error(errores.join(" "));
    const act = {
      id: ahora.toString(36) + Math.random().toString(36).slice(2, 8),
      nombre: datos.nombre.trim(),
      regla: datos.regla,
      duracionMin: datos.duracionMin,
      meta: datos.meta,
      unidad: (datos.unidad || "").trim(),
      modo: datos.modo, // "hecho", "cronometro" (meta en segundos) o "cantidad"
      corriendoDesde: null, // momento en que arrancó el cronómetro
      progreso: 0,
      nivel: 1,
      cumplidasSeguidas: 0,
      perdidasSeguidas: 0,
      historial: [],
      ventana: null,
    };
    if (act.regla.tipo === "fija") act.ventana = buscarFija(act, ahora, -Infinity);
    if (act.regla.tipo === "intervalo") act.ventana = ventanaDesde(act, ahora);
    if (act.regla.tipo === "unica") act.ventana = ventanaDesde(act, act.regla.fecha);
    return act;
  }

  function registrar(act, resultado, cuando) {
    act.historial.push({ ...act.ventana, resultado, cuando, progreso: act.progreso });
    act.historial = act.historial.slice(-REGLAS.maxHistorial);
    if (resultado === "cumplida") {
      act.perdidasSeguidas = 0;
      if (++act.cumplidasSeguidas % REGLAS.cumplidasParaSubir === 0)
        act.nivel = Math.min(REGLAS.nivelMax, act.nivel + 1);
    } else {
      act.cumplidasSeguidas = 0;
      if (++act.perdidasSeguidas % REGLAS.perdidasParaBajar === 0)
        act.nivel = Math.max(1, act.nivel - 1);
    }
    act.progreso = 0;
  }

  function completar(act, cuando) {
    const abre = act.ventana.abre;
    act.corriendoDesde = null;
    act.progreso = act.meta;
    registrar(act, "cumplida", cuando);
    if (act.regla.tipo === "fija") act.ventana = buscarFija(act, cuando, abre);
    if (act.regla.tipo === "intervalo")
      act.ventana = ventanaDesde(act, cuando + act.regla.cadaHoras * HORA);
    if (act.regla.tipo === "unica") act.ventana = null;
  }

  // Cierra las ventanas vencidas, también las que pasaron con la app cerrada.
  // Un cronómetro en marcha protege la ventana: si empezaste a tiempo, cuenta al terminar.
  function actualizar(act, ahora) {
    let cambio = false;
    while (act.ventana) {
      if (act.corriendoDesde) {
        const fin = act.corriendoDesde + (act.meta - act.progreso) * 1000;
        if (fin > ahora) break;
        completar(act, fin);
        cambio = true;
        continue;
      }
      const { abre, cierra } = act.ventana;
      if (cierra > ahora) break;
      registrar(act, "perdida", cierra);
      if (act.regla.tipo === "fija") act.ventana = buscarFija(act, cierra, abre);
      // Si pierdes una de intervalo, se reintenta en 24 h como máximo.
      if (act.regla.tipo === "intervalo")
        act.ventana = ventanaDesde(act, cierra + Math.min(act.regla.cadaHoras, 24) * HORA);
      // Un pendiente único vuelve cada día a la misma hora hasta cumplirse.
      if (act.regla.tipo === "unica") act.ventana = ventanaDesde(act, sumarDias(abre, 1));
      cambio = true;
    }
    return cambio;
  }

  function estado(act, ahora) {
    if (!act.ventana) return "terminada";
    if (act.corriendoDesde) return "abierta";
    return ahora >= act.ventana.abre && ahora < act.ventana.cierra ? "abierta" : "espera";
  }

  // Suma (o resta) avance. Solo cuenta con la ventana abierta.
  function avanzar(act, cantidad, ahora) {
    actualizar(act, ahora);
    if (estado(act, ahora) !== "abierta") return false;
    act.progreso = Math.max(0, Math.min(act.meta, act.progreso + cantidad));
    if (act.progreso >= act.meta) completar(act, ahora);
    return true;
  }

  // Progreso actual, contando lo que lleva el cronómetro en marcha.
  function progreso(act, ahora) {
    const extra = act.corriendoDesde ? (ahora - act.corriendoDesde) / 1000 : 0;
    return Math.min(act.meta, act.progreso + extra);
  }

  // Empieza o pausa el cronómetro. Guarda la hora de inicio, así sigue con la app cerrada.
  function alternar(act, ahora) {
    actualizar(act, ahora);
    if (estado(act, ahora) !== "abierta") return;
    act.progreso = progreso(act, ahora);
    act.corriendoDesde = act.corriendoDesde ? null : ahora;
  }

  // ¿Los datos nuevos cambian cuándo se abre la ventana?
  function cambiaHorario(act, datos) {
    const a = act.regla, b = datos.regla;
    if (a.tipo !== b.tipo || act.duracionMin !== datos.duracionMin) return true;
    if (a.tipo === "fija") return a.hora !== b.hora || [...a.dias].sort().join() !== [...b.dias].sort().join();
    if (a.tipo === "intervalo") return a.cadaHoras !== b.cadaHoras;
    return b.fecha !== (act.ventana ? act.ventana.abre : a.fecha);
  }

  // Cambia los datos y conserva nivel, historial y, si se puede, lo avanzado.
  function editar(act, datos, ahora) {
    const errores = validar(datos);
    if (errores.length) throw new Error(errores.join(" "));
    actualizar(act, ahora);
    const otroHorario = cambiaHorario(act, datos);
    const corria = Boolean(act.corriendoDesde);
    act.progreso = datos.modo === act.modo ? progreso(act, ahora) : 0;
    act.corriendoDesde = null;
    act.nombre = datos.nombre.trim();
    act.unidad = (datos.unidad || "").trim();
    act.modo = datos.modo;
    act.meta = datos.meta;
    if (otroHorario) {
      act.regla = datos.regla;
      act.duracionMin = datos.duracionMin;
      // La última cumplida evita que editar vuelva a abrir una ventana ya hecha.
      const hecha = act.historial.findLast((h) => h.resultado === "cumplida");
      if (act.regla.tipo === "fija") act.ventana = buscarFija(act, ahora, hecha ? hecha.abre : -Infinity);
      if (act.regla.tipo === "intervalo")
        act.ventana = ventanaDesde(act, hecha ? Math.max(ahora, hecha.cuando + act.regla.cadaHoras * HORA) : ahora);
      if (act.regla.tipo === "unica") act.ventana = ventanaDesde(act, act.regla.fecha);
    }
    if (estado(act, ahora) !== "abierta") act.progreso = 0;
    else if (act.progreso >= act.meta) completar(act, ahora);
    else if (corria && act.modo === "cronometro") act.corriendoDesde = ahora;
  }

  // Revisa una actividad que viene de una copia y devuelve solo lo conocido.
  function restaurar(x) {
    const num = (v, min, max) => {
      if (typeof v !== "number" || !(v >= min && v <= max)) throw new Error("La copia está dañada.");
      return v;
    };
    const momento = (v) => num(v, Date.UTC(2020, 0), Date.UTC(2100, 0));
    if (!x || typeof x.nombre !== "string" || validar(x).length) throw new Error("La copia está dañada.");
    const { tipo, hora, dias, cadaHoras, fecha } = x.regla;
    return {
      id: /^[a-z0-9]{1,40}$/.test(x.id) ? x.id : Math.random().toString(36).slice(2),
      nombre: x.nombre.trim(),
      regla: tipo === "fija" ? { tipo, hora, dias } : tipo === "intervalo" ? { tipo, cadaHoras } : { tipo, fecha: momento(fecha) },
      duracionMin: x.duracionMin,
      meta: x.meta,
      unidad: String(x.unidad || ""),
      modo: ["hecho", "cronometro", "cantidad"].includes(x.modo) ? x.modo : x.meta === 1 ? "hecho" : "cantidad",
      corriendoDesde: x.corriendoDesde ? momento(x.corriendoDesde) : null,
      progreso: num(x.progreso, 0, x.meta),
      nivel: num(x.nivel, 1, REGLAS.nivelMax),
      cumplidasSeguidas: num(x.cumplidasSeguidas, 0, 1e6),
      perdidasSeguidas: num(x.perdidasSeguidas, 0, 1e6),
      historial: (Array.isArray(x.historial) ? x.historial : []).slice(-REGLAS.maxHistorial).map((h) => ({
        abre: momento(h.abre),
        cierra: momento(h.cierra),
        resultado: h.resultado === "cumplida" ? "cumplida" : "perdida",
        cuando: momento(h.cuando),
        progreso: Number(h.progreso) || 0,
      })),
      ventana: x.ventana ? ventanaDesde(x, momento(x.ventana.abre)) : null,
    };
  }

  global.Motor = { REGLAS, validar, crear, actualizar, estado, avanzar, progreso, alternar, editar, cambiaHorario, restaurar };
})(globalThis);
