// PR: dados puros (sem tela): normalização, identificador do documento
// e o que falta para um aluno entrar na fila. Testado em tests/repasse-dados.test.mjs.
import { faseDe, atrasadoFase } from "./pr-fases.js";
import * as U from "./util.js";
import { title } from "./ui.js";

export const norm = U.chave,
  slug = U.slug;

// O que não pode faltar para entrar na fila: colégio, ano, aluno, nome de um responsável e 1 telefone.
// Sem nenhum telefone na planilha: não dá para trabalhar no PR; entra só como número para o Dashboard
export const semTelefone = d => !(d.contatos || []).length && !(d.telefones || []).length;
export function faltando(d) {
  const f = [];
  if (!String(d.escola || "").trim()) f.push("colégio");
  if (!d.ano) f.push("ano");
  if (!String(d.nome || "").trim()) f.push("nome do aluno");
  const cs = d.contatos || [];
  if (!cs.some(c => c.tipo !== "Formando" && String(c.nome || "").trim()) && !String(d.responsavel || "").trim()) f.push("responsável");
  if (!cs.length) f.push("telefone");
  return f;
}

// Nome usado quando a planilha não traz o nome da mãe nem do pai (o contato existe, só não tem nome):
// "Responsável do aluno Fulana de Tal (cadastrado)"
export const ehRespCadastro = n => /^Responsável do aluno .*\(cadastrado\)$/.test(String(n || ""));
export function docId(d, i) {
  return [
    String(9999 - (d.ano || 0)).padStart(4, "0"),
    // o nome como veio da planilha (o do cadastro pode ser outro): importar de novo acha o mesmo aluno
    slug(d.escolaOrig || d.escola).slice(0, 24) || "sem-escola",
    slug(d.codigoOrig != null ? d.codigoOrig : d.codigo).slice(0, 24) || "x",
    slug(d.nome).slice(0, 32) || "r" + i
  ].join("_");
}

// O que veio da planilha, numa linha, para quem vai conversar saber o que aconteceu (ex.: CAÍDO e o motivo)
export function historicoPlanilha(it) {
  const s = v => String(v == null ? "" : v).trim();
  const ok = v => s(v) && !/^[-–.]+$/.test(s(v));
  return [
    ok(it.statusOrig) ? "Status: " + s(it.statusOrig) : "",
    ok(it.obs) ? s(it.obs) : "",
    ok(it.vendedor) ? "Vendedor: " + s(it.vendedor) : "",
    ok(it.pagamentoOrig) ? "Pagamento: " + s(it.pagamentoOrig) : "",
    ok(it.fotosOrig) ? "Fotos: " + s(it.fotosOrig) : ""
  ]
    .filter(Boolean)
    .join(" · ");
}
// Texto da situação no cartão do PR (s = status do contato: "late", "today", "later" ou "none")
// (24/11/2026) a etapa INTERESSADO aparece como "Provável venda" (o valor gravado não muda)
export const nomeEtapaPR = e => (e === "INTERESSADO" ? "PROVÁVEL VENDA" : e || "");
export function situacaoTxt(it, s) {
  const ABERTAS = ["SEPARADO", "CONTATADO", "INTERESSADO"];
  const dia = d => (d ? d.slice(8, 10) + "/" + d.slice(5, 7) : "");
  const r = it.retorno;
  // (28/11/2026) etapas da equipe (pr-fases.js): o próximo passo de cada uma
  const f = faseDe(it);
  if (f === "retorno" && r && r.data && r.hora)
    return `${s === "late" ? "⚠️ " : ""}📅 ${dia(it.followup || r.data)}/${(it.followup || r.data).slice(0, 4)} às ${r.hora} – entrar em contato com ${r.com || "o cliente"}${r.motivo ? " · " + r.motivo : ""}`;
  if (f === "retorno")
    return it.followup ? `${s === "late" ? "⚠️ Passou da data: " : "📅 Retorno "}${dia(it.followup)}` : "⚠️ Sem data: marque o retorno";
  if (f === "interessados")
    return it.previsto
      ? `💰 Pagar em ${dia(it.previsto.data)}: ${it.previsto.kit} · R$ ${Number(it.previsto.valor).toFixed(2).replace(".", ",")} · ${it.previsto.forma}`
      : "⚠️ Falta a previsão do pagamento: toque em Provável venda e preencha";
  if (f === "negociando") return it.objecaoAtual ? "Objeção: " + it.objecaoAtual : "Respondeu: anote a objeção";
  if (f === "aguardando" && atrasadoFase(it, U.todayStr())) return "⚠️ Sem resposta há 3 dias ou mais";
  if (ABERTAS.includes(it.etapa))
    return it.followup
      ? s === "late"
        ? "Atrasado desde " + dia(it.followup)
        : s === "today"
          ? "Contato para hoje"
          : "Próximo contato: " + dia(it.followup)
      : "Sem data de contato";
  if (it.etapa === "PAGO") {
    const ret = (it.entregaTipo || "").startsWith("Retirada"),
      comb = !it.entregaTipo || it.entregaTipo.startsWith("A combinar"),
      pago = "Pago" + (it.pagoEm ? " em " + dia(it.pagoEm) : "");
    if (comb) return pago + " · ⚠️ falta combinar entrega ou retirada";
    return (
      pago +
      (ret ? " · retirada no estúdio" : " · entrega em casa") +
      (it.entregaData ? " em " + dia(it.entregaData) : " · data a combinar") +
      (!ret && !it.enderecoConfirmado ? " · ⚠️ endereço não confirmado" : "")
    );
  }
  if (it.historico) return `Já comprou${it.ano ? " em " + it.ano : ""} (histórico da planilha)`;
  if (it.etapa === "SEM TELEFONE") return "Sem telefone na planilha (fora das filas e do Dashboard)";
  if (it.etapa === "ENTREGUE") return "Entregue" + (it.entregueEm ? " em " + dia(it.entregueEm) : "");
  return it.etapa === "NA FILA" ? "Ainda na fila" : it.etapa === "INCOMPLETO" ? "Fora da fila até completar" : "Encerrado";
}
// motivo de Caído que fala de preço ("achou caro", "sem dinheiro agora"…): antes, oferecer o Paspatur
export const MOTIVOS_CAIDO = [
  "Achou caro",
  "Já comprou com outra empresa",
  "Não quer as fotos",
  "Sem condições agora",
  "Não responde mais"
];
export const motivoPreco = m =>
  /\b(car[oa]s?|carissim[oa]|pre[cç]o|valor|dinheiro|condi[cç](ao|ões|oes)|grana|apertad[oa])\b/i.test(
    String(m || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
  );
// Prazo de entrega do kit: pagamento + 20 dias. Verde; amarelo faltando 3 dias ou menos; vermelho no dia e depois.
export const PRAZO_DIAS = 20;
export function prazoEntrega(it, hoje) {
  if (!it || it.etapa !== "PAGO" || !/^\d{4}-\d{2}-\d{2}/.test(it.pagoEm || "")) return null;
  const d = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const fimMs = d(it.pagoEm) + PRAZO_DIAS * 864e5;
  const fim = new Date(fimMs).toISOString().slice(0, 10);
  const falta = Math.round((fimMs - d(hoje)) / 864e5);
  const dm = fim.slice(8, 10) + "/" + fim.slice(5, 7);
  const cor = falta <= 0 ? "vermelho" : falta <= 3 ? "amarelo" : "verde";
  const texto =
    falta < 0
      ? `⏰ Entrega atrasada ${-falta} dia${falta === -1 ? "" : "s"} (prazo era ${dm})`
      : falta === 0
        ? `⏰ Prazo de entrega: hoje (${dm})`
        : `⏰ Entregar até ${dm} · falta${falta === 1 ? "" : "m"} ${falta} dia${falta === 1 ? "" : "s"}`;
  return { fim, falta, cor, texto };
}
// Endereço de entrega numa linha (só quando pagou e vai receber em casa)
export function enderecoTxt(it) {
  if (it.etapa !== "PAGO" || !(it.entregaTipo || "").startsWith("Entrega")) return "";
  const a = it.endereco || {},
    t = title;
  const cep = String(a.cep || "").replace(/\D/g, "");
  return [
    a.rua && t(a.rua) + (a.numero ? ", " + a.numero : ""),
    a.complemento && t(a.complemento),
    t(a.bairro),
    t(a.cidade),
    cep.length === 8 ? "CEP " + cep.slice(0, 5) + "-" + cep.slice(5) : ""
  ]
    .filter(Boolean)
    .join(" · ");
}
