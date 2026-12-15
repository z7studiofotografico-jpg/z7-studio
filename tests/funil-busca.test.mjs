// (15/12/2026) o Funil busca os leads no servidor 3 vezes por dia (7h, 12h e 17h)
import { test } from "node:test";
import assert from "node:assert/strict";
const { ultimaJanela, precisaBuscar } = await import("../js/funil-busca.js");
const em = (h, m = 0, d = 15) => new Date(2026, 11, d, h, m);

test("o último horário de busca que já passou", () => {
  assert.deepEqual(ultimaJanela(em(10, 30)), em(7));
  assert.deepEqual(ultimaJanela(em(12, 0)), em(12));
  assert.deepEqual(ultimaJanela(em(23, 59)), em(17));
  assert.deepEqual(ultimaJanela(em(5, 0)), em(17, 0, 14)); // antes das 7h: o das 17h de ontem
});

test("busca só se ainda não buscou depois do último horário", () => {
  assert.equal(precisaBuscar("", em(10)), true);
  assert.equal(precisaBuscar(em(7, 5).toISOString(), em(11, 59)), false);
  assert.equal(precisaBuscar(em(7, 5).toISOString(), em(12, 1)), true);
  assert.equal(precisaBuscar(em(17, 30, 14).toISOString(), em(6, 0)), false);
});
