// 🎓 O robô aprende com as fotos que a pessoa corrigiu no Lightroom: compara com o que ele tinha feito, guarda o jeito
// (editadas muda junto, para a mesma correção não contar duas vezes) e devolve o que dizer.
import { el } from "./ui.js";
import * as U from "./util.js";
import { alturaDoCorte, aprender, oQueMudou, APRENDE, APRENDE_CORTE, CAMPOS_CORTE } from "./lr-conta.js";
import { comoEsta, num, plural } from "./lr-fotos.js";

const DIZER = {
  Exposure2012: ["mais escuro", "mais claro"],
  Highlights2012: ["menos brilho no claro", "mais brilho no claro"],
  Contrast2012: ["menos contraste", "mais contraste"],
  Clarity2012: ["mais suave", "mais marcado"],
  Texture: ["pele mais lisa", "mais textura"],
  Vibrance: ["cor mais calma", "cor mais viva"],
  IncrementalTemperature: ["mais frio", "mais quente"],
  SaturationAdjustmentOrange: ["menos laranja", "mais laranja"],
  Sharpness: ["menos nitidez", "mais nitidez"],
  CorteY: ["corte um pouco mais para cima", "corte um pouco mais para baixo"]
};

export function aprenderCom(prontas, editadas, guardado) {
  const l = prontas.filter(f => (editadas[f.uuid] || {}).feito);
  const conta = { corte: 0, cor: 0, manchas: 0 };
  const mexidas = new Set();
  const pares = l.map(f => {
    const feito = editadas[f.uuid].feito;
    const agora = comoEsta(f);
    const m = oQueMudou(feito, agora);
    Object.keys(conta).forEach(k => m[k] && (conta[k]++, mexidas.add(f.uuid)));
    const y = o => ({ ...o, CorteY: alturaDoCorte(o, f.orientation) });
    return "CropLeft" in feito && alturaDoCorte(feito, f.orientation) !== undefined
      ? { feito: y(feito), agora: y(agora) }
      : { feito, agora };
  });
  if (!mexidas.size) return { texto: "Não achei nenhuma foto corrigida. Corrija no Lightroom e toque aqui de novo." };
  const cor = aprender(pares, guardado);
  const corte = aprender(pares, cor.novo, APRENDE_CORTE);
  const mudou = [...cor.mudou, ...corte.mudou];
  const novo = corte.novo;
  if (mudou.length) {
    // o que ele já aprendeu não conta duas vezes
    const usados = [...(cor.mudou.length ? Object.keys(APRENDE) : []), ...(corte.mudou.length ? CAMPOS_CORTE : [])];
    for (const f of l) {
      const e = editadas[f.uuid];
      if (!e.alta) e.alta = { ...e.feito };
      for (const c of usados) if (c in e.feito) e.feito[c] = num(f[c]);
    }
  }
  const partes = [
    conta.corte && `${conta.corte} no corte`,
    conta.cor && `${conta.cor} na cor`,
    conta.manchas && `${conta.manchas} com espinha ou mancha tirada`
  ].filter(Boolean);
  const texto =
    `Achei ${plural(mexidas.size, "foto corrigida", "fotos corrigidas")}: ${partes.join(", ")}. ` +
    (mudou.length
      ? `Aprendi: ${mudou.map(c => DIZER[c][novo[c] > (guardado[c] || 0) ? 1 : 0]).join(", ")}. Vale para as próximas.`
      : "Para ele aprender, corrija pelo menos 3 fotos para o mesmo lado.") +
    (conta.manchas ? " Espinha ele não tira sozinho, mas guarda as que você tirou." : "");
  return { texto, novo: mudou.length ? novo : null };
}

// o quadro "Ensinar o robô" da tela
export function caixaDeEnsinar(ensinar) {
  const no = el("div", "lr-ensinar");
  const resp = el("p");
  resp.setAttribute("role", "status");
  const botao = U.mkBtn("Aprender com as minhas correções", "", ensinar);
  no.append(
    el("b", "", "🎓 Ensinar o robô"),
    el(
      "p",
      "",
      "No Lightroom, corrija a cor ou o corte de pelo menos 3 fotos que ele já editou e toque aqui. Ele compara e usa o seu jeito nas próximas."
    ),
    botao,
    resp
  );
  return { no, resp, botao };
}
