// Pantalla y guardado. Las reglas viven en motor.js.
const CLAVE = "ventanas.actividades";
const URGENTE = 0.2; // la tarjeta late en el último 20 % de la ventana...
const URGENTE_MAX = 60 * 60 * 1000; // ...y como mucho en la última hora
const CELEBRAR = 1000; // milisegundos que se ve el reflejo al completar
let celebrando = false;
const $ = (sel, raiz = document) => raiz.querySelector(sel);
const form = $("#nueva");
const hoja = form.closest("details");
let editando = null; // actividad abierta en el formulario, o null si es nueva

let actividades = JSON.parse(localStorage.getItem(CLAVE) || "[]");
function guardar() {
  localStorage.setItem(CLAVE, JSON.stringify(actividades));
  dispatchEvent(new Event("guardado")); // instalar.js reprograma los avisos
}

function falta(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d} d ${h} h`;
  if (h) return `${h} h ${m} min`;
  return `${m} min ${s % 60} s`;
}

// 754 → "12:34"
function reloj(seg) {
  const s = Math.floor(seg);
  const dos = (n) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  return (h ? h + ":" + dos(Math.floor((s % 3600) / 60)) : Math.floor(s / 60)) + ":" + dos(s % 60);
}

// Las actividades creadas antes de existir los modos no traen "modo".
const modoDe = (act) => act.modo || (act.meta === 1 ? "hecho" : "cantidad");

const fecha = (ms) =>
  new Date(ms).toLocaleString("es", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function crearTarjeta(act) {
  const el = $("#tarjeta").content.firstElementChild.cloneNode(true);
  el.dataset.id = act.id;
  $(".nombre", el).textContent = act.nombre;
  $(".progreso", el).max = act.meta;
  const modo = modoDe(act);
  for (const c of [".progreso", ".cuenta", ".listo"]) $(c, el).hidden = modo === "hecho";
  $(".menos", el).hidden = modo !== "cantidad";
  $(".mas", el).textContent = act.meta === 1 ? "Hecho" : "+1";
  return el;
}

function pintarTarjeta(el, act, ahora) {
  const est = Motor.estado(act, ahora);
  el.dataset.estado = est; // en CSS: .actividad[data-estado="abierta"]
  const v = act.ventana;
  $(".tiempo", el).textContent =
    est === "abierta" && v.cierra <= ahora ? "Tiempo extra: termina lo que empezaste"
    : est === "abierta" ? `Cierra en ${falta(v.cierra - ahora)}`
    : est === "espera" ? `Abre en ${falta(v.abre - ahora)} (${fecha(v.abre)})`
    : "Terminada";
  const restante = $(".restante", el);
  restante.hidden = est !== "abierta";
  const queda = est === "abierta" ? (v.cierra - ahora) / (v.cierra - v.abre) : 1;
  restante.value = Math.max(0, queda);
  el.toggleAttribute("data-urgente", queda <= URGENTE && v.cierra - ahora <= URGENTE_MAX && !act.corriendoDesde);
  $(".avance", el).hidden = est !== "abierta";
  const hecho = Motor.progreso(act, ahora);
  $(".progreso", el).value = hecho;
  if (modoDe(act) === "cronometro") {
    $(".cuenta", el).textContent = `${reloj(hecho)} de ${reloj(act.meta)}`;
    $(".mas", el).textContent = act.corriendoDesde ? "Pausar" : hecho ? "Continuar" : "Empezar";
    // En tiempo extra no hay pausa: al pausar se perdería la ventana.
    $(".mas", el).hidden = Boolean(v) && v.cierra <= ahora;
  } else $(".cuenta", el).textContent = `${hecho} / ${act.meta} ${act.unidad}`;
  $(".nivel", el).textContent =
    act.regla.tipo === "unica" ? "Pendiente único" : `Nivel ${act.nivel} de ${Motor.REGLAS.nivelMax}`;
  $(".historial", el).textContent = act.historial.slice(-7).map((h) => (h.resultado === "cumplida" ? "✓" : "✗")).join(" ");
}

function celebrar(el, act) {
  celebrando = true; // la tarjeta espera en su lugar hasta que pase el reflejo
  el.removeAttribute("data-urgente");
  el.classList.add("cumplida");
  $(".progreso", el).value = act.meta;
  $(".cuenta", el).textContent =
    modoDe(act) === "cronometro" ? `${reloj(act.meta)} de ${reloj(act.meta)}` : `${act.meta} / ${act.meta} ${act.unidad}`;
  $(".mas", el).textContent = "¡Cumplida!";
  setTimeout(() => {
    celebrando = false;
    pintar();
  }, CELEBRAR);
}

function pintar() {
  if (celebrando) return;
  const ahora = Date.now();
  let cambio = false;
  let recien = null; // cronómetro que acaba de terminar a la vista
  for (const act of actividades) {
    const corria = act.corriendoDesde;
    if (!Motor.actualizar(act, ahora)) continue;
    cambio = true;
    const ultimo = act.historial.at(-1);
    if (corria && ultimo.resultado === "cumplida" && ahora - ultimo.cuando < 3000) recien = act;
  }
  if (cambio) guardar();
  const tarjeta = recien && document.querySelector(`#abierta [data-id="${recien.id}"]`);
  if (tarjeta) return celebrar(tarjeta, recien);

  const grupos = { abierta: [], espera: [], terminada: [] };
  for (const act of actividades) grupos[Motor.estado(act, ahora)].push(act);
  grupos.abierta.sort((a, b) => a.ventana.cierra - b.ventana.cierra);
  grupos.espera.sort((a, b) => a.ventana.abre - b.ventana.abre);

  for (const [nombre, lista] of Object.entries(grupos)) {
    const cont = $("#" + nombre);
    $("#seccion-" + nombre).hidden = !lista.length;
    // Solo se rehace la lista si cambió, para no interrumpir un toque.
    const ids = lista.map((a) => a.id).join();
    if (cont.dataset.ids !== ids) {
      cont.replaceChildren(...lista.map(crearTarjeta));
      cont.dataset.ids = ids;
    }
    lista.forEach((act, i) => pintarTarjeta(cont.children[i], act, ahora));
  }
  $("#vacio").hidden = actividades.length > 0;
}

document.addEventListener("click", (e) => {
  const boton = e.target.closest(".actividad button");
  if (!boton || celebrando) return;
  const act = actividades.find((a) => a.id === boton.closest(".actividad").dataset.id);
  const antes = act.historial.length;
  if (boton.matches(".mas")) {
    if (modoDe(act) === "cronometro") Motor.alternar(act, Date.now());
    else Motor.avanzar(act, 1, Date.now());
  }
  if (boton.matches(".listo")) Motor.avanzar(act, act.meta, Date.now());
  if (act.historial.length > antes && act.historial.at(-1).resultado === "cumplida")
    celebrar(boton.closest(".actividad"), act);
  if (boton.matches(".menos")) Motor.avanzar(act, -1, Date.now());
  if (boton.matches(".editar")) return abrirEdicion(act);
  if (boton.matches(".borrar")) {
    if (boton.dataset.seguro) actividades = actividades.filter((a) => a !== act);
    else {
      // Primer toque: pide confirmar. Se cancela solo a los 3 segundos.
      boton.dataset.seguro = "1";
      boton.textContent = "¿Seguro?";
      setTimeout(() => {
        delete boton.dataset.seguro;
        boton.textContent = "Borrar";
      }, 3000);
    }
  }
  guardar();
  pintar();
});

// Efecto al tocar: la luz sale del punto exacto del dedo (el aspecto está en estilo.css).
document.addEventListener("pointerdown", (e) => {
  const el = e.target.closest(".actividad");
  if (!el) return;
  const r = el.getBoundingClientRect();
  el.style.setProperty("--x", e.clientX - r.left + "px");
  el.style.setProperty("--y", e.clientY - r.top + "px");
  el.classList.add("tocada");
});
for (const fin of ["pointerup", "pointercancel"])
  document.addEventListener(fin, () => {
    // Un instante más, para que también se note en toques rápidos.
    setTimeout(() => document.querySelectorAll(".tocada").forEach((el) => el.classList.remove("tocada")), 120);
  });

function fechaLocal(masDias, desde = Date.now()) {
  const d = new Date(desde);
  d.setDate(d.getDate() + masDias);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
}

function mostrarCampos() {
  for (const el of form.querySelectorAll("[data-si]")) {
    const [campo, valores] = el.dataset.si.split(":");
    el.hidden = !valores.split(",").includes(form[campo].value);
  }
  // "Entre dos horas" no aplica a las de cada cierto tiempo.
  if (form.tipo.value === "intervalo") $('[data-si="horario:horas"]').hidden = true;
  for (const b of form.querySelectorAll(".atajo"))
    b.setAttribute("aria-pressed", form.dia1.value === fechaLocal(Number(b.dataset.dias)));
}
form.addEventListener("change", mostrarCampos);
form.addEventListener("click", (e) => {
  if (!e.target.matches(".atajo")) return;
  form.dia1.value = fechaLocal(Number(e.target.dataset.dias));
  mostrarCampos();
});

function prepararFormulario() {
  editando = null;
  $("#guardar").textContent = "Agregar";
  $("#errores").textContent = "";
  form.reset();
  form.dia1.value = fechaLocal(0);
  mostrarCampos();
}

// Si el número es exacto en la unidad grande, la usa: 120 minutos → 2 horas.
function ponerCantidad(campo, unidad, valor, grande, chica) {
  const u = valor % grande === 0 ? grande : chica;
  form[campo].value = valor / u;
  form[unidad].value = u;
}

function abrirEdicion(act) {
  prepararFormulario();
  editando = act;
  $("#guardar").textContent = "Guardar cambios";
  const { regla, duracionMin } = act;
  form.nombre.value = act.nombre;
  form.modo.value = modoDe(act);
  if (modoDe(act) === "cronometro") ponerCantidad("tiempo", "tiempoUnidad", act.meta, 3600, 60);
  if (modoDe(act) === "cantidad") {
    form.meta.value = act.meta;
    form.unidad.value = act.unidad;
  }
  form.tipo.value = regla.tipo;
  if (regla.tipo === "intervalo") {
    ponerCantidad("cada", "cadaUnidad", regla.cadaHoras, 24, 1);
    ponerCantidad("duracion", "duracionUnidad", duracionMin, 60, 1);
  } else {
    let desde = regla.hora;
    if (regla.tipo === "fija")
      for (const c of form.querySelectorAll("[name=dia]")) c.checked = regla.dias.includes(Number(c.value));
    else {
      const abre = act.ventana ? act.ventana.abre : regla.fecha;
      form.dia1.value = fechaLocal(0, abre);
      desde = new Date(abre).toTimeString().slice(0, 5);
    }
    if (desde !== "00:00" || duracionMin !== 1440) {
      const fin = (Number(desde.slice(0, 2)) * 60 + Number(desde.slice(3)) + duracionMin) % 1440;
      form.horario.value = "horas";
      form.desde.value = desde;
      form.hasta.value = [Math.floor(fin / 60), fin % 60].map((n) => String(n).padStart(2, "0")).join(":");
    }
  }
  mostrarCampos();
  hoja.open = true;
  hoja.scrollTop = 0;
}
// Cerrar sin guardar descarta la edición.
hoja.addEventListener("toggle", () => {
  if (!hoja.open && editando) prepararFormulario();
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const tipo = form.tipo.value;
  const modo = form.modo.value;
  const todoElDia = form.horario.value === "dia";
  const desde = todoElDia ? "00:00" : form.desde.value;
  const enMinutos = (hora) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));

  const regla = { tipo };
  let duracionMin = 1440;
  if (tipo === "intervalo") {
    regla.cadaHoras = Number(form.cada.value) * Number(form.cadaUnidad.value);
    duracionMin = Number(form.duracion.value) * Number(form.duracionUnidad.value);
  } else if (!todoElDia) {
    // Si "hasta" es menor que "desde", la ventana termina al día siguiente.
    duracionMin = (enMinutos(form.hasta.value) - enMinutos(desde) + 1440) % 1440 || 1440;
  }
  if (tipo === "fija") {
    regla.hora = desde;
    regla.dias = [...form.querySelectorAll("[name=dia]:checked")].map((c) => Number(c.value));
  }
  if (tipo === "unica") regla.fecha = new Date(`${form.dia1.value}T${desde}`).getTime();

  const datos = {
    nombre: form.nombre.value,
    modo,
    duracionMin,
    meta:
      modo === "cronometro" ? Number(form.tiempo.value) * Number(form.tiempoUnidad.value)
      : modo === "cantidad" ? Number(form.meta.value)
      : 1,
    unidad: modo === "cantidad" ? form.unidad.value : "",
    regla,
  };
  const errores = Motor.validar(datos);
  const mueve = !editando || Motor.cambiaHorario(editando, datos);
  if (mueve && tipo === "unica" && regla.fecha + datos.duracionMin * 60000 <= Date.now())
    errores.push("Esa ventana ya pasó: elige una fecha futura.");
  $("#errores").textContent = errores.join(" ");
  if (errores.length) return;
  if (editando) {
    editando.modo = modoDe(editando);
    Motor.editar(editando, datos, Date.now());
    // Se rehacen las tarjetas para mostrar los datos nuevos.
    for (const el of document.querySelectorAll("[data-ids]")) delete el.dataset.ids;
  } else actividades.push(Motor.crear(datos, Date.now()));
  guardar();
  prepararFormulario();
  hoja.open = false;
  pintar();
});

prepararFormulario();
pintar();
setInterval(pintar, 1000);
