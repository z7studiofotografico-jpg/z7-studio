// Coleta dos RECEBIMENTOS (dinheiro que entrou) a partir das fontes, para a tela 💳 Pagamentos (só admin).
// Segue a mesma ideia de "quando o dinheiro chega" do calc.js, por fonte:
//   • Venda antecipada: cada parcela paga (boleto/Pix)
//   • Kit de fotos (PR/Repasse pago): cartão (Link)/Pix do site, boleto…
//   • Contrato do colégio: pagamento que já chegou ao caixa do estúdio
//   • Aluguel de becas: o valor na retirada
//   • Ensaio do estúdio: o valor do ensaio feito
// A forma é agrupada em Boleto / Pix / Cartão / Dinheiro / Outro (Link e Recorrente contam como Cartão).
// Não mexe no cálculo do Dashboard: lê as fontes e monta a lista na hora, só para o admin.
import { centavos, pagamentosDe, formaDe, esperadas, pagasDe, nParcelas, ativo, quitado } from "./regras.js";
import { formaForm } from "./calc.js";
import { ondeEsta } from "./contrato-colegio-regras.js";

export function grupoForma(s) {
  const f = formaDe(s);
  if (f === "Cartão" || f === "Link" || f === "Recorrente") return "Cartão";
  if (f === "Pix") return "Pix";
  if (f === "Boleto") return "Boleto";
  if (f === "Dinheiro") return "Dinheiro";
  return "Outro";
}

// fontes = { forms, prs, contratos, becas, ens }; hoje = "AAAA-MM-DD"
export function coletarRecebimentos(fontes, hoje) {
  const { forms = [], prs = [], contratos = [], becas = [], ens = [] } = fontes || {};
  const out = [];
  const add = (data, valorReais, forma, origem, quem, codigo) => {
    const d = String(data || "").slice(0, 10);
    const c = centavos(valorReais);
    if (!(c > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(d) || d > hoje) return;
    out.push({
      data: d,
      valorC: c,
      grupo: grupoForma(forma),
      forma: formaDe(forma) || "—",
      origem,
      quem: quem || "",
      codigo: codigo || ""
    });
  };

  forms.forEach(f => {
    pagamentosDe(f).forEach(p => add(p.data || f.vendidoEm, p.valor, p.forma || formaForm(f), "Venda antecipada", f.nome, f.codigo));
  });

  prs.forEach(r => {
    if (r.etapa !== "PAGO" && r.etapa !== "ENTREGUE") return;
    const kit = r.vendaComo === "paspatur" ? "Paspatur" : r.vendaComo === "completo" ? "Kit Completo" : "Kit PR";
    add(r.pagoEm, r.valor, r.formaPag, kit, r.nome, r.codigo);
  });

  contratos.forEach(c => {
    (c.pagamentos || []).forEach(p => {
      if (!p || p.excluido || ondeEsta(p) !== "caixa") return;
      add(p.repassadoEm || p.data, p.valor, p.forma, "Contrato do colégio", c.instNome || c.nome, "");
    });
  });

  becas.forEach(b => {
    if (b.status === "cancelado") return;
    add(b.retirada || String(b.criadoEm || "").slice(0, 10), b.valor, b.formaPag, "Aluguel de becas", b.cliente, "");
  });

  ens.forEach(e => {
    if (e.kind === "pessoal" || e.leadId || e.status === "FALTOU") return;
    add(e.data, e.valor, e.formaPag, "Ensaio", e.cliente || e.nome, "");
  });

  out.sort((a, b) => b.data.localeCompare(a.data) || b.valorC - a.valorC);
  return out;
}

// Boletos da venda antecipada que já venceram e ainda NÃO foram pagos (o que foi emitido e está em aberto).
// Um por aluno em atraso, com o valor em aberto (parcelas vencidas × valor da parcela).
export function coletarAReceber(forms, hoje) {
  const out = [];
  (forms || []).forEach(f => {
    if (!ativo(f) || quitado(f)) return;
    const vencidas = esperadas(f, hoje) - pagasDe(f);
    if (vencidas <= 0) return;
    const parcelaC = Math.round(centavos(f.valor) / nParcelas(f));
    const valorC = parcelaC * vencidas;
    if (!(valorC > 0)) return;
    out.push({ quem: f.nome || "", codigo: f.codigo || "", origem: f.instNome || "", valorC, parcelas: vencidas });
  });
  out.sort((a, b) => b.valorC - a.valorC);
  return out;
}

// Subtotais por origem (centavos) de uma lista de recebimentos
export function porOrigem(recs) {
  const m = new Map();
  (recs || []).forEach(r => m.set(r.origem, (m.get(r.origem) || 0) + r.valorC));
  return [...m.entries()].map(([origem, valorC]) => ({ origem, valorC })).sort((a, b) => b.valorC - a.valorC);
}

// Totais por forma (centavos) de uma lista de recebimentos
export function resumoPorForma(recs) {
  const t = { Boleto: 0, Pix: 0, Cartão: 0, Dinheiro: 0, Outro: 0, total: 0, n: (recs || []).length };
  (recs || []).forEach(r => {
    t[r.grupo] = (t[r.grupo] || 0) + r.valorC;
    t.total += r.valorC;
  });
  return t;
}
