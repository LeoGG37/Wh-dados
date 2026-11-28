// Service worker del repo Wh-dados (https://github.com/LeoGG37/Wh-dados).
//
// ────────────────────────────────────────────────────────────────────────────
// SU SITIO ES LA RAÍZ DEL REPO, al lado de lanzador_dados_v6.html.
// No es el mismo archivo que «Lanzador de dados/sw.js» del proyecto local ni
// que «Herramientas/sw.js»: aquel cubre una carpeta con dos archivos, éste
// cubre el sitio publicado entero. No son intercambiables.
// ────────────────────────────────────────────────────────────────────────────
//
// ALCANCE: un service worker intercepta de SU carpeta hacia abajo. Al vivir en
// la raíz de /Wh-dados/, este cubre también /Wh-dados/Cruzada/, así que las
// herramientas de Cruzada NO necesitan un worker propio: les basta con
// registrar '../sw.js', y desde el 28/11/2026 lo hacen las dos.
//
// ESTRATEGIA: primero la red, la caché como respaldo.
// Con conexión siempre se ve lo último recién subido a GitHub; sin conexión,
// lo último que se guardó. Al contrario servía copias viejas para siempre.
//
// HISTORIA: el diario de cambios del lanzador v6 está en el proyecto local,
// en «Lanzador de dados/HISTORIAL.md». Aquí solo lo que afecta a la caché.

// ─── Nombre de la caché ───
// Subir el número SIEMPRE que se añada, se borre o se corrija una herramienta
// de la lista: si no, un iPad que ya la tenga guardada puede seguir sirviendo
// la copia vieja sin avisar.
//
// El prefijo cambió el 28/11/2026. Antes era `w40k-aeldari-vN`, el mismo que
// usaba el service worker de Herramientas/, y como los dos borran en `activate`
// toda caché que no sea la suya, publicados en el mismo dominio se borraban la
// caché el uno al otro. Con prefijo propio eso ya no puede pasar.
//
// v1 → primera con prefijo propio. Sustituye a w40k-aeldari-v26 y añade a la
//      lista las dos herramientas de Cruzada (28/11/2026).
const CACHE = 'w40k-whdados-v1';

// Las cachés que este worker dejó en los dispositivos con el nombre viejo y
// que hay que purgar. Se tocan solo hasta la v26, que es la última que publicó
// este repo. `w40k-herramientas-*` NO es de aquí y no se toca.
const LEGADO = /^w40k-aeldari-v([0-9]+)$/;
const LEGADO_HASTA = 26;

// Solo lo que existe de verdad en el repo.
const ARCHIVOS = [
  './',
  './lanzador_dados_v6.html',
  './Cruzada/fichas_cruzada.html',
  './Cruzada/destino_aeldari.html',
  // Los perfiles que autocompletan las fichas. Hoy todavía no está subido:
  // `fichas_cruzada.html` lo pide con onerror y funciona sin él, y aquí el 404
  // se descarta sin romper la instalación. En cuanto se suba, se guarda solo.
  './Herramientas/datos_unidades.js',
];

// Archivo a archivo en vez de addAll: así, si uno todavía no está subido, el
// worker se instala igual en lugar de fallar entero y dejarlo todo sin guardar.
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => Promise.allSettled(ARCHIVOS.map(f => c.add(f))))
  );
  self.skipWaiting();
});

// OJO: esta limpieza es destructiva y silenciosa. Solo borra lo que es de este
// worker. Si algún día se añade otro service worker al sitio, que lleve su
// propio prefijo y que filtre como aquí.
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => {
        if (k === CACHE) return false;                    // la actual, se queda
        if (k.startsWith('w40k-whdados-')) return true;   // una mía, vieja
        const m = k.match(LEGADO);                        // una mía de antes
        return !!m && Number(m[1]) <= LEGADO_HASTA;
      }).map(k => caches.delete(k))
    ))
  );
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const req = e.request;

  // Solo lecturas de este mismo sitio. Lo demás pasa de largo sin tocarse.
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;

  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      // Solo se guarda lo que de verdad existe: así un 404 no queda
      // enmascarado por una copia en caché.
      if (res && res.ok) {
        const c = await caches.open(CACHE);
        c.put(req, res.clone());
      }
      return res;
    } catch (err) {
      // Sin conexión: lo último que se guardó.
      const guardado = await caches.match(req);
      if (guardado) return guardado;
      // Si se pedía una página y no está guardada, se abre el lanzador, que es
      // la herramienta principal del sitio.
      if (req.mode === 'navigate') {
        const inicio = await caches.match('./lanzador_dados_v6.html')
                    || await caches.match('./');
        if (inicio) return inicio;
      }
      throw err;
    }
  })());
});
