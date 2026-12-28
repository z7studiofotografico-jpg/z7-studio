// 🎓 O robô aprende com as fotos que a pessoa corrigiu no Lightroom: compara com o que ele tinha feito, guarda o jeito
// (editadas muda junto, para a mesma correção não contar duas vezes) e devolve o que dizer.
import { el } from "./ui.js";
import * as U from "./util.js";
import * as R from "./lr-robo.js";
import { jeitoNovo, jeitoDoCorte, semRepetir } from "./lr-erros.js";
import { alturaDoCorte, quantoFechou, aprender, oQueMudou, APRENDE, APRENDE_CORTE, CAMPOS_CORTE } from "./lr-conta.js";
import { comoEsta, num, plural } from "./lr-fotos.js";
import { caixaPorNumero } from "./lr-numero.js";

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
  Shadows2012: ["sombra mais escura", "sombra mais clara"],
  Whites2012: ["branco menos forte", "branco mais forte"],
  Blacks2012: ["preto mais fundo", "preto mais leve"],
  RostoLuz: ["rosto mais escuro", "rosto mais claro"],
  CorteY: ["corte um pouco mais para cima", "corte um pouco mais para baixo"],
  CorteFecha: ["corte mais aberto", "corte mais fechado"]
};

const dizer = (novo, antes) =>
  Object.keys(novo)
    .filter(c => novo[c] !== (antes[c] || 0))
    .map(c => DIZER[c][novo[c] > (antes[c] || 0) ? 1 : 0])
    .join(", ");
// antes: o que ele sabia quando editou as fotos que ainda não dizem isso (ver semRepetir)
const guardarJeito = (d, a, novo) =>
  R.escrever(d, "aprendido.json", JSON.stringify({ dia: U.todayStr(), ajustes: novo, antes: a.antes || a.ajustes || {} }));

// o que a pessoa fez igual em 3 fotos na janela "Consertar a foto". Tira do guardado o que já aprendeu e devolve o que dizer.
export async function aprenderDaJanela(d, guardado) {
  const a = await R.lerJson(d, "aprendido.json");
  const luz = jeitoNovo(guardado.geral, a.ajustes || {});
  const fecha = jeitoDoCorte(guardado.corte, luz || a.ajustes || {});
  const novo = fecha || luz;
  if (!novo) return "";
  await guardarJeito(d, a, novo);
  if (luz) delete guardado.geral;
  if (fecha) delete guardado.corte;
  return dizer(novo, a.ajustes || {});
}

export function aprenderCom(prontas, editadas, guardado, antes = guardado) {
  const l = prontas.filter(f => (editadas[f.uuid] || {}).feito);
  const conta = { corte: 0, cor: 0, manchas: 0 };
  const mexidas = new Set();
  const pares = l.map(f => {
    const feito = editadas[f.uuid].feito;
    const agora = comoEsta(f);
    const m = oQueMudou(feito, agora);
    Object.keys(conta).forEach(k => m[k] && (conta[k]++, mexidas.add(f.uuid)));
    const y = o => ({ ...o, CorteY: alturaDoCorte(o, f.orientation) });
    const par =
      "CropLeft" in feito && alturaDoCorte(feito, f.orientation) !== undefined ? { feito: y(feito), agora: y(agora) } : { feito, agora };
    const fechou = quantoFechou(feito, agora);
    if (fechou !== undefined)
      [par.feito, par.agora] = [
        { ...par.feito, CorteFecha: 0 },
        { ...par.agora, CorteFecha: fechou }
      ];
    // editada antes de ele aprender: o que ele já sabe não conta de novo
    const muda = Object.fromEntries(
      Object.keys(par.agora)
        .filter(c => c in par.feito)
        .map(c => [c, par.agora[c] - par.feito[c]])
    );
    const so = semRepetir(muda, editadas[f.uuid].sabendo || antes, guardado);
    return { feito: par.feito, agora: { ...par.agora, ...Object.fromEntries(Object.keys(so).map(c => [c, par.feito[c] + so[c]])) } };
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
  return { texto, achou: true, novo: mudou.length ? novo : null };
}

// aprende com o que foi corrigido no Lightroom e na janela, guarda na pasta do robô e devolve { texto, aprendeu }
export async function aprenderEGuardar(d, prontas, editadas) {
  const guardado = await R.lerJson(d, "consertos.json");
  const janela = await aprenderDaJanela(d, guardado);
  if (janela) await R.escrever(d, "consertos.json", JSON.stringify(guardado));
  const a = await R.lerJson(d, "aprendido.json");
  const r = aprenderCom(prontas, editadas, a.ajustes || {}, a.antes || a.ajustes || {});
  if (r.novo) {
    await guardarJeito(d, a, r.novo);
    await R.escrever(d, "editadas.json", JSON.stringify(editadas));
  }
  const n = prontas.filter(f => (editadas[f.uuid] || {}).mexida).length;
  const daJanela = janela
    ? `Aprendi com as fotos que você consertou: ${janela}. Vale para as próximas.`
    : n
      ? `${plural(n, "foto consertada", "fotos consertadas")} por você. Ele aprende com cada uma, sem precisar deste botão.`
      : "";
  return { texto: [daJanela, (r.achou || !daJanela) && r.texto].filter(Boolean).join(" "), aprendeu: !!(janela || r.novo) };
}

// os quadros "Ensinar o robô" e, embaixo dele, "Consertar pelo número" (com: ver lr-numero.js)
export function caixaDeEnsinar(ensinar, com) {
  const no = el("div");
  const quadro = el("div", "lr-ensinar");
  const resp = el("p");
  resp.setAttribute("role", "status");
  const botao = U.mkBtn("Aprender com as minhas correções", "", ensinar);
  quadro.append(
    el("b", "", "🎓 Ensinar o robô"),
    el("p", "", "Ele aprende sozinho com as fotos que você conserta. Toque aqui para ele olhar agora o que você corrigiu no Lightroom."),
    botao,
    resp
  );
  no.append(quadro, caixaPorNumero(com));
  return { no, resp, botao };
}
