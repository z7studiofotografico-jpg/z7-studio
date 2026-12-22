import { test } from "node:test";
import assert from "node:assert/strict";
import { nomeArquivoAluno, pastaDoColegio, temFoto, acharAluno, lerNomeAluno } from "../js/drive-fotos.js";
import { separarFotos } from "../js/conferir-fotos.js";

const F = "application/vnd.google-apps.folder";

test("nome do aluno no Drive: formato do gerador de prévias e o app acha de volta", () => {
  const it = { nome: "Maria Eduarda Silva", codigo: "26CEPNCP-07" };
  assert.equal(nomeArquivoAluno(it), "CEPNCP 07 - MARIA EDUARDA SILVA");
  assert.deepEqual(lerNomeAluno(nomeArquivoAluno(it) + " - foto 01.jpg").num, 7);
  // duas Marias Eduardas no mesmo colégio: o número do ID desempata
  const itens = [{ name: "CEPNCP 08 - MARIA EDUARDA COSTA.jpg" }, { name: nomeArquivoAluno(it) + ".jpg" }];
  assert.equal(acharAluno(itens, it).name, "CEPNCP 07 - MARIA EDUARDA SILVA.jpg");
  // sem ID, só o nome; hífen e barra não quebram o nome
  assert.equal(nomeArquivoAluno({ nome: "José-Carlos / Souza" }), "JOSE CARLOS SOUZA");
  assert.equal(nomeArquivoAluno({ nome: "" }), "ALUNO");
});

test("pasta do colégio: mesmo ano e nome igual ou parecido", () => {
  const cols = [
    { id: "a", name: "Prévias - 2025 - CEPD 117" },
    { id: "b", name: "Prévias - 2026 - CEPD 117" },
    { id: "c", name: "Prévias - 2026 - CIEP 155" }
  ];
  assert.equal(pastaDoColegio(cols, { escola: "CEPD 117", ano: 2026 }).id, "b");
  assert.equal(pastaDoColegio(cols, { escola: "CIEP 156", ano: 2026 }), null);
});

test("separa quem está sem foto: com foto · já comprou · sem telefone · falta gerar", () => {
  const itens = [
    { name: "CEPNCP 01 - ANA LIMA", mimeType: F },
    { name: "CEPNCP 02 - BRUNO REIS.jpg", mimeType: "image/jpeg" }
  ];
  const r = separarFotos(
    [
      { nome: "Ana Lima", codigo: "26CEPNCP-01", etapa: "NA FILA" },
      { nome: "Bruno Reis", codigo: "26CEPNCP-02", etapa: "ENTREGUE" },
      { nome: "Carla Dias", etapa: "ENTREGUE" },
      { nome: "Davi Melo", etapa: "PAGO" },
      { nome: "Enzo Nunes", etapa: "SEM TELEFONE" },
      { nome: "Zeca Prado", etapa: "INTERESSADO" },
      { nome: "Fabi Rosa", etapa: "NA FILA" }
    ],
    itens
  );
  assert.deepEqual(
    r.com.map(x => x.nome),
    ["Ana Lima", "Bruno Reis"]
  );
  assert.deepEqual(
    r.comprou.map(x => x.nome),
    ["Carla Dias", "Davi Melo"]
  );
  assert.deepEqual(
    r.semTel.map(x => x.nome),
    ["Enzo Nunes"]
  );
  assert.deepEqual(
    r.faltam.map(x => x.nome),
    ["Fabi Rosa", "Zeca Prado"]
  );
  // colégio sem pasta no Drive: ninguém tem foto
  assert.equal(separarFotos([{ nome: "Ana Lima", etapa: "NA FILA" }], []).faltam.length, 1);
  assert.equal(temFoto(itens, { nome: "Fabi Rosa" }), false);
});
