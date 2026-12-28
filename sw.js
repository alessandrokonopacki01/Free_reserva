
importScripts(
    "https://www.gstatic.com/firebasejs/12.0.0/firebase-app-compat.js"
);

importScripts(
    "https://www.gstatic.com/firebasejs/12.0.0/firebase-messaging-compat.js"
);

firebase.initializeApp({
    apiKey: "AIzaSyAMsIZftBOCuiFtvz3d76KHTxDGrxi9HYo",
    authDomain: "free-reserva.firebaseapp.com",
    projectId: "free-reserva",
    storageBucket: "free-reserva.firebasestorage.app",
    messagingSenderId: "237651406510",
    appId: "1:237651406510:web:16128bc07001ee0391473f"
});

firebase.messaging();const CACHE = "contrata-reserva-offline-v1";
const OFFLINE = new URL(
    "offline.html",
    self.registration.scope
).href;

self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE)
            .then(cache => cache.add(OFFLINE))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys.filter(key =>
                    key.startsWith("contrata-reserva-offline-") &&
                    key !== CACHE
                ).map(key => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", event => {
    const request = event.request;
    const url = new URL(request.url);

    if (request.method !== "GET") return;
    if (request.mode !== "navigate") return;
    if (url.origin !== self.location.origin) return;

    const paginas = [
        "index.html",
        "curriculo.html",
        "colaboradores.html",
        "publicar.html",
        "creditos.html",
        "pdf.html",
        "stories.html"
    ];

    const paginasPermitidas = [
        new URL("./", self.registration.scope).pathname,
        ...paginas.map(pagina =>
            new URL(pagina, self.registration.scope).pathname
        )
    ];

    if (!paginasPermitidas.includes(url.pathname)) return;

    event.respondWith(
        fetch(request).catch(async () => {
            return await caches.match(OFFLINE) ||
                new Response("Sem conexão.", {
                    status: 503
                });
        })
    );
});