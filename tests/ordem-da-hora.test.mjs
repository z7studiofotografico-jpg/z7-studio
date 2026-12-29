import test from "node:test";
import assert from "node:assert/strict";
import { planoDaOrdem } from "../js/ordem-da-hora.js";
import { ehCopia } from "../js/quem-esta.js";
import { nomesDasFotos } from "../js/fichas-separar.js";

const f = (nome, hora) => ({ nome, hora });
const depois = (l, troca) => l.map(x => [troca.get(x.nome) || x.nome, x.hora]).sort((a, b) => a[1] - b[1]);

test("o número segue a hora, a ficha fica na frente e a foto em grupo entra no meio", () => {
  const l = [f("ANA (1).jpg", 50), f("ANA (2).jpg", 90), f("ANA (3).jpg", 60), f("ANA - grupo (1).jpg", 70), f("ANA - grupo (2).jpg", 10)];
  const troca = planoDaOrdem("ANA", l, { fichas: 1 });
  assert.deepEqual(depois(l, troca), [
    ["ANA (2) - grupo.jpg", 10],
    ["ANA (1).jpg", 50],
    ["ANA (3).jpg", 60],
    ["ANA (4) - grupo.jpg", 70],
    ["ANA (5).jpg", 90]
  ]);
  const de = l.map(x => f(troca.get(x.nome) || x.nome, x.hora));
  assert.equal(planoDaOrdem("ANA", de, { fichas: 1 }).size, 0, "arrumar de novo não muda nada");
});
test("sem ficha tudo segue a hora, a foto sem hora vai para o fim e a arte pronta não muda", () => {
  const l = [f("BIA (1).jpg", 0), f("SEM ID 01 (1).JPG", 5), f("BIA (2).jpg", 3), f("BIA - CERTIFICADO.jpg", 1)];
  assert.deepEqual(
    [...planoDaOrdem("BIA", l)],
    [
      ["BIA (2).jpg", "BIA (1).jpg"],
      ["SEM ID 01 (1).JPG", "BIA (2).JPG"],
      ["BIA (1).jpg", "BIA (3).jpg"]
    ]
  );
});
test("faltou luz no meio da troca: o nome de passagem é reconhecido", () => {
  const l = [f("BIA (2) ~k3x.jpg", 1), f("BIA (1) - grupo ~k3x.jpg", 2)];
  assert.deepEqual(
    [...planoDaOrdem("BIA", l)],
    [
      ["BIA (2) ~k3x.jpg", "BIA (1).jpg"],
      ["BIA (1) - grupo ~k3x.jpg", "BIA (2) - grupo.jpg"]
    ]
  );
});
test("aluno do cadastro: o número da foto pode estar na prévia da família, só as cópias mudam", () => {
  const p = "26 -CIEP1- 01 - ANA";
  const l = [f(p + " (1).jpg", 9), f(p + " (2).jpg", 1), f(p + " - grupo (1).jpg", 8), f(p + " - grupo (2).jpg", 2)];
  assert.deepEqual(
    [...planoDaOrdem(p, l, { travada: true })],
    [
      [p + " - grupo (2).jpg", p + " - grupo (1).jpg"],
      [p + " - grupo (1).jpg", p + " - grupo (2).jpg"]
    ]
  );
});
test("a cópia continua sendo reconhecida depois de entrar na ordem", () => {
  assert.ok(ehCopia("ANA (7) - grupo.jpg") && ehCopia("ANA - grupo (7).jpg") && !ehCopia("ANA (7).jpg"));
});
test("ao criar a pasta, os números já seguem a hora", () => {
  const horas = new Map([
    ["1 (1).jpg", 30],
    ["1 (2).jpg", 20],
    ["1 (3).jpg", 10]
  ]);
  assert.deepEqual(
    nomesDasFotos("P", [...horas.keys()], "1 (1).jpg", [], horas).map(x => x[0]),
    ["1 (1).jpg", "1 (3).jpg", "1 (2).jpg"]
  );
});
