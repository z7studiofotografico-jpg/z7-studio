// Peças do Dashboard (28/11/2026): comparação com o período anterior, caixas recolhidas e "O que precisa de você".
import { el } from "./ui.js";
import * as U from "./util.js";
import { brl, reais } from "./regras.js";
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
export function rodape(corpo, resumo) {
  const quando = resumo.geradoEm ? new Date(resumo.geradoEm) : null;
  if (quando)
    corpo.append(
      el(
        "p",
        "hint",
        `Números de ${quando.toLocaleDateString("pt-BR")} às ${U.hhmm(resumo.geradoEm)}. Atualizam sozinhos de madrugada e ao abrir o Dashboard (quando têm mais de 6 horas).`
      )
    );
}
