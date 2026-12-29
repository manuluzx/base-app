// Envio Web Push (RFC 8291 e 8292), sem bibliotecas.
const enc = new TextEncoder();
export const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const deb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const junta = (...l) => { const o = new Uint8Array(l.reduce((t, x) => t + x.length, 0)); let p = 0; for (const x of l) { o.set(x, p); p += x.length; } return o; };
const hkdf = async (salt, ikm, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]), n * 8));

export async function novaChave() {
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  return { publica: b64(await crypto.subtle.exportKey("raw", k.publicKey)), jwk: await crypto.subtle.exportKey("jwk", k.privateKey) };
}
export async function cifra(cel, texto) {
  const ua = deb64(cel.p256dh), auth = deb64(cel.auth), salt = crypto.getRandomValues(new Uint8Array(16));
  const par = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const as = new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey));
  const seg = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []) }, par.privateKey, 256));
  const ikm = await hkdf(auth, seg, junta(enc.encode("WebPush: info\0"), ua, as), 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16), nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const c = await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]), junta(enc.encode(texto), new Uint8Array([2])));
  return junta(salt, new Uint8Array([0, 0, 16, 0, 65]), as, new Uint8Array(c));
}
export async function envia(cel, msg, chave, site) {
  const k = await crypto.subtle.importKey("jwk", { ...chave.jwk, key_ops: ["sign"] }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const j = (o) => b64(enc.encode(JSON.stringify(o)));
  const t = j({ typ: "JWT", alg: "ES256" }) + "." + j({ aud: new URL(cel.endpoint).origin, exp: Math.floor(Date.now() / 1e3) + 43200, sub: site });
  const s = b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, enc.encode(t)));
  const r = await fetch(cel.endpoint, { method: "POST", redirect: "error", signal: AbortSignal.timeout(15000), headers: { Authorization: `vapid t=${t}.${s}, k=${chave.publica}`, "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "3600", Urgency: "high" }, body: await cifra(cel, JSON.stringify(msg)) });
  await r.body?.cancel();
  return r.status;
}
export const enderecoOk = (u) => { try { const x = new URL(u); return x.protocol === "https:" && !x.port && u.length < 1000 && /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(x.hostname); } catch { return false; } };
