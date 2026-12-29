import { test } from "node:test";
import assert from "node:assert/strict";
import { ehCopia, moldesDoAluno, nomeDaCopia, quemEsta } from "../js/quem-esta.js";

// cada pessoa é um eixo; mistura(a, b, x): um rosto entre os dois
const eixo = (q, w = 50) => ({ emb: Float32Array.from({ length: 6 }, (_, i) => (i === q ? 1 : 0)), box: { x: 0, y: 0, w, h: w } });
const quase = (q, nota, w = 50, outro = 5) => {
  const r = eixo(q, w);
  r.emb[q] = nota;
  r.emb[outro] = Math.sqrt(1 - nota * nota);
  return r;
};
const ANA = { moldes: [eixo(0).emb] },
  BIA = { moldes: [eixo(1).emb] };

test("certeza e dúvida: quem parece muito vai direto, quem parece um pouco vira pergunta, o resto não aparece", () => {
  const q = quemEsta([quase(0, 0.8), quase(1, 0.55), eixo(3)], [ANA, BIA]);
  assert.deepEqual(
    q.map(x => [x.k, x.certo]),
    [
      [0, true],
      [1, false]
    ]
  );
});
test("quem passou no fundo não conta", () => {
  assert.equal(quemEsta([eixo(3, 200), eixo(0, 50)], [ANA, BIA]).length, 0);
});
test("aprende com a resposta: o sim vira certeza, o não some", () => {
  const cara = quase(1, 0.55);
  assert.equal(quemEsta([cara], [ANA, { moldes: [...BIA.moldes, cara.emb] }])[0].certo, true);
  assert.equal(quemEsta([cara], [ANA, { ...BIA, nao: [cara.emb] }]).length, 0);
});
test("o rosto do aluno: o da ficha; sem ficha, o que mais aparece", () => {
  assert.equal(moldesDoAluno([[eixo(0)], [eixo(2), eixo(0)], [eixo(2)]])[0][0], 1);
  assert.equal(moldesDoAluno([[eixo(2), eixo(0)], [eixo(0)], [eixo(0), eixo(3)]])[0][0], 1);
  assert.deepEqual(moldesDoAluno([[], []]), []);
});
test("o nome da cópia não se confunde com o das fotos do aluno", () => {
  assert.equal(nomeDaCopia("ANA UM", 2, "a/_MG_1.jpg"), "ANA UM - grupo (2).jpg");
  assert.ok(ehCopia("ANA UM - grupo (2).jpg") && !ehCopia("ANA UM (2).jpg"));
});
