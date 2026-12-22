// Servidor de avisos (Cloudflare Workers, plan gratis).
// Guarda por dispositivo: una llave propia, la dirección de avisos y una lista de horas.
const PERMITIDOS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

const json = (datos, status = 200) => Response.json(datos, { status, headers: { "cache-control": "no-store" } });
const b64 = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const texto = (t) => new TextEncoder().encode(t);

export default {
  async fetch(req, env) {
    const m = new URL(req.url).pathname.match(/^\/api\/avisos\/([0-9a-f-]{36})$/);
    if (!m) return json({ error: "No existe" }, 404);
    return env.AVISOS.get(env.AVISOS.idFromName(m[1])).fetch(req);
  },
};

export class Avisos {
  constructor(estado) {
    this.estado = estado;
    this.datos = estado.storage;
  }

  // La llave se crea sola la primera vez y nunca sale del servidor.
  llave() {
    return this.estado.blockConcurrencyWhile(async () => {
      let llave = await this.datos.get("llave");
      if (!llave) {
        const par = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
        llave = {
          privada: await crypto.subtle.exportKey("jwk", par.privateKey),
          publica: b64(await crypto.subtle.exportKey("raw", par.publicKey)),
        };
        await this.datos.put("llave", llave);
      }
      return llave;
    });
  }

  async fetch(req) {
    if (req.method === "GET") return json({ clave: (await this.llave()).publica });

    if (req.method === "PUT") {
      const cuerpo = await req.text();
      if (cuerpo.length > 32768) return json({ error: "Demasiado grande" }, 413);
      let endpoint, avisos;
      try {
        ({ endpoint, avisos } = JSON.parse(cuerpo));
        const url = new URL(endpoint);
        if (url.protocol !== "https:" || !PERMITIDOS.test(url.hostname)) throw 0;
        if (!Array.isArray(avisos) || avisos.length > 500 || !avisos.every(Number.isFinite)) throw 0;
      } catch {
        return json({ error: "Datos inválidos" }, 400);
      }
      await this.datos.put({ endpoint, avisos, sitio: new URL(req.url).origin });
      await this.programar(avisos);
      return json({ programados: avisos.length });
    }

    if (req.method === "POST") {
      const status = await this.enviar();
      return status >= 200 && status < 300 ? json({ enviado: true }) : json({ error: "Aviso rechazado: " + status }, 502);
    }
    return json({ error: "Método no permitido" }, 405);
  }

  async programar(avisos) {
    if (avisos.length) await this.datos.setAlarm(Math.min(...avisos));
    else await this.datos.deleteAlarm();
  }

  async alarm() {
    const tope = Date.now() + 1000;
    const avisos = (await this.datos.get("avisos")) || [];
    if (avisos.some((t) => t <= tope)) {
      const status = await this.enviar();
      // El teléfono ya no existe para Apple/Google: se borra todo.
      if (status === 404 || status === 410) return this.datos.deleteAll();
      // Falla pasajera: al lanzar el error, Cloudflare reintenta la alarma.
      if (status === 429 || status >= 500) throw new Error("Aviso no entregado: " + status);
      if (status >= 400) console.error("Aviso rechazado:", status);
    }
    // Se relee por si la app cambió la lista mientras se enviaba.
    const quedan = ((await this.datos.get("avisos")) || []).filter((t) => t > tope);
    await this.datos.put("avisos", quedan);
    await this.programar(quedan);
  }

  // Aviso vacío: el teléfono arma el texto con sus propios datos.
  async enviar() {
    const endpoint = await this.datos.get("endpoint");
    if (!endpoint) return 400;
    const { privada, publica } = await this.llave();
    const cabeza = b64(texto(JSON.stringify({ typ: "JWT", alg: "ES256" })));
    const cuerpo = b64(texto(JSON.stringify({
      aud: new URL(endpoint).origin,
      exp: Math.floor(Date.now() / 1000) + 12 * 3600,
      sub: await this.datos.get("sitio"),
    })));
    const llave = await crypto.subtle.importKey("jwk", privada, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    const firma = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, llave, texto(cabeza + "." + cuerpo));
    const r = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: `vapid t=${cabeza}.${cuerpo}.${b64(firma)}, k=${publica}`, TTL: "3600", Urgency: "high" },
    });
    if (!r.ok) console.error("Respuesta del servicio de avisos:", r.status, await r.text());
    return r.status;
  }
}
