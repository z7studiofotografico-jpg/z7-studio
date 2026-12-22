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
test("todo endereço do site montado com API_SITE começa com barra (22/12/2026: faltava no wa-conectar)", async () => {
  const fs = await import("node:fs");
  const pasta = new URL("../js/", import.meta.url);
  const ruins = fs
    .readdirSync(pasta)
    .filter(f => f.endsWith(".js") && /API_SITE \+ ["'`][^/?]/.test(fs.readFileSync(new URL(f, pasta), "utf8")));
  assert.deepEqual(ruins, []);
});
