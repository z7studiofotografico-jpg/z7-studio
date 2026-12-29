// ✂️ Só separar as fotos (28/12/2026, pedido do Adriano): um trabalho de edição e separação para alguém de fora, sem
// cadastrar colégio nem aluno. As telas são as mesmas do passo 2; o que muda é onde elas anotam o que falta: em vez do
// banco do app, uma gaveta neste computador, com os mesmos comandos. Nada daqui vai para o cadastro.
import * as U from "./util.js";
import { COLECAO, chavePasta, guardarPastaPendente, lerPasta } from "./fichas-separar.js";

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
  const { pastaId } = f;
  const ref = doc(null, COLECAO, pastaId);
  const x = (await FS.getDoc(ref)).data();
  if (!x || x.status !== "a criar") return false;
  // primeiro a pessoa volta a ficar aberta: se o computador desligar no meio, ela não some
  Object.assign(f, { status: "nova", lido: { nome: x.nome }, pastaId: "" });
  await FS.setDoc(doc(null, "fichas", f.id), f);
  const sem = l => (l || []).filter(n => !f.fotos.includes(n));
  const fotos = sem(x.fotos);
  // as de outra pessoa que foi junta com esta continuam, em outro lugar: o desta vai ser usado de novo
  if (fotos.length) {
    const novo = `${f.id}-${Date.now().toString(36)}`;
    await FS.setDoc(doc(null, COLECAO, novo), { ...x, fotos, fichas: sem(x.fichas), ficha: sem([x.ficha])[0] || "" });
    for (const o of fila.filter(q => q !== f && q.pastaId === pastaId)) {
      o.pastaId = novo;
      await FS.setDoc(doc(null, "fichas", o.id), o);
    }
  }
  await FS.deleteDoc(ref);
  // o nome só sai se mais ninguém está usando
  const usa = await FS.getDocs({ col: COLECAO, onde: [["alunoId", x.alunoId]] });
  if (!usa.docs.length) await FS.deleteDoc(doc(null, AVULSO, x.alunoId));
  return true;
}
// muda a foto da ficha de quem já tem nome, sem mexer no nome. false = a pasta já foi criada
export async function mudarFicha(f, novo) {
  const ref = doc(null, COLECAO, f.pastaId);
  const x = (await FS.getDoc(ref)).data();
  if (!x || x.status !== "a criar") return false;
  const fotos = [...new Set([...x.fotos, ...(novo.fotos || [])])];
  const fichas = [...new Set([...(x.fichas || []).filter(n => !(f.fichas || []).includes(n)), ...novo.fichas])];
  await FS.updateDoc(ref, { fotos, fichas, ficha: novo.arquivo });
  return true;
}
// a foto n sai de quem já tem nome (ou volta), sem mexer no nome. false = a pasta já foi criada
export async function mudarFoto(f, n, novo) {
  const ref = doc(null, COLECAO, f.pastaId);
  const x = (await FS.getDoc(ref)).data();
  if (!x || x.status !== "a criar") return false;
  const sem = l => (l || []).filter(q => q !== n);
  const fotos = novo.fotos.includes(n) ? [...sem(x.fotos), n] : sem(x.fotos);
  const fichas = novo.fichas.includes(n) ? [...sem(x.fichas), n] : sem(x.fichas);
  await FS.updateDoc(ref, { fotos, fichas, ficha: x.ficha === n ? "" : novo.arquivo || x.ficha || "" });
  return true;
}
// a pasta desta pessoa ainda não foi criada: dá para mudar o nome
export async function semPasta(f) {
  const x = (await FS.getDoc(doc(null, COLECAO, f.pastaId))).data();
  return !!x && x.status === "a criar";
}
// quem já tem nome e ainda não tem pasta, e quem foi tirado da lista: o "Voltar" chega neles. Quem já tem pasta sai da gaveta
export async function jaVistas(g) {
  const daqui = d => g.origens.includes(d.data().origem);
  const fichas = await FS.getDocs({ col: "fichas", onde: [["escola", g.escola]] });
  const l = [];
  for (const d of fichas.docs.filter(daqui)) {
    const f = { ...d.data(), id: d.id };
    if (f.status === "descartada" || (f.status === "confirmada" && (await semPasta(f)))) l.push(f);
    else if (f.status === "confirmada") await FS.deleteDoc(d.ref);
  }
  // os nomes dados antes de existir o "Voltar" só têm a pasta a criar: a ficha deles é feita de novo
  const temPasta = new Set(l.map(x => x.pastaId));
  const ids = new Set([...l, ...g.fichas].map(x => x.id));
  const pastas = await FS.getDocs({ col: COLECAO, onde: [["escola", g.escola]] });
  for (const d of pastas.docs.filter(d => daqui(d) && d.data().status === "a criar" && !temPasta.has(d.id))) {
    const { fotos, fichas, ficha, n, nome, origem } = d.data();
    const f = {
      ...{ id: ids.has(d.id) ? d.id + "-nome" : d.id, pastaId: d.id, status: "confirmada", nomeFinal: nome },
      ...{ escola: g.escola, instId: "", ano: g.ano, colNome: AVULSO, origem, pasta: "", n, total: (g.fichas[0] || {}).total || 0 },
      ...{ fotos, fichas, arquivo: ficha, img: "", rosto: "", minis: [] }
    };
    await FS.setDoc(doc(null, "fichas", f.id), f);
    l.push(f);
  }
  return l;
}

// Outro trabalho pode ter uma pasta com o mesmo nome ("EDITADA"): vale só o que é desta. Sem como saber, vale.
async function destaPasta(docs, dir) {
  const mesma = new Map();
  for (const { escola, ano, origem } of docs.map(d => d.data())) {
    const k = chavePasta(escola, ano, origem);
    if (mesma.has(k)) continue;
    const h = await lerPasta(k);
    mesma.set(k, !h || !h.isSameEntry || (await h.isSameEntry(dir).catch(() => true)));
  }
  return docs.map(d => d.data()).filter(x => mesma.get(chavePasta(x.escola, x.ano, x.origem)));
}
const daPasta = async (dir, status) => {
  const onde = [
    ["origem", dir.name],
    ["status", status]
  ];
  return destaPasta((await FS.getDocs({ col: COLECAO, onde })).docs, dir);
};
// as fotos de quem já tem nome, esperando a pasta: separar de novo a mesma pasta não mexe nelas
export const fotosComNome = async dir => new Set((await daPasta(dir, "a criar")).flatMap(x => x.fotos));

// os números de quem já tem nome neste trabalho
export async function numerosComNome(escola, origem) {
  const onde = [
    ["escola", escola],
    ["origem", origem],
    ["status", "a criar"]
  ];
  return (await FS.getDocs({ col: COLECAO, onde })).docs.map(d => d.data().n || 0);
}

// as pastas que este app já criou dentro desta: não entram de novo na leitura
export const pastasJaFeitas = async dir => new Set((await daPasta(dir, "feita")).map(x => x.pasta));

// o que está guardado desta pasta, de qualquer trabalho "só separar"
async function docsDaPasta(dir) {
  const onde = [["origem", dir.name]];
  const l = [];
  for (const col of ["fichas", COLECAO]) {
    const { docs } = await FS.getDocs({ col, onde });
    const valem = new Set(await destaPasta(docs, dir));
    // destaPasta devolve os dados: d.data() é sempre o mesmo objeto
    docs.filter(d => valem.has(d.data())).forEach(d => l.push({ col, ref: d.ref, x: d.data() }));
  }
  return l;
}
// { semNome, comNome, feitas }, ou null se a pasta é nova
export async function oQueTem(dir) {
  const l = await docsDaPasta(dir);
  const n = (col, ...st) => l.filter(d => d.col === col && st.includes(d.x.status)).length;
  const r = {
    semNome: n("fichas", "nova", "lida"),
    comNome: n(COLECAO, "a criar"),
    feitas: n(COLECAO, "feita"),
    escola: (l[0] || { x: {} }).x.escola
  };
  return l.length ? r : null;
}
// 🔄 Começar de novo (29/12/2026): apaga só as anotações deste computador. As fotos ficam onde estão.
export async function esquecerTrabalho(dir) {
  const l = await docsDaPasta(dir);
  for (const d of l) await FS.deleteDoc(d.ref);
  const usados = new Set((await FS.getDocs({ col: COLECAO, onde: [] })).docs.map(d => d.data().alunoId));
  for (const id of new Set(l.map(d => d.x.alunoId).filter(Boolean))) if (!usados.has(id)) await FS.deleteDoc(doc(null, AVULSO, id));
}

// "E:\\…\\2026-12-19 - FESTA DA ANA\\EDITADA" → "FESTA DA ANA": o nome do trabalho, para a pessoa só conferir (puro)
export function nomeDoTrabalho(caminho) {
  const p = caminho.split(/[\\/]/).filter(x => x && !/^editada/i.test(x) && !/^[a-z]:$/i.test(x));
  return (p.pop() || "").replace(/^(\d{4}-\d\d-\d\d|\d{1,3}\s*-)[\s-]*(?=\p{L})/u, "").trim();
}
