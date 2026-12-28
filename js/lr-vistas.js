// O antes e depois que já apareceu na tela "Editar no Lightroom" fica guardado na pasta do robô (28/12/2026): se a internet
// cair, a página recarregar ou o trabalho parar, as fotos voltam para a tela e a pessoa ainda pode corrigir ou separar.
import * as R from "./lr-robo.js";

const PASTA = "app-vistas";
const LISTA = "vistas.json";
const CABEM = 60;

// a foto nova entra no fim; as mais antigas saem quando passa do limite, menos as que esperam a pessoa decidir
export function comEsta(lista, nova, espera, limite = CABEM) {
  const l = [...lista.filter(x => x.uuid !== nova.uuid), nova];
  let sobra = l.length - limite;
  return l.filter(x => x.uuid === nova.uuid || espera(x) || sobra-- <= 0);
}

let vez = Promise.resolve(); // uma de cada vez: o lote e a janela de consertar guardam na mesma lista
export function guardarVista(...x) {
  const p = vez.then(() => guardar(...x));
  vez = p.catch(() => {});
  return p;
}
async function guardar(d, pasta, f, imagens, espera, como) {
  const j = await R.lerJson(d, LISTA);
  if (j.pasta !== pasta) await R.limpar(d, PASTA);
  const antes = j.pasta === pasta ? j.lista : [];
  const s = await d.getDirectoryHandle(PASTA, { create: true });
  for (const [i, x] of imagens.entries()) await R.escrever(s, `${f.uuid}.${i}.jpg`, x);
  const lista = comEsta(antes, { uuid: f.uuid, arquivo: f.arquivo, imagens: imagens.length, como }, espera);
  await R.escrever(d, LISTA, JSON.stringify({ pasta, lista }));
  const ficam = new Set(lista.map(x => x.uuid));
  for (const x of antes) if (!ficam.has(x.uuid)) for (let i = 0; i < x.imagens; i++) await R.limpar(s, `${x.uuid}.${i}.jpg`);
}

// anota como cada foto estava quando a imagem foi feita (como: uuid → campos), para saber depois se ela mudou
export function anotarComo(d, como) {
  const p = vez.then(async () => {
    const j = await R.lerJson(d, LISTA);
    (j.lista || []).forEach(x => como.has(x.uuid) && (x.como = como.get(x.uuid)));
    if (j.lista) await R.escrever(d, LISTA, JSON.stringify(j));
  });
  vez = p.catch(() => {});
  return p;
}

// as fotos guardadas desta pasta, da mais antiga para a mais nova: [{ f, imagens, como }]
export async function vistasDe(d, pasta) {
  const j = await R.lerJson(d, LISTA);
  if (j.pasta !== pasta || !j.lista.length) return [];
  const s = await d.getDirectoryHandle(PASTA, { create: true });
  const r = [];
  for (const { imagens, como, ...f } of j.lista) {
    try {
      const l = [];
      for (let i = 0; i < imagens; i++) l.push(await (await s.getFileHandle(`${f.uuid}.${i}.jpg`)).getFile());
      r.push({ f, imagens: l, como });
    } catch (e) {
      if (e.name !== "NotFoundError") throw e;
    }
  }
  return r;
}

// o cartão novo entra em cima; se a foto já está na tela, fica no mesmo lugar. Os mais velhos saem, menos os que esperam a pessoa
export function porNaTela(pares, c) {
  const velho = [...pares.children].find(x => x.dataset.uuid === c.dataset.uuid);
  if (velho) velho.replaceWith(c);
  else pares.prepend(c);
  [...pares.querySelectorAll(".lr-par:not(.espera)")].slice(CABEM).forEach(x => x.remove());
}

// a primeira imagem do cartão desta foto: como ela estava antes
export const primeira = (pares, f) => [...pares.children].find(x => x.dataset.uuid === f.uuid)?.vista.imagens[0];
