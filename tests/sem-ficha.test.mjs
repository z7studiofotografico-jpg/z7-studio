import test from "node:test";
import assert from "node:assert/strict";
import { soSobrouSemFicha, temFicha } from "../js/sem-ficha.js";

const com = { arquivo: "a.jpg", fichas: ["a.jpg"] };
const sem = { arquivo: "", fichas: [] };

test("a tela dos sem ficha só vem depois do último aluno com ficha", () => {
  assert.deepEqual(soSobrouSemFicha([com, sem], true, temFicha), []);
  assert.deepEqual(soSobrouSemFicha([sem, sem], true, temFicha), [sem, sem]);
  assert.deepEqual(soSobrouSemFicha([], true, temFicha), []);
});
test("colégio sem nenhuma ficha continua um por um", () => {
  assert.deepEqual(soSobrouSemFicha([sem, sem], false, temFicha), []);
});
