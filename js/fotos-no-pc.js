// 📁 As fotos do aluno na pasta do computador (23/12/2026, pedido do Adriano): a janela de montar a folha acha a pasta
// pelo código do aluno e traz todas as fotos, menos a da ficha. A pasta dos colégios é escolhida uma vez só e fica
// guardada neste navegador. Só lê: nada é mudado nem apagado.
import * as U from "./util.js";
import { lerCodigo } from "./aluno-id.js";
import { guardarPasta, lerPasta, natural } from "./fichas-separar.js";
import { alunoDaFoto } from "./diploma-abrir.js";
import { acharPapel, ordemFicha } from "./fichas.js";

const CHAVE = "impressao|raizes";
const FOTO = /\.jpe?g$/i;
// arte pronta que mora na pasta do aluno ("… - CERTIFICADO.jpg") não é foto dele
const ARTE = /-\s*(certificado|diploma|calend[aá]rio|folha|kit|quadro|a3)[^-]*\.jpe?g$/i;
const PULA = /(pr[eé]vias?\b|- c[oó]pia|^psd$|^thumbs)/i;

// "26 -CEJC- 10 - TAINA SILVA" → { aa: 26, sigla: "CEJC", n: 10 } (null = não é pasta de aluno)
export function codigoDaPasta(nome) {
  const m = U.chave(nome).match(/^(\d{2})?\s*-?\s*([A-Z][A-Z0-9. ]*?)\s*-\s*(\d{1,4})\s*-/);
  return m ? { aa: m[1] ? Number(m[1]) : null, sigla: m[2].replace(/[^A-Z0-9]/g, ""), n: Number(m[3]) } : null;
}
const letras = t => U.chave(t).replace(/[^A-Z0-9]+/g, " ");
// a pasta é deste aluno? Pelo código e pelo primeiro nome juntos (nunca só pelo número); sem código, pelo nome
export function ehDoAluno(pasta, aluno) {
  const c = lerCodigo(aluno.codigo || ""),
    p = codigoDaPasta(pasta);
  const primeiro = letras(aluno.nome).trim().split(" ")[0];
  if (c && p) {
    const mesmo = c.sigla === p.sigla && c.n === p.n && (c.aa == null || p.aa == null || c.aa === p.aa);
    return mesmo && (!primeiro || ` ${letras(pasta)} `.includes(` ${primeiro} `));
  }
  return !!alunoDaFoto(pasta, [{ codigo: aluno.codigo, nome: aluno.nome }]);
}
// quais fotos vêm: só JPG, sem a arte pronta; a da EDITADA vale no lugar da original de mesmo nome (puro)
export function fotosBoas(originais, editadas = []) {
  const base = n => n.replace(/\.[^.]+$/, "").toLowerCase();
  const m = new Map();
  [...originais, ...editadas].filter(h => FOTO.test(h.name) && !ARTE.test(h.name)).forEach(h => m.set(base(h.name), h));
  return [...m.values()].sort((a, b) => natural(a.name, b.name));
}
// a ficha é sempre a "(1)" da pasta (é assim que o app e o Adriano numeram)
export const fichaPeloNome = nomes => nomes.find(n => /\(1\)\s*\.jpe?g$/i.test(n)) || "";

async function temPapel(file) {
  const b = await createImageBitmap(file, { resizeWidth: 200, resizeQuality: "medium" });
  const c = document.createElement("canvas");
  c.width = b.width;
  c.height = b.height;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(b, 0, 0);
  b.close();
  return !!acharPapel(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
}
async function acharFicha(hs) {
  const nome = fichaPeloNome(hs.map(h => h.name));
  if (nome) return nome;
  for (const i of ordemFicha(hs.map(h => h.name)).slice(0, 3))
    if (await temPapel(await hs[i].getFile()).catch(() => false)) return hs[i].name;
  return "";
}

async function procurar(dir, aluno, fundo = 4) {
  const achadas = [],
    dentro = [];
  for await (const h of dir.values()) {
    if (h.kind !== "directory" || PULA.test(h.name)) continue;
    if (ehDoAluno(h.name, aluno)) achadas.push(h);
    else if (!codigoDaPasta(h.name) && fundo > 1) dentro.push(h);
  }
  if (achadas.length) return achadas;
  return (await Promise.all(dentro.map(d => procurar(d, aluno, fundo - 1).catch(() => [])))).flat();
}
async function podeLer(h, pedir) {
  const o = { mode: "read" };
  if (!h.queryPermission || (await h.queryPermission(o)) === "granted") return true;
  return pedir && (await h.requestPermission(o).catch(() => "")) === "granted";
}

export const temComoLer = () => !!window.showDirectoryPicker;
// { pasta, fotos: [File], ficha: File | null } ou { falta: "raiz" | "permissao" | "pasta" }
export async function fotosDaPasta(aluno, { pedir = false, nova = null } = {}) {
  const raizes = (await lerPasta(CHAVE)) || [];
  const lista = nova ? [nova] : raizes;
  if (!lista.length) return { falta: "raiz" };
  let trancada = false;
  for (const r of lista) {
    if (!(await podeLer(r, pedir))) {
      trancada = true;
      continue;
    }
    // escolheu direto a pasta do aluno: vale; mas ela não fica guardada como a pasta dos colégios
    const direto = codigoDaPasta(r.name) || ehDoAluno(r.name, aluno);
    const achadas = direto ? [r] : await procurar(r, aluno).catch(() => []);
    if (nova && !direto) {
      const novas = [];
      for (const x of raizes) if (!(x.isSameEntry && (await x.isSameEntry(nova)))) novas.push(x);
      await guardarPasta(CHAVE, [nova, ...novas].slice(0, 5));
    }
    if (achadas.length !== 1) continue;
    const originais = [],
      editadas = [];
    for await (const h of achadas[0].values()) {
      if (h.kind === "file") originais.push(h);
      else if (/^EDITADA( LR)?$/i.test(h.name)) for await (const e of h.values()) if (e.kind === "file") editadas.push(e);
    }
    const hs = fotosBoas(originais, editadas);
    if (!hs.length) continue;
    const ficha = await acharFicha(hs);
    const fotos = await Promise.all(hs.filter(h => h.name !== ficha).map(h => h.getFile()));
    const f = hs.find(h => h.name === ficha);
    return { pasta: achadas[0].name, fotos, ficha: f ? await f.getFile() : null };
  }
  return { falta: trancada ? "permissao" : "pasta" };
}
