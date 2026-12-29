import { test } from "node:test";
import assert from "node:assert/strict";
import { juntarAlunos, pastaDeFora } from "../js/separar-alunos.js";
import { sugerirAlunos, dividirFicha } from "../js/nomear-alunos.js";
import { gruposSemNome } from "../js/ensaio-passos.js";
import { numeroDoAluno } from "../js/fichas.js";
import { nomesDasFotos, guardarPastaPendente } from "../js/fichas-separar.js";

// três "rostos" bem diferentes; o 2º número é uma variação pequena (outra pose do mesmo aluno)
const rosto = (q, v = 0) => {
  const e = new Float32Array(8);
  e[q] = 1;
  e[7] = v;
  const n = Math.hypot(...e);
  return [{ emb: e.map(x => x / n), box: { x: 0, y: 0, w: 100, h: 100 } }];
};
const foto = (nome, rostos = [], papel = false) => ({ nome, rostos, papel });

test("junta as fotos do mesmo aluno mesmo fora de ordem (duas câmeras)", () => {
  const r = juntarAlunos([
    foto("A/1.jpg", rosto(0), true),
    foto("A/2.jpg", rosto(0, 0.2)),
    foto("A/3.jpg", rosto(1), true),
    foto("B/1.jpg", rosto(0, 0.1)),
    foto("B/2.jpg", rosto(1, 0.2))
  ]);
  assert.deepEqual(
    r.grupos.map(g => g.fotos),
    [
      ["A/1.jpg", "A/2.jpg", "B/1.jpg"],
      ["A/3.jpg", "B/2.jpg"]
    ]
  );
  assert.deepEqual(r.grupos[0].fichas, ["A/1.jpg"]);
  assert.deepEqual(r.sobras, []);
});
test("a ficha que tapou o rosto é do aluno da foto seguinte", () => {
  const r = juntarAlunos([foto("1.jpg", rosto(0)), foto("2.jpg", [], true), foto("3.jpg", rosto(1)), foto("4.jpg", rosto(1))]);
  assert.deepEqual(
    r.grupos.map(g => g.fotos),
    [["1.jpg"], ["2.jpg", "3.jpg", "4.jpg"]]
  );
});
test("foto sem rosto no meio do mesmo aluno é dele; entre dois alunos, sobra; o RAW vai com o JPG", () => {
  const r = juntarAlunos([
    foto("1.jpg", rosto(0)),
    foto("1.CR2"),
    foto("2.jpg"),
    foto("3.jpg", rosto(0)),
    foto("4.jpg"),
    foto("5.jpg", rosto(1))
  ]);
  assert.deepEqual(r.grupos[0].fotos, ["1.jpg", "1.CR2", "2.jpg", "3.jpg"]);
  assert.deepEqual(r.sobras, ["4.jpg"]);
});
test("avisa quando o mesmo grupo tem duas fichas separadas", () => {
  const r = juntarAlunos([foto("1.jpg", rosto(0), true), foto("2.jpg", rosto(0)), foto("3.jpg", rosto(0), true)]);
  assert.equal(r.grupos[0].duasFichas, true);
});
test("sem o motor de rosto, separa só pela ficha", () => {
  const r = juntarAlunos([foto("0.jpg"), foto("1.jpg", [], true), foto("2.jpg"), foto("3.jpg", [], true)]);
  assert.deepEqual(
    r.grupos.map(g => g.fotos),
    [["1.jpg", "2.jpg"], ["3.jpg"]]
  );
  assert.deepEqual(r.sobras, ["0.jpg"]);
});
test("a pasta que já é de um aluno não entra de novo na leitura", () => {
  assert.equal(pastaDeFora("26 -CIEP336- 01 - DAVI EXEMPLO"), true);
  assert.equal(pastaDeFora("_conferir"), true);
  assert.equal(pastaDeFora("EDITADA"), false);
  assert.equal(pastaDeFora("Camera 2"), false);
});
test("sugestão pelo começo de cada nome ou pelo código", () => {
  const l = [
    { nome: "ANA CLARA EXEMPLO", codigo: "26CA-01" },
    { nome: "MARIANA EXEMPLO", codigo: "26CA-02" },
    { nome: "CLARA ANA TESTE", codigo: "26CA-31" }
  ];
  assert.deepEqual(
    sugerirAlunos(l, "ana").map(x => x.codigo),
    ["26CA-01", "26CA-31"]
  );
  assert.deepEqual(
    sugerirAlunos(l, "31").map(x => x.codigo),
    ["26CA-31"]
  );
  assert.deepEqual(sugerirAlunos(l, " "), []);
});
test("dividir: cada foto fica com um só aluno, com a miniatura e a ficha certas", () => {
  const [a, b] = dividirFicha({ fotos: ["1", "2", "3", "4"], fichas: ["1", "3"], minis: ["m1", "m2", "m3", "m4"] }, ["3", "4"]);
  assert.deepEqual(a, { fotos: ["1", "2"], fichas: ["1"], arquivo: "1", minis: ["m1", "m2"] });
  assert.deepEqual(b, { fotos: ["3", "4"], fichas: ["3"], arquivo: "3", minis: ["m3", "m4"] });
});
test("onde parou: o menor número que ainda não tem nome, por destino", () => {
  const f = (n, colNome = "repasse") => ({ escola: "COLEGIO ALFA", ano: 2026, colNome, status: "nova", n, total: 43 });
  const g = gruposSemNome([f(33), f(31), f(2, "formaturaAlunos"), { ...f(1), status: "confirmada" }]);
  assert.equal(g.length, 2);
  assert.deepEqual([g[0].proximo, g[0].total, g[0].fichas.length], [31, 43, 2]);
});
test("o número da ficha não repete o de outro aluno", () => {
  assert.equal(numeroDoAluno(null, 7, new Set([1])), 7);
  assert.equal(numeroDoAluno(null, 7, new Set([1, 7])), 2);
  assert.equal(numeroDoAluno({ codigo: "26CA-05" }, 7, new Set([5])), 5);
});
test("a ficha é a foto (1), mesmo quando não é a primeira", () => {
  const n = nomesDasFotos("P", ["EDITADA/a.JPG", "EDITADA/b.JPG"], "EDITADA/b.JPG");
  assert.deepEqual(n, [
    ["EDITADA/b.JPG", "P (1).JPG"],
    ["EDITADA/a.JPG", "P (2).JPG"]
  ]);
});
test("o mesmo aluno em dois grupos vira uma pasta só", async () => {
  const banco = new Map([["f1", { alunoId: "a1", status: "a criar", origem: "X", fotos: ["1.jpg"] }]]);
  const FS = {
    collection: () => 0,
    where: () => 0,
    query: () => 0,
    doc: (_, __, id) => id,
    getDocs: async () => ({ docs: [...banco].map(([id, d]) => ({ id, data: () => d })) }),
    updateDoc: async (id, p) => banco.set(id, { ...banco.get(id), ...p }),
    setDoc: async (id, d) => banco.set(id, d)
  };
  const f = { id: "f2", origem: "X", fotos: ["2.jpg"] };
  await guardarPastaPendente({ FS, db: 0 }, f, { id: "a1" });
  assert.deepEqual(banco.get("f1").fotos, ["1.jpg", "2.jpg"]);
  assert.equal(banco.size, 1);
  assert.equal(f.pastaId, "f1");
});

test("25/12/2026: ano da Formatura, todas as fichas na frente e fora da prévia, evento junto do aluno", async () => {
  const { anoDaFormatura } = await import("../js/separar-alunos.js");
  const { nomesDasFotos } = await import("../js/fichas-separar.js");
  const { fotosComFicha } = await import("../js/fichas.js");
  const { fotosDoEventoJunto } = await import("../js/previas-lote.js");
  const meta = { escolasAno: { "C.E. A|2027": 62, "C.E. B|2028": 0 } };
  assert.equal(anoDaFormatura(meta, 2026, 12), 2027);
  assert.equal(anoDaFormatura(meta, 2026, 5), 2026);
  assert.equal(anoDaFormatura(meta, 2027, 12), 2027);
  assert.equal(anoDaFormatura(null, 2026, 12), 2026);
  assert.deepEqual(
    nomesDasFotos("P", ["1.JPG", "2.JPG", "3.JPG"], "3.JPG", ["2.JPG", "3.JPG"]).map(x => x[0]),
    ["3.JPG", "2.JPG", "1.JPG"]
  );
  const arq = n => ({ name: n, getFile: async () => n });
  const l = ["a (1).JPG", "a (2).JPG", "a (3).JPG", "a (4).JPG"].map(arq);
  assert.deepEqual(await fotosComFicha(l, async f => ({ achou: /\((1|2)\)/.test(f) })), [l[0], l[1]]);
  assert.deepEqual(await fotosComFicha(l, async () => ({ achou: false })), [l[0]]);
  const j = fotosDoEventoJunto([
    { nome: "JPG", caminho: [], arquivos: [1] },
    { nome: "EDITADA", caminho: ["EDITADA"], arquivos: [2] },
    { nome: "01 - ANA", caminho: ["01 - ANA"], arquivos: [3] },
    { nome: "evento", caminho: ["01 - ANA", "evento"], arquivos: [4] }
  ]);
  assert.equal(j.length, 1);
  assert.deepEqual([j[0].arquivos, j[0].evento], [[3, 4], [4]]);
});
test("só separar: o nome do trabalho vem da pasta", async () => {
  const { nomeDoTrabalho } = await import("../js/so-separar.js");
  assert.equal(nomeDoTrabalho("E:\\FOTOS\\2026-12-19 - FESTA DA ANA\\EDITADA"), "FESTA DA ANA");
  assert.equal(nomeDoTrabalho("E:\\FOTOS\\15 ANOS"), "15 ANOS");
  assert.equal(nomeDoTrabalho("EDITADA"), "");
  assert.equal(nomeDoTrabalho("E:\\2026"), "2026");
});

test("duas pessoas com o nome abreviado igual não caem na mesma pasta; a mesma pessoa continua na dela", async () => {
  const { nomesDasPastas } = await import("../js/fichas-separar.js");
  const a = { alunoId: "1", nome: "MARIA EDUARDA FERREIRA DOS SANTOS SILVA" };
  const b = { alunoId: "2", nome: "MARIA EDUARDA FERNANDES DOS SANTOS SILVA" };
  const c = { alunoId: "3", nome: "BIA SOUZA" };
  const m = nomesDasPastas([a, b, c]);
  assert.equal(m.get(a), a.nome);
  assert.equal(m.get(b), b.nome);
  assert.equal(m.get(c), "BIA SOUZA");
  const curta = "MARIA EDUARDA F. S. SILVA";
  assert.equal(nomesDasPastas([a]).get(a), curta);
  assert.equal(nomesDasPastas([b], [{ ...a, pasta: curta }]).get(b), b.nome);
  assert.equal(nomesDasPastas([a], [{ ...a, pasta: curta }]).get(a), curta);
});
test("juntar duas pessoas: cada miniatura continua com a foto dela", async () => {
  const { somarFotos } = await import("../js/nomear-alunos.js");
  const j = somarFotos({ fotos: ["a", "b", "c"], minis: ["A"] }, { fotos: ["d"], minis: ["D"], fichas: ["d"] });
  assert.deepEqual(j, { fotos: ["a", "b", "c", "d"], fichas: ["d"], minis: ["A", "", "", "D"] });
});
