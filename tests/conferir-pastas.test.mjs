// Conferir as pastas (16/12/2026), editar em lote e o reconhecimento do evento: as contas puras
import { test } from "node:test";
import assert from "node:assert/strict";
import { acharRepetidas, rostoDoAluno, acharEstranhas } from "../js/conferir-pastas.js";
import { scriptLote } from "../js/editar-lote.js";
import { rostosDaFrente, chaveCopia } from "../js/reconhecimento-rosto.js";

const v = (...n) => {
  const s = Math.hypot(...n);
  return Float32Array.from(n.map(x => x / s));
};

test("repetidas: a 1ª fica, as iguais são marcadas", () => {
  const r = acharRepetidas([
    { nome: "A (1).jpg", chave: "x" },
    { nome: "A (2).jpg", chave: "y" },
    { nome: "A (3).jpg", chave: "x" },
    { nome: "A (4).jpg", chave: "x" }
  ]);
  assert.deepEqual(
    r.map(x => [x.nome, x.igualA]),
    [
      ["A (3).jpg", "A (1).jpg"],
      ["A (4).jpg", "A (1).jpg"]
    ]
  );
});

test("rostos: a foto de outro aluno é marcada e o app diz quem parece", () => {
  const ana = n => v(1, n, 0, 0),
    bia = n => v(0, n, 1, 0);
  const alunos = [
    {
      nome: "01 ANA",
      fotos: [
        { nome: "a1", emb: ana(0.1) },
        { nome: "a2", emb: ana(0.15) },
        { nome: "a3", emb: ana(0.05) },
        { nome: "a4", emb: ana(0.12) },
        { nome: "a5", emb: bia(0.1) }
      ]
    },
    {
      nome: "02 BIA",
      fotos: [
        { nome: "b1", emb: bia(0.1) },
        { nome: "b2", emb: bia(0.2) }
      ]
    }
  ];
  alunos.forEach(a => (a.centro = rostoDoAluno(a.fotos.map(f => f.emb))));
  const e = acharEstranhas(alunos);
  assert.equal(e.length, 1);
  assert.deepEqual([e[0].aluno, e[0].foto, e[0].pareceCom], ["01 ANA", "a5", "02 BIA"]);
});

test("evento: rosto pequeno no fundo não ganha a foto; a mesma foto não copia duas vezes", () => {
  const r = rostosDaFrente([
    { emb: v(1, 0, 0), box: { w: 200, h: 200 } },
    { emb: v(0, 1, 0), box: { w: 60, h: 60 } },
    { emb: v(0, 0, 1), box: { w: 180, h: 190 } }
  ]);
  assert.equal(r.length, 2);
  assert.equal(chaveCopia({ name: "IMG_1.JPG", size: 123 }), "IMG_1.JPG|123");
});

test("editar em lote: o programa do Photoshop roda a ação escolhida e salva na EDITADA", () => {
  const s = scriptLote({ conjunto: "Z7", acao: 'Padrão "Z7"', pasta: "EDITADA" });
  assert.match(s, /#target photoshop/);
  assert.match(s, /app\.doAction\(ACAO, CONJUNTO\)/);
  assert.match(s, /var CONJUNTO = "Z7", ACAO = "Padrão \\"Z7\\"", SAIDA = "EDITADA"/);
  assert.match(s, /if \(destino\.exists\) \{ puladas\+\+; continue; \}/);
  // Padrão Z7 embutido no próprio programa (não depende de uma Ação gravada à mão)
  assert.match(s, /function tratar/);
  assert.match(s, /adjustLevels/);
  assert.match(s, /vibrance/);
  assert.match(s, /applyUnSharpMask/);
});
