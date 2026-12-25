// Aluguel de becas · resumo dos valores (17/11/2026): Valor total (o que os alunos fecharam) e A receber (o total
// menos os pagamentos lançados nos contratos dos colégios), com o filtro de tipo de instituição (particular, público,
// faculdade e curso, ou todas) e o botão de cadastrar uma instituição. Os valores ficam apagados até tocar no olho.
import { textoRecepcionista } from "./recepcionista.js";
import { el, sheet } from "./ui.js";
import * as U from "./util.js";
import { brl } from "./regras.js";
import { cartaoDoTipo, CARTOES } from "./instituicoes-dados.js";

export const TIPOS_FILTRO = [
  ["particular", "🏫 Particular"],
  ["publico", "🏛️ Público"],
  ["superior", "🎓 Faculdade e curso"]
];
// o tipo da instituição do aluno (particular, publico, superior)
export const tipoDoAluno = (a, insts) => cartaoDoTipo((insts.find(i => i.id === a.instId) || {}).tipo || "");

// pagamentos de cada contrato (colégio e ano), guardados por alguns minutos para não ler toda hora
const cache = new Map();
function pagamentosDe(C, id) {
  const c = cache.get(id);
  if (c && Date.now() - c.em < 3 * 60 * 1000) return c.p;
  const p = C.FS.getDocs(C.FS.collection(C.db, "contratosColegio", id, "pagamentos"))
    .then(s => s.docs.map(d => d.data()))
    .catch(() => (cache.delete(id), [])); // não deu para ler: tenta de novo na próxima vez
  cache.set(id, { em: Date.now(), p });
  return p;
}

// o contrato do colégio (para a comissão), guardado junto com os pagamentos
const cacheC = new Map();
function contratoDe(C, id) {
  const c = cacheC.get(id);
  if (c && Date.now() - c.em < 3 * 60 * 1000) return c.p;
  const p = C.FS.getDoc(C.FS.doc(C.db, "contratosColegio", id))
    .then(s => (s.exists() ? s.data() : null))
    .catch(() => (cacheC.delete(id), null));
  cacheC.set(id, { em: Date.now(), p });
  return p;
}
// (24/11/2026) etiqueta da recepcionista na faixa do colégio (chega depois de ler o contrato)
export function etiquetaRecep(C, id) {
  const t = el("span", "tag");
  t.hidden = true;
  contratoDe(C, id).then(c => {
    const x = textoRecepcionista(c);
    if (x) (t.textContent = "💁 " + x), (t.hidden = false);
  });
  return t;
}
// pagamentos e contrato lidos de novo (depois de lançar uma entrada)
export const limparCacheValores = () => (cache.clear(), cacheC.clear());

// os quadros de valor no topo: Valor total, Recebido, A receber e (admin) Comissão a pagar
// (24/11/2026) o Recebido conta também a entrada / antecipação do colégio (pagamento sem aluno)
// (29/11/2026) cada quadro abre, com um toque, a lista por colégio: Valor total, Recebido (com os pagamentos),
// A receber e Comissão (a pagar e já paga)
export function kpisValores(C, k, alunos) {
  const vai = alunos.filter(a => !a.naoParticipa);
  const total = vai.reduce((t, a) => t + (Number(a.valor) || 0), 0);
  const nomeAluno = Object.fromEntries(alunos.map(a => [a.id, a.nome]));
  let linhas = null; // por colégio, quando os pagamentos chegarem
  const quadro = (tit, cls, qual) => {
    const q = el("div", "kpi kpi-link" + (cls ? " " + cls : ""));
    const b = el("b", null, "…");
    q.append(el("small", null, tit), b);
    q.tabIndex = 0;
    q.setAttribute("role", "button");
    q.title = "Ver por colégio";
    const abre = () => linhas && detalheValores(qual, linhas, nomeAluno);
    q.onclick = abre;
    q.onkeydown = e => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), abre());
    k.append(q);
    return [q, b];
  };
  const [, bT] = quadro("Valor total", "", "total");
  bT.textContent = brl(total);
  const [, bRec] = quadro("Recebido", "ok", "recebido");
  const [, bR] = quadro("A receber", "", "falta");
  let bC = el("b"),
    sC = el("small");
  if (C.isAdmin) {
    const [kC, b] = quadro("Comissão a pagar", "", "comissao");
    bC = b;
    sC = el("small", null, ""); // (24/11/2026) a comissão já paga, embaixo
    kC.append(sC);
  }
  const ids = [...new Set(vai.map(a => `${a.instId}_${a.ano}`))];
  const deles = new Set(vai.map(a => a.id));
  Promise.all(ids.map(id => Promise.all([pagamentosDe(C, id), contratoDe(C, id)]))).then(async ls => {
    const R = C.isAdmin ? await import("./contrato-colegio-regras.js") : null;
    linhas = ls.map(([pags, contrato], i) => {
      const doCol = vai.filter(a => `${a.instId}_${a.ano}` === ids[i]);
      const c = contrato || {};
      // colégio que paga: vale o valor combinado do contrato (ex.: inclui as fotos do evento); + recepcionista
      const tot =
        (c.quemPaga === "colegio" && Number(c.valor) > 0 ? Number(c.valor) : doCol.reduce((t, a) => t + (Number(a.valor) || 0), 0)) +
        (c.recepcionista && c.recepcionista.tem ? Number(c.recepcionista.valor) || 0 : 0);
      // só os pagamentos dos alunos desta lista (ou do colégio inteiro: entrada, antecipação, colégio que paga)
      const dele = pags.filter(p => !p.excluido && (!p.alunoId || deles.has(p.alunoId)));
      const rec = dele.reduce((t, p) => t + (Number(p.valor) || 0), 0);
      let com = 0,
        paga = 0;
      if (R && contrato && !R.semComissao(contrato, C.isDono))
        dele
          .filter(p => R.ondeEsta(p) === "caixa" && p.conferido)
          .forEach(p => {
            const v = R.comissaoPagamento(p, C.P, contrato) / 100;
            if (p.comissaoPagaEm) paga += v;
            else com += v;
          });
      return {
        nome: c.instNome || (doCol[0] || {}).instNome || "Colégio",
        alunos: doCol.length,
        quemPaga: c.quemPaga === "colegio" ? "o colégio paga" : "cada aluno paga",
        resp: c.respNome || "",
        total: tot,
        recebido: rec,
        falta: Math.max(0, tot - rec),
        comissao: com,
        paga,
        semCom: !!(R && contrato && R.semComissao(contrato, C.isDono)),
        pags: dele.slice().sort((a, b) => String(a.data).localeCompare(String(b.data)))
      };
    });
    const soma = f => linhas.reduce((t, l) => t + l[f], 0);
    bT.textContent = brl(soma("total"));
    bRec.textContent = brl(soma("recebido"));
    bR.textContent = brl(soma("falta"));
    bC.textContent = brl(soma("comissao"));
    sC.textContent = soma("paga") ? `já paga: ${brl(soma("paga"))}` : "";
  });
}

const dataBR = d => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "");
// a janela com a lista por colégio
const TITULO = {
  total: "Valor total por colégio",
  recebido: "Recebido por colégio",
  falta: "A receber por colégio",
  comissao: "Comissão por colégio"
};
function detalheValores(qual, linhas, nomeAluno) {
  const campo = { total: "total", recebido: "recebido", falta: "falta", comissao: "comissao" }[qual];
  const lst = linhas
    .filter(l => (qual === "comissao" ? l.comissao || l.paga : qual === "total" ? true : l[campo]))
    .sort((a, b) => b[campo] - a[campo] || a.nome.localeCompare(b.nome, "pt-BR"));
  sheet(
    TITULO[qual],
    (p, close) => {
      const tot = lst.reduce((t, l) => t + l[campo], 0);
      p.append(
        el("p", "hint", `${lst.length} colégio${lst.length === 1 ? "" : "s"} · ${brl(tot)}${qual === "comissao" ? " a pagar" : ""}`)
      );
      if (!lst.length) p.append(el("p", "empty", qual === "falta" ? "Nada a receber 🎉" : "Nada por aqui."));
      lst.forEach(l => {
        const b = el("div", "vdbox valcol");
        const topo = el("div", "vdrow");
        topo.append(el("b", null, l.nome), el("b", null, brl(l[campo])));
        b.append(topo);
        const info = [`${l.alunos} aluno${l.alunos === 1 ? "" : "s"}`, l.quemPaga, l.resp && "fechou: " + U.first(l.resp)];
        if (qual === "total" || qual === "falta") info.push(`recebido ${brl(l.recebido)}`, `falta ${brl(l.falta)}`);
        if (qual === "comissao") info.push(`já paga ${brl(l.paga)}`);
        if (qual === "recebido") info.push(`de ${brl(l.total)}`);
        b.append(el("small", null, info.filter(Boolean).join(" · ")));
        // Recebido: os pagamentos, com a data e de quem
        if (qual === "recebido")
          l.pags.forEach(pg => {
            const r = el("div", "vdrow valpag");
            const quem = pg.alunoId ? nomeAluno[pg.alunoId] || "aluno" : pg.tipo === "antecipacao" ? "antecipação do colégio" : "o colégio";
            r.append(
              el("span", null, `${dataBR(pg.data)} · ${quem}${pg.forma ? " · " + pg.forma : ""}${pg.conferido ? "" : " · ⏳ a conferir"}`),
              el("span", null, brl(pg.valor))
            );
            b.append(r);
          });
        p.append(b);
      });
      p.append(U.mkBtn("Fechar", "", close));
    },
    { div: true }
  );
}

// botão "+ Instituição": escolhe particular, público ou faculdade e curso, e abre o mesmo cadastro das Instituições
export function botaoNovaInstituicao(C) {
  return U.mkBtn("🏫 + Instituição", "btn-sm", () =>
    sheet("Cadastrar instituição", (p, close) => {
      p.append(el("p", "hint", "Qual o tipo da instituição?"));
      const a = el("div", "actions");
      Object.entries(CARTOES).forEach(([k, t]) =>
        a.append(
          U.mkBtn(`${t.ico} ${t.nome}`, "btn-primary", () => {
            close();
            import("./instituicoes.js").then(m => m.novaInstituicao(C, k)).catch(e => C.handleErr(e));
          })
        )
      );
      p.append(a, U.mkBtn("Cancelar", "", close));
    })
  );
}

// (22/12/2026) o ano escolhido esconde os outros: um botão mostra quem já está cadastrado no ano que vem e quem ainda
// está com a beca de um ano que acabou (em janeiro, as devoluções de dezembro)
export function botoesOutrosAnos(alunos, anoAberto, abrir) {
  const cont = {};
  alunos.forEach(a => {
    const ano = String(a.ano || "");
    if (!anoAberto || !ano || ano === anoAberto) return;
    const depois = ano > anoAberto;
    if (depois || a.status === "Retirou a beca") (cont[ano] = cont[ano] || { depois, n: 0 }).n++;
  });
  return Object.keys(cont)
    .sort()
    .map(ano => {
      const { depois, n } = cont[ano];
      const txt = depois ? `📅 ${n} aluno${n === 1 ? "" : "s"} de ${ano}` : `⚠️ ${n} com a beca de ${ano}`;
      return U.mkBtn(txt, "btn-sm", () => abrir(ano));
    });
}
