const CACHE_NAME = "connectly-shell-v4";
const OFFLINE_URL = "/offline";
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png", "/icons/icon-512.png"];

// Registered as /sw.js?dev=1 during local development so it does not cache dev chunks.
const DEV = self.location.search.includes("dev=1");

self.addEventListener("install", (event) => {
  if (DEV) {
    event.waitUntil(self.skipWaiting());
    return;
  }
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
      .catch(() => undefined),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("connectly-") && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (DEV) return;

  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/auth/") || url.pathname.startsWith("/api/")) return;

  // Pages: always try the network first. Show the offline page when it fails.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match(OFFLINE_URL);
        return cached || new Response("You are offline.", { status: 503 });
      }),
    );
    return;
  }

  // Static assets: cache first so repeat visits open fast.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
  }
});

// Web Push: incoming calls, new messages, and the test alert.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  if (!data || typeof data !== "object") data = {};

  const type = data.type || "alert";
  const url = data.url || "/chat";
  const icon = "/icons/icon-192.png";
  let title = data.title || "Connectly";
  let options;

  if (type === "call") {
    if (!title || title === "Connectly") title = "Incoming call on Connectly";
    // A new tag on each repeated push makes the phone alert again like a ring.
    const tag = data.seq
      ? `call-${data.callId || "x"}-${data.seq}`
      : `call-${data.callId || Date.now()}`;
    options = {
      body: data.body || "Tap to open Connectly",
      icon,
      badge: icon,
      tag,
      renotify: true,
      silent: false,
      requireInteraction: true,
      vibrate: [400, 250, 400, 250, 400],
      data: { url, kind: "call" },
    };
  } else if (type === "message") {
    options = {
      body: data.body || "New message",
      icon,
      badge: icon,
      tag: `message-${data.conversationId || "x"}`,
      renotify: false,
      data: { url, kind: "message" },
    };
  } else {
    options = {
      body: data.body || "You have a new alert.",
      icon,
      badge: icon,
      tag: `connectly-${data.seq || Date.now()}`,
      data: { url, kind: type },
    };
  }

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const info = event.notification.data || {};
  const url = info.url || "/chat";
  const kind = info.kind || "call";

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      for (const client of clientList) {
        let pathname = "";
        try {
          pathname = new URL(client.url).pathname;
        } catch {
          pathname = "";
        }
        if (pathname === "/chat" || pathname.startsWith("/chat/")) {
          try {
            await client.focus();
          } catch {
            // Focus can fail if the window is on another screen.
          }
          try {
            client.postMessage({
              type: kind === "message" ? "connectly:open-chat" : "connectly:open-call",
              url,
            });
          } catch {
            // Fall back to opening a new window below if messaging fails.
          }
          return;
        }
      }

      await self.clients.openWindow(url);
    })(),
  );
});
