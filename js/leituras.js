// Contador de leituras (15/12/2026). O banco (Firebase, plano grátis) tem limite de leituras por dia; em 14/12 passou
// de 200 mil e o app parou de ler. Aqui cada aparelho soma quantos documentos cada tela leu do servidor (o que vem da
// cópia guardada no aparelho não conta: não é cobrado) e grava um resumo a cada poucos minutos em leituras/{dia}_{quem}_{aparelho}.
// ⚙️ Ajustes → "📊 Leituras de hoje" (só o admin) mostra quem e qual tela mais leu.
let base = null; // { FS, db, email }
let dia = "";
let por = {}; // "tela · coleção" → documentos
let total = 0;
let sujo = false;
let timer = null;
const hoje = () => new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10); // dia de Brasília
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
const tela = () => (location.hash || "#home").replace(/[?].*$/, "").slice(0, 30) || "#home";
// n documentos lidos do servidor pela consulta q
export function contar(q, n) {
  if (!(n > 0)) return;
  const d = hoje();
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
export function ligarLeituras(FS, db, email) {
  base = { FS, db, email };
  if (timer) return;
  timer = setInterval(gravar, 3 * 60000);
  document.addEventListener("visibilitychange", () => document.hidden && gravar());
}

// ⚙️ Ajustes → 📊 Leituras de hoje (admin): soma de todos os aparelhos
export async function abrirLeituras(C) {
  const { sheet, el } = await import("./ui.js");
  await gravar();
  const d = hoje();
  let docs = [];
  try {
    const s = await C.FS.getDocs(C.FS.query(C.FS.collection(C.db, "leituras"), C.FS.where("dia", "==", d), C.FS.limit(200)));
    docs = s.docs.map(x => x.data());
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
  const fmt = n => Number(n).toLocaleString("pt-BR");
  sheet(
    "📊 Leituras de hoje",
    (p, close) => {
      p.append(
        el(
          "p",
          "hint",
          `Total: ${fmt(soma)} leituras em ${docs.length} aparelho(s). O plano grátis do banco aguenta 50 mil por dia. ` +
            "O resumo de cada aparelho chega a cada 3 minutos."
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
