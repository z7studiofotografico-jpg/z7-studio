import { test } from "node:test";
import assert from "node:assert/strict";
import { juntarPelaFicha } from "../js/juntar-pela-ficha.js";
import { lerPalavras, podeSerFicha, sozinho } from "../js/ler-ficha.js";

// cada pessoa é um eixo; v deixa o rosto um pouco diferente de uma foto para a outra
const r = (q, w = 100, v = 0.2) => {
  const e = new Float32Array(12);
  e[q] = 1;
  e[11] = v;
  const n = Math.hypot(...e);
  return { emb: e.map(x => x / n), box: { x: 0, y: 0, w, h: w } };
};
const foto = (n, rostos, nomeLido) => ({ nome: `_MG_${n}.JPG`, rostos, ficha: !!nomeLido, nomeLido: nomeLido || "" });
const ANA = 0,
  BIA = 1,
  MAE = 2,
  CAIO = 3,
  AVO = 4;

test("o rosto maior é o da mãe, mas a foto é do aluno da ficha", () => {
  const g = juntarPelaFicha([
    foto(1, [r(ANA)], "ANA UM"),
    foto(2, [r(ANA, 60), r(MAE, 120)]),
    foto(3, [r(MAE, 120), r(ANA, 70)]),
    foto(4, [r(MAE, 130)]), // só a mãe
    foto(5, [r(BIA)], "BIA DOIS"),
    foto(6, [r(BIA, 60), r(AVO, 140)])
  ]);
  assert.deepEqual(
    g.grupos.map(x => [x.nomeLido, x.fotos.length]),
    [
      ["ANA UM", 4],
      ["BIA DOIS", 2]
    ]
  );
  assert.deepEqual(g.sobras, []);
});
test("foto da turma (três alunos ou mais) não vai para um aluno só", () => {
  const g = juntarPelaFicha([
    foto(1, [r(ANA)], "ANA"),
    foto(2, [r(BIA)], "BIA"),
    foto(3, [r(CAIO)], "CAIO"),
    foto(4, [r(CAIO, 90), r(ANA, 88), r(BIA, 80)])
  ]);
  assert.deepEqual(g.sobras, ["_MG_4.JPG"]);
});
test("quem não tirou foto com a ficha ainda vira uma pessoa; uma foto solta sobra", () => {
  const g = juntarPelaFicha([foto(1, [r(ANA)], "ANA"), foto(2, [r(BIA)]), foto(3, [r(BIA)]), foto(4, [r(CAIO)])]);
  assert.deepEqual(
    g.grupos.map(x => x.fotos),
    [["_MG_1.JPG"], ["_MG_2.JPG", "_MG_3.JPG"]]
  );
  assert.deepEqual(g.sobras, ["_MG_4.JPG"]);
});
test("duas fichas da mesma pessoa juntam; gêmeos com nomes diferentes não", () => {
  assert.equal(juntarPelaFicha([foto(1, [r(ANA)], "ANA"), foto(2, [r(ANA)], "Ana")]).grupos.length, 1);
  assert.equal(juntarPelaFicha([foto(1, [r(ANA)], "ANA"), foto(2, [r(ANA)], "LIA")]).grupos.length, 2);
});
test("de costas no meio das fotos do aluno é dele; longe, na câmera, não", () => {
  const de = n => juntarPelaFicha([foto(1, [r(ANA)], "ANA"), foto(2, []), foto(n, [r(ANA)])]);
  assert.deepEqual(de(3).sobras, []);
  assert.deepEqual(de(90).sobras, ["_MG_2.JPG"]);
});

const p = (text, x0, y0, alt, confidence = 95) => ({ text, confidence, bbox: { x0, y0, x1: x0 + 80, y1: y0 + alt } });
test("lê o nome da ficha: a linha grande em cima dos rótulos", () => {
  const rotulos = [p("Responsável:", 0, 200, 18), p("Whats", 0, 230, 17), p("E-mail:", 0, 270, 17)];
  assert.deepEqual(lerPalavras([p("SOUZA", 200, 102, 50), p("ANA", 0, 100, 48), p("Infantil", 300, 60, 20, 40), ...rotulos]), {
    rotulos: 3,
    nome: "ANA SOUZA"
  });
  // letreiro da parede não é ficha
  assert.deepEqual(lerPalavras([p("FORMANDOS", 0, 0, 90)]), { rotulos: 0, nome: "", talvez: "FORMANDOS" });
});
test("quem segura a ficha está sozinho e perto", () => {
  assert.ok(podeSerFicha([r(0, 200)], 1600, 1067));
  assert.equal(podeSerFicha([r(0, 60)], 1600, 1067), null);
  assert.equal(sozinho([r(0, 200), r(1, 180)]), null);
  assert.ok(sozinho([r(0, 200), r(1, 80)]));
});
