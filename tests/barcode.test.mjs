import { test } from "node:test";
import assert from "node:assert/strict";
import { code128B, itf } from "../js/barcode.js";

test("Code128-B: início, verificador e stop certos", () => {
  // vazio: início(211214) + verificador(104%103=1 → 222122) + stop(2331112)
  assert.equal(code128B(""), "211214" + "222122" + "2331112");
  // "A" (valor 33): verificador = (104 + 1*33) % 103 = 34
  assert.equal(code128B("A"), "211214" + "111323" + "131123" + "2331112");
  // só dígitos e larguras 1..4 (fora o stop), múltiplo de 6 + 7 do stop
  const b = code128B("OL123456785BR");
  assert.match(b, /^[1-4]+2331112$/);
  assert.equal((b.length - 7) % 6, 0);
});

test("ITF (CEP): início, par de dígitos e fim", () => {
  const b = itf("26530000");
  assert.ok(b.startsWith("1111"), "começa com início estreito");
  assert.ok(b.endsWith("311"), "termina com o stop W N N");
  // 8 dígitos → 4 pares × 10 larguras + 4 (início) + 3 (fim)
  assert.equal(b.length, 4 + 8 * 5 + 3);
  // dígitos ímpares ganham zero na frente (fica par)
  assert.equal(itf("123").length, itf("0123").length);
  assert.ok(/^[13]+$/.test(b), "só larguras N(1) e W(3)");
});
