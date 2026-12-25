// 🖨️ Fila de impressão (23/12/2026), sem tela: o que imprimir de cada venda e a ordem da fila.
// A fila vem sozinha do que foi vendido (PR, Formatura, Venda Antecipada quitada e Aluguel de becas). O que é só da
// fila (já imprimi, passar para a frente, cliente de fora) fica num documento só, privado/impressoes, que só o admin lê.
import { kitDe } from "./kits.js";
import { quitado, ativo, ehKit01, somaDias } from "./regras.js";
import { previsaoEntrega } from "./contrato.js";
import { PRAZO_DIAS } from "./repasse-dados.js";
import { TAMANHOS } from "./impressoes-medidas.js";

const ARTES = [
  ["diploma", "Diploma"],
  ["certificado", "Certificado"],
  ["calendario", "Calendário"],
  ["turma", "Quadro da turma"]
];
// tudo o que pode entrar na fila: id → nome
export const NOMES = {
  kit: "Kit Paspatur",
  album: "Álbum 21×30",
  ...Object.fromEntries(ARTES),
  ...Object.fromEntries(TAMANHOS.map(t => [t.id, (t.rolo || /^(\d|A4)/.test(t.nome) ? "Foto " : "") + t.nome + (t.rolo ? " (rolo)" : "")]))
};
export const ehArte = id => ARTES.some(a => a[0] === id);
export const ehFoto = id => TAMANHOS.some(t => t.id === id);

const QUADRO = [
  { id: "39x29", qtd: 1 },
  { id: "porta10x15", qtd: 2 }
];
const DO_KIT = { paspatur: [{ id: "kit", qtd: 1 }], pr: QUADRO, completo: [{ id: "kit", qtd: 1 }, ...QUADRO] };
// produto do Aluguel (catalogo.js) → o que sai na impressora
const DO_PRODUTO = {
  paspatur: DO_KIT.paspatur,
  kit_pr: QUADRO,
  quadro_2pr: QUADRO,
  quadro_30x40: [{ id: "39x29", qtd: 1 }],
  porta_retrato_10x15: [{ id: "porta10x15", qtd: 1 }],
  diploma: [{ id: "diploma", qtd: 1 }],
  foto_3x4: [{ id: "3x4", qtd: 1 }],
  foto_5x7: [{ id: "5x7", qtd: 1 }],
  foto_15x21: [{ id: "21x15", qtd: 1 }],
  foto_21x29: [{ id: "29x21", qtd: 1 }],
  foto_7x10: [{ id: "7x10", qtd: 1 }],
  foto_10x15: [{ id: "10x15", qtd: 1 }],
  foto_13x18: [{ id: "13x18", qtd: 1 }],
  foto_15x20: [{ id: "15x20", qtd: 1 }],
  foto_20x30: [{ id: "20x30", qtd: 1 }],
  foto_21x29_7: [{ id: "a4", qtd: 1 }],
  ...Object.fromEntries(
    ["30x30", "30x40", "30x45", "40x50", "40x60", "50x60", "50x70", "60x80", "60x90", "60x120", "60x150", "60x200", "60x250", "60x300"].map(
      t => ["foto_" + t, [{ id: "rolo" + t, qtd: 1 }]]
    )
  )
};
// tamanho da impressora → o produto que guarda o preço dele em Produtos e estoque (um preço só para o app inteiro)
export const produtoDoTamanho = id =>
  (Object.entries(DO_PRODUTO).find(([, l]) => l.length === 1 && l[0].id === id && l[0].qtd === 1) || [])[0] || null;
function somar(l) {
  const m = new Map();
  l.forEach(x => m.set(x.id, (m.get(x.id) || 0) + x.qtd));
  return [...m].map(([id, qtd]) => ({ id, qtd }));
}
// o kit da Venda Antecipada é um nome que o Adriano pode mudar: vale o que está escrito nele
function doKitEscrito(nome) {
  const s = String(nome || "").toLowerCase(),
    out = [];
  if (/quadro/.test(s)) out.push({ id: "39x29", qtd: 1 });
  const pr = s.match(/(\d+)?\s*porta-?\s?retrato/);
  if (pr) out.push({ id: "porta10x15", qtd: Number(pr[1]) || 1 });
  if (/paspatur/.test(s)) out.push({ id: "kit", qtd: 1 });
  if (/[áa]lbum/.test(s)) out.push({ id: "album", qtd: 1 });
  return out;
}
export function itensDaVenda(col, d) {
  if (col === "repasse" || col === "formaturaAlunos") return DO_KIT[kitDe(d)];
  if (col === "formandos") return doKitEscrito(d.kit);
  // Aluguel: o que está no kit do colégio e o que a família comprou à parte (o que já saiu do estoque ou voltou não conta)
  const pac = d.pacote || [],
    n = k => Math.max(1, Number((d.pacoteQtd || {})[k]) || 1);
  const out = [];
  if (d.soPaspatur || pac.includes("paspatur")) out.push({ id: "kit", qtd: n("paspatur") });
  if (pac.includes("certificado")) out.push({ id: "certificado", qtd: n("certificado") });
  (d.produtos || [])
    .filter(x => !["estornado", "baixado"].includes(x.estado))
    .forEach(x => {
      if (x.produto === "paspatur" && out.some(o => o.id === "kit")) return;
      (DO_PRODUTO[x.produto] || []).forEach(o => out.push({ id: o.id, qtd: o.qtd * Math.max(1, Number(x.qtd) || 1) }));
    });
  return somar(out);
}

export const ORIGEM = {
  repasse: "PR",
  formaturaAlunos: "Formatura",
  formandos: "Venda Antecipada",
  alugueis: "Aluguel",
  fora: "Cliente de fora",
  loja: "Loja do site"
};
const dia = s => (/^\d{4}-\d{2}-\d{2}/.test(s || "") ? s.slice(0, 10) : "");
function prazoDe(col, d) {
  if (col === "formandos") return dia(previsaoEntrega(d));
  if (col === "alugueis") return dia(d.retirada);
  return dia(d.entregaData) || (dia(d.pagoEm) ? somaDias(dia(d.pagoEm), PRAZO_DIAS) : "");
}
export const chaveDe = (col, id) => `${col}_${id}`;
// aluguel "Pronto para retirada" já passou pela impressora (feito)
// a venda vira uma linha da fila (null = nada para imprimir)
export function daVenda(col, id, d) {
  if (col === "formandos" && (!ativo(d) || !quitado(d) || ehKit01(d) || d.entregueEm)) return null;
  if (col === "alugueis" && d.naoParticipa) return null;
  const itens = itensDaVenda(col, d);
  if (!itens.length) return null;
  const colegio = d.escola || d.instNome || "";
  return {
    k: chaveDe(col, id),
    col,
    id,
    doc: d,
    nome: d.nome || "",
    codigo: d.codigo || "",
    colegio,
    ano: d.ano || "",
    itens,
    prazo: prazoDe(col, d),
    feito: col === "alugueis" && d.status === "Pronto para retirada"
  };
}
export function deFora(k, x) {
  return {
    k,
    col: "fora",
    id: k,
    doc: x,
    nome: x.nome || "",
    codigo: x.codigo || "",
    colegio: "",
    ano: "",
    itens: x.itens || [],
    prazo: dia(x.prazo)
  };
}

// vendas + o que está guardado → as três listas. completo = as vendas foram lidas sem erro
export function montarFila(vendas, guardado, completo = true) {
  const g = guardado || {},
    achadas = new Set(vendas.map(v => v.k));
  const linhas = vendas.map(v => ({ ...v, g: g[v.k] || {} }));
  Object.entries(g).forEach(([k, x]) => {
    if (x.fora) linhas.push({ ...deFora(k, x), g: x });
    // impresso e não está mais nas vendas em aberto: foi entregue pela tela do aluno ou pela Central de Entregas
    else if (!achadas.has(k) && (x.entregue || (x.impresso && completo))) {
      const [col, ...r] = k.split("_");
      linhas.push({
        k,
        col,
        id: r.join("_"),
        doc: null,
        nome: x.nome,
        codigo: x.codigo,
        colegio: x.colegio || "",
        ano: x.ano || "",
        itens: x.itens || [],
        prazo: "",
        g: { ...x, entregue: x.entregue || x.impresso }
      });
    }
  });
  const f = { imprimir: [], impresso: [], entregue: [] };
  linhas.forEach(l => f[l.g.entregue ? "entregue" : l.g.impresso || l.feito ? "impresso" : "imprimir"].push(l));
  const nome = (a, b) => String(a.nome).localeCompare(String(b.nome), "pt-BR");
  // quem ele passou para a frente vem primeiro (o último toque em cima); depois, quem tem o prazo mais perto
  f.imprimir.sort((a, b) => (b.g.frente || 0) - (a.g.frente || 0) || (a.prazo || "9999").localeCompare(b.prazo || "9999") || nome(a, b));
  f.impresso.sort((a, b) => (a.prazo || "9999").localeCompare(b.prazo || "9999") || nome(a, b));
  f.entregue.sort((a, b) => String(b.g.entregue).localeCompare(String(a.g.entregue)) || nome(a, b));
  return f;
}
// código do cliente de fora: 001-IMP-26, na mesma ideia do código dos ensaios (recomeça a cada ano)
export function codigoDeFora(guardado, ano) {
  const fim = "-IMP-" + String(ano).slice(-2);
  const n = Object.values(guardado || {}).map(x => (String(x.codigo || "").endsWith(fim) ? parseInt(x.codigo, 10) || 0 : 0));
  return String(Math.max(0, ...n) + 1).padStart(3, "0") + fim;
}
// o que já foi entregue há mais de 4 meses sai do documento (ele não cresce para sempre).
// O último cliente de fora do ano fica: é por ele que o próximo código continua a contagem, sem repetir
export function antigas(guardado, hoje) {
  const g = guardado || {},
    ultimo = parseInt(codigoDeFora(g, hoje.slice(0, 4)), 10) - 1,
    fim = "-IMP-" + hoje.slice(2, 4);
  const conta = x => String(x.codigo || "").endsWith(fim) && parseInt(x.codigo, 10) === ultimo;
  return Object.keys(g).filter(k => g[k].entregue && g[k].entregue < somaDias(hoje, -120) && !conta(g[k]));
}
