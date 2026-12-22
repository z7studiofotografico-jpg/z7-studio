// PR: números do topo, lote do dia e a lista de escolas
import { el, title, avisoErro } from "./ui.js";
import * as U from "./util.js";
import { pintarSeletor } from "./numeros-tela.js";
import { chaveColegio } from "./historico-dados.js";
import { gruposEscolas, escolhaDe } from "./escolas-pr.js";
import {
  C,
  FS,
  db,
  col,
  seg,
  meta,
  mudarMeta,
  ANO,
  anosLF,
  ANO_MIN,
  ABERTAS,
  baseLF,
  baseSeg,
  ehFormatura,
  soMinha,
  noSeg,
  $,
  metaNome,
  vendasMes,
  textoVendasMes,
  meuOuLivre
} from "./repasse-estado.js";
import { contarFases, PARA_TRABALHAR } from "./pr-fases.js";

// os números que o relatório do PR mostra (na tela, eles estão nas abas e no quadro do lote)
export const numerosPR = { negociando: "–", fila: "–", provavel: "–" };
export async function refreshStats() {
  const today = U.todayStr(),
    mes = today.slice(0, 8) + "01";
  const set = (id, v) => {
    const x = $(id);
    if (x) x.textContent = v;
  };
  try {
    const lf = seg === "lf";
    // números do topo (12/11/2026): o admin conta a equipe toda, que já passa de 300 alunos em andamento
    const [h, m] = await Promise.all(
      lf
        ? [
            FS.getDocs(FS.query(col, ...baseLF(), ...soMinha(), FS.where("etapa", "in", ABERTAS), FS.limit(3000))),
            FS.getDocs(FS.query(col, ...baseLF(), ...soMinha(), FS.where("etapa", "in", ["PAGO", "ENTREGUE"]), FS.limit(1000)))
          ]
        : C.isAdmin
          ? [
              FS.getDocs(FS.query(col, FS.where("etapa", "in", ABERTAS), FS.limit(3000))),
              FS.getDocs(FS.query(col, FS.where("pagoEm", ">=", mes), FS.limit(500)))
            ]
          : [
              FS.getDocs(FS.query(col, ...soMinha(), FS.where("etapa", "in", ABERTAS), FS.limit(3000))),
              FS.getDocs(FS.query(col, ...soMinha(), FS.where("etapa", "in", ["PAGO", "ENTREGUE"]), FS.limit(1000)))
            ]
    );
    const docs = s0 => s0.docs.map(d => d.data()).filter(noSeg);
    // (28/11/2026) os números das etapas da equipe (pr-fases.js): Negociando e Provável venda
    // (o admin: só os seus e os sem responsável; os da equipe ficam no botão de cada pessoa)
    const fases = contarFases(
      docs(h).filter(x => !C.isAdmin || meuOuLivre(x)),
      today
    );
    numerosPR.negociando = fases.negociando.n;
    numerosPR.provavel = fases.interessados.n;
    const doMes = m.docs
      .map(d => Object.assign({ id: d.id }, d.data()))
      .filter(noSeg)
      .filter(x => (x.pagoEm || "") >= mes);
    Object.assign(vendasMes, { n: doMes.length, v: doMes.reduce((a, x) => a + (Number(x.valor) || 0), 0), pronto: true, lista: doMes });
    set("rsMes", U.money(vendasMes.v));
    set("rVendMes", textoVendasMes());
    // Alunos para trabalhar: na fila ou já passados, sem mensagem ainda. Conta por ano (só filtros de igualdade, não precisa de índice extra no Firebase)
    // (19/11/2026) a fila é só do Adriano: a equipe não vê os alunos sem dono
    if (!C.isAdmin) return;
    const anos = ehFormatura() ? [null] : seg === "lf" ? anosLF() : anosRepasse();
    const cs = await Promise.all(
      anos.map(a =>
        FS.getCountFromServer(FS.query(col, FS.where("etapa", "in", PARA_TRABALHAR), ...(a ? [FS.where("ano", "==", a)] : baseSeg())))
      )
    );
    numerosPR.fila = cs.reduce((a, c) => a + c.data().count, 0);
    set("rsFila", numerosPR.fila);
  } catch (e) {
    console.warn(e);
  }
}
export function anosRepasse() {
  const Y = ANO(),
    conhecidos = Object.keys(meta.anos || {})
      .map(Number)
      .filter(a => a && a < Y);
  const de = conhecidos.length ? Math.min(...conhecidos) : ANO_MIN;
  const out = [];
  for (let a = Y - 1; a >= de; a--) out.push(a);
  return out;
}
export async function refreshLote() {
  // qual WhatsApp usar: o da empresa (admin) ou os da própria pessoa (equipe); aparece mesmo sem internet para contar
  pintarSeletor($("rLoteNum"), C, seg, true);
  // (19/11/2026) só o Adriano separa alunos da fila; a equipe trabalha os que ele passou para ela
  const equipe = !C.isAdmin;
  const esc = $("rLote") && $("rLote").querySelector(".lote-esc");
  if (esc) esc.hidden = equipe;
  const fila = $("rsFila") && $("rsFila").closest(".stat");
  if (fila) fila.hidden = equipe;
  try {
    const c = await FS.getCountFromServer(
      FS.query(
        col,
        ...(equipe ? [FS.where("respEmail", "==", C.email || "")] : [FS.where("resp", "==", C.me)]),
        FS.where("separadoEm", "==", U.todayStr()),
        FS.where("separadoSeg", "==", seg),
        ...(seg === "lf" ? baseLF() : [])
      )
    );
    const n = c.data().count;
    $("rLoteTxt").textContent = equipe
      ? (n ? ` ${n} aluno${n > 1 ? "s" : ""} novo${n > 1 ? "s" : ""} hoje.` : "") + " Os alunos novos o Adriano separa para você."
      : n
        ? ` ${n} separado${n > 1 ? "s" : ""} hoje.`
        : " Escolha o colégio e passe os alunos.";
    $("rLoteAviso").hidden = true;
    $("rLote").classList.remove("lote-aviso");
  } catch (e) {
    console.warn(e);
    $("rLoteTxt").textContent = " Não foi possível contar agora.";
  }
}
// nome de cada colégio no cadastro de Instituições (chave → nome), para a lista mostrar "C.E. João Cardoso"
let cadastroNomes = null;
export async function nomesDoCadastro() {
  if (cadastroNomes) return cadastroNomes;
  cadastroNomes = {};
  try {
    if (C.pode("colegios") || C.isAdmin)
      (await FS.getDocs(C.carteira("instituicoes", FS.limit(1000)))).forEach(d => {
        const k = chaveColegio(d.data().nome || "");
        if (k) cadastroNomes[k] = d.data().nome;
      });
  } catch (_) {}
  return cadastroNomes;
}
// As listas de escola (lote e busca): uma linha por colégio e ano ("2026 - C.E. João Cardoso").
// Linha de Frente: só o ano atual; Repasse: os anos anteriores.
export let gruposPR = [];
export function pintarEscolas() {
  const temAno = Object.keys(meta.escolasAno || {}).length;
  gruposPR = temAno ? gruposEscolas(meta, cadastroNomes || {}, a => ehFormatura() || (seg === "lf" ? a >= ANO() : a < ANO())) : [];
  ["rLoteEscola", "rEscola"].forEach(id => {
    const sel = $(id);
    if (!sel) return;
    const cur = sel.value;
    const first0 = sel.options[0];
    sel.innerHTML = "";
    sel.append(first0);
    if (temAno)
      gruposPR.forEach(g => {
        const o = el("option", null, `${g.rotulo} (${g.n})`);
        o.value = g.valor;
        sel.append(o);
      });
    // (antes da atualização de dados: só o nome, sem o ano)
    else
      Object.keys(meta.escolas || {})
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
        .forEach(n => {
          const o = el("option", null, `${title(n)} (${meta.escolas[n]})`);
          o.value = n;
          sel.append(o);
        });
    sel.value = [...sel.options].some(o => o.value === cur) ? cur : "";
  });
}
// o valor escolhido numa das listas → { ano, nomes } (ou só o nome, nas listas antigas)
export function escolaEscolhida(valor) {
  if (!valor) return null;
  return escolhaDe(valor, gruposPR) || { ano: null, nomes: [valor], rotulo: title(valor) };
}
export async function loadMeta() {
  try {
    const s = await FS.getDoc(FS.doc(db, "config", metaNome()));
    mudarMeta(s.exists() ? Object.assign({ escolas: {}, anos: {} }, s.data()) : { escolas: {}, anos: {} });
    await nomesDoCadastro();
    pintarEscolas();
  } catch (e) {
    avisoErro(e, "carregar a lista de escolas", U.toast);
  }
}
