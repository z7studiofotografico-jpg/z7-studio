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
const tudo = async () => {
  const [chaves, valores] = await Promise.all([pedir("readonly", s => s.getAllKeys()), pedir("readonly", s => s.getAll())]);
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
    const l = (await tudo()).filter(([k, x]) => k.startsWith(col + "/") && onde.every(([c, v]) => x[c] === v));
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
  const p = achado || { id: f.id, nome: nome.toUpperCase(), nomeBusca: U.chave(nome), escola: f.escola, ano: f.ano };
  if (!achado) await FS.setDoc(doc(null, AVULSO, p.id), p);
  await guardarPastaPendente(C, f, p);
  await FS.deleteDoc(doc(null, "fichas", f.id));
  f.status = "confirmada";
  return { codigo: "", novo: !achado, aluno: p };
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
