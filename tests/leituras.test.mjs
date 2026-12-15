// (15/12/2026) contador de leituras: custo de cada resposta do banco e o caminho da consulta
import { test } from "node:test";
import assert from "node:assert/strict";
import { custo, caminho, contar, resumoLocal } from "../js/leituras.js";

test("o que vem da cópia do aparelho não custa; do servidor, conta o que mudou", () => {
  assert.equal(custo({ metadata: { fromCache: true }, docChanges: () => [1, 2, 3] }), 0);
  assert.equal(custo({ metadata: { fromCache: false }, docChanges: () => [1, 2, 3] }), 3);
  assert.equal(custo({ metadata: { fromCache: false }, size: 7 }), 7);
  assert.equal(custo(null), 0);
});

test("o caminho mostra só as coleções (sem os ids)", () => {
  assert.equal(caminho({ path: "repasse/abc123" }), "repasse");
  assert.equal(caminho({ _query: { path: { segments: ["contratosColegio", "x1", "pagamentos"] } } }), "contratosColegio/pagamentos");
  assert.equal(caminho({ _query: { path: { segments: [] }, collectionGroup: "pagamentos" } }), "?");
});

test("soma por tela e coleção", () => {
  globalThis.location = { hash: "#pr" };
  contar({ path: "repasse" }, 10);
  contar({ path: "repasse" }, 5);
  const r = resumoLocal();
  assert.equal(r.total, 15);
  assert.equal(r.por["#pr · repasse"], 15);
});
