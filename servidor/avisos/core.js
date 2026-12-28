// Datas a avisar e envio Web Push (RFC 8291 e 8292), sem bibliotecas.
const iso = (d) => d.toISOString().slice(0, 10);
const dt = (s) => new Date(s + "T12:00:00Z");
const pascoa = (y) => {
  const a = y % 19, b = y / 100 | 0, c = y % 100, d = b >> 2, e = b % 4, g = (b - ((b + 8) / 25 | 0) + 1) / 3 | 0;
  const h = (19 * a + b - d - g + 15) % 30, l = (32 + 2 * e + 2 * (c >> 2) - h - c % 4) % 7, m = (a + 11 * h + 22 * l) / 451 | 0, n = h + l - 7 * m + 114;
  return new Date(Date.UTC(y, (n / 31 | 0) - 1, n % 31 + 1, 12));
};
const feriados = (y) => {
  const m = (n) => { const d = pascoa(y); d.setUTCDate(d.getUTCDate() + n); return iso(d).slice(5); };
  return ["01-01", m(-47), m(-2), "04-21", "04-23", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"];
};
export const uteis = (s, n) => {
  const d = dt(s); let c = 0, k = 0;
  while (k < n) { d.setUTCDate(d.getUTCDate() - 1); c++; if (d.getUTCDay() % 6 && !feriados(d.getUTCFullYear()).includes(iso(d).slice(5))) k++; }
  return c;
};
export const hojeSP = (agora = new Date()) => agora.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });

// itens: linhas { id, tipo, dados }. Devolve [{ chave, para: 'E' | 'J' | 'N', titulo, texto }]
export function avisosDoDia(itens, hoje) {
  const Y = +hoje.slice(0, 4), L = [], cfg = itens.find((i) => i.tipo === "cfg")?.dados || {};
  const anos = (n) => n + (n === 1 ? " ano" : " anos"), an = (s) => +s.slice(0, 4);
  for (const y of [Y, Y + 1]) {
    for (const [k, w, a] of [["E", "J", "da"], ["J", "E", "do"]]) {
      if (cfg[k]?.nasc) L.push({ i: "niver" + k, d: y + cfg[k].nasc.slice(4), t: `Aniversário ${a} ${cfg[k].ap || cfg[k].nome}, ${y - an(cfg[k].nasc)} anos`, para: w, r: 7 });
    }
    if (cfg.namoro && y > an(cfg.namoro)) { const d = y + cfg.namoro.slice(4); L.push({ i: "namoro", d, t: anos(y - an(cfg.namoro)) + " de namoro", para: "N", r: uteis(d, 7) }); }
    if (cfg.date && y > an(cfg.date)) L.push({ i: "date", d: y + cfg.date.slice(4), t: anos(y - an(cfg.date)) + " do primeiro date", para: "N", r: 0 });
    for (const [d, t, w] of [["04-13", "Dia do Beijo", "N"], ["06-12", "Dia dos Namorados", "N"], ...(cfg.datas || [])]) L.push({ i: "c" + d, d: y + "-" + d, t, para: w, r: 0 });
  }
  for (const { id, tipo, dados: e } of itens) {
    if (tipo !== "ev" || !/^\d{4}-\d\d-\d\d$/.test(e?.d)) continue;
    const r = String(e.r ?? (e.k === "A" ? "7" : "")); if (r === "") continue;
    for (const d of "AC".includes(e.k) ? [Y, Y + 1].map((y) => y + e.d.slice(4)) : [e.d]) L.push({ i: id, d, t: String(e.t), h: e.h, para: "N", r: +r });
  }
  return L.flatMap((x) => {
    const f = Math.round((dt(x.d) - dt(hoje)) / 864e5);
    if (!(f >= 0 && f <= x.r)) return [];
    const q = dt(x.d).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }), h = x.h ? `, às ${x.h}` : "";
    return [{ chave: `${x.i}|${x.d}|${f ? "antes" : "dia"}`, para: x.para, titulo: x.t, texto: f === 0 ? `É hoje${h}!` : f === 1 ? `É amanhã, ${q}${h}.` : `Faltam ${f} dias: ${q}${h}.` }];
  });
}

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
  const r = await fetch(cel.endpoint, { method: "POST", redirect: "error", signal: AbortSignal.timeout(15000), headers: { Authorization: `vapid t=${t}.${s}, k=${chave.publica}`, "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "43200", Urgency: "high" }, body: await cifra(cel, JSON.stringify(msg)) });
  await r.body?.cancel();
  return r.status;
}
export const enderecoOk = (u) => { try { const x = new URL(u); return x.protocol === "https:" && !x.port && u.length < 1000 && /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(x.hostname); } catch { return false; } };
