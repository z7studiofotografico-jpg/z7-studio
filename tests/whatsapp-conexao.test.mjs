import { test } from "node:test";
import assert from "node:assert/strict";
import { enviarAoSite } from "../js/whatsapp-conexao.js";

test("site fora do ar por um instante: tenta de novo com o mesmo código", async () => {
  let n = 0;
  const r = await enviarAoSite(
    "x",
    {},
    { espera: 1, buscar: async () => (++n < 3 ? Promise.reject(new TypeError("Failed to fetch")) : { ok: true }) }
  );
  assert.deepEqual([r.ok, n], [true, 3]);
});
test("site sem responder: o erro diz o motivo e não é tratado como falta de internet", async () => {
  await assert.rejects(enviarAoSite("x", {}, { espera: 1, buscar: () => Promise.reject(new TypeError("Failed to fetch")) }), e => {
    assert.match(e.message, /não respondeu/);
    assert.doesNotMatch(e.message, /network|fetch/i);
    return true;
  });
});
