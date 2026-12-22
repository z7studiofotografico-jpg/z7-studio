// Etapas da equipe no PR, Paspatur e Formatura (28/11/2026, pedido do Adriano): o mesmo padrão nos três cards.
// A pessoa da equipe passa o aluno para frente e para trás (◀ ▶), como no Aluguel de becas:
//   A trabalhar → Negociando → Aguardando resposta → Retorno marcado → Provável venda (ordem de 28/11, pedida pelo Adriano)
// Daí para frente (A conferir, Vendido/entregar, Entregues) é com o admin.
// O valor gravado em "etapa" continua o mesmo de antes (SEPARADO, CONTATADO, INTERESSADO); as três etapas de
// INTERESSADO ficam no campo "fase". Aluno sem "fase" (antigo) aparece em Negociando.
// Bolinha vermelha: Retorno marcado com a data vencida; Aguardando resposta há 3 dias ou mais sem nova tentativa.
import { somaDias, lerReais } from "./regras.js";

export const FASES = [
  ["trabalhar", "A trabalhar", "Ainda não recebeu mensagem"],
  ["negociando", "Negociando", "O cliente respondeu e está conversando"],
  ["aguardando", "Aguardando resposta", "Mandou a mensagem ou a prévia e o cliente não respondeu"],
  ["retorno", "Retorno marcado", "O cliente pediu para falar em outro dia"],
  ["interessados", "Provável venda", "O cliente disse SIM: kit, valor, forma e dia do pagamento"]
];
export const CHAVES_FASE = FASES.map(f => f[0]);
// ainda não receberam mensagem: na fila (sem responsável) ou já passados para alguém
export const PARA_TRABALHAR = ["NA FILA", "SEPARADO"];
export const DIAS_SEM_RESPOSTA = 3;
export const OBJECOES = [
  "Sem dinheiro agora",
  "Achou caro",
  "Vai falar com o pai/mãe",
  "Quer só as fotos digitais",
  "Não gostou das fotos",
  "Vai pensar",
  "Outra"
];
export const FORMAS_PREVISTAS = ["Pix", "Cartão", "Boleto", "Dinheiro"];
// fases guardadas em "fase" quando a etapa é INTERESSADO (Aguardando resposta depois da prévia também: assim a
// próxima mensagem continua sendo a da prévia, não o 2º contato)
const SUB = ["negociando", "aguardando", "retorno", "interessados"];

export const nomeFase = k => (FASES.find(f => f[0] === k) || [])[1] || "";

// em qual etapa da equipe o aluno está (null = fora delas: fila, caído, pago…)
export function faseDe(it) {
  const e = it && it.etapa;
  if (e === "SEPARADO" || e === "INCOMPLETO") return "trabalhar";
  if (e === "CONTATADO") return "aguardando";
  if (e === "INTERESSADO") return SUB.includes(it.fase) ? it.fase : "negociando";
  return null;
}
// a última vez que alguém mandou mensagem (ou mexeu no aluno)
export const ultimaTentativa = it => String((it.ultimo && it.ultimo.em) || it.aguardandoDesde || it.atualizadoEm || "").slice(0, 10);
// bolinha vermelha: passou da data do retorno, ou 3 dias esperando resposta
export function atrasadoFase(it, hoje) {
  const f = faseDe(it);
  if (f === "retorno") return !!it.followup && it.followup < hoje;
  if (f === "aguardando") {
    const d = ultimaTentativa(it);
    return !!d && somaDias(d, DIAS_SEM_RESPOSTA) <= hoje;
  }
  return false;
}
// quantos em cada etapa e quantos atrasados: { trabalhar: { n, atr }, … }
export function contarFases(lista, hoje) {
  const out = Object.fromEntries(CHAVES_FASE.map(k => [k, { n: 0, atr: 0 }]));
  (lista || []).forEach(it => {
    const f = faseDe(it);
    if (!f) return;
    out[f].n++;
    if (atrasadoFase(it, hoje)) out[f].atr++;
  });
  return out;
}
// ordem da lista: os atrasados primeiro, depois pela data
export function ordemFase(a, b, hoje) {
  const r = x => (atrasadoFase(x, hoje) ? 0 : 1);
  return r(a) - r(b) || String(a.followup || "9").localeCompare(String(b.followup || "9"));
}
// o que gravar para levar o aluno à etapa k (extra = o que a janela pediu: objeção, retorno, previsão)
export function patchFase(it, k, extra = {}, hoje = "") {
  const p = Object.assign({}, extra);
  if (k === "trabalhar") Object.assign(p, { etapa: it.etapa === "INCOMPLETO" ? "INCOMPLETO" : "SEPARADO", fase: null });
  if (k === "aguardando")
    Object.assign(p, it.etapa === "INTERESSADO" ? { etapa: "INTERESSADO", fase: "aguardando" } : { etapa: "CONTATADO", fase: null }, {
      aguardandoDesde: hoje || null
    });
  else if (SUB.includes(k)) Object.assign(p, { etapa: "INTERESSADO", fase: k });
  if (k !== "interessados" && it.previsto) p.previsto = null;
  return p;
}
// vizinhas: [anterior, próxima] (null nas pontas)
export function vizinhas(k) {
  const i = CHAVES_FASE.indexOf(k);
  return [i > 0 ? CHAVES_FASE[i - 1] : null, i >= 0 && i < CHAVES_FASE.length - 1 ? CHAVES_FASE[i + 1] : null];
}
// a previsão da venda (Provável venda) está completa?
export function previsaoOk(v) {
  return !!(
    v &&
    String(v.kit || "").trim() &&
    lerReais(v.valor) > 0 &&
    FORMAS_PREVISTAS.includes(v.forma) &&
    /^\d{4}-\d{2}-\d{2}$/.test(v.data || "")
  );
}
// reorganização dos alunos que já estavam em "Provável venda" (sem fase), pelo que está anotado em cada um
export function faseInicial(it) {
  const ob = Array.isArray(it.objecoes) ? it.objecoes.map(String) : [];
  const ultima = ob[ob.length - 1] || "";
  if (ultima === "Não responde") return "aguardando";
  if ((it.retorno && it.retorno.data) || ["Sem dinheiro agora", "Vai falar com o pai/mãe"].includes(ultima)) return "retorno";
  return "negociando";
}
