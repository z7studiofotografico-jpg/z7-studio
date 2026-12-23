import test from "node:test";
import assert from "node:assert/strict";
import { alunoDaFoto, juntarAlunos } from "../js/diploma-abrir.js";

const alunos = [
  { id: "a", codigo: "26ESCOLA-32", nome: "Maria de Exemplo" },
  { id: "b", codigo: "26ESCOLA-03", nome: "Joao de Exemplo" },
  { id: "c", codigo: "", nome: "Ana Clara Souza" }
];
test("a foto acha o aluno pelo código, mesmo com o nome escrito errado", () => {
  assert.equal(alunoDaFoto("26-ESCOLA-32- MARYA (4).png", alunos).id, "a");
  assert.equal(alunoDaFoto("26 -ESCOLA- 03 - QUALQUER.png", alunos).id, "b");
});
test("sem código, acha pelo nome; quem não existe não ganha nome de outro", () => {
  assert.equal(alunoDaFoto("ANA CLARA SOUZA.png", alunos).id, "c");
  assert.equal(alunoDaFoto("26-ESCOLA-321- FULANO TAL.png", alunos), null);
  assert.equal(alunoDaFoto("DSC_0032.png", alunos), null);
});
test("PR, Formatura e Aluguel: o mesmo aluno entra uma vez, e dois com o mesmo nome e códigos diferentes ficam", () => {
  const l = juntarAlunos([
    [
      { codigo: "26E-01", nome: "ANA LIMA" },
      { codigo: "26E-02", nome: "ANA LIMA" }
    ],
    [{ codigo: "26E-01", nome: "ANA LIMA" }],
    [{ nome: "Ana Lima" }, { nome: "BIA ROCHA" }]
  ]);
  assert.deepEqual(
    l.map(x => x.codigo + x.nome),
    ["26E-01Ana Lima", "26E-02Ana Lima", "Bia Rocha"]
  );
});
