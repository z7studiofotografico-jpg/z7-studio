// Peças do Dashboard (28/11/2026): comparação com o período anterior, caixas recolhidas e "O que precisa de você".
import { el } from "./ui.js";
import * as U from "./util.js";
import { brl, reais, taxa } from "./regras.js";
import { comissaoDe } from "./calc.js";
const moeda = c => brl(reais(c));

// o período de comparação: mês passado ↔ este mês; o mês antes do passado; o mesmo trecho do ano passado; os 12 antes
export function mesesAnteriores(periodo) {
  const t = U.todayStr(),
    y = Number(t.slice(0, 4)),
    m = Number(t.slice(5, 7));
  const mm = (yy, mo) => {
    const d = new Date(yy, mo - 1, 1);
    return `${d.getFullYear()}-${U.pad(d.getMonth() + 1)}`;
  };
  if (periodo === "mes") return [mm(y, m - 1)];
  if (periodo === "passado") return [mm(y, m - 2)];
  if (periodo === "ano") return Array.from({ length: m }, (_, i) => mm(y - 1, i + 1));
  return Array.from({ length: 12 }, (_, i) => mm(y, m - 23 + i));
}
export function rotuloAnterior(periodo) {
  const t = U.todayStr(),
    y = Number(t.slice(0, 4));
  const nomeMes = k =>
    ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"][
      Number(k.slice(5, 7)) - 1
    ];
  if (periodo === "mes") return nomeMes(mesesAnteriores(periodo)[0]) + " inteiro";
  if (periodo === "passado") return nomeMes(mesesAnteriores(periodo)[0]);
  if (periodo === "ano") return "o mesmo período de " + (y - 1);
  return "os 12 meses anteriores";
}
// ▲ 18% / ▼ 30% / = (sem base para comparar: nada)
export function variacao(atual, antes) {
  if (!antes) return atual ? { txt: "▲", cls: "sobe", zero: true } : null;
  const v = Math.round(((atual - antes) * 100) / antes);
  if (!v) return { txt: "= igual", cls: "" };
  return v > 0 ? { txt: `▲ ${v}%`, cls: "sobe" } : { txt: `▼ ${-v}%`, cls: "desce" };
}
// Detalhes: a mesma caixa, mas fechada (abre com um toque), para a tela não ficar comprida
export function detalhe(pai, tit, sub) {
  const b = el("details", "vdbox vddet");
  const sm = el("summary");
  sm.append(el("h3", null, tit));
  if (sub) sm.append(el("small", null, sub));
  b.append(sm);
  pai.append(b);
  return b;
}
// ⚠️ O que precisa de você: os avisos de hoje, cada um com o botão que abre a lista certa
export function alertas(corpo, resumo, quais) {
  const ag = resumo.agora || {},
    pr = ag.pr || {},
    fo = ag.form || {},
    fu = ag.funil || {};
  const parados = Object.values(pr.fases || {}).reduce((t, x) => t + (x.atr || 0), 0);
  const s = n => (n > 1 ? "s" : "");
  const itens = [];
  if (quais.includes("pr")) {
    if (resumo.aConferir) itens.push([`⏳ ${resumo.aConferir} venda${s(resumo.aConferir)} do PR a conferir`, "#pr"]);
    if (pr.entregasAtrasadas)
      itens.push([`🔴 ${pr.entregasAtrasadas} entrega${s(pr.entregasAtrasadas)} do PR passaram do prazo`, "#pr", true]);
    if (parados)
      itens.push([`🔴 ${parados} aluno${s(parados)} do PR parado${s(parados)} (retorno vencido ou 3 dias sem resposta)`, "#pr", true]);
  }
  if (quais.includes("form") && fo.atrasados)
    itens.push([
      `⏰ ${fo.atrasados} aluno${s(fo.atrasados)} da Formatura com parcela atrasada · ${moeda(fo.atrasadoValor || 0)}`,
      "#formaturas",
      true
    ]);
  if (quais.includes("funil")) {
    if (resumo.aConferirFunil) itens.push([`⏳ ${resumo.aConferirFunil} venda${s(resumo.aConferirFunil)} do Funil a conferir`, "#funil"]);
    if (fu.atrasados) itens.push([`🔴 ${fu.atrasados} contato${s(fu.atrasados)} do Funil atrasado${s(fu.atrasados)}`, "#funil", true]);
  }
  const box = el("section", "vdbox vdalerta");
  box.append(el("h3", null, itens.length ? "⚠️ O que precisa de você" : "✅ Nada pendente aqui hoje"));
  itens.forEach(([t, h, red]) => {
    const r = el("div", "vdrow" + (red ? " late" : ""));
    const a = el("a", "btn btn-sm", "Abrir ›");
    a.href = h;
    r.append(el("span", null, t), a);
    box.append(r);
  });
  corpo.append(box);
}

// 💰 Comissões (28/11/2026, pedido do Adriano): todas as comissões da equipe numa tela só, por pessoa e por linha.
// PR: sobre a venda conferida · Formatura: sobre as parcelas pagas no período · Aluguel (Contrato do colégio): sobre
// os pagamentos conferidos, com a porcentagem do contrato (ou item por item). Só o Aluguel marca o que já foi pago.
// D = { C, resumo, kpis, caixa, tabela, nomeDe }
export function areaComissoes(corpo, p, nomeP, D) {
  const { C, resumo, kpis, caixa, tabela, nomeDe } = D;
  const tx = (l, f) => taxa(C.P, l, f);
  const LINHAS = { pr: ["pr"], form: ["form", "adesao"], alug: ["pct", "contrato", "aluguel"] };
  const parte = (com, ls) =>
    comissaoDe({ com: Object.fromEntries(Object.entries(com || {}).filter(([k]) => ls.includes(k.split("|")[0]))) }, tx);
  const vend = new Set((C.vendedoresEmails || []).map(e => e.toLowerCase()));
  const nomesVend = new Set(C.vendedores || []);
  const linhas = [];
  let tot = 0,
    totPaga = 0,
    semForma = 0;
  Object.entries(p.pessoas || {})
    .filter(([k]) => vend.has(k) || nomesVend.has(k))
    .sort((a, b) => nomeDe(a[0]).localeCompare(nomeDe(b[0]), "pt-BR"))
    .forEach(([k, x]) => {
      const pr = parte(x.com, LINHAS.pr),
        fo = parte(x.com, LINHAS.form),
        al = parte(x.com, LINHAS.alug),
        pg = parte(x.comPaga, LINHAS.alug).total;
      const t = pr.total + fo.total + al.total;
      semForma += pr.semForma + fo.semForma;
      if (!t) return;
      tot += t;
      totPaga += pg;
      linhas.push([U.first(nomeDe(k)), moeda(pr.total), moeda(fo.total), moeda(al.total), moeda(t), moeda(pg), moeda(t - pg)]);
    });
  const s = n => (n > 1 ? "s" : "");
  const espera = [];
  if (resumo.aConferir) espera.push(`⏳ ${resumo.aConferir} venda${s(resumo.aConferir)} do PR a conferir`);
  if (resumo.aConferirContrato)
    espera.push(`⏳ ${resumo.aConferirContrato} pagamento${s(resumo.aConferirContrato)} do Aluguel (contrato do colégio) a conferir`);
  if (espera.length) {
    const box = el("section", "vdbox vdalerta");
    box.append(el("h3", null, "⚠️ Ainda não entram na comissão"), el("small", null, "A comissão entra depois que você confere"));
    espera.forEach(t => box.append(el("div", "vdrow", t)));
    corpo.append(box);
  }
  kpis(corpo, [
    ["Comissão da equipe", moeda(tot)],
    ["Já paga (Aluguel)", moeda(totPaga), "ok"],
    ["Falta pagar", moeda(tot - totPaga), tot - totPaga ? "late" : ""]
  ]);
  const b = caixa(corpo, "Comissão de cada pessoa", nomeP + " · só a equipe de vendas (Adriano e Luciana não recebem comissão)");
  tabela(b, ["Pessoa", "PR", "Formatura", "Aluguel", "Total", "Já paga", "Falta pagar"], linhas, "Sem comissão no período.");
  if (semForma) b.append(el("p", "hint", "⚠️ Há venda sem forma de pagamento: a comissão dela só entra depois de preencher a forma."));
  corpo.append(
    el(
      "p",
      "hint",
      "Como é calculada: PR sobre a venda conferida (porcentagem de cada forma de pagamento, em ⚙️ Ajustes) · Formatura sobre as parcelas pagas no período · Aluguel sobre os pagamentos conferidos do contrato do colégio (a porcentagem do contrato; sem ela, a de cada item nos Ajustes). “Já paga” é marcada no contrato do colégio."
    )
  );
}
