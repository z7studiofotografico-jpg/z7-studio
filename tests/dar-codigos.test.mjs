import test from "node:test";
import assert from "node:assert/strict";
import { planejarCodigos } from "../scripts/dar-codigos-plano.mjs";

test("dar códigos: ensaios pela data, estúdio e externo separados, compromisso fica de fora", () => {
  const { ops } = planejarCodigos({
    ensaios: [
      { id: "b", data: "2026-11-02", tipo: "Retrato" },
      { id: "a", data: "2026-10-01", tipo: "Infantil", leadId: "l1" },
      { id: "x", data: "2026-10-05", tipo: "Retrato", local: "externo" },
      { id: "p", data: "2026-10-01", kind: "pessoal" },
      { id: "t", data: "2026-09-01", tipo: "Retrato", codigo: "004-EST-26" }
    ],
    leads: [{ id: "l1" }],
    ids: []
  });
  const de = col => Object.fromEntries(ops.filter(o => o.col === col).map(o => [o.id, o.dados]));
  assert.deepEqual(de("ensaios"), { a: { codigo: "005-EST-26" }, b: { codigo: "006-EST-26" }, x: { codigo: "001-EXT-26" } });
  assert.deepEqual(de("leads"), { l1: { codigoEnsaio: "005-EST-26" } });
  assert.deepEqual(de("ids"), { ensaio_26EST: { ultimo: 6 }, ensaio_26EXT: { ultimo: 1 } });
});
test("dar códigos: aluno segue a sequência do colégio, usa o ID do PR se for o mesmo e nunca repete", () => {
  const { ops, conta } = planejarCodigos({
    alunos: [
      { id: "1", nome: "Bruno", escola: "Colegio Beta", ano: 2025 },
      { id: "2", nome: "Ana", escola: "Colegio Beta", ano: 2025 },
      { id: "3", nome: "Carla", escola: "Colegio Beta", ano: 2025 },
      { id: "4", nome: "Davi", escola: "Colegio Beta", ano: 2025, codigo: "25CB-07" },
      { id: "5", nome: "Eva", ano: 2022 }
    ],
    repasse: [{ id: "r", nome: "CARLA", escola: "Colegio Beta", ano: 2025, codigo: "25CB-03" }],
    instituicoes: [{ id: "i", nome: "Colegio Beta" }],
    ids: [{ id: "25CB", ultimo: 9 }]
  });
  const cod = Object.fromEntries(ops.filter(o => o.col === "formaturaAlunos").map(o => [o.id, o.dados.codigo]));
  assert.deepEqual(cod, { 1: "25CB-11", 2: "25CB-10", 3: "25CB-03" });
  assert.equal(conta.semColegio, 1);
  assert.deepEqual(
    ops.find(o => o.col === "ids"),
    { col: "ids", id: "25CB", dados: { ultimo: 11 } }
  );
});
