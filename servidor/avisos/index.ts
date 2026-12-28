import postgres from "npm:postgres@3.4.5";
import { avisosDoDia, envia, enderecoOk, hojeSP, novaChave } from "./core.js";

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
// Manda para uma lista de celulares e esquece os que não existem mais. Devolve quantos receberam.
async function manda(cels, msg, chave) {
  let ok = 0;
  for (const c of cels) {
    try {
      const s = await envia(c, msg, chave, SITE + "/base-app/");
      if (s >= 200 && s < 300) ok++;
      else {
        console.error("envio recusado", s, new URL(c.endpoint).hostname);
        if (s === 404 || s === 410) await sql`delete from private.celulares where endpoint = ${c.endpoint}`;
      }
    } catch (e) { console.error("falha no envio", e?.message); }
  }
  return ok;
}
async function rodada() {
  const chave = await chaveVapid(), hoje = hojeSP(), n = { avisos: 0, enviados: 0 };
  const cels = await sql`select c.endpoint, c.p256dh, c.auth, m.casal, m.papel from private.celulares c join public.membros m using (user_id)`;
  for (const casal of new Set(cels.map((c) => c.casal))) {
    const itens = await sql`select id, tipo, dados from public.itens where casal = ${casal} and not apagado and tipo in ('cfg', 'ev')`;
    for (const a of avisosDoDia(itens, hoje)) {
      for (const papel of a.para === "N" ? ["E", "J"] : [a.para]) {
        const alvo = cels.filter((c) => c.casal === casal && c.papel === papel);
        if (!alvo.length) continue;
        const [novo] = await sql`insert into private.enviados (casal, papel, chave) values (${casal}, ${papel}, ${a.chave}) on conflict do nothing returning chave`;
        if (!novo) continue;
        n.avisos++;
        const ok = await manda(alvo, { t: a.titulo, c: a.texto, g: a.chave }, chave);
        n.enviados += ok;
        if (!ok) await sql`delete from private.enviados where casal = ${casal} and papel = ${papel} and chave = ${a.chave}`;
      }
    }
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
  const auth = req.headers.get("authorization") || "", apikey = req.headers.get("apikey") || "";
  const u = await fetch(Deno.env.get("SUPABASE_URL") + "/auth/v1/user", { headers: { apikey, Authorization: auth } });
  if (!u.ok) { await u.body?.cancel(); return resp({ erro: "acesso" }, 401); }
  const uid = (await u.json()).id;
  const [m] = await sql`select casal, papel from public.membros where user_id = ${uid}`;
  if (!m) return resp({ erro: "acesso" }, 403);
  const b = await req.json().catch(() => ({})), chave = await chaveVapid();
  if (b.acao === "ligar") {
    const { endpoint, p256dh, auth: a } = b;
    if (!enderecoOk(endpoint) || !/^[\w-]{87}$/.test(p256dh) || !/^[\w-]{22}$/.test(a)) return resp({ erro: "dados" }, 400);
    await sql`insert into private.celulares (endpoint, user_id, p256dh, auth) values (${endpoint}, ${uid}, ${p256dh}, ${a})
      on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, visto = now()`;
    await sql`delete from private.celulares where user_id = ${uid} and endpoint not in (select endpoint from private.celulares where user_id = ${uid} order by visto desc limit 5)`;
  } else if (b.acao === "desligar") {
    await sql`delete from private.celulares where user_id = ${uid} and endpoint = ${String(b.endpoint)}`;
  } else if (b.acao === "teste") {
    const cels = await sql`select endpoint, p256dh, auth from private.celulares where user_id = ${uid} and endpoint = ${String(b.endpoint)}`;
    const ok = await manda(cels, { t: "Base J&E", c: "Funcionou! É assim que os lembretes vão chegar.", g: "teste" }, chave);
    if (!ok) return resp({ erro: "envio" }, 502);
  } else if (b.acao !== "estado") return resp({ erro: "acao" }, 400);
  const l = await sql`select m.papel, count(c.endpoint)::int as n from public.membros m left join private.celulares c using (user_id) where m.casal = ${m.casal} group by 1`;
  return resp({ chave: chave.publica, ligados: Object.fromEntries(l.map((x) => [x.papel, x.n])) });
}
Deno.serve((req) => atende(req).catch((e) => { console.error(e?.message); return resp({ erro: "interno" }, 500); }));
