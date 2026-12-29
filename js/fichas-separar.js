// 📂 Fotos numa pasta só (20/11/2026): no ensaio do colégio, cada aluno começa segurando a ficha. O app lê a pasta com
// todas as fotos (_MG_0910, _MG_0911…), acha as fotos da ficha (o papel branco) e separa os alunos: cada ficha
// começa um aluno novo, e as fotos seguintes são dele. Desde 23/12/2026 a separação é pelo
// rosto (separar-alunos.js) e a ficha ajuda. Depois de confirmar os nomes, "criarPastas" faz, na própria pasta do colégio, uma pasta
// por aluno com o ID e o nome ("26 -CIEP336- 01 - DAVI SIQUEIRA SOARES"), move as fotos para dentro, renomeia
// ("26 -CIEP336- 01 - DAVI SIQUEIRA SOARES (1).JPG", (2)…; a (1) é a ficha) e grava no aluno quais são as fotos dele.
// Precisa do Chrome ou do Edge no computador (acesso às pastas). As fotos não são alteradas: só mudam de lugar e de nome.
import { title } from "./ui.js";
import * as U from "./util.js";
import { lerCodigo } from "./aluno-id.js";
import { horaDaFoto } from "./hora-da-foto.js";

export const COLECAO = "pastasFotos"; // as pastas a criar (uma por aluno confirmado), só o admin
const p2 = n => String(n).padStart(2, "0");
export const natural = (a, b) => String(a).localeCompare(String(b), "pt-BR", { numeric: true, sensitivity: "base" });

// itens = [{ name, papel }] na ordem das fotos → { grupos: [{ fichas, fotos }], antes: [fotos antes da 1ª ficha] }
// Cada foto com a ficha começa um aluno; fotos de ficha seguidas (o aluno segurou a ficha duas vezes) ficam juntas.
export function separarPorFicha(itens) {
  const grupos = [],
    antes = [];
  let g = null;
  for (const it of itens) {
    if (it.papel) {
      // (papel === 2: marcada à mão em "✂️ Separar": sempre começa outro aluno)
      const soFicha = g && g.fotos.length === g.fichas.length && it.papel !== 2;
      if (!soFicha) {
        g = { fichas: [], fotos: [] };
        grupos.push(g);
      }
      g.fichas.push(it.name);
      g.fotos.push(it.name);
    } else if (g) g.fotos.push(it.name);
    else antes.push(it.name);
  }
  return { grupos, antes };
}
// O Windows não aceita caminho muito comprido (pasta do colégio + pasta do aluno + nome da foto, até 260 letras):
// o nome do aluno na pasta fica com até 30 letras. Os nomes do meio viram a inicial, de trás para a frente
// ("MARIA EDUARDA FERREIRA DOS SANTOS SILVA" → "MARIA EDUARDA F. S. SILVA"); o 1º e o último nome ficam inteiros.
export const MAX_NOME = 30;
const LIGA = new Set(["DE", "DA", "DO", "DAS", "DOS", "E", "D"]);
export function abreviarNome(nome, max = MAX_NOME) {
  let w = String(nome || "")
    .toUpperCase()
    .replace(/[\\/:*?"<>|.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  const junto = () => w.join(" ");
  if (junto().length <= max) return junto();
  // abrevia os do meio (do penúltimo para o 2º) e tira as ligações ("DA", "DOS") que ficarem entre iniciais
  for (let i = w.length - 2; i >= 1 && junto().length > max; i--) {
    if (LIGA.has(w[i])) w.splice(i, 1);
    else if (!w[i].endsWith(".")) w[i] = w[i][0] + ".";
  }
  w = w.filter((x, i) => !(LIGA.has(x) && i > 0 && i < w.length - 1));
  if (junto().length <= max) return junto();
  // ainda grande: o 2º nome também vira inicial e, no fim, corta
  return junto().slice(0, max).trim();
}
// "26CIEP336-01" + "Davi Siqueira Soares" → "26 -CIEP336- 01 - DAVI SIQUEIRA SOARES" (sem caracteres que o Windows recusa)
export function nomePasta(codigo, nome, max = MAX_NOME) {
  const c = lerCodigo(codigo || "");
  const curto = abreviarNome(nome, max).replace(/[. ]+$/, "");
  if (!c) return curto;
  return `${c.aa != null ? p2(c.aa) + " " : ""}-${c.sigla}- ${p2(c.n)} - ${curto}`;
}
// os novos nomes das fotos (na ordem das fotos; as primeiras são as da ficha): "<pasta> (1).JPG", "<pasta> (2).JPG"…
// (a ficha, quando se sabe qual é, vai na frente; fichas = as outras fotos em que ele segura o papel, logo depois)
export function nomesDasFotos(pasta, fotos, ficha = "", fichas = [], horas = new Map()) {
  const h = n => horas.get(n) || Infinity;
  const vem = n => (n === ficha ? 2 : fichas.includes(n) ? 1 : 0);
  return [...fotos]
    .sort((a, b) => vem(b) - vem(a) || (h(a) === h(b) ? 0 : h(a) - h(b)) || natural(a, b))
    .map((n, i) => {
      const ext = (String(n).match(/\.[^.]+$/) || [".JPG"])[0];
      return [n, `${pasta} (${i + 1})${ext}`];
    });
}

// ---------- guardar a pasta escolhida neste computador (para não precisar escolher de novo) ----------
const BANCO = "z7-pastas";
function banco() {
  return new Promise((ok, erro) => {
    const r = indexedDB.open(BANCO, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("h");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  });
}
export async function guardarPasta(chave, h) {
  try {
    const db = await banco();
    db.transaction("h", "readwrite").objectStore("h").put(h, chave);
  } catch (_) {}
}
export async function lerPasta(chave) {
  try {
    const db = await banco();
    return await new Promise(ok => {
      const r = db.transaction("h").objectStore("h").get(chave);
      r.onsuccess = () => ok(r.result || null);
      r.onerror = () => ok(null);
    });
  } catch (_) {
    return null;
  }
}
// O navegador não conta onde a pasta fica; o robô do Lightroom conta. O que ele disse fica anotado neste computador, para
// a tela de separar saber o endereço (o ano vem dele) e abrir já com a pasta escolhida.
export async function lembrarEndereco(caminho, dir) {
  try {
    localStorage.setItem("z7-endereco:" + caminho.split("\\").pop(), caminho);
  } catch (_) {}
  if (dir) await guardarPasta("lr|" + caminho, dir);
}
export const enderecoDe = nome => {
  try {
    return localStorage.getItem("z7-endereco:" + nome) || "";
  } catch (_) {
    return "";
  }
};
// a pasta de um endereço: a própria, ou uma de dentro da que a pessoa escolheu
export async function pastaDoEndereco(caminho) {
  const h = await lerPasta("lr|" + caminho);
  if (h) return h;
  const i = caminho.lastIndexOf("\\");
  const mae = i > 0 && (await lerPasta("lr|" + caminho.slice(0, i)));
  return mae && (await liberar(mae)) ? mae.getDirectoryHandle(caminho.slice(i + 1)).catch(() => null) : null;
}
// "E:\\…\\00 - 2027\\2026-12-19 - ESCOLA": o ano é o da pasta que só tem o ano no nome, a mais perto das fotos; 0 se não houver (puro)
export const anoDaPasta = caminho =>
  Number(
    caminho
      .split(/[\\/]/)
      .map(x => (x.trim().match(/^(?:\d{1,2}\s*-\s*)?(20\d\d)$/) || [])[1])
      .filter(Boolean)
      .pop() || 0
  );
export const chavePasta = (escola, ano, origem) => `${U.chave(escola)}|${ano || 0}|${origem}`;
export async function liberar(h) {
  const o = { mode: "readwrite" };
  if (h.queryPermission && (await h.queryPermission(o)) === "granted") return true;
  return !h.requestPermission || (await h.requestPermission(o)) === "granted";
}
// a pasta guardada ainda abre? Renomeada ou mudada de lugar, o navegador só descobre ao usar
export async function pastaViva(dir) {
  if (!dir || typeof dir.getDirectoryHandle !== "function") return false;
  if (typeof dir.entries !== "function") return true;
  try {
    await dir.entries().next();
    return true;
  } catch (_) {
    return false;
  }
}
// ---------- 2) na conferência: guarda a pasta a criar do aluno confirmado ----------
export async function guardarPastaPendente(C, f, aluno) {
  if (!f || !Array.isArray(f.fotos) || !f.fotos.length) return;
  const { FS, db } = C;
  // o mesmo aluno já tem fotos esperando a pasta (o app achou que eram dois): junta
  const ja = (await FS.getDocs(FS.query(FS.collection(db, COLECAO), FS.where("alunoId", "==", aluno.id)))).docs
    .map(d => ({ id: d.id, ...d.data() }))
    .find(x => x.status === "a criar" && x.origem === (f.origem || ""));
  if (ja && ja.id !== f.id) {
    f.pastaId = ja.id;
    return FS.updateDoc(FS.doc(db, COLECAO, ja.id), {
      fotos: [...new Set([...(ja.fotos || []), ...f.fotos])],
      horas: null,
      fichas: [...new Set([...(ja.fichas || []), ...(f.fichas || [])])]
    });
  }
  f.pastaId = f.id;
  await FS.setDoc(FS.doc(db, COLECAO, f.id), {
    escola: f.escola,
    ano: f.ano || null,
    colNome: f.colNome || "repasse",
    alunoId: aluno.id,
    codigo: aluno.codigo || "",
    nome: aluno.nome || "",
    fotos: f.fotos,
    ficha: f.arquivo || "",
    fichas: f.fichas || [],
    origem: f.origem || "",
    n: f.n || null, // o lugar dele na ordem das fotos (para "é o mesmo do anterior")
    status: "a criar",
    criadoEm: new Date().toISOString(),
    por: C.me || ""
  });
}
export async function pastasACriar(C) {
  const s = await C.FS.getDocs(C.FS.query(C.FS.collection(C.db, COLECAO), C.FS.where("status", "==", "a criar")));
  return s.docs.map(d => ({ id: d.id, ...d.data() }));
}

// acha a foto na pasta do colégio, solta ou dentro de uma subpasta ("EDITADA/_MG_0910.JPG")
async function lugarDaFoto(dir, caminho) {
  const partes = String(caminho).split("/");
  const nome = partes.pop();
  let d = dir;
  for (const x of partes) d = await d.getDirectoryHandle(x);
  return { d, nome };
}
export async function arquivoDaPasta(dir, caminho) {
  const { d, nome } = await lugarDaFoto(dir, caminho);
  return d.getFileHandle(nome);
}

// move (ou copia e apaga) uma foto para a pasta do aluno, já com o nome novo
async function moverFoto(origem, destino, nome, novo) {
  const fh = await origem.getFileHandle(nome);
  if (typeof fh.move === "function")
    try {
      await fh.move(destino, novo);
      return;
    } catch (_) {
      /* sem "mover" neste navegador: copia e apaga */
    }
  const file = await fh.getFile();
  const nh = await destino.getFileHandle(novo, { create: true });
  const w = await nh.createWritable();
  await w.write(file);
  await w.close();
  await origem.removeEntry(nome);
}
const existe = async (d, nome) => {
  try {
    await d.getFileHandle(nome);
    return true;
  } catch (_) {
    return false;
  }
};

// Sem código na frente, duas pessoas podem dar na mesma pasta depois de abreviar o nome: aí vai o nome inteiro. A mesma
// pessoa continua na pasta que já é dela. itens e feitas: as pastas a criar e as criadas → Map(item → nome) (puro)
export function nomesDasPastas(itens, feitas = []) {
  const curto = x => nomePasta(x.codigo, x.nome);
  const outra = (x, y) => y.alunoId !== x.alunoId && (y.pasta || curto(y)) === curto(x);
  return new Map(
    itens.map(x => {
      if (x.codigo) return [x, curto(x)];
      const dela = feitas.find(y => y.alunoId === x.alunoId && y.pasta);
      return [x, dela ? dela.pasta : [...itens, ...feitas].some(y => outra(x, y)) ? nomePasta("", x.nome, 120) : curto(x)];
    })
  );
}

// ---------- 3) criar as pastas dos alunos (depois da conferência) ----------
export async function criarPastas(C, depois, aviso, so = () => true) {
  let itens;
  try {
    itens = (await pastasACriar(C)).filter(so);
  } catch (e) {
    return C.handleErr(e);
  }
  if (!itens.length) return U.toast("Nenhuma pasta para criar.");
  if (!window.showDirectoryPicker) return U.toast("Use o Chrome ou o Edge no computador.");
  const porOrigem = new Map();
  itens.forEach(x => {
    const k = chavePasta(x.escola, x.ano, x.origem);
    (porOrigem.get(k) || porOrigem.set(k, []).get(k)).push(x);
  });
  let feitas = 0,
    fotos = 0;
  const erros = [];
  for (const [k, lista] of porOrigem) {
    const ex = lista[0];
    let dir = await lerPasta(k);
    if (!dir || !(await liberar(dir).catch(() => false)) || !(await pastaViva(dir))) {
      U.toast(`Escolha a pasta “${ex.origem}” (${title(ex.escola)}).`);
      try {
        dir = await window.showDirectoryPicker({ id: "z7-ensaio", mode: "readwrite" });
      } catch (_) {
        continue;
      }
      if (dir.name !== ex.origem && !confirm(`A pasta escolhida é “${dir.name}”, e as fotos estavam em “${ex.origem}”. Usar assim mesmo?`))
        continue;
      await guardarPasta(k, dir);
    }
    const jaFeitas = lista.some(x => !x.codigo)
      ? (await C.FS.getDocs(C.FS.query(C.FS.collection(C.db, COLECAO), C.FS.where("origem", "==", ex.origem)))).docs
          .map(d => d.data())
          .filter(x => x.status === "feita" && x.escola === ex.escola)
      : [];
    const nomeDa = nomesDasPastas(lista, jaFeitas);
    const antes = feitas;
    for (const x of lista) {
      aviso && aviso(feitas + 1, itens.length);
      const pasta = nomeDa.get(x);
      try {
        // a ordem é a da hora em que as fotos foram tiradas, anotada antes de mudar a primeira: se parar no meio, continua igual
        if (!x.horas) {
          x.horas = [];
          for (const n of x.fotos)
            x.horas.push(
              await arquivoDaPasta(dir, n)
                .then(h => h.getFile())
                .then(horaDaFoto)
                .catch(() => 0)
            );
          await C.FS.updateDoc(C.FS.doc(C.db, COLECAO, x.id), { horas: x.horas });
        }
        const nomes = nomesDasFotos(pasta, x.fotos, x.ficha, x.fichas, new Map(x.fotos.map((n, i) => [n, x.horas[i]])));
        // nenhuma foto dela nesta pasta: não cria pasta vazia, e o nome continua esperando
        const pronta = await dir.getDirectoryHandle(pasta).catch(() => null);
        let tem = false;
        for (const [antigo, novo] of nomes) {
          const o = await lugarDaFoto(dir, antigo).catch(() => null);
          if ((tem = (o && (await existe(o.d, o.nome))) || (!!pronta && (await existe(pronta, novo))))) break;
        }
        if (!tem) {
          erros.push(`${x.nome}: as fotos não estão nesta pasta`);
          continue;
        }
        const destino = pronta || (await dir.getDirectoryHandle(pasta, { create: true }));
        let livre = nomes.length;
        for (const par of nomes) {
          const [antigo, novo] = par;
          const onde = await lugarDaFoto(dir, antigo).catch(() => null);
          // separou de novo e a foto já está na pasta certa: fica como está
          if (onde && onde.d !== dir && onde.d.isSameEntry && (await onde.d.isSameEntry(destino))) {
            par[1] = onde.nome;
            fotos++;
          } else if (onde && (await existe(onde.d, onde.nome))) {
            // o aluno já tinha uma foto com esse número: usa o próximo livre (nunca escreve por cima)
            while (await existe(destino, par[1])) par[1] = novo.replace(/\(\d+\)(\.[^.]+)$/, (_, e) => `(${++livre})${e}`);
            await moverFoto(onde.d, destino, onde.nome, par[1]);
            fotos++;
          } else if (!(await existe(destino, novo))) erros.push(`${antigo} não está mais na pasta`);
        }
        const refAluno = C.FS.doc(C.db, x.colNome, x.alunoId);
        // ele já tinha fotos nessa pasta: a lista do app soma, não troca
        const jaTinha = livre > nomes.length ? ((await C.FS.getDoc(refAluno)).data() || {}).fotosArquivos || [] : [];
        await C.FS.updateDoc(refAluno, {
          fotosPasta: pasta,
          fotosArquivos: [...new Set([...jaTinha, ...nomes.map(n => n[1])])],
          atualizadoEm: new Date().toISOString()
        }).catch(e => erros.push(`${x.nome}: ${e.message || e}`));
        await C.FS.updateDoc(C.FS.doc(C.db, COLECAO, x.id), { status: "feita", pasta, feitaEm: new Date().toISOString() });
        feitas++;
      } catch (e) {
        erros.push(`${x.nome}: ${e.message || e}`);
      }
    }
    // escolheu a pasta errada: na próxima vez pergunta de novo
    if (feitas === antes) await guardarPasta(k, null);
  }
  U.toast(`✅ ${feitas} pasta${feitas === 1 ? "" : "s"}, ${fotos} fotos no lugar.` + (erros.length ? ` ${erros.length} aviso(s).` : ""));
  if (erros.length) console.warn("[Z7] criar pastas", erros);
  if (depois) depois({ feitas, fotos, erros });
}
