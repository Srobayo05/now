# Now

**¿Qué te hace falta por hacer?**

Una app para dejar de posponer las cosas del día a día. En vez de una lista infinita de pendientes, cada actividad tiene una **ventana de tiempo**: se abre, la haces y cuenta. Si se cierra, la perdiste.

**[Probar la app](https://now-app.ventanas.workers.dev)**

<img src="captura.png" alt="Pantalla de Now con una actividad en curso y otras próximas" width="320">

## Por qué la hice

Soy una persona que todo el tiempo está dejando las cosas para después.

Jugando GTA 6 me encontré con la app de fitness que tienen los personajes en el celular y me encantó su formato: hay una ventana de tiempo para hacer cada actividad. Pensé que podía hacer algo similar para mi propia vida, no solo para hacer ejercicio, sino para las cosas que pasan a diario: estudiar inglés, ordenar el cuarto o hacer esa llamada pendiente.

Al principio era solo para mí, pero la idea gustó y decidí compartirla para que más gente la pruebe.

## Cómo funciona

- **Tres formas de cumplir:** marcar como hecha, usar un cronómetro o contar una cantidad.
- **Tres formas de repetir:** una sola vez, ciertos días de la semana o cada cierto tiempo.
- **Niveles:** subes con 5 cumplidas seguidas y bajas con 3 perdidas seguidas. Un mal día no te castiga.
- **Los pendientes no desaparecen:** si pierdes uno, vuelve al día siguiente.
- **Avisos** cuando se abre una ventana y cuando está por cerrarse.

## Instalarla en el celular

**iPhone (iOS 16.4 o más reciente):** abre el enlace en Safari, toca Compartir → Agregar a inicio, entra desde el icono y toca "Activar avisos".

**Android:** abre el enlace en Chrome y elige "Instalar app" o "Agregar a pantalla principal". Todavía no está probada en Android.

## Privacidad

Tus actividades se guardan solo en tu teléfono. Si activas los avisos, el servidor guarda únicamente las horas en que debe avisarte y la dirección de avisos de tu dispositivo, nunca los nombres de tus actividades. Si borras la app, tus actividades se pierden, salvo que hayas usado "Guardar copia". La copia es un archivo que queda en tus manos; no se sube a ningún servidor.

## El código

HTML, CSS y JavaScript, sin dependencias ni compilación.

| Archivo | Qué hace |
|---|---|
| `motor.js` | Las reglas de las ventanas, los niveles y el cronómetro |
| `app.js` | La pantalla y el guardado |
| `copia.js` | La copia de seguridad |
| `estilo.css` | El diseño; los colores están al inicio |
| `avisos.js`, `instalar.js`, `sw.js` | Avisos, instalación y uso sin internet |
| `servidor/worker.js` | Servidor de avisos en Cloudflare Workers |
| `pruebas.html` | Pruebas: ábrelo en el navegador |

Para usarla en tu computadora, abre `index.html`. Para publicar tu propia versión necesitas Node.js y una cuenta gratis de Cloudflare:

```
npx wrangler@4 deploy
```

## Créditos

La hice con ayuda de [Claude Code](https://claude.com/claude-code). El icono es de [Lucide](https://lucide.dev) y la letra es [Dancing Script](https://fonts.google.com/specimen/Dancing+Script). Las licencias están en [LICENCIAS.md](LICENCIAS.md).

Es un proyecto personal, sin relación con Rockstar Games ni Take-Two.
