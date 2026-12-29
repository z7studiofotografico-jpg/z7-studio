import test from "node:test";
import assert from "node:assert/strict";
import { comOsDados, dadosDoJpg, doLightroom } from "../js/foto-leve.js";

const seg = (tipo, txt) => {
  const t = [...Buffer.from(txt, "latin1")];
  return [0xff, tipo, (t.length + 2) >> 8, (t.length + 2) & 255, ...t];
};
const jpg = (...s) => Uint8Array.from([0xff, 0xd8, ...s.flat(), 0xff, 0xda, 0, 4, 1, 2, 9, 9, 0xff, 0xd9]);

test("a foto leve leva a data e a cor da foto de antes, e a imagem continua inteira", async () => {
  const antes = dadosDoJpg(jpg(seg(0xe1, "Exif Adobe Lightroom"), seg(0xe2, "ICC"), seg(0xdb, "tabela velha"), seg(0xee, "Adobe")));
  const novo = jpg(seg(0xe0, "JFIF"), seg(0xe2, "outra cor"), seg(0xdb, "tabela nova"));
  const b = new Uint8Array(await comOsDados(novo, antes).arrayBuffer());
  assert.deepEqual(
    dadosDoJpg(b).map(s => [s.tipo, Buffer.from(s.bytes.subarray(4)).toString()]),
    [
      [0xe0, "JFIF"],
      [0xe1, "Exif Adobe Lightroom"],
      [0xe2, "ICC"],
      [0xdb, "tabela nova"]
    ]
  );
  assert.deepEqual([...b.slice(-10)], [0xff, 0xda, 0, 4, 1, 2, 9, 9, 0xff, 0xd9]);
});
test("só conta como editada a foto que o Lightroom salvou", () => {
  assert.equal(doLightroom(dadosDoJpg(jpg(seg(0xe1, "Exif Adobe Lightroom Classic")))), true);
  assert.equal(doLightroom(dadosDoJpg(jpg(seg(0xe1, "Exif Canon")))), false);
  assert.deepEqual(dadosDoJpg(Uint8Array.from([1, 2, 3])), []);
});
