// 🔄 A foto da tela "Editar no Lightroom" igual à do Lightroom (28/12/2026): a pessoa consertou, a imagem do cartão troca
// sozinha e embaixo aparece "Consertada", para ela saber que valeu.
import * as R from "./lr-robo.js";
import { oQueMudou, APRENDE, CAMPOS_CORTE } from "./lr-conta.js";
import { comoEsta, quantasJa } from "./lr-fotos.js";
import { anotarComo } from "./lr-vistas.js";
import { porOrdem } from "./lr-cartao.js";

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
async function atualizarTela({ d, pares, prontas, editadas, mostrar, par, temErro }) {
  const agora = new Map(prontas.map(f => [f.uuid, f]));
  const cartoes = new Map([...pares.children].filter(c => c.vista && editadas[c.dataset.uuid]).map(c => [c.dataset.uuid, c]));
  const l = [...cartoes]
    .map(([u, c]) => [agora.get(u), c])
    .filter(([f, c]) => f && !temErro(editadas[f.uuid]) && ficouVelha(c.vista, f, editadas[f.uuid]))
    .map(([f]) => f)
    .reverse(); // a de cima por último: é a mais recente, e a lista guardada segue esta ordem
  if (l.length) {
    const t = "Trocando a foto na tela pela consertada";
    mostrar(t + "…");
    const novas = await R.exportarAosPoucos(d, l, "app-tela", a => mostrar(quantasJa(t, a, l.length, l), a, l.length));
    for (const f of l) {
      editadas[f.uuid].mexida = Date.now();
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

// a ordem dos cartões: em cima as que faltam olhar, com a mais recente primeiro; embaixo as consertadas, a última em cima.
// mexida é a hora do conserto; as de antes desta novidade não têm a hora e seguem a ordem do nome
export function emOrdem(cartoes, editadas) {
  const hora = c => Number((editadas[c.dataset.uuid] || {}).mexida || 0);
  const consertadas = cartoes.filter(hora);
  consertadas.sort((a, b) => hora(b) - hora(a) || b.nome.localeCompare(a.nome, "pt-BR", { numeric: true }));
  return [...cartoes.filter(c => !hora(c)), ...consertadas];
}

// Fotos salvas por uma versão antiga não têm a anotação, e a tela pedia para salvar tudo de novo: olha na pasta EDITADA quais já estão lá.
export const semAnotacao = (prontas, editadas) => prontas.filter(f => !editadas[f.uuid].salva && !editadas[f.uuid].alta);
async function conferirSalvas({ d, prontas, editadas, mostrar }) {
  const l = semAnotacao(prontas, editadas);
  if (!l.length) return;
  const t = "Vendo quais já estão salvas";
  mostrar(t + "…");
  await R.escrever(d, "app-editada.txt", l.map(f => f.uuid).join("\n") + "\n");
  await R.pedir(d, [["FALTAM", "app-editada.txt", "app-faltam.txt"]], (a, b) => mostrar(b ? quantasJa(t, a, b, l) : t + "…", a, b));
  const faltam = new Set(((await R.ler(d, "app-faltam.txt")) || "").split(/\r?\n/).filter(Boolean));
  const ja = l.filter(f => !faltam.has(f.uuid));
  ja.forEach(f => (editadas[f.uuid].salva = true));
  if (ja.length) await R.escrever(d, "editadas.json", JSON.stringify(editadas));
}

// depois de ler a pasta: as imagens e a anotação de quem já foi salva ficam iguais ao que está no computador
let conferida = ""; // a pasta em que já olhou quais estão salvas: uma vez basta
export async function telaEmDia(com) {
  await atualizarTela(com);
  if (conferida !== com.pasta) await conferirSalvas(com);
  conferida = com.pasta;
}
export function arrumar(pares, editadas) {
  porOrdem(pares, emOrdem([...pares.children], editadas));
  [...pares.children].forEach(c => c.pintarNota());
}
