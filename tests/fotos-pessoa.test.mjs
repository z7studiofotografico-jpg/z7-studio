import test from "node:test";
import assert from "node:assert/strict";
import { tirarFoto, voltarFoto } from "../js/fotos-pessoa.js";

const f = { fotos: ["a", "b", "c"], minis: ["ma", "mb"], fichas: ["a"], arquivo: "a", img: "x" };
test("tirar uma foto: as miniaturas continuam na foto certa, e ela fica guardada para voltar", () => {
  const n = tirarFoto(f, "b");
  assert.deepEqual(n, { fotos: ["a", "c"], minis: ["ma", ""], fichas: ["a"], fora: [{ n: "b", mini: "mb", ficha: false }] });
  const v = voltarFoto({ ...f, ...n }, "b");
  assert.deepEqual([v.fotos, v.minis, v.fora], [["a", "c", "b"], ["ma", "", "mb"], []]);
});
test("tirar a foto da ficha limpa a ficha; ao voltar, ela volta a ser a ficha", () => {
  const n = tirarFoto(f, "a");
  assert.deepEqual([n.arquivo, n.img, n.fichas], ["", "", []]);
  const v = voltarFoto({ ...f, ...n }, "a");
  assert.deepEqual([v.arquivo, v.fichas], ["a", ["a"]]);
});
test("a única foto não sai", () => assert.equal(tirarFoto({ fotos: ["a"] }, "a"), null));
