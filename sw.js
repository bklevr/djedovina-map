/* Djedovina: receives notifications while the app is closed. It keeps no copies of pages or data. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("push", e => {
  let n = {}; try { n = e.data.json(); } catch (x) {}
  e.waitUntil(Promise.all([
    self.registration.showNotification(n.title || "Djedovina", { body: n.body || "", tag: n.tag, renotify: !!n.tag, icon: "/icon-192.png", badge: "/badge.png", lang: n.lang, data: { url: n.url || "/" } }),
    self.navigator.setAppBadge && n.count ? self.navigator.setAppBadge(n.count).catch(() => {}) : null,
    n.r ? fetch("https://zoojmmcdnyciadzktqnx.supabase.co/functions/v1/notify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ seen: n.r }) }).catch(() => {}) : null // tells the sender it arrived
  ]));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  let to = new URL("/", self.location.origin); try { const u = new URL(e.notification.data.url, self.location.origin); if (u.origin === self.location.origin) to = u; } catch (x) {}
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).find(c => new URL(c.url).origin === to.origin);
    if (open && to.pathname === "/") { await open.focus(); open.postMessage({ go: to.hash }); } else await self.clients.openWindow(to.href);
  })());
});
