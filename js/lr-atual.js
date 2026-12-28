// 🔄 A foto da tela "Editar no Lightroom" igual à do Lightroom (28/12/2026): a pessoa consertou, a imagem do cartão troca
// sozinha e embaixo aparece "Consertada", para ela saber que valeu.
import * as R from "./lr-robo.js";
import { oQueMudou, APRENDE, CAMPOS_CORTE } from "./lr-conta.js";
import { comoEsta, quantasJa } from "./lr-fotos.js";
import { anotarComo } from "./lr-vistas.js";

// como a foto ficou quando o robô gravou, para comparar depois com a do Lightroom. Sem edição do robô: nada a comparar.
export const comoFicou = e =>
  Object.fromEntries(
    [...Object.keys(APRENDE), ...CAMPOS_CORTE, "manchas"].filter(c => c in ((e && e.feito) || {})).map(c => [c, e.feito[c]])
  );

// a imagem do cartão ficou velha? como: a foto quando a imagem foi feita. Os cartões de antes desta novidade não dizem:
// os que têm uma imagem só e já foram olhados são os que a pessoa consertou na janela.
export function ficouVelha({ como, imagens }, f, e) {
  if (!como) return imagens.length === 1 && !!e.olhada;
  const m = oQueMudou(como, comoEsta(f));
  return m.cor || m.corte || m.manchas;
}

// com: { d, pares, prontas, editadas, mostrar, par(f, imagens, como), temErro(e) }
export async function atualizarTela({ d, pares, prontas, editadas, mostrar, par, temErro }) {
  const agora = new Map(prontas.map(f => [f.uuid, f]));
  const cartoes = new Map([...pares.children].filter(c => c.vista && editadas[c.dataset.uuid]).map(c => [c.dataset.uuid, c]));
  const l = [...cartoes]
    .map(([u, c]) => [agora.get(u), c])
    .filter(([f, c]) => f && !temErro(editadas[f.uuid]) && ficouVelha(c.vista, f, editadas[f.uuid]))
    .map(([f]) => f);
  if (l.length) {
    const t = "Trocando a foto na tela pela consertada";
    mostrar(t + "…");
    const novas = await R.exportarAosPoucos(d, l, "app-tela", a => mostrar(quantasJa(t, a, l.length, l), a, l.length));
    for (const f of l) {
      editadas[f.uuid].mexida = true;
      const [antes] = cartoes.get(f.uuid).vista.imagens;
      if (novas.get(f.uuid)) await par(f, [antes, novas.get(f.uuid)], comoEsta(f));
    }
    await R.limpar(d, "app-tela");
    await R.escrever(d, "editadas.json", JSON.stringify(editadas));
  }
  // as outras de antes desta novidade: a partir de agora também dizem como estavam
  const semComo = [...cartoes.values()].filter(c => !c.vista.como && agora.has(c.dataset.uuid) && !l.includes(agora.get(c.dataset.uuid)));
  if (!semComo.length) return;
  semComo.forEach(c => (c.vista.como = comoEsta(agora.get(c.dataset.uuid))));
  await anotarComo(d, new Map(semComo.map(c => [c.dataset.uuid, c.vista.como])));
}
