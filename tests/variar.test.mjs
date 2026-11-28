import test from "node:test";
import assert from "node:assert/strict";
import { girar, versoes } from "../js/variar.js";
import { preencher } from "../js/formatura-mensagens.js";

test("variações: escolha fixa por chave, várias versões entre alunos, campos {aluno} intactos", () => {
  const t = "{Oi|Olá}, {aluno}! {Tudo bem?|Tudo certo?|Como vai?}";
  assert.equal(girar(t, "a1"), girar(t, "a1"));
  const todas = new Set(Array.from({ length: 40 }, (_, i) => girar(t, "aluno" + i)));
  assert.ok(todas.size >= 4, "gera versões diferentes: " + todas.size);
  for (const v of todas) assert.match(v, /^(Oi|Olá), \{aluno\}! (Tudo bem\?|Tudo certo\?|Como vai\?)$/);
  assert.equal(preencher(girar(t, "x"), { aluno: "Ana" }).includes("Ana"), true);
  assert.equal(versoes(t), 6);
  assert.equal(girar("sem variação {aluno}", "x"), "sem variação {aluno}");
});
