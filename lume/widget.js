// Lume Planner: widget __NOME__. Esta chave só permite LER a rotina e as tarefas dos próximos dias.
// O visual é buscado no próprio Lume, então ele se atualiza sozinho.
const TIPO = "__TIPO__", URL_ = "__URL__", CHAVE = "__CHAVE__", APP = "__APP__";
const disco = FileManager.local(), copia = disco.joinPath(disco.documentsDirectory(), "lume-visual.js");
let visual = "";
try {
  const r = new Request(APP + "widget-visual.js?v=" + Date.now()); r.timeoutInterval = 10;
  const t = await r.loadString();
  if (r.response.statusCode === 200 && t.startsWith("// Visual dos widgets do Lume")) { visual = t; disco.writeString(copia, t); }
} catch (e) {}
if (!visual && disco.fileExists(copia)) visual = disco.readString(copia);
if (visual) await new (Object.getPrototypeOf(async function () {}).constructor)("TIPO", "URL_", "CHAVE", "APP", visual)(TIPO, URL_, CHAVE, APP);
else {
  const w = new ListWidget(); w.addText("Sem internet. Tento de novo em instantes.");
  if (config.runsInWidget) Script.setWidget(w); else await w.presentLarge();
  Script.complete();
}
