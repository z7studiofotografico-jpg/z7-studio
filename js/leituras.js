// Contador de leituras (15/12/2026). O banco (Firebase, plano grátis) tem limite de leituras por dia; em 14/12 passou
// de 200 mil e o app parou de ler. Aqui cada aparelho soma quantos documentos cada tela leu do servidor (o que vem da
// cópia guardada no aparelho não conta: não é cobrado) e grava um resumo a cada poucos minutos em leituras/{dia}_{quem}_{aparelho}.
// ⚙️ Ajustes → "📊 Leituras de hoje" (só o admin) mostra quem e qual tela mais leu.
import { showNotice, toast } from "./util.js";
import { diaDoLimite, LIMITE_DIA, LIMITE_AVISO } from "./leituras-dia.js";
// Firestore com aviso de limite: toda consulta com limit(n) que voltar cheia avisa que a lista pode estar incompleta
// (antes os dados eram cortados em silêncio)
export const limites = new WeakMap();
export function confereLimite(q, s) {
  const n = limites.get(q);
  if (!n || !s || s.size < n) return;
  console.warn("[Z7] consulta chegou ao limite de " + n, q);
  showNotice(`Uma das listas chegou ao limite de ${n} itens e pode estar incompleta. Use a busca ou os filtros, e avise o Adriano.`);
}
let base = null; // { FS, db, email }
let dia = "";
let por = {}; // "tela · coleção" → documentos
let total = 0;
let sujo = false;
let timer = null;
const aparelho = (() => {
  try {
    let a = localStorage.getItem("z7aparelho");
    if (!a) localStorage.setItem("z7aparelho", (a = Math.random().toString(36).slice(2, 8)));
    return a;
  } catch (_) {
    return "x";
  }
})();
// a coleção de uma consulta ou documento (o SDK guarda o caminho em lugares diferentes)
export function caminho(q) {
  try {
    if (!q) return "?";
    if (typeof q.path === "string")
      return (
        q.path
          .split("/")
          .filter((_, i) => i % 2 === 0)
          .join("/") || q.path
      );
    const p = q._query && q._query.path;
    if (p && p.segments) return p.segments.filter((_, i) => i % 2 === 0).join("/") || "?";
    if (q._query && q._query.collectionGroup) return "*/" + q._query.collectionGroup;
  } catch (_) {}
  return "?";
}
const tela = () => ((globalThis.location && location.hash) || "#home").replace(/[?].*$/, "").slice(0, 30) || "#home";
// n documentos lidos do servidor pela consulta q
export function contar(q, n) {
  if (!(n > 0)) return;
  const d = diaDoLimite();
  if (d !== dia) {
    dia = d;
    por = {};
    total = 0;
  }
  const k = (tela() + " · " + caminho(q)).replace(/[.~*/[\]]/g, m => (m === "/" ? "›" : "_"));
  por[k] = (por[k] || 0) + n;
  total += n;
  sujo = true;
}
// quantos documentos uma resposta do banco custou (a cópia do aparelho não conta)
export function custo(s) {
  if (!s || !s.metadata || s.metadata.fromCache) return 0;
  if (typeof s.docChanges === "function") return s.docChanges().length;
  if (typeof s.size === "number") return s.size;
  return 1;
}
export const resumoLocal = () => ({ dia, total, por: Object.assign({}, por) });

async function gravar() {
  if (!sujo || !base || !base.email() || !dia) return;
  sujo = false;
  const { FS, db } = base;
  const quem = base
    .email()
    .replace(/[^a-z0-9]/gi, "_")
    .slice(0, 40);
  try {
    await FS.setDoc(
      FS.doc(db, "leituras", `${dia}_${quem}_${aparelho}`),
      { dia, email: base.email(), aparelho, total, por, em: new Date().toISOString() },
      { merge: false }
    );
  } catch (e) {
    sujo = true;
    console.warn("[Z7] leituras", e && e.code);
  }
}
const nPt = n => Number(n).toLocaleString("pt-BR");
async function lerDoDia(FS, db) {
  const s = await FS.getDocs(FS.query(FS.collection(db, "leituras"), FS.where("dia", "==", diaDoLimite()), FS.limit(200)));
  return s.docs.map(x => x.data());
}
// (22/12/2026) administradores: de meia em meia hora soma o dia (aparelhos e robôs) e avisa se passou de 35 mil.
// O aviso fica no Início até o limite zerar, para dar tempo de deixar o que gasta muito para o dia seguinte.
const CONFERE_MS = 30 * 60000;
let conferidoEm = 0;
export async function conferirLimite(admin) {
  if (!admin || !base || document.hidden || Date.now() - conferidoEm < CONFERE_MS) return;
  conferidoEm = Date.now();
  try {
    const soma = (await lerDoDia(base.FS, base.db)).reduce((t, x) => t + (x.total || 0), 0);
    pintarAviso(soma);
  } catch (e) {
    console.warn("[Z7] limite de leituras", e && e.code);
  }
}
function pintarAviso(soma) {
  let av = document.getElementById("hLeituras");
  const passou = soma >= LIMITE_AVISO;
  if (!passou) return av && (av.hidden = true);
  if (!av) {
    const antes = document.querySelector("#viewHome .tiles");
    if (!antes) return;
    av = document.createElement("p");
    av.id = "hLeituras";
    av.className = "notice";
    antes.before(av);
    toast("⚠️ O banco está perto do limite de hoje. Veja o aviso no Início.");
  }
  av.hidden = false;
  av.textContent =
    `⚠️ O banco já fez ${nPt(soma)} das ${nPt(LIMITE_DIA)} leituras grátis de hoje. Se passar do limite, o app para até as 5h da manhã. ` +
    "Deixe para amanhã o que não for urgente. Para ver o que gastou: Ajustes → Leituras de hoje.";
}
export function ligarLeituras(FS, db, email, ehAdmin = () => false) {
  base = { FS, db, email };
  if (timer) return;
  timer = setInterval(() => {
    gravar();
    conferirLimite(ehAdmin());
  }, 3 * 60000);
  setTimeout(() => conferirLimite(ehAdmin()), 15000);
  document.addEventListener("visibilitychange", () => document.hidden && gravar());
}

// ⚙️ Ajustes → 📊 Leituras de hoje (admin): soma de todos os aparelhos
export async function abrirLeituras(C) {
  const { sheet, el } = await import("./ui.js");
  await gravar();
  let docs = [];
  try {
    docs = await lerDoDia(C.FS, C.db);
  } catch (e) {
    docs = [];
  }
  const porPessoa = {},
    porTela = {};
  let soma = 0;
  docs.forEach(x => {
    porPessoa[x.email] = (porPessoa[x.email] || 0) + (x.total || 0);
    soma += x.total || 0;
    Object.entries(x.por || {}).forEach(([k, n]) => (porTela[k] = (porTela[k] || 0) + n));
  });
  const fmt = nPt;
  sheet(
    "📊 Leituras de hoje",
    (p, close) => {
      p.append(
        el(
          "p",
          "hint",
          `Total: ${fmt(soma)} leituras, somando os aparelhos e os robôs. O plano grátis do banco aguenta 50 mil por dia. ` +
            "O resumo de cada aparelho chega a cada 3 minutos. O dia do banco começa por volta das 5h da manhã."
        )
      );
      p.append(el("h3", null, "Quem leu"));
      Object.entries(porPessoa)
        .sort((a, b) => b[1] - a[1])
        .forEach(([e, n]) => p.append(el("p", null, `${e}: ${fmt(n)}`)));
      p.append(el("h3", null, "Telas e listas que mais leram"));
      Object.entries(porTela)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 20)
        .forEach(([k, n]) => p.append(el("p", null, `${fmt(n)} · ${k.replace(/›/g, "/")}`)));
      const ac = el("div", "actions");
      const b = el("button", "btn", "Fechar");
      b.type = "button";
      b.onclick = close;
      ac.append(b);
      p.append(ac);
    },
    { div: true }
  );
}
