// Pagamento do kit pela página da prévia (17/11/2026). A família toca em "💳 Pagar" no link da prévia e paga na
// InfinitePay; o site confere o pagamento com a InfinitePay e guarda (site/publico/previas-api/pago.php).
// Com o app aberto no login do administrador, este módulo busca esses pagamentos a cada 2 minutos e marca o aluno
// (o que tem aquele link da prévia) como Pago, com a forma, as parcelas e o comprovante. Ninguém precisa digitar.
import * as U from "./util.js";
import { API_SITE } from "./site-previas.js";
import { pagamentosDe, pagasDe, quitado, valorParcela } from "./regras.js";
import { patchPagoInter, pagoDeNovo, parcelasDoCartao, registrarParcelas, numerosRef } from "./inter-regras.js";

const LISTAS = ["repasse", "paspatur"];
const COMPROU = ["PAGO", "ENTREGUE"];

async function chamar(C, caminho, o = {}) {
  const t = C.token ? await C.token() : "";
  const r = await fetch(API_SITE + caminho, Object.assign({}, o, { headers: { Authorization: "Bearer " + t } }));
  if (!r.ok) throw new Error("pagamentos do site: " + r.status);
  return r.json();
}

// o que gravar no aluno (o mesmo de "Registrar venda", já conferido: o dinheiro entrou na InfinitePay)
export function patchPago(p, hoje = U.todayStr()) {
  const parc = Number(p.parcelas) || 1;
  return {
    etapa: "PAGO",
    valor: Math.round(Number(p.valor) || 0) / 100,
    // (26/11/2026) cartão pelo link do aluno = "Link" (a comissão do link é menor: a taxa da InfinitePay é maior)
    formaPag: p.forma === "pix" ? "Pix" : "Link",
    comprovante: p.recibo || "InfinitePay " + String(p.transaction_nsu || "").slice(0, 40),
    valorForaTabela: false,
    // (26/11/2026) pagou no cartão pelo link do botão do Pix (valor do Pix): fica a conferir, com o aviso
    ...(/-px/.test(String(p.order_nsu || "")) && p.forma !== "pix"
      ? { conferido: false, avisoPagamento: "Pagou no cartão pelo link do Pix (valor do Pix)" }
      : { conferido: true }),
    conferidoPor: "InfinitePay (pago pelo site)",
    conferidoEm: hoje,
    pagoEm: hoje,
    pagoPeloSite: {
      transacao: String(p.transaction_nsu || ""),
      parcelas: p.forma === "pix" ? 1 : parc,
      em: String(p.em || "")
    },
    followup: null,
    atendendo: null,
    // (15/12/2026) o kit que a família escolheu na página (Paspatur, Kit PR ou Kit Completo); o Kit PR fica vazio
    ...(p.kit === "paspatur" || p.kit === "completo" ? { vendaComo: p.kit } : p.kit === "pr" ? { vendaComo: null } : {})
  };
}

// (25/11/2026) o sinal do ensaio (Funil) também paga pelo site: o lead guarda o código em "linkSinal"
export const ONDE = [...LISTAS.map(col => [col, "linkPrevia"]), ["leads", "linkSinal"], ["formandos", "linkParcela"], ["becas", "linkPag"]];
// (27/12/2026) o pagamento que não dá baixa sozinho: o site não achou o pedido dele, o valor é menor que o do pedido, ou
// o link é de outra coisa (link de cobrança não paga kit). Devolve o motivo ('' = pode dar baixa).
// O link do cartão criado antes desta data não está anotado no site: vale se cobrir o que o app pediu.
export function motivoConferir(col, it, p) {
  const recebido = Number(p.valor) / 100;
  if (p.conferir === "sem-pedido") {
    const pedido = col === "formandos" ? (it.linkParcelaRef || {}).valor : col === "becas" ? Number(it.valor) - (Number(it.pago) || 0) : 0;
    return Number(pedido) > 0 && recebido >= Number(pedido) - 0.005 ? "" : "O site não tem o pedido deste pagamento.";
  }
  if (p.conferir === "valor") return `O valor é menor que o do pedido (R$ ${(Number(p.pedido) / 100 || 0).toFixed(2).replace(".", ",")}).`;
  if (p.conferir) return "O pedido já estava pago ou não foi achado.";
  if (p.tipo && (p.tipo === "kit") !== LISTAS.includes(col)) return "O link não é deste tipo de venda.";
  return "";
}
// (03/12/2026) aluguel de becas pago no cartão pelo link (💳 Cartão)
export const patchBecasSite = (it, p, hoje = U.todayStr()) =>
  patchPagoInter("becas", it, {
    forma: p.forma === "pix" ? "Pix" : "Cartão",
    valor: Math.round(Number(p.valor) || 0) / 100,
    ref: String(p.transaction_nsu || ""),
    data: hoje
  });

// "a parcela 3" ou "as parcelas 3 a 5" (texto dos avisos; número do carnê)
export const parcelasPagas = (antes, patch) => {
  const de = pagasDe(antes) + 1;
  return `${patch.pagas > de ? "as parcelas" : "a parcela"} ${numerosRef(Object.assign({}, antes, patch), de, patch.pagas)}`;
};
// (03/12/2026) parcela da formatura paga no cartão pelo link da parcela (💳 Cartão): registra as parcelas do link, em ordem.
// Devolve null se esse pagamento já foi registrado (o app e o robô podem ver o mesmo) ou se o aluno está quitado.
export function patchParcela(f, p, hoje = U.todayStr()) {
  const transacao = String(p.transaction_nsu || "");
  if (quitado(f) || (transacao && pagamentosDe(f).some(x => x.transacao === transacao))) return null;
  const valor = Math.round(Number(p.valor) || 0) / 100 || valorParcela(f, pagasDe(f) + 1);
  // (22/12/2026) o link pode ser de várias parcelas de uma vez ou de um mês fora da ordem (linkParcelaRef)
  const ref = f.linkParcelaRef || {},
    q = parcelasDoCartao(f, valor, ref),
    vs = Array.isArray(ref.vs) && ref.vs.length === q ? ref.vs : [];
  const o = { q, valor, pago: { data: hoje, por: "InfinitePay (automático)", forma: p.forma === "pix" ? "Pix" : "Cartão", transacao } };
  const r = registrarParcelas(f, Object.assign({ vs }, o));
  // o mesmo link pago de novo: o mês dele já está pago, então vale para a próxima
  return (r.ja ? registrarParcelas(f, o) : r).patch;
}
export function patchSinal(p, hoje = U.todayStr(), lead = {}) {
  const sinal = {
    valor: Math.round(Number(p.valor) || 0) / 100,
    forma: p.forma === "pix" ? "Pix" : "Cartão",
    transacao: String(p.transaction_nsu || ""),
    recibo: p.recibo || "",
    em: hoje
  };
  // o sinal pago fecha a venda (já conferida: o dinheiro entrou na InfinitePay); o valor do ensaio não muda
  return lead.etapa === "FECHADO"
    ? { sinalPago: sinal }
    : { etapa: "FECHADO", fechadoEm: hoje, conferido: true, sinalPago: sinal, followup: "", atendendo: null };
}
async function alunoDoLink(C, codigo) {
  const { FS, db } = C;
  for (const [col, campo] of ONDE) {
    const s = await FS.getDocs(FS.query(FS.collection(db, col), FS.where(campo, "==", codigo)));
    if (!s.empty) return { col, id: s.docs[0].id, it: s.docs[0].data() };
  }
  return null;
}

// (26/11/2026) a venda paga pelo link aparece em "Atividades da equipe" (em verde), no nome de quem atende o aluno
export function atividadeDoPagamento(it, col, p, hoje) {
  const nome = String(it.nome || "um aluno")
    .toLowerCase()
    .replace(/(^|\s)\S/g, c => c.toUpperCase());
  const lista = col === "formaturaAlunos" ? "formatura" : "pr";
  const kit = col === "formaturaAlunos" ? "" : { paspatur: "Paspatur", pr: "Kit PR", completo: "Kit Completo" }[p.kit] || "";
  return {
    tipo: "venda",
    texto:
      `vendeu ${kit ? kit + " " : ""}para ${nome}${it.escola ? ` (${it.escola})` : ""} · pago pelo link (${p.forma === "pix" ? "Pix" : "cartão"})`.slice(
        0,
        200
      ),
    n: 1,
    lista,
    por: String(it.resp || "Pelo link").slice(0, 80),
    email: String(it.respEmail || "").toLowerCase(),
    dia: hoje,
    em: new Date().toISOString()
  };
}
const repetidos = new Set(); // os avisados nesta sessão
export async function registrarPagamentos(C) {
  if (!C.isAdmin) return 0;
  const { pagamentos = [] } = await chamar(C, "/pagamentos.php");
  let n = 0;
  for (const p of pagamentos) {
    try {
      if (p.tipo === "fotos") continue; // foto a mais que não bateu com o pedido: o robô avisa os donos
      const a = await alunoDoLink(C, p.codigo);
      if (!a) {
        console.warn("[Z7] pagamento do site sem aluno com o link", p.codigo);
        continue; // fica na lista do site até o link aparecer em um aluno
      }
      // já estava pago por outro pagamento: fica na lista para o robô avisar os donos no celular (uma vez só)
      const conferir = motivoConferir(a.col, a.it, p);
      if (conferir) {
        if (!repetidos.has(p.transaction_nsu))
          U.toast(`⚠️ Chegou um pagamento de ${U.first(a.it.nome || a.it.cliente || "")} para conferir. ${conferir}`);
        repetidos.add(p.transaction_nsu);
        continue;
      }
      if (pagoDeNovo(a.col, a.it, p.transaction_nsu)) {
        if (!repetidos.has(p.transaction_nsu))
          U.toast(`⚠️ ${U.first(a.it.nome || a.it.cliente || "")} já estava pago e chegou outro pagamento: confira se pagou duas vezes`);
        repetidos.add(p.transaction_nsu);
        continue;
      }
      if (a.col === "becas") {
        const patch = patchBecasSite(a.it, p);
        if (patch) {
          await C.FS.updateDoc(C.FS.doc(C.db, "becas", a.id), Object.assign(patch, { atualizadoEm: new Date().toISOString() }));
          U.toast(`💳 ${U.first(a.it.cliente || "")} pagou o aluguel das becas ✅`);
          n++;
        }
      } else if (a.col === "formandos") {
        const patch = patchParcela(Object.assign({ id: a.id }, a.it), p);
        if (patch) {
          await C.FS.updateDoc(C.FS.doc(C.db, "formandos", a.id), Object.assign(patch, { atualizadoEm: new Date().toISOString() }));
          U.toast(`💳 ${U.first(a.it.nome || "")} pagou ${parcelasPagas(a.it, patch)} no ${p.forma === "pix" ? "Pix" : "cartão"} ✅`);
          n++;
        }
      } else if (a.col === "leads") {
        if (!a.it.sinalPago) {
          await C.FS.updateDoc(
            C.FS.doc(C.db, "leads", a.id),
            Object.assign(patchSinal(p, U.todayStr(), a.it), { atualizadoEm: new Date().toISOString() })
          );
          U.toast(`💳 ${U.first(a.it.nome || "")} pagou o sinal do ensaio (${p.forma === "pix" ? "Pix" : "cartão"}) ✅`);
          n++;
        }
      } else if (!COMPROU.includes(a.it.etapa)) {
        await C.FS.updateDoc(C.FS.doc(C.db, a.col, a.id), patchPago(p));
        await C.FS.addDoc(C.FS.collection(C.db, "atividades"), atividadeDoPagamento(a.it, a.col, p, U.todayStr())).catch(e =>
          console.warn("[Z7] atividade do pagamento", e)
        );
        U.toast(`💳 ${U.first(a.it.nome || "")} pagou o kit pelo site (${p.forma === "pix" ? "Pix" : "cartão"}) ✅`);
        n++;
      }
      const f = new FormData();
      f.append("feito", p.transaction_nsu);
      await chamar(C, "/pagamentos.php", { method: "POST", body: f });
    } catch (e) {
      console.warn("[Z7] pagamento do site", e);
    }
  }
  return n;
}

let ligado = null;
export function ligarPagamentosSite(C) {
  if (ligado || !C.isAdmin) return;
  const vez = () => (document.hidden ? null : registrarPagamentos(C).catch(e => console.warn("[Z7] pagamentos do site", e)));
  setTimeout(vez, 8000);
  ligado = setInterval(vez, 2 * 60 * 1000);
}
