// Visual dos widgets do Lume Planner. O código colado no Scriptable busca este arquivo sozinho.
const fam = config.widgetFamily || "large", P = (n) => String(n).padStart(2, "0");
const dia = (d) => d.getFullYear() + "-" + P(d.getMonth() + 1) + "-" + P(d.getDate()), som = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
const FUNDO = Color.dynamic(new Color("#ffffff"), new Color("#1c1b19")), TINTA = Color.dynamic(new Color("#22211f"), new Color("#f3f1ed")), CINZA = Color.dynamic(new Color("#6b6761"), new Color("#b5b0a8")), BORDO = Color.dynamic(new Color("#821c28"), new Color("#ec9aa3")), LINHA = Color.dynamic(new Color("#e6e2dc"), new Color("#3a3834"));
const fm = FileManager.local(), arq = fm.joinPath(fm.documentsDirectory(), "lume-widget.json");
async function busca() {
  try {
    const r = new Request(URL_); r.method = "POST"; r.timeoutInterval = 12;
    r.headers = { "Content-Type": "application/json", "x-widget": CHAVE }; r.body = "{}";
    const j = await r.loadJSON();
    if (r.response.statusCode === 401) return { erro: "Widget desligado. Copie o código de novo no Lume." };
    if (j && j.dias) { fm.writeString(arq, JSON.stringify(j)); return j; }
  } catch (e) {}
  try { return JSON.parse(fm.readString(arq)); } catch (e) { return { erro: "Sem internet. Tento de novo em instantes." }; }
}
const texto = (s, t, fonte, cor, linhas = 1) => { const x = s.addText(String(t)); x.font = fonte; x.textColor = cor; x.lineLimit = linhas; return x; };
const titulo = (w, t, dir) => { const l = w.addStack(); l.centerAlignContent(); texto(l, t, Font.boldSystemFont(16), TINTA); l.addSpacer(); if (dir) texto(l, dir, Font.mediumSystemFont(12), CINZA); };
const FAIXA = Color.dynamic(new Color("#f1eee9"), new Color("#2a2826"));
const cabeca = (t, dir) => { const l = topo; l.addSpacer(); texto(l, t, Font.semiboldSystemFont(14), BORDO); if (dir) texto(l, dir, Font.mediumSystemFont(11), CINZA); l.addSpacer(); };
const frase = (w, t, linhas) => { const l = w.addStack(); texto(l, t, Font.systemFont(14), CINZA, linhas); l.addSpacer(); };
const GRANDE = fam !== "small" && fam !== "medium";
const min = (h) => +h.slice(0, 2) * 60 + +h.slice(3), AG = new Date().getHours() * 60 + new Date().getMinutes();
const CAP = (TIPO === "rotina" ? { small: 2, medium: 2, large: 5 } : { small: 2, medium: 3, large: 7 })[fam] || (TIPO === "rotina" ? 5 : 7);

function rotina(w, D) {
  let n = 0, primeiro = true; if (GRANDE) cabeca("Rotina");
  for (let i = 0; i < 14 && n < CAP; i++) {
    const d = som(i), x = D.dias[dia(d)]; if (!x) continue;
    const l = x.ro.filter((y) => i || min(y.f || y.h) + (y.f ? 0 : 60) > AG); if (!l.length) continue;
    if (n && n + 1.6 > CAP) break;
    if (!primeiro) w.addSpacer(9);
    const nome = ["Hoje", "Amanhã"][i] || d.toLocaleDateString("pt-BR", { weekday: "long" }).replace(/^./, (c) => c.toUpperCase());
    if (GRANDE) titulo(w, nome, d.toLocaleDateString("pt-BR", { day: "numeric", month: "long" })); else if (primeiro) cabeca("Rotina", nome); else break;
    if (GRANDE) w.addSpacer(5); n += primeiro ? 0 : .6; primeiro = false;
    for (const y of l) {
      if (n >= CAP) break; n++;
      const b = w.addStack(); b.backgroundColor = new Color(y.c); b.cornerRadius = 10; b.setPadding(4, 10, 4, 10); b.centerAlignContent(); b.spacing = 10;
      const k = new Color(y.k), h = b.addStack(); h.layoutVertically(); texto(h, y.h, Font.mediumSystemFont(12), k); if (y.f) texto(h, y.f, Font.mediumSystemFont(12), k);
      const t = b.addStack(); t.layoutVertically(); texto(t, y.t, Font.semiboldSystemFont(14), k); if (y.s && fam !== "small") texto(t, y.s, Font.systemFont(11.5), k);
      b.addSpacer(); w.addSpacer(5);
    }
  }
  if (!n) { if (!GRANDE) cabeca("Rotina"); frase(w, "Nada na rotina.", 2); }
}
function tarefas(w, D) {
  const x = D.dias[dia(new Date())], l = x ? x.ta : [], c = l.length > CAP ? CAP - (fam === "large" ? 1 : 0) : CAP;
  cabeca("Tarefas");
  if (!l.length) { return frase(w, x ? "Tudo feito por hoje." : "Abra o Lume para atualizar.", 2); }
  l.slice(0, c).forEach((y, i) => {
    if (i) { const r = w.addStack(); r.backgroundColor = LINHA; r.size = new Size(0, 1); r.addSpacer(); }
    const b = w.addStack(); b.centerAlignContent(); b.setPadding(fam === "medium" ? 7 : 4, 0, fam === "medium" ? 7 : 4, 0); b.spacing = 8;
    const t = b.addStack(), lado = fam === "medium"; if (lado) { t.centerAlignContent(); t.spacing = 8; } else { t.layoutVertically(); t.spacing = 2; }
    const e = t.addStack(); e.backgroundColor = new Color(y.c); e.cornerRadius = 7; e.setPadding(1, 7, 1, 7); texto(e, y.h || y.g, Font.semiboldSystemFont(10.5), new Color(y.k));
    texto(t, y.t, Font.semiboldSystemFont(13.5), TINTA); b.addSpacer();
    const s = SFSymbol.named("circle"), im = b.addImage(s.image); im.imageSize = new Size(19, 19); im.tintColor = CINZA;
  });
  if (l.length > c && fam !== "medium" && fam !== "small") { w.addSpacer(2); texto(w, "Mais " + (l.length - c) + " no Lume", Font.mediumSystemFont(11.5), CINZA); }
}
const D = await busca(), w = new ListWidget();
w.backgroundColor = FUNDO; w.setPadding(0, 0, 0, 0); w.url = APP; w.refreshAfterDate = new Date(Date.now() + 15 * 6e4);
const topo = w.addStack(); topo.backgroundColor = FAIXA; topo.cornerRadius = 20; topo.setPadding(10, 14, 9, 14); topo.centerAlignContent(); topo.spacing = 6;
const corpo = w.addStack(); corpo.layoutVertically(); corpo.setPadding(8, 14, 10, 14);
if (D.erro) { cabeca(TIPO === "rotina" ? "Rotina" : "Tarefas"); frase(corpo, D.erro, 4); } else (TIPO === "rotina" ? rotina : tarefas)(corpo, D);
w.addSpacer();
if (config.runsInWidget) Script.setWidget(w); else await w.presentLarge();
Script.complete();
