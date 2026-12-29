import postgres from "npm:postgres@3.4.5";
import { b64, envia, enderecoOk, novaChave } from "./core.js";

const SITE = "https://manuluzx.github.io";
const sql = postgres(Deno.env.get("SUPABASE_DB_URL"), { prepare: false, max: 2, idle_timeout: 20 });
const CORS = { "Access-Control-Allow-Origin": SITE, "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin" };
const resp = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function chaveVapid() {
  let [l] = await sql`select valor from private.segredos where nome = 'vapid'`;
  if (!l) {
    await sql`insert into private.segredos (nome, valor) values ('vapid', ${JSON.stringify(await novaChave())}) on conflict do nothing`;
    [l] = await sql`select valor from private.segredos where nome = 'vapid'`;
  }
  return JSON.parse(l.valor);
}
async function manda(cels, msg, chave) {
  const r = await Promise.all(cels.map(async (c) => {
    try {
      const s = await envia(c, msg, chave, SITE + "/base-app/lume/");
      if (s >= 200 && s < 300) return 1;
      console.error("envio recusado", s, new URL(c.endpoint).hostname);
      if (s === 404 || s === 410) await sql`delete from private.lume_celulares where endpoint = ${c.endpoint}`;
    } catch (e) { console.error("falha no envio", e?.message); }
    return 0;
  }));
  return r.reduce((a, b) => a + b, 0);
}
async function rodada() {
  const n = { avisos: 0, enviados: 0 };
  const l = await sql`select a.user_id, a.chave, a.titulo, a.texto from public.lume_avisos a
    where a.quando <= now() and a.quando > now() - interval '20 minutes'
      and exists (select 1 from private.lume_celulares c where c.user_id = a.user_id)
      and not exists (select 1 from private.lume_enviados e where e.user_id = a.user_id and e.chave = a.chave)
    order by a.quando limit 40`;
  if (!l.length) return n;
  const chave = await chaveVapid();
  for (const a of l) {
    const [novo] = await sql`insert into private.lume_enviados (user_id, chave) values (${a.user_id}, ${a.chave}) on conflict do nothing returning chave`;
    if (!novo) continue;
    n.avisos++;
    const cels = await sql`select endpoint, p256dh, auth from private.lume_celulares where user_id = ${a.user_id}`;
    const ok = await manda(cels, { t: a.titulo, c: a.texto, g: a.chave }, chave);
    n.enviados += ok;
    if (!ok) await sql`delete from private.lume_enviados where user_id = ${a.user_id} and chave = ${a.chave}`;
  }
  return n;
}
async function atende(req) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return resp({ erro: "metodo" }, 405);
  const cron = req.headers.get("x-cron");
  if (cron) {
    const [ok] = await sql`select 1 from private.segredos where nome = 'cron' and valor = ${cron}`;
    return ok ? resp(await rodada()) : resp({ erro: "acesso" }, 401);
  }
  const wd = req.headers.get("x-widget");
  if (wd) {
    const [l] = await sql`select w.dados from private.lume_chaves c left join public.lume_widget w using (user_id) where c.chave = ${wd}`;
    return l ? resp(l.dados || { dias: {} }) : resp({ erro: "acesso" }, 401);
  }
  const u = await fetch(Deno.env.get("SUPABASE_URL") + "/auth/v1/user", { headers: { apikey: req.headers.get("apikey") || "", Authorization: req.headers.get("authorization") || "" } });
  if (!u.ok) { await u.body?.cancel(); return resp({ erro: "acesso" }, 401); }
  const uid = (await u.json()).id, b = await req.json().catch(() => ({})), chave = await chaveVapid();
  if (b.acao === "ligar") {
    const { endpoint, p256dh, auth: a } = b;
    if (!enderecoOk(endpoint) || !/^[\w-]{87}$/.test(p256dh) || !/^[\w-]{22}$/.test(a)) return resp({ erro: "dados" }, 400);
    await sql`insert into private.lume_celulares (endpoint, user_id, p256dh, auth) values (${endpoint}, ${uid}, ${p256dh}, ${a})
      on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, visto = now()`;
    await sql`delete from private.lume_celulares where user_id = ${uid} and endpoint not in (select endpoint from private.lume_celulares where user_id = ${uid} order by visto desc limit 5)`;
  } else if (b.acao === "desligar") {
    await sql`delete from private.lume_celulares where user_id = ${uid} and endpoint = ${String(b.endpoint)}`;
  } else if (b.acao === "teste") {
    const cels = await sql`select endpoint, p256dh, auth from private.lume_celulares where user_id = ${uid} and endpoint = ${String(b.endpoint)}`;
    if (!await manda(cels, { t: "Lume", c: "Funcionou! É assim que os seus lembretes vão chegar.", g: "teste" }, chave)) return resp({ erro: "envio" }, 502);
  } else if (b.acao === "widget") {
    const nova = b64(crypto.getRandomValues(new Uint8Array(32)));
    await sql`insert into private.lume_chaves (user_id, chave) values (${uid}, ${nova}) on conflict do nothing`;
    const [c] = await sql`select chave from private.lume_chaves where user_id = ${uid}`;
    return resp({ widget: c.chave });
  } else if (b.acao === "widgetfim") {
    await sql`delete from private.lume_chaves where user_id = ${uid}`;
  } else if (b.acao !== "estado") return resp({ erro: "acao" }, 400);
  return resp({ chave: chave.publica });
}
Deno.serve((req) => atende(req).catch((e) => { console.error(e?.message); return resp({ erro: "interno" }, 500); }));
