// Djedovina web front door (Cloudflare Worker with static assets).
//   app.djedovina.com            -> the map app (index.html, app-*.js, vendor/, open-items.html)
//   djedovina.com                -> the public landing page (landing/)
//   www.djedovina.com            -> 301 to djedovina.com
// Every response gets the security headers below; GitHub Pages could not send them.
const APP_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://zoojmmcdnyciadzktqnx.supabase.co https://tile.openstreetmap.org https://server.arcgisonline.com https://nominatim.openstreetmap.org https://photon.komoot.io https://demotiles.maplibre.org https://oss.uredjenazemlja.hr https://ispu.mgipu.hr",
  "worker-src 'self' blob:", "child-src blob:", "frame-src https://www.google.com",
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'", "upgrade-insecure-requests",
].join("; ");
const LANDING_CSP = [
  "default-src 'self'", "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src https://fonts.gstatic.com",
  "img-src 'self' data:", "connect-src https://zoojmmcdnyciadzktqnx.supabase.co",
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'", "upgrade-insecure-requests",
].join("; ");
const COMMON = {
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "cross-origin-opener-policy": "same-origin-allow-popups",
  "permissions-policy": "geolocation=(self), camera=(), microphone=(), payment=(), usb=()",
};
// Files that are never served even if they end up in the assets folder.
const BLOCKED = /^\/(supabase|node_modules|\.git|\.github)(\/|$)|^\/(README\.md|worker\.js|wrangler\.jsonc|package(-lock)?\.json|build\.mjs|tests\/.*|\.assetsignore)$/;
const LANDING_FILES = new Map([["/", "/landing/"], ["/index.html", "/landing/"], ["/landing.js", "/landing/landing.js"], ["/icon.svg", "/icon.svg"], ["/robots.txt", "/robots.txt"]]);

function withHeaders(res, csp, cache) {
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(COMMON)) h.set(k, v);
  const type = h.get("content-type") || "";
  if (type.includes("text/html")) h.set("content-security-policy", csp);
  if (cache) h.set("cache-control", cache);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}
function cacheFor(path, v) {
  if (v && /^[0-9a-f]{10}$/.test(v) && /\.(js|css)$/.test(path)) return "public, max-age=31536000, immutable"; // build.mjs puts the fingerprint in the address
  if (path.startsWith("/vendor/")) return "public, max-age=31536000, immutable"; // file names carry the version
  if (/\.(js|css|svg|webmanifest)$/.test(path)) return "public, max-age=300, must-revalidate";
  return "no-cache"; // HTML: always check for a new release
}
const notFound = csp => withHeaders(new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } }), csp, "no-store");

// The app's reading requests, passed on with the caller's own sign-in and nothing added: the data service decides who may see what.
const DATA = "https://zoojmmcdnyciadzktqnx.supabase.co/functions/v1/map-data";
async function readData(req, url) {
  const h = new Headers({ accept: "application/json" });
  for (const k of ["authorization", "x-team-key"]) { const v = req.headers.get(k); if (v) h.set(k, v); }
  const res = await fetch(DATA + url.search, { headers: h, signal: req.signal });
  return withHeaders(new Response(res.body, { status: res.status, headers: { "content-type": res.headers.get("content-type") || "application/json" } }), APP_CSP, "private, no-store");
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
    if (url.protocol === "http:") { url.protocol = "https:"; return Response.redirect(url.toString(), 301); }
    if (url.hostname === "www.djedovina.com") return Response.redirect("https://djedovina.com" + url.pathname + url.search, 301);
    if (BLOCKED.test(url.pathname)) return notFound(APP_CSP);

    if (url.hostname === "djedovina.com") {
      const target = LANDING_FILES.get(url.pathname);
      if (!target) return Response.redirect("https://djedovina.com/", 302);
      const res = await env.ASSETS.fetch(new Request(new URL(target, url), req));
      return withHeaders(res, LANDING_CSP, cacheFor(target === "/landing/" ? "/" : target));
    }
    // app host (app.djedovina.com, the workers.dev preview, localhost in development)
    if (url.pathname === "/robots.txt") return withHeaders(new Response("User-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain; charset=utf-8" } }), APP_CSP, "public, max-age=3600");
    if (url.pathname.startsWith("/landing/")) return notFound(APP_CSP);
    if (url.pathname === "/data") return readData(req, url);
    const res = await env.ASSETS.fetch(req);
    return withHeaders(res, APP_CSP, res.ok ? cacheFor(url.pathname, url.searchParams.get("v")) : "no-store");
  },
};
