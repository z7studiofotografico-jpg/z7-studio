// ⚙️ Ajustes → PR · Kits (15/12/2026): a tabela única dos 3 kits (Paspatur, Kit PR e Kit Completo), para todos os
// colégios. Cada linha: Pix, cartão (total, já com a taxa do link), parcelas sem juros e frete grátis pelos Correios.
// Campo em branco = o valor padrão (kits.js). Mostra ao lado como fica a parcela ("3x de R$ 99,90").
import { KITS, KITS_PADRAO, NOME_KIT, ICONE_KIT, parcelaTxt } from "./kits.js";

const mk = (tag, cls, txt) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
};
const br = v => (v ? String(v).replace(".", ",") : "");
const num = v => {
  const n = Number(
    String(v || "")
      .replace(/\./g, "")
      .replace(",", ".")
  );
  return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
};

export function montarKits(box, P, travado) {
  if (!box) return;
  box.innerHTML = "";
  const aj = (P && P.kits) || {};
  const cab = mk("div", "kit-linha kit-cab");
  ["Kit", "Pix (R$)", "Cartão (R$)", "Parcelas", "Frete grátis"].forEach(t => cab.append(mk("span", null, t)));
  box.append(cab);
  KITS.forEach(k => {
    const d = KITS_PADRAO[k],
      a = aj[k] || {};
    const linha = mk("div", "kit-linha");
    linha.dataset.kit = k;
    const nome = mk("b", null, `${ICONE_KIT[k]} ${NOME_KIT[k]}`);
    const campo = (chave, ph, modo) => {
      const i = mk("input");
      i.inputMode = modo;
      i.placeholder = ph;
      i.value = br(a[chave]);
      i.dataset.campo = chave;
      i.disabled = !!travado;
      i.setAttribute("aria-label", `${NOME_KIT[k]} · ${chave}`);
      return i;
    };
    const pix = campo("pix", br(d.pix), "decimal");
    const cartao = campo("cartao", br(d.cartao), "decimal");
    const parc = campo("parcelas", String(d.parcelas), "numeric");
    const frete = mk("input");
    frete.type = "checkbox";
    frete.dataset.campo = "freteGratis";
    frete.checked = typeof a.freteGratis === "boolean" ? a.freteGratis : d.freteGratis;
    frete.disabled = !!travado;
    frete.setAttribute("aria-label", `${NOME_KIT[k]} · frete grátis`);
    const fl = mk("label", "kit-frete");
    fl.append(frete, mk("span", null, "Correios RJ"));
    const ver = mk("small", "kit-parcela");
    const atualizar = () => {
      const t = { [k]: { pix: num(pix.value), cartao: num(cartao.value), parcelas: num(parc.value) } };
      ver.textContent = "Cartão: " + parcelaTxt({ kits: t }, k);
    };
    [pix, cartao, parc].forEach(i => i.addEventListener("input", atualizar));
    atualizar();
    linha.append(nome, pix, cartao, parc, fl, ver);
    box.append(linha);
  });
}

// { paspatur: { pix, cartao, parcelas, freteGratis }, … } (em branco = 0, que usa o padrão)
export function lerKits(box) {
  const out = {};
  if (!box) return out;
  box.querySelectorAll(".kit-linha[data-kit]").forEach(l => {
    const v = c => l.querySelector(`[data-campo="${c}"]`);
    out[l.dataset.kit] = {
      pix: num(v("pix").value),
      cartao: num(v("cartao").value),
      parcelas: Math.min(12, Math.round(num(v("parcelas").value))),
      freteGratis: !!v("freteGratis").checked
    };
  });
  return out;
}
