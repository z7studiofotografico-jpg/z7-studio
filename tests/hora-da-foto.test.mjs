import { test } from "node:test";
import assert from "node:assert/strict";
import { horaNosBytes, naOrdem } from "../js/hora-da-foto.js";
import { ehDaPessoa } from "../js/achar-ficha.js";

// um JPG só com o cabeçalho, com a hora dentro (le = ordem dos bytes da Canon)
const jpg = (hora, le = true) => {
  const v = new DataView(new ArrayBuffer(200));
  v.setUint16(0, 0xffd8);
  v.setUint16(2, 0xffe1);
  v.setUint16(4, 150);
  v.setUint32(6, 0x45786966);
  const t = 12;
  const u16 = (o, x) => v.setUint16(t + o, x, le);
  const u32 = (o, x) => v.setUint32(t + o, x, le);
  v.setUint16(t, le ? 0x4949 : 0x4d4d);
  u16(2, 42);
  u32(4, 8);
  u16(8, 1);
  u16(10, 0x8769);
  u32(18, 26);
  u16(26, 1);
  u16(28, 0x9003);
  u16(30, 2);
  u32(32, 20);
  u32(36, 50);
  [...hora].forEach((c, i) => v.setUint8(t + 50 + i, c.charCodeAt(0)));
  return v;
};
test("lê a hora gravada dentro da foto", () => {
  assert.equal(horaNosBytes(jpg("2026:12:19 13:55:21")), Date.UTC(2026, 11, 19, 13, 55, 21));
  assert.equal(horaNosBytes(jpg("2026:12:19 13:55:21", false)), Date.UTC(2026, 11, 19, 13, 55, 21));
  assert.equal(horaNosBytes(new DataView(new ArrayBuffer(20))), 0);
});
test("fotos com o nome trocado voltam para a ordem em que foram tiradas", () => {
  const nat = (a, b) => a.localeCompare(b, "pt-BR", { numeric: true });
  const l = [
    { nome: "1 (1).jpg", hora: 30 },
    { nome: "_MG_1.jpg", hora: 10 },
    { nome: "_MG_9.jpg", hora: 40 },
    { nome: "HYAN/HYAN (2).jpg", hora: 0 },
    { nome: "HYAN/HYAN (1).jpg", hora: 99 }
  ];
  assert.deepEqual(
    naOrdem(l, nat).map(x => x.nome),
    ["_MG_1.jpg", "1 (1).jpg", "_MG_9.jpg", "HYAN/HYAN (1).jpg", "HYAN/HYAN (2).jpg"]
  );
});
test("a ficha é da pessoa quando o rosto de quem segura aparece nas fotos dela", () => {
  const r = (q, w = 100) => ({ emb: [0, 1, 2].map(i => (i === q ? 1 : 0)), box: { w, h: w } });
  assert.ok(ehDaPessoa([r(0), r(2, 20)], [[r(1), r(0, 50)], [r(1)], []]));
  assert.ok(!ehDaPessoa([r(2)], [[r(1), r(0)], [r(1)]]));
  assert.ok(!ehDaPessoa([], [[r(0)]]));
});
