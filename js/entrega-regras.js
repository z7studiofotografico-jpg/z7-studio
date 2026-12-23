// Entrega das fotos pelo site · as regras de cada tipo (15/12/2026, valores do Adriano):
//   Ensaio: escolhe as incluídas (padrão 30) e cada foto a mais sai R$ 10
//   Kit PR e Kit Completo: todas as fotos grátis · Paspatur: nenhuma incluída, R$ 7 cada · Formatura: todas grátis
//   Fotos avulsas (quem não comprou kit): nenhuma incluída e SEM PREÇO até o admin colocar (0 = manda grátis)
//   Todas: 15 dias no site se não baixar; 3 dias depois de baixar tudo (ou de dizer "Recebi")
// Preço em branco (null) = sem preço: não vende foto a mais; se nada for incluído, não dá para enviar.
// Os padrões mudam em ⚙️ Ajustes (P.entregaSite); na hora de subir, o admin ainda muda em cada entrega.
// incluidas: -1 = todas grátis; 0 = nenhuma (só comprando). preco em reais.
export const TIPOS_ENTREGA = [
  ["ensaio", "📸 Ensaio"],
  ["pr", "🖼️ Kit PR"],
  ["completo", "💠 Kit Completo"],
  ["paspatur", "📒 Paspatur"],
  ["formatura", "🎓 Formatura"],
  ["avulsa", "🛒 Fotos avulsas"]
];
export const ENTREGA_PADRAO = {
  ensaio: { incluidas: 30, preco: 10, dias: 15, depois: 3 },
  pr: { incluidas: -1, preco: 0, dias: 15, depois: 3 },
  completo: { incluidas: -1, preco: 0, dias: 15, depois: 3 },
  paspatur: { incluidas: 0, preco: 7, dias: 15, depois: 3 },
  formatura: { incluidas: -1, preco: 0, dias: 15, depois: 3 },
  avulsa: { incluidas: 0, preco: null, dias: 15, depois: 3 }
};
const inteiro = (v, min, max, padrao) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : padrao;
};
// as regras de um tipo: o padrão do sistema por baixo, o que está nos Ajustes por cima
export function regrasDe(P, tipo) {
  const base = ENTREGA_PADRAO[tipo] || ENTREGA_PADRAO.ensaio;
  const a = ((P && P.entregaSite) || {})[tipo] || {};
  return {
    incluidas:
      a.incluidas === undefined || a.incluidas === "" || a.incluidas === null
        ? base.incluidas
        : inteiro(a.incluidas, -1, 9999, base.incluidas),
    preco: a.preco === undefined ? base.preco : a.preco === null || a.preco === "" ? null : Math.max(0, Number(a.preco) || 0),
    dias: a.dias ? inteiro(a.dias, 1, 120, base.dias) : base.dias,
    depois: a.depois ? inteiro(a.depois, 1, 60, base.depois) : base.depois
  };
}
// o texto curto das regras ("25 incluídas · R$ 10 cada a mais · 15 dias · 3 depois de baixar")
export function textoRegras(r) {
  const reais = v => "R$ " + Number(v).toFixed(2).replace(".", ",").replace(",00", "");
  const inc =
    r.incluidas < 0 ? "Todas grátis" : r.incluidas === 0 ? "Nenhuma incluída" : `${r.incluidas} incluída${r.incluidas > 1 ? "s" : ""}`;
  const extra =
    r.incluidas < 0
      ? ""
      : r.preco === null || r.preco === undefined
        ? " · sem preço"
        : r.preco > 0
          ? ` · ${reais(r.preco)} cada${r.incluidas ? " a mais" : ""}`
          : " · grátis";
  return `${inc}${extra} · ${r.dias} dias no site · ${r.depois} dia${r.depois > 1 ? "s" : ""} depois de baixar`;
}
// pronta para enviar? (nada incluído e sem preço: não dá) · preço 0 = grátis (todas liberadas)
export function conferirRegras(r) {
  if (r.incluidas >= 0 && r.preco === 0) return { ok: true, regras: Object.assign({}, r, { incluidas: -1 }) };
  if (r.incluidas === 0 && (r.preco === null || r.preco === undefined)) return { ok: false, regras: r };
  return { ok: true, regras: r };
}
// para o site: preço em centavos (sem preço = 0: não vende foto a mais)
export const regrasParaSite = r => ({
  incluidas: r.incluidas,
  preco: Math.round((Number(r.preco) || 0) * 100),
  dias: r.dias,
  depois: r.depois
});
// o tipo da entrega pelo kit do aluno do PR (Paspatur, PR ou Completo)
export const tipoPorKit = kit => (kit === "paspatur" ? "paspatur" : kit === "completo" ? "completo" : "pr");
// tem marca d'água nas cópias de ver? (só quando o cliente escolhe ou compra)
export const precisaMarca = r => r.incluidas >= 0;

// ——— ⚙️ Ajustes → 🌐 Entrega das fotos pelo site ———
const mk = (tag, cls, txt) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
};
const br = v => String(v).replace(".", ",");
export function montarRegrasEntrega(box, P, travado) {
  if (!box) return;
  box.innerHTML = "";
  const cab = mk("div", "kit-linha ent-linha kit-cab");
  ["Tipo", "Incluídas", "Extra (R$)", "Dias no site", "Depois de baixar"].forEach(t => cab.append(mk("span", null, t)));
  box.append(cab);
  TIPOS_ENTREGA.forEach(([k, nome]) => {
    const r = regrasDe(P, k);
    const l = mk("div", "kit-linha ent-linha");
    l.dataset.tipo = k;
    const campo = (chave, valor, ph) => {
      const i = mk("input");
      i.inputMode = chave === "preco" ? "decimal" : "numeric";
      i.dataset.campo = chave;
      i.value = valor;
      i.placeholder = ph;
      i.disabled = !!travado;
      i.setAttribute("aria-label", `${nome} · ${chave}`);
      return i;
    };
    l.append(
      mk("b", null, nome),
      campo("incluidas", r.incluidas < 0 ? "" : String(r.incluidas), "todas"),
      campo("preco", r.preco === null || r.preco === undefined ? "" : br(r.preco), "sem preço"),
      campo("dias", String(r.dias), "15"),
      campo("depois", String(r.depois), "3")
    );
    box.append(l);
  });
}
export function lerRegrasEntrega(box) {
  const out = {};
  if (!box) return out;
  box.querySelectorAll(".ent-linha[data-tipo]").forEach(l => {
    const v = c => l.querySelector(`[data-campo="${c}"]`).value.trim();
    const inc = v("incluidas");
    out[l.dataset.tipo] = {
      incluidas: inc === "" ? -1 : inteiro(inc, 0, 9999, -1),
      preco: v("preco") === "" ? null : Math.max(0, Number(v("preco").replace(/\./g, "").replace(",", ".")) || 0),
      dias: inteiro(v("dias") || 15, 1, 120, 15),
      depois: inteiro(v("depois") || 3, 1, 60, 3)
    };
  });
  return out;
}

// (23/12/2026) a etapa do ensaio na Agenda: com as fotos no site ele já está "Pronto" (só falta o cliente baixar);
// quando o cliente baixa tudo, a sincronização grava "Entregue" e o ensaio sai da lista
export function etapaDoEnsaio(x) {
  const e = (x && x.entrega && x.entrega.etapa) || "Ensaio feito";
  return x && x.entregaSite && e !== "Entregue" ? "Pronto" : e;
}
