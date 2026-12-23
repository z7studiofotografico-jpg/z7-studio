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
