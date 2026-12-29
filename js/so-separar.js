// ✂️ Só separar as fotos (28/12/2026, pedido do Adriano): um trabalho de edição e separação para alguém de fora, sem
// cadastrar colégio nem aluno. As telas são as mesmas do passo 2; o que muda é onde elas anotam o que falta: em vez do
// banco do app, uma gaveta neste computador, com os mesmos comandos. Nada daqui vai para o cadastro.
import * as U from "./util.js";
import { COLECAO, guardarPastaPendente } from "./fichas-separar.js";

export const AVULSO = "avulsos";
const BANCO = "z7-so-separar";

function pedir(modo, f) {
  return new Promise((ok, ruim) => {
    const r = indexedDB.open(BANCO, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("d");
    r.onerror = () => ruim(r.error);
    r.onsuccess = () => {
      const t = r.result.transaction("d", modo);
      const q = f(t.objectStore("d"));
      t.oncomplete = () => (r.result.close(), ok(q && q.result));
      t.onerror = t.onabort = () => (r.result.close(), ruim(t.error));
    };
  });
}
// só a parte pedida: as fichas têm as fotos dentro, e ler todas a cada nome deixava o botão lento
const tudo = async col => {
  const so = IDBKeyRange.bound(col + "/", col + "/\uffff");
  const [chaves, valores] = await Promise.all([pedir("readonly", s => s.getAllKeys(so)), pedir("readonly", s => s.getAll(so))]);
  return chaves.map((k, i) => [k, valores[i]]);
};
const doc = (_, col, id) => ({ col, id, chave: `${col}/${id}` });
const foto = (ref, x) => ({ id: ref.id, ref, exists: () => x !== undefined, data: () => x });
const FS = {
  doc,
  collection: (_, col) => ({ col, onde: [] }),
  where: (campo, _, valor) => [campo, valor],
  query: (c, ...onde) => ({ col: c.col, onde: [...c.onde, ...onde] }),
  getDoc: async ref => foto(ref, await pedir("readonly", s => s.get(ref.chave))),
  getDocs: async ({ col, onde }) => {
    const l = (await tudo(col)).filter(([, x]) => onde.every(([c, v]) => x[c] === v));
    return { docs: l.map(([k, x]) => foto(doc(null, col, k.slice(col.length + 1)), x)) };
  },
  setDoc: (ref, x) => pedir("readwrite", s => s.put(x, ref.chave)),
  deleteDoc: ref => pedir("readwrite", s => s.delete(ref.chave)),
  updateDoc: async (ref, x) => {
    const antes = await pedir("readonly", s => s.get(ref.chave));
    if (!antes) throw new Error("Não achei o que estava guardado deste trabalho.");
    await pedir("readwrite", s => s.put({ ...antes, ...x }, ref.chave));
  }
};
// o mesmo C das outras telas, com a gaveta deste computador no lugar do banco do app
export const semCadastro = C => Object.assign(Object.create(C), { FS, db: null });

// a pessoa ganha um nome e uma pasta, e mais nada. achado: o mesmo nome, já separado antes neste trabalho
export async function anotarPessoa(C, { f, nome, achado }) {
  const p = achado || {
    id: `${f.id}-${Date.now().toString(36)}`,
    nome: nome.toUpperCase(),
    nomeBusca: U.chave(nome),
    escola: f.escola,
    ano: f.ano
  };
  if (!achado) await FS.setDoc(doc(null, AVULSO, p.id), p);
  await guardarPastaPendente(C, f, p);
  // fica guardada até a pasta ser criada, para o "Voltar" poder corrigir o nome
  Object.assign(f, { status: "confirmada", nomeFinal: p.nome });
  await FS.setDoc(doc(null, "fichas", f.id), f);
  return { codigo: "", novo: !achado, aluno: p };
}

// Voltar para uma pessoa que já tinha nome: tira as fotos dela da pasta a criar. Devolve false se a pasta já foi criada.
export async function desfazerNome(f, fila) {
  const ref = doc(null, COLECAO, f.pastaId);
  const x = (await FS.getDoc(ref)).data();
  if (!x || x.status !== "a criar") return false;
  const sem = l => (l || []).filter(n => !f.fotos.includes(n));
  const fotos = sem(x.fotos);
  await FS.deleteDoc(ref);
  // as de outra pessoa que foi junta com esta continuam, em outro lugar: o desta vai ser usado de novo
  if (fotos.length) {
    const novo = `${f.id}-${Date.now().toString(36)}`;
    await FS.setDoc(doc(null, COLECAO, novo), { ...x, fotos, fichas: sem(x.fichas), ficha: sem([x.ficha])[0] || "" });
    for (const o of fila.filter(q => q !== f && q.pastaId === f.pastaId)) {
      o.pastaId = novo;
      await FS.setDoc(doc(null, "fichas", o.id), o);
    }
  }
  // o nome só sai se mais ninguém está usando
  const usa = await FS.getDocs({ col: COLECAO, onde: [["alunoId", x.alunoId]] });
  if (!usa.docs.length) await FS.deleteDoc(doc(null, AVULSO, x.alunoId));
  Object.assign(f, { status: "nova", lido: { nome: x.nome }, pastaId: "" });
  await FS.setDoc(doc(null, "fichas", f.id), f);
  return true;
}
// quem já tem nome e ainda não tem pasta, e quem foi tirado da lista: o "Voltar" chega neles. Quem já tem pasta sai da gaveta
// a pasta desta pessoa ainda não foi criada: dá para mudar o nome
export async function semPasta(f) {
  const x = (await FS.getDoc(doc(null, COLECAO, f.pastaId))).data();
  return !!x && x.status === "a criar";
}
export async function jaVistas(g) {
  const { docs } = await FS.getDocs({
    col: "fichas",
    onde: [["escola", g.escola]]
  });
  const l = [];
  for (const d of docs) {
    if (d.data().status === "descartada") l.push({ ...d.data(), id: d.id });
    if (d.data().status !== "confirmada") continue;
    const p = (await FS.getDoc(doc(null, COLECAO, d.data().pastaId))).data();
    if (p && p.status === "a criar") l.push({ ...d.data(), id: d.id });
    else await FS.deleteDoc(d.ref);
  }
  // os nomes dados antes de existir o "Voltar" só têm a pasta a criar
  const tem = new Set([...l.map(x => x.pastaId), ...g.fichas.map(x => x.id)]);
  const pastas = await FS.getDocs({
    col: COLECAO,
    onde: [
      ["escola", g.escola],
      ["status", "a criar"]
    ]
  });
  for (const d of pastas.docs.filter(d => !tem.has(d.id))) {
    const { fotos, fichas, ficha, n, nome, origem } = d.data();
    const total = (g.fichas[0] || {}).total;
    const de = { id: d.id, pastaId: d.id, escola: g.escola, instId: "", ano: g.ano, colNome: AVULSO, origem, pasta: "" };
    l.push({ ...de, fotos, fichas, arquivo: ficha, img: "", rosto: "", minis: [], n, total, status: "confirmada", nomeFinal: nome });
  }
  return l;
}

// as fotos de quem já tem nome, esperando a pasta: separar de novo a mesma pasta não mexe nelas
export async function fotosComNome(origem) {
  const { docs } = await FS.getDocs({
    col: COLECAO,
    onde: [
      ["origem", origem],
      ["status", "a criar"]
    ]
  });
  return new Set(docs.flatMap(d => d.data().fotos));
}

// as pastas que este app já criou dentro desta: não entram de novo na leitura
export async function pastasJaFeitas(origem) {
  const { docs } = await FS.getDocs({
    col: COLECAO,
    onde: [
      ["origem", origem],
      ["status", "feita"]
    ]
  });
  return new Set(docs.map(d => d.data().pasta));
}

// "E:\\…\\2026-12-19 - FESTA DA ANA\\EDITADA" → "FESTA DA ANA": o nome do trabalho, para a pessoa só conferir (puro)
export function nomeDoTrabalho(caminho) {
  const p = caminho.split(/[\\/]/).filter(x => x && !/^editada/i.test(x) && !/^[a-z]:$/i.test(x));
  return (p.pop() || "").replace(/^(\d{4}-\d\d-\d\d|\d{1,3}\s*-)[\s-]*(?=\p{L})/u, "").trim();
}
