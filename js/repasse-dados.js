// PR: dados puros (sem tela): normalização, identificador do documento, leitura das linhas da planilha
// e o que falta para um aluno entrar na fila. Testado em tests/repasse-dados.test.mjs.
import { faseDe, atrasadoFase } from "./pr-fases.js";
import * as U from "./util.js";
import { title } from "./ui.js";
import { codigoBusca, comAno, fmtCodigo } from "./aluno-id.js";
import { nomeDoColegio, siglaDoColegio } from "./colegio-nome.js";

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

export const MAPA = {
  ESCOLAFAC: "escola",
  ESCOLA: "escola",
  CURSO: "curso",
  TURMA: "turma",
  STATUS: "status",
  VENDEDOR: "vendedor",
  ID: "codigo",
  FORMANDO: "nome",
  DATA: "data",
  CELULAR1: "c1",
  CEL1: "c1",
  // planilhas antigas: TELEFONE 1 = aluno, TELEFONE 2 = mãe, TELEFONE 3 = pai, TELEFONE 4 = outro
  TELEFONE1: "c1",
  TEL1: "c1",
  TELEFONE2: "c2",
  TEL2: "c2",
  TELEFONE3: "c3",
  TEL3: "c3",
  FOTOZOOM: "fotozoom",
  MOTIVO: "motivo",
  MOTIVOS: "motivo",
  CEL2MAE: "c2",
  CELMAE: "c2",
  CELULARMAE: "c2",
  TELMAE: "c2",
  TELEFONEMAE: "c2",
  CELPAI: "c3",
  CELULARPAI: "c3",
  TELPAI: "c3",
  TELEFONEPAI: "c3",
  RESPONSAVEL: "respNome",
  REPONSAVEL: "respNome",
  CELULAR2MAE: "c2",
  CEL3PAI: "c3",
  CELULAR3PAI: "c3",
  TELEFONE4: "c4",
  TEL4: "c4",
  EMAIL: "email",
  PAGAMENTO: "pagamento",
  FOTOS: "fotos",
  RUA: "rua",
  ENDERECO: "rua",
  N: "numero",
  NO: "numero",
  NUMERO: "numero",
  COMPLEMENTO: "complemento",
  BAIRRO: "bairro",
  CIDADE: "cidade",
  OBS: "obs",
  OBSERVACAO: "obs",
  OBSERVACOES: "obs"
};
export const hkey = h =>
  String(h || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");

export function parseTel(v, tipo) {
  if (v == null || v === "") return null;
  const raw = String(v);
  let d = raw
    .replace(/\D/g, "")
    .replace(/^55(?=\d{10,11}$)/, "")
    .replace(/^0(?=\d{10,11}$)/, "");
  if (d.length < 10 || d.length > 11) return null;
  const nm = (raw.match(/\(([^)]+)\)/) || [])[1] || raw.replace(/[\d()+\-./]/g, "").trim();
  return { tipo, nome: nm && /\p{L}/u.test(nm) ? nm.trim() : "", tel: d };
}
export function parseData(v, X) {
  if (!v) return "";
  if (v instanceof Date && !isNaN(v)) return U.ds(v);
  if (typeof v === "number") {
    const p = X.SSF.parse_date_code(v);
    return p ? `${p.y}-${U.pad(p.m)}-${U.pad(p.d)}` : "";
  }
  const m = String(v).match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) {
    const y = m[3].length === 2 ? "20" + m[3] : m[3];
    return `${y}-${U.pad(m[2])}-${U.pad(m[1])}`;
  }
  return "";
}
// Nome usado quando a planilha não traz o nome da mãe nem do pai (o contato existe, só não tem nome):
// "Responsável do aluno Tamara Correa (cadastrado)"
export const respCadastro = nome => `Responsável do aluno ${title(String(nome || "").trim())} (cadastrado)`;
export const ehRespCadastro = n => /^Responsável do aluno .*\(cadastrado\)$/.test(String(n || ""));
// anoFixo: o ano das fotos escolhido na importação (nas planilhas antigas a DATA é a da venda, não a do ensaio)
// insts: o cadastro de Instituições ([{ nome, sigla }]); o colégio ganha o nome do cadastro e a sigla certa
export function linhaParaDoc(r, X, anoFixo, insts) {
  const dataEnsaio = parseData(r.data, X);
  const ano = Number(anoFixo) || (dataEnsaio ? Number(dataEnsaio.slice(0, 4)) : null);
  const contatos = [parseTel(r.c2, "Mãe"), parseTel(r.c3, "Pai"), parseTel(r.c1, "Formando"), parseTel(r.c4, "Telefone")].filter(Boolean);
  const vistos = new Set();
  const cs = contatos
    .filter(c => !vistos.has(c.tel) && vistos.add(c.tel))
    .map(c => ((c.tipo === "Mãe" || c.tipo === "Pai") && !c.nome ? Object.assign({}, c, { nome: respCadastro(r.nome) }) : c));
  const s = v => (v == null ? "" : String(v).trim());
  // linha com as colunas deslocadas (STATUS na coluna CURSO e o vendedor em STATUS): põe cada uma no lugar
  const ehStatus = v => /VENDID|CA[IÍ]D|CANCEL|BRINDE|^-$/i.test(s(v));
  if (!ehStatus(r.status) && ehStatus(r.curso) && s(r.curso) !== "-") r = Object.assign({}, r, { status: r.curso, curso: "" });
  // o ano no fim do nome do colégio ("C. E PRESIDENTE DUTRA 2021") não faz parte do nome
  r = Object.assign({}, r, { escola: s(r.escola).replace(/\s+20\d\d$/, ""), curso: s(r.curso) === "-" ? "" : r.curso });
  // nome do colégio como veio (identifica a linha ao importar de novo) e o nome certo, do cadastro (09/11/2026)
  const escolaOrig = s(r.escola);
  const escola = nomeDoColegio(escolaOrig, insts);
  // ID: o número da planilha com a sigla certa do colégio (21CIEP384-01, 26CENBJ-02). Vale para "2", "CNB-02",
  // "EMCM 73"…: o número fica, a sigla é sempre a do colégio (a da planilha às vezes vinha sem o E de C.E./E.M.)
  const cod = s(r.codigo);
  const sig = siglaDoColegio(escolaOrig, insts);
  const num = (cod.match(/^(?:\d{2})?[A-Za-z][A-Za-z0-9]*\s*-?\s*(\d{1,4})$/) || cod.match(/^(\d{1,4})$/) || [])[1];
  const codigo = num && sig ? fmtCodigo(ano, sig, Number(num)) : cod ? comAno(cod, ano) : "";
  const vazio = v => !s(v) || /^[-–.]+$/.test(s(v));
  // (o código do FotoZoom não entra: a venda pelo FotoZoom é outro caminho)
  const obs = [vazio(r.obs) ? "" : s(r.obs), vazio(r.motivo) ? "" : "Motivo: " + s(r.motivo)].filter(Boolean).join(" · ");
  return {
    nome: s(r.nome),
    nomeBusca: norm(r.nome),
    escola,
    ...(escola !== escolaOrig ? { escolaOrig } : {}),
    curso: s(r.curso),
    turma: s(r.turma),
    statusOrig: s(r.status),
    vendedor: s(r.vendedor),
    // ID da planilha: guarda como veio (identifica a linha ao importar de novo) e no formato com o ano (26CEPNCP-01)
    codigoOrig: s(r.codigo),
    codigo,
    codigoBusca: codigo ? codigoBusca(codigo) : "",
    dataEnsaio,
    ano,
    contatos: cs,
    // sem telefone de mãe ou pai: o responsável fica como "do cadastro" (não trava a fila)
    responsavel: cs.some(c => c.tipo !== "Formando" && c.nome) ? "" : s(r.respNome) ? title(s(r.respNome)) : respCadastro(r.nome),
    telefones: cs.map(c => c.tel),
    email: s(r.email).toLowerCase(),
    pagamentoOrig: s(r.pagamento),
    fotosOrig: s(r.fotos),
    endereco: { rua: s(r.rua), numero: s(r.numero), complemento: s(r.complemento), bairro: s(r.bairro), cidade: s(r.cidade) },
    obs
  };
}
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
