// Web push by the open standards (RFC 8291 encryption, RFC 8292 sender identity), no outside library.
const enc = new TextEncoder();
export const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const join = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}
export async function newKeys() {
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  return { public: b64u(await crypto.subtle.exportKey("raw", k.publicKey)), private: JSON.stringify(await crypto.subtle.exportKey("jwk", k.privateKey)) };
}
export async function encrypt(sub, text) {
  const theirs = unb64u(sub.p256dh), auth = unb64u(sub.auth), salt = crypto.getRandomValues(new Uint8Array(16));
  const me = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const mine = new Uint8Array(await crypto.subtle.exportKey("raw", me.publicKey));
  const peer = await crypto.subtle.importKey("raw", theirs, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: peer }, me.privateKey, 256));
  const ikm = await hkdf(auth, secret, join(enc.encode("WebPush: info\0"), theirs, mine), 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16), nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, join(enc.encode(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, body);
}
export async function vapid(endpoint, keys, contact) {
  const key = await crypto.subtle.importKey("jwk", JSON.parse(keys.private), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" }))), claim = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contact })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(`${head}.${claim}`));
  return `vapid t=${head}.${claim}.${b64u(sig)}, k=${keys.public}`;
}
// only the browser makers' push services: a made-up address must not turn this into a tool for calling other servers
export const pushHost = u => { try { const x = new URL(u); return x.protocol === "https:" && /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(x.hostname); } catch { return false; } };
export async function push(sub, note, keys, contact) {
  if (!pushHost(sub.endpoint)) return 400;
  const r = await fetch(sub.endpoint, { method: "POST", signal: AbortSignal.timeout(8000), redirect: "error",
    headers: { authorization: await vapid(sub.endpoint, keys, contact), "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "86400", urgency: note.urgent ? "high" : "normal" },
    body: await encrypt(sub, JSON.stringify(note)) });
  await r.body?.cancel(); return r.status;
}
