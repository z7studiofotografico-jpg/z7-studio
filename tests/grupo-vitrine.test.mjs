import test from "node:test";
import assert from "node:assert/strict";
import { dizerDestino } from "../js/grupo-vitrine.js";

const sim = { nome: "ANA", certo: true };
const talvez = { nome: "BIA", certo: false };

test("a frase da foto em grupo diz se já foi, se vai ou se falta responder", () => {
  assert.equal(dizerDestino({ dono: "", destinos: [sim], lendo: true }), "Vai para");
  assert.equal(dizerDestino({ dono: "CAIO", destinos: [sim, talvez], lendo: true }), "Vai também para");
  assert.equal(dizerDestino({ dono: "", destinos: [talvez], lendo: true }), "Talvez vá para");
  assert.equal(dizerDestino({ dono: "", destinos: [sim, talvez] }), "❓ Falta você responder");
  assert.equal(dizerDestino({ dono: "CAIO", destinos: [sim], feita: true }), "✅ Copiada também para");
});
