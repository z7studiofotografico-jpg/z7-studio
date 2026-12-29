// 🕒 As fotos na ordem em que foram tiradas (29/12/2026, pedido do Adriano: "foi feita uma sequência de fotos, não colocar
// embaralhada"). Dentro da pasta de cada um, o número segue a hora gravada na foto. A da ficha continua na frente, e a
// cópia da foto em grupo entra no meio, no lugar da hora dela: "ANA (7) - grupo.jpg".
import { horaDaFoto } from "./hora-da-foto.js";
import { codigoDaPasta } from "./fotos-no-pc.js";
import { ehCopia } from "./quem-esta.js";
import { natural } from "./fichas-separar.js";
import { pastaDeFora } from "./separar-alunos.js";
import { semCadastro } from "./so-separar.js";

const FOTO = /\.(jpe?g|png)$/i;
// arte pronta que mora na pasta do aluno não é foto do ensaio
const ARTE = /-\s*(certificado|diploma|calend[aá]rio|folha|kit|quadro|a3)[^-]*$/i;
const PROF = /^professor(es|as)?$/i;
const PASSAGEM = / ~[a-z0-9]+$/; // nome de passagem: se faltar luz no meio, a próxima vez reconhece e termina
const partir = nome => {
  const [, base, ext] = nome.match(/^(.*?)(\.[^.]+)$/);
  return [base.replace(PASSAGEM, ""), ext];
};

// fotos: [{ nome, hora }]; fichas: quantas da frente são da ficha; travada: a pasta de aluno do cadastro, em que o número
// da foto já pode estar na prévia da família: só as cópias mudam → Map(nome → nome novo), só os que mudam (puro)
export function planoDaOrdem(pasta, fotos, { fichas = 0, travada = false } = {}) {
  const l = fotos
    .filter(f => FOTO.test(f.nome) && !ARTE.test(partir(f.nome)[0]))
    .map(f => {
      const [base, ext] = partir(f.nome);
      const grupo = ehCopia(base + ext);
      const n = Number((base.match(/\((\d+)\)/) || [])[1]) || 0;
      return { ...f, base, ext, grupo, naFrente: !grupo && n > 0 && n <= fichas && base === `${pasta} (${n})` ? n : 0 };
    })
    .filter(f => !travada || f.grupo);
  l.sort(
    (a, b) =>
      (b.naFrente > 0) - (a.naFrente > 0) ||
      a.naFrente - b.naFrente ||
      !a.hora - !b.hora ||
      (a.hora || 0) - (b.hora || 0) ||
      natural(a.base, b.base)
  );
  const troca = new Map();
  l.forEach((f, i) => {
    const novo = (travada ? `${pasta} - grupo (${i + 1})` : `${pasta} (${i + 1})${f.grupo ? " - grupo" : ""}`) + f.ext;
    if (novo !== f.nome) troca.set(f.nome, novo);
  });
  return troca;
}

// quantas fotos da ficha cada pasta tem na frente (só quem foi separado pela ficha)
async function fichasPorPasta() {
  const m = new Map();
  try {
    const { FS } = semCadastro({});
    for (const d of (await FS.getDocs(FS.collection(null, "pastasFotos"))).docs) {
      const x = d.data();
      if (x.pasta && x.ficha) m.set(x.pasta, new Set([x.ficha, ...(x.fichas || [])]).size);
    }
  } catch (e) {
    console.warn("[Z7] ordem", e);
  }
  return m;
}

// as pastas das pessoas: as da própria pasta ou, se ela tiver uma EDITADA com pessoas, só as de lá. Pasta em que nenhuma
// foto tem o nome dela não é de pessoa ("Cartão 1", "EXCLUIR").
// SEM ID é aluno que ainda não foi identificado: vale como aluno (regra do Adriano, 29/12/2026)
export async function pastasDasPessoas(raiz) {
  const l = [];
  for await (const [nome, h] of raiz.entries()) {
    if (h.kind !== "directory" || nome.startsWith("_")) continue;
    if (/^editada/i.test(nome)) {
      const dela = await pastasDasPessoas(h);
      if (dela.length) return dela;
    } else if (PROF.test(nome) || codigoDaPasta(nome) || !pastaDeFora(nome)) {
      const fotos = [];
      for await (const [n, f] of h.entries()) if (f.kind === "file" && FOTO.test(n)) fotos.push({ nome: n, h: f });
      if (fotos.some(f => partir(f.nome)[0].startsWith(nome + " "))) l.push({ nome, h, fotos });
    }
  }
  return l.sort((a, b) => natural(a.nome, b.nome));
}
// o que está fora de ordem → [{ nome, h, troca }]
export async function foraDeOrdem(raiz, andar = () => {}, segue = () => true) {
  const pastas = await pastasDasPessoas(raiz);
  const fichas = await fichasPorPasta();
  const sai = [];
  for (const [i, p] of pastas.entries()) {
    if (!segue()) return [];
    andar(`Vendo a hora das fotos: ${p.nome}`, i, pastas.length);
    for (const f of p.fotos) f.hora = await f.h.getFile().then(horaDaFoto, () => 0);
    const troca = planoDaOrdem(p.nome, p.fotos, { fichas: fichas.get(p.nome), travada: !!codigoDaPasta(p.nome) });
    if (troca.size) sai.push({ ...p, troca });
  }
  return sai;
}

async function renomear(dir, de, para) {
  const h = await dir.getFileHandle(de);
  // nunca escreve por cima de outra foto
  if (await dir.getFileHandle(para).catch(() => null)) throw new Error(`já existe ${para}`);
  if (typeof h.move === "function")
    try {
      return await h.move(para);
    } catch (_) {
      /* sem "renomear" neste navegador: copia e apaga */
    }
  const file = await h.getFile();
  const novo = await dir.getFileHandle(para, { create: true });
  const w = await novo.createWritable();
  await w.write(file);
  await w.close();
  if ((await novo.getFile()).size !== file.size) throw new Error(`${de} não foi copiada inteira`);
  await dir.removeEntry(de);
}
// o que a pessoa respondeu nas fotos em grupo fica guardado pelo nome e pelo peso da foto: acompanha a mudança
export function levarRespostas(mudou) {
  try {
    const l = JSON.parse(localStorage.getItem("z7-fotos-grupo") || "{}");
    const novas = mudou.filter(([de]) => l[de]).map(([de, para]) => [para, l[de]]);
    if (!novas.length) return;
    mudou.forEach(([de]) => delete l[de]);
    localStorage.setItem("z7-fotos-grupo", JSON.stringify({ ...l, ...Object.fromEntries(novas) }));
  } catch (e) {
    console.warn("[Z7] fotos em grupo", e);
  }
}
// troca os nomes em duas voltas, para um número não bater no outro. Devolve as pastas que não deram certo
export async function porNaOrdem(lista, andar = () => {}, segue = () => true) {
  const total = lista.reduce((t, p) => t + p.troca.size, 0);
  const vez = ` ~${Date.now().toString(36)}`;
  const erros = [];
  let n = 0;
  // cada foto troca de nome duas vezes
  const anda = p => andar(`Pondo na ordem: ${Math.floor(n / 2) + 1} de ${total} · ${p.nome}`, n++ / 2, total);
  for (const p of lista) {
    if (!segue()) break;
    const mudou = [];
    try {
      const passagem = [];
      for (const [de, para] of p.troca) {
        const [base, ext] = partir(para);
        const meio = base + vez + ext;
        anda(p);
        await renomear(p.h, de, meio);
        passagem.push([de, meio, para]);
      }
      for (const [de, meio, para] of passagem) {
        anda(p);
        await renomear(p.h, meio, para);
        const { size } = await (await p.h.getFileHandle(para)).getFile();
        mudou.push([`${de}|${size}`, `${para}|${size}`]);
      }
    } catch (e) {
      console.warn("[Z7] ordem", p.nome, e);
      erros.push(p.nome);
    }
    levarRespostas(mudou);
  }
  return erros;
}
